//! Mapas planejados: os lugares das capitais, as montanhas de ferro e os lugares reservados são escolhidos antes do
//! relevo miúdo. Os pré-definidos são sempre os mesmos em cada tamanho, sem depender da semente nem de quantos
//! impérios jogam; os aleatórios com ilhas seguem o mesmo plano, sorteado pela semente.

use crate::map::{Climate, MapSite, SiteKind, TerrainType, lerpFx};
use crate::mapgen::{
    Draft, Level, MapKind, MapOptions, PEAK_RADIUS, WOODS, fbmFx, hashUnitFx, hundredths, length, outward, over, raisePeaks, ramp, rawElevation, shapeElevation,
};
use crate::math::Fx;

type Spot = (i32, i32);

/// Chão livre em volta de um recurso exclusivo e de uma cidade independente, em tiles.
const RESOURCE_ROOM: i32 = 3;
const TOWN_ROOM: i32 = 8;

/// Os lugares das capitais numa partida de `players` impérios: os mais afastados entre os que o mapa tem.
pub(crate) fn plannedSites(relief: &Relief, players: usize) -> Vec<(u32, u32)> {
    let seats: Vec<Spot> = Layout::seats(relief).iter().map(|s| s.at).collect();
    let players = players.clamp(1, seats.len());
    let apart = |a: Spot, b: Spot| (a.0 - b.0).pow(2) + (a.1 - b.1).pow(2);
    let best = (0u32..1 << seats.len())
        .filter(|chosen| chosen.count_ones() as usize == players)
        .max_by_key(|chosen| {
            let picked: Vec<Spot> = (0..seats.len()).filter(|i| chosen >> i & 1 == 1).map(|i| seats[i]).collect();
            let gaps = (0..picked.len()).flat_map(|i| (0..i).map(move |j| (i, j))).map(|(i, j)| apart(picked[i], picked[j]));
            let (least, total) = gaps.fold((i32::MAX, 0i64), |(least, total), gap| (least.min(gap), total + i64::from(gap)));
            // No empate, sempre o mesmo grupo.
            (least, total, std::cmp::Reverse(*chosen))
        })
        .unwrap_or(1);
    (0..seats.len()).filter(|i| best >> i & 1 == 1).map(|i| (seats[i].0 as u32, seats[i].1 as u32)).collect()
}

impl MapKind {
    /// Se o mapa é pré-definido, e não sorteado pela semente.
    pub fn isPreset(self) -> bool {
        Self::PRESETS.contains(&self)
    }

    pub fn climate(self) -> Climate {
        match self {
            Self::Desert => Climate::Desert,
            Self::Tundra => Climate::Snow,
            Self::Tropical => Climate::Tropical,
            _ => Climate::Temperate,
        }
    }

    /// Mapas em que o mar separa terras: o gerador não abre estradas sobre ele.
    pub(crate) fn keepsSea(self) -> bool {
        matches!(self, Self::Continent | Self::Archipelago | Self::Colonial)
    }

    /// A semente dos pré-definidos.
    fn presetSeed(self) -> u64 {
        1500 + self as u64
    }

    /// Umidade acima da qual há mata.
    fn woods(self) -> i32 {
        match self {
            Self::Desert => 84,
            Self::Tropical => 53,
            Self::Tundra => 63,
            _ => 65,
        }
    }
}

/// Lugares para capitais: um para cada império que o tamanho comporta (ver `MapSize::maxOpponents`).
fn seatCount(size: i32) -> i32 {
    match size {
        ..=128 => 4,
        ..=256 => 6,
        ..=512 => 8,
        _ => 10,
    }
}

/// Lugar de uma capital, com o que há em volta dela.
struct Seat {
    at: Spot,
    /// Montanha de ferro e bosques, a partir da capital.
    peak: Spot,
    woods: Vec<Spot>,
    /// Para que lado fica o mar, a uns 12 tiles, onde cabe um Estaleiro.
    harbor: Option<(Fx, Fx)>,
}

struct Island {
    at: Spot,
    radius: i32,
}

/// O relevo de um mapa planejado: o que `rawElevation` é para os outros.
pub(crate) struct Relief {
    pub(crate) kind: MapKind,
    size: i32,
    pub(crate) seed: u64,
    options: MapOptions,
    islands: Vec<Island>,
    /// As ilhas que alcançam cada quadrado de `CELL` tiles, para não medir todas em cada ponto.
    cells: Vec<Vec<usize>>,
    /// Capitais à beira-mar do Colonial: perto delas a costa não se afasta do planejado.
    ports: Vec<Spot>,
}

const CELL: i32 = 32;
const DEEP: i32 = 12;

impl Relief {
    pub(crate) fn new(kind: MapKind, width: u32, height: u32, seed: u64, options: MapOptions) -> Self {
        let size = width.min(height) as i32;
        let (seed, options) = if kind.isPreset() { (kind.presetSeed(), MapOptions::default()) } else { (seed, options) };
        let islands = if kind.isPreset() && kind != MapKind::Archipelago { Vec::new() } else { islands(size, seed, options.water) };
        let side = size / CELL + 1;
        let cells = (0..side * side)
            .map(|cell| {
                let center = ((cell % side) * CELL + CELL / 2, (cell / side) * CELL + CELL / 2);
                // Meia diagonal do quadrado e o tanto que a costa se afasta do círculo.
                (0..islands.len()).filter(|&i| gap(islands[i].at, center) < islands[i].radius + 23 + 8).collect()
            })
            .collect();
        let ports = if kind == MapKind::Colonial { (0..seatCount(size)).map(|i| port(size, i).0).collect() } else { Vec::new() };
        Self { kind, size, seed, options, islands, cells, ports }
    }

    /// Umidade acima da qual há mata.
    fn woods(&self) -> i32 {
        if self.kind.isPreset() { self.kind.woods() } else { WOODS + self.options.woodShift() }
    }

    /// Ruído de -0,5 a 0,5.
    fn noise(&self, (x, y): (Fx, Fx), scale: i32, octaves: u32, salt: u64) -> Fx {
        fbmFx(over(x, scale), over(y, scale), octaves, self.seed ^ salt) - hundredths(50)
    }

    /// Quanto o ponto está terra adentro, em tiles; negativo no mar. `None` nos mapas sem mar.
    fn inland(&self, at: (Fx, Fx)) -> Option<Fx> {
        let size = Fx::from_num(self.size);
        // O contorno da costa cresce com o mapa, até um limite: as distâncias entre as terras são planejadas.
        let wobble = |reach: Fx, scale: i32| self.noise(at, scale, 3, 0xC0A5) * reach;
        if !self.islands.is_empty() {
            let cell = |v: Fx| v.to_num::<i32>() / CELL;
            let near = &self.cells[(cell(at.1) * (self.size / CELL + 1) + cell(at.0)) as usize];
            let wobble = if near.is_empty() { Fx::ZERO } else { wobble(Fx::ONE, 13) };
            let inland = near.iter().map(|&i| {
                let island = &self.islands[i];
                let away = length(at.0 - Fx::from_num(island.at.0), at.1 - Fx::from_num(island.at.1));
                let radius = Fx::from_num(island.radius);
                radius - away + wobble * (radius * hundredths(40)).min(Fx::from_num(12))
            });
            return Some(inland.fold(Fx::from_num(-9), Fx::max));
        }
        match self.kind {
            MapKind::Continent => {
                let half = size / Fx::from_num(2);
                let (u, v) = ((at.0 - half) / half, (at.1 - half) / half);
                let square = |v: Fx| v * v;
                // Entre um círculo e um quadrado.
                let round = (square(square(u)) + square(square(v))).sqrt().sqrt();
                Some((hundredths(83) - round) * half + wobble(size * hundredths(16), (self.size / 7).max(14)))
            }
            MapKind::Colonial => {
                let edge = |low: i32, high: i32, v: Fx| (v - size * hundredths(low)).min(size * hundredths(high) - v);
                let land = edge(4, 41, at.0).max(edge(55, 96, at.0)).min(edge(4, 96, at.1));
                let port = self.ports.iter().map(|&(x, y)| length(at.0 - Fx::from_num(x), at.1 - Fx::from_num(y))).fold(size, Fx::min);
                let tame = (size * hundredths(7)).min(Fx::from_num(18));
                let reach = lerpFx(tame, size * hundredths(12), ramp(port, Fx::from_num(28), Fx::from_num(28 + self.size / 14)));
                Some(land + wobble(reach, (self.size / 10).clamp(12, 60)))
            }
            _ => None,
        }
    }

    /// Distância ao rio mais próximo, já descontada a largura dele: negativa dentro.
    fn river(&self, (x, y): (Fx, Fx)) -> Option<Fx> {
        if self.kind != MapKind::Tropical {
            return None;
        }
        let half = Fx::from_num(self.size) / Fx::from_num(2);
        // Nos mapas maiores os rios são mais largos e mais espaçados.
        let growth = match self.size { ..=128 => 100, ..=256 => 120, ..=512 => 145, _ => 180 };
        let course = |across: Fx, along: Fx, period: i32, width: i32, salt: u64| {
            let bends = self.noise((x, y), 34 * growth / 100, 2, salt) * Fx::from_num(44 * growth / 100);
            let period = Fx::from_num(period * growth / 100);
            let width = width + (growth - 100) / 2;
            let t = across - half + (along - half) * hundredths(22) + bends + period / Fx::from_num(2);
            (t.rem_euclid(period) - period / Fx::from_num(2)).abs() - hundredths(width)
        };
        Some(course(x, y, 104, 190, 0xA1).min(course(y, x, 150, 160, 0xB2)))
    }

    fn at(&self, at: (Fx, Fx)) -> Fx {
        let base = self.noise(at, 22, 4, 0x1A2B_3C4D_5E6F_7081);
        // Regiões mais altas e mais baixas, para um mapa grande não ser todo igual.
        let broad = if self.size > 128 { self.noise(at, 90, 2, 0x3C6E_F372) * hundredths(40) } else { Fx::ZERO };
        let base = base + broad;
        // Sem lagoas nem areais no meio da terra, fora da Tundra.
        let dry = |level: i32, relief: i32| (hundredths(level) + base * hundredths(relief)).max(hundredths(38));
        match self.kind {
            kind if !kind.isPreset() => {
                let size = self.size as u32;
                let land = rawElevation(kind, size, size, self.seed, at.0, at.1).max(hundredths(37));
                self.inland(at).map_or(land, |inland| lerpFx(hundredths(DEEP), land, ramp(inland, -Fx::ONE, Fx::from_num(5))))
            }
            MapKind::Tundra => hundredths(44) + base * hundredths(64),
            MapKind::Desert => dry(44, 56),
            MapKind::Tropical => {
                let bank = ramp(self.river(at).unwrap_or(Fx::ONE), Fx::ZERO, Fx::from_num(5));
                lerpFx(hundredths(335) / Fx::from_num(10), dry(44, 52), bank)
            }
            _ => {
                let land = dry(44, 50);
                self.inland(at).map_or(land, |inland| lerpFx(hundredths(DEEP), land, ramp(inland, -Fx::ONE, Fx::from_num(5))))
            }
        }
    }

    fn atTile(&self, (x, y): Spot) -> Fx {
        self.at((Fx::from_num(x), Fx::from_num(y)))
    }

    /// Se em volta do ponto, até `room`, há campo ou colina baixa, longe do mar e dos rios.
    fn isOpen(&self, (x, y): Spot, room: i32) -> bool {
        (0..25).all(|i| {
            let spot = (x + (i % 5 - 2) * room / 2, y + (i / 5 - 2) * room / 2);
            spot.0 > 3 && spot.1 > 3 && spot.0 < self.size - 3 && spot.1 < self.size - 3
                && (hundredths(37)..hundredths(60)).contains(&self.atTile(spot))
        })
    }

    fn random(&self, i: i32, salt: i32) -> Fx {
        hashUnitFx(i, salt, self.seed)
    }
}

/// `count` pontos espalhados por igual numa volta ao mapa, num quadrado de lado `side`.
fn around(size: i32, side: i32, count: i32) -> Vec<Spot> {
    let (low, high) = ((size - side) / 2, (size + side) / 2);
    (0..count)
        .map(|i| {
            let walked = i * 4 * side / count;
            let along = walked % side;
            match walked / side {
                0 => (low + along, high),
                1 => (high, high - along),
                2 => (high - along, low),
                _ => (low, low + along),
            }
        })
        .collect()
}

fn gap(a: Spot, b: Spot) -> i32 {
    ((a.0 - b.0).pow(2) + (a.1 - b.1).pow(2)).isqrt()
}

/// Uma ilha para cada capital, todas do mesmo tamanho, e as outras, sem dono, nos espaços entre elas.
fn islands(size: i32, seed: u64, water: Level) -> Vec<Island> {
    let homes = around(size, size * 56 / 100, seatCount(size));
    let nearest = (0..homes.len()).flat_map(|i| (0..i).map(move |j| (i, j))).map(|(i, j)| gap(homes[i], homes[j])).min().unwrap_or(size);
    let radius = ((nearest - 14) / 2).min(size * 22 / 100 - 5);
    let shrink = match water { Level::Low => 100, Level::Normal => 96, Level::High => 80 };
    let radius = radius * shrink / 100;
    let mut islands: Vec<Island> = homes.into_iter().map(|at| Island { at, radius }).collect();
    let place = |i: i32, salt: i32| (hashUnitFx(i, salt, seed) * Fx::from_num(size)).to_num::<i32>();
    // Das maiores às menores: as pequenas ocupam o que sobra.
    let smallest = 8;
    let largest = (size / 14).max(18) * shrink / 100;
    // Com pouca água, mais ilhas nos espaços vazios.
    let attempts = match water { Level::Low => 120, Level::Normal => 60, Level::High => 25 } * (size / 128).max(1);
    for i in 0..attempts {
        let at = if i == 0 { (size / 2, size / 2) } else { (place(i, 1), place(i, 2)) };
        let edge = at.0.min(at.1).min(size - at.0).min(size - at.1) - 4;
        let room = islands.iter().map(|o| gap(o.at, at) - o.radius - 9).min().unwrap_or(size).min(edge);
        let wanted = largest - (largest - smallest) * i / attempts;
        if room >= smallest {
            islands.push(Island { at, radius: room.min(wanted.max(smallest)) });
        }
    }
    islands
}

/// Lugar de uma capital do Colonial, e para que lado fica o mar: em zigue-zague pela terra menor, uma no litoral
/// do mar do meio, a seguinte no litoral de fora.
fn port(size: i32, i: i32) -> (Spot, i32) {
    let y = size * 5 / 100 + size * 90 / 100 * (2 * i + 1) / (2 * seatCount(size));
    if i % 2 == 0 { ((size * 41 / 100 - 13, y), 1) } else { ((size * 4 / 100 + 13, y), -1) }
}

struct Layout {
    seats: Vec<Seat>,
    peaks: Vec<Spot>,
    /// Bosques fora das capitais: centro e raio.
    groves: Vec<(Spot, i32)>,
    /// Lagoas do Deserto: centro e raio.
    ponds: Vec<(Spot, i32)>,
    resources: Vec<Spot>,
    towns: Vec<Spot>,
}

impl Layout {
    fn seats(relief: &Relief) -> Vec<Seat> {
        let (kind, size) = (relief.kind, relief.size);
        let count = seatCount(size);
        // Montanha para trás, bosques dos lados e o mar à frente.
        let coastal = |at: Spot, (dx, dy): (Fx, Fx), side: i32| {
            let side = Fx::from_num(side);
            let offset = |ahead: i32, aside: i32| {
                let (ahead, aside) = (Fx::from_num(ahead), Fx::from_num(aside) * side);
                ((dx * ahead - dy * aside).round().to_num(), (dy * ahead + dx * aside).round().to_num())
            };
            Seat { at, peak: offset(-10, 10), woods: vec![offset(-3, -11), offset(3, 11)], harbor: Some((dx, dy)) }
        };
        match kind {
            _ if !relief.islands.is_empty() => relief.islands[..count as usize]
                .iter()
                .map(|island| {
                    let half = Fx::from_num(size / 2);
                    let (dx, dy) = (half - Fx::from_num(island.at.0), half - Fx::from_num(island.at.1));
                    let away = length(dx, dy);
                    let ahead = (dx / away, dy / away);
                    // Na praia de frente para o centro do mapa.
                    let walk = Fx::from_num(island.radius - 13);
                    let at = |v: i32, d: Fx| v + (d * walk).round().to_num::<i32>();
                    coastal((at(island.at.0, ahead.0), at(island.at.1, ahead.1)), ahead, 1)
                })
                .collect(),
            MapKind::Colonial => (0..count)
                .map(|i| {
                    let (at, sea) = port(size, i);
                    // A montanha fica do lado do meio do mapa, longe do canto.
                    let side = if (at.1 < size / 2) == (sea > 0) { 1 } else { -1 };
                    coastal(at, (Fx::from_num(sea), Fx::ZERO), side)
                })
                .collect(),
            _ => {
                let side = if kind == MapKind::Continent { size / 2 } else { size * 6 / 10 };
                let nudge = (size / 48).max(1);
                around(size, side, count)
                    .into_iter()
                    .map(|(x, y)| {
                        // O terreno mais aberto ali perto.
                        let open = |spot: Spot| {
                            (0..81)
                                .map(|i| (spot.0 + (i % 9 - 4) * 4, spot.1 + (i / 9 - 4) * 4))
                                .filter(|&spot| (hundredths(37)..hundredths(56)).contains(&relief.atTile(spot)))
                                .count() as i32
                        };
                        let (dx, dy) = (-3..=3)
                            .flat_map(|dy| (-3..=3).map(move |dx| (dx, dy)))
                            .max_by_key(|&(dx, dy)| (open((x + dx * nudge, y + dy * nudge)) * 3 - dx * dx - dy * dy, dx, dy))
                            .unwrap_or((0, 0));
                        let at = (x + dx * nudge, y + dy * nudge);
                        let (sx, sy) = outward(size as u32, size as u32, (at.0 as u32, at.1 as u32));
                        // Do lado oposto ao da montanha.
                        let mut woods = vec![(-10 * sx, -5 * sy), (5 * sx, -11 * sy)];
                        if kind == MapKind::Desert {
                            woods.truncate(1);
                        }
                        Seat { at, peak: (10 * sx, 10 * sy), woods, harbor: None }
                    })
                    .collect()
            }
        }
    }

    fn new(relief: &Relief) -> Self {
        let (kind, size) = (relief.kind, relief.size);
        let seats = Self::seats(relief);
        let mut layout = Self { seats, peaks: Vec::new(), groves: Vec::new(), ponds: Vec::new(), resources: Vec::new(), towns: Vec::new() };
        // Mais no Colonial, onde a terra maior existe para eles.
        let count = seatCount(size);
        let colonial = kind == MapKind::Colonial;
        let towns = if colonial { count } else { count / 3 };
        let resources = if colonial { count * 2 } else { count + 2 };
        // Nos aleatórios quem escolhe esses lugares é o mesmo código que serve aos mapas sem plano.
        if kind.isPreset() {
            layout.towns = layout.spread(relief, towns, TOWN_ROOM + 2, 21);
            layout.resources = layout.spread(relief, resources, RESOURCE_ROOM + 2, 31);
        }
        layout.scatterPeaks(relief);
        if kind == MapKind::Desert {
            layout.addOases(relief);
        }
        layout
    }

    /// Distância livre de um ponto até as capitais e o que já tem lugar.
    fn clearance(&self, at: Spot) -> i32 {
        let seats = self.seats.iter().map(|s| gap(s.at, at) - 16);
        let towns = self.towns.iter().map(|&t| gap(t, at) - TOWN_ROOM);
        let resources = self.resources.iter().map(|&t| gap(t, at) - RESOURCE_ROOM);
        let peaks = self.peaks.iter().map(|&t| gap(t, at) - PEAK_RADIUS - 3);
        let homes = self.seats.iter().map(|s| gap((s.at.0 + s.peak.0, s.at.1 + s.peak.1), at) - PEAK_RADIUS - 3);
        let ponds = self.ponds.iter().map(|&(t, radius)| gap(t, at) - radius - 4);
        seats.chain(towns).chain(resources).chain(peaks).chain(homes).chain(ponds).min().unwrap_or(i32::MAX)
    }

    /// Até `count` lugares com chão livre a `room` tiles em volta, longe uns dos outros e das capitais.
    fn spread(&self, relief: &Relief, count: i32, room: i32, salt: i32) -> Vec<Spot> {
        let size = relief.size;
        let mut chosen: Vec<Spot> = Vec::new();
        // Uma cidade independente não pode ficar à porta de um império.
        let fromSeats = if room > TOWN_ROOM { 32 } else if self.seats[0].harbor.is_some() { 18 } else { 20 };
        let candidates: Vec<Spot> = (0..240 * count)
            .map(|i| {
                let pick = |salt: i32| (relief.random(i, salt) * Fx::from_num(size)).to_num::<i32>();
                (pick(salt), pick(salt + 1))
            })
            .filter(|&(x, _)| relief.kind != MapKind::Colonial || x > size / 2)
            .filter(|&at| self.seats.iter().all(|s| gap(s.at, at) >= fromSeats))
            .filter(|&at| self.clearance(at) >= room + 2 && relief.isOpen(at, room))
            .collect();
        for _ in 0..count {
            // O mais afastado de tudo que já tem lugar.
            let edge = |(x, y): Spot| 2 * x.min(y).min(size - x).min(size - y);
            let away = |at: Spot| chosen.iter().map(|&o| gap(o, at) - room).min().unwrap_or(size).min(self.clearance(at)).min(edge(at));
            let Some(&best) = candidates.iter().max_by_key(|&&at| (away(at), at)) else { break };
            if away(best) < room {
                break;
            }
            chosen.push(best);
        }
        chosen
    }

    /// Ferro por todo o mapa: cada quadrado sem serra própria ganha uma montanha.
    fn scatterPeaks(&mut self, relief: &Relief) {
        let size = relief.size;
        let square = if size <= 128 { 42 } else { 56 };
        let columns = size / square;
        for cell in 0..columns * columns {
            let (x0, y0) = (cell % columns * square, cell / columns * square);
            let rocky = (0..49).filter(|i| relief.atTile((x0 + 3 + i % 7 * 7, y0 + 3 + i / 7 * 7)) >= hundredths(65)).count() >= 2;
            let homes = self.seats.iter().any(|s| {
                let (x, y) = (s.at.0 + s.peak.0 - x0, s.at.1 + s.peak.1 - y0);
                (0..square).contains(&x) && (0..square).contains(&y)
            });
            // Um sorteio decide quais ficam sem ferro, se ele deve ser raro.
            let skipped = relief.options.iron == Level::Low && relief.random(cell, 47) < hundredths(60);
            if rocky || homes || skipped {
                continue;
            }
            let spot = (0..30)
                .map(|i| {
                    let pick = |salt: i32| 5 + (relief.random(cell * 30 + i, salt) * Fx::from_num(square - 10)).to_num::<i32>();
                    (x0 + pick(41), y0 + pick(43))
                })
                .find(|&at| self.clearance(at) >= PEAK_RADIUS + 5 && relief.isOpen(at, 7));
            self.peaks.extend(spot);
            if relief.options.iron == Level::High {
                let second = (0..30)
                    .map(|i| {
                        let pick = |salt: i32| 5 + (relief.random(cell * 30 + i, salt) * Fx::from_num(square - 10)).to_num::<i32>();
                        (x0 + pick(61), y0 + pick(63))
                    })
                    .find(|&at| self.clearance(at) >= PEAK_RADIUS + 5 && relief.isOpen(at, 7));
                self.peaks.extend(second);
            }
        }
    }

    /// No Deserto a madeira está nos oásis: uma lagoa com mata em volta em cada região.
    fn addOases(&mut self, relief: &Relief) {
        let size = relief.size;
        let square = if size <= 128 { 42 } else { 64 };
        let columns = size / square;
        for cell in 0..columns * columns {
            let (x0, y0) = (cell % columns * square, cell / columns * square);
            let spot = (0..30)
                .map(|i| {
                    let pick = |salt: i32| 6 + (relief.random(cell * 30 + i, salt) * Fx::from_num(square - 12)).to_num::<i32>();
                    (x0 + pick(51), y0 + pick(53))
                })
                .find(|&at| self.clearance(at) >= 9 && relief.isOpen(at, 7));
            if let Some(at) = spot {
                self.ponds.push((at, 2));
                let (dx, dy) = [(4, 1), (-4, 2), (1, -4), (-1, 4)][(cell % 4) as usize];
                self.groves.push(((at.0 + dx, at.1 + dy), 2));
                self.groves.push(((at.0 - dy, at.1 + dx), 1));
            }
        }
    }
}

impl Draft {
    /// O rascunho de um mapa planejado, antes de abrir estradas.
    pub(crate) fn planned(relief: &Relief, width: u32, height: u32) -> Self {
        let kind = relief.kind;
        let layout = Layout::new(relief);
        let point = |v: i32| Fx::from_num(v);
        let columns = width as usize + 1;
        let mut heights: Vec<Fx> = (0..(width + 1) * (height + 1))
            .map(|i| shapeElevation(relief.at((Fx::from_num(i % (width + 1)), Fx::from_num(i / (width + 1))))))
            .collect();
        // Aplica `shape(altura, dx, dy)` aos vértices a até `reach` de um ponto.
        let mut reshape = |(cx, cy): Spot, reach: i32, shape: &dyn Fn(Fx, Fx, Fx) -> Fx| {
            for y in (cy - reach).max(0)..=(cy + reach).min(height as i32) {
                for x in (cx - reach).max(0)..=(cx + reach).min(width as i32) {
                    let level = &mut heights[y as usize * columns + x as usize];
                    *level = shape(*level, point(x - cx), point(y - cy));
                }
            }
        };
        let flat = hundredths(60);
        let mut flatten = |at: Spot, inner: i32, outer: i32| {
            reshape(at, outer, &|h, dx, dy| lerpFx(flat, h, ramp(length(dx, dy), point(inner), point(outer))));
        };
        layout.seats.iter().for_each(|s| flatten(s.at, 9, 17));
        layout.towns.iter().for_each(|&at| flatten(at, TOWN_ROOM + 1, TOWN_ROOM + 5));
        layout.resources.iter().for_each(|&at| flatten(at, RESOURCE_ROOM + 1, RESOURCE_ROOM + 5));
        for &(at, radius) in &layout.ponds {
            reshape(at, radius + 4, &|h, dx, dy| {
                lerpFx(-hundredths(45), h, ramp(length(dx, dy), point(radius) - Fx::ONE, point(radius + 2)))
            });
        }
        for seat in &layout.seats {
            let Some((ahead, aside)) = seat.harbor else { continue };
            // A enseada: mar aberto a partir de 12 tiles da capital.
            reshape(seat.at, 28, &|h, dx, dy| {
                let (out, off) = (dx * ahead + dy * aside, (dx * aside - dy * ahead).abs());
                // Só até o mar: mais longe, cortaria a ilha da frente.
                let far = if kind == MapKind::Colonial { 25 } else { 19 };
                let sea = ramp(out, point(11), point(14)) * (Fx::ONE - ramp(off, point(4), point(8))) * (Fx::ONE - ramp(out, point(far), point(far + 3)));
                h.min(lerpFx(h, -hundredths(90), sea))
            });
        }
        let homePeaks: Vec<Spot> = layout.seats.iter().map(|s| (s.at.0 + s.peak.0, s.at.1 + s.peak.1)).collect();
        let peaks: Vec<Spot> = homePeaks.iter().chain(&layout.peaks).copied().collect();
        raisePeaks(&mut heights, width, height, relief.seed, &peaks);

        let tiles = (width * height) as usize;
        let mut moisture: Vec<Fx> = (0..width * height)
            .map(|i| fbmFx(over(Fx::from_num(i % width), 10), over(Fx::from_num(i / width), 10), 3, relief.seed ^ 0x517C))
            .collect();
        let mut cleared = vec![false; tiles];
        let disc = |(cx, cy): Spot, radius: i32| {
            let (w, h) = (width as i32, height as i32);
            ((cy - radius).max(0)..=(cy + radius).min(h - 1))
                .flat_map(move |y| ((cx - radius).max(0)..=(cx + radius).min(w - 1)).map(move |x| (x, y)))
                .filter(move |&(x, y)| (x - cx).pow(2) + (y - cy).pow(2) <= radius * radius)
                .map(move |(x, y)| (y * w + x) as usize)
        };
        layout.seats.iter().flat_map(|s| disc(s.at, 8)).for_each(|i| cleared[i] = true);
        homePeaks.iter().flat_map(|&p| disc(p, 8)).for_each(|i| cleared[i] = true);
        layout.towns.iter().flat_map(|&t| disc(t, TOWN_ROOM)).for_each(|i| cleared[i] = true);
        layout.resources.iter().flat_map(|&t| disc(t, RESOURCE_ROOM)).for_each(|i| cleared[i] = true);
        for seat in &layout.seats {
            for &(dx, dy) in &seat.woods {
                disc((seat.at.0 + dx, seat.at.1 + dy), 3).for_each(|i| moisture[i] = Fx::ONE);
            }
        }
        layout.groves.iter().flat_map(|&(at, radius)| disc(at, radius)).for_each(|i| moisture[i] = Fx::ONE);

        let reserve = |list: &[Spot], kind: SiteKind| -> Vec<MapSite> {
            list.iter().map(|&(x, y)| MapSite { tile: (x as u32, y as u32), kind }).collect()
        };
        let sites = [reserve(&layout.towns, SiteKind::City), reserve(&layout.resources, SiteKind::Resource)].concat();
        let half = hundredths(50);
        let river: Vec<bool> = if kind == MapKind::Tropical {
            let dry: Vec<bool> = {
                let mut dry = vec![false; tiles];
                layout.seats.iter().flat_map(|s| disc(s.at, 9)).for_each(|i| dry[i] = true);
                layout.towns.iter().flat_map(|&t| disc(t, TOWN_ROOM)).for_each(|i| dry[i] = true);
                layout.resources.iter().flat_map(|&t| disc(t, RESOURCE_ROOM)).for_each(|i| dry[i] = true);
                peaks.iter().flat_map(|&t| disc(t, PEAK_RADIUS + 3)).for_each(|i| dry[i] = true);
                dry
            };
            (0..width * height)
                .map(|i| {
                    let at = (Fx::from_num(i % width) + half, Fx::from_num(i / width) + half);
                    !dry[i as usize] && relief.river(at).is_some_and(|away| away < Fx::ZERO)
                })
                .collect()
        } else {
            Vec::new()
        };
        Self {
            width,
            height,
            heights,
            moisture,
            woods: hundredths(relief.woods()),
            cleared,
            homePeaks,
            start: (layout.seats[0].at.0 as u32, layout.seats[0].at.1 as u32),
            keepsSea: kind.keepsSea() || !relief.islands.is_empty(),
            river,
            sites,
            tiles: Vec::new(),
        }
    }

    /// Escava o leito dos rios, depois de o terreno de cada tile já estar decidido.
    pub(crate) fn digRivers(&mut self) {
        for i in (0..self.tiles.len()).filter(|&i| self.tiles[i] == TerrainType::River) {
            for corner in self.corners(i as u32 % self.width, i as u32 / self.width) {
                self.heights[corner] = self.heights[corner].min(-hundredths(16));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::map::MapGrid;
    use crate::mapgen::{MapPlan, MapSize};

    fn draw(plan: MapPlan, players: usize, name: &str, folder: &std::path::Path) {
        let started = std::time::Instant::now();
        let seats = plan.startSites(players);
        let sited = started.elapsed();
        let map = plan.generate(&seats);
        println!("{name}: lugares em {sited:?}, tudo em {:?}", started.elapsed());
        let n = plan.side;
        let mut pixels: Vec<[u8; 3]> = map.tiles().iter().map(|t| match t {
            TerrainType::Water => [70, 110, 160],
            TerrainType::Sand => [225, 205, 150],
            TerrainType::Grass => [150, 180, 100],
            TerrainType::Forest => [40, 90, 40],
            TerrainType::Hill => [175, 160, 100],
            TerrainType::Mountain => [90, 90, 95],
            TerrainType::River => [90, 200, 230],
        }).collect();
        let mut mark = |(x, y): (u32, u32), color: [u8; 3], r: u32| {
            for (dx, dy) in (0..=2 * r).flat_map(|dy| (0..=2 * r).map(move |dx| (dx, dy))) {
                pixels[((y + dy - r) * n + x + dx - r) as usize] = color;
            }
        };
        seats.into_iter().for_each(|s| mark(s, [255, 0, 0], n / 100));
        for site in &map.sites {
            mark(site.tile, if site.kind == SiteKind::City { [255, 0, 255] } else { [255, 255, 0] }, n / 128);
        }
        let mut out = format!("P6 {n} {n} 255\n").into_bytes();
        pixels.iter().for_each(|p| out.extend(p));
        std::fs::write(folder.join(format!("{name}.ppm")), out).unwrap();
    }

    /// `ROE_DUMP_MAPS=pasta cargo test -p roeSim dumpMaps` grava cada mapa em PPM.
    #[test]
    fn dumpMaps() {
        let Some(folder) = std::env::var_os("ROE_DUMP_MAPS").map(std::path::PathBuf::from) else { return };
        for size in MapSize::ALL {
            let side = size.tiles();
            for kind in MapKind::PRESETS {
                let plan = MapPlan { kind, side, ..Default::default() };
                draw(plan, size.maxOpponents() + 1, &format!("p-{side}-{kind:?}"), &folder);
            }
            for (i, kind) in MapKind::RANDOM.into_iter().enumerate() {
                draw(MapPlan { kind, side, seed: 5, ..Default::default() }, size.maxOpponents() + 1, &format!("r-{side}-{kind:?}"), &folder);
                let level = |n: usize| [Level::Low, Level::High][(i + n) % 2];
                let options = MapOptions { water: level(0), wood: level(1), iron: level(0), ocean: i % 3 != 2, islands: i % 3 == 2 };
                draw(MapPlan { kind, side, seed: 5, options }, 2 + i, &format!("o-{side}-{kind:?}"), &folder);
            }
        }
    }

    /// Cada mapa planejado, com os lugares de todas as capitais: os pré-definidos e alguns de ilhas.
    fn everyPlan(check: impl Fn(&MapGrid, &[(u32, u32)], MapKind, &str) + Sync) {
        let check = &check;
        std::thread::scope(|scope| {
            for size in MapSize::ALL {
                let islands = [Level::Low, Level::Normal, Level::High].into_iter().enumerate().map(|(i, water)| MapPlan {
                    kind: MapKind::RANDOM[i * 2],
                    seed: 7 + i as u64,
                    options: MapOptions { water, islands: true, ..Default::default() },
                    side: size.tiles(),
                });
                let presets = MapKind::PRESETS.into_iter().map(|kind| MapPlan { kind, side: size.tiles(), ..Default::default() });
                for plan in presets.chain(islands) {
                    scope.spawn(move || {
                        let sites = plan.startSites(size.maxOpponents() + 1);
                        check(&plan.generate(&sites), &sites, plan.kind, &format!("{:?} {size:?}", plan.kind));
                    });
                }
            }
        });
    }

    fn near(map: &MapGrid, (x, y): (u32, u32), reach: u32) -> impl Iterator<Item = (u32, u32)> {
        let (w, h) = (map.width, map.height);
        (y.saturating_sub(reach)..(y + reach + 1).min(h))
            .flat_map(move |ty| (x.saturating_sub(reach)..(x + reach + 1).min(w)).map(move |tx| (tx, ty)))
            .filter(move |&(tx, ty)| tx.abs_diff(x).pow(2) + ty.abs_diff(y).pow(2) <= reach * reach)
    }

    /// Todo império começa com espaço, mata, ferro e, nos mapas com mar no meio, um porto; e longe dos outros.
    #[test]
    fn everyCapitalStartsWithWhatItNeeds() {
        everyPlan(|map, sites, kind, name| {
            assert_eq!(sites.len(), seatCount(map.width as i32) as usize, "{name}");
            for (i, &at) in sites.iter().enumerate() {
                let is = |tile: (u32, u32), wanted| map.tile(tile.0, tile.1) == Some(wanted);
                assert!(near(map, at, 7).all(|t| map.isPassableTile(t.0, t.1) && !is(t, TerrainType::River)), "{name} {at:?}: sem espaço");
                let beside = |wanted: TerrainType, reach: u32| {
                    near(map, at, reach)
                        .filter(|&(x, y)| (0..4).all(|i| map.isPassableTile(x + i % 2, y + i / 2)))
                        .filter(|&(x, y)| (0..36).any(|i| map.tile((x + i % 6).wrapping_sub(2), (y + i / 6).wrapping_sub(2)) == Some(wanted)))
                        .count()
                };
                let camps = beside(TerrainType::Forest, 14);
                assert!(camps >= if kind == MapKind::Desert { 12 } else { 40 }, "{name} {at:?}: {camps} lugares para madeireiras");
                let mines = beside(TerrainType::Mountain, 16);
                assert!(mines >= 20, "{name} {at:?}: {mines} lugares para minas");
                if map.hasOverseas() && kind != MapKind::Continent {
                    let docks = beside(TerrainType::Water, 15);
                    assert!(docks >= 6, "{name} {at:?}: {docks} lugares para estaleiros");
                }
                for &other in &sites[..i] {
                    let away = gap((at.0 as i32, at.1 as i32), (other.0 as i32, other.1 as i32));
                    assert!(away >= match map.width { 128 => 34, 256 => 46, 512 => 90, _ => 130 }, "{name}: capitais a {away} tiles");
                }
            }
        });
    }

    #[test]
    fn everyMapKeepsItsCharacter() {
        everyPlan(|map, sites, kind, name| {
            let count = |t| map.countTerrain(t);
            let tiles = map.tiles().len();
            let land = tiles - count(TerrainType::Water);
            let woods = count(TerrainType::Forest) * 1000 / land;
            let coast = (0..map.width).flat_map(|i| [(i, 0), (i, map.height - 1), (0, i), (map.width - 1, i)]);
            let drowned = coast.clone().filter(|&(x, y)| map.tile(x, y) == Some(TerrainType::Water)).count();
            assert_eq!(count(TerrainType::River) > 0, kind == MapKind::Tropical, "{name}");
            match kind {
                MapKind::GreatPlain => assert_eq!(count(TerrainType::Water) + count(TerrainType::River), 0, "{name}"),
                MapKind::Continent => {
                    assert_eq!(drowned, coast.count(), "{name}: o oceano cerca tudo");
                    assert!(sites.iter().all(|&s| map.sameLand(s, sites[0])), "{name}");
                    assert!(land * 100 > tiles * 45, "{name}");
                }
                MapKind::Desert => assert!((4..40).contains(&woods), "{name}: {woods} por mil de mata"),
                MapKind::Tropical => assert!(woods > 220, "{name}: {woods} por mil de mata"),
                MapKind::Colonial => {
                    assert!(sites.iter().all(|&s| map.sameLand(s, sites[0])), "{name}: impérios na mesma terra");
                    let ours = map.landAt(sites[0].0, sites[0].1);
                    let size = |wanted: &dyn Fn(Option<u16>) -> bool| {
                        (0..tiles as u32).filter(|i| wanted(map.landAt(i % map.width, i / map.width))).count()
                    };
                    let (old, new) = (size(&|l| l == ours), size(&|l| l.is_some() && l != ours));
                    assert!(new * 100 > old * 104 && new * 100 < old * 135, "{name}: {old} e {new}");
                    assert!(map.sites.iter().all(|s| !map.sameLand(s.tile, sites[0])), "{name}: reservados na terra maior");
                }
                _ if map.hasOverseas() => {
                    for (i, &site) in sites.iter().enumerate() {
                        assert!(sites[..i].iter().all(|&other| !map.sameLand(site, other)), "{name}: cada um na sua ilha");
                    }
                }
                _ => {}
            }
            // Só os mapas de ilhas têm outra terra a alcançar.
            let isles = matches!(kind, MapKind::Archipelago | MapKind::Colonial) || !kind.isPreset();
            assert!(!isles || map.hasOverseas(), "{name}");
        });
    }

    /// Dentro de cada terra, todo tile pisável se liga aos outros.
    #[test]
    fn eachLandIsOnePiece() {
        everyPlan(|map, _, _, name| {
            let w = map.width;
            let mut seen = vec![false; map.tiles().len()];
            let mut pieces = std::collections::BTreeMap::new();
            for start in 0..seen.len() as u32 {
                let at = (start % w, start / w);
                if seen[start as usize] || !map.isPassableTile(at.0, at.1) {
                    continue;
                }
                seen[start as usize] = true;
                let mut open = vec![at];
                while let Some((x, y)) = open.pop() {
                    for (nx, ny) in [(x + 1, y), (x.wrapping_sub(1), y), (x, y + 1), (x, y.wrapping_sub(1))] {
                        if map.isPassableTile(nx, ny) && !std::mem::replace(&mut seen[(ny * w + nx) as usize], true) {
                            open.push((nx, ny));
                        }
                    }
                }
                *pieces.entry(map.landAt(at.0, at.1)).or_insert(0) += 1;
            }
            assert!(pieces.values().all(|&n| n == 1), "{name}: {pieces:?}");
        });
    }

    #[test]
    fn reservedSitesAreOpenAndFarFromCapitals() {
        everyPlan(|map, sites, kind, name| {
            if !kind.isPreset() {
                return;
            }
            let count = |wanted: SiteKind| map.sites.iter().filter(|s| s.kind == wanted).count();
            let (resources, cities) = (count(SiteKind::Resource), count(SiteKind::City));
            let small = kind == MapKind::Archipelago && map.width <= 256;
            assert!(resources >= if small { map.width as usize / 128 } else { sites.len() } && (small || cities >= 1), "{name}: {resources} e {cities}");
            assert!(kind != MapKind::Colonial || (resources >= 8 && cities >= 3), "{name}: {resources} e {cities}");
            for site in &map.sites {
                let (room, away) = if site.kind == SiteKind::City { (6, 30) } else { (2, 18) };
                let open = near(map, site.tile, room).all(|(x, y)| map.isPassableTile(x, y) && map.tile(x, y) != Some(TerrainType::River));
                assert!(open, "{name}: {site:?} fechado: {:?}", near(map, site.tile, room + 1).map(|(x, y)| map.tile(x, y).unwrap()).collect::<Vec<_>>());
                assert!(sites.iter().all(|&(x, y)| x.abs_diff(site.tile.0).pow(2) + y.abs_diff(site.tile.1).pow(2) >= away * away), "{name}: {site:?}");
            }
        });
    }

    /// O mapa pré-definido é o mesmo para qualquer semente e número de impérios; com menos deles, os lugares são
    /// alguns dos conhecidos.
    #[test]
    fn presetsNeverChange() {
        for kind in MapKind::PRESETS {
            let plan = |seed| MapPlan { kind, side: 128, seed, options: MapOptions { islands: seed == 9, ..Default::default() } };
            let all = plan(1).startSites(4);
            let two = plan(9).startSites(2);
            assert!(two.iter().all(|s| all.contains(s)), "{kind:?}");
            let (a, b) = (plan(1).generate(&all), plan(9).generate(&two));
            assert!(a.tiles() == b.tiles() && a.heights() == b.heights() && a.sites == b.sites && a.seed == b.seed, "{kind:?}");
        }
    }
}
