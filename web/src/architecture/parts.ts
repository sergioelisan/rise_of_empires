// Peças que várias civilizações compartilham: telhados, cúpulas, torres-templo, pirâmides, galerias e o elefante.

import { tint, type Rgb } from "../lowpoly";
import { QUARTER, type Builder } from "./builder";
import { banner, DARK, GOLD, WOOD, type Ctx, type Style } from "./kit";

export const IVORY: Rgb = [0.86, 0.83, 0.75];
export const THATCH: Rgb = [0.46, 0.32, 0.12];
const TAU = Math.PI * 2;

type GableOptions = { spacing?: number; front?: Rgb; trim?: Rgb; rim?: number };

/** Telhado de duas águas com a cumeeira no lado maior e um frontão sempre à vista. */
export function ridge(b: Builder, y: number, w: number, d: number, h: number, roof: Rgb, options: GableOptions = {}): void {
  if (d > w) b.gable(0, y, 0, w, d, h, roof, options);
  else b.at(0, y, 0, QUARTER, () => b.gable(0, 0, 0, d, w, h, roof, options));
}

/** Desenha com o eixo X no lado maior de um bloco. */
export function along(b: Builder, w: number, d: number, draw: (long: number, short: number) => void): void {
  if (w >= d) draw(w, d);
  else b.at(0, 0, 0, QUARTER, () => draw(d, w));
}

/** Repete `draw` nos quatro cantos de um retângulo. */
export function corners(w: number, d: number, draw: (x: number, z: number, i: number) => void): void {
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => draw((sx * w) / 2, (sz * d) / 2, i));
}

/** Vão em arco pontudo sobre uma face +Z. */
export function lancet(b: Builder, x: number, y: number, z: number, w: number, h: number, inside: Rgb, frame: Rgb, rim = 0.03): void {
  const outline = (k: number, t: number): [number, number][] =>
    [[-k, 0], [k, 0], [k, t * 0.58], [k * 0.72, t * 0.8], [0, t], [-k * 0.72, t * 0.8], [-k, t * 0.58]];
  b.plate(outline(w / 2 + rim, h + rim * 1.4), x, y, z + 0.022, 0.03, frame);
  b.plate(outline(w / 2, h), x, y, z + 0.028, 0.01, inside);
}

export function finial(b: Builder, x: number, y: number, z: number, h: number, color: Rgb = GOLD): void {
  b.lathe(x, y, z, [[h * 0.16, 0], [h * 0.28, h * 0.2], [h * 0.08, h * 0.4], [h * 0.18, h * 0.55], [0, h]], color, 6);
}

/** Cúpula bulbosa com remate dourado. */
export function onion(b: Builder, x: number, y: number, z: number, r: number, h: number, color: Rgb): void {
  b.lathe(x, y, z, [[r * 0.84, 0], [r * 1.03, h * 0.16], [r * 1.05, h * 0.3], [r * 0.88, h * 0.52], [r * 0.52, h * 0.74], [r * 0.18, h * 0.9], [0, h]], color, 16, 0.9);
  finial(b, x, y + h * 0.92, z, h * 0.32);
}

/** Quiosque de cúpula sobre colunas finas. */
export function chhatri(b: Builder, x: number, y: number, z: number, s: number, stone: Rgb, dome: Rgb): void {
  b.at(x, y, z, 0, () => {
    b.box(0, 0, 0, 0.3, 0.03, 0.3, stone);
    corners(0.22, 0.22, (cx, cz) => b.cylinder(cx, 0.03, cz, 0.02, 0.17, stone, 6));
    b.box(0, 0.2, 0, 0.34, 0.03, 0.34, tint(stone, 1.1));
    onion(b, 0, 0.23, 0, 0.13, 0.17, dome);
  }, s);
}

/** Torre-templo em botão, com fiadas recuadas: o prasat khmer e o shikhara indiano. */
export function spire(b: Builder, x: number, y: number, z: number, r: number, h: number, color: Rgb, { rows = 7, sides = 12, waist = 1.7 } = {}): void {
  const radius = (t: number) => r * (1 - 0.88 * t ** waist);
  const profile: [number, number][] = [];
  for (let i = 0; i < rows; i++) {
    const k = radius(i / rows);
    const step = h / rows;
    profile.push([k * 0.9, step * i], [k * 1.06, step * (i + 0.16)], [k * 1.03, step * (i + 0.42)], [k * 0.9, step * (i + 0.55)]);
  }
  profile.push([r * 0.12, h]);
  b.lathe(x, y, z, profile, color, sides, 0.84);
  finial(b, x, y + h, z, h * 0.22);
}

/** Lances de degraus com guarda, do topo até a base de uma rampa, voltados para +Z. */
export function flight(b: Builder, zTop: number, y: number, h: number, run: number, w: number, color: Rgb, rail: Rgb): void {
  b.steps(0, y, zTop, w, h, run, Math.max(4, Math.round(h / 0.055)), color);
  for (const s of [-1, 1]) b.beam([s * (w / 2 + 0.03), y + h + 0.01, zTop], [s * (w / 2 + 0.03), y + 0.04, zTop + run], 0.065, rail);
}

/** Pirâmide de plataformas, com escadarias nos lados à vista. Devolve a altura do topo. */
export function pyramid(
  b: Builder, size: number, top: number, tiers: number, h: number, color: Rgb, trim: Rgb, { stair = 0.32, side = true } = {},
): number {
  const rise = h / tiers;
  for (let i = 0; i < tiers; i++) {
    const s = size - ((size - top) * i) / Math.max(1, tiers - 1);
    b.masonry(0, rise * i, 0, s, rise * 0.84, s, i % 2 ? tint(color, 0.93) : color, { inset: 0.025, course: 0.08, block: 0.17 });
    b.box(0, rise * (i + 0.84), 0, s - 0.01, rise * 0.16, s - 0.01, trim);
  }
  const run = (size - top) / 2 + 0.05;
  if (stair > 0) {
    flight(b, top / 2 - 0.02, 0, h, run, stair, tint(trim, 1.05), trim);
    if (side) b.at(0, 0, 0, QUARTER, () => flight(b, top / 2 - 0.02, 0, h, run, stair, tint(trim, 1.05), trim));
  }
  return h;
}

export function minaret(b: Builder, x: number, y: number, z: number, h: number, r: number, wall: Rgb, cap: Rgb, balconies = 2): void {
  b.box(x, y, z, r * 3, h * 0.12, r * 3, wall);
  b.cylinder(x, y + h * 0.12, z, r, h * 0.88, wall, 10, r * 0.82);
  for (let i = 0; i < balconies; i++) {
    b.lathe(x, y + h * (0.94 - i * 0.28), z, [[r * 0.9, 0], [r * 1.7, r * 0.7], [r * 1.7, r * 1.3], [r * 0.9, r * 1.3]], tint(wall, 1.12), 10);
  }
  b.lathe(x, y + h, z, [[r * 1.12, 0], [r * 0.7, h * 0.12], [0, h * 0.28]], cap, 10, 0.9);
  finial(b, x, y + h * 1.26, z, h * 0.1);
}

/** Galeria de colunas do povo ao longo de X, com a viga nas cores do jogador. */
export function gallery(c: Ctx, s: Style, length: number, count: number, h: number, r: number): void {
  const { b, m, primary } = c;
  b.spread(count, length, (x) => s.column(c, x, 0, 0, h, r));
  b.box(0, h, 0, length + 0.12, 0.06, 0.16, m.trim);
  b.box(0, h + 0.018, 0, length + 0.13, 0.024, 0.17, primary);
}

/** Tanque com borda de pedra. */
export function pool(b: Builder, x: number, z: number, w: number, d: number, stone: Rgb): void {
  b.box(x, 0, z, w, 0.06, d, stone);
  b.box(x, 0.045, z, w - 0.1, 0.025, d - 0.1, [0.08, 0.3, 0.42]);
}

/** Estandarte de pano: a haste, a cruzeta e o emblema que `draw` põe sobre o pano (centrado em 0, 0). */
export function standard(c: Ctx, x: number, z: number, h: number, draw: () => void, { w = 0.3, tall = 0.42, tails = false } = {}): void {
  const { b, primary } = c;
  b.cylinder(x, 0, z, 0.026, h, WOOD, 6, 0.018);
  finial(b, x, h, z, 0.14);
  b.beam([x, h - 0.05, z + 0.02], [x + w + 0.03, h - 0.05, z + 0.02], 0.022, GOLD);
  b.box(x + w / 2 + 0.02, h - 0.05 - tall, z + 0.02, w, tall, 0.018, primary);
  if (tails) for (const s of [-1, 1]) b.plate([[-w * 0.25, 0], [0, -0.12], [w * 0.25, 0]], x + w / 2 + 0.02 + s * w * 0.25, h - 0.05 - tall, z + 0.029, 0.018, primary);
  b.at(x + w / 2 + 0.02, h - 0.05 - tall / 2, z + 0.034, 0, draw);
}

/** Pendões na fachada, dos dois lados do portal. */
export function pennants({ b, primary, accent }: Ctx, x: number, y: number, z: number, h: number): void {
  for (const s of [-1, 1]) banner(b, s * x, y, z, h * 0.42, h, primary, accent);
}

/** Elefante em pé, voltado para +X, de cerca de 1 de altura. O lombo fica a 0,93. */
export function elephant(b: Builder, skin: Rgb, cloth: Rgb, trim: Rgb): void {
  for (const [x, z, step] of [[-0.3, -0.13, 0.05], [-0.3, 0.13, -0.05], [0.22, -0.13, -0.04], [0.22, 0.13, 0.06]]) {
    b.beam([x, 0.52, z], [x + step, 0.04, z], 0.165, tint(skin, 0.86));
    b.box(x + step, 0, z, 0.18, 0.06, 0.18, tint(skin, 0.7));
  }
  b.loftX([[-0.48, 0.6, 0.1, 0.08], [-0.4, 0.62, 0.24, 0.2], [-0.1, 0.65, 0.29, 0.26], [0.2, 0.65, 0.27, 0.24], [0.36, 0.7, 0.18, 0.16]], (_, k) => tint(skin, k % 2 ? 0.9 : 1.06), 10);
  b.loftX([[0.28, 0.8, 0.16, 0.14], [0.42, 0.84, 0.2, 0.17], [0.55, 0.78, 0.15, 0.12], [0.62, 0.72, 0.08, 0.08]], (_, k) => tint(skin, k % 2 ? 0.95 : 1.1), 9);
  const trunk: [number, number, number][] = [[0.58, 0.74, 0], [0.7, 0.52, 0], [0.72, 0.3, 0], [0.82, 0.18, 0]];
  trunk.slice(1).forEach((p, i) => b.beam(trunk[i], p, 0.12 - i * 0.025, tint(skin, 1 - i * 0.05)));
  for (const s of [-1, 1]) {
    b.at(0.36, 0.78, s * 0.19, s * -0.45, () => {
      b.box(-0.04, -0.2, 0, 0.24, 0.32, 0.026, tint(skin, 1.12));
      b.box(-0.05, -0.26, 0, 0.14, 0.08, 0.026, tint(skin, 1.02));
    });
    b.beam([0.55, 0.68, s * 0.09], [0.74, 0.56, s * 0.12], 0.042, IVORY);
    b.beam([0.74, 0.56, s * 0.12], [0.86, 0.62, s * 0.11], 0.03, IVORY);
    b.box(0.52, 0.86, s * 0.125, 0.03, 0.03, 0.02, DARK);
    b.box(-0.06, 0.5, s * 0.262, 0.42, 0.42, 0.024, cloth);
    b.box(-0.06, 0.5, s * 0.266, 0.43, 0.05, 0.026, trim);
  }
  b.box(-0.06, 0.9, 0, 0.42, 0.045, 0.53, cloth);
  // Testeira bordada
  b.box(0.56, 0.86, 0, 0.05, 0.1, 0.14, trim);
  b.box(0.585, 0.8, 0, 0.04, 0.08, 0.07, cloth);
  b.beam([-0.48, 0.66, 0], [-0.54, 0.34, 0], 0.035, tint(skin, 0.8));
}

/** Estátua de elefante, voltada para +Z. */
export function stoneElephant(b: Builder, x: number, y: number, z: number, scale: number, stone: Rgb, cloth: Rgb): void {
  b.at(x, y, z, -QUARTER, () => elephant(b, stone, cloth, GOLD), scale);
}

/** Anel de peças iguais em volta do eixo Y; `draw` recebe a origem já girada, com o raio em +Z. */
export function around(b: Builder, count: number, draw: (i: number) => void, from = 0): void {
  for (let i = 0; i < count; i++) b.at(0, 0, 0, from + (i / count) * TAU, () => draw(i));
}

/** Tufos de palha em camadas, para telhados cônicos. */
export function coneRoof(b: Builder, y: number, r: number, h: number, color: Rgb, sides = 14): void {
  b.lathe(0, y, 0, [[r, 0], [r * 1.02, h * 0.06], [r * 0.62, h * 0.48], [r * 0.24, h * 0.84], [0, h]], color, sides, 0.86);
}

