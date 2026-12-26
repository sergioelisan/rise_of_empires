use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::mapgen::MapPlan;
use crate::math::{Fx, Vec2Fx};

/// Tipos de terreno da simulação. Determinam passabilidade e, nas fases seguintes, recursos.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TerrainType {
    Water,
    Sand,
    Grass,
    Forest,
    Hill,
    Mountain,
    /// Rio raso: as tropas o atravessam a pé, devagar. Não se constrói nele, e navios não passam.
    River,
}

/// O que muda na aparência do mapa. As regras são as mesmas em todos.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Climate {
    #[default]
    Temperate,
    Desert,
    Snow,
    Tropical,
}

/// O que um lugar reservado do mapa pode receber.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum SiteKind {
    /// Recurso exclusivo.
    Resource,
    /// Cidade independente.
    City,
}

/// Lugar que o gerador deixa plano, sem mata, montanha nem rio, longe das capitais.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct MapSite {
    pub tile: (u32, u32),
    pub kind: SiteKind,
}

impl TerrainType {
    /// Unidades terrestres podem atravessar este tile.
    pub fn isPassable(self) -> bool {
        matches!(self, Self::Sand | Self::Grass | Self::Hill | Self::River)
    }
}

/// Grade determinística do mapa: alturas nos vértices `(width + 1) x (height + 1)`
/// e tipos de terreno nos tiles `width x height`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MapGrid {
    pub width: u32,
    pub height: u32,
    pub seed: u64,
    #[serde(default)]
    pub climate: Climate,
    /// De onde o mapa veio, para outra partida poder usá-lo; falta nos saves antigos.
    #[serde(default)]
    pub plan: Option<MapPlan>,
    #[serde(default)]
    pub sites: Vec<MapSite>,
    #[serde(with = "crate::pack::heights")]
    heights: Vec<Fx>,
    #[serde(with = "crate::pack::tiles")]
    tiles: Vec<TerrainType>,
    #[serde(skip)]
    lands: OnceLock<Lands>,
}

/// Terras separadas pelo mar.
#[derive(Clone, Debug)]
struct Lands {
    /// Número da terra de cada tile; 0 no mar.
    labels: Vec<u16>,
    /// Tamanho de cada uma, em tiles; o do mar é zero.
    sizes: Vec<u32>,
}

/// Terras menores que isto, em tiles, são rochedos: não valem uma travessia.
const ISLET: u32 = 120;

impl MapGrid {
    /// Nível da superfície da água em unidades de mundo.
    pub const SEA_LEVEL: Fx = Fx::ZERO;

    /// Mapa plano de grama (útil para testes).
    pub fn new(width: u32, height: u32) -> Self {
        let vertexCount = ((width + 1) * (height + 1)) as usize;
        let tileCount = (width * height) as usize;
        Self {
            width,
            height,
            seed: 0,
            climate: Climate::Temperate,
            plan: None,
            sites: Vec::new(),
            lands: OnceLock::new(),
            heights: vec![Fx::ZERO; vertexCount],
            tiles: vec![TerrainType::Grass; tileCount],
        }
    }

    /// Altera o tipo de um tile específico (e rebaixa seus vértices quando definido como água).
    pub fn setTile(&mut self, x: u32, y: u32, tile: TerrainType) {
        if x >= self.width || y >= self.height {
            return;
        }
        self.tiles[(y * self.width + x) as usize] = tile;
        self.lands = OnceLock::new();
        if tile == TerrainType::Water {
            let stride = self.width + 1;
            let depth = -(Fx::from_num(35) / Fx::from_num(100));
            for dy in 0..=1u32 {
                for dx in 0..=1u32 {
                    let idx = ((y + dy) * stride + (x + dx)) as usize;
                    if self.heights[idx] > depth {
                        self.heights[idx] = depth;
                    }
                }
            }
        }
    }

    /// Monta o mapa a partir das grades prontas do gerador (`mapgen`). As alturas ficam em milésimos de
    /// tile, mais do que se vê na tela, para o save não guardar ruído.
    pub(crate) fn fromParts(
        width: u32,
        height: u32,
        seed: u64,
        climate: Climate,
        mut heights: Vec<Fx>,
        tiles: Vec<TerrainType>,
    ) -> Self {
        for height in &mut heights {
            *height = Fx::from_bits((height.to_bits() + (1 << 21)) & !((1 << 22) - 1));
        }
        Self { width, height, seed, climate, plan: None, sites: Vec::new(), heights, tiles, lands: OnceLock::new() }
    }

    /// Altura do vértice `(vx, vy)` da malha do terreno.
    pub fn vertexHeight(&self, vx: u32, vy: u32) -> Fx {
        let cx = vx.min(self.width);
        let cy = vy.min(self.height);
        self.heights[(cy * (self.width + 1) + cx) as usize]
    }

    /// Altura interpolada bilinearmente em qualquer ponto do mapa.
    pub fn heightAt(&self, p: Vec2Fx) -> Fx {
        if self.width == 0 || self.height == 0 {
            return Fx::ZERO;
        }
        let clamped = self.clampPoint(p);
        let maxX = self.width - 1;
        let maxY = self.height - 1;

        let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, maxX as i32) as u32;
        let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, maxY as i32) as u32;

        let fx = (clamped.x - Fx::from_num(tx)).clamp(Fx::ZERO, Fx::ONE);
        let fy = (clamped.y - Fx::from_num(ty)).clamp(Fx::ZERO, Fx::ONE);

        let h00 = self.vertexHeight(tx, ty);
        let h10 = self.vertexHeight(tx + 1, ty);
        let h01 = self.vertexHeight(tx, ty + 1);
        let h11 = self.vertexHeight(tx + 1, ty + 1);

        let top = lerpFx(h00, h10, fx);
        let bottom = lerpFx(h01, h11, fx);
        lerpFx(top, bottom, fy)
    }

    pub fn tile(&self, tx: u32, ty: u32) -> Option<TerrainType> {
        if tx < self.width && ty < self.height {
            Some(self.tiles[(ty * self.width + tx) as usize])
        } else {
            None
        }
    }

    pub fn tileAtPos(&self, p: Vec2Fx) -> Option<TerrainType> {
        if self.width == 0 || self.height == 0 {
            return None;
        }
        let clamped = self.clampPoint(p);
        let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, self.width as i32 - 1) as u32;
        let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, self.height as i32 - 1) as u32;
        self.tile(tx, ty)
    }

    pub fn isPassableTile(&self, tx: u32, ty: u32) -> bool {
        self.tile(tx, ty).is_some_and(TerrainType::isPassable)
    }

    pub fn isPassablePos(&self, p: Vec2Fx) -> bool {
        self.tileAtPos(p).is_some_and(TerrainType::isPassable)
    }

    pub fn tiles(&self) -> &[TerrainType] {
        &self.tiles
    }

    fn lands(&self) -> &Lands {
        self.lands.get_or_init(|| {
            let (w, h) = (self.width as usize, self.height as usize);
            let mut lands = Lands { labels: vec![0; self.tiles.len()], sizes: vec![0] };
            let mut open = Vec::new();
            for start in 0..self.tiles.len() {
                if self.tiles[start] == TerrainType::Water || lands.labels[start] != 0 {
                    continue;
                }
                // Mais terras do que cabem no número só num mapa de rochedos: as que passam ficam juntas na última.
                let label = u16::try_from(lands.sizes.len()).unwrap_or(u16::MAX);
                if usize::from(label) == lands.sizes.len() {
                    lands.sizes.push(0);
                }
                lands.labels[start] = label;
                open.push(start);
                while let Some(i) = open.pop() {
                    lands.sizes[usize::from(label)] += 1;
                    let (x, y) = (i % w, i / w);
                    let around = [(x > 0, i.wrapping_sub(1)), (x + 1 < w, i + 1), (y > 0, i.wrapping_sub(w)), (y + 1 < h, i + w)];
                    for (_, n) in around.into_iter().filter(|(inside, _)| *inside) {
                        if self.tiles[n] != TerrainType::Water && lands.labels[n] == 0 {
                            lands.labels[n] = label;
                            open.push(n);
                        }
                    }
                }
            }
            lands
        })
    }

    /// A terra a que o tile pertence: as que o mar separa têm números diferentes. `None` no mar.
    pub fn landAt(&self, tx: u32, ty: u32) -> Option<u16> {
        self.tile(tx, ty)?;
        Some(self.lands().labels[(ty * self.width + tx) as usize]).filter(|&land| land != 0)
    }

    /// Se do tile se chega por terra ao outro, sem contar matas, montanhas e construções no caminho.
    pub fn sameLand(&self, a: (u32, u32), b: (u32, u32)) -> bool {
        self.landAt(a.0, a.1).is_some_and(|land| self.landAt(b.0, b.1) == Some(land))
    }

    /// Se há mais de uma terra que valha uma travessia.
    pub fn hasOverseas(&self) -> bool {
        self.lands().sizes.iter().filter(|&&size| size >= ISLET).count() > 1
    }

    pub fn heights(&self) -> &[Fx] {
        &self.heights
    }

    pub fn countTerrain(&self, kind: TerrainType) -> usize {
        self.tiles.iter().filter(|&&t| t == kind).count()
    }

    /// Prende um ponto dentro dos limites do mapa.
    pub fn clampPoint(&self, p: Vec2Fx) -> Vec2Fx {
        Vec2Fx::new(
            p.x.clamp(Fx::ZERO, Fx::from_num(self.width)),
            p.y.clamp(Fx::ZERO, Fx::from_num(self.height)),
        )
    }

    /// Busca determinística pelo centro do tile passável mais próximo de `p`.
    pub fn findNearestPassable(&self, p: Vec2Fx) -> Option<Vec2Fx> {
        if self.width == 0 || self.height == 0 {
            return None;
        }
        let clamped = self.clampPoint(p);
        let cx = (clamped.x.floor().to_num::<i32>()).clamp(0, self.width as i32 - 1);
        let cy = (clamped.y.floor().to_num::<i32>()).clamp(0, self.height as i32 - 1);
        let half = Fx::ONE / Fx::from_num(2);

        if self.isPassableTile(cx as u32, cy as u32) {
            return Some(Vec2Fx::new(Fx::from_num(cx) + half, Fx::from_num(cy) + half));
        }

        let maxRadius = self.width.max(self.height) as i32;
        for radius in 1..=maxRadius {
            let mut best: Option<(i32, u32, u32)> = None;
            for dy in -radius..=radius {
                for dx in -radius..=radius {
                    if dx.abs().max(dy.abs()) != radius {
                        continue;
                    }
                    let tx = cx + dx;
                    let ty = cy + dy;
                    if tx < 0 || ty < 0 || tx >= self.width as i32 || ty >= self.height as i32 {
                        continue;
                    }
                    if self.isPassableTile(tx as u32, ty as u32) {
                        let distSq = dx * dx + dy * dy;
                        let candidate = (distSq, ty as u32, tx as u32);
                        if best.is_none_or(|b| candidate < b) {
                            best = Some(candidate);
                        }
                    }
                }
            }
            if let Some((_, ty, tx)) = best {
                return Some(Vec2Fx::new(Fx::from_num(tx) + half, Fx::from_num(ty) + half));
            }
        }
        None
    }
}

pub(crate) fn lerpFx(a: Fx, b: Fx, t: Fx) -> Fx {
    a + (b - a) * t
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn passabilityRulesMatchTerrainTypes() {
        assert!(!TerrainType::Water.isPassable());
        assert!(TerrainType::Sand.isPassable());
        assert!(TerrainType::Grass.isPassable());
        assert!(!TerrainType::Forest.isPassable());
        assert!(TerrainType::Hill.isPassable());
        assert!(!TerrainType::Mountain.isPassable());
    }

    #[test]
    fn heightAtInterpolatesCorners() {
        let mut map = MapGrid::new(2, 2);
        // Vértices do tile (0, 0): 0, 2, 4, 6 -> centro deve ser 3.
        map.heights[0] = Fx::from_num(0);
        map.heights[1] = Fx::from_num(2);
        map.heights[3] = Fx::from_num(4);
        map.heights[4] = Fx::from_num(6);

        assert_eq!(map.heightAt(Vec2Fx::fromInts(0, 0)), Fx::from_num(0));
        assert_eq!(map.heightAt(Vec2Fx::fromInts(1, 0)), Fx::from_num(2));
        let half = Fx::ONE / Fx::from_num(2);
        assert_eq!(map.heightAt(Vec2Fx::new(half, half)), Fx::from_num(3));
    }

    #[test]
    fn findNearestPassableAvoidsImpassable() {
        let mut map = MapGrid::new(5, 5);
        map.tiles[2 * 5 + 2] = TerrainType::Water;
        let found = map.findNearestPassable(Vec2Fx::fromInts(2, 2)).unwrap();
        assert!(map.isPassablePos(found));
        assert_ne!(map.tileAtPos(found), Some(TerrainType::Water));
    }
}
