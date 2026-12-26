// Khmer: os cinco botões de lótus de Angkor, galerias de meia abóbada, fossos com calçada de najas, as torres
// de rostos do Bayon e casas de madeira sobre estacas.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { amphora, brazier, DARK, GOLD, palm, roundTree, WATER, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, corners, finial, flight, gallery, pool, ridge, spire, standard, stoneElephant, THATCH } from "./parts";

const LATERITE: Rgb = [0.42, 0.2, 0.1];
const MOSS: Rgb = [0.24, 0.3, 0.17];
const JUNGLE: Rgb = [0.05, 0.22, 0.05];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 3.2, h * 0.08, r * 3.2, m.stone);
  b.box(x, y + h * 0.08, z, r * 2, h * 0.8, r * 2, m.column);
  for (const t of [0.2, 0.48, 0.74]) b.box(x, y + h * t, z, r * 2.5, h * 0.035, r * 2.5, m.trim);
  b.box(x, y + h * 0.88, z, r * 3.4, h * 0.12, r * 3.4, m.trim);
};

/** Naja de muitas cabeças, voltada para +Z. */
function naga({ b, m }: Ctx, x: number, y: number, z: number, s: number, color: Rgb = m.trim): void {
  b.at(x, y, z, 0, () => {
    b.beam([0, 0.08, -0.12], [0, 0.32, 0.04], 0.13, color);
    for (let i = 0; i < 5; i++) {
      const a = ((i - 2) / 5) * 1.7;
      b.beam([0, 0.3, 0.03], [Math.sin(a) * 0.24, 0.3 + Math.cos(a) * 0.3, 0.08], 0.095, tint(color, i % 2 ? 0.88 : 1.08));
      b.box(Math.sin(a) * 0.25, 0.28 + Math.cos(a) * 0.32, 0.12, 0.08, 0.07, 0.08, i === 2 ? GOLD : tint(color, 1.15));
    }
  }, s);
}

/** Balaustrada de naja: o corpo da serpente sobre pilaretes, ao longo de Z. */
function nagaRail(c: Ctx, x: number, z0: number, z1: number, y = 0): void {
  const { b, m } = c;
  const length = z1 - z0;
  b.at(x, y, (z0 + z1) / 2, QUARTER, () => b.spread(Math.max(2, Math.round(length / 0.16)), length - 0.06, (p) => b.box(p, 0, 0, 0.04, 0.09, 0.04, m.stone)));
  b.beam([x, y + 0.11, z0], [x, y + 0.11, z1], 0.055, m.trim);
  naga(c, x, y, z1 + 0.02, 0.42);
}

/** Rosto sereno do Bayon, sobre uma face +Z. */
function face({ b, m }: Ctx, y: number, s: number): void {
  const skin = tint(m.trim, 1.08);
  b.box(0, y, 0.0, s * 0.72, s, s * 0.14, skin);
  b.box(0, y + s * 0.92, 0.01, s * 0.8, s * 0.16, s * 0.18, m.stone);
  b.beam([0, y + s * 0.66, s * 0.08], [0, y + s * 0.38, s * 0.13], s * 0.14, tint(skin, 1.1));
  b.box(0, y + s * 0.18, s * 0.05, s * 0.44, s * 0.09, s * 0.08, tint(skin, 0.72));
  for (const k of [-1, 1]) {
    b.box(k * s * 0.2, y + s * 0.6, s * 0.05, s * 0.22, s * 0.07, s * 0.07, tint(skin, 0.6));
    b.box(k * s * 0.2, y + s * 0.71, s * 0.05, s * 0.26, s * 0.05, s * 0.09, tint(skin, 1.15));
    b.box(k * s * 0.4, y + s * 0.3, 0.0, s * 0.1, s * 0.46, s * 0.1, tint(skin, 0.86));
  }
}

function faceTower(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h * 0.42, w, m.wall, { vary: 0.34, course: 0.07, block: 0.13 });
  b.masonry(0, h * 0.42, 0, w * 0.84, h * 0.34, w * 0.84, m.wall, { vary: 0.34, course: 0.07, block: 0.13 });
  b.faces(w * 0.84, w * 0.84, () => face(c, h * 0.42, w * 0.6));
  spire(b, 0, h * 0.76, 0, w * 0.42, h * 0.32, m.trim, { rows: 4, sides: 10 });
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const roofH = Math.min(w, d) * 0.66;
  if (Math.max(w, d) > 1 && age >= 1) {
    // Galeria de pedra com telhado de abóbada e janelas de balaústres
    b.masonry(0, 0, 0, w + 0.06, h * 0.16, d + 0.06, m.stone, { inset: 0.015 });
    b.masonry(0, h * 0.16, 0, w, h * 0.5, d, m.wall, { vary: 0.3 });
    b.faces(w, d, (length, front) => {
      b.spread(Math.max(2, Math.round(length / 0.3)), length * 0.84, (x) => {
        if (front && Math.abs(x) < 0.13) return;
        b.opening(x, h * 0.28, 0, 0.14, h * 0.24, DARK, m.trim, 0.022);
        b.spread(4, 0.1, (dx) => b.cylinder(x + dx, h * 0.28, 0.024, 0.01, h * 0.24, m.trim, 5));
      });
      if (front) b.opening(0, h * 0.16, 0, 0.17, h * 0.38, DARK, m.trim, 0.035);
    });
    b.box(0, h * 0.64, 0, w + 0.07, h * 0.05, d + 0.07, primary);
    along(b, w, d, (long, short) => {
      for (const [k, y, t] of [[1.04, 0, 0.16], [0.78, 0.14, 0.14], [0.44, 0.26, 0.09]]) b.box(0, h * (0.69 + y), 0, long * (0.98 + k * 0.04), h * t, short * k, tint(m.roof, 0.86 + y));
      b.spread(Math.round(long / 0.12), long - 0.06, (x) => finial(b, x, h * 1.03, 0, 0.09, m.trim));
    });
    return;
  }
  // Casa de madeira sobre estacas, com escada
  const lift = h * 0.24;
  corners(w - 0.08, d - 0.08, (x, z) => b.cylinder(x, 0, z, 0.024, lift, WOOD, 6));
  b.box(0, lift, 0, w + 0.05, 0.03, d + 0.05, tint(WOOD, 1.7));
  b.box(0, lift + 0.03, 0, w - 0.04, h * 0.42, d - 0.04, tint(WOOD, 2.1));
  b.at(0, lift + 0.03, 0, 0, () => b.faces(w - 0.04, d - 0.04, (length, front) => {
    b.spread(Math.max(3, Math.round(length / 0.09)), length, (x, i) => b.box(x, 0, 0.002, 0.02, h * 0.42, 0.014, tint(WOOD, i % 2 ? 1.2 : 2.6)));
    b.opening(front ? 0 : 0.04, front ? 0 : h * 0.14, 0, 0.12, front ? h * 0.34 : h * 0.18, DARK, m.trim, 0.018);
  }));
  b.steps(0, 0, d / 2, 0.16, lift, 0.16, 4, tint(WOOD, 1.8));
  ridge(b, lift + h * 0.44, w + 0.2, d + 0.2, roofH, age ? m.roof : THATCH, { spacing: 0.07, front: primary, trim: GOLD, rim: 0.03 });
  // Pontas de cumeeira erguidas (chofas)
  along(b, w, d, (long) => { for (const s of [-1, 1]) b.beam([s * (long / 2 + 0.08), lift + h * 0.44 + roofH, 0], [s * (long / 2 + 0.16), lift + h * 0.44 + roofH + 0.15, 0], 0.032, GOLD); });
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.78, 0.15, LATERITE, { vary: 0.4, course: 0.075, block: 0.15 });
  b.box(0, h * 0.78, 0, length, 0.045, 0.2, m.trim);
  // Budas em nichos no alto do muro
  b.spread(Math.max(2, Math.round(length / 0.19)), length - 0.12, (x) => {
    b.plate([[-0.05, 0], [0.05, 0], [0.045, 0.08], [0, 0.15], [-0.045, 0.08]], x, h * 0.78 + 0.045, 0.04, 0.08, m.stone);
    b.box(x, h * 0.78 + 0.05, 0.045, 0.03, 0.06, 0.012, m.trim);
  });
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // As três torres de Angkor
  const { b, accent } = c;
  b.box(0, -0.13, 0, 0.24, 0.03, 0.01, accent);
  for (const [px, k] of [[-0.08, 0.13], [0.08, 0.13], [0, 0.2]]) b.plate([[-0.035, 0], [0.035, 0], [0.03, k * 0.6], [0, k], [-0.03, k * 0.6]], px, -0.1, 0.006, 0.01, accent);
}, { w: 0.32, tall: 0.36, tails: true });

const monument: Style["monument"] = (c, x, z, scale) => c.b.at(x, 0, z, 0, () => {
  c.b.masonry(0, 0, 0, 0.32, 0.1, 0.3, c.m.stone);
  naga(c, 0, 0.08, 0, 0.82);
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, r * 2.2, h * 0.5, r * 2.2, LATERITE, { inset: 0.02, vary: 0.38, course: 0.075, block: 0.14 });
  b.box(0, h * 0.5, 0, r * 2.35, 0.04, r * 2.35, m.trim);
  b.faces(r * 2.1, r * 2.1, () => b.opening(0, h * 0.16, 0, r * 0.6, h * 0.2, DARK, m.trim, 0.02));
  spire(b, 0, h * 0.53, 0, r * 1.02, h * 0.58, m.trim, { rows: 6 });
}

function gate(c: Ctx, w: number, h: number): void {
  // Portão de Angkor Thom, sob os rostos
  const { b, m } = c;
  for (const s of [-1, 1]) {
    b.masonry(s * w * 0.32, 0, 0, w * 0.26, h * 0.6, 0.3, m.wall, { vary: 0.34 });
    spire(b, s * w * 0.32, h * 0.6, 0, w * 0.12, h * 0.4, m.trim, { rows: 5, sides: 10 });
    b.at(s * w * 0.46, 0, 0.12, 0, () => naga(c, 0, 0, 0, 0.42));
  }
  b.box(0, 0, -0.02, w * 0.4, h * 0.5, 0.18, DARK);
  b.masonry(0, h * 0.44, 0, w * 0.42, h * 0.18, 0.3, m.wall, { vary: 0.34 });
  b.at(0, h * 0.56, 0, 0, () => faceTower(c, w * 0.42, h * 0.74));
}

/** Templo-montanha: terraços e os cinco prasats em quincunce. */
function mountain(c: Ctx, size: number, tiers: number, h: number, tall: number): void {
  const { b, m } = c;
  const rise = h / tiers;
  let s = size;
  for (let i = 0; i < tiers; i++) {
    s = size * (1 - i * 0.17);
    b.masonry(0, rise * i, 0, s, rise * 0.8, s, i % 2 ? tint(m.wall, 0.9) : m.wall, { inset: 0.02, vary: 0.32, course: 0.07, block: 0.15 });
    b.box(0, rise * (i + 0.8), 0, s + 0.015, rise * 0.2, s + 0.015, m.stone);
    if (i < tiers - 1) corners(s * 0.9, s * 0.9, (x, z) => b.box(x, rise * (i + 1), z, 0.06, 0.08, 0.06, m.trim));
  }
  const run = (size - s) / 2 + 0.06;
  flight(b, s / 2 - 0.03, 0, h, run, size * 0.2, m.trim, m.stone);
  b.at(0, 0, 0, QUARTER, () => flight(b, s / 2 - 0.03, 0, h, run, size * 0.2, m.trim, m.stone));
  b.at(0, h, 0, 0, () => {
    const prasat = (x: number, z: number, r: number, k: number) => b.at(x, 0, z, 0, () => {
      b.masonry(0, 0, 0, r * 1.7, k * 0.3, r * 1.7, m.wall, { vary: 0.32, course: 0.06, block: 0.1 });
      b.faces(r * 1.7, r * 1.7, () => {
        b.opening(0, 0, 0, r * 0.5, k * 0.2, DARK, m.trim, 0.018);
        b.plate([[-r * 0.55, 0], [r * 0.55, 0], [0, k * 0.12]], 0, k * 0.23, 0.03, 0.03, GOLD);
      });
      spire(b, 0, k * 0.29, 0, r, k * 0.72, m.trim, { rows: 8 });
    });
    corners(s * 0.68, s * 0.68, (x, z) => prasat(x, z, s * 0.14, tall * 0.62));
    prasat(0, 0, s * 0.21, tall);
    // Galerias ligando as torres
    b.faces(s * 0.68, s * 0.68, (length) => {
      b.box(0, 0, 0, length, tall * 0.12, s * 0.12, m.wall);
      b.box(0, tall * 0.12, 0, length, tall * 0.05, s * 0.15, m.roof);
    });
  });
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => palm(c.b, x, z, k) }, {
  turret, gate,
  keep(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.46, 0.3, 1.14, m.wall, { inset: 0.03, vary: 0.32 });
    flight(b, 0.55, 0, 0.3, 0.28, 0.32, m.trim, m.stone);
    b.at(0, 0.3, -0.04, 0, () => {
      for (const s of [-1, 1]) b.at(s * 0.46, 0, 0, 0, () => faceTower(c, 0.36, 0.72));
      b.at(0, 0, 0, 0, () => faceTower(c, 0.56, 1.14));
    });
  },
});

export const khmer: Style = {
  palettes: [
    { wall: LATERITE, stone: [0.34, 0.2, 0.12], trim: [0.52, 0.36, 0.2], column: [0.3, 0.17, 0.08], roof: THATCH, paint: [0.56, 0.18, 0.05] },
    { wall: [0.44, 0.36, 0.26], stone: [0.32, 0.29, 0.22], trim: [0.6, 0.51, 0.37], column: [0.52, 0.44, 0.32], roof: [0.46, 0.17, 0.07], paint: [0.6, 0.2, 0.05] },
    { wall: [0.42, 0.4, 0.31], stone: [0.3, 0.31, 0.24], trim: [0.58, 0.55, 0.43], column: [0.52, 0.49, 0.38], roof: MOSS, paint: [0.62, 0.36, 0.06] },
    { wall: [0.52, 0.47, 0.36], stone: [0.38, 0.36, 0.29], trim: [0.74, 0.6, 0.32], column: [0.66, 0.55, 0.36], roof: [0.6, 0.22, 0.05], paint: GOLD },
  ],
  crop: "rice",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    mountain(c, 1.2, 2, 0.26, 0.62);
  },
  shed(c, w, d, h) {
    const { b, m, age, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => b.cylinder(x, 0, z, 0.032, h, m.column, 7));
    b.box(0, h - 0.04, 0, w, 0.04, d, primary);
    ridge(b, h, w + 0.18, d + 0.18, Math.min(w, d) * 0.5, age ? m.roof : THATCH, { spacing: 0.07, front: primary, trim: GOLD, rim: 0.03 });
  },
  tree: ({ b }, x, z, scale) => palm(b, x, z, scale, 0.1),
  cityCenter(c) {
    const { b, m, primary } = c;
    // Angkor Wat em miniatura, dentro do fosso
    b.masonry(0, 0, -0.1, 2.74, 0.1, 2.46, m.stone);
    b.box(0, 0.07, -0.1, 2.6, 0.045, 2.32, WATER);
    b.masonry(-0.1, 0.07, -0.26, 2.14, 0.1, 1.7, m.wall, { vary: 0.32 });
    b.at(0, 0.17, 0, 0, () => {
      b.at(-0.1, 0, -0.32, 0, () => mountain(c, 1.42, 3, 0.4, 0.96));
      for (const s of [-1, 1]) roundTree(b, -0.1 + s * 0.92, 0.38, 0.52, JUNGLE);
      b.at(0.84, 0, -0.84, 0, () => house(c, 0.42, 0.44, 0.52));
      b.at(-1.0, 0, -0.86, 0, () => house(c, 0.4, 0.42, 0.5));
    });
    // Calçada das najas sobre a água
    b.masonry(-0.1, 0.06, 0.84, 0.44, 0.1, 0.72, m.trim, { vary: 0.24 });
    for (const s of [-1, 1]) nagaRail(c, -0.1 + s * 0.2, 0.56, 1.14, 0.16);
    b.at(0.88, 0.09, 0.72, 0, () => {
      b.masonry(0, 0, 0, 0.6, 0.06, 0.56, m.stone);
      stoneElephant(b, 0.02, 0.06, 0.02, 0.5, m.trim, primary);
    });
    for (const [x, z] of [[-0.86, 0.84], [-0.68, 0.94], [-0.94, 0.64], [0.4, 0.8]]) b.lathe(x, 0.116, z, [[0.012, 0], [0.05, 0.035]], [0.78, 0.3, 0.42], 6);
    flag(c, 0.42, 1.14, 1.2);
    flag(c, -1.22, 1.16, 1.25);
  },
  temple(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.78, 0.08, 1.78, m.stone);
    b.at(0, 0.08, -0.08, 0, () => mountain(c, 1.42, 4, 0.56, 0.98));
    for (const s of [-1, 1]) {
      naga(c, s * 0.34, 0.08, 0.72, 0.46);
      brazier(b, s * 0.56, 0.08, 0.74, 0.18);
    }
    palm(b, -0.8, 0.72, 0.5);
    flag(c, 0.82, 0.84, 0.95);
  },
  library(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.8, 0.1, 1.8, m.stone);
    b.paving(0, 0.104, 0.2, 1.7, 1.3, m.trim, 0.22);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.16, 0, -0.52, 0, () => house(c, 1.24, 0.58, 0.7));
      b.at(0.62, 0, -0.44, 0, () => faceTower(c, 0.38, 1.02));
      b.at(-0.16, 0, -0.08, 0, () => gallery(c, khmer, 1.0, 6, 0.38, 0.026));
      pool(b, -0.06, 0.44, 0.8, 0.38, m.trim);
      for (const [x, z] of [[-0.24, 0.42], [0.06, 0.5], [0.14, 0.38]]) b.lathe(x, 0.07, z, [[0.01, 0], [0.045, 0.03]], [0.78, 0.3, 0.42], 6);
      palm(b, 0.72, 0.42, 0.66, -0.08);
      monument(c, -0.7, 0.36, 0.55);
    });
    flag(c, 0.74, 0.84, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.1, 1.64, m.stone);
    b.at(0, 0.1, -0.3, 0, () => {
      b.masonry(0, 0, 0, 1.62, 0.16, 0.96, m.wall, { inset: 0.02, vary: 0.3 });
      flight(b, 0.46, 0, 0.16, 0.18, 0.34, m.trim, m.stone);
      b.at(0, 0.16, 0, 0, () => {
        b.masonry(0, 0, 0, 1.36, 0.46, 0.66, m.wall, { vary: 0.3 });
        for (const s of [-1, 1]) {
          shelves(c, s * 0.44, 0.03, 0.34, 0.38, 0.32, m.trim);
          for (const [k, y] of [[1, 0], [0.72, 0.09], [0.4, 0.17]]) b.box(s * 0.42, 0.47 + y, 0, 0.54, 0.1, 0.72 * k, tint(m.roof, 0.86 + y));
        }
        b.at(0, 0, 0, 0, () => faceTower(c, 0.54, 1.12));
        b.at(0, 0, 0.36, 0, () => {
          b.opening(0, 0, 0, 0.18, 0.36, DARK, m.trim, 0.035);
          b.plate([[-0.18, 0], [0.18, 0], [0, 0.16]], 0, 0.4, 0.03, 0.03, GOLD);
        });
      });
    });
    naga(c, -0.4, 0.1, 0.66, 0.4);
    openBook(b, 0.56, 0.74, m.stone, primary);
    amphora(b, -0.7, 0.1, 0.66, 0.2);
    flag(c, 0.84, 0.46, 1.0);
  },
  tower(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 0.84, 0.18, 0.84, m.stone, { inset: 0.03 });
    b.at(0, 0.18, 0, 0, () => {
      b.masonry(0, 0, 0, 0.64, 0.5, 0.64, LATERITE, { vary: 0.36 });
      b.at(0, 0, 0.32, 0, () => b.opening(0, 0, 0, 0.17, 0.3, DARK, m.trim, 0.035));
      b.at(0.32, 0.1, 0, QUARTER, () => b.box(0, 0, 0.006, 0.18, 0.32, 0.018, c.primary));
      b.box(0, 0.5, 0, 0.7, 0.04, 0.7, m.trim);
      b.at(0, 0.54, 0, 0, () => faceTower(c, 0.56, 1.02));
    });
  },
  palace(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, 0, 3.72, 0.12, 3.72, m.stone, { inset: 0.02 });
    b.box(0, 0.08, 0, 3.56, 0.055, 3.56, WATER);
    b.masonry(0, 0.08, -0.2, 3.1, 0.12, 2.9, m.wall, { vary: 0.32 });
    b.paving(0, 0.204, -0.2, 3.04, 2.84, m.trim, 0.26);
    b.at(0, 0.2, 0, 0, () => {
      b.at(0, 0, -1.58, 0, () => wall(c, 2.9, 0.46));
      b.at(-1.48, 0, -0.2, QUARTER, () => wall(c, 2.7, 0.46));
      // Palácio Real sobre o terraço dos elefantes, com a torre de ouro
      b.at(0, 0, -0.76, 0, () => {
        b.masonry(0, 0, 0, 2.6, 0.3, 1.42, m.wall, { inset: 0.03, vary: 0.3 });
        b.at(0, 0, 0.71, 0, () => b.spread(5, 2.1, (x) => { if (Math.abs(x) > 0.3) stoneElephant(b, x, 0.02, 0, 0.26, m.trim, primary); }));
        flight(b, 0.7, 0, 0.3, 0.3, 0.5, m.trim, m.stone);
        b.at(0, 0.3, -0.04, 0, () => {
          for (const s of [-1, 1]) b.at(s * 0.86, 0, 0, 0, () => {
            house(c, 0.62, 1.06, 0.66);
            spire(b, 0, 0.66, 0, 0.18, 0.5, m.trim, { rows: 6 });
          });
          b.masonry(0, 0, 0, 1.0, 0.62, 1.0, m.wall, { vary: 0.3 });
          b.faces(1.0, 1.0, () => {
            b.opening(0, 0, 0, 0.26, 0.46, DARK, GOLD, 0.045);
            b.plate([[-0.32, 0], [0.32, 0], [0.2, 0.16], [0, 0.28], [-0.2, 0.16]], 0, 0.52, 0.04, 0.05, GOLD);
          });
          b.at(0, 0, 0.58, 0, () => gallery(c, khmer, 0.9, 4, 0.5, 0.036));
          for (const [i, k] of [1.12, 0.9, 0.68].entries()) b.box(0, 0.62 + i * 0.12, 0, k, 0.12, k, i % 2 ? GOLD : m.roof);
          corners(0.84, 0.84, (x, z) => spire(b, x, 0.72, z, 0.11, 0.42, m.trim, { rows: 5, sides: 8 }));
          spire(b, 0, 0.98, 0, 0.34, 1.0, GOLD, { rows: 9 });
        });
      });
      for (const s of [-1, 1]) {
        b.at(s * 1.14, 0, 0.56, 0, () => faceTower(c, 0.5, 1.02));
        pool(b, s * 0.64, 0.62, 0.52, 0.5, m.trim);
        monument(c, s * 0.3, 0.98, 0.86);
        brazier(b, s * 0.86, 0, 1.06, 0.32);
        palm(b, s * 1.4, 1.06, 0.8, -0.1 * s);
      }
    });
    // Calçada com najas até o portão dos rostos
    b.masonry(0, 0.06, 1.48, 0.72, 0.15, 0.7, m.trim, { vary: 0.24 });
    for (const s of [-1, 1]) {
      nagaRail(c, s * 0.32, 1.26, 1.72, 0.2);
      flag(c, s * 0.62, 1.72, 1.55);
      for (const z of [1.42, 1.6]) b.lathe(s * (1.0 + (z - 1.4)), 0.135, z, [[0.015, 0], [0.06, 0.04]], [0.78, 0.3, 0.42], 6);
    }
  },
};
