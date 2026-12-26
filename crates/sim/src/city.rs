//! Tamanho das cidades: o Centro Urbano cresce com a variedade de construções da cidade, e com ele a
//! vida dele e quantas fazendas, madeireiras e minas ela sustenta. Os tamanhos estão em `buildings.ron`.
//!
//! Toda construção é da cidade mais próxima do mesmo dono, mesmo fora do alcance dela: é na conta dessa
//! cidade que entram as minas e madeireiras distantes. O terreno ocupado pelo centro nunca muda.

use std::collections::BTreeSet;

use crate::command::{CityId, PlayerId};
use crate::data::CitySize;
use crate::sites::TRADING_POST;
use crate::territory::City;
use crate::world::{Building, SimWorld};

/// Construções de um tipo limitado numa cidade, prontas ou em obras, e quantas ela sustenta.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CityQuota {
    pub owned: u32,
    pub limit: u32,
}

impl CityQuota {
    pub fn hasRoom(self) -> bool {
        self.owned < self.limit
    }
}

impl SimWorld {
    /// Os tamanhos de cidade, do menor ao maior.
    fn citySizes(&self) -> &[CitySize] {
        self.data.buildings.iter().find(|b| b.isCityCenter).map_or(&[], |b| &b.citySizes)
    }

    fn belongsTo(&self, b: &Building, owner: PlayerId, city: Option<CityId>) -> bool {
        b.owner == owner && !b.disabled && self.nearestCity(owner, b.centerTile()).map(|c| c.id) == city
    }

    /// Tipos diferentes de construção pronta na cidade, sem contar o próprio Centro Urbano.
    pub fn cityKinds(&self, city: &City) -> u32 {
        let kinds: BTreeSet<&str> = self
            .buildings
            .iter()
            .filter(|b| b.cityId.is_none() && b.kind != TRADING_POST && b.isActive() && self.belongsTo(b, city.owner, Some(city.id)))
            .map(|b| b.kind.as_str())
            .collect();
        kinds.len() as u32
    }

    /// Quanto a cidade tem e sustenta de um tipo de construção, se ele depender do tamanho dela.
    pub fn cityQuota(&self, city: &City, kind: &str) -> Option<CityQuota> {
        self.quotaOf(city.owner, Some(city), kind)
    }

    /// O mesmo para a cidade a que uma construção de `owner` centrada em `center` pertenceria.
    pub fn quotaAt(&self, owner: PlayerId, kind: &str, center: (u32, u32)) -> Option<(Option<CityId>, CityQuota)> {
        let city = self.nearestCity(owner, center);
        Some((city.map(|c| c.id), self.quotaOf(owner, city, kind)?))
    }

    fn quotaOf(&self, owner: PlayerId, city: Option<&City>, kind: &str) -> Option<CityQuota> {
        let limit = *self.citySizes().get(city.map_or(0, |c| c.size))?.limits.get(kind)?;
        let id = city.map(|c| c.id);
        let owned = self.buildings.iter().filter(|b| b.kind == kind && self.belongsTo(b, owner, id)).count();
        Some(CityQuota { owned: owned as u32, limit })
    }

    /// Soma do que as cidades do império sustentam, e se alguma ainda tem lugar.
    pub fn empireQuota(&self, owner: PlayerId, kind: &str) -> Option<(u32, bool)> {
        let quotas: Vec<CityQuota> =
            self.cities.iter().filter(|c| c.owner == owner).filter_map(|c| self.cityQuota(c, kind)).collect();
        (!quotas.is_empty()).then(|| (quotas.iter().map(|q| q.limit).sum(), quotas.iter().any(|q| q.hasRoom())))
    }

    /// Ajusta cada cidade às construções que tem agora. A vida do centro guarda a proporção: crescer não
    /// cura, e encolher não o derruba.
    pub(crate) fn refreshCitySizes(&mut self) {
        for i in 0..self.cities.len() {
            let kinds = self.cityKinds(&self.cities[i]);
            let Some((size, hpPct)) =
                self.citySizes().iter().enumerate().rev().find(|(_, s)| s.minKinds <= kinds).map(|(i, s)| (i, s.hpPct))
            else {
                continue;
            };
            self.cities[i].size = size;
            let id = self.cities[i].buildingId;
            let Ok(at) = self.buildings.binary_search_by_key(&id, |b| b.id) else { continue };
            let Some(base) = self.data.building(&self.buildings[at].kind).map(|d| d.hp) else { continue };
            let b = &mut self.buildings[at];
            let maxHp = base * hpPct / 100;
            if b.maxHp != maxHp {
                let hp = i64::from(b.hp) * i64::from(maxHp) / i64::from(b.maxHp.max(1));
                b.hp = if b.hp > 0 { (hp as i32).max(1) } else { 0 };
                b.maxHp = maxHp;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::command::{BuildingId, Command};
    use crate::data::{GameData, ResourceBundle};
    use crate::map::{MapGrid, TerrainType};
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);

    fn richMatch() -> SimWorld {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        for p in &mut world.players {
            p.age = 2;
            p.resources = ResourceBundle { food: 90_000, wood: 90_000, metal: 90_000, wealth: 90_000, knowledge: 90_000 };
        }
        world
    }

    /// Ergue `kind` pronta, deslocada do centro da primeira cidade.
    fn raise(world: &mut SimWorld, kind: &str, (dx, dy): (i32, i32)) -> BuildingId {
        let (x, y) = world.cities[0].centerTile;
        let tile = ((x as i32 + dx) as u32, (y as i32 + dy) as u32);
        let id = world.spawnCompletedBuilding(ME, kind, tile, None).unwrap();
        world.recomputeTerritory();
        id
    }

    fn center(world: &SimWorld) -> &Building {
        world.building(world.cities[0].buildingId).unwrap()
    }

    fn limits(world: &SimWorld, city: usize) -> [u32; 3] {
        ["farm", "lumber_camp", "mine"].map(|k| world.cityQuota(&world.cities[city], k).unwrap().limit)
    }

    const MORE: [(&str, (i32, i32)); 6] = [
        ("barracks", (4, 0)), ("market", (4, 4)), ("temple", (0, 5)), ("stable", (-8, 0)), ("mill", (-8, 5)), ("tower", (0, -5)),
    ];

    #[test]
    fn centerGrowsWithTheVarietyOfBuildingsAndShrinksBack() {
        let mut world = richMatch();
        // Fazenda e Biblioteca do começo.
        assert_eq!((world.cityKinds(&world.cities[0]), world.cities[0].size), (2, 0));
        assert_eq!((center(&world).maxHp, limits(&world, 0)), (900, [3, 1, 1]));
        let site = (center(&world).tile, center(&world).footprint);
        let mut seen = Vec::new();
        for (kind, at) in MORE {
            raise(&mut world, kind, at);
            // Repetir um tipo não conta.
            if kind == "barracks" {
                raise(&mut world, kind, (8, 8));
            }
            seen.push((world.cityKinds(&world.cities[0]), center(&world).maxHp, limits(&world, 0)));
        }
        let (small, medium, large) = ([3, 1, 1], [5, 2, 2], [6, 3, 3]);
        assert_eq!(
            seen,
            [(3, 900, small), (4, 900, small), (5, 1350, medium), (6, 1350, medium), (7, 1350, medium), (8, 1800, large)]
        );
        assert_eq!((center(&world).tile, center(&world).footprint), site, "o terreno não muda");
        assert_eq!(center(&world).hp, 1800);

        // Ferido, cresce e encolhe na mesma proporção; sem vida, continua sem vida.
        let id = center(&world).id;
        let at = world.buildings.iter().position(|b| b.id == id).unwrap();
        world.buildings[at].hp = 600;
        let tower = world.buildings.iter().find(|b| b.owner == ME && b.kind == "tower").unwrap().id;
        world.removeBuildings(&[tower]);
        assert_eq!((center(&world).hp, center(&world).maxHp), (450, 1350));
        world.buildings[at].hp = 0;
        raise(&mut world, "tower", (0, -5));
        assert_eq!((center(&world).hp, center(&world).maxHp), (0, 1800));
    }

    #[test]
    fn unfinishedBuildingsWaitToCountAndShrinkingKeepsWhatWasBuilt() {
        let mut world = richMatch();
        world.players[0].age = 0;
        for (kind, at) in &MORE[..2] {
            raise(&mut world, kind, *at);
        }
        let (x, y) = world.cities[0].centerTile;
        let builder = world.units.iter().find(|u| u.owner == ME && u.kind == "citizen").unwrap().id;
        let build = |kind: &str, tile| Command::ConstructBuilding {
            owner: ME, builders: vec![builder], kind: kind.into(), tile, wonderId: None,
        };
        world.step(&[build("temple", (x, y + 5))]);
        assert_eq!(world.cities[0].size, 0, "em obras");
        for _ in 0..400 {
            world.step(&[]);
        }
        assert_eq!(world.cities[0].size, 1, "pronto");

        let spots = [(4, 8), (0, 8), (-4, 8), (-8, 8)];
        for (i, (dx, dy)) in spots.into_iter().enumerate() {
            let tile = ((x as i32 + dx) as u32, (y as i32 + dy) as u32);
            assert!(world.canPlaceBuilding(ME, "farm", tile, None), "fazenda {}", i + 2);
            world.step(&[build("farm", tile)]);
        }
        let extra = (x + 4, y - 8);
        assert!(!world.canPlaceBuilding(ME, "farm", extra, None), "a sexta, só no grande");
        assert_eq!(world.empireQuota(ME, "farm"), Some((5, false)));

        let temple = world.buildings.iter().find(|b| b.owner == ME && b.kind == "temple").unwrap().id;
        world.step(&[Command::Demolish { owner: ME, building: temple, start: true }]);
        for _ in 0..200 {
            world.step(&[]);
        }
        assert_eq!(world.cities[0].size, 0);
        let quota = |w: &SimWorld| w.cityQuota(&w.cities[0], "farm").unwrap();
        assert_eq!(quota(&world), CityQuota { owned: 5, limit: 3 }, "nenhuma se perde");
        let farms: Vec<BuildingId> = world.buildings.iter().filter(|b| b.owner == ME && b.kind == "farm").map(|b| b.id).collect();
        world.removeBuildings(&farms[..2]);
        assert!(!world.canPlaceBuilding(ME, "farm", extra, None));
        world.removeBuildings(&farms[2..3]);
        assert!(world.canPlaceBuilding(ME, "farm", extra, None), "abaixo do limite, volta a poder");
    }

    #[test]
    fn distantMinesCountForTheNearestCity() {
        let mut world = richMatch();
        let (x, y) = world.cities[0].centerTile;
        for dx in [18, 30] {
            for d in 0..8 {
                world.map.setTile(x + dx + d, y + 12, TerrainType::Mountain);
            }
        }
        assert!(world.canPlaceBuilding(ME, "mine", (x + 30, y + 10), None), "fora do império");
        world.spawnCompletedBuilding(ME, "mine", (x + 30, y + 10), None).unwrap();
        assert!(!world.canPlaceBuilding(ME, "mine", (x + 18, y + 10), None), "a cidade pequena só sustenta uma");
        // Fundada outra cidade, cada uma tem a sua conta, e a mina distante passa para a mais próxima.
        world.spawnCompletedBuilding(ME, "city_center", (x + 30, y), None).unwrap();
        world.recomputeTerritory();
        assert_eq!(world.empireQuota(ME, "mine"), Some((2, true)));
        assert_eq!(limits(&world, 2), [3, 1, 1]);
        assert_eq!(world.cityQuota(&world.cities[2], "mine").unwrap().owned, 1);
        assert!(!world.canPlaceBuilding(ME, "mine", (x + 34, y + 10), None));
        world.map.setTile(x + 8, y + 12, TerrainType::Mountain);
        assert!(world.canPlaceBuilding(ME, "mine", (x + 8, y + 10), None));
    }

    #[test]
    fn conquestAndSavesKeepTheRightSize() {
        let mut world = richMatch();
        for (kind, at) in MORE {
            raise(&mut world, kind, at);
        }
        let sum = world.checksum();
        let text = serializeWorld(&world).unwrap();
        let loaded = deserializeWorld(&text, GameData::loadDefault()).unwrap();
        assert_eq!((loaded.checksum(), loaded.cities[0].size), (sum, 2));

        // Save de antes dos tamanhos: sem o campo, e com a vida antiga.
        let at = world.buildings.iter().position(|b| b.cityId == Some(world.cities[0].id)).unwrap();
        let mut old = world.clone();
        (old.buildings[at].hp, old.buildings[at].maxHp) = (450, 900);
        let text = serializeWorld(&old).unwrap();
        let text: String = text.lines().filter(|l| !l.trim_start().starts_with("size:")).map(|l| format!("{l}\n")).collect();
        let loaded = deserializeWorld(&text, GameData::loadDefault()).unwrap();
        assert_eq!((loaded.cities[0].size, center(&loaded).hp, center(&loaded).maxHp), (2, 900, 1800));

        // As construções vão junto com a cidade: ela chega do mesmo tamanho ao novo dono.
        world.transferCity(world.cities[0].id, FOE);
        assert_eq!((world.cities[0].size, center(&world).hp, center(&world).maxHp), (2, 720, 1800));
    }

    /// A IA ergue madeireira, mina e fazendas sem passar do que cada cidade sustenta, e a capital dela cresce.
    #[test]
    fn aiGrowsItsCapitalWithinTheLimits() {
        use crate::ai::AiDifficulty;
        use crate::mapgen::MapKind;
        for kind in MapKind::RANDOM {
            let map = MapGrid::generate(kind, 128, 128, 7);
            let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
            let mut largest = 0;
            for _ in 0..14_000 {
                world.step(&[]);
                largest = largest.max(world.cities[1].size);
            }
            assert!(largest > 0, "{kind:?}: a capital não cresceu");
            for city in world.cities.iter().filter(|c| c.owner == FOE) {
                for id in ["farm", "lumber_camp", "mine"] {
                    let quota = world.cityQuota(city, id).unwrap();
                    assert!(quota.owned <= quota.limit, "{kind:?}, {}, {id}: {quota:?}", city.name);
                }
            }
            for id in ["farm", "lumber_camp", "mine"] {
                assert!(world.buildingCountOfKind(FOE, id) > 0, "{kind:?}: sem {id}");
            }
        }
    }
}
