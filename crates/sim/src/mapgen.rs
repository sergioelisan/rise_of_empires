//! Geração determinística dos mapas. Todo mapa sai com uma única massa de terra passável: nenhuma
//! civilização começa ilhada nem fechada por mata ou montanha.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

use serde::{Deserialize, Serialize};

use crate::map::{MapGrid, TerrainType, lerpFx};
use crate::math::{Fx, fxFromHundredths as hundredths};

/// Desenho geral do mapa. As duas capitais ficam sempre em quadrantes opostos.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MapKind {
    #[default]
    Plains,
    Rivers,
    Passes,
    Coast,
    InlandSea,
    Highlands,
}

impl MapKind {
    pub const ALL: [Self; 6] = [
        Self::Plains,
        Self::Rivers,
        Self::Passes,
        Self::Coast,
        Self::InlandSea,
        Self::Highlands,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Self::Plains => "Grandes Planícies",
            Self::Rivers => "Vale dos Rios",
            Self::Passes => "Passos da Cordilheira",
            Self::Coast => "Costa do Canal",
            Self::InlandSea => "Mar Interior",
            Self::Highlands => "Terras Altas",
        }
    }

    pub fn summary(self) -> &'static str {
        match self {
            Self::Plains => "Campo aberto com bosques e lagoas. Cidades por toda parte.",
            Self::Rivers => "Um grande rio separa os impérios. Três vaus largos o atravessam.",
            Self::Passes => "Uma serra corta o mapa. Quem domina os três passos domina a guerra.",
            Self::Coast => "Mar aberto a noroeste, ao alcance dos dois impérios.",
            Self::InlandSea => "Um mar no centro. Marche em volta ou cruze com a frota.",
            Self::Highlands => "Colinas, picos e matas, com vales ligando todas as regiões.",
        }
    }
}

/// Lado do mapa, sempre quadrado.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MapSize {
    Medium,
    #[default]
    Large,
    Huge,
}

impl MapSize {
    pub const ALL: [Self; 3] = [Self::Medium, Self::Large, Self::Huge];

    pub fn tiles(self) -> u32 {
        match self {
            Self::Medium => 96,
            Self::Large => 128,
            Self::Huge => 160,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Medium => "Médio",
            Self::Large => "Grande",
            Self::Huge => "Imenso",
        }
    }
}

/// Altura das estradas abertas pelo gerador e do terreno em volta das capitais.
const LEVEL: i32 = 60;
/// Raio, em tiles, das estradas abertas pelo gerador.
const ROAD_RADIUS: i32 = 3;
/// Regiões com menos espaço aberto que isso viram mata em vez de ganhar uma estrada.
const MIN_REGION: usize = 30;

/// Tiles onde as capitais dos jogadores 0 e 1 devem ficar.
pub fn capitalAnchors(width: u32, height: u32) -> [(u32, u32); 2] {
    [(width / 4, height * 3 / 4), (width * 3 / 4, height / 4)]
}

impl MapGrid {
    pub fn generate(kind: MapKind, width: u32, height: u32, seed: u64) -> Self {
        let mut draft = Draft::new(kind, width, height, seed);
        draft.classify();
        draft.connectRegions();
        draft.fillPockets();
        MapGrid::fromParts(width, height, seed, draft.heights, draft.tiles)
    }
}

/// Umidade (em centésimos) acima da qual a planície vira mata; quanto maior, menos floresta.
const WOODS: i32 = 66;

struct Draft {
    width: u32,
    height: u32,
    heights: Vec<Fx>,
    /// Umidade por tile: acima do limite vira mata.
    moisture: Vec<Fx>,
    /// Tiles que nunca viram mata (entorno das capitais e estradas).
    cleared: Vec<bool>,
    tiles: Vec<TerrainType>,
}

impl Draft {
    fn new(kind: MapKind, width: u32, height: u32, seed: u64) -> Self {
        let anchors = capitalAnchors(width, height);
        let mut heights = Vec::with_capacity(((width + 1) * (height + 1)) as usize);
        for vy in 0..=height {
            for vx in 0..=width {
                let (x, y) = (Fx::from_num(vx), Fx::from_num(vy));
                let raw = rawElevation(kind, width, height, seed, x, y);
                // Planície garantida em volta de cada capital, com transição suave.
                let near = anchors
                    .iter()
                    .map(|&(ax, ay)| length(x - Fx::from_num(ax), y - Fx::from_num(ay)))
                    .fold(Fx::from_num(1000), Fx::min);
                let wild = ramp(near, Fx::from_num(9), Fx::from_num(17));
                heights.push(lerpFx(hundredths(LEVEL), shapeElevation(raw), wild));
            }
        }

        let mut moisture = Vec::with_capacity((width * height) as usize);
        let mut cleared = Vec::with_capacity((width * height) as usize);
        for ty in 0..height {
            for tx in 0..width {
                let scale = Fx::from_num(10);
                let mut wet = fbmFx(
                    Fx::from_num(tx) / scale,
                    Fx::from_num(ty) / scale,
                    3,
                    seed ^ 0x517C_C1B7_2722_0A95,
                );
                let mut clear = false;
                for &(ax, ay) in &anchors {
                    let (dx, dy) = (tx as i32 - ax as i32, ty as i32 - ay as i32);
                    clear |= dx * dx + dy * dy <= 8 * 8;
                    // Dois bosques ao alcance da primeira madeireira.
                    for (gx, gy) in [(-10, -4), (6, 10)] {
                        if (dx - gx).pow(2) + (dy - gy).pow(2) <= 3 * 3 {
                            wet = Fx::ONE;
                        }
                    }
                }
                moisture.push(wet);
                cleared.push(clear);
            }
        }
        Self { width, height, heights, moisture, cleared, tiles: Vec::new() }
    }

    fn vertex(&self, vx: u32, vy: u32) -> usize {
        (vy * (self.width + 1) + vx) as usize
    }

    fn corners(&self, tx: u32, ty: u32) -> [usize; 4] {
        [
            self.vertex(tx, ty),
            self.vertex(tx + 1, ty),
            self.vertex(tx, ty + 1),
            self.vertex(tx + 1, ty + 1),
        ]
    }

    fn classify(&mut self) {
        let mut tiles = Vec::with_capacity((self.width * self.height) as usize);
        for ty in 0..self.height {
            for tx in 0..self.width {
                let h = self.corners(tx, ty).map(|i| self.heights[i]);
                let average = (h[0] + h[1] + h[2] + h[3]) / Fx::from_num(4);
                let low = h[0].min(h[1]).min(h[2]).min(h[3]);
                let high = h[0].max(h[1]).max(h[2]).max(h[3]);
                let i = (ty * self.width + tx) as usize;
                tiles.push(if average < MapGrid::SEA_LEVEL || low < -hundredths(3) {
                    TerrainType::Water
                } else if low <= MapGrid::SEA_LEVEL + hundredths(10) || average < hundredths(22) {
                    TerrainType::Sand
                } else if average >= hundredths(210) || high - low >= hundredths(95) {
                    TerrainType::Mountain
                } else if average >= hundredths(110) {
                    TerrainType::Hill
                } else if self.moisture[i] > hundredths(WOODS) && !self.cleared[i] {
                    TerrainType::Forest
                } else {
                    TerrainType::Grass
                });
            }
        }
        self.tiles = tiles;
    }

    /// Vizinhos nas quatro direções. O pathfinding só corta diagonais entre dois lados livres,
    /// então quatro direções bastam para saber o que é alcançável.
    fn neighbors(&self, i: usize) -> impl Iterator<Item = usize> + use<> {
        let (w, h) = (self.width as i32, self.height as i32);
        let (x, y) = (i as i32 % w, i as i32 / w);
        [(1, 0), (-1, 0), (0, 1), (0, -1)]
            .into_iter()
            .map(move |(dx, dy)| (x + dx, y + dy))
            .filter(move |&(nx, ny)| nx >= 0 && ny >= 0 && nx < w && ny < h)
            .map(move |(nx, ny)| (ny * w + nx) as usize)
    }

    /// Tiles no centro de um bloco 3x3 passável: por eles um exército passa, não só uma fila.
    fn openTiles(&self) -> Vec<bool> {
        let passable = |x: i32, y: i32| {
            x >= 0
                && y >= 0
                && x < self.width as i32
                && y < self.height as i32
                && self.tiles[(y * self.width as i32 + x) as usize].isPassable()
        };
        (0..self.tiles.len() as i32)
            .map(|i| {
                let (x, y) = (i % self.width as i32, i / self.width as i32);
                (-1..=1).all(|dy| (-1..=1).all(|dx| passable(x + dx, y + dy)))
            })
            .collect()
    }

    fn flood(&self, start: usize, allowed: &[bool], seen: &mut [bool]) -> Vec<usize> {
        let mut region = vec![start];
        seen[start] = true;
        let mut next = 0;
        while next < region.len() {
            for n in self.neighbors(region[next]) {
                if allowed[n] && !seen[n] {
                    seen[n] = true;
                    region.push(n);
                }
            }
            next += 1;
        }
        region
    }

    fn capitalTile(&self) -> usize {
        let [(x, y), _] = capitalAnchors(self.width, self.height);
        (y * self.width + x) as usize
    }

    /// Abre uma estrada larga de cada região isolada até a região da primeira capital.
    fn connectRegions(&mut self) {
        // Cada volta une ao menos uma região; o limite só protege contra um caso patológico.
        for _ in 0..200 {
            let open = self.openTiles();
            let mut seen = vec![false; open.len()];
            let main = self.flood(self.capitalTile(), &open, &mut seen);
            let mut mainMask = vec![false; open.len()];
            for &i in &main {
                mainMask[i] = true;
            }
            let isolated = (0..open.len()).find_map(|i| {
                if !open[i] || seen[i] {
                    return None;
                }
                let region = self.flood(i, &open, &mut seen);
                (region.len() >= MIN_REGION).then_some(region)
            });
            let Some(region) = isolated else { return };
            for tile in self.cheapestRoad(&region, &mainMask) {
                self.openRoad(tile);
            }
            self.classify();
        }
    }

    /// Caminho de menor obra entre `from` e a região principal: mata custa pouco, serra e mar muito.
    fn cheapestRoad(&self, from: &[usize], goal: &[bool]) -> Vec<usize> {
        let mut cost = vec![u32::MAX; self.tiles.len()];
        let mut previous = vec![usize::MAX; self.tiles.len()];
        let mut queue = BinaryHeap::new();
        for &i in from {
            cost[i] = 0;
            queue.push(Reverse((0, i)));
        }
        while let Some(Reverse((spent, i))) = queue.pop() {
            if spent > cost[i] {
                continue;
            }
            if goal[i] {
                let mut path = vec![i];
                while previous[path[path.len() - 1]] != usize::MAX {
                    path.push(previous[path[path.len() - 1]]);
                }
                return path;
            }
            for n in self.neighbors(i) {
                let step = match self.tiles[n] {
                    TerrainType::Sand | TerrainType::Grass | TerrainType::Hill => 1,
                    TerrainType::Forest => 2,
                    TerrainType::Mountain => 6,
                    TerrainType::Water => 9,
                };
                if spent + step < cost[n] {
                    cost[n] = spent + step;
                    previous[n] = i;
                    queue.push(Reverse((spent + step, n)));
                }
            }
        }
        Vec::new()
    }

    /// Aplaina e desmata em volta de um tile, com encostas suaves até o relevo original.
    fn openRoad(&mut self, tile: usize) {
        let (cx, cy) = (tile as i32 % self.width as i32, tile as i32 / self.width as i32);
        let slope = 4;
        let reach = ROAD_RADIUS + slope;
        for dy in -reach..=reach + 1 {
            for dx in -reach..=reach + 1 {
                let (x, y) = (cx + dx, cy + dy);
                if x < 0 || y < 0 || x > self.width as i32 || y > self.height as i32 {
                    continue;
                }
                // Distância do vértice às bordas do tile.
                let ring = (-dx).max(dx - 1).max(-dy).max(dy - 1).max(0);
                let i = self.vertex(x as u32, y as u32);
                let level = hundredths(LEVEL);
                // Limita o desnível por anel, o que nunca desfaz uma estrada já aberta.
                let slack = hundredths(35) * Fx::from_num((ring - ROAD_RADIUS).max(0));
                if ring < reach {
                    self.heights[i] = self.heights[i].clamp(level - slack, level + slack);
                }
                if ring <= ROAD_RADIUS && x < self.width as i32 && y < self.height as i32 {
                    self.cleared[(y * self.width as i32 + x) as usize] = true;
                }
            }
        }
    }

    /// Bolsões pequenos e sem saída viram mata, para nada nascer ou ser enviado para dentro deles.
    fn fillPockets(&mut self) {
        let passable: Vec<bool> = self.tiles.iter().map(|t| t.isPassable()).collect();
        let mut reached = vec![false; passable.len()];
        self.flood(self.capitalTile(), &passable, &mut reached);
        for i in 0..passable.len() {
            if !passable[i] || reached[i] {
                continue;
            }
            let (tx, ty) = (i as u32 % self.width, i as u32 / self.width);
            for corner in self.corners(tx, ty) {
                self.heights[corner] = self.heights[corner].max(hundredths(20));
            }
            self.tiles[i] = TerrainType::Forest;
        }
    }
}

/// Relevo bruto em `[0, 1]`: água abaixo de 0,32, planície até 0,54, colina até 0,64, serra acima.
fn rawElevation(kind: MapKind, width: u32, height: u32, seed: u64, x: Fx, y: Fx) -> Fx {
    let size = Fx::from_num(width.min(height));
    let half = hundredths(50);
    let noise = |scale: i32, octaves: u32, salt: u64| {
        let scale = Fx::from_num(scale);
        fbmFx(x / scale, y / scale, octaves, seed ^ salt) - half
    };
    let base = noise(22, 4, 0x1A2B_3C4D_5E6F_7081);
    // `across` cruza a diagonal que separa as capitais; `along` corre sobre ela, de 0 a 1.
    let (u, v) = (x / Fx::from_num(width), y / Fx::from_num(height));
    let across = (u - v) * size * hundredths(71);
    let along = (u + v) * half;
    let meander = noise(26, 2, 0x9E37_79B9_7F4A_7C15) * Fx::from_num(26);
    // 1 no centro de uma das três travessias, 0 fora delas.
    let crossing = || {
        [20, 50, 80]
            .into_iter()
            .zip(0i32..)
            .map(|(place, i)| {
                let jitter = (hashUnitFx(i, 7, seed) - half) * hundredths(12);
                let away = (along - hundredths(place) - jitter).abs() * size * hundredths(141);
                Fx::ONE - ramp(away, Fx::from_num(4), Fx::from_num(9))
            })
            .fold(Fx::ZERO, Fx::max)
    };
    let plain = hundredths(43);

    match kind {
        MapKind::Plains => plain + base * hundredths(62),
        MapKind::Rivers => {
            let land = hundredths(44) + base * hundredths(50);
            let bank = ramp((across + meander).abs(), Fx::from_num(2), Fx::from_num(7));
            let bed = lerpFx(hundredths(20), hundredths(35), crossing());
            lerpFx(bed, land, bank)
        }
        MapKind::Passes => {
            let land = plain + base * hundredths(50);
            let foot = ramp((across + meander).abs(), Fx::from_num(3), Fx::from_num(11));
            let ridge = lerpFx(hundredths(74) + base * hundredths(40), hundredths(48), crossing());
            lerpFx(ridge, land, foot)
        }
        MapKind::Coast => {
            let land = hundredths(44) + base * hundredths(62);
            let shore = along * size * hundredths(141) + meander * half;
            let inland = ramp(shore, size * hundredths(30), size * hundredths(42));
            lerpFx(hundredths(14), land, inland)
        }
        MapKind::InlandSea => {
            let land = hundredths(45) + base * hundredths(62);
            let toCenter = length((u - half) * size, (v - half) * size) + meander * half;
            let inland = ramp(toCenter, size * hundredths(14), size * hundredths(24));
            lerpFx(hundredths(12), land, inland)
        }
        MapKind::Highlands => {
            let ridge = Fx::ONE - noise(16, 3, 0x9E37_79B9_7F4A_7C15).abs() * Fx::from_num(5);
            hundredths(47) + base * hundredths(70) + ridge.max(Fx::ZERO) * hundredths(4)
        }
    }
}

/// Transforma o relevo bruto em elevação com planícies amplas, bacias e picos.
fn shapeElevation(raw: Fx) -> Fx {
    let sea = hundredths(32);
    let plainTop = hundredths(54);
    let hillTop = hundredths(64);
    if raw < sea {
        // Fundo da água: desce até ~ -1.3.
        -((sea - raw) / sea * hundredths(130))
    } else if raw < plainTop {
        // Planícies suaves: 0.0 .. 1.05.
        (raw - sea) / (plainTop - sea) * hundredths(105)
    } else if raw < hillTop {
        // Colinas: 1.05 .. 2.10.
        hundredths(105) + (raw - plainTop) / (hillTop - plainTop) * hundredths(105)
    } else {
        // Montanhas: sobe com inclinação acentuada de 2.10 até ~ 5.2.
        let t = ((raw - hillTop) / (Fx::ONE - hillTop)).clamp(Fx::ZERO, Fx::ONE);
        hundredths(210) + (t + t * t) * hundredths(155)
    }
}

fn length(x: Fx, y: Fx) -> Fx {
    (x * x + y * y).sqrt()
}

/// Transição suave de 0 (até `from`) a 1 (depois de `to`).
fn ramp(value: Fx, from: Fx, to: Fx) -> Fx {
    smoothFx(((value - from) / (to - from)).clamp(Fx::ZERO, Fx::ONE))
}

/// Ruído fractal (fBm) em ponto fixo, normalizado para `[0, 1]`.
fn fbmFx(x: Fx, y: Fx, octaves: u32, seed: u64) -> Fx {
    let mut total = Fx::ZERO;
    let mut amplitude = Fx::ONE;
    let mut frequency = Fx::ONE;
    let mut norm = Fx::ZERO;
    let two = Fx::from_num(2);

    for octave in 0..octaves {
        let octaveSeed = seed.wrapping_add(u64::from(octave).wrapping_mul(0x9E37_79B9_7F4A_7C15));
        total += valueNoiseFx(x * frequency, y * frequency, octaveSeed) * amplitude;
        norm += amplitude;
        amplitude /= two;
        frequency *= two;
    }

    if norm > Fx::ZERO { total / norm } else { Fx::ZERO }
}

/// Ruído de valor 2D em ponto fixo com interpolação suave, em `[0, 1]`.
fn valueNoiseFx(x: Fx, y: Fx, seed: u64) -> Fx {
    let x0 = x.floor().to_num::<i32>();
    let y0 = y.floor().to_num::<i32>();
    let fx = smoothFx(x - Fx::from_num(x0));
    let fy = smoothFx(y - Fx::from_num(y0));

    let n00 = hashUnitFx(x0, y0, seed);
    let n10 = hashUnitFx(x0 + 1, y0, seed);
    let n01 = hashUnitFx(x0, y0 + 1, seed);
    let n11 = hashUnitFx(x0 + 1, y0 + 1, seed);

    let top = lerpFx(n00, n10, fx);
    let bottom = lerpFx(n01, n11, fx);
    lerpFx(top, bottom, fy)
}

fn smoothFx(t: Fx) -> Fx {
    t * t * (Fx::from_num(3) - Fx::from_num(2) * t)
}

/// Hash determinístico `(x, y, seed) -> [0, 1)` usando os 32 bits fracionários de `I32F32`.
fn hashUnitFx(x: i32, y: i32, seed: u64) -> Fx {
    let mut h = seed
        ^ (x as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15)
        ^ (y as u64).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    h = (h ^ (h >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    h = (h ^ (h >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    h ^= h >> 31;
    // Bits altos no intervalo [0, 2^32) viram diretamente fração em [0, 1).
    Fx::from_bits((h >> 32) as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    const SEEDS: std::ops::Range<u64> = 1..13;

    fn everyMap(mut check: impl FnMut(MapGrid, String)) {
        for kind in MapKind::ALL {
            for size in MapSize::ALL {
                for seed in SEEDS {
                    let n = size.tiles();
                    let map = MapGrid::generate(kind, n, n, seed);
                    check(map, format!("{kind:?} {size:?} semente {seed}"));
                }
            }
        }
    }

    /// Distância em passos a partir de `start`, só por tiles aceitos.
    fn distances(map: &MapGrid, start: (u32, u32), accept: impl Fn(u32, u32) -> bool) -> Vec<u32> {
        let w = map.width;
        let mut out = vec![u32::MAX; (w * map.height) as usize];
        out[(start.1 * w + start.0) as usize] = 0;
        let mut queue = std::collections::VecDeque::from([start]);
        while let Some((x, y)) = queue.pop_front() {
            let next = out[(y * w + x) as usize] + 1;
            for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let (nx, ny) = (x.wrapping_add_signed(dx), y.wrapping_add_signed(dy));
                if nx < w && ny < map.height && accept(nx, ny) {
                    let i = (ny * w + nx) as usize;
                    if out[i] == u32::MAX {
                        out[i] = next;
                        queue.push_back((nx, ny));
                    }
                }
            }
        }
        out
    }

    fn isOpen(map: &MapGrid, x: u32, y: u32) -> bool {
        x > 0 && y > 0 && (0..9).all(|i| map.isPassableTile(x + i % 3 - 1, y + i / 3 - 1))
    }

    #[test]
    fn sameSeedGivesIdenticalMapAndSeedsDiffer() {
        for kind in MapKind::ALL {
            let [a, b, c] = [42, 42, 43].map(|seed| MapGrid::generate(kind, 96, 96, seed));
            assert_eq!(a.heights(), b.heights());
            assert_eq!(a.tiles(), b.tiles());
            assert_ne!(a.heights(), c.heights());
        }
    }

    #[test]
    fn everyPassableTileIsReachable() {
        everyMap(|map, name| {
            let [start, _] = capitalAnchors(map.width, map.height);
            let reach = distances(&map, start, |x, y| map.isPassableTile(x, y));
            for (i, tile) in map.tiles().iter().enumerate() {
                assert!(!tile.isPassable() || reach[i] != u32::MAX, "{name}: tile {i} isolado");
            }
        });
    }

    #[test]
    fn capitalsAreLinkedByRoadsAnArmyCanUse() {
        everyMap(|map, name| {
            let [a, b] = capitalAnchors(map.width, map.height);
            let reach = distances(&map, a, |x, y| isOpen(&map, x, y));
            assert_ne!(reach[(b.1 * map.width + b.0) as usize], u32::MAX, "{name}");
        });
    }

    /// Conta lugares para cidades (3x3 livre, com campo em volta e fronteiras sem sobreposição)
    /// mais perto de cada capital que da adversária.
    #[test]
    fn eachEmpireHasRoomForManyCities() {
        everyMap(|map, name| {
            let anchors = capitalAnchors(map.width, map.height);
            let far = anchors.map(|a| distances(&map, a, |x, y| map.isPassableTile(x, y)));
            let mut cities: [Vec<(u32, u32)>; 2] = anchors.map(|a| vec![a]);
            for y in 4..map.height - 4 {
                for x in 4..map.width - 4 {
                    let i = (y * map.width + x) as usize;
                    let near = usize::from(far[1][i] < far[0][i]);
                    let land = (0..81).filter(|k| map.isPassableTile(x + k % 9 - 4, y + k / 9 - 4));
                    let apart = |&(cx, cy): &(u32, u32)| cx.abs_diff(x).pow(2) + cy.abs_diff(y).pow(2) >= 16 * 16;
                    if isOpen(&map, x, y) && land.count() >= 55 && cities.iter().flatten().all(apart) {
                        cities[near].push((x, y));
                    }
                }
            }
            let wanted = match map.width { 96 => 4, 128 => 7, _ => 11 };
            for side in &cities {
                assert!(side.len() >= wanted, "{name}: {} e {} cidades", cities[0].len(), cities[1].len());
            }
        });
    }

    #[test]
    fn everyMapHasForestNearCapitalsAndMixedTerrain() {
        everyMap(|map, name| {
            for (ax, ay) in capitalAnchors(map.width, map.height) {
                let near = (0..29 * 29)
                    .filter(|k| map.tile(ax + k % 29 - 14, ay + k / 29 - 14) == Some(TerrainType::Forest));
                assert!(near.count() >= 20, "{name}: falta mata perto da capital");
            }
            // Mata em bosques, sem tomar o campo aberto.
            let land = map.tiles().len() - map.countTerrain(TerrainType::Water);
            let share = map.countTerrain(TerrainType::Forest) * 100 / land;
            assert!((4..=20).contains(&share), "{name}: {share}% de mata");
            for kind in [TerrainType::Water, TerrainType::Sand, TerrainType::Grass, TerrainType::Hill] {
                assert!(map.countTerrain(kind) > 0, "{name}: sem {kind:?}");
            }
        });
    }

    /// `ROE_PRINT_MAPS=1 cargo test -p roeSim printMaps -- --nocapture` desenha os mapas no terminal.
    #[test]
    fn printMaps() {
        if std::env::var_os("ROE_PRINT_MAPS").is_none() {
            return;
        }
        for kind in MapKind::ALL {
            let map = MapGrid::generate(kind, 128, 128, 42);
            println!("\n{}", kind.label());
            for y in (0..128).step_by(3) {
                let row: String = (0..128).step_by(2).map(|x| match map.tile(x, y).unwrap() {
                    TerrainType::Water => '~',
                    TerrainType::Sand => ':',
                    TerrainType::Grass => '.',
                    TerrainType::Forest => 'f',
                    TerrainType::Hill => 'n',
                    TerrainType::Mountain => 'M',
                }).collect();
                println!("{row}");
            }
        }
    }
}
