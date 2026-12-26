use serde::{Deserialize, Serialize};

use crate::command::{BuildingId, CityId, PlayerId};
use crate::map::MapGrid;
use crate::math::Vec2Fx;

/// Estado de visibilidade de um tile na névoa de guerra.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum FogState {
    #[default]
    Unexplored,
    Explored,
    Visible,
}

/// Cidade âncora da economia e das fronteiras nacionais.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct City {
    pub id: CityId,
    pub owner: PlayerId,
    pub name: String,
    pub centerTile: (u32, u32),
    pub buildingId: BuildingId,
    /// Raio base da cidade (cresce com eras, tecnologias e bônus de nação).
    pub baseRadius: u32,
    /// Progresso de captura quando a cidade está com 0 HP (0..100).
    pub captureProgress: u32,
    pub capturingPlayer: Option<PlayerId>,
    /// Posição em `BuildingDef::citySizes`; sai de `buildings` (ver `refreshCitySizes`).
    #[serde(default)]
    pub size: usize,
}

/// Mapa de fronteiras nacionais por tile.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TerritoryMap {
    pub width: u32,
    pub height: u32,
    #[serde(with = "crate::pack::tiles")]
    owners: Vec<Option<PlayerId>>,
    pub version: u64,
}

impl TerritoryMap {
    pub fn new(width: u32, height: u32) -> Self {
        Self { width, height, owners: vec![None; (width * height) as usize], version: 1 }
    }

    /// Recalcula a posse de cada tile a partir de todas as fontes de fronteira
    /// `(owner, centerTile, effectiveRadius)`. O dono mais próximo dentro do raio vence.
    pub fn recompute(&mut self, sources: &[(PlayerId, (u32, u32), u32)]) {
        self.owners.fill(None);
        // Distância ao quadrado até a fonte que tem o tile por ora. Cada fonte só olha o próprio alcance.
        let mut nearest = vec![i32::MAX; self.owners.len()];
        for &(owner, (sx, sy), radius) in sources {
            if radius == 0 {
                continue;
            }
            for ty in sy.saturating_sub(radius)..(sy + radius + 1).min(self.height) {
                for tx in sx.saturating_sub(radius)..(sx + radius + 1).min(self.width) {
                    let distSq = (tx as i32 - sx as i32).pow(2) + (ty as i32 - sy as i32).pow(2);
                    let i = (ty * self.width + tx) as usize;
                    // Desempate determinístico pelo PlayerId menor.
                    if distSq <= (radius * radius) as i32
                        && (distSq < nearest[i] || (distSq == nearest[i] && self.owners[i].is_none_or(|o| owner < o)))
                    {
                        nearest[i] = distSq;
                        self.owners[i] = Some(owner);
                    }
                }
            }
        }
        self.version += 1;
    }

    pub fn ownerAtTile(&self, tx: u32, ty: u32) -> Option<PlayerId> {
        if tx >= self.width || ty >= self.height {
            return None;
        }
        self.owners[(ty * self.width + tx) as usize]
    }

    pub fn ownerAtPos(&self, map: &MapGrid, pos: Vec2Fx) -> Option<PlayerId> {
        if self.width == 0 || self.height == 0 {
            return None;
        }
        let clamped = map.clampPoint(pos);
        let tx = (clamped.x.floor().to_num::<i32>()).clamp(0, self.width as i32 - 1) as u32;
        let ty = (clamped.y.floor().to_num::<i32>()).clamp(0, self.height as i32 - 1) as u32;
        self.ownerAtTile(tx, ty)
    }

    pub fn owners(&self) -> &[Option<PlayerId>] {
        &self.owners
    }
}

/// O que a última atualização da névoa deixou, para a próxima mexer só nos tiles que mudam.
#[derive(Clone, Debug, Default)]
pub struct FogTrail {
    /// Se `visible` corresponde à névoa: não corresponde logo depois de criar ou carregar a partida.
    known: bool,
    revealed: bool,
    visible: Vec<u32>,
}

/// Atualiza a névoa de guerra de um jogador com base nas fontes de visão `(centerTile, radius)` e diz
/// se algum tile mudou.
pub fn updateFog(
    width: u32,
    height: u32,
    fog: &mut [FogState],
    trail: &mut FogTrail,
    sources: &[((u32, u32), u32)],
    revealAll: bool,
) -> bool {
    let mut changed = false;
    if !trail.known || revealAll != trail.revealed {
        trail.visible = (0..fog.len() as u32).filter(|&i| fog[i as usize] == FogState::Visible).collect();
        if revealAll {
            for state in fog.iter_mut().filter(|s| **s == FogState::Unexplored) {
                *state = FogState::Explored;
            }
        }
        trail.known = true;
        trail.revealed = revealAll;
        changed = true;
    }
    let before = std::mem::take(&mut trail.visible);
    for &i in &before {
        if fog[i as usize] == FogState::Visible {
            fog[i as usize] = FogState::Explored;
        }
    }

    for &((cx, cy), radius) in sources {
        let r = radius as i32;
        let rSq = r * r;
        let minX = (cx as i32 - r).max(0);
        let maxX = (cx as i32 + r).min(width as i32 - 1);
        let minY = (cy as i32 - r).max(0);
        let maxY = (cy as i32 + r).min(height as i32 - 1);
        for ty in minY..=maxY {
            for tx in minX..=maxX {
                let dx = tx - cx as i32;
                let dy = ty - cy as i32;
                if dx * dx + dy * dy > rSq {
                    continue;
                }
                let i = ty as u32 * width + tx as u32;
                let state = &mut fog[i as usize];
                if *state != FogState::Visible {
                    changed |= *state == FogState::Unexplored;
                    *state = FogState::Visible;
                    trail.visible.push(i);
                }
            }
        }
    }
    changed || before.len() != trail.visible.len() || before.iter().any(|&i| fog[i as usize] != FogState::Visible)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A névoa só mexe no que muda, mas o resultado é o de recalcular tudo.
    #[test]
    fn fogFollowsMovingEyesAndTellsWhenItChanged() {
        const SIDE: u32 = 40;
        let mut fog = vec![FogState::Unexplored; (SIDE * SIDE) as usize];
        let mut plain = fog.clone();
        let mut trail = FogTrail::default();
        let mut eyes = vec![((5, 5), 4), ((30, 20), 6)];
        for step in 0..30 {
            if step % 3 != 0 {
                eyes[0].0 = (5 + step, 5 + step / 2);
            }
            if step == 20 {
                // Como depois de carregar um save.
                trail = FogTrail::default();
            }
            let reveal = step >= 25;
            let before = fog.clone();
            let changed = updateFog(SIDE, SIDE, &mut fog, &mut trail, &eyes, reveal);
            for (i, state) in plain.iter_mut().enumerate() {
                let (x, y) = (i as i32 % SIDE as i32, i as i32 / SIDE as i32);
                let seen = eyes.iter().any(|&((cx, cy), r)| (x - cx as i32).pow(2) + (y - cy as i32).pow(2) <= (r * r) as i32);
                *state = if seen {
                    FogState::Visible
                } else if *state == FogState::Visible || reveal {
                    FogState::Explored
                } else {
                    *state
                };
            }
            assert!(fog == plain, "passo {step}");
            assert!(changed || fog == before, "passo {step}: mudou sem avisar");
        }
        assert!(!updateFog(SIDE, SIDE, &mut fog, &mut trail, &eyes, true), "parado, nada muda");
    }

    #[test]
    fn eachTileGoesToTheNearestSource() {
        let mut map = TerritoryMap::new(40, 30);
        let sources = [(PlayerId(1), (10, 10), 8), (PlayerId(0), (18, 10), 8), (PlayerId(1), (38, 28), 5), (PlayerId(0), (3, 3), 0)];
        map.recompute(&sources);
        for (x, y) in (0..30).flat_map(|y| (0..40).map(move |x| (x, y))) {
            let away = |(sx, sy): (u32, u32)| sx.abs_diff(x).pow(2) + sy.abs_diff(y).pow(2);
            let near = sources.iter().filter(|s| s.2 > 0 && away(s.1) <= s.2 * s.2).min_by_key(|s| (away(s.1), s.0));
            assert_eq!(map.ownerAtTile(x, y), near.map(|s| s.0), "{x},{y}");
        }
    }
}
