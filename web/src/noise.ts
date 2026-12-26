// Interpolação e ruído determinístico usados para gerar o terreno.

import type { Rgb } from "./lowpoly";

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const smoothstep = (lo: number, hi: number, x: number) => smooth(Math.min(1, Math.max(0, (x - lo) / (hi - lo))));
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(seed, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
export const hash01 = (x: number, y: number, seed: number) => (hash(x, y, seed) >>> 8) / 2 ** 24;

export function noise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  return lerp(
    lerp(hash01(x0, y0, seed), hash01(x0 + 1, y0, seed), fx),
    lerp(hash01(x0, y0 + 1, seed), hash01(x0 + 1, y0 + 1, seed), fx),
    smooth(y - y0),
  );
}
