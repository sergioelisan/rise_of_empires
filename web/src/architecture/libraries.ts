// Biblioteca de cada civilização, onde se pesquisam tecnologias e eras. Todas têm em comum as estantes
// de rolos à vista e o livro aberto na entrada, para serem reconhecidas de longe.

import { tint, type Rgb } from "../lowpoly";
import type { Builder } from "./builder";
import { BRONZE, bush, cypress, DARK, figure, GOLD, palm, roundTree, WATER, type Ctx, type Style } from "./kit";

const PAPER: Rgb = [0.8, 0.68, 0.44];
const LACQUER: Rgb = [0.5, 0.045, 0.03];

/** Estante aberta voltada para +Z, com fileiras de rolos de ponta. */
export function shelves({ b, primary, accent }: Ctx, x: number, y: number, z: number, w: number, h: number, frame: Rgb): void {
  b.box(x, y, z, w, h, 0.05, DARK);
  const rows = Math.max(2, Math.round(h / 0.12));
  const columns = Math.max(2, Math.round(w / 0.075));
  for (let r = 0; r < rows; r++) {
    b.box(x, y + (h * r) / rows, z + 0.02, w + 0.03, 0.018, 0.075, frame);
    b.spread(columns, w - 0.05, (dx, i) => {
      const color = (i * 5 + r * 3) % 7 === 0 ? primary : (i * 3 + r * 5) % 8 === 0 ? accent : tint(PAPER, (i + r) % 2 ? 0.85 : 1.1);
      b.box(x + dx, y + (h * r) / rows + 0.024, z + 0.03, 0.046, 0.05, 0.05, color);
    });
  }
  b.box(x, y + h, z + 0.02, w + 0.05, 0.026, 0.085, frame);
  for (const s of [-1, 1]) b.box(x + (s * (w + 0.02)) / 2, y, z + 0.02, 0.024, h, 0.08, frame);
}

/** Livro aberto sobre um pedestal. */
export function openBook(b: Builder, x: number, z: number, stone: Rgb, cover: Rgb): void {
  b.masonry(x, 0, z, 0.2, 0.2, 0.2, stone);
  b.box(x, 0.2, z, 0.25, 0.03, 0.25, tint(stone, 1.15));
  for (const s of [-1, 1]) {
    b.beam([x, 0.255, z], [x + s * 0.17, 0.31, z], 0.03, cover);
    for (const dz of [-0.055, 0, 0.055]) b.beam([x + s * 0.01, 0.28, z + dz], [x + s * 0.155, 0.33, z + dz], 0.05, PAPER);
  }
}

/** Roma: a Biblioteca Úlpia, rotunda com cúpula entre duas salas, grega e latina. */
function roma(c: Ctx, style: Style): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, -0.08, 1.8, 0.14, 1.56, m.stone);
  b.steps(0, 0, 0.7, 0.7, 0.14, 0.18, 3, m.trim);
  b.at(0, 0.14, -0.2, 0, () => {
    for (const s of [-1, 1]) b.at(s * 0.6, 0, -0.02, 0, () => {
      b.masonry(0, 0, 0, 0.54, 0.62, 0.96, m.wall, { vary: 0.18 });
      b.box(0, 0.62, 0, 0.6, 0.05, 1.02, m.trim);
      b.hip(0, 0.67, 0, 0.64, 1.06, 0.18, m.roof, age ? 0.085 : 0);
      shelves(c, 0, 0.1, 0.48, 0.34, 0.4, m.trim);
    });
    b.at(0.87, 0, -0.02, Math.PI / 2, () => b.spread(3, 0.62, (x) => b.arch(x, 0.16, 0, 0.14, 0.32, DARK, m.trim)));
    b.cylinder(0, 0, 0, 0.46, 0.84, m.wall, 18);
    b.cylinder(0, 0.4, 0, 0.475, 0.05, m.paint, 18);
    b.cylinder(0, 0.84, 0, 0.51, 0.06, m.trim, 18);
    b.cylinder(0, 0.9, 0, 0.43, 0.1, m.trim, 18);
    b.dome(0, 1.0, 0, 0.41, 0.34, age ? BRONZE : m.roof, 16);
    b.cylinder(0, 1.3, 0, 0.09, 0.05, GOLD, 10);
    // Pórtico
    b.at(0, 0, 0.5, 0, () => {
      b.opening(0, 0, -0.04, 0.2, 0.46, DARK, m.trim);
      b.spread(4, 0.62, (x) => style.column(c, x, 0, 0.16, 0.62, 0.036));
      b.box(0, 0.62, 0.02, 0.76, 0.09, 0.38, m.trim);
      b.box(0, 0.645, 0.022, 0.768, 0.035, 0.388, primary);
      b.gable(0, 0.71, 0.02, 0.82, 0.44, 0.2, m.roof, { front: m.paint, trim: m.trim, spacing: age ? 0.085 : 0 });
    });
  });
  figure(b, -0.6, 0.14, 0.52, 0.4, m.trim);
  openBook(b, 0.62, 0.78, m.stone, primary);
  cypress(b, -0.82, 0.76, 0.6);
  style.flag(c, 0.86, 0.5, 1.05);
}

/** Grécia: a Biblioteca de Pérgamo, estoa de dois andares em L em torno da estátua de Atena. */
function grecia(c: Ctx, style: Style): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 1.8, 0.1, 1.8, m.stone);
  b.paving(0.14, 0.104, 0.2, 1.4, 1.3, tint(m.trim, 0.86), 0.2);
  const wing = (length: number, count: number) => {
    b.masonry(0, 0, -0.16, length, 1.02, 0.2, m.wall, { vary: 0.14 });
    for (const y of [0, 0.53]) {
      b.spread(count - 1, length - length / count - 0.04, (x) => shelves(c, x, y + 0.05, -0.05, length / count - 0.09, 0.34, m.trim));
      b.spread(count, length - 0.1, (x) => style.column(c, x, y, 0.16, 0.45, 0.032));
      b.box(0, y + 0.45, 0.03, length, 0.05, 0.36, m.trim);
      b.box(0, y + 0.465, 0.034, length + 0.006, 0.02, 0.364, y ? primary : m.paint);
    }
    b.spread(count * 2, length - 0.1, (x) => b.box(x, 0.53, 0.19, 0.016, 0.1, 0.016, m.trim));
    b.box(0, 0.62, 0.19, length, 0.018, 0.024, m.trim);
    b.box(0, 1.02, -0.02, length + 0.04, 0.03, 0.5, m.trim);
    b.at(0, 1.05, -0.02, Math.PI / 2, () => b.gable(0, 0, 0, 0.54, length + 0.06, 0.17, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 }));
  };
  b.at(0, 0.1, -0.6, 0, () => wing(1.7, 6));
  b.at(-0.6, 0.1, 0.13, Math.PI / 2, () => wing(1.34, 4));
  b.box(-0.68, 0.1, -0.62, 0.3, 1.02, 0.3, m.wall);
  // Atena Pártenos no pátio
  b.masonry(0.3, 0.1, 0.18, 0.34, 0.16, 0.34, m.stone);
  figure(b, 0.3, 0.26, 0.18, 0.66, m.trim);
  b.lathe(0.3, 0.84, 0.18, [[0.065, 0], [0.06, 0.05], [0, 0.1]], GOLD, 7);
  b.beam([0.47, 0.26, 0.26], [0.47, 1.0, 0.26], 0.022, GOLD);
  b.at(0.14, 0.42, 0.27, 0, () => b.cylinder(0, 0, 0, 0.1, 0.03, GOLD, 12));
  openBook(b, 0.24, 0.76, m.stone, primary);
  roundTree(b, 0.76, 0.42, 0.62, [0.12, 0.18, 0.06]);
  style.flag(c, 0.8, 0.8, 1.1);
}

/** Egito: a Biblioteca de Alexandria, entre pilonos, com a sala de leitura redonda e o espelho d'água. */
function egito(c: Ctx, style: Style): void {
  const { b, m, age, primary, accent } = c;
  b.masonry(0, 0, 0, 1.8, 0.09, 1.8, m.stone);
  b.at(0, 0.09, -0.34, 0, () => {
    b.masonry(0, 0, -0.1, 1.56, 0.6, 0.86, m.wall, { inset: 0.03, vary: 0.2 });
    b.box(0, 0.6, -0.1, 1.56, 0.05, 0.86, m.trim);
    b.box(0, 0.62, -0.1, 1.57, 0.02, 0.87, m.paint);
    // Sala de leitura redonda
    b.cylinder(0, 0.65, -0.1, 0.4, 0.3, m.wall, 16, 0.38);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.beam([Math.cos(a) * 0.4, 0.68, -0.1 + Math.sin(a) * 0.4], [Math.cos(a) * 0.39, 0.92, -0.1 + Math.sin(a) * 0.39], 0.045, i % 2 ? m.paint : GOLD);
    }
    b.cylinder(0, 0.95, -0.1, 0.44, 0.05, m.trim, 16);
    b.dome(0, 1.0, -0.1, 0.36, age >= 2 ? 0.34 : 0.2, age >= 2 ? GOLD : tint(m.wall, 1.05), 14);
    b.at(0.78, 0, -0.1, Math.PI / 2, () => b.spread(2, 0.38, (x) => shelves(c, x, 0.12, 0.01, 0.28, 0.36, m.trim)));
    // Pilonos com disco alado
    for (const s of [-1, 1]) b.at(s * 0.47, 0, 0.42, 0, () => {
      b.masonry(0, 0, 0, 0.56, 0.9, 0.24, m.wall, { inset: 0.05, vary: 0.18 });
      b.box(0, 0.9, 0, 0.52, 0.06, 0.2, m.trim);
      b.box(0, 0.915, 0, 0.53, 0.025, 0.21, primary);
      shelves(c, 0, 0.12, 0.115, 0.3, 0.44, GOLD);
    });
    b.opening(0, 0, 0.44, 0.24, 0.5, DARK, m.trim, 0.05);
    b.box(0, 0.58, 0.46, 0.42, 0.12, 0.1, m.trim);
    b.box(0, 0.61, 0.515, 0.07, 0.07, 0.02, [0.55, 0.12, 0.06]);
    for (const s of [-1, 1]) b.beam([s * 0.04, 0.645, 0.515], [s * 0.2, 0.66, 0.515], 0.045, GOLD);
  });
  // Espelho d'água e avenida
  b.box(-0.44, 0.09, 0.5, 0.56, 0.035, 0.5, m.trim);
  b.box(-0.44, 0.115, 0.5, 0.48, 0.014, 0.42, WATER);
  for (const [x, z] of [[-0.54, 0.42], [-0.36, 0.58]]) b.lathe(x, 0.128, z, [[0.012, 0], [0.045, 0.035]], accent, 6);
  for (const s of [-1, 1]) style.column(c, s * 0.17, 0.09, 0.4, 0.5, 0.04);
  openBook(b, 0.44, 0.7, m.stone, primary);
  palm(b, 0.8, 0.3, 0.7, -0.08);
  palm(b, -0.8, 0.82, 0.55);
  style.flag(c, 0.8, 0.82, 1.05);
}

/** Pérsia: a academia de Gundeshapur, com iwan, cúpula azulejada e estantes de tabuletas. */
function persia(c: Ctx, style: Style): void {
  const { b, m, age, primary } = c;
  const tile = age ? m.paint : m.trim;
  b.masonry(0, 0, -0.06, 1.8, 0.12, 1.6, m.stone);
  b.steps(0, 0, 0.74, 0.6, 0.12, 0.16, 3, m.trim);
  b.at(0, 0.12, -0.24, 0, () => {
    b.masonry(0, 0, 0, 1.62, 0.66, 1.02, m.wall, { course: 0.065, block: 0.13, vary: 0.3 });
    b.paving(0, 0.688, 0, 1.6, 1.0, tint(m.wall, 0.86), 0.15);
    b.box(0, 0.58, 0, 1.64, 0.09, 1.04, tile);
    for (const y of [0.57, 0.665]) b.box(0, y, 0, 1.655, 0.018, 1.055, GOLD);
    b.at(0.81, 0, 0, Math.PI / 2, () => b.spread(3, 0.64, (x) => b.arch(x, 0.1, 0, 0.18, 0.36, DARK, tile, 0.03)));
    for (const s of [-1, 1]) shelves(c, s * 0.56, 0.1, 0.52, 0.36, 0.38, m.trim);
    // Iwan
    b.at(0, 0, 0.44, 0, () => {
      b.masonry(0, 0, 0, 0.62, 0.98, 0.3, m.wall, { course: 0.065, block: 0.13, vary: 0.24 });
      b.box(0, 0.02, 0.15, 0.58, 0.94, 0.02, tile);
      b.arch(0, 0, 0.15, 0.36, 0.76, DARK, GOLD, 0.035);
      b.spread(5, 0.46, (x, i) => b.box(x, 0.85, 0.165, 0.045, 0.045, 0.016, i % 2 ? GOLD : primary));
      b.box(0, 0.98, 0, 0.66, 0.035, 0.34, GOLD);
      for (const s of [-1, 1]) {
        b.cylinder(s * 0.34, 0, 0.1, 0.05, 1.12, m.wall, 9, 0.042);
        for (const y of [0.4, 0.8]) b.cylinder(s * 0.34, y, 0.1, 0.054, 0.05, tile, 9);
        b.dome(s * 0.34, 1.12, 0.1, 0.06, 0.09, tile, 8);
      }
    });
    b.cylinder(0, 0.66, -0.12, 0.37, 0.2, m.wall, 16);
    b.cylinder(0, 0.78, -0.12, 0.38, 0.05, tile, 16);
    b.lathe(0, 0.86, -0.12, [[0.36, 0], [0.39, 0.1], [0.33, 0.24], [0.17, 0.37], [0, 0.45]], tile, 16, 0.88);
    b.lathe(0, 1.29, -0.12, [[0.03, 0], [0.045, 0.05], [0, 0.15]], GOLD, 7);
  });
  openBook(b, 0.6, 0.76, m.stone, primary);
  palm(b, -0.78, 0.76, 0.66);
  for (const x of [-0.56, -0.44]) bush(b, x, 0.1, 0.78, 0.07, [0.1, 0.22, 0.06]);
  style.flag(c, 0.84, 0.56, 1.05);
}

/** China: o pavilhão Tianyi, sala de livros de dois andares diante de um tanque contra incêndios. */
function china(c: Ctx, style: Style): void {
  const { b, m, age, primary } = c;
  const ridge = age >= 2 ? GOLD : m.trim;
  b.masonry(0, 0, 0, 1.82, 0.08, 1.82, m.stone);
  b.at(0, 0.08, -0.4, 0, () => {
    b.masonry(0, 0, 0, 1.6, 0.08, 0.86, tint(m.stone, 1.15), { vary: 0.14 });
    b.steps(0, 0, 0.43, 0.4, 0.08, 0.12, 2, m.stone);
    const storey = (y: number, w: number, d: number, h: number) => b.at(0, y, 0, 0, () => {
      b.box(0, 0, 0, w, h, d, m.wall);
      b.at(0, 0, d / 2, 0, () => {
        b.spread(5, w * 0.8, (x, i) => {
          if (y < 0.2 && i === 2) b.opening(x, 0, 0, w * 0.13, h * 0.8, DARK, LACQUER);
          else shelves(c, x, 0.03, -0.005, w * 0.14, h * 0.72, LACQUER);
        });
        b.spread(6, w, (x) => style.column(c, x, 0, 0.09, h, 0.026));
      });
      b.at(w / 2, 0, 0, Math.PI / 2, () => {
        b.spread(3, d, (x) => b.box(x, 0, 0, 0.04, h, 0.04, m.column));
        b.spread(2, d * 0.5, (x) => b.box(x, h * 0.35, 0, d * 0.3, h * 0.4, 0.02, [0.7, 0.54, 0.32]));
      });
      b.box(0, h - 0.05, 0.03, w + 0.08, 0.05, d + 0.12, m.paint);
      b.box(0, h - 0.035, 0.03, w + 0.09, 0.018, d + 0.13, primary);
    });
    storey(0.08, 1.4, 0.56, 0.44);
    b.curvedRoof(0, 0.52, 0.02, 1.76, 0.94, 0.16, 0.6, m.roof, ridge, 0.09);
    storey(0.64, 1.14, 0.42, 0.34);
    b.curvedRoof(0, 0.98, 0.02, 1.5, 0.8, 0.3, 0.46, m.roof, ridge, 0.11);
    // Placa com o nome do pavilhão
    b.box(0, 0.86, 0.33, 0.24, 0.09, 0.02, [0.05, 0.12, 0.3]);
    b.spread(3, 0.13, (x) => b.box(x, 0.885, 0.342, 0.03, 0.04, 0.01, GOLD));
  });
  // Tanque com pedras de jardim
  b.box(-0.34, 0.08, 0.52, 0.84, 0.05, 0.46, tint(m.stone, 1.1));
  b.box(-0.34, 0.12, 0.52, 0.74, 0.014, 0.36, WATER);
  for (const [x, z, h] of [[-0.58, 0.46, 0.2], [-0.5, 0.54, 0.13], [-0.14, 0.44, 0.1]]) b.lathe(x, 0.12, z, [[0.07, 0], [0.05, h * 0.6], [0, h]], [0.3, 0.31, 0.3], 6);
  b.at(0, 0.08, 0, 0, () => openBook(b, 0.36, 0.62, m.stone, primary));
  roundTree(b, 0.72, 0.4, 0.62, [0.6, 0.15, 0.24]);
  style.flag(c, 0.78, 0.82, 1.0);
}

const LIBRARIES: Record<string, (c: Ctx, style: Style) => void> = { roma, grecia, egito, persia, china };

/** A biblioteca do povo: a do próprio estilo ou uma das cinco daqui. */
export function archive(c: Ctx, style: Style, nation: string): void {
  if (style.archive) style.archive(c);
  else (LIBRARIES[nation] ?? LIBRARIES.roma)(c, style);
}
