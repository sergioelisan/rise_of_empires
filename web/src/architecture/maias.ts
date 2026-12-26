// Maias: pirâmides de degraus com templo e cresta no alto, palácios de abóbada falsa com frisos de máscaras,
// estuque vermelho e creme, estelas, o jogo de bola e o observatório.

import { tint, type Rgb } from "../lowpoly";
import { fortress } from "./fortress";
import { amphora, brazier, bush, DARK, GOLD, palm, roundTree, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, corners, flight, gallery, pyramid, ridge, THATCH } from "./parts";

const JADE: Rgb = [0.03, 0.36, 0.24];
const STUCCO: Rgb = [0.82, 0.74, 0.58];
const RED: Rgb = [0.52, 0.09, 0.05];
const JUNGLE: Rgb = [0.05, 0.2, 0.04];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.box(x, y, z, r * 3, h * 0.06, r * 3, m.stone);
  b.cylinder(x, y + h * 0.06, z, r * 1.15, h * 0.84, m.column, 9);
  for (const t of [0.3, 0.6]) b.cylinder(x, y + h * t, z, r * 1.3, h * 0.05, m.paint, 9);
  b.box(x, y + h * 0.9, z, r * 3.4, h * 0.1, r * 3.4, m.trim);
};

/** Máscara de Chaac: olhos, dentes e nariz em gancho, sobre uma face +Z. */
function mask({ b, m, primary }: Ctx, x: number, y: number, s: number): void {
  b.box(x, y, 0.004, s, s * 0.8, 0.02, m.paint);
  for (const k of [-1, 1]) {
    b.box(x + k * s * 0.27, y + s * 0.42, 0.012, s * 0.24, s * 0.22, 0.026, m.trim);
    b.box(x + k * s * 0.27, y + s * 0.46, 0.02, s * 0.1, s * 0.12, 0.028, DARK);
    b.box(x + k * s * 0.46, y + s * 0.1, 0.012, s * 0.1, s * 0.3, 0.026, primary);
  }
  b.box(x, y + s * 0.06, 0.012, s * 0.5, s * 0.14, 0.026, m.trim);
  b.beam([x, y + s * 0.45, 0.02], [x, y + s * 0.3, s * 0.42 + 0.02], s * 0.13, JADE);
}

/** Edifício de pedra com portas trapezoidais, friso em treliça e cornijas chanfradas. */
function block(c: Ctx, w: number, d: number, h: number, masks = true): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w, h * 0.58, d, m.wall, { vary: 0.16 });
  b.box(0, h * 0.56, 0, w + 0.06, h * 0.05, d + 0.06, m.trim);
  b.box(0, h * 0.61, 0, w + 0.02, h * 0.27, d + 0.02, m.paint);
  b.box(0, h * 0.88, 0, w + 0.07, h * 0.05, d + 0.07, m.trim);
  b.box(0, h * 0.93, 0, w + 0.1, h * 0.05, d + 0.1, primary);
  b.box(0, h * 0.98, 0, w + 0.04, h * 0.02 + 0.008, d + 0.04, m.trim);
  b.faces(w, d, (length, front) => {
    const doors = Math.max(1, Math.round(length / 0.34));
    b.spread(doors, length * (1 - 1 / doors), (x) => {
      if (front || doors > 1) b.plate([[-0.065, 0], [0.065, 0], [0.065, h * 0.28], [0.03, h * 0.44], [-0.03, h * 0.44], [-0.065, h * 0.28]], x, 0, 0.012, 0.012, DARK);
      if (masks) b.at(x, 0, 0.01, 0, () => mask(c, 0, h * 0.62, h * 0.3));
    });
    // Treliça de pedra entre as máscaras
    b.spread(Math.round(length / 0.09), length - 0.06, (x, i) => b.box(x, h * (i % 2 ? 0.65 : 0.75), 0.008, 0.045, h * 0.07, 0.014, m.trim));
  });
}

/** Cresta: a parede vazada no alto do templo. */
function comb({ b, m, primary }: Ctx, y: number, w: number, h: number): void {
  for (let r = 0; r < 3; r++) {
    const wide = w * (1 - r * 0.16);
    b.box(0, y + (h * r) / 3, 0, wide, h * 0.08, 0.09, m.trim);
    b.spread(5 - r, wide - 0.07, (x, i) => b.box(x, y + h * (r / 3 + 0.08), 0, 0.075, h * 0.26, 0.08, i % 2 ? primary : m.paint));
  }
  b.box(0, y + h, 0, w * 0.6, h * 0.07, 0.1, m.trim);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, w + 0.1, h * 0.14, d + 0.1, m.stone, { inset: 0.015 });
  b.at(0, h * 0.14, 0, 0, () => {
    if (age === 0 || Math.max(w, d) < 0.72) {
      // Casa de pau a pique com teto de palma
      b.masonry(0, 0, 0, w, h * 0.5, d, m.wall, { vary: 0.14 });
      b.box(0, h * 0.34, 0, w + 0.012, 0.04, d + 0.012, m.paint);
      b.faces(w, d, (length, front) => (front ? b.opening(0, 0, 0, 0.14, h * 0.38, DARK, m.trim, 0.02) : b.spread(2, length * 0.5, (x) => b.box(x, 0, 0.004, 0.03, h * 0.5, 0.02, m.column))));
      ridge(b, h * 0.48, w + 0.22, d + 0.22, Math.min(w, d) * 0.66, THATCH, { spacing: 0.07, front: tint(THATCH, 0.8), trim: tint(WOOD, 1.4) });
    } else {
      block(c, w, d, h * 0.8);
      along(b, w, d, (long) => { if (long > 0.9) b.at(0, h * 0.8, 0, 0, () => comb(c, 0, long * 0.4, h * 0.34)); });
    }
  });
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.7, 0.17, m.stone, { inset: 0.03 });
  b.box(0, h * 0.68, 0, length, 0.045, 0.15, m.paint);
  b.spread(Math.max(2, Math.round(length / 0.15)), length - 0.1, (x) => {
    b.box(x, h * 0.72, 0, 0.09, h * 0.16, 0.09, m.wall);
    b.box(x, h * 0.88, 0, 0.05, h * 0.12, 0.09, m.wall);
  });
}

const flag: Style["flag"] = (c, x, z, h) => {
  // Estandarte de plumas em leque com disco de jade
  const { b, primary, accent } = c;
  b.cylinder(x, 0, z, 0.026, h * 0.9, tint(WOOD, 1.4), 6, 0.02);
  b.box(x, h * 0.42, z + 0.026, 0.24, h * 0.3, 0.018, primary);
  b.spread(3, 0.16, (px) => b.plate([[-0.04, 0], [0, -0.08], [0.04, 0]], x + px, h * 0.42, z + 0.035, 0.018, accent));
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI;
    b.beam([x, h * 0.78, z + 0.02], [x + Math.cos(a) * 0.24, h * 0.78 + Math.sin(a) * 0.3, z + 0.02], 0.042, i % 3 === 0 ? accent : i % 3 === 1 ? JADE : primary);
  }
  b.at(x, h * 0.78, z + 0.05, 0, () => b.plate(Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos(i * 0.698) * 0.075, Math.sin(i * 0.698) * 0.075]), 0, 0, 0, 0.02, GOLD));
};

/** Estela com o retrato de um rei. */
const monument: Style["monument"] = ({ b, m, primary }, x, z, scale) => b.at(x, 0, z, 0.1, () => {
  b.masonry(0, 0, 0, 0.36, 0.08, 0.28, m.stone);
  b.masonry(0, 0.08, 0, 0.24, 0.5, 0.12, m.trim, { vary: 0.1 });
  b.at(0, 0.08, 0.06, 0, () => {
    for (let i = 0; i < 5; i++) b.beam([0, 0.36, 0.008], [(i - 2) * 0.05, 0.5, 0.008], 0.03, i % 2 ? JADE : primary);
    b.box(0, 0.26, 0.006, 0.09, 0.1, 0.03, tint(m.trim, 0.72));
    b.box(0, 0.08, 0.004, 0.15, 0.18, 0.024, tint(m.trim, 0.82));
    b.box(0, 0.12, 0.018, 0.17, 0.035, 0.02, m.paint);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(s * 0.1, 0.05 + i * 0.07, 0.002, 0.025, 0.045, 0.014, i % 2 ? m.paint : tint(m.trim, 0.7));
  });
}, scale);

/** Pirâmide com o templo no topo. */
function templePyramid(c: Ctx, size: number, tiers: number, h: number, side = true): void {
  const { b, m, age, primary } = c;
  const top = size * 0.46;
  pyramid(b, size, top, tiers, h, m.wall, m.paint, { stair: size * 0.24, side });
  corners(size + 0.02, size + 0.02, (x, z) => { if (x > 0 || z > 0) b.box(x * 0.94, 0, z * 0.94, 0.07, 0.07, 0.07, primary); });
  b.at(0, h, -size * 0.04, 0, () => {
    b.masonry(0, 0, 0, top * 0.86, h * 0.05, top * 0.7, m.trim);
    b.at(0, h * 0.05, 0, 0, () => {
      block(c, top * 0.76, top * 0.54, size * 0.26);
      if (age === 0) ridge(b, size * 0.25, top * 0.9, top * 0.7, size * 0.17, THATCH, { spacing: 0.07, front: THATCH, trim: WOOD });
      else b.at(0, size * 0.26, -top * 0.08, 0, () => comb(c, 0, top * 0.68, size * (0.2 + age * 0.025)));
    });
  });
}

function turret(c: Ctx, h: number, r: number): void {
  const { b, m } = c;
  for (const [i, k] of [2.4, 2.1, 1.8].entries()) {
    b.masonry(0, (h * 0.66 * i) / 3, 0, r * k, h * 0.19, r * k, m.stone, { inset: 0.015 });
    b.box(0, h * (0.22 * i + 0.19), 0, r * k, h * 0.032, r * k, m.paint);
  }
  b.at(0, h * 0.66, 0, 0, () => {
    b.masonry(0, 0, 0, r * 1.5, h * 0.2, r * 1.4, m.wall);
    b.faces(r * 1.5, r * 1.4, () => b.opening(0, 0, 0, r * 0.5, h * 0.15, DARK, m.trim, 0.016));
    ridge(b, h * 0.19, r * 2.1, r * 2, r * 1.2, THATCH, { spacing: 0.06, front: THATCH, trim: tint(WOOD, 1.4), rim: 0.03 });
  });
}

function gate(c: Ctx, w: number, h: number): void {
  // Arco falso como o de Labná
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, w, h * 0.62, 0.26, m.wall);
  b.plate([[-w * 0.17, 0], [w * 0.17, 0], [w * 0.17, h * 0.3], [0.02, h * 0.54], [-0.02, h * 0.54], [-w * 0.17, h * 0.3]], 0, 0, 0.142, 0.014, DARK);
  b.box(0, h * 0.62, 0, w + 0.06, h * 0.06, 0.32, m.trim);
  b.box(0, h * 0.68, 0, w * 0.96, h * 0.2, 0.24, m.paint);
  b.at(0, 0, 0.12, 0, () => b.spread(3, w * 0.62, (x) => mask(c, x, h * 0.69, h * 0.2)));
  b.box(0, h * 0.88, 0, w + 0.04, h * 0.05, 0.3, primary);
  b.at(0, h * 0.92, 0, 0, () => comb(c, 0, w * 0.6, h * 0.24));
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => palm(c.b, x, z, k) }, {
  turret, gate, keep: (c) => templePyramid(c, 1.24, 4, 0.72),
});

export const maias: Style = {
  palettes: [
    { wall: [0.58, 0.46, 0.28], stone: [0.4, 0.36, 0.27], trim: [0.66, 0.54, 0.34], column: [0.32, 0.19, 0.08], roof: THATCH, paint: [0.5, 0.17, 0.07] },
    { wall: [0.66, 0.6, 0.47], stone: [0.45, 0.42, 0.34], trim: STUCCO, column: [0.7, 0.62, 0.48], roof: THATCH, paint: RED },
    { wall: [0.6, 0.15, 0.08], stone: [0.5, 0.46, 0.37], trim: [0.86, 0.78, 0.6], column: [0.76, 0.66, 0.5], roof: THATCH, paint: [0.04, 0.32, 0.36] },
    { wall: STUCCO, stone: [0.54, 0.5, 0.41], trim: [0.9, 0.84, 0.7], column: [0.84, 0.76, 0.6], roof: THATCH, paint: [0.56, 0.1, 0.05] },
  ],
  crop: "maize",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    templePyramid(c, 1.24, 3, 0.5);
  },
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => b.cylinder(x, 0, z, 0.034, h, m.column, 7));
    b.box(0, h - 0.04, 0, w, 0.05, d, primary);
    ridge(b, h, w + 0.16, d + 0.16, Math.min(w, d) * 0.56, THATCH, { spacing: 0.07, front: tint(THATCH, 0.8), trim: tint(WOOD, 1.4) });
  },
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale * 1.2, JUNGLE),
  cityCenter(c) {
    const { b, m } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.1, 2.46, m.stone);
    b.paving(0, 0.104, 0, 2.62, 2.34, m.trim, 0.24);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.42, 0, -0.46, 0, () => templePyramid(c, 1.44, 5, 0.96));
      b.at(0.86, 0, -0.8, 0, () => house(c, 0.78, 0.5, 0.62));
      b.at(1.02, 0, 0.04, 0, () => house(c, 0.42, 0.52, 0.46));
      b.at(-1.02, 0, 0.72, 0, () => house(c, 0.42, 0.42, 0.44));
      monument(c, 0.42, 0.66, 0.85);
      monument(c, 0.78, 0.66, 0.85);
      brazier(b, 0.6, 0, 0.9, 0.24);
      amphora(b, -0.62, 0, 0.92, 0.18);
      amphora(b, -0.5, 0, 0.84, 0.16);
      roundTree(b, 1.12, 0.62, 0.72, JUNGLE);
      palm(b, -1.22, 0.24, 0.72);
    });
    flag(c, 0.16, 1.18, 1.2);
    flag(c, -1.18, 1.2, 1.1);
  },
  temple(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.78, 0.08, 1.78, m.stone);
    b.at(0, 0.08, -0.12, 0, () => templePyramid(c, 1.4, 7, 1.02));
    for (const s of [-1, 1]) {
      brazier(b, s * 0.38, 0.08, 0.76, 0.2);
      monument(c, s * 0.68, 0.74, 0.55);
    }
    flag(c, 0.84, -0.8, 0.9);
  },
  library(c) {
    const { b, m, primary } = c;
    // Observatório do Caracol e a casa dos escribas
    b.masonry(0, 0, 0, 1.8, 0.09, 1.8, m.stone);
    b.paving(0, 0.094, 0.2, 1.7, 1.3, m.trim, 0.2);
    b.at(0, 0.09, 0, 0, () => {
      b.at(-0.3, 0, -0.52, 0, () => house(c, 1.04, 0.56, 0.68));
      b.at(0.52, 0, -0.38, 0, () => {
        b.masonry(0, 0, 0, 0.72, 0.24, 0.72, m.wall, { inset: 0.03 });
        flight(b, 0.33, 0, 0.24, 0.2, 0.2, m.trim, m.paint);
        b.cylinder(0, 0.24, 0, 0.27, 0.42, m.wall, 16, 0.26);
        b.cylinder(0, 0.6, 0, 0.3, 0.07, m.paint, 16);
        b.cylinder(0, 0.67, 0, 0.2, 0.2, m.wall, 14);
        b.dome(0, 0.87, 0, 0.21, 0.18, m.trim, 14);
        for (const a of [0.3, 1.1]) b.box(Math.cos(a) * 0.19, 0.74, Math.sin(a) * 0.19, 0.06, 0.07, 0.06, DARK);
        b.at(0, 0.24, 0.26, 0, () => b.opening(0, 0, 0, 0.12, 0.24, DARK, primary, 0.02));
      });
      // Campo do jogo de bola
      b.box(-0.24, 0, 0.46, 0.92, 0.02, 0.2, [0.62, 0.36, 0.16]);
      for (const s of [-1, 1]) {
        b.masonry(-0.24, 0, 0.46 + s * 0.2, 0.92, s < 0 ? 0.2 : 0.12, 0.12, m.wall, { inset: 0.02 });
        b.box(-0.24, s < 0 ? 0.2 : 0.12, 0.46 + s * 0.2, 0.9, 0.025, 0.12, m.paint);
      }
      monument(c, 0.5, 0.42, 0.58);
    });
    flag(c, 0.76, 0.82, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.1, 1.64, m.stone);
    b.at(0, 0.1, -0.3, 0, () => {
      b.masonry(0, 0, 0, 1.64, 0.18, 0.98, m.stone, { inset: 0.02 });
      flight(b, 0.47, 0, 0.18, 0.18, 0.34, m.trim, m.paint);
      b.at(0, 0.18, -0.02, 0, () => {
        block(c, 1.42, 0.68, 0.62, false);
        for (const s of [-1, 1]) shelves(c, s * 0.48, 0.02, 0.36, 0.34, 0.3, m.trim);
        b.at(0, 0.62, 0, 0, () => {
          block(c, 0.7, 0.42, 0.36);
          comb(c, 0.36, 0.56, 0.32);
        });
      });
    });
    monument(c, -0.6, 0.62, 0.68);
    openBook(b, 0.54, 0.72, m.stone, primary);
    flag(c, 0.82, 0.5, 1.0);
  },
  tower(c) {
    const { b, m, age, primary } = c;
    // Torre de Palenque
    b.masonry(0, 0, 0, 0.84, 0.18, 0.84, m.stone, { inset: 0.03 });
    let y = 0.18;
    for (const [i, s] of [0.62, 0.54, 0.46].entries()) {
      b.masonry(0, y, 0, s, 0.34, s, m.wall, { vary: 0.16 });
      b.at(0, y, 0, 0, () => b.faces(s, s, () => b.opening(0, 0.03, 0, s * 0.3, 0.22, DARK, m.trim, 0.025)));
      b.box(0, y + 0.34, 0, s + 0.12, 0.05, s + 0.12, i % 2 ? m.paint : primary);
      y += 0.39;
    }
    ridge(b, y, 0.6, 0.6, 0.34, age ? m.paint : THATCH, { spacing: age ? 0 : 0.07, front: m.trim, trim: m.trim });
    if (age) b.at(0, y + 0.3, 0, 0, () => comb(c, 0, 0.36, 0.2));
  },
  palace(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 3.72, 0.22, 3.72, m.stone, { inset: 0.04 });
    b.box(0, 0.19, 0, 3.66, 0.035, 3.66, m.paint);
    b.paving(0, 0.228, 0, 3.6, 3.6, m.trim, 0.26);
    b.at(0, 0, 0, 0, () => flight(b, 1.76, 0, 0.22, 0.2, 0.9, m.trim, m.paint));
    b.at(0, 0.22, 0, 0, () => {
      // Grande pirâmide entre dois palácios de máscaras
      b.at(0, 0, -0.76, 0, () => templePyramid(c, 1.86, 7, 1.3, false));
      for (const s of [-1, 1]) {
        b.at(s * 1.38, 0, -0.86, 0, () => {
          b.masonry(0, 0, 0, 0.82, 0.24, 1.5, m.stone, { inset: 0.03 });
          b.at(0, 0.24, 0, 0, () => {
            block(c, 0.66, 1.32, 0.56);
            b.at(0, 0.56, -0.1, 0, () => block(c, 0.46, 0.74, 0.42));
          });
        });
        b.at(s * 1.34, 0, 0.56, 0, () => templePyramid(c, 0.72, 3, 0.4, false));
        monument(c, s * 0.5, 0.92, 1.2);
        monument(c, s * 0.9, 1.06, 0.95);
        brazier(b, s * 0.3, 0, 1.36, 0.36);
        palm(b, s * 1.62, 1.18, 0.85, -0.1 * s);
        flag(c, s * 1.14, 1.62, 1.35);
        // Cabeça de serpente emplumada ao pé da escada
        b.beam([s * 0.56, 0.06, 1.3], [s * 0.56, 0.12, 1.66], 0.14, JADE);
        b.box(s * 0.56, 0.05, 1.7, 0.17, 0.14, 0.14, m.paint);
        for (const k of [-1, 1]) b.box(s * 0.56 + k * 0.06, 0.16, 1.72, 0.035, 0.04, 0.05, GOLD);
      }
      b.at(0, 0, 0.62, 0, () => gallery(c, maias, 0.9, 5, 0.4, 0.034));
      for (const x of [-0.14, 0.14]) bush(b, x, 0, 0.84, 0.09, JUNGLE);
    });
  },
};
