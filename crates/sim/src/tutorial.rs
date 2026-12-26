//! Partidas preparadas do tutorial. Os textos e os objetivos de cada lição estão em `web/src/lessons.ts`; aqui se
//! montam o mapa, as cidades e as tropas com que ela começa, pelas mesmas regras de uma partida comum.

use std::collections::BTreeMap;

use crate::ai::{AiDifficulty, findAiPlacementTile, findNearestTerrain};
use crate::command::{BuildingId, Command, PlayerId, UnitId};
use crate::data::{GameData, ResourceBundle};
use crate::map::{MapGrid, SiteKind, TerrainType};
use crate::mapgen::{MapKind, MapSize};
use crate::math::Vec2Fx;
use crate::territory::FogState;
use crate::world::SimWorld;

/// As lições, na ordem do menu.
pub const LESSONS: [&str; 13] = [
    "controls", "work", "city", "research", "trade", "principals", "combat", "defense", "general", "merchant", "siege", "fleet", "war",
];

const ME: PlayerId = PlayerId(0);
const FOE: PlayerId = PlayerId(1);
type Tile = (u32, u32);

/// Uma lição pronta para jogar.
#[derive(Clone, Debug)]
pub struct Lesson {
    pub world: SimWorld,
    /// Lugares do mapa que os objetivos citam.
    pub spots: BTreeMap<&'static str, Tile>,
    /// Tropas inimigas que os objetivos citam.
    pub squads: BTreeMap<&'static str, Vec<UnitId>>,
}

fn even(amount: i32) -> ResourceBundle {
    ResourceBundle { food: amount, wood: amount, metal: amount, wealth: amount, knowledge: amount }
}

struct Stage {
    lesson: Lesson,
}

impl Stage {
    /// Roma contra Cartago, que não age, com `age` para os dois lados. Durante a montagem nada falta.
    fn new(data: GameData, map: MapKind, seed: u64, age: u8) -> Self {
        let tiles = MapSize::Small.tiles();
        let mut map = MapGrid::generate(map, tiles, tiles, seed);
        // Recursos exclusivos e cidades independentes só na lição deles.
        map.sites.clear();
        Self::on(data, map, age)
    }

    fn on(data: GameData, map: MapGrid, age: u8) -> Self {
        let mut world = SimWorld::newMatchWithAi(map, data, "roma", "cartago", AiDifficulty::Passive);
        for p in &mut world.players {
            p.age = age;
            p.resources = even(9000);
        }
        for owner in [ME, FOE] {
            world.reapplyPlayerUpgrades(owner);
        }
        world.recomputeTerritory();
        Self { lesson: Lesson { world, spots: BTreeMap::new(), squads: BTreeMap::new() } }
    }

    fn world(&mut self) -> &mut SimWorld {
        &mut self.lesson.world
    }

    fn capital(&self, owner: PlayerId) -> Tile {
        self.lesson.world.cities.iter().find(|c| c.owner == owner).map_or((0, 0), |c| c.centerTile)
    }

    /// Um lugar onde o jogo aceitaria a construção, perto de `near` ou do terreno de que ela depende.
    fn site(&self, owner: PlayerId, kind: &str, near: Tile) -> Result<Tile, String> {
        let world = &self.lesson.world;
        let terrain = match kind {
            "lumber_camp" => Some(TerrainType::Forest),
            "mine" => Some(TerrainType::Mountain),
            "dock" => Some(TerrainType::Water),
            _ => None,
        };
        let anchor = match terrain {
            Some(t) => findNearestTerrain(world, t, near, 30).ok_or_else(|| format!("sem terreno para {kind}"))?,
            None => near,
        };
        findAiPlacementTile(world, owner, kind, None, anchor).ok_or_else(|| format!("sem lugar para {kind}"))
    }

    /// Ergue uma construção já pronta.
    fn build(&mut self, owner: PlayerId, kind: &str, near: Tile) -> Result<BuildingId, String> {
        let tile = self.site(owner, kind, near)?;
        let id = self.world().spawnCompletedBuilding(owner, kind, tile, None).ok_or_else(|| format!("{kind} desconhecida"))?;
        self.world().recomputeTerritory();
        Ok(id)
    }

    fn buildAll(&mut self, owner: PlayerId, kinds: &[&str], near: Tile) -> Result<(), String> {
        kinds.iter().try_for_each(|kind| self.build(owner, kind, near).map(|_| ()))
    }

    /// Funda outra cidade dentro das fronteiras, e devolve o centro dela.
    fn found(&mut self, owner: PlayerId) -> Result<Tile, String> {
        let id = self.build(owner, "city_center", self.capital(owner))?;
        Ok(self.world().building(id).map_or((0, 0), |b| b.centerTile()))
    }

    /// Marca o meio de um lugar onde a construção cabe, para o objetivo apontar.
    fn suggest(&mut self, name: &'static str, kind: &str, near: Tile) -> Result<(), String> {
        let (x, y) = self.site(ME, kind, near)?;
        let half = self.world().data.building(kind).map_or(0, |d| d.footprint / 2);
        self.lesson.spots.insert(name, (x + half, y + half));
        Ok(())
    }

    fn mark(&mut self, name: &'static str, (x, y): Tile) {
        let at = Vec2Fx::tileCenter(x, y);
        let at = self.world().map.findNearestPassable(at).unwrap_or(at);
        self.lesson.spots.insert(name, (at.x.to_num(), at.y.to_num()));
    }

    /// Põe unidades em fileiras de quatro em volta de `at`.
    fn spawn(&mut self, owner: PlayerId, troops: &[(&str, u32)], (x, y): Tile) -> Vec<UnitId> {
        let before = self.lesson.world.units.len();
        let kinds = troops.iter().flat_map(|&(kind, count)| (0..count).map(move |_| kind));
        let orders: Vec<Command> = kinds
            .enumerate()
            .map(|(i, kind)| Command::SpawnTypedUnit {
                owner,
                kind: kind.into(),
                pos: Vec2Fx::tileCenter(x + i as u32 % 4, y + i as u32 / 4),
            })
            .collect();
        self.world().step(&orders);
        self.lesson.world.units[before..].iter().map(|u| u.id).collect()
    }

    /// Cria trabalhadores para todas as vagas das construções de um tipo.
    fn staff(&mut self, owner: PlayerId, kind: &str) {
        let world = &self.lesson.world;
        let jobs: Vec<(Tile, u32)> = world
            .buildings
            .iter()
            .filter(|b| b.owner == owner && b.kind == kind)
            .map(|b| (b.tile, b.workerSlots.saturating_sub(world.buildingAssignedWorkers(b.id))))
            .collect();
        for (tile, free) in jobs {
            let units = self.spawn(owner, &[("citizen", free)], (tile.0 + 2, tile.1 + 2));
            self.world().step(&[Command::GatherAt { owner, units, tile }]);
        }
    }

    fn squad(&mut self, name: &'static str, troops: &[(&str, u32)], at: Tile) {
        let ids = self.spawn(FOE, troops, at);
        self.lesson.squads.insert(name, ids);
    }

    /// Tira do mapa a guarnição com que toda partida começa.
    fn dismiss(&mut self, owner: PlayerId) {
        self.world().units.retain(|u| u.owner != owner || u.class.isCivilian());
    }

    fn research(&mut self, owner: PlayerId, techs: &[&str]) {
        if let Some(p) = self.world().playerMut(owner) {
            p.researchedTechs.extend(techs.iter().map(|t| t.to_string()));
        }
        self.world().reapplyPlayerUpgrades(owner);
        self.world().recomputeTerritory();
    }

    /// Mostra o relevo a até `radius` tiles de um lugar, como se já tivesse sido explorado.
    fn explore(&mut self, (x, y): Tile, radius: i32) {
        let width = self.world().map.width as usize;
        for (i, state) in self.world().players[0].fog.iter_mut().enumerate() {
            let (dx, dy) = ((i % width) as i32 - x as i32, (i / width) as i32 - y as i32);
            if *state == FogState::Unexplored && dx * dx + dy * dy <= radius * radius {
                *state = FogState::Explored;
            }
        }
        self.world().players[0].fogVersion += 1;
    }

    fn finish(mut self, resources: ResourceBundle) -> Result<Lesson, String> {
        self.world().players[0].resources = resources;
        // Um passo a mais atualiza a névoa com tudo já no lugar.
        while self.world().tick % 4 != 1 {
            self.world().step(&[]);
        }
        Ok(self.lesson)
    }
}

/// Monta a lição `id`, sempre igual.
pub fn prepare(id: &str, data: GameData) -> Result<Lesson, String> {
    let plains = |age| Stage::new(data.clone(), MapKind::Plains, 42, age);
    match id {
        "controls" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            s.spawn(ME, &[("infantry", 3), ("archer", 2)], (x + 5, y + 4));
            s.mark("flag", (x + 12, y - 8));
            s.finish(even(200))
        }
        "work" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            s.suggest("forest", "lumber_camp", (x, y))?;
            s.suggest("mountain", "mine", (x, y))?;
            s.suggest("field", "farm", (x + 5, y + 5))?;
            s.finish(ResourceBundle { knowledge: 0, ..even(500) })
        }
        "city" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            s.buildAll(ME, &["farm", "farm", "lumber_camp", "mine"], (x + 4, y - 4))?;
            for kind in ["farm", "lumber_camp"] {
                s.staff(ME, kind);
            }
            s.spawn(ME, &[("citizen", 2)], (x + 3, y + 4));
            s.suggest("mill", "mill", (x + 5, y + 4))?;
            s.suggest("town", "city_center", (x, y))?;
            s.finish(ResourceBundle { knowledge: 0, ..even(900) })
        }
        "research" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            s.spawn(ME, &[("citizen", 3)], (x + 3, y + 4));
            s.finish(ResourceBundle { knowledge: 0, ..even(1200) })
        }
        "trade" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            s.build(ME, "market", (x + 5, y + 4))?;
            let town = s.found(ME)?;
            s.spawn(ME, &[("citizen", 3)], (x + 3, y + 4));
            s.suggest("market", "market", (town.0 + 2, town.1 + 3))?;
            let far = s.found(ME)?;
            s.suggest("far", "market", (far.0 + 2, far.1 + 3))?;
            s.finish(ResourceBundle { knowledge: 0, ..even(700) })
        }
        "principals" => {
            let mut s = plains(1);
            let (x, y) = s.capital(ME);
            s.spawn(ME, &[("citizen", 8)], (x + 3, y + 4));
            s.suggest("palace", "palace", (x + 7, y + 4))?;
            s.finish(even(2500))
        }
        "combat" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            s.buildAll(ME, &["barracks", "stable"], (x + 6, y + 3))?;
            s.mark("flag", (x + 12, y - 5));
            s.squad("riders", &[("cavalry", 4)], (x + 29, y + 3));
            s.squad("slingers", &[("archer", 5)], (x + 14, y - 25));
            s.finish(ResourceBundle { knowledge: 0, ..even(1100) })
        }
        "defense" => {
            let mut s = plains(0);
            let (x, y) = s.capital(ME);
            let barracks = s.build(ME, "barracks", (x + 5, y + 4))?;
            if let Some(b) = s.world().buildings.iter_mut().find(|b| b.id == barracks) {
                b.hp = b.maxHp * 2 / 5;
            }
            s.spawn(ME, &[("citizen", 2)], (x + 3, y + 4));
            s.suggest("tower", "tower", (x + 9, y))?;
            s.squad("raiders", &[("infantry", 5), ("archer", 2)], (x + 34, y + 3));
            s.finish(ResourceBundle { knowledge: 0, ..even(700) })
        }
        "general" => {
            let mut s = plains(1);
            let (x, y) = s.capital(ME);
            s.buildAll(ME, &["castle", "barracks"], (x + 6, y + 5))?;
            s.spawn(ME, &[("infantry", 3), ("archer", 2), ("cavalry", 1)], (x + 4, y - 7));
            s.mark("flag", (x + 14, y - 6));
            s.squad("warband", &[("infantry", 3), ("archer", 2), ("cavalry", 2)], (x + 30, y + 2));
            s.finish(even(1200))
        }
        "merchant" => {
            // Do que o mapa sorteou, ficam o recurso e a cidade independente mais próximos.
            let tiles = MapSize::Small.tiles();
            let mut map = MapGrid::generate(MapKind::Plains, tiles, tiles, 42);
            let home = Stage::new(data.clone(), MapKind::Plains, 42, 0).capital(ME);
            map.sites.sort_by_key(|s| s.tile.0.abs_diff(home.0).pow(2) + s.tile.1.abs_diff(home.1).pow(2));
            let near = |kind| map.sites.iter().copied().find(|s| s.kind == kind);
            let (Some(mine), Some(town)) = (near(SiteKind::Resource), near(SiteKind::City)) else {
                return Err("sem recurso ou cidade independente".into());
            };
            map.sites = vec![mine, town];
            let mut s = Stage::on(data, map, 0);
            s.world().sites[0].def = "wild_horses".into();
            s.world().sites[1].def = "bacata".into();
            let (x, y) = s.capital(ME);
            s.buildAll(ME, &["market", "stable"], (x + 6, y + 4))?;
            s.spawn(ME, &[("infantry", 4), ("archer", 3), ("cavalry", 3)], (x + 5, y - 8));
            s.lesson.spots.insert("resource", mine.tile);
            s.lesson.spots.insert("town", town.tile);
            s.explore(mine.tile, 9);
            s.explore(town.tile, 12);
            s.finish(ResourceBundle { knowledge: 0, ..even(500) })
        }
        "siege" => {
            let mut s = plains(1);
            let (x, y) = s.capital(ME);
            s.build(ME, "siege_workshop", (x + 7, y + 3))?;
            s.spawn(ME, &[("infantry", 5), ("archer", 3), ("cavalry", 1), ("siege", 1)], (x + 10, y - 5));
            // A outra cidade de Cartago fica longe: tomar esta não encerra a partida.
            let town = (x + 37, y + 2);
            let id = s.world().spawnCompletedBuilding(FOE, "city_center", town, None).ok_or("sem cidade inimiga")?;
            s.world().recomputeTerritory();
            s.buildAll(FOE, &["farm", "market"], (town.0 + 4, town.1 - 3))?;
            s.squad("garrison", &[("infantry", 2), ("archer", 2)], (town.0 - 4, town.1 + 1));
            let center = s.world().building(id).map_or(town, |b| b.centerTile());
            s.lesson.spots.insert("town", center);
            s.mark("flag", (x + 20, y + 2));
            s.finish(even(900))
        }
        "fleet" => {
            // Na última era, a única em que há Aeródromo.
            let mut s = Stage::new(data, MapKind::InlandSea, 8, 3);
            let (x, y) = s.capital(ME);
            s.spawn(ME, &[("citizen", 2)], (x + 3, y + 4));
            s.suggest("shore", "dock", (x, y))?;
            s.suggest("field", "airfield", (x + 5, y + 4))?;
            let shore = s.lesson.spots["shore"];
            // Mar aberto, a caminho do meio do mapa.
            let middle = s.world().map.width / 2;
            let toward = |from: u32, share: u32| (from * (100 - share) + middle * share) / 100;
            let water = |s: &Stage, share| {
                findNearestTerrain(&s.lesson.world, TerrainType::Water, (toward(shore.0, share), toward(shore.1, share)), 12)
                    .ok_or_else(|| "sem mar aberto".to_string())
            };
            let sea = water(&s, 45)?;
            s.lesson.spots.insert("sea", sea);
            let far = water(&s, 80)?;
            s.squad("pirates", &[("galley", 2)], far);
            s.finish(even(1500))
        }
        "war" => war(data),
        _ => Err(format!("lição desconhecida: {id}")),
    }
}

/// A última lição: uma guerra já em andamento contra uma IA de verdade.
fn war(data: GameData) -> Result<Lesson, String> {
    let mut s = Stage::new(data, MapKind::Plains, 42, 1);
    // A IA conta o tempo da partida: ela está a dois minutos e meio de atacar.
    s.world().tick = 5000;
    for owner in [ME, FOE] {
        s.dismiss(owner);
        s.research(owner, &["mil_1", "civ_1", "com_1"]);
    }
    let home = s.capital(ME);
    s.buildAll(
        ME,
        &["farm", "farm", "market", "barracks", "lumber_camp", "mine", "stable", "mill", "temple", "siege_workshop", "castle"],
        home,
    )?;
    let town = s.found(ME)?;
    s.buildAll(ME, &["farm", "farm", "market", "library", "lumber_camp"], town)?;
    let rival = s.capital(FOE);
    s.buildAll(FOE, &["farm", "farm", "lumber_camp", "barracks", "market", "mine", "tower", "castle"], rival)?;
    let outpost = s.found(FOE)?;
    s.buildAll(FOE, &["farm", "farm", "tower", "stable", "market"], outpost)?;
    let frontier = s.found(FOE)?;
    s.buildAll(FOE, &["farm", "tower", "barracks"], frontier)?;
    for kind in ["farm", "lumber_camp", "market", "library"] {
        s.staff(ME, kind);
    }
    for kind in ["farm", "lumber_camp", "market"] {
        s.staff(FOE, kind);
    }
    s.spawn(ME, &[("citizen", 2)], (home.0 + 3, home.1 + 4));
    s.spawn(ME, &[("general", 1), ("infantry", 3), ("legionary", 2), ("archer", 3), ("cavalry", 2)], (home.0 + 8, home.1 - 9));
    s.spawn(FOE, &[("infantry", 4), ("archer", 4), ("cavalry", 2)], (rival.0 - 5, rival.1 + 5));
    s.explore(home, 45);
    for city in [outpost, frontier, rival] {
        s.explore(city, 12);
    }
    s.world().players[1].resources = even(300);
    s.world().players[1].aiDifficulty = Some(AiDifficulty::Normal);
    s.finish(even(600))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::save::{deserializeWorld, serializeWorld};

    fn lesson(id: &str) -> Lesson {
        prepare(id, GameData::loadDefault()).unwrap_or_else(|e| panic!("{id}: {e}"))
    }

    #[test]
    fn everyLessonIsPreparedAlwaysTheSame() {
        for id in LESSONS {
            let mut first = lesson(id);
            let mut second = lesson(id);
            // Salva e aberta de novo, como no hot reload das regras, ela continua igual.
            let ron = serializeWorld(&second.world).unwrap();
            second.world = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
            for w in [&mut first.world, &mut second.world] {
                for _ in 0..400 {
                    w.step(&[]);
                }
            }
            assert_eq!(first.world.checksum(), second.world.checksum(), "{id}");
            assert!(first.world.winner.is_none(), "{id}");
        }
        assert!(prepare("nenhuma", GameData::loadDefault()).is_err());
    }

    /// Nas lições, Cartago só age quando o passo manda: ninguém chega perto do jogador antes da hora.
    #[test]
    fn enemiesWaitForThePlayer() {
        for id in LESSONS.into_iter().filter(|&id| id != "war") {
            let mut l = lesson(id);
            let troops = l.world.units.len();
            for _ in 0..2400 {
                l.world.step(&[]);
            }
            assert_eq!(l.world.units.len(), troops, "{id}: houve luta sem o jogador agir");
        }
    }
}
