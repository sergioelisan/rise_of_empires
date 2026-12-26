//! Núcleo determinístico da simulação.
//!
//! Regras desta crate (necessárias para replays e multiplayer lockstep):
//! - nada de `f32`/`f64` no estado ou na lógica: só ponto fixo (`Fx`);
//! - nada de relógio, aleatoriedade externa ou ordem de iteração de `HashMap`;
//! - o estado só muda em `SimWorld::step`, a partir de `Command`s.

pub mod ai;
pub mod campaign;
pub mod city;
pub mod combat;
pub mod command;
pub mod data;
pub mod exchange;
pub mod formation;
pub mod map;
pub mod mapgen;
pub mod math;
pub mod net;
mod pack;
pub mod palace;
pub mod pathfinding;
mod presets;
#[cfg(test)]
mod seaTests;
pub mod principal;
pub mod production;
mod regions;
pub mod roads;
pub mod save;
pub mod sites;
pub mod streets;
pub mod territory;
pub mod trade;
pub mod tutorial;
pub mod world;

pub use ai::AiDifficulty;
pub use campaign::{CampaignProvince, CampaignState, ProvinceBonus};
pub use city::{CityQuota, Placement};
pub use combat::{CombatEvent, Stance};
pub use command::{BuildingId, CityId, Command, PlayerId, SiteId, UnitId};
pub use data::{
    AgeDef, BuildingDef, CitySize, CommandAura, EmpireBonus, FormationKind, GameData, MovementDomain, NationDef, ResourceBundle,
    ResourceKind, TechBranch, TechDef, TechEffect, UnitClass, UnitDef, WonderDef,
};
pub use exchange::{Prices, Quote};
pub use map::{Climate, MapGrid, MapSite, SiteKind, TerrainType};
pub use mapgen::{Level, MapKind, MapOptions, MapPlan, MapSize, capitalAnchors, startSites};
pub use math::{Fx, Vec2Fx, fxFromHundredths};
pub use net::{
    DEFAULT_NET_PORT, LOCKSTEP_INPUT_DELAY, LOCKSTEP_TICKS_PER_TURN, LockstepSession,
    MatchHandshake, NetMessage, NetRole,
};
pub use production::{PrincipalBonus, Producer, Production, ProductionSource, ProductionSupport};
pub use roads::{Road, RoadTile};
pub use save::{deserializeWorld, loadWorldFromFile, saveWorldToFile, serializeWorld};
pub use sites::{Boon, FreeCityDef, House, ResourceSiteDef, Site, SiteCatalog, TroopBoon};
pub use streets::Street;
pub use territory::{City, FogState, TerritoryMap};
pub use trade::{Destination, MarketTrade, RouteState, TradeRoute};
pub use world::{Building, PlayerState, SimWorld, TrainOrder, Unit, UnitOrder, WorkAnim};

/// Passos de simulação por segundo.
pub const TICKS_PER_SECOND: u32 = 20;
