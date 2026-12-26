// Formatos que saem de crates/wasm/src/view.rs e comandos que entram em crates/sim/src/command.rs.

export type ResourceKey = "food" | "wood" | "metal" | "wealth" | "knowledge";
export type Resources = Record<ResourceKey, number>;
export type UnitClass = "Citizen" | "Infantry" | "Archer" | "Cavalry" | "Siege" | "Naval" | "Air" | "Supply" | "Trade";
export type Domain = "Land" | "Naval" | "Air";
export type Formation = "Box" | "Line" | "Wedge";
export type Difficulty = "Passive" | "Easy" | "Normal" | "Hard";
export type MapKind = "Plains" | "Rivers" | "Passes" | "Coast" | "InlandSea" | "Highlands";
export type MapSize = "Small" | "Medium" | "Large" | "Huge";
export type WorkAnim = "None" | "Farming" | "Chopping" | "Mining" | "Building" | "Market" | "Working" | "Teaching" | "Learning";
export type Tile = [number, number];
export type ByteRgb = [number, number, number];

/** O que o General dá às tropas do grupo dele, até `radius` tiles. */
export interface CommandAura { radius: number; troops: number; hpPct: number; attritionPct: number; speedPct: number; armor: number }
export interface UnitDef {
  id: string; name: string; class: UnitClass; minAge: number; nationOnly: string | null;
  trainedAt: string; hp: number; attack: number; armor: number; supplyRadius: number; cost: Resources;
  /** Só em quem comanda, o General e o Imperador; têm um limite por construção que os cria. */
  command: CommandAura | null; maxPerTrainer: number;
  /** Não se treina: o Palácio Imperial cria sozinho o Imperador. */
  automatic: boolean; trainTicks: number;
}
export interface BuildingDef {
  id: string; name: string; description: string; minAge: number; footprint: number;
  isWonder: boolean; isCityCenter: boolean; isPalace: boolean; isPrincipal: boolean; requiresBorder: boolean; requiresShore: boolean; requiresMountain: boolean; requiresForest: boolean; researches: boolean;
  /** Outras construções cujas pesquisas ela também faz, na ordem dos grupos do painel. */
  researchesFor: string[];
  /** Só no Centro Urbano, do menor ao maior. */
  citySizes: CitySize[];
  /** O Fórum conta como Mercado, e a Academia, como Universidade. */
  worksAs: string | null;
  boosts: string | null; boostPct: number; boostCap: number; producesResource: string | null;
  /** 0 nas que não atiram. */
  attack: number;
  maxWorkers: number; maxPerCity: number | null; cost: Resources;
}
/** Tamanho do Centro Urbano; `limits` diz quantas construções de cada tipo a cidade sustenta. */
export interface CitySize { name: string; minKinds: number; hpPct: number; limits: Record<string, number> }
export interface AgeDef {
  index: number; id: string; name: string; requiredTechs: number; researchTicks: number; cost: Resources;
  infantryTitle: string; archerTitle: string; cavalryTitle: string; siegeTitle: string;
}
/** Melhoria de uma classe de tropa, pesquisada onde ela é treinada. */
export interface TroopUpgrade { class: UnitClass; attackPct: number; armor: number }
export interface TechDef {
  id: string; name: string; building: string; branch: "Military" | "Civic" | "Commerce" | "Science"; minAge: number; cost: Resources;
  requires: string | null; researchTicks: number; borderBonus: number;
  /** Como em `TechEffect`, no Rust: `{ GatherRatePct: 20 }` ou `"RevealMap"`. */
  effect: string | Record<string, number | [string, number] | { hpPct: number; attritionPct: number } | TroopUpgrade | Omit<CommandAura, "radius" | "armor">>;
}
export interface NationDef {
  id: string; name: string; summary: string; generalTitle: string; emperorTitle: string; buildingNames: Record<string, string>; primaryColorRgb: ByteRgb; accentColorRgb: ByteRgb;
}
export interface WonderDef { id: string; name: string; minAge: number; summary: string; cost: Resources }
export interface GameData {
  units: UnitDef[]; buildings: BuildingDef[]; ages: AgeDef[]; techs: TechDef[];
  nations: NationDef[]; leaders: { nation: string; leaders: { name: string; deed: string }[] }[]; wonders: WonderDef[]; difficulties: { id: Difficulty; label: string }[];
  maps: { id: MapKind; label: string; summary: string }[];
  mapSizes: { id: MapSize; label: string; tiles: number }[];
}

export interface Player {
  id: number; nation: string; age: number; resources: Resources; rates: Resources; commerceCap: number; caps: Resources; libraryTechs: number;
  techs: string[]; wonders: string[]; fogVersion: number; ai: string | null;
}
export interface Unit {
  id: number; owner: number; kind: string; class: UnitClass; domain: Domain;
  /** O líder histórico que o Imperador é. */
  name: string | null;
  x: number; y: number; px: number; py: number; fx: number; fy: number;
  hp: number; maxHp: number; attack: number; armor: number; lunging: boolean; tier: number;
  order: string; idle: boolean; exploring: boolean; tasks: string[]; waypoints: Tile[]; attrition: boolean; supplied: boolean;
  /** General do grupo da unidade, e se ela está perto dele o bastante para receber os bônus. */
  commander: number | null; commanded: boolean; work: WorkAnim; carrying: "log" | "ore" | null;
  /** Só das carruagens de comércio: `trading` se está na rota, `active` se já rende. */
  route: { home: number; target: number | null; returning: boolean; trading: boolean; active: boolean } | null;
}
/** Item da fila de treino ou de pesquisa; o primeiro é o que está em andamento. */
export interface QueueItem { kind: string; left: number; total: number }
export interface Building {
  id: number; owner: number; founder: number; kind: string; wonder: string | null; tile: Tile; footprint: number;
  hp: number; maxHp: number; progress: number; required: number; complete: boolean;
  /** Construção principal que veio de uma conquista e ainda não foi reativada. */
  disabled: boolean;
  slots: number; workers: number; efficiency: number; queue: QueueItem[]; research: QueueItem[]; demolition: QueueItem | null; rally: Tile | null; autoRally: string | null; city: number | null;
}
export interface City { id: number; owner: number; name: string; tile: Tile; building: number; capital: boolean; range: number;
  /** Posição em `citySizes` e quantos tipos diferentes de construção pronta a cidade tem. */
  size: number; kinds: number;
}
/** `city` é a cidade a que a construção pertence, a mais próxima. */
export interface Quota { city: number | null; owned: number; limit: number }
export interface CombatEvent { tick: number; from: Tile; to: Tile; ranged: boolean; siege: boolean }
export interface Snapshot {
  tick: number; width: number; height: number; seed: number; winner: number | null;
  territoryVersion: number; players: Player[]; units: Unit[]; buildings: Building[]; cities: City[];
  combat: CombatEvent[];
}

/** Mapa ainda não jogado: um dígito de terreno por tile e o lugar das duas capitais. */
export interface MapPreview { width: number; height: number; tiles: string; capitals: [Tile, Tile] }

/** Comércio de um mercado. `income` é por minuto, sem o bônus do império; `efficiency`, o rendimento dos mercadores, em %. */
export interface MarketTrade {
  market: number; city: number | null; owned: number; active: number; efficiency: number; income: number;
  /** Os outros mercados, do mais próximo ao mais distante, e a carruagem que vai a cada um. */
  destinations: {
    market: number; city: number | null; wagon: number | null; income: number;
    state: "Free" | "Training" | "FirstTrip" | "Active" | "Stopped";
  }[];
}

/**
 * Valores por minuto. `uncapped` é a produção com todos os bônus, antes do limite, e `beyond`, quanto a
 * vantagem da civilização deixa passar dele. O limite é (`generalCap` + `extraCap`) mais `capTechPct`.
 */
export interface Production {
  producers: { building: number; city: number | null; slots: number; workers: number }[];
  supports: { building: number; city: number | null; pct: number; cap: number; gain: number }[];
  /** Construções principais ativas; o `pct` já está em `bonusPct`. */
  principals: { building: number; pct: number; cap: number }[];
  /** De cada mercado; vazio fora da Riqueza. */
  trade: MarketTrade[];
  bonusPct: number; passive: number; cap: number; generalCap: number; extraCap: number; capTechPct: number; beyond: number;
  uncapped: number; total: number;
}
export interface HudInfo {
  production: Record<ResourceKey, Production>;
  /** Só com um mercado em funcionamento selecionado. */
  trade: MarketTrade | null;
  /** Os bônus de comando de cada tipo de oficial, já com as pesquisas do Castelo. */
  command: Record<string, CommandAura>;
  /** Só das unidades com limite. */
  unitLimits: Record<string, { owned: number; limit: number }>;
  /** Só com uma construção principal desativada selecionada. */
  reactivation: { can: boolean; cost: Resources } | null;
  ageCost: Resources | null; canAdvance: boolean;
  buildings: Record<string, { owned: number; limit: number | null; full: boolean }>;
  techs: Record<string, { can: boolean; cost: Resources }>;
  wonders: Record<string, { claimed: boolean; cost: Resources }>;
}
export interface Campaign {
  nation: string; turn: number; owned: number; complete: boolean; battle: number | null;
  bonuses: { resources: Resources; infantry: number; cavalry: number; citizens: number };
  provinces: {
    id: number; name: string; pos: Tile; owned: boolean; invadable: boolean; nation: string;
    ai: string; bonus: string; map: string; neighbors: number[];
  }[];
}

export type Command =
  | { MoveUnits: { owner: number; units: number[]; target: Tile; formation: Formation } }
  | { AttackUnit: { owner: number; units: number[]; target: number } }
  | { AttackBuilding: { owner: number; units: number[]; target: number } }
  | { Explore: { owner: number; units: number[]; start: boolean } }
  | { GatherAt: { owner: number; units: number[]; tile: Tile } }
  | { ConstructBuilding: { owner: number; builders: number[]; kind: string; tile: Tile; wonderId: string | null } }
  | { RepairBuilding: { owner: number; builders: number[]; target: number } }
  | { TrainUnit: { owner: number; building: number; unitKind: string } }
  | { Queue: { command: Command } }
  | { CancelTraining: { owner: number; building: number; index: number; unitKind: string } }
  | { Demolish: { owner: number; building: number; start: boolean } }
  | { Disband: { owner: number; units: number[] } }
  | { Reactivate: { owner: number; building: number } }
  | { SetRallyPoint: { owner: number; building: number; target: Tile | null } }
  | { SetAutoRally: { owner: number; building: number; kind: string | null } }
  | { ResearchTech: { owner: number; building: number; techId: string } }
  | { CancelResearch: { owner: number; building: number; id: string } }
  | { AdvanceAge: { owner: number; building: number } }
  | { AssignCommand: { owner: number; units: number[] } }
  | { Trade: { owner: number; units: number[]; target: number | null } }
  | { SetFormation: { owner: number; units: number[]; formation: Formation } };
