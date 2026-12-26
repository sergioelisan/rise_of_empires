//! Comércio entre mercados. Cada mercado tem uma carruagem só, que visita os outros um de cada vez: vai a um,
//! volta, e parte para o seguinte. Um destino começa a render quando ela volta dele pela primeira vez, e só
//! enquanto ela existir e estiver em rota. Um mercado sem destinos visitados trabalha com metade da eficiência.

use serde::{Deserialize, Serialize};

use crate::command::{BuildingId, CityId, PlayerId, UnitId};
use crate::data::{GameData, UnitClass};
use crate::math::{Fx, Vec2Fx, fxFromHundredths};
use crate::world::{Building, SimWorld, Unit, UnitOrder};

/// Tipo de construção que comercia; o Fórum faz o trabalho de um Mercado.
const MARKET: &str = "market";

/// Rendimento dos mercadores, em %, com 0, 1, 2 e 3 ou mais destinos já visitados pela carruagem deles.
const EFFICIENCY: [i32; 4] = [50, 50, 75, 100];

/// Renda de um destino, em centésimos por minuto: uma parte fixa e outra pela distância entre os
/// mercados, até o teto, que é o que um mercador rende num mercado a 100%.
const BASE_INCOME: i32 = 800;
const INCOME_PER_3_TILES: i32 = 100;
const MAX_INCOME: i32 = 2400;

/// Rota de uma carruagem de comércio. Só rende quem a está cumprindo: ver `SimWorld::isTrading`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "SavedRoute")]
pub struct TradeRoute {
    /// Mercado a que a carruagem pertence.
    pub home: BuildingId,
    /// Aonde ela vai, ou de onde volta. `None` enquanto não houver outro mercado.
    pub target: Option<BuildingId>,
    pub returning: bool,
    /// Destinos aonde ela já foi e de onde já voltou, em ordem crescente.
    pub visited: Vec<BuildingId>,
}

/// Até dez/2026 cada carruagem tinha um destino só, e `completed` dizia se ela já o tinha visitado.
#[derive(Deserialize)]
struct SavedRoute {
    home: BuildingId,
    target: Option<BuildingId>,
    returning: bool,
    #[serde(default)]
    visited: Vec<BuildingId>,
    #[serde(default)]
    completed: bool,
}

impl From<SavedRoute> for TradeRoute {
    fn from(saved: SavedRoute) -> Self {
        let mut route = Self { home: saved.home, target: saved.target, returning: saved.returning, visited: saved.visited };
        if let Some(target) = saved.target.filter(|_| saved.completed) {
            route.visit(target);
        }
        route
    }
}

impl TradeRoute {
    pub(crate) fn new(home: BuildingId) -> Self {
        Self { home, target: None, returning: false, visited: Vec::new() }
    }

    /// O mercado `old` deu lugar a `new`, na mesma cidade: a rota segue como estava.
    pub(crate) fn moveMarket(&mut self, old: BuildingId, new: BuildingId) {
        if self.home == old {
            self.home = new;
        }
        if self.target == Some(old) {
            self.target = Some(new);
        }
        if self.visited.contains(&old) {
            self.visited.retain(|&m| m != old);
            self.visit(new);
        }
    }

    fn visit(&mut self, market: BuildingId) {
        if let Err(at) = self.visited.binary_search(&market) {
            self.visited.insert(at, market);
        }
    }
}

/// Situação de um destino possível de um mercado.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub enum RouteState {
    /// A carruagem ainda não esteve lá.
    Pending,
    /// Ela está fazendo a primeira viagem até lá.
    FirstTrip,
    /// Já visitado, com a carruagem em rota.
    Active,
    /// Já visitado, mas a carruagem saiu da rota por ordem do jogador.
    Stopped,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Destination {
    pub market: BuildingId,
    pub city: Option<CityId>,
    pub state: RouteState,
    /// Se a viagem atual da carruagem é a deste destino.
    pub current: bool,
    /// Quanto ele rende depois de visitado, em centésimos por minuto.
    pub income: i32,
}

/// Comércio de um mercado em funcionamento.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MarketTrade {
    pub market: BuildingId,
    pub city: Option<CityId>,
    pub wagon: Option<UnitId>,
    /// Carruagens do mercado, com a que está na fila de treino.
    pub owned: u32,
    /// Destinos que estão rendendo.
    pub active: u32,
    /// Rendimento dos mercadores, em %.
    pub efficiency: i32,
    /// O que esses destinos rendem, em centésimos por minuto.
    pub income: i32,
    /// Do destino mais próximo ao mais distante.
    pub destinations: Vec<Destination>,
}

/// Onde a carruagem para, a partir do centro do mercado: encostada nele, sem entrar no pátio.
fn dockDistance(b: &Building) -> Fx {
    Fx::from_num(b.footprint) / Fx::from_num(2) + fxFromHundredths(85)
}

fn isWagonOf(u: &Unit, market: &Building) -> bool {
    u.owner == market.owner && u.route.as_ref().is_some_and(|r| r.home == market.id)
}

impl GameData {
    /// Se a construção `kind` treina a unidade: o Fórum também cria a carruagem de um Mercado.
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

    pub(crate) fn market(&self, id: BuildingId) -> Option<&Building> {
        self.building(id).filter(|b| b.isActive() && self.data.jobOf(&b.kind) == MARKET)
    }

    /// Mercados aonde a carruagem de `home` pode ir, do mais próximo ao mais distante.
    fn tradeTargets(&self, home: &Building) -> Vec<&Building> {
        let mut targets: Vec<&Building> = self
            .buildings
            .iter()
            .filter(|b| b.id != home.id && self.tradesWith(home.owner, b.owner) && self.market(b.id).is_some())
            // As carruagens não embarcam.
            .filter(|b| self.map.sameLand(home.centerTile(), b.centerTile()))
            .collect();
        targets.sort_by_key(|b| (home.centerPos().distanceSquared(b.centerPos()), b.id));
        targets
    }

    /// Carruagens de um mercado, com a da fila de treino, e quantas ele pode ter: uma, se houver aonde ir.
    pub fn tradeSlots(&self, home: BuildingId) -> (u32, u32) {
        let Some(b) = self.building(home) else { return (0, 0) };
        let alive = self.units.iter().filter(|u| isWagonOf(u, b)).count();
        let limit = self.market(home).is_some_and(|b| !self.tradeTargets(b).is_empty());
        ((alive + self.wagonsInTraining(b)) as u32, u32::from(limit))
    }

    fn wagonsInTraining(&self, b: &Building) -> usize {
        let isWagon = |kind: &str| self.data.unit(kind).is_some_and(|d| d.class == UnitClass::Trade);
        b.trainQueue.iter().filter(|t| isWagon(&t.unitKind)).count()
    }

    /// Em rota, com um mercado de origem que funciona e algum destino já visitado.
    pub fn isTrading(&self, u: &Unit) -> bool {
        u.order == UnitOrder::Trade
            && u.route.as_ref().is_some_and(|r| {
                self.market(r.home).is_some() && r.visited.iter().any(|&t| self.market(t).is_some())
            })
    }

    /// Rendimento dos mercadores de um mercado, em %; `None` se a construção não for um.
    pub fn marketEfficiencyPct(&self, id: BuildingId) -> Option<i32> {
        self.marketTrade(id).map(|t| t.efficiency)
    }

    fn routeIncome(home: &Building, target: &Building) -> i32 {
        let tiles = home.centerPos().distance(target.centerPos()).to_num::<i32>();
        (BASE_INCOME + INCOME_PER_3_TILES * tiles / 3).min(MAX_INCOME)
    }

    /// O comércio de um mercado em funcionamento, destino a destino.
    pub fn marketTrade(&self, id: BuildingId) -> Option<MarketTrade> {
        let home = self.market(id)?;
        let wagon = self.units.iter().find(|u| isWagonOf(u, home));
        let route = wagon.and_then(|u| u.route.as_ref());
        let trading = wagon.is_some_and(|u| u.order == UnitOrder::Trade);
        let destinations: Vec<Destination> = self
            .tradeTargets(home)
            .into_iter()
            .map(|target| {
                let visited = route.is_some_and(|r| r.visited.contains(&target.id));
                let current = trading && route.is_some_and(|r| r.target == Some(target.id));
                Destination {
                    market: target.id,
                    city: self.nearestCity(target.owner, target.centerTile()).map(|c| c.id),
                    state: match (visited, trading) {
                        (true, true) => RouteState::Active,
                        (true, false) => RouteState::Stopped,
                        _ if current => RouteState::FirstTrip,
                        _ => RouteState::Pending,
                    },
                    current,
                    income: Self::routeIncome(home, target),
                }
            })
            .collect();
        let active = || destinations.iter().filter(|d| d.state == RouteState::Active);
        Some(MarketTrade {
            market: id,
            city: self.nearestCity(home.owner, home.centerTile()).map(|c| c.id),
            wagon: wagon.map(|u| u.id),
            owned: self.tradeSlots(id).0,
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

    /// Para onde a carruagem vai agora, pelas ruas e estradas, e a que distância dali ela para.
    pub(crate) fn tradeGoal(&self, u: &Unit) -> Option<(Vec2Fx, Fx)> {
        let route = u.route.as_ref()?;
        let end = self.building(if route.returning { route.home } else { route.target? })?;
        let ahead = self.wagonGoals.get(&u.id).map(|&ahead| (ahead, Fx::ZERO));
        Some(ahead.unwrap_or((end.centerPos(), dockDistance(end))))
    }

    /// Próximo mercado a visitar: o mais próximo aonde ela ainda não foi ou, conhecidos todos, o seguinte na
    /// volta, depois de `last`.
    fn nextTarget(&self, home: &Building, visited: &[BuildingId], last: Option<BuildingId>) -> Option<BuildingId> {
        let targets: Vec<BuildingId> = self.tradeTargets(home).into_iter().map(|b| b.id).collect();
        targets.iter().copied().find(|t| !visited.contains(t)).or_else(|| {
            let at = targets.iter().position(|&t| Some(t) == last).map_or(0, |i| (i + 1) % targets.len());
            targets.get(at).copied()
        })
    }

    /// Põe carruagens de volta na rota ou, com `target`, manda-as a esse mercado agora. O que já visitaram
    /// continua valendo.
    pub(crate) fn orderTrade(&mut self, owner: PlayerId, ids: &[UnitId], target: Option<BuildingId>) {
        for id in ids {
            let Ok(i) = self.units.binary_search_by_key(id, |u| u.id) else { continue };
            let Some(mut route) = self.units[i].route.clone().filter(|_| self.units[i].owner == owner) else { continue };
            if let Some(t) = target.filter(|&t| route.target != Some(t)) {
                if self.market(route.home).is_some_and(|home| self.tradeTargets(home).iter().any(|b| b.id == t)) {
                    (route.target, route.returning) = (Some(t), false);
                }
            }
            let u = &mut self.units[i];
            u.target = None;
            u.order = if route.target.is_some() { UnitOrder::Trade } else { UnitOrder::Idle };
            u.route = Some(route);
        }
    }

    /// Dispensa, com o custo de volta, as carruagens que passam de uma por mercado: só vêm de partidas salvas
    /// quando cada destino tinha a sua. A que fica guarda o que as outras visitaram.
    fn mergeWagons(&mut self) {
        let mut keepers: Vec<(PlayerId, BuildingId, usize)> = Vec::new();
        let mut surplus: Vec<(UnitId, PlayerId, String)> = Vec::new();
        for i in 0..self.units.len() {
            let u = &self.units[i];
            let Some(route) = u.route.clone().filter(|r| self.building(r.home).is_some_and(|b| b.owner == u.owner)) else {
                continue;
            };
            let Some(&(.., keeper)) = keepers.iter().find(|(o, h, _)| (*o, *h) == (u.owner, route.home)) else {
                keepers.push((u.owner, route.home, i));
                continue;
            };
            surplus.push((u.id, u.owner, u.kind.clone()));
            if let Some(kept) = &mut self.units[keeper].route {
                route.visited.iter().for_each(|&m| kept.visit(m));
            }
        }
        for (id, owner, kind) in surplus {
            self.units.retain(|u| u.id != id);
            let cost = self.data.unit(&kind).map(|d| d.cost).unwrap_or_default();
            if let Some(p) = self.playerMut(owner) {
                p.resources.add(&cost);
            }
        }
    }

    /// Dá destino às carruagens, vira as que chegaram e troca o mercado perdido por outro sem carruagem.
    pub(crate) fn stepTrade(&mut self) {
        self.refreshRoads();
        self.mergeWagons();
        for i in 0..self.units.len() {
            let u = &self.units[i];
            if u.class != UnitClass::Trade {
                continue;
            }
            let (owner, pos) = (u.owner, u.pos);
            let Some(mut route) = u.route.clone().or_else(|| self.nearestHome(owner, pos)) else { continue };
            let waiting = route.target.is_none();

            if self.market(route.home).is_none_or(|b| b.owner != owner) {
                // Sem o mercado dela, passa a outro que não tenha carruagem.
                route = self.nearestHome(owner, pos).unwrap_or(TradeRoute { target: None, ..route });
            }
            let home = self.market(route.home).filter(|b| b.owner == owner);
            let open = |t: BuildingId| {
                t != route.home
                    && self.market(t).is_some_and(|b| {
                        self.tradesWith(owner, b.owner) && home.is_none_or(|h| self.map.sameLand(h.centerTile(), b.centerTile()))
                    })
            };
            let visited: Vec<BuildingId> = route.visited.iter().copied().filter(|&t| open(t)).collect();
            if !route.target.is_some_and(open) {
                let target = home.and_then(|home| self.nextTarget(home, &visited, None));
                (route.target, route.returning) = (target, false);
            }
            route.visited = visited;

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
                // Chega pela porta, onde a estrada termina; se não houver estrada, encostando no mercado.
                let near = || pos.distance(end.centerPos()) <= dockDistance(end) + fxFromHundredths(10);
                if self.atRoadEnd(u, end.id).unwrap_or_else(near) {
                    if let Some(from) = route.target.filter(|_| route.returning) {
                        route.visit(from);
                        route.target = home.and_then(|home| self.nextTarget(home, &route.visited, Some(from)));
                    }
                    route.returning = !route.returning;
                }
            }
            self.units[i].route = Some(route);
            self.units[i].order = order;
            self.openRoad(i);
        }
        self.steerWagons();
    }

    /// Rota ainda sem destino no mercado mais próximo que não tem carruagem.
    fn nearestHome(&self, owner: PlayerId, pos: Vec2Fx) -> Option<TradeRoute> {
        self.buildings
            .iter()
            .filter(|b| b.owner == owner && self.market(b.id).is_some())
            .filter(|b| {
                let (owned, limit) = self.tradeSlots(b.id);
                owned < limit
            })
            .min_by_key(|b| (b.centerPos().distanceSquared(pos), b.id))
            .map(|b| TradeRoute::new(b.id))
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
    fn oneWagonVisitsEveryMarketInTurnAndEachVisitEarns() {
        let (mut world, ids) = markets(4);
        // Uma por mercado: a segunda não entra na fila.
        train(&mut world, ids[0], 3);
        assert_eq!(world.building(ids[0]).unwrap().trainQueue.len(), 1);
        assert_eq!(world.tradeSlots(ids[0]), (1, 1));

        let (mut seen, mut trips) = (std::collections::BTreeSet::new(), Vec::new());
        for _ in 0..6000 {
            world.step(&[]);
            let trade = world.marketTrade(ids[0]).unwrap();
            seen.insert((trade.active, trade.efficiency));
            if let Some(target) = wagons(&world).first().and_then(|u| u.route.clone()?.target) {
                if trips.last() != Some(&target) {
                    trips.push(target);
                }
            }
            assert!(wagons(&world).len() <= 1);
        }
        assert_eq!(seen.into_iter().collect::<Vec<_>>(), [(0, 50), (1, 50), (2, 75), (3, 100)]);
        // Os três, do mais próximo ao mais distante, e depois a volta recomeça na mesma ordem.
        let nearest: Vec<BuildingId> = world.marketTrade(ids[0]).unwrap().destinations.iter().map(|d| d.market).collect();
        assert!(trips.len() > 4);
        assert!(trips.iter().enumerate().all(|(i, t)| *t == nearest[i % 3]), "{trips:?} {nearest:?}");

        // Tudo passa pela conta única da produção, com o limite.
        let p = wealth(&world);
        assert_eq!(p.sources[0].base, 4800);
        let income: i32 = p.trade.iter().map(|t| t.income).sum();
        assert!(income >= 3 * BASE_INCOME);
        assert_eq!(p.uncapped, (4800 + income) * (100 + p.bonusPct) / 10_000);
        assert!(p.total <= p.cap + p.beyond);

        // Destruída, leva junto toda a renda e a eficiência, e outra recomeça do zero.
        let lost = wagons(&world)[0].id;
        world.step(&[Command::Disband { owner: ME, units: vec![lost] }]);
        assert_eq!(world.marketEfficiencyPct(ids[0]), Some(50));
        assert_eq!(world.marketTrade(ids[0]).unwrap().income, 0);
        train(&mut world, ids[0], 1);
        run(&mut world, 150);
        assert_eq!((wagons(&world).len(), world.marketTrade(ids[0]).unwrap().active), (1, 0));
    }

    #[test]
    fn leavingTheRouteStopsTheIncomeUntilItResumes() {
        let (mut world, ids) = markets(3);
        train(&mut world, ids[0], 1);
        while world.marketTrade(ids[0]).unwrap().active < 2 {
            world.step(&[]);
            assert!(world.tick < 5000);
        }
        let income = world.marketTrade(ids[0]).unwrap().income;
        let id = wagons(&world)[0].id;
        // Uma ordem de ataque ao grupo não a tira da rota; uma marcha, sim.
        let foe = world.units.iter().find(|u| u.owner == FOE).unwrap().id;
        world.step(&[Command::AttackUnit { owner: ME, units: vec![id], target: foe }]);
        assert!(world.isTrading(world.unit(id).unwrap()));
        let away = world.building(ids[2]).unwrap().centerPos();
        world.step(&[Command::MoveUnits { owner: ME, units: vec![id], target: away, formation: Default::default() }]);
        run(&mut world, 700);
        assert_eq!(world.unit(id).unwrap().order, UnitOrder::Idle);
        assert_eq!(world.marketTrade(ids[0]).unwrap().income, 0);
        // De volta à rota, o que já visitou vale na hora.
        world.step(&[Command::Trade { owner: ME, units: vec![id], target: None }]);
        assert_eq!(world.marketTrade(ids[0]).unwrap().income, income);
        // O jogador escolhe o próximo destino sem perder nada; o mercado inimigo não é um.
        let next = ids[1..].iter().copied().find(|&t| world.unit(id).unwrap().route.as_ref().unwrap().target != Some(t)).unwrap();
        world.step(&[Command::Trade { owner: ME, units: vec![id], target: Some(next) }]);
        assert_eq!(world.unit(id).unwrap().route.as_ref().unwrap().target, Some(next));
        assert_eq!(world.marketTrade(ids[0]).unwrap().income, income);
        let (x, y) = world.cities[1].centerTile;
        let enemy = world.spawnCompletedBuilding(FOE, "market", (x, y - 9), None).unwrap();
        world.step(&[Command::Trade { owner: ME, units: vec![id], target: Some(enemy) }]);
        assert_eq!(world.unit(id).unwrap().route.as_ref().unwrap().target, Some(next));
    }

    #[test]
    fn wagonsSurviveTheLossOfTheirMarkets() {
        let (mut world, ids) = markets(3);
        train(&mut world, ids[0], 1);
        run(&mut world, 3500);
        assert_eq!(world.marketTrade(ids[0]).unwrap().active, 2);
        // Um destino cai: some só a renda dele.
        world.removeBuildings(&[ids[2]]);
        world.step(&[]);
        assert_eq!(world.marketTrade(ids[0]).unwrap().active, 1);
        // Sem nenhum, ela espera; um mercado novo a põe de volta em rota.
        world.removeBuildings(&[ids[1]]);
        run(&mut world, 5);
        assert_eq!(wagons(&world)[0].order, UnitOrder::Idle);
        let (x, y) = world.cities[0].centerTile;
        let fresh = world.spawnCompletedBuilding(ME, "market", (x - 9, y + 9), None).unwrap();
        run(&mut world, 1500);
        assert_eq!(world.marketTrade(ids[0]).unwrap().active, 1);
        // Conquistado o mercado de origem, ela passa a outro.
        let third = world.spawnCompletedBuilding(ME, "market", (x - 9, y - 9), None).unwrap();
        let at = world.buildings.iter().position(|b| b.id == ids[0]).unwrap();
        world.buildings[at].owner = FOE;
        run(&mut world, 2500);
        let home = wagons(&world)[0].route.as_ref().unwrap().home;
        assert!(home == fresh || home == third);
        assert_eq!(world.empireTrade(ME).iter().map(|t| t.active).sum::<u32>(), 1);
    }

    /// Nos saves em que cada destino tinha a sua, fica uma por mercado, com o que todas já visitaram.
    #[test]
    fn oldSavesKeepOneWagonPerMarket() {
        let (mut world, ids) = markets(3);
        let at = world.building(ids[0]).unwrap().centerPos();
        for _ in 0..2 {
            world.spawnUnitInternal(ME, "trade_wagon", at);
        }
        let saved: Vec<String> = ids[1..].iter().map(|t| format!("Some((home: ({}), target: Some(({})), returning: false, completed: true))", ids[0].0, t.0)).collect();
        let mut routes = saved.iter();
        let ron: String = serializeWorld(&world).unwrap().lines().rev().map(|l| {
            // As duas últimas unidades são as carruagens.
            if l.trim().starts_with("route: None") {
                routes.next().map_or(l.to_string(), |r| format!("route: {r},"))
            } else {
                l.to_string()
            }
        }).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
        let mut loaded = deserializeWorld(&ron, GameData::loadDefault()).unwrap();
        let wood = loaded.player(ME).unwrap().resources.wood;
        assert_eq!(wagons(&loaded).len(), 2);
        let old: Vec<UnitId> = wagons(&loaded).iter().map(|u| u.id).collect();
        loaded.step(&[Command::Trade { owner: ME, units: old, target: None }]);
        assert_eq!(wagons(&loaded).len(), 1);
        assert_eq!(loaded.player(ME).unwrap().resources.wood, wood + 50);
        assert_eq!(loaded.marketTrade(ids[0]).unwrap().active, 2);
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
