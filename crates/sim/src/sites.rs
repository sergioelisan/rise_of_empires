//! Lugares especiais do mapa: os recursos exclusivos e as cidades independentes.
//!
//! Um Mercador ergue num recurso um entreposto, e enquanto ele estiver de pé o império recebe a vantagem do
//! recurso. Uma cidade independente é tomada por um Mercador acompanhado de tropas, depois de vencida a
//! guarda dela. Ela não entra em `SimWorld::cities`: não conta como cidade do império nem muda as fronteiras.
//! Sem tropas de quem a controla por perto, qualquer inimigo com soldados a toma, e aí sem Mercador.
//!
//! As vantagens estão em `data/sites.ron` e chegam ao império somadas em `PlayerState::boon`.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::combat::{Stance, canCaptureCities};
use crate::command::{BuildingId, Command, PlayerId, SiteId, UnitId};
use crate::data::{FormationKind, ResourceKind, UnitClass};
use crate::map::{MapGrid, MapSite, SiteKind, TerrainType};
use crate::mapgen::MapKind;
use crate::math::{Fx, Vec2Fx, fxFromHundredths};
use crate::world::{SimWorld, Unit, UnitOrder, WorkAnim};

type Tile = (u32, u32);

/// O que o Mercador ergue num recurso exclusivo.
pub const TRADING_POST: &str = "trading_post";

/// Quanto o Mercador leva para erguer o entreposto, e as tropas para tomar uma cidade sem defensores, em ticks.
pub const POST_TICKS: u32 = 160;
pub const TOWN_TICKS: u32 = 200;

/// Até onde, do centro de uma cidade independente, as tropas a defendem ou a tomam.
pub const TOWN_RADIUS: i32 = 6;
/// Onde o Mercador espera, a salvo da guarda, até as tropas abrirem caminho.
const TOWN_WAIT: i32 = 13;
/// Quanto quem controla uma cidade independente enxerga em volta dela.
pub(crate) const TOWN_VISION: u32 = 9;
const GUARDS: [&str; 5] = ["infantry", "infantry", "infantry", "archer", "archer"];
/// Casas em volta da praça, a partir do centro: canto superior esquerdo e lado. A primeira é a casa grande.
const HOUSES: [((i32, i32), u32); 7] =
    [((-1, -1), 3), ((-5, -4), 2), ((3, -5), 2), ((-5, 2), 2), ((4, 2), 2), ((-1, -5), 2), ((0, 4), 2)];

/// O que um recurso ou uma cidade independente dá a quem o controla.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Boon {
    /// Por minuto, sem depender de trabalhadores; conta no limite de coleta.
    pub income: Vec<(ResourceKind, i32)>,
    /// Coleta, em %.
    pub gather: Vec<(ResourceKind, i32)>,
    /// Quanto a produção pode passar do limite de coleta, em %.
    pub beyondCap: Vec<(ResourceKind, i32)>,
    pub troops: Vec<TroopBoon>,
    pub buildSpeedPct: i32,
    pub techDiscountPct: i32,
    pub attritionReductionPct: i32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TroopBoon {
    pub class: UnitClass,
    #[serde(default)]
    pub hpPct: i32,
    #[serde(default)]
    pub attackPct: i32,
    #[serde(default)]
    pub speedPct: i32,
    #[serde(default)]
    pub armor: i32,
}

fn sumOf(list: &[(ResourceKind, i32)], kind: ResourceKind) -> i32 {
    list.iter().filter(|(k, _)| *k == kind).map(|(_, v)| v).sum()
}

impl Boon {
    pub fn incomeOf(&self, kind: ResourceKind) -> i32 {
        sumOf(&self.income, kind)
    }

    pub fn gatherPct(&self, kind: ResourceKind) -> i32 {
        sumOf(&self.gather, kind)
    }

    pub fn beyondCapPct(&self, kind: ResourceKind) -> i32 {
        sumOf(&self.beyondCap, kind)
    }

    /// Tudo o que vale para uma classe de tropa, somado.
    pub fn troop(&self, class: UnitClass) -> TroopBoon {
        let zero = TroopBoon { class, hpPct: 0, attackPct: 0, speedPct: 0, armor: 0 };
        self.troops.iter().filter(|t| t.class == class).fold(zero, |a, t| TroopBoon {
            class,
            hpPct: a.hpPct + t.hpPct,
            attackPct: a.attackPct + t.attackPct,
            speedPct: a.speedPct + t.speedPct,
            armor: a.armor + t.armor,
        })
    }

    /// Soma outra vantagem. De um recurso repetido só a renda conta de novo.
    fn merge(&mut self, other: &Self, repeated: bool) {
        self.income.extend(&other.income);
        if repeated {
            return;
        }
        self.gather.extend(&other.gather);
        self.beyondCap.extend(&other.beyondCap);
        self.troops.extend(&other.troops);
        self.buildSpeedPct += other.buildSpeedPct;
        self.techDiscountPct += other.techDiscountPct;
        self.attritionReductionPct += other.attritionReductionPct;
    }
}

/// Um recurso exclusivo.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ResourceSiteDef {
    pub id: String,
    pub name: String,
    pub description: String,
    /// Terrenos em volta dos quais ele aparece.
    pub habitat: Vec<TerrainType>,
    pub boon: Boon,
}

/// Uma cidade independente.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct FreeCityDef {
    pub id: String,
    pub name: String,
    pub people: String,
    /// De um povo originário das Américas: as do mapa Colonial.
    pub native: bool,
    pub boon: Boon,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SiteCatalog {
    pub resources: Vec<ResourceSiteDef>,
    pub cities: Vec<FreeCityDef>,
}

impl SiteCatalog {
    pub fn boon(&self, id: &str) -> Option<&Boon> {
        let resource = self.resources.iter().find(|r| r.id == id).map(|r| &r.boon);
        resource.or_else(|| self.cities.iter().find(|c| c.id == id).map(|c| &c.boon))
    }
}

/// Uma construção de cidade independente: faz parte do cenário, ninguém a destrói.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct House {
    pub tile: Tile,
    pub footprint: u32,
}

impl House {
    pub(crate) fn tiles(self) -> impl Iterator<Item = Tile> {
        (0..self.footprint * self.footprint).map(move |i| (self.tile.0 + i % self.footprint, self.tile.1 + i / self.footprint))
    }
}

/// Um recurso exclusivo ou uma cidade independente nesta partida.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Site {
    pub id: SiteId,
    pub kind: SiteKind,
    /// O que ele é, em `data/sites.ron`.
    pub def: String,
    pub tile: Tile,
    /// Quem o controla. Numa cidade, `None` é independente.
    pub holder: Option<PlayerId>,
    /// O entreposto do recurso.
    pub post: Option<BuildingId>,
    /// Quem o está tomando, e há quantos ticks.
    pub claimant: Option<PlayerId>,
    pub progress: u32,
    /// Só nas cidades; a primeira é a casa grande.
    pub houses: Vec<House>,
}

impl Site {
    /// Onde o Mercador trabalha: no recurso, o meio do entreposto.
    pub fn center(&self) -> Vec2Fx {
        match self.kind {
            SiteKind::Resource => Vec2Fx::fromInts(self.tile.0 as i32 + 1, self.tile.1 as i32 + 1),
            SiteKind::City => Vec2Fx::tileCenter(self.tile.0, self.tile.1),
        }
    }

    /// Terreno em que ninguém constrói: o recurso com o que há em volta dele, ou a cidade toda.
    fn keeps(&self, (x, y): Tile) -> bool {
        let (dx, dy) = (x as i32 - self.tile.0 as i32, y as i32 - self.tile.1 as i32);
        match self.kind {
            SiteKind::Resource => (-1..=1).contains(&dx) && (-1..=1).contains(&dy),
            SiteKind::City => dx.abs().max(dy.abs()) <= TOWN_RADIUS,
        }
    }
}

/// Tropa que toma ou defende uma cidade independente.
fn isSoldier(u: &Unit) -> bool {
    u.hp > 0 && !u.class.isCivilian() && u.class != UnitClass::Supply
}

fn mix(seed: u64, i: u64) -> u64 {
    let mut h = seed ^ i.wrapping_add(1).wrapping_mul(0x9E37_79B9_7F4A_7C15);
    h = (h ^ (h >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    h = (h ^ (h >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    h ^ (h >> 31)
}

fn away(a: Tile, b: Tile) -> i32 {
    let (dx, dy) = (a.0.abs_diff(b.0) as u64, a.1.abs_diff(b.1) as u64);
    (dx * dx + dy * dy).isqrt() as i32
}

/// Escolhe os lugares especiais de um mapa sorteado: um recurso perto de cada capital, e o resto, com as
/// cidades independentes, em terra de ninguém, à mesma distância dos impérios mais próximos sempre que dá.
pub fn scatterSites(map: &MapGrid, capitals: &[Tile]) -> Vec<MapSite> {
    /// Sorteios por lugar pedido, e entre quantos que servem se escolhe o mais justo.
    const DRAWS: u64 = 6000;
    const CHOICES: usize = 40;
    const MARGIN: u32 = 8;
    let side = map.width.min(map.height);
    if capitals.is_empty() || side <= 4 * MARGIN {
        return Vec::new();
    }
    // Onde se anda e se constrói: rio não serve.
    let dry = |x: u32, y: u32| map.tile(x, y).is_some_and(|t| t.isPassable() && t != TerrainType::River);
    let open = |(x, y): Tile, reach: i32, pct: i32| {
        let free = (-reach..=reach)
            .flat_map(|dy| (-reach..=reach).map(move |dx| (dx, dy)))
            .filter(|(dx, dy)| dry(x.wrapping_add_signed(*dx), y.wrapping_add_signed(*dy)))
            .count() as i32;
        free * 100 >= pct * (2 * reach + 1).pow(2)
    };
    let fits = |t: Tile, kind: SiteKind| match kind {
        SiteKind::Resource => open(t, 2, 100),
        SiteKind::City => open(t, 2, 100) && open(t, TOWN_RADIUS, 90),
    };
    let mut sites: Vec<MapSite> = Vec::new();
    let mut place = |salt: u64, kind: SiteKind, home: Option<Tile>| {
        let mut best: Option<(i32, Tile)> = None;
        let mut found = 0;
        for i in 0..DRAWS {
            let h = mix(map.seed ^ salt.wrapping_mul(0xD6E8_FEB8_6659_FD93), i);
            let tile = if let Some((hx, hy)) = home {
                // Perto de casa, sorteia num quadrado em volta dela.
                (hx.wrapping_add_signed((h % 69) as i32 - 34), hy.wrapping_add_signed(((h >> 32) % 69) as i32 - 34))
            } else {
                ((h % u64::from(map.width)) as u32, ((h >> 32) % u64::from(map.height)) as u32)
            };
            if tile.0 < MARGIN || tile.1 < MARGIN || tile.0 >= map.width - MARGIN || tile.1 >= map.height - MARGIN {
                continue;
            }
            let mut far: Vec<i32> = capitals.iter().map(|&c| away(c, tile)).collect();
            far.sort_unstable();
            let score = if let Some(home) = home {
                let own = away(home, tile);
                if !(18..=34).contains(&own) || !map.sameLand(home, tile) || far.get(1).is_some_and(|&next| own > next) {
                    continue;
                }
                (own - 24).abs()
            } else {
                if far[0] < 30 {
                    continue;
                }
                // Disputado: à mesma distância de dois impérios e, de preferência, não num canto esquecido.
                2 * far.get(1).map_or(0, |next| next - far[0]) + far[0]
            };
            let apart = |s: &MapSite| {
                let city = kind == SiteKind::City || s.kind == SiteKind::City;
                away(s.tile, tile) >= if city { 18 } else { 14 }
            };
            if !sites.iter().all(apart) || !fits(tile, kind) {
                continue;
            }
            if best.is_none_or(|(least, _)| score < least) {
                best = Some((score, tile));
            }
            found += 1;
            if found >= CHOICES {
                break;
            }
        }
        sites.extend(best.map(|(_, tile)| MapSite { tile, kind }));
    };
    let doublings = u64::from((side / 128).max(1).ilog2());
    let players = capitals.len() as u64;
    for (i, &home) in (0u64..).zip(capitals) {
        place(100 + i, SiteKind::Resource, Some(home));
    }
    // As cidades precisam de mais espaço: escolhem antes dos recursos disputados.
    for i in 0..1 + players / 3 + doublings {
        place(200 + i, SiteKind::City, None);
    }
    for i in 0..1 + players / 2 + 2 * doublings {
        place(300 + i, SiteKind::Resource, None);
    }
    sites
}

impl SimWorld {
    pub fn site(&self, id: SiteId) -> Option<&Site> {
        self.sites.iter().find(|s| s.id == id)
    }

    /// Se o lugar é reservado a um recurso exclusivo ou a uma cidade independente.
    pub(crate) fn isSiteGround(&self, tile: Tile) -> bool {
        self.sites.iter().any(|s| s.keeps(tile))
    }

    /// Tiles ocupados pelas casas das cidades independentes.
    pub(crate) fn houseTiles(&self) -> impl Iterator<Item = Tile> {
        self.sites.iter().flat_map(|s| &s.houses).flat_map(|h| h.tiles())
    }

    /// Põe na partida os recursos e as cidades nos lugares que o mapa reservou.
    pub(crate) fn populateSites(&mut self) {
        let places = self.map.sites.clone();
        let mut used: Vec<String> = Vec::new();
        for (i, place) in (0u32..).zip(places) {
            let hash = mix(self.map.seed, 900 + u64::from(i));
            let def = match place.kind {
                SiteKind::Resource => self.pickResource(place.tile, &used, hash),
                SiteKind::City => self.pickCity(&used, hash),
            };
            let Some(def) = def else { continue };
            used.push(def.clone());
            let site = Site {
                id: SiteId(i),
                kind: place.kind,
                def,
                tile: place.tile,
                holder: None,
                post: None,
                claimant: None,
                progress: 0,
                houses: Vec::new(),
            };
            self.sites.push(site);
            if place.kind == SiteKind::City {
                let at = self.sites.len() - 1;
                self.raiseHouses(at);
                self.spawnGuards(at);
            }
        }
    }

    /// O recurso que apareceu menos até agora e, entre esses, um que combine com o terreno em volta.
    fn pickResource(&self, (x, y): Tile, used: &[String], hash: u64) -> Option<String> {
        const REACH: i32 = 9;
        let around: Vec<TerrainType> = (-REACH..=REACH)
            .flat_map(|dy| (-REACH..=REACH).map(move |dx| (dx, dy)))
            .filter_map(|(dx, dy)| self.map.tile(x.wrapping_add_signed(dx), y.wrapping_add_signed(dy)))
            .collect();
        let defs = &self.data.sites.resources;
        (0u64..)
            .zip(defs)
            .min_by_key(|(i, d)| {
                let suited = around.iter().filter(|t| d.habitat.contains(t)).count() >= 12;
                let count = used.iter().filter(|u| **u == d.id).count();
                // Um que ainda não apareceu vale mais que repetir outro, mesmo que não combine.
                (count + usize::from(!suited), count, mix(hash, *i))
            })
            .map(|(_, d)| d.id.clone())
    }

    /// Uma cidade que ainda não está no mapa. No Colonial, só as de povos originários.
    fn pickCity(&self, used: &[String], hash: u64) -> Option<String> {
        let colonial = self.map.plan.as_ref().is_some_and(|p| p.kind == MapKind::Colonial);
        (0u64..)
            .zip(&self.data.sites.cities)
            .filter(|(_, c)| !used.contains(&c.id) && (c.native || !colonial))
            .min_by_key(|(i, _)| mix(hash, *i))
            .map(|(_, c)| c.id.clone())
    }

    fn raiseHouses(&mut self, i: usize) {
        let (cx, cy) = self.sites[i].tile;
        for ((dx, dy), footprint) in HOUSES {
            let house = House { tile: (cx.wrapping_add_signed(dx), cy.wrapping_add_signed(dy)), footprint };
            let free = house.tiles().all(|(x, y)| self.isTileWalkable(x, y) && self.buildingAtTile(x, y).is_none());
            if free && !self.wouldSealPassage(house.tile, footprint) {
                self.blockHouse(house);
                self.sites[i].houses.push(house);
            }
        }
    }

    pub(crate) fn blockHouse(&mut self, house: House) {
        for (x, y) in house.tiles().filter(|t| t.0 < self.map.width && t.1 < self.map.height) {
            self.blockedTiles[(y * self.map.width + x) as usize] = true;
        }
        self.buildingVersion += 1;
    }

    /// A guarda de uma cidade independente, em volta da casa grande. Defende a cidade e não sai dela.
    fn spawnGuards(&mut self, i: usize) {
        let center = self.sites[i].center();
        for (k, kind) in GUARDS.into_iter().enumerate() {
            let spot = self.openGroundNear(center + Vec2Fx::fromInts(k as i32 - 2, 2));
            let id = self.spawnUnitInternal(PlayerId::NATIVE, kind, spot);
            if let Some(u) = self.unitMut(id) {
                u.stance = Stance::Defend;
            }
        }
    }

    /// Um império saiu da guerra: as cidades que ele controlava voltam a ser independentes.
    pub(crate) fn freeCitiesOf(&mut self, fallen: PlayerId) {
        for i in 0..self.sites.len() {
            if self.sites[i].kind == SiteKind::City && self.sites[i].holder == Some(fallen) {
                self.sites[i].holder = None;
                self.sites[i].claimant = None;
                self.sites[i].progress = 0;
                self.spawnGuards(i);
            }
        }
    }

    /// Quem defende uma cidade independente de `owner`: a guarda dela ou as tropas de quem a controla.
    fn defenders<'a>(&'a self, site: &Site, reach: i32) -> impl Iterator<Item = &'a Unit> + use<'a> {
        let (side, center) = (site.holder.unwrap_or(PlayerId::NATIVE), site.center());
        let reach = Fx::from_num(reach * reach);
        self.units.iter().filter(move |u| u.owner == side && isSoldier(u) && u.pos.distanceSquared(center) <= reach)
    }

    /// Se uma cidade independente tem quem a defenda agora.
    pub fn isGuarded(&self, site: &Site) -> bool {
        self.defenders(site, TOWN_RADIUS + 2).next().is_some()
    }

    /// Se `owner` pode explorar o recurso agora: livre e fora das terras de outro império.
    pub fn canExploit(&self, owner: PlayerId, site: &Site) -> bool {
        site.kind == SiteKind::Resource
            && site.holder.is_none()
            && self.territory.ownerAtTile(site.tile.0, site.tile.1).is_none_or(|o| o == owner)
    }

    /// Se um Mercador de `owner` tem o que fazer ali.
    pub fn wantsMerchant(&self, owner: PlayerId, site: &Site) -> bool {
        self.canExploit(owner, site) || (site.kind == SiteKind::City && site.holder.is_none())
    }

    /// Se as unidades de terra de `owner` chegam de um lugar ao outro.
    pub(crate) fn canReach(&self, owner: PlayerId, from: Tile, to: Tile) -> bool {
        self.map.sameLand(from, to) || self.sailors.contains(&owner)
    }

    /// Onde o Mercador vai e a que distância para.
    pub(crate) fn settleGoal(&self, u: &Unit, id: SiteId) -> Option<(Vec2Fx, Fx)> {
        let site = self.site(id)?;
        let stop = match site.kind {
            SiteKind::Resource => fxFromHundredths(80),
            SiteKind::City if self.isGuarded(site) => Fx::from_num(TOWN_WAIT),
            SiteKind::City => Fx::from_num(3),
        };
        // Já perto demais da guarda, fica onde está em vez de avançar.
        (u.pos.distance(site.center()) > stop).then_some((site.center(), stop))
    }

    /// Mercadores vão explorar o recurso ou assentar-se na cidade; as tropas do grupo os acompanham e, numa
    /// cidade defendida, atacam a guarda.
    pub(crate) fn orderSettle(&mut self, owner: PlayerId, ids: &[UnitId], id: SiteId) {
        let Some(site) = self.site(id).cloned() else { return };
        let own = |class: fn(UnitClass) -> bool| -> Vec<UnitId> {
            let units = ids.iter().filter_map(|&u| self.unit(u));
            units.filter(|u| u.owner == owner && class(u.class)).map(|u| u.id).collect()
        };
        let merchants = own(|c| c == UnitClass::Merchant);
        let escort = own(|c| !c.isCivilian());
        if self.wantsMerchant(owner, &site) {
            self.clearTasks(owner, &merchants);
            for &m in &merchants {
                if let Some(u) = self.unitMut(m) {
                    u.target = None;
                    u.order = UnitOrder::Settle(id);
                }
            }
        }
        if escort.is_empty() {
            return;
        }
        let hostile = site.kind == SiteKind::City && site.holder != Some(owner);
        let first = self.unit(escort[0]).map_or(site.center(), |u| u.pos);
        let guard = self
            .defenders(&site, TOWN_RADIUS + 2)
            .filter(|_| hostile)
            .min_by_key(|u| (u.pos.distanceSquared(first), u.id))
            .map(|u| u.id);
        self.applyCommand(&match guard {
            Some(target) => Command::AttackUnit { owner, units: escort, target },
            None => {
                let target = site.center() + Vec2Fx::fromInts(0, 3);
                Command::MoveUnits { owner, units: escort, target, formation: FormationKind::Box }
            }
        });
    }

    pub(crate) fn stepSites(&mut self) {
        if self.sites.is_empty() {
            return;
        }
        for i in 0..self.sites.len() {
            match self.sites[i].kind {
                SiteKind::Resource => self.stepResourceSite(i),
                SiteKind::City => self.stepFreeCity(i),
            }
        }
        // Quem chegou tarde fica sem ter o que fazer ali.
        for i in 0..self.units.len() {
            let u = &self.units[i];
            let UnitOrder::Settle(id) = u.order else { continue };
            if !self.site(id).is_some_and(|s| self.wantsMerchant(u.owner, s)) {
                self.units[i].order = UnitOrder::Idle;
            }
        }
        self.refreshBoons();
    }

    fn stepResourceSite(&mut self, i: usize) {
        let site = &self.sites[i];
        // O entreposto cai, ou muda de mãos com a cidade vizinha.
        let holder = site.post.and_then(|p| self.building(p)).map(|b| b.owner);
        let (id, center, claimant) = (site.id, site.center(), site.claimant);
        self.sites[i].holder = holder;
        if holder.is_some() {
            return;
        }
        self.sites[i].post = None;
        let mut there = self.units.iter().enumerate().filter(|(_, u)| {
            u.order == UnitOrder::Settle(id)
                && u.pos.distance(center) <= fxFromHundredths(130)
                && self.canExploit(u.owner, &self.sites[i])
        });
        // Entre dois, segue quem já tinha começado.
        let first = there.next().map(|(at, u)| (at, u.owner));
        let worker = first.filter(|w| Some(w.1) == claimant).or_else(|| {
            there.find(|(_, u)| Some(u.owner) == claimant).map(|(at, u)| (at, u.owner))
        });
        let Some((at, owner)) = worker.or(first) else {
            (self.sites[i].claimant, self.sites[i].progress) = (None, 0);
            return;
        };
        if claimant != Some(owner) {
            (self.sites[i].claimant, self.sites[i].progress) = (Some(owner), 0);
        }
        self.sites[i].progress += 1;
        self.units[at].workAnim = WorkAnim::Building;
        if self.sites[i].progress < POST_TICKS {
            return;
        }
        let merchant = self.units[at].id;
        self.units.retain(|u| u.id != merchant);
        let tile = self.sites[i].tile;
        let post = self.spawnCompletedBuilding(owner, TRADING_POST, tile, None);
        let site = &mut self.sites[i];
        (site.post, site.holder, site.claimant, site.progress) = (post, Some(owner), None, 0);
    }

    fn stepFreeCity(&mut self, i: usize) {
        let site = &self.sites[i];
        let (holder, center) = (site.holder, site.center());
        let defended = self.defenders(site, TOWN_RADIUS).next().is_some();
        let near = |u: &&Unit| u.owner != PlayerId::NATIVE && Some(u.owner) != holder && u.pos.distance(center) <= Fx::from_num(TOWN_RADIUS);
        let merchants: BTreeSet<PlayerId> =
            self.units.iter().filter(near).filter(|u| u.class == UnitClass::Merchant).map(|u| u.owner).collect();
        // Quem a toma de outro império herda o comércio já montado: não precisa de Mercador.
        let mut takers = self
            .units
            .iter()
            .filter(near)
            .filter(|u| canCaptureCities(u.class) && (holder.is_some() || merchants.contains(&u.owner)))
            .map(|u| u.owner);
        let first = takers.next().filter(|_| !defended);
        let taker = site.claimant.filter(|&c| first.is_some() && (first == Some(c) || takers.any(|o| o == c))).or(first);
        let Some(taker) = taker else {
            let site = &mut self.sites[i];
            site.progress = site.progress.saturating_sub(2);
            if site.progress == 0 {
                site.claimant = None;
            }
            return;
        };
        let site = &mut self.sites[i];
        if site.claimant != Some(taker) {
            (site.claimant, site.progress) = (Some(taker), 0);
        }
        site.progress += 1;
        if site.progress < TOWN_TICKS {
            return;
        }
        (site.holder, site.claimant, site.progress) = (Some(taker), None, 0);
        if holder.is_none() {
            // O Mercador passa a morar na cidade.
            let resident = self
                .units
                .iter()
                .filter(|u| u.owner == taker && u.class == UnitClass::Merchant)
                .min_by_key(|u| (u.pos.distanceSquared(center), u.id))
                .map(|u| u.id);
            self.units.retain(|u| Some(u.id) != resident);
        }
    }

    /// Tudo o que os lugares de `owner` lhe dão.
    fn boonOf(&self, owner: PlayerId) -> Boon {
        let mut boon = Boon::default();
        let mut seen = BTreeSet::new();
        for site in self.sites.iter().filter(|s| s.holder == Some(owner)) {
            if let Some(own) = self.data.sites.boon(&site.def) {
                boon.merge(own, !seen.insert(&site.def));
            }
        }
        boon
    }

    fn refreshBoons(&mut self) {
        for i in 0..self.players.len() {
            let id = self.players[i].id;
            let boon = self.boonOf(id);
            if self.players[i].boon != boon {
                self.players[i].boon = boon;
                self.reapplyPlayerUpgrades(id);
            }
        }
    }

    /// Depois de carregar um save, em que as unidades já têm os números certos.
    pub(crate) fn restoreBoons(&mut self) {
        for i in 0..self.players.len() {
            self.players[i].boon = self.boonOf(self.players[i].id);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::AiDifficulty;
    use crate::data::{GameData, ResourceBundle};
    use crate::mapgen::{MapKind, MapSize, startSites};
    use crate::save::{deserializeWorld, serializeWorld};

    const ME: PlayerId = PlayerId(0);
    const FOE: PlayerId = PlayerId(1);
    const MINE: SiteId = SiteId(0);
    const TOWN: SiteId = SiteId(1);

    /// Mapa plano com um recurso e uma cidade independente no meio.
    fn frontier(resource: &str, city: &str) -> SimWorld {
        let mut map = MapGrid::new(128, 128);
        map.sites = vec![MapSite { tile: (50, 64), kind: SiteKind::Resource }, MapSite { tile: (72, 64), kind: SiteKind::City }];
        let mut world = SimWorld::newMatch(map, GameData::loadDefault(), "roma", "grecia");
        world.sites[0].def = resource.into();
        world.sites[1].def = city.into();
        world
    }

    fn spawn(world: &mut SimWorld, owner: PlayerId, kind: &str, count: u32, (x, y): Tile) -> Vec<UnitId> {
        (0..count).map(|i| world.spawnUnitInternal(owner, kind, Vec2Fx::tileCenter(x + i % 4, y + i / 4))).collect()
    }

    fn run(world: &mut SimWorld, ticks: u32) {
        for _ in 0..ticks {
            world.step(&[]);
        }
    }

    fn settle(world: &mut SimWorld, owner: PlayerId, units: Vec<UnitId>, site: SiteId) {
        world.step(&[Command::Settle { owner, units, site }]);
    }

    fn holder(world: &SimWorld, site: SiteId) -> Option<PlayerId> {
        world.site(site).unwrap().holder
    }

    /// Só o Mercador ergue o entreposto; a vantagem dura enquanto ele estiver de pé.
    #[test]
    fn aMerchantExploitsAResourceAndTheBoonLeavesWithThePost() {
        let mut world = frontier("wild_horses", "petra");
        let rider = spawn(&mut world, ME, "cavalry", 1, (40, 70))[0];
        let stats = |w: &SimWorld| w.unit(rider).map(|u| (u.maxHp, u.speed)).unwrap();
        let before = stats(&world);
        let food = |w: &SimWorld| w.production(ME, ResourceKind::Food, &w.productionSources(ME)).unwrap();
        let base = food(&world);

        let soldier = spawn(&mut world, ME, "infantry", 1, (46, 60));
        settle(&mut world, ME, soldier, MINE);
        run(&mut world, 400);
        assert_eq!(holder(&world, MINE), None);

        let merchant = spawn(&mut world, ME, "merchant", 1, (44, 64))[0];
        settle(&mut world, ME, vec![merchant], MINE);
        run(&mut world, 400);
        assert_eq!(holder(&world, MINE), Some(ME));
        assert!(world.unit(merchant).is_none(), "o Mercador vira o entreposto");
        assert_eq!(stats(&world), (before.0 * 115 / 100, before.1 * Fx::from_num(115) / Fx::from_num(100)));
        let now = food(&world);
        assert_eq!((now.siteIncome, now.bonusPct - base.bonusPct, now.beyond), (10, 5, base.beyond));
        assert!(now.uncapped >= base.uncapped + 10);

        // Outro Mercador não tem o que fazer ali.
        let late = spawn(&mut world, FOE, "merchant", 1, (44, 64))[0];
        settle(&mut world, FOE, vec![late], MINE);
        assert_eq!(world.unit(late).unwrap().order, UnitOrder::Idle);

        // Inimigos derrubam o entreposto: o recurso fica livre de novo.
        let post = world.site(MINE).unwrap().post.unwrap();
        let siege = spawn(&mut world, FOE, "siege", 3, (54, 64));
        world.step(&[Command::AttackBuilding { owner: FOE, units: siege, target: post }]);
        run(&mut world, 900);
        assert!(world.building(post).is_none());
        assert_eq!((holder(&world, MINE), stats(&world)), (None, before));
    }

    /// Só alguns recursos deixam produzir acima do limite, e a renda deles não passa dele sozinha.
    #[test]
    fn onlySomeResourcesRaiseTheGatherLimit() {
        for (def, kind, extra) in [("gold_mine", ResourceKind::Wealth, 15), ("bison", ResourceKind::Food, 0)] {
            let mut world = frontier(def, "petra");
            let before = world.beyondCapPct(ME, kind);
            world.sites[0].post = world.spawnCompletedBuilding(ME, TRADING_POST, (50, 64), None);
            world.step(&[]);
            assert_eq!(world.beyondCapPct(ME, kind), before + extra, "{def}");
            let p = world.production(ME, kind, &world.productionSources(ME)).unwrap();
            assert!(p.total <= p.cap + p.beyond);
        }
    }

    /// A renda de dois recursos iguais se soma; a vantagem, não.
    #[test]
    fn equalResourcesAddOnlyTheirIncome() {
        let horses = GameData::loadDefault().sites.boon("wild_horses").unwrap().clone();
        let mut boon = Boon::default();
        boon.merge(&horses, false);
        boon.merge(&horses, true);
        assert_eq!((boon.incomeOf(ResourceKind::Food), boon.gatherPct(ResourceKind::Food)), (20, 5));
        assert_eq!(boon.troop(UnitClass::Cavalry).speedPct, 15);
    }

    #[test]
    fn nobodyBuildsOverASite() {
        let mut world = frontier("bison", "petra");
        world.players[0].resources = ResourceBundle { food: 9000, wood: 9000, metal: 9000, wealth: 9000, knowledge: 9000 };
        world.cities[0].baseRadius = 90;
        world.recomputeTerritory();
        assert!(!world.canPlaceBuilding(ME, "farm", (50, 64), None));
        assert!(!world.canPlaceBuilding(ME, "farm", (68, 64), None));
        assert!(!world.canPlaceBuilding(ME, TRADING_POST, (40, 50), None));
        assert!(world.canPlaceBuilding(ME, "farm", (44, 60), None));
    }

    /// Tomada com Mercador e tropas; não conta como cidade do império; quem vence a guarnição fica com ela.
    #[test]
    fn freeCitiesAreTakenWithAMerchantAndLostWithTheGarrison() {
        let mut world = frontier("bison", "bacata");
        let guards = |w: &SimWorld| w.units.iter().filter(|u| u.owner == PlayerId::NATIVE).count();
        assert_eq!(guards(&world), GUARDS.len());
        assert!(!world.site(TOWN).unwrap().houses.is_empty());

        // Sozinho, o Mercador espera longe da guarda.
        let merchant = spawn(&mut world, ME, "merchant", 1, (50, 58))[0];
        settle(&mut world, ME, vec![merchant], TOWN);
        run(&mut world, 700);
        assert_eq!((holder(&world, TOWN), guards(&world)), (None, GUARDS.len()));
        // Nem perto dela a guarda ataca um civil.
        world.units.iter_mut().find(|u| u.id == merchant).unwrap().pos = Vec2Fx::tileCenter(70, 68);
        run(&mut world, 200);
        assert!(world.unit(merchant).is_some_and(|u| u.hp == u.maxHp));
        world.units.iter_mut().find(|u| u.id == merchant).unwrap().pos = Vec2Fx::tileCenter(50, 58);

        // Só tropas, sem Mercador, vencem a guarda mas não tomam a cidade.
        let mut army = spawn(&mut world, FOE, "cavalry", 8, (90, 64));
        army.extend(spawn(&mut world, FOE, "infantry", 8, (90, 68)));
        settle(&mut world, FOE, army.clone(), TOWN);
        world.units.iter_mut().find(|u| u.id == merchant).unwrap().order = UnitOrder::Idle;
        run(&mut world, 1200);
        assert_eq!((holder(&world, TOWN), guards(&world)), (None, 0));
        world.units.retain(|u| u.owner != FOE);

        let cities = world.cityCount(ME);
        let escort = spawn(&mut world, ME, "infantry", 2, (60, 60));
        settle(&mut world, ME, [escort.clone(), vec![merchant]].concat(), TOWN);
        run(&mut world, 700);
        assert_eq!(holder(&world, TOWN), Some(ME));
        assert!(world.unit(merchant).is_none());
        assert_eq!(world.cityCount(ME), cities);
        assert_eq!(world.player(ME).unwrap().boon.incomeOf(ResourceKind::Wealth), 25);
        assert_eq!(world.territory.ownerAtTile(72, 64), None);

        // Com a guarnição de pé, ninguém a toma; vencida, o inimigo assume sem Mercador.
        let raiders = spawn(&mut world, FOE, "cavalry", 6, (86, 64));
        settle(&mut world, FOE, raiders, TOWN);
        while world.units.iter().any(|u| escort.contains(&u.id)) {
            assert_eq!(holder(&world, TOWN), Some(ME));
            world.step(&[]);
            assert!(world.tick < 9000);
        }
        run(&mut world, TOWN_TICKS + 60);
        assert_eq!(holder(&world, TOWN), Some(FOE));
        assert_eq!(world.player(ME).unwrap().boon, Boon::default());
        assert_eq!(world.player(FOE).unwrap().boon.incomeOf(ResourceKind::Wealth), 25);
    }

    #[test]
    fn savesKeepSitesHousesAndBoons() {
        let mut world = frontier("wild_horses", "bacata");
        let merchant = spawn(&mut world, ME, "merchant", 1, (44, 64));
        settle(&mut world, ME, merchant, MINE);
        run(&mut world, 120);
        for more in [0, 500] {
            run(&mut world, more);
            let mut loaded = deserializeWorld(&serializeWorld(&world).unwrap(), GameData::loadDefault()).unwrap();
            assert_eq!(loaded.blockedTiles, world.blockedTiles);
            assert_eq!(loaded.players[0].boon, world.players[0].boon);
            let mut copy = world.clone();
            run(&mut copy, 300);
            run(&mut loaded, 300);
            assert_eq!(copy.checksum(), loaded.checksum());
        }
    }

    /// Todo mapa sorteado tem um recurso perto de cada capital e ao menos uma cidade independente.
    #[test]
    fn everyRandomMapHasFairSites() {
        for kind in MapKind::RANDOM {
            for (size, players) in [(MapSize::Small, 2), (MapSize::Small, 4), (MapSize::Medium, 4), (MapSize::Large, 8)] {
                for seed in 1..=3 {
                    let n = size.tiles();
                    let capitals = startSites(kind, n, n, seed, players);
                    let map = MapGrid::generateFor(kind, n, n, seed, &capitals);
                    let label = format!("{kind:?} {size:?} {players} {seed}");
                    let near = |c: &Tile| map.sites.iter().any(|s| s.kind == SiteKind::Resource && away(*c, s.tile) <= 34);
                    let homes = capitals.iter().filter(|c| near(c)).count();
                    let cities = map.sites.iter().filter(|s| s.kind == SiteKind::City).count();
                    println!("{label}: {homes}/{players} com recurso perto, {} lugares, {cities} cidades", map.sites.len());
                    assert_eq!(homes, players, "{label}");
                    assert!(cities >= 1, "{label}");
                }
            }
        }
    }

    /// Nos pré-definidos, os lugares vêm do desenho do mapa e são sempre os mesmos; no Colonial, só há povos originários.
    #[test]
    fn presetMapsPlaceTheirSites() {
        for kind in MapKind::PRESETS {
            for (size, players) in [(MapSize::Small, 2), (MapSize::Medium, 6)] {
                let build = |seed| {
                    let n = size.tiles();
                    let capitals = startSites(kind, n, n, seed, players);
                    let nations = ["roma", "grecia", "egito", "china", "india", "persia"];
                    let map = MapGrid::generateFor(kind, n, n, seed, &capitals);
                    SimWorld::newMatchAmong(map, GameData::loadDefault(), &nations[..players], &capitals, AiDifficulty::Passive)
                };
                let (world, again) = (build(1), build(2));
                let label = format!("{kind:?} {size:?}");
                assert_eq!(world.sites, again.sites, "{label}");
                assert_eq!(world.sites.len(), world.map.sites.len(), "{label}");
                assert!(!world.sites.is_empty(), "{label}");
                for site in &world.sites {
                    let native = world.data.sites.cities.iter().find(|c| c.id == site.def).map(|c| c.native);
                    assert!(kind != MapKind::Colonial || native != Some(false), "{label}: {}", site.def);
                    assert!(site.kind != SiteKind::City || site.houses.len() >= 4, "{label}: {} só tem {} casas", site.def, site.houses.len());
                }
            }
        }
    }

    /// No Colonial, com um Estaleiro, o Mercador e a escolta atravessam o mar sozinhos.
    #[test]
    fn merchantsReachTheNewWorldBySea() {
        let n = MapSize::Small.tiles();
        let capitals = startSites(MapKind::Colonial, n, n, 1, 2);
        let map = MapGrid::generateFor(MapKind::Colonial, n, n, 1, &capitals);
        let mut world = SimWorld::newMatch(map, GameData::loadDefault(), "roma", "grecia");
        let home = world.cities[0].centerTile;
        let mine = world.sites.iter().filter(|s| s.kind == SiteKind::Resource).min_by_key(|s| away(home, s.tile)).unwrap().clone();
        assert!(!world.map.sameLand(home, mine.tile) && !world.canReach(ME, home, mine.tile));
        let shore = crate::ai::findNearestTerrain(&world, TerrainType::Water, home, 60).unwrap();
        world.spawnCompletedBuilding(ME, "dock", shore, None).unwrap();
        world.step(&[]);
        assert!(world.canReach(ME, home, mine.tile));
        let merchant = spawn(&mut world, ME, "merchant", 1, (home.0 + 3, home.1 + 4));
        settle(&mut world, ME, merchant, mine.id);
        run(&mut world, 3000);
        assert_eq!(holder(&world, mine.id), Some(ME));
    }

    #[test]
    fn theAiExploitsResourcesAndTakesFreeCities() {
        let (mut posts, mut towns) = (0, 0);
        for seed in 1..=4 {
            let map = MapGrid::generate(MapKind::Plains, 128, 128, seed);
            let mut world = SimWorld::newMatchWithAi(map, GameData::loadDefault(), "roma", "grecia", AiDifficulty::Hard);
            world.players[0].aiDifficulty = Some(AiDifficulty::Hard);
            let mut seen = [false; 2];
            while world.tick < 30_000 && world.winner.is_none() && seen != [true; 2] {
                world.step(&[]);
                for s in world.sites.iter().filter(|s| s.holder.is_some()) {
                    seen[usize::from(s.kind == SiteKind::City)] = true;
                }
            }
            println!("{seed}: {seen:?} em {} ticks", world.tick);
            posts += u32::from(seen[0]);
            towns += u32::from(seen[1]);
        }
        assert!(posts == 4 && towns >= 2, "{posts} com entreposto, {towns} com cidade tomada");
    }

    #[test]
    fn theCatalogIsComplete() {
        let data = GameData::loadDefault();
        let ids: BTreeSet<&str> =
            data.sites.resources.iter().map(|r| r.id.as_str()).chain(data.sites.cities.iter().map(|c| c.id.as_str())).collect();
        assert_eq!(ids.len(), data.sites.resources.len() + data.sites.cities.len());
        // Nem todos passam do limite, e cada recurso da economia tem quem o aumente.
        assert!(data.sites.resources.iter().any(|r| r.boon.beyondCap.is_empty()));
        for kind in ResourceKind::ALL {
            assert!(data.sites.resources.iter().any(|r| r.boon.incomeOf(kind) > 0), "{kind:?}");
        }
        // No Colonial cabem até cinco cidades, só de povos originários.
        assert!(data.sites.cities.iter().filter(|c| c.native).count() >= 5);
    }
}
