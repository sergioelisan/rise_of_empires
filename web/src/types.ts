// Formatos que saem de crates/wasm/src/view.rs e comandos que entram em crates/sim/src/command.rs.

export type ResourceKey = "food" | "wood" | "metal" | "wealth" | "knowledge";
export type Resources = Record<ResourceKey, number>;
export type UnitClass = "Citizen" | "Infantry" | "Archer" | "Cavalry" | "Siege" | "Naval" | "Air";
export type Domain = "Land" | "Naval" | "Air";
export type Formation = "Box" | "Line" | "Wedge";
export type Difficulty = "Passive" | "Easy" | "Normal" | "Hard";
export type MapKind = "Plains" | "Rivers" | "Passes" | "Coast" | "InlandSea" | "Highlands";
export type MapSize = "Medium" | "Large" | "Huge";
export type WorkAnim = "None" | "Farming" | "Chopping" | "Mining" | "Building" | "Market" | "Working" | "Teaching" | "Learning";
export type Tile = [number, number];
export type ByteRgb = [number, number, number];

export interface UnitDef {
  id: string; name: string; class: UnitClass; minAge: number; nationOnly: string | null;
  trainedAt: string; hp: number; attack: number; armor: number; cost: Resources;
}
export interface BuildingDef {
  id: string; name: string; description: string; minAge: number; footprint: number;
  isWonder: boolean; isCityCenter: boolean; requiresBorder: boolean; requiresShore: boolean; researches: boolean;
  boosts: string | null; boostPct: number; boostCap: number; producesResource: string | null;
  maxWorkers: number; maxPerCity: number | null; cost: Resources;
}
export interface AgeDef {
  index: number; id: string; name: string; requiredTechs: number; researchTicks: number; cost: Resources;
  infantryTitle: string; archerTitle: string; cavalryTitle: string; siegeTitle: string;
}
export interface TechDef {
  id: string; name: string; building: string; branch: "Military" | "Civic" | "Commerce" | "Science"; minAge: number; cost: Resources;
  requires: string | null; researchTicks: number; borderBonus: number;
  /** Como em `TechEffect`, no Rust: `{ GatherRatePct: 20 }` ou `"RevealMap"`. */
  effect: string | Record<string, number | [string, number]>;
}
export interface NationDef {
  id: string; name: string; summary: string; primaryColorRgb: ByteRgb; accentColorRgb: ByteRgb;
}
export interface WonderDef { id: string; name: string; minAge: number; summary: string; cost: Resources }
export interface GameData {
  units: UnitDef[]; buildings: BuildingDef[]; ages: AgeDef[]; techs: TechDef[];
  nations: NationDef[]; wonders: WonderDef[]; difficulties: { id: Difficulty; label: string }[];
  maps: { id: MapKind; label: string; summary: string }[];
  mapSizes: { id: MapSize; label: string; tiles: number }[];
}

export interface Player {
  id: number; nation: string; age: number; resources: Resources; rates: Resources; commerceCap: number; caps: Resources; libraryTechs: number;
  techs: string[]; wonders: string[]; fogVersion: number; ai: string | null;
}
export interface Unit {
  id: number; owner: number; kind: string; class: UnitClass; domain: Domain;
  x: number; y: number; px: number; py: number; fx: number; fy: number;
  hp: number; maxHp: number; attack: number; armor: number; lunging: boolean; tier: number;
  order: string; idle: boolean; tasks: string[]; attrition: boolean; work: WorkAnim; carrying: boolean;
}
/** Item da fila de treino ou de pesquisa; o primeiro é o que está em andamento. */
export interface QueueItem { kind: string; left: number; total: number }
export interface Building {
  id: number; owner: number; founder: number; kind: string; wonder: string | null; tile: Tile; footprint: number;
  hp: number; maxHp: number; progress: number; required: number; complete: boolean;
  slots: number; workers: number; efficiency: number; queue: QueueItem[]; research: QueueItem[]; demolition: QueueItem | null; rally: Tile | null; city: number | null;
}
export interface City { id: number; owner: number; name: string; tile: Tile; building: number; capital: boolean; range: number }
export interface CombatEvent { tick: number; from: Tile; to: Tile; ranged: boolean; siege: boolean }
export interface Snapshot {
  tick: number; width: number; height: number; seed: number; winner: number | null;
  territoryVersion: number; players: Player[]; units: Unit[]; buildings: Building[]; cities: City[];
  combat: CombatEvent[];
}

/** Mapa ainda não jogado: um dígito de terreno por tile e o lugar das duas capitais. */
export interface MapPreview { width: number; height: number; tiles: string; capitals: [Tile, Tile] }

export interface HudInfo {
  ageCost: Resources | null; canAdvance: boolean;
  buildings: Record<string, { owned: number; limit: number | null }>;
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
  | { GatherAt: { owner: number; units: number[]; tile: Tile } }
  | { ConstructBuilding: { owner: number; builders: number[]; kind: string; tile: Tile; wonderId: string | null } }
  | { RepairBuilding: { owner: number; builders: number[]; target: number } }
  | { TrainUnit: { owner: number; building: number; unitKind: string } }
  | { Queue: { command: Command } }
  | { CancelTraining: { owner: number; building: number; index: number; unitKind: string } }
  | { Demolish: { owner: number; building: number; start: boolean } }
  | { SetRallyPoint: { owner: number; building: number; target: Tile | null } }
  | { ResearchTech: { owner: number; building: number; techId: string } }
  | { AdvanceAge: { owner: number; building: number } }
  | { SetFormation: { owner: number; units: number[]; formation: Formation } };
