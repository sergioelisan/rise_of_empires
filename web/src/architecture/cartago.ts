// Cartago: casas púnicas de vários andares, caiadas e de terraço, cornijas egípcias, colunas protoeólicas,
// o porto circular (cótão) e o templo de Eshmun no alto da escadaria.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import { fortress } from "./fortress";
import { amphora, beast, brazier, bush, crown, DARK, GOLD, palm, WATER, WOOD, type Ctx, type Style } from "./kit";
import { openBook, shelves } from "./libraries";
import { along, corners, flight, gallery, IVORY, pool, standard } from "./parts";

const TYRIAN: Rgb = [0.34, 0.03, 0.16];
const ROUND = { round: true, depth: 0.05 };

/** Coluna com capitel de volutas protoeólicas. */
const column: Style["column"] = ({ b, m }, x, y, z, h, r) => {
  b.lathe(x, y, z, [[r * 1.6, 0], [r * 1.5, h * 0.05], [r, h * 0.08], [r * 0.86, h * 0.84]], m.column, 10, 0.88);
  b.box(x, y + h * 0.83, z, r * 2.2, h * 0.05, r * 2.2, m.paint);
  for (const s of [-1, 1]) b.beam([x, y + h * 0.86, z], [x + s * r * 1.9, y + h * 0.95, z], r * 0.9, m.trim);
  b.box(x, y + h * 0.95, z, r * 4, h * 0.05, r * 2.2, m.trim);
};

/** Bloco caiado com cornija em gola e ameias arredondadas. */
function block(c: Ctx, w: number, d: number, h: number, { windows = true, top = true } = {}): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h * 0.22, d, m.stone, { course: 0.07, block: 0.16 });
  b.masonry(0, h * 0.22, 0, w - 0.02, h * 0.78, d - 0.02, m.wall, { vary: 0.12 });
  b.box(0, h * 0.88, 0, w, 0.03, d, m.paint);
  b.box(0, h * 0.94, 0, w + 0.05, h * 0.03, d + 0.05, m.trim);
  b.box(0, h * 0.97, 0, w + 0.09, h * 0.03 + 0.012, d + 0.09, m.trim);
  b.paving(0, h + 0.014, 0, w, d, tint(m.wall, 0.82), 0.16);
  if (windows) b.faces(w - 0.02, d - 0.02, (length, front) => b.spread(Math.max(2, Math.round(length / 0.26)), length * 0.7, (x) => {
    if (front && Math.abs(x) < 0.13) return;
    b.opening(x, h * 0.55, 0, 0.065, h * 0.2, DARK, m.trim, 0.018);
  }));
  if (top) crown(b, h + 0.01, w + 0.05, d + 0.05, 0.09, m.wall, ROUND);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary, accent } = c;
  block(c, w, d, h * 0.82);
  b.at(0, 0, d / 2, 0, () => b.opening(0, 0, 0, 0.15, h * 0.42, DARK, m.paint, 0.03));
  // Sobrado no fundo do terraço e toldo
  along(b, w, d, (long, short) => {
    b.at(-long * 0.2, h * 0.83, -short * 0.08, 0, () => block(c, long * 0.42, short * 0.62, h * 0.46, { top: false }));
    for (let i = 0; i < 5; i++) b.box(long * (0.1 + i * 0.075), h * 1.12, 0, long * 0.076, 0.018, short * 0.6, i % 2 ? primary : accent);
    for (const s of [-1, 1]) b.box(long * 0.42, h * 0.82, s * short * 0.27, 0.022, h * 0.3, 0.022, WOOD);
  });
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h, 0.14, m.stone, { course: 0.08, block: 0.18 });
  b.box(0, h * 0.8, 0, length, 0.035, 0.16, m.trim);
  b.spread(Math.max(2, Math.round(length / 0.16)), length - 0.1, (x) => b.box(x, h, 0, 0.09, 0.07, 0.12, m.wall));
}

/** Sinal de Tanit: triângulo, braços e disco. */
function tanit({ b }: Ctx, x: number, y: number, z: number, s: number, color: Rgb): void {
  b.plate([[-s * 0.4, 0], [s * 0.4, 0], [0, s * 0.62]], x, y, z, 0.012, color);
  b.box(x, y + s * 0.6, z - 0.004, s * 0.9, s * 0.09, 0.016, color);
  b.plate(Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos((i / 9) * Math.PI * 2) * s * 0.2, Math.sin((i / 9) * Math.PI * 2) * s * 0.2]), x, y + s * 0.92, z, 0.012, color);
}

const flag: Style["flag"] = (c, x, z, h) => standard(c, x, z, h, () => tanit(c, 0, -0.14, 0.006, 0.24, c.accent));

/** Estela do tofete, com o sinal de Tanit. */
const monument: Style["monument"] = (c, x, z, scale) => c.b.at(x, 0, z, 0.2, () => {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, 0.32, 0.1, 0.24, m.stone);
  b.masonry(0, 0.1, 0, 0.24, 0.42, 0.14, m.trim, { vary: 0.1 });
  b.box(0, 0.5, 0, 0.28, 0.035, 0.18, m.paint);
  b.plate([[-0.13, 0], [0.13, 0], [0, 0.13]], 0, 0.535, 0.07, 0.14, m.trim);
  tanit(c, 0, 0.17, 0.076, 0.2, primary);
}, scale);

function turret(c: Ctx, h: number, r: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, r * 2.2, h, r * 2.2, m.stone, { inset: 0.02, course: 0.09, block: 0.18 });
  b.faces(r * 2.08, r * 2.08, (length) => b.spread(2, length * 0.5, (x) => b.opening(x, h * 0.62, -0.01, 0.055, h * 0.16, DARK, m.trim, 0.018)));
  b.box(0, h * 0.86, 0, r * 2.2, 0.035, r * 2.2, primary);
  b.box(0, h, 0, r * 2.5, 0.05, r * 2.5, m.trim);
  crown(b, h + 0.05, r * 2.5, r * 2.5, r * 0.5, m.wall, ROUND);
}

function gate(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  for (const s of [-1, 1]) b.at(s * w * 0.4, 0, 0, 0, () => turret(c, h, w * 0.13));
  b.masonry(0, 0, 0, w * 0.58, h * 0.86, 0.22, m.wall);
  b.at(0, 0, 0.11, 0, () => {
    b.arch(0, 0, 0, w * 0.34, h * 0.56, DARK, m.trim, 0.035);
    tanit(c, 0, h * 0.62, 0.02, h * 0.17, GOLD);
  });
  b.box(0, h * 0.86, 0, w * 0.6, 0.04, 0.28, m.trim);
}

/** Templo de colunata com cornija de najas. */
function shrine(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, primary } = c;
  b.masonry(0, 0, -d * 0.1, w * 0.86, h, d * 0.74, m.wall, { vary: 0.12 });
  b.at(0, 0, d * 0.27, 0, () => b.opening(0, 0, 0, w * 0.2, h * 0.66, DARK, m.paint, 0.04));
  b.spread(4, w * 0.86, (x) => column(c, x, 0, d * 0.42, h, 0.045));
  b.at(w * 0.43, 0, -d * 0.1, QUARTER, () => b.spread(4, d * 0.62, (x) => b.box(x, 0, 0, 0.06, h, 0.05, m.trim)));
  b.box(0, h, 0, w, 0.07, d, m.trim);
  b.box(0, h + 0.02, 0, w + 0.012, 0.028, d + 0.012, primary);
  b.box(0, h + 0.07, 0, w + 0.08, 0.05, d + 0.08, m.trim);
  b.faces(w + 0.06, d + 0.06, (length) => b.spread(Math.round(length / 0.08), length - 0.06, (x) => b.box(x, h + 0.12, -0.02, 0.035, 0.07, 0.03, GOLD)));
  b.box(0, h + 0.12, 0, w - 0.04, 0.03, d - 0.04, tint(m.wall, 0.85));
}

/** Porto circular com a ilha do almirantado e os hangares em volta. */
function cothon(c: Ctx, r: number): void {
  const { b, m, primary, accent } = c;
  b.cylinder(0, 0, 0, r, 0.09, m.stone, 26);
  b.cylinder(0, 0.05, 0, r * 0.86, 0.05, WATER, 26);
  for (let i = 0; i < 16; i++) b.at(0, 0, 0, (i / 16) * Math.PI * 2, () => {
    if (i === 0) return; // canal de entrada
    b.box(0, 0.09, r * 0.88, r * 0.24, 0.02, r * 0.22, m.wall);
    for (const s of [-1, 1]) b.cylinder(s * r * 0.13, 0.05, r * 0.78, 0.018, 0.15, m.column, 6);
    b.box(0, 0.19, r * 0.88, r * 0.33, 0.035, r * 0.26, i % 2 ? m.roof : tint(m.roof, 1.2));
  });
  b.cylinder(0, 0.09, 0, r * 0.36, 0.05, m.trim, 16);
  b.cylinder(0, 0.14, 0, r * 0.25, 0.2, m.wall, 14);
  for (let i = 0; i < 10; i++) b.cylinder(Math.cos(i * 0.628) * r * 0.3, 0.14, Math.sin(i * 0.628) * r * 0.3, 0.018, 0.2, m.column, 6);
  b.cylinder(0, 0.34, 0, r * 0.35, 0.04, primary, 16);
  b.cylinder(0, 0.38, 0, r * 0.15, 0.22, m.wall, 12);
  b.cylinder(0, 0.6, 0, r * 0.19, 0.03, m.trim, 12);
  brazier(b, 0, 0.62, 0, 0.18);
  for (const [a, k] of [[0.9, 0.6], [3.4, 0.6], [5.2, 0.62]]) b.at(Math.cos(a) * r * k, 0.12, Math.sin(a) * r * k, a, () => {
    b.loftX([[-0.13, 0.03, 0.01, 0.01], [0, 0, 0.03, 0.04], [0.13, 0.04, 0.01, 0.01]], tint(WOOD, 1.7), 6);
    b.cylinder(0, 0.02, 0, 0.01, 0.17, WOOD, 5);
    b.box(0.01, 0.08, 0, 0.012, 0.08, 0.1, accent);
  });
}

const fort = fortress({ house, wall, flag, monument, tree: (c, x, z, k) => palm(c.b, x, z, k) }, {
  turret, gate,
  keep(c) {
    // A cidadela de Birsa: três muros em degraus
    const { b, m } = c;
    block(c, 1.46, 1.14, 0.56);
    b.steps(0, 0, 0.57, 0.3, 0.57, 0.34, 9, m.trim);
    b.at(-0.04, 0.58, -0.1, 0, () => {
      block(c, 1.02, 0.76, 0.42);
      b.at(-0.04, 0.44, -0.04, 0, () => shrine(c, 0.68, 0.56, 0.36));
    });
  },
});

export const cartago: Style = {
  palettes: [
    { wall: [0.6, 0.46, 0.28], stone: [0.4, 0.31, 0.2], trim: [0.68, 0.54, 0.34], column: [0.42, 0.25, 0.12], roof: [0.5, 0.3, 0.13], paint: [0.42, 0.13, 0.06] },
    { wall: [0.8, 0.73, 0.58], stone: [0.54, 0.44, 0.3], trim: [0.76, 0.62, 0.42], column: [0.82, 0.74, 0.6], roof: [0.52, 0.2, 0.09], paint: TYRIAN },
    { wall: [0.84, 0.78, 0.66], stone: [0.56, 0.47, 0.34], trim: [0.8, 0.66, 0.44], column: IVORY, roof: [0.5, 0.17, 0.08], paint: [0.03, 0.2, 0.36] },
    { wall: [0.88, 0.84, 0.75], stone: [0.6, 0.52, 0.4], trim: [0.84, 0.7, 0.46], column: IVORY, roof: [0.54, 0.18, 0.08], paint: [0.03, 0.26, 0.4] },
  ],
  crop: "olives",
  house, wall, flag, monument, column, ...fort,
  villageHall(c) {
    block(c, 1.5, 1.1, 0.24, { windows: false });
    c.b.at(0, 0.24, -0.04, 0, () => shrine(c, 1.16, 0.8, 0.56));
  },
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    corners(w - 0.12, d - 0.12, (x, z) => column(c, x, 0, z, h, 0.034));
    b.box(0, h, 0, w + 0.06, 0.06, d + 0.06, m.trim);
    b.box(0, h + 0.016, 0, w + 0.07, 0.024, d + 0.07, primary);
    b.paving(0, h + 0.064, 0, w + 0.04, d + 0.04, tint(m.wall, 0.86), 0.15);
    crown(b, h + 0.06, w + 0.05, d + 0.05, 0.08, m.wall, ROUND);
  },
  tree: ({ b }, x, z, scale) => palm(b, x, z, scale, -0.1),
  cityCenter(c) {
    const { b, m } = c;
    b.masonry(0, 0, -0.1, 2.74, 0.1, 2.46, m.stone);
    b.paving(0, 0.104, 0.1, 2.6, 2.0, tint(m.stone, 1.15));
    b.at(0, 0.1, 0, 0, () => {
      // Colina de Birsa com o templo, casario e o cótão à frente
      b.at(-0.5, 0, -0.62, 0, () => {
        block(c, 1.5, 1.04, 0.5);
        flight(b, 0.5, 0, 0.5, 0.42, 0.36, m.trim, m.stone);
        b.at(0, 0.52, -0.06, 0, () => shrine(c, 1.08, 0.78, 0.6));
      });
      b.at(0.72, 0, -0.78, 0, () => house(c, 0.62, 0.66, 0.92));
      b.at(1.04, 0, -0.1, 0, () => house(c, 0.42, 0.42, 0.6));
      b.at(-1.04, 0, 0.42, 0, () => house(c, 0.4, 0.44, 0.52));
      b.at(0.42, 0, 0.66, 0, () => cothon(c, 0.62));
      for (const [x, z] of [[-0.42, 0.86], [-0.54, 0.78], [-0.36, 0.74]]) amphora(b, x, 0, z, 0.2);
      palm(b, -0.8, 0.86, 0.72);
      palm(b, 1.18, 0.4, 0.6, -0.1);
    });
    flag(c, 1.08, 1.18, 1.2);
    flag(c, -1.24, 1.18, 1.25);
  },
  temple(c) {
    // Templo de Eshmun, no alto de uma escadaria de sessenta degraus
    const { b, m } = c;
    b.masonry(0, 0, -0.18, 1.72, 0.3, 1.38, m.stone, { inset: 0.02 });
    b.masonry(0, 0.3, -0.24, 1.46, 0.3, 1.14, m.stone, { inset: 0.02 });
    flight(b, 0.32, 0, 0.6, 0.54, 0.42, m.trim, m.wall);
    b.at(0, 0.6, -0.26, 0, () => {
      shrine(c, 1.16, 0.86, 0.62);
      b.at(0, 0.76, -0.1, 0, () => block(c, 0.42, 0.36, 0.24));
    });
    for (const s of [-1, 1]) {
      // Colunas soltas dos deuses à frente
      column(c, s * 0.5, 0, 0.72, 0.86, 0.05);
      brazier(b, s * 0.5, 0.86, 0.72, 0.18);
      beast(b, s * 0.74, 0.3, 0.42, 0.4, m.trim, { lying: true });
    }
    palm(b, 0.8, 0.8, 0.5);
    flag(c, -0.82, 0.82, 0.95);
  },
  library(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.8, 0.1, 1.8, m.stone);
    b.paving(0, 0.104, 0.3, 1.72, 1.1, tint(m.trim, 0.95), 0.2);
    b.at(0, 0.1, 0, 0, () => {
      b.at(-0.16, 0, -0.5, 0, () => house(c, 1.3, 0.66, 0.72));
      b.at(0.66, 0, -0.46, 0, () => turret(c, 1.1, 0.16));
      b.at(-0.16, 0, -0.06, 0, () => gallery(c, cartago, 1.2, 6, 0.44, 0.032));
      pool(b, 0.1, 0.46, 0.7, 0.36, m.trim);
      for (const x of [-0.6, -0.48]) bush(b, x, 0, 0.62, 0.08);
      palm(b, 0.74, 0.36, 0.62, -0.08);
      monument(c, -0.68, 0.34, 0.62);
    });
    flag(c, 0.78, 0.82, 1.0);
  },
  archive(c) {
    const { b, m, primary } = c;
    b.masonry(0, 0, -0.04, 1.8, 0.14, 1.64, m.stone);
    b.steps(0, 0, 0.77, 0.6, 0.14, 0.12, 3, m.trim);
    b.at(0, 0.14, -0.3, 0, () => {
      block(c, 1.6, 0.86, 0.62);
      for (const s of [-1, 1]) shelves(c, s * 0.52, 0.12, 0.44, 0.42, 0.4, m.trim);
      b.at(0, 0, 0.18, 0, () => shrine(c, 0.66, 0.68, 0.86));
      b.at(-0.5, 0.64, -0.12, 0, () => block(c, 0.42, 0.4, 0.3));
    });
    amphora(b, -0.7, 0.1, 0.62, 0.24);
    amphora(b, -0.56, 0.1, 0.68, 0.2);
    openBook(b, 0.6, 0.74, m.stone, primary);
    flag(c, 0.84, 0.44, 1.05);
  },
  tower(c) {
    const { b, m, age } = c;
    b.masonry(0, 0, 0, 0.84, 0.14, 0.84, m.stone);
    b.at(0, 0.14, 0, 0, () => turret(c, 1.18, 0.31));
    b.at(0, 0.14, 0.33, 0, () => b.arch(0, 0, 0, 0.17, 0.34, DARK, m.trim));
    b.at(0, 1.37, 0, 0, () => block(c, 0.38, 0.38, 0.3, { windows: false }));
    tanit(c, 0, 0.66, 0.345, 0.2, c.primary);
    brazier(b, 0, 1.68, 0, age >= 2 ? 0.28 : 0.2);
  },
  palace(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 3.72, 0.16, 3.72, m.stone, { inset: 0.02 });
    b.paving(0, 0.165, 0, 3.58, 3.58, tint(m.trim, 0.92));
    b.at(0, 0.16, 0, 0, () => {
      b.at(0, 0, -1.72, 0, () => wall(c, 3.4, 0.5));
      b.at(-1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.5));
      b.at(1.72, 0, 0, QUARTER, () => wall(c, 3.4, 0.3));
      // Residência dos sufetes: terraços plantados que sobem até o santuário
      b.at(0, 0, -0.78, 0, () => {
        block(c, 2.9, 1.54, 0.62);
        b.at(0, 0, 0.86, 0, () => gallery(c, cartago, 2.6, 11, 0.56, 0.036));
        flight(b, 0.76, 0, 0.64, 0.5, 0.56, m.trim, m.stone);
        b.at(0, 0.63, -0.08, 0, () => {
          block(c, 2.16, 1.08, 0.5);
          for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bush(b, s * (0.4 + i * 0.2), 0, 0.64, 0.075);
          b.at(0, 0.51, -0.06, 0, () => {
            shrine(c, 1.36, 0.82, 0.6);
            b.at(0, 0.76, -0.08, 0, () => block(c, 0.6, 0.44, 0.28));
          });
        });
        for (const s of [-1, 1]) b.at(s * 1.34, 0, 0.1, 0, () => turret(c, 1.36, 0.2));
      });
      b.at(0, 0, 0.98, 0, () => cothon(c, 0.52));
      for (const s of [-1, 1]) {
        b.at(s * 1.3, 0, 0.66, 0, () => house(c, 0.6, 0.7, 0.62));
        beast(b, s * 0.72, 0, 1.42, 0.6, GOLD, { lying: true });
        palm(b, s * 1.5, 1.4, 0.9, -0.1 * s);
        monument(c, s * 0.98, 1.26, 0.95);
        brazier(b, s * 0.4, 0, 1.68, 0.34);
        flag(c, s * 1.16, 1.68, 1.45);
      }
    });
  },
};
