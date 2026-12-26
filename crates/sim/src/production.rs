//! Produção por minuto de cada recurso: de onde vem, o que a aumenta e o que a limita.
//! A renda das carruagens de comércio (`trade.rs`) entra aqui, antes do limite.
//! `SimWorld::step` credita os recursos por esta mesma conta, então o relatório da HUD não diverge dela.

use crate::command::{BuildingId, CityId, PlayerId};
use crate::data::ResourceKind;
use crate::math::{Fx, Vec2Fx};
use crate::trade::MarketTrade;
use crate::world::{SimWorld, UnitOrder};

/// Por minuto, de cada cidadão que trabalha numa construção ou direto no terreno.
const WORKER_PER_MIN: i32 = 24;
const FORAGER_PER_MIN: i32 = 15;

/// Trabalhadores ativos de uma construção, ou sem construção nenhuma. Valores em centésimos por
/// minuto, para o rendimento reduzido não se perder no arredondamento.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProductionSource {
    pub building: Option<BuildingId>,
    pub resource: ResourceKind,
    pub workers: u32,
    /// Sem o bônus da construção de suporte.
    pub base: i32,
    /// O que o Moinho, a Serraria ou a Fundição da cidade acrescenta.
    pub boost: i32,
    /// Cidade em cujo alcance a construção está.
    pub city: Option<CityId>,
}

/// Moinho, Serraria ou Fundição em funcionamento.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ProductionSupport {
    pub building: BuildingId,
    pub city: Option<CityId>,
    pub pct: i32,
    pub cap: i32,
    /// Em centésimos por minuto.
    pub gain: i32,
}

/// Vagas de uma construção pronta que coleta um recurso, com ou sem gente trabalhando.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Producer {
    pub building: BuildingId,
    /// Cidade em cujo alcance a construção está.
    pub city: Option<CityId>,
    pub slots: u32,
    /// Cidadãos designados, mesmo os que ainda estão a caminho.
    pub workers: u32,
}

/// O que uma construção principal ativa acrescenta a um recurso, no império todo.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PrincipalBonus {
    pub building: BuildingId,
    /// Já incluído em `Production::bonusPct`.
    pub pct: i32,
    pub cap: i32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Production {
    pub sources: Vec<ProductionSource>,
    pub supports: Vec<ProductionSupport>,
    pub principals: Vec<PrincipalBonus>,
    /// Bônus da civilização, das pesquisas, das maravilhas e das construções principais.
    pub bonusPct: i32,
    /// Por minuto, sem depender de trabalhadores.
    pub passive: i32,
    /// O que os recursos exclusivos e as cidades independentes dão: por minuto, já em `passive`; em %, já em
    /// `bonusPct`; e em % acima do limite, já em `beyond`.
    pub siteIncome: i32,
    pub sitePct: i32,
    pub siteBeyondPct: i32,
    /// Comércio de cada mercado; só na Riqueza.
    pub trade: Vec<MarketTrade>,
    /// Limite de coleta deste recurso: (`generalCap` + `extraCap`) mais `capTechPct`.
    pub cap: i32,
    /// O que vale para todos os recursos: cidades, civilização, pesquisas, maravilhas e Fórum.
    pub generalCap: i32,
    /// O que as construções deste recurso acrescentam.
    pub extraCap: i32,
    pub capTechPct: i32,
    /// Quanto a produção pode passar de `cap` (ver `beyondCapPct`).
    pub beyond: i32,
    /// Por minuto, já com os bônus, antes e depois do limite.
    pub uncapped: i32,
    pub total: i32,
}

impl SimWorld {
    /// Quem está produzindo agora para `owner`, respeitando as vagas de cada construção.
    pub fn productionSources(&self, owner: PlayerId) -> Vec<ProductionSource> {
        let mut sources: Vec<ProductionSource> = Vec::new();
        for u in self.units.iter().filter(|u| u.owner == owner) {
            let UnitOrder::Gather { resource, tile, building } = u.order else { continue };
            let known = sources.iter().position(|s| s.building == building && s.resource == resource);
            let target = Vec2Fx::tileCenter(tile.0, tile.1);
            let Some(bid) = building else {
                if u.pos.distance(target) <= Fx::from_num(2) {
                    let i = known.unwrap_or_else(|| {
                        sources.push(ProductionSource { building, resource, workers: 0, base: 0, boost: 0, city: None });
                        sources.len() - 1
                    });
                    sources[i].workers += 1;
                    sources[i].base += FORAGER_PER_MIN * 100;
                }
                continue;
            };
            let Some(b) = self.building(bid).filter(|b| b.owner == owner && b.isActive()) else { continue };
            let used: u32 = sources.iter().filter(|s| s.building == building).map(|s| s.workers).sum();
            let near = if self.worksOutside(b, tile) {
                u.pos.distance(target) <= Fx::from_num(16) || b.edgeDistance(u.pos) <= Fx::from_num(16)
            } else {
                b.edgeDistance(u.pos) <= Fx::from_num(2)
            };
            if used >= b.workerSlots || !near {
                continue;
            }
            let i = known.unwrap_or_else(|| {
                let city = self.cityInReach(owner, b.centerTile()).map(|c| c.id);
                sources.push(ProductionSource { building, resource, workers: 0, base: 0, boost: 0, city });
                sources.len() - 1
            });
            // Só o bônus da cidade passa de 100%; as penalidades por distância ficam abaixo.
            let efficiency = self.efficiencyPct(owner, &b.kind, b.centerTile());
            let trade = self.marketEfficiencyPct(bid).unwrap_or(100);
            sources[i].workers += 1;
            sources[i].base += WORKER_PER_MIN * efficiency.min(100) * trade / 100;
            sources[i].boost += WORKER_PER_MIN * (efficiency - 100).max(0);
        }
        sources
    }

    /// Construções prontas de `owner` que coletam um recurso.
    pub fn producers(&self, owner: PlayerId, kind: ResourceKind) -> Vec<Producer> {
        self.buildings
            .iter()
            .filter(|b| b.owner == owner && b.isActive() && b.workerSlots > 0)
            .filter(|b| self.data.building(&b.kind).is_some_and(|d| d.producesResource == Some(kind)))
            .map(|b| Producer {
                building: b.id,
                city: self.cityInReach(owner, b.centerTile()).map(|c| c.id),
                slots: b.workerSlots,
                workers: self.buildingAssignedWorkers(b.id).min(b.workerSlots),
            })
            .collect()
    }

    /// Quanto do limite de coleta de um recurso `owner` pode ultrapassar, em %. É o único lugar que
    /// permite isso: pesquisas e construções aumentam o próprio limite. Só a vantagem da
    /// civilização e o domínio de recursos exclusivos e cidades independentes (`sites.rs`) contam.
    pub fn beyondCapPct(&self, owner: PlayerId, kind: ResourceKind) -> i32 {
        let nation = self.player(owner).and_then(|p| p.nation(&self.data)).map_or(0, |n| n.gatherBonusPct(kind));
        nation + self.player(owner).map_or(0, |p| p.boon.beyondCapPct(kind))
    }

    /// Conta de um recurso a partir de todas as fontes de `owner`.
    pub fn production(&self, owner: PlayerId, kind: ResourceKind, all: &[ProductionSource]) -> Option<Production> {
        let player = self.player(owner)?;
        let sources: Vec<_> = all.iter().filter(|s| s.resource == kind).cloned().collect();

        let mut supports: Vec<ProductionSupport> = Vec::new();
        for b in self.buildings.iter().filter(|b| b.owner == owner && b.isActive()) {
            let Some(def) = self.data.building(&b.kind).filter(|d| d.boosts == Some(kind)) else { continue };
            let city = self.nearestCity(owner, b.centerTile()).map(|c| c.id);
            // Duas na mesma cidade não acumulam: o ganho fica com a primeira.
            let repeated = supports.iter().any(|s| s.city == city);
            let gain = if repeated { 0 } else { sources.iter().filter(|s| s.city == city).map(|s| s.boost).sum() };
            supports.push(ProductionSupport { building: b.id, city, pct: def.boostPct, cap: def.boostCap, gain });
        }

        let principals: Vec<PrincipalBonus> = self
            .buildings
            .iter()
            .filter(|b| b.owner == owner && b.isActive())
            .filter_map(|b| {
                let def = self.data.building(&b.kind).filter(|d| d.isPrincipal)?;
                let own = def.producesResource == Some(kind);
                Some(PrincipalBonus {
                    building: b.id,
                    pct: def.empire.gatherPct + if own { def.empire.resourcePct } else { 0 },
                    cap: def.empire.commerceCap + if own { def.empire.resourceCap } else { 0 },
                })
            })
            .filter(|p| p.pct != 0 || p.cap != 0)
            .collect();

        // O que vale para todos os recursos já está no limite geral.
        let own: i32 = player
            .principalDefs(&self.data)
            .filter(|d| d.producesResource == Some(kind))
            .map(|d| d.empire.resourceCap)
            .sum();
        let extra = supports.iter().map(|s| s.cap).sum::<i32>() + own;
        let general = player.effectiveCommerceCap(&self.data, self.cityCount(owner));
        let techPct = player.resourceTechPct(&self.data, kind);
        let cap = (general + extra) * (100 + techPct) / 100;
        let beyond = cap * self.beyondCapPct(owner, kind) / 100;
        let bonusPct = player.gatherBonusPct(&self.data, kind);
        let wonders = if kind == ResourceKind::Knowledge { player.passiveKnowledgePerMin(&self.data) } else { 0 };
        let siteIncome = player.boon.incomeOf(kind);
        let passive = wonders + siteIncome;
        let trade = if kind == ResourceKind::Wealth { self.empireTrade(owner) } else { Vec::new() };
        let raw = sources.iter().map(|s| s.base + s.boost).sum::<i32>() + trade.iter().map(|t| t.income).sum::<i32>();
        let uncapped = raw * (100 + bonusPct) / 10_000 + passive;
        Some(Production {
            sources,
            supports,
            principals,
            bonusPct,
            passive,
            siteIncome,
            sitePct: player.boon.gatherPct(kind),
            siteBeyondPct: player.boon.beyondCapPct(kind),
            trade,
            cap,
            generalCap: general,
            extraCap: extra,
            capTechPct: techPct,
            beyond,
            uncapped,
            total: uncapped.min(cap + beyond),
        })
    }
}
