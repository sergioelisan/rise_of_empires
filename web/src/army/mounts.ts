// Cavalos, com arreios de cada civilização, e o carro de guerra egípcio.

import type { Builder } from "../architecture/builder";
import { BRONZE, DARK, GOLD, WOOD } from "../architecture/kit";
import { elephant } from "../architecture/parts";
import { tint, v3, type Rgb } from "../lowpoly";
import { HAIR, LEATHER, LINEN, RED, STEEL } from "./gear";
import type { Army } from "./nations";

type Player = { primary: Rgb; accent: Rgb };

export function horse(b: Builder, army: Army, age: number, { primary, accent }: Player): void {
  const coat = army.horse;
  const mane = coat[0] > 0.45 ? tint(coat, 0.5) : HAIR;
  // Patas em trote
  const legs: [number, number, number, number][] = [[-0.25, -0.085, -0.07, 0.02], [-0.25, 0.085, 0.05, -0.08], [0.23, -0.085, 0.09, 0.1], [0.23, 0.085, -0.02, -0.04]];
  for (const [x, z, knee, foot] of legs) {
    const lifted = foot > 0.05 ? 0.07 : 0;
    b.beam([x, 0.5, z], [x + knee, 0.25 + lifted, z], 0.1, tint(coat, 0.92));
    b.beam([x + knee, 0.27 + lifted, z], [x + foot, 0.05 + lifted, z], 0.062, tint(coat, 0.8));
    b.box(x + foot + 0.01, lifted, z, 0.085, 0.055, 0.075, DARK);
  }
  // Corpo, pescoço e cabeça
  b.loftX([[-0.41, 0.57, 0.07, 0.06], [-0.34, 0.565, 0.145, 0.125], [-0.18, 0.555, 0.165, 0.15], [0.02, 0.535, 0.155, 0.15], [0.2, 0.555, 0.165, 0.145], [0.32, 0.59, 0.12, 0.1], [0.37, 0.61, 0.05, 0.05]], (_, k) => tint(coat, k > 2 && k < 6 ? 0.85 : 1.05), 9);
  b.beam([0.24, 0.6, 0], [0.42, 0.86, 0], 0.17, coat);
  b.beam([0.36, 0.78, 0], [0.45, 0.94, 0], 0.13, tint(coat, 1.08));
  b.beam([0.41, 0.94, 0], [0.61, 0.8, 0], 0.115, coat);
  b.beam([0.58, 0.82, 0], [0.66, 0.765, 0], 0.088, tint(coat, 0.75));
  for (const s of [-1, 1]) {
    b.beam([0.41, 0.98, s * 0.04], [0.42, 1.06, s * 0.05], 0.03, coat);
    b.box(0.485, 0.885, s * 0.058, 0.022, 0.022, 0.012, DARK);
  }
  for (let i = 0; i < 6; i++) b.box(0.2 + i * 0.038, 0.69 + i * 0.05, 0, 0.065, 0.085, 0.035, tint(mane, i % 2 ? 1.5 : 1));
  b.beam([-0.4, 0.6, 0], [-0.5, 0.48, 0], 0.06, mane);
  b.beam([-0.49, 0.5, 0], [-0.52, 0.22, 0], 0.075, tint(mane, 1.4));
  // Cabresto e rédeas
  b.beam([0.555, 0.78, -0.061], [0.555, 0.78, 0.061], 0.03, accent);
  b.beam([0.47, 0.95, 0], [0.5, 0.82, 0], 0.122, LEATHER);
  for (const s of [-1, 1]) b.beam([0.57, 0.8, s * 0.062], [0.16, 0.8, s * 0.075], 0.014, LEATHER);

  // Manta e sela
  const drape = (x0: number, x1: number, low: number, color: Rgb, trim: Rgb) => {
    const mid = (x0 + x1) / 2;
    b.box(mid, 0.69, 0, x1 - x0, 0.035, 0.24, color);
    for (const s of [-1, 1]) {
      b.box(mid, low, s * 0.158, x1 - x0, 0.72 - low, 0.024, color);
      b.box(mid, low, s * 0.162, x1 - x0 + 0.008, 0.035, 0.026, trim);
    }
  };
  if (army.barding === "pelt" && age < 2) {
    // Pele de leopardo macedônica
    drape(-0.2, 0.13, 0.5, [0.6, 0.36, 0.1], primary);
    for (const s of [-1, 1]) for (const [x, y] of [[-0.14, 0.62], [-0.04, 0.57], [0.06, 0.64], [-0.02, 0.67]]) b.box(x, y, s * 0.166, 0.035, 0.03, 0.022, DARK);
  } else drape(-0.22, 0.13, 0.46, primary, accent);
  b.box(-0.05, 0.72, 0, 0.21, 0.035, 0.2, LEATHER);
  b.box(-0.16, 0.73, 0, 0.035, 0.09, 0.19, LEATHER);
  b.beam([0.14, 0.6, -0.15], [0.33, 0.58, 0], 0.03, accent);
  b.beam([0.14, 0.6, 0.15], [0.33, 0.58, 0], 0.03, accent);

  if (age === 2) {
    // Montaria pesada da Idade Média: escamas para persas e chineses, caparazão para os demais
    const scaled = army.barding === "scale" || army.barding === "tassels";
    for (const s of [-1, 1]) {
      for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
        const x = -0.36 + i * 0.085;
        const color = scaled ? tint(r % 2 && army.barding === "tassels" ? primary : STEEL, (r + i) % 2 ? 0.75 : 1.15) : r === 0 ? accent : tint(primary, i % 2 ? 0.88 : 1.08);
        b.box(x, 0.32 + r * 0.085, s * (0.165 + (3 - r) * 0.008), 0.086, 0.088, 0.02, color);
      }
    }
    b.box(0.375, 0.36, 0, 0.03, 0.26, 0.26, scaled ? STEEL : primary);
    b.box(0.378, 0.35, 0, 0.032, 0.05, 0.27, accent);
    b.beam([0.44, 0.99, 0], [0.6, 0.875, 0], 0.075, STEEL);
    b.beam([0.5, 0.98, 0], [0.56, 1.04, 0], 0.026, GOLD);
  } else if (age === 3) {
    // Coldres e porta-mantas
    for (const s of [-1, 1]) b.beam([0.1, 0.72, s * 0.15], [0.17, 0.52, s * 0.18], 0.06, LEATHER);
    b.beam([-0.22, 0.76, -0.15], [-0.22, 0.76, 0.15], 0.085, accent);
  }
  switch (army.barding) {
    case "plumes":
      for (const [i, z] of [-0.03, 0, 0.03].entries()) b.beam([0.42, 1.0, z], [0.36, 1.25 - Math.abs(i - 1) * 0.04, z * 2.4], 0.036, i % 2 ? LINEN : primary);
      b.box(0.42, 0.98, 0, 0.055, 0.04, 0.1, GOLD);
      break;
    case "tassels":
      for (const x of [-0.3, 0.33]) for (const s of [-1, 1]) b.beam([x, 0.62, s * 0.13], [x, 0.44, s * 0.15], 0.038, RED);
      b.beam([0.42, 1.0, 0], [0.42, 1.15, 0], 0.045, RED);
      break;
    case "scale":
      if (age < 2) for (let i = 0; i < 3; i++) b.box(0.385 - i * 0.006, 0.52 + i * 0.06, 0, 0.025, 0.055, 0.17, i % 2 ? BRONZE : GOLD);
      for (let i = 0; i < 4; i++) b.addFacetedCrown(v3(0.27 + i * 0.05, 0.76 + i * 0.055, 0.085), 0.02, 0.02, 0, GOLD);
      break;
    case "saddle":
      for (const s of [-1, 1]) for (const x of [0.2, 0.27]) b.at(x, 0.585, s * 0.135, s > 0 ? 0 : Math.PI, () => b.box(0, -0.022, 0, 0.045, 0.045, 0.03, GOLD));
      break;
    default:
  }
}

/** Carro leve egípcio: raios finos, caixa dourada, estojo de arco e parelha emplumada. */
export function chariot(b: Builder, army: Army, age: number, player: Player, crew: (x: number, z: number, driver: boolean) => void): void {
  const { primary, accent } = player;
  for (const s of [-1, 1]) b.at(0.38, 0, s * 0.17, 0, () => horse(b, army, Math.min(age, 1), player), 0.82);
  b.at(-0.42, 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      const rim = (i: number, r: number): [number, number, number] => [Math.cos((i / 12) * Math.PI * 2) * r, 0.25 + Math.sin((i / 12) * Math.PI * 2) * r, s * 0.29];
      for (let i = 0; i < 12; i++) b.beam(rim(i, 0.22), rim(i + 1, 0.22), 0.04, i % 3 ? GOLD : primary);
      for (let i = 0; i < 6; i += 1) b.beam([0, 0.25, s * 0.29], rim(i * 2, 0.21), 0.022, tint(WOOD, 1.8));
      b.beam([0, 0.25, s * 0.25], [0, 0.25, s * 0.33], 0.065, GOLD);
      // Lateral com painel pintado e estojo de arco
      b.box(0.02, 0.29, s * 0.19, 0.36, 0.2, 0.022, primary);
      b.box(0.02, 0.47, s * 0.19, 0.38, 0.03, 0.034, GOLD);
      b.box(0.02, 0.29, s * 0.193, 0.37, 0.028, 0.03, accent);
      for (const x of [-0.06, 0.08]) b.box(x, 0.35, s * 0.2, 0.06, 0.085, 0.012, accent);
      b.beam([-0.12, 0.3, s * 0.225], [0.16, 0.6, s * 0.225], 0.055, GOLD);
    }
    b.beam([0, 0.25, -0.3], [0, 0.25, 0.3], 0.036, WOOD);
    b.box(0, 0.255, 0, 0.42, 0.04, 0.38, tint(WOOD, 1.4));
    // Parapeito com disco solar
    b.box(0.2, 0.29, 0, 0.024, 0.27, 0.39, primary);
    b.box(0.2, 0.55, 0, 0.04, 0.03, 0.4, GOLD);
    b.box(0.216, 0.36, 0, 0.012, 0.11, 0.11, GOLD);
    crew(0.05, -0.085, true);
    crew(-0.07, 0.09, false);
  });
  // Timão e jugo
  b.beam([-0.22, 0.3, 0], [0.42, 0.58, 0], 0.036, tint(WOOD, 1.6));
  b.beam([0.42, 0.62, -0.24], [0.42, 0.62, 0.24], 0.036, GOLD);
}

/** Elefante de guerra com torre no lombo; `crew` põe o condutor no pescoço e dois ocupantes na torre. */
export function warElephant(
  b: Builder, army: Army, age: number, { primary, accent }: Player, crew: (x: number, y: number, z: number, driver: boolean) => void,
): void {
  const skin: Rgb = [0.27, 0.25, 0.24];
  b.at(0, 0, 0, 0, () => {
    elephant(b, skin, primary, accent);
    if (age >= 2) {
      // Couraça de escamas nos flancos e testeira de aço
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) b.box(-0.32 + i * 0.105, 0.42 + r * 0.09, s * (0.275 + r * 0.004), 0.1, 0.092, 0.02, tint(age === 3 ? GOLD : STEEL, (r + i) % 2 ? 0.7 : 1.1));
      b.box(0.575, 0.76, 0, 0.05, 0.2, 0.16, STEEL);
      b.box(0.6, 0.82, 0, 0.03, 0.05, 0.05, GOLD);
    }
    // Torre: caixa com painéis, ameias e o emblema do império
    b.at(-0.08, 0.95, 0, 0, () => {
      b.box(0, 0, 0, 0.42, 0.05, 0.42, tint(WOOD, 1.4));
      for (const s of [-1, 1]) {
        b.box(0, 0.05, s * 0.2, 0.42, 0.17, 0.024, primary);
        b.box(0, 0.2, s * 0.2, 0.44, 0.025, 0.036, GOLD);
        b.box(s * 0.2, 0.05, 0, 0.024, 0.17, 0.42, primary);
        b.box(s * 0.2, 0.2, 0, 0.036, 0.025, 0.44, GOLD);
        for (const x of [-0.12, 0, 0.12]) b.box(x, 0.09, s * 0.213, 0.05, 0.07, 0.012, accent);
      }
      for (const sx of [-1, 1]) b.beam([sx * 0.16, 0.0, -0.27], [sx * 0.16, 0.0, 0.27], 0.03, LEATHER);
    });
    crew(0.32, 0.72, 0, true);
    crew(-0.08, 1.0, 0.1, false);
    crew(-0.08, 1.0, -0.1, false);
  }, 1.12);
}
