// Os sons das tropas: ao selecionar, ao receber ordens e em combate.
// Cada gravação é `troops/<grupo>-<ação>-<número>.opus`; origem e licença em CREDITS.md.

import { media } from "./media";
import type { Game } from "./game";
import type { CombatEvent, Unit } from "./types";

type Action = "select" | "order" | "attack";

const FILES = import.meta.glob<string>("./troops/*.opus", { eager: true, query: "?url", import: "default" });

const LEADERS = new Set(["general", "emperor"]);
/** Segundos para um som sair quando outro o substitui ou o jogo fica mudo. */
const FADE = 0.08;
/** Golpes que soam ao mesmo tempo, e segundos entre dois do mesmo grupo. */
const MAX_HITS = 6;
const HIT_GAP = 0.16;
/** Volume de um combate à vista das tropas, mas longe da câmera. */
const FAR = 0.15;

type Kind = Pick<Unit, "kind" | "class">;

/** Grupos de sons que servem à unidade, do mais específico ao mais geral. */
export function voicesOf({ kind, class: unitClass }: Kind): string[] {
  const group = unitClass.toLowerCase();
  if (LEADERS.has(kind)) return ["leader", group];
  if (kind.includes("elephant")) return [`elephant-${group}`, "elephant", group];
  // As duas carruagens soam iguais, e o Mercador responde como um cidadão.
  if (unitClass === "Trade") return [group, "supply"];
  if (unitClass === "Merchant") return [group, "citizen"];
  // O cidadão que luta soa como a infantaria.
  return group === "citizen" ? [group, "infantry"] : [group];
}

/** Quem fala pela seleção: o General ou o Imperador, se houver, ou então o tipo mais numeroso. */
export function spokesman<T extends Kind>(units: T[]): T | undefined {
  const count = new Map<string, number>();
  for (const u of units) count.set(u.class, (count.get(u.class) ?? 0) + 1);
  return units.find((u) => LEADERS.has(u.kind)) ??
    units.reduce<T | undefined>((best, u) => (best && count.get(best.class)! >= count.get(u.class)! ? best : u), undefined);
}

/** O evento de combate não diz quem atacou: é a unidade que está de onde o golpe partiu, ou uma torre. */
export function attacker(event: Pick<CombatEvent, "from" | "ranged" | "siege">, units: (Kind & Pick<Unit, "x" | "y">)[]): Kind {
  let best: Kind | undefined;
  let nearest = 0.75;
  for (const u of units) {
    const distance = Math.hypot(u.x - event.from[0], u.y - event.from[1]);
    if (distance >= nearest) continue;
    nearest = distance;
    best = u;
  }
  return best ?? { kind: "", class: event.siege ? "Siege" : event.ranged ? "Archer" : "Infantry" };
}

export function createTroops(game: Game, context: AudioContext, output: AudioNode) {
  // Vários golpes juntos passariam do volume máximo e distorceriam.
  const limiter = new DynamicsCompressorNode(context, { threshold: -9, knee: 6, ratio: 12, attack: 0.002, release: 0.12 });
  limiter.connect(output);
  const clips = new Map<string, AudioBuffer>();
  const names = Object.keys(FILES).map((path) => path.slice("./troops/".length, -".opus".length));
  const last = new Map<string, string>();
  const hitAt = new Map<string, number>();
  const hits = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
  let voice: { key: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;

  // São curtas e poucas: ficam prontas desde o começo, para o golpe soar na hora.
  for (const name of names) {
    void (async () => {
      const response = await fetch(media(FILES[`./troops/${name}.opus`]).url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      clips.set(name, await context.decodeAudioData(await response.arrayBuffer()));
    })().catch((error) => {
      if (context.state !== "closed") console.warn(`som indisponível: ${name}`, error);
    });
  }

  /** Uma das gravações da ação, sem repetir a anterior quando há outra. */
  function pick(unit: Kind, action: Action): { key: string; buffer: AudioBuffer } | null {
    for (const group of voicesOf(unit)) {
      const key = `${group}-${action}`;
      const all = names.filter((name) => name.startsWith(`${key}-`) && clips.has(name));
      if (!all.length) continue;
      const fresh = all.length > 1 ? all.filter((name) => name !== last.get(key)) : all;
      const name = fresh[Math.floor(Math.random() * fresh.length)];
      last.set(key, name);
      return { key, buffer: clips.get(name)! };
    }
    return null;
  }

  function start(buffer: AudioBuffer, volume: number, pan: number) {
    if (context.state === "suspended") void context.resume();
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: 0.95 + Math.random() * 0.1 });
    const gain = new GainNode(context, { gain: volume });
    source.connect(gain).connect(new StereoPannerNode(context, { pan })).connect(limiter);
    source.start();
    return { source, gain };
  }

  function fade({ source, gain }: { source: AudioBufferSourceNode; gain: GainNode }): void {
    const now = context.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE);
    source.stop(now + FADE);
  }

  return {
    stop(): void {
      if (voice) fade(voice);
      voice = null;
      for (const hit of hits) fade(hit);
      hits.clear();
    },
    /** A resposta das unidades. Devolve falso se não houver gravação para elas. */
    speak(units: Kind[], action: "select" | "order"): boolean {
      const unit = spokesman(units);
      const clip = unit && pick(unit, action);
      if (!clip) return false;
      // Ordens repetidas às mesmas tropas não recomeçam o som.
      if (voice?.key === clip.key) return true;
      if (voice) fade(voice);
      const current = { key: clip.key, ...start(clip.buffer, 1, 0) };
      current.source.onended = () => {
        if (voice === current) voice = null;
      };
      voice = current;
      return true;
    },
    /** O golpe, mais baixo quanto mais longe da câmera. Devolve falso se não houver gravação. */
    hit(event: CombatEvent): boolean {
      if (!game.isVisible(...event.from) && !game.isVisible(...event.to)) return true;
      const unit = attacker(event, game.snap.units);
      const group = voicesOf(unit)[0];
      const now = context.currentTime;
      if (hits.size >= MAX_HITS || now - (hitAt.get(group) ?? -1) < HIT_GAP) return true;
      const clip = pick(unit, "attack");
      if (!clip) return false;
      hitAt.set(group, now);
      const { x, z, viewHeight } = game.camera;
      const [dx, dz] = [event.from[0] - x, event.from[1] - z];
      const near = Math.max(0, 1 - Math.hypot(dx, dz) / (viewHeight * 1.5));
      const hit = start(clip.buffer, FAR + (1 - FAR) * near, Math.max(-0.7, Math.min(0.7, (dx - dz) / (viewHeight * 1.5))));
      hits.add(hit);
      hit.source.onended = () => hits.delete(hit);
      return true;
    },
  };
}
