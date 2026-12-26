// Armas de cerco, navios e aeronaves, com a construção e os símbolos de cada civilização.

import { QUARTER, type Builder } from "../architecture/builder";
import { BRONZE, crown, DARK, GOLD, IRON, STRAW, wheel, WOOD } from "../architecture/kit";
import { tint, v3, type Rgb } from "../lowpoly";
import { HAIR, LEATHER, LINEN, polygon, RED, STEEL } from "./gear";
import { CRESTS, type Crest } from "./emblems";
import { horse } from "./mounts";
import type { Army } from "./nations";

type Player = { primary: Rgb; accent: Rgb };
const TIMBER = tint(WOOD, 1.5);
const ROCK: Rgb = [0.3, 0.28, 0.25];
const CLAY: Rgb = [0.6, 0.27, 0.13];
const hasCrest = (prow: Army["prow"]): prow is Crest => prow in CRESTS;

function chassis(b: Builder, length: number, width: number, r = 0.15): void {
  for (const s of [-1, 1]) {
    b.box(0, r + 0.02, (s * width) / 2, length, 0.08, 0.07, TIMBER);
    for (const x of [-0.34, 0.34]) wheel(b, x * length, r, s * (width / 2 + 0.07), r, tint(WOOD, 1.15));
  }
  for (const x of [-0.42, 0, 0.42]) b.box(x * length, r + 0.03, 0, 0.07, 0.06, width, tint(WOOD, 1.2));
}

/** Emblema da civilização sobre uma face voltada para +X. */
export function emblem(b: Builder, prow: Army["prow"], x: number, y: number, z: number, s: number, color: Rgb): void {
  b.at(x, y, z, QUARTER, () => {
    if (hasCrest(prow)) return CRESTS[prow].emblem(b, s, color);
    switch (prow) {
      case "ram": // águia
        b.box(0, -s * 0.4, 0, s * 0.22, s * 0.8, 0.02, color);
        for (const k of [-1, 1]) for (const i of [0, 1]) b.beam([0, s * (0.2 - i * 0.25), 0.004], [k * s * 0.6, s * (0.42 - i * 0.3), 0.004], s * 0.2, color);
        break;
      case "eye": // olho apotropaico
        b.plate(polygon(s * 0.62, 10), 0, 0, 0.004, 0.02, color);
        b.plate(polygon(s * 0.46, 8), 0, 0, 0.011, 0.02, LINEN);
        b.plate(polygon(s * 0.24, 7), 0, 0, 0.018, 0.02, DARK);
        break;
      case "lotus": // disco solar alado
        b.plate(polygon(s * 0.26, 8), 0, 0, 0.016, 0.02, RED);
        for (const k of [-1, 1]) b.beam([k * s * 0.22, 0, 0.004], [k * s * 0.8, s * 0.1, 0.004], s * 0.22, color);
        break;
      case "lion": // estrela de oito pontas
        for (const a of [0, 0.785]) {
          const [c, n] = [Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5];
          b.beam([-c, -n, 0.006], [c, n, 0.006], s * 0.24, color);
          b.beam([n, -c, 0.006], [-n, c, 0.006], s * 0.24, color);
        }
        break;
      default: // dragão estilizado
        b.beam([-s * 0.5, -s * 0.3, 0.004], [-s * 0.1, s * 0.25, 0.004], s * 0.2, color);
        b.beam([-s * 0.1, s * 0.25, 0.004], [s * 0.2, -s * 0.2, 0.004], s * 0.2, color);
        b.beam([s * 0.2, -s * 0.2, 0.004], [s * 0.55, s * 0.35, 0.004], s * 0.2, color);
    }
  });
}

export function siege(b: Builder, army: Army, age: number, player: Player): void {
  const { primary, accent } = player;
  switch (age) {
    case 0: return ram(b, army, player);
    case 1: {
      // Balista de torção; a versão chinesa leva três arcos
      chassis(b, 0.95, 0.5);
      b.box(0.02, 0.34, 0, 1.0, 0.07, 0.13, TIMBER);
      b.box(0.02, 0.405, 0, 1.0, 0.02, 0.045, DARK);
      for (const s of [-1, 1]) b.beam([-0.3, 0.2, s * 0.2], [0.1, 0.37, s * 0.05], 0.05, tint(WOOD, 1.2));
      const bows = army.prow === "dragon" ? [0.42, 0.26, 0.02] : [0.3];
      for (const x of bows) {
        for (const s of [-1, 1]) {
          b.beam([x, 0.44, s * 0.05], [x - 0.06, 0.44, s * 0.3], 0.052, tint(WOOD, 1.8));
          b.beam([x - 0.06, 0.44, s * 0.3], [x - 0.2, 0.44, s * 0.48], 0.036, tint(WOOD, 1.8));
          b.beam([x - 0.2, 0.44, s * 0.48], [-0.24, 0.44, 0], 0.012, LINEN);
          if (bows.length === 1) {
            b.cylinder(x, 0.28, s * 0.14, 0.055, 0.3, BRONZE, 8);
            for (const y of [0.26, 0.56]) b.cylinder(x, y, s * 0.14, 0.07, 0.035, GOLD, 8);
          }
        }
      }
      // Escudo frontal nas cores da nação
      for (const s of [-1, 1]) {
        b.box(0.4, 0.28, s * 0.24, 0.03, 0.4, 0.2, primary);
        b.box(0.402, 0.66, s * 0.24, 0.036, 0.03, 0.21, accent);
        emblem(b, army.prow, 0.416, 0.48, s * 0.24, 0.15, accent);
      }
      b.beam([-0.2, 0.44, 0], [0.58, 0.44, 0], 0.03, tint(WOOD, 2));
      b.beam([0.57, 0.44, 0], [0.7, 0.44, 0], 0.055, IRON);
      for (const s of [-1, 1]) b.beam([-0.46, 0.38, 0], [-0.46, 0.38 + s * 0.12, s * 0.12], 0.028, WOOD);
      b.beam([-0.46, 0.38, -0.13], [-0.46, 0.38, 0.13], 0.06, IRON);
      return;
    }
    case 2: {
      // Trabuco: contrapeso para todos, tração por cordas na China
      chassis(b, 1.1, 0.56, 0.12);
      for (const s of [-1, 1]) {
        b.beam([-0.32, 0.2, s * 0.24], [0.04, 0.92, s * 0.15], 0.06, TIMBER);
        b.beam([0.4, 0.2, s * 0.24], [0.04, 0.92, s * 0.15], 0.06, TIMBER);
        b.beam([-0.16, 0.5, s * 0.21], [0.24, 0.5, s * 0.21], 0.045, tint(WOOD, 1.15));
      }
      b.beam([0.04, 0.92, -0.22], [0.04, 0.92, 0.22], 0.06, IRON);
      b.beam([0.36, 0.72, 0], [-0.68, 1.26, 0], 0.065, tint(WOOD, 1.9));
      for (const t of [0.1, 0.45, 0.75]) b.beam([0.36 - 1.04 * t, 0.72 + 0.54 * t, 0], [0.32 - 1.04 * t, 0.74 + 0.54 * t, 0], 0.08, accent);
      b.beam([-0.67, 1.25, 0], [-0.54, 0.72, 0], 0.014, LINEN);
      b.addFacetedCrown(v3(-0.54, 0.67, 0), 0.075, 0.07, 0, ROCK);
      if (army.prow === "dragon") {
        for (let i = 0; i < 5; i++) b.beam([0.35, 0.72, 0], [0.42 + (i % 2) * 0.08, 0.26, (i - 2) * 0.08], 0.016, i % 2 ? LINEN : RED);
      } else {
        b.box(0.36, 0.4, 0, 0.25, 0.27, 0.24, tint(WOOD, 1.2));
        for (const y of [0.4, 0.62]) b.box(0.36, y, 0, 0.265, 0.045, 0.255, IRON);
        emblem(b, army.prow, 0.492, 0.545, 0, 0.13, accent);
        b.box(0.36, 0.665, 0, 0.2, 0.03, 0.19, ROCK);
      }
      for (const s of [-1, 1]) b.slab(s > 0 ? [[0, 0], [0.24, 0.05], [0, 0.14]] : [[0, 0], [0, 0.14], [-0.24, 0.05]], 0.04, 0.98, 0, 0.018, primary);
      b.beam([0.04, 0.92, 0], [0.04, 1.14, 0], 0.028, WOOD);
      return;
    }
    default: {
      // Canhão de campanha com a boca trabalhada
      for (const s of [-1, 1]) {
        wheel(b, 0.05, 0.24, s * 0.27, 0.24, tint(WOOD, 1.2));
        b.beam([0.12, 0.34, s * 0.1], [-0.62, 0.07, s * 0.06], 0.08, primary);
        b.beam([0.1, 0.385, s * 0.1], [-0.3, 0.24, s * 0.085], 0.03, accent);
      }
      b.beam([0.05, 0.24, -0.3], [0.05, 0.24, 0.3], 0.055, IRON);
      const metal = army.prow === "dragon" || army.prow === "lion" ? tint(BRONZE, 1.1) : army.prow === "eye" ? STEEL : BRONZE;
      b.loftX([[-0.33, 0.42, 0.05, 0.05], [-0.29, 0.42, 0.115, 0.115], [0.0, 0.45, 0.105, 0.105], [0.4, 0.485, 0.08, 0.08], [0.6, 0.505, 0.075, 0.075], [0.63, 0.507, 0.1, 0.1], [0.68, 0.51, 0.1, 0.1]], (_, k) => tint(metal, k % 2 ? 0.88 : 1.08), 10);
      for (const [x, y, r] of [[-0.2, 0.43, 0.125], [0.12, 0.461, 0.112], [0.42, 0.487, 0.092]]) b.loftX([[x - 0.02, y, r, r], [x + 0.02, y, r, r]], GOLD, 10);
      b.at(0.683, 0.51, 0, QUARTER, () => b.plate(polygon(0.062, 9), 0, 0, 0.004, 0.01, DARK));
      if (army.prow === "dragon") {
        // Boca de dragão
        for (const s of [-1, 1]) {
          b.beam([0.56, 0.6, s * 0.05], [0.42, 0.7, s * 0.09], 0.04, GOLD);
          b.box(0.62, 0.59, s * 0.05, 0.04, 0.04, 0.03, RED);
          b.box(0.7, 0.575, s * 0.04, 0.03, 0.05, 0.02, LINEN);
        }
        b.beam([0.6, 0.6, 0], [0.74, 0.64, 0], 0.08, tint(metal, 1.2));
      } else if (army.prow === "lion") b.addFacetedCrown(v3(0.55, 0.61, 0), 0.075, 0.06, 0, GOLD);
      else for (const x of [-0.05, 0.22]) b.beam([x, 0.55, 0], [x + 0.09, 0.57, 0], 0.04, GOLD);
      b.box(-0.42, 0.2, 0, 0.16, 0.1, 0.2, tint(WOOD, 1.4));
      for (const [x, z] of [[-0.45, -0.04], [-0.38, 0.04]]) b.addFacetedCrown(v3(x, 0.33, z), 0.05, 0.045, 0, IRON);
    }
  }
}

function ram(b: Builder, army: Army, { primary, accent }: Player): void {
  chassis(b, 1.0, 0.56);
  for (const x of [-0.42, 0, 0.42]) for (const s of [-1, 1]) b.beam([x, 0.22, s * 0.26], [x, 0.6, s * 0.24], 0.055, TIMBER);
  // Tronco suspenso com a cabeça de bronze
  b.loftX([[-0.5, 0.37, 0.07, 0.07], [0.5, 0.37, 0.075, 0.075]], (_, k) => tint(TIMBER, k % 2 ? 0.8 : 1.1), 8);
  for (const x of [-0.3, 0.3]) for (const s of [-1, 1]) b.beam([x, 0.4, s * 0.05], [x, 0.66, s * 0.1], 0.016, LINEN);
  b.loftX([[0.48, 0.37, 0.09, 0.09], [0.62, 0.37, 0.095, 0.085], [0.72, 0.35, 0.055, 0.05]], BRONZE, 8);
  for (const s of [-1, 1]) {
    b.beam([0.58, 0.44, s * 0.05], [0.5, 0.5, s * 0.13], 0.045, GOLD);
    b.beam([0.5, 0.5, s * 0.13], [0.58, 0.4, s * 0.15], 0.036, GOLD);
  }
  // Mantelete lateral de couro
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(-0.4 + i * 0.2, 0.42, s * 0.285, 0.19, 0.2, 0.022, i % 2 ? primary : tint(LEATHER, 1.8));
  switch (army.prow) {
    case "dragon":
      b.curvedRoof(0, 0.6, 0, 1.12, 0.72, 0.24, 0.32, tint(LEATHER, 1.8), primary, 0.08);
      break;
    case "lion":
      // Aríete assírio com torreta de arqueiros
      b.box(0, 0.6, 0, 1.04, 0.06, 0.6, tint(WOOD, 1.7));
      crown(b, 0.66, 1.04, 0.6, 0.1, primary, { steps: 3 });
      b.box(0.2, 0.62, 0, 0.36, 0.26, 0.36, tint(LEATHER, 2.2));
      b.box(0.2, 0.84, 0, 0.38, 0.05, 0.38, accent);
      crown(b, 0.88, 0.38, 0.38, 0.1, primary, { steps: 3 });
      b.box(0.385, 0.69, 0, 0.012, 0.1, 0.06, DARK);
      break;
    case "lotus":
      // Abrigo abobadado de couro cru, malhado
      for (let i = 0; i < 7; i++) {
        const y = 0.6 + Math.sin(((i + 0.5) / 7) * Math.PI) * 0.17;
        b.box(0, y, Math.cos(((i + 0.5) / 7) * Math.PI) * 0.31, 1.06, 0.06, 0.105, i % 2 ? LINEN : primary);
      }
      break;
    default:
      b.at(0, 0.6, 0, QUARTER, () => b.gable(0, 0, 0, 0.7, 1.1, 0.27, army.prow === "ram" ? [0.42, 0.09, 0.032] : tint(WOOD, 1.8), { spacing: 0.09, front: primary, trim: accent, rim: 0.035 }));
      emblem(b, army.prow, 0.565, 0.69, 0, 0.13, accent);
  }
}

/** Carroça coberta puxada por uma parelha: toldo nas cores do império, sacas e barris. */
export function supplyWagon(b: Builder, army: Army, age: number, player: Player, driver: (x: number, y: number) => void): void {
  const { primary, accent } = player;
  for (const s of [-1, 1]) b.at(0.62, 0, s * 0.16, 0, () => horse(b, army, Math.min(age, 1), player), 0.72);
  b.at(-0.34, 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      for (const [x, r] of [[-0.27, 0.2], [0.25, 0.16]]) wheel(b, x, r, s * 0.3, r, tint(WOOD, 1.2));
      b.box(0, 0.3, s * 0.235, 0.86, 0.15, 0.03, tint(WOOD, 1.7));
      b.box(0, 0.44, s * 0.24, 0.88, 0.03, 0.04, accent);
    }
    b.box(0, 0.25, 0, 0.88, 0.06, 0.48, TIMBER);
    b.box(-0.43, 0.3, 0, 0.03, 0.15, 0.46, tint(WOOD, 1.5));
    // Toldo de lona sobre arcos, com faixas da nação
    const arc = 8;
    for (let i = 0; i < 6; i++) {
      const [x0, x1] = [-0.42 + i * 0.115, -0.42 + (i + 1) * 0.115];
      for (let k = 0; k < arc; k++) {
        const at = (x: number, t: number) => v3(x, 0.45 + Math.sin((t / arc) * Math.PI) * 0.4, Math.cos((t / arc) * Math.PI) * 0.25);
        const color = tint(i === 1 || i === 4 ? primary : LINEN, k % 2 ? 0.95 : 1.05);
        b.quad(at(x0, k), at(x1, k), at(x1, k + 1), at(x0, k + 1), color);
        b.quad(at(x1, k), at(x0, k), at(x0, k + 1), at(x1, k + 1), tint(color, 0.6));
      }
    }
    // Carga à vista atrás e na frente
    b.addFacetedCrown(v3(-0.36, 0.5, 0.1), 0.1, 0.1, 0, tint(LEATHER, 2.4));
    b.addFacetedCrown(v3(-0.36, 0.49, -0.1), 0.09, 0.09, 0, LINEN);
    b.cylinder(0.2, 0.31, 0.12, 0.07, 0.2, tint(WOOD, 1.4), 8);
    b.box(0.34, 0.42, 0, 0.12, 0.05, 0.4, tint(WOOD, 1.4));
    driver(0.34, 0.2);
  });
  b.beam([0.08, 0.28, 0], [0.86, 0.42, 0], 0.036, tint(WOOD, 1.6));
  b.beam([0.84, 0.46, -0.22], [0.84, 0.46, 0.22], 0.034, tint(WOOD, 1.4));
}

/** Carro de comércio: um animal só, duas rodas altas e as mercadorias à vista sob um toldo listrado. */
export function tradeCart(b: Builder, army: Army, age: number, player: Player, driver: (x: number, y: number) => void): void {
  const { primary, accent } = player;
  b.at(0.6, 0, 0, 0, () => horse(b, army, Math.min(age, 1), player), 0.72);
  for (const s of [-1, 1]) {
    wheel(b, -0.36, 0.25, s * 0.31, 0.25, tint(accent, 0.8));
    b.beam([0.02, 0.33, s * 0.15], [0.78, 0.4, s * 0.15], 0.03, tint(WOOD, 1.6));
  }
  b.at(-0.36, 0, 0, 0, () => {
    b.box(0, 0.31, 0, 0.8, 0.05, 0.52, TIMBER);
    for (const s of [-1, 1]) {
      b.box(0, 0.36, s * 0.25, 0.8, 0.05, 0.025, primary);
      for (const x of [-0.37, 0.16]) b.box(x, 0.36, s * 0.24, 0.028, 0.58, 0.028, tint(WOOD, 1.3));
    }
    // Toldo de duas águas, em listras das cores do império, com franja dourada
    const stripes = 7;
    for (let i = 0; i < stripes; i++) {
      const [x0, x1] = [-0.43 + i * 0.094, -0.43 + (i + 1) * 0.094];
      const color = i % 2 ? LINEN : primary;
      for (const s of [-1, 1]) {
        const [low, high] = [[x0, x1].map((x) => v3(x, 0.92, s * 0.31)), [x0, x1].map((x) => v3(x, 1.08, 0))];
        b.quad(low[0], low[1], high[1], high[0], s > 0 ? color : tint(color, 0.9));
        b.quad(low[1], low[0], high[0], high[1], tint(color, 0.6));
        b.box((x0 + x1) / 2, 0.87, s * 0.31, 0.094, 0.05, 0.012, i % 2 ? accent : GOLD);
      }
    }
    // Ânforas, fardos de tecido, um baú de moedas e especiarias
    for (const [x, z] of [[-0.28, 0.13], [-0.28, -0.03], [-0.14, 0.14]]) {
      b.cylinder(x, 0.36, z, 0.03, 0.05, CLAY, 7, 0.065);
      b.cylinder(x, 0.41, z, 0.065, 0.13, CLAY, 7, 0.03);
      b.cylinder(x, 0.54, z, 0.035, 0.03, tint(CLAY, 1.3), 7);
    }
    for (let i = 0; i < 3; i++) b.box(-0.24, 0.36 + i * 0.065, -0.17, 0.24, 0.06, 0.12, [accent, LINEN, primary][i]);
    b.box(0.03, 0.36, 0.11, 0.17, 0.11, 0.17, tint(WOOD, 1.2));
    b.box(0.03, 0.47, 0.11, 0.14, 0.035, 0.14, GOLD);
    b.addFacetedCrown(v3(0.02, 0.41, -0.13), 0.09, 0.09, 0, STRAW);
    b.box(0.3, 0.42, 0, 0.12, 0.05, 0.4, tint(WOOD, 1.4));
    b.box(0.3, 0.36, 0, 0.06, 0.06, 0.3, tint(WOOD, 1.2));
    driver(0.3, 0.2);
  });
}

interface HullShape { length: number; beam: number; depth: number; bow: number; stern: number; bluff: number }

/** Casco em pranchas; `bow` e `stern` erguem as pontas, `bluff` engorda a proa. */
function hull(b: Builder, { length, beam, depth, bow, stern, bluff }: HullShape, wood: Rgb, stripe: Rgb, rail: Rgb): (x: number) => { half: number; y: number } {
  const at = (x: number) => {
    const t = (2 * x) / length;
    const power = t > 0 ? bluff : bluff + 1;
    return { half: (beam / 2) * Math.max(0.07, 1 - Math.abs(t) ** power), y: depth + (t > 0 ? bow : stern) * Math.abs(t) ** 3 };
  };
  const steps = 12;
  for (let i = 0; i < steps; i++) {
    const [x0, x1] = [(i / steps - 0.5) * length, ((i + 1) / steps - 0.5) * length];
    const [p, q] = [at(x0), at(x1)];
    for (const s of [-1, 1]) {
      const strake = (lo: number, hi: number, w0: number, w1: number, color: Rgb) => {
        const point = (x: number, e: typeof p, t: number, w: number) => v3(x, -0.08 + (e.y + 0.08) * t, s * e.half * w);
        const [a, c, d, e] = [point(x0, p, lo, w0), point(x1, q, lo, w0), point(x1, q, hi, w1), point(x0, p, hi, w1)];
        if (s > 0) b.quad(a, c, d, e, color);
        else b.quad(c, a, e, d, color);
      };
      strake(0, 0.45, 0.45, 0.85, tint(wood, 0.7));
      strake(0.45, 0.62, 0.85, 0.94, tint(wood, i % 2 ? 0.95 : 1.05));
      strake(0.62, 0.78, 0.94, 0.99, stripe);
      strake(0.78, 1, 0.99, 1, tint(wood, i % 2 ? 1.2 : 1.35));
      b.beam([x0, p.y + 0.015, s * p.half], [x1, q.y + 0.015, s * q.half], 0.04, rail);
    }
    const [y0, y1] = [p.y - 0.03, q.y - 0.03];
    b.quad(v3(x0, y0, -p.half), v3(x0, y0, p.half), v3(x1, y1, q.half), v3(x1, y1, -q.half), tint(TIMBER, i % 2 ? 1.1 : 1.3));
  }
  return at;
}

function mast(b: Builder, x: number, y: number, h: number): void {
  b.cylinder(x, y, 0, 0.034, h, tint(WOOD, 1.3), 7, 0.022);
}

/** Vela enfunada: quadrada, latina ou de junco com varas. */
function sail(b: Builder, kind: Army["sail"], x: number, y: number, w: number, h: number, army: Army, { primary, accent }: Player): void {
  const cloth = LINEN;
  if (kind === "lateen") {
    // Verga inclinada e pano triangular, ao longo do navio
    const [tack, peak, clew] = [v3(x + w * 0.62, y, 0.03), v3(x - w * 0.5, y + h * 1.15, 0.03), v3(x - w * 0.55, y + h * 0.06, 0.16)];
    b.beam([tack.x + 0.04, tack.y - 0.04, 0.02], [peak.x - 0.04, peak.y + 0.05, 0.02], 0.034, WOOD);
    const strips = 6;
    for (let i = 0; i < strips; i++) {
      const [t0, t1] = [i / strips, (i + 1) / strips];
      const top = (t: number) => tack.clone().lerp(peak, t);
      const low = (t: number) => tack.clone().lerp(clew, t).setZ(0.03 + 0.13 * Math.sin(t * 2.4));
      const color = i === 2 || i === 3 ? primary : i === 5 ? accent : cloth;
      b.quad(low(t0), top(t0), top(t1), low(t1), color);
      b.quad(low(t1), top(t1), top(t0), low(t0), tint(color, 0.85));
    }
    return;
  }
  const [rows, columns] = kind === "battened" ? [6, 1] : [5, 6];
  const p = (r: number, c: number) => {
    const [v, u] = [r / rows, c / columns];
    const belly = kind === "battened" ? 0.02 * (r % 2) : 0.17 * Math.sin(v * Math.PI) * (0.45 + 0.55 * Math.sin(u * Math.PI));
    const wide = kind === "battened" ? w * (0.82 + 0.3 * v - 0.32 * v ** 3) : w * (0.94 + 0.06 * v);
    return v3(x + 0.04 + belly, y + h * v, (u - 0.5) * wide);
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const band = kind === "battened" ? (r % 2 ? primary : tint(primary, 1.25)) : c === 0 || c === columns - 1 || r === 0 ? primary : cloth;
      b.quad(p(r, c + 1), p(r, c), p(r + 1, c), p(r + 1, c + 1), tint(band, 1.05));
      b.quad(p(r, c), p(r, c + 1), p(r + 1, c + 1), p(r + 1, c), tint(band, 0.85));
    }
    if (kind === "battened") {
      const [l, m] = [p(r, 0), p(r, 1)];
      b.beam([l.x + 0.01, l.y, l.z], [m.x + 0.01, m.y, m.z], 0.024, accent);
    }
  }
  b.beam([x + 0.03, y + h, -w * 0.54], [x + 0.03, y + h, w * 0.54], 0.036, WOOD);
  if (kind === "square") {
    emblem(b, army.prow, x + 0.218, y + h * 0.52, 0, w * 0.24, army.prow === "eye" ? primary : accent);
    for (const s of [-1, 1]) b.beam([x, y + h + 0.12, 0], [x - 0.34, y - 0.25, s * w * 0.32], 0.011, DARK);
  }
}

function figurehead(b: Builder, army: Army, x: number, y: number, { primary, accent }: Player): void {
  if (hasCrest(army.prow)) {
    const { prow } = CRESTS[army.prow];
    b.at(x, y, 0, 0, () => prow(b, army.hull, { primary, accent }));
    return;
  }
  switch (army.prow) {
    case "ram":
      b.beam([x - 0.1, y - 0.02, 0], [x + 0.06, y + 0.2, 0], 0.06, army.hull);
      b.box(x + 0.07, y + 0.17, 0, 0.09, 0.1, 0.07, GOLD);
      for (const s of [-1, 1]) b.beam([x + 0.05, y + 0.2, 0], [x - 0.08, y + 0.28, s * 0.12], 0.035, GOLD);
      break;
    case "eye":
      b.beam([x - 0.1, y, 0], [x + 0.02, y + 0.22, 0], 0.065, army.hull);
      b.beam([x + 0.02, y + 0.21, 0], [x - 0.1, y + 0.32, 0], 0.05, accent);
      break;
    case "lotus":
      b.beam([x - 0.14, y - 0.02, 0], [x + 0.02, y + 0.26, 0], 0.07, tint(army.hull, 1.3));
      b.beam([x + 0.02, y + 0.25, 0], [x - 0.02, y + 0.38, 0], 0.06, tint(army.hull, 1.3));
      b.lathe(x - 0.02, y + 0.36, 0, [[0.035, 0], [0.1, 0.12]], (primary), 8, 1.6);
      b.cylinder(x + 0.0, y + 0.22, 0, 0.05, 0.05, GOLD, 7);
      break;
    case "lion":
      b.beam([x - 0.1, y, 0], [x + 0.03, y + 0.2, 0], 0.08, army.hull);
      b.addFacetedCrown(v3(x + 0.02, y + 0.24, 0), 0.11, 0.1, 0.3, tint(BRONZE, 0.8));
      b.box(x + 0.1, y + 0.18, 0, 0.12, 0.1, 0.09, GOLD);
      break;
    default:
      // Cabeça de dragão com chifres e bigodes
      b.beam([x - 0.08, y, 0], [x + 0.06, y + 0.22, 0], 0.09, primary);
      b.box(x + 0.13, y + 0.19, 0, 0.22, 0.09, 0.12, GOLD);
      b.box(x + 0.13, y + 0.14, 0, 0.18, 0.035, 0.1, RED);
      for (const s of [-1, 1]) {
        b.beam([x + 0.05, y + 0.28, s * 0.05], [x - 0.09, y + 0.4, s * 0.08], 0.03, accent);
        b.box(x + 0.12, y + 0.27, s * 0.045, 0.035, 0.035, 0.03, LINEN);
        b.beam([x + 0.22, y + 0.22, s * 0.05], [x + 0.32, y + 0.14, s * 0.1], 0.014, RED);
      }
  }
}

export function ship(b: Builder, army: Army, warship: boolean, age: number, player: Player): void {
  const { primary, accent } = player;
  const junk = army.sail === "battened";
  const shape: HullShape = warship
    ? { length: 1.8, beam: 0.68, depth: 0.36, bow: 0.16, stern: junk ? 0.4 : 0.32, bluff: junk ? 4 : 2.4 }
    : { length: 1.62, beam: junk ? 0.5 : 0.4, depth: 0.24, bow: army.prow === "lotus" || army.prow === "raven" ? 0.26 : 0.1, stern: army.prow === "lotus" || army.prow === "raven" ? 0.3 : 0.2, bluff: junk ? 3.5 : 2 };
  const at = hull(b, shape, army.hull, primary, accent);
  const nose = shape.length / 2;
  figurehead(b, army, nose - 0.02, at(nose).y, player);
  // Olhos na proa, comuns à Grécia e à China
  if (army.prow === "eye" || army.prow === "dragon") {
    for (const s of [-1, 1]) {
      const x = nose * 0.7;
      b.box(x, 0.15, s * (at(x).half * 0.95 + 0.005), 0.12, 0.07, 0.03, LINEN);
      b.box(x + 0.01, 0.165, s * (at(x).half * 0.95 + 0.013), 0.045, 0.04, 0.03, DARK);
    }
  }

  if (!warship) {
    // Galera: esporão, ordens de remos e uma vela
    if (!junk && army.prow !== "lotus") for (const i of [0, 1, 2]) b.beam([nose - 0.12, 0.02 + i * 0.035, 0], [nose + 0.2 - i * 0.05, 0.02 + i * 0.035, 0], 0.045, tint(BRONZE, i % 2 ? 0.8 : 1.15));
    const [banks, count] = army.prow === "tanit" ? [3, 8] : army.prow === "eye" ? [3, 9] : army.prow === "ram" ? [2, 8] : army.prow === "lion" ? [2, 7] : [1, 7];
    for (let bank = 0; bank < banks; bank++) for (let i = 0; i < count; i++) for (const s of [-1, 1]) {
      const x = -0.42 + (i * 0.86) / count + bank * 0.03;
      const y = 0.19 - bank * 0.05;
      const reach = at(x).half + 0.24 - bank * 0.045;
      b.beam([x + 0.03, y, s * at(x).half * 0.92], [x - 0.05, -0.02, s * reach], 0.017, tint(WOOD, 1.9));
      b.box(x - 0.058, -0.035, s * (reach + 0.02), 0.024, 0.03, 0.07, accent);
    }
    // Escudos na amurada
    if (army.prow !== "lotus" && !junk) {
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
        const x = -0.4 + i * 0.115;
        b.at(x, at(x).y + 0.035, s * (at(x).half + 0.012), s > 0 ? 0 : Math.PI, () => {
          b.plate(polygon(0.05, 8), 0, 0, 0.01, 0.02, i % 2 ? primary : accent);
          b.plate(polygon(0.018, 6), 0, 0, 0.018, 0.02, GOLD);
        });
      }
    }
    const tall = age >= 2 ? 1.12 : 0.98;
    mast(b, 0.06, 0.18, tall);
    if (army.prow === "lotus") sail(b, "square", 0.06, 0.5, 0.92, 0.52, army, player);
    else if (army.sail === "lateen" && age >= 2) sail(b, "lateen", 0.06, 0.42, 0.9, 0.7, army, player);
    else sail(b, junk ? "battened" : "square", 0.06, 0.44, junk ? 0.6 : 0.78, tall * 0.62, army, player);
    b.slab([[0, 0], [0, 0.09], [-0.22, 0.045]], 0.06, 0.18 + tall - 0.02, 0.008, 0.016, primary);
    // Abrigo de popa
    const cabin = -nose * 0.66;
    const deck = at(cabin).y;
    if (junk || army.prow === "lotus") {
      b.box(cabin + 0.04, deck - 0.03, 0, 0.28, 0.17, 0.25, tint(WOOD, 1.7));
      b.box(cabin + 0.04, deck + 0.02, 0, 0.285, 0.07, 0.255, primary);
      if (junk) b.curvedRoof(cabin + 0.04, deck + 0.14, 0, 0.38, 0.34, 0.1, 0.08, tint(LEATHER, 1.5), accent, 0.04);
      else b.box(cabin + 0.04, deck + 0.14, 0, 0.34, 0.035, 0.31, accent);
    } else {
      for (let i = 0; i < 4; i++) b.beam([cabin - 0.13 + i * 0.09, deck, -0.12], [cabin - 0.13 + i * 0.09, deck + 0.15, 0], 0.075, i % 2 ? primary : LINEN);
      for (let i = 0; i < 4; i++) b.beam([cabin - 0.13 + i * 0.09, deck, 0.12], [cabin - 0.13 + i * 0.09, deck + 0.15, 0], 0.075, i % 2 ? primary : LINEN);
      // Aplustre: leque curvo na popa
      for (const [k, z] of [-0.05, 0, 0.05].entries()) {
        b.beam([-nose + 0.05, at(-nose).y, z], [-nose - 0.03, at(-nose).y + 0.2, z], 0.032, accent);
        b.beam([-nose - 0.03, at(-nose).y + 0.19, z], [-nose + 0.12, at(-nose).y + 0.32 + k * 0.015, z * 1.5], 0.028, GOLD);
      }
    }
    for (const s of [-1, 1]) b.beam([-nose * 0.84, 0.36, s * 0.13], [-nose * 1.02, -0.04, s * 0.2], 0.03, tint(WOOD, 1.7));
    return;
  }

  // Navio de guerra: castelos, portinholas e dois ou três mastros
  const aft = -nose * 0.68;
  const deck = at(aft).y;
  b.box(aft - 0.02, deck - 0.12, 0, 0.44, 0.24, 0.46, tint(army.hull, 1.5));
  b.box(aft - 0.02, deck - 0.02, 0, 0.446, 0.05, 0.466, primary);
  b.box(aft - 0.02, deck + 0.12, 0, 0.48, 0.03, 0.5, accent);
  for (const s of [-1, 1]) for (const x of [-0.13, 0, 0.13]) b.box(aft - 0.02 + x, deck + 0.035, s * 0.232, 0.06, 0.06, 0.012, GOLD);
  b.box(aft - 0.245, deck - 0.0, 0, 0.012, 0.09, 0.3, GOLD);
  if (junk) {
    b.curvedRoof(aft - 0.04, deck + 0.22, 0, 0.46, 0.5, 0.14, 0.06, [0.03, 0.18, 0.1], GOLD, 0.06);
    for (const x of [-0.18, 0.12]) for (const s of [-1, 1]) b.box(aft - 0.03 + x, deck + 0.13, s * 0.16, 0.03, 0.11, 0.03, RED);
  } else {
    b.spread(5, 0.42, (x) => { for (const s of [-1, 1]) b.box(aft - 0.02 + x, deck + 0.15, s * 0.235, 0.022, 0.08, 0.022, accent); });
    for (const s of [-1, 1]) b.box(aft - 0.02, deck + 0.23, s * 0.235, 0.46, 0.022, 0.028, tint(WOOD, 1.6));
    b.lathe(aft - 0.26, deck + 0.16, 0, [[0.03, 0], [0.05, 0.05], [0.04, 0.11], [0, 0.14]], GOLD, 7);
  }
  const fore = nose * 0.6;
  b.box(fore, at(fore).y - 0.05, 0, 0.24, 0.12, 0.36, tint(army.hull, 1.5));
  b.box(fore, at(fore).y + 0.07, 0, 0.27, 0.025, 0.39, accent);
  if (!junk) b.beam([nose - 0.1, at(nose).y + 0.02, 0], [nose + 0.36, at(nose).y + 0.22, 0], 0.045, tint(WOOD, 1.4));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const x = -0.34 + i * 0.17;
    const z = at(x).half * 0.92;
    b.box(x, 0.14, s * z, 0.09, 0.09, 0.03, DARK);
    b.box(x, 0.235, s * (z + 0.03), 0.095, 0.014, 0.07, RED);
    b.beam([x, 0.18, s * (z - 0.02)], [x, 0.19, s * (z + 0.11)], 0.045, age >= 3 ? IRON : BRONZE);
  }
  const masts: [number, number, number][] = junk ? [[0.46, 0.92, 0.46], [0.02, 1.3, 0.64], [-0.4, 0.95, 0.44]] : army.sail === "lateen" ? [[0.36, 1.05, 0.86], [-0.22, 1.22, 0.92]] : [[0.4, 1.02, 0.7], [-0.08, 1.3, 0.9]];
  for (const [i, [x, h, w]] of masts.entries()) {
    mast(b, x, 0.32, h);
    if (army.sail === "square") {
      sail(b, "square", x, 0.5, w, h * 0.42, army, player);
      sail(b, "square", x, 0.54 + h * 0.42, w * 0.7, h * 0.24, army, player);
    } else sail(b, army.sail, x, 0.52, w, h * 0.72, army, player);
    b.slab([[0, 0], [0, 0.1], [-0.26, 0.05]], x, 0.31 + h, 0.008, 0.016, i % 2 ? accent : primary);
  }
}

export function aircraft(b: Builder, army: Army, age: number, player: Player): void {
  const { primary, accent } = player;
  const canvas: Rgb = [0.74, 0.65, 0.46];
  if (age >= 3) {
    // Biplano: fuselagem entelada, motor radial e o emblema nas asas
    b.loftX([[-0.72, 0.27, 0.035, 0.03], [-0.4, 0.25, 0.085, 0.075], [0.1, 0.22, 0.13, 0.12], [0.42, 0.21, 0.13, 0.13], [0.5, 0.21, 0.11, 0.11]], (row, k) => (row === 1 ? accent : tint(primary, k % 2 ? 0.88 : 1.1)), 10);
    b.loftX([[0.49, 0.21, 0.125, 0.125], [0.6, 0.21, 0.12, 0.12]], (_, k) => tint(IRON, k % 2 ? 0.6 : 1.3), 12);
    b.loftX([[0.6, 0.21, 0.045, 0.045], [0.69, 0.21, 0.015, 0.015]], GOLD, 8);
    b.beam([0.64, -0.06, -0.05], [0.64, 0.48, 0.05], 0.045, tint(WOOD, 1.6));
    const wing = (x: number, y: number, span: number, chord: number) => {
      for (let i = 0; i < 9; i++) {
        const z = ((i - 4) / 9) * span;
        b.box(x - (Math.abs(i - 4) === 4 ? 0.02 : 0), y, z, chord - (Math.abs(i - 4) === 4 ? 0.06 : 0), 0.032, span / 9 + 0.002, i === 0 || i === 8 ? primary : i === 1 || i === 7 ? accent : tint(canvas, i % 2 ? 0.92 : 1.05));
      }
    };
    wing(0.12, 0.1, 1.5, 0.34);
    wing(0.2, 0.5, 1.68, 0.36);
    for (const z of [-0.6, -0.32, 0.32, 0.6]) for (const x of [0.06, 0.28]) b.beam([x - 0.04, 0.12, z], [x, 0.5, z], 0.024, WOOD);
    for (const s of [-1, 1]) {
      b.beam([0.1, 0.12, s * 0.32], [0.14, 0.5, s * 0.6], 0.008, DARK);
      b.beam([0.1, 0.5, s * 0.32], [0.14, 0.12, s * 0.6], 0.008, DARK);
      b.beam([0.14, 0.33, s * 0.08], [0.18, 0.5, s * 0.16], 0.022, WOOD);
      // Escarapela na asa superior
      b.cylinder(0.2, 0.532, s * 0.52, 0.13, 0.006, LINEN, 14);
      b.cylinder(0.2, 0.538, s * 0.52, 0.095, 0.006, primary, 14);
      b.cylinder(0.2, 0.544, s * 0.52, 0.045, 0.006, accent, 10);
      // Trem de pouso
      b.beam([0.2, 0.12, s * 0.08], [0.28, -0.06, s * 0.2], 0.026, WOOD);
      wheel(b, 0.28, -0.08, s * 0.22, 0.085, HAIR);
    }
    b.box(-0.64, 0.27, 0, 0.2, 0.024, 0.54, accent);
    b.slab([[0.1, 0], [0.02, 0.2], [-0.12, 0.24], [-0.15, 0]], -0.63, 0.28, 0.012, 0.024, primary);
    b.at(-0.66, 0.38, 0.016, -QUARTER, () => emblem(b, army.prow, 0, 0, 0, 0.1, accent));
    // Piloto
    b.box(-0.04, 0.3, 0, 0.16, 0.05, 0.15, LEATHER);
    b.loftY([[0.32, 0.07, 0.085], [0.42, 0.06, 0.075]], LEATHER, 8);
    b.loftY([[0.41, 0.05, 0.05], [0.48, 0.065, 0.062], [0.54, 0.02, 0.02]], tint(LEATHER, 1.6), 8);
    b.beam([-0.05, 0.42, 0], [-0.3, 0.45, 0.05], 0.045, accent);
    figureNose(b, army, 0.42, 0.33, player);
    return;
  }

  // Dirigível: envelope em gomos, gôndola e motivo de cada povo
  const lift = 0.74;
  const paper = army.prow === "dragon";
  const base = paper ? RED : canvas;
  b.loftX([[-0.94, lift, 0.03, 0.03], [-0.8, lift, 0.16, 0.16], [-0.5, lift, 0.28, 0.28], [-0.17, lift, 0.325, 0.325], [0.17, lift, 0.325, 0.325], [0.5, lift, 0.29, 0.29], [0.8, lift, 0.18, 0.18], [0.95, lift, 0.04, 0.04]],
    (row, k) => (row === 3 ? primary : row === 1 || row === 5 ? tint(primary, k % 2 ? 0.85 : 1.1) : tint(base, k % 2 ? 0.86 : 1.1)), 14);
  for (const x of [-0.17, 0.17]) b.loftX([[x - 0.018, lift, 0.334, 0.334], [x + 0.018, lift, 0.334, 0.334]], accent, 14);
  for (const s of [-1, 1]) b.at(0, lift + 0.06, s * 0.325, s > 0 ? -QUARTER : QUARTER, () => emblem(b, army.prow, 0.01, 0, 0, 0.2, accent));
  // Lemes
  for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    b.beam([-0.76, lift + dy * 0.12, dz * 0.12], [-0.92, lift + dy * 0.36, dz * 0.36], 0.05, accent);
    b.beam([-0.6, lift + dy * 0.17, dz * 0.17], [-0.9, lift + dy * 0.33, dz * 0.33], 0.05, primary);
  }
  if (paper) {
    figurehead(b, army, 0.88, lift - 0.1, player);
    for (let i = 0; i < 7; i++) b.beam([-0.7 + i * 0.21, lift + 0.2 + 0.12 * Math.sin((i / 6) * Math.PI), 0], [-0.78 + i * 0.21, lift + 0.32 + 0.12 * Math.sin((i / 6) * Math.PI), 0], 0.045, GOLD);
  } else {
    b.loftX([[0.9, lift, 0.07, 0.07], [1.02, lift, 0.015, 0.015]], GOLD, 8);
    figureNose(b, army, 0.62, lift + 0.22, player);
  }
  // Gôndola em forma de barco, com hélice e bombas
  const gondola: [number, number, number, number][] = [[-0.36, 0.17, 0.05, 0.05], [-0.28, 0.14, 0.1, 0.12], [0.2, 0.14, 0.1, 0.13], [0.36, 0.18, 0.05, 0.05]];
  b.loftX(gondola, (_, k) => tint(army.hull, k % 2 ? 1.2 : 1.7), 9);
  b.box(-0.02, 0.2, 0, 0.56, 0.035, 0.28, primary);
  b.box(-0.02, 0.235, 0, 0.58, 0.02, 0.3, accent);
  for (const x of [-0.24, -0.02, 0.2]) for (const s of [-1, 1]) b.beam([x, 0.24, s * 0.13], [x * 1.4, lift - 0.24, s * 0.2], 0.014, DARK);
  for (const x of [-0.16, 0.04]) b.box(x, 0.25, 0, 0.09, 0.1, 0.11, x > 0 ? primary : accent);
  for (const x of [-0.16, 0.04]) b.addFacetedCrown(v3(x, 0.39, 0), 0.05, 0.05, 0, [0.5, 0.28, 0.16]);
  b.beam([-0.36, 0.17, 0], [-0.46, 0.17, 0], 0.036, IRON);
  b.beam([-0.45, 0.0, -0.05], [-0.45, 0.34, 0.05], 0.04, tint(WOOD, 1.8));
  for (const x of [-0.12, 0.04, 0.18]) b.addFacetedCrown(v3(x, 0.02, 0), 0.05, 0.06, 0, IRON);
}

/** Símbolo dourado montado no nariz da aeronave. */
function figureNose(b: Builder, army: Army, x: number, y: number, { primary, accent }: Player): void {
  if (hasCrest(army.prow)) {
    const { prow } = CRESTS[army.prow];
    b.at(x, y, 0, 0, () => prow(b, GOLD, { primary, accent }), 0.6);
  } else if (army.prow === "ram") {
    b.box(x, y, 0, 0.06, 0.12, 0.06, GOLD);
    for (const s of [-1, 1]) b.beam([x, y + 0.07, 0], [x - 0.05, y + 0.16, s * 0.18], 0.04, GOLD);
  } else if (army.prow === "lotus") {
    b.lathe(x, y, 0, [[0.03, 0], [0.09, 0.12]], primary, 8, 1.7);
    b.cylinder(x, y + 0.11, 0, 0.05, 0.05, GOLD, 8);
  } else if (army.prow === "lion") {
    b.addFacetedCrown(v3(x, y + 0.05, 0), 0.09, 0.08, 0, tint(BRONZE, 0.8));
    b.box(x + 0.07, y + 0.01, 0, 0.09, 0.08, 0.07, GOLD);
  } else {
    b.beam([x, y, 0], [x + 0.02, y + 0.14, 0], 0.045, GOLD);
    b.beam([x + 0.02, y + 0.13, 0], [x - 0.08, y + 0.18, 0], 0.036, primary);
  }
}

