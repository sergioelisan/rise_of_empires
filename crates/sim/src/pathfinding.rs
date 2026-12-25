use crate::data::{FormationKind, MovementDomain};
use crate::map::{MapGrid, TerrainType};
use crate::math::{Fx, Vec2Fx};

/// Tiles que um domínio (`Land`/`Naval`) consegue pisar.
#[derive(Clone, Debug)]
struct Passable {
    width: u32,
    height: u32,
    domain: MovementDomain,
    tiles: Vec<bool>,
}

impl Passable {
    fn new(map: &MapGrid, blocked: &[bool], domain: MovementDomain) -> Self {
        let (width, height) = (map.width, map.height);
        let tiles = (0..height)
            .flat_map(|ty| (0..width).map(move |tx| (tx, ty)))
            .map(|(tx, ty)| isDomainTilePassable(map, blocked, domain, tx, ty))
            .collect();
        Self { width, height, domain, tiles }
    }

    fn at(&self, tx: i32, ty: i32) -> bool {
        tx >= 0
            && ty >= 0
            && tx < self.width as i32
            && ty < self.height as i32
            && self.tiles[(ty * self.width as i32 + tx) as usize]
    }

    /// Se dá para ir de `(x, y)` ao vizinho `(x + dx, y + dy)`, sem cortar quinas.
    fn canStep(&self, x: i32, y: i32, dx: i32, dy: i32) -> bool {
        self.at(x + dx, y + dy) && (dx == 0 || dy == 0 || (self.at(x + dx, y) && self.at(x, y + dy)))
    }
}

/// Campo de fluxo (Flow Field) determinístico para um destino e domínio. A busca parte do destino e
/// só avança até onde alguém pergunta a direção: quem anda perto não paga pelo mapa inteiro.
#[derive(Clone, Debug)]
struct FlowField {
    target: (u32, u32),
    domain: MovementDomain,
    lastUsed: u64,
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
    }
}

impl FlowField {
    fn new(passable: &Passable, target: (u32, u32)) -> Self {
        let (w, h) = (passable.width as i32, passable.height as i32);
        let mut field = Self {
            target,
            domain: passable.domain,
            lastUsed: 0,
            distances: vec![INF; (w * h) as usize],
            buckets: Default::default(),
            pending: 0,
            frontier: 0,
        };
        let (cx, cy) = (target.0 as i32, target.1 as i32);
        if cx >= w || cy >= h {
            return field;
        }
        // O centro de um prédio ou de uma mata fechada não tem vizinho livre: nesse caso o campo
        // parte do primeiro anel em volta do alvo que as unidades conseguem pisar.
        for r in 0..=w.max(h) {
            for dy in -r..=r {
                for dx in -r..=r {
                    if dx.abs().max(dy.abs()) == r && passable.at(cx + dx, cy + dy) {
                        field.push(((cy + dy) * w + cx + dx) as u32, 0);
                    }
                }
            }
            if field.pending > 0 {
                break;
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
    fn settle(&mut self, passable: &Passable, tile: usize) {
        let w = passable.width as i32;
        while self.pending > 0 && self.frontier <= self.distances[tile] {
            let distance = self.frontier;
            // Os vizinhos ficam a 10 ou 14 daqui: nunca voltam para este mesmo balde.
            let mut bucket = std::mem::take(&mut self.buckets[distance as usize % BUCKETS]);
            self.pending -= bucket.len();
            for current in bucket.drain(..) {
                if self.distances[current as usize] != distance {
                    continue; // Já alcançado por um caminho mais curto.
                }
                let (x, y) = (current as i32 % w, current as i32 / w);
                for (dx, dy, cost) in NEIGHBORS {
                    let next = ((y + dy) * w + x + dx) as u32;
                    if passable.canStep(x, y, dx, dy) && distance + cost < self.distances[next as usize] {
                        self.push(next, distance + cost);
                    }
                }
            }
            self.buckets[distance as usize % BUCKETS] = bucket;
            self.frontier += 1;
        }
    }

    /// Passo que mais aproxima do destino; `(0, 0)` no próprio destino ou sem caminho.
    fn directionAt(&mut self, passable: &Passable, tx: u32, ty: u32) -> (i8, i8) {
        let (x, y) = (tx as i32, ty as i32);
        if !passable.at(x, y) || (tx, ty) == self.target {
            return (0, 0);
        }
        let w = passable.width as i32;
        let tile = (y * w + x) as usize;
        self.settle(passable, tile);
        // Todo vizinho mais próximo que este tile também já é definitivo.
        let mut bestDist = self.distances[tile];
        let mut bestDir = (0, 0);
        for (dx, dy, _) in NEIGHBORS {
            if !passable.canStep(x, y, dx, dy) {
                continue;
            }
            let dist = self.distances[((y + dy) * w + x + dx) as usize];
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
    version: u64,
    tick: u64,
    passable: Vec<Passable>,
    fields: Vec<FlowField>,
}

/// Ticks sem uso até um campo ser descartado.
const FIELD_LIFETIME: u64 = 20;

impl FlowFieldCache {
    /// Descarta os campos parados. Chamar uma vez por tick, antes de mover as unidades.
    pub fn beginTick(&mut self) {
        self.tick += 1;
        let tick = self.tick;
        self.fields.retain(|f| f.lastUsed + FIELD_LIFETIME >= tick);
    }

    /// Direção a seguir em `from` para chegar a `target`.
    pub fn direction(
        &mut self,
        version: u64,
        map: &MapGrid,
        blocked: &[bool],
        domain: MovementDomain,
        target: (u32, u32),
        from: (u32, u32),
    ) -> (i8, i8) {
        if self.version != version {
            self.fields.clear();
            self.passable.clear();
            self.version = version;
        }
        let ground = self.passable.iter().position(|p| p.domain == domain).unwrap_or_else(|| {
            self.passable.push(Passable::new(map, blocked, domain));
            self.passable.len() - 1
        });
        let passable = &self.passable[ground];
        let index = self
            .fields
            .iter()
            .position(|f| f.target == target && f.domain == domain)
            .unwrap_or_else(|| {
                self.fields.push(FlowField::new(passable, target));
                self.fields.len() - 1
            });
        let field = &mut self.fields[index];
        field.lastUsed = self.tick;
        field.directionAt(passable, from.0, from.1)
    }
}

/// Calcula posições de destino em formação (`Box`, `Line`, `Wedge`) alinhadas à direção da marcha.
pub fn computeFormationTargets(
    map: &MapGrid,
    blocked: &[bool],
    domain: MovementDomain,
    count: usize,
    groupCenter: Vec2Fx,
    target: Vec2Fx,
    formation: FormationKind,
) -> Vec<Vec2Fx> {
    if count == 0 {
        return Vec::new();
    }
    if count == 1 {
        return vec![snapDomainWalkable(map, blocked, domain, target)];
    }

    let forward = {
        let d = (target - groupCenter).normalizeOrZero();
        if d == Vec2Fx::ZERO { Vec2Fx::fromInts(1, 0) } else { d }
    };
    let right = forward.perpendicular();
    let spacing = Fx::from_num(115) / Fx::from_num(100);

    let mut slots = Vec::with_capacity(count);
    match formation {
        FormationKind::Box => {
            let cols = integerSqrtCeil(count) as i32;
            let rows = ((count as i32) + cols - 1) / cols;
            for i in 0..count as i32 {
                let col = i % cols;
                let row = i / cols;
                let sideOff = Fx::from_num(col * 2 - (cols - 1)) / Fx::from_num(2) * spacing;
                let backOff = Fx::from_num(row * 2 - (rows - 1)) / Fx::from_num(2) * spacing;
                let pos = target + right * sideOff - forward * backOff;
                slots.push(snapDomainWalkable(map, blocked, domain, pos));
            }
        }
        FormationKind::Line => {
            let n = count as i32;
            for i in 0..n {
                let sideOff = Fx::from_num(i * 2 - (n - 1)) / Fx::from_num(2) * spacing;
                let pos = target + right * sideOff;
                slots.push(snapDomainWalkable(map, blocked, domain, pos));
            }
        }
        FormationKind::Wedge => {
            for i in 0..count {
                if i == 0 {
                    slots.push(snapDomainWalkable(map, blocked, domain, target));
                } else {
                    let rank = ((i + 1) / 2) as i32;
                    let sign = if i % 2 == 1 { 1 } else { -1 };
                    let sideOff = Fx::from_num(rank * sign) * spacing;
                    let backOff = Fx::from_num(rank) * spacing;
                    let pos = target + right * sideOff - forward * backOff;
                    slots.push(snapDomainWalkable(map, blocked, domain, pos));
                }
            }
        }
    }
    slots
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

fn integerSqrtCeil(n: usize) -> usize {
    let mut r = 1;
    while r * r < n {
        r += 1;
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flowFieldRoutesAroundWall() {
        let map = MapGrid::new(12, 12);
        let mut blocked = vec![false; 12 * 12];
        for y in 0..10 {
            blocked[y * 12 + 6] = true;
        }
        let passable = Passable::new(&map, &blocked, MovementDomain::Land);
        let mut field = FlowField::new(&passable, (10, 2));
        let (mut cx, mut cy) = (2u32, 2u32);
        for _ in 0..40 {
            if (cx, cy) == (10, 2) {
                break;
            }
            let (dx, dy) = field.directionAt(&passable, cx, cy);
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
        let passable = Passable::new(&map, &blocked, MovementDomain::Land);
        let mut field = FlowField::new(&passable, (14, 5));
        let (mut x, mut y) = (2i32, 5i32);
        for _ in 0..60 {
            let (dx, dy) = field.directionAt(&passable, x as u32, y as u32);
            (x, y) = (x + i32::from(dx), y + i32::from(dy));
            assert!(!blocked[(y * 20 + x) as usize]);
        }
        assert_eq!((x - 14).abs().max((y - 5).abs()), 2, "parou em ({x}, {y})");
    }

    /// Muitos destinos ao mesmo tempo: nenhum campo em uso é descartado, os parados são.
    #[test]
    fn cacheKeepsEveryFieldInUse() {
        let map = MapGrid::new(32, 32);
        let blocked = vec![false; 32 * 32];
        let mut cache = FlowFieldCache::default();
        for _ in 0..60 {
            cache.beginTick();
            for i in 0..100 {
                let direction =
                    cache.direction(0, &map, &blocked, MovementDomain::Land, (i % 32, i / 32), (31, 31));
                assert_ne!(direction, (0, 0));
            }
            assert_eq!(cache.fields.len(), 100);
        }
        for _ in 0..=FIELD_LIFETIME {
            cache.beginTick();
        }
        assert!(cache.fields.is_empty());
    }

    #[test]
    fn formationsProduceDistinctSlots() {
        let map = MapGrid::new(32, 32);
        let blocked = vec![false; 32 * 32];
        let origin = Vec2Fx::fromInts(5, 5);
        let dest = Vec2Fx::fromInts(20, 20);
        for form in [FormationKind::Box, FormationKind::Line, FormationKind::Wedge] {
            let slots = computeFormationTargets(
                &map,
                &blocked,
                MovementDomain::Land,
                5,
                origin,
                dest,
                form,
            );
            assert_eq!(slots.len(), 5);
            for i in 0..slots.len() {
                for j in (i + 1)..slots.len() {
                    assert_ne!(slots[i], slots[j]);
                }
            }
        }
    }
}
