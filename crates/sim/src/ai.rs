use serde::{Deserialize, Serialize};

use crate::combat::canCaptureCities;
use crate::command::{Command, PlayerId, UnitId};
use crate::data::{FormationKind, LIBRARY, ResourceKind, TechEffect, UnitClass};
use crate::map::TerrainType;
use crate::math::{Fx, Vec2Fx};
use crate::territory::City;
use crate::world::{SimWorld, UnitOrder};

/// Nível de dificuldade da IA determinística (gera exclusivamente `Command`s).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AiDifficulty {
    Passive,
    Easy,
    #[default]
    Normal,
    Hard,
}

impl AiDifficulty {
    pub fn label(self) -> &'static str {
        match self {
            Self::Passive => "Passiva",
            Self::Easy => "Fácil",
            Self::Normal => "Normal",
            Self::Hard => "Difícil",
        }
    }

    pub fn next(self) -> Self {
        match self {
            Self::Passive => Self::Easy,
            Self::Easy => Self::Normal,
            Self::Normal => Self::Hard,
            Self::Hard => Self::Passive,
        }
    }

    fn decisionInterval(self) -> u64 {
        match self {
            Self::Passive => u64::MAX,
            Self::Easy => 60,
            Self::Normal => 30,
            Self::Hard => 20,
        }
    }

    fn targetCitizens(self) -> usize {
        match self {
            Self::Passive => 0,
            Self::Easy => 5,
            Self::Normal => 8,
            Self::Hard => 11,
        }
    }

    fn attackWaveSize(self) -> usize {
        match self {
            Self::Passive => usize::MAX,
            Self::Easy => 4,
            Self::Normal => 5,
            Self::Hard => 6,
        }
    }

    /// Tempo de crescimento antes da primeira ofensiva, maior quanto maior o mapa. Acima de 128 tiles ele
    /// aumenta mais devagar: na mesma conta, um mapa imenso teria mais de uma hora de paz.
    fn growthTicks(self, mapWidth: u32) -> u64 {
        let perTile = match self {
            Self::Passive => return u64::MAX,
            Self::Easy => 150,
            Self::Normal => 125,
            Self::Hard => 100,
        };
        let near = mapWidth.min(128);
        u64::from(near.saturating_sub(64)) * perTile + u64::from(mapWidth - near) * perTile / 4
    }

    /// Limite de cidades, que cresce com o mapa: há muito mais terra livre para ocupar.
    fn maxCities(self, mapWidth: u32) -> usize {
        let doublings = (mapWidth / 128).max(1).ilog2() as usize;
        match self {
            Self::Passive => 1,
            Self::Easy => 3 + doublings,
            Self::Normal => 4 + 2 * doublings,
            Self::Hard => 6 + 2 * doublings,
        }
    }
}

/// A que distância de uma carruagem de comércio, em tiles, um inimigo já é tratado como invasor.
const ESCORT_RADIUS: i32 = 8;

/// Avalia o estado da simulação de forma 100% determinística e retorna os comandos da IA para o tick.
pub fn decideAiCommands(world: &SimWorld, pid: PlayerId, diff: AiDifficulty) -> Vec<Command> {
    if diff == AiDifficulty::Passive || world.winner.is_some() {
        return Vec::new();
    }
    let interval = diff.decisionInterval();
    if world.tick == 0 || (world.tick + u64::from(pid.0) * 7) % interval != 0 {
        return Vec::new();
    }

    let Some(player) = world.player(pid) else { return Vec::new() };
    let myCities: Vec<_> = world.cities.iter().filter(|c| c.owner == pid).cloned().collect();
    if myCities.is_empty() {
        return Vec::new();
    }

    let mut out = Vec::new();
    let mut spent = player.resources;

    // 1. Atribuir cidadãos ociosos a obras inacabadas ou coleta equilibrada.
    let idleCitizens: Vec<UnitId> = world
        .units
        .iter()
        .filter(|u| u.owner == pid && u.class == UnitClass::Citizen && u.order == UnitOrder::Idle)
        .map(|u| u.id)
        .collect();

    if !idleCitizens.is_empty() {
        if let Some(unfinished) = world.buildings.iter().find(|b| b.owner == pid && !b.isComplete()) {
            out.push(Command::GatherAt {
                owner: pid,
                units: idleCitizens,
                tile: unfinished.centerTile(),
            });
        } else {
            for uid in idleCitizens {
                if let Some(tile) = pickBestGatherTile(world, pid, myCities[0].centerTile) {
                    out.push(Command::GatherAt { owner: pid, units: vec![uid], tile });
                }
            }
        }
    }

    let citizenCount = world
        .units
        .iter()
        .filter(|u| u.owner == pid && u.class == UnitClass::Citizen)
        .count();
    let militaryCount = world
        .units
        .iter()
        .filter(|u| u.owner == pid && !matches!(u.class, UnitClass::Citizen | UnitClass::Supply | UnitClass::Trade))
        .count();
    let hasWagon = countClass(world, pid, UnitClass::Supply) > 0
        || world.buildings.iter().any(|b| {
            b.owner == pid && b.trainQueue.iter().any(|t| t.unitKind == "supply_wagon")
        });
    // Na fase de crescimento bastam alguns guardas: o resto vai para cidadãos, cidades e pesquisa.
    let growing = world.tick < diff.growthTicks(world.map.width);
    let maxArmy =
        if growing { 4 } else { diff.attackWaveSize() + 5 + 2 * (myCities.len() - 1) };

    // 2. Pesquisas e avanço de Era (mantém equilíbrio entre economia, pesquisa e exército).
    // Uma pesquisa por vez: a fila cobra adiantado e a IA precisa dos recursos.
    let library = world
        .buildings
        .iter()
        .find(|b| {
            b.owner == pid
                && b.isComplete()
                && b.researchQueue.is_empty()
                && b.kind == LIBRARY
        })
        .map(|b| b.id);
    if let Some(building) = library.filter(|&l| world.canAdvanceAge(pid, l)) {
        if let Some(cost) = world.effectiveAgeCost(pid) {
            if spent.canAfford(&cost) {
                spent.subtract(&cost);
                out.push(Command::AdvanceAge { owner: pid, building });
            }
        }
    } else if player.researchedTechs.is_empty()
        || militaryCount >= diff.attackWaveSize()
        || (growing && citizenCount >= 6)
    {
        const TECH_PRIORITY: [&str; 12] = [
            "com_1", "civ_1", "mil_1", "sci_1", "com_2", "mil_2", "civ_2", "sci_2", "mil_3",
            "com_3", "civ_3", "sci_3",
        ];
        for techId in TECH_PRIORITY {
            let Some(building) = library else { break };
            if world.canResearchTech(pid, building, techId) {
                if let Some(cost) = world.effectiveTechCost(pid, techId) {
                    if spent.canAfford(&cost) {
                        spent.subtract(&cost);
                        out.push(Command::ResearchTech { owner: pid, building, techId: techId.into() });
                        break;
                    }
                }
            }
        }
    }

    // Com a primeira pesquisa feita, Moinho, Serraria e Fundição melhoram a coleta.
    if !player.researchedTechs.is_empty() && (growing || militaryCount >= diff.attackWaveSize()) {
        for b in world.buildings.iter().filter(|b| b.owner == pid && b.researchQueue.is_empty() && b.kind != LIBRARY) {
            let next = world.data.techs.iter().find(|t| {
                // A fé, o comando e as melhorias de tropas servem à guerra: antes de ter exército, os
                // recursos vão para as cidades.
                let forWar = t.building == "temple" || world.data.units.iter().any(|u| u.trainedAt == t.building);
                if forWar && militaryCount < diff.attackWaveSize() {
                    return false;
                }
                // Só melhora as classes que tem em campo, e dois Quartéis não pedem a mesma no mesmo tick.
                let useful = match t.effect {
                    TechEffect::Troops { class, .. } => countClass(world, pid, class) > 0,
                    _ => true,
                };
                let ordered = out.iter().any(|c| matches!(c, Command::ResearchTech { techId, .. } if *techId == t.id));
                useful && !ordered && world.hostsResearch(b, &t.building) && world.canResearchTech(pid, b.id, &t.id)
            });
            let Some(cost) = next.and_then(|t| world.effectiveTechCost(pid, &t.id)) else { continue };
            if let Some(tech) = next.filter(|_| spent.canAfford(&cost)) {
                spent.subtract(&cost);
                out.push(Command::ResearchTech { owner: pid, building: b.id, techId: tech.id.clone() });
            }
        }
    }

    // 3. Treino prioritário de cidadãos iniciais e formação da primeira onda militar.
    let queuedCitizens: usize = world
        .buildings
        .iter()
        .filter(|b| b.owner == pid && b.kind == "city_center")
        .map(|b| b.trainQueue.len())
        .sum();

    // Cada cidade nova pede mais gente para as fazendas e obras.
    let targetCitizens = diff.targetCitizens() + 2 * (myCities.len() - 1);
    if citizenCount + queuedCitizens < targetCitizens
        && (citizenCount < 3 || growing || militaryCount >= diff.attackWaveSize())
    {
        if let Some(cc) = world.buildings.iter().find(|b| {
            b.owner == pid
                && b.kind == "city_center"
                && b.isComplete()
                && b.hp > 0
                && b.trainQueue.len() < 2
        }) {
            if let Some(def) = world.data.unit("citizen") {
                if spent.canAfford(&def.cost) {
                    spent.subtract(&def.cost);
                    out.push(Command::TrainUnit {
                        owner: pid,
                        building: cc.id,
                        unitKind: "citizen".into(),
                    });
                }
            }
        }
    }

    // Carruagens de comércio: as três que levam o mercado à eficiência total e, enquanto a Riqueza não chega
    // ao limite, uma para cada destino. As destruídas são repostas da mesma forma. Com Riqueza sobrando e
    // pouca madeira, a madeira delas faz mais falta em outro lugar.
    let wantsWealth = player.resources.wealth < 400 || player.resources.wood >= 200;
    if citizenCount >= 5 && wantsWealth {
        for b in world.buildings.iter().filter(|b| b.owner == pid && b.trainQueue.is_empty()) {
            let Some(def) = world.data.units.iter().find(|u| u.class == UnitClass::Trade && world.data.trains(&b.kind, &u.id)) else {
                continue;
            };
            let (owned, limit) = world.tradeSlots(b.id);
            let useful = owned < 3 || player.gatherRates.wealth < player.resourceCaps.wealth;
            if owned < limit && useful && spent.canAfford(&def.cost) {
                spent.subtract(&def.cost);
                out.push(Command::TrainUnit { owner: pid, building: b.id, unitKind: def.id.clone() });
            }
        }
    }

    // Garante 2 Fazendas cedo (já que cada fazenda aceita 1 trabalhador) antes de gastar toda a madeira no quartel.
    let needEarlyFarm = world
        .buildings
        .iter()
        .filter(|b| b.owner == pid && b.kind == "farm")
        .count()
        < 2;
    if needEarlyFarm && !world.buildings.iter().any(|b| b.owner == pid && !b.isComplete()) {
        if let Some(builderId) = pickAiBuilder(world, pid) {
            if let Some(cost) = world.effectiveBuildingCost(pid, "farm", None) {
                if spent.canAfford(&cost) {
                    if let Some(site) =
                        findAiPlacementTile(world, pid, "farm", None, myCities[0].centerTile)
                    {
                        spent.subtract(&cost);
                        out.push(Command::ConstructBuilding {
                            owner: pid,
                            builders: vec![builderId],
                            kind: "farm".into(),
                            tile: site,
                            wonderId: None,
                        });
                    }
                }
            }
        }
    }

    // Com a Biblioteca livre e a primeira onda pronta (ou ainda em crescimento), guarda recursos
    // para a primeira pesquisa em vez de treinar mais tropas.
    let savingForResearch = player.researchedTechs.is_empty()
        && library.is_some()
        && (growing || militaryCount >= diff.attackWaveSize());
    if militaryCount < maxArmy && !savingForResearch {
        let infCount = countClass(world, pid, UnitClass::Infantry);
        let archCount = countClass(world, pid, UnitClass::Archer);
        let cavCount = countClass(world, pid, UnitClass::Cavalry);
        let siegeCount = countClass(world, pid, UnitClass::Siege);
        let uniqueId = player.nation(&world.data).map(|n| n.uniqueUnitId.as_str());

        for b in world
            .buildings
            .iter()
            .filter(|b| b.owner == pid && b.isComplete() && b.hp > 0 && b.trainQueue.len() < 2)
        {
            let trainable = world.data.trainableUnitsFor(&b.kind, &player.nationId, player.age);
            if trainable.is_empty() || b.kind == "city_center" {
                continue;
            }
            let chosen = match b.kind.as_str() {
                "barracks" => {
                    if let Some(uDef) = uniqueId
                        .and_then(|uid| trainable.iter().find(|d| d.id == uid).copied())
                        .filter(|_| (infCount + archCount) % 2 == 0)
                    {
                        Some(uDef)
                    } else if infCount <= archCount {
                        trainable.iter().find(|d| d.id == "infantry").copied()
                    } else {
                        trainable.iter().find(|d| d.id == "archer").copied()
                    }
                }
                "castle" => trainable
                    .iter()
                    .find(|d| d.command.is_some())
                    .copied()
                    .filter(|d| !growing && world.unitCountOfKind(pid, &d.id) == 0),
                // Uma carruagem de suprimentos acompanha as ofensivas.
                "siege_workshop" if !growing && !hasWagon && militaryCount >= diff.attackWaveSize() / 2 => {
                    trainable.iter().find(|d| d.class == UnitClass::Supply).copied()
                }
                "stable" => uniqueId
                    .and_then(|uid| trainable.iter().find(|d| d.id == uid).copied())
                    .or_else(|| trainable.iter().find(|d| d.id == "cavalry").copied())
                    .filter(|_| cavCount <= infCount + 1),
                "siege_workshop" => uniqueId
                    .and_then(|uid| trainable.iter().find(|d| d.id == uid).copied())
                    .or_else(|| trainable.iter().find(|d| d.id == "siege").copied())
                    .filter(|_| siegeCount < 2),
                "dock" => trainable
                    .iter()
                    .find(|d| d.id == "warship")
                    .or_else(|| trainable.iter().find(|d| d.id == "galley"))
                    .copied()
                    .filter(|_| countClass(world, pid, UnitClass::Naval) < 3),
                "airfield" => trainable
                    .iter()
                    .find(|d| d.id == "airship")
                    .copied()
                    .filter(|_| countClass(world, pid, UnitClass::Air) < 2),
                _ => None,
            };

            if let Some(uDef) = chosen {
                if spent.canAfford(&uDef.cost) {
                    spent.subtract(&uDef.cost);
                    out.push(Command::TrainUnit {
                        owner: pid,
                        building: b.id,
                        unitKind: uDef.id.clone(),
                    });
                }
            }
        }
    }

    // 4. Construções econômicas, militares, expansão de cidades e maravilhas.
    let hasUnfinished = world.buildings.iter().any(|b| b.owner == pid && !b.isComplete());
    let anyBuilder = pickAiBuilder(world, pid);

    // Reativa as principais conquistadas que lhe faltam: sai pela metade do preço de uma nova.
    for b in world.buildings.iter().filter(|b| b.disabled && world.canReactivate(pid, b.id)) {
        // Duas iguais: a segunda deixa de poder ser reativada assim que a primeira volta.
        if let Some(cost) = world.reactivationCost(b.id).filter(|cost| spent.canAfford(cost)) {
            spent.subtract(&cost);
            out.push(Command::Reactivate { owner: pid, building: b.id });
        }
    }

    if !hasUnfinished {
        if let Some(builderId) = anyBuilder {
            // As principais, na ordem em que as ergue.
            let nextPrincipal = ["forum", "grand_library", "supreme_temple", "academy"].into_iter().find(|&k| {
                world.buildingCountOfKind(pid, k) == 0 && world.data.building(k).is_some_and(|d| d.minAge <= player.age)
            });
            let countKind = |k: &str| {
                world.buildings.iter().filter(|b| b.owner == pid && b.kind == k).count()
            };
            let capitalTile = myCities[0].centerTile;
            let hasMarket = |city: &City| {
                world.buildings.iter().any(|b| {
                    b.owner == pid && b.kind == "market" && world.nearestCity(pid, b.centerTile()).is_some_and(|c| c.id == city.id)
                })
            };
            let marketCity = || {
                let missing = wantsWealth && countKind("market") < myCities.len();
                myCities.iter().find(|c| missing && !hasMarket(c))
            };
            // As cidades se revezam nas fazendas; a que já tem quantas sustenta passa a vez.
            let farmCity = (0..myCities.len())
                .map(|i| &myCities[(countKind("farm") + i) % myCities.len()])
                .find(|c| world.cityQuota(c, "farm").is_none_or(|q| q.hasRoom()));

            let desiredBuild: Option<(&str, Option<&str>, (u32, u32))> = if let Some(woods) = findNearestTerrain(world, TerrainType::Forest, capitalTile, 16)
                .filter(|_| countKind("lumber_camp") == 0)
            {
                Some(("lumber_camp", None, woods))
            } else if countKind("archive") == 0 {
                Some(("archive", None, capitalTile))
            } else if countKind("barracks") == 0 {
                // Ninguém começa com Quartel: sem ele cedo, a IA não teria como atacar nem se defender.
                Some(("barracks", None, capitalTile))
            } else if let Some(city) = farmCity.filter(|_| countKind("farm") < myCities.len() + 1) {
                Some(("farm", None, city.centerTile))
            } else if let Some(peak) = findNearestTerrain(world, TerrainType::Mountain, capitalTile, 24)
                .filter(|_| countKind("mine") == 0)
            {
                Some(("mine", None, peak))
            } else if countKind("market") == 0 {
                Some(("market", None, capitalTile))
            } else if myCities.len() < 2.min(diff.maxCities(world.map.width)) {
                // A segunda cidade vem cedo: mapas grandes premiam quem ocupa território.
                Some(("city_center", None, capitalTile))
            } else if let Some(city) = marketCity().filter(|_| countKind("market") < 2) {
                // Com um segundo mercado, as carruagens já têm com quem comerciar.
                Some(("market", None, city.centerTile))
            } else if countKind("temple") == 0 {
                Some(("temple", None, capitalTile))
            } else if player.age >= 1 && countKind("library") == 0 {
                Some(("library", None, capitalTile))
            } else if countKind("stable") == 0 {
                Some(("stable", None, capitalTile))
            } else if let Some(kind) = ["mill", "sawmill", "foundry"].into_iter().find(|k| countKind(k) == 0) {
                Some((kind, None, capitalTile))
            } else if player.age >= 1 && countKind("siege_workshop") == 0 {
                Some(("siege_workshop", None, capitalTile))
            } else if player.age >= 1 && !growing && countKind("castle") == 0 {
                Some(("castle", None, capitalTile))
            } else if player.age >= 1 && !growing && world.buildingCountOfKind(pid, "palace") == 0 {
                Some(("palace", None, capitalTile))
            } else if let Some(city) = marketCity() {
                // Um por cidade: cada um é mais um destino para os outros.
                Some(("market", None, city.centerTile))
            } else if let Some(kind) =
                nextPrincipal.filter(|_| !growing && matches!(diff, AiDifficulty::Normal | AiDifficulty::Hard))
            {
                Some((kind, None, capitalTile))
            } else if player.age >= 2 && countKind("airfield") == 0 {
                Some(("airfield", None, capitalTile))
            } else if myCities.len() < diff.maxCities(world.map.width) && citizenCount >= 5 {
                Some(("city_center", None, capitalTile))
            } else if matches!(diff, AiDifficulty::Normal | AiDifficulty::Hard)
                && player.wondersBuilt.is_empty()
            {
                world
                    .data
                    .wonders
                    .iter()
                    .find(|w| w.minAge <= player.age && !world.isWonderClaimed(&w.id))
                    .map(|w| ("wonder", Some(w.id.as_str()), capitalTile))
            } else {
                None
            };

            if let Some((kind, wonderId, anchor)) = desiredBuild {
                if let Some(cost) = world.effectiveBuildingCost(pid, kind, wonderId) {
                    if spent.canAfford(&cost) {
                        // Sem lugar perto da âncora, serve qualquer outra cidade: a obra não pode travar as próximas.
                        let around = |tile| findAiPlacementTile(world, pid, kind, wonderId, tile);
                        let site = around(anchor).or_else(|| {
                            let elsewhere = myCities.iter().filter(|_| kind != "city_center");
                            elsewhere.map(|c| c.centerTile).filter(|&t| t != anchor).find_map(around)
                        });
                        if let Some(site) = site {
                            spent.subtract(&cost);
                            out.push(Command::ConstructBuilding {
                                owner: pid,
                                builders: vec![builderId],
                                kind: kind.into(),
                                tile: site,
                                wonderId: wonderId.map(str::to_string),
                            });
                        }
                    }
                }
            }
        }
    }

    // 5. Defesa ativa: se houver inimigo dentro do território da IA, ou perto de uma carruagem de comércio
    // dela, envia tropas ociosas para defender.
    let intruder = world.units.iter().find(|u| {
        u.owner != pid && world.territory.ownerAtPos(&world.map, u.pos) == Some(pid)
    });
    let intruder = intruder.or_else(|| {
        let reach = Fx::from_num(ESCORT_RADIUS * ESCORT_RADIUS);
        world.units.iter().filter(|w| w.owner == pid && w.class == UnitClass::Trade).find_map(|w| {
            world.units.iter().find(|u| u.owner != pid && !u.class.isCivilian() && u.pos.distanceSquared(w.pos) <= reach)
        })
    });
    let idle = |supply: bool| {
        world
            .units
            .iter()
            .filter(move |u| {
                u.owner == pid
                    && !u.class.isCivilian()
                    && (u.class == UnitClass::Supply) == supply
                    && u.isAvailable()
            })
            .map(|u| u.id)
    };
    let mut idleMilitary: Vec<UnitId> = idle(false).collect();

    if let Some(enemy) = intruder {
        if !idleMilitary.is_empty() {
            out.push(Command::AttackUnit {
                owner: pid,
                units: idleMilitary,
                target: enemy.id,
            });
            return out;
        }
    }

    // 6. Onda de ataque coordenada quando acumula exército suficiente.
    if !growing && idleMilitary.len() >= diff.attackWaveSize() {
        idleMilitary.extend(idle(true));
        // Se houver um General entre elas, as tropas da onda seguem sob o comando dele.
        out.push(Command::AssignCommand { owner: pid, units: idleMilitary.clone() });
        let capPos = Vec2Fx::tileCenter(myCities[0].centerTile.0, myCities[0].centerTile.1);
        // Alvo prioritário: cidade inimiga mais próxima.
        let enemyCity = world
            .cities
            .iter()
            .filter(|c| c.owner != pid)
            .min_by_key(|c| {
                capPos.distanceSquared(Vec2Fx::tileCenter(c.centerTile.0, c.centerTile.1))
            });

        if let Some(targetCity) = enemyCity {
            let targetBuilding = world.building(targetCity.buildingId);
            if targetBuilding.is_some_and(|b| b.hp > 0) {
                out.push(Command::AttackBuilding {
                    owner: pid,
                    units: idleMilitary,
                    target: targetCity.buildingId,
                });
            } else {
                // Cidade já está com 0 HP: quem pode conquistá-la marcha até ela, com as carruagens.
                idleMilitary.retain(|&id| {
                    world.unit(id).is_some_and(|u| canCaptureCities(u.class) || u.class == UnitClass::Supply)
                });
                out.push(Command::MoveUnits {
                    owner: pid,
                    units: idleMilitary,
                    target: Vec2Fx::tileCenter(targetCity.centerTile.0, targetCity.centerTile.1),
                    formation: FormationKind::Wedge,
                });
            }
        } else if let Some(enemyUnit) = world.units.iter().find(|u| u.owner != pid) {
            out.push(Command::AttackUnit {
                owner: pid,
                units: idleMilitary,
                target: enemyUnit.id,
            });
        }
    }

    out
}

fn pickAiBuilder(world: &SimWorld, pid: PlayerId) -> Option<UnitId> {
    world
        .units
        .iter()
        .find(|u| u.owner == pid && u.class == UnitClass::Citizen && u.order == UnitOrder::Idle)
        .or_else(|| {
            world
                .units
                .iter()
                .rev()
                .find(|u| u.owner == pid && u.class == UnitClass::Citizen)
        })
        .map(|u| u.id)
}

fn countClass(world: &SimWorld, pid: PlayerId, class: UnitClass) -> usize {
    world.units.iter().filter(|u| u.owner == pid && u.class == class).count()
}

fn pickBestGatherTile(world: &SimWorld, pid: PlayerId, capitalTile: (u32, u32)) -> Option<(u32, u32)> {
    let player = world.player(pid)?;
    // Prioriza Comida e Madeira (base da economia e do exército) até atingirem >= 48/min;
    // depois equilibra Metal, Riqueza e Conhecimento.
    let mut order = vec![
        (player.gatherRates.food / 2, ResourceKind::Food),
        (player.gatherRates.wood / 2, ResourceKind::Wood),
        (player.gatherRates.metal + 12, ResourceKind::Metal),
        (player.gatherRates.wealth + 12, ResourceKind::Wealth),
    ];
    if player.age >= 1 {
        order.push((player.gatherRates.knowledge + 8, ResourceKind::Knowledge));
    }
    order.sort_by_key(|&(score, kind)| (score, kind));

    for (_, res) in order {
        let wantedKind = match res {
            ResourceKind::Food => "farm",
            ResourceKind::Wood => "lumber_camp",
            ResourceKind::Metal => "mine",
            ResourceKind::Wealth => "market",
            ResourceKind::Knowledge => "library",
        };
        if let Some(b) = world.buildings.iter().find(|b| {
            b.owner == pid
                && world.data.jobOf(&b.kind) == wantedKind
                && b.isActive()
                && world.buildingAssignedWorkers(b.id) < b.workerSlots
        }) {
            return Some(b.centerTile());
        }
        if res == ResourceKind::Wood {
            if let Some(f) = findNearestTerrain(world, TerrainType::Forest, capitalTile, 18) {
                return Some(f);
            }
        }
    }
    None
}

fn findNearestTerrain(
    world: &SimWorld,
    kind: TerrainType,
    center: (u32, u32),
    maxRadius: i32,
) -> Option<(u32, u32)> {
    let mut best: Option<(i32, u32, u32)> = None;
    for dy in -maxRadius..=maxRadius {
        for dx in -maxRadius..=maxRadius {
            let dSq = dx * dx + dy * dy;
            if dSq > maxRadius * maxRadius {
                continue;
            }
            let nx = center.0 as i32 + dx;
            let ny = center.1 as i32 + dy;
            if nx < 0 || ny < 0 || nx >= world.map.width as i32 || ny >= world.map.height as i32 {
                continue;
            }
            let (ux, uy) = (nx as u32, ny as u32);
            if world.map.tile(ux, uy) == Some(kind) {
                let cand = (dSq, uy, ux);
                if best.is_none_or(|b| cand < b) {
                    best = Some(cand);
                }
            }
        }
    }
    best.map(|(_, uy, ux)| (ux, uy))
}

fn findAiPlacementTile(
    world: &SimWorld,
    pid: PlayerId,
    kind: &str,
    wonderId: Option<&str>,
    anchor: (u32, u32),
) -> Option<(u32, u32)> {
    // Cidades novas nascem dentro da fronteira, tão longe das outras quanto o raio delas permite.
    const CITY_SPACING: i32 = 17;
    let isCity = kind == "city_center";
    let ours = |(x, y): (u32, u32)| world.territory.ownerAtTile(x, y) == Some(pid);
    // Uma cidade só cabe dentro do império: a busca vai até o tile mais distante dele.
    let radii = if isCity {
        let width = world.map.width;
        let border = (0u32..).zip(world.territory.owners()).filter(|(_, owner)| **owner == Some(pid));
        CITY_SPACING..=border.map(|(i, _)| (i % width).abs_diff(anchor.0).max((i / width).abs_diff(anchor.1)) as i32).max().unwrap_or(0)
    } else {
        2..=14
    };
    let hasRoom = |(x, y): (u32, u32)| {
        world.cities.iter().filter(|c| c.owner == pid).all(|c| {
            let (dx, dy) = (x as i32 - c.centerTile.0 as i32, y as i32 - c.centerTile.1 as i32);
            dx * dx + dy * dy >= CITY_SPACING * CITY_SPACING
        }) && (0..49).filter(|i| world.isTileWalkable((x + i % 7).saturating_sub(2), (y + i / 7).saturating_sub(2))).count() >= 40
    };
    for r in radii {
        for dy in -r..=r {
            for dx in -r..=r {
                if dx.abs().max(dy.abs()) != r {
                    continue;
                }
                let nx = anchor.0 as i32 + dx;
                let ny = anchor.1 as i32 + dy;
                if nx < 1 || ny < 1 {
                    continue;
                }
                let tile = (nx as u32, ny as u32);
                if isCity && !(ours(tile) && hasRoom(tile)) {
                    continue;
                }
                if world.canPlaceBuilding(pid, kind, tile, wonderId) {
                    // Mantém uma margem de 1 tile entre prédios da IA para não bloquear unidades.
                    let distOk = world.buildings.iter().all(|b| {
                        b.centerPos().distance(Vec2Fx::tileCenter(tile.0, tile.1)) >= Fx::from_num(3)
                    });
                    if distOk || r >= 8 {
                        return Some(tile);
                    }
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::{GameData, ResourceBundle};
    use crate::map::MapGrid;
    use crate::save::{deserializeWorld, serializeWorld};

    /// A IA joga com qualquer povo e treina a unidade própria dele; a partida salva continua igual.
    #[test]
    fn aiTrainsTheUniqueUnitOfEveryNation() {
        let data = GameData::loadDefault();
        for nation in &data.nations {
            let map = MapGrid::generate(crate::mapgen::MapKind::Plains, 96, 96, 42);
            let mut world = SimWorld::newMatchWithAi(map, data.clone(), "roma", &nation.id, AiDifficulty::Hard);
            world.players[1].age = 1;
            let hasUnique = |world: &SimWorld| {
                world.units.iter().any(|u| u.owner == PlayerId(1) && u.kind == nation.uniqueUnitId)
            };
            while world.tick < 12_000 && !hasUnique(&world) {
                if world.tick % 200 == 0 {
                    world.players[1].resources = ResourceBundle { food: 900, wood: 900, metal: 900, wealth: 900, knowledge: 900 };
                }
                world.step(&[]);
            }
            assert!(hasUnique(&world), "{} nunca treinou {}", nation.id, nation.uniqueUnitId);

            let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), data.clone()).unwrap();
            for w in [&mut world, &mut loaded] {
                for _ in 0..200 {
                    w.step(&[]);
                }
            }
            assert_eq!(loaded.checksum(), world.checksum(), "{}", nation.id);
        }
    }
}
