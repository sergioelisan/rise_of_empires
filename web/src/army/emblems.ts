// Emblemas e figuras de proa dos povos que não têm um desenho próprio em `machines.ts`.

import { QUARTER, type Builder } from "../architecture/builder";
import { DARK, GOLD, IRON } from "../architecture/kit";
import { elephant } from "../architecture/parts";
import { tint, v3, type Rgb } from "../lowpoly";
import { LINEN, polygon, RED } from "./gear";

export type Crest = "raven" | "tanit" | "wheel" | "mon" | "tamga" | "glyph" | "sun" | "crescent" | "cross" | "naga";
type Player = { primary: Rgb; accent: Rgb };

interface Drawing {
  /** Sobre uma face +Z, com cerca de `s` de meia altura. */
  emblem(b: Builder, s: number, color: Rgb): void;
  /** Figura de proa com a base na origem, voltada para +X. */
  prow(b: Builder, wood: Rgb, player: Player): void;
}

const ring = (b: Builder, r: number, thick: number, color: Rgb, from = 0, turn = Math.PI * 2, sides = 10) => {
  for (let i = 0; i < sides; i++) {
    const [p, q] = [from + (turn * i) / sides, from + (turn * (i + 1)) / sides];
    b.beam([Math.cos(p) * r, Math.sin(p) * r, 0.006], [Math.cos(q) * r, Math.sin(q) * r, 0.006], thick, color);
  }
};

/** Pescoço curvo em segmentos. */
const neck = (b: Builder, points: [number, number][], thick: number, color: Rgb) =>
  points.slice(1).forEach(([x, y], i) => b.beam([points[i][0], points[i][1], 0], [x, y, 0], thick * (1 - i * 0.12), tint(color, i % 2 ? 0.9 : 1.1)));

export const CRESTS: Record<Crest, Drawing> = {
  raven: {
    emblem(b, s, color) {
      b.beam([-s * 0.4, -s * 0.2, 0.004], [s * 0.3, s * 0.05, 0.004], s * 0.26, color);
      for (const [x, y] of [[-0.35, 0.55], [0.1, 0.6]]) b.beam([0, -s * 0.05, 0.008], [s * x, s * y, 0.008], s * 0.2, color);
      b.beam([s * 0.3, s * 0.05, 0.004], [s * 0.6, -s * 0.02, 0.004], s * 0.12, color);
    },
    prow(b, wood, { primary }) {
      // Dragão do drakkar, em espiral
      neck(b, [[-0.12, -0.04], [0.02, 0.16], [0.04, 0.34], [-0.02, 0.48]], 0.075, tint(wood, 1.4));
      b.beam([-0.03, 0.47, 0], [0.13, 0.5, 0], 0.08, tint(wood, 1.6));
      b.beam([0.1, 0.45, 0], [0.17, 0.44, 0], 0.04, RED);
      for (const s of [-1, 1]) b.beam([-0.02, 0.51, s * 0.03], [-0.12, 0.6, s * 0.05], 0.03, GOLD);
      for (let i = 0; i < 4; i++) b.box(-0.05 + i * 0.012, 0.16 + i * 0.09, 0, 0.05, 0.035, 0.03, primary);
    },
  },
  tanit: {
    emblem(b, s, color) {
      b.plate([[-s * 0.4, -s * 0.6], [s * 0.4, -s * 0.6], [0, s * 0.1]], 0, 0, 0.01, 0.02, color);
      b.box(0, s * 0.06, 0, s * 0.9, s * 0.13, 0.024, color);
      b.plate(polygon(s * 0.22, 9), 0, s * 0.44, 0.012, 0.02, color);
    },
    prow(b, wood, { accent }) {
      // Cavalo-marinho dos hippoi fenícios
      neck(b, [[-0.12, -0.02], [0.03, 0.14], [0.02, 0.3]], 0.1, tint(wood, 1.4));
      b.beam([0, 0.31, 0], [0.16, 0.22, 0], 0.075, tint(wood, 1.7));
      for (const s of [-1, 1]) b.beam([0, 0.34, s * 0.03], [0.0, 0.42, s * 0.035], 0.026, tint(wood, 1.7));
      for (let i = 0; i < 4; i++) b.box(-0.05 - i * 0.012, 0.32 - i * 0.07, 0, 0.04, 0.06, 0.03, accent);
    },
  },
  wheel: {
    emblem(b, s, color) {
      ring(b, s * 0.55, s * 0.15, color);
      for (let i = 0; i < 4; i++) b.beam([-Math.cos(i * 0.785) * s * 0.52, -Math.sin(i * 0.785) * s * 0.52, 0.004], [Math.cos(i * 0.785) * s * 0.52, Math.sin(i * 0.785) * s * 0.52, 0.004], s * 0.08, color);
    },
    prow(b, wood, { primary }) {
      // Cabeça de elefante
      b.beam([-0.1, 0, 0], [0.02, 0.14, 0], 0.09, wood);
      b.at(-0.13, -0.16, 0, 0, () => elephant(b, [0.4, 0.37, 0.34], primary, GOLD), 0.4);
    },
  },
  mon: {
    emblem(b, s, color) {
      for (let i = 0; i < 5; i++) b.plate(polygon(s * 0.24, 7), Math.cos(i * 1.257 + 1.571) * s * 0.34, Math.sin(i * 1.257 + 1.571) * s * 0.34, 0.008, 0.02, color);
      b.plate(polygon(s * 0.15, 7), 0, 0, 0.016, 0.02, RED);
    },
    prow(b, wood, { primary }) {
      b.beam([-0.1, 0, 0], [0.08, 0.14, 0], 0.1, wood);
      b.box(0.06, 0.1, 0, 0.05, 0.2, 0.24, primary);
      b.at(0.09, 0.2, 0, QUARTER, () => b.plate(polygon(0.07, 10), 0, 0, 0, 0.02, GOLD));
    },
  },
  tamga: {
    emblem(b, s, color) {
      for (const k of [-1, 1]) {
        b.beam([k * s * 0.45, -s * 0.4, 0.004], [k * s * 0.45, s * 0.4, 0.004], s * 0.15, color);
        b.beam([k * s * 0.45, -s * 0.34, 0.006], [0, s * 0.02, 0.006], s * 0.14, color);
      }
      b.beam([0, 0, 0.004], [0, s * 0.56, 0.004], s * 0.14, color);
    },
    prow(b, wood, { primary }) {
      b.beam([-0.1, 0, 0], [0.05, 0.22, 0], 0.07, wood);
      b.lathe(0.05, 0.2, 0, [[0.05, 0], [0.09, 0.03], [0.03, 0.06]], GOLD, 8);
      for (let i = 0; i < 6; i++) b.beam([0.05 + Math.cos(i * 1.047) * 0.06, 0.22, Math.sin(i * 1.047) * 0.06], [0.05 + Math.cos(i * 1.047) * 0.08, 0.04, Math.sin(i * 1.047) * 0.08], 0.028, i % 2 ? DARK : primary);
    },
  },
  glyph: {
    emblem(b, s, color) {
      b.box(0, -s * 0.5, 0, s, s, 0.016, color);
      for (const k of [-1, 1]) b.box(k * s * 0.24, s * 0.06, 0.004, s * 0.24, s * 0.22, 0.02, DARK);
      b.box(0, -s * 0.32, 0.004, s * 0.6, s * 0.18, 0.02, LINEN);
    },
    prow(b, _wood, { accent }) {
      // Serpente emplumada
      const jade: Rgb = [0.03, 0.4, 0.24];
      neck(b, [[-0.12, 0], [0.02, 0.12], [0, 0.26]], 0.1, jade);
      b.box(0.08, 0.24, 0, 0.2, 0.1, 0.13, tint(jade, 1.3));
      b.box(0.1, 0.2, 0, 0.16, 0.03, 0.1, RED);
      for (let i = 0; i < 7; i++) b.beam([-0.02, 0.29, (i - 3) * 0.02], [-0.12, 0.42 - Math.abs(i - 3) * 0.03, (i - 3) * 0.06], 0.036, i % 2 ? accent : jade);
      for (const s of [-1, 1]) b.box(0.12, 0.33, s * 0.05, 0.035, 0.03, 0.02, LINEN);
    },
  },
  sun: {
    emblem(b, s, color) {
      b.plate(polygon(s * 0.3, 10), 0, 0, 0.012, 0.02, color);
      for (let i = 0; i < 8; i++) b.beam([Math.cos(i * 0.785) * s * 0.36, Math.sin(i * 0.785) * s * 0.36, 0.006], [Math.cos(i * 0.785) * s * 0.64, Math.sin(i * 0.785) * s * 0.64, 0.006], s * 0.12, color);
    },
    prow(b, wood, { accent }) {
      // Pássaro dourado da mansa
      b.beam([-0.12, 0, 0], [0.04, 0.16, 0], 0.08, tint(wood, 1.3));
      b.beam([-0.02, 0.2, 0], [0.12, 0.26, 0], 0.08, GOLD);
      b.beam([0.12, 0.27, 0], [0.2, 0.25, 0], 0.036, accent);
      for (const s of [-1, 1]) b.beam([0.03, 0.24, s * 0.03], [-0.07, 0.36, s * 0.14], 0.05, GOLD);
    },
  },
  crescent: {
    emblem(b, s, color) {
      ring(b, s * 0.46, s * 0.2, color, 0.75, 4.8, 7);
      b.plate(polygon(s * 0.15, 5), s * 0.32, 0, 0.012, 0.02, color);
    },
    prow(b, wood) {
      b.beam([-0.1, 0, 0], [0.05, 0.2, 0], 0.07, tint(wood, 1.3));
      b.at(0.06, 0.32, 0, QUARTER, () => ring(b, 0.09, 0.034, GOLD, 2.0, 5.4, 8));
    },
  },
  cross: {
    emblem(b, s, color) {
      b.box(0, -s * 0.6, 0, s * 0.24, s * 1.2, 0.02, color);
      b.box(0, -s * 0.02, 0, s * 0.96, s * 0.24, 0.02, color);
    },
    prow(b, wood) {
      // Leão rampante dourado
      b.beam([-0.12, 0, 0], [0.02, 0.1, 0], 0.08, wood);
      b.beam([-0.02, 0.08, 0], [0.08, 0.26, 0], 0.1, GOLD);
      b.addFacetedCrown(v3(0.09, 0.32, 0), 0.085, 0.08, 0.3, tint(GOLD, 0.7));
      b.box(0.14, 0.27, 0, 0.09, 0.08, 0.07, GOLD);
      for (const s of [-1, 1]) b.beam([0.07, 0.22, s * 0.05], [0.17, 0.2 + s * 0.02, s * 0.06], 0.036, GOLD);
      b.box(0.09, 0.4, 0, 0.07, 0.04, 0.07, tint(GOLD, 1.2));
    },
  },
  naga: {
    emblem(b, s, color) {
      b.box(0, -s * 0.55, 0, s * 1.1, s * 0.14, 0.02, color);
      for (const [x, k] of [[-0.36, 0.6], [0.36, 0.6], [0, 0.95]]) b.plate([[-s * 0.16, 0], [s * 0.16, 0], [s * 0.13, s * k * 0.62], [0, s * k], [-s * 0.13, s * k * 0.62]], s * x, -s * 0.42, 0.01, 0.02, color);
    },
    prow(b, wood, { primary }) {
      neck(b, [[-0.12, -0.02], [0.02, 0.12], [0.04, 0.24]], 0.09, tint(wood, 1.4));
      for (let i = 0; i < 5; i++) {
        const a = ((i - 2) / 5) * 1.8;
        b.beam([0.03, 0.22, 0], [0.09, 0.24 + Math.cos(a) * 0.2, Math.sin(a) * 0.17], 0.055, i % 2 ? primary : GOLD);
        b.box(0.12, 0.23 + Math.cos(a) * 0.21, Math.sin(a) * 0.175, 0.05, 0.04, 0.045, i === 2 ? RED : GOLD);
      }
    },
  },
};

/** Balista de um só arco, para o lombo dos elefantes. Atira para +X. */
export function ballista(b: Builder, wood: Rgb): void {
  b.box(0, 0, 0, 0.12, 0.16, 0.12, tint(wood, 1.2));
  b.beam([-0.26, 0.18, 0], [0.32, 0.22, 0], 0.055, tint(wood, 1.6));
  for (const s of [-1, 1]) {
    b.beam([0.22, 0.22, s * 0.02], [0.16, 0.22, s * 0.24], 0.04, tint(wood, 2));
    b.beam([0.16, 0.22, s * 0.24], [0.06, 0.22, s * 0.36], 0.028, tint(wood, 2));
    b.beam([0.06, 0.22, s * 0.36], [-0.18, 0.23, 0], 0.01, LINEN);
  }
  b.beam([-0.18, 0.24, 0], [0.4, 0.26, 0], 0.022, tint(wood, 2.2));
  b.beam([0.4, 0.26, 0], [0.5, 0.268, 0], 0.044, IRON);
}
