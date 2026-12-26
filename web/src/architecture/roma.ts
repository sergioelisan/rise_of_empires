// Roma: concreto, tijolo e mármore; arcos, cúpulas, telhas de terracota e pórticos sobre pódio.

import { tint, type Rgb } from "../lowpoly";
import { banner, beast, brazier, BRONZE, cannon, crown, cypress, DARK, figure, GOLD, merlons, spearRack, WATER, WOOD, type Ctx, type Style } from "./kit";

const GLASS: Rgb = [0.1, 0.12, 0.16];

function column({ b, m, age }: Ctx, x: number, y: number, z: number, h: number, r: number): void {
  b.box(x, y, z, r * 2.7, h * 0.05, r * 2.7, m.trim);
  b.lathe(x, y + h * 0.05, z, [[r * 1.2, 0], [r, h * 0.05], [r * 0.84, h * 0.78]], m.column, 8, 0.86);
  if (age === 0) b.box(x, y + h * 0.83, z, r * 2.5, h * 0.17, r * 2.5, m.trim);
  else {
    // Capitel coríntio: cesto de folhas e ábaco.
    b.lathe(x, y + h * 0.82, z, [[r * 0.86, 0], [r * 1.1, h * 0.05], [r * 0.95, h * 0.06], [r * 1.45, h * 0.13]], m.trim, 8, 0.8);
    b.box(x, y + h * 0.95, z, r * 3, h * 0.05, r * 3, m.trim);
  }
}

/** Entablamento: arquitrave, friso colorido e cornija saliente com dentículos. */
function entablature({ b, m }: Ctx, y: number, w: number, d: number, h: number, frieze: Rgb): void {
  b.box(0, y, 0, w, h * 0.4, d, m.trim);
  b.box(0, y + h * 0.4, 0, w * 0.985, h * 0.3, d * 0.985, frieze);
  b.box(0, y + h * 0.7, 0, w + 0.07, h * 0.3, d + 0.07, m.trim);
  b.faces(w, d, (length) => {
    b.spread(Math.round(length / 0.09), length - 0.05, (x) => b.box(x, y + h * 0.58, 0.012, 0.035, h * 0.13, 0.03, m.trim));
  });
}

/** Janelas em arco nas duas faces visíveis. */
function arcade({ b, m }: Ctx, y: number, w: number, d: number, size: number, pitch: number, skip = false): void {
  b.faces(w, d, (length, front) => {
    const count = Math.max(1, Math.floor((length - 0.1) / pitch));
    b.spread(count, (count - 1) * pitch, (x) => {
      if (skip && front && Math.abs(x) < size) return;
      b.arch(x, y, 0, size, size * 1.75, GLASS, m.trim, 0.025);
      b.box(x, y - 0.025, 0.02, size + 0.08, 0.025, 0.05, m.trim);
    });
  });
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, w + 0.05, h * 0.12, d + 0.05, m.stone);
  b.masonry(0, h * 0.12, 0, w, h * 0.88, d, m.wall, { vary: 0.18 });
  // Barrado pompeiano e cinta de mármore.
  b.box(0, h * 0.12, 0, w + 0.012, h * 0.2, d + 0.012, m.paint);
  b.box(0, h * 0.32, 0, w + 0.024, 0.022, d + 0.024, m.trim);
  const window = Math.min(0.13, h * 0.24);
  arcade(c, h * 0.48, w, d, window, 0.3, true);
  b.at(0, 0, d / 2, 0, () => {
    b.arch(0, 0, 0.012, 0.2, Math.min(0.46, h * 0.72), DARK, m.trim, 0.04);
    b.box(-0.05, 0, 0.034, 0.09, Math.min(0.34, h * 0.52), 0.014, tint(WOOD, 1.4));
  });
  if (age >= 2) {
    for (const [x, z] of [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2]]) {
      b.masonry(x, 0, z, 0.09, h, 0.09, m.trim, { block: 0.05, course: 0.08, vary: 0.45 });
    }
  }
  b.box(0, h, 0, w + 0.08, 0.04, d + 0.08, m.trim);
  b.hip(0, h + 0.04, 0, w + 0.18, d + 0.18, Math.min(w, d) * 0.27, m.roof, age ? 0.085 : 0);
  if (age >= 3) {
    b.masonry(w * 0.22, h + 0.08, -d * 0.12, 0.13, 0.34, 0.13, m.wall, { block: 0.06, course: 0.06 });
    b.box(w * 0.22, h + 0.42, -d * 0.12, 0.17, 0.035, 0.17, m.trim);
  }
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h, 0.1, m.wall, { course: 0.07, block: 0.13 });
  b.box(0, h * 0.72, 0, length, 0.025, 0.125, m.trim);
  merlons(b, h, 0, length, 0.09, m.stone, { depth: 0.09 });
}

/** Vexilo: águia dourada, travessa e pano com franja. */
function flag({ b, primary, accent }: Ctx, x: number, z: number, h: number): void {
  b.cylinder(x, 0, z, 0.026, h, WOOD, 6, 0.018);
  b.box(x, h * 0.86, z, 0.36, 0.028, 0.028, GOLD);
  banner(b, x, h * 0.86 - 0.36, z + 0.025, 0.3, 0.35, primary, accent);
  for (const s of [-1, 0, 1]) b.box(x + s * 0.1, h * 0.86 - 0.41, z + 0.025, 0.035, 0.05, 0.015, GOLD);
  b.lathe(x, h, z, [[0.045, 0], [0.03, 0.03]], GOLD, 6);
  b.box(x, h + 0.03, z, 0.05, 0.12, 0.05, GOLD);
  for (const s of [-1, 1]) b.beam([x, h + 0.08, z], [x + s * 0.15, h + 0.17, z], 0.035, GOLD);
}

function monument({ b, m }: Ctx, x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.box(0, 0, 0, 0.26, 0.05, 0.26, m.trim);
    b.box(0, 0.05, 0, 0.2, 0.2, 0.2, m.stone);
    b.box(0, 0.25, 0, 0.25, 0.035, 0.25, m.trim);
    figure(b, 0, 0.285, 0, 0.42, BRONZE);
  }, scale);
}

/** Coluna de Trajano: relevo em espiral e estátua no topo. */
function triumphalColumn({ b, m }: Ctx, x: number, z: number, h: number): void {
  b.box(x, 0, z, 0.34, 0.06, 0.34, m.trim);
  b.masonry(x, 0.06, z, 0.28, 0.22, 0.28, m.stone);
  b.box(x, 0.28, z, 0.32, 0.03, 0.32, m.trim);
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    b.cylinder(x, 0.31 + ((h - 0.31) * i) / bands, z, i % 2 ? 0.088 : 0.096, (h - 0.31) / bands, tint(m.trim, i % 2 ? 0.74 : 1), 9);
  }
  b.box(x, h, z, 0.25, 0.05, 0.25, m.trim);
  figure(b, x, h + 0.05, z, 0.32, GOLD);
}

function cityCenter(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Fórum: panteão com cúpula ao fundo, pórtico, alas e coluna triunfal.
  b.masonry(0, 0, -0.18, 2.62, 0.16, 2.1, m.stone);
  b.paving(0, 0.012, 1.1, 2.6, 0.5, m.stone);
  b.steps(0, 0, 0.87, 1.3, 0.16, 0.24, 4, m.trim);
  b.at(0, 0.16, 0, 0, () => {
    // Alas laterais
    for (const s of [-1, 1]) b.at(s * 0.94, 0, -0.38, 0, () => house(c, 0.62, 1.5, 0.62));
    // Rotunda
    b.at(0, 0, -0.42, 0, () => {
      const drum: [number, number][] = [[0.74, 0], [0.74, 0.5], [0.79, 0.52], [0.79, 0.57], [0.74, 0.59], [0.74, 1.06], [0.81, 1.09], [0.81, 1.15], [0.72, 1.17]];
      b.lathe(0, 0, 0, drum, m.wall, 20, 0.93);
      for (let i = 0; i < 20; i++) {
        b.at(0, 0, 0, (i + 0.5) * (Math.PI / 10), () => {
          b.at(0, 0, 0.735, 0, () => b.arch(0, 0.68, 0, 0.12, 0.25, i % 2 ? GLASS : m.paint, m.trim, 0.02));
        });
      }
      // Anéis de degraus na base e cúpula em caixotões
      b.cylinder(0, 1.17, 0, 0.71, 0.06, m.trim, 20);
      b.cylinder(0, 1.23, 0, 0.65, 0.06, m.stone, 20);
      const shell = age === 0 ? m.roof : age >= 3 ? [0.34, 0.42, 0.42] as Rgb : tint(m.trim, 0.86);
      b.dome(0, 1.28, 0, 0.6, 0.5, shell, 20, 0.84);
      b.lathe(0, 1.72, 0, [[0.15, 0], [0.15, 0.08], [0.1, 0.09]], age >= 1 ? GOLD : m.trim, 10);
      if (age >= 3) {
        b.lathe(0, 1.8, 0, [[0.1, 0], [0.1, 0.18], [0.13, 0.2], [0, 0.34]], m.trim, 8, 0.7);
        b.beam([0, 2.1, 0], [0, 2.3, 0], 0.03, GOLD);
      }
    });
    // Pórtico com frontão
    b.at(0, 0, 0.42, 0, () => {
      b.masonry(0, 0, -0.18, 1.02, 0.78, 0.36, m.wall, { vary: 0.14 });
      b.arch(0, 0, 0, 0.26, 0.58, DARK, m.trim, 0.05);
      b.spread(6, 1.08, (x) => column(c, x, 0, 0.36, 0.78, 0.045));
      for (const x of [-0.54, 0.54]) column(c, x, 0, 0.12, 0.78, 0.045);
      b.at(0, 0, 0.12, 0, () => entablature(c, 0.78, 1.24, 0.62, 0.16, primary));
      b.gable(0, 0.94, 0.12, 1.34, 0.72, 0.36, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.085 : 0 });
      b.at(0, 1.02, 0.47, 0, () => {
        b.box(0, 0, 0, 0.09, 0.14, 0.03, GOLD);
        for (const s of [-1, 1]) b.beam([0, 0.08, 0.005], [s * 0.2, 0.05, 0.005], 0.04, GOLD);
      });
      for (const [x, y] of [[-0.66, 0.97], [0, 1.32], [0.66, 0.97]]) figure(b, x, y, 0.44, 0.2, GOLD);
    });
  });
  triumphalColumn(c, 1.12, 1.05, 1.3);
  // Fonte
  b.lathe(-0.98, 0, 1.08, [[0.25, 0], [0.25, 0.1], [0.21, 0.1]], m.trim, 10);
  b.cylinder(-0.98, 0.09, 1.08, 0.2, 0.02, WATER, 10);
  b.lathe(-0.98, 0.1, 1.08, [[0.04, 0], [0.03, 0.16], [0.11, 0.22]], m.trim, 8);
  b.cylinder(-0.98, 0.3, 1.08, 0.09, 0.02, WATER, 8);
  flag(c, 0.76, 1.16, 1.2);
  flag(c, -0.7, 1.16, 1.2);
  cypress(b, -1.26, 0.86, 0.85);
  cypress(b, 1.27, 0.72, 0.75);
  if (age >= 2) for (const s of [-1, 1]) brazier(b, s * 0.5, 0, 1.24, 0.28);
}

function temple(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Maison Carrée: pódio alto, escadaria frontal e pórtico profundo.
  b.masonry(0, 0, -0.14, 1.34, 0.3, 1.5, m.stone);
  b.box(0, 0.28, -0.14, 1.4, 0.04, 1.54, m.trim);
  b.steps(0, 0, 0.61, 0.92, 0.32, 0.28, 6, m.trim);
  for (const s of [-1, 1]) {
    b.masonry(s * 0.57, 0, 0.72, 0.2, 0.32, 0.28, m.stone);
    brazier(b, s * 0.57, 0.32, 0.74, 0.3);
  }
  b.at(0, 0.32, -0.14, 0, () => {
    b.masonry(0, 0, -0.24, 1.04, 0.84, 0.96, m.wall, { vary: 0.14 });
    b.at(0, 0, 0.24, 0, () => {
      b.opening(0, 0, 0, 0.26, 0.56, DARK, m.trim, 0.045);
      b.box(-0.08, 0, 0.03, 0.09, 0.54, 0.02, BRONZE);
      b.box(0.08, 0, 0.03, 0.09, 0.54, 0.02, BRONZE);
    });
    for (let i = 0; i < 4; i++) {
      column(c, 0.55, 0, -0.68 + i * 0.29, 0.84, 0.046);
      column(c, -0.55, 0, -0.68 + i * 0.29, 0.84, 0.046);
    }
    b.spread(5, 1.1, (x) => column(c, x, 0, 0.64, 0.84, 0.05));
    for (const s of [-1, 1]) column(c, s * 0.55, 0, 0.44, 0.84, 0.05);
    entablature(c, 0.84, 1.26, 1.46, 0.17, primary);
    b.gable(0, 1.01, 0, 1.36, 1.58, 0.4, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.085 : 0 });
    figure(b, 0, 1.05, 0.8, 0.24, GOLD);
    for (const s of [-1, 1]) {
      figure(b, s * 0.2, 1.05, 0.8, 0.16, GOLD);
      b.beam([s * 0.3, 1.07, 0.8], [s * 0.45, 1.06, 0.8], 0.045, GOLD);
    }
    for (const [x, y] of [[-0.66, 1.06], [0, 1.44], [0.66, 1.06]]) {
      b.lathe(x, y, 0.74, [[0.05, 0], [0.03, 0.05], [0.07, 0.11], [0, 0.2]], GOLD, 6);
    }
  });
  cypress(b, 0.84, 0.66, 0.65);
  cypress(b, -0.84, 0.66, 0.65);
  if (age >= 2) monument(c, 0.84, 0.3, 0.8);
}

function library(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Biblioteca de Celso: fachada-cenário de dois andares com edículas e nichos.
  b.masonry(0, 0, -0.12, 1.74, 0.16, 1.5, m.stone);
  b.steps(0, 0, 0.63, 1.5, 0.16, 0.26, 4, m.trim);
  b.at(0, 0.16, -0.24, 0, () => {
    b.masonry(0, 0, 0, 1.56, 1.3, 1.16, m.wall, { vary: 0.16 });
    b.at(0.78, 0, 0, Math.PI / 2, () => {
      b.spread(3, 0.76, (x) => {
        b.arch(x, 0.16, 0, 0.16, 0.36, GLASS, m.trim);
        b.arch(x, 0.82, 0, 0.16, 0.34, GLASS, m.trim);
      });
      b.box(0, 0.64, 0, 1.16, 0.06, 0.05, m.trim);
    });
    b.at(0, 0, 0.58, 0, () => {
      for (const y of [0, 0.68]) {
        b.spread(3, 0.96, (x) => {
          if (y) b.arch(x, y + 0.1, 0, 0.2, 0.36, GLASS, m.trim);
          else {
            b.opening(x, 0, 0, 0.2, 0.42, DARK, m.trim, 0.035);
            b.box(x, 0.42, 0.01, 0.2, 0.08, 0.04, m.paint);
          }
        });
        // Estátuas das virtudes entre os pares de colunas
        b.spread(4, 1.42, (x) => {
          b.box(x, y, 0.1, 0.2, 0.09, 0.24, m.trim);
          b.box(x, y + 0.12, 0.004, 0.13, 0.36, 0.02, m.paint);
          figure(b, x, y + 0.09, 0.08, 0.3, y ? BRONZE : m.trim);
          for (const s of [-1, 1]) column(c, x + s * 0.075, y + 0.09, 0.17, 0.46, 0.022);
          b.box(x, y + 0.55, 0.09, 0.26, 0.07, 0.26, m.trim);
          b.box(x, y + 0.57, 0.1, 0.262, 0.025, 0.262, primary);
        });
        b.box(0, y + 0.61, 0.03, 1.6, 0.045, 0.1, m.trim);
      }
      b.spread(4, 1.42, (x, i) => {
        if (i % 3) b.gable(x, 1.3, 0.09, 0.32, 0.28, 0.13, m.roof, { front: m.paint, trim: m.trim, spacing: 0, rim: 0.03 });
        else b.at(x, 1.3, 0.21, 0, () => b.arch(0, -0.13, 0, 0.24, 0.24, m.paint, m.trim, 0.03));
      });
    });
    b.box(0, 1.3, 0, 1.64, 0.05, 1.24, m.trim);
    b.hip(0, 1.35, -0.06, 1.66, 1.14, 0.34, m.roof, age ? 0.085 : 0);
    if (age >= 2) b.lathe(0, 1.55, -0.06, [[0.2, 0], [0.2, 0.16], [0.24, 0.18], [0.15, 0.3], [0, 0.36]], m.trim, 10, 0.82);
  });
  flag(c, 0.84, 0.76, 1.05);
}

function gateTower(c: Ctx, w: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, w, h, w, m.wall, { course: 0.08, block: 0.15 });
  b.box(0, h * 0.62, 0, w + 0.03, 0.03, w + 0.03, m.trim);
  b.faces(w, w, () => {
    b.arch(0, h * 0.7, 0, 0.09, 0.16, DARK, m.trim, 0.02);
    b.box(0, h * 0.3, 0.004, 0.03, 0.13, 0.01, DARK);
  });
  b.box(0, h, 0, w + 0.06, 0.05, w + 0.06, m.trim);
  crown(b, h + 0.05, w + 0.06, w + 0.06, 0.08, m.stone);
}

function barracks(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Castro: muralha, portão com duas torres, principia e barracas de couro.
  b.paving(0, 0.012, 0, 1.76, 1.76, tint(m.stone, 0.8));
  b.at(0, 0, -0.84, 0, () => wall(c, 1.76, 0.4));
  b.at(-0.84, 0, 0, Math.PI / 2, () => wall(c, 1.76, 0.4));
  b.at(0.84, 0, 0.0, Math.PI / 2, () => wall(c, 1.76, 0.34));
  for (const s of [-1, 1]) b.at(s * 0.62, 0, 0.84, 0, () => wall(c, 0.44, 0.34));
  b.at(-0.14, 0, -0.42, 0, () => house(c, 1.14, 0.66, 0.62));
  for (const s of [-1, 1]) b.at(s * 0.3, 0, 0.78, 0, () => gateTower(c, 0.26, 0.78));
  b.at(0, 0, 0.8, 0, () => {
    b.masonry(0, 0.36, 0, 0.36, 0.22, 0.14, m.wall, { course: 0.07, block: 0.12 });
    merlons(b, 0.58, 0, 0.36, 0.08, m.stone);
    b.arch(0, 0, 0.055, 0.26, 0.42, DARK, m.trim, 0.03);
    b.box(0, 0.44, 0.075, 0.2, 0.1, 0.02, primary);
  });
  for (const [x, z] of [[-0.58, 0.32], [-0.2, 0.32]]) {
    b.gable(x, 0.02, z, 0.3, 0.36, 0.28, [0.6, 0.44, 0.26], { spacing: 0, front: [0.42, 0.29, 0.16], rim: 0.025 });
    b.plate([[-0.05, 0], [0.05, 0], [0, 0.17]], x, 0.02, z + 0.185, 0.01, DARK);
  }
  // Escudos retangulares e cavalete de pilos
  b.spread(4, 0.8, (x) => {
    b.box(x - 0.14, 0.08, -0.06, 0.11, 0.22, 0.04, primary);
    b.box(x - 0.14, 0.16, -0.05, 0.05, 0.05, 0.05, accent);
  });
  spearRack(b, 0.52, 0.16, -0.5);
  gateCorner(c);
  flag(c, 0.62, -0.32, 1.35);
  if (age >= 3) cannon(b, 0.5, 0, 0.48, 0.3, 0.9);
}

function gateCorner(c: Ctx): void {
  const { b } = c;
  b.at(-0.76, 0, -0.76, 0, () => gateTower(c, 0.3, 0.98));
  b.at(0.76, 0, -0.76, 0, () => gateTower(c, 0.3, 0.86));
}

function tower(c: Ctx): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 0.78, 0.2, 0.78, m.stone, { inset: 0.05 });
  b.masonry(0, 0.2, 0, 0.62, 1.2, 0.62, m.wall, { course: 0.085, block: 0.15 });
  for (const y of [0.62, 1.04]) b.box(0, y, 0, 0.67, 0.035, 0.67, m.trim);
  b.faces(0.62, 0.62, (_, front) => {
    if (front) b.arch(0, 0.18, 0, 0.18, 0.36, DARK, m.trim);
    else banner(b, 0, 0.24, 0.02, 0.2, 0.34, primary, GOLD);
    b.arch(0, 0.72, 0, 0.12, 0.24, DARK, m.trim, 0.025);
    b.spread(2, 0.26, (x) => b.arch(x, 1.13, 0, 0.12, 0.2, DARK, m.trim, 0.02));
  });
  // Galeria de madeira dos sinaleiros
  b.box(0, 1.4, 0, 0.84, 0.05, 0.84, tint(WOOD, 1.4));
  b.faces(0.84, 0.84, (w) => {
    b.spread(5, w - 0.04, (x) => {
      b.beam([x, 1.24, -0.1], [x, 1.4, -0.01], 0.03, WOOD);
      b.box(x, 1.45, -0.02, 0.03, 0.15, 0.03, WOOD);
    });
    b.box(0, 1.59, -0.02, w, 0.03, 0.035, WOOD);
  });
  b.masonry(0, 1.45, 0, 0.5, 0.3, 0.5, m.wall, { course: 0.085, block: 0.12 });
  b.faces(0.5, 0.5, () => b.arch(0, 1.47, 0, 0.14, 0.22, DARK, m.trim, 0.02));
  b.hip(0, 1.75, 0, 0.72, 0.72, 0.3, m.roof, age ? 0.08 : 0);
  b.lathe(0, 2.03, 0, [[0.04, 0], [0.02, 0.05], [0.05, 0.1], [0, 0.18]], GOLD, 6);
  if (age >= 3) b.at(0, 1.45, 0.34, 0, () => cannon(b, 0, 0, 0, 0, 0.7));
}

/** Castelo: muralha de torres nos cantos, portão duplo e o pretório como torre de menagem. */
function castle(c: Ctx): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 2.74, 0.1, 2.74, m.stone);
  b.paving(0, 0.105, 0, 2.5, 2.5, tint(m.stone, 0.85));
  b.at(0, 0.1, 0, 0, () => {
    b.at(0, 0, -1.2, 0, () => wall(c, 2.4, 0.66));
    b.at(-1.2, 0, 0, Math.PI / 2, () => wall(c, 2.4, 0.66));
    b.at(1.2, 0, 0, Math.PI / 2, () => wall(c, 2.4, 0.54));
    for (const s of [-1, 1]) b.at(s * 0.8, 0, 1.2, 0, () => wall(c, 0.8, 0.54));
    for (const [x, z, h] of [[-1.18, -1.18, 1.3], [1.18, -1.18, 1.2], [-1.18, 1.18, 1.0], [1.18, 1.18, 1.0]]) {
      b.at(x, 0, z, 0, () => {
        gateTower(c, 0.4, h);
        if (age >= 1) b.hip(0, h + 0.16, 0, 0.44, 0.44, 0.2, m.roof, 0.08);
      });
    }
    // Porta pretória
    for (const s of [-1, 1]) b.at(s * 0.36, 0, 1.18, 0, () => gateTower(c, 0.32, 1.02));
    b.at(0, 0, 1.2, 0, () => {
      b.masonry(0, 0.5, 0, 0.44, 0.3, 0.2, m.wall, { course: 0.07, block: 0.12 });
      merlons(b, 0.8, 0, 0.44, 0.09, m.stone);
      b.arch(0, 0, 0.08, 0.32, 0.54, DARK, m.trim, 0.04);
      b.box(0, 0.6, 0.105, 0.3, 0.13, 0.02, primary);
      b.box(0, 0.63, 0.115, 0.1, 0.07, 0.02, GOLD);
    });
    // Torre de menagem em dois corpos
    b.at(-0.12, 0, -0.42, 0, () => {
      b.masonry(0, 0, 0, 1.3, 1.02, 1.0, m.wall, { vary: 0.2 });
      b.box(0, 0.5, 0, 1.34, 0.04, 1.04, m.trim);
      arcade(c, 0.62, 1.3, 1.0, 0.14, 0.3);
      b.at(0, 0, 0.5, 0, () => {
        b.arch(0, 0, 0, 0.24, 0.42, DARK, m.trim, 0.04);
        for (const s of [-1, 1]) banner(b, s * 0.4, 0.08, 0.02, 0.2, 0.36, primary, GOLD);
      });
      b.box(0, 1.02, 0, 1.38, 0.05, 1.08, m.trim);
      crown(b, 1.07, 1.38, 1.08, 0.1, m.stone);
      b.masonry(-0.16, 1.07, -0.06, 0.74, 0.56, 0.62, m.wall, { vary: 0.2 });
      b.at(-0.16, 0, -0.06, 0, () => {
        arcade(c, 1.24, 0.74, 0.62, 0.13, 0.24);
        b.box(0, 1.63, 0, 0.82, 0.04, 0.7, m.trim);
        b.hip(0, 1.67, 0, 0.92, 0.8, 0.3, m.roof, age ? 0.085 : 0);
        figure(b, 0, 1.95, 0, 0.28, GOLD);
      });
    });
    triumphalColumn(c, 0.82, 0.02, 0.95);
    spearRack(b, 0.78, 0.6, 0.3);
    for (const s of [-1, 1]) flag(c, s * 0.62, 1.28, 1.15);
    b.at(-0.7, 0, 0.55, 0, () => b.gable(0, 0, 0, 0.4, 0.46, 0.34, primary, { spacing: 0, front: tint(primary, 0.7), rim: 0.03 }));
    for (const s of [-1, 1]) if (age >= 2) brazier(b, s * 0.2, 0, 0.94, 0.26);
    if (age >= 3) for (const x of [-0.95, 0.95]) cannon(b, x, 0.54, 1.18, 0, 0.8);
  });
}

/** Palácio Imperial: a aula régia do Palatino, com alas, pátio de colunatas em volta do espelho d'água e arco triunfal. */
function palace(c: Ctx): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 3.72, 0.14, 3.72, m.stone);
  b.paving(0, 0.145, 0.5, 3.6, 2.6, tint(m.trim, 0.9));
  b.steps(0, 0, 1.72, 1.2, 0.14, 0.16, 3, m.trim);
  b.at(0, 0.14, 0, 0, () => {
    // Alas laterais
    for (const s of [-1, 1]) b.at(s * 1.38, 0, -0.86, 0, () => house(c, 0.78, 1.8, 0.84));
    // Aula régia
    b.at(0, 0, -0.94, 0, () => {
      b.masonry(0, 0, -0.02, 1.86, 0.2, 1.72, m.stone);
      b.steps(0, 0, 0.83, 1.3, 0.2, 0.26, 4, m.trim);
      b.at(0, 0.2, -0.06, 0, () => {
        b.masonry(0, 0, -0.14, 1.52, 1.24, 1.28, m.wall, { vary: 0.16 });
        b.box(0, 0.94, -0.14, 1.56, 0.05, 1.32, GOLD);
        arcade(c, 1.02, 1.52, 1.28, 0.1, 0.22);
        b.at(0, 0, 0.5, 0, () => {
          b.arch(0, 0, 0, 0.32, 0.72, DARK, GOLD, 0.05);
          for (const s of [-1, 1]) banner(b, s * 0.46, 0.24, 0.02, 0.2, 0.52, primary, GOLD);
        });
        b.spread(8, 1.52, (x) => column(c, x, 0, 0.78, 1.24, 0.05));
        for (const s of [-1, 1]) column(c, s * 0.76, 0, 0.6, 1.24, 0.05);
        entablature(c, 1.24, 1.7, 1.72, 0.2, primary);
        b.gable(0, 1.44, 0, 1.84, 1.86, 0.44, age === 0 ? m.roof : tint(m.roof, 1.1), { front: primary, trim: GOLD, spacing: age ? 0.085 : 0 });
        // Águia do frontão e quadriga na cumeeira
        b.at(0, 1.54, 0.93, 0, () => {
          b.box(0, 0, 0, 0.11, 0.18, 0.03, GOLD);
          for (const s of [-1, 1]) b.beam([0, 0.11, 0.005], [s * 0.28, 0.07, 0.005], 0.055, GOLD);
        });
        for (const s of [-1, 1]) figure(b, s * 0.86, 1.5, 0.84, 0.3, GOLD);
        b.at(0, 1.88, 0.8, 0, () => {
          for (const s of [-1, 1]) beast(b, s * 0.07, 0, 0.02, 0.3, GOLD);
          figure(b, 0, 0.02, -0.14, 0.32, GOLD);
        });
      });
    });
    // Colunatas do pátio
    for (const s of [-1, 1]) {
      b.at(s * 1.56, 0, 0.76, Math.PI / 2, () => {
        for (const z of [-0.14, 0.14]) b.spread(6, 1.24, (x) => column(c, x, 0, z, 0.56, 0.034));
        b.box(0, 0.56, 0, 1.36, 0.07, 0.4, m.trim);
        b.box(0, 0.58, 0, 1.37, 0.03, 0.41, primary);
        b.hip(0, 0.63, 0, 1.48, 0.5, 0.15, m.roof, age ? 0.085 : 0);
      });
      cypress(b, s * 1.12, 0.36, 0.74);
      cypress(b, s * 1.12, 1.24, 0.66);
      figure(b, s * 0.62, 0.04, 0.34, 0.36, GOLD);
      figure(b, s * 0.62, 0.04, 1.0, 0.36, GOLD);
      brazier(b, s * 0.86, 0, 1.6, 0.32);
    }
    // Espelho d'água com fonte
    b.box(0, 0, 0.68, 0.94, 0.07, 0.82, m.trim);
    b.box(0, 0.05, 0.68, 0.8, 0.03, 0.68, WATER);
    b.lathe(0, 0.06, 0.68, [[0.05, 0], [0.035, 0.16], [0.16, 0.24]], m.trim, 10);
    b.cylinder(0, 0.29, 0.68, 0.13, 0.02, WATER, 10);
    // Arco triunfal de três vãos
    b.at(0, 0, 1.5, 0, () => {
      b.masonry(0, 0, 0, 1.18, 0.74, 0.28, m.trim, { vary: 0.14 });
      b.at(0, 0, 0.14, 0, () => {
        b.arch(0, 0, 0, 0.3, 0.6, DARK, GOLD, 0.03);
        for (const s of [-1, 1]) b.arch(s * 0.38, 0, 0, 0.17, 0.4, DARK, m.trim, 0.025);
        for (const x of [-0.54, -0.23, 0.23, 0.54]) column(c, x, 0, 0.05, 0.72, 0.028);
      });
      b.box(0, 0.74, 0.02, 1.28, 0.05, 0.4, m.trim);
      b.masonry(0, 0.79, 0, 1.1, 0.18, 0.26, m.trim, { vary: 0.14 });
      b.box(0, 0.82, 0.135, 0.7, 0.11, 0.02, primary);
      b.box(0, 0.97, 0, 1.18, 0.035, 0.32, m.trim);
      figure(b, 0, 1.0, 0, 0.32, GOLD);
      for (const s of [-1, 1]) figure(b, s * 0.48, 1.0, 0, 0.24, GOLD);
    });
    for (const s of [-1, 1]) flag(c, s * 1.2, 1.64, 1.5);
  });
}

export const roma: Style = {
  palettes: [
    { wall: [0.62, 0.48, 0.32], stone: [0.5, 0.42, 0.32], trim: [0.42, 0.26, 0.14], column: [0.46, 0.27, 0.13], roof: [0.42, 0.27, 0.1], paint: [0.42, 0.16, 0.09] },
    { wall: [0.82, 0.68, 0.48], stone: [0.66, 0.58, 0.46], trim: [0.88, 0.83, 0.74], column: [0.9, 0.86, 0.78], roof: [0.42, 0.09, 0.032], paint: [0.48, 0.08, 0.05] },
    { wall: [0.6, 0.31, 0.19], stone: [0.52, 0.47, 0.4], trim: [0.8, 0.74, 0.62], column: [0.78, 0.72, 0.62], roof: [0.34, 0.07, 0.03], paint: [0.4, 0.1, 0.06] },
    { wall: [0.84, 0.54, 0.26], stone: [0.62, 0.56, 0.48], trim: [0.92, 0.88, 0.8], column: [0.94, 0.9, 0.84], roof: [0.42, 0.1, 0.035], paint: [0.56, 0.2, 0.1] },
  ],
  crop: "vines",
  vaulted: true,
  house, wall, flag, monument, column, cityCenter, temple, library, barracks, tower, castle, palace,
  villageHall(c) {
    const { b, m } = c;
    b.masonry(0, 0, 0, 1.56, 0.12, 1.14, m.stone);
    b.steps(0, 0, 0.56, 0.7, 0.12, 0.16, 3, m.trim);
    b.at(0, 0.12, -0.08, 0, () => {
      house(c, 1.3, 0.78, 0.6);
      b.spread(4, 0.72, (x) => column(c, x, 0, 0.56, 0.5, 0.038));
      b.box(0, 0.5, 0.48, 0.86, 0.06, 0.26, m.trim);
      b.gable(0, 0.56, 0.44, 0.92, 0.36, 0.22, m.roof, { front: c.primary, trim: m.trim, spacing: c.age ? 0.085 : 0 });
    });
  },
  shed(c, w, d, h) {
    const { b, m } = c;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.masonry(sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.1, h, 0.1, m.wall, { block: 0.06, course: 0.07 });
    b.box(0, h, 0, w + 0.04, 0.045, d + 0.04, tint(WOOD, 1.1));
    b.hip(0, h + 0.045, 0, w + 0.18, d + 0.18, Math.min(w, d) * 0.28, m.roof, c.age ? 0.085 : 0);
  },
  tree: ({ b }, x, z, scale) => cypress(b, x, z, scale),
};
