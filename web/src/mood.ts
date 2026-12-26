// O clima da partida, que escolhe a música. Só usa o que o jogador vê: a névoa vale mesmo desligada na tela.

import type { Snapshot } from "./types";

export type Mood = "peace" | "battle" | "winning" | "losing";

export interface Sight {
  snap: Snapshot;
  me: number;
  /** Se o jogador enxerga o ponto agora. */
  visible(x: number, y: number): boolean;
  /** Ataque de um tipo de construção; 0 nas que não atiram. */
  buildingAttack(kind: string): number;
}

const TICKS_PER_SECOND = 20;
/** Uma luta mais curta que isto, ou com menos tropas, é escaramuça e não muda a música. */
const SUSTAINED = 2.5;
const MIN_TROOPS = 3;
/** Pausa que recomeça a contagem de `SUSTAINED`. */
const LULL = 5;
/** Quanto o clima de batalha dura depois do último golpe; a derrota pesa por mais tempo. */
const AFTERMATH = { battle: 15, winning: 15, losing: 25 };
/** Tempo mínimo entre duas trocas durante a batalha. */
const DWELL = 15;
/** Tropas a até esta distância de um golpe recente fazem parte da batalha. */
const RADIUS = 14;
const FRONT_SECONDS = 6;
const LOSSES_SECONDS = 30;
/** Vantagem para entrar em `winning` ou `losing` (cerca de 1,4 para 1) e para continuar lá. */
const ENTER = 0.35;
const STAY = 0.15;
const SMOOTHING = 3;
const CITY_POWER = 150;

/** Uma tropa com o dobro da vida e do ataque vale por duas. */
const strength = (hp: number, attack: number) => Math.sqrt(Math.max(0, hp) * Math.max(0, attack));
const clamp = (v: number, limit: number) => Math.min(limit, Math.max(-limit, v));

export function createMood() {
  let mood: Mood = "peace";
  let tick = -1;
  let hitTick = -1;
  let started = 0;
  let lastHit = -Infinity;
  let changed = -Infinity;
  let score = 0;
  let front: { at: number; x: number; y: number }[] = [];
  let losses: { at: number; mine: boolean; power: number }[] = [];
  /** Tropas que o jogador via no último instante, para saber quem morreu diante dele. */
  let troops = new Map<number, { owner: number; mine: boolean; power: number; x: number; y: number }>();
  let cities = new Map<number, number>();
  /** Impérios com quem o jogador trocou golpes, e quando: uma luta só entre os outros não é batalha dele. */
  const foes = new Map<number, number>();

  const near = (x: number, y: number) => front.some((p) => Math.hypot(p.x - x, p.y - y) <= RADIUS);

  /** Positivo com vantagem do jogador: forças presentes na batalha mais as baixas recentes dos dois lados. */
  function advantage({ snap, me, visible, buildingAttack }: Sight): number {
    let mine = 0;
    let theirs = 0;
    /** Atacado por quem não vê, o jogador não está em vantagem. */
    let faced = false;
    const add = (owner: number, power: number) => {
      if (owner === me) mine += power;
      else theirs += power;
    };
    for (const u of snap.units) {
      if (!near(u.x, u.y) || (u.owner !== me && !(foes.has(u.owner) && visible(u.x, u.y)))) continue;
      faced ||= u.owner !== me;
      if (u.class === "Citizen" || u.class === "Merchant") continue;
      add(u.owner, strength(u.hp, u.attack));
    }
    for (const b of snap.buildings) {
      const attack = buildingAttack(b.kind);
      const [x, y] = [b.tile[0] + b.footprint / 2, b.tile[1] + b.footprint / 2];
      if (!near(x, y) || (b.owner !== me && !(foes.has(b.owner) && visible(x, y)))) continue;
      faced ||= b.owner !== me;
      if (attack && b.complete && !b.disabled) add(b.owner, strength(b.hp, attack));
    }
    let lost = 0;
    let killed = 0;
    for (const l of losses) {
      if (l.mine) lost += l.power;
      else killed += l.power;
    }
    const presence = faced ? clamp(Math.log((mine + 20) / (theirs + 20)), 1.2) : 0;
    return presence + (killed - lost) / (killed + lost + 100);
  }

  /** Anota as mortes e cidades tomadas desde o último instante. */
  function countLosses({ snap, me, visible }: Sight, now: number): void {
    const alive = new Set(snap.units.map((u) => u.id));
    for (const [id, t] of troops) {
      if (!alive.has(id) && near(t.x, t.y) && (t.mine || foes.has(t.owner))) losses.push({ at: now, mine: t.mine, power: t.power });
    }
    troops = new Map();
    for (const u of snap.units) {
      if (u.class === "Citizen" || u.class === "Merchant" || (u.owner !== me && !visible(u.x, u.y))) continue;
      troops.set(u.id, { owner: u.owner, mine: u.owner === me, power: strength(u.maxHp, u.attack), x: u.x, y: u.y });
    }
    for (const c of snap.cities) {
      const before = cities.get(c.id);
      if (before === undefined || before === c.owner || (before !== me && c.owner !== me)) continue;
      losses.push({ at: now, mine: before === me, power: CITY_POWER });
    }
    cities = new Map(snap.cities.map((c) => [c.id, c.owner]));
  }

  /** Registra os golpes novos à vista e diz se houve algum que conta como batalha. */
  function newHits({ snap, me, visible }: Sight, now: number): boolean {
    const hits = snap.combat.filter((e) => e.tick > hitTick && (e.owner === me || e.victim === me) &&
      (visible(...e.from) || visible(...e.to)));
    hitTick = Math.max(hitTick, ...snap.combat.map((e) => e.tick));
    if (!hits.length) return false;
    for (const { owner, victim, to: [x, y] } of hits) {
      foes.set(owner === me ? victim ?? owner : owner, now);
      const point = front.find((p) => Math.hypot(p.x - x, p.y - y) < 3);
      if (point) point.at = now;
      else front.push({ at: now, x, y });
    }
    if (mood !== "peace") return true;
    const besieged = hits.some(({ to: [x, y] }) => snap.buildings.some(({ owner, tile, footprint: f }) =>
      owner === me && x >= tile[0] && x <= tile[0] + f && y >= tile[1] && y <= tile[1] + f));
    return besieged || snap.units.filter((u) =>
      u.class !== "Citizen" && u.class !== "Merchant" && near(u.x, u.y) && (u.owner === me || (foes.has(u.owner) && visible(u.x, u.y)))).length >= MIN_TROOPS;
  }

  function judge(): Mood {
    if (score > (mood === "winning" ? STAY : ENTER)) return "winning";
    if (score < -(mood === "losing" ? STAY : ENTER)) return "losing";
    return "battle";
  }

  function set(next: Mood, now: number): void {
    if (next === mood) return;
    mood = next;
    changed = now;
  }

  return {
    /** O tempo é o da simulação: pausar o jogo também pausa a contagem. */
    update(sight: Sight): Mood {
      const { snap, me } = sight;
      if (snap.tick === tick) return mood;
      const now = snap.tick / TICKS_PER_SECOND;
      const elapsed = tick < 0 ? 0 : (snap.tick - tick) / TICKS_PER_SECOND;
      tick = snap.tick;
      if (snap.winner !== null) {
        set(snap.winner === me ? "winning" : "losing", now);
        return mood;
      }
      if (snap.players.find((p) => p.id === me)?.defeatedBy != null) {
        set("losing", now);
        return mood;
      }
      front = front.filter((p) => now - p.at < FRONT_SECONDS);
      losses = losses.filter((l) => now - l.at < LOSSES_SECONDS);
      for (const [id, at] of foes) if (now - at >= LOSSES_SECONDS) foes.delete(id);
      const fighting = newHits(sight, now);
      countLosses(sight, now);
      if (fighting) {
        if (now - lastHit > LULL && mood === "peace") started = now;
        lastHit = now;
      }
      if (now - lastHit > LULL) {
        if (mood !== "peace" && now - lastHit > AFTERMATH[mood]) set("peace", now);
        return mood;
      }
      const raw = advantage(sight);
      if (mood === "peace") {
        score = raw;
        if (lastHit - started >= SUSTAINED) set(judge(), now);
        return mood;
      }
      // Sem golpes novos, quem saiu de vista não muda o rumo da batalha.
      if (now - lastHit < 1) score += (raw - score) * (1 - Math.exp(-elapsed / SMOOTHING));
      if (now - changed >= DWELL) set(judge(), now);
      return mood;
    },
  };
}
