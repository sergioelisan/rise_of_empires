// Mali: arquitetura de terra do Sahel, com contrafortes arredondados, pináculos, feixes de toron espetados
// nas paredes, as torres de Djenné e Tombuctu e baobás.

import { tint, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { amphora, beast, brazier, DARK, figure, GOLD, sack, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { around, coneRoof, corners, finial, gallery, standard, THATCH } from "./parts";

const BARK: Rgb = [0.36, 0.27, 0.2];
const SAVANNA: Rgb = [0.13, 0.22, 0.05];

const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.lathe(x, y, z, [[r * 1.7, 0], [r * 1.2, h * 0.16], [r, h * 0.8], [r * 1.5, h * 0.92], [r * 1.5, h]], m.column, 8);
  b.cylinder(x, y + h * 0.72, z, r * 1.25, h * 0.05, m.paint, 8);
};

function baobab(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0.4, () => {
    b.lathe(0, 0, 0, [[0.15, 0], [0.12, 0.12], [0.13, 0.34], [0.08, 0.5]], BARK, 9, 0.88);
    around(b, 6, (i) => {
      b.beam([0, 0.44, 0.02], [0, 0.62 + (i % 2) * 0.07, 0.2], 0.05, BARK);
      b.beam([0, 0.6 + (i % 2) * 0.07, 0.19], [0.05, 0.72 + (i % 2) * 0.07, 0.3], 0.03, BARK);
      b.addFacetedCrown(v3(0.04, 0.76 + (i % 2) * 0.07, 0.28), 0.12, 0.07, i, tint(SAVANNA, 1 + 0.2 * (i % 3)));
    });
    b.addFacetedCrown(v3(0, 0.78, 0), 0.15, 0.09, 0, tint(SAVANNA, 1.3));
  }, scale);
}

/** Pináculo de barro com ovo de avestruz no topo. */
const pinnacle = ({ b, m }: Ctx, x: number, y: number, z: number, r: number, h: number) => {
  b.lathe(x, y, z, [[r, 0], [r * 0.86, h * 0.45], [r * 0.3, h * 0.88], [0, h]], m.wall, 8, 0.94);
  b.lathe(x, y + h * 0.94, z, [[r * 0.2, 0], [r * 0.3, r * 0.3], [0, r * 0.7]], [0.9, 0.86, 0.76], 6);
};

/** Fileiras de toron: os paus que servem de andaime, saindo de uma face +Z. */
function toron({ b }: Ctx, length: number, rows: number[], pitch = 0.13): void {
  for (const y of rows) b.spread(Math.max(2, Math.round(length / pitch)), length - 0.08, (x) => b.beam([x, y, -0.02], [x, y + 0.005, 0.085], 0.022, tint(WOOD, 1.1)));
}

/** Corpo de barro com contrafortes, toron e pináculos na platibanda. */
function mud(c: Ctx, w: number, d: number, h: number, { pitch = 0.22, rows = 1, spikes = true } = {}): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h, d, m.wall, { inset: 0.02, vary: 0.1, course: 0.14, block: 0.3 });
  b.paving(0, h + 0.004, 0, w - 0.05, d - 0.05, tint(m.wall, 0.86), 0.2);
  b.faces(w - 0.02, d - 0.02, (length, front) => {
    const count = Math.max(2, Math.round(length / pitch) + 1);
    b.spread(count, length - 0.06, (x) => {
      if (front && Math.abs(x) < 0.08) return;
      b.lathe(x, 0, 0, [[0.055, 0], [0.042, h * 0.7], [0.034, h]], tint(m.wall, 1.06), 7);
      if (spikes) pinnacle(c, x, h * 0.98, 0, 0.042, 0.14);
    });
    toron(c, length, Array.from({ length: rows }, (_, i) => h * (0.86 - i * 0.26)));
  });
  b.at(0, 0, -d / 2 + 0.02, 0, () => { if (spikes) b.spread(Math.max(2, Math.round(w / pitch / 1.4)), w - 0.08, (x) => pinnacle(c, x, h * 0.98, 0, 0.04, 0.12)); });
}

function hut(c: Ctx, r: number, h: number): void {
  const { b, m, primary } = c;
  b.cylinder(0, 0, 0, r, h * 0.55, m.wall, 14, r * 0.96);
  b.cylinder(0, h * 0.38, 0, r * 1.01, h * 0.06, m.paint, 14);
  b.at(0, 0, r * 0.95, 0, () => b.opening(0, 0, 0, r * 0.44, h * 0.38, DARK, m.trim, 0.02));
  coneRoof(b, h * 0.52, r * 1.28, h * 0.62, m.roof);
  finial(b, 0, h * 1.1, 0, 0.1, primary);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const [long, short] = [Math.max(w, d), Math.min(w, d)];
  if (age === 0 && long < short * 1.7) return hut(c, short / 2, h * 1.05);
  mud(c, w, d, h * 0.86, { rows: h > 0.6 ? 2 : 1 });
  b.at(0, 0, d / 2, 0, () => {
    b.arch(0, 0, 0.012, 0.15, h * 0.46, DARK, m.trim, 0.03);
    b.box(0, h * 0.56, 0.01, 0.22, h * 0.07, 0.025, primary);
  });
  b.at(w / 2, 0, 0, QUARTER, () => b.spread(Math.max(1, Math.round(d / 0.36)), d * 0.5, (x) => b.arch(x + 0.05, h * 0.36, 0.008, 0.07, h * 0.18, DARK, m.trim, 0.018)));
  // Quarto alto no terraço
  if (short > 0.36) b.at(w >= d ? -w * 0.24 : 0, h * 0.86, w >= d ? 0 : -d * 0.24, 0, () => mud(c, short * 0.56, short * 0.56, h * 0.34, { spikes: false, rows: 1 }));
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.8, 0.14, m.wall, { inset: 0.02, vary: 0.1, course: 0.14, block: 0.3 });
  b.spread(Math.max(2, Math.round(length / 0.21)), length - 0.1, (x) => {
    b.lathe(x, 0, 0.05, [[0.05, 0], [0.038, h * 0.8]], tint(m.wall, 1.06), 7);
    pinnacle(c, x, h * 0.78, 0.02, 0.045, h * 0.3);
  });
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => {
  // Pano de bogolan, com ziguezagues
  const { b, accent } = c;
  for (const y of [-0.1, 0.04]) for (let i = 0; i < 4; i++) b.beam([-0.12 + i * 0.06, y + (i % 2) * 0.05, 0], [-0.06 + i * 0.06, y + ((i + 1) % 2) * 0.05, 0], 0.02, accent);
  b.box(0, 0.12, -0.004, 0.24, 0.022, 0.012, GOLD);
}, { tall: 0.4 });

/** Cavaleiro de terracota de Djenné. */
const monument: Style["monument"] = ({ b, m }, x, z, scale) => {
  const clay: Rgb = [0.52, 0.22, 0.1];
  b.at(x, 0, z, 0.4, () => {
    b.masonry(0, 0, 0, 0.28, 0.1, 0.4, m.trim, { vary: 0.1 });
    beast(b, 0, 0.1, 0, 0.52, clay);
    figure(b, 0, 0.34, -0.02, 0.3, tint(clay, 1.2));
    b.beam([0.08, 0.3, 0.08], [0.08, 0.7, 0.08], 0.018, GOLD);
  }, scale);
};

/** Torre-minarete de barro, eriçada de toron. */
function minaretTower(c: Ctx, s: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, s, h, s, m.wall, { inset: s * 0.16, vary: 0.1, course: 0.14, block: 0.3 });
  for (const t of [0.24, 0.45, 0.66, 0.85]) {
    const wide = s * (1 - 0.32 * t);
    b.at(0, h * t, 0, 0, () => b.faces(wide, wide, (length) => toron(c, length, [0], 0.1)));
  }
  b.faces(s * 0.9, s * 0.9, (length) => b.spread(2, length * 0.5, (x) => b.arch(x, h * 0.55, -0.05, s * 0.14, h * 0.13, DARK, m.trim, 0.016)));
  corners(s * 0.56, s * 0.56, (x, z) => pinnacle(c, x, h * 0.98, z, s * 0.09, s * 0.36));
  pinnacle(c, 0, h, 0, s * 0.2, s * 0.62);
}

function turret(c: Ctx, h: number, r: number): void {
  minaretTower(c, r * 2.2, h * 0.94);
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  mud(c, w * 0.7, 0.26, h * 0.8, { pitch: 0.4 });
  b.at(0, 0, 0.13, 0, () => {
    b.arch(0, 0, 0.012, w * 0.3, h * 0.5, DARK, m.trim, 0.04);
    b.box(0, h * 0.58, 0.01, w * 0.44, h * 0.07, 0.03, primary);
  });
  for (const s of [-1, 1]) b.at(s * w * 0.4, 0, 0, 0, () => minaretTower(c, w * 0.26, h));
}

/** Mesquita de Djenné: três torres na fachada e a longa parede de contrafortes. */
function mosque(c: Ctx, w: number, d: number, h: number): void {
  const { b } = c;
  mud(c, w, d, h * 0.6, { rows: 2 });
  b.at(0, 0, d / 2 - 0.02, 0, () => {
    b.at(0, 0, 0, 0, () => minaretTower(c, w * 0.23, h));
    for (const s of [-1, 1]) b.at(s * w * 0.32, 0, 0, 0, () => minaretTower(c, w * 0.19, h * 0.84));
    for (const s of [-1, 1]) b.arch(s * w * 0.165, 0, 0.03, w * 0.075, h * 0.3, DARK, c.m.trim, 0.02);
  });
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => baobab(c.b, x, z, k) }, {
  turret, gate,
  keep(c) {
    const { b, m } = c;
    mud(c, 1.46, 1.12, 0.52, { rows: 2 });
    b.at(0, 0, 0.56, 0, () => b.arch(0, 0, 0.012, 0.2, 0.36, DARK, m.trim, 0.035));
    b.at(-0.06, 0.52, -0.08, 0, () => {
      mud(c, 0.94, 0.7, 0.42, { rows: 1 });
      b.at(0, 0.42, 0, 0, () => minaretTower(c, 0.4, 0.5));
    });
  },
});

export const mali: Style = {
  palettes: [
    { wall: [0.5, 0.31, 0.16], stone: [0.38, 0.25, 0.14], trim: [0.62, 0.42, 0.24], column: [0.42, 0.26, 0.13], roof: THATCH, paint: [0.32, 0.12, 0.05] },
    { wall: [0.6, 0.39, 0.21], stone: [0.42, 0.28, 0.16], trim: [0.74, 0.55, 0.34], column: [0.54, 0.34, 0.18], roof: THATCH, paint: [0.4, 0.13, 0.05] },
    { wall: [0.66, 0.45, 0.26], stone: [0.46, 0.31, 0.18], trim: [0.82, 0.65, 0.42], column: [0.6, 0.4, 0.22], roof: [0.5, 0.35, 0.14], paint: [0.44, 0.14, 0.05] },
    { wall: [0.72, 0.52, 0.32], stone: [0.5, 0.35, 0.21], trim: [0.88, 0.76, 0.56], column: [0.68, 0.48, 0.28], roof: [0.54, 0.38, 0.16], paint: [0.05, 0.24, 0.3] },
  ],
  crop: "wheat",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    mosque(c, 1.36, 0.8, 0.84);
  },
  shed(c, w, d, h) {
    const { b, m, primary, accent } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.036));
    b.spread(Math.round(w / 0.13), w - 0.04, (x) => b.box(x, h, 0, 0.035, 0.035, d + 0.14, WOOD));
    b.box(0, h + 0.035, 0, w + 0.06, 0.07, d + 0.06, m.roof);
    b.faces(w + 0.06, d + 0.06, (length) => b.spread(Math.round(length / 0.12), length - 0.08, (x, i) => b.box(x, h + 0.05, 0.004, 0.06, 0.04, 0.012, i % 2 ? primary : accent)));
  },
  tree: ({ b }, x, z, scale) => baobab(b, x, z, scale),
  cityCenter(c) {
    const { b, m } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.08, 2.46, m.stone, { vary: 0.12 });
    b.paving(0, 0.084, 0, 2.62, 2.34, [0.64, 0.47, 0.28], 0.28);
    b.at(0, 0.08, 0, 0, () => {
      b.at(-0.2, 0, -0.56, 0, () => mosque(c, 1.8, 1.0, 1.24));
      b.at(1.04, 0, -0.72, 0, () => house(c, 0.46, 0.6, 0.6));
      b.at(1.02, 0, 0.12, 0, () => hut(c, 0.23, 0.52));
      b.at(-1.04, 0, 0.5, 0, () => hut(c, 0.22, 0.5));
      b.at(-0.64, 0, 0.82, 0, () => hut(c, 0.16, 0.38));
      baobab(b, 0.62, 0.62, 0.86);
      // Ouro e sal: as mercadorias da caravana
      for (const [x, z] of [[-0.1, 0.72], [0.02, 0.8], [-0.04, 0.64]]) sack(b, x, 0, z, 0.06, GOLD);
      for (let i = 0; i < 3; i++) b.box(0.2, i * 0.05, 0.86, 0.26 - i * 0.05, 0.045, 0.14, [0.88, 0.86, 0.82]);
      beast(b, 1.0, 0, 0.78, 0.48, [0.6, 0.42, 0.22], { yaw: 0.6 });
    });
    flag(c, 0.24, 1.18, 1.2);
    flag(c, -1.22, 1.16, 1.2);
  },
  temple(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.78, 0.14, 1.78, m.stone, { inset: 0.02, vary: 0.12 });
    b.steps(0, 0, 0.84, 0.5, 0.14, 0.08, 3, m.trim);
    b.at(0, 0.14, -0.16, 0, () => mosque(c, 1.42, 1.04, 1.18));
    b.at(0, 0.14, 0, 0, () => {
      for (const s of [-1, 1]) {
        brazier(b, s * 0.5, 0, 0.72, 0.18);
        amphora(b, s * 0.68, 0, 0.66, 0.18);
      }
    });
    flag(c, 0.8, 0.84, 0.95);
  },
  library(c) {
    const { b, m } = c;
    // Sankoré: pirâmide-minarete e pátio dos mestres
    b.masonry(0, 0, 0, 1.8, 0.08, 1.8, m.stone, { vary: 0.12 });
    b.paving(0, 0.084, 0.2, 1.7, 1.3, [0.64, 0.47, 0.28], 0.24);
    b.at(0, 0.08, 0, 0, () => {
      b.at(-0.2, 0, -0.52, 0, () => house(c, 1.2, 0.58, 0.62));
      b.at(0.56, 0, -0.44, 0, () => minaretTower(c, 0.5, 1.02));
      b.at(-0.2, 0, -0.06, 0, () => gallery(c, mali, 1.0, 5, 0.4, 0.032));
      baobab(b, 0.6, 0.4, 0.66);
      monument(c, -0.62, 0.42, 0.6);
    });
    flag(c, 0.2, 0.82, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.1, 1.64, m.stone, { vary: 0.12 });
    b.at(0, 0.1, -0.3, 0, () => {
      mud(c, 1.6, 0.86, 0.62, { rows: 1 });
      for (const s of [-1, 1]) shelves(c, s * 0.5, 0.06, 0.47, 0.42, 0.36, m.trim);
      b.at(0, 0, 0.42, 0, () => {
        minaretTower(c, 0.36, 0.98);
        b.arch(0, 0, 0.17, 0.15, 0.36, DARK, m.trim, 0.025);
      });
    });
    openBook(b, 0.56, 0.74, m.stone, primary);
    baobab(b, -0.66, 0.66, 0.5);
    flag(c, 0.84, 0.46, 1.05);
  },
  tower(c) {
    const { b, m, age, primary } = c;
    b.masonry(0, 0, 0, 0.84, 0.12, 0.84, m.stone, { inset: 0.02, vary: 0.12 });
    b.at(0, 0.12, 0, 0, () => {
      minaretTower(c, 0.68, 1.26);
      b.at(0, 0, 0.32, 0, () => b.arch(0, 0, 0.02, 0.16, 0.32, DARK, m.trim, 0.03));
      b.at(0.31, 0.3, 0, QUARTER, () => b.box(0, 0, 0.03, 0.18, 0.3, 0.018, primary));
    });
    if (age === 2) brazier(b, 0.34, 0.12, 0.34, 0.2);
  },
  palace(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 3.72, 0.16, 3.72, m.stone, { inset: 0.03, vary: 0.12 });
    b.paving(0, 0.165, 0, 3.58, 3.58, [0.66, 0.49, 0.3], 0.3);
    b.at(0, 0.16, 0, 0, () => {
      b.at(0, 0, -1.7, 0, () => wall(c, 3.4, 0.52));
      b.at(-1.7, 0, 0, QUARTER, () => wall(c, 3.4, 0.52));
      b.at(1.7, 0, 0, QUARTER, () => wall(c, 3.4, 0.36));
      for (const s of [-1, 1]) b.at(s * 1.14, 0, 1.68, 0, () => wall(c, 1.1, 0.36));
      // Palácio da mansa: três corpos em degraus, a sala de audiências e as torres
      b.at(0, 0, -0.78, 0, () => {
        mud(c, 2.7, 1.5, 0.66, { rows: 2 });
        b.at(0, 0.66, -0.06, 0, () => {
          mud(c, 1.8, 1.0, 0.52, { rows: 1 });
          b.at(0, 0.52, 0, 0, () => {
            mud(c, 0.92, 0.66, 0.36, { rows: 1 });
            b.at(0, 0.36, 0, 0, () => {
              // Cúpula da sala de audiências, com o pássaro de ouro
              b.dome(0, 0, 0, 0.32, 0.34, GOLD, 14);
              b.beam([0, 0.34, 0], [0, 0.46, 0], 0.03, GOLD);
              b.beam([-0.09, 0.48, 0], [0.09, 0.52, 0], 0.05, GOLD);
              for (const s of [-1, 1]) b.beam([0, 0.5, 0], [-0.03, 0.6, s * 0.12], 0.035, GOLD);
            });
          });
        });
        b.at(0, 0, 0.78, 0, () => {
          for (const s of [-1, 1]) b.at(s * 0.4, 0, 0, 0, () => minaretTower(c, 0.36, 1.12));
          b.arch(0, 0, 0.0, 0.3, 0.54, DARK, GOLD, 0.04);
        });
        for (const s of [-1, 1]) b.at(s * 1.24, 0, 0.62, 0, () => minaretTower(c, 0.46, 1.46));
      });
      for (const s of [-1, 1]) {
        b.at(s * 1.24, 0, 0.62, 0, () => hut(c, 0.32, 0.66));
        baobab(b, s * 1.4, 1.24, 0.95);
        monument(c, s * 0.62, 0.72, 1.2);
        brazier(b, s * 0.34, 0, 1.0, 0.34);
        for (const [x, z] of [[0.84, 1.18], [0.96, 1.26], [0.88, 1.32]]) sack(b, s * x, 0, z, 0.075, GOLD);
        flag(c, s * 0.8, 1.66, 1.45);
      }
      b.at(0, 0, 1.56, 0, () => gate(c, 0.94, 0.78));
    });
  },
};
