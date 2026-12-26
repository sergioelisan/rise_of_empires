// Centro Urbano em três tamanhos, todos no mesmo terreno de 3x3: a praça de aldeia, com a sede do povo e um
// quintal; a cidade, que é o `cityCenter` de cada estilo; e a cidadela, a mesma cidade no alto de um
// terraço, entre as torres do povo.

import { tint } from "../lowpoly";
import { QUARTER } from "./builder";
import { amphora, barrel, crate, sack, type Ctx, type Style } from "./kit";
import { corners } from "./parts";

function village(c: Ctx, style: Style): void {
  const { b, m } = c;
  b.paving(0, 0.012, 0, 2.7, 2.7, tint(m.stone, 0.78), 0.3);
  b.paving(0, 0.02, 0.86, 0.56, 0.98, m.stone, 0.2);
  b.at(-0.12, 0.01, -0.4, 0, () => style.villageHall(c));
  // Cerca baixa ao fundo e do lado que a câmera não vê através
  b.at(0, 0, -1.3, 0, () => style.wall(c, 2.6, 0.2));
  b.at(-1.3, 0, -0.1, QUARTER, () => style.wall(c, 2.3, 0.2));
  b.at(0.98, 0, 0.5, -0.12, () => style.shed(c, 0.5, 0.44, 0.34));
  crate(b, 0.94, 0, 0.44, 0.13);
  sack(b, 1.08, 0, 0.54, 0.06);
  barrel(b, 0.86, 0, 0.58, 0.16);
  for (const [x, z] of [[-0.96, 0.56], [-1.06, 0.66], [-0.92, 0.7]]) amphora(b, x, 0, z, 0.17);
  style.monument(c, -0.58, 0.86, 0.62);
  style.tree(c, -1.08, 1.06, 0.72);
  style.tree(c, 1.08, -0.98, 0.8);
  style.tree(c, 1.12, 1.1, 0.5);
  style.flag(c, 0.42, 1.0, 1.05);
}

function citadel(c: Ctx, style: Style): void {
  const { b, m } = c;
  const [rise, side] = [0.36, 2.76];
  b.masonry(-0.04, 0, -0.04, side - 0.08, rise, side - 0.08, m.stone, { inset: 0.04, course: 0.09, block: 0.2 });
  b.box(-0.04, rise - 0.03, -0.04, side - 0.12, 0.05, side - 0.12, m.trim);
  // Escadarias nos dois lados à vista, sobre o aterro
  for (const yaw of [0, QUARTER]) {
    b.at(0, 0, 0, yaw, () => {
      b.steps(0, 0, side / 2 - 0.16, 0.62, rise + 0.02, 0.17, 6, m.trim);
      for (const s of [-1, 1]) b.masonry(s * 0.37, 0, side / 2 - 0.08, 0.11, rise + 0.08, 0.2, m.wall, { course: 0.08, block: 0.12 });
    });
  }
  b.at(-0.06, rise, -0.06, 0, () => {
    b.at(0, 0, 0, 0, () => style.cityCenter(c), [0.84, 1.16, 0.84]);
    // Torres nos cantos, as do fundo mais altas
    corners(2.32, 2.32, (x, z) => b.at(x, 0, z, 0, () => style.tower(c), z < 0 ? [0.42, 0.62, 0.42] : [0.38, 0.42, 0.38]));
  });
}

export function cityCenter(c: Ctx, style: Style, size: number): void {
  if (size <= 0) village(c, style);
  else if (size === 1) style.cityCenter(c);
  else citadel(c, style);
}
