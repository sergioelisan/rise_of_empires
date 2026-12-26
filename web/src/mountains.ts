// Montanhas: o relevo que elas somam ao terreno e a malha facetada de rocha, mata rala e neve.
// O relevo é só visual e zera na borda dos tiles de montanha, então o chão por onde se anda não muda.

import * as THREE from "three";
import type { Range } from "./chunks";
import { TERRAIN, type Game, type GameMap } from "./game";
import { tint, type Rgb } from "./lowpoly";
import type { Climate } from "./types";
import { hash01, mix, noise, smoothstep } from "./noise";

/** Amostras do relevo por tile. */
export const RELIEF_STEPS = 2;
/** Altura que o maciço ganha longe da borda, e a distância em tiles em que ele cresce. */
const RISE = 5.2;
const RISE_REACH = 2.1;
/** Um pico por célula deste lado, em tiles. */
const PEAK_CELL = 4.6;

/** Altura extra das montanhas numa grade de `RELIEF_STEPS` amostras por tile. */
export function buildRelief({ width, height, tiles, seed }: Omit<GameMap, "relief">): Float32Array {
  const n = RELIEF_STEPS;
  const [w, h] = [width * n + 1, height * n + 1];
  const rock = (tx: number, ty: number) =>
    tiles[Math.min(height - 1, Math.max(0, ty)) * width + Math.min(width - 1, Math.max(0, tx))] === TERRAIN.mountain;

  // Distância de cada amostra até a borda da montanha, em duas passadas (chanfro).
  const edge = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [x0, x1] = [Math.ceil(x / n) - 1, Math.floor(x / n)];
      const [y0, y1] = [Math.ceil(y / n) - 1, Math.floor(y / n)];
      edge[y * w + x] = rock(x0, y0) && rock(x1, y0) && rock(x0, y1) && rock(x1, y1) ? 1e6 : 0;
    }
  }
  const [side, diagonal] = [1 / n, Math.SQRT2 / n];
  const pass = (first: number, step: 1 | -1) => {
    for (let i = first; i >= 0 && i < w * h; i += step) {
      if (edge[i] === 0) continue;
      const [x, y] = [i % w, Math.floor(i / w)];
      const [left, up] = [x - step >= 0 && x - step < w, y - step >= 0 && y - step < h];
      const right = x + step >= 0 && x + step < w;
      const above = i - step * w;
      let best = edge[i];
      if (left) best = Math.min(best, edge[i - step] + side);
      if (up) best = Math.min(best, edge[above] + side);
      if (up && left) best = Math.min(best, edge[above - step] + diagonal);
      if (up && right) best = Math.min(best, edge[above + step] + diagonal);
      edge[i] = best;
    }
  };
  pass(0, 1);
  pass(w * h - 1, -1);

  const relief = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (edge[i] === 0) continue;
    const [x, y] = [(i % w) / n, Math.floor(i / w) / n];
    // O cone mais alto entre os picos vizinhos: onde dois se cruzam nasce um vale ou uma crista.
    const [cx, cy] = [Math.floor(x / PEAK_CELL), Math.floor(y / PEAK_CELL)];
    let peak = 0;
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        const px = (gx + 0.2 + 0.6 * hash01(gx, gy, seed ^ 0x5a1)) * PEAK_CELL;
        const py = (gy + 0.2 + 0.6 * hash01(gx, gy, seed ^ 0x5a2)) * PEAK_CELL;
        const top = 0.7 + 0.3 * hash01(gx, gy, seed ^ 0x5a3);
        peak = Math.max(peak, top - Math.hypot(x - px, y - py) / (PEAK_CELL * 1.05));
      }
    }
    const crags = 0.86 + 0.28 * noise(x * 0.9, y * 0.9, seed ^ 0x5a4);
    // O sopé começa manso, para o contorno em degraus dos tiles não aparecer como um muro.
    const flank = (1 - Math.exp(-edge[i] / RISE_REACH)) * (0.45 + 0.55 * smoothstep(0, 1.3, edge[i]));
    relief[i] = RISE * flank * (0.16 + peak) * crags;
  }
  return relief;
}

const SNOW: Rgb = [0.74, 0.78, 0.85];
const SLATE: Rgb = [0.075, 0.082, 0.098];
const GRANITE: Rgb = [0.15, 0.148, 0.145];
const MOSS: Rgb = [0.1, 0.15, 0.05];
/** Rocha escura, rocha clara e o que cobre o sopé, e a altura em que começa a neve, em cada clima. */
const LOOKS: Record<Climate, { dark: Rgb; light: Rgb; foot: Rgb; snow: number }> = {
  Temperate: { dark: SLATE, light: GRANITE, foot: MOSS, snow: 2.3 },
  Desert: { dark: [0.2, 0.09, 0.05], light: [0.42, 0.24, 0.13], foot: [0.5, 0.34, 0.17], snow: Infinity },
  Snow: { dark: [0.1, 0.115, 0.14], light: [0.2, 0.21, 0.23], foot: [0.62, 0.67, 0.74], snow: 0.9 },
  Tropical: { dark: [0.06, 0.075, 0.07], light: [0.13, 0.14, 0.12], foot: [0.05, 0.14, 0.03], snow: Infinity },
};

/** Malha das montanhas de um pedaço do mapa, com UV para receber também a camada de névoa e fronteiras. */
export function mountainGeometry(game: Game, { x0, y0, x1, y1 }: Range, uv: (tiles: number) => number): THREE.BufferGeometry {
  const { width, tiles, seed, relief, climate } = game.map;
  const look = LOOKS[climate];
  const n = RELIEF_STEPS;
  const stride = width * n + 1;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];

  const vertex = (ix: number, iy: number) => {
    const rise = relief[iy * stride + ix];
    // Fora da grade regular, as faces ficam irregulares como rocha quebrada.
    const jitter = rise > 0 ? 0.22 / n : 0;
    const x = ix / n + jitter * (2 * hash01(ix, iy, seed ^ 0x5b1) - 1);
    const z = iy / n + jitter * (2 * hash01(ix, iy, seed ^ 0x5b2) - 1);
    return { p: new THREE.Vector3(x, game.groundAt(x, z) + rise, z), rise };
  };
  type Vertex = ReturnType<typeof vertex>;

  const face = (a: Vertex, b: Vertex, c: Vertex, id: number) => {
    const normal = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).normalize();
    const rise = (a.rise + b.rise + c.rise) / 3;
    const [x, z] = [(a.p.x + b.p.x + c.p.x) / 3, (a.p.z + b.p.z + c.p.z) / 3];
    const patch = noise(x / 2.5, z / 2.5, seed ^ 0x5b3);
    const grain = hash01(id, 0, seed ^ 0x5b4);
    // Encostas íngremes mostram ardósia escura; as suaves, granito, musgo no sopé e neve no alto.
    const flat = smoothstep(0.45, 0.8, normal.y);
    let color = mix(look.dark, look.light, 0.55 * flat + 0.45 * patch);
    color = mix(color, look.foot, (1 - smoothstep(0.35, 1.1, rise + 0.5 * (patch - 0.5))) * (0.35 + 0.65 * flat));
    const snowLine = look.snow + 0.7 * (patch - 0.5);
    if (snowLine < Infinity) color = mix(color, SNOW, smoothstep(snowLine, snowLine + 0.35, rise) * smoothstep(0.3, 0.5, normal.y));
    color = tint(color, 0.92 + 0.16 * grain);
    for (const { p } of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(...color);
      uvs.push(uv(p.x - x0), uv(p.z - y0));
    }
  };

  for (let iy = y0 * n; iy < y1 * n; iy++) {
    for (let ix = x0 * n; ix < x1 * n; ix++) {
      if (tiles[Math.floor(iy / n) * width + Math.floor(ix / n)] !== TERRAIN.mountain) continue;
      const [a, b, c, d] = [vertex(ix, iy), vertex(ix, iy + 1), vertex(ix + 1, iy + 1), vertex(ix + 1, iy)];
      const id = (iy * stride + ix) * 2;
      // A diagonal segue a crista: liga os cantos de altura mais parecida.
      if (Math.abs(a.p.y - c.p.y) < Math.abs(b.p.y - d.p.y)) {
        face(a, b, c, id);
        face(a, c, d, id + 1);
      } else {
        face(a, b, d, id);
        face(b, c, d, id + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}
