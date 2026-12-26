// Otomanos: cúpulas de chumbo em cascata, minaretes finos, pórticos de arcos pontudos, faixas de azulejo de
// Iznik, sobrados de madeira de andar saliente e torres redondas de telhado cônico.

import { tint, v2, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { brazier, bush, crown, cypress, DARK, GOLD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { corners, finial, gallery, IVORY, lancet, minaret, pool, ridge, standard } from "./parts";

const LEAD: Rgb = [0.27, 0.32, 0.37];
const IZNIK: Rgb = [0.02, 0.2, 0.42];
const TULIP: Rgb = [0.6, 0.07, 0.05];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.cylinder(x, y, z, r * 1.5, h * 0.06, GOLD, 10);
  b.cylinder(x, y + h * 0.06, z, r, h * 0.8, m.column, 10);
  b.lathe(x, y + h * 0.84, z, [[r, 0], [r * 1.9, h * 0.12]], m.trim, 8, 0.82);
  b.box(x, y + h * 0.95, z, r * 4, h * 0.05, r * 4, m.trim);
};

/** Crescente dourado. */
const crescent = ({ b }: Ctx, x: number, y: number, z: number, s: number) => {
  b.cylinder(x, y, z, s * 0.08, s * 0.5, GOLD, 6);
  for (let i = 0; i < 5; i++) {
    const [p, q] = [-0.5 + i * 0.84, -0.5 + (i + 1) * 0.84].map((a) => a + Math.PI * 0.62);
    b.beam([x + Math.cos(p) * s * 0.3, y + s * 0.8 + Math.sin(p) * s * 0.3, z], [x + Math.cos(q) * s * 0.3, y + s * 0.8 + Math.sin(q) * s * 0.3, z], s * 0.13, GOLD);
  }
};

/** Cúpula de chumbo sobre tambor de janelas. */
function dome(c: Ctx, x: number, y: number, z: number, r: number, k = 0.72, moon = false): void {
  const { b, m } = c;
  b.cylinder(x, y, z, r * 1.04, r * 0.26, m.wall, 18);
  if (r > 0.2) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.box(x + Math.cos(a) * r * 1.02, y + r * 0.05, z + Math.sin(a) * r * 1.02, r * 0.12, r * 0.16, r * 0.12, DARK);
  }
  b.cylinder(x, y + r * 0.25, z, r * 1.08, r * 0.05, m.trim, 18);
  b.dome(x, y + r * 0.29, z, r, r * k, m.roof, 18, 0.9);
  if (moon) crescent(c, x, y + r * (0.26 + k), z, Math.max(0.14, r * 0.5));
  else finial(b, x, y + r * (0.27 + k), z, r * 0.45);
}

/** Bloco de pedra e tijolo em fiadas, com janelas em duas ordens e faixa de azulejo. */
function block(c: Ctx, w: number, d: number, h: number, { pitch = 0.24, door = 0 } = {}): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, w, h, d, m.wall, { course: 0.07, block: 0.2, vary: 0.16 });
  for (let i = 1; i < h / 0.16; i++) b.box(0, i * 0.16, 0, w + 0.008, 0.028, d + 0.008, m.stone);
  b.faces(w, d, (length, front) => b.spread(Math.max(2, Math.round(length / pitch)), length - pitch, (x) => {
    if (front && door && Math.abs(x) < door) return;
    lancet(b, x, h * 0.14, 0.004, pitch * 0.36, h * 0.36, DARK, m.trim, 0.018);
    b.arch(x, h * 0.6, 0.004, pitch * 0.28, h * 0.2, [0.2, 0.34, 0.4], m.trim, 0.014);
  }));
  b.box(0, h * 0.86, 0, w + 0.012, h * 0.07, d + 0.012, age ? m.paint : m.trim);
  b.box(0, h * 0.95, 0, w + 0.06, h * 0.05 + 0.01, d + 0.06, m.trim);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  if (Math.max(w, d) < Math.min(w, d) * 1.9 || age === 0) {
    // Sobrado (konak): térreo de pedra e andar de madeira saliente
    b.masonry(0, 0, 0, w - 0.06, h * 0.42, d - 0.06, m.stone, { vary: 0.24 });
    b.at(0, 0, d / 2 - 0.03, 0, () => lancet(b, 0, 0, 0.004, 0.14, h * 0.34, DARK, m.trim));
    b.box(0, h * 0.42, 0, w + 0.05, 0.03, d + 0.05, m.trim);
    b.box(0, h * 0.44, 0, w + 0.02, h * 0.4, d + 0.02, tint(IVORY, age ? 1 : 0.7));
    b.faces(w + 0.02, d + 0.02, (length) => {
      const count = Math.max(2, Math.round(length / 0.19));
      b.spread(count, length - 0.15, (x) => {
        b.opening(x, h * 0.54, 0, 0.07, h * 0.22, DARK, m.column, 0.016);
        b.box(x, h * 0.54, 0.026, 0.008, h * 0.22, 0.008, m.column);
      });
      b.box(0, h * 0.47, 0.004, length, 0.024, 0.016, primary);
      b.spread(count, length - 0.06, (x) => b.beam([x, h * 0.34, -0.03], [x, h * 0.43, 0.02], 0.024, m.column));
    });
    b.hip(0, h * 0.84, 0, w + 0.24, d + 0.24, Math.min(w, d) * 0.34, [0.5, 0.17, 0.08], 0.075);
    return;
  }
  // Medresa: fila de celas, cada uma com a sua cúpula
  block(c, w, d, h * 0.72, { door: 0.1 });
  b.at(0, 0, d / 2, 0, () => lancet(b, 0, 0, 0.012, 0.15, h * 0.48, DARK, m.paint));
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  const count = Math.max(2, Math.round(long / short));
  b.spread(count, long - short, (at) => dome(c, w >= d ? at : 0, h * 0.73, w >= d ? 0 : at, Math.min(short, long / count) * 0.4, 0.62));
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h, 0.14, m.stone, { vary: 0.3, course: 0.08, block: 0.17 });
  b.box(0, h * 0.62, 0, length, 0.04, 0.146, [0.48, 0.19, 0.1]);
  b.spread(Math.max(2, Math.round(length / 0.15)), length - 0.09, (x) => {
    b.box(x, h, 0, 0.085, 0.07, 0.12, m.stone);
    b.at(x, h + 0.07, 0, 0, () => b.addPyramidRoof(v2(0, 0), 0, v2(0.085, 0.12), 0.05, m.stone));
  });
}

const flag: Style["flag"] = (c, x, z, h) => {
  standard(c, x, z, h, () => {
    const { b, primary, accent } = c;
    const disc = (r: number) => Array.from({ length: 14 }, (_, i): [number, number] => [Math.cos(i * 0.4488) * r, Math.sin(i * 0.4488) * r]);
    b.plate(disc(0.095), -0.03, 0, 0, 0.01, accent);
    b.plate(disc(0.076), 0.0, 0, 0.006, 0.01, primary);
    b.plate([[0, 0.035], [-0.03, -0.022], [0.03, -0.022]], 0.055, 0, 0.008, 0.01, accent);
  }, { w: 0.36, tall: 0.26 });
  // Tugue: rabos de cavalo no alto do mastro
  for (const s of [-1, 1]) c.b.beam([x, h - 0.02, z + s * 0.02], [x - 0.05, h - 0.24, z + s * 0.05], 0.03, TULIP);
};

/** Fonte de abluções, com telhadinho e azulejos. */
const monument: Style["monument"] = (c, x, z, scale) => c.b.at(x, 0, z, 0, () => {
  const { b, m } = c;
  b.cylinder(0, 0, 0, 0.21, 0.05, m.trim, 8);
  b.cylinder(0, 0.05, 0, 0.14, 0.26, IVORY, 8);
  b.cylinder(0, 0.12, 0, 0.145, 0.09, IZNIK, 8);
  for (let i = 0; i < 8; i++) b.cylinder(Math.cos(i * 0.785) * 0.18, 0.05, Math.sin(i * 0.785) * 0.18, 0.014, 0.27, m.trim, 6);
  b.lathe(0, 0.32, 0, [[0.27, 0], [0.26, 0.02], [0.13, 0.08], [0.1, 0.1]], m.roof, 8, 0.86);
  b.dome(0, 0.41, 0, 0.1, 0.09, m.roof, 10);
  finial(b, 0, 0.49, 0, 0.12);
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m } = c;
  b.cylinder(0, 0, 0, r * 1.12, h * 0.9, m.stone, 14, r);
  for (const t of [0.3, 0.6]) b.cylinder(0, h * t, 0, r * (1.13 - t * 0.1), 0.035, [0.48, 0.19, 0.1], 14);
  for (let i = 0; i < 6; i++) b.box(Math.cos(i * 1.05 + 0.3) * r, h * 0.7, Math.sin(i * 1.05 + 0.3) * r, r * 0.3, h * 0.1, r * 0.3, DARK);
  b.cylinder(0, h * 0.88, 0, r * 1.16, h * 0.05, m.trim, 14);
  b.lathe(0, h * 0.93, 0, [[r * 1.2, 0], [r * 0.6, h * 0.28], [0, h * 0.58]], m.roof, 14, 0.88);
  finial(b, 0, h * 1.48, 0, 0.12);
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w * 0.68, h * 0.8, 0.28, m.wall, { vary: 0.2 });
  b.at(0, 0, 0.14, 0, () => {
    b.box(0, 0, 0, w * 0.46, h * 0.76, 0.02, m.paint);
    lancet(b, 0, 0, 0.006, w * 0.28, h * 0.58, DARK, IVORY, 0.03);
    b.box(0, h * 0.67, 0.008, w * 0.36, h * 0.06, 0.02, GOLD);
  });
  crown(b, h * 0.8, w * 0.7, 0.3, 0.07, m.stone);
  for (const s of [-1, 1]) b.at(s * w * 0.41, 0, 0, 0, () => turret(c, h * 0.92, w * 0.1));
}

/** Mesquita imperial: cúpula central, meias-cúpulas, cupulinhas e minaretes. */
function mosque(c: Ctx, s: number, minarets: 1 | 2 | 4): void {
  const { b, m } = c;
  block(c, 1.1 * s, 1.0 * s, 0.42 * s, { pitch: 0.2 * s, door: 0.12 * s });
  b.at(0, 0.42 * s, 0, 0, () => {
    b.masonry(0, 0, 0, 0.78 * s, 0.2 * s, 0.74 * s, m.wall, { vary: 0.14 });
    dome(c, 0, 0.2 * s, 0, 0.35 * s, 0.76, true);
    // Meias-cúpulas que escoram a central
    for (const [x, z] of [[0, 0.34], [0.36, 0], [-0.36, 0], [0, -0.34]]) b.dome(x * s, 0.06 * s, z * s, 0.21 * s, 0.2 * s, m.roof, 14, 0.9);
    corners(0.86 * s, 0.76 * s, (x, z) => dome(c, x, 0, z, 0.1 * s, 0.8));
  });
  // Pórtico de cinco cúpulas
  b.at(0, 0, 0.62 * s, 0, () => {
    b.spread(6, 1.0 * s, (x) => column(c, x, 0, 0.08 * s, 0.28 * s, 0.022 * s));
    b.box(0, 0.28 * s, 0, 1.08 * s, 0.05 * s, 0.24 * s, m.trim);
    b.spread(5, 0.8 * s, (x) => b.dome(x, 0.33 * s, 0, 0.088 * s, 0.08 * s, m.roof, 10, 0.88));
    b.at(0, 0, -0.12 * s, 0, () => lancet(b, 0, 0, 0, 0.14 * s, 0.24 * s, DARK, m.paint, 0.02));
  });
  const spots = minarets === 4 ? [[-0.64, 0.56], [0.64, 0.56], [-0.64, -0.5], [0.64, -0.5]] : minarets === 2 ? [[-0.64, 0.5], [0.64, 0.5]] : [[0.64, 0.5]];
  for (const [x, z] of spots) minaret(b, x * s, 0, z * s, 1.18 * s, 0.05 * s, IVORY, m.roof, 2);
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => cypress(c.b, x, z, k) }, {
  turret, gate,
  keep(c) {
    const { b } = c;
    b.masonry(0, 0, 0, 1.5, 0.16, 1.16, c.m.stone, { inset: 0.02 });
    b.at(-0.28, 0.16, 0, 0, () => {
      block(c, 0.86, 0.9, 0.56, { door: 0.1 });
      b.at(0, 0, 0.45, 0, () => lancet(b, 0, 0, 0.012, 0.18, 0.38, DARK, c.m.paint));
      dome(c, 0, 0.57, 0, 0.34, 0.7, true);
    });
    b.at(0.44, 0.16, -0.12, 0, () => turret(c, 1.14, 0.28));
  },
});

export const otomanos: Style = {
  palettes: [
    { wall: [0.6, 0.46, 0.3], stone: [0.42, 0.33, 0.23], trim: [0.7, 0.55, 0.36], column: [0.32, 0.18, 0.08], roof: [0.46, 0.18, 0.08], paint: TULIP },
    { wall: [0.72, 0.62, 0.46], stone: [0.48, 0.41, 0.32], trim: [0.8, 0.7, 0.54], column: [0.36, 0.2, 0.09], roof: [0.3, 0.33, 0.35], paint: IZNIK },
    { wall: [0.76, 0.7, 0.58], stone: [0.5, 0.45, 0.38], trim: IVORY, column: [0.4, 0.22, 0.1], roof: LEAD, paint: IZNIK },
    { wall: [0.82, 0.78, 0.68], stone: [0.55, 0.51, 0.44], trim: [0.92, 0.9, 0.84], column: [0.44, 0.24, 0.11], roof: [0.25, 0.34, 0.41], paint: [0.02, 0.28, 0.46] },
  ],
  crop: "wheat",
  vaulted: true,
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    mosque(c, 0.86, 1);
  },
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.032));
    b.box(0, h, 0, w + 0.04, 0.06, d + 0.04, m.trim);
    b.box(0, h + 0.018, 0, w + 0.05, 0.022, d + 0.05, primary);
    const [long, short] = [Math.max(w, d), Math.min(w, d)];
    const count = Math.max(1, Math.round(long / short));
    if (c.age === 0) ridge(b, h + 0.06, w + 0.12, d + 0.12, short * 0.36, m.roof, { front: m.wall, trim: m.trim });
    else b.spread(count, long - long / count, (at) => b.dome(w >= d ? at : 0, h + 0.06, w >= d ? 0 : at, Math.min(short, long / count) * 0.46, short * 0.3, m.roof, 14, 0.9));
  },
  tree: ({ b }, x, z, scale) => cypress(b, x, z, scale * 0.9),
  cityCenter(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.12, 2.46, m.stone);
    b.paving(0, 0.124, 0, 2.62, 2.34, tint(m.trim, 0.84));
    b.at(0, 0.12, 0, 0, () => {
      b.at(-0.28, 0, -0.52, 0, () => mosque(c, 1.16, age >= 2 ? 2 : 1));
      b.at(0.98, 0, -0.72, 0, () => house(c, 0.5, 0.56, 0.66));
      b.at(1.02, 0, 0.02, 0, () => house(c, 0.44, 0.5, 0.54));
      b.at(-1.06, 0, 0.6, 0, () => house(c, 0.42, 0.44, 0.52));
      monument(c, 0.36, 0.66, 0.9);
      cypress(b, 1.14, 0.62, 0.66);
      cypress(b, -0.62, 0.76, 0.56);
      for (let i = 0; i < 6; i++) bush(b, 0.74 + (i % 3) * 0.12, 0, 0.78 + Math.floor(i / 3) * 0.12, 0.045, i % 2 ? TULIP : [0.12, 0.26, 0.06]);
    });
    flag(c, 0.86, 1.16, 1.25);
    flag(c, -1.22, 1.18, 1.25);
  },
  temple(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 1.78, 0.14, 1.78, m.stone, { inset: 0.02 });
    b.steps(0, 0, 0.84, 0.5, 0.14, 0.08, 3, m.trim);
    b.at(0, 0.14, -0.12, 0, () => mosque(c, 1.12, age >= 3 ? 4 : age >= 1 ? 2 : 1));
    for (const s of [-1, 1]) cypress(b, s * 0.78, 0.76, 0.44);
    flag(c, 0.3, 0.84, 0.9);
  },
  library(c) {
    const { b, m } = c;
    // Medresa em volta do pátio, com a fonte
    b.masonry(0, 0, 0, 1.8, 0.1, 1.8, m.stone);
    b.paving(0, 0.104, 0.2, 1.7, 1.3, tint(m.trim, 0.86), 0.2);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.1, 0, -0.56, 0, () => {
        block(c, 1.46, 0.56, 0.52, { door: 0.1 });
        b.spread(2, 0.94, (x) => dome(c, x, 0.53, 0, 0.21, 0.62));
        dome(c, 0, 0.53, 0, 0.27, 0.74, true);
      });
      b.at(-0.7, 0, 0.12, 0, () => {
        block(c, 0.34, 0.76, 0.42);
        b.spread(2, 0.36, (z) => dome(c, 0, 0.43, z, 0.13, 0.66));
      });
      b.at(0.06, 0, -0.14, 0, () => gallery(c, otomanos, 1.0, 5, 0.38, 0.026));
      minaret(b, 0.76, 0, -0.5, 1.1, 0.055, IVORY, m.roof, 1);
      monument(c, 0.14, 0.42, 0.8);
      cypress(b, 0.76, 0.3, 0.54);
    });
    flag(c, 0.72, 0.82, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.14, 1.64, m.stone);
    b.steps(0, 0, 0.77, 0.6, 0.14, 0.12, 3, m.trim);
    b.at(0, 0.14, -0.3, 0, () => {
      block(c, 1.56, 0.84, 0.54, { door: 0.8 });
      for (const s of [-1, 1]) {
        shelves(c, s * 0.52, 0.06, 0.43, 0.4, 0.34, m.trim);
        dome(c, s * 0.54, 0.55, 0, 0.21, 0.64);
      }
      b.at(0, 0, 0.42, 0, () => {
        b.box(0, 0, 0, 0.42, 0.66, 0.06, m.paint);
        lancet(b, 0, 0, 0.03, 0.22, 0.48, DARK, IVORY);
      });
      dome(c, 0, 0.55, 0, 0.33, 0.78, true);
    });
    openBook(b, 0.56, 0.76, m.stone, primary);
    cypress(b, -0.74, 0.72, 0.5);
    monument(c, -0.42, 0.68, 0.56);
    flag(c, 0.84, 0.46, 1.05);
  },
  tower(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 0.84, 0.16, 0.84, m.stone, { inset: 0.02 });
    b.at(0, 0.16, 0, 0, () => {
      turret(c, 1.24, 0.31);
      b.cylinder(0, 0.52, 0, 0.345, 0.12, primary, 14);
      b.at(0, 0, 0.33, 0, () => lancet(b, 0, 0, 0.004, 0.16, 0.34, DARK, m.trim));
    });
    if (age === 2) brazier(b, 0.34, 0.16, 0.34, 0.2);
  },
  palace(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 3.72, 0.16, 3.72, m.stone, { inset: 0.02 });
    b.paving(0, 0.165, 0, 3.58, 3.58, tint(m.trim, 0.84), 0.26);
    b.at(0, 0.16, 0, 0, () => {
      b.at(0, 0, -1.72, 0, () => wall(c, 3.4, 0.46));
      b.at(-1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.46));
      b.at(1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.32));
      for (const s of [-1, 1]) b.at(s * 1.14, 0, 1.7, 0, () => wall(c, 1.12, 0.32));
      // Topkapi: a sala do trono com a grande cúpula, as cozinhas e a Torre da Justiça
      b.at(0.12, 0, -0.76, 0, () => {
        b.masonry(0, 0, 0, 2.3, 0.18, 1.6, m.trim, { inset: 0.02 });
        b.steps(0, 0, 0.78, 0.7, 0.18, 0.24, 4, m.trim);
        b.at(0, 0.18, -0.08, 0, () => {
          block(c, 1.9, 1.16, 0.7, { door: 0.18 });
          b.at(0, 0, 0.72, 0, () => {
            gallery(c, otomanos, 1.84, 9, 0.5, 0.034);
            b.spread(8, 1.62, (x) => b.dome(x, 0.55, 0, 0.1, 0.09, m.roof, 10, 0.88));
          });
          b.at(0, 0, 0.58, 0, () => lancet(b, 0, 0, 0.012, 0.24, 0.46, DARK, GOLD, 0.035));
          b.masonry(0, 0.7, 0, 1.1, 0.22, 0.94, m.wall, { vary: 0.14 });
          dome(c, 0, 0.92, 0, 0.48, 0.78, true);
          for (const s of [-1, 1]) {
            b.dome(s * 0.56, 0.76, 0, 0.3, 0.28, m.roof, 16, 0.9);
            for (const z of [-0.4, 0.4]) dome(c, s * 0.8, 0.71, z, 0.13, 0.76);
          }
        });
      });
      b.at(-1.38, 0, -0.7, 0, () => {
        // Torre da Justiça
        b.masonry(0, 0, 0, 0.44, 1.2, 0.44, m.wall, { vary: 0.14 });
        b.faces(0.44, 0.44, () => {
          for (const y of [0.4, 0.74]) b.box(0, y, 0.002, 0.44, 0.04, 0.014, m.paint);
          b.spread(2, 0.2, (x) => lancet(b, x, 0.84, 0.004, 0.09, 0.26, DARK, m.trim, 0.016));
        });
        b.box(0, 1.2, 0, 0.52, 0.05, 0.52, m.trim);
        b.at(0, 1.25, 0, 0, () => b.addPyramidRoof(v2(0, 0), 0, v2(0.52, 0.52), 0.66, m.roof));
        finial(b, 0, 1.88, 0, 0.22);
      });
      pool(b, 0, 0.82, 0.86, 0.5, m.trim);
      for (const s of [-1, 1]) {
        b.at(s * 1.28, 0, 0.66, 0, () => house(c, 0.62, 0.66, 0.66));
        monument(c, s * 0.74, 0.88, 1.15);
        for (const z of [1.16, 1.44]) cypress(b, s * 1.5, z, 0.62);
        for (let i = 0; i < 8; i++) bush(b, s * (0.62 + (i % 4) * 0.12), 0, 1.24 + Math.floor(i / 4) * 0.13, 0.05, i % 2 ? TULIP : [0.12, 0.26, 0.06]);
        flag(c, s * 0.72, 1.72, 1.45);
      }
      b.at(0, 0, 1.62, 0, () => gate(c, 1.0, 0.86));
      if (age >= 2) minaret(b, 1.5, 0, -1.5, 1.7, 0.065, IVORY, m.roof, 2);
    });
  },
};
