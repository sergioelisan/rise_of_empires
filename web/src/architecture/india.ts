// Índia: arenito vermelho e mármore, estupas, shikharas, quiosques de cúpula (chhatris), arcos lobulados e
// elefantes de pedra.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { beast, brazier, bush, crown, cypress, DARK, GOLD, roundTree, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, around, chhatri, corners, finial, flight, gallery, IVORY, lancet, minaret, onion, pool, ridge, spire, standard, stoneElephant } from "./parts";

const SANDSTONE: Rgb = [0.5, 0.17, 0.08];
const NEEM: Rgb = [0.08, 0.2, 0.04];

const domeColor = ({ m, age }: Ctx): Rgb => (age >= 2 ? IVORY : m.trim);

/** Bloco de arenito com nichos de arco pontudo, beiral largo (chajja) e platibanda. */
function block(c: Ctx, w: number, d: number, h: number, pitch = 0.27): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w + 0.04, h * 0.12, d + 0.04, m.stone, { course: 0.06, block: 0.14 });
  b.masonry(0, h * 0.12, 0, w, h * 0.88, d, m.wall, { vary: 0.2, course: 0.08, block: 0.18 });
  b.faces(w, d, (length, front) => b.spread(Math.max(1, Math.round(length / pitch)), length - pitch, (x) => {
    if (front && Math.abs(x) < 0.09) return;
    lancet(b, x, h * 0.2, 0, pitch * 0.42, h * 0.5, tint(m.stone, 0.5), m.trim, 0.02);
  }));
  b.box(0, h * 0.84, 0, w + 0.18, 0.025, d + 0.18, m.trim);
  b.box(0, h, 0, w + 0.05, 0.03, d + 0.05, m.trim);
  b.paving(0, h + 0.034, 0, w, d, tint(m.wall, 0.9), 0.17);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const door = () => b.at(0, 0, d / 2, 0, () => lancet(b, 0, 0, 0.004, 0.15, h * 0.52, DARK, m.trim, 0.03));
  if (age === 0) {
    // Taipa e telhado de palha abaulado
    b.masonry(0, 0, 0, w, h * 0.72, d, m.wall, { vary: 0.16 });
    b.box(0, h * 0.5, 0, w + 0.01, 0.05, d + 0.01, m.paint);
    door();
    ridge(b, h * 0.7, w + 0.2, d + 0.2, Math.min(w, d) * 0.5, m.roof, { spacing: 0.07, front: m.wall, trim: m.trim });
    along(b, w, d, (long) => b.spread(3, long * 0.8, (x) => finial(b, x, h * 0.7 + Math.min(w, d) * 0.5, 0, 0.12, primary)));
    return;
  }
  block(c, w, d, h * 0.86);
  door();
  const top = h * 0.86 + 0.03;
  crown(b, top, w + 0.03, d + 0.03, 0.07, m.trim, { round: true, depth: 0.035 });
  along(b, w, d, (long, short) => {
    const r = short * 0.27;
    if (long > short * 2.4) b.spread(Math.round(long / short), long * 0.66, (x) => onion(b, x, top, 0, r, r * 1.35, domeColor(c)));
    else onion(b, 0, top, 0, r, r * 1.35, domeColor(c));
  });
  if (Math.min(w, d) > 0.5) corners(w - 0.12, d - 0.12, (x, z) => chhatri(b, x, top, z, 0.5, m.trim, domeColor(c)));
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h, 0.13, m.wall, { vary: 0.22 });
  b.spread(Math.max(2, Math.round(length / 0.2)), length - 0.12, (x) => lancet(b, x, h * 0.18, 0.055, 0.09, h * 0.5, tint(m.wall, 0.7), m.trim, 0.014));
  b.box(0, h * 0.9, 0, length, 0.03, 0.17, m.trim);
  b.spread(Math.max(3, Math.round(length / 0.12)), length - 0.08, (x) => b.plate([[-0.04, 0], [0.04, 0], [0.04, 0.05], [0, 0.1], [-0.04, 0.05]], x, h, 0.05, 0.1, m.wall));
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Chakra de oito raios
  const { b, accent } = c;
  for (let i = 0; i < 4; i++) {
    const [p, q] = [Math.cos(i * 0.785) * 0.1, Math.sin(i * 0.785) * 0.1];
    b.beam([-p, -q, 0], [p, q, 0], 0.018, accent);
  }
  for (let i = 0; i < 10; i++) b.beam([Math.cos(i * 0.628) * 0.1, Math.sin(i * 0.628) * 0.1, 0], [Math.cos(i * 0.628 + 0.628) * 0.1, Math.sin(i * 0.628 + 0.628) * 0.1, 0], 0.024, accent);
}, { tails: true, tall: 0.36 });

/** Pilar de Ashoka: fuste polido, sino e leões. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0, () => {
  b.masonry(0, 0, 0, 0.26, 0.07, 0.26, m.stone);
  b.cylinder(0, 0.07, 0, 0.055, 0.36, IVORY, 10, 0.045);
  b.lathe(0, 0.43, 0, [[0.05, 0], [0.085, 0.03], [0.06, 0.07], [0.09, 0.08], [0.09, 0.12]], m.trim, 10);
  around(b, 4, () => beast(b, 0, 0.55, 0.0, 0.2, GOLD, { lying: true }), 0.785);
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m } = c;
  b.cylinder(0, 0, 0, r * 1.15, h * 0.14, m.stone, 12, r * 1.05);
  b.cylinder(0, h * 0.14, 0, r, h * 0.86, m.wall, 12, r * 0.94);
  for (const t of [0.45, 0.72]) b.cylinder(0, h * t, 0, r * 1.05, 0.035, m.trim, 12);
  b.lathe(0, h, 0, [[r, 0], [r * 1.3, 0.03], [r * 1.3, 0.06], [r, 0.06]], m.trim, 12);
  chhatri(b, 0, h + 0.05, 0, r * 5, m.trim, domeColor(c));
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w * 0.74, h, 0.28, m.wall, { vary: 0.2 });
  b.at(0, 0, 0.14, 0, () => {
    b.box(0, 0, 0, w * 0.5, h * 0.9, 0.02, m.trim);
    lancet(b, 0, 0, 0.004, w * 0.34, h * 0.74, DARK, primary, 0.03);
  });
  for (const s of [-1, 1]) b.at(s * w * 0.42, 0, 0, 0, () => turret(c, h, w * 0.09));
  b.box(0, h, 0, w * 0.78, 0.035, 0.34, m.trim);
  b.spread(3, w * 0.42, (x) => onion(b, x, h + 0.03, 0, 0.06, 0.09, domeColor(c)));
}

/** Estupa com balaustrada e o portal torana. */
function stupa(c: Ctx, r: number): void {
  const { b, m, primary } = c;
  b.cylinder(0, 0, 0, r, r * 0.28, m.stone, 24);
  b.cylinder(0, r * 0.28, 0, r * 0.98, r * 0.05, m.trim, 24);
  around(b, 22, () => b.box(0, r * 0.33, r * 0.9, 0.03, r * 0.16, 0.03, m.trim));
  b.lathe(0, r * 0.49, 0, [[r * 0.93, 0], [r * 0.93, r * 0.03], [r * 0.86, r * 0.03]], m.trim, 24);
  b.dome(0, r * 0.32, 0, r * 0.8, r * 0.78, IVORY, 20, 0.95);
  b.box(0, r * 1.08, 0, r * 0.34, r * 0.14, r * 0.34, m.trim);
  b.cylinder(0, r * 1.2, 0, 0.018, r * 0.42, GOLD, 6);
  for (const [i, k] of [0.2, 0.15, 0.1].entries()) b.cylinder(0, r * (1.26 + i * 0.12), 0, r * k, r * 0.03, i % 2 ? primary : GOLD, 12);
  b.at(0, 0, r * 1.12, 0, () => {
    for (const s of [-1, 1]) b.box(s * r * 0.26, 0, 0, 0.05, r * 0.78, 0.05, m.wall);
    for (const t of [0.56, 0.68, 0.8]) b.beam([-r * 0.42, r * t, 0], [r * 0.42, r * t, 0], 0.04, m.wall);
    finial(b, 0, r * 0.82, 0, 0.12);
  });
}

/** Grupo de torres shikhara sobre plataforma, no gosto de Khajuraho. */
function shikharas(c: Ctx, s: number): void {
  const { b, m } = c;
  const stone = m.trim;
  b.masonry(0, 0, -0.28 * s, 0.7 * s, 0.4 * s, 0.7 * s, m.wall, { course: 0.05, block: 0.1, vary: 0.34 });
  spire(b, 0, 0.36 * s, -0.28 * s, 0.33 * s, 1.0 * s, stone, { rows: 9 });
  corners(0.5 * s, 0.5 * s, (x, z) => spire(b, x, 0.36 * s, z - 0.28 * s, 0.13 * s, 0.5 * s, tint(stone, 0.92), { rows: 6, sides: 8 }));
  b.masonry(0, 0, 0.2 * s, 0.52 * s, 0.36 * s, 0.4 * s, m.wall, { course: 0.05, block: 0.1, vary: 0.34 });
  spire(b, 0, 0.34 * s, 0.2 * s, 0.25 * s, 0.42 * s, stone, { rows: 5 });
  b.spread(2, 0.34 * s, (x) => b.cylinder(x, 0, 0.5 * s, 0.032, 0.36 * s, stone, 8));
  b.box(0, 0, 0.38 * s, 0.2 * s, 0.28 * s, 0.05, DARK);
  b.box(0, 0.34 * s, 0.48 * s, 0.46 * s, 0.04, 0.2 * s, stone);
  finial(b, 0, 0.36 * s, 0.48 * s, 0.14);
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => roundTree(c.b, x, z, k, NEEM) }, {
  turret, gate,
  keep(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 1.5, 0.24, 1.16, m.stone, { inset: 0.02 });
    flight(b, 0.56, 0, 0.24, 0.24, 0.34, m.trim, m.wall);
    b.at(0, 0.24, -0.02, 0, () => {
      block(c, 1.26, 0.88, 0.52);
      b.at(0, 0, 0.45, 0, () => lancet(b, 0, 0, 0, 0.2, 0.4, DARK, m.trim, 0.035));
      corners(1.1, 0.72, (x, z) => chhatri(b, x, 0.55, z, 0.8, m.trim, domeColor(c)));
      b.at(0, 0.55, -0.04, 0, () => {
        block(c, 0.74, 0.52, 0.36, 0.2);
        if (age === 0) spire(b, 0, 0.38, 0, 0.24, 0.5, m.trim);
        else onion(b, 0, 0.39, 0, 0.24, 0.36, domeColor(c));
      });
    });
  },
});

export const india: Style = {
  palettes: [
    { wall: [0.48, 0.28, 0.13], stone: [0.4, 0.27, 0.16], trim: [0.62, 0.42, 0.22], column: [0.34, 0.19, 0.08], roof: [0.48, 0.34, 0.13], paint: [0.62, 0.2, 0.05] },
    { wall: [0.62, 0.42, 0.24], stone: [0.44, 0.3, 0.18], trim: [0.74, 0.56, 0.34], column: [0.68, 0.48, 0.3], roof: [0.52, 0.24, 0.1], paint: [0.6, 0.2, 0.05] },
    { wall: SANDSTONE, stone: [0.4, 0.17, 0.1], trim: [0.76, 0.52, 0.32], column: [0.6, 0.24, 0.13], roof: [0.5, 0.17, 0.08], paint: [0.03, 0.26, 0.24] },
    { wall: [0.54, 0.19, 0.09], stone: [0.46, 0.2, 0.12], trim: IVORY, column: IVORY, roof: IVORY, paint: [0.03, 0.28, 0.26] },
  ],
  crop: "rice",
  house, wall, flag, monument, ...fort,
  villageHall(c) {
    house(c, 1.2, 0.86, 0.6);
    c.b.at(0.64, 0, 0.5, 0, () => stupa(c, 0.22));
  },
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => india.column(c, x, 0, z, h, 0.034));
    b.box(0, h, 0, w + 0.18, 0.03, d + 0.18, m.trim);
    b.box(0, h + 0.03, 0, w, 0.07, d, primary);
    b.hip(0, h + 0.1, 0, w + 0.06, d + 0.06, Math.min(w, d) * 0.36, m.roof, 0.08);
    finial(b, 0, h + 0.08 + Math.min(w, d) * 0.36, 0, 0.12);
  },
  column({ b, m }, x, y, z, h, r) {
    b.box(x, y, z, r * 3, h * 0.1, r * 3, m.trim);
    b.lathe(x, y + h * 0.1, z, [[r * 1.25, 0], [r * 0.85, h * 0.06], [r, h * 0.35], [r * 0.85, h * 0.68], [r * 1.5, h * 0.8]], m.column, 8, 0.9);
    b.box(x, y + h * 0.9, z, r * 3.4, h * 0.1, r * 3.4, m.trim);
  },
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale * 1.1, NEEM),
  cityCenter(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.14, 2.46, m.stone);
    b.paving(0, 0.144, 0.3, 2.6, 1.6, tint(m.trim, 0.86));
    b.steps(0, 0, 1.12, 0.8, 0.14, 0.18, 3, m.trim);
    b.at(0, 0.14, 0, 0, () => {
      // Salão de audiências em dois andares, com quiosques e cúpula
      b.at(0, 0, -0.68, 0, () => {
        block(c, 2.3, 0.98, 0.6);
        b.at(0, 0, 0.58, 0, () => gallery(c, india, 2.1, 9, 0.5, 0.034));
        corners(2.1, 0.8, (x, z) => chhatri(b, x, 0.63, z, 0.95, m.trim, domeColor(c)));
        b.at(0, 0.63, -0.04, 0, () => {
          block(c, 1.26, 0.64, 0.44, 0.21);
          if (age >= 2) {
            b.cylinder(0, 0.46, 0, 0.27, 0.1, m.trim, 16);
            onion(b, 0, 0.56, 0, 0.29, 0.42, IVORY);
            for (const s of [-1, 1]) onion(b, s * 0.46, 0.47, 0, 0.12, 0.18, IVORY);
          } else spire(b, 0, 0.44, 0, 0.3, 0.66, m.trim, { rows: 8 });
        });
      });
      b.at(-0.86, 0, 0.48, 0, () => stupa(c, 0.36));
      pool(b, 0.12, 0.46, 0.72, 0.34, m.trim);
      stoneElephant(b, 0.82, 0, 0.62, 0.62, m.trim, primary);
      roundTree(b, 1.12, 0.12, 0.7, NEEM);
      monument(c, -0.36, 0.86, 0.95);
      monument(c, 0.42, 0.86, 0.95);
    });
    flag(c, 1.08, 1.18, 1.25);
    flag(c, -1.24, 1.18, 1.25);
  },
  temple(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 1.78, 0.2, 1.74, m.stone, { inset: 0.02 });
    b.faces(1.78, 1.74, (length) => b.spread(9, length - 0.2, (x, i) => b.box(x, 0.06, 0.004, 0.07, 0.08, 0.016, i % 2 ? m.trim : primary)));
    flight(b, 0.72, 0, 0.2, 0.18, 0.36, m.trim, m.wall);
    b.at(0, 0.2, 0, 0, () => {
      shikharas(c, 1.06);
      for (const s of [-1, 1]) {
        stoneElephant(b, s * 0.56, 0, 0.56, 0.36, m.trim, primary);
        brazier(b, s * 0.3, 0, 0.7, 0.18);
        b.at(s * 0.68, 0, -0.62, 0, () => spire(b, 0, 0, 0, 0.13, 0.52, m.trim, { rows: 6, sides: 8 }));
      }
    });
    flag(c, 0.82, 0.86, 0.95);
  },
  library(c) {
    const { b, m, age } = c;
    // Nalanda: mosteiro de celas em volta do pátio, com a estupa
    b.masonry(0, 0, 0, 1.8, 0.1, 1.8, m.stone);
    b.paving(0, 0.104, 0.2, 1.7, 1.2, tint(m.trim, 0.86), 0.2);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.1, 0, -0.56, 0, () => house(c, 1.5, 0.52, 0.74));
      b.at(-0.68, 0, 0.08, 0, () => house(c, 0.38, 0.7, 0.54));
      b.at(-0.04, 0, -0.2, 0, () => gallery(c, india, 0.9, 5, 0.42, 0.03));
      b.at(0.4, 0, 0.12, 0, () => stupa(c, 0.33));
      if (age >= 3) minaret(b, 0.76, 0, -0.62, 1.0, 0.06, m.trim, IVORY, 1);
      roundTree(b, 0.74, 0.68, 0.6, NEEM);
      for (const x of [-0.3, -0.18]) bush(b, x, 0, 0.72, 0.075);
    });
    flag(c, -0.78, 0.82, 1.0);
  },
  archive(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.14, 1.64, m.stone);
    b.steps(0, 0, 0.77, 0.6, 0.14, 0.12, 3, m.trim);
    b.at(0, 0.14, -0.28, 0, () => {
      block(c, 1.6, 0.88, 0.56);
      for (const s of [-1, 1]) {
        shelves(c, s * 0.52, 0.08, 0.45, 0.42, 0.36, m.trim);
        chhatri(b, s * 0.66, 0.59, 0.3, 0.9, m.trim, domeColor(c));
        chhatri(b, s * 0.66, 0.59, -0.3, 0.9, m.trim, domeColor(c));
      }
      b.at(0, 0, 0.4, 0, () => {
        b.masonry(0, 0, 0, 0.5, 0.8, 0.2, m.wall);
        lancet(b, 0, 0, 0.1, 0.28, 0.6, DARK, m.trim, 0.035);
        b.box(0, 0.8, 0, 0.54, 0.035, 0.24, m.trim);
      });
      b.cylinder(0, 0.59, -0.06, 0.32, 0.12, m.trim, 16);
      if (age >= 2) onion(b, 0, 0.71, -0.06, 0.33, 0.46, IVORY);
      else spire(b, 0, 0.7, -0.06, 0.3, 0.6, m.trim);
    });
    stoneElephant(b, -0.62, 0, 0.7, 0.36, m.trim, primary);
    openBook(b, 0.58, 0.76, m.stone, primary);
    flag(c, 0.84, 0.44, 1.05);
  },
  tower(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 0.84, 0.14, 0.84, m.stone);
    b.at(0, 0.14, 0, 0, () => {
      b.masonry(0, 0, 0, 0.66, 1.12, 0.66, m.wall, { inset: 0.03, vary: 0.2 });
      b.faces(0.62, 0.62, (_, front) => {
        lancet(b, 0, front ? 0 : 0.18, 0.012, 0.17, 0.36, DARK, m.trim, 0.03);
        b.spread(2, 0.26, (x) => lancet(b, x, 0.68, -0.004, 0.09, 0.22, DARK, m.trim, 0.018));
        b.box(0, 0.54, 0.01, 0.62, 0.05, 0.02, primary);
      });
      b.box(0, 1.0, 0, 0.8, 0.025, 0.8, m.trim);
      b.box(0, 1.12, 0, 0.7, 0.03, 0.7, m.trim);
      corners(0.54, 0.54, (x, z) => chhatri(b, x, 1.15, z, 0.55, m.trim, domeColor(c)));
      b.at(0, 1.15, 0, 0, () => chhatri(b, 0, 0, 0, 1.35, m.trim, domeColor(c)));
    });
  },
  palace(c) {
    const { b, m, age, primary } = c;
    const marble = age ? IVORY : m.trim;
    b.masonry(0, 0, 0, 3.72, 0.16, 3.72, m.stone, { inset: 0.02 });
    b.paving(0, 0.165, 0, 3.58, 3.58, tint(m.trim, 0.86));
    b.at(0, 0.16, 0, 0, () => {
      b.at(0, 0, -1.72, 0, () => wall(c, 3.4, 0.46));
      b.at(-1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.46));
      b.at(1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.3));
      // Palácio de mármore sobre plinto, com quatro minaretes e a grande cúpula
      b.at(0, 0, -0.72, 0, () => {
        b.masonry(0, 0, 0, 2.7, 0.22, 1.76, marble, { vary: 0.1 });
        flight(b, 0.86, 0, 0.22, 0.24, 0.6, marble, m.wall);
        b.at(0, 0.22, 0, 0, () => {
          const hall: Ctx = { ...c, m: { ...m, wall: marble, trim: age >= 2 ? tint(marble, 1.08) : m.trim } };
          block(hall, 1.9, 1.24, 0.78, 0.3);
          b.faces(1.9, 1.24, () => {
            b.box(0, 0, 0, 0.62, 0.98, 0.08, marble);
            b.box(0, 0.94, 0, 0.66, 0.04, 0.1, primary);
            lancet(b, 0, 0, 0.035, 0.38, 0.78, tint(m.paint, 0.7), GOLD, 0.03);
          });
          corners(1.42, 0.84, (x, z) => chhatri(b, x, 0.81, z, 1.2, marble, marble));
          b.cylinder(0, 0.8, 0, 0.4, 0.24, marble, 20);
          b.cylinder(0, 0.98, 0, 0.42, 0.04, primary, 20);
          onion(b, 0, 1.04, 0, 0.46, 0.68, marble);
        });
        corners(2.46, 1.54, (x, z) => minaret(b, x, 0.22, z, 1.34, 0.075, marble, marble, 2));
      });
      // Tanque com ciprestes até o portão
      pool(b, 0, 0.86, 0.5, 0.92, marble);
      for (const s of [-1, 1]) {
        for (const z of [0.52, 0.86, 1.2]) cypress(b, s * 0.42, z, 0.42);
        b.at(s * 1.3, 0, 0.68, 0, () => house(c, 0.6, 0.8, 0.66));
        stoneElephant(b, s * 0.84, 0, 1.34, 0.66, m.trim, primary);
        roundTree(b, s * 1.46, 1.38, 0.7, NEEM);
        flag(c, s * 1.1, 1.7, 1.45);
      }
      b.at(0, 0, 1.6, 0, () => gate(c, 1.0, 0.62));
    });
  },
};
