//! Construções principais: Palácio Imperial, Fórum, Grande Biblioteca, Templo Supremo e Academia. Cada
//! império só tem uma ativa de cada. Quando a cidade de uma é conquistada, ela muda de mãos desativada, e
//! o novo dono só pode reativá-la se não tiver outra igual.
//!
//! O Fórum, a Grande Biblioteca, o Templo Supremo e a Academia ocupam o lugar da construção comum da cidade.

use crate::command::{BuildingId, PlayerId};
use crate::data::ResourceBundle;
use crate::world::{Building, SimWorld, UnitOrder};

/// Desconto para reativar uma construção principal em vez de erguer outra, em %.
const REACTIVATION_DISCOUNT_PCT: i32 = 50;

impl SimWorld {
    pub(crate) fn isPrincipal(&self, b: &Building) -> bool {
        self.data.building(&b.kind).is_some_and(|d| d.isPrincipal)
    }

    pub fn reactivationCost(&self, building: BuildingId) -> Option<ResourceBundle> {
        let b = self.building(building).filter(|b| b.disabled)?;
        Some(self.data.building(&b.kind)?.cost.discounted(REACTIVATION_DISCOUNT_PCT))
    }

    pub fn canReactivate(&self, owner: PlayerId, building: BuildingId) -> bool {
        let Some(b) = self.building(building).filter(|b| b.owner == owner && b.isComplete() && b.demolition.is_none())
        else {
            return false;
        };
        let (Some(player), Some(def)) = (self.player(owner), self.data.building(&b.kind)) else { return false };
        player.age >= def.minAge
            && self.buildingCountOfKind(owner, &b.kind) == 0
            && self.reactivationCost(building).is_some_and(|cost| player.resources.canAfford(&cost))
    }

    pub(crate) fn reactivate(&mut self, owner: PlayerId, building: BuildingId) {
        let Some(cost) = self.reactivationCost(building).filter(|_| self.canReactivate(owner, building)) else { return };
        if let Some(p) = self.playerMut(owner) {
            p.resources.subtract(&cost);
        }
        if let Ok(i) = self.buildings.binary_search_by_key(&building, |b| b.id) {
            self.buildings[i].disabled = false;
        }
        self.replaceCommon(building);
        self.recomputeTerritory();
    }

    /// Tira da cidade a construção comum cujo lugar a principal `new` ocupa. Quem trabalhava nela, as filas e as
    /// carruagens passam para a principal.
    pub(crate) fn replaceCommon(&mut self, new: BuildingId) {
        let Some(principal) = self.building(new).filter(|b| b.isActive()).cloned() else { return };
        let old = self.replacedBy(&principal);
        if old.is_empty() {
            return;
        }
        let resource = self.data.building(&principal.kind).and_then(|d| d.producesResource);
        for &id in &old {
            let Some(common) = self.building(id).cloned() else { continue };
            if let Ok(i) = self.buildings.binary_search_by_key(&new, |b| b.id) {
                let b = &mut self.buildings[i];
                b.trainQueue.extend(common.trainQueue);
                b.researchQueue.extend(common.researchQueue);
                b.rallyPoint = b.rallyPoint.or(common.rallyPoint);
            }
            for i in 0..self.units.len() {
                if let Some(route) = &mut self.units[i].route {
                    route.moveMarket(id, new);
                }
                if !matches!(self.units[i].order, UnitOrder::Gather { building: Some(b), .. } if b == id) {
                    continue;
                }
                let hasSlot = self.buildingAssignedWorkers(new) < principal.workerSlots;
                self.units[i].returningToDropoff = false;
                self.units[i].workCycle = 0;
                self.units[i].order = match resource.filter(|_| hasSlot) {
                    Some(resource) => {
                        let tile = self.workTileFor(&principal, &self.claimedHarvestTiles(principal.owner));
                        UnitOrder::Gather { resource, tile, building: Some(new) }
                    }
                    None => UnitOrder::Idle,
                };
            }
        }
        self.removeBuildings(&old);
    }

    /// Anota em cada jogador as principais ativas dele e, se mudaram, refaz a vida e o ataque das unidades.
    pub(crate) fn refreshPrincipals(&mut self) {
        for i in 0..self.players.len() {
            let owner = self.players[i].id;
            let mut active: Vec<String> = self
                .buildings
                .iter()
                .filter(|b| b.owner == owner && b.isActive() && self.isPrincipal(b))
                .map(|b| b.kind.clone())
                .collect();
            active.sort();
            active.dedup();
            if self.players[i].principals != active {
                self.players[i].principals = active;
                self.reapplyPlayerUpgrades(owner);
            }
        }
    }

    /// Quanto uma construção sofre a menos de dano, em %, pelo Templo Supremo da cidade dela.
    pub(crate) fn protectionPct(&self, b: &Building) -> i32 {
        let cityOf = |x: &Building| self.nearestCity(b.owner, x.centerTile()).map(|c| c.id);
        self.buildings
            .iter()
            .filter(|t| t.owner == b.owner && t.isActive())
            .filter_map(|t| {
                let pct = self.data.building(&t.kind)?.protectionPct;
                (pct > 0 && cityOf(t) == cityOf(b)).then_some(pct)
            })
            .max()
            .unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use crate::ai::AiDifficulty;
    use crate::city::Placement;
    use crate::command::{BuildingId, CityId, Command, PlayerId, UnitId};
    use crate::data::{GameData, LIBRARY, ResourceBundle, ResourceKind};
    use crate::map::MapGrid;
    use crate::math::Vec2Fx;
    use crate::save::{deserializeWorld, serializeWorld};
    use crate::world::{SimWorld, UnitOrder, WorkAnim};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);
    const PLENTY: ResourceBundle = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };

    fn richMatch() -> SimWorld {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        for p in &mut world.players {
            p.age = 2;
            p.resources = PLENTY;
        }
        world
    }

    /// Ergue `kind` pronta, deslocada do centro da cidade.
    fn raise(world: &mut SimWorld, owner: PlayerId, city: CityId, kind: &str, (dx, dy): (i32, i32)) -> BuildingId {
        let (x, y) = world.city(city).unwrap().centerTile;
        let tile = ((x as i32 + dx) as u32, (y as i32 + dy) as u32);
        let id = world.spawnCompletedBuilding(owner, kind, tile, None).unwrap();
        world.recomputeTerritory();
        id
    }

    fn secondCity(world: &mut SimWorld) -> CityId {
        let (x, y) = world.cities[0].centerTile;
        let center = world.spawnCompletedBuilding(ME, "city_center", (x + 18, y), None).unwrap();
        world.recomputeTerritory();
        world.building(center).unwrap().cityId.unwrap()
    }

    #[test]
    fn oneOfEachPerEmpireAndConquestDisablesIt() {
        let mut world = richMatch();
        let mine = world.cities[0].id;
        let theirs = world.cities[1].id;
        let second = secondCity(&mut world);
        for kind in ["forum", "grand_library", "supreme_temple", "academy"] {
            let mut world = world.clone();
            let (x, y) = world.city(mine).unwrap().centerTile;
            world.players[0].age = world.data.building(kind).unwrap().minAge - 1;
            assert!(!world.canPlaceBuilding(ME, kind, (x + 5, y + 4), None), "{kind}: era");
            world.players[0].age = 2;
            assert!(world.canPlaceBuilding(ME, kind, (x + 5, y + 4), None), "{kind}");
            let own = raise(&mut world, ME, second, kind, (4, 4));
            assert!(!world.canPlaceBuilding(ME, kind, (x + 5, y + 4), None), "{kind}: uma por império");
            assert_eq!(world.player(ME).unwrap().principals, [kind]);

            // A que está numa cidade conquistada muda de mãos desativada e não toma o lugar da minha.
            let taken = raise(&mut world, FOE, theirs, kind, (-9, 4));
            assert_eq!(world.player(FOE).unwrap().principals, [kind]);
            world.transferCity(second, FOE);
            assert!(world.building(own).unwrap().disabled && world.building(own).unwrap().owner == FOE);
            assert!(!world.building(taken).unwrap().disabled, "{kind}: a do conquistador segue ativa");
            assert!(world.player(ME).unwrap().principals.is_empty());
            assert!(!world.canReactivate(FOE, own), "{kind}: já tem uma");

            // Sem outra, reativa pela metade do custo. O antigo dono já pode erguer uma nova.
            assert!(world.canPlaceBuilding(ME, kind, (x + 5, y + 4), None));
            world.removeBuildings(&[taken]);
            assert!(world.player(FOE).unwrap().principals.is_empty());
            let before = world.player(FOE).unwrap().resources.wood;
            let order = |owner| Command::Reactivate { owner, building: own };
            world.step(&[order(ME)]);
            assert!(world.building(own).unwrap().disabled, "{kind}: só o dono");
            let sum = world.checksum();
            let mut world = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
            assert_eq!(world.checksum(), sum);
            world.step(&[order(FOE), order(FOE)]);
            assert!(!world.building(own).unwrap().disabled);
            assert_eq!(world.player(FOE).unwrap().resources.wood, before - world.data.building(kind).unwrap().cost.wood / 2);
            let loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
            assert_eq!(loaded.player(FOE).unwrap().principals, [kind], "refeito ao carregar");
        }
    }

    #[test]
    fn principalsTakeThePlaceOfTheCommonBuilding() {
        for (kind, common) in [("forum", "market"), ("grand_library", "archive"), ("supreme_temple", "temple"), ("academy", "library")] {
            let mut world = richMatch();
            world.units.retain(|u| u.owner != ME);
            world.buildings.retain(|b| b.owner != ME || b.kind != common);
            let city = world.cities[0].id;
            let second = secondCity(&mut world);
            let old = raise(&mut world, ME, city, common, (-6, 4));
            let other = raise(&mut world, ME, second, common, (4, 4));
            let (x, y) = world.city(city).unwrap().centerTile;
            let (place, spot) = ((x + 5, y + 4), (x - 6, y - 6));

            let slots = world.building(old).unwrap().workerSlots;
            let staff: Vec<UnitId> =
                (0..slots).map(|i| world.spawnUnitInternal(ME, "citizen", Vec2Fx::tileCenter(x - 6 + i, y + 8))).collect();
            let tile = world.building(old).unwrap().centerTile();
            world.step(&[Command::GatherAt { owner: ME, units: staff.clone(), tile }]);
            let research = ["archive", "temple"].contains(&common).then(|| {
                let tech = world.data.techs.iter().find(|t| world.canResearchTech(ME, old, &t.id)).unwrap().id.clone();
                world.step(&[Command::ResearchTech { owner: ME, building: old, techId: tech.clone() }]);
                assert_eq!(world.building(old).unwrap().researchQueue.len(), 1);
                tech
            });

            let builder = world.spawnUnitInternal(ME, "citizen", Vec2Fx::tileCenter(x + 4, y + 8));
            world.step(&[Command::ConstructBuilding { owner: ME, builders: vec![builder], kind: kind.into(), tile: place, wonderId: None }]);
            let new = world.buildings.iter().find(|b| b.owner == ME && b.kind == kind).expect("em obras").id;
            assert!(world.building(old).is_some(), "{kind}: a comum funciona durante a obra");
            assert_eq!(world.placementAt(ME, common, spot, None), Placement::Repeated { by: Some(new) }, "{kind}: em obras");
            assert_eq!(world.empireQuota(ME, common), Some((2, false)));
            let required = world.building(new).unwrap().buildRequired;
            world.buildings.iter_mut().find(|b| b.id == new).unwrap().buildProgress = required - 1;
            for _ in 0..200 {
                world.step(&[]);
                if world.building(new).unwrap().isComplete() {
                    break;
                }
            }

            assert!(world.building(old).is_none() && world.building(other).is_some(), "{kind}: só a da cidade sai");
            for &u in &staff {
                assert!(matches!(world.unit(u).unwrap().order, UnitOrder::Gather { building: Some(b), .. } if b == new), "{kind}");
            }
            if let Some(tech) = research {
                assert!(world.building(new).unwrap().researchQueue.iter().any(|r| r.id == tech), "{kind}: a pesquisa continua");
            }
            assert_eq!(world.placementAt(ME, common, spot, None), Placement::Repeated { by: Some(new) }, "{kind}: pronta");
            assert_eq!(world.empireQuota(ME, common), Some((1, false)));
            world.removeBuildings(&[new]);
            assert!(world.canPlaceBuilding(ME, common, spot, None), "{kind}: sem ela, a comum volta a caber");
        }
    }

    #[test]
    fn reactivatedPrincipalsAlsoTakeThePlace() {
        let mut world = richMatch();
        let city = world.cities[0].id;
        let forum = raise(&mut world, ME, city, "forum", (5, 4));
        world.buildings.iter_mut().find(|b| b.id == forum).unwrap().disabled = true;
        let (x, y) = world.cities[0].centerTile;
        assert!(world.canPlaceBuilding(ME, "market", (x - 6, y + 4), None), "desativado, não ocupa o lugar");
        let market = raise(&mut world, ME, city, "market", (-6, 4));
        world.step(&[Command::TrainUnit { owner: ME, building: market, unitKind: "trade_wagon".into() }]);
        let queued = world.building(market).unwrap().trainQueue.len();
        world.step(&[Command::Reactivate { owner: ME, building: forum }]);
        assert!(world.building(market).is_none());
        assert_eq!(world.building(forum).unwrap().trainQueue.len(), queued);
    }

    #[test]
    fn forumAndAcademyEmployCitizensAndRaiseProduction() {
        for (kind, common, resource, slots, pct, cap) in [
            ("forum", "market", ResourceKind::Wealth, 6, 15, 150),
            ("academy", "library", ResourceKind::Knowledge, 7, 25, 180),
        ] {
            let mut world = richMatch();
            let city = world.cities[0].id;
            world.units.retain(|u| u.owner != ME);
            let rate = |w: &SimWorld, k| w.production(ME, k, &w.productionSources(ME)).unwrap();
            let (before, food) = (rate(&world, resource), rate(&world, ResourceKind::Food));
            let id = raise(&mut world, ME, city, kind, (5, 4));
            let after = rate(&world, resource);
            assert_eq!((after.bonusPct - before.bonusPct, after.cap - before.cap), (pct, cap), "{kind}");
            assert_eq!(after.principals.len(), 1);
            let others = rate(&world, ResourceKind::Food).bonusPct - food.bonusPct;
            assert_eq!(others, if kind == "forum" { 15 } else { 0 });

            // O ponto automático do tipo comum também preenche a principal.
            let center = world.city(city).unwrap().buildingId;
            let tile = world.building(id).unwrap().centerTile();
            let auto = |k: &str| Command::SetAutoRally { owner: ME, building: center, kind: Some(k.into()) };
            world.step(&[auto(kind)]);
            assert!(world.building(center).unwrap().autoRally.is_none());
            world.step(&[auto(common)]);
            assert_eq!(world.autoRallyTarget(world.building(center).unwrap()).unwrap().id, id);

            let staff: Vec<UnitId> = (0..=slots)
                .map(|i| world.spawnUnitInternal(ME, "citizen", Vec2Fx::tileCenter(tile.0 - 3 + i % 4, tile.1 + 4 + i / 4)))
                .collect();
            world.step(&[Command::GatherAt { owner: ME, units: staff.clone(), tile }]);
            for _ in 0..600 {
                world.step(&[]);
            }
            assert_eq!(world.buildingAssignedWorkers(id), slots, "{kind}: vagas");
            assert_eq!(rate(&world, resource).sources[0].workers, slots, "{kind}: todos produzindo");
            let b = world.building(id).unwrap();
            for u in staff[..slots as usize].iter().map(|&u| world.unit(u).unwrap()) {
                assert!(b.occupiesTile(u.pos.x.to_num(), u.pos.y.to_num()), "{kind}: trabalha dentro");
                if kind == "academy" {
                    assert!(matches!(u.workAnim, WorkAnim::Teaching | WorkAnim::Learning));
                }
            }

            // Conquistada, ninguém fica trabalhando nela, e ela não emprega nem rende.
            world.transferCity(city, FOE);
            assert!(staff.iter().all(|&u| world.unit(u).unwrap().order == UnitOrder::Idle));
            let theirs = world.spawnUnitInternal(FOE, "citizen", Vec2Fx::tileCenter(tile.0, tile.1 + 4));
            world.step(&[Command::GatherAt { owner: FOE, units: vec![theirs], tile }]);
            assert!(world.producers(FOE, resource).iter().all(|p| p.building != id));
            assert!(!matches!(world.unit(theirs).unwrap().order, UnitOrder::Gather { building: Some(b), .. } if b == id));
        }
    }

    #[test]
    fn grandLibraryDoesEveryResearch() {
        let mut world = richMatch();
        let city = world.cities[0].id;
        world.players[0].age = 3;
        world.players[0].resources = ResourceBundle { food: 90000, wood: 90000, metal: 90000, wealth: 90000, knowledge: 90000 };
        world.buildings.retain(|b| b.owner != ME || b.kind != LIBRARY);
        let id = raise(&mut world, ME, city, "grand_library", (5, 4));
        let techs = world.data.techs.clone();
        for t in &techs {
            let mut ready = world.clone();
            ready.players[0].researchedTechs.extend(t.requires.clone());
            assert!(ready.canResearchTech(ME, id, &t.id), "{}", t.id);
        }
        // Conduz também as eras; desativada, não pesquisa nada.
        world.players[0].age = 0;
        for tech in ["mil_1", "civ_1"] {
            world.players[0].researchedTechs.insert(tech.into());
        }
        assert!(world.canAdvanceAge(ME, id));
        world.transferCity(city, FOE);
        assert!(techs.iter().all(|t| !world.canResearchTech(FOE, id, &t.id)));
    }

    #[test]
    fn supremeTempleStrengthensTheEmpireAndShieldsItsCity() {
        let mut world = richMatch();
        let city = world.cities[0].id;
        let second = secondCity(&mut world);
        world.units.clear();
        let at = Vec2Fx::tileCenter(60, 100);
        let (soldier, citizen) = (world.spawnUnitInternal(ME, "infantry", at), world.spawnUnitInternal(ME, "citizen", at));
        let stats = |w: &SimWorld, id| w.unit(id).map(|u| (u.maxHp, u.attack)).unwrap();
        let ranges = |w: &SimWorld| [city, second].map(|c| w.cityRange(w.city(c).unwrap()));
        let (hp, attack) = stats(&world, soldier);
        let (civil, _) = stats(&world, citizen);
        let [home, away] = ranges(&world);
        let attrition = world.players[0].enemyAttritionBonusPct(&world.data);

        let temple = raise(&mut world, ME, city, "supreme_temple", (5, 4));
        assert!(stats(&world, soldier).0 > hp && stats(&world, soldier).1 > attack && stats(&world, citizen).0 > civil);
        assert_eq!(ranges(&world), [home + 7, away + 2]);
        assert_eq!(world.players[0].enemyAttritionBonusPct(&world.data), attrition + 50);
        let protection = |w: &SimWorld, c| w.protectionPct(w.building(w.city(c).unwrap().buildingId).unwrap());
        assert_eq!((protection(&world, city), protection(&world, second)), (40, 0));
        assert!(world.canResearchTech(ME, temple, "faith_1"));

        world.removeBuildings(&[temple]);
        assert_eq!((stats(&world, soldier), stats(&world, citizen).0), ((hp, attack), civil));
        assert_eq!((ranges(&world), protection(&world, city)), ([home, away], 0));
    }

    #[test]
    fn aiRaisesAndReactivatesPrincipals() {
        let mut world = SimWorld::newMatchWithAi(
            MapGrid::generate(crate::mapgen::MapKind::Plains, 96, 96, 42), GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard,
        );
        world.players[1].age = 2;
        let mut built = std::collections::BTreeSet::new();
        for i in 0..24_000 {
            if i % 200 == 0 {
                world.players[1].resources = PLENTY;
            }
            // A capital do outro lado não cai, para a partida não acabar antes da hora.
            let center = world.cities[0].buildingId;
            let b = world.buildings.iter_mut().find(|b| b.id == center).unwrap();
            b.hp = b.maxHp;
            world.step(&[]);
            built.extend(world.players[1].principals.iter().cloned());
            if built.len() == 5 {
                break;
            }
        }
        assert_eq!(built.len(), 5, "{built:?}");
        let id = world.buildings.iter().find(|b| b.owner == FOE && b.kind == "forum").unwrap().id;
        world.buildings.iter_mut().find(|b| b.id == id).unwrap().disabled = true;
        world.recomputeTerritory();
        for _ in 0..60 {
            world.players[1].resources = PLENTY;
            world.step(&[]);
        }
        assert!(!world.building(id).unwrap().disabled);
    }
}
