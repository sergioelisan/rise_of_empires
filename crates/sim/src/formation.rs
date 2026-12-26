//! Onde cada tropa de um grupo para. Com um General na seleção, cada uma ocupa o lugar da sua função na
//! ordem de batalha; sem ele, o grupo chega solto, como uma multidão em volta do ponto.

use crate::data::FormationKind;
use crate::math::{Fx, Vec2Fx, fxFromHundredths};

/// Função da unidade na ordem de batalha.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Role {
    General,
    Infantry,
    Cavalry,
    Archer,
    Siege,
    /// Carruagens e cidadãos: o que o exército protege.
    Baggage,
}

/// Lugar em meios passos: quanto à direita e quanto atrás do centro da formação.
type Cell = (i32, i32);

/// Um passo, em centésimos de tile: a distância entre vizinhos em formação.
const PACE: i32 = 115;

/// Deslocamento de cada tropa em relação ao destino, na ordem em que vieram. `side` é a posição atual
/// de cada uma ao longo da linha: entre iguais, quem já está à direita fica à direita, sem se cruzarem.
pub fn battleOrder(troops: &[(Role, Fx)], formation: FormationKind, forward: Vec2Fx) -> Vec<Vec2Fx> {
    let count = |role: Role| troops.iter().filter(|(r, _)| *r == role).count();
    let mut cells = match formation {
        FormationKind::Box => square(count),
        FormationKind::Line => line(count),
        FormationKind::Wedge => wedge(count),
    };
    // O meio da formação cai no destino.
    let (front, rear) = cells.iter().fold((i32::MAX, i32::MIN), |(a, b), (_, c)| (a.min(c.1), b.max(c.1)));
    let mut order: Vec<usize> = (0..troops.len()).collect();
    order.sort_by_key(|&i| (troops[i], i));
    cells.sort();
    let right = forward.perpendicular();
    let half = fxFromHundredths(PACE) / Fx::from_num(2);
    let mut out = vec![Vec2Fx::ZERO; troops.len()];
    for (i, (_, (across, back))) in order.into_iter().zip(cells) {
        let back = Fx::from_num(2 * back - front - rear) / Fx::from_num(2);
        out[i] = right * (Fx::from_num(across) * half) - forward * (back * half);
    }
    out
}

/// Fileiras centradas de até `columns` tropas a partir de `back`; devolve onde começa a próxima.
fn rows(cells: &mut Vec<(Role, Cell)>, role: Role, count: usize, columns: usize, mut back: i32) -> i32 {
    let mut left = count as i32;
    while left > 0 {
        let wide = left.min(columns.max(1) as i32);
        cells.extend((0..wide).map(|i| (role, (2 * i - (wide - 1), back))));
        left -= wide;
        back += 2;
    }
    back
}

/// Ordem de batalha clássica: infantaria à frente, atiradores logo atrás, cavalaria nos dois flancos,
/// General atrás do centro e, por último, cerco e suprimentos.
fn line(count: impl Fn(Role) -> usize) -> Vec<(Role, Cell)> {
    let mut cells = Vec::new();
    let (infantry, archers, cavalry) = (count(Role::Infantry), count(Role::Archer), count(Role::Cavalry));
    let depth = match infantry {
        0..=8 => 1,
        9..=24 => 2,
        _ => 3,
    };
    let columns = infantry.div_ceil(depth);
    let back = rows(&mut cells, Role::Infantry, infantry, columns, 0);
    let mut back = rows(&mut cells, Role::Archer, archers, columns.max(6), back);
    if cells.is_empty() {
        // Só cavaleiros: eles são a linha.
        back = rows(&mut cells, Role::Cavalry, cavalry, 8, 0);
    } else {
        let edge = cells.iter().map(|(_, c)| c.0).max().unwrap_or(0);
        for i in 0..cavalry as i32 {
            let (side, place) = (if i % 2 == 0 { 1 } else { -1 }, i / 2);
            // Meio passo de folga até a infantaria, em esquadrões de duas fileiras.
            cells.push((Role::Cavalry, (side * (edge + 3 + 2 * (place / 2)), 2 * (place % 2))));
        }
        back = back.max(if cavalry > 2 { 4 } else { 2 });
    }
    back = rows(&mut cells, Role::General, count(Role::General), 4, back);
    back = rows(&mut cells, Role::Siege, count(Role::Siege), columns.max(4), back);
    rows(&mut cells, Role::Baggage, count(Role::Baggage), columns.max(4), back);
    cells
}

/// Quadrado defensivo: infantaria por fora, de frente para todos os lados, e no miolo o General, os
/// suprimentos, o cerco e os atiradores.
fn square(count: impl Fn(Role) -> usize) -> Vec<(Role, Cell)> {
    const FROM_CENTER: [Role; 6] =
        [Role::General, Role::Baggage, Role::Siege, Role::Archer, Role::Cavalry, Role::Infantry];
    let total: usize = FROM_CENTER.iter().map(|&r| count(r)).sum();
    let side = (1..).find(|s| s * s >= total).unwrap_or(1) as i32;
    let at = |i: i32| 2 * i - (side - 1);
    let ring = |(x, y): Cell| (x.abs().max(y.abs()), x * x + y * y);
    let mut grid: Vec<Cell> = (0..side * side).map(|i| (at(i % side), at(i / side))).collect();
    // Faltando gente para fechar o quadrado, abrem-se primeiro os cantos de trás.
    grid.sort_by_key(|&c| (ring(c), c.1, c.0));
    grid.truncate(total);
    grid.sort_by_key(|&c| (ring(c), -c.1, c.0));
    FROM_CENTER.iter().flat_map(|&r| std::iter::repeat_n(r, count(r))).zip(grid).collect()
}

/// Cunha de choque: a cavalaria abre na ponta, a infantaria segue pelas bordas, os atiradores e o General
/// vão protegidos no miolo, e cerco e suprimentos atrás de tudo.
fn wedge(count: impl Fn(Role) -> usize) -> Vec<(Role, Cell)> {
    let generals = count(Role::General);
    let order = [Role::Cavalry, Role::Infantry, Role::Archer];
    let total = generals + order.iter().map(|&r| count(r)).sum::<usize>();
    // (de dentro, lugar), fileira por fileira, cada uma com um a mais que a anterior
    let mut places: Vec<(bool, Cell)> = Vec::new();
    let mut back = 0;
    while places.len() < total {
        let wide = (back / 2 + 1).min((total - places.len()) as i32);
        places.extend((0..wide).map(|i| (i > 0 && i < wide - 1, (2 * i - (wide - 1), back))));
        back += 2;
    }
    let mut cells = Vec::new();
    for _ in 0..generals {
        // A dois terços do comprimento fica o meio da cunha.
        let middle = (0..places.len()).min_by_key(|&i| {
            let (inner, (x, y)) = places[i];
            (!inner, (3 * y - 2 * (back - 2)).abs() + 3 * x.abs(), x)
        });
        if let Some(i) = middle {
            cells.push((Role::General, places.remove(i).1));
        }
    }
    places.sort_by_key(|&(inner, (x, y))| (inner, y, x));
    let fighters = order.iter().flat_map(|&r| std::iter::repeat_n(r, count(r)));
    cells.extend(fighters.zip(places).map(|(role, (_, cell))| (role, cell)));
    back = rows(&mut cells, Role::Siege, count(Role::Siege), 6, back);
    rows(&mut cells, Role::Baggage, count(Role::Baggage), 6, back);
    cells
}

/// Deslocamentos de um grupo sem General: pontos irregulares em volta do destino. Cada unidade, cuja
/// posição em relação ao centro do grupo é `from`, fica com o mais próximo do lado em que já está.
pub fn looseSpots(from: &[Vec2Fx], seed: u32) -> Vec<Vec2Fx> {
    if from.len() < 2 {
        return vec![Vec2Fx::ZERO; from.len()];
    }
    let radius = (1..).find(|r| (2 * r + 1) * (2 * r + 1) >= 2 * from.len() as i32).unwrap_or(1);
    let mut spots: Vec<Vec2Fx> = (-radius..=radius)
        .flat_map(|y| (-radius..=radius).map(move |x| (x, y)))
        .map(|(x, y)| {
            // Desvio de até 0,28 tile, que muda com o destino. Entre vizinhos sobra ao menos 0,79.
            let hash = (((x + 64) as u32).wrapping_mul(73_856_093) ^ ((y + 64) as u32).wrapping_mul(19_349_663) ^ seed.wrapping_mul(83_492_791))
                .wrapping_mul(2_654_435_761);
            let jitter = |bits: u32| ((bits & 0xff) % 57) as i32 - 28;
            Vec2Fx::new(
                fxFromHundredths(135 * x + jitter(hash >> 8)),
                fxFromHundredths(135 * y + jitter(hash >> 20)),
            )
        })
        .collect();
    spots.sort_by_key(|p| (p.lengthSquared(), p.x, p.y));
    spots.truncate(from.len());
    // Os mais afastados escolhem primeiro, para ninguém atravessar o grupo.
    let mut order: Vec<usize> = (0..from.len()).collect();
    order.sort_by_key(|&i| (std::cmp::Reverse(from[i].lengthSquared()), i));
    let mut out = vec![Vec2Fx::ZERO; from.len()];
    for i in order {
        let near = (0..spots.len()).min_by_key(|&s| (spots[s].distanceSquared(from[i]), s));
        if let Some(s) = near {
            out[i] = spots.remove(s);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use Role::*;

    fn apart(spots: &[Vec2Fx], gap: i32) {
        for (i, a) in spots.iter().enumerate() {
            for b in &spots[i + 1..] {
                assert!(a.distance(*b) >= fxFromHundredths(gap), "{a:?} {b:?}");
            }
        }
    }

    /// (direita, atrás) de cada tropa, marchando para o leste (+X).
    fn arrange(roles: &[Role], formation: FormationKind) -> Vec<(Fx, Fx)> {
        let forward = Vec2Fx::fromInts(1, 0);
        let right = forward.perpendicular();
        let troops: Vec<_> = roles.iter().map(|&r| (r, Fx::ZERO)).collect();
        let spots = battleOrder(&troops, formation, forward);
        assert_eq!(spots.len(), roles.len());
        apart(&spots, 110);
        spots.iter().map(|p| (p.x * right.x + p.y * right.y, -p.x)).collect()
    }

    fn army(counts: &[(Role, usize)]) -> Vec<Role> {
        counts.iter().flat_map(|&(r, n)| std::iter::repeat_n(r, n)).collect()
    }

    #[test]
    fn everyArmyFitsEveryFormation() {
        for formation in [FormationKind::Box, FormationKind::Line, FormationKind::Wedge] {
            for n in 0..40usize {
                arrange(&army(&[(General, 1), (Infantry, n), (Archer, n / 2), (Cavalry, n / 3), (Siege, n % 5), (Baggage, n % 3)]), formation);
                arrange(&army(&[(General, 1 + n % 3), (Cavalry, n)]), formation);
                arrange(&army(&[(General, 1), (Siege, n % 9)]), formation);
            }
        }
    }

    #[test]
    fn lineKeepsInfantryAheadAndCavalryOnBothFlanks() {
        let roles = army(&[(Siege, 2), (Archer, 6), (Cavalry, 4), (General, 1), (Infantry, 8), (Baggage, 1)]);
        let at = arrange(&roles, FormationKind::Line);
        let of = |role| roles.iter().zip(&at).filter(move |(r, _)| **r == role).map(|(_, p)| *p);
        let reach = of(Infantry).map(|p| p.0.abs()).max().unwrap();
        assert!(of(Archer).all(|a| of(Infantry).all(|i| i.1 < a.1)));
        assert!(of(Cavalry).all(|c| c.0.abs() > reach));
        assert_eq!(of(Cavalry).filter(|c| c.0 > Fx::ZERO).count(), 2);
        assert!(of(General).all(|g| g.0 == Fx::ZERO && of(Archer).all(|a| a.1 < g.1)));
        assert!(of(Siege).all(|s| of(General).all(|g| g.1 < s.1)));
    }

    #[test]
    fn squareSurroundsTheProtectedTroops() {
        let roles = army(&[(General, 1), (Archer, 6), (Baggage, 1), (Siege, 1), (Infantry, 16)]);
        let at = arrange(&roles, FormationKind::Box);
        let edge = at.iter().map(|p| p.0.abs().max(p.1.abs())).max().unwrap();
        for (role, p) in roles.iter().zip(&at) {
            assert_eq!(p.0.abs().max(p.1.abs()) == edge, *role == Infantry, "{role:?} {p:?}");
        }
        assert_eq!(at[0], (Fx::ZERO, Fx::ZERO));
    }

    #[test]
    fn wedgeStrikesWithCavalryAndShieldsTheGeneral() {
        let roles = army(&[(General, 1), (Archer, 4), (Infantry, 7), (Cavalry, 3), (Siege, 2)]);
        let at = arrange(&roles, FormationKind::Wedge);
        let tip = (0..at.len()).min_by_key(|&i| at[i].1).unwrap();
        assert_eq!(roles[tip], Cavalry);
        let ahead = |i: usize| roles.iter().zip(&at).filter(|(r, p)| matches!(r, Cavalry | Infantry) && p.1 < at[i].1).count();
        assert!(ahead(0) >= 3);
        for i in 15..17 {
            assert!((0..15).all(|j| at[j].1 < at[i].1), "cerco atrás");
        }
    }

    #[test]
    fn looseGroupsStayIrregularAndApart() {
        for n in 2..60i32 {
            let from: Vec<_> = (0..n).map(|i| Vec2Fx::fromInts(i % 7 - 3, i / 7 - 3)).collect();
            let spots = looseSpots(&from, n as u32);
            assert_eq!(spots.len(), n as usize);
            apart(&spots, 75);
            if n > 8 {
                let columns: std::collections::BTreeSet<_> = spots.iter().map(|p| p.x).collect();
                assert!(columns.len() * 2 > spots.len(), "não formam fileiras");
            }
        }
        assert_ne!(looseSpots(&[Vec2Fx::ZERO; 9], 1), looseSpots(&[Vec2Fx::ZERO; 9], 2));
    }
}
