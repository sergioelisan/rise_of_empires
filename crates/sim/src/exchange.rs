//! Compra e venda de Alimento, Madeira e Ferro por Riqueza, em lotes, em qualquer Mercado ou no Fórum.
//! Os preços são um só para todos os impérios da partida: cada compra os sobe, cada venda os baixa e, com o
//! tempo, eles voltam ao normal.

use serde::{Deserialize, Serialize};

use crate::TICKS_PER_SECOND;
use crate::command::{BuildingId, PlayerId};
use crate::data::{ResourceBundle, ResourceKind};
use crate::world::SimWorld;

/// Quanto se compra ou vende de cada vez.
pub const LOT: i32 = 100;
/// O que se negocia e quanto vale um lote, em Riqueza, com o preço normal.
pub const GOODS: [(ResourceKind, i32); 3] = [(ResourceKind::Food, 80), (ResourceKind::Wood, 80), (ResourceKind::Metal, 100)];
/// Parte do mercado, em %: soma na compra e desconta na venda. Sem ela, vender e recomprar sairia de graça.
const FEE_PCT: i32 = 20;

/// O preço, em % do normal: quanto muda a cada lote e entre que valores fica.
const NORMAL: i32 = 100;
const STEP: i32 = 5;
const LOWEST: i32 = 25;
const HIGHEST: i32 = 400;
/// De quanto em quanto tempo o preço anda 1% na direção do normal.
const RECOVERY_TICKS: u64 = 10 * TICKS_PER_SECOND as u64;

/// Preço de cada recurso, em % do normal, na ordem de `GOODS`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Prices([i32; 3]);

impl Default for Prices {
    fn default() -> Self {
        Self([NORMAL; 3])
    }
}

impl Prices {
    pub(crate) fn areNormal(&self) -> bool {
        *self == Self::default()
    }
}

/// O que um lote custa e rende agora, em Riqueza.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Quote {
    pub resource: ResourceKind,
    /// Preço atual, em % do normal.
    pub pct: i32,
    pub buy: i32,
    pub sell: i32,
}

/// O preço depois de um lote. A própria compra ou venda já é feita por ele: assim, comprar e vender em seguida
/// nunca dá lucro.
fn moved(pct: i32, buy: bool) -> i32 {
    (if buy { pct + STEP } else { pct - STEP }).clamp(LOWEST, HIGHEST)
}

impl SimWorld {
    /// Preços de agora, na ordem de `GOODS`.
    pub fn quotes(&self) -> [Quote; 3] {
        std::array::from_fn(|i| {
            let ((resource, base), pct) = (GOODS[i], self.prices.0[i]);
            Quote {
                resource,
                pct,
                buy: (base * moved(pct, true) * (100 + FEE_PCT) + 9_999) / 10_000,
                sell: base * moved(pct, false) * (100 - FEE_PCT) / 10_000,
            }
        })
    }

    /// Se `owner` pode negociar nesta construção: um Mercado ou Fórum dele em funcionamento.
    pub fn canExchangeAt(&self, owner: PlayerId, building: BuildingId) -> bool {
        self.market(building).is_some_and(|b| b.owner == owner && b.demolition.is_none())
    }

    /// Compra ou vende um lote, se o império tiver com que pagar.
    pub(crate) fn exchange(&mut self, owner: PlayerId, building: BuildingId, resource: ResourceKind, buy: bool) {
        if !self.canExchangeAt(owner, building) {
            return;
        }
        let Some(i) = GOODS.iter().position(|&(kind, _)| kind == resource) else { return };
        let quote = self.quotes()[i];
        let (mut goods, mut wealth) = (ResourceBundle::ZERO, ResourceBundle::ZERO);
        goods.addOne(resource, LOT);
        wealth.wealth = if buy { quote.buy } else { quote.sell };
        let (paid, received) = if buy { (wealth, goods) } else { (goods, wealth) };
        let Some(p) = self.playerMut(owner).filter(|p| p.resources.canAfford(&paid)) else { return };
        p.resources.subtract(&paid);
        p.resources.add(&received);
        self.prices.0[i] = moved(quote.pct, buy);
    }

    /// Leva os preços de volta ao normal, aos poucos.
    pub(crate) fn stepPrices(&mut self) {
        if self.tick % RECOVERY_TICKS == 0 {
            for pct in &mut self.prices.0 {
                *pct += (NORMAL - *pct).signum();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::command::Command;
    use crate::data::GameData;
    use crate::map::MapGrid;
    use crate::mapgen::MapKind;
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);

    fn withMarkets() -> (SimWorld, BuildingId, BuildingId) {
        let map = MapGrid::generate(MapKind::Plains, 128, 128, 1);
        let mut world = SimWorld::newMatch(map, GameData::loadDefault(), "roma", "grecia");
        for p in &mut world.players {
            p.resources = ResourceBundle { food: 20_000, wood: 20_000, metal: 20_000, wealth: 20_000, knowledge: 20_000 };
        }
        let [mine, theirs] = [ME, FOE].map(|owner| {
            let (x, y) = world.cities.iter().find(|c| c.owner == owner).unwrap().centerTile;
            let site = world.findBuildSiteNear((x + 5, y + 5), 2);
            world.spawnCompletedBuilding(owner, "market", site, None).unwrap()
        });
        (world, mine, theirs)
    }

    fn deal(owner: PlayerId, building: BuildingId, resource: ResourceKind, buy: bool) -> Command {
        Command::Exchange { owner, building, resource, buy }
    }

    fn stock(world: &SimWorld, kind: ResourceKind) -> i32 {
        world.player(ME).unwrap().resources.get(kind)
    }

    #[test]
    fn buyingRaisesThePriceAndSellingLowersIt() {
        let (mut world, mine, _) = withMarkets();
        for (i, (kind, base)) in GOODS.into_iter().enumerate() {
            let first = world.quotes()[i];
            assert_eq!((first.pct, first.buy, first.sell), (100, base * 126 / 100 + i32::from(base * 126 % 100 > 0), base * 76 / 100));
            let (goods, wealth) = (stock(&world, kind), stock(&world, ResourceKind::Wealth));
            world.applyCommand(&deal(ME, mine, kind, true));
            assert_eq!((stock(&world, kind), stock(&world, ResourceKind::Wealth)), (goods + LOT, wealth - first.buy));
            let dearer = world.quotes()[i];
            assert!(dearer.buy > first.buy && dearer.sell > first.sell);
            for _ in 0..2 {
                world.applyCommand(&deal(ME, mine, kind, false));
            }
            let cheaper = world.quotes()[i];
            assert_eq!(cheaper.pct, 95);
            assert!(cheaper.buy < first.buy && cheaper.sell < first.sell);
        }
    }

    /// Nenhuma sequência de compras seguida das mesmas vendas, ou o contrário, dá lucro.
    #[test]
    fn tradingBackAndForthNeverPays() {
        let (mut world, mine, _) = withMarkets();
        for start in LOWEST..=HIGHEST {
            for lots in [1, 2, 10, 100] {
                for buyFirst in [true, false] {
                    world.prices = Prices([start; 3]);
                    world.players[0].resources = ResourceBundle { metal: 1_000_000, wealth: 1_000_000, ..ResourceBundle::ZERO };
                    for buy in [buyFirst, !buyFirst] {
                        for _ in 0..lots {
                            world.applyCommand(&deal(ME, mine, ResourceKind::Metal, buy));
                        }
                    }
                    assert_eq!(stock(&world, ResourceKind::Metal), 1_000_000);
                    assert!(stock(&world, ResourceKind::Wealth) < 1_000_000, "{start}% {lots}");
                }
            }
        }
    }

    #[test]
    fn everyEmpireSharesThePricesAndTheyRecover() {
        let (mut world, _, theirs) = withMarkets();
        for _ in 0..10 {
            world.applyCommand(&deal(FOE, theirs, ResourceKind::Wood, false));
        }
        assert_eq!(world.quotes().map(|q| q.pct), [100, 50, 100]);
        for _ in 0..25 * RECOVERY_TICKS {
            world.step(&[]);
        }
        assert_eq!(world.quotes()[1].pct, 75);
        for _ in 0..30 * RECOVERY_TICKS {
            world.step(&[]);
        }
        assert!(world.prices.areNormal());
    }

    #[test]
    fn dealsNeedAWorkingMarketAndEnoughToPay() {
        let (mut world, mine, theirs) = withMarkets();
        let center = world.cities.iter().find(|c| c.owner == ME).unwrap().buildingId;
        let before = world.checksum();
        // Nem no mercado dos outros, nem fora de um, nem o que não se negocia.
        world.applyCommand(&deal(ME, theirs, ResourceKind::Food, true));
        world.applyCommand(&deal(ME, center, ResourceKind::Food, true));
        world.applyCommand(&deal(ME, mine, ResourceKind::Knowledge, false));
        world.applyCommand(&deal(ME, mine, ResourceKind::Wealth, false));
        assert_eq!(world.checksum(), before);
        world.players[0].resources = ResourceBundle { food: LOT - 1, wealth: world.quotes()[0].buy - 1, ..ResourceBundle::ZERO };
        let before = world.checksum();
        for buy in [true, false] {
            world.applyCommand(&deal(ME, mine, ResourceKind::Food, buy));
        }
        assert_eq!(world.checksum(), before);
        world.applyCommand(&Command::Demolish { owner: ME, building: mine, start: true });
        assert!(!world.canExchangeAt(ME, mine));

        // O Fórum negocia como um Mercado.
        world.players[0].age = 1;
        let (x, y) = world.cities.iter().find(|c| c.owner == ME).unwrap().centerTile;
        let site = world.findBuildSiteNear((x - 9, y - 8), 4);
        let forum = world.spawnCompletedBuilding(ME, "forum", site, None).unwrap();
        assert!(world.canExchangeAt(ME, forum));
    }

    #[test]
    fn savesKeepThePricesAndOldOnesStartNormal() {
        let (mut world, mine, _) = withMarkets();
        world.applyCommand(&deal(ME, mine, ResourceKind::Metal, true));
        let ron = serializeWorld(&world).unwrap();
        let loaded = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        assert_eq!((loaded.prices, loaded.checksum()), (world.prices, world.checksum()));

        let (start, end) = (ron.find("prices:").unwrap(), ron.find("roads:").unwrap());
        let old = deserializeWorld(&format!("{}{}", &ron[..start], &ron[end..]), GameData::loadDefault()).unwrap();
        assert!(old.prices.areNormal());
    }

    /// Com sobra de um recurso, a IA o vende; com falta, compra, sem gastar a Riqueza de que precisa.
    #[test]
    fn aiSellsWhatIsLeftOverAndBuysWhatItLacks() {
        for (food, wood, wealth, sold) in [(3000, 300, 100, true), (300, 0, 3000, false)] {
            let (mut world, ..) = withMarkets();
            world.players[1].aiDifficulty = Some(AiDifficulty::Hard);
            world.players[1].resources = ResourceBundle { food, wood, metal: 300, wealth, knowledge: 0 };
            for _ in 0..60 {
                world.step(&[]);
            }
            let [foodPct, woodPct, _] = world.quotes().map(|q| q.pct);
            assert!(if sold { foodPct < 100 } else { woodPct > 100 }, "{foodPct}% {woodPct}%");
        }
    }
}
