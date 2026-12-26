use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::hash::{Hash, Hasher};

use serde::{Deserialize, Serialize};

use crate::TICKS_PER_SECOND;
use crate::ai::{AiDifficulty, decideAiCommands};
use crate::combat::{Stance, 
    CombatEvent, buildingCounterMultiplierPct, canCaptureCities, computeDamage, counterMultiplierPct,
};
use crate::command::{BuildingId, CityId, Command, PlayerId, SiteId, UnitId};
use crate::data::{
    BuildingDef, CommandAura, EmpireBonus, FormationKind, GameData, LIBRARY, MovementDomain, NationDef, ResourceBundle, ResourceKind, TechEffect,
    UnitClass, UnitDef,
};
use crate::exchange::Prices;
use crate::formation::{Role, battleOrder, looseSpots};
use crate::map::{MapGrid, TerrainType};
use crate::mapgen::capitalAnchors;
use crate::math::{Fx, Vec2Fx, fxFromHundredths, fxSerde};
use crate::pathfinding::{
    FlowFieldCache, Ground, isDomainTilePassable, snapDomainWalkable, snapWalkable,
};
use crate::roads::Road;
use crate::sites::{Boon, Site, TOWN_VISION, TRADING_POST};
use crate::streets::Street;
use crate::territory::{City, FogState, FogTrail, TerritoryMap, updateFog};
use crate::trade::TradeRoute;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum WorkAnim {
    #[default]
    None,
    Farming,
    Chopping,
    Mining,
    Building,
    Market,
    Working,
    Teaching,
    Learning,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum UnitOrder {
    Idle,
    Move { target: Vec2Fx },
    AttackUnit(UnitId),
    AttackBuilding(BuildingId),
    Gather { resource: ResourceKind, tile: (u32, u32), building: Option<BuildingId> },
    Build(BuildingId),
    Repair(BuildingId),
    /// Vai e volta entre os dois mercados de `Unit::route`.
    Trade,
    /// O Mercador vai a um recurso exclusivo ou a uma cidade independente e se estabelece ali.
    Settle(SiteId),
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Unit {
    pub id: UnitId,
    pub owner: PlayerId,
    pub kind: String,
    pub class: UnitClass,
    #[serde(default)]
    pub domain: MovementDomain,
    pub pos: Vec2Fx,
    /// Posição no tick anterior; a renderização interpola entre `prevPos` e `pos`.
    pub prevPos: Vec2Fx,
    /// Direção de olhar normalizada (para orientar o modelo low-poly).
    pub facing: Vec2Fx,
    /// Campo legado de compatibilidade para a fase 0/1 (reflete o destino de `Move`).
    pub target: Option<Vec2Fx>,
    /// Tiles por segundo.
    #[serde(with = "fxSerde")]
    pub speed: Fx,
    pub hp: i32,
    pub maxHp: i32,
    pub attack: i32,
    pub armor: i32,
    #[serde(with = "fxSerde")]
    pub range: Fx,
    pub attackCooldown: u32,
    pub attackCooldownMax: u32,
    pub visionTiles: u32,
    pub order: UnitOrder,
    pub formation: FormationKind,
    pub eraTier: u8,
    pub inEnemyTerritory: bool,
    /// Em solo inimigo, mas livre do atrito por uma carruagem de suprimentos próxima.
    #[serde(default)]
    pub supplied: bool,
    pub attritionTimer: u32,
    /// Estado visual determinístico do trabalho do cidadão (arar, cortar, minerar, construir).
    pub workAnim: WorkAnim,
    /// Contador de ciclo de coleta (usado por lenhadores para levar toras à madeireira).
    pub workCycle: u32,
    /// Quando verdadeiro, o lenhador está levando madeira da floresta até a madeireira associada.
    pub returningToDropoff: bool,
    /// Tarefas dadas com Shift, feitas em ordem depois da atual.
    #[serde(default)]
    pub tasks: Vec<Command>,
    /// Tempo de trabalho que falta numa coleta vinda da fila antes de passar à próxima tarefa.
    #[serde(default)]
    pub taskGather: Option<u32>,
    /// Ponto clicado da marcha atual; o destino de fato pode ser uma vaga ao lado dele.
    #[serde(default)]
    pub waypoint: Option<Vec2Fx>,
    /// A marcha atual saiu da fila.
    #[serde(default)]
    pub waypointQueued: bool,
    /// Velocidade do grupo que recebeu a ordem atual, a do mais lento, em centésimos de tile por segundo;
    /// 0 é a da própria unidade.
    #[serde(default)]
    pub pace: i32,
    /// Vai sozinha de um ponto inexplorado a outro, até receber uma ordem ou acabar o mapa.
    #[serde(default)]
    pub exploring: bool,
    /// A construção que ataca foi escolhida por ela mesma, e não por uma ordem. Só vale com `AttackBuilding`.
    #[serde(default)]
    pub raiding: bool,
    #[serde(default)]
    pub stance: Stance,
    /// De onde saiu para lutar por conta própria; na defesa, é para lá que volta. Qualquer ordem o apaga.
    #[serde(default)]
    pub post: Option<Vec2Fx>,
    /// General a cujo grupo a unidade pertence.
    #[serde(default)]
    pub commander: Option<UnitId>,
    /// Tipo de quem lhe dá agora os bônus de comando, General ou Imperador: o que ela segue, se estiver por
    /// perto, ou ela mesma.
    #[serde(default)]
    pub officer: Option<String>,
    /// O líder histórico que o Imperador é.
    #[serde(default)]
    pub name: Option<String>,
    /// Só nas carruagens de comércio.
    #[serde(default)]
    pub route: Option<TradeRoute>,
}

impl Unit {
    /// Ataca uma construção por conta própria.
    pub fn isRaiding(&self) -> bool {
        self.raiding && matches!(self.order, UnitOrder::AttackBuilding(_))
    }

    /// Volta ao posto depois de uma luta que começou sozinha.
    pub fn isReturning(&self) -> bool {
        self.stance == Stance::Defend && matches!(self.order, UnitOrder::Move { target } if self.post == Some(target))
    }

    /// Até onde, em volta do posto, procura sozinha o que atacar. Parada, só o que a arma alcança.
    fn aggroRadius(&self) -> Fx {
        if self.stance == Stance::Hold { self.range } else { Fx::from_num(AGGRO_RADIUS).max(self.range) }
    }

    /// Sem ordem de ninguém a cumprir.
    pub fn isAvailable(&self) -> bool {
        self.order == UnitOrder::Idle || self.isRaiding()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Demolition {
    pub remainingTicks: u32,
    pub totalTicks: u32,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TrainOrder {
    pub unitKind: String,
    pub remainingTicks: u32,
    pub totalTicks: u32,
}

/// Maior vão entre prédios, em tiles, que conta como cantinho fechado e não como passagem.
const NOOK: usize = 8;

/// Até onde vai a fronteira do império, em % do alcance de cada cidade. A sobra além das cidades é o
/// espaço para fundar as próximas sem amontoá-las.
const EMPIRE_REACH_PCT: u32 = 125;

/// Rendimento, em %, de quem trabalha numa mina ou madeireira fora do alcance das cidades, mas ainda
/// no império, e fora do império.
const OUTSIDE_CITY_PCT: i32 = 100 - 15;
const OUTSIDE_EMPIRE_PCT: i32 = 100 - 33;

/// Até onde, em tiles, uma unidade militar parada procura sozinha o que atacar, se o seu alcance não for maior.
const AGGRO_RADIUS: i32 = 7;
/// Quanto, em tiles, o alvo de quem está na defesa pode fugir além desse raio antes de ela desistir e voltar.
const DEFEND_LEASH: i32 = 3;
/// Folga do golpe, em centésimos de tile, além do alcance da arma, contra unidades e contra construções.
const UNIT_REACH: i32 = 25;
const BUILDING_REACH: i32 = 45;
/// Quanto ela aceita andar, em tiles, para chegar a uma construção: não dá a volta num rio por causa de uma.
const RAID_WALK: i32 = 2 * AGGRO_RADIUS;
/// Velocidade dos barcos das tropas, igual para todas, em centésimos de tile por segundo.
const BOAT_SPEED: i32 = 240;
/// Quanto da velocidade sobra a quem atravessa um rio a pé, em %.
const WADE_PCT: i32 = 50;
/// Até onde do mar se pode fundar a primeira cidade em outra terra, em tiles.
const LANDFALL_REACH: i32 = 6;
/// A que distância do centro de uma cidade sem vida, em tiles, as tropas a conquistam.
const CAPTURE_RADIUS: i32 = 5;

/// A que distância do alcance da arma, em tiles, quem foi mandado atacar em grupo deixa o passo comum e
/// avança na própria velocidade.
const CHARGE_TILES: i32 = 6;

/// Tarefas que um cidadão guarda na fila.
const TASK_LIMIT: usize = 20;
/// Quanto dura uma coleta com outra tarefa atrás dela.
const TASK_GATHER_TICKS: u32 = 30 * TICKS_PER_SECOND;

/// Unidades que uma construção aceita na fila de treino, contando a atual.
const TRAIN_QUEUE_LIMIT: usize = 10;

/// Pesquisas que uma Biblioteca aceita na fila, contando a atual.
const RESEARCH_QUEUE_LIMIT: usize = 6;

/// Pesquisa ou avanço de era em andamento numa Biblioteca.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ResearchOrder {
    /// Id da tecnologia ou da era.
    pub id: String,
    pub remainingTicks: u32,
    pub totalTicks: u32,
    /// O que custou ao entrar na fila: os descontos podem mudar até ela ser cancelada. Os saves
    /// antigos não têm.
    #[serde(default)]
    pub paid: Option<ResourceBundle>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Building {
    pub id: BuildingId,
    pub owner: PlayerId,
    pub kind: String,
    pub wonderId: Option<String>,
    /// Canto superior-esquerdo `(tx, ty)` ocupado pela construção.
    pub tile: (u32, u32),
    pub footprint: u32,
    pub hp: i32,
    pub maxHp: i32,
    pub armor: i32,
    pub buildProgress: u32,
    pub buildRequired: u32,
    /// Máximo de trabalhadores permitidos nesta construção (dinâmico na Madeireira conforme a mata próxima).
    #[serde(default)]
    pub workerSlots: u32,
    pub trainQueue: Vec<TrainOrder>,
    /// Ponto de encontro das unidades treinadas aqui.
    #[serde(default)]
    pub rallyPoint: Option<Vec2Fx>,
    /// Tipo de construção cujas vagas livres os cidadãos treinados aqui vão ocupar.
    #[serde(default)]
    pub autoRally: Option<String>,
    #[serde(default)]
    pub researchQueue: Vec<ResearchOrder>,
    /// Demolição em curso; enquanto dura, treino e pesquisa ficam parados.
    #[serde(default)]
    pub demolition: Option<Demolition>,
    pub attackCooldown: u32,
    pub cityId: Option<CityId>,
    /// Construção principal que veio de uma conquista: não faz nada até o dono reativá-la.
    #[serde(default)]
    pub disabled: bool,
    /// Quem ergueu a construção, se ela foi conquistada: a arquitetura continua a do povo de origem.
    #[serde(default)]
    pub founder: Option<PlayerId>,
}

impl Building {
    pub fn isComplete(&self) -> bool {
        self.buildProgress >= self.buildRequired
    }

    /// Pronta, de pé e em funcionamento.
    pub fn isActive(&self) -> bool {
        self.isComplete() && self.hp > 0 && !self.disabled
    }

    pub fn centerPos(&self) -> Vec2Fx {
        let half = Fx::from_num(self.footprint) / Fx::from_num(2);
        Vec2Fx::new(Fx::from_num(self.tile.0) + half, Fx::from_num(self.tile.1) + half)
    }

    pub fn centerTile(&self) -> (u32, u32) {
        (self.tile.0 + self.footprint / 2, self.tile.1 + self.footprint / 2)
    }

    pub fn occupiesTile(&self, tx: u32, ty: u32) -> bool {
        tx >= self.tile.0
            && tx < self.tile.0 + self.footprint
            && ty >= self.tile.1
            && ty < self.tile.1 + self.footprint
    }

    /// Distância aproximada de um ponto até a borda do footprint.
    pub fn edgeDistance(&self, p: Vec2Fx) -> Fx {
        let minX = Fx::from_num(self.tile.0);
        let maxX = Fx::from_num(self.tile.0 + self.footprint);
        let minY = Fx::from_num(self.tile.1);
        let maxY = Fx::from_num(self.tile.1 + self.footprint);
        let cx = p.x.clamp(minX, maxX);
        let cy = p.y.clamp(minY, maxY);
        p.distance(Vec2Fx::new(cx, cy))
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PlayerState {
    pub id: PlayerId,
    pub nationId: String,
    pub age: u8,
    pub resources: ResourceBundle,
    /// Taxa efetiva atual (por minuto), já cortada no limite do recurso (ver `Production::total`).
    pub gatherRates: ResourceBundle,
    /// Limite de coleta por minuto (escala com cidades, Comércio e maravilhas).
    pub commerceCap: i32,
    /// Limite de cada recurso: o geral mais o que Moinhos, Serrarias e Fundições acrescentam.
    #[serde(default)]
    pub resourceCaps: ResourceBundle,
    /// Acumuladores fracionários (em 1/60 de recurso) para converter taxa/min em inteiros sem perda.
    gatherAccum: ResourceBundle,
    pub researchedTechs: BTreeSet<String>,
    pub wondersBuilt: Vec<String>,
    /// Tipos das construções principais ativas; sai de `buildings` (ver `refreshPrincipals`).
    #[serde(skip)]
    pub principals: Vec<String>,
    #[serde(with = "crate::pack::tiles")]
    pub fog: Vec<FogState>,
    #[serde(skip)]
    fogTrail: FogTrail,
    /// Muda quando algum tile da névoa muda.
    pub fogVersion: u64,
    pub citiesFounded: u32,
    /// Imperadores que já assumiram, em ordem.
    #[serde(default)]
    pub rulers: Vec<String>,
    pub mapRevealed: bool,
    /// Se preenchido, este jogador é controlado pela IA determinística da fase 8.
    pub aiDifficulty: Option<AiDifficulty>,
    /// Quem tomou a última cidade deste império, tirando-o da partida.
    #[serde(default)]
    pub defeatedBy: Option<PlayerId>,
    /// O que os recursos exclusivos e as cidades independentes lhe dão; sai de `SimWorld::sites`.
    #[serde(skip)]
    pub boon: Boon,
}

impl PlayerState {
    pub fn new(id: PlayerId, nationId: impl Into<String>, mapWidth: u32, mapHeight: u32) -> Self {
        Self {
            id,
            nationId: nationId.into(),
            age: 0,
            resources: ResourceBundle::ZERO,
            gatherRates: ResourceBundle::ZERO,
            commerceCap: 90,
            resourceCaps: ResourceBundle::ZERO,
            gatherAccum: ResourceBundle::ZERO,
            researchedTechs: BTreeSet::new(),
            wondersBuilt: Vec::new(),
            principals: Vec::new(),
            fog: vec![FogState::Unexplored; (mapWidth * mapHeight) as usize],
            fogTrail: FogTrail::default(),
            fogVersion: 1,
            citiesFounded: 0,
            rulers: Vec::new(),
            mapRevealed: false,
            aiDifficulty: None,
            defeatedBy: None,
            boon: Boon::default(),
        }
    }

    pub fn nation<'a>(&self, data: &'a GameData) -> Option<&'a NationDef> {
        data.nation(&self.nationId)
    }

    pub(crate) fn principalDefs<'a>(&'a self, data: &'a GameData) -> impl Iterator<Item = &'a BuildingDef> {
        self.principals.iter().filter_map(|id| data.building(id))
    }

    /// Soma de um bônus das construções principais ativas.
    fn principalSum(&self, data: &GameData, bonus: impl Fn(&EmpireBonus) -> i32) -> i32 {
        self.principalDefs(data).map(|d| bonus(&d.empire)).sum()
    }

    pub fn borderRadiusBonus(&self, data: &GameData) -> u32 {
        let mut bonus = self.nation(data).map_or(0, |n| n.borderRadiusBonus);
        bonus += self.principalDefs(data).map(|d| d.empire.borderRadius).sum::<u32>();
        bonus += data.age(self.age).map_or(0, |a| a.borderBonus);
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                bonus += t.borderBonus;
                if let TechEffect::BorderRadiusBonus(b) = t.effect {
                    bonus += b;
                }
            }
        }
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                bonus += w.borderBonus;
            }
        }
        bonus
    }

    pub fn effectiveCommerceCap(&self, data: &GameData, cityCount: usize) -> i32 {
        let mut cap = 40 + (cityCount.max(1) as i32) * 55;
        if let Some(n) = self.nation(data) {
            cap += n.commerceCapBonus;
        }
        cap += self.principalSum(data, |e| e.commerceCap);
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::CommerceCapBonus(b) = t.effect {
                    cap += b;
                }
            }
        }
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                cap += w.commerceCapBonus;
            }
        }
        cap
    }

    pub fn techDiscountPct(&self, data: &GameData) -> i32 {
        let mut pct = self.nation(data).map_or(0, |n| n.techCostDiscountPct);
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::TechDiscountPct(b) = t.effect {
                    pct += b;
                }
            }
        }
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                pct += w.techDiscountPct;
            }
        }
        pct += self.boon.techDiscountPct;
        pct.min(60)
    }

    pub fn wonderDiscountPct(&self, data: &GameData) -> i32 {
        self.nation(data).map_or(0, |n| n.wonderCostDiscountPct).min(50)
    }

    /// Bônus das técnicas do Moinho, da Serraria ou da Fundição para um recurso.
    pub(crate) fn resourceTechPct(&self, data: &GameData, resource: ResourceKind) -> i32 {
        self.researchedTechs
            .iter()
            .filter_map(|id| match data.tech(id)?.effect {
                TechEffect::ResourceRatePct(r, pct) if r == resource => Some(pct),
                _ => None,
            })
            .sum()
    }

    /// Pesquisas da Biblioteca já feitas: só elas contam para avançar de era.
    pub fn libraryTechs(&self, data: &GameData) -> usize {
        self.researchedTechs.iter().filter(|id| data.tech(id).is_some_and(|t| t.building == LIBRARY)).count()
    }

    pub fn gatherBonusPct(&self, data: &GameData, resource: ResourceKind) -> i32 {
        let mut pct = 0;
        if let Some(n) = self.nation(data) {
            pct += n.gatherBonusPct(resource);
        }
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::GatherRatePct(b) = t.effect {
                    pct += b;
                }
            }
        }
        pct += self.resourceTechPct(data, resource) + self.boon.gatherPct(resource);
        for d in self.principalDefs(data) {
            pct += d.empire.gatherPct;
            if d.producesResource == Some(resource) {
                pct += d.empire.resourcePct;
            }
        }
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                match resource {
                    ResourceKind::Food => pct += w.foodGatherBonusPct,
                    ResourceKind::Wealth => pct += w.wealthGatherBonusPct,
                    _ => {}
                }
            }
        }
        pct
    }

    pub fn passiveKnowledgePerMin(&self, data: &GameData) -> i32 {
        let mut total = 0;
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                total += w.passiveKnowledgePerMin;
            }
        }
        total
    }

    pub fn militaryAttackBonusPct(&self, data: &GameData) -> i32 {
        let mut pct = data.age(self.age).map_or(0, |a| a.unitAttackBonusPct) + self.principalSum(data, |e| e.attackPct);
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::MilitaryAttackPct(b) = t.effect {
                    pct += b;
                }
            }
        }
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                pct += w.militaryAttackBonusPct;
            }
        }
        pct
    }

    /// Ataque, em %, e armadura que as construções militares pesquisaram para uma classe de tropa.
    pub fn troopBonus(&self, data: &GameData, class: UnitClass) -> (i32, i32) {
        self.researchedTechs.iter().fold((0, 0), |(attack, armor), id| {
            match data.tech(id).map(|t| &t.effect) {
                Some(TechEffect::Troops { class: c, attackPct, armor: a }) if *c == class => (attack + attackPct, armor + a),
                _ => (attack, armor),
            }
        })
    }

    /// Soma dos níveis de fé pesquisados no Templo: vida das unidades e atrito dos invasores, em %.
    pub fn faithPct(&self, data: &GameData) -> (i32, i32) {
        self.researchedTechs.iter().fold((0, 0), |(hp, attrition), id| {
            match data.tech(id).map(|t| &t.effect) {
                Some(TechEffect::Faith { hpPct, attritionPct }) => (hp + hpPct, attrition + attritionPct),
                _ => (hp, attrition),
            }
        })
    }

    pub fn militaryHpBonusPct(&self, data: &GameData, class: UnitClass) -> i32 {
        let mut pct = data.age(self.age).map_or(0, |a| a.unitHpBonusPct)
            + self.faithPct(data).0
            + self.principalSum(data, |e| e.hpPct);
        pct += self.nation(data).map_or(0, |n| n.troopBonus(class).0) + self.boon.troop(class).hpPct;
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::MilitaryHpPct(b) = t.effect {
                    pct += b;
                }
            }
        }
        pct
    }

    /// O que um General ou Imperador (`officer`) deste império dá às tropas, com as pesquisas do Castelo.
    pub fn commandAura(&self, data: &GameData, officer: &str) -> Option<CommandAura> {
        let mut aura = data.unit(officer)?.command?;
        for id in &self.researchedTechs {
            if let Some(TechEffect::Command { troops, hpPct, attritionPct, speedPct }) = data.tech(id).map(|t| &t.effect) {
                aura.troops += troops;
                aura.hpPct += hpPct;
                aura.attritionPct += attritionPct;
                aura.speedPct += speedPct;
            }
        }
        Some(aura)
    }

    /// `officer` soma a parte de quem comanda. O teto garante que só a carruagem elimina o atrito.
    pub fn attritionReductionPct(&self, data: &GameData, officer: Option<&str>) -> i32 {
        let mut pct = self.nation(data).map_or(0, |n| n.attritionReductionPct);
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::AttritionReductionPct(b) = t.effect {
                    pct += b;
                }
            }
        }
        pct += officer.and_then(|o| self.commandAura(data, o)).map_or(0, |a| a.attritionPct);
        pct += self.boon.attritionReductionPct;
        pct.min(85)
    }

    pub fn enemyAttritionBonusPct(&self, data: &GameData) -> i32 {
        let mut pct = self.faithPct(data).1 + self.principalSum(data, |e| e.attritionPct);
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::EnemyAttritionPct(b) = t.effect {
                    pct += b;
                }
            }
        }
        for wId in &self.wondersBuilt {
            if let Some(w) = data.wonder(wId) {
                pct += w.enemyAttritionBonusPct;
            }
        }
        pct
    }

    pub fn visionBonus(&self, data: &GameData) -> u32 {
        let mut bonus = 0;
        for techId in &self.researchedTechs {
            if let Some(t) = data.tech(techId) {
                if let TechEffect::VisionBonus(b) = t.effect {
                    bonus += b;
                }
            }
        }
        bonus
    }

    /// Vida, ataque e armadura. `officer` soma a vida e a armadura dadas por quem comanda.
    pub fn effectiveUnitStats(&self, data: &GameData, def: &UnitDef, officer: Option<&str>) -> (i32, i32, i32) {
        if def.class == UnitClass::Citizen {
            // A fé e o Templo Supremo valem para todos; eras e pesquisas militares, só para as tropas.
            let pct = 100 + self.faithPct(data).0 + self.principalSum(data, |e| e.hpPct);
            return (def.hp * pct / 100, def.attack, def.armor);
        }
        let (command, commandArmor) =
            officer.and_then(|o| self.commandAura(data, o)).map_or((0, 0), |a| (a.hpPct, a.armor));
        let hpPct = 100 + self.militaryHpBonusPct(data, def.class) + command;
        let (troopAttack, troopArmor) = self.troopBonus(data, def.class);
        let nationAttack = self.nation(data).map_or(0, |n| n.troopBonus(def.class).1);
        let boon = self.boon.troop(def.class);
        let atkPct = 100 + self.militaryAttackBonusPct(data) + troopAttack + nationAttack + boon.attackPct;
        let hp = (def.hp * hpPct) / 100;
        let atk = (def.attack * atkPct) / 100;
        let armor = def.armor + i32::from(self.age) + troopArmor + commandArmor + boon.armor;
        (hp, atk, armor)
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SimWorld {
    pub tick: u64,
    pub map: MapGrid,
    #[serde(skip, default = "GameData::loadDefault")]
    pub data: GameData,
    pub players: Vec<PlayerState>,
    /// Sempre em ordem crescente de id, mantendo a iteração determinística.
    pub units: Vec<Unit>,
    pub buildings: Vec<Building>,
    pub cities: Vec<City>,
    pub territory: TerritoryMap,
    pub combatEvents: Vec<CombatEvent>,
    pub winner: Option<PlayerId>,
    /// Preços da compra e venda nos mercados, os mesmos para todos.
    #[serde(default)]
    pub prices: Prices,
    /// Estradas que as carruagens de comércio abriram.
    #[serde(default)]
    pub roads: Vec<Road>,
    /// Recursos exclusivos e cidades independentes.
    #[serde(default)]
    pub sites: Vec<Site>,
    /// Muda quando algum trecho de estrada aparece ou some.
    #[serde(skip)]
    pub roadVersion: u64,
    /// `streetPlan` da última conferência das estradas.
    #[serde(skip)]
    pub(crate) roadsCheckedAt: Option<u64>,
    /// Ruas das cidades, traçadas para `streetsPlannedAt` (ver `refreshStreets`).
    #[serde(skip)]
    pub(crate) streets: Vec<Street>,
    #[serde(skip)]
    pub(crate) streetsPlannedAt: Option<u64>,
    /// As de cada cidade, com o resumo do que as define (ver `planStreets`).
    #[serde(skip)]
    pub(crate) cityStreets: BTreeMap<CityId, (u64, Vec<Street>)>,
    /// Próximo ponto de cada carruagem de comércio, refeito a cada tick.
    #[serde(skip)]
    pub(crate) wagonGoals: BTreeMap<UnitId, Vec2Fx>,
    /// Quem tem um Estaleiro pronto, refeito no começo de cada tick.
    #[serde(skip)]
    pub(crate) sailors: Vec<PlayerId>,
    #[serde(skip)]
    pub(crate) flowCache: FlowFieldCache,
    #[serde(skip)]
    pub(crate) blockedTiles: Vec<bool>,
    pub buildingVersion: u64,
    nextUnitId: u32,
    nextBuildingId: u32,
    nextCityId: u32,
}

impl SimWorld {
    /// Mundo mínimo sem cidades/jogadores extras (usado pelos testes da fase 0/1).
    pub fn new(map: MapGrid) -> Self {
        let data = GameData::loadDefault();
        let (w, h) = (map.width, map.height);
        let players = vec![PlayerState::new(PlayerId(0), "roma", w, h)];
        Self {
            tick: 0,
            map,
            data,
            players,
            units: Vec::new(),
            buildings: Vec::new(),
            cities: Vec::new(),
            territory: TerritoryMap::new(w, h),
            combatEvents: Vec::new(),
            winner: None,
            prices: Prices::default(),
            roads: Vec::new(),
            sites: Vec::new(),
            roadVersion: 0,
            roadsCheckedAt: None,
            streets: Vec::new(),
            streetsPlannedAt: None,
            cityStreets: BTreeMap::new(),
            wagonGoals: BTreeMap::new(),
            sailors: Vec::new(),
            flowCache: FlowFieldCache::default(),
            blockedTiles: vec![false; (w * h) as usize],
            buildingVersion: 1,
            nextUnitId: 0,
            nextBuildingId: 0,
            nextCityId: 0,
        }
    }

    /// Cria uma partida entre duas civilizações (inimigo passivo por padrão para testes).
    pub fn newMatch(
        map: MapGrid,
        data: GameData,
        player0Nation: &str,
        player1Nation: &str,
    ) -> Self {
        Self::newMatchWithAi(map, data, player0Nation, player1Nation, AiDifficulty::Passive)
    }

    /// Cria uma partida completa com IA configurável para o oponente (`PlayerId(1)`).
    pub fn newMatchWithAi(
        map: MapGrid,
        data: GameData,
        player0Nation: &str,
        player1Nation: &str,
        enemyAi: AiDifficulty,
    ) -> Self {
        let sites = capitalAnchors(map.width, map.height);
        Self::newMatchAmong(map, data, &[player0Nation, player1Nation], &sites, enemyAi)
    }

    /// Cria uma partida em que todos lutam contra todos: `PlayerId(0)` e um oponente da IA para cada uma das outras
    /// civilizações, com as capitais perto de `sites` (ver `startSites`).
    pub fn newMatchAmong(map: MapGrid, data: GameData, nations: &[&str], sites: &[(u32, u32)], enemyAi: AiDifficulty) -> Self {
        let (w, h) = (map.width, map.height);
        let mut world = Self::new(map);
        world.data = data;
        world.players = (0u8..)
            .zip(nations)
            .map(|(i, nation)| {
                let mut p = PlayerState::new(PlayerId(i), *nation, w, h);
                let (basic, rare) = if i == 0 { (260, 140) } else { (220, 120) };
                p.resources = ResourceBundle { food: basic, wood: basic, metal: rare, wealth: rare, knowledge: 0 };
                p.aiDifficulty = (i > 0).then_some(enemyAi);
                p
            })
            .collect();

        // Encontra locais passáveis e espaçosos perto do lugar de cada capital. Todas nascem antes do resto: a
        // cidade inicial de cada império tem o número dele (ver `isFoundingCity`).
        let capitals: Vec<(PlayerId, (u32, u32))> =
            world.players.iter().zip(sites).map(|(p, &site)| (p.id, world.findSpaciousCapitalSite(site))).collect();
        for &(owner, site) in &capitals {
            world.spawnCompletedBuilding(owner, "city_center", site, None);
        }
        world.recomputeTerritory();

        // Estruturas iniciais perto de cada capital: Fazenda e Biblioteca e, nas da IA, uma Torre.
        let mut farms = Vec::new();
        for &(owner, (x, y)) in &capitals {
            let human = owner == PlayerId(0);
            let farm = if human { (x + 4, y.saturating_sub(2)) } else { (x.saturating_sub(4), y + 2) };
            let farm = world.findBuildSiteNear(farm, 2);
            farms.push((farm, world.spawnCompletedBuilding(owner, "farm", farm, None)));
            let library = if human { (x.saturating_sub(3), y + 3) } else { (x + 4, y) };
            let library = world.findBuildSiteNear(library, 2);
            world.spawnCompletedBuilding(owner, LIBRARY, library, None);
            if !human {
                let tower = world.findBuildSiteNear((x.saturating_sub(3), y + 4), 1);
                world.spawnCompletedBuilding(owner, "tower", tower, None);
            }
        }
        world.recomputeTerritory();

        // Cidadãos iniciais, o primeiro já na fazenda, e uma pequena força para explorar, testar formações e combate.
        for (&(owner, (x, y)), (farm, farmId)) in capitals.iter().zip(farms) {
            let center = Vec2Fx::tileCenter(x + 1, y + 1);
            let human = owner == PlayerId(0);
            let extra = world.player(owner).and_then(|p| p.nation(&world.data)).map_or(0, |n| n.extraStartingCitizens);
            for i in 0..if human { 3 + extra } else { 2 } {
                let across = i as i32 - i32::from(human);
                let spawn = snapWalkable(
                    &world.map,
                    &world.blockedTiles,
                    Vec2Fx::new(center.x + Fx::from_num(across), center.y + Fx::from_num(3)),
                );
                let uid = world.spawnUnitInternal(owner, "citizen", spawn);
                if let (0, Some(_), Some(u)) = (i, farmId, world.unitMut(uid)) {
                    u.order = UnitOrder::Gather { resource: ResourceKind::Food, tile: farm, building: farmId };
                }
            }
            world.spawnEscort(owner, center);
        }
        world.populateSites();

        world.refreshAllFog();
        world
    }

    /// Guarnição inicial, em fila na frente da capital, sem ninguém sobre as construções.
    fn spawnEscort(&mut self, owner: PlayerId, center: Vec2Fx) {
        for (i, kind) in ["infantry", "infantry", "archer", "cavalry"].into_iter().enumerate() {
            let wanted = Vec2Fx::new(center.x + Fx::from_num(i as i32 - 1), center.y + Fx::from_num(5));
            let spawn = self.openGroundNear(wanted);
            self.spawnUnitInternal(owner, kind, spawn);
        }
    }

    /// Centro do tile livre mais próximo de `pos`: pisável, sem construção (nem fazenda) e sem unidade.
    pub(crate) fn openGroundNear(&self, pos: Vec2Fx) -> Vec2Fx {
        let (cx, cy) = self.posToTile(pos);
        let open = |tx: i32, ty: i32| {
            tx >= 0 && ty >= 0 && {
                let tile = (tx as u32, ty as u32);
                self.isTileWalkable(tile.0, tile.1)
                    && self.buildingAtTile(tile.0, tile.1).is_none()
                    && self.units.iter().all(|u| self.posToTile(u.pos) != tile)
            }
        };
        (0..=20i32)
            .flat_map(|r| (-r..=r).flat_map(move |dy| (-r..=r).map(move |dx| (r, dx, dy))))
            .filter(|&(r, dx, dy)| dx.abs().max(dy.abs()) == r)
            .map(|(_, dx, dy)| (cx as i32 + dx, cy as i32 + dy))
            .find(|&(tx, ty)| open(tx, ty))
            .map_or(pos, |(tx, ty)| Vec2Fx::tileCenter(tx as u32, ty as u32))
    }

    pub fn player(&self, id: PlayerId) -> Option<&PlayerState> {
        self.players.iter().find(|p| p.id == id)
    }

    pub fn playerMut(&mut self, id: PlayerId) -> Option<&mut PlayerState> {
        self.players.iter_mut().find(|p| p.id == id)
    }

    pub fn unit(&self, id: UnitId) -> Option<&Unit> {
        self.units.binary_search_by_key(&id, |u| u.id).ok().map(|i| &self.units[i])
    }

    pub(crate) fn unitMut(&mut self, id: UnitId) -> Option<&mut Unit> {
        self.units.binary_search_by_key(&id, |u| u.id).ok().map(|i| &mut self.units[i])
    }

    pub fn building(&self, id: BuildingId) -> Option<&Building> {
        self.buildings.binary_search_by_key(&id, |b| b.id).ok().map(|i| &self.buildings[i])
    }

    pub fn buildingAtTile(&self, tx: u32, ty: u32) -> Option<&Building> {
        self.buildings.iter().find(|b| b.occupiesTile(tx, ty))
    }

    pub fn city(&self, id: CityId) -> Option<&City> {
        self.cities.iter().find(|c| c.id == id)
    }

    pub fn cityCount(&self, owner: PlayerId) -> usize {
        self.cities.iter().filter(|c| c.owner == owner).count()
    }

    /// Construções do tipo, prontas ou em obras. As desativadas não contam para os limites.
    pub fn buildingCountOfKind(&self, owner: PlayerId, kind: &str) -> u32 {
        self.buildings
            .iter()
            .filter(|b| b.owner == owner && b.kind == kind && !b.disabled)
            .count() as u32
    }

    /// Limite máximo desta construção para o jogador: escala com o número de cidades ou com o tamanho delas.
    pub fn buildingLimitFor(&self, owner: PlayerId, kind: &str) -> Option<u32> {
        let def = self.data.building(kind)?;
        if def.isPrincipal {
            return Some(1);
        }
        self.empireQuota(owner, kind).map(|(limit, _)| limit)
    }

    /// Quantas unidades deste tipo o jogador pode ter, pelas construções prontas que as treinam.
    pub fn unitLimitFor(&self, owner: PlayerId, kind: &str) -> Option<u32> {
        let def = self.data.unit(kind).filter(|d| d.maxPerTrainer > 0)?;
        let trainers = self.buildings.iter().filter(|b| b.owner == owner && b.kind == def.trainedAt && b.isComplete() && !b.disabled);
        Some(def.maxPerTrainer * trainers.count() as u32)
    }

    /// Unidades do tipo em campo e em treino.
    pub fn unitCountOfKind(&self, owner: PlayerId, kind: &str) -> u32 {
        let alive = self.units.iter().filter(|u| u.owner == owner && u.kind == kind).count();
        let training = self.buildings.iter().filter(|b| b.owner == owner).flat_map(|b| &b.trainQueue);
        (alive + training.filter(|t| t.unitKind == kind).count()) as u32
    }

    /// Quantos cidadãos estão atualmente designados para trabalhar nesta construção.
    pub fn buildingAssignedWorkers(&self, bid: BuildingId) -> u32 {
        self.units
            .iter()
            .filter(|u| matches!(u.order, UnitOrder::Gather { building: Some(id), .. } if id == bid))
            .count() as u32
    }

    /// Calcula as vagas de trabalhadores de uma construção (Madeireira escala com o tamanho da mata próxima).
    pub fn computeWorkerSlots(&self, kind: &str, tile: (u32, u32), footprint: u32) -> u32 {
        let base = self.data.building(kind).map_or(0, |d| d.maxWorkers);
        if kind != "lumber_camp" {
            return base;
        }
        let cx = (tile.0 + footprint / 2) as i32;
        let cy = (tile.1 + footprint / 2) as i32;
        let radius = 5i32;
        let mut forestTiles = 0u32;
        for dy in -radius..=radius {
            for dx in -radius..=radius {
                if dx * dx + dy * dy > radius * radius {
                    continue;
                }
                let nx = cx + dx;
                let ny = cy + dy;
                if nx >= 0 && ny >= 0 && self.map.tile(nx as u32, ny as u32) == Some(TerrainType::Forest) {
                    forestTiles += 1;
                }
            }
        }
        // 1 vaga base + 1 vaga a cada 5 tiles de floresta próxima (entre 1 e 5 lenhadores).
        (1 + forestTiles / 5).clamp(1, base.max(1))
    }

    pub fn isTileWalkable(&self, tx: u32, ty: u32) -> bool {
        if tx >= self.map.width || ty >= self.map.height {
            return false;
        }
        self.map.isPassableTile(tx, ty) && !self.blockedTiles[(ty * self.map.width + tx) as usize]
    }

    fn isRiver(&self, tx: u32, ty: u32) -> bool {
        self.map.tile(tx, ty) == Some(TerrainType::River)
    }

    pub fn isPosWalkable(&self, pos: Vec2Fx) -> bool {
        if self.map.width == 0 || self.map.height == 0 {
            return false;
        }
        let clamped = self.map.clampPoint(pos);
        let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, self.map.width as i32 - 1) as u32;
        let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, self.map.height as i32 - 1) as u32;
        self.isTileWalkable(tx, ty)
    }

    pub fn fogAtTile(&self, player: PlayerId, tx: u32, ty: u32) -> FogState {
        if tx >= self.map.width || ty >= self.map.height {
            return FogState::Unexplored;
        }
        self.player(player)
            .and_then(|p| p.fog.get((ty * self.map.width + tx) as usize).copied())
            .unwrap_or(FogState::Unexplored)
    }

    pub fn isPosVisibleTo(&self, player: PlayerId, pos: Vec2Fx) -> bool {
        let clamped = self.map.clampPoint(pos);
        let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, self.map.width as i32 - 1) as u32;
        let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, self.map.height as i32 - 1) as u32;
        self.fogAtTile(player, tx, ty) == FogState::Visible
    }

    pub fn isWonderClaimed(&self, wonderId: &str) -> bool {
        self.players.iter().any(|p| p.wondersBuilt.iter().any(|w| w == wonderId))
            || self.buildings.iter().any(|b| b.wonderId.as_deref() == Some(wonderId))
    }

    pub fn effectiveTechCost(&self, owner: PlayerId, techId: &str) -> Option<ResourceBundle> {
        let tech = self.data.tech(techId)?;
        let discount = self.player(owner)?.techDiscountPct(&self.data);
        Some(tech.cost.discounted(discount))
    }

    /// A construção de pesquisa, se for do jogador, estiver pronta e tiver vaga na fila.
    fn readyLibrary(&self, owner: PlayerId, building: BuildingId) -> Option<&Building> {
        self.building(building).filter(|b| {
            b.owner == owner
                && b.isActive()
                && b.demolition.is_none()
                && b.researchQueue.len() < RESEARCH_QUEUE_LIMIT
                && self.data.building(&b.kind).is_some_and(|d| d.researches)
        })
    }

    /// Se em `b` se fazem as pesquisas da construção `building`.
    pub(crate) fn hostsResearch(&self, b: &Building, building: &str) -> bool {
        self.data.building(&b.kind).is_some_and(|d| d.hosts(building))
    }

    /// Diz se a pesquisa ou era já está na fila de alguma Biblioteca do jogador.
    fn isResearching(&self, owner: PlayerId, id: &str) -> bool {
        self.buildings
            .iter()
            .any(|b| b.owner == owner && b.researchQueue.iter().any(|r| r.id == id))
    }

    pub fn canResearchTech(&self, owner: PlayerId, building: BuildingId, techId: &str) -> bool {
        let Some(player) = self.player(owner) else { return false };
        let Some(tech) = self.data.tech(techId) else { return false };
        let Some(library) = self.readyLibrary(owner, building) else { return false };
        if player.researchedTechs.contains(techId)
            || player.age < tech.minAge
            || !self.hostsResearch(library, &tech.building)
            || self.isResearching(owner, techId)
        {
            return false;
        }
        if let Some(req) = &tech.requires {
            // O pré-requisito pode estar na frente, na mesma fila.
            if !player.researchedTechs.contains(req)
                && !library.researchQueue.iter().any(|r| r.id == *req)
            {
                return false;
            }
        }
        let cost = tech.cost.discounted(player.techDiscountPct(&self.data));
        player.resources.canAfford(&cost)
    }

    pub fn effectiveAgeCost(&self, owner: PlayerId) -> Option<ResourceBundle> {
        let player = self.player(owner)?;
        let next = self.data.age(player.age + 1)?;
        Some(next.cost.discounted(player.techDiscountPct(&self.data)))
    }

    pub fn canAdvanceAge(&self, owner: PlayerId, building: BuildingId) -> bool {
        let Some(player) = self.player(owner) else { return false };
        let Some(next) = self.data.age(player.age + 1) else { return false };
        if player.libraryTechs(&self.data) < next.requiredTechs
            || self.readyLibrary(owner, building).is_none_or(|b| !self.hostsResearch(b, LIBRARY))
            || self.isResearching(owner, &next.id)
        {
            return false;
        }
        let cost = next.cost.discounted(player.techDiscountPct(&self.data));
        player.resources.canAfford(&cost)
    }

    pub fn effectiveBuildingCost(
        &self,
        owner: PlayerId,
        kind: &str,
        wonderId: Option<&str>,
    ) -> Option<ResourceBundle> {
        let player = self.player(owner)?;
        if let Some(wId) = wonderId {
            let wonder = self.data.wonder(wId)?;
            return Some(wonder.cost.discounted(player.wonderDiscountPct(&self.data)));
        }
        Some(self.data.building(kind)?.cost)
    }

    /// Cidade de `owner` a que um ponto pertence: a mais próxima.
    pub(crate) fn nearestCity(&self, owner: PlayerId, tile: (u32, u32)) -> Option<&City> {
        self.cities
            .iter()
            .filter(|c| c.owner == owner)
            .min_by_key(|c| (tileDistanceSquared(tile, c.centerTile), c.id))
    }

    /// Cidade de `owner` em cujo alcance o ponto está.
    pub(crate) fn cityInReach(&self, owner: PlayerId, tile: (u32, u32)) -> Option<&City> {
        self.nearestCity(owner, tile)
            .filter(|c| tileDistanceSquared(tile, c.centerTile) <= self.cityRange(c).pow(2))
    }

    /// Bônus que a cidade recebe do Moinho, Serraria ou Fundição dela. Não acumula.
    fn cityBoostPct(&self, owner: PlayerId, city: Option<&City>, resource: ResourceKind) -> i32 {
        self.buildings
            .iter()
            .filter(|b| b.owner == owner && b.isActive())
            .filter_map(|b| {
                let def = self.data.building(&b.kind).filter(|d| d.boosts == Some(resource))?;
                let same = self.nearestCity(owner, b.centerTile()).map(|c| c.id) == city.map(|c| c.id);
                same.then_some(def.boostPct)
            })
            .max()
            .unwrap_or(0)
    }

    /// Rendimento (em %) dos trabalhadores de uma construção de `owner` centrada em `center`: sobe
    /// com o Moinho, Serraria ou Fundição da cidade e cai nas que ficam fora das cidades.
    pub fn efficiencyPct(&self, owner: PlayerId, kind: &str, center: (u32, u32)) -> i32 {
        let Some(def) = self.data.building(kind) else { return 100 };
        let city = self.cityInReach(owner, center);
        if city.is_some() {
            100 + def.producesResource.map_or(0, |r| self.cityBoostPct(owner, city, r))
        } else if def.requiresBorder {
            100
        } else if self.territory.ownerAtTile(center.0, center.1) == Some(owner) {
            OUTSIDE_CITY_PCT
        } else {
            OUTSIDE_EMPIRE_PCT
        }
    }

    /// Verifica se uma construção (ou maravilha) pode ser posicionada no tile `(tx, ty)`.
    pub fn canPlaceBuilding(
        &self,
        owner: PlayerId,
        kind: &str,
        tile: (u32, u32),
        wonderId: Option<&str>,
    ) -> bool {
        self.allowsBuilding(owner, kind, tile, wonderId, true)
    }

    /// O mesmo que `canPlaceBuilding`; sem `counting`, ignora quantas do tipo a cidade e o império já têm.
    pub(crate) fn allowsBuilding(
        &self,
        owner: PlayerId,
        kind: &str,
        tile: (u32, u32),
        wonderId: Option<&str>,
        counting: bool,
    ) -> bool {
        let Some(player) = self.player(owner) else { return false };
        let Some(def) = self.data.building(kind) else { return false };
        if player.age < def.minAge || def.byMerchant {
            return false;
        }
        // Os limites de cada cidade são conferidos adiante, na cidade do lugar.
        if counting && def.isPrincipal && self.buildingCountOfKind(owner, kind) > 0 {
            return false;
        }
        if def.isWonder {
            let Some(wId) = wonderId else { return false };
            let Some(wDef) = self.data.wonder(wId) else { return false };
            if player.age < wDef.minAge || self.isWonderClaimed(wId) {
                return false;
            }
        }
        if tile.0 + def.footprint > self.map.width || tile.1 + def.footprint > self.map.height {
            return false;
        }
        for dy in 0..def.footprint {
            for dx in 0..def.footprint {
                let (cx, cy) = (tile.0 + dx, tile.1 + dy);
                if !self.isTileWalkable(cx, cy) || self.isRiver(cx, cy) || self.buildingAtTile(cx, cy).is_some() || self.isSiteGround((cx, cy)) {
                    return false;
                }
            }
        }

        let centerTile = (tile.0 + def.footprint / 2, tile.1 + def.footprint / 2);
        let tileOwner = self.territory.ownerAtTile(centerTile.0, centerTile.1);
        if counting && self.quotaAt(owner, kind, centerTile).is_some_and(|(_, quota)| !quota.hasRoom()) {
            return false;
        }
        let landfall = def.isCityCenter && self.isLandfall(owner, tile, def.footprint);
        if def.requiresBorder && !landfall {
            if tileOwner != Some(owner) {
                return false;
            }
        } else {
            let foreign = (0..def.footprint * def.footprint).any(|i| {
                let (tx, ty) = (tile.0 + i % def.footprint, tile.1 + i / def.footprint);
                self.territory.ownerAtTile(tx, ty).is_some_and(|o| o != owner)
            });
            if foreign {
                return false;
            }
        }
        if def.isPrincipal && self.cityInReach(owner, centerTile).is_none() {
            return false;
        }
        if def.isCityCenter {
            // Cidade nova: terreno todo dentro do império, ou o desembarque em outra terra, e longe das outras cidades.
            let inside = landfall || (0..def.footprint * def.footprint).all(|i| {
                let (tx, ty) = (tile.0 + i % def.footprint, tile.1 + i / def.footprint);
                self.territory.ownerAtTile(tx, ty) == Some(owner)
            });
            if !inside {
                return false;
            }
            for city in &self.cities {
                let dx = centerTile.0 as i32 - city.centerTile.0 as i32;
                let dy = centerTile.1 as i32 - city.centerTile.1 as i32;
                if dx * dx + dy * dy < 10 * 10 {
                    return false;
                }
            }
        }

        let Some(cost) = self.effectiveBuildingCost(owner, kind, wonderId) else { return false };
        if def.requiresShore && !self.hasNearbyTerrain(TerrainType::Water, tile, def.footprint, 2) {
            return false;
        }
        if def.requiresMountain && !self.hasNearbyTerrain(TerrainType::Mountain, tile, def.footprint, 2) {
            return false;
        }
        if def.requiresForest && !self.hasNearbyTerrain(TerrainType::Forest, tile, def.footprint, 2) {
            return false;
        }
        player.resources.canAfford(&cost)
            && (isWalkableKind(kind) || !self.wouldSealPassage(tile, def.footprint))
    }

    /// Diz se um prédio sólido neste lugar cortaria uma passagem e isolaria parte do mapa.
    /// Cantinhos sem saída podem ser fechados, desde que não haja nenhuma unidade dentro.
    pub(crate) fn wouldSealPassage(&self, tile: (u32, u32), footprint: u32) -> bool {
        let (x0, y0, side) = (tile.0 as i32 - 1, tile.1 as i32 - 1, footprint as i32 + 1);
        // Contorno do prédio em ordem, de modo que tiles seguidos são vizinhos.
        let ring: Vec<(i32, i32)> = (0..side)
            .map(|i| (x0 + i, y0))
            .chain((0..side).map(|i| (x0 + side, y0 + i)))
            .chain((0..side).map(|i| (x0 + side - i, y0 + side)))
            .chain((0..side).map(|i| (x0, y0 + side - i)))
            .collect();
        let free = |(x, y): (i32, i32)| x >= 0 && y >= 0 && self.isTileWalkable(x as u32, y as u32);
        let openings: Vec<(i32, i32)> = (0..ring.len())
            .filter(|&i| free(ring[i]) && !free(ring[(i + ring.len() - 1) % ring.len()]))
            .map(|i| ring[i])
            .collect();
        if openings.len() < 2 {
            return false;
        }

        let inside = |(x, y): (i32, i32)| x > x0 && y > y0 && x < x0 + side && y < y0 + side;
        let width = self.map.width as i32;
        // Parte de todas as aberturas ao mesmo tempo, um pouco de cada por vez: quase sempre elas se
        // encontram logo ali, ou uma acaba depressa, sem percorrer o resto do mapa.
        let mut owner = vec![0u8; self.blockedTiles.len()];
        let mut regions: Vec<Vec<(i32, i32)>> = openings.iter().map(|&start| vec![start]).collect();
        let mut next = vec![0; regions.len()];
        // Aberturas que já se encontraram têm o mesmo número aqui.
        let mut group: Vec<usize> = (0..regions.len()).collect();
        for (i, &(x, y)) in openings.iter().enumerate() {
            owner[(y * width + x) as usize] = i as u8 + 1;
        }
        loop {
            for i in 0..regions.len() {
                for _ in 0..64 {
                    let Some(&(x, y)) = regions[i].get(next[i]) else { break };
                    next[i] += 1;
                    for n in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)] {
                        if !free(n) || inside(n) {
                            continue;
                        }
                        let tile = &mut owner[(n.1 * width + n.0) as usize];
                        if *tile == 0 {
                            *tile = i as u8 + 1;
                            regions[i].push(n);
                        } else {
                            let (met, mine) = (group[usize::from(*tile) - 1], group[i]);
                            group.iter_mut().filter(|g| **g == met).for_each(|g| *g = mine);
                        }
                    }
                }
            }
            if group.iter().all(|&g| g == group[0]) {
                // Todas as aberturas se encontram: a passagem continua livre.
                return false;
            }
            // Um grupo está completo quando nenhuma das buscas dele tem aonde ir.
            let complete = |g: usize| (0..regions.len()).all(|i| group[i] != g || next[i] == regions[i].len());
            let size = |g: usize| (0..regions.len()).filter(|&i| group[i] == g).map(|i| regions[i].len()).sum::<usize>();
            let mut groups = group.clone();
            groups.sort_unstable();
            groups.dedup();
            let open = groups.iter().filter(|&&g| !complete(g)).count();
            let sealed = groups.iter().any(|&g| complete(g) && size(g) > NOOK);
            if open > 1 || (open == 1 && groups.iter().any(|&g| !complete(g) && size(g) <= NOOK)) {
                // Duas partes ainda abertas podem se encontrar mais longe, a não ser que outra já esteja isolada.
                if sealed && groups.iter().any(|&g| !complete(g) && size(g) > NOOK) {
                    return true;
                }
                continue;
            }
            return groups.iter().filter(|&&g| size(g) > NOOK).count() > 1
                || self.units.iter().any(|u| {
                    let (x, y) = self.posToTile(u.pos);
                    let there = owner[(y as i32 * width + x as i32) as usize];
                    u.domain == MovementDomain::Land && there != 0 && size(group[usize::from(there) - 1]) <= NOOK
                });
        }
    }

    /// Se do tile dá para andar por mais espaço que um cantinho fechado.
    fn isOpenGround(&self, tile: (u32, u32)) -> bool {
        if !self.isTileWalkable(tile.0, tile.1) {
            return false;
        }
        let mut region = vec![tile];
        let mut next = 0;
        while next < region.len() && region.len() <= NOOK {
            for n in self.cardinalTiles(region[next]) {
                if self.isTileWalkable(n.0, n.1) && !region.contains(&n) {
                    region.push(n);
                }
            }
            next += 1;
        }
        region.len() > NOOK
    }

    fn cardinalTiles(&self, (x, y): (u32, u32)) -> impl Iterator<Item = (u32, u32)> + use<> {
        let (width, height) = (self.map.width, self.map.height);
        [(x + 1, y), (x.wrapping_sub(1), y), (x, y + 1), (x, y.wrapping_sub(1))]
            .into_iter()
            .filter(move |&(x, y)| x < width && y < height)
    }

    /// Saída mais próxima para quem está em `from`, coberto por construções: o próximo tile do
    /// caminho, que passa por baixo delas, e o tile livre onde ele termina. Um vão fechado entre
    /// prédios só serve se não houver outra saída.
    fn wayOut(&self, from: (u32, u32)) -> Option<((u32, u32), (u32, u32))> {
        let mut seen = vec![false; self.blockedTiles.len()];
        seen[(from.1 * self.map.width + from.0) as usize] = true;
        // (tile, primeiro passo do caminho até ele)
        let mut open = VecDeque::from([(from, None)]);
        let mut fallback = None;
        while let Some((tile, first)) = open.pop_front() {
            if let Some(first) = first.filter(|_| self.isTileWalkable(tile.0, tile.1)) {
                if self.isOpenGround(tile) {
                    return Some((first, tile));
                }
                fallback = fallback.or(Some((first, tile)));
                continue;
            }
            for n in self.cardinalTiles(tile) {
                let seen = &mut seen[(n.1 * self.map.width + n.0) as usize];
                if !*seen && self.map.isPassableTile(n.0, n.1) {
                    *seen = true;
                    open.push_back((n, first.or(Some(n))));
                }
            }
        }
        fallback
    }

    /// Se as tropas do império cruzam o mar: é preciso um Estaleiro pronto.
    pub fn sails(&self, owner: PlayerId) -> bool {
        self.buildings.iter().any(|b| b.owner == owner && b.kind == "dock" && b.isActive())
    }

    /// Tropa de terra embarcada, no meio do mar: anda de barco e não luta.
    pub fn isAfloat(&self, u: &Unit) -> bool {
        u.domain == MovementDomain::Land && self.map.tileAtPos(u.pos) == Some(TerrainType::Water)
    }

    /// Por onde a unidade anda agora. Quem já está no mar termina a travessia mesmo que o Estaleiro caia. As
    /// carruagens de comércio só andam por ruas e estradas, e ninguém em terra entra no mar atrás de um navio.
    pub fn travelDomain(&self, u: &Unit) -> MovementDomain {
        if u.domain != MovementDomain::Land || u.class == UnitClass::Trade {
            return u.domain;
        }
        if self.isAfloat(u) {
            return MovementDomain::Amphibious;
        }
        let atSea = |id: UnitId| self.unit(id).is_some_and(|t| self.map.tileAtPos(t.pos) == Some(TerrainType::Water));
        let chasesShip = matches!(u.order, UnitOrder::AttackUnit(id) if atSea(id));
        if self.sailors.contains(&u.owner) && !chasesShip { MovementDomain::Amphibious } else { MovementDomain::Land }
    }

    /// Se uma cidade nova em `tile` seria a primeira do império numa outra terra, e à beira-mar: a única que pode
    /// nascer fora das fronteiras dele.
    pub fn isLandfall(&self, owner: PlayerId, tile: (u32, u32), footprint: u32) -> bool {
        let center = (tile.0 + footprint / 2, tile.1 + footprint / 2);
        self.map.landAt(center.0, center.1).is_some()
            && !self.cities.iter().any(|c| c.owner == owner && self.map.sameLand(c.centerTile, center))
            && self.hasNearbyTerrain(TerrainType::Water, tile, footprint, LANDFALL_REACH)
    }

    /// Se uma construção foi erguida em cima da unidade, que não consegue mais andar por ela.
    fn isCovered(&self, u: &Unit) -> bool {
        u.domain == MovementDomain::Land && !self.isAfloat(u) && !self.isPosWalkable(u.pos)
    }

    /// Faz a unidade coberta por uma construção andar até a saída mais próxima, sem perder a ordem.
    fn walkOut(&mut self, i: usize) {
        let u = &self.units[i];
        let (id, owner, pos) = (u.id, u.owner, u.pos);
        let Some((next, exit)) = self.wayOut(self.posToTile(pos)) else { return };
        if u.order == UnitOrder::Idle {
            // Sem ordem, ela pararia encostada na parede: segue até uma vaga do lado de fora.
            let target = self.freeRallySlot(owner, id, Vec2Fx::tileCenter(exit.0, exit.1));
            self.units[i].target = Some(target);
            self.units[i].order = UnitOrder::Move { target };
        }
        let way = Vec2Fx::tileCenter(next.0, next.1) - pos;
        let u = &mut self.units[i];
        let direction = way.normalizeOrZero();
        u.pos = pos + direction * (u.speed / Fx::from_num(TICKS_PER_SECOND));
        u.facing = direction;
    }

    /// Verifica se existe ao menos um tile de `kind` próximo ao footprint (água para o Estaleiro,
    /// montanha para a Mina de Ferro, floresta para a Madeireira).
    fn hasNearbyTerrain(&self, kind: TerrainType, tile: (u32, u32), footprint: u32, radius: i32) -> bool {
        let minX = tile.0 as i32 - radius;
        let maxX = (tile.0 + footprint) as i32 + radius - 1;
        let minY = tile.1 as i32 - radius;
        let maxY = (tile.1 + footprint) as i32 + radius - 1;
        for ty in minY..=maxY {
            for tx in minX..=maxX {
                if tx >= 0 && ty >= 0 && self.map.tile(tx as u32, ty as u32) == Some(kind) {
                    return true;
                }
            }
        }
        false
    }

    /// Aplica os bônus acumulados de uma campanha estratégica ao jogador antes da batalha.
    pub fn applyCampaignBonuses(
        &mut self,
        owner: PlayerId,
        campaign: &crate::campaign::CampaignState,
    ) {
        let (resBonus, extraInf, extraCav, extraCit) = campaign.accumulatedBonuses();
        if let Some(p) = self.playerMut(owner) {
            p.resources.add(&resBonus);
        }
        let anchor = self
            .cities
            .iter()
            .find(|c| c.owner == owner)
            .map(|c| Vec2Fx::tileCenter(c.centerTile.0, c.centerTile.1))
            .unwrap_or_else(|| Vec2Fx::fromInts(16, 16));

        for i in 0..extraCit {
            let pos = snapWalkable(
                &self.map,
                &self.blockedTiles,
                Vec2Fx::new(anchor.x - Fx::from_num(3 + i as i32), anchor.y + Fx::from_num(2)),
            );
            self.spawnUnitInternal(owner, "citizen", pos);
        }
        for i in 0..extraInf {
            let pos = snapWalkable(
                &self.map,
                &self.blockedTiles,
                Vec2Fx::new(anchor.x + Fx::from_num(3 + i as i32), anchor.y + Fx::from_num(2)),
            );
            self.spawnUnitInternal(owner, "infantry", pos);
        }
        for i in 0..extraCav {
            let pos = snapWalkable(
                &self.map,
                &self.blockedTiles,
                Vec2Fx::new(anchor.x + Fx::from_num(2 + i as i32), anchor.y + Fx::from_num(4)),
            );
            self.spawnUnitInternal(owner, "cavalry", pos);
        }
        self.refreshAllFog();
    }

    /// Recompõe caches derivados (`GameData`, `blockedTiles`, `flowCache`) após carregar um save.
    pub fn restoreTransientState(&mut self, data: GameData) {
        self.data = data;
        self.blockedTiles = vec![false; (self.map.width * self.map.height) as usize];
        let buildings = self.buildings.clone();
        for b in &buildings {
            self.markFootprint(b, true);
        }
        for house in self.sites.iter().flat_map(|s| s.houses.clone()).collect::<Vec<_>>() {
            self.blockHouse(house);
        }
        self.restoreBoons();
        self.refreshPrincipals();
        self.refreshCitySizes();
        self.flowCache = FlowFieldCache::default();
    }

    /// Se todas as grades têm o tamanho do mapa: um save cortado ou editado não pode derrubar o jogo.
    pub(crate) fn gridsFit(&self) -> bool {
        let (w, h) = (self.map.width as usize, self.map.height as usize);
        self.map.tiles().len() == w * h
            && self.map.heights().len() == (w + 1) * (h + 1)
            && self.territory.owners().len() == w * h
            && (self.territory.width as usize, self.territory.height as usize) == (w, h)
            && self.players.iter().all(|p| p.fog.len() == w * h)
            && self.roads.iter().flat_map(|r| &r.tiles).all(|t| (t.at.0 as usize) < w && (t.at.1 as usize) < h)
    }

    /// Avança um tick aplicando os comandos recebidos e as decisões determinísticas da IA.
    pub fn step(&mut self, commands: &[Command]) {
        self.combatEvents.retain(|e| self.tick.saturating_sub(e.tick) < 8);
        self.sailors = self.players.iter().map(|p| p.id).filter(|&id| self.sails(id)).collect();

        for command in commands {
            self.applyCommand(command);
        }

        // Coleta comandos das IAs ativas de forma determinística antes de avançar a simulação.
        let aiPlayers: Vec<(PlayerId, AiDifficulty)> = self
            .players
            .iter()
            .filter_map(|p| p.aiDifficulty.map(|d| (p.id, d)))
            .collect();
        let mut aiCommands = Vec::new();
        for (pid, diff) in aiPlayers {
            aiCommands.extend(decideAiCommands(self, pid, diff));
        }
        for cmd in &aiCommands {
            self.applyCommand(cmd);
        }

        self.stepSuccession();
        self.stepProduction();
        self.stepResearch();
        self.stepDemolition();
        self.stepTrade();
        self.stepPrices();
        self.stepEconomy();
        self.stepSites();
        self.stepCommand();
        self.stepMovement();
        self.stepCombatAndCapture();
        self.stepAttrition();
        self.stepTasks();
        self.stepExploration();

        if self.tick % 4 == 0 {
            self.refreshAllFog();
        }
        self.tick += 1;
    }

    /// Resumo do estado, para detectar dessincronização entre máquinas e em replays.
    pub fn checksum(&self) -> u64 {
        let mut hasher = Fnv1a::default();
        self.tick.hash(&mut hasher);
        self.map.width.hash(&mut hasher);
        self.map.height.hash(&mut hasher);
        self.map.seed.hash(&mut hasher);
        for p in &self.players {
            p.id.hash(&mut hasher);
            p.age.hash(&mut hasher);
            p.resources.hash(&mut hasher);
            p.researchedTechs.len().hash(&mut hasher);
            p.wondersBuilt.len().hash(&mut hasher);
        }
        for unit in &self.units {
            unit.id.hash(&mut hasher);
            if !unit.tasks.is_empty() {
                unit.tasks.len().hash(&mut hasher);
            }
            if unit.exploring {
                unit.exploring.hash(&mut hasher);
            }
            if unit.stance != Stance::Attack {
                (unit.stance, unit.post).hash(&mut hasher);
            }
            if let Some(general) = unit.commander {
                general.hash(&mut hasher);
            }
            if let Some(name) = &unit.name {
                name.hash(&mut hasher);
            }
            if let Some(route) = &unit.route {
                (route.home, route.target, route.returning, &route.visited).hash(&mut hasher);
            }
            unit.pos.hash(&mut hasher);
            unit.hp.hash(&mut hasher);
            unit.target.hash(&mut hasher);
        }
        for b in &self.buildings {
            b.id.hash(&mut hasher);
            b.owner.hash(&mut hasher);
            b.hp.hash(&mut hasher);
            b.buildProgress.hash(&mut hasher);
            if let Some(rally) = b.rallyPoint {
                rally.hash(&mut hasher);
            }
            if let Some(kind) = &b.autoRally {
                kind.hash(&mut hasher);
            }
            if b.disabled {
                b.disabled.hash(&mut hasher);
            }
            for r in &b.researchQueue {
                r.id.hash(&mut hasher);
                r.remainingTicks.hash(&mut hasher);
            }
            if let Some(d) = b.demolition {
                d.remainingTicks.hash(&mut hasher);
            }
        }
        for road in &self.roads {
            (road.ends, road.tiles.len(), road.tiles.iter().filter(|t| t.built).count()).hash(&mut hasher);
        }
        if !self.prices.areNormal() {
            self.prices.hash(&mut hasher);
        }
        for site in &self.sites {
            (site.id, site.holder, site.claimant, site.progress, site.post).hash(&mut hasher);
        }
        hasher.finish()
    }

    // --- Aplicação de Comandos ---

    pub(crate) fn applyCommand(&mut self, command: &Command) {
        match command {
            Command::SpawnUnit { pos } => {
                let clamped = self.map.clampPoint(*pos);
                let pos = if self.isPosWalkable(clamped) {
                    clamped
                } else {
                    self.map.findNearestPassable(clamped).unwrap_or(clamped)
                };
                self.spawnUnitInternal(PlayerId(0), "infantry", pos);
            }
            Command::SpawnTypedUnit { owner, kind, pos } => {
                let domain = self
                    .data
                    .unit(kind)
                    .map_or(MovementDomain::Land, |d| d.domain);
                let clamped = self.map.clampPoint(*pos);
                let pos = snapDomainWalkable(&self.map, &self.blockedTiles, domain, clamped);
                self.spawnUnitInternal(*owner, kind, pos);
            }
            Command::MoveUnit { unit, target } => {
                let target = self.map.clampPoint(*target);
                if let Some(u) = self.unitMut(*unit) {
                    u.target = Some(target);
                    u.order = UnitOrder::Move { target };
                }
            }
            Command::MoveUnits { owner, units, target, formation } => {
                self.clearTasks(*owner, units);
                let validIds: Vec<UnitId> = units
                    .iter()
                    .copied()
                    .filter(|id| self.unit(*id).is_some_and(|u| u.owner == *owner))
                    .collect();
                if validIds.is_empty() {
                    return;
                }
                let paces = self.groupPaces(*owner, &validIds);
                for (id, slot) in self.marchPlan(&validIds, *target, *formation, None) {
                    let pace = paces.iter().find(|p| p.0 == id).map_or(0, |p| p.1);
                    // As carruagens de comércio só andam, e só param, nas ruas e estradas.
                    let wagon = self.unit(id).filter(|u| u.class == UnitClass::Trade).map(|u| u.pos);
                    let slot = wagon.map_or(slot, |from| self.nearestStreet(*owner, from, slot));
                    if let Some(u) = self.unitMut(id) {
                        u.formation = *formation;
                        u.target = Some(slot);
                        u.order = UnitOrder::Move { target: slot };
                        u.waypoint = Some(*target);
                        u.pace = pace;
                    }
                }
            }
            Command::Explore { owner, units, start } => {
                for &id in units {
                    let Some(u) = self.unit(id) else { continue };
                    if u.owner != *owner || u.class.isCivilian() || u.exploring == *start {
                        continue;
                    }
                    self.clearTasks(*owner, &[id]);
                    if let Some(u) = self.unitMut(id) {
                        u.exploring = *start;
                        u.target = None;
                        u.order = UnitOrder::Idle;
                    }
                }
            }
            Command::SetStance { owner, units, stance } => {
                for &id in units {
                    let Some(u) = self.unitMut(id) else { continue };
                    let fights = !u.class.isCivilian() && u.class != UnitClass::Supply;
                    if u.owner != *owner || !fights || u.stance == *stance {
                        continue;
                    }
                    let onItsOwn = u.isReturning()
                        || matches!(u.order, UnitOrder::AttackUnit(_) | UnitOrder::AttackBuilding(_));
                    if u.post.take().is_some() && onItsOwn {
                        u.target = None;
                        u.order = UnitOrder::Idle;
                    }
                    u.stance = *stance;
                }
            }
            Command::AttackUnit { owner, units, target } => {
                if self.unit(*target).is_none_or(|t| t.owner == *owner) {
                    return;
                }
                let units = &self.withoutTraders(units);
                self.clearTasks(*owner, units);
                let paces = self.groupPaces(*owner, units);
                for (id, pace) in paces {
                    if let Some(u) = self.unitMut(id) {
                        if u.owner == *owner {
                            u.pace = pace;
                            u.target = None;
                            u.order = UnitOrder::AttackUnit(*target);
                        }
                    }
                }
            }
            Command::AttackBuilding { owner, units, target } => {
                if self.building(*target).is_none_or(|b| b.owner == *owner) {
                    return;
                }
                let units = &self.withoutTraders(units);
                self.clearTasks(*owner, units);
                let paces = self.groupPaces(*owner, units);
                for (id, pace) in paces {
                    if let Some(u) = self.unitMut(id) {
                        if u.owner == *owner {
                            u.pace = pace;
                            u.target = None;
                            u.order = UnitOrder::AttackBuilding(*target);
                            u.raiding = false;
                        }
                    }
                }
            }
            Command::GatherAt { owner, units, tile } => {
                self.clearTasks(*owner, units);
                // Primeiro checa se há construção aliada no tile (inacabada -> construir; de recurso -> coletar).
                if let Some(b) = self.buildingAtTile(tile.0, tile.1).cloned() {
                    if b.owner == *owner {
                        if !b.isComplete() {
                            for &id in units {
                                if let Some(u) = self.unitMut(id) {
                                    if u.owner == *owner && u.class == UnitClass::Citizen {
                                        u.target = None;
                                        u.returningToDropoff = false;
                                        u.workCycle = 0;
                                        u.order = UnitOrder::Build(b.id);
                                    }
                                }
                            }
                            return;
                        }
                        if let Some(res) =
                            self.data.building(&b.kind).filter(|_| !b.disabled).and_then(|d| d.producesResource)
                        {
                            let mut claimed = self.claimedHarvestTiles(*owner);
                            for &id in units {
                                let isCitizen = self
                                    .unit(id)
                                    .is_some_and(|u| u.owner == *owner && u.class == UnitClass::Citizen);
                                if !isCitizen {
                                    continue;
                                }
                                // Respeita o limite de trabalhadores do prédio; se lotado, tenta outro prédio do mesmo tipo com vaga.
                                let targetBid = self
                                    .pickBuildingWithFreeSlot(*owner, &b.kind, Some(b.id), id);
                                let Some(chosenBid) = targetBid else { continue };
                                let Some(chosenB) = self.building(chosenBid).cloned() else {
                                    continue;
                                };
                                let workTile = self.workTileFor(&chosenB, &claimed);
                                claimed.push(workTile);
                                if let Some(u) = self.unitMut(id) {
                                    u.target = None;
                                    u.returningToDropoff = false;
                                    u.workCycle = 0;
                                    u.order = UnitOrder::Gather {
                                        resource: res,
                                        tile: workTile,
                                        building: Some(chosenBid),
                                    };
                                }
                            }
                            return;
                        }
                        // Se clicou num prédio aliado danificado que não é de recurso, envia cidadãos para reformar!
                        if b.hp < b.maxHp {
                            for &id in units {
                                if let Some(u) = self.unitMut(id) {
                                    if u.owner == *owner && u.class == UnitClass::Citizen {
                                        u.target = None;
                                        u.returningToDropoff = false;
                                        u.order = UnitOrder::Repair(b.id);
                                    }
                                }
                            }
                            return;
                        }
                    }
                }

                // Caso contrário, coleta direta em terreno bruto (Floresta -> Madeira; Montanha -> Metal).
                let rawResource = match self.map.tile(tile.0, tile.1) {
                    Some(TerrainType::Forest) => Some(ResourceKind::Wood),
                    Some(TerrainType::Mountain) => Some(ResourceKind::Metal),
                    _ => None,
                };
                if let Some(resource) = rawResource {
                    let (terrain, camp) = if resource == ResourceKind::Wood {
                        (TerrainType::Forest, "lumber_camp")
                    } else {
                        (TerrainType::Mountain, "mine")
                    };
                    let mut claimed = self.claimedHarvestTiles(*owner);
                    for &id in units {
                        let isCitizen = self
                            .unit(id)
                            .is_some_and(|u| u.owner == *owner && u.class == UnitClass::Citizen);
                        if !isCitizen {
                            continue;
                        }
                        // Com madeireira ou mina próxima e com vaga, trabalha para ela.
                        let linkedCamp = self
                            .findNearestFriendlyBuilding(*owner, camp, *tile, 14)
                            .filter(|&cid| {
                                self.building(cid)
                                    .is_some_and(|cb| self.buildingAssignedWorkers(cid) < cb.workerSlots)
                            });
                        let workTile =
                            self.findSpacedTile(terrain, *tile, 8, &claimed).unwrap_or(*tile);
                        claimed.push(workTile);
                        if let Some(u) = self.unitMut(id) {
                            u.target = None;
                            u.returningToDropoff = false;
                            u.workCycle = 0;
                            u.order = UnitOrder::Gather {
                                resource,
                                tile: workTile,
                                building: linkedCamp,
                            };
                        }
                    }
                }
            }
            Command::RepairBuilding { owner, builders, target } => {
                let Some(b) = self.building(*target) else { return };
                if b.owner != *owner {
                    return;
                }
                let isIncomplete = !b.isComplete();
                if !isIncomplete && b.hp >= b.maxHp {
                    return;
                }
                self.clearTasks(*owner, builders);
                for &uid in builders {
                    if let Some(u) = self.unitMut(uid) {
                        if u.owner == *owner && u.class == UnitClass::Citizen {
                            u.target = None;
                            u.returningToDropoff = false;
                            u.order = if isIncomplete {
                                UnitOrder::Build(*target)
                            } else {
                                UnitOrder::Repair(*target)
                            };
                        }
                    }
                }
            }
            Command::ConstructBuilding { owner, builders, kind, tile, wonderId } => {
                let Some(bid) = self.placeFoundation(*owner, kind, *tile, wonderId.as_deref()) else {
                    return;
                };
                self.clearTasks(*owner, builders);
                for &uid in builders {
                    if let Some(u) = self.unitMut(uid) {
                        if u.owner == *owner && u.class == UnitClass::Citizen {
                            u.target = None;
                            u.order = UnitOrder::Build(bid);
                        }
                    }
                }
            }
            Command::Queue { command } => self.queueTask(command),
            Command::TrainUnit { owner, building, unitKind } => {
                let Some(b) = self.building(*building).cloned() else { return };
                if b.owner != *owner || !b.isComplete() || b.hp <= 0 || b.trainQueue.len() >= TRAIN_QUEUE_LIMIT {
                    return;
                }
                if b.demolition.is_some() {
                    return;
                }
                let Some(uDef) = self.data.unit(unitKind).cloned() else { return };
                if !self.data.trains(&b.kind, unitKind) {
                    return;
                }
                let Some(player) = self.player(*owner) else { return };
                if player.age < uDef.minAge {
                    return;
                }
                if let Some(reqNation) = &uDef.nationOnly {
                    if reqNation != &player.nationId {
                        return;
                    }
                }
                if !player.resources.canAfford(&uDef.cost)
                    || self.unitLimitFor(*owner, unitKind).is_some_and(|max| self.unitCountOfKind(*owner, unitKind) >= max)
                {
                    return;
                }
                if uDef.class == UnitClass::Trade {
                    // Uma carruagem por mercado.
                    let (owned, limit) = self.tradeSlots(b.id);
                    if owned >= limit {
                        return;
                    }
                }
                let speedBonusPct = player.nation(&self.data).map_or(0, |n| {
                    if uDef.class == UnitClass::Citizen { n.citizenTrainSpeedBonusPct } else { n.militaryTrainSpeedBonusPct }
                });
                let trainTicks = ((uDef.trainTicks as i32 * 100) / (100 + speedBonusPct)).max(20) as u32;

                if let Some(p) = self.playerMut(*owner) {
                    p.resources.subtract(&uDef.cost);
                }
                if let Ok(idx) = self.buildings.binary_search_by_key(&b.id, |x| x.id) {
                    self.buildings[idx].trainQueue.push(TrainOrder {
                        unitKind: uDef.id,
                        remainingTicks: trainTicks,
                        totalTicks: trainTicks,
                    });
                }
            }
            Command::CancelTraining { owner, building, index, unitKind } => {
                if self.data.unit(unitKind).is_some_and(|d| d.automatic) {
                    return;
                }
                let Ok(idx) = self.buildings.binary_search_by_key(building, |x| x.id) else { return };
                let b = &mut self.buildings[idx];
                if b.owner != *owner || b.trainQueue.get(*index).is_none_or(|t| t.unitKind != *unitKind) {
                    return;
                }
                b.trainQueue.remove(*index);
                let cost = self.data.unit(unitKind).map(|d| d.cost).unwrap_or_default();
                if let Some(p) = self.playerMut(*owner) {
                    p.resources.add(&cost);
                }
            }
            Command::Demolish { owner, building, start } => {
                let allowed = self.canDemolish(*owner, *building);
                let Ok(idx) = self.buildings.binary_search_by_key(building, |x| x.id) else { return };
                let b = &mut self.buildings[idx];
                if b.owner != *owner {
                    return;
                }
                if !*start {
                    b.demolition = None;
                } else if allowed && b.demolition.is_none() {
                    // Metade do tempo da obra, com um mínimo que dá para cancelar.
                    let ticks = (b.buildRequired / 2).max(60);
                    b.demolition = Some(Demolition { remainingTicks: ticks, totalTicks: ticks });
                }
            }
            Command::Disband { owner, units } => self.units.retain(|u| u.owner != *owner || !units.contains(&u.id)),
            Command::Reactivate { owner, building } => self.reactivate(*owner, *building),
            Command::SetRallyPoint { owner, building, target } => {
                let target = target.map(|p| self.map.clampPoint(p));
                if let Ok(idx) = self.buildings.binary_search_by_key(building, |x| x.id) {
                    let b = &mut self.buildings[idx];
                    if b.owner == *owner && self.data.units.iter().any(|u| u.trainedAt == b.kind && u.class != UnitClass::Trade) {
                        b.rallyPoint = target;
                        b.autoRally = None;
                    }
                }
            }
            Command::SetAutoRally { owner, building, kind } => {
                let hasJobs = |k: &String| {
                    self.data.building(k).is_some_and(|d| d.producesResource.is_some() && d.maxWorkers > 0 && d.worksAs.is_none())
                };
                if !kind.as_ref().is_none_or(hasJobs) {
                    return;
                }
                if let Ok(idx) = self.buildings.binary_search_by_key(building, |x| x.id) {
                    let b = &mut self.buildings[idx];
                    let trainsCitizens =
                        self.data.units.iter().any(|u| u.trainedAt == b.kind && u.class == UnitClass::Citizen);
                    if b.owner == *owner && trainsCitizens {
                        b.autoRally = kind.clone();
                        b.rallyPoint = None;
                    }
                }
            }
            Command::ResearchTech { owner, building, techId } => {
                if !self.canResearchTech(*owner, *building, techId) {
                    return;
                }
                let Some(cost) = self.effectiveTechCost(*owner, techId) else { return };
                let Some(ticks) = self.data.tech(techId).map(|t| t.researchTicks) else { return };
                self.enqueueResearch(*owner, *building, techId.clone(), ticks, &cost);
            }
            Command::CancelResearch { owner, building, id } => self.cancelResearch(*owner, *building, id),
            Command::AdvanceAge { owner, building } => {
                if !self.canAdvanceAge(*owner, *building) {
                    return;
                }
                let Some(cost) = self.effectiveAgeCost(*owner) else { return };
                let next = self.player(*owner).and_then(|p| self.data.age(p.age + 1));
                let Some((id, ticks)) = next.map(|a| (a.id.clone(), a.researchTicks)) else { return };
                self.enqueueResearch(*owner, *building, id, ticks, &cost);
            }
            Command::AssignCommand { owner, units } => self.assignCommand(*owner, units),
            Command::SetFormation { owner, units, formation } => self.reform(*owner, units, *formation),
            Command::Trade { owner, units, target } => {
                self.clearTasks(*owner, units);
                self.orderTrade(*owner, units, *target);
            }
            Command::Exchange { owner, building, resource, buy } => self.exchange(*owner, *building, *resource, *buy),
            Command::Settle { owner, units, site } => self.orderSettle(*owner, units, *site),
        }
    }

    // --- Etapas do Tick ---

    /// Funda e paga uma construção, ainda sem ninguém na obra.
    fn placeFoundation(
        &mut self,
        owner: PlayerId,
        kind: &str,
        tile: (u32, u32),
        wonderId: Option<&str>,
    ) -> Option<BuildingId> {
        if !self.canPlaceBuilding(owner, kind, tile, wonderId) {
            return None;
        }
        let Some(def) = self.data.building(kind).cloned() else { return None };
        let Some(cost) = self.effectiveBuildingCost(owner, kind, wonderId) else {
            return None;
        };
        if let Some(p) = self.playerMut(owner) {
            p.resources.subtract(&cost);
        }

        let buildSpeedPct = self
            .player(owner)
            .and_then(|p| p.nation(&self.data))
            .map_or(0, |n| n.buildSpeedBonusPct.max(0) as u32)
            + self.player(owner).map_or(0, |p| p.boon.buildSpeedPct.max(0) as u32);

        let bid = BuildingId(self.nextBuildingId);
        self.nextBuildingId += 1;
        let workerSlots = self.computeWorkerSlots(&def.id, tile, def.footprint);
        let building = Building {
            id: bid,
            owner: owner,
            kind: def.id.clone(),
            wonderId: wonderId.map(str::to_string),
            tile: tile,
            footprint: def.footprint,
            hp: (def.hp / 5).max(20),
            maxHp: def.hp,
            armor: def.armor,
            buildProgress: 0,
            buildRequired: def.buildTicks * 100 / (100 + buildSpeedPct),
            workerSlots,
            trainQueue: Vec::new(),
            rallyPoint: None,
            autoRally: None,
            founder: None,
            disabled: false,
            researchQueue: Vec::new(),
            demolition: None,
            attackCooldown: 0,
            cityId: None,
        };
        self.markFootprint(&building, true);
        self.buildings.push(building);
        Some(bid)
    }

    /// Carruagens de comércio e Mercadores não lutam: numa ordem de ataque ao grupo, seguem no que faziam.
    fn withoutTraders(&self, ids: &[UnitId]) -> Vec<UnitId> {
        ids.iter().copied().filter(|&id| self.unit(id).is_none_or(|u| !matches!(u.class, UnitClass::Trade | UnitClass::Merchant))).collect()
    }

    pub(crate) fn clearTasks(&mut self, owner: PlayerId, ids: &[UnitId]) {
        for &id in ids {
            if let Some(u) = self.unitMut(id).filter(|u| u.owner == owner) {
                u.tasks.clear();
                u.taskGather = None;
                u.waypoint = None;
                u.waypointQueued = false;
                u.pace = 0;
                u.exploring = false;
                u.post = None;
            }
        }
    }

    /// Guarda a ordem na fila de cada unidade, já endereçada só a ela. Trabalho é só para cidadãos.
    fn queueTask(&mut self, command: &Command) {
        let (owner, ids) = match command {
            Command::MoveUnits { owner, units, .. }
            | Command::AttackUnit { owner, units, .. }
            | Command::AttackBuilding { owner, units, .. }
            | Command::GatherAt { owner, units, .. }
            | Command::Settle { owner, units, .. }
            | Command::RepairBuilding { owner, builders: units, .. }
            | Command::ConstructBuilding { owner, builders: units, .. } => (*owner, units),
            _ => return,
        };
        let anyClass = matches!(
            command,
            Command::MoveUnits { .. } | Command::AttackUnit { .. } | Command::AttackBuilding { .. }
        );
        let ids: Vec<UnitId> = ids
            .iter()
            .copied()
            .filter(|id| {
                self.unit(*id).is_some_and(|u| {
                    let able = match u.class {
                        UnitClass::Citizen => !matches!(command, Command::Settle { .. }),
                        UnitClass::Merchant => matches!(command, Command::MoveUnits { .. } | Command::Settle { .. }),
                        UnitClass::Trade => matches!(command, Command::MoveUnits { .. }),
                        _ => anyClass,
                    };
                    u.owner == owner && able && u.tasks.len() < TASK_LIMIT
                })
            })
            .collect();
        if ids.is_empty() {
            return;
        }
        let mut task = command.clone();
        if let Command::ConstructBuilding { kind, tile, wonderId, .. } = command {
            let Some(target) = self.placeFoundation(owner, kind, *tile, wonderId.as_deref()) else {
                return;
            };
            task = Command::RepairBuilding { owner, builders: Vec::new(), target };
        }
        if let Command::MoveUnits { units, .. }
        | Command::AttackUnit { units, .. }
        | Command::AttackBuilding { units, .. } = &mut task
        {
            // Cada um guarda o grupo inteiro, para andar no passo dele e achar o seu lugar na formação.
            units.clone_from(&ids);
        }
        for id in ids {
            match &mut task {
                Command::GatherAt { units, .. }
                | Command::Settle { units, .. }
                | Command::RepairBuilding { builders: units, .. } => *units = vec![id],
                _ => {}
            }
            if let Some(u) = self.unitMut(id) {
                // A exploração não tem fim: termina o trecho atual e segue a fila.
                u.exploring = false;
                // A rota de comércio também não.
                if u.order == UnitOrder::Trade {
                    u.order = UnitOrder::Idle;
                }
                u.tasks.push(task.clone());
            }
        }
    }

    /// Passa para a próxima tarefa quem terminou a atual. Coletar não tem fim: a coleta de antes da
    /// fila é largada na hora, e a que está no meio dela dura `TASK_GATHER_TICKS` de trabalho.
    fn stepTasks(&mut self) {
        let ids: Vec<UnitId> = self.units.iter().filter(|u| !u.tasks.is_empty()).map(|u| u.id).collect();
        for id in ids {
            let Some(u) = self.unitMut(id) else { continue };
            match u.order {
                UnitOrder::Idle => {}
                UnitOrder::Gather { .. } => {
                    let left = u.taskGather.unwrap_or(0);
                    if left > 0 {
                        if u.workAnim != WorkAnim::None || u.returningToDropoff {
                            u.taskGather = Some(left - 1);
                        }
                        continue;
                    }
                }
                _ => continue,
            }
            u.order = UnitOrder::Idle;
            u.taskGather = None;
            let owner = u.owner;
            // Tarefas que perderam o sentido (obra já pronta, alvo morto) não mudam a ordem: pula.
            let mut tasks = std::mem::take(&mut u.tasks);
            while !tasks.is_empty() && self.unit(id).is_some_and(|u| u.order == UnitOrder::Idle) {
                let mut task = tasks.remove(0);
                let pace = self.taskPace(owner, id, &task);
                let mut clicked = None;
                if let Command::MoveUnits { units, target, formation, .. } = &mut task {
                    clicked = Some(*target);
                    if units.iter().filter_map(|&id| self.unit(id)).any(|u| self.isGeneral(u)) {
                        let from = self.unit(id).and_then(|u| u.waypoint);
                        let plan = self.marchPlan(units, *target, *formation, from);
                        if let Some((_, slot)) = plan.into_iter().find(|(member, _)| *member == id) {
                            *target = slot;
                        }
                    } else {
                        *target = self.freeRallySlot(owner, id, *target);
                    }
                }
                if let Command::MoveUnits { units, .. }
                | Command::AttackUnit { units, .. }
                | Command::AttackBuilding { units, .. } = &mut task
                {
                    *units = vec![id];
                }
                self.applyCommand(&task);
                if let Some(u) = self.unitMut(id) {
                    u.pace = pace;
                }
                if let Some(u) = self.unitMut(id).filter(|_| clicked.is_some()) {
                    u.waypoint = clicked;
                    u.waypointQueued = true;
                }
            }
            if let Some(u) = self.unitMut(id) {
                u.tasks = tasks;
                if matches!(u.order, UnitOrder::Gather { .. }) {
                    u.taskGather = Some(TASK_GATHER_TICKS);
                }
            }
        }
    }

    /// Dá o próximo ponto inexplorado a quem está explorando e chegou ao anterior, ou cujo ponto já
    /// foi visto por outra unidade. O território dos rivais fica por último. Sem mais nada ao alcance, a exploração acaba.
    fn stepExploration(&mut self) {
        // A névoa muda a cada 4 ticks; as unidades se revezam para não buscarem todas no mesmo.
        let due = |u: &Unit, tick: u64| u.exploring && (tick + u64::from(u.id.0)) % 4 == 0;
        for i in 0..self.units.len() {
            let u = &self.units[i];
            // Coberta por uma construção, ela não alcança nada: primeiro sai.
            if !due(u, self.tick) || self.isCovered(u) {
                continue;
            }
            let (owner, domain, pos) = (u.owner, u.domain, u.pos);
            let (travel, afloat) = (self.travelDomain(u), self.isAfloat(u));
            let Some(player) = self.players.iter().find(|p| p.id == owner) else { continue };
            let vision = u.visionTiles + player.visionBonus(&self.data);
            let width = self.map.width;
            let unexplored = |(x, y): (u32, u32)| player.fog[(y * width + x) as usize] == FogState::Unexplored;
            if let UnitOrder::Move { target } = u.order {
                // O que ela mesma já enxerga do ponto não conta: segue até lá para ver o que há além.
                if unexplored(self.posToTile(target)) || pos.distance(target) <= Fx::from_num(vision + 2) {
                    continue;
                }
            }
            // Um grupo se espalha: evita os arredores do ponto de cada companheira.
            let taken: Vec<(u32, u32)> = self
                .units
                .iter()
                .filter(|o| o.id != u.id && o.owner == owner && o.exploring)
                .filter_map(|o| o.target.map(|t| self.posToTile(t)))
                .collect();
            let apart = (2 * vision).pow(2);
            let from = self.posToTile(pos);
            let territory = &self.territory;
            let rival = |(x, y): (u32, u32)| territory.ownerAtTile(x, y).is_some_and(|o| o != owner);
            let spread = |tile| taken.iter().all(|&t| tileDistanceSquared(t, tile) >= apart);
            let open = Ground {
                version: self.buildingVersion,
                map: &self.map,
                blocked: &self.blockedTiles,
                domain,
                avoidRivalsOf: None,
            };
            let around = Ground { avoidRivalsOf: Some((owner, territory)), ..open };
            // Primeiro o que se alcança contornando os rivais, depois o que fica além deles e, por
            // fim, o território deles.
            let cache = &mut self.flowCache;
            let ashore = if afloat { None } else { cache
                .nearestReachable(around, from, |t| unexplored(t) && !rival(t), spread)
                .or_else(|| cache.nearestReachable(open, from, |t| unexplored(t) && !rival(t), spread))
                .or_else(|| cache.nearestReachable(open, from, unexplored, spread)) };
            // Vista a própria terra, quem tem Estaleiro segue para as outras.
            let map = &self.map;
            let next = ashore.or_else(|| {
                let sea = Ground { domain: travel, ..open };
                let abroad = |t: (u32, u32)| unexplored(t) && map.isPassableTile(t.0, t.1);
                (travel == MovementDomain::Amphibious).then(|| cache.nearestReachable(sea, from, abroad, spread)).flatten()
            });
            let u = &mut self.units[i];
            u.target = next.map(|(x, y)| Vec2Fx::tileCenter(x, y));
            u.order = u.target.map_or(UnitOrder::Idle, |target| UnitOrder::Move { target });
            u.exploring = next.is_some();
        }
    }

    fn enqueueResearch(
        &mut self,
        owner: PlayerId,
        building: BuildingId,
        id: String,
        ticks: u32,
        cost: &ResourceBundle,
    ) {
        if let Some(p) = self.playerMut(owner) {
            p.resources.subtract(cost);
        }
        if let Ok(idx) = self.buildings.binary_search_by_key(&building, |b| b.id) {
            let order = ResearchOrder { id, remainingTicks: ticks, totalTicks: ticks, paid: Some(*cost) };
            self.buildings[idx].researchQueue.push(order);
        }
    }

    fn cancelResearch(&mut self, owner: PlayerId, building: BuildingId, id: &str) {
        let Ok(idx) = self.buildings.binary_search_by_key(&building, |b| b.id) else { return };
        let b = &self.buildings[idx];
        if b.owner != owner || !b.researchQueue.iter().any(|r| r.id == id) {
            return;
        }
        // Quem depende dela está sempre atrás, na mesma fila: uma passada alcança a corrente toda.
        let mut cancelled: Vec<ResearchOrder> = Vec::new();
        for order in &b.researchQueue {
            let requires = self.data.tech(&order.id).and_then(|t| t.requires.as_ref());
            if order.id == id || requires.is_some_and(|req| cancelled.iter().any(|c| c.id == *req)) {
                cancelled.push(order.clone());
            }
        }
        let mut refund = ResourceBundle::default();
        for order in &cancelled {
            refund.add(&self.researchRefund(owner, order));
        }
        self.buildings[idx].researchQueue.retain(|r| !cancelled.contains(r));
        if let Some(p) = self.playerMut(owner) {
            p.resources.add(&refund);
        }
    }

    /// O que volta de uma pesquisa ou era que não terminou: tudo o que foi pago por ela.
    fn researchRefund(&self, owner: PlayerId, order: &ResearchOrder) -> ResourceBundle {
        order
            .paid
            .or_else(|| self.effectiveTechCost(owner, &order.id))
            .or_else(|| self.effectiveAgeCost(owner))
            .unwrap_or_default()
    }

    /// O último Centro Urbano não pode ser demolido: o império ficaria sem cidade.
    pub fn canDemolish(&self, owner: PlayerId, building: BuildingId) -> bool {
        self.building(building).is_some_and(|b| {
            b.owner == owner && b.hp > 0 && (b.cityId.is_none() || self.cityCount(owner) > 1)
        })
    }

    fn stepDemolition(&mut self) {
        for i in 0..self.buildings.len() {
            let b = &mut self.buildings[i];
            // Um Centro Urbano sem vida está sendo disputado: derrubá-lo não evita a captura.
            let Some(d) = b.demolition.as_mut().filter(|_| b.hp > 0) else { continue };
            d.remainingTicks = d.remainingTicks.saturating_sub(1);
        }
        let done: Vec<Building> = self
            .buildings
            .iter()
            .filter(|b| b.demolition.is_some_and(|d| d.remainingTicks == 0))
            .cloned()
            .collect();
        for b in done {
            if !self.canDemolish(b.owner, b.id) {
                if let Ok(idx) = self.buildings.binary_search_by_key(&b.id, |x| x.id) {
                    self.buildings[idx].demolition = None;
                }
                continue;
            }
            // O que estava na fila não chegou a ser feito: devolve o custo.
            let mut refund = ResourceBundle::default();
            for order in &b.trainQueue {
                refund.add(&self.data.unit(&order.unitKind).map(|d| d.cost).unwrap_or_default());
            }
            for order in &b.researchQueue {
                refund.add(&self.researchRefund(b.owner, order));
            }
            if let Some(p) = self.playerMut(b.owner) {
                p.resources.add(&refund);
            }
            self.removeBuildings(&[b.id]);
        }
    }

    fn stepResearch(&mut self) {
        let mut finished: Vec<(PlayerId, String)> = Vec::new();
        for b in &mut self.buildings {
            if !b.isComplete() || b.hp <= 0 || b.demolition.is_some() {
                continue;
            }
            let Some(current) = b.researchQueue.first_mut() else { continue };
            current.remainingTicks = current.remainingTicks.saturating_sub(1);
            if current.remainingTicks == 0 {
                finished.push((b.owner, b.researchQueue.remove(0).id));
            }
        }
        for (owner, id) in finished {
            let reveals = self.data.tech(&id).map(|t| matches!(t.effect, TechEffect::RevealMap));
            let age = self.data.ages.iter().find(|a| a.id == id).map(|a| a.index);
            if let Some(p) = self.playerMut(owner) {
                if let Some(age) = age {
                    p.age = p.age.max(age);
                } else if let Some(reveals) = reveals {
                    p.researchedTechs.insert(id);
                    p.mapRevealed |= reveals;
                }
            }
            self.reapplyPlayerUpgrades(owner);
            self.recomputeTerritory();
            self.refreshAllFog();
        }
    }

    fn stepProduction(&mut self) {
        let mut spawned: Vec<(PlayerId, String, Vec2Fx, BuildingId)> = Vec::new();
        for b in &mut self.buildings {
            if !b.isComplete() || b.hp <= 0 || b.demolition.is_some() || b.trainQueue.is_empty() {
                continue;
            }
            if b.trainQueue[0].remainingTicks > 0 {
                b.trainQueue[0].remainingTicks -= 1;
            }
            if b.trainQueue[0].remainingTicks == 0 {
                let order = b.trainQueue.remove(0);
                let spawnGoal = Vec2Fx::new(
                    b.centerPos().x,
                    Fx::from_num(b.tile.1 + b.footprint) + Fx::ONE / Fx::from_num(2),
                );
                spawned.push((b.owner, order.unitKind, spawnGoal, b.id));
            }
        }
        for (owner, kind, goal, trainer) in spawned {
            let domain = self
                .data
                .unit(&kind)
                .map_or(MovementDomain::Land, |d| d.domain);
            let mut pos = snapDomainWalkable(&self.map, &self.blockedTiles, domain, goal);
            if domain == MovementDomain::Land && !self.isOpenGround(self.posToTile(pos)) {
                // A frente está fechada por outros prédios: nasce do lado que tem saída.
                let door = self.posToTile(goal - Vec2Fx::fromInts(0, 1));
                if let Some((_, exit)) = self.wayOut(door) {
                    pos = Vec2Fx::tileCenter(exit.0, exit.1);
                }
            }
            if self.data.unit(&kind).is_some_and(|d| d.class == UnitClass::Trade) {
                // Nasce já na rua do mercado.
                self.refreshStreets();
                if let Some((x, y)) = self.streetDoor(trainer).filter(|t| self.isTileWalkable(t.0, t.1)) {
                    pos = Vec2Fx::tileCenter(x, y);
                }
            }
            let id = self.spawnUnitInternal(owner, &kind, pos);
            if self.unit(id).is_some_and(|u| u.class == UnitClass::Trade) {
                if let Some(u) = self.unitMut(id) {
                    u.route = Some(TradeRoute::new(trainer));
                }
                continue;
            }
            let isCitizen = self.unit(id).is_some_and(|u| u.class == UnitClass::Citizen);
            let Some(b) = self.building(trainer) else { continue };
            if let Some(target) = b.rallyPoint {
                self.sendToRally(owner, id, target);
            } else if let Some(job) = self.autoRallyTarget(b).filter(|_| isCitizen) {
                // Sem vaga livre, o cidadão fica ocioso ao lado do Centro Urbano.
                let tile = job.centerTile();
                self.applyCommand(&Command::GatherAt { owner, units: vec![id], tile });
            }
        }
    }

    /// Construção que o próximo cidadão treinado em `trainer` vai ocupar pelo ponto automático: a mais
    /// próxima com vaga. Quem ainda está a caminho já conta como trabalhador.
    pub fn autoRallyTarget(&self, trainer: &Building) -> Option<&Building> {
        let kind = trainer.autoRally.as_ref()?;
        self.buildings
            .iter()
            .filter(|b| {
                b.owner == trainer.owner
                    && self.data.jobOf(&b.kind) == kind
                    && b.isActive()
                    && b.demolition.is_none()
                    && self.buildingAssignedWorkers(b.id) < b.workerSlots
            })
            .min_by_key(|b| (tileDistanceSquared(b.centerTile(), trainer.centerTile()), b.id))
    }

    /// Leva a unidade recém-treinada ao ponto de encontro. Cidadãos já começam a trabalhar
    /// se houver ali um recurso ou uma construção que precise deles.
    fn sendToRally(&mut self, owner: PlayerId, id: UnitId, target: Vec2Fx) {
        if self.unit(id).is_some_and(|u| u.class == UnitClass::Citizen) {
            let tile = (target.x.to_num::<u32>(), target.y.to_num::<u32>());
            self.applyCommand(&Command::GatherAt { owner, units: vec![id], tile });
            if self.unit(id).is_some_and(|u| u.order != UnitOrder::Idle) {
                return;
            }
        }
        if self.unit(id).is_some_and(|u| u.class == UnitClass::Merchant) {
            // O ponto num recurso ou numa cidade independente manda cada Mercador para lá.
            let near = |s: &&Site| s.center().distance(target) <= Fx::from_num(3) && self.wantsMerchant(owner, s);
            if let Some(site) = self.sites.iter().find(near).map(|s| s.id) {
                self.applyCommand(&Command::Settle { owner, units: vec![id], site });
                return;
            }
        }
        let slot = self.freeRallySlot(owner, id, target);
        self.applyCommand(&Command::MoveUnits {
            owner,
            units: vec![id],
            target: slot,
            formation: FormationKind::Box,
        });
    }

    /// Vaga livre mais próxima do ponto de encontro, em anéis quadrados, para a tropa não se empilhar.
    fn freeRallySlot(&self, owner: PlayerId, id: UnitId, target: Vec2Fx) -> Vec2Fx {
        let domain = self.unit(id).map_or(MovementDomain::Land, |u| u.domain);
        let taken: Vec<Vec2Fx> = self
            .units
            .iter()
            .filter(|u| u.owner == owner && u.id != id && u.domain == domain && u.hp > 0)
            .map(|u| u.target.unwrap_or(u.pos))
            .collect();
        let spacing = Fx::from_num(115) / Fx::from_num(100);
        for ring in 0..=5i32 {
            for dy in -ring..=ring {
                for dx in -ring..=ring {
                    if dx.abs().max(dy.abs()) != ring {
                        continue;
                    }
                    let offset = Vec2Fx::new(Fx::from_num(dx), Fx::from_num(dy)) * spacing;
                    let slot = snapDomainWalkable(&self.map, &self.blockedTiles, domain, target + offset);
                    if taken.iter().all(|p| p.distance(slot) >= Fx::from_num(9) / Fx::from_num(10)) {
                        return slot;
                    }
                }
            }
        }
        target
    }

    fn stepEconomy(&mut self) {
        // Reseta estado visual de trabalho antes de reavaliar neste tick.
        for u in &mut self.units {
            u.workAnim = WorkAnim::None;
        }

        // 1. Construção e Reforma/Reparo por cidadãos adjacentes.
        let mut buildWork: Vec<(BuildingId, u32)> = Vec::new();
        let mut repairWork: Vec<(BuildingId, i32)> = Vec::new();
        for i in 0..self.units.len() {
            match self.units[i].order {
                UnitOrder::Build(bid) => {
                    let targetInfo = self
                        .building(bid)
                        .filter(|b| !b.isComplete())
                        .map(|b| (b.edgeDistance(self.units[i].pos), b.centerPos()));
                    if let Some((edgeDist, bCenter)) = targetInfo {
                        if edgeDist <= Fx::from_num(2) {
                            buildWork.push((bid, 2));
                            self.units[i].workAnim = WorkAnim::Building;
                            self.units[i].facing = (bCenter - self.units[i].pos).normalizeOrZero();
                        }
                    }
                }
                UnitOrder::Repair(bid) => {
                    let targetInfo = self
                        .building(bid)
                        .filter(|b| b.owner == self.units[i].owner && b.isComplete() && b.hp < b.maxHp)
                        .map(|b| (b.edgeDistance(self.units[i].pos), b.centerPos()));
                    if let Some((edgeDist, bCenter)) = targetInfo {
                        if edgeDist <= Fx::from_num(2) {
                            repairWork.push((bid, 4));
                            self.units[i].workAnim = WorkAnim::Building;
                            self.units[i].facing = (bCenter - self.units[i].pos).normalizeOrZero();
                        }
                    } else {
                        self.units[i].order = UnitOrder::Idle;
                    }
                }
                _ => {}
            }
        }
        for (bid, heal) in repairWork {
            if let Ok(idx) = self.buildings.binary_search_by_key(&bid, |x| x.id) {
                let b = &mut self.buildings[idx];
                b.hp = (b.hp + heal).min(b.maxHp);
            }
        }
        // Aura passiva do Templo e do Templo Supremo: restaura lentamente unidades/prédios aliados próximos.
        if self.tick % 40 == 0 {
            let temples: Vec<(PlayerId, Vec2Fx, Fx, i32)> = self
                .buildings
                .iter()
                .filter(|b| b.isActive())
                .filter_map(|b| {
                    let def = self.data.building(&b.kind).filter(|d| d.healRadius > 0)?;
                    let radius = Fx::from_num(def.healRadius);
                    Some((b.owner, b.centerPos(), radius * radius, def.healAmount))
                })
                .collect();
            for (tOwner, tPos, auraSq, heal) in temples {
                for u in &mut self.units {
                    if u.owner == tOwner && u.hp < u.maxHp && u.pos.distanceSquared(tPos) <= auraSq {
                        u.hp = (u.hp + heal).min(u.maxHp);
                    }
                }
                for b in &mut self.buildings {
                    if b.owner == tOwner
                        && b.isComplete()
                        && b.hp > 0
                        && b.hp < b.maxHp
                        && b.centerPos().distanceSquared(tPos) <= auraSq
                    {
                        b.hp = (b.hp + 2 * heal).min(b.maxHp);
                    }
                }
            }
        }
        let mut newlyCompleted: Vec<BuildingId> = Vec::new();
        for (bid, amount) in buildWork {
            if let Ok(idx) = self.buildings.binary_search_by_key(&bid, |x| x.id) {
                let b = &mut self.buildings[idx];
                if !b.isComplete() {
                    b.buildProgress = (b.buildProgress + amount).min(b.buildRequired);
                    let targetHp = ((b.maxHp as u64 * b.buildProgress as u64)
                        / b.buildRequired.max(1) as u64) as i32;
                    b.hp = b.hp.max(targetHp).min(b.maxHp);
                    if b.isComplete() {
                        b.hp = b.maxHp;
                        newlyCompleted.push(bid);
                    }
                }
            }
        }
        if !newlyCompleted.is_empty() {
            for bid in newlyCompleted {
                self.onBuildingCompleted(bid);
                self.replaceCommon(bid);
            }
            self.recomputeTerritory();
            self.refreshAllFog();
        }

        // Limpa ordens de construção já finalizadas (se for prédio de recurso com vaga, cidadão começa a coletar!).
        for i in 0..self.units.len() {
            if let UnitOrder::Build(bid) = self.units[i].order {
                match self.building(bid).cloned() {
                    None => self.units[i].order = UnitOrder::Idle,
                    // Com tarefas na fila, segue para a próxima em vez de ficar trabalhando aqui.
                    Some(b) if b.isComplete() && !self.units[i].tasks.is_empty() => {
                        self.units[i].order = UnitOrder::Idle;
                    }
                    Some(b) if b.isComplete() => {
                        if let Some(res) =
                            self.data.building(&b.kind).filter(|_| !b.disabled).and_then(|d| d.producesResource)
                        {
                            let uid = self.units[i].id;
                            let hasSlot = self.buildingAssignedWorkers(b.id) < b.workerSlots;
                            if hasSlot {
                                let workTile = self.workTileFor(&b, &self.claimedHarvestTiles(b.owner));
                                self.units[i].returningToDropoff = false;
                                self.units[i].workCycle = 0;
                                self.units[i].order = UnitOrder::Gather {
                                    resource: res,
                                    tile: workTile,
                                    building: Some(b.id),
                                };
                            } else if let Some(altBid) =
                                self.pickBuildingWithFreeSlot(b.owner, &b.kind, None, uid)
                            {
                                let claimed = self.claimedHarvestTiles(b.owner);
                                let altTile = self.workTileFor(self.building(altBid).unwrap(), &claimed);
                                self.units[i].returningToDropoff = false;
                                self.units[i].workCycle = 0;
                                self.units[i].order = UnitOrder::Gather {
                                    resource: res,
                                    tile: altTile,
                                    building: Some(altBid),
                                };
                            } else {
                                self.units[i].order = UnitOrder::Idle;
                            }
                        } else {
                            self.units[i].order = UnitOrder::Idle;
                        }
                    }
                    _ => {}
                }
            }
        }

        // 2. Atualiza animações e ciclo de trabalho (fazendeiro na fazenda, mercador no mercado, lenhador na floresta).
        for i in 0..self.units.len() {
            let UnitOrder::Gather { resource, tile, building } = self.units[i].order else {
                continue;
            };
            let uPos = self.units[i].pos;
            let uId = self.units[i].id;

            let linkedBuilding = building.and_then(|bid| {
                self.building(bid)
                    .filter(|b| b.owner == self.units[i].owner && b.isComplete())
                    .cloned()
            });

            if let Some(b) = linkedBuilding {
                if b.kind == "farm" {
                    let spot = farmWorkSpot(&b, uId, self.tick);
                    if uPos.distance(spot) <= Fx::from_num(35) / Fx::from_num(100) {
                        self.units[i].workAnim = WorkAnim::Farming;
                        self.units[i].facing = (b.centerPos() - uPos).normalizeOrZero();
                    }
                } else if self.data.jobOf(&b.kind) == "market" {
                    // Funcionários do mercado trabalham DENTRO do pátio comercial com animação!
                    let spot = marketWorkSpot(&b, uId, self.tick);
                    if uPos.distance(spot) <= Fx::from_num(35) / Fx::from_num(100) {
                        self.units[i].workAnim = WorkAnim::Market;
                        self.units[i].facing = (b.centerPos() - uPos).normalizeOrZero();
                    }
                } else if hasClassroom(&b.kind) {
                    let (spot, face, anim) = libraryWorkSpot(&b, self.workerRank(b.id, uId));
                    if uPos.distance(spot) <= Fx::from_num(20) / Fx::from_num(100) {
                        self.units[i].workAnim = anim;
                        self.units[i].facing = (face - uPos).normalizeOrZero();
                    }
                } else if self.worksOutside(&b, tile) {
                    if self.units[i].returningToDropoff {
                        if b.edgeDistance(uPos) <= Fx::from_num(13) / Fx::from_num(10) {
                            self.units[i].returningToDropoff = false;
                            self.units[i].workCycle = 0;
                        }
                    } else {
                        if self.atHarvestTile(uPos, tile) {
                            self.units[i].workAnim = if resource == ResourceKind::Metal {
                                WorkAnim::Mining
                            } else {
                                WorkAnim::Chopping
                            };
                            self.units[i].facing =
                                (Vec2Fx::tileCenter(tile.0, tile.1) - uPos).normalizeOrZero();
                            self.units[i].workCycle += 1;
                            if self.units[i].workCycle >= 70 {
                                self.units[i].returningToDropoff = true;
                                self.units[i].workCycle = 0;
                            }
                        }
                    }
                } else if b.edgeDistance(uPos) <= Fx::from_num(18) / Fx::from_num(10) {
                    let mut face = b.centerPos();
                    if b.kind == "mine" {
                        if let Some((spot, rock)) = self.mineWorkSpot(&b, uId) {
                            if uPos.distance(spot) <= Fx::from_num(25) / Fx::from_num(100) {
                                face = rock;
                            } else if uPos != self.units[i].prevPos {
                                continue; // Ainda a caminho da pedra.
                            }
                        }
                    }
                    self.units[i].facing = (face - uPos).normalizeOrZero();
                    self.units[i].workAnim = match resource {
                        ResourceKind::Metal => WorkAnim::Mining,
                        ResourceKind::Wood => WorkAnim::Chopping,
                        ResourceKind::Food => WorkAnim::Farming,
                        ResourceKind::Wealth => WorkAnim::Market,
                        _ => WorkAnim::Working,
                    };
                }
            } else {
                let targetPos = Vec2Fx::tileCenter(tile.0, tile.1);
                if self.atHarvestTile(uPos, tile) {
                    self.units[i].facing = (targetPos - uPos).normalizeOrZero();
                    self.units[i].workAnim = match resource {
                        ResourceKind::Wood => WorkAnim::Chopping,
                        ResourceKind::Metal => WorkAnim::Mining,
                        _ => WorkAnim::Working,
                    };
                }
            }
        }

        // 3. Coleta periódica a cada 1 segundo (20 ticks) respeitando vagas por prédio e limite por cidade.
        if self.tick % u64::from(TICKS_PER_SECOND) != 0 {
            return;
        }

        let playerIds: Vec<PlayerId> = self.players.iter().map(|p| p.id).collect();
        for pid in playerIds {
            let Some(player) = self.player(pid) else { continue };
            let cap = player.effectiveCommerceCap(&self.data, self.cityCount(pid));
            let sources = self.productionSources(pid);
            let (mut caps, mut finalRates) = (ResourceBundle::ZERO, ResourceBundle::ZERO);
            for kind in ResourceKind::ALL {
                let Some(production) = self.production(pid, kind, &sources) else { continue };
                caps.addOne(kind, production.cap);
                finalRates.addOne(kind, production.total);
            }

            if let Some(p) = self.playerMut(pid) {
                p.commerceCap = cap;
                p.resourceCaps = caps;
                p.gatherRates = finalRates;
                // Acumula `ratePerMin` por segundo e converte cada 60 unidades em 1 recurso inteiro.
                for kind in ResourceKind::ALL {
                    let rate = finalRates.get(kind);
                    p.gatherAccum.addOne(kind, rate);
                    let whole = p.gatherAccum.get(kind) / 60;
                    if whole > 0 {
                        p.resources.addOne(kind, whole);
                        p.gatherAccum.addOne(kind, -whole * 60);
                    }
                }
            }
        }
    }

    fn stepMovement(&mut self) {
        let count = self.units.len();
        if count == 0 {
            return;
        }
        self.flowCache.beginTick();
        let commandSpeed: Vec<(PlayerId, String, i32)> = self
            .players
            .iter()
            .flat_map(|p| self.data.units.iter().map(move |u| (p, u)))
            .filter_map(|(p, u)| Some((p.id, u.id.clone(), p.commandAura(&self.data, &u.id)?.speedPct)))
            .collect();
        let positions: Vec<Vec2Fx> = self.units.iter().map(|u| u.pos).collect();
        let stepSepRadius = Fx::from_num(68) / Fx::from_num(100);
        let sepRadiusSq = stepSepRadius * stepSepRadius;

        for i in 0..count {
            self.units[i].prevPos = self.units[i].pos;
            if self.isCovered(&self.units[i]) {
                self.walkOut(i);
                continue;
            }

            let moveGoal = self.computeMoveGoal(i);
            let Some((goalPos, stopDist)) = moveGoal else { continue };

            let unitPos = self.units[i].pos;
            let body = self.units[i].domain;
            let domain = self.travelDomain(&self.units[i]);
            let afloat = self.isAfloat(&self.units[i]);
            let distToGoal = unitPos.distance(goalPos);
            let attacking = matches!(self.units[i].order, UnitOrder::AttackUnit(_) | UnitOrder::AttackBuilding(_));
            // Do barco não se luta: só para depois de desembarcar.
            let stopDist = if afloat && attacking { fxFromHundredths(30) } else { stopDist };
            if attacking && distToGoal <= stopDist + Fx::from_num(CHARGE_TILES) {
                self.units[i].pace = 0;
            }
            let mut stepLength = self.units[i].speed / Fx::from_num(TICKS_PER_SECOND);
            if self.units[i].pace > 0 {
                // O passo do grupo já conta o bônus do General.
                stepLength = fxFromHundredths(self.units[i].pace) / Fx::from_num(TICKS_PER_SECOND);
            } else if let Some(officer) = &self.units[i].officer {
                let owner = self.units[i].owner;
                let pct = commandSpeed.iter().find(|(o, kind, _)| *o == owner && kind == officer).map_or(0, |c| c.2);
                stepLength = stepLength * Fx::from_num(100 + pct) / Fx::from_num(100);
            }
            if afloat {
                stepLength = fxFromHundredths(BOAT_SPEED) / Fx::from_num(TICKS_PER_SECOND);
            } else if body == MovementDomain::Land && self.map.tileAtPos(unitPos) == Some(TerrainType::River) {
                stepLength = stepLength * Fx::from_num(WADE_PCT) / Fx::from_num(100);
            }

            let isWalkableHere = |world: &SimWorld, p: Vec2Fx| -> bool {
                if domain == MovementDomain::Air {
                    return true;
                }
                let (tx, ty) = world.posToTile(p);
                isDomainTilePassable(&world.map, &world.blockedTiles, domain, tx, ty)
            };

            // Uma carruagem em marcha passa por vários pontos antes do destino.
            let arriving = match self.units[i].order {
                UnitOrder::Move { target } if target == goalPos => Some(target),
                _ => None,
            };
            if distToGoal <= stopDist {
                if let Some(target) = arriving {
                    if distToGoal <= stepLength {
                        if isWalkableHere(self, target) {
                            self.units[i].pos = target;
                        }
                        self.units[i].target = None;
                        self.units[i].order = UnitOrder::Idle;
                        continue;
                    }
                } else {
                    continue;
                }
            }

            // Unidades aéreas voam direto ao destino; terrestres e navais usam Flow Field do seu domínio.
            let goalTile = self.posToTile(goalPos);
            let curTile = self.posToTile(unitPos);
            let open = Ground {
                version: self.buildingVersion,
                map: &self.map,
                blocked: &self.blockedTiles,
                domain,
                avoidRivalsOf: None,
            };
            // Quem explora contorna o território dos rivais enquanto houver caminho por fora.
            let owner = self.units[i].owner;
            let goalIsRival = self.territory.ownerAtTile(goalTile.0, goalTile.1).is_some_and(|o| o != owner);
            let detour = if self.units[i].exploring && !goalIsRival {
                let around = Ground { avoidRivalsOf: Some((owner, &self.territory)), ..open };
                self.flowCache.direction(around, goalTile, curTile)
            } else {
                (0, 0)
            };
            let dir = if (domain == MovementDomain::Air && detour == (0, 0))
                || (distToGoal <= Fx::from_num(3) / Fx::from_num(2)
                    && isWalkableHere(self, goalPos)
                    // Nas estradas, um tile logo ali pode estar atrás de uma quina.
                    && (self.units[i].class != UnitClass::Trade || self.stepsTo(unitPos, goalTile)))
            {
                (goalPos - unitPos).normalizeOrZero()
            } else {
                let flowDir =
                    if detour == (0, 0) { self.flowCache.direction(open, goalTile, curTile) } else { detour };
                if flowDir == (0, 0) {
                    (goalPos - unitPos).normalizeOrZero()
                } else {
                    let nextCenter = Vec2Fx::tileCenter(
                        (curTile.0 as i32 + i32::from(flowDir.0)) as u32,
                        (curTile.1 as i32 + i32::from(flowDir.1)) as u32,
                    );
                    (nextCenter - unitPos).normalizeOrZero()
                }
            };

            // Força leve de separação entre unidades do mesmo domínio próximas.
            let mut sep = Vec2Fx::ZERO;
            for (j, &otherPos) in positions.iter().enumerate() {
                if i == j || self.units[j].domain != body {
                    continue;
                }
                let diff = unitPos - otherPos;
                let dSq = diff.lengthSquared();
                if dSq > Fx::ZERO && dSq < sepRadiusSq {
                    let d = dSq.sqrt();
                    let push = (stepSepRadius - d) / stepSepRadius;
                    sep = sep + (diff * (push / d));
                }
            }
            let combinedDir = (dir + sep * (Fx::from_num(35) / Fx::from_num(100))).normalizeOrZero();
            if combinedDir == Vec2Fx::ZERO {
                continue;
            }

            let step = if distToGoal <= stepLength && matches!(self.units[i].order, UnitOrder::Move { .. }) {
                goalPos - unitPos
            } else {
                combinedDir * stepLength
            };
            let nextPos = self.map.clampPoint(unitPos + step);

            if isWalkableHere(self, nextPos) {
                self.units[i].pos = nextPos;
                self.units[i].facing = combinedDir;
                if arriving.is_some() && nextPos == goalPos {
                    self.units[i].target = None;
                    self.units[i].order = UnitOrder::Idle;
                }
            } else {
                let slideX = self.map.clampPoint(Vec2Fx::new(nextPos.x, unitPos.y));
                let slideY = self.map.clampPoint(Vec2Fx::new(unitPos.x, nextPos.y));
                if step.x != Fx::ZERO && isWalkableHere(self, slideX) {
                    self.units[i].pos = slideX;
                    self.units[i].facing = (slideX - unitPos).normalizeOrZero();
                } else if step.y != Fx::ZERO && isWalkableHere(self, slideY) {
                    self.units[i].pos = slideY;
                    self.units[i].facing = (slideY - unitPos).normalizeOrZero();
                } else if matches!(self.units[i].order, UnitOrder::Move { .. }) {
                    self.units[i].target = None;
                    self.units[i].order = UnitOrder::Idle;
                }
            }
        }
    }

    /// Terreno que os trabalhadores desta construção colhem fora dela.
    fn harvestTerrain(kind: &str) -> Option<TerrainType> {
        match kind {
            "lumber_camp" => Some(TerrainType::Forest),
            "mine" => Some(TerrainType::Mountain),
            _ => None,
        }
    }

    /// O trabalhador de `b` colhe no tile de mata ou montanha e traz a carga de volta.
    pub(crate) fn worksOutside(&self, b: &Building, tile: (u32, u32)) -> bool {
        Self::harvestTerrain(&b.kind).is_some_and(|t| self.map.tile(tile.0, tile.1) == Some(t))
    }

    /// Onde um novo trabalhador de `b` vai trabalhar, longe dos tiles em `claimed`.
    pub(crate) fn workTileFor(&self, b: &Building, claimed: &[(u32, u32)]) -> (u32, u32) {
        Self::harvestTerrain(&b.kind)
            .and_then(|terrain| {
                // A mina fica colada na montanha: afasta o posto dela, ou não haveria viagem de volta.
                let mut avoid = claimed.to_vec();
                if terrain == TerrainType::Mountain {
                    avoid.push(b.centerTile());
                }
                self.findSpacedTile(terrain, b.centerTile(), 14, &avoid)
            })
            .unwrap_or_else(|| b.centerTile())
    }

    /// Posto do minerador na encosta: o chão livre ao lado do tile de montanha, encostado na rocha.
    fn rockFace(&self, tile: (u32, u32)) -> Option<Vec2Fx> {
        if self.map.tile(tile.0, tile.1) != Some(TerrainType::Mountain) {
            return None;
        }
        [(0, 1), (1, 0), (-1, 0), (0, -1)].into_iter().find_map(|(dx, dy): (i32, i32)| {
            let (x, y) = (tile.0 as i32 + dx, tile.1 as i32 + dy);
            (x >= 0 && y >= 0 && self.isTileWalkable(x as u32, y as u32)).then(|| {
                let reach = fxFromHundredths(62);
                let away = Vec2Fx::new(Fx::from_num(dx) * reach, Fx::from_num(dy) * reach);
                Vec2Fx::tileCenter(tile.0, tile.1) + away
            })
        })
    }

    /// Para onde andar, e a que distância parar, para colher no tile.
    fn harvestGoal(&self, tile: (u32, u32)) -> (Vec2Fx, Fx) {
        self.rockFace(tile).map_or_else(
            || (Vec2Fx::tileCenter(tile.0, tile.1), fxFromHundredths(145)),
            |spot| (spot, fxFromHundredths(20)),
        )
    }

    fn atHarvestTile(&self, pos: Vec2Fx, tile: (u32, u32)) -> bool {
        let (goal, stop) = self.harvestGoal(tile);
        pos.distance(goal) <= stop + fxFromHundredths(35)
    }

    /// Posição da unidade entre os trabalhadores de uma construção, a partir de 0.
    fn workerRank(&self, building: BuildingId, unitId: UnitId) -> usize {
        self.units
            .iter()
            .take_while(|u| u.id != unitId)
            .filter(|u| matches!(u.order, UnitOrder::Gather { building: Some(id), .. } if id == building))
            .count()
    }

    /// Sem montanha por perto (partidas antigas), o minerador fica na própria mina: o posto dele e a
    /// pedra que ele quebra. Cada um tem o seu, fora da base da mina; `None`
    /// se não houver chão livre para todos.
    fn mineWorkSpot(&self, mine: &Building, unitId: UnitId) -> Option<(Vec2Fx, Vec2Fx)> {
        // (posto, pedra) em centésimos de tile. As pedras existem no modelo da mina no cliente.
        const SPOTS: [((i32, i32), (i32, i32)); 6] = [
            ((230, 62), (170, 60)),
            ((42, 230), (42, 162)),
            ((-30, 85), (30, 85)),
            ((110, -30), (110, 45)),
            ((30, -30), (45, 40)),
            ((-30, 165), (42, 162)),
        ];
        let at = |(x, y): (i32, i32)| {
            Vec2Fx::new(
                Fx::from_num(mine.tile.0) + fxFromHundredths(x),
                Fx::from_num(mine.tile.1) + fxFromHundredths(y),
            )
        };
        SPOTS
            .iter()
            .map(|&(spot, rock)| (at(spot), at(rock)))
            .filter(|&(spot, _)| self.map.clampPoint(spot) == spot && self.isPosWalkable(spot))
            .nth(self.workerRank(mine.id, unitId))
    }

    fn computeMoveGoal(&self, unitIndex: usize) -> Option<(Vec2Fx, Fx)> {
        let u = &self.units[unitIndex];
        // Parada, luta de onde está; só uma ordem a tira do lugar.
        if u.stance == Stance::Hold && u.post.is_some() {
            return None;
        }
        match u.order {
            UnitOrder::Idle => None,
            UnitOrder::Trade => self.tradeGoal(u),
            UnitOrder::Settle(site) => self.settleGoal(u, site),
            UnitOrder::Move { target } => Some(match self.wagonGoals.get(&u.id) {
                // Um ponto no meio do caminho.
                Some(&ahead) if ahead != target => (ahead, Fx::ZERO),
                _ => (target, Fx::from_num(15) / Fx::from_num(100)),
            }),
            UnitOrder::AttackUnit(targetId) => {
                let target = self.unit(targetId)?;
                Some((target.pos, u.range))
            }
            UnitOrder::AttackBuilding(bid) => {
                let b = self.building(bid)?;
                // Sem vida, a cidade espera quem a conquiste: até os arqueiros chegam perto.
                let stop = if b.hp <= 0 && canCaptureCities(u.class) {
                    Fx::from_num(CAPTURE_RADIUS - 1)
                } else {
                    u.range + Fx::from_num(b.footprint) / Fx::from_num(2)
                };
                Some((b.centerPos(), stop))
            }
            UnitOrder::Build(bid) | UnitOrder::Repair(bid) => {
                let b = self.building(bid)?;
                let stop = Fx::from_num(b.footprint) / Fx::from_num(2) + Fx::from_num(85) / Fx::from_num(100);
                Some((b.centerPos(), stop))
            }
            UnitOrder::Gather { tile, building, .. } => {
                if let Some(bid) = building {
                    let b = self.building(bid)?;
                    if b.kind == "farm" {
                        let spot = farmWorkSpot(b, u.id, self.tick);
                        Some((spot, Fx::from_num(20) / Fx::from_num(100)))
                    } else if self.data.jobOf(&b.kind) == "market" {
                        let spot = marketWorkSpot(b, u.id, self.tick);
                        Some((spot, Fx::from_num(20) / Fx::from_num(100)))
                    } else if hasClassroom(&b.kind) {
                        let (spot, ..) = libraryWorkSpot(b, self.workerRank(bid, u.id));
                        Some((spot, Fx::from_num(10) / Fx::from_num(100)))
                    } else if self.worksOutside(b, tile) {
                        if u.returningToDropoff {
                            let stop = Fx::from_num(b.footprint) / Fx::from_num(2)
                                + Fx::from_num(55) / Fx::from_num(100);
                            Some((b.centerPos(), stop))
                        } else {
                            Some(self.harvestGoal(tile))
                        }
                    } else {
                        // De longe, vai até a mina; já perto dela, para o próprio posto.
                        if b.kind == "mine" && b.edgeDistance(u.pos) <= Fx::from_num(18) / Fx::from_num(10) {
                            if let Some((spot, _)) = self.mineWorkSpot(b, u.id) {
                                return Some((spot, Fx::from_num(15) / Fx::from_num(100)));
                            }
                        }
                        let stop = Fx::from_num(b.footprint) / Fx::from_num(2)
                            + Fx::from_num(65) / Fx::from_num(100);
                        Some((b.centerPos(), stop))
                    }
                } else {
                    Some(self.harvestGoal(tile))
                }
            }
        }
    }

    /// Inimigo mais próximo dentro do raio da unidade, contado do posto dela. Na defesa, só vale o que
    /// alcança sem uma grande volta: ela não sai atrás de quem está na outra margem de um rio.
    fn nearestEnemyUnit(&mut self, unitIndex: usize) -> Option<UnitId> {
        let u = &self.units[unitIndex];
        let radius = u.aggroRadius() + if u.stance == Stance::Hold { fxFromHundredths(UNIT_REACH) } else { Fx::ZERO };
        let center = if u.stance == Stance::Defend { u.post.unwrap_or(u.pos) } else { u.pos };
        let near = self
            .units
            .iter()
            // A guarda das cidades independentes deixa passar quem não é de guerra.
            .filter(|o| u.owner != PlayerId::NATIVE || !o.class.isCivilian())
            .filter(|o| o.owner != u.owner && o.hp > 0 && center.distanceSquared(o.pos) <= radius * radius)
            .map(|o| (u.pos.distanceSquared(o.pos), o.id, o.pos));
        if u.stance != Stance::Defend || u.domain == MovementDomain::Air {
            return near.min_by_key(|&(distance, id, _)| (distance, id)).map(|(_, id, _)| id);
        }
        let mut near: Vec<(Fx, UnitId, Vec2Fx)> = near.collect();
        near.sort_by_key(|&(distance, id, _)| (distance, id));
        let from = self.posToTile(u.pos);
        let ground = Ground {
            version: self.buildingVersion,
            map: &self.map,
            blocked: &self.blockedTiles,
            domain: u.domain,
            avoidRivalsOf: None,
        };
        // Procurar caminho custa mais: as unidades se revezam e só olham os primeiros.
        let looks = (self.tick + u64::from(u.id.0)) % 4 == 0;
        for (distance, id, pos) in near.into_iter().take(4) {
            let inPlace = |(x, y): (u32, u32)| Vec2Fx::tileCenter(x, y).distance(pos) <= u.range;
            if distance <= u.range * u.range || (looks && self.flowCache.reachesWithin(ground, from, RAID_WALK, inPlace)) {
                return Some(id);
            }
        }
        None
    }

    /// Se o alvo que a unidade escolheu sozinha saiu de onde o modo dela a deixa ir.
    fn strays(&self, u: &Unit) -> bool {
        let Some(post) = u.post else { return false };
        let leash = u.aggroRadius() + Fx::from_num(DEFEND_LEASH);
        match (u.stance, &u.order) {
            (Stance::Defend, _) if u.isReturning() => false,
            // Ela mesma também não vai longe, nem para dar a volta num obstáculo.
            (Stance::Defend, UnitOrder::AttackUnit(id)) => {
                u.pos.distance(post) > leash || self.unit(*id).is_some_and(|t| t.pos.distance(post) > leash)
            }
            (Stance::Hold, UnitOrder::AttackUnit(id)) => {
                self.unit(*id).is_some_and(|t| t.pos.distance(u.pos) > u.range + fxFromHundredths(UNIT_REACH))
            }
            (Stance::Hold, UnitOrder::AttackBuilding(id)) => self.building(*id).is_some_and(|b| b.hp <= 0),
            _ => false,
        }
    }

    /// Acabada a luta, quem está na defesa volta ao posto; os outros ficam onde estão.
    fn returnToPost(&mut self, i: usize) {
        let u = &self.units[i];
        let Some(post) = u.post.filter(|post| u.stance == Stance::Defend && *post != u.pos) else {
            self.units[i].post = None;
            return;
        };
        // Uma construção pode ter sido erguida ali nesse meio-tempo.
        let post = snapDomainWalkable(&self.map, &self.blockedTiles, u.domain, post);
        let u = &mut self.units[i];
        u.post = Some(post);
        u.target = Some(post);
        u.order = UnitOrder::Move { target: post };
        u.waypoint = None;
        u.pace = 0;
    }

    /// Começa uma luta por conta própria.
    fn engage(&mut self, i: usize, order: UnitOrder) {
        let u = &mut self.units[i];
        u.post = u.post.or(Some(u.pos));
        u.target = None;
        u.raiding = matches!(order, UnitOrder::AttackBuilding(_));
        u.order = order;
        u.pace = 0;
    }

    /// Construção que uma unidade sem ordens ataca: primeiro a cidade sem vida que ela pode conquistar,
    /// depois o que atira nela e, por fim, a mais próxima. Só vale o que alcança sem uma grande volta.
    fn nearestEnemyBuilding(&mut self, unitIndex: usize) -> Option<BuildingId> {
        let u = &self.units[unitIndex];
        let hold = u.stance == Stance::Hold;
        let radius = u.aggroRadius() + if hold { fxFromHundredths(BUILDING_REACH) } else { Fx::ZERO };
        let center = if u.stance == Stance::Defend { u.post.unwrap_or(u.pos) } else { u.pos };
        let mut targets: Vec<(u8, Fx, BuildingId)> = self
            .buildings
            .iter()
            .filter(|b| b.owner != u.owner && (b.hp > 0 || (!hold && b.cityId.is_some() && canCaptureCities(u.class))))
            .filter(|b| b.edgeDistance(center) <= radius)
            .map(|b| {
                let armed = b.isActive() && self.data.building(&b.kind).is_some_and(|d| d.attack > 0);
                let rank = if b.hp <= 0 { 0 } else if armed { 1 } else { 2 };
                (rank, b.edgeDistance(u.pos), b.id)
            })
            .collect();
        targets.sort();
        let from = self.posToTile(u.pos);
        let ground = Ground {
            version: self.buildingVersion,
            map: &self.map,
            blocked: &self.blockedTiles,
            domain: u.domain,
            avoidRivalsOf: None,
        };
        for (_, distance, id) in targets {
            let Ok(index) = self.buildings.binary_search_by_key(&id, |b| b.id) else { continue };
            let b = &self.buildings[index];
            let inPlace = |p: Vec2Fx| {
                if b.hp <= 0 { p.distance(b.centerPos()) <= Fx::from_num(CAPTURE_RADIUS) } else { b.edgeDistance(p) <= u.range }
            };
            if hold
                || u.domain == MovementDomain::Air
                || (b.hp > 0 && distance <= u.range)
                || self.flowCache.reachesWithin(ground, from, RAID_WALK, |(x, y)| inPlace(Vec2Fx::tileCenter(x, y)))
            {
                return Some(id);
            }
        }
        None
    }

    fn stepCombatAndCapture(&mut self) {
        // 1. Limpeza de alvos perdidos e escolha automática dos próximos.
        for i in 0..self.units.len() {
            if self.units[i].attackCooldown > 0 {
                self.units[i].attackCooldown -= 1;
            }
            let u = &self.units[i];
            if u.class.isCivilian() {
                continue;
            }
            let lost = match u.order {
                UnitOrder::AttackUnit(tid) => self.unit(tid).is_none_or(|t| t.owner == u.owner),
                // Uma cidade já sem vida só interessa a quem pode conquistá-la, e à carruagem que o acompanha.
                UnitOrder::AttackBuilding(bid) => self.building(bid).is_none_or(|b| {
                    b.owner == u.owner || (b.hp <= 0 && !canCaptureCities(u.class) && u.class != UnitClass::Supply)
                }),
                _ => false,
            };
            // A construção que escolheu sozinha não segura as ordens na fila, nem a volta ao posto.
            let hurried = (u.isRaiding() || u.isReturning()) && !u.tasks.is_empty();
            if u.order == UnitOrder::Idle || hurried {
                // Chegou de volta, não saiu do lugar ou tem mais o que fazer.
                self.units[i].post = None;
            }
            if lost || hurried || self.strays(&self.units[i]) {
                self.units[i].order = UnitOrder::Idle;
                self.units[i].target = None;
            }
            // Com tarefas na fila ou explorando, segue adiante em vez de parar para lutar.
            let u = &self.units[i];
            let returning = u.isReturning();
            if self.isAfloat(u) || !(u.isAvailable() || returning) || !u.tasks.is_empty() || u.exploring || u.class == UnitClass::Supply {
                continue;
            }
            if let Some(tid) = self.nearestEnemyUnit(i) {
                self.engage(i, UnitOrder::AttackUnit(tid));
                continue;
            }
            let u = &self.units[i];
            // A guarda das cidades independentes só enfrenta quem chega perto: não sai derrubando construções.
            let raids = u.owner != PlayerId::NATIVE;
            if raids && (u.order == UnitOrder::Idle || returning) && (self.tick + u64::from(u.id.0)) % 4 == 0 {
                // Procurar construção custa mais: as unidades se revezam.
                if let Some(bid) = self.nearestEnemyBuilding(i) {
                    self.engage(i, UnitOrder::AttackBuilding(bid));
                }
            }
            if self.units[i].order == UnitOrder::Idle {
                self.returnToPost(i);
            }
        }

        // 2. Ataques de unidades.
        let mut unitDmg: Vec<(UnitId, i32)> = Vec::new();
        let mut bldDmg: Vec<(BuildingId, i32)> = Vec::new();

        for i in 0..self.units.len() {
            // Mandada atacar, a carruagem acompanha as tropas até o seu alcance e para ali.
            if self.units[i].attackCooldown > 0 || self.units[i].class == UnitClass::Supply || self.isAfloat(&self.units[i]) {
                continue;
            }
            let attacker = self.units[i].clone();
            match attacker.order {
                UnitOrder::AttackUnit(tid) => {
                    let targetInfo = self
                        .unit(tid)
                        .filter(|t| t.owner != attacker.owner)
                        .map(|t| (t.pos, t.class, t.armor, t.owner));
                    if let Some((tPos, tClass, tArmor, victim)) = targetInfo {
                        if attacker.pos.distance(tPos)
                            <= attacker.range + fxFromHundredths(UNIT_REACH)
                        {
                            let mult = counterMultiplierPct(attacker.class, tClass);
                            let dmg = computeDamage(attacker.attack, mult, tArmor);
                            unitDmg.push((tid, dmg));
                            self.units[i].attackCooldown = attacker.attackCooldownMax;
                            self.units[i].facing = (tPos - attacker.pos).normalizeOrZero();
                            self.combatEvents.push(CombatEvent {
                                tick: self.tick,
                                owner: attacker.owner,
                                victim: Some(victim),
                                from: attacker.pos,
                                to: tPos,
                                isRanged: attacker.range > Fx::from_num(2),
                                isSiege: attacker.class == UnitClass::Siege,
                            });
                        }
                    }
                }
                UnitOrder::AttackBuilding(bid) => {
                    let targetInfo = self
                        .building(bid)
                        .filter(|t| t.owner != attacker.owner && t.hp > 0)
                        .map(|t| (t.centerPos(), t.edgeDistance(attacker.pos), t.armor, t.owner));
                    if let Some((tCenter, edgeDist, tArmor, victim)) = targetInfo {
                        if edgeDist <= attacker.range + fxFromHundredths(BUILDING_REACH) {
                            let mult = buildingCounterMultiplierPct(attacker.class);
                            let dmg = computeDamage(attacker.attack, mult, tArmor);
                            bldDmg.push((bid, dmg));
                            self.units[i].attackCooldown = attacker.attackCooldownMax;
                            self.units[i].facing = (tCenter - attacker.pos).normalizeOrZero();
                            self.combatEvents.push(CombatEvent {
                                tick: self.tick,
                                owner: attacker.owner,
                                victim: Some(victim),
                                from: attacker.pos,
                                to: tCenter,
                                isRanged: attacker.range > Fx::from_num(2),
                                isSiege: attacker.class == UnitClass::Siege,
                            });
                        }
                    }
                }
                _ => {}
            }
        }

        // 3. Fogo defensivo de Torres e Centros Urbanos saudáveis.
        for bi in 0..self.buildings.len() {
            if self.buildings[bi].attackCooldown > 0 {
                self.buildings[bi].attackCooldown -= 1;
            }
            if !self.buildings[bi].isActive()
                || self.buildings[bi].attackCooldown > 0
            {
                continue;
            }
            let Some(def) = self.data.building(&self.buildings[bi].kind).cloned() else {
                continue;
            };
            if def.attack <= 0 {
                continue;
            }
            let bCenter = self.buildings[bi].centerPos();
            let bOwner = self.buildings[bi].owner;
            let range = fxFromHundredths(def.attackRangeHundredths);
            let rangeSq = range * range;
            let mut best: Option<(Fx, UnitId, Vec2Fx, i32, PlayerId)> = None;
            for u in &self.units {
                if u.owner == bOwner || u.hp <= 0 {
                    continue;
                }
                let dSq = bCenter.distanceSquared(u.pos);
                if dSq <= rangeSq && best.is_none_or(|(bd, ..)| dSq < bd) {
                    best = Some((dSq, u.id, u.pos, u.armor, u.owner));
                }
            }
            if let Some((_, tid, tPos, tArmor, victim)) = best {
                let dmg = computeDamage(def.attack, 100, tArmor);
                unitDmg.push((tid, dmg));
                self.buildings[bi].attackCooldown = def.attackCooldownTicks;
                self.combatEvents.push(CombatEvent {
                    tick: self.tick,
                    owner: bOwner,
                    victim: Some(victim),
                    from: bCenter,
                    to: tPos,
                    isRanged: true,
                    isSiege: false,
                });
            }
        }

        // Aplica danos às unidades e remove mortas.
        for (uid, dmg) in unitDmg {
            if let Some(u) = self.unitMut(uid) {
                u.hp -= dmg;
            }
        }
        self.units.retain(|u| u.hp > 0);

        // Aplica danos às construções; Centros Urbanos chegam a 0 HP e ficam capturáveis!
        let mut destroyedBuildings: Vec<BuildingId> = Vec::new();
        for (bid, dmg) in bldDmg {
            let protection = self.building(bid).map_or(0, |b| self.protectionPct(b));
            let dmg = (dmg * (100 - protection) / 100).max(1);
            if let Ok(idx) = self.buildings.binary_search_by_key(&bid, |b| b.id) {
                let isCity = self.buildings[idx].cityId.is_some();
                self.buildings[idx].hp = (self.buildings[idx].hp - dmg).max(0);
                if !isCity && self.buildings[idx].hp == 0 {
                    destroyedBuildings.push(bid);
                }
            }
        }
        if !destroyedBuildings.is_empty() {
            self.removeBuildings(&destroyedBuildings);
        }

        // 4. Captura de Cidades (quando Centro Urbano está com 0 HP e há infantaria, arqueiros ou cavalaria inimiga próxima).
        let mut capturedCities: Vec<(CityId, PlayerId)> = Vec::new();
        for ci in 0..self.cities.len() {
            let city = &self.cities[ci];
            let Some(b) = self.building(city.buildingId) else { continue };
            if b.hp > 0 {
                self.cities[ci].captureProgress = 0;
                self.cities[ci].capturingPlayer = None;
                continue;
            }
            let cPos = b.centerPos();
            let cOwner = city.owner;
            let defenderNear = self.units.iter().any(|u| {
                u.owner == cOwner
                    && !u.class.isCivilian()
                    && u.class != UnitClass::Supply
                    && u.pos.distance(cPos) <= Fx::from_num(4)
            });
            if defenderNear {
                continue;
            }
            let mut attackers = self
                .units
                .iter()
                .filter(|u| {
                    u.owner != cOwner
                        && canCaptureCities(u.class)
                        && u.pos.distance(cPos) <= Fx::from_num(CAPTURE_RADIUS)
                })
                .map(|u| u.owner);
            // Com mais de um império em volta, segue tomando a cidade quem já tinha começado.
            let first = attackers.next();
            let attacker = city.capturingPlayer.filter(|&p| first == Some(p) || attackers.any(|o| o == p)).or(first);

            if let Some(capturer) = attacker {
                if self.cities[ci].capturingPlayer != Some(capturer) {
                    self.cities[ci].capturingPlayer = Some(capturer);
                    self.cities[ci].captureProgress = 0;
                }
                self.cities[ci].captureProgress = (self.cities[ci].captureProgress + 5).min(100);
                if self.cities[ci].captureProgress >= 100 {
                    capturedCities.push((self.cities[ci].id, capturer));
                }
            } else if self.cities[ci].captureProgress > 0 {
                self.cities[ci].captureProgress = self.cities[ci].captureProgress.saturating_sub(2);
            }
        }

        for (cid, newOwner) in capturedCities {
            // Neste mesmo tick, ele pode ter perdido a última cidade.
            if self.player(newOwner).is_some_and(|p| p.defeatedBy.is_none()) {
                self.transferCity(cid, newOwner);
            }
        }
    }

    pub(crate) fn removeBuildings(&mut self, ids: &[BuildingId]) {
        for id in ids {
            if let Some(b) = self.building(*id).cloned() {
                self.markFootprint(&b, false);
            }
        }
        self.buildings.retain(|b| !ids.contains(&b.id));
        self.cities.retain(|c| !ids.contains(&c.buildingId));
        self.recomputeTerritory();
    }

    pub(crate) fn transferCity(&mut self, cityId: CityId, newOwner: PlayerId) {
        let Some(cIdx) = self.cities.iter().position(|c| c.id == cityId) else { return };
        let oldOwner = self.cities[cIdx].owner;
        let centerTile = self.cities[cIdx].centerTile;
        let radius = self.cityRadius(&self.cities[cIdx]) as i32;
        let cityBid = self.cities[cIdx].buildingId;
        // As construções principais seguem a cidade a que pertencem, mesmo as que ficam na borda dela.
        let principals: Vec<BuildingId> = self
            .buildings
            .iter()
            .filter(|b| b.owner == oldOwner && self.isPrincipal(b))
            .filter(|b| self.nearestCity(oldOwner, b.centerTile()).is_some_and(|c| c.id == cityId))
            .map(|b| b.id)
            .collect();

        self.cities[cIdx].owner = newOwner;
        self.cities[cIdx].captureProgress = 0;
        self.cities[cIdx].capturingPlayer = None;

        // Converte o Centro Urbano (com 40% de HP restaurado) e prédios periféricos da cidade.
        for b in &mut self.buildings {
            if b.id == cityBid {
                b.founder = b.founder.or(Some(oldOwner));
                b.owner = newOwner;
                b.hp = (b.maxHp * 40) / 100;
                b.trainQueue.clear();
                b.rallyPoint = None;
                b.autoRally = None;
                b.researchQueue.clear();
                b.demolition = None;
            } else if b.owner == oldOwner && b.cityId.is_none() {
                let isPrincipal = self.data.building(&b.kind).is_some_and(|d| d.isPrincipal);
                let (bx, by) = b.centerTile();
                let dx = bx as i32 - centerTile.0 as i32;
                let dy = by as i32 - centerTile.1 as i32;
                if if isPrincipal { principals.contains(&b.id) } else { dx * dx + dy * dy <= radius * radius } {
                    b.disabled = isPrincipal;
                    b.founder = b.founder.or(Some(oldOwner));
                    b.owner = newOwner;
                    b.trainQueue.clear();
                    b.rallyPoint = None;
                    b.autoRally = None;
                    b.researchQueue.clear();
                    b.demolition = None;
                }
            }
        }

        // Quem trabalhava ou construía ali para o antigo dono larga o serviço.
        for i in 0..self.units.len() {
            let (UnitOrder::Gather { building: Some(site), .. } | UnitOrder::Build(site)) = self.units[i].order else {
                continue;
            };
            if self.units[i].owner == oldOwner && self.building(site).is_some_and(|b| b.owner != oldOwner) {
                self.units[i].order = UnitOrder::Idle;
            }
        }

        self.recomputeTerritory();
        self.refreshAllFog();

        if self.cityCount(oldOwner) == 0 {
            self.eliminate(oldOwner, newOwner);
        }
    }

    /// Um império sem cidades caiu. Vence quem fica sozinho; enquanto houver outros em guerra, o que restava dele
    /// some do mapa, para ninguém perder tempo caçando sobras.
    fn eliminate(&mut self, fallen: PlayerId, by: PlayerId) {
        if let Some(p) = self.playerMut(fallen) {
            p.defeatedBy = Some(by);
        }
        if self.cities.iter().all(|c| c.owner == by) {
            self.winner = Some(by);
            return;
        }
        self.units.retain(|u| u.owner != fallen);
        let ruins: Vec<BuildingId> = self.buildings.iter().filter(|b| b.owner == fallen).map(|b| b.id).collect();
        self.removeBuildings(&ruins);
        self.freeCitiesOf(fallen);
        self.refreshAllFog();
    }

    fn isGeneral(&self, u: &Unit) -> bool {
        self.data.unit(&u.kind).is_some_and(|d| d.command.is_some())
    }

    /// Cada unidade de guerra terrestre vai para o Imperador, se ele estiver na seleção e tiver lugar, ou para
    /// o General mais próximo que ainda tenha; sobram as mais distantes.
    fn assignCommand(&mut self, owner: PlayerId, ids: &[UnitId]) {
        let ids: BTreeSet<UnitId> = ids.iter().copied().collect();
        let own = || ids.iter().filter_map(|&id| self.unit(id)).filter(|u| u.owner == owner);
        let Some(player) = self.player(owner) else { return };
        // Cada um com quantas tropas ainda pode receber.
        let mut generals: Vec<(UnitId, Vec2Fx, u32)> =
            own().filter_map(|u| Some((u.id, u.pos, player.commandAura(&self.data, &u.kind)?.troops))).collect();
        let mut pairs: Vec<(Reverse<u32>, Fx, UnitId, usize)> = own()
            .filter(|u| !u.class.isCivilian() && u.domain == MovementDomain::Land && !self.isGeneral(u))
            .flat_map(|u| generals.iter().enumerate().map(move |(g, (_, at, room))| (Reverse(*room), at.distanceSquared(u.pos), u.id, g)).collect::<Vec<_>>())
            .collect();
        // Um General sozinho na seleção mantém o grupo que já tem.
        if pairs.is_empty() {
            return;
        }
        pairs.sort();
        for u in self.units.iter_mut().filter(|u| u.owner == owner) {
            if u.commander.is_some_and(|c| generals.iter().any(|(id, ..)| *id == c)) {
                u.commander = None;
            }
        }
        let mut placed = BTreeSet::new();
        for (_, _, id, g) in pairs {
            let (general, _, room) = &mut generals[g];
            if *room > 0 && placed.insert(id) {
                *room -= 1;
                let general = *general;
                if let Some(u) = self.unitMut(id) {
                    u.commander = Some(general);
                }
            }
        }
    }

    fn roleOf(&self, u: &Unit) -> Role {
        match u.class {
            _ if self.isGeneral(u) => Role::General,
            UnitClass::Cavalry => Role::Cavalry,
            UnitClass::Archer => Role::Archer,
            UnitClass::Siege => Role::Siege,
            UnitClass::Supply | UnitClass::Citizen | UnitClass::Trade | UnitClass::Merchant => Role::Baggage,
            UnitClass::Infantry | UnitClass::Naval | UnitClass::Air => Role::Infantry,
        }
    }

    /// Velocidade de cada unidade que recebe a mesma ordem: a da tropa mais lenta, com o cerco e os
    /// suprimentos na conta e o bônus de quem tem um General. Cidadãos e comércio não contam e andam por si, e quem
    /// está só também (0).
    fn groupPaces(&self, owner: PlayerId, ids: &[UnitId]) -> Vec<(UnitId, i32)> {
        let units: Vec<&Unit> = ids.iter().filter_map(|&id| self.unit(id)).filter(|u| u.owner == owner).collect();
        let troops = || units.iter().filter(|u| !u.class.isCivilian());
        let slowest = troops().map(|u| self.marchSpeed(u)).min().filter(|_| troops().count() > 1).unwrap_or(0);
        units.iter().map(|u| (u.id, if u.class.isCivilian() { 0 } else { slowest })).collect()
    }

    /// Velocidade própria da unidade, em centésimos, como se estivesse perto do seu General.
    fn marchSpeed(&self, u: &Unit) -> i32 {
        let officer = if self.isGeneral(u) { Some(u) } else { u.commander.and_then(|id| self.unit(id)) };
        let bonus = officer
            .zip(self.player(u.owner))
            .and_then(|(officer, player)| player.commandAura(&self.data, &officer.kind))
            .map_or(0, |aura| aura.speedPct);
        (u.speed * Fx::from_num(100 + bonus)).round().to_num::<i32>()
    }

    /// Passo de uma tarefa da fila de `id`: conta só quem ainda a tem pela frente ou já a está fazendo.
    fn taskPace(&self, owner: PlayerId, id: UnitId, task: &Command) -> i32 {
        let (Command::MoveUnits { units, .. }
        | Command::AttackUnit { units, .. }
        | Command::AttackBuilding { units, .. }) = task
        else {
            return 0;
        };
        let doing = |u: &Unit| match task {
            Command::MoveUnits { target, .. } => u.waypointQueued && u.waypoint == Some(*target),
            Command::AttackUnit { target, .. } => u.order == UnitOrder::AttackUnit(*target),
            Command::AttackBuilding { target, .. } => u.order == UnitOrder::AttackBuilding(*target),
            _ => false,
        };
        let together: Vec<UnitId> = units
            .iter()
            .copied()
            .filter(|&m| m == id || self.unit(m).is_some_and(|u| doing(u) || u.tasks.contains(task)))
            .collect();
        self.groupPaces(owner, &together).into_iter().find(|(m, _)| *m == id).map_or(0, |(_, pace)| pace)
    }

    /// Onde cada unidade do grupo para. Com um General entre elas, em ordem de batalha; sem ele, soltas.
    /// `from` é de onde o grupo vem, se não for de onde está.
    fn marchPlan(
        &self,
        ids: &[UnitId],
        target: Vec2Fx,
        formation: FormationKind,
        from: Option<Vec2Fx>,
    ) -> Vec<(UnitId, Vec2Fx)> {
        let units: Vec<&Unit> = ids.iter().filter_map(|&id| self.unit(id)).collect();
        let general = units.iter().find(|u| self.isGeneral(u));
        let mut plan = Vec::with_capacity(units.len());
        // Navios ficam na água e aeronaves voam livres: cada domínio se arruma por si.
        for domain in [MovementDomain::Land, MovementDomain::Naval, MovementDomain::Air] {
            let group: Vec<&Unit> = units.iter().copied().filter(|u| u.domain == domain).collect();
            if group.is_empty() {
                continue;
            }
            let sum = group.iter().fold(Vec2Fx::ZERO, |sum, u| sum + u.pos);
            let size = Fx::from_num(group.len() as i32);
            let center = Vec2Fx::new(sum.x / size, sum.y / size);
            let offsets = if let Some(general) = general {
                let mut forward = (target - from.unwrap_or(center)).normalizeOrZero();
                if forward == Vec2Fx::ZERO {
                    forward = general.facing.normalizeOrZero();
                }
                if forward == Vec2Fx::ZERO {
                    forward = Vec2Fx::fromInts(1, 0);
                }
                let right = forward.perpendicular();
                // Na fila, cada um consulta o plano quando chega a sua vez: ele não pode depender de onde os
                // outros estão, ou dois achariam o mesmo lugar.
                let settled = from.is_none_or(|p| p == target);
                let side = |u: &Unit| if settled { (u.pos - center).dot(right) } else { Fx::ZERO };
                let troops: Vec<(Role, Fx)> = group.iter().map(|u| (self.roleOf(u), side(u))).collect();
                battleOrder(&troops, formation, forward)
            } else {
                let (x, y) = self.posToTile(target);
                let around: Vec<Vec2Fx> = group.iter().map(|u| u.pos - center).collect();
                looseSpots(&around, y * self.map.width + x)
            };
            plan.extend(group.iter().zip(offsets).map(|(u, offset)| {
                let slot = snapDomainWalkable(&self.map, &self.blockedTiles, domain, target + offset);
                (u.id, slot)
            }));
        }
        plan
    }

    /// Troca a formação de um grupo com General. Quem está parado ou em marcha vai para o novo lugar, na
    /// frente do destino atual; quem luta, trabalha ou explora continua o que faz.
    fn reform(&mut self, owner: PlayerId, ids: &[UnitId], formation: FormationKind) {
        let ids: Vec<UnitId> = ids.iter().copied().filter(|&id| self.unit(id).is_some_and(|u| u.owner == owner)).collect();
        let Some(general) = ids.iter().filter_map(|&id| self.unit(id)).find(|u| self.isGeneral(u)) else { return };
        let marching = matches!(general.order, UnitOrder::Move { .. });
        let heading = general.waypoint.filter(|_| marching);
        let free: Vec<UnitId> = ids
            .iter()
            .copied()
            .filter(|&id| {
                self.unit(id).is_some_and(|u| !u.exploring && matches!(u.order, UnitOrder::Idle | UnitOrder::Move { .. }))
            })
            .collect();
        let sum = free.iter().filter_map(|&id| self.unit(id)).fold(Vec2Fx::ZERO, |sum, u| sum + u.pos);
        let size = Fx::from_num(free.len().max(1) as i32);
        let target = heading.unwrap_or(Vec2Fx::new(sum.x / size, sum.y / size));
        for &id in &ids {
            if let Some(u) = self.unitMut(id) {
                u.formation = formation;
            }
        }
        let from = if heading.is_none() { Some(target) } else { None };
        let paces = self.groupPaces(owner, &free);
        for (id, slot) in self.marchPlan(&free, target, formation, from) {
            let pace = paces.iter().find(|p| p.0 == id).map_or(0, |p| p.1);
            if let Some(u) = self.unitMut(id) {
                u.target = Some(slot);
                u.order = UnitOrder::Move { target: slot };
                u.waypoint = heading;
                u.pace = pace;
                u.post = None;
            }
        }
    }

    /// Diz quem está sob comando neste tick. A vida atual acompanha a máxima na mesma proporção, para que
    /// entrar e sair do alcance do General não cure ninguém.
    fn stepCommand(&mut self) {
        let generals: Vec<(UnitId, PlayerId, Vec2Fx, Fx, String)> = self
            .units
            .iter()
            .filter_map(|u| {
                let radius = Fx::from_num(self.data.unit(&u.kind)?.command?.radius);
                Some((u.id, u.owner, u.pos, radius * radius, u.kind.clone()))
            })
            .collect();
        for u in &mut self.units {
            let general = u.commander.and_then(|c| generals.iter().find(|(id, owner, ..)| *id == c && *owner == u.owner));
            if general.is_none() {
                u.commander = None;
            }
            let officer = generals
                .iter()
                .find(|(id, ..)| *id == u.id)
                .or(general.filter(|(_, _, at, sq, _)| at.distanceSquared(u.pos) <= *sq))
                .map(|(.., kind)| kind);
            if officer == u.officer.as_ref() {
                continue;
            }
            u.officer = officer.cloned();
            let Some(player) = self.players.iter().find(|p| p.id == u.owner) else { continue };
            let Some(def) = self.data.unit(&u.kind) else { continue };
            let (maxHp, _, armor) = player.effectiveUnitStats(&self.data, def, u.officer.as_deref());
            let old = u.maxHp.max(1);
            u.hp = ((u.hp * maxHp + old / 2) / old).clamp(1, maxHp.max(1));
            u.maxHp = maxHp;
            u.armor = armor;
        }
    }

    /// Atrito: dano periódico das tropas de terra em solo inimigo, menor sob o comando de um General e
    /// nenhum perto de uma carruagem de suprimentos do próprio império.
    fn stepAttrition(&mut self) {
        let mut died = false;
        let wagons: Vec<(PlayerId, Vec2Fx, Fx)> = self
            .units
            .iter()
            .filter(|u| u.hp > 0)
            .filter_map(|u| {
                let radius = Fx::from_num(self.data.unit(&u.kind)?.supplyRadius);
                (radius > 0).then_some((u.owner, u.pos, radius * radius))
            })
            .collect();
        for i in 0..self.units.len() {
            self.units[i].supplied = false;
            if self.units[i].class == UnitClass::Citizen
                || self.units[i].owner == PlayerId::NATIVE
                || self.units[i].domain != MovementDomain::Land
            {
                self.units[i].inEnemyTerritory = false;
                continue;
            }
            let owner = self.units[i].owner;
            let pos = self.units[i].pos;
            let tileOwner = self.territory.ownerAtPos(&self.map, pos);
            if let Some(hostile) = tileOwner.filter(|&o| o != owner) {
                self.units[i].inEnemyTerritory = true;
                if wagons.iter().any(|(o, at, sq)| *o == owner && at.distanceSquared(pos) <= *sq) {
                    self.units[i].supplied = true;
                    self.units[i].attritionTimer = 0;
                    continue;
                }
                self.units[i].attritionTimer += 1;
                if self.units[i].attritionTimer >= 40 {
                    self.units[i].attritionTimer = 0;
                    let reduction = self
                        .player(owner)
                        .map_or(0, |p| p.attritionReductionPct(&self.data, self.units[i].officer.as_deref()));
                    let enemyBonus = self
                        .player(hostile)
                        .map_or(0, |p| p.enemyAttritionBonusPct(&self.data));
                    let dmg = ((4 * (100 + enemyBonus) * (100 - reduction)) / 10_000).max(1);
                    self.units[i].hp -= dmg;
                    if self.units[i].hp <= 0 {
                        died = true;
                    }
                }
            } else {
                self.units[i].inEnemyTerritory = false;
                self.units[i].attritionTimer = 0;
            }
        }
        if died {
            self.units.retain(|u| u.hp > 0);
        }
    }

    // --- Helpers internos ---

    pub(crate) fn spawnUnitInternal(&mut self, owner: PlayerId, kind: &str, pos: Vec2Fx) -> UnitId {
        let def = self
            .data
            .unit(kind)
            .cloned()
            .unwrap_or_else(|| self.data.units[0].clone());
        let (maxHp, attack, armor, age) = self
            .player(owner)
            .map(|p| {
                let (h, a, r) = p.effectiveUnitStats(&self.data, &def, None);
                (h, a, r, p.age)
            })
            .unwrap_or((def.hp, def.attack, def.armor, 0));

        let id = UnitId(self.nextUnitId);
        self.nextUnitId += 1;
        let name = if def.automatic { self.crownRuler(owner) } else { None };
        let speed = if kind == "infantry" && self.cities.is_empty() {
            // Preserva exatamente velocidade 3 tiles/s nos cenários simples da fase 0/1.
            Fx::from_num(3)
        } else {
            unitSpeed(&def, self.player(owner))
        };
        self.units.push(Unit {
            id,
            owner,
            kind: def.id,
            class: def.class,
            domain: def.domain,
            pos,
            prevPos: pos,
            facing: Vec2Fx::fromInts(1, 0),
            target: None,
            speed,
            hp: maxHp,
            maxHp,
            attack,
            armor,
            range: fxFromHundredths(def.rangeHundredths),
            attackCooldown: 0,
            attackCooldownMax: def.attackCooldownTicks,
            visionTiles: def.visionTiles,
            order: UnitOrder::Idle,
            tasks: Vec::new(),
            taskGather: None,
            waypoint: None,
            waypointQueued: false,
            pace: 0,
            exploring: false,
            raiding: false,
            stance: Stance::Attack,
            post: None,
            commander: None,
            officer: None,
            name,
            route: None,
            formation: FormationKind::Box,
            eraTier: age,
            inEnemyTerritory: false,
            supplied: false,
            attritionTimer: 0,
            workAnim: WorkAnim::None,
            workCycle: 0,
            returningToDropoff: false,
        });
        id
    }

    pub(crate) fn spawnCompletedBuilding(
        &mut self,
        owner: PlayerId,
        kind: &str,
        tile: (u32, u32),
        wonderId: Option<String>,
    ) -> Option<BuildingId> {
        let def = self.data.building(kind)?.clone();
        let bid = BuildingId(self.nextBuildingId);
        self.nextBuildingId += 1;
        let workerSlots = self.computeWorkerSlots(&def.id, tile, def.footprint);
        let building = Building {
            id: bid,
            owner,
            kind: def.id,
            wonderId,
            tile,
            footprint: def.footprint,
            hp: def.hp,
            maxHp: def.hp,
            armor: def.armor,
            buildProgress: def.buildTicks,
            buildRequired: def.buildTicks,
            workerSlots,
            trainQueue: Vec::new(),
            rallyPoint: None,
            autoRally: None,
            founder: None,
            disabled: false,
            researchQueue: Vec::new(),
            demolition: None,
            attackCooldown: 0,
            cityId: None,
        };
        self.markFootprint(&building, true);
        self.buildings.push(building);
        self.onBuildingCompleted(bid);
        Some(bid)
    }

    fn onBuildingCompleted(&mut self, bid: BuildingId) {
        let Some(b) = self.building(bid).cloned() else { return };
        let Some(def) = self.data.building(&b.kind).cloned() else { return };

        if def.isCityCenter && b.cityId.is_none() {
            let cid = CityId(self.nextCityId);
            self.nextCityId += 1;
            let cityName = self.nextCityName(b.owner);
            self.cities.push(City {
                id: cid,
                owner: b.owner,
                name: cityName,
                centerTile: b.centerTile(),
                buildingId: bid,
                baseRadius: def.borderRadius,
                captureProgress: 0,
                capturingPlayer: None,
                size: 0,
            });
            if let Ok(idx) = self.buildings.binary_search_by_key(&bid, |x| x.id) {
                self.buildings[idx].cityId = Some(cid);
            }
        }

        if def.isWonder {
            if let Some(wId) = &b.wonderId {
                if let Some(p) = self.playerMut(b.owner) {
                    if !p.wondersBuilt.iter().any(|x| x == wId) {
                        p.wondersBuilt.push(wId.clone());
                    }
                }
                self.reapplyPlayerUpgrades(b.owner);
            }
        }
        self.refreshPrincipals();
        self.refreshCitySizes();
    }

    /// A primeira cidade leva o nome da capital histórica; as outras, um nome sorteado entre os que
    /// ninguém usou na partida. O sorteio sai da semente do mapa e do tick, igual em todos os pares.
    fn nextCityName(&mut self, owner: PlayerId) -> String {
        let Some(player) = self.playerMut(owner) else { return "Cidade".into() };
        let founded = player.citiesFounded;
        player.citiesFounded += 1;
        let nation = player.nationId.clone();
        let isFree = |name: &&String| self.cities.iter().all(|c| c.name != **name);
        let Some(names) = self.data.cityNames.iter().find(|c| c.nation == nation) else {
            return format!("Cidade {}", founded + 1);
        };
        if founded == 0 && isFree(&&names.capital) {
            return names.capital.clone();
        }
        let free: Vec<&String> =
            names.cities.iter().chain(&names.villages).filter(|n| isFree(n)).collect();
        if free.is_empty() {
            // O número da cidade é único na partida.
            return format!("Nova {} {}", names.capital, self.nextCityId);
        }
        let mut hasher = Fnv1a::default();
        (self.map.seed, self.tick, self.nextCityId).hash(&mut hasher);
        free[(hasher.finish() % free.len() as u64) as usize].clone()
    }

    pub(crate) fn reapplyPlayerUpgrades(&mut self, owner: PlayerId) {
        let Some(player) = self.player(owner).cloned() else { return };
        for u in &mut self.units {
            if u.owner != owner {
                continue;
            }
            let Some(def) = self.data.unit(&u.kind) else { continue };
            let (newMaxHp, newAtk, newArmor) = player.effectiveUnitStats(&self.data, def, u.officer.as_deref());
            let hpDelta = (newMaxHp - u.maxHp).max(0);
            u.maxHp = newMaxHp;
            u.hp = (u.hp + hpDelta).min(newMaxHp);
            u.attack = newAtk;
            u.armor = newArmor;
            u.eraTier = player.age;
            u.speed = unitSpeed(def, Some(&player));
        }
    }

    fn markFootprint(&mut self, b: &Building, solid: bool) {
        for dy in 0..b.footprint {
            for dx in 0..b.footprint {
                let (tx, ty) = (b.tile.0 + dx, b.tile.1 + dy);
                if isSolidTile(b, dy) && tx < self.map.width && ty < self.map.height {
                    self.blockedTiles[(ty * self.map.width + tx) as usize] = solid;
                }
            }
        }
        self.buildingVersion += 1;
    }

    /// Escolhe o prédio preferido se tiver vaga (ou o cidadão já estiver nele), senão outro do mesmo tipo com vaga.
    fn pickBuildingWithFreeSlot(
        &self,
        owner: PlayerId,
        kind: &str,
        preferred: Option<BuildingId>,
        unitId: UnitId,
    ) -> Option<BuildingId> {
        let hasSlotFor = |bid: BuildingId| -> bool {
            let Some(b) = self.building(bid) else { return false };
            if b.owner != owner || self.data.jobOf(&b.kind) != self.data.jobOf(kind) || !b.isActive() {
                return false;
            }
            let alreadyThere = self.unit(unitId).is_some_and(|u| {
                matches!(u.order, UnitOrder::Gather { building: Some(id), .. } if id == bid)
            });
            alreadyThere || self.buildingAssignedWorkers(bid) < b.workerSlots
        };
        if let Some(pref) = preferred {
            if hasSlotFor(pref) {
                return Some(pref);
            }
        }
        self.buildings
            .iter()
            .find(|b| hasSlotFor(b.id))
            .map(|b| b.id)
    }

    /// Alcance da própria cidade, sem os bônus do império. A cidade inicial não encolhe se o Palácio levar
    /// a capital para outra. A fronteira vai além: ver `EMPIRE_REACH_PCT`.
    fn cityRadius(&self, city: &City) -> u32 {
        if !Self::isFoundingCity(city) && !self.isCapital(city) {
            return city.baseRadius;
        }
        self.building(city.buildingId)
            .and_then(|b| self.data.building(&b.kind))
            .map_or(city.baseRadius, |d| d.capitalBorderRadius.max(city.baseRadius))
    }

    /// Alcance da cidade com os bônus do império: é a área em que as construções são dela.
    pub fn cityRange(&self, city: &City) -> u32 {
        let bonus = self.player(city.owner).map_or(0, |p| p.borderRadiusBonus(&self.data));
        self.cityRadius(city) + bonus + self.templeBonus(city)
    }

    /// Alcance que a cidade ganha do Templo dela. Não acumula.
    fn templeBonus(&self, city: &City) -> u32 {
        self.buildings
            .iter()
            .filter(|b| b.owner == city.owner && b.isActive())
            .filter_map(|b| {
                let bonus = self.data.building(&b.kind)?.cityRadiusBonus;
                (bonus > 0 && self.nearestCity(b.owner, b.centerTile())?.id == city.id).then_some(bonus)
            })
            .max()
            .unwrap_or(0)
    }

    pub(crate) fn recomputeTerritory(&mut self) {
        self.refreshPrincipals();
        self.refreshCitySizes();
        let mut sources: Vec<(PlayerId, (u32, u32), u32)> = Vec::new();
        for city in &self.cities {
            sources.push((city.owner, city.centerTile, self.cityRange(city) * EMPIRE_REACH_PCT / 100));
        }
        for b in &self.buildings {
            if !b.isComplete() || b.disabled || b.cityId.is_some() {
                continue;
            }
            if let Some(def) = self.data.building(&b.kind) {
                if def.borderRadius > 0 {
                    sources.push((b.owner, b.centerTile(), def.borderRadius));
                }
            }
        }
        self.territory.recompute(&sources);
    }

    fn refreshAllFog(&mut self) {
        let (w, h) = (self.map.width, self.map.height);
        for pi in 0..self.players.len() {
            let pid = self.players[pi].id;
            let visionBonus = self.players[pi].visionBonus(&self.data);
            let revealAll = self.players[pi].mapRevealed;

            let mut sources: Vec<((u32, u32), u32)> = Vec::new();
            for u in &self.units {
                if u.owner == pid {
                    sources.push((self.posToTile(u.pos), u.visionTiles + visionBonus));
                }
            }
            for b in &self.buildings {
                if b.owner == pid {
                    let baseVis = self.data.building(&b.kind).map_or(6, |d| d.visionTiles);
                    sources.push((b.centerTile(), baseVis + visionBonus));
                }
            }
            for s in self.sites.iter().filter(|s| s.holder == Some(pid) && !s.houses.is_empty()) {
                sources.push((s.tile, TOWN_VISION + visionBonus));
            }

            let player = &mut self.players[pi];
            if updateFog(w, h, &mut player.fog, &mut player.fogTrail, &sources, revealAll) {
                player.fogVersion += 1;
            }
        }
    }

    fn posToTile(&self, pos: Vec2Fx) -> (u32, u32) {
        let clamped = self.map.clampPoint(pos);
        let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, self.map.width.saturating_sub(1) as i32)
            as u32;
        let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, self.map.height.saturating_sub(1) as i32)
            as u32;
        (tx, ty)
    }

    /// Escolhe um local espaçoso para capital (longe das bordas do mapa e cercado de terra passável).
    fn findSpaciousCapitalSite(&self, preferred: (u32, u32)) -> (u32, u32) {
        let margin = 8u32.min(self.map.width / 5).min(self.map.height / 5);
        let maxX = self.map.width.saturating_sub(margin + 3);
        let maxY = self.map.height.saturating_sub(margin + 3);
        let mut best: Option<(i32, u32, u32)> = None;
        let fits = |tx: u32, ty: u32| (0..9).all(|i| self.isTileWalkable(tx + i % 3, ty + i / 3));

        // Além daqui, nem um lugar todo de terra compensaria a distância até o ponto desejado, se ele serve.
        let reach = if fits(preferred.0, preferred.1) { 9 * 9 * 4 * 8 } else { i32::MAX };
        for ty in margin..=maxY {
            for tx in margin..=maxX {
                let away = (tx as i32 - preferred.0 as i32).pow(2) + (ty as i32 - preferred.1 as i32).pow(2);
                if away > reach || !fits(tx, ty) {
                    continue;
                }
                // Conta tiles passáveis num entorno 9x9 e penaliza distância ao quadrante desejado.
                let mut land = 0i32;
                for dy in -3i32..=5 {
                    for dx in -3i32..=5 {
                        let nx = tx as i32 + dx;
                        let ny = ty as i32 + dy;
                        if nx >= 0
                            && ny >= 0
                            && self.isTileWalkable(nx as u32, ny as u32)
                        {
                            land += 1;
                        }
                    }
                }
                let dpx = tx as i32 - preferred.0 as i32;
                let dpy = ty as i32 - preferred.1 as i32;
                let distPenalty = (dpx * dpx + dpy * dpy) / 8;
                let score = land * 4 - distPenalty;
                if best.is_none_or(|(bs, _, _)| score > bs) {
                    best = Some((score, tx, ty));
                }
            }
        }
        best.map(|(_, tx, ty)| (tx, ty))
            .unwrap_or_else(|| self.findBuildSiteNear(preferred, 3))
    }

    /// Tiles de mata e montanha já ocupados por lenhadores e mineradores do jogador.
    pub(crate) fn claimedHarvestTiles(&self, owner: PlayerId) -> Vec<(u32, u32)> {
        self.units
            .iter()
            .filter(|u| u.owner == owner)
            .filter_map(|u| match u.order {
                UnitOrder::Gather { tile, .. } => Some(tile),
                _ => None,
            })
            .filter(|t| {
                matches!(self.map.tile(t.0, t.1), Some(TerrainType::Forest | TerrainType::Mountain))
            })
            .collect()
    }

    /// Escolhe um tile alcançável de `terrain` perto de `center`, de preferência afastado dos que já
    /// têm trabalhador: 2 tiles na mata, 3 na montanha, para os mineradores se espalharem em volta dela.
    fn findSpacedTile(
        &self,
        terrain: TerrainType,
        center: (u32, u32),
        maxRadius: i32,
        avoid: &[(u32, u32)],
    ) -> Option<(u32, u32)> {
        let spacing = if terrain == TerrainType::Mountain { 3 } else { 2 };
        let mut candidates: Vec<(i32, u32, u32)> = Vec::new();
        for dy in -maxRadius..=maxRadius {
            for dx in -maxRadius..=maxRadius {
                let dSq = dx * dx + dy * dy;
                if dSq > maxRadius * maxRadius {
                    continue;
                }
                let nx = center.0 as i32 + dx;
                let ny = center.1 as i32 + dy;
                if nx < 0 || ny < 0 || nx >= self.map.width as i32 || ny >= self.map.height as i32 {
                    continue;
                }
                let (ux, uy) = (nx as u32, ny as u32);
                if self.map.tile(ux, uy) != Some(terrain) {
                    continue;
                }
                let hasWalkableAdj = [(1, 0), (-1, 0), (0, 1), (0, -1)].iter().any(|(ax, ay)| {
                    let tx = nx + ax;
                    let ty = ny + ay;
                    tx >= 0 && ty >= 0 && self.isTileWalkable(tx as u32, ty as u32)
                });
                if hasWalkableAdj {
                    candidates.push((dSq, uy, ux));
                }
            }
        }
        if candidates.is_empty() {
            return None;
        }
        candidates.sort_unstable();

        // 1ª preferência: tile afastado de qualquer trabalhador já alocado.
        if let Some(&(_, uy, ux)) = candidates.iter().find(|&&(_, uy, ux)| {
            avoid.iter().all(|&(ax, ay)| {
                let dx = ux as i32 - ax as i32;
                let dy = uy as i32 - ay as i32;
                dx * dx + dy * dy >= spacing * spacing
            })
        }) {
            return Some((ux, uy));
        }

        // 2ª preferência: qualquer tile ainda não usado.
        if let Some(&(_, uy, ux)) =
            candidates.iter().find(|&&(_, uy, ux)| !avoid.contains(&(ux, uy)))
        {
            return Some((ux, uy));
        }

        let (_, uy, ux) = candidates[0];
        Some((ux, uy))
    }

    /// Encontra o tile de floresta mais próximo de `center` que tenha pelo menos um vizinho caminhável.
    #[cfg(test)]
    fn findNearestGatherableForest(&self, center: (u32, u32), maxRadius: i32) -> Option<(u32, u32)> {
        self.findSpacedTile(TerrainType::Forest, center, maxRadius, &[])
    }

    /// Encontra a construção aliada completa mais próxima de determinado tipo.
    fn findNearestFriendlyBuilding(
        &self,
        owner: PlayerId,
        kind: &str,
        tile: (u32, u32),
        maxRadius: i32,
    ) -> Option<BuildingId> {
        let maxSq = maxRadius * maxRadius;
        let mut best: Option<(i32, BuildingId)> = None;
        for b in &self.buildings {
            if b.owner != owner || b.kind != kind || !b.isComplete() {
                continue;
            }
            let (bx, by) = b.centerTile();
            let dx = bx as i32 - tile.0 as i32;
            let dy = by as i32 - tile.1 as i32;
            let dSq = dx * dx + dy * dy;
            if dSq <= maxSq && best.is_none_or(|(bd, _)| dSq < bd) {
                best = Some((dSq, b.id));
            }
        }
        best.map(|(_, id)| id)
    }

    /// Busca determinística por uma área quadrada `footprint x footprint` passável perto de `center`.
    pub(crate) fn findBuildSiteNear(&self, center: (u32, u32), footprint: u32) -> (u32, u32) {
        let fits = |tx: u32, ty: u32| -> bool {
            if tx + footprint > self.map.width || ty + footprint > self.map.height {
                return false;
            }
            for dy in 0..footprint {
                for dx in 0..footprint {
                    let (ux, uy) = (tx + dx, ty + dy);
                    if !self.isTileWalkable(ux, uy) || self.isRiver(ux, uy) || self.buildingAtTile(ux, uy).is_some() {
                        return false;
                    }
                }
            }
            true
        };

        let cx = center.0.min(self.map.width.saturating_sub(footprint));
        let cy = center.1.min(self.map.height.saturating_sub(footprint));
        if fits(cx, cy) {
            return (cx, cy);
        }
        let maxR = self.map.width.max(self.map.height) as i32;
        for r in 1..=maxR {
            for dy in -r..=r {
                for dx in -r..=r {
                    if dx.abs().max(dy.abs()) != r {
                        continue;
                    }
                    let nx = cx as i32 + dx;
                    let ny = cy as i32 + dy;
                    if nx < 0 || ny < 0 {
                        continue;
                    }
                    if fits(nx as u32, ny as u32) {
                        return (nx as u32, ny as u32);
                    }
                }
            }
        }
        (cx, cy)
    }
}

/// Velocidade de uma unidade, com o que os recursos exclusivos do império dão à classe dela.
fn unitSpeed(def: &UnitDef, player: Option<&PlayerState>) -> Fx {
    let pct = player.map_or(0, |p| p.boon.troop(def.class).speedPct);
    fxFromHundredths(def.speedHundredths * (100 + pct) / 100)
}

/// Se a construção ocupa de fato esse tile da base. Na Universidade e na Academia, só o prédio, no
/// fundo: a frente é a sala de aula aberta. No Fórum, a basílica do fundo; o resto é a praça.
fn isSolidTile(b: &Building, dy: u32) -> bool {
    match b.kind.as_str() {
        "library" => dy + 1 < b.footprint,
        "academy" => dy * 2 < b.footprint,
        "forum" => dy == 0,
        kind => !isWalkableKind(kind),
    }
}

/// Universidade e Academia, onde se leciona e se estuda.
fn hasClassroom(kind: &str) -> bool {
    kind == "library" || kind == "academy"
}

/// Lugar na sala de aula da Universidade ou da Academia, para onde olhar e o que fazer: o primeiro leciona.
fn libraryWorkSpot(library: &Building, rank: usize) -> (Vec2Fx, Vec2Fx, WorkAnim) {
    // Os mesmos lugares estão no modelo do cliente (`university` e `academy`).
    if library.kind == "academy" {
        const TEACHER: (i32, i32) = (62, 308);
        const STUDENTS: [(i32, i32); 6] = [(170, 268), (240, 268), (310, 268), (170, 348), (240, 348), (310, 348)];
        let at = |(x, y): (i32, i32)| {
            Vec2Fx::new(
                Fx::from_num(library.tile.0) + fxFromHundredths(x),
                Fx::from_num(library.tile.1) + fxFromHundredths(y),
            )
        };
        return if rank == 0 {
            (at(TEACHER), at((240, 308)), WorkAnim::Teaching)
        } else {
            (at(STUDENTS[(rank - 1) % STUDENTS.len()]), at(TEACHER), WorkAnim::Learning)
        };
    }
    // Centésimos de tile numa base 3x3; saves antigos têm a Universidade em 2x2.
    const TEACHER: (i32, i32) = (60, 248);
    const STUDENTS: [(i32, i32); 2] = [(185, 224), (246, 250)];
    let size = library.footprint as i32;
    let at = |(x, y): (i32, i32)| {
        Vec2Fx::new(
            Fx::from_num(library.tile.0) + fxFromHundredths(x * size / 3),
            Fx::from_num(library.tile.1) + fxFromHundredths(y * size / 3),
        )
    };
    if rank == 0 {
        (at(TEACHER), at((215, 237)), WorkAnim::Teaching)
    } else {
        (at(STUDENTS[(rank - 1) % STUDENTS.len()]), at(TEACHER), WorkAnim::Learning)
    }
}

/// Fazendas e Mercados são caminháveis para trabalhadores circularem no interior, e o entreposto, para nunca
/// fechar uma passagem.
fn isWalkableKind(kind: &str) -> bool {
    kind == "farm" || kind == "market" || kind == TRADING_POST
}

/// Ponto de trabalho determinístico DENTRO das fileiras de plantação de uma fazenda 2x2
/// (evitando o canto do celeiro), alternando a cada 3 segundos para o fazendeiro circular no campo.
fn farmWorkSpot(farm: &Building, unitId: UnitId, tick: u64) -> Vec2Fx {
    const SPOTS: [(i32, i32); 4] = [
        (45, 52),
        (95, 148),
        (52, 148),
        (110, 95),
    ];
    let idx = ((tick / 60 + u64::from(unitId.0)) % 4) as usize;
    let (ox, oy) = SPOTS[idx];
    Vec2Fx::new(
        Fx::from_num(farm.tile.0) + fxFromHundredths(ox),
        Fx::from_num(farm.tile.1) + fxFromHundredths(oy),
    )
}

/// Ponto de trabalho DENTRO do pátio comercial de um Mercado 2x2, alternando entre as barracas. Na praça
/// do Fórum, 4x4, os mercadores dão a volta no monumento do centro.
fn marketWorkSpot(market: &Building, unitId: UnitId, tick: u64) -> Vec2Fx {
    if market.kind == "forum" {
        const SPOTS: [(i32, i32); 8] =
            [(110, 190), (200, 175), (290, 190), (312, 260), (285, 335), (200, 350), (115, 335), (88, 260)];
        let (ox, oy) = SPOTS[((tick / 90 + u64::from(unitId.0)) % 8) as usize];
        return Vec2Fx::new(
            Fx::from_num(market.tile.0) + fxFromHundredths(ox),
            Fx::from_num(market.tile.1) + fxFromHundredths(oy),
        );
    }
    const SPOTS: [(i32, i32); 4] = [
        (72, 92),
        (128, 92),
        (100, 128),
        (100, 74),
    ];
    let idx = ((tick / 50 + u64::from(unitId.0) * 2) % 4) as usize;
    let (ox, oy) = SPOTS[idx];
    Vec2Fx::new(
        Fx::from_num(market.tile.0) + fxFromHundredths(ox),
        Fx::from_num(market.tile.1) + fxFromHundredths(oy),
    )
}

fn tileDistanceSquared(a: (u32, u32), b: (u32, u32)) -> u32 {
    a.0.abs_diff(b.0).pow(2) + a.1.abs_diff(b.1).pow(2)
}

/// Hash FNV-1a: fixo entre plataformas e execuções, ao contrário do `DefaultHasher`.
pub(crate) struct Fnv1a(u64);

impl Default for Fnv1a {
    fn default() -> Self {
        Self(0xcbf2_9ce4_8422_2325)
    }
}

impl Hasher for Fnv1a {
    fn finish(&self) -> u64 {
        self.0
    }

    fn write(&mut self, bytes: &[u8]) {
        for &byte in bytes {
            self.0 = (self.0 ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3);
        }
    }

    // `usize`/`isize` (tamanhos e discriminantes de enum) têm 4 bytes no WebAssembly e 8 no
    // nativo; sempre 64 bits aqui para o checksum ser igual nas duas plataformas.
    fn write_usize(&mut self, value: usize) {
        self.write(&(value as u64).to_le_bytes());
    }

    fn write_isize(&mut self, value: isize) {
        self.write(&(value as i64).to_le_bytes());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mapgen::{MapKind, startSites};

    fn runScenario() -> SimWorld {
        let mut world = SimWorld::new(MapGrid::new(64, 64));
        world.step(&[
            Command::SpawnUnit { pos: Vec2Fx::fromInts(2, 2) },
            Command::SpawnUnit { pos: Vec2Fx::fromInts(10, 5) },
        ]);
        world.step(&[Command::MoveUnit { unit: UnitId(0), target: Vec2Fx::fromInts(8, 10) }]);
        for tick in 0..600 {
            let commands = if tick == 30 {
                vec![Command::MoveUnit { unit: UnitId(1), target: Vec2Fx::fromInts(500, -3) }]
            } else {
                Vec::new()
            };
            world.step(&commands);
        }
        world
    }

    /// Biblioteca pronta ao lado da capital do jogador 0.
    /// Mapas de todos os tipos: ninguém da guarnição nasce sobre uma construção.
    #[test]
    fn matchStartsWithALibraryAndTroopsOnOpenGround() {
        for kind in MapKind::RANDOM {
            for seed in 0..12 {
                let map = MapGrid::generate(kind, 96, 96, seed);
                let world = SimWorld::newMatch(map, GameData::loadDefault(), "roma", "persia");
                for owner in [PlayerId(0), PlayerId(1)] {
                    assert_eq!(world.buildingCountOfKind(owner, LIBRARY), 1);
                    assert_eq!(world.buildingCountOfKind(owner, "barracks"), 0);
                }
                let mut tiles = Vec::new();
                for u in world.units.iter().filter(|u| u.class != UnitClass::Citizen && u.owner != PlayerId::NATIVE) {
                    let tile = world.posToTile(u.pos);
                    assert!(world.isTileWalkable(tile.0, tile.1), "{kind:?} {seed}: {tile:?}");
                    assert!(world.buildingAtTile(tile.0, tile.1).is_none(), "{kind:?} {seed}: {tile:?}");
                    assert!(!tiles.contains(&tile), "{kind:?} {seed}: duas unidades em {tile:?}");
                    tiles.push(tile);
                }
                assert_eq!(tiles.len(), 8);
            }
        }
    }

    fn spawnBarracks(world: &mut SimWorld) -> BuildingId {
        let city = world.cities.iter().find(|c| c.owner == PlayerId(0)).unwrap().centerTile;
        let site = world.findBuildSiteNear((city.0.saturating_sub(6), city.1), 2);
        world.spawnCompletedBuilding(PlayerId(0), "barracks", site, None).unwrap()
    }

    fn spawnLibrary(world: &mut SimWorld) -> BuildingId {
        let city = world.cities.iter().find(|c| c.owner == PlayerId(0)).unwrap().centerTile;
        let site = world.findBuildSiteNear((city.0, city.1 + 6), 2);
        world.spawnCompletedBuilding(PlayerId(0), "archive", site, None).unwrap()
    }

    #[test]
    fn unitReachesTargetAndStops() {
        let world = runScenario();
        let unit = world.unit(UnitId(0)).unwrap();
        assert_eq!(unit.pos, Vec2Fx::fromInts(8, 10));
        assert_eq!(unit.target, None);
    }

    #[test]
    fn targetsAreClampedToMap() {
        let world = runScenario();
        assert_eq!(world.unit(UnitId(1)).unwrap().pos, Vec2Fx::fromInts(64, 0));
    }

    #[test]
    fn sameCommandsGiveSameChecksum() {
        assert_eq!(runScenario().checksum(), runScenario().checksum());
    }

    #[test]
    fn checksumReflectsState() {
        let mut other = runScenario();
        other.step(&[Command::MoveUnit { unit: UnitId(0), target: Vec2Fx::fromInts(1, 1) }]);
        let mut same = runScenario();
        same.step(&[]);
        assert_ne!(other.checksum(), same.checksum());
    }

    #[test]
    fn unitNeverEntersImpassableTerrain() {
        let map = MapGrid::generate(MapKind::Plains, 64, 64, 42);
        let mut world = SimWorld::new(map);
        world.step(&[Command::SpawnUnit { pos: Vec2Fx::fromInts(32, 32) }]);
        assert!(world.map.isPassablePos(world.unit(UnitId(0)).unwrap().pos));

        for ty in (0..64).step_by(7) {
            for tx in (0..64).step_by(7) {
                if !world.map.isPassableTile(tx, ty) {
                    world.step(&[Command::MoveUnit {
                        unit: UnitId(0),
                        target: Vec2Fx::fromInts(tx as i32, ty as i32),
                    }]);
                    for _ in 0..80 {
                        world.step(&[]);
                        let pos = world.unit(UnitId(0)).unwrap().pos;
                        assert!(world.map.isPassablePos(pos));
                    }
                }
            }
        }
    }

    #[test]
    fn spawnUnitSnapsToPassableTile() {
        let map = MapGrid::generate(MapKind::Plains, 64, 64, 42);
        let mut blocked = None;
        for ty in 0..64 {
            for tx in 0..64 {
                if !map.isPassableTile(tx, ty) {
                    blocked = Some(Vec2Fx::fromInts(tx as i32, ty as i32));
                    break;
                }
            }
            if blocked.is_some() {
                break;
            }
        }
        let mut world = SimWorld::new(map);
        world.step(&[Command::SpawnUnit { pos: blocked.unwrap() }]);
        assert!(world.map.isPassablePos(world.unit(UnitId(0)).unwrap().pos));
    }

    #[test]
    fn phase3EconomyGathersAndRespectsCommerceCap() {
        let data = GameData::loadDefault();
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), data, "egito", "roma");
        let startFood = world.player(PlayerId(0)).unwrap().resources.food;

        // Coloca muitos cidadãos coletando na fazenda para testar o teto de comércio.
        let farm = world
            .buildings
            .iter()
            .find(|b| b.owner == PlayerId(0) && b.kind == "farm")
            .unwrap()
            .clone();
        for _ in 0..8 {
            let uid = world.spawnUnitInternal(PlayerId(0), "citizen", farm.centerPos());
            world.step(&[Command::GatherAt {
                owner: PlayerId(0),
                units: vec![uid],
                tile: farm.centerTile(),
            }]);
        }
        for _ in 0..120 {
            world.step(&[]);
        }
        let p0 = world.player(PlayerId(0)).unwrap();
        assert!(p0.resources.food > startFood, "fazenda deve gerar comida");
        assert!(p0.gatherRates.food <= p0.commerceCap, "taxa deve respeitar limite de comércio");
    }

    /// Recurso creditado de fato em um minuto, com fazendeiros de sobra em cinco fazendas.
    #[test]
    fn onlyTheCivilizationAdvantagePassesTheGatherLimit() {
        let me = PlayerId(0);
        for (nation, beyond) in [("roma", 0), ("egito", 25)] {
            let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), nation, "roma");
            world.units.clear();
            // Um bônus comum, da pesquisa, aumenta a produção mas não deixa passar do limite.
            world.playerMut(me).unwrap().researchedTechs.insert("com_2".into());
            let (x, y) = world.cities[0].centerTile;
            for i in 0..4 {
                world.spawnCompletedBuilding(me, "farm", (x - 8 + i * 4, y + 6), None).unwrap();
            }
            let farms: Vec<_> = world.buildings.iter().filter(|b| b.owner == me && b.kind == "farm").cloned().collect();
            for f in &farms {
                let farmer = world.spawnUnitInternal(me, "citizen", f.centerPos());
                world.step(&[Command::GatherAt { owner: me, units: vec![farmer], tile: f.centerTile() }]);
            }
            for _ in 0..60 {
                world.step(&[]);
            }
            let food = world.player(me).unwrap().resources.food;
            for _ in 0..60 * crate::TICKS_PER_SECOND {
                world.step(&[]);
            }
            let p = world.production(me, ResourceKind::Food, &world.productionSources(me)).unwrap();
            assert!(p.uncapped > p.cap + p.beyond, "{nation}: sobra produção");
            assert_eq!(p.beyond, p.cap * beyond / 100, "{nation}");
            assert_eq!(p.total, p.cap + p.beyond, "{nation}");
            let earned = world.player(me).unwrap().resources.food - food;
            assert!((earned - p.total).abs() <= 1, "{nation}: creditou {earned}, limite {}", p.total);
        }
    }

    #[test]
    fn phase4TerritoryBordersGrowAndApplyAttrition() {
        let data = GameData::loadDefault();
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), data, "roma", "grecia");
        // Remove tropas inimigas para isolar o teste de fronteira e atrito puro.
        world.units.retain(|u| u.owner == PlayerId(0));

        let enemyCity = world.cities.iter().find(|c| c.owner == PlayerId(1)).unwrap().clone();
        // Território ao redor da cidade inimiga pertence ao jogador 1.
        assert_eq!(
            world.territory.ownerAtTile(enemyCity.centerTile.0, enemyCity.centerTile.1),
            Some(PlayerId(1))
        );

        // Fronteira cresce ao pesquisar tecnologia Cívica (civ_1: +2 raio).
        let ownedBefore = world
            .territory
            .owners()
            .iter()
            .filter(|&&o| o == Some(PlayerId(0)))
            .count();
        let library = spawnLibrary(&mut world);
        world.step(&[Command::ResearchTech {
            owner: PlayerId(0),
            building: library,
            techId: "civ_1".into(),
        }]);
        for _ in 0..400 {
            world.step(&[]);
        }
        let ownedAfter = world
            .territory
            .owners()
            .iter()
            .filter(|&&o| o == Some(PlayerId(0)))
            .count();
        assert!(ownedAfter > ownedBefore, "fronteira deve crescer com pesquisa civica");

        // Unidade militar do jogador 0 na borda do solo inimigo (fora do alcance da torre) sofre atrito.
        let invPos = Vec2Fx::tileCenter(enemyCity.centerTile.0 - 9, enemyCity.centerTile.1);
        let invader = world.spawnUnitInternal(PlayerId(0), "infantry", invPos);
        let startHp = world.unit(invader).unwrap().hp;
        for _ in 0..85 {
            world.step(&[]);
        }
        let u = world.unit(invader).unwrap();
        assert!(u.inEnemyTerritory);
        assert!(u.hp < startHp, "unidade em território inimigo deve perder HP por atrito");
    }

    #[test]
    fn phase5CombatAndCityCaptureWork() {
        let data = GameData::loadDefault();
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), data, "roma", "persia");
        // Remove defensores do jogador 1 e reduz HP da cidade inimiga para testar captura.
        world.units.retain(|u| u.owner == PlayerId(0));
        let enemyCity = world.cities.iter().find(|c| c.owner == PlayerId(1)).unwrap().clone();
        let bIdx = world.buildings.iter().position(|b| b.id == enemyCity.buildingId).unwrap();
        world.buildings[bIdx].hp = 15;
        let cPos = world.buildings[bIdx].centerPos();

        // Spawna unidade de cerco e infantaria ao lado da cidade inimiga.
        let siege = world.spawnUnitInternal(
            PlayerId(0),
            "siege",
            Vec2Fx::new(cPos.x - Fx::from_num(3), cPos.y),
        );
        let inf = world.spawnUnitInternal(
            PlayerId(0),
            "infantry",
            Vec2Fx::new(cPos.x - Fx::from_num(2), cPos.y),
        );
        world.step(&[Command::AttackBuilding {
            owner: PlayerId(0),
            units: vec![siege, inf],
            target: enemyCity.buildingId,
        }]);

        for _ in 0..120 {
            world.step(&[]);
        }
        let captured = world.city(enemyCity.id).unwrap();
        assert_eq!(captured.owner, PlayerId(0), "cidade deve ser capturada ao chegar em 0 HP");
        let (cityId, center) = (captured.id, captured.buildingId);
        assert_eq!(world.building(center).unwrap().founder, Some(PlayerId(1)));
        // Mudando de mãos outra vez, a origem continua a mesma; o que o novo dono ergue é dele.
        let own = world.spawnCompletedBuilding(PlayerId(0), "tower", (2, 2), None).unwrap();
        world.transferCity(cityId, PlayerId(1));
        world.transferCity(cityId, PlayerId(0));
        assert_eq!(world.building(center).unwrap().founder, Some(PlayerId(1)));
        assert_eq!(world.building(own).unwrap().founder, None);
        assert_eq!(world.winner, Some(PlayerId(0)));
    }

    /// Mapa plano com só o que o teste puser: um Centro Urbano de cada lado, sem tropas.
    fn emptyFront() -> (SimWorld, City) {
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "roma", "persia");
        world.units.clear();
        let city = world.cities.iter().find(|c| c.owner == PlayerId(1)).unwrap().clone();
        world.buildings.retain(|b| b.cityId.is_some());
        (world, city)
    }

    #[test]
    fn idleSoldiersAttackNearbyBuildingsButUnitsComeFirst() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        let (mut world, _) = emptyFront();
        let house = world.spawnCompletedBuilding(foe, "farm", (48, 48), None).unwrap();
        let far = world.spawnCompletedBuilding(foe, "farm", (48, 70), None).unwrap();
        let at = |x, y| Vec2Fx::tileCenter(x, y);
        let soldier = world.spawnUnitInternal(me, "infantry", at(43, 49));
        let [citizen, wagon] = ["citizen", "supply_wagon"].map(|k| world.spawnUnitInternal(me, k, at(43, 51)));
        let order = |w: &SimWorld, id| w.unit(id).unwrap().order.clone();
        for _ in 0..4 {
            world.step(&[]);
        }
        assert_eq!(order(&world, soldier), UnitOrder::AttackBuilding(house));
        assert_eq!((order(&world, citizen), order(&world, wagon)), (UnitOrder::Idle, UnitOrder::Idle));

        // Escolhida sozinha, a construção é largada por uma unidade inimiga ou por uma ordem na fila.
        let mut busy = world.clone();
        let enemy = busy.spawnUnitInternal(foe, "infantry", at(42, 46));
        busy.step(&[]);
        assert_eq!(order(&busy, soldier), UnitOrder::AttackUnit(enemy));
        let mut queued = world.clone();
        let walk = Command::MoveUnits { owner: me, units: vec![soldier], target: at(30, 49), formation: FormationKind::Box };
        queued.step(&[Command::Queue { command: Box::new(walk) }]);
        assert!(matches!(order(&queued, soldier), UnitOrder::Move { .. }));

        // A ordem de quem joga vale até o fim, mesmo com inimigos por perto.
        let mut told = world.clone();
        told.spawnUnitInternal(foe, "citizen", at(42, 46));
        told.step(&[Command::AttackBuilding { owner: me, units: vec![soldier], target: house }]);
        for _ in 0..8 {
            told.step(&[]);
        }
        assert_eq!(order(&told, soldier), UnitOrder::AttackBuilding(house));

        for _ in 0..6000 {
            world.step(&[]);
        }
        assert!(world.building(house).is_none(), "derruba a construção");
        assert!(world.building(far).is_some(), "não vai atrás do que está longe");
        assert_eq!(order(&world, soldier), UnitOrder::Idle);
    }

    /// Um soldado do jogador 0 no modo `stance`, num campo aberto, e onde ele está.
    fn guard(kind: &str, stance: Stance) -> (SimWorld, UnitId, Vec2Fx) {
        let (mut world, _) = emptyFront();
        let post = Vec2Fx::tileCenter(48, 48);
        let id = world.spawnUnitInternal(PlayerId(0), kind, post);
        world.units[0].hp = 100_000;
        world.step(&[Command::SetStance { owner: PlayerId(0), units: vec![id], stance }]);
        (world, id, post)
    }

    #[test]
    fn defendersFightNearbyAndReturnToTheirPost() {
        let foe = PlayerId(1);
        let (mut world, id, post) = guard("infantry", Stance::Defend);
        let enemy = world.spawnUnitInternal(foe, "citizen", Vec2Fx::tileCenter(53, 48));
        for _ in 0..4 {
            world.step(&[]);
        }
        assert_eq!(world.unit(id).unwrap().order, UnitOrder::AttackUnit(enemy));
        for _ in 0..600 {
            world.step(&[]);
        }
        assert!(world.unit(enemy).is_none());
        let u = world.unit(id).unwrap();
        assert_eq!((u.pos, u.post, &u.order), (post, None, &UnitOrder::Idle), "volta e descansa");

        // Quem foge não o arrasta para longe; no ataque, sim.
        for stance in [Stance::Defend, Stance::Attack] {
            let (mut world, id, post) = guard("infantry", stance);
            let bait = world.spawnUnitInternal(foe, "cavalry", Vec2Fx::tileCenter(53, 48));
            world.units[1].hp = 100_000;
            let flee = Command::MoveUnits {
                owner: foe, units: vec![bait], target: Vec2Fx::tileCenter(80, 48), formation: FormationKind::Box,
            };
            for _ in 0..4 {
                world.step(&[]);
            }
            world.step(&[flee]);
            let mut farthest = Fx::ZERO;
            for _ in 0..400 {
                world.step(&[]);
                farthest = farthest.max(world.unit(id).unwrap().pos.distance(post));
            }
            if stance == Stance::Defend {
                assert!(farthest <= Fx::from_num(AGGRO_RADIUS + DEFEND_LEASH + 1), "foi até {farthest}");
                assert_eq!(world.unit(id).unwrap().pos, post);
            } else {
                assert!(farthest > Fx::from_num(15), "só foi até {farthest}");
            }
        }

        // Construções também: derruba a que está perto e volta.
        let (mut world, id, post) = guard("siege", Stance::Defend);
        let farm = world.spawnCompletedBuilding(foe, "farm", (54, 47), None).unwrap();
        for _ in 0..6000 {
            world.step(&[]);
        }
        assert!(world.building(farm).is_none());
        assert_eq!(world.unit(id).unwrap().pos, post);
    }

    #[test]
    fn defendersIgnoreEnemiesAcrossTheWater() {
        let (mut world, id, post) = guard("infantry", Stance::Defend);
        for y in 0..96 {
            world.map.setTile(50, y, TerrainType::Water);
        }
        world.buildingVersion += 1;
        world.spawnUnitInternal(PlayerId(1), "citizen", Vec2Fx::tileCenter(53, 48));
        for _ in 0..200 {
            world.step(&[]);
            assert_eq!(world.unit(id).unwrap().pos, post);
        }
    }

    #[test]
    fn heldTroopsOnlyFightWhatTheyReach() {
        let foe = PlayerId(1);
        let (mut world, id, post) = guard("archer", Stance::Hold);
        let far = world.spawnUnitInternal(foe, "citizen", Vec2Fx::tileCenter(55, 48));
        let farm = world.spawnCompletedBuilding(foe, "farm", (46, 51), None).unwrap();
        for _ in 0..200 {
            world.step(&[]);
            assert_eq!(world.unit(id).unwrap().pos, post);
        }
        assert_eq!(world.unit(far).unwrap().hp, world.unit(far).unwrap().maxHp, "fora do alcance");
        assert!(world.building(farm).unwrap().hp < world.building(farm).unwrap().maxHp, "atira no que alcança");
        // Quem chega perto passa na frente da construção.
        let near = world.spawnUnitInternal(foe, "citizen", Vec2Fx::tileCenter(51, 48));
        world.step(&[]);
        assert_eq!(world.unit(id).unwrap().order, UnitOrder::AttackUnit(near));

        // Uma ordem direta vale em qualquer modo, e ela fica onde a ordem acabou.
        world.step(&[Command::AttackUnit { owner: PlayerId(0), units: vec![id], target: far }]);
        for _ in 0..600 {
            world.step(&[]);
        }
        assert!(world.unit(far).is_none());
        let u = world.unit(id).unwrap();
        assert!(u.pos != post && u.stance == Stance::Hold);
    }

    #[test]
    fn stanceSurvivesSavesAndOrdersAndOnlyFitsFighters() {
        let me = PlayerId(0);
        let (mut world, id, post) = guard("infantry", Stance::Defend);
        let [citizen, wagon] = ["citizen", "supply_wagon"].map(|k| world.spawnUnitInternal(me, k, Vec2Fx::tileCenter(40, 40)));
        let enemy = world.spawnUnitInternal(PlayerId(1), "citizen", Vec2Fx::tileCenter(53, 48));
        world.step(&[Command::SetStance { owner: me, units: vec![citizen, wagon, enemy], stance: Stance::Hold }]);
        assert!([citizen, wagon, enemy].iter().all(|&id| world.unit(id).unwrap().stance == Stance::Attack));
        for _ in 0..20 {
            world.step(&[]);
        }
        assert_eq!(world.unit(id).unwrap().post, Some(post));
        let ron = crate::save::serializeWorld(&world).unwrap();
        let mut loaded = crate::save::deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        for _ in 0..300 {
            world.step(&[]);
            loaded.step(&[]);
        }
        assert_eq!(world.checksum(), loaded.checksum());
        assert_eq!(world.unit(id).unwrap().pos, post);

        // Uma marcha muda o posto.
        let target = Vec2Fx::tileCenter(40, 48);
        world.step(&[Command::MoveUnits { owner: me, units: vec![id], target, formation: FormationKind::Box }]);
        for _ in 0..300 {
            world.step(&[]);
        }
        let stop = world.unit(id).unwrap().pos;
        world.spawnUnitInternal(PlayerId(1), "citizen", Vec2Fx::tileCenter(36, 48));
        for _ in 0..600 {
            world.step(&[]);
        }
        assert_eq!(world.unit(id).unwrap().pos, stop);
        assert!(stop.distance(target) < Fx::from_num(2));
    }

    #[test]
    fn soldiersShootTowersFirstAndSkipBuildingsAcrossTheWater() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        let (mut world, _) = emptyFront();
        let farm = world.spawnCompletedBuilding(foe, "farm", (48, 48), None).unwrap();
        let tower = world.spawnCompletedBuilding(foe, "tower", (48, 42), None).unwrap();
        for y in 0..96 {
            world.map.setTile(45, y, TerrainType::Water);
        }
        world.buildingVersion += 1;
        let soldier = world.spawnUnitInternal(me, "infantry", Vec2Fx::tileCenter(43, 48));
        let archer = world.spawnUnitInternal(me, "archer", Vec2Fx::tileCenter(43, 46));
        let explorer = world.spawnUnitInternal(me, "cavalry", Vec2Fx::tileCenter(47, 46));
        world.players[0].fog.fill(FogState::Unexplored);
        world.step(&[Command::Explore { owner: me, units: vec![explorer], start: true }]);
        for _ in 0..20 {
            let u = world.unit(explorer).unwrap();
            assert!(u.exploring && !matches!(u.order, UnitOrder::AttackBuilding(_)), "explorar não para para lutar");
            world.step(&[]);
        }
        assert_eq!(world.unit(soldier).unwrap().order, UnitOrder::Idle, "não dá a volta na água");
        assert_eq!(world.unit(archer).unwrap().order, UnitOrder::AttackBuilding(tower), "a torre vem antes de {farm:?}");
    }

    #[test]
    fn onlyLandTroopsCaptureCities() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        for (kind, captures) in [
            ("infantry", true), ("archer", true), ("cavalry", true), ("general", true), ("emperor", true),
            ("siege", false), ("airship", false), ("warship", false), ("citizen", false),
        ] {
            let (mut world, city) = emptyFront();
            let center = world.building(city.buildingId).unwrap().centerPos();
            let tile = world.posToTile(center);
            if kind == "warship" {
                for y in tile.1 - 4..=tile.1 + 4 {
                    world.map.setTile(tile.0 - 4, y, TerrainType::Water);
                }
            }
            let i = world.buildings.iter().position(|b| b.id == city.buildingId).unwrap();
            world.buildings[i].hp = 1;
            let from = Vec2Fx::tileCenter(tile.0 - 4, tile.1);
            let unit = world.spawnUnitInternal(me, kind, from);
            world.units[0].hp = 5000;
            world.step(&[Command::AttackBuilding { owner: me, units: vec![unit], target: city.buildingId }]);
            for _ in 0..200 {
                world.step(&[]);
            }
            assert_eq!(world.city(city.id).unwrap().owner, if captures { me } else { foe }, "{kind}");
            if captures {
                continue;
            }
            // Derruba, mas a cidade fica do dono e sem funcionar, até chegar quem a conquiste sozinho.
            assert_eq!(world.building(city.buildingId).unwrap().hp, 0, "{kind}");
            assert!(!world.building(city.buildingId).unwrap().isActive());
            if kind != "citizen" {
                assert_eq!(world.unit(unit).unwrap().order, UnitOrder::Idle, "{kind}: livre para outro alvo");
            }
            world.spawnUnitInternal(me, "archer", Vec2Fx::tileCenter(tile.0 - 7, tile.1 + 2));
            for _ in 0..200 {
                world.step(&[]);
            }
            assert_eq!(world.city(city.id).unwrap().owner, me, "{kind}: a tropa que chega conquista");
        }
    }

    #[test]
    fn phase6And7TechAgeAndWondersUpgradeEmpire() {
        let data = GameData::loadDefault();
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), data, "grecia", "china");
        // Recursos amplos para testar pesquisa, avanço de era e maravilha.
        world.playerMut(PlayerId(0)).unwrap().resources = ResourceBundle {
            food: 2000,
            wood: 2000,
            metal: 2000,
            wealth: 2000,
            knowledge: 2000,
        };

        // Pesquisa 2 tecnologias -> habilita Era Clássica.
        let library = spawnLibrary(&mut world);
        world.step(&[
            Command::ResearchTech { owner: PlayerId(0), building: library, techId: "mil_1".into() },
            Command::ResearchTech { owner: PlayerId(0), building: library, techId: "civ_1".into() },
        ]);
        assert!(!world.canAdvanceAge(PlayerId(0), library), "pesquisas levam tempo");
        for _ in 0..800 {
            world.step(&[]);
        }
        assert!(world.canAdvanceAge(PlayerId(0), library));
        let infBefore = world
            .units
            .iter()
            .find(|u| u.owner == PlayerId(0) && u.class == UnitClass::Infantry)
            .unwrap()
            .maxHp;

        world.step(&[Command::AdvanceAge { owner: PlayerId(0), building: library }]);
        assert_eq!(world.player(PlayerId(0)).unwrap().age, 0);
        for _ in 0..600 {
            world.step(&[]);
        }
        assert_eq!(world.player(PlayerId(0)).unwrap().age, 1);

        let infAfter = world
            .units
            .iter()
            .find(|u| u.owner == PlayerId(0) && u.class == UnitClass::Infantry)
            .unwrap();
        assert_eq!(infAfter.eraTier, 1);
        assert!(infAfter.maxHp > infBefore, "avanço de era deve melhorar unidades existentes");

        // Constrói uma Maravilha (Piramides) e verifica conclusão + bônus.
        let city0 = world.cities.iter().find(|c| c.owner == PlayerId(0)).unwrap().centerTile;
        let wonderSite = world.findBuildSiteNear((city0.0 + 4, city0.1 + 4), 3);
        let cit = world
            .units
            .iter()
            .find(|u| u.owner == PlayerId(0) && u.class == UnitClass::Citizen)
            .unwrap()
            .id;
        world.step(&[Command::ConstructBuilding {
            owner: PlayerId(0),
            builders: vec![cit],
            kind: "wonder".into(),
            tile: wonderSite,
            wonderId: Some("pyramids".into()),
        }]);
        assert!(world.isWonderClaimed("pyramids"));

        for _ in 0..400 {
            world.step(&[]);
        }
        assert!(
            world
                .player(PlayerId(0))
                .unwrap()
                .wondersBuilt
                .contains(&"pyramids".to_string())
        );
    }

    #[test]
    fn farmersWorkInsideFarmAndLumberjacksChopForest() {
        let data = GameData::loadDefault();
        let map = MapGrid::generate(MapKind::Plains, 64, 64, 42);
        let mut world = SimWorld::newMatch(map, data, "roma", "grecia");

        // 1. Fazendeiro entra DENTRO do footprint da fazenda e anima Farming.
        let farm = world
            .buildings
            .iter()
            .find(|b| b.owner == PlayerId(0) && b.kind == "farm")
            .unwrap()
            .clone();
        let farmerId = world
            .units
            .iter()
            .find(|u| u.owner == PlayerId(0) && matches!(u.order, UnitOrder::Gather { resource: ResourceKind::Food, .. }))
            .unwrap()
            .id;

        let mut sawFarmingInside = false;
        for _ in 0..160 {
            world.step(&[]);
            let u = world.unit(farmerId).unwrap();
            let (tx, ty) = world.posToTile(u.pos);
            if farm.occupiesTile(tx, ty) && u.workAnim == WorkAnim::Farming {
                sawFarmingInside = true;
                break;
            }
        }
        assert!(sawFarmingInside, "fazendeiro deve trabalhar dentro da fazenda com animação");

        // 2. Madeireira próxima a uma floresta envia o lenhador para cortar na floresta e voltar.
        let p0City = world.cities.iter().find(|c| c.owner == PlayerId(0)).unwrap().centerTile;
        let forestTile = world.findNearestGatherableForest(p0City, 20).expect("mapa tem floresta");
        let campSite = world.findBuildSiteNear((forestTile.0.saturating_sub(2), forestTile.1.saturating_sub(2)), 2);
        let campId = world.spawnCompletedBuilding(PlayerId(0), "lumber_camp", campSite, None).unwrap();
        let jackStart = snapWalkable(
            &world.map,
            &world.blockedTiles,
            Vec2Fx::tileCenter(campSite.0, campSite.1),
        );
        let jackId = world.spawnUnitInternal(PlayerId(0), "citizen", jackStart);
        world.step(&[Command::GatherAt {
            owner: PlayerId(0),
            units: vec![jackId],
            tile: campSite,
        }]);

        let mut sawChoppingAtForest = false;
        let mut sawReturningToCamp = false;
        for _ in 0..260 {
            world.step(&[]);
            let u = world.unit(jackId).unwrap();
            if let UnitOrder::Gather { tile, building, .. } = u.order {
                assert_eq!(building, Some(campId));
                if u.workAnim == WorkAnim::Chopping
                    && world.map.tile(tile.0, tile.1) == Some(TerrainType::Forest)
                {
                    sawChoppingAtForest = true;
                }
            }
            if u.returningToDropoff {
                sawReturningToCamp = true;
            }
        }
        assert!(sawChoppingAtForest, "lenhador da madeireira deve cortar na floresta");
        assert!(sawReturningToCamp, "lenhador deve carregar toras de volta para a madeireira");
    }

    #[test]
    fn minersWorkAtTheirOwnRocksAroundTheMine() {
        // Chegando por qualquer lado, inclusive com um dos postos ocupado por outra construção.
        for (dx, dy) in [(8, 0), (-8, 0), (0, 8), (0, -8), (7, 7), (-7, -7)] {
            for crowded in [false, true] {
                let mut world =
                    SimWorld::newMatch(MapGrid::new(64, 64), GameData::loadDefault(), "roma", "grecia");
                let owner = PlayerId(0);
                let mineId = world.spawnCompletedBuilding(owner, "mine", (32, 32), None).unwrap();
                if crowded {
                    world.spawnCompletedBuilding(owner, "tower", (34, 32), None).unwrap();
                }
                let miners: Vec<UnitId> = (0..3)
                    .map(|i| {
                        let start = Vec2Fx::tileCenter((33 + dx + i % 2) as u32, (33 + dy + i / 2) as u32);
                        world.spawnUnitInternal(owner, "citizen", start)
                    })
                    .collect();
                world.step(&[Command::GatherAt { owner, units: miners.clone(), tile: (32, 32) }]);
                for _ in 0..400 {
                    world.step(&[]);
                }
                let mine = world.building(mineId).unwrap();
                let mut rocks = Vec::new();
                for &id in &miners {
                    let u = world.unit(id).unwrap();
                    let (spot, rock) = world.mineWorkSpot(mine, id).unwrap();
                    assert!(u.pos.distance(spot) <= fxFromHundredths(25), "{dx},{dy} {crowded}: {:?}", u.pos);
                    assert_eq!(u.workAnim, WorkAnim::Mining);
                    assert_eq!(u.facing, (rock - u.pos).normalizeOrZero(), "de frente para a pedra");
                    rocks.push(rock);
                }
                assert!(rocks[0] != rocks[1] && rocks[1] != rocks[2] && rocks[0] != rocks[2]);
            }
        }
    }

    #[test]
    fn minersDigAroundTheMountainAndCarryOreToTheMine() {
        let mut world = SimWorld::newMatch(MapGrid::new(64, 64), GameData::loadDefault(), "roma", "grecia");
        let owner = PlayerId(0);
        for (x, y) in (0..25).map(|i| (34 + i % 5, 30 + i / 5)) {
            world.map.setTile(x, y, TerrainType::Mountain);
        }
        let mineId = world.spawnCompletedBuilding(owner, "mine", (31, 32), None).unwrap();
        let miners: Vec<UnitId> = (0..3)
            .map(|i| world.spawnUnitInternal(owner, "citizen", Vec2Fx::tileCenter(26, 30 + i)))
            .collect();
        world.step(&[Command::GatherAt { owner, units: miners.clone(), tile: (31, 32) }]);
        let rock = |w: &SimWorld, id| match w.unit(id).unwrap().order {
            UnitOrder::Gather { tile, building, .. } => {
                assert_eq!(building, Some(mineId));
                tile
            }
            ref other => panic!("{other:?}"),
        };
        let rocks: Vec<_> = miners.iter().map(|&id| rock(&world, id)).collect();
        for (i, &a) in rocks.iter().enumerate() {
            assert_eq!(world.map.tile(a.0, a.1), Some(TerrainType::Mountain));
            assert!(rocks[..i].iter().all(|&b| tileDistanceSquared(a, b) >= 9), "{rocks:?}");
        }
        // Cada um cava na encosta e completa viagens de ida e volta até a mina.
        let mut trips = [0; 3];
        let mut dug = [false; 3];
        for _ in 0..1200 {
            let before: Vec<bool> = miners.iter().map(|&id| world.unit(id).unwrap().returningToDropoff).collect();
            world.step(&[]);
            for (i, &id) in miners.iter().enumerate() {
                let u = world.unit(id).unwrap();
                if u.workAnim == WorkAnim::Mining {
                    let gap = u.pos.distance(Vec2Fx::tileCenter(rocks[i].0, rocks[i].1));
                    assert!(gap <= fxFromHundredths(120), "longe da rocha: {gap}");
                    dug[i] = true;
                }
                trips[i] += i32::from(before[i] && !u.returningToDropoff);
            }
        }
        assert!(dug.iter().all(|&d| d) && trips.iter().all(|&n| n >= 3), "{dug:?} {trips:?}");
        assert!(world.player(owner).unwrap().gatherRates.metal > 0);
    }

    #[test]
    fn scholarsTeachAndLearnInsideTheUniversity() {
        for (dx, dy) in [(8, 0), (-8, 0), (0, 8), (0, -8), (7, 7), (-7, -7)] {
            let mut world =
                SimWorld::newMatch(MapGrid::new(64, 64), GameData::loadDefault(), "roma", "grecia");
            let owner = PlayerId(0);
            let id = world.spawnCompletedBuilding(owner, "library", (32, 32), None).unwrap();
            let scholars: Vec<UnitId> = (0..3)
                .map(|i| {
                    let start = Vec2Fx::tileCenter((33 + dx + i % 2) as u32, (33 + dy + i / 2) as u32);
                    world.spawnUnitInternal(owner, "citizen", start)
                })
                .collect();
            world.step(&[Command::GatherAt { owner, units: scholars.clone(), tile: (32, 32) }]);
            for _ in 0..400 {
                world.step(&[]);
            }
            let library = world.building(id).unwrap();
            let anims: Vec<WorkAnim> = scholars
                .iter()
                .map(|&u| {
                    let unit = world.unit(u).unwrap();
                    let (tx, ty) = world.posToTile(unit.pos);
                    assert!(library.occupiesTile(tx, ty), "{dx},{dy}: dentro da sala, não na porta");
                    unit.workAnim
                })
                .collect();
            assert_eq!(anims, [WorkAnim::Teaching, WorkAnim::Learning, WorkAnim::Learning]);
            assert!(!world.isTileWalkable(33, 33) && world.isTileWalkable(34, 34), "só o prédio bloqueia");
        }
    }

    #[test]
    fn phase8AiExpandsEconomicallyTrainsAndAttacks() {
        let data = GameData::loadDefault();
        let map = MapGrid::generate(MapKind::Plains, 64, 64, 42);
        let mut world = SimWorld::newMatchWithAi(map, data, "roma", "grecia", AiDifficulty::Hard);
        let startBuildings = world.buildings.iter().filter(|b| b.owner == PlayerId(1)).count();
        let startUnits = world.units.iter().filter(|u| u.owner == PlayerId(1)).count();

        // Simula 150 segundos (3000 ticks) de IA ativa: ela ainda precisa erguer o Quartel.
        let mut sawAttackOrder = false;
        for _ in 0..3000 {
            world.step(&[]);
            if world.units.iter().any(|u| {
                u.owner == PlayerId(1)
                    && matches!(u.order, UnitOrder::AttackUnit(_) | UnitOrder::AttackBuilding(_))
            }) {
                sawAttackOrder = true;
            }
        }
        let endBuildings = world.buildings.iter().filter(|b| b.owner == PlayerId(1)).count();
        let endUnits = world.units.iter().filter(|u| u.owner == PlayerId(1)).count();
        let p1 = world.player(PlayerId(1)).unwrap();

        assert!(endBuildings > startBuildings, "IA deve construir novas estruturas");
        assert!(endUnits > startUnits || sawAttackOrder, "IA deve treinar tropas e atacar");
        assert!(!p1.researchedTechs.is_empty(), "IA deve pesquisar tecnologias");
        assert!(sawAttackOrder, "IA deve lançar ondas de ataque contra o jogador");
    }

    /// Prédios não podem fechar a única passagem do mapa, nem prender uma unidade num canto.
    #[test]
    fn buildingsCannotSealPassages() {
        let mut map = MapGrid::new(48, 48);
        for y in 0..48 {
            // Muro com uma passagem de dois tiles no território do jogador 0.
            if y != 36 && y != 37 {
                map.setTile(18, y, TerrainType::Water);
            }
        }
        // A madeireira precisa de mata: aqui, só a passagem pode impedi-la.
        map.setTile(20, 34, TerrainType::Forest);
        let mut world = SimWorld::newMatch(map, GameData::loadDefault(), "roma", "grecia");
        let gap = (18, 36);
        world.playerMut(PlayerId(0)).unwrap().resources =
            ResourceBundle { food: 5000, wood: 5000, metal: 5000, wealth: 5000, knowledge: 5000 };
        assert_eq!(world.territory.ownerAtTile(gap.0, gap.1), Some(PlayerId(0)));
        assert!(!world.canPlaceBuilding(PlayerId(0), "lumber_camp", gap, None), "fecharia a passagem");
        assert!(world.canPlaceBuilding(PlayerId(0), "lumber_camp", (20, 36), None), "ao lado da passagem");
        // Uma torre de 1 tile ainda deixa a outra metade aberta; a segunda fecharia.
        assert!(world.canPlaceBuilding(PlayerId(0), "tower", gap, None));
        world.spawnCompletedBuilding(PlayerId(0), "tower", gap, None);
        assert!(!world.canPlaceBuilding(PlayerId(0), "tower", (18, 37), None));
    }

    /// Erguer uma construção em cima das unidades não as prende: saem sozinhas e seguem suas ordens.
    #[test]
    fn unitsWalkOutOfBuildingsPlacedOverThem() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), GameData::loadDefault(), "roma", "grecia");
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 5000, wood: 5000, metal: 5000, wealth: 5000, knowledge: 5000 };
        let city = world.cities[0].centerTile;
        let size = world.data.building("temple").unwrap().footprint;
        let site = world.findBuildSiteNear((city.0 + 6, city.1), size);
        world.playerMut(me).unwrap().age = 7;
        let middle = Vec2Fx::tileCenter(site.0 + size / 2, site.1 + size / 2);
        let far = Vec2Fx::tileCenter(site.0 + size / 2, site.1 + size + 8);
        let [idle, walker, explorer, builder] = ["infantry", "infantry", "cavalry", "citizen"]
            .map(|kind| world.spawnUnitInternal(me, kind, middle));
        world.step(&[
            Command::ConstructBuilding {
                owner: me,
                kind: "temple".into(),
                tile: site,
                builders: vec![builder],
                wonderId: None,
            },
            Command::MoveUnits { owner: me, units: vec![walker], target: far, formation: FormationKind::Box },
            Command::Explore { owner: me, units: vec![explorer], start: true },
        ]);
        let temple = world.buildingAtTile(site.0, site.1).expect("templo fundado").id;
        assert!(!world.isPosWalkable(middle), "a fundação cobre as unidades");
        for _ in 0..100 {
            world.step(&[]);
        }
        for id in [idle, walker, explorer, builder] {
            let u = world.unit(id).unwrap();
            assert!(world.isPosWalkable(u.pos), "{} preso em {:?}", u.kind, u.pos);
        }
        assert!(world.unit(explorer).unwrap().exploring, "a exploração continua");
        assert!(world.building(temple).unwrap().buildProgress > 0, "o construtor trabalha do lado de fora");
        for _ in 0..200 {
            world.step(&[]);
        }
        assert_eq!(world.unit(walker).unwrap().pos, far);
        assert_eq!(world.unit(idle).unwrap().order, UnitOrder::Idle);
    }

    /// Quem sai de uma construção, ou é treinado nela, não vai para um vão fechado entre prédios.
    #[test]
    fn unitsLeaveBuildingsTowardsOpenGround() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        world.buildings.clear();
        world.cities.clear();
        world.restoreTransientState(GameData::loadDefault());
        let barracks = world.spawnCompletedBuilding(me, "barracks", (20, 20), None).unwrap();
        let size = world.building(barracks).unwrap().footprint;
        // Torres fecham a fila de tiles na frente do quartel.
        let front = 20 + size;
        for x in 19..=20 + size {
            world.spawnCompletedBuilding(me, "tower", (x, front + 1), None);
        }
        world.spawnCompletedBuilding(me, "tower", (19, front), None);
        world.spawnCompletedBuilding(me, "tower", (20 + size, front), None);
        let inside = world.spawnUnitInternal(me, "infantry", Vec2Fx::tileCenter(20, front - 1));
        let index = world.buildings.iter().position(|b| b.id == barracks).unwrap();
        world.buildings[index]
            .trainQueue
            .push(TrainOrder { unitKind: "infantry".into(), remainingTicks: 1, totalTicks: 1 });
        world.step(&[]);
        let trained = world.units.last().unwrap().id;
        assert_ne!(trained, inside);
        let far = Vec2Fx::tileCenter(30, 34);
        for _ in 0..60 {
            world.step(&[]);
        }
        world.step(&[Command::MoveUnits {
            owner: me,
            units: vec![inside, trained],
            target: far,
            formation: FormationKind::Box,
        }]);
        for _ in 0..400 {
            world.step(&[]);
        }
        for id in [inside, trained] {
            assert!(world.unit(id).unwrap().pos.distance(far) < Fx::from_num(2), "{:?}", world.unit(id).unwrap().pos);
        }
    }

    /// Dois impérios da IA fundam várias cidades e chegam a se enfrentar em todos os mapas.
    #[test]
    fn aiEmpiresGrowSeveralCitiesOnEveryMap() {
        let play = |kind: MapKind| {
            let map = MapGrid::generate(kind, 128, 128, 1);
            let data = GameData::loadDefault();
            let mut world = SimWorld::newMatchWithAi(map, data, "roma", "grecia", AiDifficulty::Hard);
            world.players[0].aiDifficulty = Some(AiDifficulty::Hard);
            let mut most = [0; 2];
            let mut fought = false;
            // Vinte minutos de partida.
            for _ in 0..24_000 {
                world.step(&[]);
                for (id, count) in most.iter_mut().enumerate() {
                    *count = (*count).max(world.cityCount(PlayerId(id as u8)));
                }
                fought |= !world.combatEvents.is_empty();
            }
            assert!(most.iter().all(|&n| n >= 2), "{kind:?}: {most:?}");
            assert!(fought, "{kind:?}: exércitos não se encontraram");
            most[0] + most[1]
        };
        let grown: Vec<usize> = std::thread::scope(|scope| {
            let matches: Vec<_> = MapKind::RANDOM.map(|kind| scope.spawn(move || play(kind))).into_iter().collect();
            matches.into_iter().map(|m| m.join().unwrap()).collect()
        });
        // Os recursos exclusivos e a cidade independente tomam parte da terra: vale a média, que passa de quatro.
        assert!(grown.iter().sum::<usize>() * 10 >= 42 * grown.len(), "{grown:?}");
    }

    #[test]
    fn phase9SaveAndLoadPreservesExactDeterminism() {
        let data = GameData::loadDefault();
        let map = MapGrid::generate(MapKind::Plains, 48, 48, 42);
        let mut original =
            SimWorld::newMatchWithAi(map, data.clone(), "egito", "persia", AiDifficulty::Normal);
        for _ in 0..240 {
            original.step(&[]);
        }

        let ronStr = crate::save::serializeWorld(&original).expect("serialização deve funcionar");
        let mut loaded =
            crate::save::deserializeWorld(&ronStr, data).expect("desserialização deve funcionar");
        assert_eq!(original.checksum(), loaded.checksum());

        // Avança ambos por mais 150 ticks: devem continuar bit-a-bit idênticos!
        for _ in 0..150 {
            original.step(&[]);
            loaded.step(&[]);
        }
        assert_eq!(original.checksum(), loaded.checksum());
    }

    #[test]
    fn workerLimitsCityCapsMarketAnimationAndRepairWork() {
        let data = GameData::loadDefault();
        let map = MapGrid::generate(MapKind::Plains, 64, 64, 42);
        let mut world = SimWorld::newMatch(map, data, "roma", "grecia");
        world.playerMut(PlayerId(0)).unwrap().resources = ResourceBundle {
            food: 2000,
            wood: 2000,
            metal: 2000,
            wealth: 2000,
            knowledge: 2000,
        };

        // 1. Fazenda aceita no máximo 1 trabalhador.
        let farm = world
            .buildings
            .iter()
            .find(|b| b.owner == PlayerId(0) && b.kind == "farm")
            .unwrap()
            .clone();
        assert_eq!(farm.workerSlots, 1);
        let extraCit = world.spawnUnitInternal(PlayerId(0), "citizen", farm.centerPos());
        world.step(&[Command::GatherAt {
            owner: PlayerId(0),
            units: vec![extraCit],
            tile: farm.centerTile(),
        }]);
        assert_eq!(world.buildingAssignedWorkers(farm.id), 1, "fazenda deve limitar a 1 trabalhador");

        // 2. Limite de 1 Mercado por cidade e funcionário trabalha DENTRO do mercado com WorkAnim::Market.
        let city0 = world.cities.iter().find(|c| c.owner == PlayerId(0)).unwrap().centerTile;
        let marketSite = world.findBuildSiteNear((city0.0 + 3, city0.1), 2);
        let marketId = world.spawnCompletedBuilding(PlayerId(0), "market", marketSite, None).unwrap();
        assert_eq!(world.building(marketId).unwrap().workerSlots, 2);
        // Com 1 cidade, não pode construir um segundo Mercado (limite 1 por cidade).
        let marketSite2 = world.findBuildSiteNear((city0.0.saturating_sub(4), city0.1), 2);
        assert!(!world.canPlaceBuilding(PlayerId(0), "market", marketSite2, None));

        world.step(&[Command::GatherAt {
            owner: PlayerId(0),
            units: vec![extraCit],
            tile: marketSite,
        }]);
        let mut sawMarketInside = false;
        for _ in 0..140 {
            world.step(&[]);
            let u = world.unit(extraCit).unwrap();
            let (tx, ty) = world.posToTile(u.pos);
            if world.building(marketId).unwrap().occupiesTile(tx, ty)
                && u.workAnim == WorkAnim::Market
            {
                sawMarketInside = true;
                break;
            }
        }
        assert!(sawMarketInside, "funcionario do mercado deve trabalhar dentro do mercado com animacao");

        // 3. Reforma/reparo restaura HP de prédio danificado.
        let barracksId = spawnBarracks(&mut world);
        let bIdx = world.buildings.iter().position(|b| b.id == barracksId).unwrap();
        world.buildings[bIdx].hp = 100;
        world.step(&[Command::RepairBuilding {
            owner: PlayerId(0),
            builders: vec![extraCit],
            target: barracksId,
        }]);
        for _ in 0..160 {
            world.step(&[]);
        }
        assert!(world.building(barracksId).unwrap().hp > 100, "reforma deve restaurar HP da construcao");
    }

    #[test]
    fn phase10NavalAndAirDomainsWork() {
        let data = GameData::loadDefault();
        let map = MapGrid::generate(MapKind::Plains, 64, 64, 42);
        let mut world = SimWorld::newMatch(map, data, "roma", "grecia");
        let cap = world.cities.iter().find(|c| c.owner == PlayerId(0)).unwrap().centerTile;
        // Garante enseada costeira com praia acessível ao lado da capital do jogador 0.
        for dy in 3..=7u32 {
            for dx in 3..=7u32 {
                let x = (cap.0 + dx).min(world.map.width - 2);
                let y = (cap.1 + dy).min(world.map.height - 2);
                let tile = if dx <= 4 { TerrainType::Sand } else { TerrainType::Water };
                world.map.setTile(x, y, tile);
            }
        }
        world.playerMut(PlayerId(0)).unwrap().age = 2;
        world.playerMut(PlayerId(0)).unwrap().resources = ResourceBundle {
            food: 2000,
            wood: 2000,
            metal: 2000,
            wealth: 2000,
            knowledge: 2000,
        };

        // Encontra um tile de costa dentro do território do jogador 0 para o Estaleiro.
        let mut shoreSite = None;
        for ty in 1..(world.map.height - 2) {
            for tx in 1..(world.map.width - 2) {
                if world.canPlaceBuilding(PlayerId(0), "dock", (tx, ty), None) {
                    shoreSite = Some((tx, ty));
                    break;
                }
            }
            if shoreSite.is_some() {
                break;
            }
        }
        let dockTile = shoreSite.expect("deve haver costa na capital para Estaleiro");
        let dockId = world.spawnCompletedBuilding(PlayerId(0), "dock", dockTile, None).unwrap();
        world.step(&[Command::TrainUnit {
            owner: PlayerId(0),
            building: dockId,
            unitKind: "galley".into(),
        }]);
        for _ in 0..130 {
            world.step(&[]);
        }
        let galley = world
            .units
            .iter()
            .find(|u| u.owner == PlayerId(0) && u.domain == MovementDomain::Naval)
            .expect("estaleiro deve treinar galera na agua")
            .clone();
        assert_eq!(world.map.tileAtPos(galley.pos), Some(TerrainType::Water));

        // Dirigível (Domain::Air) voa diretamente sobre montanhas, florestas e água até o alvo.
        let airId = world.spawnUnitInternal(PlayerId(0), "airship", Vec2Fx::fromInts(10, 10));
        world.step(&[Command::MoveUnits {
            owner: PlayerId(0),
            units: vec![airId],
            target: Vec2Fx::fromInts(50, 50),
            formation: FormationKind::Box,
        }]);
        for _ in 0..300 {
            world.step(&[]);
        }
        let airPos = world.unit(airId).unwrap().pos;
        assert!(airPos.distance(Vec2Fx::fromInts(50, 50)) < Fx::from_num(2));
    }

    #[test]
    fn cancelTrainingRefundsAndKeepsTheRestOfTheQueue() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), GameData::loadDefault(), "roma", "grecia");
        // Sem trabalhadores, os recursos só mudam pelos comandos.
        world.units.clear();
        let start = ResourceBundle { food: 2000, wood: 2000, metal: 2000, wealth: 2000, knowledge: 2000 };
        world.playerMut(me).unwrap().resources = start;
        let building = spawnBarracks(&mut world);
        let train = |kind: &str| Command::TrainUnit { owner: me, building, unitKind: kind.into() };
        let cancel = |owner, index, kind: &str| Command::CancelTraining { owner, building, index, unitKind: kind.into() };
        world.step(&[train("infantry"), train("archer"), train("infantry")]);
        let kinds = |w: &SimWorld| -> Vec<String> {
            w.building(building).unwrap().trainQueue.iter().map(|t| t.unitKind.clone()).collect()
        };
        assert_eq!(kinds(&world), ["infantry", "archer", "infantry"]);

        // Adversário, posição inexistente e tipo que não confere são ignorados.
        world.step(&[cancel(PlayerId(1), 0, "infantry"), cancel(me, 9, "infantry"), cancel(me, 1, "infantry")]);
        assert_eq!(kinds(&world).len(), 3);

        world.step(&[cancel(me, 1, "archer")]);
        assert_eq!(kinds(&world), ["infantry", "infantry"]);
        // Cancelar a atual: a próxima começa do zero.
        world.step(&[cancel(me, 0, "infantry")]);
        let next = &world.building(building).unwrap().trainQueue[0];
        assert!(next.remainingTicks + 1 >= next.totalTicks);
        world.step(&[cancel(me, 0, "infantry")]);
        assert!(kinds(&world).is_empty());
        // A fila para no limite e só cobra o que entrou.
        world.step(&vec![train("infantry"); TRAIN_QUEUE_LIMIT + 3]);
        assert_eq!(kinds(&world).len(), TRAIN_QUEUE_LIMIT);
        world.step(&vec![cancel(me, 0, "infantry"); TRAIN_QUEUE_LIMIT]);
        assert_eq!(world.player(me).unwrap().resources, start, "todo o custo volta");
    }

    #[test]
    fn demolitionTakesTimeCanBeCancelledAndRefundsTheQueue() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        let start = ResourceBundle { food: 2000, wood: 2000, metal: 2000, wealth: 2000, knowledge: 2000 };
        world.playerMut(me).unwrap().resources = start;
        let barracks = spawnBarracks(&mut world);
        let barracks = world.building(barracks).unwrap().clone();
        let order = |owner, building, start| Command::Demolish { owner, building, start };
        let train = Command::TrainUnit { owner: me, building: barracks.id, unitKind: "infantry".into() };

        // Adversário não demole; durante a demolição o treino para e não aceita mais nada.
        world.step(&[order(PlayerId(1), barracks.id, true), train.clone(), train.clone()]);
        assert!(world.building(barracks.id).unwrap().demolition.is_none());
        world.step(&[order(me, barracks.id, true), train]);
        let left = world.building(barracks.id).unwrap().trainQueue[0].remainingTicks;
        for _ in 0..20 {
            world.step(&[]);
        }
        let b = world.building(barracks.id).unwrap();
        assert_eq!((b.trainQueue.len(), b.trainQueue[0].remainingTicks), (2, left));

        // Cancelada, o treino volta de onde parou.
        world.step(&[order(me, barracks.id, false)]);
        let b = world.building(barracks.id).unwrap();
        assert!(b.demolition.is_none() && b.trainQueue[0].remainingTicks < left);

        world.step(&[order(me, barracks.id, true)]);
        let total = world.building(barracks.id).unwrap().demolition.unwrap().totalTicks;
        for _ in 0..total - 2 {
            world.step(&[]);
        }
        assert!(world.building(barracks.id).is_some(), "ainda de pé");
        world.step(&[]);
        assert!(world.building(barracks.id).is_none());
        assert!(world.isTileWalkable(barracks.tile.0, barracks.tile.1), "terreno liberado");
        assert_eq!(world.player(me).unwrap().resources, start, "a fila é devolvida");

        // A última cidade fica; com duas demolições ao mesmo tempo, sobra uma.
        let capital = world.cities[0].buildingId;
        world.step(&[order(me, capital, true)]);
        assert!(world.building(capital).unwrap().demolition.is_none());
        let (x, y) = world.cities[0].centerTile;
        let second = world.spawnCompletedBuilding(me, "city_center", (x + 14, y), None).unwrap();
        world.step(&[order(me, capital, true), order(me, second, true)]);
        for _ in 0..400 {
            world.step(&[]);
        }
        assert_eq!(world.cityCount(me), 1);
        assert!(world.buildings.iter().all(|b| b.demolition.is_none()));
    }

    #[test]
    fn disbandKillsOnlyOwnUnitsWithoutRefund() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        let at = Vec2Fx::fromInts(24, 24);
        let [general, soldier, spared] =
            ["general", "infantry", "infantry"].map(|kind| world.spawnUnitInternal(me, kind, at));
        let foe = world.spawnUnitInternal(PlayerId(1), "citizen", at);
        world.step(&[Command::AssignCommand { owner: me, units: vec![general, soldier, spared] }]);
        assert_eq!(world.unit(spared).unwrap().commander, Some(general));
        let before = world.player(me).unwrap().resources;

        world.step(&[Command::Disband { owner: me, units: vec![general, soldier, foe, UnitId(9999)] }]);
        assert!(world.unit(general).is_none() && world.unit(soldier).is_none());
        assert!(world.unit(foe).is_some(), "a do adversário fica");
        assert_eq!(world.unit(spared).unwrap().commander, None, "a tropa fica sem o General");
        assert_eq!(world.player(me).unwrap().resources, before);
    }

    #[test]
    fn minesAndLumberCampsWorkOutsideTheEmpireWithLowerYield() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "grecia", "egito");
        world.units.clear();
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 5000, wood: 5000, metal: 0, wealth: 5000, knowledge: 5000 };
        let (x, y) = world.cities[0].centerTile;
        let enemy = world.cities[1].centerTile;
        // Capital grega: alcance 16, fronteira 20. O centro do prédio 2x2 fica em +1.
        let step = |d: u32| if x < 64 { (x + d - 1, y - 1) } else { (x - d - 1, y - 1) };
        assert!(!world.canPlaceBuilding(me, "mine", step(12), None), "longe das montanhas não há ferro");
        assert!(!world.canPlaceBuilding(me, "lumber_camp", step(12), None), "longe da mata não há madeireira");
        for (tx, ty) in [step(12), step(18), step(26), (enemy.0 - 9, enemy.1)] {
            world.map.setTile(tx, ty - 2, TerrainType::Mountain);
            world.map.setTile(tx + 1, ty - 2, TerrainType::Forest);
        }
        for kind in ["mine", "lumber_camp"] {
            assert!(!world.canPlaceBuilding(me, kind, (step(12).0, y), None), "{kind}: a três tiles já é longe");
            assert!([12, 18, 26].iter().all(|&d| world.canPlaceBuilding(me, kind, step(d), None)), "{kind}");
            assert!(!world.canPlaceBuilding(me, kind, (enemy.0 - 9, enemy.1), None), "{kind} em solo inimigo");
        }
        assert!(!world.canPlaceBuilding(me, "farm", step(26), None), "fazenda continua só no império");

        for (distance, wanted) in [(12, 72), (18, 61), (26, 48)] {
            let mine = world.spawnCompletedBuilding(me, "mine", step(distance), None).unwrap();
            let center = world.building(mine).unwrap().centerPos();
            let miners: Vec<_> = (0..3).map(|_| world.spawnUnitInternal(me, "citizen", center)).collect();
            world.step(&[Command::GatherAt { owner: me, units: miners, tile: step(distance) }]);
            for _ in 0..60 {
                world.step(&[]);
            }
            assert_eq!(world.player(me).unwrap().gatherRates.metal, wanted, "a {distance} tiles");
            world.units.clear();
            world.removeBuildings(&[mine]);
        }
    }

    /// Partidas salvas antes da regra da borda da mata: a madeireira longe dela fica e segue rendendo.
    #[test]
    fn lumberCampsFromOldSavesKeepWorkingFarFromForests() {
        let me = PlayerId(0);
        let data = GameData::loadDefault();
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), data.clone(), "grecia", "roma");
        world.units.clear();
        let (x, y) = world.cities[0].centerTile;
        let tile = (x + 4, y - 8);
        assert!(!world.canPlaceBuilding(me, "lumber_camp", tile, None));
        let camp = world.spawnCompletedBuilding(me, "lumber_camp", tile, None).unwrap();
        let mut world = crate::save::deserializeWorld(&crate::save::serializeWorld(&world).unwrap(), data).unwrap();
        let center = world.building(camp).unwrap().centerPos();
        let id = world.spawnUnitInternal(me, "citizen", center);
        world.step(&[Command::GatherAt { owner: me, units: vec![id], tile }]);
        for _ in 0..60 {
            world.step(&[]);
        }
        assert!(world.building(camp).is_some_and(Building::isActive));
        assert!(world.player(me).unwrap().gatherRates.wood > 0);
    }

    #[test]
    fn ironComesFromMountainsAndNotFromHills() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "grecia", "roma");
        let (x, y) = world.cities[0].centerTile;
        let id = world.spawnUnitInternal(me, "citizen", Vec2Fx::tileCenter(x, y - 5));
        let (hill, mountain) = ((x + 4, y - 8), (x - 6, y - 8));
        world.map.setTile(hill.0, hill.1, TerrainType::Hill);
        world.map.setTile(mountain.0, mountain.1, TerrainType::Mountain);
        world.step(&[Command::GatherAt { owner: me, units: vec![id], tile: hill }]);
        assert_eq!(world.unit(id).unwrap().order, UnitOrder::Idle, "colina não dá ferro");
        world.step(&[Command::GatherAt { owner: me, units: vec![id], tile: mountain }]);
        let order = &world.unit(id).unwrap().order;
        assert!(matches!(order, UnitOrder::Gather { resource: ResourceKind::Metal, .. }), "{order:?}");
    }

    #[test]
    fn citizensRunQueuedTasksInOrder() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "grecia", "roma");
        world.units.clear();
        let start = ResourceBundle { food: 2000, wood: 2000, metal: 2000, wealth: 2000, knowledge: 2000 };
        world.playerMut(me).unwrap().resources = start;
        let (x, y) = world.cities[0].centerTile;
        let id = world.spawnUnitInternal(me, "citizen", Vec2Fx::tileCenter(x, y - 5));
        let queue = |command| Command::Queue { command: Box::new(command) };
        let build = |kind: &str, tile| Command::ConstructBuilding {
            owner: me, builders: vec![id], kind: kind.into(), tile, wonderId: None,
        };
        let walk = |tile: (u32, u32)| Command::MoveUnits {
            owner: me, units: vec![id], target: Vec2Fx::tileCenter(tile.0, tile.1), formation: FormationKind::Box,
        };
        let (farm, mine, goal) = ((x + 4, y - 8), (x - 6, y - 8), (x, y - 10));
        world.map.setTile(mine.0 - 2, mine.1, TerrainType::Mountain);
        world.step(&[queue(build("farm", farm)), queue(build("mine", mine)), queue(walk(goal))]);
        // As duas obras já estão fundadas e pagas; o cidadão começa pela primeira.
        let at = |w: &SimWorld, t: (u32, u32)| w.buildingAtTile(t.0, t.1).unwrap().clone();
        let (farmId, mineId) = (at(&world, farm).id, at(&world, mine).id);
        assert_eq!(world.player(me).unwrap().resources.wood, start.wood - 65 - 75);
        assert_eq!(world.unit(id).unwrap().order, UnitOrder::Build(farmId));
        assert_eq!(world.unit(id).unwrap().tasks.len(), 2);
        let mut seen = Vec::new();
        for _ in 0..1200 {
            world.step(&[]);
            let order = world.unit(id).unwrap().order.clone();
            if seen.last() != Some(&order) {
                seen.push(order);
            }
        }
        assert!(at(&world, farm).isComplete() && at(&world, mine).isComplete());
        assert!(
            matches!(seen[..], [UnitOrder::Build(a), UnitOrder::Build(b), UnitOrder::Move { .. }, UnitOrder::Idle] if a == farmId && b == mineId),
            "{seen:?}"
        );
        assert!(world.unit(id).unwrap().pos.distance(Vec2Fx::tileCenter(goal.0, goal.1)) < Fx::from_num(2));

        // Coleta no meio da fila dura um tempo e dá lugar à próxima; no fim da fila, continua.
        let gather = |tile| Command::GatherAt { owner: me, units: vec![id], tile };
        world.step(&[queue(gather(farm)), queue(gather(mine))]);
        let working = |w: &SimWorld| match w.unit(id).unwrap().order {
            UnitOrder::Gather { building, .. } => building,
            _ => None,
        };
        for _ in 0..200 {
            world.step(&[]);
        }
        assert_eq!(working(&world), Some(farmId));
        for _ in 0..1500 {
            world.step(&[]);
        }
        assert_eq!(working(&world), Some(mineId));

        // Uma ordem comum esvazia a fila; tarefa sem sentido é pulada.
        world.step(&[queue(walk(goal)), queue(gather(farm))]);
        world.step(&[walk((x, y - 6))]);
        assert!(world.unit(id).unwrap().tasks.is_empty());
        let done = Command::RepairBuilding { owner: me, builders: vec![id], target: farmId };
        for _ in 0..200 {
            world.step(&[]);
        }
        world.step(&[queue(done), queue(gather(mine))]);
        assert_eq!(working(&world), Some(mineId));
    }

    #[test]
    fn soldiersMarchThroughQueuedWaypoints() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "grecia", "roma");
        world.units.clear();
        let (x, y) = world.cities[0].centerTile;
        let ids: Vec<UnitId> =
            (0..3).map(|i| world.spawnUnitInternal(me, "infantry", Vec2Fx::tileCenter(x + i, y - 5))).collect();
        let points = [(x + 8, y - 6), (x + 8, y - 12), (x, y - 12)].map(|(x, y)| Vec2Fx::tileCenter(x, y));
        // Um inimigo perto do primeiro ponto não desvia quem ainda tem para onde ir.
        let enemy = world.spawnUnitInternal(PlayerId(1), "citizen", Vec2Fx::tileCenter(x + 13, y - 6));
        let walk = |target| Command::MoveUnits { owner: me, units: ids.clone(), target, formation: FormationKind::Box };
        let queue = |command| Command::Queue { command: Box::new(command) };
        world.step(&points.map(|p| queue(walk(p))));
        let mut seen = vec![Vec::new(); ids.len()];
        for _ in 0..1200 {
            for (&id, seen) in ids.iter().zip(&mut seen) {
                let u = world.unit(id).unwrap();
                assert!(!matches!(u.order, UnitOrder::AttackUnit(_)) || u.tasks.is_empty());
                if let (UnitOrder::Move { .. }, Some(p)) = (&u.order, u.waypoint) {
                    assert!(u.waypointQueued);
                    if seen.last() != Some(&p) {
                        seen.push(p);
                    }
                }
            }
            world.step(&[]);
        }
        assert!(world.unit(enemy).is_some());
        for (&id, seen) in ids.iter().zip(&seen) {
            assert_eq!(seen[..], points);
            let u = world.unit(id).unwrap();
            assert_eq!(u.order, UnitOrder::Idle);
            assert!(u.pos.distance(points[2]) < Fx::from_num(3));
        }

        // Uma ordem comum descarta o resto do caminho; trabalho não entra na fila de soldados.
        world.step(&points.map(|p| queue(walk(p))));
        world.step(&[walk(points[0]), queue(Command::GatherAt { owner: me, units: ids.clone(), tile: (x, y) })]);
        for &id in &ids {
            let u = world.unit(id).unwrap();
            assert!(u.tasks.is_empty() && !u.waypointQueued);
        }
    }

    #[test]
    fn soldiersExploreTheReachableMapOnTheirOwn() {
        let me = PlayerId(0);
        // Um rio isola a direita do mapa, e um lago fica no meio da parte alcançável.
        let mut map = MapGrid::new(64, 64);
        for y in 0..64 {
            for x in 0..64 {
                let water = (50..53).contains(&x) || ((24..30).contains(&x) && (24..30).contains(&y));
                map.setTile(x, y, if water { TerrainType::Water } else { TerrainType::Grass });
            }
        }
        let mut world = SimWorld::newMatch(map, GameData::loadDefault(), "grecia", "roma");
        world.units.clear();
        world.buildings.clear();
        world.cities.clear();
        world.restoreTransientState(GameData::loadDefault());
        world.players[0].fog.fill(FogState::Unexplored);
        let ids: Vec<UnitId> =
            (0..3).map(|i| world.spawnUnitInternal(me, "infantry", Vec2Fx::tileCenter(8 + i, 8))).collect();
        let citizen = world.spawnUnitInternal(me, "citizen", Vec2Fx::tileCenter(8, 10));
        let explore = |units: &[UnitId], start| Command::Explore { owner: me, units: units.to_vec(), start };

        world.step(&[explore(&[ids[0], ids[1], ids[2], citizen], true)]);
        for _ in 0..8 {
            world.step(&[]);
        }
        assert!(!world.unit(citizen).unwrap().exploring, "cidadão não explora");
        let goals: Vec<Vec2Fx> = ids.iter().map(|id| world.unit(*id).unwrap().target.unwrap()).collect();
        for (i, a) in goals.iter().enumerate() {
            assert!(goals[i + 1..].iter().all(|b| a.distance(*b) > Fx::from_num(5)), "o grupo se espalha: {goals:?}");
        }

        // Parar, ou qualquer outra ordem, encerra a exploração.
        let there = Vec2Fx::tileCenter(9, 9);
        world.step(&[
            explore(&ids[..1], false),
            Command::MoveUnits { owner: me, units: vec![ids[1]], target: there, formation: FormationKind::Box },
        ]);
        assert_eq!(world.unit(ids[0]).unwrap().order, UnitOrder::Idle);
        assert!(!world.unit(ids[0]).unwrap().exploring && !world.unit(ids[1]).unwrap().exploring);
        assert!(world.unit(ids[2]).unwrap().exploring);

        // O save no meio do caminho continua igual.
        world.step(&[explore(&ids, true)]);
        let saved = crate::save::serializeWorld(&world).unwrap();
        let mut loaded = crate::save::deserializeWorld(&saved, GameData::loadDefault()).unwrap();
        let mut ticks = 0;
        while world.units.iter().any(|u| u.exploring) {
            world.step(&[]);
            if ticks < 400 {
                loaded.step(&[]);
                assert_eq!(world.checksum(), loaded.checksum());
            }
            ticks += 1;
            assert!(ticks < 20_000, "a exploração precisa terminar");
        }
        for y in 0..64 {
            for x in 0..50 {
                if world.isTileWalkable(x, y) {
                    assert_ne!(world.fogAtTile(me, x, y), FogState::Unexplored, "faltou {x},{y}");
                }
            }
        }
        assert_eq!(world.fogAtTile(me, 63, 32), FogState::Unexplored, "a outra margem é inalcançável");
        assert!(ids.iter().all(|id| world.unit(*id).unwrap().order == UnitOrder::Idle));
    }

    #[test]
    fn airfieldsWorkOnlyInTheLastAge() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "roma", "egito");
        world.players[0].age = 2;
        world.players[0].resources = ResourceBundle { food: 5000, wood: 5000, metal: 5000, wealth: 5000, knowledge: 5000 };
        let (x, y) = world.cities[0].centerTile;
        let site = (x + 6, y);
        assert!(!world.canPlaceBuilding(me, "airfield", site, None));
        world.players[0].age = 3;
        assert!(world.canPlaceBuilding(me, "airfield", site, None));
        world.players[0].age = 2;
        // Uma partida salva de quando ele existia na Idade Média: fica de pé, mas parado até a última era.
        let field = world.spawnCompletedBuilding(me, "airfield", site, None).unwrap();
        let saved = crate::save::serializeWorld(&world).unwrap();
        let mut world = crate::save::deserializeWorld(&saved, GameData::loadDefault()).unwrap();
        let train = Command::TrainUnit { owner: me, building: field, unitKind: "airship".into() };
        world.step(std::slice::from_ref(&train));
        assert!(world.building(field).unwrap().trainQueue.is_empty());
        assert!(!world.canResearchTech(me, field, "air_1"));
        world.players[0].age = 3;
        assert!(world.canResearchTech(me, field, "air_1"));
        world.step(&[train]);
        assert_eq!(world.building(field).unwrap().trainQueue.len(), 1);
    }

    #[test]
    fn explorersLeaveRivalTerritoryForLast() {
        let me = PlayerId(0);
        for kind in ["infantry", "airship"] {
            let mut world = SimWorld::newMatch(MapGrid::new(96, 96), GameData::loadDefault(), "grecia", "roma");
            world.units.clear();
            world.players[0].fog.fill(FogState::Unexplored);
            let (x, y) = world.cities[0].centerTile;
            let id = world.spawnUnitInternal(me, kind, Vec2Fx::tileCenter(x, y - 6));
            world.step(&[Command::Explore { owner: me, units: vec![id], start: true }]);
            let mut entered = false;
            for _ in 0..40_000 {
                // Sem fogo inimigo nem atrito, para ver a exploração até o fim.
                world.unitMut(id).unwrap().hp = 1000;
                world.step(&[]);
                let u = world.unit(id).unwrap();
                if !u.exploring {
                    break;
                }
                let rival = |x, y| world.territory.ownerAtTile(x, y) == Some(PlayerId(1));
                let (ux, uy) = world.posToTile(u.pos);
                if rival(ux, uy) && !entered {
                    entered = true;
                    for y in 0..96 {
                        for x in 0..96 {
                            let left = world.fogAtTile(me, x, y) == FogState::Unexplored;
                            assert!(!left || rival(x, y) || !world.isTileWalkable(x, y), "{kind}: faltava {x},{y}");
                        }
                    }
                }
            }
            assert!(entered, "{kind}: o território rival também é explorado, no fim");
            assert!(!world.unit(id).unwrap().exploring);
        }
    }

    #[test]
    fn millBoostsTheFarmsOfItsCityAndResearchesByAge() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "egito");
        world.units.clear();
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        // Cinco fazendas com um fazendeiro em cada; a do começo da partida conta.
        for i in 0..4 {
            world.spawnCompletedBuilding(me, "farm", (x - 8 + i * 4, y + 6), None).unwrap();
        }
        let farms: Vec<_> = world.buildings.iter().filter(|b| b.owner == me && b.kind == "farm").cloned().collect();
        assert_eq!(farms.len(), 5);
        for f in &farms {
            let farmer = world.spawnUnitInternal(me, "citizen", f.centerPos());
            world.step(&[Command::GatherAt { owner: me, units: vec![farmer], tile: f.centerTile() }]);
        }
        let run = |w: &mut SimWorld, ticks: u32| {
            for _ in 0..ticks {
                w.step(&[]);
            }
            w.player(me).unwrap().gatherRates.food
        };
        assert_eq!(run(&mut world, 60), 95, "sem moinho, 120 esbarram no limite da cidade");

        let mill = world.spawnCompletedBuilding(me, "mill", (x + 5, y - 7), None).unwrap();
        assert_eq!(run(&mut world, 60), 144, "120 + 20%, com limite 95 + 50");
        assert!(!world.canPlaceBuilding(me, "mill", (x - 8, y - 7), None), "um por cidade");
        let report = world.production(me, ResourceKind::Food, &world.productionSources(me)).unwrap();
        assert_eq!((report.total, report.cap, report.sources.len()), (144, 145, 5));
        assert_eq!(report.sources.iter().map(|s| s.base).sum::<i32>(), 12_000);
        let [support] = &report.supports[..] else { panic!("um moinho: {:?}", report.supports) };
        assert_eq!((support.building, support.city, support.gain), (mill, Some(world.cities[0].id), 2_400));
        let seats = |w: &SimWorld| {
            let all = w.producers(me, ResourceKind::Food);
            assert!(all.iter().all(|p| p.city == Some(w.cities[0].id)));
            (all.iter().map(|p| p.workers).sum::<u32>(), all.iter().map(|p| p.slots).sum::<u32>())
        };
        assert_eq!(seats(&world), (5, 5));
        let farmer = world.units.iter().find(|u| matches!(u.order, UnitOrder::Gather { .. })).unwrap().id;
        let order = std::mem::replace(&mut world.unitMut(farmer).unwrap().order, UnitOrder::Idle);
        assert_eq!(seats(&world), (4, 5), "a vaga vazia continua na conta");
        world.unitMut(farmer).unwrap().order = order;
        // Noutra cidade o moinho desta não ajuda.
        let far = (x + 30, y);
        world.spawnCompletedBuilding(me, "city_center", far, None).unwrap();
        assert_eq!(world.efficiencyPct(me, "farm", (far.0 + 4, far.1)), 100);
        assert_eq!(world.efficiencyPct(me, "farm", (x + 4, y)), 120);
        assert_eq!(world.efficiencyPct(me, "lumber_camp", (x + 4, y)), 100, "só o recurso dele");

        // Cada construção pesquisa só as suas técnicas, na era certa, e elas não contam para as eras.
        let library = spawnLibrary(&mut world);
        assert!(!world.canResearchTech(me, library, "food_1") && !world.canResearchTech(me, mill, "com_1"));
        assert!(!world.canAdvanceAge(me, mill));
        assert!(world.canResearchTech(me, mill, "food_1") && !world.canResearchTech(me, mill, "food_2"));
        world.step(&[Command::ResearchTech { owner: me, building: mill, techId: "food_1".into() }]);
        assert_eq!(run(&mut world, 360), 158, "144 + 10%, com limite 145 + 10%");
        assert_eq!(world.player(me).unwrap().libraryTechs(&world.data), 0);
        world.playerMut(me).unwrap().age = 1;
        assert!(world.canResearchTech(me, mill, "food_2"));

        world.step(&[Command::Demolish { owner: me, building: mill, start: true }]);
        assert!(run(&mut world, 120) < 158, "sem moinho, o bônus da cidade acaba");
    }

    #[test]
    fn templeWidensItsCityAndPushesTheBorder() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "egito");
        world.units.clear();
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        let range = world.cityRange(&world.cities[0]);
        // Último tile do império a leste do centro.
        let edge = |w: &SimWorld| (x..128).take_while(|&tx| w.territory.ownerAtTile(tx, y) == Some(me)).last().unwrap();
        let before = edge(&world);

        let inner = world.spawnCompletedBuilding(me, "temple", (x + 4, y - 1), None).unwrap();
        world.recomputeTerritory();
        assert_eq!(world.cityRange(&world.cities[0]), range + 3);
        let fromInside = edge(&world);
        assert!(fromInside >= before + 3, "{before} -> {fromInside}");
        assert!(!world.canPlaceBuilding(me, "temple", (x - 6, y - 6), None), "um por cidade");

        world.removeBuildings(&[inner]);
        assert_eq!((world.cityRange(&world.cities[0]), edge(&world)), (range, before));
        world.spawnCompletedBuilding(me, "temple", (before - 1, y - 1), None).unwrap();
        world.recomputeTerritory();
        assert_eq!(world.cityRange(&world.cities[0]), range + 3);
        assert!(edge(&world) > fromInside, "na fronteira, o templo avança além do ganho da cidade");
    }

    #[test]
    fn faithStrengthensUnitsAndAttritionAndWagonsShieldTroops() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "egito", "grecia");
        world.units.clear();
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        let temple = world.spawnCompletedBuilding(me, "temple", (x + 4, y - 1), None).unwrap();
        // Longe do fogo do Centro Urbano, mas em solo do jogador 0.
        let at = Vec2Fx::tileCenter(x, y + 11);
        assert_eq!(world.territory.ownerAtPos(&world.map, at), Some(me));
        // Dano de atrito num ciclo de 40 ticks, sofrido por um invasor recém-chegado.
        let attrition = |w: &mut SimWorld| {
            let id = w.spawnUnitInternal(foe, "infantry", at);
            let hp = w.unit(id).unwrap().hp;
            for _ in 0..40 {
                w.stepAttrition();
            }
            let lost = hp - w.unit(id).unwrap().hp;
            w.units.retain(|u| u.id != id);
            lost
        };
        assert_eq!(attrition(&mut world), 4);

        let farmer = world.spawnUnitInternal(me, "citizen", Vec2Fx::tileCenter(x - 5, y + 5));
        let soldier = world.spawnUnitInternal(me, "infantry", Vec2Fx::tileCenter(x - 6, y + 5));
        assert!(!world.canResearchTech(me, temple, "faith_2"), "um nível de cada vez");
        for (level, damage, citizenHp, soldierHp) in
            [(1u8, 5, 47, 99), (2, 6, 49, 123), (3, 7, 54, 156), (4, 8, 58, 194)]
        {
            world.playerMut(me).unwrap().age = level - 1;
            let techId = format!("faith_{level}");
            assert!(world.canResearchTech(me, temple, &techId), "{techId}");
            world.step(&[Command::ResearchTech { owner: me, building: temple, techId }]);
            for _ in 0..1000 {
                world.step(&[]);
            }
            assert_eq!(world.unit(farmer).unwrap().maxHp, citizenHp, "nível {level}");
            assert_eq!(world.unit(soldier).unwrap().maxHp, soldierHp, "nível {level}");
            assert_eq!(attrition(&mut world), damage, "nível {level}");
        }
        assert_eq!(world.player(me).unwrap().libraryTechs(&world.data), 0, "fé não conta para as eras");

        // A carruagem do invasor livra do atrito só quem está a até 8 tiles, e ela mesma.
        world.units.clear();
        let wagon = world.spawnUnitInternal(foe, "supply_wagon", at);
        assert_eq!(attrition(&mut world), 0);
        assert_eq!(world.unit(wagon).unwrap().hp, world.unit(wagon).unwrap().maxHp);
        world.unitMut(wagon).unwrap().pos = Vec2Fx::tileCenter(x, y + 20);
        assert_eq!(attrition(&mut world), 8, "fora do raio");
        world.unitMut(wagon).unwrap().owner = me;
        world.unitMut(wagon).unwrap().pos = at;
        assert_eq!(attrition(&mut world), 8, "a carruagem do inimigo não protege");
    }

    #[test]
    fn militaryBuildingsImproveTheirOwnTroops() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "egito", "grecia");
        world.units.clear();
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        let barracks = world.spawnCompletedBuilding(me, "barracks", (x + 5, y + 4), None).unwrap();
        let stable = world.spawnCompletedBuilding(me, "stable", (x - 8, y + 4), None).unwrap();
        let ids = ["infantry", "archer", "cavalry", "citizen"]
            .map(|kind| world.spawnUnitInternal(me, kind, Vec2Fx::tileCenter(x, y + 8)));
        let stats = |w: &SimWorld| ids.map(|id| w.unit(id).map(|u| (u.attack, u.armor)).unwrap());
        assert_eq!(stats(&world), [(12, 2), (10, 1), (15, 2), (4, 0)]);
        assert!(!world.canResearchTech(me, stable, "inf_1") && !world.canResearchTech(me, barracks, "inf_2"));

        // O Quartel treina e pesquisa ao mesmo tempo.
        world.step(&[
            Command::ResearchTech { owner: me, building: barracks, techId: "inf_1".into() },
            Command::ResearchTech { owner: me, building: barracks, techId: "arc_1".into() },
            Command::ResearchTech { owner: me, building: stable, techId: "cav_1".into() },
            Command::TrainUnit { owner: me, building: barracks, unitKind: "infantry".into() },
        ]);
        for _ in 0..620 {
            world.step(&[]);
        }
        assert_eq!(stats(&world), [(12, 3), (11, 1), (16, 2), (4, 0)]);
        let recruit = world.units.iter().find(|u| u.kind == "infantry" && u.id != ids[0]).unwrap();
        assert_eq!(recruit.armor, 3, "as próximas já nascem melhoradas");
        assert_eq!(world.player(me).unwrap().libraryTechs(&world.data), 0, "não contam para as eras");
    }

    #[test]
    fn castleTrainsOneGeneralAndResearchesCommand() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        assert!(!world.canPlaceBuilding(me, "castle", (x + 5, y + 4), None), "só na Era Clássica");
        world.playerMut(me).unwrap().age = 1;
        assert!(world.canPlaceBuilding(me, "castle", (x + 5, y + 4), None));
        let castle = world.spawnCompletedBuilding(me, "castle", (x + 5, y + 4), None).unwrap();
        assert!(!world.canPlaceBuilding(me, "castle", (x - 8, y + 4), None), "um por cidade");

        let train = Command::TrainUnit { owner: me, building: castle, unitKind: "general".into() };
        world.step(&[train.clone(), train.clone()]);
        assert_eq!(world.building(castle).unwrap().trainQueue.len(), 1, "um General por Castelo");
        for _ in 0..250 {
            world.step(&[]);
        }
        assert_eq!(world.unitCountOfKind(me, "general"), 1);
        world.step(&[train]);
        assert!(world.building(castle).unwrap().trainQueue.is_empty());

        let before = world.player(me).unwrap().commandAura(&world.data, "general").unwrap();
        assert!(!world.canResearchTech(me, castle, "command_2"));
        for level in 1..=3u8 {
            world.playerMut(me).unwrap().age = level;
            world.step(&[Command::ResearchTech { owner: me, building: castle, techId: format!("command_{level}") }]);
            for _ in 0..1000 {
                world.step(&[]);
            }
        }
        let after = world.player(me).unwrap().commandAura(&world.data, "general").unwrap();
        assert_eq!((before.troops, before.hpPct, before.attritionPct, before.speedPct), (15, 10, 20, 5));
        assert_eq!((after.troops, after.hpPct, after.attritionPct, after.speedPct), (30, 25, 50, 20));
    }

    #[test]
    fn generalStrengthensOnlyHisGroupWhileNearby() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "egito", "grecia");
        world.units.clear();
        let (x, y) = world.cities[0].centerTile;
        let spawn = |w: &mut SimWorld, kind: &str, dx: u32| w.spawnUnitInternal(me, kind, Vec2Fx::tileCenter(x + dx, y + 5));
        let general = spawn(&mut world, "general", 0);
        let near = spawn(&mut world, "infantry", 2);
        let loose = spawn(&mut world, "infantry", 4);
        let worker = spawn(&mut world, "citizen", 1);
        let assign = |units: Vec<UnitId>| Command::AssignCommand { owner: me, units };
        world.step(&[assign(vec![general, near, worker])]);
        let hp = |w: &SimWorld, id| (w.unit(id).unwrap().hp, w.unit(id).unwrap().maxHp);
        assert_eq!(hp(&world, near), (104, 104), "95 + 10%");
        assert_eq!(hp(&world, general), (242, 242));
        assert_eq!(hp(&world, loose), (95, 95));
        assert_eq!(world.unit(worker).unwrap().commander, None);

        // Sair e voltar ao alcance não cura: o arredondamento muda no máximo um ponto, e não acumula.
        world.unitMut(near).unwrap().hp = 52;
        for _ in 0..5 {
            world.unitMut(near).unwrap().pos = Vec2Fx::tileCenter(x + 20, y + 5);
            world.step(&[]);
            assert_eq!(world.unit(near).unwrap().maxHp, 95);
            world.unitMut(near).unwrap().pos = Vec2Fx::tileCenter(x + 2, y + 5);
            world.step(&[]);
        }
        assert_eq!(hp(&world, near), (53, 104));

        // Sozinho, ele mantém o grupo; outra seleção com ele substitui o grupo.
        world.step(&[assign(vec![general])]);
        assert_eq!(world.unit(near).unwrap().commander, Some(general));
        world.step(&[assign(vec![general, loose])]);
        assert_eq!((world.unit(near).unwrap().commander, world.unit(loose).unwrap().commander), (None, Some(general)));

        // Marcha mais depressa sob comando.
        let from = |w: &SimWorld, id| w.unit(id).unwrap().pos;
        let (a, b) = (from(&world, near), from(&world, loose));
        let go = |id, at: Vec2Fx| Command::MoveUnit { unit: id, target: at + Vec2Fx::fromInts(0, 12) };
        world.step(&[go(near, a), go(loose, b)]);
        for _ in 0..19 {
            world.step(&[]);
        }
        assert!(from(&world, loose).distance(b) > from(&world, near).distance(a));

        // Além do limite, ficam de fora as mais distantes.
        let extra: Vec<UnitId> = (0..20).map(|i| spawn(&mut world, "archer", i)).collect();
        world.step(&[assign(std::iter::once(general).chain(extra).collect())]);
        assert_eq!(world.units.iter().filter(|u| u.commander == Some(general)).count(), 15);

        // Morto o General, acaba o comando.
        world.units.retain(|u| u.id != general);
        world.step(&[]);
        assert!(world.units.iter().all(|u| u.commander.is_none() && u.officer.is_none()));
        let archer = world.units.iter().find(|u| u.kind == "archer").unwrap();
        assert_eq!((archer.hp, archer.maxHp), (65, 65));
    }

    #[test]
    fn generalReducesAttritionButOnlyTheWagonEndsIt() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "egito", "roma");
        world.units.clear();
        for id in ["faith_1", "faith_2", "faith_3", "faith_4"] {
            world.playerMut(me).unwrap().researchedTechs.insert(id.into());
        }
        let (x, y) = world.cities[0].centerTile;
        let at = Vec2Fx::tileCenter(x, y + 11);
        let general = world.spawnUnitInternal(foe, "general", at);
        let soldier = world.spawnUnitInternal(foe, "infantry", at);
        let lost = |w: &mut SimWorld| {
            w.stepCommand();
            let hp = w.unit(soldier).unwrap().hp;
            w.unitMut(soldier).unwrap().attritionTimer = 0;
            for _ in 0..40 {
                w.stepAttrition();
            }
            hp - w.unit(soldier).unwrap().hp
        };
        // Atrito dobrado pela fé do defensor; Roma já sofre 20% menos.
        assert_eq!(lost(&mut world), 6);
        world.assignCommand(foe, &[general, soldier]);
        assert_eq!(lost(&mut world), 4);
        // Nem com todas as pesquisas o atrito acaba.
        for id in ["command_1", "command_2", "command_3", "mil_3"] {
            world.playerMut(foe).unwrap().researchedTechs.insert(id.into());
        }
        assert_eq!(world.player(foe).unwrap().attritionReductionPct(&world.data, Some("general")), 85);
        assert_eq!(lost(&mut world), 1);
        let wagon = world.data.unit("supply_wagon").unwrap();
        assert_eq!(wagon.trainedAt, "siege_workshop");
        world.spawnUnitInternal(foe, "supply_wagon", at);
        assert_eq!(lost(&mut world), 0);
    }

    #[test]
    fn aiWithResourcesAttacksUnderAGeneral() {
        let foe = PlayerId(1);
        let map = MapGrid::generate(crate::mapgen::MapKind::Plains, 96, 96, 7);
        let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
        world.playerMut(foe).unwrap().age = 1;
        let mut wagon = false;
        for _ in 0..20_000 {
            world.playerMut(foe).unwrap().resources =
                ResourceBundle { food: 2000, wood: 2000, metal: 2000, wealth: 2000, knowledge: 2000 };
            // A capital rival resiste: conquistada na primeira onda, a partida acabaria antes do General.
            let center = world.buildings.iter_mut().find(|b| b.owner == PlayerId(0) && b.cityId.is_some()).unwrap();
            center.hp = center.maxHp;
            world.step(&[]);
            wagon |= world.units.iter().any(|u| u.owner == foe && u.kind == "supply_wagon");
            if wagon && world.units.iter().any(|u| u.owner == foe && u.commander.is_some()) {
                return;
            }
        }
        panic!("sem onda sob comando: carruagem {wagon}, {} Castelos", world.buildingCountOfKind(foe, "castle"));
    }

    #[test]
    fn groupsMoveAtThePaceOfTheirSlowestTroop() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "egito", "grecia");
        world.units.clear();
        let start = Vec2Fx::tileCenter(64, 30);
        let kinds = ["cavalry", "infantry", "archer", "siege", "supply_wagon", "citizen"];
        let ids: Vec<UnitId> = kinds
            .iter()
            .enumerate()
            .map(|(i, k)| world.spawnUnitInternal(me, k, start + Vec2Fx::fromInts(i as i32 * 2, 0)))
            .collect();
        let go = |units: &[UnitId], target| Command::MoveUnits {
            owner: me, units: units.to_vec(), target, formation: FormationKind::Box,
        };
        let far = start + Vec2Fx::fromInts(0, 40);
        // Tiles andados por segundo, em centésimos, por cada unidade.
        let run = |w: &mut SimWorld, ticks: i32| -> Vec<i32> {
            let before: Vec<Vec2Fx> = ids.iter().map(|&id| w.unit(id).unwrap().pos).collect();
            for _ in 0..ticks {
                w.step(&[]);
            }
            let moved = ids.iter().zip(before).map(|(&id, at)| w.unit(id).unwrap().pos.distance(at));
            moved.map(|d| (d * Fx::from_num(2000 / ticks)).to_num()).collect()
        };
        let same = |speeds: &[i32], pace: i32| {
            assert!(speeds[..5].iter().all(|s| (s - pace).abs() <= 8), "{speeds:?} deviam ser {pace}");
        };

        // O cerco é o mais lento; o cidadão da seleção anda por si.
        world.step(&[go(&ids, far)]);
        let speeds = run(&mut world, 40);
        same(&speeds, 185);
        assert!(speeds[5] > 230);
        // Sozinha, ou sem o cerco no grupo, a cavalaria volta a correr.
        let mut alone = world.clone();
        alone.step(&[go(&ids[..1], far)]);
        assert!(run(&mut alone, 40)[0] > 380);
        alone.step(&[go(&ids[..3], far)]);
        assert!((run(&mut alone, 40)[0] - 280).abs() <= 8);

        // Na fila, o grupo continua junto; quem recebeu outra ordem deixa de contar.
        let mut queued = world.clone();
        let near = start + Vec2Fx::fromInts(0, 8);
        queued.step(&[go(&ids, near), Command::Queue { command: Box::new(go(&ids, far)) }]);
        while queued.units.iter().any(|u| !u.tasks.is_empty()) {
            queued.step(&[]);
        }
        same(&run(&mut queued, 40), 185);
        let mut split = world.clone();
        split.step(&[go(&ids, near), Command::Queue { command: Box::new(go(&ids, far)) }]);
        split.step(&[go(&ids[3..4], start), go(&ids[4..5], start)]);
        while !split.unit(ids[0]).unwrap().tasks.is_empty() {
            split.step(&[]);
        }
        assert_eq!(split.unit(ids[0]).unwrap().pace, 280);

        // Mandado atacar, o grupo vai junto até perto do alvo, e ali cada um avança como pode.
        let wall = world.spawnCompletedBuilding(foe, "barracks", (68, 75), None).unwrap();
        world.step(&[Command::AttackBuilding { owner: me, units: ids[..5].to_vec(), target: wall }]);
        same(&run(&mut world, 40), 185);
        while world.unit(ids[0]).unwrap().pace > 0 {
            world.step(&[]);
        }
        let b = world.building(wall).unwrap();
        assert!(b.centerPos().distance(world.unit(ids[0]).unwrap().pos) > Fx::from_num(6));
        assert!(run(&mut world, 20)[0] > 380);

        // Explorando, cada uma vai para um lado, na própria velocidade.
        world.step(&[go(&ids[..5], far), Command::Explore { owner: me, units: ids[..5].to_vec(), start: true }]);
        assert!(world.units.iter().all(|u| u.pace == 0));
    }

    #[test]
    fn onlyAGeneralKeepsTroopsInFormation() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        let (x, y) = world.cities[0].centerTile;
        let kinds = ["siege", "archer", "archer", "infantry", "cavalry", "infantry", "archer", "infantry", "general"];
        let ids: Vec<UnitId> = kinds
            .iter()
            .enumerate()
            .map(|(i, k)| world.spawnUnitInternal(me, k, Vec2Fx::tileCenter(x - 4 + i as u32, y + 6)))
            .collect();
        let start = Vec2Fx::tileCenter(x, y + 6);
        let (first, second) = (start + Vec2Fx::fromInts(0, 14), start + Vec2Fx::fromInts(14, 14));
        let go = |units: &[UnitId], target| Command::MoveUnits {
            owner: me, units: units.to_vec(), target, formation: FormationKind::Line,
        };
        let at = |w: &SimWorld, i: usize| w.unit(ids[i]).unwrap().pos;

        // Sem o General, a formação pedida não vale: ninguém se alinha, e ninguém se empilha.
        let mut loose = world.clone();
        loose.step(&[go(&ids[..8], first)]);
        assert!(ids[..8].iter().all(|&id| loose.unit(id).unwrap().pace == 185), "no passo do cerco");
        let rows: BTreeSet<Fx> = (0..8).map(|i| loose.unit(ids[i]).unwrap().target.unwrap().y).collect();
        assert!(rows.len() >= 6);
        let before = loose.clone();
        loose.step(&[Command::SetFormation { owner: me, units: ids[..8].to_vec(), formation: FormationKind::Box }]);
        assert!((0..8).all(|i| loose.unit(ids[i]).unwrap().target == before.unit(ids[i]).unwrap().target));

        // Com ele, param em ordem de batalha.
        world.step(&[go(&ids, first)]);
        // A tarefa seguinte também é feita em formação, virada para o novo rumo.
        world.step(&[Command::Queue { command: Box::new(go(&ids, second)) }]);
        let mut paused = world.clone();
        for u in &mut paused.units {
            u.tasks.clear();
        }
        for _ in 0..320 {
            paused.step(&[]);
        }
        for i in [3, 5, 7] {
            assert!(at(&paused, i).y > at(&paused, 1).y + Fx::ONE / 2, "infantaria à frente, ao sul");
            assert!(at(&paused, 1).y > at(&paused, 8).y && at(&paused, 8).y > at(&paused, 0).y);
        }
        for _ in 0..600 {
            world.step(&[]);
        }
        for i in [3, 5, 7] {
            assert!(at(&world, i).x > at(&world, 1).x + Fx::ONE / 2, "infantaria à frente, a leste");
            assert!(at(&world, 1).x > at(&world, 8).x && at(&world, 8).x > at(&world, 0).x);
        }

        for (i, a) in ids.iter().enumerate() {
            for b in &ids[i + 1..] {
                let gap = world.unit(*a).unwrap().pos.distance(world.unit(*b).unwrap().pos);
                assert!(gap > Fx::ONE / 2, "dois no mesmo lugar da formação");
            }
        }

        // Trocar a formação parado rearranja o grupo no lugar: no quadrado, o General fica no meio.
        world.step(&[Command::SetFormation { owner: me, units: ids.clone(), formation: FormationKind::Box }]);
        for _ in 0..200 {
            world.step(&[]);
        }
        let sum = (0..9).fold(Vec2Fx::ZERO, |sum, i| sum + at(&world, i));
        let center = Vec2Fx::new(sum.x / Fx::from_num(9), sum.y / Fx::from_num(9));
        assert!(at(&world, 8).distance(center) < Fx::ONE / 2);
        assert!(at(&world, 8).distance(second) < Fx::from_num(3), "sem sair do lugar");
    }

    #[test]
    fn supplyWagonFollowsAttacksWithoutFighting() {
        let (me, foe) = (PlayerId(0), PlayerId(1));
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        world.units.clear();
        let city = world.cities[1].centerTile;
        let target = world.spawnCompletedBuilding(foe, "barracks", (city.0, city.1 - 12), None).unwrap();
        let start = Vec2Fx::tileCenter(city.0 + 1, city.1 - 28);
        let wagon = world.spawnUnitInternal(me, "supply_wagon", start);
        world.step(&[Command::AttackBuilding { owner: me, units: vec![wagon], target }]);
        for _ in 0..200 {
            world.step(&[]);
        }
        let b = world.building(target).unwrap();
        let gap = b.centerPos().distance(world.unit(wagon).unwrap().pos);
        assert!(gap > Fx::from_num(4) && gap < Fx::from_num(7), "parou a {gap}");
        assert_eq!(b.hp, b.maxHp);
        assert!(world.combatEvents.iter().all(|e| e.owner != me));
    }

    #[test]
    fn rallyPointReceivesTrainedUnits() {
        let data = GameData::loadDefault();
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(48, 48), data, "roma", "grecia");
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 2000, wood: 2000, metal: 2000, wealth: 2000, knowledge: 2000 };
        let find = |w: &SimWorld, owner: PlayerId, kind: &str| {
            w.buildings.iter().find(|b| b.owner == owner && b.kind == kind).unwrap().clone()
        };
        let barracks = spawnBarracks(&mut world);
        let barracks = world.building(barracks).unwrap().clone();
        let city = find(&world, me, "city_center");
        let farm = find(&world, me, "farm");
        let first = world.nextUnitId;
        // Libera as vagas da fazenda, que começa lotada.
        world.units.iter_mut().for_each(|u| u.order = UnitOrder::Idle);
        let rally = barracks.centerPos() + Vec2Fx::fromInts(0, 8);
        let set = |owner, building, target| Command::SetRallyPoint { owner, building, target };

        // O adversário não mexe no ponto alheio e a fazenda, que não treina, não aceita um.
        world.step(&[set(PlayerId(1), barracks.id, Some(rally)), set(me, farm.id, Some(rally))]);
        assert!(world.buildings.iter().all(|b| b.rallyPoint.is_none()));

        let before = world.checksum();
        let mut other = world.clone();
        world.step(&[set(me, barracks.id, Some(rally)), set(me, city.id, Some(farm.centerPos()))]);
        other.step(&[]);
        assert_ne!(world.checksum(), other.checksum());
        assert_ne!(world.checksum(), before);

        let train = |building, kind: &str| Command::TrainUnit { owner: me, building, unitKind: kind.into() };
        world.step(&[
            train(barracks.id, "infantry"),
            train(barracks.id, "infantry"),
            train(barracks.id, "infantry"),
            train(city.id, "citizen"),
        ]);
        for _ in 0..900 {
            world.step(&[]);
        }
        let new: Vec<_> = world.units.iter().filter(|u| u.owner == me && u.id.0 >= first).collect();
        let soldiers: Vec<_> = new.iter().filter(|u| u.class == UnitClass::Infantry).collect();
        assert_eq!(soldiers.len(), 3);
        for (i, a) in soldiers.iter().enumerate() {
            assert!(a.pos.distance(rally) < Fx::from_num(2), "tropa deve chegar ao ponto de encontro");
            for b in &soldiers[i + 1..] {
                assert!(a.pos.distance(b.pos) > Fx::from_num(3) / Fx::from_num(10), "tropas empilhadas");
            }
        }
        let citizen = new.iter().find(|u| u.class == UnitClass::Citizen).unwrap();
        assert!(matches!(citizen.order, UnitOrder::Gather { .. }), "cidadão deve ir trabalhar");

        world.step(&[set(me, barracks.id, None)]);
        assert!(world.building(barracks.id).unwrap().rallyPoint.is_none());
    }

    #[test]
    fn autoRallyFillsFreeJobsAsCitizensAreTrained() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::generate(crate::mapgen::MapKind::Plains, 96, 96, 42), GameData::loadDefault(), "roma", "grecia");
        world.playerMut(me).unwrap().resources =
            ResourceBundle { food: 2000, wood: 2000, metal: 2000, wealth: 2000, knowledge: 2000 };
        let city = world.buildings.iter().find(|b| b.owner == me && b.kind == "city_center").unwrap().clone();
        let barracks = spawnBarracks(&mut world);
        world.units.retain(|u| u.owner != me);
        world.buildings.retain(|b| b.kind != "farm");
        let mut farm = |dx: u32| {
            let tile = (city.tile.0 + dx, city.tile.1 + 6);
            world.spawnCompletedBuilding(me, "farm", tile, None).unwrap()
        };
        let (far, near, doomed) = (farm(6), farm(0), farm(3));

        let auto = |owner, building, kind: Option<&str>| Command::SetAutoRally { owner, building, kind: kind.map(Into::into) };
        let kindOf = |w: &SimWorld, id| w.building(id).unwrap().autoRally.clone();
        // Só o dono liga, só onde há cidadãos em treino e só para construções com vagas.
        world.step(&[
            auto(PlayerId(1), city.id, Some("farm")),
            auto(me, barracks, Some("farm")),
            auto(me, city.id, Some("tower")),
        ]);
        assert!(world.buildings.iter().all(|b| b.autoRally.is_none()));

        // Manual e automático se substituem.
        let rally = Command::SetRallyPoint { owner: me, building: city.id, target: Some(city.centerPos()) };
        let mut other = world.clone();
        world.step(&[rally.clone(), auto(me, city.id, Some("farm"))]);
        other.step(&[]);
        assert_ne!(world.checksum(), other.checksum());
        assert_eq!(kindOf(&world, city.id).as_deref(), Some("farm"));
        assert!(world.building(city.id).unwrap().rallyPoint.is_none());
        other.step(&[auto(me, city.id, Some("farm")), rally]);
        assert!(kindOf(&other, city.id).is_none());

        world.step(&[Command::Demolish { owner: me, building: doomed, start: true }]);
        let train = Command::TrainUnit { owner: me, building: city.id, unitKind: "citizen".into() };
        let jobs = |w: &SimWorld| -> Vec<Option<BuildingId>> {
            w.units.iter().filter(|u| u.owner == me).map(|u| match u.order {
                UnitOrder::Gather { building, .. } => building,
                _ => None,
            }).collect()
        };
        let trainAll = |w: &mut SimWorld, n: usize| {
            w.step(&vec![train.clone(); n]);
            while !w.building(city.id).unwrap().trainQueue.is_empty() {
                w.step(&[]);
            }
        };
        // A mais próxima primeiro; a que está sendo demolida não conta; sem vaga, fica ocioso.
        trainAll(&mut world, 3);
        assert_eq!(jobs(&world), [Some(near), Some(far), None]);
        assert_eq!(world.units.last().unwrap().order, UnitOrder::Idle);

        // Continua ligado: uma vaga nova é ocupada pelo próximo.
        let mine = world.spawnCompletedBuilding(me, "farm", (city.tile.0 + 9, city.tile.1 + 6), None).unwrap();
        trainAll(&mut world, 1);
        assert_eq!(jobs(&world)[3], Some(mine));

        // As demais construções com trabalhadores recebem um cidadão por vaga.
        world.playerMut(me).unwrap().age = 1;
        for kind in ["lumber_camp", "mine", "market", "library"] {
            let tile = (0..90u32 * 90)
                .map(|i| (i % 90 + 2, i / 90 + 2))
                .filter(|&t| world.canPlaceBuilding(me, kind, t, None))
                .min_by_key(|&t| tileDistanceSquared(t, city.tile))
                .unwrap();
            let id = world.spawnCompletedBuilding(me, kind, tile, None).unwrap();
            let slots = world.building(id).unwrap().workerSlots as usize;
            world.step(&[auto(me, city.id, Some(kind))]);
            let before = jobs(&world).len();
            trainAll(&mut world, slots + 1);
            let new = jobs(&world).split_off(before);
            assert_eq!(new[..slots], vec![Some(id); slots], "{kind}");
            assert_eq!(new[slots], None, "{kind}");
        }

        world.step(&[auto(me, city.id, None)]);
        assert!(kindOf(&world, city.id).is_none());
    }

    #[test]
    fn libraryQueuesResearchInOrder() {
        let data = GameData::loadDefault();
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(64, 64), data, "grecia", "roma");
        world.players[0].age = 1;
        world.players[0].resources =
            ResourceBundle { food: 5000, wood: 5000, metal: 5000, wealth: 5000, knowledge: 5000 };
        let barracks = spawnBarracks(&mut world);
        let library = spawnLibrary(&mut world);
        let research = |owner, building, id: &str| Command::ResearchTech { owner, building, techId: id.into() };
        let food = world.players[0].resources.food;

        // Só a Biblioteca do próprio jogador pesquisa; mil_2 espera mil_1 na mesma fila; sem repetição.
        world.step(&[
            research(me, barracks, "mil_1"),
            research(PlayerId(1), library, "mil_1"),
            research(me, library, "mil_2"),
            research(me, library, "mil_1"),
            research(me, library, "mil_1"),
            research(me, library, "mil_2"),
        ]);
        let queue: Vec<_> =
            world.building(library).unwrap().researchQueue.iter().map(|r| r.id.clone()).collect();
        assert_eq!(queue, ["mil_1", "mil_2"]);
        assert!(world.players[0].resources.food < food, "cobra ao entrar na fila");

        let area = |w: &SimWorld| w.territory.owners().iter().filter(|&&o| o == Some(me)).count();
        let before = area(&world);
        for _ in 0..398 {
            world.step(&[]);
        }
        assert!(world.players[0].researchedTechs.is_empty());
        world.step(&[]);
        assert!(world.players[0].researchedTechs.contains("mil_1"));
        let first = area(&world);
        assert!(first > before, "pesquisa militar amplia a fronteira");
        for _ in 0..700 {
            world.step(&[]);
        }
        assert!(world.players[0].researchedTechs.contains("mil_2"));
        assert!(area(&world) > first);
    }

    #[test]
    fn cancelResearchRefundsWhatWasPaidAndDropsWhatDependsOnIt() {
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(64, 64), GameData::loadDefault(), "grecia", "roma");
        // Sem trabalhadores, os recursos só mudam pelos comandos.
        world.units.clear();
        let start = ResourceBundle { food: 5000, wood: 5000, metal: 5000, wealth: 5000, knowledge: 5000 };
        world.players[0].age = 1;
        world.players[0].resources = start;
        let library = spawnLibrary(&mut world);
        let research = |id: &str| Command::ResearchTech { owner: me, building: library, techId: id.into() };
        let cancel = |owner, id: &str| Command::CancelResearch { owner, building: library, id: id.into() };
        let queue = |w: &SimWorld| -> Vec<String> {
            w.building(library).unwrap().researchQueue.iter().map(|r| r.id.clone()).collect()
        };

        world.step(&[research("mil_1"), research("civ_1"), research("mil_2")]);
        assert_eq!(queue(&world), ["mil_1", "civ_1", "mil_2"]);
        // Adversário e pesquisa fora da fila são ignorados.
        world.step(&[cancel(PlayerId(1), "mil_1"), cancel(me, "com_1")]);
        assert_eq!(queue(&world).len(), 3);

        // Tirar a do fim não mexe na atual.
        let left = world.building(library).unwrap().researchQueue[0].remainingTicks;
        world.step(&[cancel(me, "mil_2")]);
        assert_eq!(queue(&world), ["mil_1", "civ_1"]);
        assert_eq!(world.building(library).unwrap().researchQueue[0].remainingTicks, left - 1);

        // Cancelar a atual leva junto a que depende dela; a seguinte começa do zero.
        world.step(&[research("mil_2"), cancel(me, "mil_1")]);
        assert_eq!(queue(&world), ["civ_1"]);
        let next = &world.building(library).unwrap().researchQueue[0];
        assert!(next.remainingTicks + 1 >= next.totalTicks);
        // Repetir o clique não devolve duas vezes.
        world.step(&[cancel(me, "civ_1"), cancel(me, "civ_1")]);
        assert_eq!(world.players[0].resources, start, "todo o custo volta");

        // A era também, e volta o que foi pago mesmo que o desconto tenha mudado, inclusive num save.
        for id in ["mil_1", "civ_1", "com_1", "sci_1", "mil_2", "civ_2"] {
            world.players[0].researchedTechs.insert(id.into());
        }
        let age = world.data.age(2).unwrap().id.clone();
        world.step(&[Command::AdvanceAge { owner: me, building: library }]);
        assert_eq!(queue(&world), [age.clone()]);
        world.players[0].researchedTechs.clear();
        let save = crate::save::serializeWorld(&world).unwrap();
        let mut world = crate::save::deserializeWorld(&save, GameData::loadDefault()).unwrap();
        world.step(&[cancel(me, &age)]);
        assert!(queue(&world).is_empty());
        assert_eq!(world.players[0].resources, start);
    }

    #[test]
    fn newCitiesStayInsideTheEmpireAndCapitalReachesFarther() {
        let data = GameData::loadDefault();
        let me = PlayerId(0);
        let mut world = SimWorld::newMatch(MapGrid::new(96, 96), data, "grecia", "roma");
        world.players[0].resources =
            ResourceBundle { food: 5000, wood: 5000, metal: 5000, wealth: 5000, knowledge: 5000 };
        let capital = world.cities[0].clone();
        assert!(world.isCapital(&capital));
        let (x, y) = capital.centerTile;
        // `tile` é o canto; o centro do prédio 3x3 fica em +1.
        let corner = |dx: i32, dy: i32| ((x as i32 + dx - 1) as u32, (y as i32 + dy - 1) as u32);
        let step = if x < 48 { 1 } else { -1 };
        assert!(world.canPlaceBuilding(me, "city_center", corner(12 * step, 0), None));
        // Alcance 16 e fronteira 25% além, em 20.
        assert!(world.canPlaceBuilding(me, "city_center", corner(18 * step, 0), None), "além da cidade");
        assert!(!world.canPlaceBuilding(me, "city_center", corner(20 * step, 0), None), "canto fora");
        assert!(!world.canPlaceBuilding(me, "city_center", corner(28 * step, 0), None), "fora do império");
        assert!(!world.canPlaceBuilding(me, "city_center", corner(8 * step, 0), None), "perto demais");

        world.spawnCompletedBuilding(me, "city_center", corner(12 * step, 0), None).unwrap();
        world.recomputeTerritory();
        let city = world.cities.last().unwrap().clone();
        assert!(!world.isCapital(&city));
        assert_eq!((world.cityRadius(&capital), world.cityRadius(&city)), (16, 10));
        // Conquistada, a capital vira cidade comum; retomada, volta a ser capital.
        world.transferCity(capital.id, PlayerId(1));
        assert_eq!(world.cityRadius(&world.cities[0]), 10);
        world.transferCity(capital.id, me);
        assert_eq!(world.cityRadius(&world.cities[0]), 16);
    }

    #[test]
    fn citiesGetUniqueNamesAndHistoricalCapitals() {
        let found = |seed: u64, count: u32| {
            let map = MapGrid::generate(MapKind::Plains, 96, 96, seed);
            // Dois impérios gregos: disputam os mesmos nomes.
            let mut world = SimWorld::newMatch(map, GameData::loadDefault(), "grecia", "grecia");
            for i in 0..count {
                world.spawnCompletedBuilding(PlayerId((i % 2) as u8), "city_center", (i % 30 * 3, i / 30 * 3), None);
            }
            world.cities.iter().map(|c| c.name.clone()).collect::<Vec<_>>()
        };
        let names = found(1, 70);
        assert_eq!(names[0], "Atenas");
        assert_eq!(names.iter().collect::<BTreeSet<_>>().len(), names.len(), "{names:?}");
        assert_eq!(names, found(1, 70), "mesma semente, mesmos nomes");
        assert_ne!(names[2..6], found(2, 4)[2..], "sementes diferentes variam");

        let capitals = ["roma", "egito", "persia", "china"].map(|n| {
            SimWorld::newMatch(MapGrid::new(48, 48), GameData::loadDefault(), n, "grecia").cities[0].name.clone()
        });
        assert_eq!(capitals, ["Roma", "Mênfis", "Persépolis", "Chang'an"]);
    }

    /// Uma partida em campo aberto com `players` impérios, cujas IAs não agem.
    fn freeForAll(players: usize) -> SimWorld {
        let data = GameData::loadDefault();
        let nations: Vec<String> = data.nations.iter().take(players).map(|n| n.id.clone()).collect();
        let nations: Vec<&str> = nations.iter().map(String::as_str).collect();
        let sites = startSites(MapKind::Plains, 128, 128, 42, players);
        let map = MapGrid::generateFor(MapKind::Plains, 128, 128, 42, &sites);
        SimWorld::newMatchAmong(map, data, &nations, &sites, AiDifficulty::Passive)
    }

    #[test]
    fn everyEmpireStartsWithItsOwnCapitalAndTroops() {
        let world = freeForAll(4);
        for p in &world.players {
            let cities: Vec<&City> = world.cities.iter().filter(|c| c.owner == p.id).collect();
            assert!(cities.len() == 1 && world.isCapital(cities[0]), "{:?}", p.id);
            assert_eq!(p.aiDifficulty.is_none(), p.id == PlayerId(0));
            for kind in ["farm", LIBRARY] {
                assert_eq!(world.buildingCountOfKind(p.id, kind), 1, "{:?} {kind}", p.id);
            }
            assert!(world.units.iter().filter(|u| u.owner == p.id).count() >= 6, "{:?}", p.id);
        }
    }

    /// Quem perde a última cidade sai do mapa, e a partida só acaba quando sobra um.
    #[test]
    fn theLastEmpireStandingWins() {
        let mut world = freeForAll(4);
        let capital = |world: &SimWorld, owner: u8| world.cities.iter().find(|c| c.id.0 == u32::from(owner)).unwrap().id;
        let left = |world: &SimWorld, owner: u8| {
            world.units.iter().filter(|u| u.owner.0 == owner).count() + world.buildings.iter().filter(|b| b.owner.0 == owner).count()
        };
        // Longe da cidade, uma torre não troca de mãos com ela.
        world.spawnCompletedBuilding(PlayerId(2), "tower", (64, 64), None).unwrap();
        world.transferCity(capital(&world, 2), PlayerId(1));
        assert_eq!((world.winner, left(&world, 2)), (None, 0));
        assert_eq!(world.player(PlayerId(2)).unwrap().defeatedBy, Some(PlayerId(1)));

        // O jogador cai, e os outros seguem em guerra.
        world.transferCity(capital(&world, 0), PlayerId(3));
        assert_eq!((world.winner, left(&world, 0)), (None, 0));
        world.step(&[]);
        let mut loaded = crate::save::deserializeWorld(&crate::save::serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        assert_eq!(loaded.player(PlayerId(0)).unwrap().defeatedBy, Some(PlayerId(3)));
        for w in [&mut world, &mut loaded] {
            w.transferCity(capital(w, 1), PlayerId(3));
            assert_eq!(w.winner, None, "o império 1 ainda tem a cidade que tomou");
            w.transferCity(capital(w, 2), PlayerId(3));
            assert_eq!(w.winner, Some(PlayerId(3)));
            w.step(&[]);
        }
        assert_eq!(world.checksum(), loaded.checksum());
    }

    /// Um terceiro exército que chega depois não rouba nem zera a conquista em andamento.
    #[test]
    fn theFirstBesiegerKeepsTheCapture() {
        let mut world = freeForAll(3);
        world.units.retain(|u| u.owner != PlayerId(1));
        let city = world.cities.iter().find(|c| c.owner == PlayerId(1)).unwrap().clone();
        world.buildings.iter_mut().find(|b| b.id == city.buildingId).unwrap().hp = 0;
        let at = Vec2Fx::tileCenter(city.centerTile.0 + 2, city.centerTile.1);
        let late = world.units.iter().position(|u| u.owner == PlayerId(0) && u.class == UnitClass::Infantry).unwrap();
        let first = world.units.iter().position(|u| u.owner == PlayerId(2) && u.class == UnitClass::Infantry).unwrap();
        assert!(late < first);
        world.units[first].pos = at;
        world.stepCombatAndCapture();
        assert_eq!(world.city(city.id).unwrap().capturingPlayer, Some(PlayerId(2)));
        world.units[late].pos = at;
        world.stepCombatAndCapture();
        let city = world.city(city.id).unwrap();
        assert_eq!((city.capturingPlayer, city.captureProgress), (Some(PlayerId(2)), 10));
    }

    /// `ROE_BENCH=1 cargo test --release -p roeSim crowdedMatches -- --nocapture` mede as partidas mais cheias.
    #[test]
    fn crowdedMatches() {
        if std::env::var_os("ROE_BENCH").is_none() {
            return;
        }
        let data = GameData::loadDefault();
        for size in crate::mapgen::MapSize::ALL {
            for players in [2, size.maxOpponents() + 1] {
                let nations: Vec<&str> = data.nations.iter().take(players).map(|n| n.id.as_str()).collect();
                let n = size.tiles();
                let sites = startSites(MapKind::Plains, n, n, 7, players);
                let map = MapGrid::generateFor(MapKind::Plains, n, n, 7, &sites);
                let mut world = SimWorld::newMatchAmong(map, data.clone(), &nations, &sites, AiDifficulty::Hard);
                world.players[0].aiDifficulty = Some(AiDifficulty::Hard);
                println!("{size:?}, {players} impérios");
                for _ in 0..8 {
                    let mut worst = 0;
                    let start = std::time::Instant::now();
                    for _ in 0..6000 {
                        let tick = std::time::Instant::now();
                        world.step(&[]);
                        worst = worst.max(tick.elapsed().as_micros());
                    }
                    let alive = world.players.iter().filter(|p| world.cityCount(p.id) > 0).count();
                    println!(
                        "  {:>3} min: {:>5} us por tick, pior {:>6} us, {alive} vivos, {} cidades, {} unidades, {} construções, save {} KB",
                        world.tick / 1200, start.elapsed().as_micros() / 6000, worst, world.cities.len(), world.units.len(),
                        world.buildings.len(), crate::save::serializeWorld(&world).unwrap().len() / 1024,
                    );
                    if world.winner.is_some() {
                        println!("  venceu {:?}", world.winner);
                        break;
                    }
                }
            }
        }
    }
}
