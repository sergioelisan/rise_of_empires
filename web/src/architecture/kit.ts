// Vocabulário comum às civilizações: o contrato de um estilo e os objetos de cena que todos usam.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER, type Builder } from "./builder";

export const WOOD: Rgb = [0.23, 0.12, 0.05];
export const DARK: Rgb = [0.05, 0.035, 0.03];
export const IRON: Rgb = [0.3, 0.32, 0.35];
export const BRONZE: Rgb = [0.62, 0.4, 0.13];
export const GOLD: Rgb = [0.9, 0.62, 0.12];
export const LEAF: Rgb = [0.06, 0.17, 0.035];
export const WATER: Rgb = [0.08, 0.3, 0.42];
export const STRAW: Rgb = [0.62, 0.38, 0.07];
export const SOIL: Rgb = [0.13, 0.07, 0.03];
const CLAY: Rgb = [0.6, 0.27, 0.13];

/** Materiais de uma civilização em uma era. */
export interface Materials {
  wall: Rgb;
  /** Pedra do embasamento, degraus e piso. */
  stone: Rgb;
  trim: Rgb;
  column: Rgb;
  roof: Rgb;
  /** Cor decorativa típica: afresco, azul egeu, azulejo, pintura, laca. */
  paint: Rgb;
}

export interface Ctx {
  b: Builder;
  m: Materials;
  /** 0 Antiguidade, 1 Clássica, 2 Medieval, 3 Pólvora. */
  age: number;
  primary: Rgb;
  accent: Rgb;
}

export type Crop = "wheat" | "vines" | "olives" | "canal" | "rice" | "maize";

export interface Style {
  palettes: [Materials, Materials, Materials, Materials];
  crop: Crop;
  /** Povos que cobriam grandes vãos com abóbadas. */
  vaulted?: boolean;
  /** Edifício comum centrado na origem, com a fachada em +Z; `h` é a altura da parede. */
  house(c: Ctx, w: number, d: number, h: number): void;
  /** Cobertura aberta sobre postes. */
  shed(c: Ctx, w: number, d: number, h: number): void;
  column(c: Ctx, x: number, y: number, z: number, h: number, r: number): void;
  /** Muro ao longo de X, centrado na origem. */
  wall(c: Ctx, length: number, h: number): void;
  /** Insígnia da civilização nas cores do jogador. */
  flag(c: Ctx, x: number, z: number, h: number): void;
  tree(c: Ctx, x: number, z: number, scale: number): void;
  /** Estátua ou marco típico, com cerca de 0,6 de altura em escala 1. */
  monument(c: Ctx, x: number, z: number, scale: number): void;
  /** O Centro Urbano de uma cidade média; os outros tamanhos partem dele em `centers.ts`. */
  cityCenter(c: Ctx): void;
  /** Sede do Centro Urbano pequeno, com cerca de 1,7 x 1,3 em volta da origem. */
  villageHall(c: Ctx): void;
  temple(c: Ctx): void;
  library(c: Ctx): void;
  /** Biblioteca de pesquisas, de base 2x2; sem ela, vale a de `libraries.ts`. */
  archive?(c: Ctx): void;
  barracks(c: Ctx): void;
  tower(c: Ctx): void;
  /** Fortaleza de base 3x3 onde vive o General. */
  castle(c: Ctx): void;
  /** Palácio Imperial, de base 4x4: a construção mais rica da cidade. */
  palace(c: Ctx): void;
}

/** Figura humana em pé, para estátuas. */
export function figure(b: Builder, x: number, y: number, z: number, h: number, color: Rgb): void {
  b.at(x, y, z, 0, () => {
    b.lathe(0, 0, 0, [[0.17, 0], [0.12, 0.35], [0.15, 0.68], [0.17, 0.76], [0.05, 0.82]], color, 7, 0.9);
    b.lathe(0, 0.82, 0, [[0.05, 0], [0.085, 0.06], [0.07, 0.15], [0, 0.18]], tint(color, 1.08), 6);
    b.beam([0.15, 0.74, 0], [0.24, 0.5, 0.1], 0.06, color);
    b.beam([-0.15, 0.74, 0], [-0.22, 0.52, 0.06], 0.06, color);
  }, h);
}

/** Quadrúpede deitado ou em pé, para leões, esfinges, touros e cavalos. Olha para +Z. */
export function beast(
  b: Builder, x: number, y: number, z: number, scale: number, color: Rgb,
  { lying = false, head = color, yaw = 0 } = {},
): void {
  b.at(x, y, z, yaw, () => {
    const lift = lying ? 0.02 : 0.3;
    b.box(0, lift, -0.05, 0.24, 0.26, 0.66, color);
    b.box(0, lift + 0.1, 0.24, 0.26, 0.26, 0.2, tint(color, 1.05));
    b.beam([0, lift + 0.26, 0.28], [0, lift + 0.48, 0.42], 0.17, color);
    b.box(0, lift + 0.4, 0.46, 0.17, 0.17, 0.22, head);
    for (const s of [-1, 1]) {
      if (lying) b.box(s * 0.09, 0, 0.42, 0.08, 0.09, 0.34, color);
      else for (const pz of [-0.3, 0.24]) b.box(s * 0.08, 0, pz, 0.07, 0.32, 0.08, tint(color, 0.85));
    }
  }, scale);
}

export function palm(b: Builder, x: number, z: number, scale: number, lean = 0.12): void {
  b.at(x, 0, z, 0, () => {
    let previous: [number, number, number] = [0, 0, 0];
    for (let i = 1; i <= 5; i++) {
      const t = i / 5;
      const next: [number, number, number] = [lean * t * t, 0.95 * t, lean * 0.5 * t * t];
      b.beam(previous, next, 0.075 - 0.02 * t, tint([0.4, 0.26, 0.13], i % 2 ? 1 : 0.8));
      previous = next;
    }
    const [tx, ty, tz] = previous;
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const at = (reach: number, up: number, side = 0) =>
        v3(tx + cos * reach - sin * side, ty + up, tz + sin * reach + cos * side);
      const color = tint(LEAF, i % 2 ? 1.25 : 0.95);
      const [root, mid, tip] = [at(0, 0.02), at(0.24, 0.12), at(0.46, -0.1)];
      const [left, right] = [at(0.24, 0.05, 0.075), at(0.24, 0.05, -0.075)];
      b.tri(root, left, mid, color);
      b.tri(left, tip, mid, tint(color, 0.9));
      b.tri(root, mid, right, tint(color, 1.12));
      b.tri(right, mid, tip, color);
    }
    b.cylinder(tx, ty - 0.07, tz, 0.055, 0.07, [0.5, 0.24, 0.06], 6);
  }, scale);
}

export function cypress(b: Builder, x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0, 0, 0.035, 0.12, WOOD, 5);
    b.lathe(0, 0.1, 0, [[0.07, 0], [0.13, 0.18], [0.115, 0.5], [0.06, 0.82], [0, 1.02]], [0.07, 0.2, 0.08], 7, 1.35);
  }, scale);
}

/** Árvore de copa redonda: oliveira, tamareira anã, ameixeira. */
export function roundTree(b: Builder, x: number, z: number, scale: number, leaf: Rgb): void {
  b.at(x, 0, z, 0, () => {
    b.beam([0, 0, 0], [0.04, 0.34, 0.02], 0.07, WOOD);
    b.beam([0.03, 0.28, 0.01], [-0.1, 0.46, 0], 0.045, WOOD);
    b.addFacetedCrown(v3(0.06, 0.5, 0.02), 0.21, 0.18, 0.3, leaf);
    b.addFacetedCrown(v3(-0.12, 0.54, 0.02), 0.16, 0.14, 1.2, tint(leaf, 1.2));
    b.addFacetedCrown(v3(0.03, 0.64, -0.05), 0.15, 0.13, 2.1, tint(leaf, 1.35));
  }, scale);
}

export function bush(b: Builder, x: number, y: number, z: number, r: number, color: Rgb = LEAF): void {
  b.addFacetedCrown(v3(x, y + r * 0.6, z), r, r * 0.75, x * 7 + z * 3, color);
}

export function crate(b: Builder, x: number, y: number, z: number, s: number, yaw = 0.2): void {
  b.at(x, y, z, yaw, () => {
    b.box(0, 0, 0, s, s * 0.85, s, tint(WOOD, 1.5));
    b.faces(s, s, () => {
      b.beam([-s / 2, 0.01, 0.004], [s / 2, s * 0.84, 0.004], s * 0.12, tint(WOOD, 0.95));
      b.box(0, 0, 0, s, s * 0.12, 0.014, tint(WOOD, 0.95));
      b.box(0, s * 0.73, 0, s, s * 0.12, 0.014, tint(WOOD, 0.95));
    });
  });
}

export function barrel(b: Builder, x: number, y: number, z: number, h: number): void {
  const r = h * 0.36;
  b.lathe(x, y, z, [[r * 0.8, 0], [r, h * 0.35], [r, h * 0.65], [r * 0.8, h]], tint(WOOD, 1.45), 8, 0.85);
  for (const t of [0.22, 0.72]) b.cylinder(x, y + h * t, z, r * 1.03, h * 0.07, IRON, 8);
}

export function amphora(b: Builder, x: number, y: number, z: number, h: number, color: Rgb = CLAY): void {
  b.lathe(x, y, z, [[h * 0.1, 0], [h * 0.26, h * 0.45], [h * 0.22, h * 0.65], [h * 0.09, h * 0.8], [h * 0.14, h]], color, 7);
}

export function sack(b: Builder, x: number, y: number, z: number, r: number, color: Rgb = [0.66, 0.54, 0.34]): void {
  b.lathe(x, y, z, [[r, 0], [r * 1.1, r * 0.6], [r * 0.45, r * 1.35], [r * 0.6, r * 1.6]], color, 7, 0.92);
}

/** Tora deitada ao longo de X. */
export function log(b: Builder, x: number, y: number, z: number, length: number, r: number): void {
  const p = (i: number, end: number) =>
    v3(x + (end * length) / 2, y + r + Math.sin((i * Math.PI) / 3) * r, z + Math.cos((i * Math.PI) / 3) * r);
  for (let i = 0; i < 6; i++) {
    b.quad(p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1), tint(WOOD, i % 2 ? 1.25 : 1));
    b.tri(v3(x + length / 2, y + r, z), p(i + 1, 1), p(i, 1), [0.62, 0.42, 0.2]);
    b.tri(v3(x + length / 2 + 0.003, y + r, z), p(i + 1, 1).lerp(p(0, 1).setY(y + r).setZ(z), 0.55),
      p(i, 1).lerp(p(0, 1).setY(y + r).setZ(z), 0.55), [0.46, 0.27, 0.12]);
  }
}

/** Roda em pé cujo eixo é Z. */
export function wheel(b: Builder, x: number, y: number, z: number, r: number, color: Rgb = WOOD): void {
  const sides = 10;
  const p = (i: number, radius: number): [number, number, number] => [
    x + Math.cos((i / sides) * Math.PI * 2) * radius, y + Math.sin((i / sides) * Math.PI * 2) * radius, z,
  ];
  for (let i = 0; i < sides; i++) b.beam(p(i, r), p(i + 1, r), r * 0.2, color);
  for (let i = 0; i < 4; i++) b.beam(p(i * 1.25, -r), p(i * 1.25, r), r * 0.12, tint(color, 1.3));
  b.beam([x, y, z - 0.03], [x, y, z + 0.03], r * 0.32, IRON);
}

export function cart(b: Builder, x: number, z: number, yaw: number, load: () => void): void {
  b.at(x, 0, z, yaw, () => {
    b.box(0, 0.13, 0, 0.42, 0.03, 0.24, tint(WOOD, 1.4));
    for (const s of [-1, 1]) {
      b.box(0, 0.16, s * 0.12, 0.42, 0.07, 0.02, tint(WOOD, 1.2));
      wheel(b, 0, 0.11, s * 0.15, 0.11);
      b.beam([0.2, 0.14, s * 0.07], [0.45, 0.05, s * 0.05], 0.022, WOOD);
    }
    b.at(0, 0.16, 0, 0, load);
  });
}

/** Barraca com toldo listrado, balcão e mercadoria. */
export function stall(b: Builder, w: number, d: number, cloth: Rgb, stripe: Rgb, goods: Rgb[]): void {
  for (const sx of [-1, 1]) {
    b.box(sx * (w / 2 - 0.02), 0, d / 2 - 0.02, 0.03, 0.4, 0.03, WOOD);
    b.box(sx * (w / 2 - 0.02), 0, -d / 2 + 0.02, 0.03, 0.56, 0.03, WOOD);
  }
  const strips = Math.max(4, Math.round(w / 0.09));
  const edge = (i: number) => (i / strips - 0.5) * (w + 0.06);
  for (let i = 0; i < strips; i++) {
    const color = i % 2 ? cloth : stripe;
    const [x0, x1] = [edge(i), edge(i + 1)];
    const [front, back] = [d / 2 + 0.07, -d / 2];
    b.quad(v3(x0, 0.4, front), v3(x1, 0.4, front), v3(x1, 0.58, back), v3(x0, 0.58, back), color);
    b.quad(v3(x0, 0.34, front), v3(x1, 0.34, front), v3(x1, 0.4, front), v3(x0, 0.4, front), tint(color, 0.9));
    b.tri(v3(x0, 0.34, front), v3((x0 + x1) / 2, 0.31, front), v3(x1, 0.34, front), tint(color, 0.9));
  }
  b.box(0, 0, d / 2 - 0.09, w * 0.9, 0.17, 0.15, tint(WOOD, 1.3));
  b.box(0, 0.17, d / 2 - 0.09, w * 0.94, 0.02, 0.18, tint(WOOD, 1.7));
  b.spread(goods.length, w * 0.68, (x, i) => {
    for (const [ox, oz] of [[-0.035, 0.03], [0.035, 0.03], [0, -0.03]]) {
      bush(b, x + ox, 0.19, d / 2 - 0.09 + oz, 0.036, goods[i]);
    }
  });
}

/** Mastro simples com pano pendente e bainha. */
export function banner(
  b: Builder, x: number, y: number, z: number, w: number, h: number, cloth: Rgb, trim: Rgb,
): void {
  b.box(x, y, z, w, h, 0.018, cloth);
  b.box(x, y, z + 0.002, w, h * 0.09, 0.022, trim);
  b.box(x, y + h * 0.91, z + 0.002, w, h * 0.09, 0.022, trim);
  b.plate([[-w * 0.2, h * 0.5], [0, h * 0.34], [w * 0.2, h * 0.5], [0, h * 0.66]], x, y, z + 0.016, 0.01, trim);
}

/** Escudo redondo sobre uma face +Z. */
export function roundShield(b: Builder, x: number, y: number, z: number, r: number, face: Rgb, rim: Rgb): void {
  const disc = (radius: number) => Array.from({ length: 10 }, (_, i): [number, number] => [
    Math.cos((i / 10) * Math.PI * 2) * radius, Math.sin((i / 10) * Math.PI * 2) * radius,
  ]);
  b.plate(disc(r), x, y, z + 0.03, 0.03, rim);
  b.plate(disc(r * 0.78), x, y, z + 0.038, 0.01, face);
  b.plate(disc(r * 0.28), x, y, z + 0.055, 0.02, rim);
}

/** Cavalete com lanças. */
export function spearRack(b: Builder, x: number, z: number, yaw: number): void {
  b.at(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) b.box(s * 0.17, 0, 0, 0.03, 0.3, 0.03, WOOD);
    b.box(0, 0.25, 0, 0.38, 0.03, 0.03, WOOD);
    b.spread(5, 0.26, (sx) => {
      b.beam([sx, 0, 0.09], [sx, 0.52, -0.03], 0.016, tint(WOOD, 1.6));
      b.beam([sx, 0.52, -0.03], [sx, 0.6, -0.05], 0.028, IRON);
    });
  });
}

/** Braseiro aceso. */
export function brazier(b: Builder, x: number, y: number, z: number, h: number): void {
  b.lathe(x, y, z, [[h * 0.22, 0], [h * 0.07, h * 0.2], [h * 0.07, h * 0.6], [h * 0.26, h * 0.8]], BRONZE, 7);
  b.lathe(x, y + h * 0.78, z, [[h * 0.2, 0], [h * 0.12, h * 0.25], [0, h * 0.6]], [1, 0.42, 0.06], 5, 0.75);
}

export function cannon(b: Builder, x: number, y: number, z: number, yaw: number, scale = 1): void {
  b.at(x, y, z, yaw, () => {
    b.box(0, 0.06, -0.04, 0.1, 0.05, 0.26, tint(WOOD, 1.2));
    b.beam([0, 0.14, -0.13], [0, 0.18, 0.24], 0.085, IRON);
    b.beam([0, 0.176, 0.2], [0, 0.184, 0.26], 0.105, tint(IRON, 0.8));
    for (const s of [-1, 1]) b.at(s * 0.08, 0, 0, QUARTER, () => wheel(b, 0, 0.09, 0, 0.09));
  }, scale);
}

/** Merlões ao longo de X, centrados. `steps` > 1 gera ameias escalonadas; `round` arredonda o topo. */
export function merlons(
  b: Builder, y: number, z: number, length: number, size: number, color: Rgb,
  { steps = 1, round = false, depth = 0.06 } = {},
): void {
  const count = Math.max(2, Math.round(length / (size * 1.75)));
  b.spread(count, length - size, (x) => {
    if (round) {
      const r = size / 2;
      const arc = Array.from({ length: 5 }, (_, i): [number, number] => [
        Math.cos((Math.PI * i) / 4) * r, size * 0.55 + Math.sin((Math.PI * i) / 4) * r,
      ]);
      b.plate([[-r, 0], [r, 0], ...arc], x, y, z + depth / 2, depth, color);
      return;
    }
    for (let i = 0; i < steps; i++) {
      b.box(x, y + (size * i) / steps, z, size * (1 - i / steps), size / steps, depth, tint(color, 1 + i * 0.04));
    }
  });
}

/** Coroa os quatro lados de um bloco `w` x `d` com merlões. */
export function crown(
  b: Builder, y: number, w: number, d: number, size: number, color: Rgb,
  options: { steps?: number; round?: boolean; depth?: number } = {},
): void {
  const inset = (options.depth ?? 0.06) / 2;
  for (const s of [-1, 1]) {
    merlons(b, y, s * (d / 2 - inset), w, size, color, options);
    b.at(s * (w / 2 - inset), 0, 0, QUARTER, () => merlons(b, y, 0, d, size, color, options));
  }
}
