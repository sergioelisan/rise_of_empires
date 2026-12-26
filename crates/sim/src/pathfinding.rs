use std::collections::VecDeque;

use crate::command::PlayerId;
use crate::data::MovementDomain;
use crate::map::{MapGrid, TerrainType};
use crate::math::Vec2Fx;
use crate::regions::{RegionMap, Route, UNREACHABLE};
use crate::territory::TerritoryMap;

/// Por onde uma unidade pode andar.
#[derive(Clone, Copy)]
pub struct Ground<'a> {
    /// Muda quando `blocked` muda.
    pub version: u64,
    pub map: &'a MapGrid,
    pub blocked: &'a [bool],
    pub domain: MovementDomain,
    /// Se preenchido, o território dos rivais deste jogador conta como intransponível.
    pub avoidRivalsOf: Option<(PlayerId, &'a TerritoryMap)>,
}

/// Maior mapa, em tiles, em que cada destino tem um caminho exato calculado sobre o mapa inteiro. Acima
/// disso a viagem é decidida por regiões (`regions.rs`), e só o trecho seguinte, tile a tile.
const EXACT_TILES: u32 = 160 * 160;
/// Custo entre regiões, a 10 por setor, em que um trecho termina e em que começa a chegada exata ao destino.
const LEG: u32 = 40;

/// Tiles que se consegue pisar num pedaço do mapa, que nos mapas menores é ele todo.
#[derive(Clone, Debug)]
struct Area {
    x0: i32,
    y0: i32,
    width: i32,
    height: i32,
    tiles: Vec<bool>,
}

impl Area {
    /// Posição de um tile do mapa nas listas da área.
    fn index(&self, tx: i32, ty: i32) -> usize {
        ((ty - self.y0) * self.width + tx - self.x0) as usize
    }

    fn at(&self, tx: i32, ty: i32) -> bool {
        tx >= self.x0
            && ty >= self.y0
            && tx < self.x0 + self.width
            && ty < self.y0 + self.height
            && self.tiles[self.index(tx, ty)]
    }

    /// Se dá para ir de `(x, y)` ao vizinho `(x + dx, y + dy)`, sem cortar quinas.
    fn canStep(&self, x: i32, y: i32, dx: i32, dy: i32) -> bool {
        self.at(x + dx, y + dy) && (dx == 0 || dy == 0 || (self.at(x + dx, y) && self.at(x, y + dy)))
    }

    /// Tiles onde um caminho até `target` termina: o centro de um prédio ou de uma mata fechada não tem
    /// vizinho livre, e nesse caso vale o primeiro anel em volta dele que as unidades conseguem pisar.
    fn ends(&self, target: (u32, u32)) -> Vec<(i32, i32)> {
        let (cx, cy) = (target.0 as i32, target.1 as i32);
        if cx >= self.width || cy >= self.height {
            return Vec::new();
        }
        (0..=self.width.max(self.height))
            .map(|r| {
                (-r..=r)
                    .flat_map(|dy| {
                        // Fora da primeira e da última linha, só as pontas são do anel.
                        let step = if dy.abs() == r { 1 } else { (2 * r).max(1) };
                        (-r..=r).step_by(step as usize).map(move |dx| (cx + dx, cy + dy))
                    })
                    .filter(|&(x, y)| self.at(x, y))
                    .collect::<Vec<_>>()
            })
            .find(|ring| !ring.is_empty())
            .unwrap_or_default()
    }
}

/// Todo o chão de um domínio (`Land`/`Naval`) e os caminhos já calculados nele.
#[derive(Clone, Debug)]
struct Passable {
    domain: MovementDomain,
    avoidRivalsOf: Option<PlayerId>,
    version: u64,
    territoryVersion: u64,
    area: Area,
    /// No domínio anfíbio, só a parte em terra: é nela que as viagens até um prédio ou uma mata terminam.
    ashore: Option<Area>,
    /// Só nos mapas grandes.
    regions: Option<RegionMap>,
    routes: Vec<Cached<Vec<u32>, Route>>,
    /// Destinos em uso: as regiões onde os caminhos até ele terminam.
    goals: Vec<Cached<(u32, u32), Vec<u32>>>,
    /// Campos que chegam a um destino.
    fields: Vec<Cached<(u32, u32), Local>>,
    /// Campos do próximo trecho de um caminho, pelo destino e pela região onde o trecho começa.
    legs: Vec<Cached<(Vec<u32>, u32), Local>>,
}

#[derive(Clone, Debug)]
struct Cached<K, V> {
    key: K,
    lastUsed: u64,
    value: V,
}

/// Campo de fluxo e o pedaço do mapa dele; `None` se for o mapa inteiro.
#[derive(Clone, Debug)]
struct Local {
    field: FlowField,
    area: Option<Area>,
}

/// O valor guardado para `key`, criado se ainda não existir.
fn cached<'a, K: PartialEq, V>(list: &'a mut Vec<Cached<K, V>>, key: K, tick: u64, make: impl FnOnce(&K) -> V) -> &'a mut V {
    let index = list.iter().position(|c| c.key == key).unwrap_or_else(|| {
        let value = make(&key);
        list.push(Cached { key, lastUsed: tick, value });
        list.len() - 1
    });
    list[index].lastUsed = tick;
    &mut list[index].value
}

impl Passable {
    fn new(ground: Ground) -> Self {
        let (width, height) = (ground.map.width as i32, ground.map.height as i32);
        let area = Area { x0: 0, y0: 0, width, height, tiles: Self::tiles(ground) };
        let regions = (area.tiles.len() as u32 > EXACT_TILES)
            .then(|| RegionMap::new(ground.map.width, ground.map.height, &area.tiles));
        Self {
            domain: ground.domain,
            avoidRivalsOf: ground.avoidRivalsOf.map(|(me, _)| me),
            version: ground.version,
            territoryVersion: ground.avoidRivalsOf.map_or(0, |(_, t)| t.version),
            ashore: Self::ashore(ground),
            area,
            regions,
            routes: Vec::new(),
            goals: Vec::new(),
            fields: Vec::new(),
            legs: Vec::new(),
        }
    }

    fn ashore(ground: Ground) -> Option<Area> {
        let (width, height) = (ground.map.width as i32, ground.map.height as i32);
        (ground.domain == MovementDomain::Amphibious).then(|| {
            Area { x0: 0, y0: 0, width, height, tiles: Self::tiles(Ground { domain: MovementDomain::Land, ..ground }) }
        })
    }

    /// Onde um caminho até `target` termina (ver `Area::ends`).
    fn ends(area: &Area, ashore: Option<&Area>, target: (u32, u32)) -> Vec<(i32, i32)> {
        match ashore {
            Some(ashore) if !area.at(target.0 as i32, target.1 as i32) => ashore.ends(target),
            _ => area.ends(target),
        }
    }

    fn tiles(Ground { map, blocked, domain, avoidRivalsOf, .. }: Ground) -> Vec<bool> {
        let mut tiles: Vec<bool> = match domain {
            MovementDomain::Land => map.tiles().iter().zip(blocked).map(|(t, &b)| t.isPassable() && !b).collect(),
            MovementDomain::Naval => map.tiles().iter().map(|&t| t == TerrainType::Water).collect(),
            MovementDomain::Air => vec![true; map.tiles().len()],
            MovementDomain::Amphibious => map
                .tiles()
                .iter()
                .zip(blocked)
                .map(|(&t, &b)| t == TerrainType::Water || (t.isPassable() && !b))
                .collect(),
        };
        if let Some((me, territory)) = avoidRivalsOf {
            for (tile, owner) in tiles.iter_mut().zip(territory.owners()) {
                *tile &= owner.is_none_or(|o| o == me);
            }
        }
        tiles
    }

    /// Acompanha as construções e as fronteiras. Os caminhos só são esquecidos se o chão mudou de fato.
    fn refresh(&mut self, ground: Ground) {
        let territoryVersion = ground.avoidRivalsOf.map_or(0, |(_, t)| t.version);
        if (self.version, self.territoryVersion) == (ground.version, territoryVersion) {
            return;
        }
        (self.version, self.territoryVersion) = (ground.version, territoryVersion);
        let tiles = Self::tiles(ground);
        if tiles == self.area.tiles {
            return;
        }
        if let Some(regions) = &mut self.regions {
            let row = self.area.width as usize;
            let mut changed: Vec<u32> = Vec::new();
            for (y, (old, new)) in self.area.tiles.chunks(row).zip(tiles.chunks(row)).enumerate() {
                if old != new {
                    let moved = (0..row).filter(|&x| old[x] != new[x]);
                    changed.extend(moved.map(|x| regions.sectorAt(x as u32, y as u32)));
                }
            }
            changed.sort_unstable();
            changed.dedup();
            regions.update(&tiles, &changed);
        }
        self.area.tiles = tiles;
        self.ashore = Self::ashore(ground);
        self.routes.clear();
        self.goals.clear();
        self.fields.clear();
        self.legs.clear();
    }

    /// Descarta o que ninguém usa mais.
    fn prune(&mut self, tick: u64) {
        fn keep<K, V>(list: &mut Vec<Cached<K, V>>, tick: u64) {
            list.retain(|c| c.lastUsed + FIELD_LIFETIME >= tick);
        }
        keep(&mut self.routes, tick);
        keep(&mut self.goals, tick);
        keep(&mut self.fields, tick);
        keep(&mut self.legs, tick);
    }

    /// Direção a seguir em `from` para chegar a `target`.
    fn direction(&mut self, target: (u32, u32), from: (u32, u32), tick: u64) -> (i8, i8) {
        // Quem foi empurrado para dentro do território que evita ainda consegue voltar pela borda.
        let onGround = self.area.at(from.0 as i32, from.1 as i32);
        if from == target || !(onGround || self.avoidRivalsOf.is_some()) {
            return (0, 0);
        }
        let Some(regions) = &self.regions else {
            let local = cached(&mut self.fields, target, tick, |_| {
                Local { field: FlowField::new(&self.area, &Self::ends(&self.area, self.ashore.as_ref(), target)), area: None }
            });
            return local.field.directionAt(&self.area, from.0, from.1);
        };

        let goal = cached(&mut self.goals, target, tick, |_| {
            let ends = Self::ends(&self.area, self.ashore.as_ref(), target);
            let mut goal: Vec<u32> = ends.into_iter().filter_map(|(x, y)| regions.at(x as u32, y as u32)).collect();
            goal.sort_unstable();
            goal.dedup();
            goal
        })
        .clone();
        let route = cached(&mut self.routes, goal.clone(), tick, |goal| regions.route(goal));
        let Some(node) = regions.at(from.0, from.1) else {
            // De volta ao chão permitido, pelo vizinho mais perto do destino.
            return NEIGHBORS
                .iter()
                .map(|&(dx, dy, _)| (dx, dy))
                .filter(|&(dx, dy)| self.area.canStep(from.0 as i32, from.1 as i32, dx, dy))
                .filter_map(|(dx, dy)| {
                    let node = regions.at(from.0.wrapping_add_signed(dx), from.1.wrapping_add_signed(dy))?;
                    Some((route.costs[node as usize], (dx as i8, dy as i8)))
                })
                .filter(|&(cost, _)| cost != UNREACHABLE)
                .min_by_key(|&(cost, _)| cost)
                .map_or((0, 0), |(_, direction)| direction);
        };
        let cost = route.costs[node as usize];
        if cost == UNREACHABLE {
            return (0, 0);
        }
        let local = if cost <= LEG {
            // Perto do destino: o campo exato, nas regiões a até um trecho dele.
            cached(&mut self.fields, target, tick, |_| {
                let near: Vec<u32> = (0u32..).zip(&route.costs).filter(|(_, cost)| **cost <= LEG).map(|(n, _)| n).collect();
                let area = crop(regions, &near);
                Local { field: FlowField::new(&area, &Self::ends(&self.area, self.ashore.as_ref(), target)), area: Some(area) }
            })
        } else {
            // Longe dele: até a região no fim do próximo trecho, só por regiões mais perto do destino que
            // esta. A cada uma em que entra a unidade se aproxima, então nunca volta atrás.
            cached(&mut self.legs, (goal, node), tick, |_| {
                let near = regions.nearby(node, LEG / 10 + 1).filter(|&n| n == node || route.costs[n as usize] < cost);
                let area = crop(regions, &near.collect::<Vec<_>>());
                let last = route.after(node, LEG);
                let ((x0, y0), (x1, y1)) = regions.bounds(regions.sectorOf(last));
                let ends: Vec<(i32, i32)> = (y0..y1)
                    .flat_map(|y| (x0..x1).map(move |x| (x, y)))
                    .filter(|&(x, y)| regions.at(x, y) == Some(last))
                    .map(|(x, y)| (x as i32, y as i32))
                    .collect();
                Local { field: FlowField::new(&area, &ends), area: Some(area) }
            })
        };
        let area = local.area.as_ref().unwrap_or(&self.area);
        local.field.directionAt(area, from.0, from.1)
    }
}

/// Recorte do mapa em volta de `nodes`, em que só se pisa nessas regiões.
fn crop(regions: &RegionMap, nodes: &[u32]) -> Area {
    let mut nodes = nodes.to_vec();
    nodes.sort_unstable();
    let bounds = || nodes.iter().map(|&n| regions.bounds(regions.sectorOf(n)));
    let x0 = bounds().map(|(start, _)| start.0).min().unwrap_or(0);
    let y0 = bounds().map(|(start, _)| start.1).min().unwrap_or(0);
    let x1 = bounds().map(|(_, end)| end.0).max().unwrap_or(0);
    let y1 = bounds().map(|(_, end)| end.1).max().unwrap_or(0);
    let mut area = Area {
        x0: x0 as i32,
        y0: y0 as i32,
        width: (x1 - x0) as i32,
        height: (y1 - y0) as i32,
        tiles: vec![false; ((x1 - x0) * (y1 - y0)) as usize],
    };
    for &node in &nodes {
        let ((sx, sy), (ex, ey)) = regions.bounds(regions.sectorOf(node));
        for (x, y) in (sy..ey).flat_map(|y| (sx..ex).map(move |x| (x, y))) {
            if regions.at(x, y) == Some(node) {
                let i = area.index(x as i32, y as i32);
                area.tiles[i] = true;
            }
        }
    }
    area
}

/// Campo de fluxo (Flow Field) determinístico para um destino e domínio. A busca parte do destino e
/// só avança até onde alguém pergunta a direção: quem anda perto não paga pelo mapa inteiro.
#[derive(Clone, Debug)]
struct FlowField {
    distances: Vec<u32>,
    /// Fila circular da busca: os tiles a distância `d` ficam em `buckets[d % BUCKETS]`.
    buckets: [Vec<u32>; BUCKETS],
    /// Tiles na fila.
    pending: usize,
    /// Distâncias menores que esta já são definitivas.
    frontier: u32,
}

const INF: u32 = u32::MAX;
const CARDINAL_COST: u32 = 10;
const DIAGONAL_COST: u32 = 14;
const BUCKETS: usize = DIAGONAL_COST as usize + 1;

/// 8 direções em ordem determinística (cardeais primeiro, depois diagonais).
const NEIGHBORS: [(i32, i32, u32); 8] = [
    (1, 0, CARDINAL_COST),
    (-1, 0, CARDINAL_COST),
    (0, 1, CARDINAL_COST),
    (0, -1, CARDINAL_COST),
    (1, 1, DIAGONAL_COST),
    (1, -1, DIAGONAL_COST),
    (-1, 1, DIAGONAL_COST),
    (-1, -1, DIAGONAL_COST),
];

pub fn isDomainTilePassable(
    map: &MapGrid,
    blocked: &[bool],
    domain: MovementDomain,
    tx: u32,
    ty: u32,
) -> bool {
    if tx >= map.width || ty >= map.height {
        return false;
    }
    match domain {
        MovementDomain::Land => {
            let idx = (ty * map.width + tx) as usize;
            map.isPassableTile(tx, ty) && !blocked.get(idx).copied().unwrap_or(false)
        }
        MovementDomain::Naval => map.tile(tx, ty) == Some(TerrainType::Water),
        MovementDomain::Air => true,
        MovementDomain::Amphibious => {
            map.tile(tx, ty) == Some(TerrainType::Water) || isDomainTilePassable(map, blocked, MovementDomain::Land, tx, ty)
        }
    }
}

impl FlowField {
    fn new(area: &Area, ends: &[(i32, i32)]) -> Self {
        let mut field =
            Self { distances: vec![INF; area.tiles.len()], buckets: Default::default(), pending: 0, frontier: 0 };
        for &(x, y) in ends {
            if area.at(x, y) {
                field.push(area.index(x, y) as u32, 0);
            }
        }
        field
    }

    fn push(&mut self, tile: u32, distance: u32) {
        self.distances[tile as usize] = distance;
        self.buckets[distance as usize % BUCKETS].push(tile);
        self.pending += 1;
    }

    /// Avança a busca até a distância de `tile` ser definitiva, ou até não haver mais aonde ir.
    fn settle(&mut self, area: &Area, tile: usize) {
        let w = area.width;
        while self.pending > 0 && self.frontier <= self.distances[tile] {
            let distance = self.frontier;
            // Os vizinhos ficam a 10 ou 14 daqui: nunca voltam para este mesmo balde.
            let mut bucket = std::mem::take(&mut self.buckets[distance as usize % BUCKETS]);
            self.pending -= bucket.len();
            for current in bucket.drain(..) {
                if self.distances[current as usize] != distance {
                    continue; // Já alcançado por um caminho mais curto.
                }
                let (x, y) = (area.x0 + current as i32 % w, area.y0 + current as i32 / w);
                for (dx, dy, cost) in NEIGHBORS {
                    let next = (current as i32 + dy * w + dx) as u32;
                    if area.canStep(x, y, dx, dy) && distance + cost < self.distances[next as usize] {
                        self.push(next, distance + cost);
                    }
                }
            }
            self.buckets[distance as usize % BUCKETS] = bucket;
            self.frontier += 1;
        }
    }

    /// Passo que mais aproxima do destino; `(0, 0)` no próprio destino ou sem caminho.
    fn directionAt(&mut self, area: &Area, tx: u32, ty: u32) -> (i8, i8) {
        let (x, y) = (tx as i32, ty as i32);
        let tile = area.index(x, y);
        self.settle(area, tile);
        // Todo vizinho mais próximo que este tile também já é definitivo.
        let mut bestDist = self.distances[tile];
        let mut bestDir = (0, 0);
        for (dx, dy, _) in NEIGHBORS {
            if !area.canStep(x, y, dx, dy) {
                continue;
            }
            let dist = self.distances[area.index(x + dx, y + dy)];
            if dist < bestDist {
                bestDist = dist;
                bestDir = (dx as i8, dy as i8);
            }
        }
        bestDir
    }
}

/// Cache determinístico de flow fields, invalidado quando construções mudam o bloqueio.
///
/// Não há limite fixo de campos: um limite menor que o número de destinos em uso faria cada unidade
/// expulsar o campo da outra e recalcular tudo a cada tick. Saem só os que ninguém usa mais.
#[derive(Clone, Debug, Default)]
pub struct FlowFieldCache {
    tick: u64,
    passable: Vec<Passable>,
}

/// Ticks sem uso até um campo ser descartado.
const FIELD_LIFETIME: u64 = 20;

impl FlowFieldCache {
    /// Descarta os campos parados. Chamar uma vez por tick, antes de mover as unidades.
    pub fn beginTick(&mut self) {
        self.tick += 1;
        for passable in &mut self.passable {
            passable.prune(self.tick);
        }
    }

    /// O chão pedido, em dia com as construções e as fronteiras.
    fn ground(&mut self, ground: Ground) -> &mut Passable {
        let avoid = ground.avoidRivalsOf.map(|(me, _)| me);
        let found = self.passable.iter().position(|p| p.domain == ground.domain && p.avoidRivalsOf == avoid);
        let index = found.unwrap_or_else(|| {
            self.passable.push(Passable::new(ground));
            self.passable.len() - 1
        });
        let passable = &mut self.passable[index];
        passable.refresh(ground);
        passable
    }

    /// Tile mais próximo de `from`, em passos, que `wanted` aceita e aonde dá para chegar. Se nenhum
    /// deles passar em `preferred`, fica com o mais próximo dos aceitos. Nos mapas grandes, a distância é
    /// medida de região em região.
    pub fn nearestReachable(
        &mut self,
        ground: Ground,
        from: (u32, u32),
        wanted: impl Fn((u32, u32)) -> bool,
        preferred: impl Fn((u32, u32)) -> bool,
    ) -> Option<(u32, u32)> {
        let Passable { area: passable, regions, .. } = self.ground(ground);
        if let Some(regions) = regions {
            return nearestByRegion(passable, regions, from, wanted, preferred);
        }
        let w = passable.width;
        let mut seen = vec![false; passable.tiles.len()];
        seen[(from.1 as i32 * w + from.0 as i32) as usize] = true;
        let mut open = VecDeque::from([(from.0 as i32, from.1 as i32)]);
        let mut fallback = None;
        while let Some((x, y)) = open.pop_front() {
            let tile = (x as u32, y as u32);
            if wanted(tile) {
                if preferred(tile) {
                    return Some(tile);
                }
                fallback = fallback.or(Some(tile));
            }
            for (dx, dy, _) in NEIGHBORS {
                if passable.canStep(x, y, dx, dy) {
                    let next = &mut seen[((y + dy) * w + x + dx) as usize];
                    if !*next {
                        *next = true;
                        open.push_back((x + dx, y + dy));
                    }
                }
            }
        }
        fallback
    }

    /// Se, andando no máximo `steps` tiles a partir de `from`, dá para pisar num tile que `wanted` aceita.
    pub fn reachesWithin(
        &mut self,
        ground: Ground,
        from: (u32, u32),
        steps: i32,
        wanted: impl Fn((u32, u32)) -> bool,
    ) -> bool {
        let passable = &self.ground(ground).area;
        let (cx, cy) = (from.0 as i32, from.1 as i32);
        let side = 2 * steps + 1;
        let mut seen = vec![false; (side * side) as usize];
        seen[(steps * side + steps) as usize] = true;
        let mut open = VecDeque::from([(cx, cy, 0)]);
        while let Some((x, y, walked)) = open.pop_front() {
            if wanted((x as u32, y as u32)) {
                return true;
            }
            if walked == steps {
                continue;
            }
            for (dx, dy, _) in NEIGHBORS {
                if passable.canStep(x, y, dx, dy) {
                    let next = &mut seen[((y + dy - cy + steps) * side + x + dx - cx + steps) as usize];
                    if !*next {
                        *next = true;
                        open.push_back((x + dx, y + dy, walked + 1));
                    }
                }
            }
        }
        false
    }

    /// Direção a seguir em `from` para chegar a `target`.
    pub fn direction(&mut self, ground: Ground, target: (u32, u32), from: (u32, u32)) -> (i8, i8) {
        let tick = self.tick;
        self.ground(ground).direction(target, from, tick)
    }
}

fn nearestByRegion(
    area: &Area,
    regions: &RegionMap,
    from: (u32, u32),
    wanted: impl Fn((u32, u32)) -> bool,
    preferred: impl Fn((u32, u32)) -> bool,
) -> Option<(u32, u32)> {
    // Quem está num tile fora do chão, dentro do território que evita, sai pelos vizinhos.
    let around = NEIGHBORS.iter().filter(|(dx, dy, _)| area.canStep(from.0 as i32, from.1 as i32, *dx, *dy));
    let starts: Vec<u32> = match regions.at(from.0, from.1) {
        Some(node) => vec![node],
        None => around
            .filter_map(|&(dx, dy, _)| regions.at(from.0.wrapping_add_signed(dx), from.1.wrapping_add_signed(dy)))
            .collect(),
    };
    let away = |(x, y): (u32, u32)| (x.abs_diff(from.0).pow(2) + y.abs_diff(from.1).pow(2), y, x);
    let (mut found, mut fallback) = (None, None);
    regions.spread(&starts, |node| {
        let ((x0, y0), (x1, y1)) = regions.bounds(regions.sectorOf(node));
        let tiles: Vec<(u32, u32)> = (y0..y1)
            .flat_map(|y| (x0..x1).map(move |x| (x, y)))
            .filter(|&tile| wanted(tile) && regions.at(tile.0, tile.1) == Some(node))
            .collect();
        found = tiles.iter().copied().filter(|&tile| preferred(tile)).min_by_key(|&tile| away(tile));
        fallback = fallback.or_else(|| tiles.iter().copied().min_by_key(|&tile| away(tile)));
        found.is_some()
    });
    found.or(fallback)
}

pub fn snapWalkable(map: &MapGrid, blocked: &[bool], pos: Vec2Fx) -> Vec2Fx {
    snapDomainWalkable(map, blocked, MovementDomain::Land, pos)
}

pub fn snapDomainWalkable(
    map: &MapGrid,
    blocked: &[bool],
    domain: MovementDomain,
    pos: Vec2Fx,
) -> Vec2Fx {
    let clamped = map.clampPoint(pos);
    if domain == MovementDomain::Air {
        return clamped;
    }
    let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, map.width.saturating_sub(1) as i32) as u32;
    let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, map.height.saturating_sub(1) as i32) as u32;
    if isDomainTilePassable(map, blocked, domain, tx, ty) {
        return clamped;
    }

    let maxRadius = map.width.max(map.height) as i32;
    for r in 1..=maxRadius.min(20) {
        let mut best: Option<(i32, u32, u32)> = None;
        for dy in -r..=r {
            for dx in -r..=r {
                if dx.abs().max(dy.abs()) != r {
                    continue;
                }
                let nx = tx as i32 + dx;
                let ny = ty as i32 + dy;
                if nx < 0 || ny < 0 || nx >= map.width as i32 || ny >= map.height as i32 {
                    continue;
                }
                let (ux, uy) = (nx as u32, ny as u32);
                if isDomainTilePassable(map, blocked, domain, ux, uy) {
                    let cand = (dx * dx + dy * dy, uy, ux);
                    if best.is_none_or(|b| cand < b) {
                        best = Some(cand);
                    }
                }
            }
        }
        if let Some((_, uy, ux)) = best {
            return Vec2Fx::tileCenter(ux, uy);
        }
    }
    clamped
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mapgen::MapKind;

    fn land<'a>(map: &'a MapGrid, blocked: &'a [bool]) -> Ground<'a> {
        Ground { version: 0, map, blocked, domain: MovementDomain::Land, avoidRivalsOf: None }
    }

    #[test]
    fn flowFieldRoutesAroundWall() {
        let map = MapGrid::new(12, 12);
        let mut blocked = vec![false; 12 * 12];
        for y in 0..10 {
            blocked[y * 12 + 6] = true;
        }
        let mut passable = Passable::new(land(&map, &blocked));
        let (mut cx, mut cy) = (2u32, 2u32);
        for _ in 0..40 {
            if (cx, cy) == (10, 2) {
                break;
            }
            let (dx, dy) = passable.direction((10, 2), (cx, cy), 0);
            assert_ne!((dx, dy), (0, 0), "caminho interrompido em ({cx}, {cy})");
            cx = (cx as i32 + i32::from(dx)) as u32;
            cy = (cy as i32 + i32::from(dy)) as u32;
            assert!(!blocked[(cy * 12 + cx) as usize], "atravessou parede!");
        }
        assert_eq!((cx, cy), (10, 2));
    }

    /// Uma cidade 3x3 atrás de um muro: o caminho contorna o muro até a borda do prédio.
    #[test]
    fn flowFieldReachesTheEdgeOfLargeBuildings() {
        let map = MapGrid::new(20, 20);
        let mut blocked = vec![false; 20 * 20];
        for y in 0..18 {
            blocked[y * 20 + 8] = true;
        }
        for (x, y) in (13..16).flat_map(|x| (4..7).map(move |y| (x, y))) {
            blocked[y * 20 + x] = true;
        }
        let mut passable = Passable::new(land(&map, &blocked));
        let (mut x, mut y) = (2i32, 5i32);
        for _ in 0..60 {
            let (dx, dy) = passable.direction((14, 5), (x as u32, y as u32), 0);
            (x, y) = (x + i32::from(dx), y + i32::from(dy));
            assert!(!blocked[(y * 20 + x) as usize]);
        }
        assert_eq!((x - 14).abs().max((y - 5).abs()), 2, "parou em ({x}, {y})");
    }

    /// Em mapas grandes a viagem vai de região em região: chega sempre, sem dar voltas, e um caminho não
    /// depende do que já estava no cache.
    #[test]
    fn longTripsAcrossRegionsArriveByAShortPath() {
        for (kind, seed) in [(MapKind::Highlands, 3), (MapKind::Rivers, 5), (MapKind::Plains, 1)] {
            let map = MapGrid::generate(kind, 256, 256, seed);
            let mut blocked = vec![false; 256 * 256];
            // Um muro comprido, com uma só passagem, no meio do caminho.
            for y in 20..230 {
                blocked[y * 256 + 128] = !(120..123).contains(&y);
            }
            let mut ground = land(&map, &blocked);
            let mut cache = FlowFieldCache::default();
            let exact = Area { x0: 0, y0: 0, width: 256, height: 256, tiles: Passable::tiles(ground) };
            let (mut walked, mut shortest) = (0, 0);
            for i in 0..24u32 {
                let spot = |n: u32| {
                    let pos = Vec2Fx::tileCenter(10 + n * 7919 % 236, 10 + n * 104_729 % 236);
                    let pos = snapWalkable(&map, &blocked, pos);
                    (pos.x.to_num::<u32>(), pos.y.to_num::<u32>())
                };
                let (from, target) = (spot(2 * i + 1), spot(2 * i + 2));
                let mut field = FlowField::new(&exact, &[(target.0 as i32, target.1 as i32)]);
                let start = exact.index(from.0 as i32, from.1 as i32);
                field.settle(&exact, start);
                if field.distances[start] == INF {
                    assert_eq!(cache.direction(ground, target, from), (0, 0), "{kind:?}: não há caminho");
                    continue;
                }
                let (mut at, mut length) = (from, 0);
                while at != target {
                    let direction = cache.direction(ground, target, at);
                    assert_eq!(direction, FlowFieldCache::default().direction(ground, target, at));
                    assert_ne!(direction, (0, 0), "{kind:?}: parou em {at:?} a caminho de {target:?}");
                    let (dx, dy) = (i32::from(direction.0), i32::from(direction.1));
                    assert!(exact.canStep(at.0 as i32, at.1 as i32, dx, dy));
                    at = (at.0.wrapping_add_signed(dx), at.1.wrapping_add_signed(dy));
                    length += if dx != 0 && dy != 0 { DIAGONAL_COST } else { CARDINAL_COST };
                    assert!(length <= 2 * field.distances[start] + 200, "{kind:?}: volta de {from:?} a {target:?}");
                }
                walked += length;
                shortest += field.distances[start];
            }
            assert!(walked * 100 <= shortest * 103, "{kind:?}: {walked} contra {shortest} do caminho exato");

            // Aberto o muro, o cache atualizado em parte leva ao mesmo lugar que um novo.
            let opened = vec![false; 256 * 256];
            ground = Ground { version: 1, blocked: &opened, ..ground };
            for y in (22..230).step_by(9) {
                let from = (100, y);
                let direction = cache.direction(ground, (200, 128), from);
                assert_eq!(direction, FlowFieldCache::default().direction(ground, (200, 128), from));
            }
        }
    }

    /// Muitos destinos ao mesmo tempo: nenhum campo em uso é descartado, os parados são.
    #[test]
    fn cacheKeepsEveryFieldInUse() {
        let map = MapGrid::new(32, 32);
        let blocked = vec![false; 32 * 32];
        let mut cache = FlowFieldCache::default();
        let ground = land(&map, &blocked);
        for _ in 0..60 {
            cache.beginTick();
            for i in 0..100 {
                let direction =
                    cache.direction(ground, (i % 32, i / 32), (31, 31));
                assert_ne!(direction, (0, 0));
            }
            assert_eq!(cache.passable[0].fields.len(), 100);
        }
        for _ in 0..=FIELD_LIFETIME {
            cache.beginTick();
        }
        assert!(cache.passable[0].fields.is_empty());
    }
}
