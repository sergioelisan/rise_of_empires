// Vikings: casas longas de tábuas com telhado de relva ou de telhas de madeira, cumeeiras de dragão, igreja de
// aduelas em andares, paliçadas e pedras rúnicas.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { barrel, brazier, bush, cypress, DARK, GOLD, roundShield, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, corners, finial, gallery, ridge, standard } from "./parts";

const TAR: Rgb = [0.1, 0.06, 0.035];
const TURF: Rgb = [0.14, 0.23, 0.05];
const RUNE: Rgb = [0.55, 0.08, 0.04];

/** Parede de tábuas em pé, com esteios nos cantos. */
function planks({ b, m }: Ctx, w: number, d: number, h: number): void {
  b.box(0, 0, 0, w, h, d, m.wall);
  b.faces(w, d, (length) => b.spread(Math.max(3, Math.round(length / 0.085)), length - 0.05, (x, i) => b.box(x, 0, 0.004, 0.06, h, 0.016, tint(m.wall, i % 2 ? 1.28 : 0.82))));
  corners(w, d, (x, z) => b.cylinder(x, 0, z, 0.035, h, m.column, 7));
}

/** Telhado íngreme com as empenas cruzadas em cabeças de dragão. */
function roof({ b, m, age, primary }: Ctx, y: number, w: number, d: number, h: number): void {
  ridge(b, y, w, d, h, m.roof, { spacing: age ? 0.085 : 0, front: age >= 2 ? m.paint : m.wall, trim: m.trim, rim: 0.045 });
  along(b, w, d, (long, short) => {
    for (const s of [-1, 1]) {
      const [x, top] = [(s * long) / 2, y + h];
      for (const k of [-1, 1]) b.beam([x, top - 0.02, k * 0.02], [x + s * 0.05, top + 0.16, k * -0.08], 0.035, m.trim);
      b.beam([x, top + 0.02, 0], [x + s * 0.14, top + 0.14, 0], 0.05, m.trim);
      b.beam([x + s * 0.12, top + 0.13, 0], [x + s * 0.22, top + 0.09, 0], 0.04, primary);
    }
    if (age === 0) b.spread(Math.round(long / 0.3), long * 0.8, (x, i) => bush(b, x, y + h * 0.62, (i % 2 ? 1 : -1) * short * 0.16, 0.045, tint(TURF, 1.5)));
  });
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary, accent } = c;
  b.masonry(0, 0, 0, w + 0.06, h * 0.12, d + 0.06, m.stone, { course: 0.05, block: 0.12 });
  b.at(0, h * 0.12, 0, 0, () => {
    const tall = h * 0.7;
    planks(c, w, d, tall);
    b.faces(w, d, (length, front) => {
      if (front) {
        b.opening(0, 0, 0, Math.min(0.17, w * 0.3), tall * 0.82, DARK, m.trim);
        if (length > 0.6) for (const s of [-1, 1]) roundShield(b, s * length * 0.32, tall * 0.55, 0, Math.min(0.09, tall * 0.22), s > 0 ? primary : accent, m.trim);
      } else b.spread(Math.max(1, Math.round(length / 0.45)), length * 0.5, (x) => b.opening(x, tall * 0.42, 0, 0.08, tall * 0.28, DARK, m.trim, 0.02));
    });
    b.box(0, tall - 0.02, 0, w + 0.06, 0.05, d + 0.06, m.trim);
    roof(c, tall + 0.02, w + 0.2, d + 0.2, Math.min(w, d) * 0.66 + 0.06);
  });
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  // Paliçada de troncos apontados
  b.masonry(0, 0, 0, length, h * 0.2, 0.15, m.stone, { course: 0.06, block: 0.12 });
  const count = Math.round(length / 0.085);
  b.spread(count, length - 0.08, (x, i) => {
    const top = h * (0.92 + 0.07 * (i % 3));
    b.cylinder(x, 0, 0, 0.042, top, tint(WOOD, i % 2 ? 1.5 : 1.15), 6);
    b.lathe(x, top, 0, [[0.042, 0], [0, 0.08]], tint(WOOD, 2), 6);
  });
  b.box(0, h * 0.62, 0.045, length, 0.035, 0.025, tint(WOOD, 0.8));
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Corvo de Odin em bandeira franjada
  const { b, accent } = c;
  b.beam([-0.09, -0.02, 0], [0.07, 0.03, 0], 0.055, DARK);
  b.beam([0, 0, 0.004], [-0.05, 0.12, 0.004], 0.05, DARK);
  b.beam([0.07, 0.03, 0], [0.12, 0.01, 0], 0.025, accent);
}, { tall: 0.3, w: 0.32, tails: true });

/** Pedra rúnica pintada, com a serpente gravada. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.25, () => {
  b.lathe(0, 0, 0, [[0.22, 0], [0.16, 0.07]], tint(m.stone, 0.8), 8);
  const stone: [number, number][] = [[-0.16, 0], [0.16, 0], [0.18, 0.34], [0.1, 0.56], [-0.03, 0.62], [-0.15, 0.48]];
  b.slab(stone, 0, 0.03, 0.05, 0.1, tint(m.stone, 1.25), m.stone);
  const snake: [number, number][] = [[-0.09, 0.1], [0.1, 0.1], [0.12, 0.36], [0.02, 0.5], [-0.09, 0.4], [-0.08, 0.2], [0.04, 0.2], [0.03, 0.34]];
  snake.slice(1).forEach((p, i) => b.beam([snake[i][0], snake[i][1] + 0.03, 0.055], [p[0], p[1] + 0.03, 0.055], 0.026, RUNE));
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.1, h * 0.3, r * 2.1, m.stone, { inset: 0.015, course: 0.07, block: 0.13 });
  b.at(0, h * 0.3, 0, 0, () => planks(c, r * 1.8, r * 1.8, h * 0.52));
  b.box(0, h * 0.8, 0, r * 2.5, 0.04, r * 2.5, m.trim);
  corners(r * 2, r * 2, (x, z) => b.box(x, h * 0.8, z, 0.035, h * 0.26, 0.035, m.column));
  b.box(0, h * 0.84, 0, r * 2.4, h * 0.09, r * 2.4, primary);
  roof(c, h * 1.04, r * 2.9, r * 2.7, r * 1.9);
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  for (const s of [-1, 1]) {
    b.at(s * w * 0.4, 0, 0, 0, () => planks(c, w * 0.22, 0.24, h));
    b.beam([s * w * 0.4, h, 0.14], [s * w * 0.5, h + 0.2, 0.3], 0.06, m.trim);
    b.beam([s * w * 0.5, h + 0.19, 0.29], [s * w * 0.42, h + 0.24, 0.42], 0.05, GOLD);
  }
  b.opening(0, 0, 0, w * 0.52, h * 0.7, DARK, m.trim, 0.04);
  b.box(0, h * 0.7, 0, w * 0.6, h * 0.3, 0.2, m.wall);
  roof(c, h, w * 1.1, 0.42, 0.26);
}

function mead(c: Ctx, w: number, d: number, h: number): void {
  // Salão de hidromel: nave alta, alas mais baixas e escoras inclinadas
  const { b, m } = c;
  house(c, w, d, h * 0.62);
  b.at(0, h * 0.5, 0, 0, () => {
    planks(c, w * 0.78, d * 0.52, h * 0.42);
    b.at(0, 0, d * 0.26, 0, () => b.spread(4, w * 0.6, (x) => b.opening(x, h * 0.14, 0, 0.08, h * 0.18, [0.9, 0.5, 0.12], m.trim, 0.02)));
    roof(c, h * 0.42, w * 0.9, d * 0.68, d * 0.46);
  });
  b.spread(6, w - 0.1, (x) => b.beam([x, 0, d / 2 + 0.16], [x, h * 0.5, d / 2 + 0.02], 0.04, m.column));
}

/** Igreja de aduelas: telhados em andares, cada vez menores, até a flecha. */
function stave(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  const levels: [number, number, number][] = [[1, 0, 0.3], [0.72, 0.4, 0.2], [0.46, 0.72, 0.16], [0.26, 0.98, 0.12]];
  for (const [i, [k, y, tall]] of levels.entries()) b.at(0, y * h, 0, 0, () => {
    planks(c, w * k, w * k, tall * h);
    if (i < 3) b.faces(w * k, w * k, (length) => b.spread(3, length * 0.66, (x) => b.arch(x, tall * h * 0.2, 0, w * 0.07, tall * h * 0.6, DARK, i ? GOLD : m.trim, 0.016)));
    b.box(0, tall * h - 0.02, 0, w * k + 0.04, 0.035, w * k + 0.04, i % 2 ? primary : m.trim);
    if (i === 0) b.hip(0, tall * h, 0, w * 1.28, w * 1.28, h * 0.26, m.roof, 0.07);
    else roof(c, tall * h, w * k + 0.16, w * k + 0.16, h * 0.2);
  });
  b.lathe(0, h * 1.26, 0, [[w * 0.12, 0], [w * 0.04, h * 0.18], [0, h * 0.34]], m.roof, 8, 0.86);
  finial(b, 0, h * 1.58, 0, 0.16);
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => cypress(c.b, x, z, k) }, {
  turret, gate,
  keep(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.5, 0.22, 1.16, m.stone, { inset: 0.03 });
    b.steps(0, 0, 0.56, 0.4, 0.22, 0.24, 4, m.trim);
    b.at(0, 0.22, -0.04, 0, () => mead(c, 1.26, 0.8, 0.94));
  },
});

export const vikings: Style = {
  palettes: [
    { wall: [0.27, 0.16, 0.07], stone: [0.32, 0.31, 0.28], trim: [0.42, 0.27, 0.12], column: [0.2, 0.11, 0.05], roof: TURF, paint: RUNE },
    { wall: [0.33, 0.19, 0.08], stone: [0.35, 0.34, 0.32], trim: [0.5, 0.31, 0.12], column: [0.22, 0.12, 0.05], roof: [0.3, 0.2, 0.09], paint: RUNE },
    { wall: [0.2, 0.1, 0.045], stone: [0.36, 0.36, 0.36], trim: [0.52, 0.32, 0.11], column: TAR, roof: TAR, paint: [0.42, 0.24, 0.08] },
    { wall: [0.42, 0.075, 0.04], stone: [0.42, 0.42, 0.42], trim: [0.82, 0.78, 0.68], column: [0.7, 0.66, 0.56], roof: [0.12, 0.14, 0.16], paint: [0.62, 0.36, 0.07] },
  ],
  crop: "wheat",
  house, wall, flag, monument, ...fort,
  villageHall(c) {
    mead(c, 1.56, 0.8, 0.98);
  },
  shed(c, w, d, h) {
    const { b, m } = c;
    corners(w - 0.12, d - 0.12, (x, z) => b.cylinder(x, 0, z, 0.036, h, m.column, 7));
    for (const s of [-1, 1]) b.beam([(-w / 2) + 0.06, h - 0.02, s * (d / 2 - 0.06)], [w / 2 - 0.06, h - 0.02, s * (d / 2 - 0.06)], 0.045, m.trim);
    roof(c, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.5);
  },
  column({ b, m }, x, y, z, h, r) {
    b.cylinder(x, y, z, r * 1.5, h * 0.07, m.stone, 8);
    b.cylinder(x, y + h * 0.07, z, r, h * 0.93, m.column, 8);
    for (const t of [0.3, 0.6]) b.cylinder(x, y + h * t, z, r * 1.18, h * 0.04, m.trim, 8);
    b.box(x, y + h * 0.9, z, r * 3, h * 0.1, r * 3, m.trim);
  },
  tree: ({ b }, x, z, scale) => cypress(b, x, z, scale),
  cityCenter(c) {
    const { b, m, primary, accent } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.1, 2.46, m.stone);
    b.paving(0, 0.104, 0.5, 2.6, 1.2, [0.36, 0.26, 0.15], 0.2);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.06, 0, -0.62, 0, () => mead(c, 2.1, 0.92, 1.24));
      b.at(-1.02, 0, 0.46, 0, () => house(c, 0.46, 0.78, 0.46));
      // Barco-dragão puxado para terra
      b.at(0.82, 0.05, 0.56, -0.5, () => {
        b.loftX([[-0.52, 0.2, 0.03, 0.02], [-0.36, 0.11, 0.1, 0.1], [0, 0.08, 0.1, 0.15], [0.36, 0.11, 0.1, 0.1], [0.52, 0.22, 0.03, 0.02]], (r, k) => tint(WOOD, (r + k) % 2 ? 1.3 : 1.7), 8);
        for (const s of [-1, 1]) {
          b.beam([s * 0.48, 0.16, 0], [s * 0.62, 0.42, 0], 0.05, tint(WOOD, 1.6));
          b.spread(5, 0.5, (x, i) => b.at(x, 0.17, s * 0.13, s > 0 ? 0 : Math.PI, () => roundShield(b, 0, 0, 0, 0.055, i % 2 ? primary : accent, GOLD)));
        }
        b.beam([0.62, 0.41, 0], [0.72, 0.38, 0], 0.055, GOLD);
        b.cylinder(0, 0.1, 0, 0.022, 0.62, WOOD, 6);
        b.box(0, 0.6, 0, 0.03, 0.03, 0.42, tint(WOOD, 1.5));
      });
      monument(c, -0.36, 0.86, 0.8);
      brazier(b, 0.14, 0, 0.78, 0.26);
      barrel(b, -0.62, 0, 0.94, 0.2);
      barrel(b, 0.42, 0, 0.12, 0.2);
    });
    flag(c, 1.02, 1.14, 1.3);
    flag(c, -1.2, 1.18, 1.2);
  },
  temple(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.78, 0.1, 1.78, m.stone);
    b.at(-0.06, 0.1, -0.16, 0, () => stave(c, 0.86, 0.94));
    b.at(-0.06, 0.1, 0.44, 0, () => house(c, 0.4, 0.34, 0.36));
    monument(c, 0.66, 0.6, 0.72);
    monument(c, -0.68, 0.66, 0.56);
    cypress(b, 0.74, -0.68, 0.72);
    flag(c, 0.34, 0.82, 1.0);
  },
  library(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.8, 0.09, 1.8, m.stone);
    b.at(0, 0.09, 0, 0, () => {
      b.at(-0.24, 0, -0.42, 0, () => mead(c, 1.04, 0.62, 0.84));
      b.at(0.58, 0, -0.42, 0, () => turret(c, 1.02, 0.2));
      // Círculo de pedras da assembleia
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        b.lathe(0.1 + Math.cos(a) * 0.34, 0, 0.42 + Math.sin(a) * 0.26, [[0.06, 0], [0.05, 0.14], [0, 0.2]], tint(m.stone, 1.2), 5);
      }
      brazier(b, 0.1, 0, 0.42, 0.2);
      monument(c, -0.62, 0.52, 0.66);
    });
    flag(c, 0.76, 0.8, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.1, 1.64, m.stone);
    b.at(-0.1, 0.1, -0.34, 0, () => {
      mead(c, 1.4, 0.74, 1.0);
      for (const s of [-1, 1]) shelves(c, s * 0.42, 0.1, 0.39, 0.32, 0.36, m.trim);
    });
    b.at(0, 0.1, 0.34, 0, () => gallery(c, vikings, 0.9, 4, 0.5, 0.034));
    monument(c, -0.64, 0.68, 0.74);
    openBook(b, 0.52, 0.72, m.stone, primary);
    flag(c, 0.82, 0.44, 1.05);
  },
  tower(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 0.84, 0.14, 0.84, m.stone);
    b.at(0, 0.14, 0, 0, () => turret(c, 1.34, 0.3));
    b.at(0, 0.14, 0.34, 0, () => b.opening(0, 0, 0, 0.16, 0.32, DARK, m.trim));
    if (age === 2) brazier(b, 0.3, 0.14, 0.34, 0.2);
  },
  palace(c) {
    const { b, m, primary, accent } = c;
    b.masonry(0, 0, 0, 3.72, 0.2, 3.72, m.stone, { inset: 0.03 });
    b.paving(0, 0.205, 0, 3.56, 3.56, [0.4, 0.3, 0.18], 0.24);
    b.steps(0, 0, 1.84, 0.9, 0.2, 0.18, 4, m.trim);
    b.at(0, 0.2, 0, 0, () => {
      b.at(0, 0, -1.7, 0, () => wall(c, 3.4, 0.56));
      b.at(-1.7, 0, 0, QUARTER, () => wall(c, 3.4, 0.56));
      b.at(1.7, 0, 0, QUARTER, () => wall(c, 3.4, 0.36));
      // Salão real sobre terraço, com torre de aduelas em cada ponta
      b.at(0, 0, -0.74, 0, () => {
        b.masonry(0, 0, 0, 2.84, 0.18, 1.5, m.stone, { inset: 0.02 });
        b.steps(0, 0, 0.74, 0.8, 0.18, 0.22, 4, m.trim);
        b.at(0, 0.18, 0, 0, () => {
          mead(c, 2.0, 1.06, 1.6);
          for (const s of [-1, 1]) b.at(s * 1.18, 0, 0.1, 0, () => stave(c, 0.56, 1.06));
          b.at(0, 0, 0.62, 0, () => gallery(c, vikings, 1.3, 6, 0.62, 0.04));
        });
      });
      for (const s of [-1, 1]) {
        b.at(s * 1.3, 0, 0.72, 0, () => house(c, 0.62, 0.9, 0.56));
        b.at(s * 1.46, 0, 1.6, 0, () => turret(c, 0.7, 0.17));
        monument(c, s * 0.66, 0.74, 1.15);
        brazier(b, s * 0.36, 0, 0.98, 0.34);
        flag(c, s * 0.9, 1.62, 1.5);
        b.spread(3, 0.42, (x, i) => roundShield(b, s * 0.98 + x, 0.2, 1.34, 0.085, i % 2 ? primary : accent, GOLD));
      }
      b.at(0, 0, 1.5, 0, () => gate(c, 0.9, 0.74));
    });
  },
};
