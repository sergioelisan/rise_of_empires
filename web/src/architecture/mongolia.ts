// Mongólia: iurtas (gers) de feltro branco com faixas bordadas, ovoos, carros-tenda, estandartes de crina e, com
// o império, os salões de tijolo e telha verde de Caracórum entre estupas brancas.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { beast, brazier, bush, DARK, GOLD, roundShield, roundTree, wheel, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, around, corners, finial, gallery, IVORY, standard } from "./parts";

const FELT: Rgb = [0.84, 0.8, 0.7];
const SKY: Rgb = [0.05, 0.3, 0.55];
const STEPPE: Rgb = [0.14, 0.2, 0.05];
const TILE: Rgb = [0.03, 0.22, 0.14];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.cylinder(x, y, z, r * 1.5, h * 0.06, m.stone, 8);
  b.cylinder(x, y + h * 0.06, z, r, h * 0.94, m.column, 8);
  b.cylinder(x, y + h * 0.42, z, r * 1.12, h * 0.08, GOLD, 8);
  b.box(x, y + h * 0.9, z, r * 3.4, h * 0.1, r * 3, m.paint);
};

/** Iurta redonda, com a porta pintada em +Z. */
function ger(c: Ctx, r: number, h: number, rich = c.age >= 1): void {
  const { b, m, primary, accent } = c;
  b.cylinder(0, 0, 0, r * 1.03, h * 0.05, m.stone, 18);
  b.cylinder(0, h * 0.05, 0, r, h * 0.5, m.wall, 18);
  for (const t of [0.12, 0.44]) b.cylinder(0, h * t, 0, r * 1.015, h * 0.045, rich ? primary : m.trim, 18);
  b.lathe(0, h * 0.54, 0, [[r * 1.08, 0], [r * 1.06, h * 0.04], [r * 0.6, h * 0.3], [r * 0.24, h * 0.42]], m.wall, 18, 0.94);
  b.lathe(0, h * 0.535, 0, [[r * 1.09, 0], [r * 1.09, h * 0.035]], rich ? accent : m.trim, 18);
  if (rich) around(b, 9, (i) => b.beam([0, h * 0.6, r * 1.02], [0, h * 0.93, r * 0.36], r * 0.075, i % 2 ? primary : accent));
  // Coroa da chaminé
  b.cylinder(0, h * 0.95, 0, r * 0.25, h * 0.05, m.trim, 12);
  b.cylinder(0, h, 0, r * 0.14, h * 0.03, DARK, 10);
  b.at(0, 0, r * 0.97, 0, () => {
    b.opening(0, 0, 0, r * 0.42, h * 0.42, m.paint, m.trim, 0.025);
    b.box(0, h * 0.02, 0.026, 0.012, h * 0.4, 0.012, GOLD);
  });
}

/** Salão de tijolo com telhado de telhas curvas, dos tempos de Caracórum. */
function hall(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w + 0.08, h * 0.14, d + 0.08, m.stone);
  b.masonry(0, h * 0.14, 0, w, h * 0.72, d, m.column, { course: 0.05, block: 0.11 });
  b.faces(w, d, (length, front) => {
    b.spread(Math.max(2, Math.round(length / 0.28)), length, (x) => b.box(x, h * 0.14, 0.006, 0.045, h * 0.72, 0.03, m.paint));
    b.spread(Math.max(1, Math.round(length / 0.36)), length * 0.62, (x) => {
      if (!front || Math.abs(x) > 0.14) b.opening(x, h * 0.36, 0, 0.1, h * 0.28, DARK, GOLD, 0.016);
    });
    if (front) b.opening(0, h * 0.14, 0, 0.19, h * 0.46, DARK, m.paint, 0.03);
  });
  b.box(0, h * 0.86, 0, w + 0.05, h * 0.08, d + 0.05, primary);
  b.box(0, h * 0.94, 0, w + 0.07, h * 0.06, d + 0.07, GOLD);
  along(b, w, d, (long, short) => b.curvedRoof(0, h, 0, long + 0.26, short + 0.26, short * 0.44, (long - short) / 2 + short * 0.2, c.age >= 2 ? TILE : m.roof, GOLD, 0.1));
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b } = c;
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  if (c.age >= 2 && long > short * 1.9) return hall(c, w, d, h * 0.8);
  // Uma iurta, ou várias em fila nos terrenos compridos
  const count = Math.max(1, Math.round(long / short));
  const r = Math.min(short / 2, long / count / 2) * 0.98;
  b.spread(count, long - r * 2, (at) => b.at(w >= d ? at : 0, 0, w >= d ? 0 : at, 0, () => ger(c, r, Math.max(h * 1.05, r * 1.3))));
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.74, 0.13, m.wall, { vary: 0.12 });
  b.box(0, h * 0.74, 0, length, 0.03, 0.17, m.column);
  // Estupinhas no alto do muro, como em Erdene Zuu
  b.spread(Math.max(2, Math.round(length / 0.34)), length - 0.14, (x) => {
    b.box(x, h * 0.74, 0, 0.12, h * 0.12, 0.12, IVORY);
    b.lathe(x, h * 0.86, 0, [[0.05, 0], [0.06, 0.05], [0.02, 0.09], [0.014, 0.17], [0, 0.2]], IVORY, 7);
  });
}

const flag: Style["flag"] = (c, x, z, h) => {
  // Sülde: estandarte de crina de cavalo com o pano atrás
  standard(c, x, z, h, () => {
    const { b, accent } = c;
    b.beam([-0.07, 0, 0], [0.07, 0, 0], 0.03, accent);
    for (const s of [-1, 1]) b.beam([s * 0.07, -0.07, 0], [s * 0.07, 0.07, 0], 0.03, accent);
  }, { w: 0.28, tall: 0.26, tails: true });
  const { b } = c;
  b.cylinder(x, h - 0.06, z, 0.08, 0.03, GOLD, 9);
  for (let i = 0; i < 7; i++) b.beam([x + Math.cos(i * 0.9) * 0.065, h - 0.05, z + Math.sin(i * 0.9) * 0.065], [x + Math.cos(i * 0.9) * 0.085, h - 0.27, z + Math.sin(i * 0.9) * 0.085], 0.024, i % 2 ? DARK : tint(DARK, 2));
};

/** Ovoo: monte de pedras com fitas azuis. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0, () => {
  for (const [r, y, n] of [[0.17, 0.05, 7], [0.1, 0.15, 5], [0.03, 0.24, 3]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + y * 9;
    b.addFacetedCrown(v3(Math.cos(a) * r, y, Math.sin(a) * r), 0.085, 0.07, a, tint(m.stone, 0.9 + 0.15 * (i % 3)));
  }
  b.beam([0, 0.2, 0], [0, 0.64, 0], 0.03, tint(WOOD, 1.5));
  for (let i = 0; i < 5; i++) b.beam([0, 0.6 - i * 0.05, 0], [Math.cos(i * 1.3) * 0.15, 0.36 - i * 0.03, Math.sin(i * 1.3) * 0.15], 0.028, i % 2 ? SKY : tint(SKY, 1.5));
}, scale);

/** Estupa branca (suburgan). */
function stupa({ b, m }: Ctx, s: number): void {
  b.masonry(0, 0, 0, 0.42 * s, 0.16 * s, 0.42 * s, IVORY, { vary: 0.08 });
  b.box(0, 0.16 * s, 0, 0.34 * s, 0.05 * s, 0.34 * s, m.paint);
  b.lathe(0, 0.21 * s, 0, [[0.12 * s, 0], [0.17 * s, 0.14 * s], [0.13 * s, 0.22 * s], [0.05 * s, 0.25 * s]], IVORY, 12);
  b.lathe(0, 0.46 * s, 0, [[0.055 * s, 0], [0.025 * s, 0.26 * s]], GOLD, 8, 0.8);
  b.cylinder(0, 0.72 * s, 0, 0.055 * s, 0.02 * s, GOLD, 9);
  finial(b, 0, 0.73 * s, 0, 0.14 * s);
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.1, h * 0.66, r * 2.1, c.age ? m.wall : m.stone, { inset: 0.02, vary: 0.14 });
  b.box(0, h * 0.52, 0, r * 2.12, 0.04, r * 2.12, primary);
  b.at(0, h * 0.66, 0, 0, () => ger(c, r * 1.05, h * 0.42, true));
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h * 0.6, 0.3, m.column, { course: 0.05, block: 0.11 });
  b.at(0, 0, 0.15, 0, () => {
    b.arch(0, 0, 0, w * 0.3, h * 0.5, DARK, GOLD, 0.03);
    for (const s of [-1, 1]) roundShield(b, s * w * 0.34, h * 0.32, 0, 0.07, c.primary, c.accent);
  });
  b.at(0, h * 0.6, 0, 0, () => hall({ ...c, age: Math.max(2, c.age) }, w * 0.72, 0.22, h * 0.36));
}

/** Tenda real sobre carro, puxada por bois. */
function tentCart(c: Ctx, x: number, z: number, yaw: number, s: number): void {
  const { b } = c;
  b.at(x, 0, z, yaw, () => {
    b.box(0, 0.2, 0, 0.66, 0.05, 0.6, tint(WOOD, 1.4));
    for (const side of [-1, 1]) for (const px of [-0.2, 0.2]) wheel(b, px, 0.15, side * 0.33, 0.15, tint(WOOD, 1.1));
    b.at(0, 0.25, 0, 0, () => ger(c, 0.29, 0.48, true));
    for (const side of [-1, 1]) {
      b.beam([0.3, 0.22, side * 0.1], [0.72, 0.24, side * 0.1], 0.025, WOOD);
      beast(b, 0.68, 0, side * 0.16, 0.42, [0.2, 0.12, 0.07], { yaw: QUARTER });
    }
  }, s);
}

/** Grande tenda real (orda), de vários mastros. */
function orda(c: Ctx, r: number, h: number): void {
  const { b, m, primary, accent } = c;
  b.cylinder(0, 0, 0, r * 1.12, 0.07, m.stone, 24);
  b.at(0, 0.07, 0, 0, () => {
    ger(c, r, h, true);
    b.at(0, h * 0.86, 0, 0, () => {
      b.cylinder(0, 0, 0, r * 0.44, h * 0.16, primary, 16);
      b.lathe(0, h * 0.16, 0, [[r * 0.52, 0], [r * 0.3, h * 0.12], [r * 0.06, h * 0.32]], IVORY, 16, 0.92);
      finial(b, 0, h * 0.46, 0, h * 0.26);
    });
    // Alpendre bordado
    b.spread(2, r * 0.8, (x) => column(c, x, 0, r * 1.22, h * 0.5, 0.035));
    for (let i = 0; i < 6; i++) b.box((i - 2.5) * r * 0.17, h * 0.5, r * 1.1, r * 0.17, 0.03, r * 0.4, i % 2 ? primary : accent);
  });
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => roundTree(c.b, x, z, k, STEPPE) }, {
  turret, gate,
  keep(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 1.5, 0.26, 1.18, m.stone, { inset: 0.03 });
    b.steps(0, 0, 0.57, 0.36, 0.26, 0.24, 4, m.trim);
    b.at(0, 0.26, 0, 0, () => {
      if (age < 2) orda(c, 0.46, 0.86);
      else {
        hall(c, 1.16, 0.74, 0.5);
        b.at(0, 0.66, 0, 0, () => hall(c, 0.72, 0.42, 0.34));
      }
    });
  },
});

export const mongolia: Style = {
  palettes: [
    { wall: [0.66, 0.58, 0.44], stone: [0.34, 0.3, 0.24], trim: [0.42, 0.26, 0.12], column: [0.36, 0.17, 0.08], roof: [0.4, 0.3, 0.17], paint: [0.56, 0.16, 0.05] },
    { wall: FELT, stone: [0.38, 0.35, 0.3], trim: [0.56, 0.3, 0.1], column: [0.42, 0.16, 0.08], roof: [0.3, 0.13, 0.07], paint: [0.62, 0.14, 0.04] },
    { wall: [0.88, 0.85, 0.77], stone: [0.42, 0.4, 0.36], trim: [0.7, 0.42, 0.1], column: [0.46, 0.15, 0.08], roof: TILE, paint: [0.6, 0.08, 0.04] },
    { wall: [0.9, 0.88, 0.82], stone: [0.46, 0.44, 0.4], trim: [0.8, 0.54, 0.12], column: [0.5, 0.16, 0.08], roof: TILE, paint: [0.03, 0.24, 0.42] },
  ],
  crop: "wheat",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    orda(c, 0.5, 0.82);
    c.b.at(-0.76, 0, 0.3, 0, () => ger(c, 0.24, 0.4));
  },
  shed(c, w, d, h) {
    const { b, m, primary, accent } = c;
    corners(w - 0.1, d - 0.1, (x, z) => b.cylinder(x, 0, z, 0.026, h, m.column, 7));
    // Toldo de feltro com lambrequim
    b.hip(0, h, 0, w + 0.14, d + 0.14, Math.min(w, d) * 0.42, m.wall, 0);
    b.faces(w + 0.14, d + 0.14, (length) => b.spread(Math.round(length / 0.1), length - 0.09, (x, i) => b.plate([[-0.045, 0], [0, -0.07], [0.045, 0]], x, h + 0.01, 0.004, 0.012, i % 2 ? primary : accent)));
    finial(b, 0, h + Math.min(w, d) * 0.4, 0, 0.12);
  },
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale, STEPPE),
  cityCenter(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.08, 2.46, m.stone);
    b.paving(0, 0.084, 0.0, 2.62, 2.34, [0.3, 0.29, 0.13], 0.24);
    b.at(0, 0.08, 0, 0, () => {
      b.at(-0.1, 0, -0.52, 0, () => orda(c, 0.68, 1.06));
      b.at(0.92, 0, -0.7, 0, () => ger(c, 0.33, 0.54));
      b.at(-1.0, 0, -0.76, 0, () => ger(c, 0.29, 0.48));
      b.at(-0.98, 0, 0.12, 0, () => ger(c, 0.28, 0.46));
      if (age >= 2) b.at(0.98, 0, 0.0, 0, () => hall(c, 0.44, 0.6, 0.44));
      else b.at(1.0, 0, -0.02, 0, () => ger(c, 0.27, 0.44));
      tentCart(c, 0.62, 0.74, 0.25, 0.8);
      monument(c, -0.62, 0.78, 0.8);
      brazier(b, 0.06, 0, 0.62, 0.26);
      beast(b, -0.2, 0, 0.92, 0.44, [0.36, 0.2, 0.1], { yaw: 1.2 });
    });
    flag(c, 0.34, 0.32, 1.35);
    flag(c, -1.2, 1.16, 1.25);
  },
  temple(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 1.78, 0.12, 1.78, m.stone);
    b.at(0, 0.12, 0, 0, () => {
      b.at(0, 0, -0.28, 0, () => {
        if (age < 2) orda(c, 0.5, 0.9);
        else {
          hall(c, 1.12, 0.82, 0.5);
          b.at(0, 0.7, 0, 0, () => hall(c, 0.68, 0.46, 0.34));
        }
      });
      for (const s of [-1, 1]) {
        b.at(s * 0.66, 0, 0.56, 0, () => stupa(c, 1));
        b.at(s * 0.7, 0, -0.66, 0, () => stupa(c, 0.8));
      }
      monument(c, 0, 0.62, 0.6);
    });
    flag(c, 0.26, 0.84, 1.0);
  },
  library(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 1.8, 0.1, 1.8, m.stone);
    b.paving(0, 0.104, 0.3, 1.7, 1.1, tint(m.stone, 1.15), 0.2);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.24, 0, -0.44, 0, () => (age >= 2 ? hall(c, 1.12, 0.66, 0.6) : orda(c, 0.42, 0.78)));
      // Observatório: torre redonda com o quadrante
      b.at(0.56, 0, -0.42, 0, () => {
        b.cylinder(0, 0, 0, 0.28, 0.7, m.wall, 14, 0.25);
        for (const y of [0.2, 0.5]) b.cylinder(0, y, 0, 0.285, 0.05, m.paint, 14);
        b.cylinder(0, 0.7, 0, 0.3, 0.04, m.trim, 14);
        b.beam([-0.1, 0.74, 0.1], [0.1, 1.04, -0.1], 0.04, GOLD);
        b.beam([0, 0.74, 0], [0, 0.92, 0], 0.04, GOLD);
      });
      b.at(-0.62, 0, 0.42, 0, () => ger(c, 0.25, 0.42));
      monument(c, 0.42, 0.42, 0.62);
      for (const x of [-0.12, 0]) bush(b, x, 0, 0.62, 0.07, STEPPE);
    });
    flag(c, 0.76, 0.82, 1.0);
  },
  archive(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.12, 1.64, m.stone);
    b.steps(0, 0, 0.77, 0.6, 0.12, 0.12, 3, m.trim);
    b.at(0, 0.12, -0.3, 0, () => {
      if (age >= 2) hall(c, 1.4, 0.72, 0.6);
      else b.at(0, 0, 0, 0, () => ger(c, 0.52, 0.92, true));
      b.at(0, 0, age >= 2 ? 0.4 : 0.42, 0, () => {
        for (const s of [-1, 1]) shelves(c, s * 0.56, 0, 0, 0.34, 0.42, m.trim);
      });
      if (age < 2) for (const s of [-1, 1]) b.at(s * 0.68, 0, -0.16, 0, () => ger(c, 0.2, 0.38));
    });
    openBook(b, 0.5, 0.74, m.stone, primary);
    b.at(-0.66, 0.1, 0.62, 0, () => stupa(c, 0.72));
    flag(c, 0.82, 0.46, 1.05);
  },
  tower(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 0.84, 0.16, 0.84, m.stone, { inset: 0.02 });
    b.masonry(0, 0.16, 0, 0.68, 0.84, 0.68, age ? m.wall : m.stone, { inset: 0.05, vary: 0.14 });
    b.at(0, 0.16, 0.32, 0, () => b.arch(0, 0, 0.01, 0.17, 0.34, DARK, m.trim));
    b.box(0, 0.72, 0, 0.64, 0.06, 0.64, primary);
    b.box(0, 1.0, 0, 0.74, 0.05, 0.74, m.column);
    corners(0.64, 0.64, (x, z) => b.box(x, 1.05, z, 0.08, 0.1, 0.08, m.wall));
    b.at(0, 1.05, 0, 0, () => (age >= 2 ? hall(c, 0.44, 0.42, 0.4) : ger(c, 0.26, 0.5, true)));
    flag(c, 0.3, 0.3, 1.62);
  },
  palace(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 3.72, 0.14, 3.72, m.stone, { inset: 0.02 });
    b.paving(0, 0.145, 0, 3.58, 3.58, tint(m.stone, 1.18));
    b.at(0, 0.14, 0, 0, () => {
      b.at(0, 0, -1.72, 0, () => wall(c, 3.4, 0.5));
      b.at(-1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.5));
      b.at(1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.36));
      for (const s of [-1, 1]) b.at(s * 1.14, 0, 1.7, 0, () => wall(c, 1.14, 0.36));
      // Palácio dos Dez Mil Anos: salão em três alturas, com a tenda dourada no meio
      b.at(0, 0, -0.76, 0, () => {
        b.masonry(0, 0, 0, 2.8, 0.26, 1.7, m.stone, { inset: 0.03 });
        b.steps(0, 0, 0.82, 0.62, 0.26, 0.3, 5, m.trim);
        b.at(0, 0.26, -0.04, 0, () => {
          const court: Ctx = { ...c, age: Math.max(2, age) };
          for (const s of [-1, 1]) b.at(s * 0.98, 0, 0, 0, () => hall(court, 0.66, 1.1, 0.56));
          hall(court, 1.3, 1.26, 0.66);
          b.at(0, 0, 0.74, 0, () => gallery(c, mongolia, 1.2, 6, 0.54, 0.036));
          b.at(0, 1.0, 0, 0, () => {
            b.cylinder(0, -0.1, 0, 0.56, 0.12, primary, 20);
            ger({ ...c, m: { ...m, wall: GOLD } }, 0.5, 0.74, true);
            finial(b, 0, 0.74, 0, 0.3);
          });
        });
      });
      // Árvore de prata de Caracórum, que servia bebidas aos convidados
      b.at(0, 0, 0.82, 0, () => {
        const silver: Rgb = [0.62, 0.65, 0.7];
        b.cylinder(0, 0, 0, 0.3, 0.08, m.trim, 14);
        b.cylinder(0, 0.08, 0, 0.05, 0.5, silver, 8, 0.03);
        around(b, 7, (i) => {
          b.beam([0, 0.34 + (i % 3) * 0.08, 0.02], [0, 0.56 + (i % 3) * 0.08, 0.24], 0.032, silver);
          b.addFacetedCrown(v3(0, 0.6 + (i % 3) * 0.08, 0.26), 0.07, 0.05, i, tint(silver, 1.2));
        });
        b.beam([0, 0.56, 0], [0, 0.8, 0], 0.045, GOLD);
      });
      for (const s of [-1, 1]) {
        b.at(s * 1.28, 0, 0.6, 0, () => ger(c, 0.33, 0.56, true));
        b.at(s * 1.42, 0, 1.36, 0, () => stupa(c, 1.1));
        beast(b, s * 0.74, 0, 1.3, 0.56, [0.5, 0.42, 0.34], { yaw: -s * 0.6 });
        flag(c, s * 0.8, 1.72, 1.5);
      }
      b.at(0, 0, 1.62, 0, () => gate(c, 1.0, 0.86));
    });
  },
};
