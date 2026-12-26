//! Caminhos longos em mapas grandes. O mapa é dividido em setores e cada setor, em regiões: tiles que se
//! alcançam sem sair dele. Uma viagem é decidida primeiro entre regiões, que são poucas, e só depois tile a
//! tile, num pedaço pequeno do mapa por vez. Tudo aqui depende só do mapa e das construções, nunca do que
//! foi calculado antes: máquinas diferentes, ou uma partida recarregada, chegam ao mesmo caminho.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

/// Lado de um setor, em tiles.
const SECTOR: u32 = 16;
/// Custo de passar a um setor vizinho de lado e na diagonal. A diagonal custa mais que um passo de lado, e
/// isso garante que toda região no meio de um trecho está mais perto do destino que a do começo dele.
const SIDE: u32 = 10;
const DIAGONAL: u32 = 14;
pub const UNREACHABLE: u32 = u32::MAX;

/// Região dentro de um setor: índice do setor e número dela, a partir de 1.
type Place = (u32, u8);

#[derive(Clone, Debug, Default)]
struct Sector {
    /// Regiões dos setores vizinhos de lado que cada região daqui toca.
    links: Vec<Vec<Place>>,
}

#[derive(Clone, Debug)]
pub struct RegionMap {
    width: u32,
    height: u32,
    columns: u32,
    /// Número da região de cada tile no setor dele; 0 onde não se passa.
    labels: Vec<u8>,
    sectors: Vec<Sector>,
    /// Número global da primeira região de cada setor.
    first: Vec<u32>,
    count: u32,
}

/// Caminho entre regiões até um destino, a partir de qualquer lugar.
#[derive(Clone, Debug)]
pub struct Route {
    /// Custo de cada região até o destino.
    pub costs: Vec<u32>,
    /// Próxima região do caminho. Na diagonal, entre as duas há outra, mais perto do destino que a primeira.
    next: Vec<Option<u32>>,
}

impl RegionMap {
    pub fn new(width: u32, height: u32, passable: &[bool]) -> Self {
        let columns = width.div_ceil(SECTOR);
        let sectors = columns * height.div_ceil(SECTOR);
        let mut map = Self {
            width,
            height,
            columns,
            labels: vec![0; passable.len()],
            sectors: vec![Sector::default(); sectors as usize],
            first: Vec::new(),
            count: 0,
        };
        map.update(passable, &(0..sectors).collect::<Vec<_>>());
        map
    }

    /// Setor de um tile.
    pub fn sectorAt(&self, tx: u32, ty: u32) -> u32 {
        ty / SECTOR * self.columns + tx / SECTOR
    }

    /// Primeiro tile e o seguinte ao último de um setor, em cada eixo.
    pub fn bounds(&self, sector: u32) -> ((u32, u32), (u32, u32)) {
        let (x, y) = (sector % self.columns * SECTOR, sector / self.columns * SECTOR);
        ((x, y), ((x + SECTOR).min(self.width), (y + SECTOR).min(self.height)))
    }

    /// Refaz os setores em que algum tile mudou.
    pub fn update(&mut self, passable: &[bool], changed: &[u32]) {
        for &sector in changed {
            self.label(passable, sector);
        }
        let columns = self.columns as i32;
        let mut stale: Vec<u32> = changed
            .iter()
            .flat_map(|&s| {
                let (x, y) = (s as i32 % columns, s as i32 / columns);
                [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)].map(|(dx, dy)| (x + dx, y + dy))
            })
            .filter(|&(x, y)| x >= 0 && y >= 0 && x < columns && ((y * columns + x) as usize) < self.sectors.len())
            .map(|(x, y)| (y * columns + x) as u32)
            .collect();
        stale.sort_unstable();
        stale.dedup();
        for sector in stale {
            self.link(sector);
        }
        self.count = 0;
        self.first.clear();
        for sector in &self.sectors {
            self.first.push(self.count);
            self.count += sector.links.len() as u32;
        }
    }

    fn label(&mut self, passable: &[bool], sector: u32) {
        let ((x0, y0), (x1, y1)) = self.bounds(sector);
        let w = self.width;
        for y in y0..y1 {
            self.labels[(y * w + x0) as usize..(y * w + x1) as usize].fill(0);
        }
        let mut regions = 0;
        let mut open = Vec::new();
        for start in (y0..y1).flat_map(|y| (x0..x1).map(move |x| (x, y))) {
            let i = (start.1 * w + start.0) as usize;
            if !passable[i] || self.labels[i] != 0 {
                continue;
            }
            // Um setor tem no máximo 128 regiões: um tabuleiro de xadrez.
            regions += 1;
            self.labels[i] = regions;
            open.push(start);
            while let Some((x, y)) = open.pop() {
                for (nx, ny) in [(x + 1, y), (x.wrapping_sub(1), y), (x, y + 1), (x, y.wrapping_sub(1))] {
                    // Abaixo de zero vira um número enorme e também fica de fora.
                    if nx < x0 || ny < y0 || nx >= x1 || ny >= y1 {
                        continue;
                    }
                    let n = (ny * w + nx) as usize;
                    if passable[n] && self.labels[n] == 0 {
                        self.labels[n] = regions;
                        open.push((nx, ny));
                    }
                }
            }
        }
        self.sectors[sector as usize].links = vec![Vec::new(); usize::from(regions)];
    }

    fn link(&mut self, sector: u32) {
        let ((x0, y0), (x1, y1)) = self.bounds(sector);
        let mut links = vec![Vec::new(); self.sectors[sector as usize].links.len()];
        let mut touch = |(x, y): (u32, u32), (nx, ny): (u32, u32)| {
            if nx >= self.width || ny >= self.height {
                return;
            }
            let (here, there) = (self.labels[(y * self.width + x) as usize], self.labels[(ny * self.width + nx) as usize]);
            if here != 0 && there != 0 {
                let place = (self.sectorAt(nx, ny), there);
                let links: &mut Vec<Place> = &mut links[usize::from(here) - 1];
                if !links.contains(&place) {
                    links.push(place);
                }
            }
        };
        for x in x0..x1 {
            touch((x, y0), (x, y0.wrapping_sub(1)));
            touch((x, y1 - 1), (x, y1));
        }
        for y in y0..y1 {
            touch((x0, y), (x0.wrapping_sub(1), y));
            touch((x1 - 1, y), (x1, y));
        }
        for links in &mut links {
            links.sort_unstable();
        }
        self.sectors[sector as usize].links = links;
    }

    /// Região de um tile; `None` onde não se passa.
    pub fn at(&self, tx: u32, ty: u32) -> Option<u32> {
        if tx >= self.width || ty >= self.height {
            return None;
        }
        let label = self.labels[(ty * self.width + tx) as usize];
        (label != 0).then(|| self.node((self.sectorAt(tx, ty), label)))
    }

    fn node(&self, (sector, label): Place) -> u32 {
        self.first[sector as usize] + u32::from(label) - 1
    }

    pub fn sectorOf(&self, node: u32) -> u32 {
        // Setores sem regiões repetem o número do seguinte: vale o último que começa até `node`.
        self.first.partition_point(|&first| first <= node) as u32 - 1
    }

    /// Regiões dos setores a até `reach` setores do de `node`.
    pub fn nearby(&self, node: u32, reach: u32) -> impl Iterator<Item = u32> {
        let (sector, rows) = (self.sectorOf(node), self.sectors.len() as u32 / self.columns);
        let (x, y) = (sector % self.columns, sector / self.columns);
        (y.saturating_sub(reach)..(y + reach + 1).min(rows))
            .flat_map(move |y| (x.saturating_sub(reach)..(x + reach + 1).min(self.columns)).map(move |x| y * self.columns + x))
            .flat_map(|sector| {
                let first = self.first[sector as usize];
                first..first + self.sectors[sector as usize].links.len() as u32
            })
    }

    fn links(&self, node: u32) -> &[Place] {
        let sector = self.sectorOf(node) as usize;
        &self.sectors[sector].links[(node - self.first[sector]) as usize]
    }

    /// Regiões aonde se vai de `node` num passo, e o custo dele.
    fn steps(&self, node: u32, mut visit: impl FnMut(u32, u32)) {
        let (sector, columns) = (self.sectorOf(node), self.columns);
        for &side in self.links(node) {
            visit(self.node(side), SIDE);
            for &(corner, label) in &self.sectors[side.0 as usize].links[usize::from(side.1) - 1] {
                if corner % columns != sector % columns && corner / columns != sector / columns {
                    visit(self.node((corner, label)), DIAGONAL);
                }
            }
        }
    }

    /// Caminhos de todas as regiões até as de `goals`.
    pub fn route(&self, goals: &[u32]) -> Route {
        let mut route = Route { costs: vec![UNREACHABLE; self.count as usize], next: vec![None; self.count as usize] };
        let mut queue = BinaryHeap::new();
        for &goal in goals {
            route.costs[goal as usize] = 0;
            queue.push(Reverse((0, goal)));
        }
        while let Some(Reverse((spent, node))) = queue.pop() {
            if spent > route.costs[node as usize] {
                continue;
            }
            self.steps(node, |other, cost| {
                let total = spent + cost;
                if total < route.costs[other as usize] {
                    route.costs[other as usize] = total;
                    route.next[other as usize] = Some(node);
                    queue.push(Reverse((total, other)));
                }
            });
        }
        route
    }

    /// Visita as regiões alcançáveis das mais próximas de `starts` às mais distantes, até `visit` aceitar uma.
    pub fn spread(&self, starts: &[u32], mut visit: impl FnMut(u32) -> bool) {
        let mut costs = vec![UNREACHABLE; self.count as usize];
        let mut queue = BinaryHeap::new();
        for &start in starts {
            costs[start as usize] = 0;
            queue.push(Reverse((0, start)));
        }
        while let Some(Reverse((spent, node))) = queue.pop() {
            if spent > costs[node as usize] {
                continue;
            }
            if visit(node) {
                return;
            }
            self.steps(node, |other, cost| {
                if spent + cost < costs[other as usize] {
                    costs[other as usize] = spent + cost;
                    queue.push(Reverse((spent + cost, other)));
                }
            });
        }
    }
}

impl Route {
    /// Região aonde o caminho leva a partir de `node` depois de avançar ao menos `length` de custo.
    pub fn after(&self, node: u32, length: u32) -> u32 {
        let goal = self.costs[node as usize].saturating_sub(length);
        let mut at = node;
        while let Some(next) = self.next[at as usize].filter(|_| self.costs[at as usize] > goal) {
            at = next;
        }
        at
    }
}
