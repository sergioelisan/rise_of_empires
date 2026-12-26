//! Ruas das cidades: ligam cada construção pronta ao Centro Urbano dela. Dependem só das construções e das
//! cidades: não vão no save, e são traçadas quando alguém precisa delas. O cliente as
//! desenha, e as carruagens de comércio andam por elas e pelas estradas (`roads.rs`).

use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet, BinaryHeap};
use std::hash::{Hash, Hasher};

use crate::command::{BuildingId, CityId, PlayerId};
use crate::math::{Fx, Vec2Fx, fxFromHundredths};
use crate::roads::{occupied, sideTiles, wallPoint};
use crate::sites::TRADING_POST;
use crate::territory::City;
use crate::world::{Building, Fnv1a, SimWorld};

type Tile = (u32, u32);

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Street {
    pub owner: PlayerId,
    pub building: BuildingId,
    /// Do Centro Urbano até a construção.
    pub tiles: Vec<Tile>,
    /// Trechos visíveis, de parede a parede. Só há mais de um quando outras construções fecham a passagem.
    pub pieces: Vec<Vec<Vec2Fx>>,
}

/// Custo de um tile plano. Passar por baixo de uma construção é o último recurso, para quem está cercado.
const FLAT: u64 = 100;
const BLOCKED: u64 = 1000;
/// Desconto, em %, para seguir por uma rua que já existe em vez de abrir outra ao lado.
const REUSE_PCT: u64 = 40;
/// Folga, em tiles, para uma rua dar a volta por fora do alcance da cidade.
const DETOUR: u32 = 8;
const STEPS: [(i32, i32); 8] = [(0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)];

/// Tiles encostados numa construção e a preferência pela fachada, embaixo.
fn doors(b: &Building) -> BTreeMap<Tile, u64> {
    (0..b.footprint)
        .flat_map(|i| {
            let aside = u64::from((2 * i + 1).abs_diff(b.footprint)) * 10;
            sideTiles(b, i).into_iter().zip([0, 100, 200, 250]).map(move |(tile, cost)| (tile, cost + aside))
        })
        .collect()
}

/// O pedaço do mapa em volta de uma cidade, com o custo de calçar cada tile; 0 onde não se passa.
struct Land<'a> {
    from: Tile,
    size: Tile,
    costs: Vec<u64>,
    taken: &'a BTreeSet<Tile>,
}

impl<'a> Land<'a> {
    fn new(world: &SimWorld, city: &City, reach: u32, taken: &'a BTreeSet<Tile>) -> Self {
        let (cx, cy) = city.centerTile;
        let from = (cx.saturating_sub(reach), cy.saturating_sub(reach));
        let size = ((cx + reach + 1).min(world.map.width) - from.0, (cy + reach + 1).min(world.map.height) - from.1);
        let height = |x: i32, y: i32| {
            let half = Fx::ONE / Fx::from_num(2);
            world.map.heightAt(Vec2Fx::new(Fx::from_num(x) + half, Fx::from_num(y) + half))
        };
        let cost = |i: u32| {
            let (x, y) = (from.0 + i % size.0, from.1 + i / size.0);
            if !world.map.isPassableTile(x, y) {
                return 0;
            }
            // Ladeiras e a beira da água custam mais.
            let (x, y) = (x as i32, y as i32);
            let slope = Vec2Fx::new(height(x + 1, y) - height(x - 1, y), height(x, y + 1) - height(x, y - 1)).length();
            let shore = if height(x, y) < fxFromHundredths(10) { 3 * FLAT } else { 0 };
            FLAT + (slope * Fx::from_num(FLAT)).to_num::<u64>() + shore
        };
        Self { from, size, costs: (0..size.0 * size.1).map(cost).collect(), taken }
    }

    fn cost(&self, (x, y): Tile, paved: &BTreeSet<Tile>) -> Option<u64> {
        let (dx, dy) = (x.wrapping_sub(self.from.0), y.wrapping_sub(self.from.1));
        if dx >= self.size.0 || dy >= self.size.1 {
            return None;
        }
        let cost = self.costs[(dy * self.size.0 + dx) as usize];
        (cost > 0).then(|| {
            if self.taken.contains(&(x, y)) {
                cost * BLOCKED
            } else if paved.contains(&(x, y)) {
                cost * REUSE_PCT / 100
            } else {
                cost
            }
        })
    }

    /// O caminho mais barato do Centro Urbano à construção.
    fn path(&self, gates: &BTreeMap<Tile, u64>, ends: &BTreeMap<Tile, u64>, paved: &BTreeSet<Tile>) -> Option<Vec<Tile>> {
        let free = |t: Tile| !self.taken.contains(&t) && self.cost(t, paved).is_some();
        let mut costs: BTreeMap<Tile, (u64, Option<Tile>)> = BTreeMap::new();
        let mut queue = BinaryHeap::new();
        for (&gate, &extra) in gates {
            if let Some(cost) = self.cost(gate, paved) {
                costs.insert(gate, (cost + extra, None));
                queue.push(Reverse((cost + extra, gate.1, gate.0)));
            }
        }
        let mut best: Option<(u64, Tile)> = None;
        while let Some(Reverse((spent, y, x))) = queue.pop() {
            if best.is_some_and(|(total, _)| spent >= total) {
                break;
            }
            let tile = (x, y);
            if spent > costs[&tile].0 {
                continue;
            }
            if let Some(total) = ends.get(&tile).map(|end| spent + end) {
                if best.is_none_or(|(t, _)| total < t) {
                    best = Some((total, tile));
                }
            }
            for (dx, dy) in STEPS {
                let next = (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy));
                let diagonal = dx != 0 && dy != 0;
                // Na diagonal, os dois lados precisam estar livres para a rua não raspar em nada.
                if diagonal && !(free(tile) && free(next) && free((next.0, y)) && free((x, next.1))) {
                    continue;
                }
                let Some(cost) = self.cost(next, paved) else { continue };
                let total = spent + if diagonal { cost * 1414 / 1000 } else { cost };
                if costs.get(&next).is_none_or(|(known, _)| total < *known) {
                    costs.insert(next, (total, Some(tile)));
                    queue.push(Reverse((total, next.1, next.0)));
                }
            }
        }
        let mut path: Vec<Tile> = std::iter::successors(Some(best?.1), |t| costs[t].1).collect();
        path.reverse();
        Some(path)
    }
}

/// Os trechos à vista de um caminho entre duas construções.
fn pieces(path: &[Tile], hall: &Building, b: &Building, taken: &BTreeSet<Tile>) -> Vec<Vec<Vec2Fx>> {
    // Passo entre um tile livre e um ocupado: a parede fica no meio, e a rua entra um pouco nela.
    let wall = |at: Tile, other: Tile| {
        let toward = Vec2Fx::tileCenter(other.0, other.1) - Vec2Fx::tileCenter(at.0, at.1);
        Vec2Fx::tileCenter(at.0, at.1) + toward * fxFromHundredths(65)
    };
    let mut pieces = Vec::new();
    let mut piece: Vec<Vec2Fx> = Vec::new();
    for (k, &tile) in path.iter().enumerate() {
        if taken.contains(&tile) {
            pieces.push(std::mem::take(&mut piece));
            continue;
        }
        if k == 0 {
            piece.push(wallPoint(hall, tile));
        } else if taken.contains(&path[k - 1]) {
            piece.push(wall(tile, path[k - 1]));
        }
        piece.push(Vec2Fx::tileCenter(tile.0, tile.1));
        if k == path.len() - 1 {
            piece.push(wallPoint(b, tile));
        } else if taken.contains(&path[k + 1]) {
            piece.push(wall(tile, path[k + 1]));
        }
    }
    pieces.push(piece);
    pieces.retain(|p| p.len() > 1);
    pieces
}

impl SimWorld {
    /// Resumo de tudo de que o traçado depende: enquanto não muda, as ruas são as mesmas.
    pub(crate) fn streetPlan(&self) -> u64 {
        let mut hasher = Fnv1a::default();
        for b in &self.buildings {
            (b.id, b.owner, b.tile, b.footprint, b.isComplete()).hash(&mut hasher);
        }
        for c in &self.cities {
            (c.id, c.owner, c.buildingId, self.cityRange(c)).hash(&mut hasher);
        }
        hasher.finish()
    }

    /// Refaz as ruas se algo de que elas dependem mudou.
    pub(crate) fn refreshStreets(&mut self) {
        let plan = self.streetPlan();
        if self.streetsPlannedAt != Some(plan) {
            self.streets = self.planStreets();
            self.streetsPlannedAt = Some(plan);
        }
    }

    /// As ruas de todas as cidades, em dia.
    pub fn currentStreets(&mut self) -> &[Street] {
        self.refreshStreets();
        &self.streets
    }

    /// As construções entram na ordem em que foram erguidas, então uma obra nova só muda as ruas que passavam
    /// pelo lugar dela.
    ///
    /// Com muitos impérios, há sempre uma obra em algum lugar: só se traçam de novo as cidades que ela alcança.
    fn planStreets(&mut self) -> Vec<Street> {
        let taken = occupied(&self.buildings);
        let mut members: BTreeMap<CityId, Vec<&Building>> = BTreeMap::new();
        for b in self.buildings.iter().filter(|b| b.isComplete() && b.cityId.is_none() && b.kind != TRADING_POST) {
            if let Some(city) = self.cityInReach(b.owner, b.centerTile()) {
                members.entry(city.id).or_default().push(b);
            }
        }
        let mut streets = Vec::new();
        let mut planned = BTreeMap::new();
        for city in &self.cities {
            let Some((hall, buildings)) = self.building(city.buildingId).zip(members.get(&city.id)) else { continue };
            let reach = self.cityRange(city) + DETOUR;
            let mut hasher = Fnv1a::default();
            (city.owner, city.centerTile, reach, hall.tile, hall.footprint).hash(&mut hasher);
            for b in buildings {
                (b.id, b.tile, b.footprint).hash(&mut hasher);
            }
            // Também o que não é da cidade mas fica no terreno dela.
            let near = |at: u32, size: u32, middle: u32| at <= middle + reach && at + size + reach > middle;
            for b in &self.buildings {
                if near(b.tile.0, b.footprint, city.centerTile.0) && near(b.tile.1, b.footprint, city.centerTile.1) {
                    (b.tile, b.footprint).hash(&mut hasher);
                }
            }
            let key = hasher.finish();
            if let Some((_, same)) = self.cityStreets.get(&city.id).filter(|(known, _)| *known == key) {
                streets.extend(same.iter().cloned());
                planned.insert(city.id, (key, same.clone()));
                continue;
            }
            let first = streets.len();
            let land = Land::new(self, city, reach, &taken);
            let gates = doors(hall);
            let mut paved = BTreeSet::new();
            for b in buildings {
                let Some(tiles) = land.path(&gates, &doors(b), &paved) else { continue };
                paved.extend(tiles.iter().filter(|t| !taken.contains(t)));
                let pieces = pieces(&tiles, hall, b, &taken);
                streets.push(Street { owner: city.owner, building: b.id, tiles, pieces });
            }
            planned.insert(city.id, (key, streets[first..].to_vec()));
        }
        self.cityStreets = planned;
        streets
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::GameData;
    use crate::map::{MapGrid, TerrainType};

    const ME: PlayerId = PlayerId(0);

    /// Só a capital e o que o teste erguer, num mapa plano.
    fn city() -> (SimWorld, Tile) {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        let extra: Vec<BuildingId> = world.buildings.iter().filter(|b| b.cityId.is_none()).map(|b| b.id).collect();
        world.removeBuildings(&extra);
        let at = world.cities[0].centerTile;
        (world, at)
    }

    fn raise(world: &mut SimWorld, kind: &str, tile: Tile) -> BuildingId {
        world.spawnCompletedBuilding(ME, kind, tile, None).unwrap()
    }

    /// A rua da construção, conferida: vai do Centro Urbano até ela, sem saltos.
    fn street(world: &mut SimWorld, id: BuildingId) -> Street {
        let street = world.currentStreets().iter().find(|s| s.building == id).expect("sem rua").clone();
        let touches = |b: &Building, t: Tile| doors(b).contains_key(&t);
        assert!(touches(world.building(world.cities[0].buildingId).unwrap(), street.tiles[0]));
        assert!(touches(world.building(id).unwrap(), *street.tiles.last().unwrap()));
        assert!(street.tiles.windows(2).all(|p| p[0].0.abs_diff(p[1].0).max(p[0].1.abs_diff(p[1].1)) == 1));
        street
    }

    #[test]
    fn everyBuildingHasAStreetThatCrossesNothing() {
        let (mut world, (x, y)) = city();
        for dy in 0..14 {
            world.map.setTile(x + 5, y + dy - 7, TerrainType::Mountain);
        }
        let ids = [(8, 0), (-7, 0), (0, 8), (8, 3), (0, -9)]
            .map(|(dx, dy)| raise(&mut world, "barracks", (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy))));
        for id in ids {
            let street = street(&mut world, id);
            assert_eq!(street.pieces.len(), 1);
            assert!(street.tiles.iter().all(|t| world.map.isPassableTile(t.0, t.1) && world.buildingAtTile(t.0, t.1).is_none()));
        }
        // Obras e o que está fora do alcance da cidade não têm rua.
        let far = raise(&mut world, "mine", (x, y + 40));
        world.buildings.iter_mut().find(|b| b.id == ids[0]).unwrap().buildProgress = 0;
        let served: Vec<BuildingId> = world.currentStreets().iter().map(|s| s.building).collect();
        assert_eq!(served, ids[1..]);
        assert!(!served.contains(&far));
    }

    #[test]
    fn theStreetAvoidsNewWorksAndLeavesWithTheBuilding() {
        let (mut world, (x, y)) = city();
        let far = raise(&mut world, "barracks", (x + 9, y));
        let before = street(&mut world, far);
        let (_, my) = before.tiles[before.tiles.len() / 2];
        let site = raise(&mut world, "barracks", (x + 5, my));
        let covered = |t: &Tile| world.building(site).unwrap().occupiesTile(t.0, t.1);
        assert!(before.tiles.iter().any(covered));
        let after = street(&mut world.clone(), far);
        assert!(!after.tiles.iter().any(covered));
        world.removeBuildings(&[far, site]);
        assert!(world.currentStreets().is_empty());
    }

    /// Aproveitar as ruas das cidades em que nada mudou dá no mesmo que traçar todas de novo.
    #[test]
    fn untouchedCitiesKeepTheSameStreets() {
        use crate::{ai::AiDifficulty, mapgen::{MapKind, startSites}};
        let sites = startSites(MapKind::Rivers, 128, 128, 5, 4);
        let map = MapGrid::generateFor(MapKind::Rivers, 128, 128, 5, &sites);
        let nations = ["roma", "grecia", "egito", "china"];
        let mut world = SimWorld::newMatchAmong(map, GameData::loadDefault(), &nations, &sites, AiDifficulty::Hard);
        let mut plans = BTreeSet::new();
        for _ in 0..240 {
            for _ in 0..50 {
                world.step(&[]);
            }
            let mut fresh = world.clone();
            (fresh.streetsPlannedAt, fresh.cityStreets) = (None, BTreeMap::new());
            let tick = world.tick;
            assert_eq!(world.currentStreets(), fresh.currentStreets(), "tick {tick}");
            plans.insert(world.streetPlan());
        }
        assert!(plans.len() > 20, "só {} traçados", plans.len());
    }

    #[test]
    fn aSurroundedBuildingIsReachedThroughItsNeighbour() {
        let (mut world, (x, y)) = city();
        let ring = [(8, -2), (10, 0), (8, 2), (6, 0)].map(|(dx, dy): (i32, i32)| raise(&mut world, "barracks", (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy))));
        let middle = raise(&mut world, "barracks", (x + 8, y));
        let street = street(&mut world, middle);
        for piece in &street.pieces {
            for p in &piece[1..piece.len() - 1] {
                let tile = (p.x.to_num::<u32>(), p.y.to_num::<u32>());
                assert!(!ring.iter().any(|id| world.building(*id).unwrap().occupiesTile(tile.0, tile.1)));
            }
        }
    }
}
