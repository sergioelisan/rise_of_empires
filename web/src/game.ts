// Estado do cliente e tudo que mexe na simulação. A tela só lê `snap` e envia comandos por `issue`.

import * as platform from "./platform";
import type {
  Building, Campaign, City, Command, Difficulty, Formation, GameData, HudInfo, MapKind, MapPreview, MapSize, NationDef,
  Player, Snapshot, Tile, Unit,
} from "./types";
import { loadWasm } from "./wasm.js";

export const TICK_SECONDS = 1 / 20;
export const NET_PORT = 7878;
/** Construção onde se avança de era, como `LIBRARY` no Rust. */
export const LIBRARY = "archive";

export type Mode = "menu" | "campaign" | "lobby" | "playing" | "paused";
export type CommandMode = "default" | "move" | "attack" | "repair";
export type Sfx = "click" | "order" | "build" | "complete" | "combat" | "age" | "victory";
type Sim = Awaited<ReturnType<typeof loadWasm>>;

export const FOG = { unexplored: 0, explored: 1, visible: 2 } as const;
export const TERRAIN = { water: 0, sand: 1, grass: 2, forest: 3, hill: 4, mountain: 5 } as const;
export const NO_OWNER = 255;

export interface GameMap {
  width: number;
  height: number;
  seed: number;
  /** Alturas nos vértices, `(width + 1) x (height + 1)`. */
  heights: Float32Array;
  tiles: Uint8Array;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Centésimos de tile em ponto fixo I32F32, como o cliente original. */
const fixed = (v: number) => Math.trunc((Math.round(v * 100) * 2 ** 32) / 100);

export class Game {
  data: GameData;
  snap!: Snapshot;
  map!: GameMap;
  owners = new Uint8Array();
  fog = new Uint8Array();
  campaign: Campaign | null = null;

  mode: Mode = "menu";
  /** Muda sempre que o mundo inteiro é trocado (partida nova, save, campanha). */
  worldId = 0;
  /** Muda quando menus e campanha precisam ser redesenhados. */
  uiVersion = 0;
  localPlayer = 0;
  selectedUnits: number[] = [];
  /** Agrupamentos de 0 a 9 (`Ctrl` + número), com os ids das unidades. */
  groups: number[][] = [];
  selectedBuilding: number | null = null;
  formation: Formation = "Box";
  placing: { kind: string; wonder: string | null } | null = null;
  commandMode: CommandMode = "default";
  hoveredTile: Tile | null = null;
  showFog = true;
  muted = false;
  drawer: "wonders" | null = null;
  camera = { x: 32, z: 32, viewHeight: 24 };
  setup = { player: 0, enemy: 1, ai: "Normal" as Difficulty, seed: 42, map: "Plains" as MapKind, size: "Large" as MapSize };
  hasSave = false;
  joinAddress = `127.0.0.1:${NET_PORT}`;
  net: { active: boolean; status: string; host: boolean; turn: number; desync: boolean } | null = null;
  toast = { text: "", seconds: 0 };
  /** Fração do tick atual já decorrida, para interpolar posições. */
  alpha = 0;

  /** Preenchido pelo módulo de áudio. */
  playSound: (sfx: Sfx) => void = () => {};

  private queue: Command[] = [];
  private pendingTime = 0;
  private units = new Map<number, Unit>();
  private buildings = new Map<number, Building>();
  private territoryVersion = -1;
  private fogKey = "";

  private constructor(private sim: Sim) {
    this.data = sim.call("data");
  }

  static async create(wasm: BufferSource): Promise<Game> {
    const game = new Game(await loadWasm(wasm));
    const { env } = platform;
    const nation = (id: string | undefined, fallback: number) => {
      const index = game.data.nations.findIndex((n) => n.id === id?.toLowerCase());
      return index < 0 ? fallback : index;
    };
    const setup = game.setup;
    setup.player = nation(env.ROE_NATION, nation("roma", 0));
    setup.enemy = nation(env.ROE_ENEMY, nation("grecia", 1));
    if (setup.enemy === setup.player) setup.enemy = (setup.enemy + 1) % game.data.nations.length;
    const difficulties: Record<string, Difficulty> = {
      passiva: "Passive", passive: "Passive", facil: "Easy", easy: "Easy", dificil: "Hard", hard: "Hard",
    };
    setup.ai = difficulties[env.ROE_AI ?? ""] ?? "Normal";
    const seed = Number(env.ROE_SEED);
    if (env.ROE_SEED && Number.isSafeInteger(seed) && seed >= 0) setup.seed = seed;
    const option = <T extends { id: string }>(list: T[], id: string | undefined) =>
      list.find((item) => item.id.toLowerCase() === id?.toLowerCase());
    setup.map = option(game.data.maps, env.ROE_MAP)?.id ?? setup.map;
    setup.size = option(game.data.mapSizes, env.ROE_SIZE)?.id ?? setup.size;
    if (env.ROE_JOIN) game.joinAddress = env.ROE_JOIN;
    game.showFog = !env.ROE_NO_FOG && !env.ROE_DEMO_P10;
    game.muted = Boolean(env.ROE_SCREENSHOT);

    game.newMatch(Boolean(env.ROE_DEMO_P10));
    game.hasSave = (await platform.saves.read("quicksave")) !== null;
    if (env.ROE_CAMPAIGN) await game.openCampaign();
    else if (!env.ROE_MENU && (env.ROE_QUICKSTART || env.ROE_NATION || env.ROE_DEMO_P10)) game.mode = "playing";
    return game;
  }

  /** Continua a partida depois de uma troca de código TypeScript, agora com os métodos novos. */
  static resume(old: Game): Game {
    const game = Object.assign(new Game(old.sim), old);
    if (game.net) game.listenNet();
    game.uiVersion++;
    return game;
  }

  /** Troca as regras em execução preservando a partida (hot reload do Rust e dos arquivos RON). */
  async replaceSim(wasm: BufferSource): Promise<void> {
    const next = await loadWasm(wasm);
    const wasOnline = this.net !== null;
    this.closeNet();
    const ron = this.sim.call("save");
    const campaign = this.campaign && this.sim.call("campaignSave");
    this.sim = next;
    this.data = next.call("data");
    try {
      next.call("load", { ron });
      if (campaign) next.call("campaignLoad", { ron: campaign });
    } catch (error) {
      this.refreshCampaign();
      this.newMatch();
      this.showToast(`Regras incompatíveis com a partida, começando outra: ${message(error)}`);
      return;
    }
    this.refreshCampaign();
    this.territoryVersion = -1;
    this.fogKey = "";
    this.refresh();
    this.showToast(wasOnline ? "Regras recarregadas; multiplayer encerrado" : "Regras recarregadas");
  }

  // --- Leitura ---

  unit(id: number): Unit | undefined {
    return this.units.get(id);
  }
  building(id: number): Building | undefined {
    return this.buildings.get(id);
  }
  player(id: number): Player | undefined {
    return this.snap.players.find((p) => p.id === id);
  }
  get me(): Player {
    return this.player(this.localPlayer)!;
  }
  nation(id: string): NationDef | undefined {
    return this.data.nations.find((n) => n.id === id);
  }
  playerNation(id: number): NationDef | undefined {
    return this.nation(this.player(id)?.nation ?? "");
  }

  buildingAt([tx, ty]: Tile): Building | undefined {
    return this.snap.buildings.find(
      ({ tile: [x, y], footprint: f }) => tx >= x && tx < x + f && ty >= y && ty < y + f,
    );
  }

  tileAt(x: number, y: number): Tile {
    return [
      clamp(Math.floor(x), 0, this.map.width - 1),
      clamp(Math.floor(y), 0, this.map.height - 1),
    ];
  }

  fogAt([tx, ty]: Tile): number {
    return this.showFog ? this.fog[ty * this.map.width + tx] : FOG.visible;
  }

  isVisible(x: number, y: number): boolean {
    return this.fogAt(this.tileAt(x, y)) === FOG.visible;
  }

  /** Altura visual do terreno por interpolação bilinear. */
  heightAt(x: number, z: number): number {
    const { width, height, heights } = this.map;
    const cx = clamp(x, 0, width);
    const cz = clamp(z, 0, height);
    const tx = Math.min(Math.floor(cx), width - 1);
    const tz = Math.min(Math.floor(cz), height - 1);
    const fx = cx - tx;
    const fz = cz - tz;
    const i = tz * (width + 1) + tx;
    const j = i + width + 1;
    const top = heights[i] + (heights[i + 1] - heights[i]) * fx;
    const bottom = heights[j] + (heights[j + 1] - heights[j]) * fx;
    return top + (bottom - top) * fz;
  }

  canPlace(kind: string, tile: Tile, wonder: string | null): boolean {
    return this.sim.call("canPlace", { player: this.localPlayer, kind, tile, wonder });
  }
  /** Rendimento, em %, dos trabalhadores de uma construção nossa centrada em `center`. */
  efficiency(kind: string, center: Tile): number {
    return this.sim.call("efficiency", { player: this.localPlayer, kind, center });
  }

  workerSlots(kind: string, tile: Tile, footprint: number): number {
    return this.sim.call("workerSlots", { kind, tile, footprint });
  }
  mapPreview(): MapPreview {
    const { seed, map, size } = this.setup;
    return this.sim.call("mapPreview", { seed, map, size });
  }
  hudInfo(): HudInfo {
    return this.sim.call("hud", { player: this.localPlayer, building: this.selectedBuilding });
  }
  checksum(): string {
    return this.sim.call("checksum");
  }

  // --- Interface ---

  setMode(mode: Mode): void {
    this.mode = mode;
    this.uiVersion++;
  }

  showToast(text: string): void {
    this.toast = { text, seconds: 3.5 };
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.playSound("click");
    this.showToast(this.muted ? "Som: mudo" : "Som: ativado");
  }

  focusCity(mine: boolean): void {
    const city = this.snap.cities.find((c) => (c.owner === this.localPlayer) === mine);
    if (!city) return;
    this.camera.x = city.tile[0] + 0.5;
    this.camera.z = city.tile[1] + 0.5;
  }

  /** A construção de pesquisa selecionada (Biblioteca, Moinho, Serraria, Fundição), se estiver pronta. */
  get researchBuilding(): Building | null {
    const b = this.selectedBuilding === null ? undefined : this.building(this.selectedBuilding);
    return b?.complete && this.data.buildings.some((d) => d.id === b.kind && d.researches) ? b : null;
  }

  /** Seleciona a próxima Biblioteca do jogador e leva a câmera até ela. */
  openLibrary(): void {
    const own = this.snap.buildings.filter((b) => b.owner === this.localPlayer && b.kind === LIBRARY);
    const ready = own.filter((b) => b.complete);
    if (!ready.length) {
      this.showToast(own.length ? "A Biblioteca ainda está em obras." : "Construa uma Biblioteca para pesquisar e avançar de era.");
      return;
    }
    const b = ready[(ready.findIndex((x) => x.id === this.selectedBuilding) + 1) % ready.length];
    this.selectedUnits = [];
    this.selectedBuilding = b.id;
    this.placing = null;
    this.commandMode = "default";
    this.drawer = null;
    this.camera.x = b.tile[0] + b.footprint / 2;
    this.camera.z = b.tile[1] + b.footprint / 2;
  }

  setFormation(formation: Formation): void {
    this.formation = formation;
    if (this.selectedUnits.length) {
      this.issue({ SetFormation: { owner: this.localPlayer, units: [...this.selectedUnits], formation } });
    }
  }

  // --- Comandos e tempo ---

  /** Dá a ordem agora ou, com `queued`, no fim da fila de tarefas dos cidadãos. */
  order(command: Command, queued: boolean): void {
    this.issue(queued ? { Queue: { command } } : command);
  }

  /** `Shift` enfileira quando só há cidadãos selecionados. */
  canQueue(): boolean {
    return this.selectedUnits.length > 0 && this.selectedUnits.every((id) => this.unit(id)?.class === "Citizen");
  }

  issue(command: Command): void {
    if (this.mode === "playing") this.queue.push(command);
  }

  /** Forma o agrupamento `n` com a seleção atual, no lugar do anterior. */
  saveGroup(n: number): void {
    if (!this.selectedUnits.length) return this.showToast("Selecione unidades para formar um agrupamento.");
    this.groups[n] = [...this.selectedUnits];
    this.playSound("click");
    this.showToast(`Agrupamento ${n}: ${this.groups[n].length} ${this.groups[n].length === 1 ? "unidade" : "unidades"}`);
  }

  /** Unidades vivas do agrupamento `n`. */
  groupUnits(n: number): number[] {
    return (this.groups[n] ?? []).filter((id) => this.unit(id)?.owner === this.localPlayer);
  }

  selectGroup(n: number): void {
    const alive = this.groupUnits(n);
    if (!alive.length) return this.showToast(`O agrupamento ${n} está vazio.`);
    this.groups[n] = alive;
    this.selectedUnits = [...alive];
    this.selectedBuilding = null;
    this.placing = null;
    this.commandMode = "default";
    this.playSound("click");
  }

  /** Começa a demolir a construção selecionada. */
  demolishSelected(): void {
    const b = this.selectedBuilding === null ? undefined : this.building(this.selectedBuilding);
    if (!b) return this.showToast("Selecione uma construção para demolir.");
    if (b.demolition) return;
    if (b.city !== null && this.snap.cities.filter((c) => c.owner === this.localPlayer).length < 2) {
      return this.showToast("Seu último Centro Urbano não pode ser demolido.");
    }
    this.issue({ Demolish: { owner: this.localPlayer, building: b.id, start: true } });
    this.playSound("order");
  }

  /** A construção selecionada, se ela treinar unidades. */
  get trainingBuilding(): Building | null {
    const b = this.selectedBuilding === null ? undefined : this.building(this.selectedBuilding);
    return b && this.data.units.some((d) => d.trainedAt === b.kind) ? b : null;
  }

  /** Ponto de encontro das unidades treinadas; clicar na própria construção o remove. */
  setRally(x: number, z: number): void {
    const b = this.trainingBuilding;
    if (!b) return;
    const clear = this.buildingAt(this.tileAt(x, z))?.id === b.id;
    this.issue({
      SetRallyPoint: { owner: this.localPlayer, building: b.id, target: clear ? null : [fixed(x), fixed(z)] },
    });
  }

  moveSelected(x: number, z: number, queued = false): void {
    this.order({
      MoveUnits: {
        owner: this.localPlayer,
        units: [...this.selectedUnits],
        target: [fixed(x), fixed(z)],
        formation: this.formation,
      },
    }, queued);
  }

  advance(dt: number): void {
    this.toast.seconds = Math.max(0, this.toast.seconds - dt);
    if (this.mode !== "playing") {
      this.queue.length = 0;
      return;
    }
    this.pendingTime = Math.min(this.pendingTime + dt, 0.25);
    let stepped = false;
    while (this.pendingTime >= TICK_SECONDS) {
      if (!this.tick()) {
        this.pendingTime = Math.min(this.pendingTime, TICK_SECONDS);
        break;
      }
      this.pendingTime -= TICK_SECONDS;
      stepped = true;
    }
    if (stepped) this.refresh();
    this.alpha = Math.min(1, this.pendingTime / TICK_SECONDS);
  }

  private tick(): boolean {
    const commands = this.queue;
    this.queue = [];
    if (!this.net?.active) {
      this.sim.call("step", { commands, ticks: 1 });
      return true;
    }
    try {
      const result = this.sim.call("netTick", { commands });
      platform.net?.send(result.send);
      this.queue = result.requeue;
      this.net.turn = result.turn;
      if (result.desync && !this.net.desync) this.showToast("Alerta: as partidas dessincronizaram!");
      this.net.desync = result.desync;
      return result.stepped;
    } catch (error) {
      this.dropNet(`Erro no multiplayer: ${message(error)}`);
      return false;
    }
  }

  /** Relê o estado da simulação depois de avançar ou trocar o mundo. */
  private refresh(): void {
    this.snap = this.sim.call("snapshot");
    this.units = new Map(this.snap.units.map((u) => [u.id, u]));
    this.buildings = new Map(this.snap.buildings.map((b) => [b.id, b]));
    if (this.snap.territoryVersion !== this.territoryVersion) {
      this.territoryVersion = this.snap.territoryVersion;
      this.owners = this.sim.grid(2);
    }
    const fogKey = `${this.localPlayer}:${this.me.fogVersion}`;
    if (fogKey !== this.fogKey) {
      this.fogKey = fogKey;
      this.fog = this.sim.grid(3, this.localPlayer);
    }
    this.selectedUnits = this.selectedUnits.filter((id) => this.unit(id)?.owner === this.localPlayer);
    const selected = this.selectedBuilding;
    if (selected !== null && this.building(selected)?.owner !== this.localPlayer) this.selectedBuilding = null;
  }

  /** Cidade cujo centro urbano está selecionado. */
  get selectedCity(): City | undefined {
    return this.selectedBuilding === null ? undefined
      : this.snap.cities.find((c) => c.building === this.selectedBuilding);
  }

  /** Versão da camada de fronteiras, névoa e alcance da cidade selecionada. */
  get overlayKey(): string {
    const city = this.selectedCity;
    return `${this.worldId}:${this.territoryVersion}:${this.fogKey}:${this.showFog}:${city?.id}:${city?.range}`;
  }

  private worldReplaced(): void {
    this.worldId++;
    this.queue = [];
    this.pendingTime = 0;
    this.selectedUnits = [];
    this.groups = [];
    this.selectedBuilding = null;
    this.placing = null;
    this.commandMode = "default";
    this.drawer = null;
    this.territoryVersion = -1;
    this.fogKey = "";
    this.refresh();
    const { width, height, seed } = this.snap;
    this.map = {
      width, height, seed,
      heights: new Float32Array(this.sim.grid(0).buffer as ArrayBuffer),
      tiles: this.sim.grid(1),
    };
    this.focusCity(true);
  }

  // --- Partidas e saves ---

  /** `demo` monta uma enseada com navios e uma aeronave, para conferir os modelos. */
  private newMatch(demo = false): void {
    const { player, enemy, ai, seed, map, size } = this.setup;
    this.closeNet();
    const nations = [this.data.nations[player].id, this.data.nations[enemy].id];
    this.sim.call("newMatch", { seed, map, size, nations, ai, demo });
    this.worldReplaced();
  }

  startMatch(): void {
    this.sim.call("campaignAbandon");
    this.refreshCampaign();
    this.newMatch();
    this.setMode("playing");
    const { player, enemy, ai } = this.setup;
    const label = this.data.difficulties.find((d) => d.id === ai)?.label;
    this.showToast(`${this.data.nations[player].name} vs ${this.data.nations[enemy].name} (IA ${label})`);
  }

  async save(): Promise<void> {
    try {
      const tick = this.snap.tick;
      await platform.saves.write("quicksave", this.sim.call("save"));
      this.hasSave = true;
      this.uiVersion++;
      this.playSound("complete");
      this.showToast(`Partida salva (tick ${tick})`);
    } catch (error) {
      this.showToast(`Erro ao salvar: ${message(error)}`);
    }
  }

  async load(): Promise<void> {
    try {
      const ron = await platform.saves.read("quicksave");
      if (ron === null) return this.showToast("Nenhum save encontrado");
      this.sim.call("load", { ron });
      this.closeNet();
      this.sim.call("campaignAbandon");
      this.refreshCampaign();
      this.worldReplaced();
      this.setMode("playing");
      this.playSound("age");
      this.showToast(`Save carregado (tick ${this.snap.tick})`);
    } catch (error) {
      this.showToast(`Erro ao carregar save: ${message(error)}`);
    }
  }

  returnToMenu(): void {
    this.closeNet();
    this.sim.call("campaignAbandon");
    this.refreshCampaign();
    this.setMode("menu");
  }

  // --- Campanha ---

  private refreshCampaign(): void {
    this.campaign = this.sim.call("campaignView");
    this.uiVersion++;
  }

  async openCampaign(): Promise<void> {
    this.closeNet();
    if (!this.campaign) {
      const ron = await platform.saves.read("campaign");
      try {
        if (ron === null) throw new Error("sem campanha salva");
        this.sim.call("campaignLoad", { ron });
      } catch (error) {
        if (ron !== null) this.showToast(`Campanha salva ilegível, começando outra: ${message(error)}`);
        this.sim.call("campaignNew", { nation: this.data.nations[this.setup.player].id });
      }
    }
    this.refreshCampaign();
    this.setMode("campaign");
  }

  async saveCampaign(quiet = false): Promise<void> {
    try {
      await platform.saves.write("campaign", this.sim.call("campaignSave"));
      if (quiet) return;
      this.playSound("complete");
      this.showToast("Campanha salva");
    } catch (error) {
      this.showToast(`Erro ao salvar campanha: ${message(error)}`);
    }
  }

  restartCampaign(): void {
    this.sim.call("campaignNew", { nation: this.campaign?.nation ?? "roma" });
    this.refreshCampaign();
    this.showToast("Nova campanha iniciada");
  }

  invade(province: number): void {
    this.closeNet();
    this.sim.call("campaignInvade", { province });
    this.refreshCampaign();
    this.worldReplaced();
    this.setMode("playing");
    this.playSound("age");
    this.showToast(`Invasão de ${this.campaign!.provinces[province].name}! Bônus do império aplicados.`);
  }

  finishBattle(): void {
    const result = this.sim.call("campaignFinish");
    this.refreshCampaign();
    if (result?.won) {
      this.playSound("victory");
      this.showToast(`Província ${result.province} conquistada!`);
      void this.saveCampaign(true);
    } else {
      this.showToast("Recuada estratégica: reorganize o império e tente de novo.");
    }
    this.setMode("campaign");
  }

  // --- Multiplayer (as linhas TCP passam pelo Electron) ---

  async hostMatch(): Promise<void> {
    const { player, enemy, seed, map, size } = this.setup;
    const address = platform.env.ROE_BIND ?? `0.0.0.0:${NET_PORT}`;
    this.sim.call("netHost", {
      handshake: {
        mapSeed: seed,
        mapKind: map,
        mapSize: size,
        hostNation: this.data.nations[player].id,
        clientNation: this.data.nations[enemy].id,
      },
    });
    await this.openLobby(true, `Abrindo ${address}...`, () => platform.net!.host(address));
  }

  async joinMatch(): Promise<void> {
    this.sim.call("netJoin");
    const address = this.joinAddress;
    await this.openLobby(false, `Conectando a ${address}...`, () => platform.net!.connect(address));
  }

  private async openLobby(host: boolean, status: string, open: () => Promise<void>): Promise<void> {
    const session = { active: false, status, host, turn: 0, desync: false };
    this.net = session;
    this.listenNet();
    this.setMode("lobby");
    try {
      await open();
    } catch (error) {
      if (this.net === session) this.dropNet(`Falha na conexão: ${message(error)}`);
    }
  }

  listenNet(): void {
    platform.net?.listen((event) => this.onNet(event));
  }

  private onNet(event: platform.NetEvent): void {
    if (!this.net) return;
    try {
      if (event.type === "listening") this.net.status = `Hospedando em ${event.address}. Aguardando oponente...`;
      else if (event.type === "closed") return this.dropNet(`Multiplayer encerrado: ${event.reason}`);
      else if (event.type === "connected") {
        this.net.status = "Conectado. Preparando a partida...";
        if (this.net.host) this.startNetMatch();
      } else {
        const ready = this.sim.call("netReceive", { line: event.line });
        if (ready && !this.net.active) this.startNetMatch();
      }
      this.uiVersion++;
    } catch (error) {
      this.dropNet(`Erro no multiplayer: ${message(error)}`);
    }
  }

  private startNetMatch(): void {
    const start = this.sim.call("netStart");
    platform.net!.send(start.send);
    this.net!.active = true;
    this.localPlayer = start.player;
    this.sim.call("campaignAbandon");
    this.refreshCampaign();
    this.worldReplaced();
    this.setMode("playing");
    this.playSound("age");
    const [a, b] = start.nations.map((id: string) => this.nation(id)?.name);
    this.showToast(`Multiplayer iniciado: ${a} vs ${b}`);
  }

  private dropNet(reason: string): void {
    this.closeNet();
    if (this.mode === "lobby") this.setMode("menu");
    this.showToast(reason);
  }

  cancelLobby(): void {
    this.closeNet();
    this.setMode("menu");
  }

  private closeNet(): void {
    const wasLocal = this.localPlayer;
    if (this.net) {
      platform.net?.close();
      platform.net?.listen(null);
      this.sim.call("netClose");
      this.net = null;
    }
    this.localPlayer = 0;
    if (wasLocal !== 0 && this.snap) this.refresh();
  }
}

/** Texto de um erro, sem o prefixo que o Electron acrescenta aos erros vindos do processo principal. */
export const message = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).replace(/^Error invoking remote method '[^']*': (Error: )?/, "");
