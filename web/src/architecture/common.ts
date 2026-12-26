// Construções de trabalho: a planta é a mesma para todos, montada com as peças de cada civilização.

import { tint, v2, v3, type Rgb } from "../lowpoly";
import { QUARTER } from "./builder";
import {
  amphora, banner, barrel, beast, bush, cannon, cart, crate, DARK, GOLD, IRON, LEAF, log, roundTree, sack, SOIL,
  stall, STRAW, WATER, wheel, WOOD, type Ctx, type Style,
} from "./kit";

type Plan = (c: Ctx, s: Style) => void;
const ROCK: Rgb = [0.2, 0.18, 0.165];

function fence({ b }: Ctx, x: number, z: number, length: number, yaw: number): void {
  b.at(x, 0, z, yaw, () => {
    b.spread(Math.max(2, Math.round(length / 0.22)), length, (px) => b.box(px, 0, 0, 0.035, 0.26, 0.035, WOOD));
    for (const y of [0.1, 0.2]) b.box(0, y, 0, length, 0.025, 0.02, tint(WOOD, 1.4));
  });
}

/** Plantação. Os pontos de trabalho da simulação ficam entre as fileiras, então nada alto entra no campo. */
const farm: Plan = (c, s) => {
  const { b, m } = c;
  b.box(0, -0.04, 0, 1.86, 0.08, 1.86, SOIL);
  const wet = s.crop === "rice";
  const row = (x: number, z: number, length: number, i: number) => {
    b.box(x, 0.03, z, length, 0.035, 0.15, tint(SOIL, 1.7));
    b.spread(Math.round(length / 0.055), length - 0.06, (px, k) => {
      const height = 0.15 + 0.05 * ((k * 7 + i * 3) % 4) / 3;
      const shift = 0.045 * (((k * 5 + i) % 3) - 1);
      if (s.crop === "vines" && i % 2) {
        if (k % 3) return;
        b.box(x + px, 0.05, z, 0.02, 0.22, 0.02, WOOD);
        bush(b, x + px, 0.13, z, 0.07, tint(LEAF, 1 + 0.3 * (k % 3)));
        b.box(x + px + 0.03, 0.12, z + 0.055, 0.035, 0.05, 0.03, [0.3, 0.05, 0.22]);
      } else {
        const maize = s.crop === "maize";
        const color = wet || maize ? ([0.16, 0.34, 0.04] as Rgb) : tint(STRAW, 0.8 + 0.15 * (k % 3));
        b.addCone(v3(x + px, 0.05, z + shift), 0.034, height * (maize ? 1.5 : 1), 4, k, color);
        // Espigas pesadas, mais claras que a palha
        if (!wet) b.addFacetedCrown(v3(x + px + 0.012, 0.05 + height * (maize ? 0.9 : 1), z + shift), 0.022, 0.04, k, tint(STRAW, 1.35));
      }
    });
  };
  if (wet) {
    // Arrozal: tabuleiros alagados separados por taipas.
    b.box(-0.24, 0.035, 0.26, 1.24, 0.012, 1.24, WATER);
    b.box(-0.24, 0.035, -0.64, 1.24, 0.012, 0.44, WATER);
    for (const z of [-0.88, -0.4, 0.24, 0.89]) b.box(-0.24, 0.03, z, 1.32, 0.05, 0.06, tint(SOIL, 1.6));
    for (const x of [-0.89, 0.41]) b.box(x, 0.03, 0, 0.06, 0.05, 1.8, tint(SOIL, 1.6));
  }
  [-0.72, -0.27, 0.13, 0.35, 0.68].forEach((z, i) => row(-0.25, z, 1.12, i));
  if (s.crop === "canal") {
    // Canal de irrigação com cegonha (shaduf)
    b.box(0.5, 0.03, 0.42, 0.2, 0.05, 0.92, m.trim);
    b.box(0.5, 0.07, 0.42, 0.13, 0.015, 0.92, WATER);
    b.box(0.74, 0, 0.36, 0.05, 0.4, 0.05, WOOD);
    b.beam([0.86, 0.24, 0.5], [0.46, 0.62, 0.06], 0.03, tint(WOOD, 1.4));
    b.box(0.86, 0.14, 0.5, 0.11, 0.12, 0.11, tint(SOIL, 1.7));
    b.beam([0.46, 0.62, 0.06], [0.48, 0.2, 0.1], 0.012, DARK);
    b.cylinder(0.48, 0.12, 0.1, 0.04, 0.08, WOOD, 6);
    s.tree(c, 0.8, 0.8, 0.62);
  } else {
    b.at(0.64, 0.03, 0.62, 0.3, () => {
      b.dome(0, 0, 0, 0.17, 0.27, STRAW, 9, 0.85);
      b.beam([0, 0.2, 0], [0, 0.36, 0], 0.03, WOOD);
    });
    s.tree(c, 0.8, 0.2, s.crop === "olives" ? 0.72 : 0.6);
    if (s.crop === "olives") roundTree(b, 0.52, 0.12, 0.6, [0.12, 0.18, 0.06]);
  }
  b.at(0.52, 0, -0.46, 0, () => s.house(c, 0.58, 0.6, 0.42));
  sack(b, 0.28, 0.04, -0.12, 0.05);
  sack(b, 0.4, 0.04, -0.06, 0.055);
  amphora(b, 0.78, 0.04, -0.04, 0.17);
  // Espantalho
  b.box(-0.8, 0, -0.5, 0.025, 0.46, 0.025, WOOD);
  b.box(-0.8, 0.29, -0.5, 0.26, 0.05, 0.05, c.primary);
  b.addCone(v3(-0.8, 0.44, -0.5), 0.08, 0.08, 6, 0, STRAW);
};

const lumberCamp: Plan = (c, s) => {
  const { b, m } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.27, 0.16, 0.075], 0.3);
  b.at(-0.36, 0, -0.42, 0, () => s.house(c, 0.84, 0.72, 0.52));
  b.at(0.5, 0, -0.42, 0, () => {
    s.shed(c, 0.66, 0.72, 0.5);
    // Tábuas empilhadas sob a cobertura
    for (let i = 0; i < 5; i++) for (const x of [-0.14, 0, 0.14]) b.box(x, 0.02 + i * 0.055, 0, 0.12, 0.04, 0.56, tint(WOOD, 1.7 + 0.15 * ((i + x * 7) % 2)));
  });
  // Pilha de toras
  [[0, 4], [1, 3], [2, 2]].forEach(([level, count]) => {
    for (let i = 0; i < count; i++) log(b, 0.42, level * 0.125, 0.3 + (i + level / 2) * 0.15, 0.78, 0.07);
  });
  for (const z of [0.2, 0.86]) b.box(0.64, 0, z, 0.04, 0.3, 0.04, WOOD);
  // Cavalete com serra
  b.at(-0.36, 0, 0.36, 0.25, () => {
    for (const x of [-0.16, 0.16]) {
      b.beam([x, 0, -0.09], [x, 0.26, 0.06], 0.03, WOOD);
      b.beam([x, 0, 0.09], [x, 0.26, -0.06], 0.03, WOOD);
    }
    log(b, 0, 0.18, 0, 0.56, 0.05);
    b.box(0.05, 0.24, 0, 0.012, 0.1, 0.4, tint(IRON, 1.6));
    for (const z of [-0.2, 0.2]) b.box(0.05, 0.26, z, 0.03, 0.13, 0.03, tint(WOOD, 1.4));
  });
  // Cepo com machado, lascas e tocos
  b.cylinder(-0.72, 0, 0.62, 0.09, 0.15, tint(WOOD, 1.3), 8);
  b.beam([-0.72, 0.15, 0.62], [-0.58, 0.38, 0.62], 0.022, tint(WOOD, 1.8));
  b.box(-0.71, 0.14, 0.62, 0.1, 0.075, 0.025, IRON);
  for (const [x, z] of [[-0.5, 0.72], [-0.6, 0.8], [-0.82, 0.8], [-0.42, 0.62]]) b.box(x, 0.012, z, 0.07, 0.02, 0.035, [0.68, 0.48, 0.25]);
  s.flag(c, -0.82, 0.24, 1.0);
  b.cylinder(0.02, 0, 0.8, 0.07, 0.08, tint(WOOD, 1.2), 7);
  b.box(0, 0, -0.86, 1.7, 0.05, 0.05, m.trim);
};

const mine: Plan = (c, s) => {
  const { b, m, age } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.27, 0.215, 0.16], 0.3);
  // Encosta rochosa com veios
  const rocks: [number, number, number, number, number][] = [
    [-0.46, 0.26, -0.46, 0.46, 0.4], [0.08, 0.42, -0.54, 0.44, 0.46], [0.54, 0.22, -0.52, 0.38, 0.34],
    [-0.72, 0.12, -0.1, 0.22, 0.2], [0.26, 0.66, -0.62, 0.3, 0.24], [-0.2, 0.6, -0.64, 0.32, 0.26],
    [-0.62, 0.4, -0.66, 0.28, 0.24], [0.66, 0.38, -0.68, 0.24, 0.2], [0.72, 0.12, -0.16, 0.18, 0.16],
  ];
  rocks.forEach(([x, y, z, r, h], i) => b.addFacetedCrown(v3(x, y, z), r, h, i * 1.3, tint(ROCK, 0.9 + 0.12 * (i % 3))));
  for (const [x, y, z] of [[-0.5, 0.62, -0.2], [0.42, 0.5, -0.18], [0.62, 0.36, -0.14], [-0.74, 0.3, 0.08]]) {
    b.addFacetedCrown(v3(x, y, z), 0.075, 0.07, x * 9, [0.5, 0.24, 0.12]);
  }
  // Blocos de minério onde os mineradores trabalham: ver `mineWorkSpot` na simulação
  for (const [x, z] of [[0.7, -0.4], [-0.58, 0.64], [-0.7, -0.15]]) {
    b.addFacetedCrown(v3(x, 0.14, z), 0.23, 0.24, x * 7, tint(ROCK, 1.1));
    b.addFacetedCrown(v3(x * 1.12, 0.09, z + 0.14), 0.13, 0.12, z * 9, tint(ROCK, 0.9));
    for (const [dx, y, dz] of [[0.1, 0.24, 0.1], [-0.08, 0.28, 0.08], [0.15, 0.15, -0.06]]) {
      b.addFacetedCrown(v3(x + dx, y, z + dz), 0.06, 0.055, dx * 30, [0.62, 0.3, 0.13]);
    }
  }
  // Boca da mina, com portal no estilo do povo
  b.at(-0.02, 0, 0.06, 0, () => {
    b.masonry(0, 0, -0.14, 0.72, 0.68, 0.3, m.stone, { course: 0.09, block: 0.16 });
    b.arch(0, 0, 0.01, 0.38, 0.54, DARK, m.trim, 0.05);
    for (const x of [-0.27, 0.27]) s.column(c, x, 0, 0.09, 0.62, 0.035);
    b.box(0, 0.62, 0.03, 0.78, 0.075, 0.24, m.trim);
    b.box(0, 0.64, 0.155, 0.2, 0.05, 0.02, c.primary);
    // Trilhos e vagonete
    for (const x of [-0.075, 0.075]) b.box(x, 0.02, 0.4, 0.02, 0.025, 0.84, IRON);
    for (let i = 0; i < 7; i++) b.box(0, 0.012, 0.06 + i * 0.12, 0.24, 0.02, 0.04, WOOD);
    b.at(0, 0.03, 0.52, 0, () => {
      b.masonry(0, 0.07, 0, 0.22, 0.14, 0.28, tint(WOOD, 1.3), { block: 0.3, course: 0.045 });
      for (const y of [0.07, 0.19]) b.box(0, y, 0, 0.235, 0.02, 0.295, IRON);
      for (const x of [-0.12, 0.12]) for (const z of [-0.09, 0.09]) b.at(x, 0, z, QUARTER, () => wheel(b, 0, 0.055, 0, 0.05, IRON));
      for (const [x, z] of [[-0.04, -0.07], [0.05, 0.02], [-0.03, 0.08]]) b.addFacetedCrown(v3(x, 0.24, z), 0.065, 0.055, z * 20, tint(IRON, 0.8));
    });
  });
  // Forno de redução e lingotes
  b.at(0.62, 0, 0.36, 0, () => {
    b.lathe(0, 0, 0, [[0.2, 0], [0.18, 0.22], [0.09, 0.46], [0.1, 0.52]], [0.46, 0.25, 0.15], 9, 0.85);
    b.cylinder(0, 0.5, 0, 0.07, 0.03, [1, 0.35, 0.05], 8);
    b.at(0, 0, 0.17, 0, () => b.arch(0, 0, 0.01, 0.11, 0.15, [1, 0.38, 0.05], m.stone, 0.03));
  });
  for (let i = 0; i < 6; i++) b.box(0.56 + (i % 3) * 0.1, 0.012 + Math.floor(i / 3) * 0.05, 0.74, 0.08, 0.045, 0.17, tint(IRON, 1.5));
  // Pilha de minério, sarilho e picareta
  for (const [x, y, z, r] of [[-0.6, 0.08, 0.5, 0.14], [-0.44, 0.06, 0.62, 0.11], [-0.7, 0.06, 0.68, 0.1], [-0.57, 0.18, 0.55, 0.09]]) b.addFacetedCrown(v3(x, y, z), r, r * 0.8, x * 13, [0.44, 0.25, 0.16]);
  b.beam([-0.36, 0, 0.42], [-0.44, 0.4, 0.42], 0.024, tint(WOOD, 1.7));
  b.beam([-0.54, 0.35, 0.42], [-0.33, 0.41, 0.42], 0.032, IRON);
  s.flag(c, -0.84, -0.84, 1.3);
  if (age >= 3) {
    // Chaminé da máquina a vapor
    b.masonry(0.66, 0, -0.12, 0.26, 0.4, 0.26, [0.5, 0.2, 0.12], { course: 0.05, block: 0.1 });
    b.cylinder(0.66, 0.4, -0.12, 0.075, 0.6, [0.42, 0.17, 0.1], 8, 0.055);
    b.cylinder(0.66, 0.98, -0.12, 0.08, 0.05, IRON, 8);
  }
};

/** Mercado. O miolo do pátio fica livre: é onde os mercadores andam. */
const market: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  b.box(0, -0.04, 0, 1.88, 0.06, 1.88, m.stone);
  b.paving(0, 0.024, 0, 1.84, 1.84, tint(m.stone, 1.12), 0.23);
  b.at(-0.36, 0.02, -0.68, 0, () => s.house(c, 0.92, 0.38, 0.5));
  b.at(0.5, 0.02, -0.68, 0, () => stall(b, 0.62, 0.36, primary, [0.88, 0.82, 0.68], [[0.72, 0.1, 0.05], [0.85, 0.5, 0.06], [0.3, 0.5, 0.1]]));
  b.at(-0.7, 0.02, 0.0, QUARTER, () => stall(b, 0.5, 0.32, accent, primary, [[0.4, 0.08, 0.3], [0.8, 0.62, 0.12]]));
  b.at(-0.66, 0.02, 0.62, QUARTER, () => stall(b, 0.44, 0.36, [0.88, 0.82, 0.68], primary, [GOLD, [0.2, 0.36, 0.5]]));
  // Bancada baixa de tecidos na frente, para não esconder o pátio
  b.at(0.72, 0.02, 0.1, 0, () => {
    b.box(0, 0, 0, 0.3, 0.14, 0.42, tint(WOOD, 1.3));
    [primary, accent, [0.1, 0.36, 0.42] as Rgb, [0.72, 0.4, 0.08] as Rgb].forEach((color, i) => b.beam([-0.12, 0.17, -0.15 + i * 0.1], [0.12, 0.17, -0.15 + i * 0.1], 0.07, color));
  });
  // Ânforas, sacas, caixas e balança
  for (const [x, z, h] of [[0.5, 0.74, 0.24], [0.6, 0.66, 0.26], [0.63, 0.8, 0.22], [0.44, 0.82, 0.2]]) amphora(b, x, 0.02, z, h);
  sack(b, 0.8, 0.02, 0.48, 0.07);
  sack(b, 0.78, 0.02, 0.62, 0.06, [0.5, 0.26, 0.1]);
  crate(b, -0.32, 0.02, 0.78, 0.17);
  crate(b, -0.12, 0.02, 0.8, 0.14, -0.3);
  crate(b, -0.3, 0.165, 0.78, 0.12, 0.6);
  b.at(0.16, 0.02, 0.78, 0, () => {
    b.box(0, 0, 0, 0.22, 0.13, 0.14, tint(WOOD, 1.4));
    b.box(0, 0.13, 0, 0.02, 0.17, 0.02, GOLD);
    b.beam([-0.09, 0.3, 0], [0.09, 0.27, 0], 0.016, GOLD);
    for (const [x, y] of [[-0.09, 0.2], [0.09, 0.17]]) b.lathe(x, y, 0, [[0.02, 0], [0.045, 0.025]], GOLD, 7);
  });
  s.flag(c, 0.84, -0.4, 1.15);
  if (age >= 1) s.tree(c, 0.84, 0.84, 0.42);
  if (age >= 2) barrel(b, 0.3, 0.02, 0.84, 0.17);
};

/** Roda d'água em pé, com pás, girando sobre uma calha. O eixo é Z. */
function waterWheel(b: Ctx["b"], x: number, z: number, r: number): void {
  b.box(x, 0, z, r * 2.7, 0.07, 0.3, [0.3, 0.28, 0.25]);
  b.box(x, 0.06, z, r * 2.6, 0.02, 0.2, WATER);
  for (const side of [-0.07, 0.07]) wheel(b, x, r + 0.05, z + side, r, tint(WOOD, 1.25));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const at = (k: number): [number, number, number] => [x + Math.cos(a) * r * k, r + 0.05 + Math.sin(a) * r * k, z];
    b.beam(at(0.86), at(1.12), 0.085, tint(WOOD, i % 2 ? 1.6 : 1.35));
  }
}

/** Mó dupla de pedra, movida por uma trave. */
function millstone(b: Ctx["b"], x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0, 0, 0.27, 0.12, [0.42, 0.39, 0.35], 12);
    b.cylinder(0, 0.12, 0, 0.24, 0.015, STRAW, 12);
    b.lathe(0, 0.13, 0, [[0.19, 0], [0.09, 0.15], [0.19, 0.31]], [0.3, 0.28, 0.27], 10, 0.88);
    b.beam([-0.42, 0.28, 0.06], [0.42, 0.28, -0.06], 0.04, tint(WOOD, 1.5));
  }, scale);
}

const mill: Plan = (c, s) => {
  const { b, m, age, primary } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.36, 0.27, 0.14], 0.3);
  b.at(-0.4, 0, -0.42, 0, () => s.house(c, 0.86, 0.74, 0.58));
  if (age >= 2 && s.crop !== "rice" && s.crop !== "maize") {
    // Moinho de vento, com as velas voltadas para a frente
    b.at(0.46, 0, -0.32, 0, () => {
      b.cylinder(0, 0, 0, 0.35, 0.14, m.stone, 12, 0.33);
      b.lathe(0, 0.14, 0, [[0.31, 0], [0.24, 0.52], [0.21, 0.86]], m.wall, 12, 0.94);
      b.cylinder(0, 0.98, 0, 0.25, 0.05, m.trim, 12);
      b.lathe(0, 1.03, 0, [[0.25, 0], [0.16, 0.16], [0, 0.28]], m.roof, 12, 0.88);
      b.opening(0, 0.02, 0.31, 0.15, 0.3, DARK, m.trim);
      const [y, z] = [0.92, 0.36];
      b.beam([0, y, 0.1], [0, y, z + 0.05], 0.06, WOOD);
      for (let i = 0; i < 4; i++) {
        const a = 0.42 + (i * Math.PI) / 2;
        const [cos, sin] = [Math.cos(a), Math.sin(a)];
        const p = (reach: number, side: number): [number, number, number] =>
          [cos * reach - sin * side, y + sin * reach + cos * side, z];
        b.beam(p(0, 0), p(0.62, 0), 0.032, tint(WOOD, 1.4));
        for (const reach of [0.16, 0.3, 0.44, 0.58]) b.beam(p(reach, 0), p(reach, 0.15), 0.016, tint(WOOD, 1.6));
        const cloth = i % 2 ? primary : [0.85, 0.78, 0.6] as Rgb;
        for (let k = 0; k < 3; k++) b.beam(p(0.16, 0.035 + k * 0.045), p(0.58, 0.035 + k * 0.045), 0.042, cloth);
      }
    });
    millstone(b, 0.34, 0.5, 0.8);
  } else if (age >= 1) {
    b.at(0.46, 0, -0.44, 0, () => s.shed(c, 0.62, 0.6, 0.56));
    millstone(b, 0.46, -0.44, 0.85);
    waterWheel(b, 0.42, 0.18, 0.34);
  } else {
    // Mó de tração animal
    millstone(b, 0.42, 0.04, 1.25);
    beast(b, 0.42, 0, 0.5, 0.62, [0.42, 0.34, 0.27], { yaw: 1.5 });
    b.at(0.48, 0, -0.58, 0, () => s.shed(c, 0.62, 0.44, 0.46));
  }
  // Sacas de farinha, trigo e cestos
  for (const [x, z, r] of [[-0.62, 0.32, 0.08], [-0.46, 0.36, 0.075], [-0.56, 0.48, 0.085], [-0.38, 0.52, 0.07]]) sack(b, x, 0.012, z, r, [0.82, 0.74, 0.56]);
  sack(b, -0.52, 0.13, 0.4, 0.07, [0.86, 0.79, 0.62]);
  for (const [x, z] of [[-0.76, 0.66], [-0.6, 0.72], [-0.44, 0.76]]) {
    b.cylinder(x, 0.012, z, 0.045, 0.22, STRAW, 7, 0.075);
    b.cylinder(x, 0.1, z, 0.062, 0.025, tint(WOOD, 1.2), 7);
  }
  s.flag(c, -0.85, 0.85, 1.05);
};

const sawmill: Plan = (c, s) => {
  const { b, m, age, primary } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.42, 0.29, 0.14], 0.3);
  b.at(-0.5, 0, -0.5, 0, () => s.house(c, 0.7, 0.62, 0.52));
  // Galpão de corte, com a tora sobre o carro e a serra
  b.at(0.36, 0, -0.46, 0, () => s.shed(c, 0.96, 0.62, 0.66));
  b.at(0.36, 0, -0.06, 0, () => {
    for (const z of [-0.1, 0.1]) b.box(0, 0.1, z, 1.0, 0.035, 0.035, tint(WOOD, 1.2));
    for (const x of [-0.42, 0, 0.42]) b.box(x, 0, 0, 0.05, 0.1, 0.28, WOOD);
    log(b, -0.06, 0.135, 0, 0.84, 0.095);
    if (age >= 3) {
      // Serra circular
      b.at(0.12, 0.27, 0.12, 0, () => {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          b.beam([0, 0, 0], [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0], 0.075, tint(IRON, i % 2 ? 2.2 : 1.9));
        }
        b.beam([0, 0, -0.03], [0, 0, 0.05], 0.06, primary);
      });
    } else {
      // Serra de quadro
      for (const z of [-0.17, 0.17]) b.box(0.12, 0, z, 0.05, 0.56, 0.05, tint(WOOD, 1.1));
      b.box(0.12, 0.52, 0, 0.06, 0.05, 0.4, primary);
      b.box(0.12, 0.08, 0, 0.014, 0.45, 0.13, tint(IRON, age ? 2 : 1.5));
    }
  });
  if (age >= 2) waterWheel(b, 0.5, 0.36, 0.27);
  else [0, 1].forEach((level) => {
    for (let i = 0; i < 3 - level; i++) log(b, 0.44, 0.012 + level * 0.14, 0.32 + (i + level / 2) * 0.17, 0.72, 0.08);
  });
  // Tábuas gradeadas para secar
  for (const [x, z, n] of [[-0.58, 0.18, 7], [-0.24, 0.42, 5], [-0.62, 0.62, 4]]) {
    for (let i = 0; i < n; i++) {
      for (const dx of [-0.075, 0.075]) b.box(x + dx, 0.03 + i * 0.05, z, 0.13, 0.03, 0.34, tint(WOOD, 1.8 + 0.2 * ((i + (dx > 0 ? 1 : 0)) % 2)));
      for (const dz of [-0.12, 0.12]) b.box(x, 0.012 + i * 0.05, z + dz, 0.29, 0.02, 0.025, WOOD);
    }
  }
  // Serragem e toras à espera
  b.lathe(0.12, 0.012, 0.16, [[0.15, 0], [0.07, 0.07], [0, 0.1]], [0.76, 0.56, 0.28], 8);
  log(b, 0.3, 0.012, 0.82, 0.8, 0.07);
  b.box(-0.5, 0.012, -0.16, 0.5, 0.03, 0.05, m.trim);
  s.flag(c, -0.84, 0.84, 1.05);
};

const foundry: Plan = (c, s) => {
  const { b, m, age, primary } = c;
  const [FIRE, BRICKS]: Rgb[] = [[1, 0.38, 0.05], [0.44, 0.2, 0.12]];
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.25, 0.22, 0.2], 0.3);
  b.at(-0.46, 0, -0.46, 0, () => s.house(c, 0.76, 0.68, 0.54));
  // Alto-forno: cresce e ganha chaminés com as eras
  const h = 0.72 + age * 0.13;
  b.at(0.42, 0, -0.4, 0, () => {
    b.masonry(0, 0, 0, 0.7, 0.2, 0.66, m.stone, { course: 0.07, block: 0.15 });
    b.masonry(0, 0.2, 0, 0.54, h - 0.2, 0.5, BRICKS, { course: 0.05, block: 0.11, inset: 0.09, vary: 0.3 });
    b.box(0, h, 0, 0.42, 0.05, 0.38, m.trim);
    b.box(0, h + 0.05, 0, 0.26, 0.02, 0.22, FIRE);
    b.box(0, h * 0.55, 0, 0.56, 0.04, 0.52, IRON);
    b.arch(0, 0.02, 0.33, 0.26, 0.3, FIRE, m.trim, 0.045);
    b.at(0.35, 0, 0, QUARTER, () => b.arch(0, 0.03, 0.005, 0.17, 0.2, [0.9, 0.3, 0.04], m.trim, 0.035));
    if (age >= 1) b.cylinder(-0.3, 0, -0.26, 0.075, h + 0.36, tint(BRICKS, 0.9), 8, 0.055);
    if (age >= 1) b.cylinder(-0.3, h + 0.34, -0.26, 0.07, 0.05, IRON, 8);
    if (age >= 3) {
      b.cylinder(0.28, 0, -0.28, 0.085, h + 0.5, tint(BRICKS, 1.1), 8, 0.06);
      b.cylinder(0.28, h + 0.48, -0.28, 0.075, 0.05, IRON, 8);
    }
  });
  // Canal de metal líquido até as formas
  b.box(0.42, 0.012, 0.14, 0.13, 0.03, 0.42, [0.16, 0.13, 0.12]);
  b.box(0.42, 0.035, 0.14, 0.06, 0.015, 0.42, FIRE);
  for (let i = 0; i < 4; i++) {
    b.box(0.17 + i * 0.165, 0.012, 0.45, 0.13, 0.045, 0.24, [0.17, 0.14, 0.13]);
    b.box(0.17 + i * 0.165, 0.05, 0.45, 0.075, 0.014, 0.18, i === 1 || i === 2 ? FIRE : tint(IRON, 1.3));
  }
  // Foles
  b.at(-0.02, 0, -0.12, 0, () => {
    b.beam([-0.26, 0.15, 0], [0.04, 0.12, -0.08], 0.17, [0.36, 0.17, 0.08]);
    b.beam([-0.28, 0.25, 0], [0.04, 0.17, -0.08], 0.05, tint(WOOD, 1.5));
    b.beam([0.04, 0.12, -0.08], [0.16, 0.12, -0.12], 0.05, IRON);
  });
  // Bigorna, carvão e lingotes
  b.cylinder(-0.44, 0, 0.3, 0.1, 0.15, tint(WOOD, 1.2), 8);
  b.box(-0.44, 0.15, 0.3, 0.24, 0.075, 0.1, tint(IRON, 0.9));
  b.beam([-0.3, 0.2, 0.3], [-0.24, 0.215, 0.3], 0.05, tint(IRON, 0.9));
  b.beam([-0.42, 0.245, 0.24], [-0.42, 0.26, 0.42], 0.02, tint(WOOD, 1.8));
  for (const [x, z, r] of [[-0.74, 0.12, 0.12], [-0.64, 0.22, 0.09], [-0.8, 0.26, 0.09]]) b.addFacetedCrown(v3(x, 0.06, z), r, r * 0.8, x * 11, [0.07, 0.065, 0.07]);
  for (let level = 0; level < 3; level++) for (let i = 0; i < 4 - level; i++) {
    b.box(-0.62 + (i + level / 2) * 0.115, 0.012 + level * 0.05, 0.72, 0.095, 0.045, 0.2, tint(IRON, 1.6 + 0.25 * ((i + level) % 2)));
  }
  b.box(-0.1, 0.012, 0.76, 0.2, 0.12, 0.16, primary);
  crate(b, 0.14, 0.012, 0.8, 0.14);
  s.flag(c, -0.85, 0.85, 1.05);
};

/**
 * Universidade: o prédio de cada povo ocupa o fundo e, na frente, fica a sala de aula ao ar livre.
 * Os lugares são os de `libraryWorkSpot` na simulação; eles ficam livres para quem trabalha ali.
 */
export const university: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  b.box(0, -0.04, 0, 2.82, 0.06, 2.82, m.stone);
  b.paving(0, 0.022, 0, 2.78, 2.78, tint(m.stone, 1.12), 0.23);
  // Na escala do templo e da biblioteca; ampliada, só na Academia
  b.at(0, 0.02, -0.42, 0, () => s.library(c), [1.12, 1, 1]);
  for (const side of [-1, 1]) s.tree(c, side * 1.2, -1.08, 0.7);
  // Tapete da aula e estrado de quem leciona
  b.box(0.25, 0.024, 0.95, 1.9, 0.012, 0.76, primary);
  b.box(0.25, 0.028, 0.95, 1.78, 0.012, 0.64, tint(accent, 0.85));
  b.cylinder(-0.9, 0.02, 0.98, 0.33, 0.025, m.trim, 14);
  // Bancos voltados para o estrado
  for (const [x, z] of [[0.35, 0.74], [0.96, 1.0]]) {
    b.at(x, 0.02, z, Math.atan2(0.98 - z, x + 0.9), () => {
      for (const side of [-0.15, 0.15]) b.box(0, 0, side, 0.16, 0.22, 0.05, m.stone);
      b.box(0, 0.22, 0, 0.24, 0.045, 0.42, tint(WOOD, 1.6));
    });
  }
  // Quadro com o desenho da lição, atrás do estrado
  b.at(-1.22, 0.02, 0.62, 0.5, () => {
    for (const x of [-0.13, 0.13]) b.box(x, 0, -0.02, 0.03, 0.66, 0.03, WOOD);
    b.box(0, 0.3, 0, 0.34, 0.36, 0.025, [0.82, 0.76, 0.6]);
    b.box(0, 0.65, 0, 0.38, 0.035, 0.05, tint(WOOD, 1.3));
    b.plate([[-0.1, 0], [0.08, 0], [0.08, 0.16]], 0, 0.38, 0.018, 0.01, primary);
    b.box(0, 0.6, 0.016, 0.24, 0.015, 0.006, DARK);
  });
  // Mesa baixa com livros
  b.box(-0.2, 0.03, 1.1, 0.3, 0.12, 0.2, tint(WOOD, 1.4));
  b.box(-0.26, 0.15, 1.1, 0.1, 0.045, 0.13, accent);
  b.box(-0.25, 0.195, 1.1, 0.09, 0.035, 0.12, [0.3, 0.14, 0.07]);
  b.box(-0.12, 0.15, 1.1, 0.09, 0.03, 0.13, [0.82, 0.76, 0.6]);
  if (age >= 2) {
    // Globo armilar
    b.cylinder(-0.3, 0.02, 1.3, 0.05, 0.16, m.trim, 8);
    b.lathe(-0.3, 0.18, 1.3, [[0.02, 0], [0.07, 0.05], [0.07, 0.1], [0.02, 0.15]], GOLD, 9);
  }
};

const stable: Plan = (c, s) => {
  const { b, m, primary } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, [0.34, 0.22, 0.1], 0.3);
  b.at(-0.5, 0, -0.42, 0, () => s.house(c, 0.7, 0.78, 0.6));
  // Baias cobertas com cavalos
  b.at(0.38, 0, -0.46, 0, () => {
    s.shed(c, 0.94, 0.72, 0.6);
    b.masonry(0, 0, -0.3, 0.9, 0.56, 0.06, m.wall, { course: 0.08, block: 0.18 });
    for (const x of [-0.42, 0, 0.42]) b.box(x, 0, 0, 0.03, 0.3, 0.56, tint(WOOD, 1.3));
    const coats: Rgb[] = [[0.34, 0.17, 0.08], [0.72, 0.68, 0.6]];
    coats.forEach((coat, i) => beast(b, -0.21 + i * 0.42, 0, -0.02, 0.66, coat, { head: tint(coat, 0.85) }));
    for (const x of [-0.21, 0.21]) b.box(x, 0, 0.34, 0.36, 0.13, 0.03, tint(WOOD, 1.5));
  });
  // Piquete
  fence(c, 0.02, 0.84, 1.68, 0);
  fence(c, 0.86, 0.36, 0.96, QUARTER);
  fence(c, -0.82, 0.42, 0.8, QUARTER);
  beast(b, 0.4, 0, 0.38, 0.78, [0.36, 0.17, 0.07], { yaw: -1.1 });
  b.at(0.4, 0, 0.38, -1.1, () => b.box(0, 0.425, -0.03, 0.21, 0.04, 0.22, primary));
  // Feno, cocho e forcado
  b.dome(-0.5, 0, 0.3, 0.2, 0.25, STRAW, 9, 0.85);
  b.beam([-0.36, 0, 0.42], [-0.44, 0.42, 0.3], 0.02, tint(WOOD, 1.7));
  b.box(-0.24, 0, 0.66, 0.42, 0.11, 0.15, m.stone);
  b.box(-0.24, 0.1, 0.66, 0.36, 0.015, 0.1, WATER);
  b.box(-0.66, 0.012, 0.66, 0.2, 0.14, 0.13, STRAW);
  b.box(-0.66, 0.05, 0.66, 0.205, 0.02, 0.135, tint(WOOD, 0.9));
  s.flag(c, -0.04, 0.02, 1.2);
};

const siegeWorkshop: Plan = (c, s) => {
  const { b, m, age, primary } = c;
  b.paving(0, 0.012, 0, 1.8, 1.8, tint(m.stone, 0.82), 0.3);
  b.at(-0.42, 0, -0.44, 0, () => s.house(c, 0.84, 0.76, 0.66));
  b.at(0.48, 0, -0.42, 0, () => {
    s.shed(c, 0.72, 0.8, 0.66);
    // Forja
    b.masonry(0, 0, -0.2, 0.4, 0.22, 0.26, [0.36, 0.2, 0.14], { course: 0.055, block: 0.1 });
    b.box(0, 0.22, -0.2, 0.26, 0.03, 0.16, [1, 0.36, 0.05]);
    b.box(0, 0, 0.14, 0.09, 0.14, 0.09, WOOD);
    b.box(0, 0.14, 0.14, 0.2, 0.07, 0.09, IRON);
  });
  if (age >= 3) {
    cannon(b, 0.36, 0, 0.42, 0.7, 1.7);
    cannon(b, -0.16, 0, 0.46, 0.5, 1.3);
    for (const [x, y, z] of [[0.72, 0, 0.72], [0.8, 0, 0.66], [0.78, 0, 0.78], [0.765, 0.07, 0.72]]) b.addFacetedCrown(v3(x, y + 0.04, z), 0.045, 0.045, 0, IRON);
  } else if (age === 2) {
    // Trabuco
    b.at(0.3, 0, 0.42, 0.5, () => {
      for (const z of [-0.14, 0.14]) {
        b.box(0, 0.02, z, 0.8, 0.05, 0.05, WOOD);
        b.beam([-0.22, 0.05, z], [0, 0.56, z], 0.04, tint(WOOD, 1.3));
        b.beam([0.22, 0.05, z], [0, 0.56, z], 0.04, tint(WOOD, 1.3));
      }
      b.beam([0, 0.55, -0.17], [0, 0.55, 0.17], 0.045, IRON);
      b.beam([0.24, 0.38, 0], [-0.56, 0.96, 0], 0.045, tint(WOOD, 1.6));
      b.box(0.24, 0.16, 0, 0.2, 0.22, 0.18, m.stone);
      b.beam([-0.56, 0.96, 0], [-0.4, 0.5, 0], 0.012, DARK);
      b.addFacetedCrown(v3(-0.4, 0.47, 0), 0.055, 0.05, 0, ROCK);
    });
  } else {
    // Balista
    b.at(0.28, 0, 0.42, 0.6, () => {
      for (const x of [-0.14, 0.14]) b.at(x, 0, 0, QUARTER, () => wheel(b, 0, 0.13, 0, 0.13));
      b.box(0, 0.2, 0, 0.16, 0.06, 0.62, tint(WOOD, 1.4));
      b.box(0, 0.22, 0.2, 0.4, 0.18, 0.07, WOOD);
      for (const x of [-1, 1]) {
        b.box(x * 0.15, 0.2, 0.2, 0.06, 0.22, 0.09, [0.62, 0.4, 0.13]);
        b.beam([x * 0.15, 0.31, 0.2], [x * 0.38, 0.31, 0.06], 0.032, tint(WOOD, 1.7));
        b.beam([x * 0.38, 0.31, 0.06], [0, 0.3, -0.18], 0.01, [0.8, 0.74, 0.6]);
      }
      b.beam([0, 0.3, -0.18], [0, 0.3, 0.44], 0.024, tint(WOOD, 1.8));
      b.beam([0, 0.3, 0.42], [0, 0.3, 0.52], 0.045, IRON);
    });
  }
  // Guindaste, rodas, engrenagem e madeirame
  b.at(-0.7, 0, 0.3, 0, () => {
    b.beam([0, 0, 0], [0, 0.86, 0], 0.055, WOOD);
    b.beam([0, 0.8, 0], [0.42, 1.04, 0.1], 0.045, tint(WOOD, 1.3));
    b.beam([0, 0.45, 0], [0.24, 0.92, 0.06], 0.032, tint(WOOD, 1.2));
    b.beam([0.42, 1.03, 0.1], [0.42, 0.42, 0.1], 0.012, DARK);
    b.box(0.42, 0.24, 0.1, 0.17, 0.17, 0.17, m.stone);
    b.at(0, 0.24, 0.05, 0, () => wheel(b, 0, 0, 0, 0.11, tint(WOOD, 1.4)));
  });
  b.at(-0.16, 0, 0.02, -0.12, () => wheel(b, 0, 0.14, 0, 0.14, tint(WOOD, 1.3)));
  for (let i = 0; i < 4; i++) b.box(-0.5, 0.012 + i * 0.04, 0.76, 0.56 - i * 0.05, 0.032, 0.14, tint(WOOD, 1.4 + 0.2 * (i % 2)));
  barrel(b, 0.06, 0.012, 0.8, 0.2);
  b.box(-0.2, 0.02, 0.62, 0.16, 0.015, 0.1, primary);
  s.flag(c, 0.82, 0.1, 1.2);
};

const dock: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  // Cais de pedra, píer de tábuas sobre estacas e casco em construção
  b.masonry(0, -0.26, -0.44, 1.84, 0.34, 0.94, m.stone);
  b.paving(0, 0.083, -0.44, 1.8, 0.9, tint(m.stone, 1.12));
  for (let i = 0; i < 9; i++) b.box(-0.84 + i * 0.21, 0.03, 0.46, 0.2, 0.05, 0.86, tint(WOOD, i % 2 ? 1.45 : 1.7));
  for (const x of [-0.86, -0.3, 0.3, 0.86]) {
    for (const z of [0.12, 0.86]) {
      b.cylinder(x, -0.5, z, 0.05, 0.72, tint(WOOD, 0.9), 7);
      b.cylinder(x, 0.12, z, 0.056, 0.035, [0.7, 0.58, 0.36], 7);
    }
  }
  b.at(-0.42, 0.08, -0.46, 0, () => s.house(c, 0.82, 0.68, 0.54));
  b.at(0.48, 0.08, -0.5, 0, () => {
    s.shed(c, 0.72, 0.66, 0.5);
    for (const [x, z] of [[-0.18, 0], [0.02, -0.1], [0.18, 0.06]]) barrel(b, x, 0, z, 0.24);
    crate(b, 0.0, 0, 0.16, 0.17);
  });
  // Barco de proa erguida com costelas à mostra
  b.at(0.14, 0.12, 0.46, 0.08, () => {
    const section = (t: number) => ({ x: t * 0.52, half: 0.17 * (1 - t ** 4), rise: 0.16 * t ** 4 });
    for (let i = 0; i < 8; i++) {
      const [p, q] = [section(i / 4 - 1), section((i + 1) / 4 - 1)];
      for (const side of [-1, 1]) {
        const at = (k: typeof p, w: number, y: number) => v3(k.x, y + k.rise, side * k.half * w);
        const plank = (y0: number, y1: number, w0: number, w1: number, color: Rgb) => {
          const corners = [at(p, w0, y0), at(q, w0, y0), at(q, w1, y1), at(p, w1, y1)];
          const [a, d, e, f] = side > 0 ? corners : [corners[1], corners[0], corners[3], corners[2]];
          b.quad(a, d, e, f, color);
          b.quad(f, e, d, a, tint(color, 0.6));
        };
        plank(0, 0.1, 0.3, 0.85, tint(WOOD, 1.2));
        plank(0.1, 0.17, 0.85, 1, tint(WOOD, 1.5));
        plank(0.17, 0.21, 1, 1.03, primary);
      }
      if (i) b.beam([p.x, 0.19 + p.rise, -p.half], [p.x, 0.19 + p.rise, p.half], 0.022, [0.68, 0.48, 0.25]);
    }
    b.box(0.02, 0.05, 0, 0.032, 0.68, 0.032, WOOD);
    b.box(0.02, 0.64, 0, 0.03, 0.03, 0.44, WOOD);
    for (let i = 0; i < 4; i++) b.box(0.03, 0.55, -0.15 + i * 0.1, 0.05, 0.1, 0.1, i % 2 ? accent : [0.88, 0.83, 0.7]);
  });
  // Guindaste, redes e cordas
  b.at(0.8, 0.08, 0.02, 0, () => {
    b.beam([0, 0, 0], [0, 0.78, 0], 0.055, WOOD);
    b.beam([0, 0.74, 0], [-0.2, 0.98, 0.34], 0.042, tint(WOOD, 1.4));
    b.beam([-0.2, 0.97, 0.34], [-0.2, 0.62, 0.34], 0.011, DARK);
    crate(b, -0.2, 0.48, 0.34, 0.14);
  });
  for (const r of [0.08, 0.06]) b.cylinder(-0.62, 0.08 + (0.08 - r) * 1.5, 0.66, r, 0.03, [0.66, 0.52, 0.3], 9);
  amphora(b, -0.82, 0.08, 0.3, 0.2);
  amphora(b, -0.72, 0.08, 0.36, 0.18);
  b.at(-0.5, 0.08, 0.3, 0.2, () => {
    b.box(0, 0, 0, 0.24, 0.07, 0.16, tint(WOOD, 1.2));
    for (const x of [-0.07, 0, 0.07]) b.beam([x, 0.085, -0.05], [x + 0.02, 0.085, 0.06], 0.028, [0.55, 0.62, 0.66]);
  });
  b.at(0, 0.08, 0, 0, () => s.flag(c, -0.84, 0.82, 1.15));
  if (age >= 2) {
    // Farol
    b.cylinder(0.84, 0.08, -0.82, 0.13, 0.86, m.wall, 10, 0.09);
    b.cylinder(0.84, 0.94, -0.82, 0.13, 0.04, m.trim, 10);
    b.cylinder(0.84, 0.98, -0.82, 0.07, 0.13, [1, 0.7, 0.2], 8);
    b.addCone(v3(0.84, 1.11, -0.82), 0.12, 0.12, 8, 0, primary);
  }
};

const airfield: Plan = (c, s) => {
  const { b, m, age, primary, accent } = c;
  const canvas: Rgb = [0.86, 0.8, 0.66];
  b.masonry(0, -0.04, 0, 1.86, 0.08, 1.86, m.stone, { course: 0.08 });
  b.paving(0, 0.045, 0.44, 1.8, 0.86, tint(m.stone, 1.15), 0.2);
  for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) b.box(x, 0.046, 0.76, 0.2, 0.008, 0.05, GOLD);
  // Alvo de pouso
  b.cylinder(0.34, 0.046, 0.36, 0.3, 0.012, canvas, 18);
  b.cylinder(0.34, 0.05, 0.36, 0.22, 0.014, primary, 18);
  b.cylinder(0.34, 0.054, 0.36, 0.1, 0.016, canvas, 14);
  // Hangar: abóbada de tijolo para quem a dominava, grande salão com telhado próprio para os demais
  b.at(-0.2, 0.04, -0.42, 0, () => {
    const [length, depth] = [1.36, 0.86];
    if (s.vaulted) {
      b.masonry(0, 0, 0, length, 0.36, depth, m.wall);
      const segments = 10;
      const half = length / 2 + 0.03;
      const vault = (i: number, x: number, r = 1) => {
        const angle = (Math.PI * i) / segments;
        return v3(x, 0.36 + Math.sin(angle) * 0.42 * r, Math.cos(angle) * 0.47 * r);
      };
      const strips = 17;
      for (let k = 0; k < strips; k++) {
        const [x0, x1] = [-half + (2 * half * k) / strips, -half + (2 * half * (k + 1)) / strips];
        for (let i = 0; i < segments; i++) {
          b.quad(vault(i, x0), vault(i, x1), vault(i + 1, x1), vault(i + 1, x0), tint(m.roof, (k + i) % 2 ? 0.86 : 1.1));
        }
      }
      for (let i = 0; i < segments; i++) {
        b.tri(v3(half, 0.36, 0), vault(i + 1, half), vault(i, half), tint(m.wall, 0.95));
        for (const x of [-half, -half / 3, half / 3, half]) {
          const [p, q] = [vault(i, x, 1.02), vault(i + 1, x, 1.02)];
          b.beam([p.x, p.y, p.z], [q.x, q.y, q.z], 0.05, m.trim);
        }
      }
    } else s.house(c, length, depth, 0.62);
    b.at(length / 2 + 0.02, 0, 0, QUARTER, () => {
      b.arch(0, 0, 0.01, 0.5, 0.56, DARK, m.trim, 0.045);
      for (const x of [-0.16, 0.16]) b.box(x, 0, 0.035, 0.16, 0.3, 0.02, tint(WOOD, 1.4));
    });
    b.at(0, 0, depth / 2, 0, () => {
      if (s.vaulted) b.spread(4, 1.02, (x) => b.arch(x, 0.09, 0, 0.13, 0.22, [0.12, 0.2, 0.26], m.trim, 0.022));
      banner(b, -0.44, 0.06, 0.06, 0.16, 0.34, primary, accent);
    });
  });
  // Torre de amarração no estilo do povo
  b.at(0.74, 0.04, -0.6, 0, () => {
    b.masonry(0, 0, 0, 0.3, 0.98, 0.3, m.wall, { inset: 0.02 });
    b.box(0, 0.98, 0, 0.42, 0.045, 0.42, m.trim);
    for (const x of [-0.15, 0.15]) for (const z of [-0.15, 0.15]) s.column(c, x, 1.02, z, 0.24, 0.02);
    b.addPyramidRoof(v2(0, 0), 1.26, v2(0.46, 0.46), 0.24, m.roof);
    b.beam([0, 1.46, 0], [0, 1.72, 0], 0.025, IRON);
    b.faces(0.27, 0.27, () => b.arch(0, 0.62, 0.008, 0.09, 0.18, DARK, m.trim, 0.02));
  });
  // Balão cativo antes do avião: cesto, cordas e envelope sendo inflado
  if (age < 3) {
    b.at(0.34, 0.06, 0.36, 0, () => {
      b.box(0, 0, 0, 0.16, 0.12, 0.16, [0.52, 0.34, 0.15]);
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.beam([x * 0.07, 0.12, z * 0.07], [x * 0.16, 0.42, z * 0.16], 0.01, DARK);
      b.lathe(0, 0.4, 0, [[0.1, 0], [0.24, 0.2], [0.29, 0.4], [0.24, 0.6], [0.1, 0.71], [0, 0.73]], primary, 12, 1);
      for (let i = 0; i < 12; i += 2) b.at(0, 0.4, 0, (i / 12) * Math.PI * 2, () => b.box(0, 0.32, 0.275, 0.1, 0.16, 0.02, accent));
    });
  } else {
    crate(b, -0.62, 0.05, 0.3, 0.18);
    barrel(b, -0.4, 0.05, 0.28, 0.2);
    barrel(b, -0.28, 0.05, 0.34, 0.2);
  }
  // Biruta listrada
  b.at(-0.8, 0.04, 0.5, 0, () => {
    b.beam([0, 0, 0], [0, 0.82, 0], 0.028, IRON);
    for (let i = 0; i < 4; i++) b.beam([0.02 + i * 0.08, 0.78 - i * 0.012, 0], [0.1 + i * 0.08, 0.768 - i * 0.012, 0], 0.095 - i * 0.015, i % 2 ? canvas : [0.8, 0.14, 0.05]);
  });
  cart(b, -0.4, 0.62, 0.3, () => {
    sack(b, -0.08, 0, 0, 0.055);
    sack(b, 0.06, 0, 0.02, 0.055);
  });
};

export const WORK_PLANS: Record<string, Plan> = {
  farm, lumber_camp: lumberCamp, mine, mill, sawmill, foundry, market, stable, siege_workshop: siegeWorkshop, dock, airfield,
};

/** Canteiro de obras: valas, alvenaria pela metade, andaimes e guindaste. */
export function buildSite(c: Ctx, span: number): void {
  const { b, m, primary } = c;
  const size = span * 0.86;
  const half = size / 2 - 0.05;
  b.box(0, -0.1, 0, size, 0.14, size, SOIL);
  b.paving(0, 0.045, 0, size * 0.94, size * 0.94, tint(SOIL, 1.5), 0.3);
  // Paredes em alturas diferentes
  const inner = size * 0.6;
  b.masonry(0, 0.04, -inner / 2, inner, 0.52, 0.1, m.wall);
  b.masonry(-inner / 2, 0.04, 0, 0.1, 0.4, inner, m.wall);
  b.masonry(inner / 2, 0.04, -inner * 0.22, 0.1, 0.3, inner * 0.56, m.wall);
  b.masonry(-inner * 0.28, 0.04, inner / 2, inner * 0.44, 0.16, 0.1, m.wall);
  // Andaimes
  for (const z of [-half, half]) {
    b.spread(span + 1, half * 2, (x) => b.box(x, 0, z, 0.045, z < 0 ? 1.15 : 0.72, 0.045, WOOD));
    b.box(0, z < 0 ? 0.78 : 0.46, z, half * 2, 0.03, 0.14, tint(WOOD, 1.8));
    b.beam([-half, 0.05, z + 0.02], [-half + half * 2 / span, z < 0 ? 0.78 : 0.46, z + 0.02], 0.025, tint(WOOD, 1.3));
  }
  for (const x of [-half, half]) b.box(x, 0.62, 0, 0.035, 0.035, half * 2, tint(WOOD, 1.4));
  b.beam([half * 0.55, 0, half + 0.02], [half * 0.4, 0.62, half - 0.04], 0.022, tint(WOOD, 1.7));
  b.beam([half * 0.7, 0, half + 0.02], [half * 0.55, 0.62, half - 0.04], 0.022, tint(WOOD, 1.7));
  for (let i = 1; i < 5; i++) b.box(half * (0.625 - i * 0.03), i * 0.12, half + 0.01 - i * 0.01, half * 0.15, 0.018, 0.018, tint(WOOD, 1.7));
  // Guindaste de tripé
  b.at(half * 0.35, 0, -half * 0.1, 0, () => {
    b.beam([-0.22, 0, 0.1], [0, 1.1, 0], 0.045, WOOD);
    b.beam([0.22, 0, 0.1], [0, 1.1, 0], 0.045, WOOD);
    b.beam([0, 0, -0.26], [0, 1.1, 0], 0.045, WOOD);
    b.beam([0, 1.08, 0], [0, 0.56, 0], 0.012, DARK);
    b.masonry(0, 0.4, 0, 0.18, 0.16, 0.18, m.trim, { block: 0.2, course: 0.2 });
  });
  // Material
  for (let i = 0; i < 6; i++) b.box(half * 0.5 + (i % 2) * 0.14, 0.045 + Math.floor(i / 2) * 0.08, half * 0.55, 0.12, 0.075, 0.2, tint(m.stone, 1 + 0.08 * (i % 3)));
  log(b, -half * 0.35, 0.045, half * 0.72, 0.5, 0.05);
  log(b, -half * 0.35, 0.045, half * 0.72 - 0.11, 0.5, 0.05);
  banner(b, -half, 0.72, half + 0.04, 0.2, 0.32, primary, GOLD);
  b.box(-half, 0.7, half, 0.045, 0.4, 0.045, WOOD);
}
