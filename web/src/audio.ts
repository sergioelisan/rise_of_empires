// Efeitos sonoros sintetizados em código e os eventos da partida que os disparam.

import { createAmbience } from "./ambience";
import { createTroops } from "./troops";
import type { Game, Sfx, VolumeChannel } from "./game";

const RATE = 22050;
const TAU = Math.PI * 2;
const sine = (frequency: number, t: number) => Math.sin(TAU * frequency * t);

interface Voice { seconds: number; volume: number; wave(t: number): number }

function fanfare(seconds: number, notes: number[]): Voice {
  const step = seconds / notes.length;
  return {
    seconds,
    volume: 10_500,
    wave(t) {
      const index = Math.min(notes.length - 1, Math.floor(t / step));
      const local = t - index * step;
      const f = notes[index];
      const brass = sine(f, t) * 0.65 + sine(f * 2, t) * 0.25 + sine(f * 3, t) * 0.1;
      return brass * Math.min(1, local * 45) * Math.exp(-local * 3.8);
    },
  };
}

const VOICES: Record<Sfx, Voice> = {
  click: {
    seconds: 0.045, volume: 9_000,
    wave: (t) => (sine(720, t) * 0.6 + sine(1440, t) * 0.25) * Math.exp(-t * 75),
  },
  order: {
    seconds: 0.14, volume: 9_500,
    wave(t) {
      const f = t < 0.06 ? 392 : 523.25;
      return (sine(f, t) * 0.7 + sine(f * 2, t) * 0.2) * Math.min(1, t * 40) * Math.exp(-t * 14);
    },
  },
  build: {
    seconds: 0.13, volume: 11_000,
    wave: (t) => (sine(180, t) * 0.75 + sine(360, t) * 0.25) * Math.exp(-t * 28),
  },
  complete: {
    seconds: 0.28, volume: 9_000,
    wave(t) {
      const f = t < 0.12 ? 523.25 : 659.25;
      return (sine(f, t) * 0.75 + sine(f * 1.5, t) * 0.2) * Math.min(1, t * 50) * Math.exp(-t * 7.5);
    },
  },
  combat: {
    seconds: 0.11, volume: 8_000,
    wave: (t) => (sine(980, t) * 0.45 + (Math.random() * 2 - 1) * 0.45) * Math.exp(-t * 32),
  },
  age: fanfare(0.55, [329.63, 392, 493.88, 659.25]),
  victory: fanfare(0.85, [392, 493.88, 587.33, 783.99]),
};

type Channel = Exclude<VolumeChannel, "music">;

/** O que não é das unidades, como cliques e avisos do império, segue o volume das construções. */
const UNIT_SFX: ReadonlySet<Sfx> = new Set<Sfx>(["order", "combat"]);

export function createAudio(game: Game) {
  const context = new AudioContext();
  // No iPhone, só o fim de um toque libera o som, e uma ligação ou a troca de aplicativo o interrompe de novo.
  const abort = new AbortController();
  const wake = () => {
    if (context.state !== "running" && context.state !== "closed" && !document.hidden) void context.resume().catch(() => {});
  };
  for (const type of ["touchend", "click"]) addEventListener(type, wake, { signal: abort.signal, capture: true });
  document.addEventListener("visibilitychange", wake, { signal: abort.signal });
  /** Saída de cada controle de volume das Opções: em 100%, os sons tocam como foram gravados. */
  const channel = (name: Channel) => {
    const gain = new GainNode(context, { gain: game.volumes[name] / 100 });
    gain.connect(context.destination);
    return gain;
  };
  const channels: Record<Channel, GainNode> = { buildings: channel("buildings"), units: channel("units") };
  const buffers = new Map<Sfx, AudioBuffer>();
  const lastPlayed = new Map<Sfx, number>();

  const troops = createTroops(game, context, channels.units);
  const selected = () => game.selectedUnits.flatMap((id) => game.unit(id) ?? []);

  function play(sfx: Sfx): void {
    if (game.muted) return;
    // Sem tropas na seleção, como no ponto de encontro de um Quartel, vale o som sintetizado.
    if (sfx === "order" && troops.speak(selected(), "order")) return;
    const now = performance.now() / 1000;
    const gap = sfx === "combat" ? 0.35 : sfx === "click" ? 0.06 : 0.14;
    if (now - (lastPlayed.get(sfx) ?? -10) < gap) return;
    lastPlayed.set(sfx, now);
    let buffer = buffers.get(sfx);
    if (!buffer) {
      const { seconds, volume, wave } = VOICES[sfx];
      const length = Math.floor(RATE * seconds);
      buffer = context.createBuffer(1, length, RATE);
      buffer.copyToChannel(Float32Array.from({ length }, (_, i) => (wave(i / RATE) * volume) / 32768), 0);
      buffers.set(sfx, buffer);
    }
    if (context.state === "suspended") void context.resume();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(channels[UNIT_SFX.has(sfx) ? "units" : "buildings"]);
    source.start();
  }
  game.playSound = play;

  const ambience = createAmbience(context, channels.buildings);
  game.playBuilding = (b) => {
    // Em obras ainda não há mercado nem oração: só a batida de construção.
    if (!b.complete) return play("build");
    if (game.muted) return;
    if (context.state === "suspended") void context.resume();
    void ambience.play(b.kind);
  };

  game.previewVolume = (name) => {
    if (name === "units") {
      if (!game.muted && !troops.speak([{ kind: "infantry", class: "Infantry" }], "order")) play("order");
      return;
    }
    if (name !== "buildings" || game.muted) return;
    if (context.state === "suspended") void context.resume();
    void ambience.play("city_center");
  };

  function measure() {
    const { snap, me, localPlayer } = game;
    return {
      world: game.worldId,
      tick: snap.tick,
      age: me.age,
      techs: me.techs.length,
      buildings: snap.buildings.filter((b) => b.owner === localPlayer && b.complete).length,
      cities: snap.cities.filter((c) => c.owner === localPlayer).length,
      combat: Math.max(0, ...snap.combat.map((e) => e.tick)),
      won: snap.winner === localPlayer,
    };
  }

  /** Unidades novas na seleção respondem; as que saem dela ou morrem, não. */
  let chosen = new Set(game.selectedUnits);
  let world = game.worldId;
  function greet(): void {
    const before = chosen;
    chosen = new Set(game.selectedUnits);
    if (world === game.worldId && !game.muted && game.selectedUnits.some((id) => !before.has(id))) troops.speak(selected(), "select");
    world = game.worldId;
  }

  let last = measure();
  return {
    context,
    update(): void {
      if (game.muted) {
        ambience.stop();
        troops.stop();
      }
      greet();
      for (const name of ["buildings", "units"] as const) channels[name].gain.value = game.volumes[name] / 100;
      if (last.tick === game.snap.tick && last.world === game.worldId) return;
      const now = measure();
      const before = last;
      last = now;
      if (now.world !== before.world) return;
      if (now.won && !before.won) play("victory");
      if (now.age > before.age) {
        play("age");
        game.showToast(`Nova era alcançada: ${game.data.ages[now.age].name}!`);
      }
      if (now.techs > before.techs) play("complete");
      if (now.cities > before.cities) {
        play("age");
        game.showToast("Nova cidade sob seu controle!");
      } else if (now.buildings > before.buildings) play("complete");
      if (!game.muted && now.combat > before.combat) {
        const recorded = game.snap.combat.filter((e) => e.tick > before.combat).map((e) => troops.hit(e));
        if (recorded.includes(false)) play("combat");
      }
    },
    dispose(): void {
      abort.abort();
      void context.close();
    },
  };
}
