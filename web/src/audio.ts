// Efeitos sonoros sintetizados em código e os eventos da partida que os disparam.

import type { Game, Sfx } from "./game";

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

export function createAudio(game: Game) {
  const context = new AudioContext();
  const buffers = new Map<Sfx, AudioBuffer>();
  const lastPlayed = new Map<Sfx, number>();

  function play(sfx: Sfx): void {
    if (game.muted) return;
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
    source.connect(context.destination);
    source.start();
  }
  game.playSound = play;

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
      won: snap.winner !== null,
    };
  }

  let last = measure();
  return {
    update(): void {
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
      if (now.combat > before.combat) play("combat");
    },
    dispose: () => void context.close(),
  };
}
