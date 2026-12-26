//! Comércio entre mercados. Cada mercado mantém uma carruagem por destino, que vai e volta entre os dois.
//! Ela começa a render depois da primeira viagem completa e só enquanto estiver viva e na rota, e um
//! mercado sem carruagens em operação trabalha com metade da eficiência.

use serde::{Deserialize, Serialize};

use crate::command::{BuildingId, CityId, PlayerId, UnitId};
use crate::data::{GameData, UnitClass};
use crate::math::{Fx, Vec2Fx, fxFromHundredths};
use crate::world::{Building, SimWorld, Unit, UnitOrder};

/// Tipo de construção que comercia; o Fórum faz o trabalho de um Mercado.
const MARKET: &str = "market";

/// Rendimento dos mercadores, em %, com 0, 1, 2 e 3 ou mais carruagens em operação no mercado deles.
const EFFICIENCY: [i32; 4] = [50, 50, 75, 100];

/// Renda de uma carruagem, em centésimos por minuto: uma parte fixa e outra pela distância entre os
/// mercados, até o teto, que é o que um mercador rende num mercado a 100%.
const BASE_INCOME: i32 = 800;
const INCOME_PER_3_TILES: i32 = 100;
const MAX_INCOME: i32 = 2400;

/// Rota de uma carruagem de comércio. Só rende quem a está cumprindo: ver `SimWorld::isTrading`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TradeRoute {
    /// Mercado a que a carruagem pertence.
    pub home: BuildingId,
    /// `None` enquanto não houver um destino livre.
    pub target: Option<BuildingId>,
    pub returning: bool,
    /// Já foi e voltou deste destino ao menos uma vez.
    pub completed: bool,
}

/// Situação de um destino possível de um mercado.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum RouteState {
    /// Ninguém faz esta rota.
    Free,
    /// A carruagem dela está sendo construída.
    Training,
    /// Ainda na primeira viagem.
    FirstTrip,
    Active,
    /// A carruagem saiu da rota por ordem do jogador.
    Stopped,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Destination {
    pub market: BuildingId,
    pub city: Option<CityId>,
    pub wagon: Option<UnitId>,
    pub state: RouteState,
    /// Quanto a rota rende em operação, em centésimos por minuto.
    pub income: i32,
}

/// Comércio de um mercado em funcionamento.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MarketTrade {
    pub market: BuildingId,
    pub city: Option<CityId>,
    /// Carruagens do mercado, com as que estão na fila de treino.
    pub owned: u32,
    pub active: u32,
    /// Rendimento dos mercadores, em %.
    pub efficiency: i32,
    /// O que as carruagens em operação rendem, em centésimos por minuto.
    pub income: i32,
    /// Do destino mais próximo ao mais distante.
    pub destinations: Vec<Destination>,
}

/// Onde a carruagem para, a partir do centro do mercado: encostada nele, sem entrar no pátio.
fn dockDistance(b: &Building) -> Fx {
    Fx::from_num(b.footprint) / Fx::from_num(2) + fxFromHundredths(85)
}

fn isWagonOf(u: &Unit, market: &Building) -> bool {
    u.owner == market.owner && u.route.is_some_and(|r| r.home == market.id)
}

impl GameData {
    /// Se a construção `kind` treina a unidade: o Fórum também cria as carruagens de um Mercado.
    pub fn trains(&self, kind: &str, unit: &str) -> bool {
        self.unit(unit).is_some_and(|u| !u.automatic && u.trainedAt == self.jobOf(kind))
    }
}

impl SimWorld {
    /// Se os mercados de `other` recebem as carruagens de `owner`. O jogo ainda não tem alianças; quando
    /// tiver, os aliados entram aqui.
    pub fn tradesWith(&self, owner: PlayerId, other: PlayerId) -> bool {
        owner == other
    }

    fn market(&self, id: BuildingId) -> Option<&Building> {
        self.building(id).filter(|b| b.isActive() && self.data.jobOf(&b.kind) == MARKET)
    }

    /// Mercados aonde as carruagens de `home` podem ir, do mais próximo ao mais distante.
    fn tradeTargets(&self, home: &Building) -> Vec<&Building> {
        let mut targets: Vec<&Building> = self
            .buildings
            .iter()
            .filter(|b| b.id != home.id && self.tradesWith(home.owner, b.owner) && self.market(b.id).is_some())
            .collect();
        targets.sort_by_key(|b| (home.centerPos().distanceSquared(b.centerPos()), b.id));
        targets
    }

    /// Carruagens de um mercado, com as da fila de treino, e para quantas ele tem destino.
    pub fn tradeSlots(&self, home: BuildingId) -> (u32, u32) {
        let Some(b) = self.building(home) else { return (0, 0) };
        let alive = self.units.iter().filter(|u| isWagonOf(u, b)).count();
        let limit = self.market(home).map_or(0, |b| self.tradeTargets(b).len());
        ((alive + self.wagonsInTraining(b)) as u32, limit as u32)
    }

    fn wagonsInTraining(&self, b: &Building) -> usize {
        let isWagon = |kind: &str| self.data.unit(kind).is_some_and(|d| d.class == UnitClass::Trade);
        b.trainQueue.iter().filter(|t| isWagon(&t.unitKind)).count()
    }

    /// Em operação: na rota, entre dois mercados que funcionam, e com uma ida e volta já feita.
    pub fn isTrading(&self, u: &Unit) -> bool {
        u.order == UnitOrder::Trade
            && u.route.is_some_and(|r| {
                r.completed && self.market(r.home).is_some() && r.target.is_some_and(|t| self.market(t).is_some())
            })
    }

    /// Rendimento dos mercadores de um mercado, em %; `None` se a construção não for um.
    pub fn marketEfficiencyPct(&self, id: BuildingId) -> Option<i32> {
        let home = self.market(id)?;
        let active = self.units.iter().filter(|u| isWagonOf(u, home) && self.isTrading(u)).count();
        Some(EFFICIENCY[active.min(EFFICIENCY.len() - 1)])
    }

    fn routeIncome(home: &Building, target: &Building) -> i32 {
        let tiles = home.centerPos().distance(target.centerPos()).to_num::<i32>();
        (BASE_INCOME + INCOME_PER_3_TILES * tiles / 3).min(MAX_INCOME)
    }

    /// O comércio de um mercado em funcionamento, destino a destino.
    pub fn marketTrade(&self, id: BuildingId) -> Option<MarketTrade> {
        let home = self.market(id)?;
        let wagons: Vec<&Unit> = self.units.iter().filter(|u| isWagonOf(u, home)).collect();
        let mut training = self.wagonsInTraining(home);
        let owned = (wagons.len() + training) as u32;
        let destinations: Vec<Destination> = self
            .tradeTargets(home)
            .into_iter()
            .map(|target| {
                let wagon = wagons.iter().find(|u| u.route.is_some_and(|r| r.target == Some(target.id)));
                let state = match wagon {
                    Some(u) if self.isTrading(u) => RouteState::Active,
                    Some(u) if u.order == UnitOrder::Trade => RouteState::FirstTrip,
                    Some(_) => RouteState::Stopped,
                    // As que estão na fila ocuparão os destinos livres mais próximos.
                    None if training > 0 => {
                        training -= 1;
                        RouteState::Training
                    }
                    None => RouteState::Free,
                };
                Destination {
                    market: target.id,
                    city: self.nearestCity(target.owner, target.centerTile()).map(|c| c.id),
                    wagon: wagon.map(|u| u.id),
                    state,
                    income: Self::routeIncome(home, target),
                }
            })
            .collect();
        let active = || destinations.iter().filter(|d| d.state == RouteState::Active);
        Some(MarketTrade {
            market: id,
            city: self.nearestCity(home.owner, home.centerTile()).map(|c| c.id),
            owned,
            active: active().count() as u32,
            efficiency: EFFICIENCY[active().count().min(EFFICIENCY.len() - 1)],
            income: active().map(|d| d.income).sum(),
            destinations,
        })
    }

    /// O comércio de todos os mercados de um império.
    pub fn empireTrade(&self, owner: PlayerId) -> Vec<MarketTrade> {
        self.buildings.iter().filter(|b| b.owner == owner).filter_map(|b| self.marketTrade(b.id)).collect()
    }

    /// Para onde a carruagem vai agora e a que distância do centro do mercado ela para.
    pub(crate) fn tradeGoal(&self, u: &Unit) -> Option<(Vec2Fx, Fx)> {
        let route = u.route?;
        let end = self.building(if route.returning { route.home } else { route.target? })?;
        Some((end.centerPos(), dockDistance(end)))
    }

    /// Destino de `home` sem carruagem, o mais próximo.
    fn freeTarget(&self, home: &Building) -> Option<BuildingId> {
        let taken: Vec<BuildingId> =
            self.units.iter().filter(|u| isWagonOf(u, home)).filter_map(|u| u.route?.target).collect();
        self.tradeTargets(home).into_iter().map(|b| b.id).find(|id| !taken.contains(id))
    }

    /// Põe carruagens na rota: na que já tinham ou, com `target`, numa nova até esse mercado, se nenhuma
    /// outra do mesmo mercado já a fizer.
    pub(crate) fn orderTrade(&mut self, owner: PlayerId, ids: &[UnitId], target: Option<BuildingId>) {
        for id in ids {
            let Ok(i) = self.units.binary_search_by_key(id, |u| u.id) else { continue };
            let Some(mut route) = self.units[i].route.filter(|_| self.units[i].owner == owner) else { continue };
            if let Some(t) = target.filter(|&t| t != route.home && route.target != Some(t)) {
                let free = self.market(route.home).is_some_and(|home| {
                    self.tradeTargets(home).iter().any(|b| b.id == t)
                        && !self.units.iter().any(|u| isWagonOf(u, home) && u.route.is_some_and(|r| r.target == Some(t)))
                });
                if free {
                    route = TradeRoute { target: Some(t), returning: false, completed: false, ..route };
                }
            }
            let u = &mut self.units[i];
            u.route = Some(route);
            u.target = None;
            u.order = if route.target.is_some() { UnitOrder::Trade } else { UnitOrder::Idle };
        }
    }

    /// Dá destino às carruagens que não têm, vira as que chegaram e troca o mercado perdido por outro.
    pub(crate) fn stepTrade(&mut self) {
        for i in 0..self.units.len() {
            let u = &self.units[i];
            if u.class != UnitClass::Trade {
                continue;
            }
            let (owner, pos) = (u.owner, u.pos);
            let Some(mut route) = u.route.or_else(|| self.nearestHome(owner, pos)) else { continue };
            let waiting = route.target.is_none();

            if self.market(route.home).is_none_or(|b| b.owner != owner) {
                // Sem o mercado dela, passa a outro que tenha um destino livre.
                if let Some(home) = self.nearestHome(owner, pos) {
                    route = home;
                } else {
                    route.target = None;
                }
            }
            let reachable =
                |t: BuildingId| t != route.home && self.market(t).is_some_and(|b| self.tradesWith(owner, b.owner));
            if !route.target.is_some_and(reachable) {
                let target = self.market(route.home).filter(|b| b.owner == owner).and_then(|home| self.freeTarget(home));
                route = TradeRoute { target, returning: false, completed: false, ..route };
            }

            let u = &self.units[i];
            let mut order = u.order.clone();
            if route.target.is_none() && order == UnitOrder::Trade {
                order = UnitOrder::Idle;
            } else if route.target.is_some() && waiting && order == UnitOrder::Idle && u.tasks.is_empty() {
                // Quem o jogador tirou da rota já tinha destino e continua parado.
                order = UnitOrder::Trade;
            }
            let end = if route.returning { Some(route.home) } else { route.target };
            if let Some(end) = end.filter(|_| order == UnitOrder::Trade).and_then(|e| self.building(e)) {
                if pos.distance(end.centerPos()) <= dockDistance(end) + fxFromHundredths(10) {
                    route.completed |= route.returning;
                    route.returning = !route.returning;
                }
            }
            self.units[i].route = Some(route);
            self.units[i].order = order;
        }
    }

    /// Rota ainda sem destino no mercado mais próximo que tem lugar para mais uma carruagem.
    fn nearestHome(&self, owner: PlayerId, pos: Vec2Fx) -> Option<TradeRoute> {
        self.buildings
            .iter()
            .filter(|b| b.owner == owner && self.market(b.id).is_some())
            .filter(|b| {
                let (owned, limit) = self.tradeSlots(b.id);
                owned < limit
            })
            .min_by_key(|b| (b.centerPos().distanceSquared(pos), b.id))
            .map(|b| TradeRoute { home: b.id, target: None, returning: false, completed: false })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::command::Command;
    use crate::data::{ResourceBundle, ResourceKind};
    use crate::map::MapGrid;
    use crate::mapgen::MapKind;
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);

    /// Partida com `count` mercados em volta da capital, o primeiro com os dois mercadores trabalhando.
    fn markets(count: usize) -> (SimWorld, Vec<BuildingId>) {
        let mut world = SimWorld::newMatch(MapGrid::new(128, 128), GameData::loadDefault(), "roma", "grecia");
        world.players[0].resources = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        let (x, y) = world.cities[0].centerTile;
        let spots = [(8, 0), (8, 9), (-9, 9), (-9, -9), (8, -9)];
        let ids: Vec<BuildingId> = spots[..count]
            .iter()
            .map(|(dx, dy)| world.spawnCompletedBuilding(ME, "market", ((x as i32 + dx) as u32, (y as i32 + dy) as u32), None).unwrap())
            .collect();
        for _ in 0..2 {
            let at = world.building(ids[0]).unwrap().centerPos();
            let worker = world.spawnUnitInternal(ME, "citizen", at);
            let tile = world.building(ids[0]).unwrap().tile;
            world.step(&[Command::GatherAt { owner: ME, units: vec![worker], tile }]);
        }
        (world, ids)
    }

    fn train(world: &mut SimWorld, building: BuildingId, count: usize) {
        let order = Command::TrainUnit { owner: ME, building, unitKind: "trade_wagon".into() };
        world.step(&vec![order; count]);
    }

    fn run(world: &mut SimWorld, ticks: u32) {
        for _ in 0..ticks {
            world.step(&[]);
        }
    }

    fn wealth(world: &SimWorld) -> crate::production::Production {
        world.production(ME, ResourceKind::Wealth, &world.productionSources(ME)).unwrap()
    }

    fn wagons(world: &SimWorld) -> Vec<Unit> {
        world.units.iter().filter(|u| u.class == UnitClass::Trade).cloned().collect()
    }

    #[test]
    fn aLoneMarketStillEarnsAtHalfEfficiencyAndTrainsNoWagon() {
        let (mut world, ids) = markets(1);
        run(&mut world, 60);
        assert_eq!(world.marketEfficiencyPct(ids[0]), Some(50));
        assert_eq!(wealth(&world).sources.iter().map(|s| (s.workers, s.base)).collect::<Vec<_>>(), [(2, 2400)]);
        assert!(world.player(ME).unwrap().gatherRates.wealth > 0);
        let before = world.player(ME).unwrap().resources.wood;
        train(&mut world, ids[0], 1);
        assert!(world.building(ids[0]).unwrap().trainQueue.is_empty());
        assert_eq!(world.player(ME).unwrap().resources.wood, before);
    }

    #[test]
    fn wagonsEarnAfterARoundTripAndRaiseTheEfficiency() {
        let (mut world, ids) = markets(4);
        // Uma por destino: a quarta não entra na fila.
        train(&mut world, ids[0], 4);
        assert_eq!(world.building(ids[0]).unwrap().trainQueue.len(), 3);
        assert_eq!(world.tradeSlots(ids[0]), (3, 3));

        let mut seen = std::collections::BTreeSet::new();
        for _ in 0..3000 {
            world.step(&[]);
            let trade = world.marketTrade(ids[0]).unwrap();
            for u in wagons(&world) {
                // Na ida e na primeira volta ainda não rende.
                assert_eq!(world.isTrading(&u), u.route.unwrap().completed);
            }
            seen.insert((trade.active, trade.efficiency));
        }
        assert_eq!(seen.into_iter().collect::<Vec<_>>(), [(0, 50), (1, 50), (2, 75), (3, 100)]);
        let targets: std::collections::BTreeSet<_> = wagons(&world).iter().map(|u| u.route.unwrap().target.unwrap()).collect();
        assert_eq!(targets.len(), 3);

        // Tudo passa pela conta única da produção, com o limite.
        let p = wealth(&world);
        assert_eq!(p.sources[0].base, 4800);
        let income: i32 = p.trade.iter().map(|t| t.income).sum();
        assert!(income >= 3 * BASE_INCOME);
        assert_eq!(p.uncapped, (4800 + income) * (100 + p.bonusPct) / 10_000);
        assert!(p.total <= p.cap + p.beyond);

        // Destruída, a carruagem leva a renda e a eficiência dela.
        let lost = wagons(&world)[0].id;
        world.step(&[Command::Disband { owner: ME, units: vec![lost] }]);
        assert_eq!(world.marketEfficiencyPct(ids[0]), Some(75));
        assert!(wealth(&world).uncapped < p.uncapped);
        assert_eq!(world.tradeSlots(ids[0]), (2, 3));
    }

    #[test]
    fn leavingTheRouteStopsTheIncomeUntilItResumes() {
        let (mut world, ids) = markets(3);
        train(&mut world, ids[0], 1);
        run(&mut world, 1500);
        let wagon = wagons(&world)[0].clone();
        assert!(world.isTrading(&wagon));
        // Uma ordem de ataque ao grupo não a tira da rota; uma marcha, sim.
        let foe = world.units.iter().find(|u| u.owner == FOE).unwrap().id;
        world.step(&[Command::AttackUnit { owner: ME, units: vec![wagon.id], target: foe }]);
        assert!(world.isTrading(world.unit(wagon.id).unwrap()));
        let away = wagon.pos + Vec2Fx::fromInts(0, 3);
        world.step(&[Command::MoveUnits { owner: ME, units: vec![wagon.id], target: away, formation: Default::default() }]);
        run(&mut world, 200);
        assert_eq!(world.unit(wagon.id).unwrap().order, UnitOrder::Idle);
        assert_eq!(world.marketTrade(ids[0]).unwrap().income, 0);
        world.step(&[Command::Trade { owner: ME, units: vec![wagon.id], target: None }]);
        assert!(world.isTrading(world.unit(wagon.id).unwrap()));

        // Outro destino pede outra viagem completa.
        let other = *ids[1..].iter().find(|&&id| wagon.route.unwrap().target != Some(id)).unwrap();
        world.step(&[Command::Trade { owner: ME, units: vec![wagon.id], target: Some(other) }]);
        assert!(!world.isTrading(world.unit(wagon.id).unwrap()));
        run(&mut world, 1000);
        let u = world.unit(wagon.id).unwrap();
        assert!(world.isTrading(u) && u.route.unwrap().target == Some(other));
        // E o mercado inimigo não é destino.
        let (x, y) = world.cities[1].centerTile;
        let enemy = world.spawnCompletedBuilding(FOE, "market", (x, y - 9), None).unwrap();
        world.step(&[Command::Trade { owner: ME, units: vec![wagon.id], target: Some(enemy) }]);
        assert_eq!(world.unit(wagon.id).unwrap().route.unwrap().target, Some(other));
    }

    #[test]
    fn wagonsSurviveTheLossOfTheirMarkets() {
        let (mut world, ids) = markets(3);
        train(&mut world, ids[0], 2);
        run(&mut world, 1500);
        assert_eq!(world.marketTrade(ids[0]).unwrap().active, 2);
        // Um destino cai: a carruagem dele fica à espera, sem render.
        world.removeBuildings(&[ids[2]]);
        world.step(&[]);
        assert_eq!(world.marketTrade(ids[0]).unwrap().active, 1);
        assert_eq!(world.tradeSlots(ids[0]), (2, 1));
        assert_eq!(wagons(&world).iter().filter(|u| u.order == UnitOrder::Idle).count(), 1);
        // Um mercado novo a põe de volta em rota.
        let (x, y) = world.cities[0].centerTile;
        world.spawnCompletedBuilding(ME, "market", (x - 9, y + 9), None).unwrap();
        run(&mut world, 1500);
        assert_eq!(world.marketTrade(ids[0]).unwrap().active, 2);
        // Conquistado o mercado de origem, elas passam a outro.
        let at = world.buildings.iter().position(|b| b.id == ids[0]).unwrap();
        world.buildings[at].owner = FOE;
        run(&mut world, 1500);
        assert!(wagons(&world).iter().all(|u| u.route.unwrap().home != ids[0]));
        assert_eq!(world.empireTrade(ME).iter().map(|t| t.active).sum::<u32>(), 2);
    }

    #[test]
    fn theForumTradesLikeAMarket() {
        let (mut world, ids) = markets(1);
        world.players[0].age = 1;
        let (x, y) = world.cities[0].centerTile;
        let forum = world.spawnCompletedBuilding(ME, "forum", (x - 10, y - 8), None).unwrap();
        train(&mut world, forum, 2);
        train(&mut world, ids[0], 2);
        run(&mut world, 1500);
        assert_eq!([forum, ids[0]].map(|id| world.marketTrade(id).unwrap().active), [1, 1]);
    }

    /// Saves de antes do comércio não têm rotas; os novos continuam iguais no meio de uma viagem.
    #[test]
    fn savesKeepTheRoutesAndOldOnesStillOpen() {
        let (mut world, ids) = markets(3);
        train(&mut world, ids[0], 2);
        run(&mut world, 400);
        let ron = serializeWorld(&world).unwrap();
        let mut loaded = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        run(&mut world, 600);
        run(&mut loaded, 600);
        assert_eq!(world.checksum(), loaded.checksum());

        let (world, _) = markets(2);
        let ron: String = serializeWorld(&world).unwrap().lines().filter(|l| !l.trim().starts_with("route:")).map(|l| format!("{l}\n")).collect();
        let mut old = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        run(&mut old, 100);
        assert!(old.player(ME).unwrap().gatherRates.wealth > 0);
    }

    #[test]
    fn aiRunsTradeRoutesBetweenItsCities() {
        let map = MapGrid::generate(MapKind::Plains, 128, 128, 1);
        let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
        let mut best = 0;
        while world.tick < 24_000 && best < 2 {
            if world.tick % 200 == 0 {
                world.players[1].resources = ResourceBundle { food: 400, wood: 400, metal: 400, wealth: 300, knowledge: 0 };
            }
            world.step(&[]);
            best = best.max(world.empireTrade(FOE).iter().map(|t| t.active).sum());
        }
        assert!(best >= 2, "{best} carruagens em operação");
    }
}
