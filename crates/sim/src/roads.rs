//! Estradas entre mercados. A primeira carruagem a ir de um mercado a outro abre a estrada tile a tile, por
//! onde passa; as seguintes, nos dois sentidos, andam por ela. O traçado sai da porta de cada mercado e
//! aproveita as ruas (`streets.rs`) e as estradas que já existem. Fora da própria rota, uma carruagem só anda
//! por essa rede de ruas e estradas.

use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet, BinaryHeap};

use serde::{Deserialize, Serialize};

use crate::command::{BuildingId, PlayerId};
use crate::data::UnitClass;
use crate::map::TerrainType;
use crate::math::{Fx, Vec2Fx, fxFromHundredths};
use crate::pathfinding::Ground;
use crate::world::{Building, SimWorld, Unit, UnitOrder};

/// Custo de um passo de lado e na diagonal, em chão livre e onde já há estrada.
const OPEN: (u32, u32) = (10, 14);
const PAVED: (u32, u32) = (5, 7);
/// O que uma colina acrescenta.
const HILL: u32 = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RoadTile {
    pub at: (u32, u32),
    /// Já aberta. Só estes aparecem no mapa.
    pub built: bool,
}

/// Estrada entre dois mercados. Continua no mapa se um deles for destruído.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Road {
    /// Império cuja carruagem a abriu.
    pub owner: PlayerId,
    /// O mercado de menor id primeiro.
    pub ends: (BuildingId, BuildingId),
    /// Do primeiro mercado ao segundo, tiles vizinhos; vazia se não houver passagem.
    #[serde(with = "crate::pack::road")]
    pub tiles: Vec<RoadTile>,
}

impl Road {
    fn joins(&self, a: BuildingId, b: BuildingId) -> bool {
        self.ends == (a.min(b), a.max(b))
    }

    /// O tile mais perto de um ponto e a distância até ele.
    fn nearest(&self, pos: Vec2Fx) -> Option<(usize, Fx)> {
        let away = |t: &RoadTile| center(t.at).distanceSquared(pos);
        let (i, tile) = self.tiles.iter().enumerate().min_by_key(|(i, t)| (away(t), *i))?;
        Some((i, center(tile.at).distance(pos)))
    }

    fn open(&mut self, index: usize) -> bool {
        // As pontas ficam encostadas nos mercados, onde a carruagem para um pouco antes delas.
        let last = self.tiles.len() - 1;
        let mut changed = false;
        for i in [index, if index <= 1 { 0 } else { index }, if index + 1 >= last { last } else { index }] {
            changed |= !std::mem::replace(&mut self.tiles[i].built, true);
        }
        changed
    }
}

fn center((x, y): (u32, u32)) -> Vec2Fx {
    Vec2Fx::tileCenter(x, y)
}

/// Tiles encostados nos quatro lados de uma construção.
fn ring(b: &Building) -> impl Iterator<Item = (u32, u32)> {
    (0..b.footprint).flat_map(|i| sideTiles(b, i))
}

/// Os vizinhos do tile `i` de cada lado: embaixo, à direita, à esquerda e em cima.
pub(crate) fn sideTiles(b: &Building, i: u32) -> [(u32, u32); 4] {
    let ((x, y), f) = (b.tile, b.footprint);
    [(x + i, y + f), (x + f, y + i), (x.wrapping_sub(1), y + i), (x + i, y.wrapping_sub(1))]
}

/// Onde a rua que chega pelo tile encosta na construção: um pouco para dentro da fundação dela.
pub(crate) fn wallPoint(b: &Building, tile: (u32, u32)) -> Vec2Fx {
    let inside = fxFromHundredths(15);
    let clamp = |v: Fx, low: u32| v.clamp(Fx::from_num(low) + inside, Fx::from_num(low + b.footprint) - inside);
    let at = center(tile);
    Vec2Fx::new(clamp(at.x, b.tile.0), clamp(at.y, b.tile.1))
}

pub(crate) fn occupied(buildings: &[Building]) -> BTreeSet<(u32, u32)> {
    buildings
        .iter()
        .flat_map(|b| (0..b.footprint * b.footprint).map(|i| (b.tile.0 + i % b.footprint, b.tile.1 + i / b.footprint)))
        .collect()
}

impl SimWorld {
    /// Por onde uma estrada não passa: construções e casas das cidades independentes.
    fn takenTiles(&self) -> BTreeSet<(u32, u32)> {
        let mut taken = occupied(&self.buildings);
        taken.extend(self.houseTiles());
        taken
    }

    fn roadBetween(&self, a: BuildingId, b: BuildingId) -> Option<&Road> {
        self.roads.iter().find(|r| r.joins(a, b))
    }

    /// Tile em que a rua de uma construção chega a ela. As ruas precisam estar em dia.
    pub(crate) fn streetDoor(&self, id: BuildingId) -> Option<(u32, u32)> {
        self.streets.iter().find(|s| s.building == id)?.tiles.last().copied()
    }

    /// Ruas e estradas abertas por onde as carruagens de `owner` andam. As ruas precisam estar em dia.
    fn network(&self, owner: PlayerId, taken: &BTreeSet<(u32, u32)>) -> BTreeSet<(u32, u32)> {
        let streets = self.streets.iter().filter(|s| self.tradesWith(owner, s.owner)).flat_map(|s| s.tiles.iter().copied());
        let roads = self.roads.iter().filter(|r| self.tradesWith(owner, r.owner)).flat_map(|r| &r.tiles);
        streets.chain(roads.filter(|t| t.built).map(|t| t.at)).filter(|t| !taken.contains(t)).collect()
    }

    /// O ponto da rede de ruas e estradas mais perto de `target` aonde se chega a partir de `from`; o próprio
    /// `target` se não houver rede.
    pub(crate) fn nearestStreet(&mut self, owner: PlayerId, from: Vec2Fx, target: Vec2Fx) -> Vec2Fx {
        self.refreshStreets();
        let mut network = self.network(owner, &self.takenTiles());
        let near = |set: &BTreeSet<(u32, u32)>, p: Vec2Fx| {
            set.iter().copied().min_by_key(|&(x, y)| (center((x, y)).distanceSquared(p), y, x))
        };
        if let Some(start) = near(&network, from) {
            network = self.spread(&network, [start]).into_keys().collect();
        }
        near(&network, target).map_or(target, center)
    }

    /// Distância de cada tile da rede até o mais próximo de `ends`. Só entram os que chegam a algum deles.
    fn spread(&self, network: &BTreeSet<(u32, u32)>, ends: impl IntoIterator<Item = (u32, u32)>) -> BTreeMap<(u32, u32), u32> {
        let mut costs: BTreeMap<(u32, u32), u32> = ends.into_iter().map(|t| (t, 0)).collect();
        let mut queue: BinaryHeap<_> = costs.keys().map(|&t| Reverse((0u32, t))).collect();
        while let Some(Reverse((cost, tile))) = queue.pop() {
            if cost > costs[&tile] {
                continue;
            }
            for (next, step) in self.streetSteps(tile) {
                if network.contains(&next) && costs.get(&next).is_none_or(|known| cost + step < *known) {
                    costs.insert(next, cost + step);
                    queue.push(Reverse((cost + step, next)));
                }
            }
        }
        costs
    }

    /// Vizinhos de um tile, sem cortar quinas, e o custo do passo.
    fn streetSteps(&self, (x, y): (u32, u32)) -> impl Iterator<Item = ((u32, u32), u32)> {
        [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)].into_iter().filter_map(move |(dx, dy)| {
            let next = (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy));
            let diagonal = dx != 0 && dy != 0;
            let clear = !diagonal || (self.isTileWalkable(next.0, y) && self.isTileWalkable(x, next.1));
            clear.then_some((next, if diagonal { OPEN.1 } else { OPEN.0 }))
        })
    }

    /// Escolhe para onde cada carruagem anda neste tick, sempre pelas ruas e estradas. Só quem abre uma estrada
    /// nova, ou foi tirado da rede por uma obra, pisa fora dela.
    pub(crate) fn steerWagons(&mut self) {
        self.wagonGoals.clear();
        let mut networks: BTreeMap<PlayerId, BTreeSet<(u32, u32)>> = BTreeMap::new();
        for i in 0..self.units.len() {
            let u = &self.units[i];
            if u.class != UnitClass::Trade {
                continue;
            }
            let end = u.route.as_ref().and_then(|r| if r.returning { Some(r.home) } else { r.target });
            let along = end.filter(|_| u.order == UnitOrder::Trade).and_then(|end| self.roadGoal(u, end));
            if let Some(goal) = along {
                self.wagonGoals.insert(u.id, goal);
                continue;
            }
            let (id, owner, from) = (u.id, u.owner, (u.pos.x.to_num::<u32>(), u.pos.y.to_num::<u32>()));
            let ends: Vec<(u32, u32)> = match u.order {
                UnitOrder::Move { target } => vec![(target.x.to_num(), target.y.to_num())],
                // De outro lugar, vai pela rede até a estrada da rota: ao que já está aberto dela ou à ponta de
                // onde a viagem sai.
                UnitOrder::Trade => {
                    let Some(road) = u.route.as_ref().and_then(|r| self.roadBetween(r.home, r.target?)) else { continue };
                    let tip = if end == Some(road.ends.1) { road.tiles.first() } else { road.tiles.last() };
                    road.tiles.iter().filter(|t| t.built).chain(tip).map(|t| t.at).collect()
                }
                _ => continue,
            };
            if !networks.contains_key(&owner) {
                self.refreshStreets();
                networks.insert(owner, self.network(owner, &self.takenTiles()));
            }
            let costs = self.spread(&networks[&owner], ends);
            // Também para quem pisa ao lado da rua, ao cortar uma curva: segue adiante, em vez de voltar a ela.
            let next = self.streetSteps(from).filter_map(|(t, step)| Some((costs.get(&t)? + step, t))).min();
            let goal = if costs.get(&from) == Some(&0) {
                None
            } else if let Some((_, next)) = next {
                Some(next)
            } else {
                // Volta à rua mais próxima a pé, não em linha reta: assim nunca fica indo e vindo atrás de uma quina.
                let ground = Ground {
                    version: self.buildingVersion,
                    map: &self.map,
                    blocked: &self.blockedTiles,
                    domain: self.units[i].domain,
                    avoidRivalsOf: None,
                };
                self.flowCache.nearestReachable(ground, from, |t| costs.contains_key(&t), |_| true)
            };
            if let Some(tile) = goal {
                self.wagonGoals.insert(id, center(tile));
            }
        }
    }

    /// Traça a estrada mais barata entre dois mercados, sem passar por construções. Os trechos que já existem
    /// entram abertos. As ruas precisam estar em dia.
    fn planRoad(&self, from: &Building, to: &Building, taken: &BTreeSet<(u32, u32)>) -> Vec<RoadTile> {
        // Uma porta pode estar cercada por outros prédios: nesse caso, por qualquer lado do mercado.
        let path = self.findRoad(from, to, taken, true);
        if path.is_empty() { self.findRoad(from, to, taken, false) } else { path }
    }

    fn findRoad(&self, from: &Building, to: &Building, taken: &BTreeSet<(u32, u32)>, byDoor: bool) -> Vec<RoadTile> {
        let paved = self.network(from.owner, taken);
        let free = |(x, y): (u32, u32)| self.isTileWalkable(x, y) && !taken.contains(&(x, y));
        // Pela porta em que a rua do mercado termina; sem rua, por qualquer lado.
        let gates = |b: &Building| -> BTreeSet<(u32, u32)> {
            let door = self.streetDoor(b.id).filter(|&t| byDoor && free(t));
            door.map_or_else(|| ring(b).filter(|&t| free(t)).collect(), |t| BTreeSet::from([t]))
        };
        let goals = gates(to);
        let starts = gates(from);
        // Um mercado cercado por mata e prédios não tem estrada possível: descobrir isso pelo outro lado custaria
        // percorrer o mapa inteiro.
        if self.isPocket(&goals, &starts, free) {
            return Vec::new();
        }
        // Quanto falta, no mínimo: em linha reta até a volta do mercado, só por estrada pronta.
        let left = |(x, y): (u32, u32)| {
            let gap = |v: u32, low: u32| {
                let (v, low, high) = (v as i32, low as i32 - 1, (low + to.footprint) as i32);
                (low - v).max(v - high).max(0) as u32
            };
            let (dx, dy) = (gap(x, to.tile.0), gap(y, to.tile.1));
            PAVED.0 * (dx.max(dy) - dx.min(dy)) + PAVED.1 * dx.min(dy)
        };
        let mut best: BTreeMap<(u32, u32), (u32, Option<(u32, u32)>)> = BTreeMap::new();
        let mut queue = BinaryHeap::new();
        for tile in starts {
            best.insert(tile, (0, None));
            queue.push(Reverse((left(tile), tile.1, tile.0, 0)));
        }
        while let Some(Reverse((_, y, x, spent))) = queue.pop() {
            let tile = (x, y);
            if best[&tile].0 < spent {
                continue;
            }
            if goals.contains(&tile) {
                let mut path: Vec<RoadTile> = std::iter::successors(Some(tile), |t| best[t].1)
                    .map(|at| RoadTile { at, built: paved.contains(&at) })
                    .collect();
                path.reverse();
                return path;
            }
            for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)] {
                let next = (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy));
                let diagonal = dx != 0 && dy != 0;
                // Na diagonal, sem raspar nas quinas.
                if !free(next) || (diagonal && !(free((next.0, y)) && free((x, next.1)))) {
                    continue;
                }
                let step = if paved.contains(&next) { PAVED } else { OPEN };
                let hill = if self.map.tile(next.0, next.1) == Some(TerrainType::Hill) { HILL } else { 0 };
                let total = spent + if diagonal { step.1 } else { step.0 } + hill;
                if best.get(&next).is_none_or(|(cost, _)| total < *cost) {
                    best.insert(next, (total, Some(tile)));
                    queue.push(Reverse((total + left(next), next.1, next.0, total)));
                }
            }
        }
        Vec::new()
    }

    /// Se de `inside` só se alcança um cantinho fechado, sem nenhum dos tiles de `outside`.
    fn isPocket(&self, inside: &BTreeSet<(u32, u32)>, outside: &BTreeSet<(u32, u32)>, free: impl Fn((u32, u32)) -> bool) -> bool {
        const POCKET: usize = 1500;
        let mut seen = inside.clone();
        let mut open: Vec<(u32, u32)> = inside.iter().copied().collect();
        while let Some((x, y)) = open.pop() {
            if seen.len() > POCKET || outside.contains(&(x, y)) {
                return false;
            }
            for next in [(x + 1, y), (x.wrapping_sub(1), y), (x, y + 1), (x, y.wrapping_sub(1))] {
                if free(next) && seen.insert(next) {
                    open.push(next);
                }
            }
        }
        true
    }

    /// Depois que algo é erguido ou destruído: o trecho coberto some, e a estrada em uso desvia dele.
    pub(crate) fn refreshRoads(&mut self) {
        if self.roads.is_empty() {
            return;
        }
        // Depois de carregar uma partida a conferência se repete, e precisa dar no mesmo: por isso ela segue o
        // estado das construções, e não um contador.
        let plan = Some(self.streetPlan());
        if self.roadsCheckedAt == plan {
            return;
        }
        self.roadsCheckedAt = plan;
        let taken = self.takenTiles();
        self.refreshStreets();
        let doors: Vec<(BuildingId, (u32, u32))> =
            self.streets.iter().filter_map(|s| Some((s.building, *s.tiles.last()?))).collect();
        let before = self.roads.clone();
        let mut detours = Vec::new();
        for (i, road) in self.roads.iter_mut().enumerate() {
            let mut blocked = road.tiles.is_empty();
            for tile in road.tiles.iter_mut().filter(|t| taken.contains(&t.at)) {
                tile.built = false;
                blocked = true;
            }
            // Uma obra ao lado também corta a estrada, se ela passava ali na diagonal.
            let cut = |pair: &[RoadTile]| {
                let ((ax, ay), (bx, by)) = (pair[0].at, pair[1].at);
                taken.contains(&(ax, by)) || taken.contains(&(bx, ay))
            };
            // E a porta do mercado muda com a rua dele.
            let moved = [(road.ends.0, road.tiles.first()), (road.ends.1, road.tiles.last())].iter().any(|(id, tip)| {
                let door = doors.iter().find(|(b, _)| b == id).map(|(_, t)| *t);
                door.is_some_and(|d| !taken.contains(&d) && tip.is_some_and(|t| t.at != d))
            });
            if blocked || moved || road.tiles.windows(2).any(cut) {
                detours.push(i);
            }
        }
        for i in detours {
            let (a, b) = self.roads[i].ends;
            if let (Some(a), Some(b)) = (self.building(a), self.building(b)) {
                self.roads[i].tiles = self.planRoad(a, b, &taken);
            }
        }
        let alive = |id: BuildingId| self.building(id).is_some();
        let kept: Vec<Road> = self
            .roads
            .iter()
            .filter(|r| (alive(r.ends.0) && alive(r.ends.1)) || r.tiles.iter().any(|t| t.built))
            .cloned()
            .collect();
        self.roads = kept;
        if self.roads != before {
            self.roadVersion += 1;
        }
    }

    /// A carruagem `i`, em rota, abre o trecho por onde passa. A estrada é traçada na primeira viagem.
    pub(crate) fn openRoad(&mut self, i: usize) {
        let u = &self.units[i];
        if u.class != UnitClass::Trade || u.order != UnitOrder::Trade {
            return;
        }
        let Some((home, target)) = u.route.as_ref().and_then(|r| Some((r.home, r.target?))) else { return };
        let (owner, pos) = (u.owner, u.pos);
        if self.roadBetween(home, target).is_none() {
            self.refreshStreets();
            let ends = (home.min(target), home.max(target));
            let (Some(a), Some(b)) = (self.building(ends.0), self.building(ends.1)) else { return };
            let tiles = self.planRoad(a, b, &self.takenTiles());
            self.roads.push(Road { owner, ends, tiles });
            self.roadVersion += 1;
        }
        let Some(road) = self.roads.iter_mut().find(|r| r.joins(home, target)) else { return };
        if let Some((at, _)) = road.nearest(pos).filter(|(_, away)| *away <= Fx::ONE) {
            if road.open(at) {
                self.roadVersion += 1;
            }
        }
    }

    /// Próximo ponto da estrada para uma carruagem que vai até `end`. `None` se ela não estiver nela.
    fn roadGoal(&self, u: &Unit, end: BuildingId) -> Option<Vec2Fx> {
        let route = u.route.as_ref()?;
        let road = self.roadBetween(route.home, route.target?)?;
        let (at, _) = road.nearest(u.pos)?;
        let forward = end == road.ends.1;
        let last = road.tiles.len() - 1;
        let reaches = |i: usize| self.stepsTo(u.pos, road.tiles[i].at);
        if !reaches(at) {
            return None;
        }
        let next = if forward { (at + 1).min(last) } else { at.saturating_sub(1) };
        Some(center(road.tiles[if reaches(next) { next } else { at }].at))
    }

    /// Se a carruagem está na ponta da estrada encostada em `end`. `None` se não houver estrada.
    pub(crate) fn atRoadEnd(&self, u: &Unit, end: BuildingId) -> Option<bool> {
        let road = u.route.as_ref().and_then(|r| self.roadBetween(r.home, r.target?))?;
        let tip = if end == road.ends.1 { road.tiles.last() } else { road.tiles.first() };
        tip.map(|t| t.at == (u.pos.x.to_num::<u32>(), u.pos.y.to_num::<u32>()))
    }

    /// Se do ponto se vai em linha reta ao tile, que é o mesmo ou um vizinho, sem raspar numa quina.
    pub(crate) fn stepsTo(&self, pos: Vec2Fx, (x, y): (u32, u32)) -> bool {
        let here = (pos.x.to_num::<u32>(), pos.y.to_num::<u32>());
        here.0.abs_diff(x) <= 1 && here.1.abs_diff(y) <= 1 && self.isTileWalkable(here.0, y) && self.isTileWalkable(x, here.1)
    }

    /// Trechos abertos de cada estrada, com o dono dela. As pontas entram um pouco na parede dos mercados.
    pub fn roadPieces(&self) -> Vec<(PlayerId, Vec<Vec<Vec2Fx>>)> {
        let wall = |id: BuildingId, tile: &RoadTile| Some(wallPoint(self.building(id)?, tile.at));
        self.roads
            .iter()
            .map(|road| {
                let mut pieces: Vec<Vec<Vec2Fx>> = road
                    .tiles
                    .chunk_by(|a, b| a.built == b.built)
                    .filter(|run| run[0].built)
                    .map(|run| run.iter().map(|t| center(t.at)).collect())
                    .collect();
                if let (Some(first), Some(last)) = (road.tiles.first(), road.tiles.last()) {
                    if let Some(point) = wall(road.ends.0, first).filter(|_| first.built) {
                        pieces[0].insert(0, point);
                    }
                    if let Some(point) = wall(road.ends.1, last).filter(|_| last.built) {
                        pieces.last_mut().expect("há um trecho aberto").push(point);
                    }
                }
                pieces.retain(|p| p.len() > 1);
                (road.owner, pieces)
            })
            .filter(|(_, pieces)| !pieces.is_empty())
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::command::Command;
    use crate::data::{GameData, ResourceBundle};
    use crate::map::MapGrid;
    use crate::mapgen::MapKind;
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);

    /// Dois mercados e a carruagem do primeiro.
    fn trading() -> (SimWorld, Vec<BuildingId>) {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        world.players[0].resources = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        let ids: Vec<BuildingId> = [(6, 0), (26, 4)]
            .iter()
            .map(|(dx, dy)| world.spawnCompletedBuilding(ME, "market", (x + dx, y + dy), None).unwrap())
            .collect();
        world.step(&[train(ids[0])]);
        (world, ids)
    }

    fn train(building: BuildingId) -> Command {
        Command::TrainUnit { owner: ME, building, unitKind: "trade_wagon".into() }
    }

    fn run(world: &mut SimWorld, ticks: u32) {
        for _ in 0..ticks {
            world.step(&[]);
        }
    }

    fn built(world: &SimWorld) -> usize {
        world.roads.iter().map(|r| r.tiles.iter().filter(|t| t.built).count()).sum()
    }

    fn assertContinuous(world: &SimWorld, road: &Road) {
        for pair in road.tiles.windows(2) {
            let (a, b) = (pair[0].at, pair[1].at);
            assert_eq!(a.0.abs_diff(b.0).max(a.1.abs_diff(b.1)), 1);
        }
        assert!(road.tiles.iter().all(|t| world.isTileWalkable(t.at.0, t.at.1) && world.buildingAtTile(t.at.0, t.at.1).is_none()));
    }

    #[test]
    fn theRoadAppearsWhereTheFirstWagonPasses() {
        let (mut world, ids) = trading();
        let mut lengths = vec![0];
        while !world.units.iter().any(|u| u.route.as_ref().is_some_and(|r| r.returning)) {
            world.step(&[]);
            assert!(world.tick < 2000, "a carruagem não chegou");
            let n = built(&world);
            assert!(n >= lengths[lengths.len() - 1] && n <= lengths[lengths.len() - 1] + 2);
            lengths.push(n);
        }
        // Na chegada, está inteira, sem falhas; a volta e as próximas viagens não abrem outra.
        assert_eq!(world.roads.len(), 1);
        assertContinuous(&world, &world.roads[0]);
        assert_eq!(built(&world), world.roads[0].tiles.len());
        assert!(lengths.iter().any(|&n| n > 3 && n < built(&world) - 3), "surgiu de uma vez");
        let version = world.roadVersion;
        run(&mut world, 1500);
        assert_eq!((world.roads.len(), world.roadVersion), (1, version));
        assert!(world.marketTrade(ids[0]).unwrap().active == 1);
        let pieces = world.roadPieces();
        assert_eq!((pieces.len(), pieces[0].1.len()), (1, 1));
        assert_eq!(pieces[0].1[0].len(), built(&world) + 2);
    }

    #[test]
    fn newRoadsReuseTheOldOnesAndBothDirectionsShareOne() {
        let (mut world, ids) = trading();
        run(&mut world, 1200);
        let first: Vec<_> = world.roads[0].tiles.iter().map(|t| t.at).collect();
        // Do segundo mercado de volta ao primeiro, a mesma estrada. Até um terceiro, cada um abre a sua.
        world.step(&[train(ids[1])]);
        run(&mut world, 1500);
        assert_eq!(world.units.iter().filter(|u| u.route.is_some()).count(), 2);
        assert_eq!(world.roads.len(), 1);
        let (x, y) = world.cities[0].centerTile;
        let third = world.spawnCompletedBuilding(ME, "market", (x + 26, y + 16), None).unwrap();
        run(&mut world, 2500);
        let other = world.roadBetween(ids[0], third).unwrap();
        assertContinuous(&world, other);
        let shared = other.tiles.iter().filter(|t| first.contains(&t.at)).count();
        assert!(shared * 2 > other.tiles.len(), "{shared} de {}", other.tiles.len());
        assert!(world.roads.iter().all(|r| r.ends.0 < r.ends.1));
        assert_eq!(world.roads.len(), 3);
    }

    #[test]
    fn aBuildingOnTheRoadMakesADetour() {
        let (mut world, ids) = trading();
        run(&mut world, 1200);
        let middle = world.roads[0].tiles[world.roads[0].tiles.len() / 2].at;
        world.spawnCompletedBuilding(ME, "barracks", (middle.0, middle.1 - 1), None).unwrap();
        world.step(&[]);
        let road = &world.roads[0];
        assertContinuous(&world, road);
        assert!(road.tiles.iter().any(|t| !t.built) && road.tiles.iter().any(|t| t.built));
        run(&mut world, 1500);
        assert_eq!(built(&world), world.roads[0].tiles.len());
        // Sem o mercado de destino, o que já foi aberto fica.
        let length = built(&world);
        world.removeBuildings(&[ids[1]]);
        run(&mut world, 100);
        assert_eq!(built(&world), length);
    }

    #[test]
    fn savesKeepTheRoads() {
        let (mut world, _) = trading();
        run(&mut world, 200);
        assert!(built(&world) > 2 && built(&world) < world.roads[0].tiles.len());
        let ron = serializeWorld(&world).unwrap();
        let mut loaded = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        assert_eq!(loaded.roads, world.roads);
        for w in [&mut world, &mut loaded] {
            run(w, 900);
        }
        assert_eq!(world.checksum(), loaded.checksum());

        // Saves de antes das estradas abrem, e a carruagem em rota faz a dela.
        let start = ron.find("roads: [").unwrap();
        let end = start + ron[start..].find("\n        ],").unwrap() + "\n        ],".len();
        let mut old = deserializeWorld(&format!("{}{}", &ron[..start], &ron[end..]), GameData::loadDefault()).unwrap();
        assert!(old.roads.is_empty());
        run(&mut old, 1500);
        assert_eq!(built(&old), old.roads[0].tiles.len());
    }

    /// Em mapas de verdade, com a IA construindo em volta, nenhuma carruagem em rota fica presa.
    #[test]
    fn wagonsStayOnTheRoadsAndNeverGetStuckOnRealMaps() {
        let play = |kind: MapKind, seed: u64| {
            let map = MapGrid::generate(kind, 128, 128, seed);
            let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
            let mut seen: BTreeMap<_, (Vec2Fx, u64)> = BTreeMap::new();
            let mut roads = 0;
            let (mut steps, mut off) = (0u32, 0u32);
            while world.tick < 16_000 {
                if world.tick % 200 == 0 {
                    world.players[1].resources = ResourceBundle { food: 900, wood: 900, metal: 900, wealth: 390, knowledge: 900 };
                }
                // O rival não cai, e a partida segue.
                for b in world.buildings.iter_mut().filter(|b| b.owner == ME && b.cityId.is_some()) {
                    b.hp = b.maxHp;
                }
                world.step(&[]);
                roads = roads.max(world.roads.len());
                for u in world.units.iter().filter(|u| u.order == UnitOrder::Trade) {
                    let last = seen.entry(u.id).or_insert((u.pos, world.tick));
                    if last.0.distance(u.pos) > Fx::ONE / Fx::from_num(2) {
                        *last = (u.pos, world.tick);
                    }
                    // Fora de rua e de estrada, só quem está abrindo uma ou foi tirado dali por uma obra.
                    let here = (u.pos.x.to_num::<u32>(), u.pos.y.to_num::<u32>());
                    let onStreet = |t: &(u32, u32)| t.0.abs_diff(here.0) <= 1 && t.1.abs_diff(here.1) <= 1;
                    steps += 1;
                    let known = world.roads.iter().flat_map(|r| r.tiles.iter().map(|t| t.at)).any(|t| onStreet(&t))
                        || world.streets.iter().flat_map(|s| &s.tiles).any(onStreet);
                    off += u32::from(!known);
                    assert!(world.tick - last.1 < 300, "{kind:?}: {:?} presa em {:?}", u.id, u.pos);
                }
            }
            println!("{kind:?}: {off} de {steps} passos fora das ruas");
            assert!(off * 50 <= steps, "{kind:?}: {off} de {steps} passos fora das ruas");
            assert!(roads >= 2, "{kind:?}: {roads} estradas");
        };
        std::thread::scope(|scope| {
            for kind in MapKind::RANDOM {
                for seed in [3, 8] {
                    scope.spawn(move || play(kind, seed));
                }
            }
        });
    }
}
