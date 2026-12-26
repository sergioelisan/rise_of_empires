// Música de fundo: escolhe a lista de faixas pelo clima da partida e faz a passagem suave entre elas.
// Origem e licença de cada gravação em CREDITS.md.

import { FOG, type Game } from "./game";
import { media } from "./media";
import { createMood, type Mood } from "./mood";
import { shuffle } from "./playlist";

type Scene = "menu" | Mood;

const FILES = import.meta.glob<string>("./music/*.opus", { eager: true, query: "?url", import: "default" });

/** Com `shuffled`, a ordem é sorteada, e cada partida começa por outra faixa. */
const SCENES: Record<Scene, { tracks: string[]; volume: number; shuffled?: boolean }> = {
  menu: { tracks: ["our-story-begins"], volume: 0.9 },
  peace: { tracks: ["angevin", "ascending-the-vale", "tabuk", "ishikari-lore", "eastern-thought"], volume: 0.56, shuffled: true },
  battle: { tracks: ["five-armies", "anglozulu", "full-on"], volume: 0.8 },
  winning: { tracks: ["at-launch", "mighty-and-meek"], volume: 0.8 },
  losing: { tracks: ["dark-times", "lost-time"], volume: 0.8 },
};

/** A última faixa sorteada, para o jogo não abrir de novo com ela. */
const LAST_KEY = "roe-music-last";

/** Segundos para uma faixa entrar ou sair; mudo é quase imediato. */
const FADE = 4;
const MUTE_FADE = 0.4;
/** Volume da música com o jogo pausado. */
const PAUSED = 0.4;

/** Uma lista de faixas com o próprio volume. Fora de cena ela pausa, e depois continua de onde parou. */
function createDeck(
  tracks: string[], shuffled: boolean, playable: () => boolean, refused: () => void, context: AudioContext,
) {
  const audio = new Audio();
  audio.preload = "auto";
  // O iPhone ignora `volume`: ali quem faz a passagem suave e o ajuste das Opções é um GainNode.
  audio.volume = 0.5;
  let gain: GainNode | null = null;
  if (audio.volume !== 0.5) {
    gain = new GainNode(context, { gain: 0 });
    context.createMediaElementSource(audio).connect(gain).connect(context.destination);
  }
  let queue: string[] = [];
  let track: string | null = null;
  let level = 0;
  let alive = true;

  /** Pelo blob, a faixa toca igual no navegador e no protocolo `app://` do Electron. */
  async function next(): Promise<void> {
    if (!queue.length) queue = shuffled ? shuffle(tracks, track ?? localStorage.getItem(LAST_KEY)) : [...tracks];
    const chosen = queue.shift()!;
    track = chosen;
    if (shuffled) localStorage.setItem(LAST_KEY, chosen);
    if (!FILES[`./music/${chosen}.opus`]) return;
    const { url, type } = media(FILES[`./music/${chosen}.opus`]);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      if (!alive || track !== chosen) return;
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.src = URL.createObjectURL(new Blob([blob], { type }));
    } catch (error) {
      console.warn(`música indisponível: ${chosen}`, error);
    }
  }
  audio.addEventListener("ended", () => void next());

  return {
    /** `master` é o volume escolhido nas Opções, de 0 a 1, e vale na hora. */
    fade(target: number, step: number, master: number): void {
      level = level < target ? Math.min(target, level + step) : Math.max(target, level - step);
      if (level > 0 || target > 0) {
        if (track === null) void next();
        // O ouvido percebe o volume em escala quadrática.
        const volume = level * level * master;
        if (gain) gain.gain.value = volume;
        else audio.volume = volume;
        if (audio.src && audio.paused && !audio.ended && playable()) audio.play().catch(refused);
      } else if (!audio.paused) audio.pause();
    },
    pause: () => audio.pause(),
    /** Partida nova: a lista sorteada passa à próxima faixa, a não ser que ainda se ouça a atual. */
    restart(): void {
      if (!shuffled || track === null || level > 0) return;
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.removeAttribute("src");
      void next();
    },
    /** Dentro de um toque: libera este elemento para tocar depois, sem outro toque. */
    unlock(): void {
      if (!audio.paused) return;
      audio.play().catch(() => {});
      audio.pause();
    },
    dispose(): void {
      alive = false;
      audio.pause();
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.removeAttribute("src");
    },
  };
}

export function createMusic(game: Game, signal: AbortSignal, context: AudioContext) {
  // O navegador só deixa tocar depois de um clique ou tecla.
  let blocked = false;
  const unblock = () => void (blocked = false);
  addEventListener("pointerdown", unblock, { signal });
  addEventListener("keydown", unblock, { signal });
  addEventListener("touchend", () => {
    unblock();
    for (const deck of decks) deck.unlock();
  }, { signal, once: true, capture: true });
  addEventListener("touchend", unblock, { signal, capture: true });
  // Com a aba escondida não há quadros para baixar o volume aos poucos.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) for (const deck of decks) deck.pause();
  }, { signal });

  const decks = Object.entries(SCENES).map(([scene, { tracks, volume, shuffled = false }]) => ({
    scene, volume: Math.sqrt(volume),
    ...createDeck(tracks, shuffled, () => !blocked, () => void (blocked = true), context),
  }));

  let mood = createMood();
  let world = game.worldId;
  let lastTick = game.snap.tick;

  function scene(): Scene {
    if (game.mode !== "playing" && game.mode !== "paused") return "menu";
    const { snap, localPlayer: me } = game;
    if (world !== game.worldId || snap.tick < lastTick) mood = createMood();
    if (world !== game.worldId) for (const deck of decks) deck.restart();
    world = game.worldId;
    lastTick = snap.tick;
    return mood.update({
      snap, me,
      visible: (x, y) => {
        const [tx, ty] = game.tileAt(x, y);
        return game.fog[ty * game.map.width + tx] === FOG.visible;
      },
      buildingAttack: (kind) => game.buildingDef(kind)?.attack ?? 0,
    });
  }

  return {
    update(dt: number): void {
      const current = scene();
      const silent = game.muted || game.musicMuted || document.hidden;
      // Nas opções da pausa, a música toca como na partida, para o ajuste ser ouvido de verdade.
      const duck = game.mode === "paused" && game.menuPage !== "options" ? PAUSED : 1;
      for (const deck of decks) {
        const target = silent || deck.scene !== current ? 0 : deck.volume * Math.sqrt(duck);
        deck.fade(target, dt / (silent ? MUTE_FADE : FADE), game.volumes.music / 100);
      }
    },
    dispose: () => decks.forEach((deck) => deck.dispose()),
  };
}
