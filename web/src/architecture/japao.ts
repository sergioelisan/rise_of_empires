// Japão: reboco branco e madeira escura, telhas cinza de beiral leve, portais torii vermelhos, pagodes,
// castelos de muitos telhados sobre bases de pedra em talude e cerejeiras em flor.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { brazier, BRONZE, bush, DARK, GOLD, roundTree, WATER, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, corners, finial, gallery, pool, THATCH } from "./parts";

const VERMILION: Rgb = [0.68, 0.1, 0.03];
const PLASTER: Rgb = [0.86, 0.85, 0.8];
const SAKURA: Rgb = [0.78, 0.36, 0.46];
const PAPER: Rgb = [0.88, 0.8, 0.6];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 3, h * 0.05, r * 3, m.stone);
  b.box(x, y + h * 0.05, z, r * 1.8, h * 0.95, r * 1.8, m.column);
  b.box(x, y + h * 0.9, z, r * 4, h * 0.06, r * 2, m.column);
};

function eaves({ b, m }: Ctx, y: number, w: number, d: number, h: number, ridge: number): void {
  b.curvedRoof(0, y, 0, w, d, h, ridge, m.roof, m.trim, 0.055);
}

/** Corpo de reboco e esteios, com portas corrediças de papel. */
function body({ b, m }: Ctx, w: number, d: number, h: number, bay = 0.2): void {
  b.box(0, 0, 0, w, h, d, m.wall);
  b.faces(w, d, (length, front) => {
    const count = Math.max(2, Math.round(length / bay));
    b.box(0, 0, 0.002, length, h * 0.24, 0.012, tint(m.column, 1.2));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count - 0.5) * length;
      if (front ? Math.abs(x) < length * 0.32 : i % 2) {
        b.box(x, 0.01, 0.006, (length / count) * 0.86, h * 0.66, 0.014, PAPER);
        for (const t of [0.24, 0.45]) b.box(x, h * t, 0.012, (length / count) * 0.86, 0.01, 0.014, m.column);
        b.box(x, 0.01, 0.012, 0.01, h * 0.66, 0.014, m.column);
      }
    }
    b.spread(count + 1, length, (x) => b.box(x, 0, 0.004, 0.028, h, 0.03, m.column));
    for (const t of [0.68, 0.95]) b.box(0, h * t, 0.004, length, 0.026, 0.026, m.column);
  });
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  // Assoalho erguido, com varanda
  b.box(0, h * 0.08, 0, w + 0.12, 0.03, d + 0.12, tint(WOOD, 1.7));
  corners(w, d, (x, z) => b.box(x, 0, z, 0.05, h * 0.09, 0.05, m.stone));
  b.at(0, h * 0.08 + 0.03, 0, 0, () => {
    body(c, w - 0.04, d - 0.04, h * 0.6);
    along(b, w, d, (long, short) => {
      const top = short * 0.42;
      eaves(c, h * 0.6, long + 0.26, short + 0.26, top, (long - short) / 2 + short * 0.26);
      if (age === 0) for (const s of [-1, 0, 1]) b.beam([s * long * 0.3, h * 0.6 + top, -0.1], [s * long * 0.3, h * 0.6 + top, 0.1], 0.04, tint(WOOD, 1.5));
    });
  });
}

/** Bloco de castelo: reboco com seteiras e um beiral próprio. */
function storey(c: Ctx, y: number, w: number, d: number, h: number, last = false): void {
  const { b, m } = c;
  b.at(0, y, 0, 0, () => {
    b.box(0, 0, 0, w, h, d, m.wall);
    b.box(0, 0, 0, w + 0.012, h * 0.34, d + 0.012, m.column);
    b.faces(w, d, (length) => {
      b.spread(Math.max(2, Math.round(length / 0.2)), length * 0.74, (x) => b.box(x, h * 0.46, 0.004, 0.07, h * 0.3, 0.014, DARK));
      b.box(0, h * 0.9, 0.004, length, 0.02, 0.02, m.column);
    });
    b.curvedRoof(0, h, 0, w + 0.3, d + 0.3, last ? Math.min(w, d) * 0.62 : 0.14, last ? (w - d) / 2 + d * 0.22 : Math.max(0.1, w / 2 - 0.1), m.roof, m.trim, 0.06);
    // Frontão triangular no beiral
    if (!last) b.gable(0, h + 0.03, d / 2 - 0.02, w * 0.4, 0.26, 0.16, m.roof, { spacing: 0.07, front: m.wall, trim: m.trim, rim: 0.025 });
  });
}

/** Base de pedra em talude (ishigaki). */
const ishigaki = ({ b, m }: Ctx, w: number, d: number, h: number) =>
  b.masonry(0, 0, 0, w, h, d, m.stone, { inset: h * 0.22, course: 0.075, block: 0.13, vary: 0.4 });

/** Torre principal do castelo; `s` escala a planta. */
function tenshu(c: Ctx, s: number, floors: number): void {
  const { b } = c;
  ishigaki(c, 1.44 * s, 1.16 * s, 0.32 * s);
  let y = 0.32 * s;
  for (let i = 0; i < floors; i++) {
    const k = 1 - i / (floors + 1);
    const h = (0.32 - i * 0.02) * s;
    storey(c, y, 1.24 * s * k, 0.94 * s * k, h, i === floors - 1);
    y += h + 0.11;
  }
  const top = y - 0.11 + 0.94 * s * (1 - (floors - 1) / (floors + 1)) * 0.62;
  // Shachihoko dourados na cumeeira
  for (const side of [-1, 1]) b.beam([side * 0.13 * s, top - 0.02, 0], [side * 0.19 * s, top + 0.13, 0], 0.045, GOLD);
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.4, 0.17, m.stone, { inset: 0.015, course: 0.07, block: 0.13, vary: 0.4 });
  b.box(0, h * 0.4, 0, length, h * 0.5, 0.08, m.wall);
  b.spread(Math.max(2, Math.round(length / 0.24)), length - 0.16, (x, i) => b.box(x, h * 0.56, 0.036, i % 2 ? 0.035 : 0.05, i % 2 ? 0.08 : 0.05, 0.016, DARK));
  b.at(0, h * 0.9, 0, QUARTER, () => b.gable(0, 0, 0, 0.22, length + 0.02, 0.09, m.roof, { spacing: 0.07, rim: 0.02 }));
}

function torii({ b }: Ctx, w: number, h: number, color: Rgb = VERMILION): void {
  for (const s of [-1, 1]) {
    b.cylinder(s * w * 0.36, 0, 0, w * 0.05, h * 0.9, color, 8, w * 0.042);
    b.cylinder(s * w * 0.36, 0, 0, w * 0.06, h * 0.08, DARK, 8);
  }
  b.box(0, h * 0.68, 0, w * 0.86, h * 0.07, w * 0.06, color);
  b.box(0, h * 0.75, 0, w * 0.07, h * 0.12, w * 0.05, color);
  b.box(0, h * 0.86, 0, w * 0.96, h * 0.07, w * 0.09, color);
  b.box(0, h * 0.93, 0, w * 1.02, h * 0.05, w * 0.13, DARK);
  for (const s of [-1, 1]) b.beam([s * w * 0.46, h * 0.95, 0], [s * w * 0.6, h * 1.03, 0], w * 0.09, DARK);
}

const flag: Style["flag"] = (c, x, z, h) => {
  // Nobori: faixa alta e estreita com o mon do clã
  const { b, primary, accent } = c;
  b.cylinder(x, 0, z, 0.022, h, DARK, 6, 0.018);
  b.beam([x, h - 0.03, z], [x + 0.2, h - 0.03, z], 0.018, DARK);
  b.box(x + 0.11, h - 0.68, z, 0.17, 0.64, 0.016, primary);
  b.cylinder(x, h, z, 0.03, 0.05, GOLD, 6);
  const disc = (r: number) => Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(i * 0.628) * r, Math.sin(i * 0.628) * r]);
  b.plate(disc(0.065), x + 0.11, h - 0.18, z + 0.018, 0.01, accent);
  for (const y of [0.36, 0.5]) b.box(x + 0.11, h - y - 0.06, z + 0.004, 0.17, 0.05, 0.016, accent);
};

/** Lanterna de pedra. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0, () => {
  const stone = tint(m.stone, 1.4);
  b.lathe(0, 0, 0, [[0.16, 0], [0.12, 0.06], [0.05, 0.08], [0.045, 0.28], [0.13, 0.33], [0.13, 0.36]], stone, 6);
  b.box(0, 0.36, 0, 0.14, 0.12, 0.14, [1, 0.66, 0.2]);
  corners(0.14, 0.14, (px, pz) => b.box(px, 0.36, pz, 0.03, 0.12, 0.03, stone));
  b.lathe(0, 0.48, 0, [[0.2, 0], [0.18, 0.03], [0.05, 0.1], [0.03, 0.13], [0.05, 0.16], [0, 0.21]], stone, 6);
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b } = c;
  b.masonry(0, 0, 0, r * 2.4, h * 0.46, r * 2.4, c.m.stone, { inset: r * 0.2, course: 0.075, block: 0.13, vary: 0.4 });
  storey(c, h * 0.46, r * 1.9, r * 1.8, h * 0.28);
  storey(c, h * 0.8, r * 1.4, r * 1.3, h * 0.18, true);
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  for (const s of [-1, 1]) b.box(s * w * 0.36, 0, 0, w * 0.16, h * 0.58, 0.24, m.column);
  b.box(0, 0, 0, w * 0.56, h * 0.5, 0.1, tint(WOOD, 1.2));
  for (const x of [-0.18, 0, 0.18]) b.box(x * w, 0, 0.052, 0.022, h * 0.5, 0.016, m.trim);
  b.box(0, h * 0.5, 0, w * 0.9, h * 0.1, 0.26, m.column);
  storey(c, h * 0.6, w * 0.94, 0.28, h * 0.26, true);
}

/** Pagode de `floors` andares, com o mastro de anéis. */
function pagoda(c: Ctx, size: number, floors: number, rise: number): number {
  const { b, m } = c;
  let y = 0;
  for (let i = 0; i < floors; i++) {
    const s = size * (1 - i * 0.11);
    b.at(0, y, 0, 0, () => {
      b.box(0, 0, 0, s, rise * 0.7, s, m.wall);
      b.faces(s, s, (length) => {
        b.spread(4, length, (x) => b.box(x, 0, 0.004, 0.03, rise * 0.7, 0.03, VERMILION));
        b.box(0, rise * 0.05, 0.004, length * 0.28, rise * 0.52, 0.018, i ? PAPER : DARK);
        b.box(0, rise * 0.6, 0.01, length + 0.05, rise * 0.1, 0.05, VERMILION);
        if (i) b.box(0, 0.0, 0.04, length + 0.08, 0.02, 0.07, VERMILION);
      });
      b.curvedRoof(0, rise * 0.7, 0, s + size * 0.62, s + size * 0.62, rise * (i === floors - 1 ? 0.62 : 0.3), i === floors - 1 ? 0.01 : s * 0.4, m.roof, m.trim, 0.07);
    });
    y += rise;
  }
  b.cylinder(0, y + rise * 0.26, 0, 0.016, size * 0.9, BRONZE, 6);
  for (let i = 0; i < 6; i++) b.cylinder(0, y + rise * 0.4 + i * size * 0.1, 0, 0.055 - i * 0.004, 0.02, GOLD, 9);
  return y;
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => roundTree(c.b, x, z, k, SAKURA) }, {
  turret, gate, keep: (c) => tenshu(c, 1, 3),
});

export const japao: Style = {
  palettes: [
    { wall: [0.5, 0.35, 0.18], stone: [0.36, 0.34, 0.3], trim: [0.3, 0.19, 0.08], column: [0.22, 0.12, 0.05], roof: THATCH, paint: VERMILION },
    { wall: PLASTER, stone: [0.38, 0.37, 0.35], trim: [0.24, 0.17, 0.12], column: [0.17, 0.09, 0.045], roof: [0.2, 0.12, 0.07], paint: VERMILION },
    { wall: PLASTER, stone: [0.4, 0.4, 0.39], trim: [0.5, 0.52, 0.54], column: [0.12, 0.07, 0.045], roof: [0.13, 0.15, 0.18], paint: VERMILION },
    { wall: [0.92, 0.91, 0.88], stone: [0.44, 0.43, 0.41], trim: [0.66, 0.68, 0.7], column: [0.09, 0.06, 0.05], roof: [0.17, 0.2, 0.25], paint: VERMILION },
  ],
  crop: "rice",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    c.b.masonry(0, 0, 0, 1.5, 0.08, 1.04, c.m.stone, { inset: 0.02, vary: 0.36 });
    c.b.at(0, 0.08, 0, 0, () => {
      body(c, 1.24, 0.74, 0.44);
      eaves(c, 0.44, 1.66, 1.14, 0.46, 0.46);
    });
  },
  shed(c, w, d, h) {
    const { b, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.03));
    b.box(0, h - 0.05, 0, w, 0.04, d, primary);
    along(b, w, d, (long, short) => eaves(c, h, long + 0.24, short + 0.24, short * 0.36, (long - short) / 2 + short * 0.22));
  },
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale, SAKURA),
  cityCenter(c) {
    const { b, m } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.12, 2.46, m.stone, { vary: 0.4 });
    b.paving(0, 0.124, 0.3, 2.6, 1.6, [0.62, 0.57, 0.46], 0.2);
    b.at(0, 0.12, 0, 0, () => {
      // Palácio de residência (shinden) com alas ligadas por corredores
      b.at(-0.06, 0, -0.62, 0, () => {
        b.masonry(0, 0, 0, 1.9, 0.1, 1.1, m.stone, { inset: 0.02, vary: 0.36 });
        b.steps(0, 0, 0.53, 0.44, 0.1, 0.16, 3, m.trim);
        b.at(0, 0.1, 0, 0, () => {
          body(c, 1.6, 0.8, 0.46);
          eaves(c, 0.46, 2.06, 1.24, 0.22, 0.62);
          b.at(0, 0.6, 0, 0, () => {
            body(c, 1.06, 0.5, 0.26);
            eaves(c, 0.26, 1.44, 0.84, 0.36, 0.42);
          });
        });
      });
      b.at(1.02, 0, 0.0, 0, () => house(c, 0.44, 0.86, 0.5));
      b.at(-1.04, 0, 0.18, 0, () => house(c, 0.42, 0.66, 0.46));
      // Lago com ponte arqueada
      b.lathe(0.42, 0, 0.6, [[0.34, 0], [0.32, 0.03]], tint(m.stone, 0.9), 10);
      b.cylinder(0.42, 0.025, 0.6, 0.29, 0.012, WATER, 10);
      for (let i = 0; i < 6; i++) b.box(0.14 + i * 0.112, 0.03 + Math.sin((i / 5) * Math.PI) * 0.1, 0.6, 0.12, 0.028, 0.15, VERMILION);
      roundTree(b, 0.92, 0.82, 0.66, SAKURA);
      roundTree(b, -0.58, 0.72, 0.56, SAKURA);
      monument(c, -0.28, 0.5, 0.6);
    });
    b.at(0, 0, 1.2, 0, () => torii(c, 0.74, 0.8));
    flag(c, 0.9, 1.22, 1.3);
    flag(c, -1.16, 1.22, 1.3);
  },
  temple(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.78, 0.1, 1.78, m.stone, { vary: 0.4 });
    b.paving(0, 0.104, 0.3, 1.7, 1.1, [0.6, 0.55, 0.45], 0.2);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.36, 0, -0.34, 0, () => pagoda(c, 0.52, 5, 0.29));
      b.at(0.46, 0, -0.42, 0, () => house(c, 0.62, 0.54, 0.56));
      b.at(0.3, 0, 0.62, 0, () => torii(c, 0.56, 0.62));
      monument(c, -0.12, 0.5, 0.52);
      monument(c, 0.72, 0.5, 0.52);
      roundTree(b, -0.64, 0.56, 0.62, SAKURA);
    });
    flag(c, -0.34, 0.84, 1.0);
  },
  library(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.8, 0.09, 1.8, m.stone, { vary: 0.4 });
    b.at(0, 0.09, 0, 0, () => {
      b.at(-0.22, 0, -0.46, 0, () => {
        house(c, 1.16, 0.66, 0.6);
        b.at(0, 0.62, 0, 0, () => storey(c, 0, 0.62, 0.36, 0.24, true));
      });
      b.at(0.6, 0, -0.5, 0, () => pagoda(c, 0.32, 3, 0.26));
      // Jardim seco: areia rastelada e pedras
      b.box(-0.24, 0, 0.44, 1.12, 0.03, 0.62, m.trim);
      b.box(-0.24, 0.02, 0.44, 1.04, 0.02, 0.54, [0.8, 0.76, 0.66]);
      for (let i = 0; i < 6; i++) b.box(-0.24, 0.04, 0.22 + i * 0.09, 1.0, 0.006, 0.016, [0.6, 0.56, 0.47]);
      for (const [x, z, h] of [[-0.5, 0.4, 0.17], [-0.4, 0.5, 0.1], [0.06, 0.34, 0.12]]) b.lathe(x, 0.03, z, [[0.08, 0], [0.06, h * 0.6], [0, h]], [0.24, 0.26, 0.24], 6);
      bush(b, 0.12, 0.03, 0.46, 0.06);
      roundTree(b, 0.66, 0.4, 0.62, SAKURA);
    });
    flag(c, 0.62, 0.84, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.1, 1.64, m.stone, { vary: 0.4 });
    b.at(0, 0.1, -0.32, 0, () => {
      // Depósito de sutras (kura) de dois andares
      b.masonry(0, 0, 0, 1.56, 0.12, 0.94, m.stone, { inset: 0.02, vary: 0.4 });
      b.at(0, 0.12, 0, 0, () => {
        body(c, 1.34, 0.7, 0.5);
        b.at(0, 0, 0.36, 0, () => {
          for (const s of [-1, 1]) shelves(c, s * 0.42, 0.04, 0, 0.4, 0.36, m.column);
          b.opening(0, 0, 0.01, 0.2, 0.38, DARK, m.column);
        });
        eaves(c, 0.5, 1.76, 1.12, 0.18, 0.6);
        b.at(0, 0.62, 0, 0, () => storey(c, 0, 0.98, 0.48, 0.28, true));
      });
    });
    monument(c, -0.64, 0.62, 0.62);
    openBook(b, 0.46, 0.72, m.stone, primary);
    roundTree(b, -0.24, 0.72, 0.46, SAKURA);
    flag(c, 0.8, 0.5, 1.05);
  },
  tower(c) {
    const { b, age } = c;
    ishigaki(c, 0.86, 0.86, 0.6);
    storey(c, 0.6, 0.6, 0.58, 0.34);
    storey(c, 1.04, 0.44, 0.42, 0.28, true);
    b.at(0, 0, 0.34, 0, () => b.opening(0, 0, 0.06, 0.16, 0.3, DARK, c.m.column));
    finial(b, 0, 1.56, 0, 0.12);
    if (age === 2) brazier(b, 0.34, 0.6, 0.34, 0.16);
  },
  palace(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 3.72, 0.14, 3.72, m.stone, { vary: 0.4, inset: 0.02 });
    b.paving(0, 0.145, 0, 3.58, 3.58, [0.62, 0.57, 0.46], 0.24);
    const royal: Ctx = age >= 1 ? { ...c, m: { ...m, trim: GOLD } } : c;
    b.at(0, 0.14, 0, 0, () => {
      b.at(0, 0, -1.72, 0, () => wall(c, 3.4, 0.52));
      b.at(-1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.52));
      b.at(1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.36));
      for (const s of [-1, 1]) b.at(s * 1.16, 0, 1.7, 0, () => wall(c, 1.1, 0.36));
      // Fosso e a torre principal, entre dois torreões
      b.box(0, 0, -0.78, 2.98, 0.04, 1.72, m.trim);
      b.box(0, 0.02, -0.78, 2.86, 0.03, 1.6, WATER);
      b.at(0, 0.02, -0.82, 0, () => {
        b.at(-0.06, 0, 0, 0, () => tenshu(royal, 1.36, 4));
        for (const s of [-1, 1]) b.at(s * 1.16, 0, 0.2, 0, () => turret(royal, 1.14, 0.24));
      });
      for (let i = 0; i < 4; i++) b.box(0, 0.04 + Math.sin(((i + 0.5) / 4) * Math.PI) * 0.07, 0.0 + i * 0.09, 0.34, 0.03, 0.1, VERMILION);
      // Pavilhões, jardim e pagode
      b.at(1.18, 0, 0.72, 0, () => house(c, 0.86, 0.72, 0.6));
      b.at(-1.26, 0, 0.72, 0, () => pagoda(c, 0.46, 3, 0.32));
      pool(b, -0.52, 0.9, 0.62, 0.42, tint(m.stone, 1.1));
      for (const [x, z, k] of [[-1.44, 1.34, 0.8], [1.42, 1.38, 0.8], [0.52, 0.72, 0.62]]) roundTree(b, x, z, k, SAKURA);
      monument(c, -0.3, 1.24, 0.9);
      monument(c, 0.3, 1.24, 0.9);
      b.at(0, 0, 1.62, 0, () => gate(royal, 0.96, 0.78));
      for (const s of [-1, 1]) flag(c, s * 0.76, 1.74, 1.5);
      b.at(0.9, 0, 1.3, 0, () => gallery(c, japao, 0.5, 3, 0.4, 0.028));
    });
  },
};
