// Inglaterra: casas de enxaimel com andar em balanço, igreja gótica de flecha e contrafortes, castelo normando
// de torres redondas, tijolo Tudor e chaminés altas.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { barrel, beast, brazier, bush, crown, DARK, GOLD, roundTree, WATER, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, corners, finial, gallery, lancet, pennants, ridge, standard, THATCH } from "./parts";

const OAK: Rgb = [0.09, 0.05, 0.03];
const DAUB: Rgb = [0.84, 0.79, 0.66];
const BRICK: Rgb = [0.42, 0.13, 0.07];
const GLASS: Rgb = [0.12, 0.24, 0.4];
const OAK_LEAF: Rgb = [0.07, 0.2, 0.04];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  // Feixe gótico
  b.box(x, y, z, r * 3.2, h * 0.06, r * 3.2, m.stone);
  b.cylinder(x, y + h * 0.06, z, r * 0.9, h * 0.84, m.column, 8);
  for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) b.cylinder(x + dx * r * 0.8, y + h * 0.06, z + dz * r * 0.8, r * 0.42, h * 0.84, tint(m.column, 1.12), 5);
  b.lathe(x, y + h * 0.88, z, [[r * 1.1, 0], [r * 1.9, h * 0.08], [r * 1.9, h * 0.12]], m.trim, 8);
};

/** Enxaimel: painéis claros entre esteios e escoras de carvalho. */
function timbered({ b }: Ctx, y: number, w: number, d: number, h: number, windows = true): void {
  b.box(0, y, 0, w, h, d, DAUB);
  b.faces(w, d, (length, front) => {
    const count = Math.max(2, Math.round(length / 0.19));
    const bay = (length - 0.03) / count;
    for (const t of [0, 0.94]) b.box(0, y + h * t, 0.003, length, 0.03, 0.02, OAK);
    b.spread(count + 1, length - 0.03, (x) => b.box(x, y, 0.003, 0.026, h, 0.02, OAK));
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5 - count / 2) * bay;
      if (windows && (i + (front ? 0 : 1)) % 2) {
        b.box(x, y + h * 0.36, 0.004, bay * 0.72, h * 0.42, 0.02, OAK);
        b.box(x, y + h * 0.4, 0.008, bay * 0.6, h * 0.34, 0.02, GLASS);
        b.box(x, y + h * 0.4, 0.012, 0.01, h * 0.34, 0.02, DAUB);
      } else {
        const lean = i % 4 < 2 ? 1 : -1;
        b.beam([x - (lean * bay) / 2, y + 0.02, 0.006], [x + (lean * bay) / 2, y + h * 0.94, 0.006], 0.024, OAK);
      }
    }
  });
}

function chimney({ b }: Ctx, x: number, y: number, z: number, h: number): void {
  b.masonry(x, y, z, 0.12, h, 0.12, BRICK, { course: 0.04, block: 0.06 });
  for (const s of [-1, 1]) b.cylinder(x + s * 0.03, y + h, z, 0.022, 0.09, tint(BRICK, 1.2), 6);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const door = (y = 0) => b.at(0, y, d / 2, 0, () => {
    b.opening(0, 0, 0, 0.13, h * 0.32, tint(WOOD, 1.2), OAK);
    b.box(0, h * 0.36, 0.05, 0.2, 0.025, 0.1, primary);
  });
  const roofH = Math.min(w, d) * 0.62;
  if (age === 0) {
    // Casa saxã de taipa e palha
    b.masonry(0, 0, 0, w, h * 0.12, d, m.stone);
    timbered(c, h * 0.12, w - 0.02, d - 0.02, h * 0.46);
    door();
    ridge(b, h * 0.56, w + 0.2, d + 0.2, roofH * 1.15, THATCH, { spacing: 0.07, front: DAUB, trim: OAK });
    return;
  }
  b.masonry(0, 0, 0, w - 0.08, h * 0.38, d - 0.08, age >= 3 ? BRICK : m.stone, { course: 0.06, block: 0.12 });
  door(0);
  b.faces(w - 0.08, d - 0.08, (length, front) => b.spread(2, length * 0.62, (x) => {
    if (!front || length > 0.5) lancet(b, x, h * 0.1, 0.002, 0.07, h * 0.2, GLASS, m.trim, 0.016);
  }));
  // Andar em balanço
  b.box(0, h * 0.37, 0, w + 0.03, 0.03, d + 0.03, OAK);
  timbered(c, h * 0.39, w, d, h * 0.4);
  ridge(b, h * 0.79, w + 0.16, d + 0.16, roofH, m.roof, { spacing: 0.075, front: DAUB, trim: OAK, rim: 0.035 });
  // Água-furtada e chaminé
  if (w > 0.7 && w > d) b.at(w * 0.2, h * 0.8, d * 0.3, 0, () => {
    b.box(0, 0, 0, 0.2, 0.15, 0.2, DAUB);
    b.box(0, 0.03, 0.095, 0.11, 0.1, 0.02, GLASS);
    b.gable(0, 0.15, 0, 0.26, 0.28, 0.13, m.roof, { spacing: 0.07, front: DAUB, trim: OAK, rim: 0.022 });
  });
  along(b, w, d, (long) => chimney(c, -long * 0.32, h * 0.8, -0.04, roofH + 0.12));
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h, 0.15, m.stone, { vary: 0.32, course: 0.075, block: 0.16 });
  b.box(0, h * 0.86, 0, length, 0.03, 0.19, m.trim);
  b.spread(Math.max(2, Math.round(length / 0.36)), length - 0.2, (x) => {
    b.box(x, h * 0.4, 0.078, 0.018, h * 0.24, 0.006, DARK);
    b.box(x, h * 0.5, 0.078, 0.05, 0.016, 0.006, DARK);
  });
  b.spread(Math.max(2, Math.round(length / 0.17)), length - 0.1, (x) => b.box(x, h, 0, 0.095, 0.085, 0.15, m.stone));
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Cruz de São Jorge nas cores do império
  const { b, accent } = c;
  b.box(0, -0.15, -0.012, 0.055, 0.3, 0.016, accent);
  b.box(0, -0.028, -0.012, 0.38, 0.055, 0.016, accent);
}, { w: 0.38, tall: 0.3 });

/** Cruz alta de pedra, com o anel e os nós entalhados. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => b.at(x, 0, z, 0.15, () => {
  const stone = tint(m.stone, 1.35);
  b.masonry(0, 0, 0, 0.3, 0.09, 0.24, m.stone);
  b.masonry(0, 0.09, 0, 0.2, 0.06, 0.16, m.stone);
  b.beam([0, 0.14, 0], [0, 0.68, 0], 0.075, stone);
  b.box(0, 0.48, 0, 0.3, 0.07, 0.07, stone);
  for (let i = 0; i < 10; i++) {
    const [p, q] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
    b.beam([Math.cos(p) * 0.115, 0.515 + Math.sin(p) * 0.115, 0], [Math.cos(q) * 0.115, 0.515 + Math.sin(q) * 0.115, 0], 0.034, tint(stone, 0.85));
  }
  for (let i = 0; i < 4; i++) b.box(0, 0.2 + i * 0.07, 0.04, 0.04, 0.035, 0.012, tint(stone, i % 2 ? 0.7 : 0.8));
  b.box(0, 0.495, 0.042, 0.05, 0.05, 0.014, GOLD);
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, age, primary } = c;
  b.cylinder(0, 0, 0, r * 1.2, h * 0.12, m.stone, 14, r * 1.06);
  b.cylinder(0, h * 0.12, 0, r * 1.02, h * 0.78, tint(m.stone, 1.08), 14, r);
  for (const [a, t] of [[0.4, 0.3], [1.2, 0.52], [0.9, 0.7]]) b.box(Math.cos(a) * r, h * t, Math.sin(a) * r, r * 0.14, h * 0.12, r * 0.14, DARK);
  b.lathe(0, h * 0.86, 0, [[r, 0], [r * 1.18, h * 0.05], [r * 1.18, h * 0.12]], m.trim, 14);
  for (let i = 0; i < 9; i++) b.box(Math.cos(i * 0.698) * r * 1.08, h * 0.98, Math.sin(i * 0.698) * r * 1.08, r * 0.34, h * 0.07, r * 0.34, m.stone);
  if (age >= 2) {
    b.lathe(0, h, 0, [[r * 0.9, 0], [r * 0.84, 0.02], [0, r * 1.9]], m.roof, 12, 0.88);
    finial(b, 0, h + r * 1.85, 0, 0.12);
  } else {
    b.cylinder(0, h, 0, 0.016, 0.3, WOOD, 5);
    b.box(0.09, h + 0.18, 0, 0.17, 0.11, 0.014, primary);
  }
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w * 0.62, h * 0.86, 0.3, m.stone, { vary: 0.3 });
  b.at(0, 0, 0.15, 0, () => {
    lancet(b, 0, 0, 0.004, w * 0.32, h * 0.56, DARK, m.trim, 0.035);
    // Grade levadiça
    b.spread(5, w * 0.24, (x) => b.box(x, h * 0.16, 0.034, 0.014, h * 0.3, 0.01, tint(WOOD, 1.6)));
    for (const y of [0.22, 0.34]) b.box(0, h * y, 0.036, w * 0.28, 0.014, 0.01, tint(WOOD, 1.6));
    pennants(c, w * 0.23, h * 0.36, 0.02, h * 0.36);
  });
  crown(b, h * 0.86, w * 0.64, 0.32, 0.08, m.stone);
  for (const s of [-1, 1]) b.at(s * w * 0.4, 0, 0.02, 0, () => turret(c, h, w * 0.13));
}

/** Nave gótica com contrafortes, rosácea e a torre com flecha. */
function church(c: Ctx, w: number, d: number, h: number, spireH: number): void {
  const { b, m, primary } = c;
  const nave = w * 0.52;
  b.masonry(0, 0, 0, w, h * 0.46, d, m.stone, { vary: 0.24 });
  for (const s of [-1, 1]) b.at(s * w * 0.38, h * 0.46, 0, 0, () => b.gable(0, 0, 0, w * 0.26, d + 0.04, 0.12, m.roof, { front: m.stone, trim: m.trim, spacing: 0.07, rim: 0.025 }));
  b.masonry(0, 0, 0, nave, h * 0.84, d + 0.02, m.stone, { vary: 0.24 });
  b.gable(0, h * 0.84, 0, nave + 0.1, d + 0.1, w * 0.36, m.roof, { front: m.stone, trim: m.trim, spacing: 0.07 });
  b.at(0, 0, d / 2 + 0.01, 0, () => {
    lancet(b, 0, 0, 0.004, nave * 0.36, h * 0.36, DARK, m.trim, 0.04);
    const ring = (r: number): [number, number][] => Array.from({ length: 12 }, (_, i) => [Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r]);
    b.plate(ring(nave * 0.26), 0, h * 0.64, 0.02, 0.03, m.trim);
    b.plate(ring(nave * 0.2), 0, h * 0.64, 0.028, 0.01, GLASS);
    for (let i = 0; i < 4; i++) b.beam([-Math.cos(i * 0.785) * nave * 0.2, h * 0.64 - Math.sin(i * 0.785) * nave * 0.2, 0.026], [Math.cos(i * 0.785) * nave * 0.2, h * 0.64 + Math.sin(i * 0.785) * nave * 0.2, 0.026], 0.014, i % 2 ? GOLD : m.trim);
    b.box(0, h * 0.42, 0.01, nave, 0.03, 0.03, primary);
  });
  const bays = Math.max(3, Math.round(d / 0.28));
  b.at(w / 2, 0, 0, QUARTER, () => {
    b.spread(bays, d - d / bays, (x) => lancet(b, x, h * 0.08, 0.002, 0.09, h * 0.3, GLASS, m.trim, 0.018));
    b.spread(bays + 1, d - 0.05, (x) => {
      b.box(x, 0, 0.05, 0.05, h * 0.4, 0.12, m.trim);
      b.addCone(v3(x, h * 0.4, 0.08), 0.03, 0.14, 5, 0, m.trim);
      b.beam([x, h * 0.42, 0.06], [x, h * 0.74, -w * 0.23], 0.035, m.trim); // arcobotante
    });
  });
  b.at(nave / 2, 0, 0, QUARTER, () => b.spread(bays, d - d / bays, (x) => lancet(b, x, h * 0.54, 0.002, 0.08, h * 0.24, GLASS, m.trim, 0.016)));
  // Torre
  b.at(-w * 0.32, 0, d * 0.34, 0, () => {
    const s = w * 0.34;
    b.masonry(0, 0, 0, s, h * 1.12, s, m.stone, { vary: 0.24 });
    b.faces(s, s, () => {
      b.spread(2, s * 0.44, (x) => lancet(b, x, h * 0.76, 0.002, s * 0.22, h * 0.26, DARK, m.trim, 0.016));
      for (const t of [0.42, 0.7]) b.box(0, h * t, 0.004, s + 0.03, 0.025, 0.02, m.trim);
    });
    b.box(0, h * 1.12, 0, s + 0.05, 0.04, s + 0.05, m.trim);
    corners(s, s, (x, z) => b.addCone(v3(x, h * 1.14, z), s * 0.13, s * 0.6, 6, 0, m.trim));
    b.lathe(0, h * 1.15, 0, [[s * 0.44, 0], [0, spireH]], c.age >= 2 ? m.roof : tint(WOOD, 1.6), 8, 0.86);
    b.box(0, h * 1.13 + spireH, 0, 0.018, 0.13, 0.018, GOLD);
    b.box(0, h * 1.2 + spireH, 0, 0.075, 0.018, 0.018, GOLD);
  });
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => roundTree(c.b, x, z, k, OAK_LEAF) }, {
  turret, gate,
  keep(c) {
    // Torre de menagem normanda, como a Torre Branca
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 1.4, 0.16, 1.12, m.stone, { inset: 0.05 });
    b.at(0, 0.16, -0.02, 0, () => {
      b.masonry(0, 0, 0, 1.08, 0.94, 0.86, tint(m.trim, 0.94), { vary: 0.2 });
      b.faces(1.08, 0.86, (length, front) => {
        b.spread(4, length - 0.04, (x) => b.box(x, 0, 0.012, 0.07, 0.94, 0.05, m.trim));
        for (const y of [0.32, 0.62]) b.spread(3, length * 0.62, (x) => b.arch(x, y, 0.002, 0.1, 0.18, front && y < 0.4 && !x ? DARK : GLASS, m.trim, 0.018));
        b.box(0, 0.26, 0.012, length, 0.03, 0.04, m.trim);
      });
      b.at(0, 0, 0.43, 0, () => lancet(b, 0, 0, 0.03, 0.17, 0.24, DARK, primary));
      crown(b, 0.94, 1.1, 0.88, 0.09, m.stone);
      corners(1.08, 0.86, (x, z) => {
        b.masonry(x, 0, z, 0.2, 1.12, 0.2, m.trim, { vary: 0.2 });
        crown2(c, x, 1.12, z);
        if (age >= 1) {
          b.dome(x, 1.12, z, 0.11, 0.14, age >= 2 ? m.roof : tint(WOOD, 1.5), 10);
          finial(b, x, 1.25, z, 0.14);
        }
      });
    });
  },
});

function crown2({ b, m }: Ctx, x: number, y: number, z: number): void {
  b.at(x, 0, z, 0, () => crown(b, y, 0.22, 0.22, 0.05, m.stone, { depth: 0.035 }));
}

export const inglaterra: Style = {
  palettes: [
    { wall: DAUB, stone: [0.36, 0.33, 0.27], trim: [0.46, 0.4, 0.3], column: [0.28, 0.17, 0.08], roof: THATCH, paint: [0.4, 0.12, 0.06] },
    { wall: DAUB, stone: [0.42, 0.4, 0.35], trim: [0.58, 0.54, 0.45], column: [0.56, 0.52, 0.44], roof: [0.32, 0.19, 0.1], paint: [0.46, 0.1, 0.06] },
    { wall: DAUB, stone: [0.48, 0.45, 0.39], trim: [0.68, 0.64, 0.54], column: [0.66, 0.62, 0.53], roof: [0.19, 0.22, 0.26], paint: [0.05, 0.14, 0.38] },
    { wall: BRICK, stone: [0.54, 0.51, 0.45], trim: [0.78, 0.74, 0.64], column: [0.76, 0.72, 0.63], roof: [0.16, 0.2, 0.26], paint: [0.05, 0.14, 0.38] },
  ],
  crop: "wheat",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    house(c, 1.5, 0.9, 0.76);
  },
  shed(c, w, d, h) {
    const { b, m, age } = c;
    corners(w - 0.12, d - 0.12, (x, z) => {
      b.box(x, 0, z, 0.055, h, 0.055, OAK);
      b.beam([x, h * 0.62, z], [x - Math.sign(x) * 0.13, h, z], 0.03, OAK);
    });
    b.box(0, h - 0.03, 0, w, 0.04, d, OAK);
    ridge(b, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.44, age ? m.roof : THATCH, { spacing: 0.075, front: DAUB, trim: OAK, rim: 0.03 });
  },
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale * 1.15, OAK_LEAF),
  cityCenter(c) {
    const { b, m, primary, accent } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.1, 2.46, m.stone);
    b.paving(0, 0.104, 0, 2.62, 2.34, [0.42, 0.38, 0.31], 0.18);
    b.at(0, 0.1, 0, 0, () => {
      // Paço do condado, a torre do relógio, casas e o poço
      b.at(-0.28, 0, -0.62, 0, () => {
        b.masonry(0, 0, 0, 1.6, 0.58, 0.9, m.stone, { vary: 0.24 });
        b.faces(1.6, 0.9, (length, front) => b.spread(front ? 6 : 3, length * 0.82, (x) => { if (!front || Math.abs(x) > 0.2) lancet(b, x, 0.1, 0.002, 0.13, 0.36, GLASS, m.trim, 0.022); }));
        b.box(0, 0.5, 0, 1.62, 0.04, 0.92, primary);
        crown(b, 0.58, 1.64, 0.94, 0.07, m.trim);
        ridge(b, 0.58, 1.5, 0.8, 0.44, m.roof, { front: m.stone, trim: m.trim, spacing: 0.08 });
        b.at(0, 0, 0.42, 0, () => {
          b.masonry(0, 0, 0, 0.44, 1.22, 0.42, m.stone, { vary: 0.24 });
          lancet(b, 0, 0, 0.214, 0.2, 0.36, DARK, m.trim, 0.035);
          b.faces(0.44, 0.42, () => {
            b.plate(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * 0.13, Math.sin(i * 0.5236) * 0.13]), 0, 0.98, 0.016, 0.02, GOLD);
            b.plate(Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos(i * 0.5236) * 0.105, Math.sin(i * 0.5236) * 0.105]), 0, 0.98, 0.022, 0.01, DAUB);
            b.beam([0, 0.98, 0.026], [0, 1.06, 0.026], 0.014, DARK);
            b.beam([0, 0.98, 0.026], [0.055, 0.95, 0.026], 0.014, DARK);
          });
          b.box(0, 1.22, 0, 0.5, 0.04, 0.48, m.trim);
          corners(0.44, 0.42, (x, z) => b.addCone(v3(x, 1.26, z), 0.05, 0.22, 6, 0, m.trim));
          b.lathe(0, 1.26, 0, [[0.23, 0], [0, 0.56]], m.roof, 8, 0.86);
          finial(b, 0, 1.8, 0, 0.16);
        });
      });
      b.at(0.98, 0, -0.68, 0, () => house(c, 0.52, 0.6, 0.72));
      b.at(1.02, 0, 0.08, 0, () => house(c, 0.46, 0.5, 0.6));
      b.at(-1.04, 0, 0.42, 0, () => house(c, 0.44, 0.52, 0.58));
      b.at(0.36, 0, 0.62, 0, () => {
        b.cylinder(0, 0, 0, 0.17, 0.16, m.stone, 10);
        b.cylinder(0, 0.14, 0, 0.13, 0.03, WATER, 10);
        for (const s of [-1, 1]) b.box(s * 0.15, 0.14, 0, 0.03, 0.3, 0.03, OAK);
        b.at(0, 0.44, 0, QUARTER, () => b.gable(0, 0, 0, 0.3, 0.44, 0.16, m.roof, { spacing: 0.07, trim: OAK, rim: 0.022 }));
      });
      monument(c, -0.3, 0.82, 0.76);
      barrel(b, 0.74, 0, 0.66, 0.18);
      roundTree(b, 1.0, 0.72, 0.68, OAK_LEAF);
      for (const [i, x] of [-0.78, -0.66, -0.54].entries()) bush(b, x, 0, 0.94, 0.05, i % 2 ? accent : OAK_LEAF);
    });
    flag(c, 0.62, 1.18, 1.25);
    flag(c, -1.24, 1.18, 1.2);
  },
  temple(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.78, 0.1, 1.78, m.stone);
    b.paving(0, 0.104, 0, 1.72, 1.72, [0.16, 0.26, 0.07], 0.3);
    b.at(0.04, 0.1, -0.14, 0, () => church(c, 1.04, 1.24, 0.86, 0.66));
    monument(c, 0.72, 0.74, 0.55);
    for (const [x, z] of [[-0.72, 0.72], [-0.58, 0.8]]) b.arch(x, 0.1, z, 0.08, 0.14, tint(m.stone, 1.2), m.stone, 0.01);
    roundTree(b, -0.76, -0.68, 0.5, OAK_LEAF);
    flag(c, 0.4, 0.84, 0.9);
  },
  library(c) {
    const { b, m } = c;
    // Colégio: capela, ala de tijolo e claustro
    b.masonry(0, 0, 0, 1.8, 0.09, 1.8, m.stone);
    b.paving(-0.1, 0.094, 0.36, 1.4, 0.9, [0.16, 0.28, 0.07], 0.24);
    b.at(0, 0.09, 0, 0, () => {
      b.at(0.5, 0, -0.32, 0, () => church(c, 0.62, 0.96, 0.66, 0.42));
      b.at(-0.36, 0, -0.56, 0, () => house(c, 0.94, 0.5, 0.74));
      b.at(-0.72, 0, 0.14, 0, () => house(c, 0.34, 0.72, 0.56));
      b.at(-0.12, 0, -0.2, 0, () => gallery(c, inglaterra, 0.7, 4, 0.36, 0.024));
      monument(c, -0.12, 0.38, 0.66);
      roundTree(b, 0.62, 0.62, 0.56, OAK_LEAF);
    });
    flag(c, 0.14, 0.84, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.12, 1.64, m.stone);
    b.steps(0, 0, 0.77, 0.6, 0.12, 0.12, 3, m.trim);
    b.at(0, 0.12, -0.3, 0, () => {
      b.masonry(0, 0, 0, 1.56, 0.6, 0.84, m.stone, { vary: 0.24 });
      for (const s of [-1, 1]) shelves(c, s * 0.52, 0.06, 0.43, 0.38, 0.38, m.trim);
      b.at(0.78, 0, 0, QUARTER, () => b.spread(3, 0.56, (x) => lancet(b, x, 0.12, 0.002, 0.13, 0.36, GLASS, m.trim, 0.02)));
      b.box(0, 0.54, 0, 1.58, 0.03, 0.86, primary);
      crown(b, 0.6, 1.6, 0.88, 0.07, m.trim);
      ridge(b, 0.6, 1.44, 0.72, 0.36, m.roof, { front: m.stone, trim: m.trim, spacing: 0.08 });
      b.at(0, 0, 0.36, 0, () => {
        // Portal entre duas torretas octogonais
        b.masonry(0, 0, 0, 0.42, 0.84, 0.24, m.trim, { vary: 0.16 });
        lancet(b, 0, 0, 0.122, 0.22, 0.5, DARK, m.stone, 0.035);
        for (const s of [-1, 1]) {
          b.cylinder(s * 0.25, 0, 0.04, 0.075, 1.0, m.trim, 8);
          b.lathe(s * 0.25, 1.0, 0.04, [[0.09, 0], [0.06, 0.08], [0, 0.18]], m.roof, 8);
        }
        b.gable(0, 0.84, 0, 0.44, 0.26, 0.22, m.roof, { front: m.trim, trim: m.trim, spacing: 0.07, rim: 0.03 });
      });
    });
    openBook(b, 0.56, 0.74, m.stone, primary);
    monument(c, -0.6, 0.68, 0.56);
    flag(c, 0.84, 0.46, 1.05);
  },
  tower(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 0.84, 0.14, 0.84, m.stone, { inset: 0.02 });
    b.at(0, 0.14, 0, 0, () => {
      turret(c, 1.34, 0.31);
      b.at(0, 0, 0.32, 0, () => lancet(b, 0, 0, 0.006, 0.16, 0.34, DARK, m.trim));
      b.at(0.32, 0.5, 0, QUARTER, () => b.box(0, 0, 0.006, 0.18, 0.36, 0.018, primary));
    });
    if (age === 2) brazier(b, 0.34, 0.14, 0.34, 0.2);
  },
  palace(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 3.72, 0.14, 3.72, m.stone, { inset: 0.02 });
    b.paving(0, 0.145, 0, 3.58, 3.58, [0.46, 0.42, 0.34], 0.22);
    const brick = age >= 3 ? BRICK : tint(m.stone, 1.05);
    b.at(0, 0.14, 0, 0, () => {
      b.at(0, 0, -1.72, 0, () => wall(c, 3.4, 0.48));
      b.at(-1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.48));
      b.at(1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.32));
      for (const s of [-1, 1]) b.at(s * 1.14, 0, 1.7, 0, () => wall(c, 1.12, 0.32));
      // Palácio real: corpo de janelas altas, portaria de torres octogonais e a capela
      b.at(0, 0, -0.84, 0, () => {
        b.masonry(0, 0, 0, 2.7, 0.92, 1.14, brick, { course: 0.055, block: 0.13, vary: 0.24 });
        b.faces(2.7, 1.14, (length, front) => {
          for (const y of [0.1, 0.52]) b.spread(front ? 9 : 4, length - 0.3, (x) => {
            if (front && Math.abs(x) < 0.36) return;
            b.opening(x, y, 0, 0.15, 0.28, GLASS, m.trim, 0.022);
            b.box(x, y, 0.028, 0.012, 0.28, 0.01, m.trim);
            b.box(x, y + 0.14, 0.028, 0.15, 0.012, 0.01, m.trim);
          });
          b.box(0, 0.44, 0.004, length, 0.03, 0.03, primary);
        });
        crown(b, 0.92, 2.74, 1.18, 0.09, m.trim);
        ridge(b, 0.92, 2.5, 0.96, 0.46, m.roof, { front: brick, trim: m.trim, spacing: 0.085 });
        for (const x of [-0.94, -0.6, 0.6, 0.94]) chimney(c, x, 0.98, -0.28, 0.56);
        corners(2.7, 1.14, (x, z) => b.at(x, 0, z, 0, () => {
          b.cylinder(0, 0, 0, 0.14, 1.3, brick, 8);
          for (const t of [0.44, 0.9, 1.26]) b.cylinder(0, t, 0, 0.155, 0.045, m.trim, 8);
          b.dome(0, 1.3, 0, 0.15, 0.2, m.roof, 8);
          finial(b, 0, 1.48, 0, 0.2);
        }));
        b.at(0, 0, 0.6, 0, () => {
          b.masonry(0, 0, 0, 0.66, 1.24, 0.34, m.trim, { vary: 0.16 });
          lancet(b, 0, 0, 0.174, 0.3, 0.54, DARK, brick, 0.045);
          b.opening(0, 0.68, 0.17, 0.34, 0.34, GLASS, brick, 0.03);
          for (const x of [-0.06, 0.06]) b.box(x, 0.68, 0.2, 0.014, 0.34, 0.01, m.trim);
          b.box(0, 1.08, 0.176, 0.16, 0.12, 0.016, GOLD);
          crown(b, 1.24, 0.7, 0.38, 0.09, m.trim);
          for (const s of [-1, 1]) b.at(s * 0.42, 0, 0.06, 0, () => {
            b.cylinder(0, 0, 0, 0.14, 1.52, brick, 8);
            for (const t of [0.4, 0.8, 1.2, 1.48]) b.cylinder(0, t, 0, 0.155, 0.045, m.trim, 8);
            b.dome(0, 1.52, 0, 0.15, 0.22, m.roof, 8);
            finial(b, 0, 1.72, 0, 0.22);
          });
        });
      });
      b.at(1.18, 0, 0.62, 0, () => church(c, 0.76, 1.06, 0.74, 0.62));
      b.at(-1.24, 0, 0.54, 0, () => house(c, 0.72, 0.9, 0.78));
      // Jardim formal com a fonte e os leões da rainha
      b.box(-0.02, 0, 0.92, 1.24, 0.02, 0.8, [0.14, 0.27, 0.06]);
      for (const s of [-1, 1]) for (const z of [0.6, 1.24]) for (let i = 0; i < 4; i++) bush(b, s * (0.2 + i * 0.12), 0, z, 0.06, i % 2 ? [0.5, 0.06, 0.08] : OAK_LEAF);
      b.cylinder(0, 0, 0.92, 0.24, 0.09, m.trim, 12);
      b.cylinder(0, 0.07, 0.92, 0.2, 0.03, WATER, 12);
      b.lathe(0, 0.08, 0.92, [[0.05, 0], [0.03, 0.14], [0.11, 0.2], [0.02, 0.22], [0.02, 0.32], [0, 0.36]], m.trim, 10);
      for (const s of [-1, 1]) {
        beast(b, s * 0.46, 0, 1.52, 0.5, GOLD, { lying: true });
        flag(c, s * 0.72, 1.72, 1.5);
        roundTree(b, s * 1.5, 1.42, 0.72, OAK_LEAF);
      }
      b.at(0, 0, 1.64, 0, () => gate(c, 0.86, 0.72));
    });
  },
};
