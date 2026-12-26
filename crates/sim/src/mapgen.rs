//! Geração determinística dos mapas. Todo mapa sai com uma única massa de terra passável: nenhuma
//! civilização começa ilhada nem fechada por mata ou montanha.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

use serde::{Deserialize, Serialize};

use crate::map::{MapGrid, MapSite, TerrainType, lerpFx};
use crate::sites::scatterSites;
use crate::math::Fx;
use crate::presets::{Relief, plannedSites};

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
    // Pré-definidos (ver `presets.rs`).
    GreatPlain,
    Continent,
    Archipelago,
    Desert,
    Tundra,
    Tropical,
    Colonial,
}

impl MapKind {
    /// Os que a semente sorteia.
    pub const RANDOM: [Self; 6] = [
        Self::Plains,
        Self::Rivers,
        Self::Passes,
        Self::Coast,
        Self::InlandSea,
        Self::Highlands,
    ];

    /// Os que são sempre iguais, com lugares e recursos conhecidos.
    pub const PRESETS: [Self; 7] = [
        Self::GreatPlain,
        Self::Continent,
        Self::Archipelago,
        Self::Desert,
        Self::Tundra,
        Self::Tropical,
        Self::Colonial,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Self::Plains => "Grandes Planícies",
            Self::Rivers => "Vale dos Rios",
            Self::Passes => "Passos da Cordilheira",
            Self::Coast => "Costa do Canal",
            Self::InlandSea => "Mar Interior",
            Self::Highlands => "Terras Altas",
            Self::GreatPlain => "Grande Planície",
            Self::Continent => "Continente",
            Self::Archipelago => "Arquipélago",
            Self::Desert => "Deserto",
            Self::Tundra => "Tundra",
            Self::Tropical => "Floresta Tropical",
            Self::Colonial => "Colonial",
        }
    }

    pub fn summary(self) -> &'static str {
        match self {
            Self::Plains => "Campo aberto com bosques e lagoas. Cidades por toda parte.",
            Self::Rivers => "Um grande rio corta o mapa. Poucos vaus largos o atravessam.",
            Self::Passes => "Uma serra corta o mapa. Quem domina os passos domina a guerra.",
            Self::Coast => "Mar aberto a noroeste, para quem quiser lutar com navios.",
            Self::InlandSea => "Um mar no centro. Marche em volta ou cruze com a frota.",
            Self::Highlands => "Colinas, picos e matas, com vales ligando todas as regiões.",
            Self::GreatPlain => "Terra firme de ponta a ponta, sem mar nem lagoas. Nada separa os impérios.",
            Self::Continent => "Uma ilha gigante cercada pelo oceano, com todos os impérios nela.",
            Self::Archipelago => "Cada império na própria ilha, e outras sem dono pelo caminho. Com um Estaleiro, as tropas cruzam o mar.",
            Self::Desert => "Areia, cactos e palmeiras. A madeira é escassa: os oásis valem uma guerra.",
            Self::Tundra => "Solo sob a neve, lagos gelados e pinheiros brancos entre montanhas.",
            Self::Tropical => "Mata fechada e rios por toda parte. As tropas atravessam os rios a pé, mas devagar.",
            Self::Colonial => "Os impérios dividem uma terra. Do outro lado do mar há outra, maior. Com um Estaleiro, as tropas chegam lá.",
        }
    }
}

/// Quanto de algo o mapa tem.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Level {
    Low,
    #[default]
    Normal,
    High,
}

/// Opções avançadas dos mapas aleatórios. Os pré-definidos as ignoram.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(default)]
pub struct MapOptions {
    pub water: Level,
    pub wood: Level,
    pub iron: Level,
    /// Oceano em volta de todo o mapa.
    pub ocean: bool,
    /// Cada império na própria ilha.
    pub islands: bool,
}

impl MapOptions {
    /// Quanto muda a umidade a partir da qual há mata, em centésimos.
    pub(crate) fn woodShift(self) -> i32 {
        match self.wood {
            Level::Low => 9,
            Level::Normal => 0,
            Level::High => -9,
        }
    }
}

/// Tudo que define um mapa, fora os lugares das capitais: o mesmo plano dá sempre o mesmo mapa.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct MapPlan {
    pub kind: MapKind,
    /// Lado do mapa, em tiles.
    pub side: u32,
    pub seed: u64,
    #[serde(default)]
    pub options: MapOptions,
}

impl MapPlan {
    /// O relevo planejado, se o mapa é pré-definido ou de ilhas.
    fn relief(&self) -> Option<Relief> {
        (self.kind.isPreset() || self.options.islands)
            .then(|| Relief::new(self.kind, self.side, self.side, self.seed, self.options))
    }

    /// Tiles onde as capitais de `players` impérios devem ficar, na ordem dos jogadores.
    pub fn startSites(&self, players: usize) -> Vec<(u32, u32)> {
        match self.relief() {
            Some(relief) => plannedSites(&relief, players),
            None => balancedSites(&Terrain::of(self), players),
        }
    }

    /// O mapa com as capitais em `sites` (ver `startSites`): em volta de cada uma há planície, mata e ferro. Os
    /// pré-definidos são os mesmos para qualquer semente e qualquer número de impérios.
    pub fn generate(&self, sites: &[(u32, u32)]) -> MapGrid {
        let side = self.side;
        let (draft, seed) = match self.relief() {
            Some(relief) => (Draft::planned(&relief, side, side), relief.seed),
            None => (Draft::new(&Terrain::of(self), sites), self.seed),
        };
        let mut map = draft.finish(seed, self.kind);
        map.plan = Some(*self);
        // Os pré-definidos já têm os lugares dos recursos exclusivos e das cidades independentes.
        if !self.kind.isPreset() {
            map.sites = scatterSites(&map, sites);
        }
        map
    }
}

/// Lado do mapa, sempre quadrado.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MapSize {
    #[default]
    Small,
    Medium,
    Large,
    Huge,
}

impl MapSize {
    pub const ALL: [Self; 4] = [Self::Small, Self::Medium, Self::Large, Self::Huge];

    pub fn tiles(self) -> u32 {
        match self {
            Self::Small => 128,
            Self::Medium => 256,
            Self::Large => 512,
            Self::Huge => 1024,
        }
    }

    /// Quantos oponentes cabem numa partida: todos precisam de terra para crescer, e o jogo, de rodar num celular.
    pub fn maxOpponents(self) -> usize {
        match self {
            Self::Small => 3,
            Self::Medium => 5,
            Self::Large => 7,
            Self::Huge => 9,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Small => "Pequeno",
            Self::Medium => "Médio",
            Self::Large => "Grande",
            Self::Huge => "Imenso",
        }
    }
}

/// O mesmo que `fxFromHundredths`, em conta de 64 bits: o gerador a faz milhões de vezes.
pub(crate) const fn hundredths(value: i32) -> Fx {
    Fx::from_bits(((value as i64) << 32) / 100)
}

/// `value / divisor`, também em 64 bits.
pub(crate) fn over(value: Fx, divisor: i32) -> Fx {
    Fx::from_bits(value.to_bits() / i64::from(divisor))
}

/// Altura das estradas abertas pelo gerador e do terreno em volta das capitais.
const LEVEL: i32 = 60;
/// Raio, em tiles, das estradas abertas pelo gerador.
const ROAD_RADIUS: i32 = 3;
/// Até onde vão as encostas das estradas.
const ROAD_REACH: i32 = ROAD_RADIUS + 4;
/// Regiões com menos espaço aberto que isso viram mata em vez de ganhar uma estrada.
const MIN_REGION: usize = 30;

/// Montanha de ferro de cada capital: deslocamento em tiles, para o lado de fora do mapa, e raio.
const HOME_PEAK: i32 = 10;
pub(crate) const PEAK_RADIUS: i32 = 3;

/// Tiles onde as capitais dos jogadores 0 e 1 devem ficar numa partida de dois.
pub fn capitalAnchors(width: u32, height: u32) -> [(u32, u32); 2] {
    [(width / 4, height * 3 / 4), (width * 3 / 4, height / 4)]
}

/// Os lugares das capitais num mapa sem opções avançadas (ver `MapPlan::startSites`).
pub fn startSites(kind: MapKind, width: u32, height: u32, seed: u64, players: usize) -> Vec<(u32, u32)> {
    MapPlan { kind, side: width.min(height), seed, options: MapOptions::default() }.startSites(players)
}

/// O relevo de um mapa sem plano: o do tipo, mudado pelas opções avançadas.
#[derive(Clone, Copy)]
struct Terrain {
    kind: MapKind,
    width: u32,
    height: u32,
    seed: u64,
    options: MapOptions,
}

impl Terrain {
    fn of(plan: &MapPlan) -> Self {
        Self { kind: plan.kind, width: plan.side, height: plan.side, seed: plan.seed, options: plan.options }
    }

    /// Relevo bruto, na escala de `rawElevation`.
    fn raw(&self, x: Fx, y: Fx) -> Fx {
        let raw = rawElevation(self.kind, self.width, self.height, self.seed, x, y);
        // A água começa em 0,32: aproxima as baixadas da planície, ou as afunda.
        let raw = match self.options.water {
            Level::Normal => raw,
            Level::Low => raw.max(raw + (hundredths(44) - raw) * hundredths(55)),
            Level::High => raw.min(raw - (hundredths(43) - raw) * hundredths(75)),
        };
        if !self.options.ocean {
            return raw;
        }
        let half = |side: u32| Fx::from_num(side) / Fx::from_num(2);
        let (u, v) = ((x - half(self.width)) / half(self.width), (y - half(self.height)) / half(self.height));
        let square = |v: Fx| v * v;
        // A costa fica entre um círculo e um quadrado, recortada pelo ruído.
        let round = (square(square(u)) + square(square(v))).sqrt().sqrt();
        let bays = fbmFx(x / half(self.width) * Fx::from_num(4), y / half(self.height) * Fx::from_num(4), 3, self.seed ^ 0x0CEA) - hundredths(50);
        let inland = (hundredths(88) + bays * hundredths(16) - round) * half(self.width);
        lerpFx(hundredths(12), raw, ramp(inland, -Fx::ONE, Fx::from_num(6)))
    }
}

/// A terra do mapa em quadrados, para medir a parte de cada império.
struct Plots {
    /// Lado de um quadrado, em tiles.
    plot: i32,
    /// Quadrados de cada lado do mapa.
    side: i32,
    /// Quanto vale um quadrado para quem quer se expandir: 2 no campo, 1 na colina, 0 onde não se passa.
    worth: Vec<i32>,
}

impl Plots {
    fn new(terrain: &Terrain) -> Self {
        let plot = if terrain.width > 512 { 16 } else { 8 };
        let side = terrain.width as i32 / plot;
        let worth = (0..side * side)
            .map(|i| {
                // Quatro amostras: basta metade de terra para passar.
                let levels = [(1, 1), (3, 1), (1, 3), (3, 3)].map(|(dx, dy)| {
                    terrain.raw(Fx::from_num(i % side * plot + dx * plot / 4), Fx::from_num(i / side * plot + dy * plot / 4))
                });
                let land = levels.iter().filter(|raw| (hundredths(33)..hundredths(64)).contains(*raw)).count();
                let field = levels.iter().filter(|raw| (hundredths(34)..hundredths(56)).contains(*raw)).count();
                if land < 2 { 0 } else { 1 + i32::from(field >= 3) }
            })
            .collect();
        Self { plot, side, worth }
    }

    fn at(&self, (x, y): (i32, i32)) -> i32 {
        let (px, py) = (x / self.plot, y / self.plot);
        if px < 0 || py < 0 || px >= self.side || py >= self.side { 0 } else { self.worth[(py * self.side + px) as usize] }
    }

    /// Campo aberto em volta de um lugar, em quadrados.
    fn openness(&self, (x, y): (i32, i32)) -> i32 {
        (0..25).map(|i| self.at((x + (i % 5 - 2) * self.plot, y + (i / 5 - 2) * self.plot))).sum()
    }

    /// A terra a que cada capital chega antes das outras, andando.
    fn shares(&self, sites: &[(i32, i32)]) -> Vec<i32> {
        let mut shares = vec![0; sites.len()];
        let mut owner = vec![usize::MAX; self.worth.len()];
        let mut open = std::collections::VecDeque::new();
        for (i, &(x, y)) in sites.iter().enumerate() {
            let plot = (y / self.plot * self.side + x / self.plot) as usize;
            owner[plot] = i;
            open.push_back(plot as i32);
        }
        while let Some(plot) = open.pop_front() {
            let who = owner[plot as usize];
            shares[who] += self.worth[plot as usize];
            let (px, py) = (plot % self.side, plot / self.side);
            for (nx, ny) in [(px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)] {
                if nx < 0 || ny < 0 || nx >= self.side || ny >= self.side {
                    continue;
                }
                let next = (ny * self.side + nx) as usize;
                if owner[next] == usize::MAX && self.worth[next] > 0 {
                    owner[next] = who;
                    open.push_back(next as i32);
                }
            }
        }
        shares
    }
}

/// Espalha as capitais para que todos tenham terra parecida para crescer. Começa numa volta ao mapa por igual e
/// afasta ou aproxima uma de cada vez, enquanto isso aumentar a parte de quem tem menos.
fn balancedSites(terrain: &Terrain, players: usize) -> Vec<(u32, u32)> {
    let size = terrain.width.min(terrain.height) as i32;
    if size < 128 {
        // Só nos testes: mapas pequenos demais para medir assim.
        return capitalAnchors(terrain.width, terrain.height).into_iter().take(players).collect();
    }
    let plots = Plots::new(terrain);
    let plot = plots.plot;
    let count = players as i32;
    let side = size * 6 / 10;
    let (low, high) = ((size - side) / 2, (size + side) / 2);
    // Metade da distância que teriam se a volta fosse em linha reta.
    let least = if players == 2 { size / 2 } else { (4 * side / count * 6 / 10).max(44 * size / 128 * 4 / count.max(4)) };
    let border = size / 9;
    let around = |walked: i32| {
        let along = walked % side;
        match walked / side % 4 {
            0 => (low + along, high),
            1 => (high, high - along),
            2 => (high - along, low),
            _ => (low, low + along),
        }
    };
    let allowed = |sites: &[(i32, i32)], i: usize, (x, y): (i32, i32)| {
        [x, y, size - x, size - y].iter().all(|&d| d >= border)
            && plots.at((x, y)) > 0
            && sites.iter().enumerate().all(|(j, &(ox, oy))| j == i || (x - ox).pow(2) + (y - oy).pow(2) >= least * least)
    };
    // A menor parte, a diferença entre a maior e a menor, e o campo em volta de quem tem menos campo.
    let score = |sites: &[(i32, i32)]| {
        let shares = plots.shares(sites);
        let (poorest, richest) = (shares.iter().min().copied().unwrap_or(0), shares.iter().max().copied().unwrap_or(0));
        let open = sites.iter().map(|&s| plots.openness(s)).min().unwrap_or(0);
        3 * poorest - richest + open.min(36) * plots.side / 8
    };
    let mut best: Option<(i32, Vec<(i32, i32)>)> = None;
    for turn in 0..4 {
        let mut sites: Vec<(i32, i32)> = (0..count).map(|i| around(i * 4 * side / count + turn * side / 4)).collect();
        // Quem caiu no mar ou numa serra vai para a terra mais próxima.
        for i in 0..sites.len() {
            let (x, y) = sites[i];
            let spots = (-12..=12).flat_map(|dy| (-12..=12).map(move |dx| (dx, dy)));
            let near = spots.filter(|&(dx, dy)| allowed(&sites[..i], i, (x + dx * plot, y + dy * plot)));
            let near = near.max_by_key(|&(dx, dy)| (plots.openness((x + dx * plot, y + dy * plot)).min(36) - (dx * dx + dy * dy), dx, dy));
            let (dx, dy) = near.unwrap_or((0, 0));
            sites[i] = (x + dx * plot, y + dy * plot);
        }
        let mut now = score(&sites);
        for reach in [size / 10, size / 20, plot] {
            for _ in 0..8 {
                let mut improved = false;
                for i in 0..sites.len() {
                    let (x, y) = sites[i];
                    for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)] {
                        let spot = (x + dx * reach, y + dy * reach);
                        if !allowed(&sites, i, spot) {
                            continue;
                        }
                        let before = std::mem::replace(&mut sites[i], spot);
                        let then = score(&sites);
                        if then > now {
                            (now, improved) = (then, true);
                            break;
                        }
                        sites[i] = before;
                    }
                }
                if !improved {
                    break;
                }
            }
        }
        if best.as_ref().is_none_or(|(score, _)| now > *score) {
            best = Some((now, sites));
        }
    }
    best.map_or(Vec::new(), |(_, sites)| sites).into_iter().map(|(x, y)| (x as u32, y as u32)).collect()
}

/// Para que lado do mapa fica a borda mais próxima da capital, em cada eixo.
pub(crate) fn outward(width: u32, height: u32, (ax, ay): (u32, u32)) -> (i32, i32) {
    let side = |at: u32, length: u32| if at * 2 < length { -1 } else { 1 };
    (side(ax, width), side(ay, height))
}

impl MapGrid {
    /// O mapa de uma partida de dois.
    pub fn generate(kind: MapKind, width: u32, height: u32, seed: u64) -> Self {
        Self::generateFor(kind, width, height, seed, &capitalAnchors(width, height))
    }

    /// O mapa sem opções avançadas, com as capitais em `sites` (ver `MapPlan::generate`).
    pub fn generateFor(kind: MapKind, width: u32, height: u32, seed: u64, sites: &[(u32, u32)]) -> Self {
        if kind.isPreset() {
            return MapPlan { kind, side: width.min(height), seed, options: MapOptions::default() }.generate(sites);
        }
        let terrain = Terrain { kind, width, height, seed, options: MapOptions::default() };
        let mut map = Draft::new(&terrain, sites).finish(seed, kind);
        map.sites = scatterSites(&map, sites);
        map
    }
}

/// Umidade (em centésimos) acima da qual a planície vira mata; quanto maior, menos floresta.
pub(crate) const WOODS: i32 = 66;

pub(crate) struct Draft {
    pub(crate) width: u32,
    pub(crate) height: u32,
    pub(crate) heights: Vec<Fx>,
    /// Umidade por tile: acima de `woods` vira mata.
    pub(crate) moisture: Vec<Fx>,
    pub(crate) woods: Fx,
    /// Tiles que nunca viram mata (entorno das capitais e estradas).
    pub(crate) cleared: Vec<bool>,
    /// Montanhas de ferro das capitais, que as estradas contornam.
    pub(crate) homePeaks: Vec<(i32, i32)>,
    /// Lugar da primeira capital, de onde se mede o que é alcançável.
    pub(crate) start: (u32, u32),
    /// O mar separa terras de propósito: nenhuma estrada passa por cima dele.
    pub(crate) keepsSea: bool,
    /// Tiles de rio raso; vazio nos mapas sem eles.
    pub(crate) river: Vec<bool>,
    pub(crate) sites: Vec<MapSite>,
    pub(crate) tiles: Vec<TerrainType>,
}

/// Memória de `cheapestRoad`, reaproveitada entre as estradas: num mapa grande, a maioria delas é curta.
struct RoadSearch {
    cost: Vec<u32>,
    previous: Vec<usize>,
    /// Tiles com custo, para limpar só eles.
    reached: Vec<usize>,
    seen: Vec<bool>,
}

impl RoadSearch {
    fn new(tiles: usize) -> Self {
        Self { cost: vec![u32::MAX; tiles], previous: vec![usize::MAX; tiles], reached: Vec::new(), seen: vec![false; tiles] }
    }
}

impl Draft {
    fn new(terrain: &Terrain, anchors: &[(u32, u32)]) -> Self {
        let &Terrain { width, height, seed, options, .. } = terrain;
        let peaks = peakSites(terrain, anchors);
        let homePeaks = &peaks[..anchors.len()];
        let mut heights = Vec::with_capacity(((width + 1) * (height + 1)) as usize);
        for vy in 0..=height {
            for vx in 0..=width {
                let (x, y) = (Fx::from_num(vx), Fx::from_num(vy));
                let raw = terrain.raw(x, y);
                // Planície garantida em volta de cada capital, com transição suave.
                let near = anchors
                    .iter()
                    .map(|&(ax, ay)| length(x - Fx::from_num(ax), y - Fx::from_num(ay)))
                    .fold(Fx::from_num(1000), Fx::min);
                let wild = ramp(near, Fx::from_num(9), Fx::from_num(17));
                heights.push(lerpFx(hundredths(LEVEL), shapeElevation(raw), wild));
            }
        }
        raisePeaks(&mut heights, width, height, seed, &peaks);

        let mut moisture = Vec::with_capacity((width * height) as usize);
        let mut cleared = Vec::with_capacity((width * height) as usize);
        for ty in 0..height {
            for tx in 0..width {
                let mut wet = fbmFx(
                    over(Fx::from_num(tx), 10),
                    over(Fx::from_num(ty), 10),
                    3,
                    seed ^ 0x517C_C1B7_2722_0A95,
                );
                // Sem mata encostada na montanha das capitais: ali vão as minas.
                let mut clear = homePeaks
                    .iter()
                    .any(|&(px, py)| (tx as i32 - px).pow(2) + (ty as i32 - py).pow(2) <= 8 * 8);
                for &(ax, ay) in anchors {
                    let (dx, dy) = (tx as i32 - ax as i32, ty as i32 - ay as i32);
                    clear |= dx * dx + dy * dy <= 8 * 8;
                    // Dois bosques ao alcance da primeira madeireira.
                    for (gx, gy) in [(-10, -4), (6, 10)] {
                        // Do lado oposto ao da montanha de ferro.
                        let (gx, gy) = match outward(width, height, (ax, ay)) {
                            (-1, -1) => (gx, -gy),
                            (1, 1) => (-gx, gy),
                            _ => (gx, gy),
                        };
                        if (dx - gx).pow(2) + (dy - gy).pow(2) <= 3 * 3 {
                            wet = Fx::ONE;
                        }
                    }
                }
                moisture.push(wet);
                cleared.push(clear);
            }
        }
        let homePeaks = homePeaks.to_vec();
        Self {
            width,
            height,
            heights,
            moisture,
            woods: hundredths(WOODS + options.woodShift()),
            cleared,
            homePeaks,
            start: anchors[0],
            keepsSea: false,
            river: Vec::new(),
            sites: Vec::new(),
            tiles: Vec::new(),
        }
    }

    /// Decide o terreno de cada tile, liga as regiões e fecha o mapa.
    fn finish(mut self, seed: u64, kind: MapKind) -> MapGrid {
        self.classify();
        let mainland = self.connectRegions();
        self.fillPockets(mainland);
        self.digRivers();
        let mut map = MapGrid::fromParts(self.width, self.height, seed, kind.climate(), self.heights, self.tiles);
        map.sites = self.sites;
        map
    }

    fn vertex(&self, vx: u32, vy: u32) -> usize {
        (vy * (self.width + 1) + vx) as usize
    }

    pub(crate) fn corners(&self, tx: u32, ty: u32) -> [usize; 4] {
        [
            self.vertex(tx, ty),
            self.vertex(tx + 1, ty),
            self.vertex(tx, ty + 1),
            self.vertex(tx + 1, ty + 1),
        ]
    }

    /// Terreno de um tile, pelas alturas e pela umidade dele.
    fn terrainAt(&self, tx: u32, ty: u32) -> TerrainType {
        let h = self.corners(tx, ty).map(|i| self.heights[i]);
        let average = (h[0] + h[1] + h[2] + h[3]) / Fx::from_num(4);
        let low = h[0].min(h[1]).min(h[2]).min(h[3]);
        let high = h[0].max(h[1]).max(h[2]).max(h[3]);
        let i = (ty * self.width + tx) as usize;
        if self.river.get(i) == Some(&true) {
            TerrainType::River
        } else if average < MapGrid::SEA_LEVEL || low < -hundredths(3) {
            TerrainType::Water
        } else if low <= MapGrid::SEA_LEVEL + hundredths(10) || average < hundredths(22) {
            TerrainType::Sand
        } else if average >= hundredths(210) || high - low >= hundredths(95) {
            TerrainType::Mountain
        } else if average >= hundredths(110) {
            TerrainType::Hill
        } else if self.moisture[i] > self.woods && !self.cleared[i] {
            TerrainType::Forest
        } else {
            TerrainType::Grass
        }
    }

    fn classify(&mut self) {
        self.tiles = (0..self.width * self.height).map(|i| self.terrainAt(i % self.width, i / self.width)).collect();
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

    /// Se o tile é o centro de um bloco 3x3 passável: por ele um exército passa, não só uma fila.
    fn isOpen(&self, i: usize) -> bool {
        let (w, h) = (self.width as i32, self.height as i32);
        let (x, y) = (i as i32 % w, i as i32 / w);
        x > 0 && y > 0 && x < w - 1 && y < h - 1
            && (-1..=1).all(|dy| (-1..=1).all(|dx| self.tiles[((y + dy) * w + x + dx) as usize].isPassable()))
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
        let (x, y) = self.start;
        (y * self.width + x) as usize
    }

    /// Abre uma estrada larga de cada região isolada até a região da primeira capital e devolve os tiles que ela
    /// alcança. Nos mapas em que o mar separa terras, cada uma tem a própria região principal.
    fn connectRegions(&mut self) -> Vec<bool> {
        let mut open: Vec<bool> = (0..self.tiles.len()).map(|i| self.isOpen(i)).collect();
        // Região principal, e os tiles das demais que já foram vistas e são pequenas demais.
        let mut main = vec![false; open.len()];
        self.flood(self.capitalTile(), &open, &mut main);
        let mut small = vec![false; open.len()];
        let mut search = RoadSearch::new(open.len());
        // Cada volta une ao menos uma região; o limite só protege contra um caso patológico.
        let mut roads = 200 * (open.len() / (128 * 128)).max(1);
        let mut next = 0;
        while next < open.len() && roads > 0 {
            let i = next;
            next += 1;
            if !open[i] || main[i] || small[i] {
                continue;
            }
            let region = self.flood(i, &open, &mut small);
            // Uma clareira reservada nunca é pequena demais.
            let reserved = |s: &MapSite| region.contains(&((s.tile.1 * self.width + s.tile.0) as usize));
            if region.len() < MIN_REGION && !self.sites.iter().any(reserved) {
                continue;
            }
            for &tile in &region {
                small[tile] = false;
            }
            next = i;
            roads -= 1;
            // Só muda o entorno da estrada: o resto do mapa fica como estava.
            let road = self.cheapestRoad(&region, &main, &mut search);
            if road.is_empty() {
                // Outra terra, do outro lado do mar.
                region.iter().for_each(|&tile| main[tile] = true);
                continue;
            }
            let mut around = Vec::new();
            for &tile in &road {
                self.openRoad(tile);
                around.extend(self.around(tile, ROAD_REACH + 1));
            }
            around.sort_unstable();
            around.dedup();
            for &tile in &around {
                self.tiles[tile] = self.terrainAt(tile as u32 % self.width, tile as u32 / self.width);
            }
            let mut touched: Vec<usize> = around.iter().flat_map(|&tile| self.around(tile, 1)).collect();
            touched.sort_unstable();
            touched.dedup();
            let mut cut = false;
            for &tile in &touched {
                open[tile] = self.isOpen(tile);
                cut |= main[tile] && !open[tile];
            }
            if cut {
                // A encosta da obra fechou um tile da região principal, que pode ter se partido.
                main.fill(false);
                small.fill(false);
                self.flood(self.capitalTile(), &open, &mut main);
                next = 0;
                continue;
            }
            for &tile in &touched {
                if open[tile] && !main[tile] && self.neighbors(tile).any(|n| main[n]) {
                    self.flood(tile, &open, &mut main);
                }
            }
            // Um bolsão pequeno que a obra alargou volta a ser candidato.
            for &tile in &touched {
                if open[tile] && !main[tile] {
                    let mut seen = std::mem::take(&mut search.seen);
                    let pocket = self.flood(tile, &open, &mut seen);
                    for &tile in &pocket {
                        seen[tile] = false;
                        small[tile] = false;
                        next = next.min(tile);
                    }
                    search.seen = seen;
                }
            }
        }
        main
    }

    /// Tiles do mapa a até `reach` de `tile`, em quadrado.
    fn around(&self, tile: usize, reach: i32) -> impl Iterator<Item = usize> + use<> {
        let (w, h) = (self.width as i32, self.height as i32);
        let (x, y) = (tile as i32 % w, tile as i32 / w);
        ((y - reach).max(0)..=(y + reach).min(h - 1))
            .flat_map(move |ty| ((x - reach).max(0)..=(x + reach).min(w - 1)).map(move |tx| (ty * w + tx) as usize))
    }

    /// Caminho de menor obra entre `from` e a região principal: mata custa pouco, serra e mar muito.
    fn cheapestRoad(&self, from: &[usize], goal: &[bool], search: &mut RoadSearch) -> Vec<usize> {
        let RoadSearch { cost, previous, reached, .. } = search;
        for i in reached.drain(..) {
            cost[i] = u32::MAX;
            previous[i] = usize::MAX;
        }
        let mut queue = BinaryHeap::new();
        for &i in from {
            cost[i] = 0;
            reached.push(i);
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
                    TerrainType::Water if self.keepsSea => continue,
                    TerrainType::Sand | TerrainType::Grass | TerrainType::Hill | TerrainType::River => 1,
                    TerrainType::Forest => 2,
                    TerrainType::Mountain => 6,
                    TerrainType::Water => 9,
                };
                let (x, y) = (n as i32 % self.width as i32, n as i32 / self.width as i32);
                let mined = self.homePeaks.iter().any(|&(px, py)| (x - px).pow(2) + (y - py).pow(2) <= 10 * 10);
                let step = if mined { step + 30 } else { step };
                if spent + step < cost[n] {
                    cost[n] = spent + step;
                    previous[n] = i;
                    reached.push(n);
                    queue.push(Reverse((spent + step, n)));
                }
            }
        }
        Vec::new()
    }

    /// Aplaina e desmata em volta de um tile, com encostas suaves até o relevo original.
    fn openRoad(&mut self, tile: usize) {
        let (cx, cy) = (tile as i32 % self.width as i32, tile as i32 / self.width as i32);
        let reach = ROAD_REACH;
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
    fn fillPockets(&mut self, mainland: Vec<bool>) {
        let passable: Vec<bool> = self.tiles.iter().map(|t| t.isPassable()).collect();
        let mut reached = vec![false; passable.len()];
        self.flood(self.capitalTile(), &passable, &mut reached);
        for i in 0..passable.len() {
            if self.keepsSea && mainland[i] && passable[i] && !reached[i] {
                self.flood(i, &passable, &mut reached);
            }
        }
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

/// Ergue uma montanha em cada ponto de `peaks`.
pub(crate) fn raisePeaks(heights: &mut [Fx], width: u32, height: u32, seed: u64, peaks: &[(i32, i32)]) {
    // Além do sopé e do tanto que o ruído o empurra, a montanha não muda nada.
    let reach = PEAK_RADIUS + 4;
    for &(px, py) in peaks {
        for vy in (py - reach).max(0)..=(py + reach).min(height as i32) {
            for vx in (px - reach).max(0)..=(px + reach).min(width as i32) {
                let (x, y) = (Fx::from_num(vx), Fx::from_num(vy));
                // Contorno irregular: o ruído empurra a encosta para dentro e para fora.
                let wobble = valueNoiseFx(x / Fx::from_num(3), y / Fx::from_num(3), seed ^ 0xD6E8_FEB8_6659_FD93);
                let away = length(x - Fx::from_num(px), y - Fx::from_num(py)) + (wobble - hundredths(50)) * Fx::from_num(2);
                let foot = Fx::from_num(PEAK_RADIUS);
                let rise = Fx::ONE - ramp(away, foot, foot + Fx::from_num(3));
                let level = &mut heights[vy as usize * (width as usize + 1) + vx as usize];
                *level = (*level).max(lerpFx(*level, hundredths(270), rise));
            }
        }
    }
}

/// Centros das montanhas garantidas: uma por capital, onde sempre dá para abrir minas de ferro, e,
/// nos mapas sem serras próprias, pares espelhados no campo aberto para os impérios disputarem.
fn peakSites(terrain: &Terrain, anchors: &[(u32, u32)]) -> Vec<(i32, i32)> {
    let &Terrain { kind, width, height, seed, options } = terrain;
    let (w, h) = (width as i32, height as i32);
    let mirror = |(x, y): (i32, i32)| (w - x, h - y);
    let edge = PEAK_RADIUS + 3;
    let mut sites: Vec<(i32, i32)> = anchors
        .iter()
        .map(|&at| {
            let (sx, sy) = outward(width, height, at);
            ((at.0 as i32 + sx * HOME_PEAK).clamp(edge, w - edge), (at.1 as i32 + sy * HOME_PEAK).clamp(edge, h - edge))
        })
        .collect();
    let levelAt = |(x, y): (i32, i32)| {
        shapeElevation(terrain.raw(Fx::from_num(x), Fx::from_num(y)))
    };
    let place = |attempt: i32, salt: i32, from: i32, side: i32| {
        from + (hashUnitFx(attempt, salt, seed) * Fx::from_num(side)).to_num::<i32>()
    };
    let far = |(px, py): (i32, i32), (x, y): (i32, i32), gap: i32| (px - x).pow(2) + (py - y).pow(2) >= gap * gap;
    // Em terra firme, longe das capitais, das outras montanhas e do próprio reflexo.
    let clear = |site: (i32, i32), sites: &[(i32, i32)]| {
        [site, mirror(site)].into_iter().all(|spot| {
            levelAt(spot) >= hundredths(30)
                && anchors.iter().all(|&(ax, ay)| far((ax as i32, ay as i32), spot, 20))
                && sites.iter().all(|&other| far(other, spot, 18))
                && far(mirror(spot), spot, 18)
        })
    };

    if w <= BASE_SIDE {
        if matches!(kind, MapKind::Passes | MapKind::Highlands) {
            return sites;
        }
        let pairs = match options.iron {
            Level::Low => 1,
            Level::Normal => (w / 48) as usize,
            Level::High => (w / 24) as usize,
        };
        for attempt in 0..60 {
            if sites.len() >= anchors.len() + 2 * pairs {
                break;
            }
            let site = (place(attempt, 11, edge, w - 2 * edge), place(attempt, 13, edge, h - 2 * edge));
            if clear(site, &sites) {
                sites.extend([site, mirror(site)]);
            }
        }
        return sites;
    }

    // Num mapa grande, as cidades ficam longe da capital e o sorteio deixaria regiões inteiras sem ferro:
    // cada quadrado que ainda não tem serra ganha uma montanha.
    let square = if options.iron == Level::High { 40 } else { 64 };
    for (row, column) in (0..h / square / 2).flat_map(|row| (0..w / square).map(move |column| (row, column))) {
        let (x0, y0) = (column * square, row * square);
        let rocky = (0..64).filter(|i| levelAt((x0 + 4 + i % 8 * 8, y0 + 4 + i / 8 * 8)) >= hundredths(220)).count() >= 2;
        let spots = (0..24).map(|attempt| {
            let n = (row * w / square + column) * 24 + attempt;
            (place(n, 11, x0 + edge, square - 2 * edge), place(n, 13, y0 + edge, square - 2 * edge))
        });
        // Com pouco ferro, um sorteio deixa a maioria dos quadrados sem.
        let skipped = options.iron == Level::Low && hashUnitFx(row * w / square + column, 17, seed) < hundredths(60);
        if let Some(site) = spots.into_iter().find(|&site| !rocky && !skipped && clear(site, &sites)) {
            sites.extend([site, mirror(site)]);
        }
    }
    sites
}

/// Lado do mapa para o qual o relevo foi desenhado. Os maiores ampliam rios, serras e mares.
const BASE_SIDE: i32 = 128;

/// Relevo bruto em `[0, 1]`: água abaixo de 0,32, planície até 0,54, colina até 0,64, serra acima.
pub(crate) fn rawElevation(kind: MapKind, width: u32, height: u32, seed: u64, x: Fx, y: Fx) -> Fx {
    let size = Fx::from_num(width.min(height));
    let half = hundredths(50);
    let noise = |scale: i32, octaves: u32, salt: u64| {
        fbmFx(over(x, scale), over(y, scale), octaves, seed ^ salt) - half
    };
    // O contorno dos rios, serras e costas cresce com o mapa; a largura deles, menos, para seguirem
    // atravessáveis por um exército.
    let growth = (size / Fx::from_num(BASE_SIDE)).max(Fx::ONE);
    let spread = growth.sqrt();
    let wide = |tiles: i32| Fx::from_num(tiles) * spread;
    let mut base = noise(22, 4, 0x1A2B_3C4D_5E6F_7081);
    if growth > Fx::ONE {
        // Regiões inteiras mais altas ou mais baixas, para um mapa grande não ser todo igual.
        base += noise((spread * Fx::from_num(56)).to_num(), 2, 0x3C6E_F372_FE94_F82B) * hundredths(55);
    }
    // `across` cruza a diagonal que separa as capitais; `along` corre sobre ela, de 0 a 1.
    let (u, v) = (over(x, width as i32), over(y, height as i32));
    let across = (u - v) * size * hundredths(71);
    let along = (u + v) * half;
    let turns = Fx::from_num(26) * growth;
    let meander = (fbmFx(x / turns, y / turns, 2, seed ^ 0x9E37_79B9_7F4A_7C15) - half) * turns;
    // 1 no centro de uma das travessias, 0 fora delas. São três, e mais duas a cada vez que o mapa dobra.
    let steps = 2 + 2 * growth.to_num::<u32>().ilog2() as i32;
    let crossing = || {
        (0..=steps)
            .map(|i| {
                let place = 20 + 60 * i / steps;
                let jitter = (hashUnitFx(i, 7, seed) - half) * hundredths(24) / Fx::from_num(steps);
                let away = (along - hundredths(place) - jitter).abs() * size * hundredths(141);
                Fx::ONE - ramp(away, wide(4), wide(9))
            })
            .fold(Fx::ZERO, Fx::max)
    };
    let plain = hundredths(43);

    match kind {
        MapKind::Plains => plain + base * hundredths(62),
        MapKind::Rivers => {
            let land = hundredths(44) + base * hundredths(50);
            let bank = ramp((across + meander).abs(), wide(2), wide(7));
            if bank == Fx::ONE {
                return land;
            }
            let bed = lerpFx(hundredths(20), hundredths(35), crossing());
            lerpFx(bed, land, bank)
        }
        MapKind::Passes => {
            let land = plain + base * hundredths(50);
            let foot = ramp((across + meander).abs(), wide(3), wide(11));
            if foot == Fx::ONE {
                return land;
            }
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
        _ => unreachable!("os mapas pré-definidos têm relevo próprio"),
    }
}

/// Transforma o relevo bruto em elevação com planícies amplas, bacias e picos.
pub(crate) fn shapeElevation(raw: Fx) -> Fx {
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

pub(crate) fn length(x: Fx, y: Fx) -> Fx {
    (x * x + y * y).sqrt()
}

/// Transição suave de 0 (até `from`) a 1 (depois de `to`).
pub(crate) fn ramp(value: Fx, from: Fx, to: Fx) -> Fx {
    smoothFx(((value - from) / (to - from)).clamp(Fx::ZERO, Fx::ONE))
}

/// Ruído fractal (fBm) em ponto fixo, normalizado para `[0, 1]`.
pub(crate) fn fbmFx(x: Fx, y: Fx, octaves: u32, seed: u64) -> Fx {
    let mut total = Fx::ZERO;
    let mut amplitude = Fx::ONE;
    let mut frequency = Fx::ONE;
    let mut norm = Fx::ZERO;
    for octave in 0..octaves {
        let octaveSeed = seed.wrapping_add(u64::from(octave).wrapping_mul(0x9E37_79B9_7F4A_7C15));
        total += valueNoiseFx(x * frequency, y * frequency, octaveSeed) * amplitude;
        norm += amplitude;
        amplitude >>= 1;
        frequency <<= 1;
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
pub(crate) fn hashUnitFx(x: i32, y: i32, seed: u64) -> Fx {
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

    /// `check` recebe o mapa, os lugares das capitais e um nome para as mensagens.
    fn everyMap(check: impl Fn(MapGrid, &[(u32, u32)], String) + Sync) {
        let check = &check;
        std::thread::scope(|scope| {
            for kind in MapKind::RANDOM {
                scope.spawn(move || {
                    for size in MapSize::ALL {
                        // Um mapa dezesseis vezes maior já traz de tudo: menos sementes bastam.
                        for seed in SEEDS.take(match size { MapSize::Small => 12, MapSize::Medium => 6, _ => 2 }) {
                            let n = size.tiles();
                            // Partidas de dois, a mais cheia e, revezando, uma do meio.
                            let most = size.maxOpponents() + 1;
                            for players in [2, 3 + seed as usize % (most - 3), most] {
                                let sites = startSites(kind, n, n, seed, players);
                                let map = MapGrid::generateFor(kind, n, n, seed, &sites);
                                check(map, &sites, format!("{kind:?} {size:?} semente {seed}, {players} impérios"));
                            }
                        }
                    }
                });
            }
        });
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
        for kind in MapKind::RANDOM {
            let [a, b, c] = [42, 42, 43].map(|seed| MapGrid::generate(kind, 96, 96, seed));
            assert_eq!(a.heights(), b.heights());
            assert_eq!(a.tiles(), b.tiles());
            assert_ne!(a.heights(), c.heights());
        }
    }

    /// Ninguém nasce colado em outro império nem na borda do mapa.
    #[test]
    fn capitalsKeepTheirDistance() {
        everyMap(|map, sites, name| {
            let least = match map.width { 128 => 44, 256 => 60, 512 => 90, _ => 145 };
            for (i, &(x, y)) in sites.iter().enumerate() {
                assert!([x, y, map.width - x, map.height - y].iter().all(|&d| d >= 14), "{name}: {x},{y} na borda");
                for &(ox, oy) in &sites[..i] {
                    let away = (x.abs_diff(ox).pow(2) + y.abs_diff(oy).pow(2)).isqrt();
                    assert!(away >= least, "{name}: capitais a {away} tiles");
                }
            }
        });
    }

    #[test]
    fn everyPassableTileIsReachable() {
        everyMap(|map, sites, name| {
            let reach = distances(&map, sites[0], |x, y| map.isPassableTile(x, y));
            for (i, tile) in map.tiles().iter().enumerate() {
                assert!(!tile.isPassable() || reach[i] != u32::MAX, "{name}: tile {i} isolado");
            }
        });
    }

    #[test]
    fn capitalsAreLinkedByRoadsAnArmyCanUse() {
        everyMap(|map, sites, name| {
            let reach = distances(&map, sites[0], |x, y| isOpen(&map, x, y));
            for site in sites {
                assert_ne!(reach[(site.1 * map.width + site.0) as usize], u32::MAX, "{name}");
            }
        });
    }

    /// Conta lugares para cidades (3x3 livre, com campo em volta e fronteiras sem sobreposição)
    /// mais perto de cada capital que das adversárias.
    #[test]
    fn eachEmpireHasRoomForManyCities() {
        everyMap(|map, sites, name| {
            let far: Vec<_> = sites.iter().map(|&a| distances(&map, a, |x, y| map.isPassableTile(x, y))).collect();
            let mut cities: Vec<Vec<(u32, u32)>> = sites.iter().map(|&a| vec![a]).collect();
            for y in 4..map.height - 4 {
                for x in 4..map.width - 4 {
                    let i = (y * map.width + x) as usize;
                    let near = (0..sites.len()).min_by_key(|&s| far[s][i]).unwrap();
                    let land = (0..81).filter(|k| map.isPassableTile(x + k % 9 - 4, y + k / 9 - 4));
                    let apart = |&(cx, cy): &(u32, u32)| cx.abs_diff(x).pow(2) + cy.abs_diff(y).pow(2) >= 16 * 16;
                    if isOpen(&map, x, y) && land.count() >= 55 && cities.iter().flatten().all(apart) {
                        cities[near].push((x, y));
                    }
                }
            }
            // A parte de cada um encolhe com mais impérios, e a volta deles deixa uns com mais terra que outros.
            let wanted = match (map.width, sites.len()) {
                (128, 2) => 7,
                (256, 2) => 30,
                (512, 2) => 120,
                (_, 2) => 480,
                (128, _) => 3,
                (width, players) => (width / 64).pow(2) as usize * 2 / players,
            };
            let count: Vec<usize> = cities.iter().map(Vec::len).collect();
            assert!(count.iter().all(|&n| n >= wanted), "{name}: {count:?} cidades");
        });
    }

    #[test]
    fn everyMapHasForestNearCapitalsAndMixedTerrain() {
        everyMap(|map, sites, name| {
            for &(ax, ay) in sites {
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

    /// Sem montanha não há ferro: cada capital tem a sua, com espaço para mais de uma mina em volta.
    #[test]
    fn everyCapitalHasAMountainWithRoomForMines() {
        everyMap(|map, sites, name| {
            for &(ax, ay) in sites {
                let is = |x: u32, y: u32, kind| map.tile(x, y) == Some(kind);
                let near = (0..29 * 29).map(|k| (ax + k % 29 - 14, ay + k / 29 - 14));
                let rock = near.clone().filter(|&(x, y)| is(x, y, TerrainType::Mountain)).count();
                assert!(rock >= 12, "{name}: só {rock} tiles de montanha perto da capital");
                let sites = near.filter(|&(x, y)| {
                    (0..4).all(|i| map.isPassableTile(x + i % 2, y + i / 2))
                        && (0..36).any(|i| is((x + i % 6).wrapping_sub(2), (y + i / 6).wrapping_sub(2), TerrainType::Mountain))
                });
                let sites = sites.count();
                assert!(sites >= 20, "{name}: só {sites} lugares para minas");
            }
        });
    }

    /// Madeireiras só cabem na borda da mata: cada capital tem lugar para várias, e quase todo lugar bom
    /// para uma cidade nova tem mata por perto.
    #[test]
    fn capitalsAndNewCitiesHaveForestEdgesNearby() {
        everyMap(|map, sites, name| {
            let camps: Vec<bool> = (0..map.width * map.height)
                .map(|i| (i % map.width, i / map.width))
                .map(|(x, y)| {
                    (0..4).all(|i| map.isPassableTile(x + i % 2, y + i / 2))
                        && (0..36).any(|i| {
                            map.tile((x + i % 6).wrapping_sub(2), (y + i / 6).wrapping_sub(2)) == Some(TerrainType::Forest)
                        })
                })
                .collect();
            let near = |x: u32, y: u32, reach: u32| {
                let rows = y.saturating_sub(reach)..(y + reach + 1).min(map.height);
                rows.flat_map(|ty| (x.saturating_sub(reach)..(x + reach + 1).min(map.width)).map(move |tx| (tx, ty)))
                    .filter(|&(tx, ty)| tx.abs_diff(x).pow(2) + ty.abs_diff(y).pow(2) <= reach * reach)
                    .filter(|&(tx, ty)| camps[(ty * map.width + tx) as usize])
                    .count()
            };
            for &(x, y) in sites {
                assert!(near(x, y, 12) >= 40, "{name}: só {} lugares para madeireiras", near(x, y, 12));
            }
            let (mut cities, mut bare) = (0, 0);
            for (x, y) in (4..map.height - 4).step_by(4).flat_map(|y| (4..map.width - 4).step_by(4).map(move |x| (x, y))) {
                let land = (0..81).filter(|k| map.isPassableTile(x + k % 9 - 4, y + k / 9 - 4)).count();
                if isOpen(&map, x, y) && land >= 55 {
                    cities += 1;
                    bare += usize::from(near(x, y, 16) == 0);
                }
            }
            assert!(bare * 100 <= cities * 10, "{name}: {bare} de {cities} lugares para cidades sem mata");
        });
    }

    /// Nenhum império fica sem ferro longe da capital: há montanhas espalhadas por todo o mapa.
    #[test]
    fn ironIsNeverFarInBigMaps() {
        everyMap(|map, _, name| {
            if map.width == 128 {
                return;
            }
            // Em quadrados do tamanho do alcance de duas cidades.
            let side = 64;
            let squares = (0..(map.width / side).pow(2)).map(|i| (i % (map.width / side) * side, i / (map.width / side) * side));
            let (mut inhabited, mut without) = (0, 0);
            for (x, y) in squares {
                let count = |accept: fn(TerrainType) -> bool| {
                    (0..side * side).filter(|i| map.tile(x + i % side, y + i / side).is_some_and(accept)).count()
                };
                if count(TerrainType::isPassable) > (side * side / 2) as usize {
                    inhabited += 1;
                    without += usize::from(count(|t| t == TerrainType::Mountain) < 6);
                }
            }
            assert!(without * 100 <= inhabited * 25, "{name}: {without} de {inhabited} regiões sem ferro");
        });
    }

    /// Todos têm terra parecida para crescer, também com as opções avançadas: a parte de quem tem menos em relação à
    /// de quem tem mais.
    #[test]
    fn empiresGetSimilarShares() {
        let mut ratios: Vec<(i32, String)> = std::thread::scope(|scope| {
            let runs: Vec<_> = MapKind::RANDOM.into_iter().map(|kind| scope.spawn(move || {
                let mut out = Vec::new();
                for size in [MapSize::Small, MapSize::Medium, MapSize::Large] {
                    for seed in 1..9u64 {
                        let water = [Level::Normal, Level::Low, Level::High][seed as usize % 3];
                        let options = MapOptions { water, ocean: seed % 4 == 3, ..Default::default() };
                        let plan = MapPlan { kind, side: size.tiles(), seed, options };
                        let terrain = Terrain::of(&plan);
                        for players in [2, size.maxOpponents() + 1] {
                            let sites: Vec<(i32, i32)> = plan.startSites(players).iter().map(|s| (s.0 as i32, s.1 as i32)).collect();
                            let shares = Plots::new(&terrain).shares(&sites);
                            let ratio = shares.iter().min().unwrap() * 100 / shares.iter().max().unwrap();
                            out.push((ratio, format!("{kind:?} {size:?} {seed} com {players}: {shares:?}")));
                        }
                    }
                }
                out
            })).collect();
            runs.into_iter().flat_map(|run| run.join().unwrap()).collect()
        });
        ratios.sort();
        let average = ratios.iter().map(|r| r.0).sum::<i32>() / ratios.len() as i32;
        println!("média {average}%, pior {:?}, mediana {:?}", &ratios[..6], ratios[ratios.len() / 2]);
        assert!(average >= 80, "média de {average}%");
        let poor = ratios.iter().filter(|r| r.0 < 50).count();
        assert!(poor * 100 <= ratios.len() * 3, "{poor} de {} mapas injustos: {:?}", ratios.len(), &ratios[..6]);
    }

    /// `ROE_PRINT_MAPS=1 cargo test -p roeSim printMaps -- --nocapture` desenha os mapas no terminal.
    #[test]
    fn printMaps() {
        if std::env::var_os("ROE_PRINT_MAPS").is_none() {
            return;
        }
        for kind in MapKind::RANDOM {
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
                    TerrainType::River => '=',
                }).collect();
                println!("{row}");
            }
        }
    }
}
