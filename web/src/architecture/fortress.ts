// Quartel e Castelo das civilizações mais novas: a planta é comum, e cada povo entra com o muro, a torre de
// canto, o portão e o edifício central.

import { tint } from "../lowpoly";
import { QUARTER } from "./builder";
import { beast, brazier, cannon, figure, roundShield, spearRack, type Ctx, type Style } from "./kit";

export interface Fort {
  /** Torre de canto centrada na origem. */
  turret(c: Ctx, h: number, r: number): void;
  /** Portão centrado na origem, voltado para +Z. */
  gate(c: Ctx, w: number, h: number): void;
  /** Edifício do General, em cerca de 1,5 x 1,2. */
  keep(c: Ctx): void;
}

type Pieces = Pick<Style, "house" | "wall" | "flag" | "monument" | "tree">;

export function fortress(s: Pieces, f: Fort): Pick<Style, "barracks" | "castle"> {
  return {
    barracks(c) {
      const { b, m, age, primary, accent } = c;
      b.paving(0, 0.012, 0, 1.8, 1.8, tint(m.stone, 1.05));
      b.at(0, 0, -0.82, 0, () => s.wall(c, 1.68, 0.4));
      b.at(-0.82, 0, 0, QUARTER, () => s.wall(c, 1.68, 0.4));
      b.at(0.82, 0, 0, QUARTER, () => s.wall(c, 1.68, 0.3));
      for (const side of [-1, 1]) b.at(side * 0.58, 0, 0.82, 0, () => s.wall(c, 0.46, 0.3));
      for (const [x, z, h] of [[-0.78, -0.78, 0.86], [0.78, -0.78, 0.8], [0.79, 0.79, 0.52]]) b.at(x, 0, z, 0, () => f.turret(c, h, 0.15));
      b.at(-0.06, 0, -0.42, 0, () => s.house(c, 1.1, 0.54, 0.58));
      b.at(0, 0, 0.78, 0, () => f.gate(c, 0.56, 0.56));
      // Campo de treino
      b.spread(4, 0.8, (x, i) => roundShield(b, x - 0.06, 0.24, -0.1, 0.08, i % 2 ? accent : primary, m.trim));
      spearRack(b, 0.52, 0.18, -0.5);
      figure(b, -0.44, 0, 0.26, 0.4, tint(primary, 1.1));
      beast(b, 0.32, 0, 0.36, 0.48, [0.34, 0.2, 0.11], { yaw: 0.9 });
      s.flag(c, 0.56, -0.24, 1.3);
      s.flag(c, -0.7, 0.62, 1.05);
      if (age === 2) brazier(b, -0.2, 0, 0.48, 0.2);
      if (age >= 3) cannon(b, -0.4, 0, 0.52, 0.2, 0.9);
    },
    castle(c) {
      const { b, m, age, primary, accent } = c;
      b.masonry(0, 0, 0, 2.76, 0.12, 2.76, m.stone, { inset: 0.02 });
      b.paving(0, 0.125, 0, 2.62, 2.62, tint(m.stone, 1.12));
      b.at(0, 0.12, 0, 0, () => {
        b.at(0, 0, -1.14, 0, () => s.wall(c, 2.2, 0.62));
        b.at(-1.14, 0, 0, QUARTER, () => s.wall(c, 2.2, 0.62));
        b.at(1.14, 0, 0, QUARTER, () => s.wall(c, 2.2, 0.46));
        for (const side of [-1, 1]) b.at(side * 0.78, 0, 1.14, 0, () => s.wall(c, 0.7, 0.46));
        for (const [x, z, h] of [[-1.1, -1.1, 1.12], [1.1, -1.1, 1.06], [-1.1, 1.1, 0.8], [1.1, 1.1, 0.8]]) b.at(x, 0, z, 0, () => f.turret(c, h, 0.24));
        b.at(0, 0, 1.1, 0, () => f.gate(c, 0.86, 0.82));
        b.at(-0.08, 0, -0.42, 0, () => f.keep(c));
        spearRack(b, -0.7, 0.58, 0.3);
        b.spread(3, 0.44, (x, i) => roundShield(b, x + 0.72, 0.24, 1.22, 0.075, i % 2 ? accent : primary, m.trim));
        beast(b, 0.64, 0, 0.56, 0.5, [0.16, 0.1, 0.07], { yaw: 0.8 });
        for (const side of [-1, 1]) {
          s.monument(c, side * 0.32, 1.42 - 0.8, 0.42);
          s.flag(c, side * 0.62, 1.28, 1.25);
        }
        s.tree(c, 0.86, -0.7, 0.55);
        if (age === 2) brazier(b, 0.36, 0, 0.32, 0.24);
        if (age >= 3) for (const x of [-0.8, 0.8]) cannon(b, x, 0, 0.84, 0, 0.8);
      });
    },
  };
}
