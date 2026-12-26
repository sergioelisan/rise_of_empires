//! Palácio Imperial: faz da sua cidade a capital do império e coroa o Imperador, que ninguém treina.
//! Enquanto o Palácio estiver ativo, o império nunca fica sem um: morto o Imperador, outro líder
//! histórico da civilização assume depois da sucessão.

use std::hash::{Hash, Hasher};

use crate::command::PlayerId;
use crate::territory::City;
use crate::world::{Building, Fnv1a, SimWorld, TrainOrder};

impl SimWorld {
    pub(crate) fn isPalace(&self, b: &Building) -> bool {
        self.data.building(&b.kind).is_some_and(|d| d.isPalace)
    }

    /// Cidade do Palácio pronto do império.
    fn palaceCity(&self, owner: PlayerId) -> Option<&City> {
        let palace = self.buildings.iter().find(|b| b.owner == owner && b.isActive() && self.isPalace(b))?;
        self.nearestCity(owner, palace.centerTile())
    }

    /// Se é a cidade inicial do dono. `newMatch` funda as capitais em ordem, então a cidade N é a do
    /// jogador N; para quem a conquista, ela é uma cidade comum.
    pub(crate) fn isFoundingCity(city: &City) -> bool {
        city.id.0 == u32::from(city.owner.0)
    }

    /// A capital é a cidade do Palácio Imperial. Sem Palácio, a cidade inicial.
    pub fn isCapital(&self, city: &City) -> bool {
        self.palaceCity(city.owner).map_or_else(|| Self::isFoundingCity(city), |seat| seat.id == city.id)
    }

    /// Põe em marcha a sucessão nos palácios de quem está sem Imperador. A fila de treino cuida do resto:
    /// o tempo, a demolição que a interrompe, a saída livre e o ponto de encontro.
    pub(crate) fn stepSuccession(&mut self) {
        for i in 0..self.buildings.len() {
            let b = &self.buildings[i];
            if !b.isActive() || !b.trainQueue.is_empty() || !self.isPalace(b) {
                continue;
            }
            let Some(def) = self.data.units.iter().find(|u| u.automatic && u.trainedAt == b.kind) else { continue };
            if self.unitCountOfKind(b.owner, &def.id) > 0 {
                continue;
            }
            let order =
                TrainOrder { unitKind: def.id.clone(), remainingTicks: def.trainTicks, totalTicks: def.trainTicks };
            self.buildings[i].trainQueue.push(order);
        }
    }

    /// Nome do líder que assume agora, sorteado entre os que ainda não reinaram na partida. Se todos já
    /// reinaram, a lista recomeça. O sorteio é igual em todas as máquinas.
    pub(crate) fn crownRuler(&mut self, owner: PlayerId) -> Option<String> {
        let player = self.player(owner)?;
        let leaders = &self.data.leaders.iter().find(|l| l.nation == player.nationId)?.leaders;
        let mut free: Vec<&String> = leaders
            .iter()
            .map(|l| &l.name)
            .filter(|name| !self.players.iter().any(|p| p.rulers.contains(name)))
            .collect();
        if free.is_empty() {
            free = leaders.iter().map(|l| &l.name).filter(|name| player.rulers.last() != Some(name)).collect();
        }
        if free.is_empty() {
            return None;
        }
        let mut hasher = Fnv1a::default();
        (self.map.seed, self.tick, owner, player.rulers.len()).hash(&mut hasher);
        let name = free[(hasher.finish() % free.len() as u64) as usize].clone();
        self.playerMut(owner)?.rulers.push(name.clone());
        Some(name)
    }
}

#[cfg(test)]
mod tests {
    use crate::command::{Command, PlayerId, UnitId};
    use crate::data::{GameData, ResourceBundle};
    use crate::map::MapGrid;
    use crate::math::Vec2Fx;
    use crate::save::{deserializeWorld, serializeWorld};
    use crate::world::{SimWorld, Unit};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);
    /// Tempo da sucessão, com folga.
    const SUCCESSION: u32 = 610;

    fn richMatch(nation: &str) -> SimWorld {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), nation, "grecia");
        let me = world.playerMut(ME).unwrap();
        me.age = 1;
        me.resources = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        world
    }

    fn wait(world: &mut SimWorld, ticks: u32) {
        for _ in 0..ticks {
            world.step(&[]);
        }
    }

    fn emperors(world: &SimWorld, owner: PlayerId) -> Vec<&Unit> {
        world.units.iter().filter(|u| u.owner == owner && u.kind == "emperor").collect()
    }

    #[test]
    fn palaceCrownsAndReplacesTheEmperor() {
        let mut world = richMatch("egito");
        let (x, y) = world.cities[0].centerTile;
        world.playerMut(ME).unwrap().age = 0;
        assert!(!world.canPlaceBuilding(ME, "palace", (x + 5, y + 4), None), "só na Era Clássica");
        world.playerMut(ME).unwrap().age = 1;
        assert!(world.canPlaceBuilding(ME, "palace", (x + 5, y + 4), None));
        let palace = world.spawnCompletedBuilding(ME, "palace", (x + 5, y + 4), None).unwrap();
        assert!(!world.canPlaceBuilding(ME, "palace", (x - 9, y + 4), None), "um por império");

        let before = world.player(ME).unwrap().resources;
        world.step(&[]);
        assert_eq!(world.building(palace).unwrap().trainQueue.len(), 1);
        // Não se treina nem se cancela.
        world.step(&[
            Command::TrainUnit { owner: ME, building: palace, unitKind: "emperor".into() },
            Command::CancelTraining { owner: ME, building: palace, index: 0, unitKind: "emperor".into() },
        ]);
        assert_eq!(world.building(palace).unwrap().trainQueue.len(), 1);
        wait(&mut world, SUCCESSION);

        let leaders = world.data.leaders.iter().find(|l| l.nation == "egito").unwrap().leaders.len();
        let mut reigned = std::collections::BTreeSet::new();
        for reign in 0..leaders {
            let [emperor] = emperors(&world, ME)[..] else { panic!("um Imperador por vez") };
            assert!(reigned.insert(emperor.name.clone().unwrap()), "nome repetido no reinado {reign}");
            let id = emperor.id;
            wait(&mut world, 3);
            world.step(&[Command::Disband { owner: ME, units: vec![id] }]);
            wait(&mut world, SUCCESSION);
        }
        assert_eq!(emperors(&world, ME).len(), 1, "a lista recomeça");
        assert_eq!(world.player(ME).unwrap().resources.metal, before.metal, "ninguém paga pelo Imperador");

        // O reinado passa pelo save, e sem Palácio ninguém assume.
        let world = &mut deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        assert!(emperors(world, ME)[0].name.is_some());
        world.removeBuildings(&[palace]);
        world.units.retain(|u| u.kind != "emperor");
        wait(world, SUCCESSION);
        assert!(emperors(world, ME).is_empty());
    }

    #[test]
    fn palaceMakesItsCityTheCapital() {
        let mut world = richMatch("roma");
        let (x, y) = world.cities[0].centerTile;
        let second = world.spawnCompletedBuilding(ME, "city_center", (x + 18, y), None).unwrap();
        world.recomputeTerritory();
        let city = |w: &SimWorld, i: usize| w.cities.iter().find(|c| c.id.0 == i as u32).unwrap().clone();
        let capitals = |w: &SimWorld| [0, 2].map(|i| w.isCapital(&city(w, i)));
        let ranges = |w: &SimWorld| [0, 2].map(|i| w.cityRange(&city(w, i)));
        assert_eq!(capitals(&world), [true, false]);
        let [home, small] = ranges(&world);
        assert!(home > small);

        let (sx, sy) = world.building(second).unwrap().tile;
        let palace = world.spawnCompletedBuilding(ME, "palace", (sx + 4, sy + 4), None).unwrap();
        assert_eq!(capitals(&world), [false, true]);
        assert_eq!(ranges(&world), [home, home], "a cidade inicial não encolhe");
        // Sem o Palácio, a capital volta à cidade inicial.
        let mut ruined = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
        ruined.removeBuildings(&[palace]);
        assert_eq!(capitals(&ruined), [true, false]);

        // Conquistada a cidade, o Palácio fica desativado e o Imperador vivo continua a lutar.
        wait(&mut world, SUCCESSION);
        world.transferCity(city(&world, 2).id, FOE);
        let lost = world.building(palace).unwrap();
        assert!(lost.owner == FOE && lost.disabled);
        assert_eq!(world.buildingCountOfKind(FOE, "palace"), 0);
        assert!(world.isCapital(&city(&world, 0)) && !world.isCapital(&city(&world, 2)));
        assert_eq!(emperors(&world, ME).len(), 1);
        assert_eq!(world.winner, None);
        // Desativado, não coroa ninguém para o conquistador.
        wait(&mut world, SUCCESSION);
        assert!(emperors(&world, FOE).is_empty());
    }

    #[test]
    fn emperorCommandsMoreAndProtectsBetterThanAGeneral() {
        let mut world = richMatch("persia");
        world.playerMut(ME).unwrap().age = 0;
        world.units.clear();
        let (x, y) = world.cities[0].centerTile;
        let spawn = |w: &mut SimWorld, kind: &str, dx: u32| w.spawnUnitInternal(ME, kind, Vec2Fx::tileCenter(x + dx, y + 5));
        let emperor = spawn(&mut world, "emperor", 0);
        let general = spawn(&mut world, "general", 1);
        let soldier = spawn(&mut world, "infantry", 2);
        let stats = |w: &SimWorld, id: UnitId| w.unit(id).map(|u| (u.maxHp, u.armor)).unwrap();
        let (hp, armor) = stats(&world, soldier);
        let assign = |units: Vec<UnitId>| Command::AssignCommand { owner: ME, units };

        world.step(&[assign(vec![general, soldier])]);
        assert_eq!(stats(&world, soldier), (hp * 110 / 100, armor));
        assert!(stats(&world, emperor).0 > stats(&world, general).0 * 3 / 2);
        // Com os dois na seleção, a tropa segue o Imperador, mesmo com o General mais perto.
        world.step(&[assign(vec![general, emperor, soldier])]);
        assert_eq!(world.unit(soldier).unwrap().commander, Some(emperor));
        assert_eq!(stats(&world, soldier), (hp * 120 / 100, armor + 2));
        let player = world.player(ME).unwrap();
        let attrition = |officer| player.attritionReductionPct(&world.data, officer);
        assert!(attrition(Some("emperor")) > attrition(Some("general")) && attrition(Some("general")) > attrition(None));

        world.units.retain(|u| u.id != emperor);
        world.step(&[]);
        assert_eq!(stats(&world, soldier), (hp, armor), "morto o Imperador, acabam os bônus");
    }
}
