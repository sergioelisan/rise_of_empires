// O som característico de cada construção, tocado ao clicar nela: `ambience/<id da construção>.opus`.
// Origem e licença de cada gravação em CREDITS.md.

import { media } from "./media";

/** As que soam como outra. */
const SAME: Record<string, string> = { trading_post: "market" };

const FILES = import.meta.glob<string>("./ambience/*.opus", { eager: true, query: "?url", import: "default" });

/** Segundos para um som sair quando outro o substitui ou o jogo fica mudo. */
const FADE = 0.15;

export function createAmbience(context: AudioContext, output: AudioNode) {
  const clips = new Map<string, Promise<AudioBuffer | null>>();
  /** A última construção clicada, mesmo que o arquivo dela ainda esteja sendo lido. */
  let wanted: string | null = null;
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

  async function load(kind: string): Promise<AudioBuffer | null> {
    try {
      const url = FILES[`./ambience/${SAME[kind] ?? kind}.opus`];
      if (!url) throw new Error("sem gravação");
      const response = await fetch(media(url).url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn(`som indisponível: ${kind}`, error);
      return null;
    }
  }

  function stop(): void {
    wanted = null;
    if (!playing) return;
    const { source, gain } = playing;
    playing = null;
    const now = context.currentTime;
    gain.gain.setValueAtTime(1, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE);
    source.stop(now + FADE);
  }

  return {
    stop,
    /** Só um som toca por vez, e clicar de novo na mesma construção não o recomeça. */
    async play(kind: string): Promise<void> {
      if (wanted === kind) return;
      stop();
      wanted = kind;
      let clip = clips.get(kind);
      if (!clip) clips.set(kind, clip = load(kind));
      const buffer = await clip;
      if (wanted !== kind || playing) return;
      if (!buffer) {
        wanted = null;
        return;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(output);
      const current = { source, gain };
      source.onended = () => {
        if (playing === current) playing = wanted = null;
      };
      playing = current;
      source.start();
    },
  };
}
