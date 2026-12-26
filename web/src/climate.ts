// O que cada clima muda na aparência: árvores, cores do minimapa e da carta do menu. As regras são as mesmas em todos.

import { LowPoly, tint, v2, v3, type Rgb } from "./lowpoly";
import type { ByteRgb, Climate } from "./types";
import type * as THREE from "three";

const TAU = Math.PI * 2;

/** Na ordem de `climate`, no `GROUND_SHADER` de `ground.ts`. */
export const CLIMATE_CODE: Record<Climate, number> = { Temperate: 0, Desert: 1, Snow: 2, Tropical: 3 };

export type PropKind = "pine" | "oak" | "stone" | "snowPine" | "palm" | "cactus" | "shrub" | "kapok";

interface Flora {
  /** Plantas da mata, com a parte de cada uma, de 0 a 1, somando 1. */
  woods: [PropKind, number][];
  /** Quantas a mais em cada tile de mata. */
  extra: number;
  /** Planta solta no campo aberto e a chance dela em cada tile. */
  field?: [PropKind, number];
}

export const FLORA: Record<Climate, Flora> = {
  Temperate: { woods: [["pine", 0.58], ["oak", 0.42]], extra: 0 },
  Desert: { woods: [["palm", 0.5], ["cactus", 0.3], ["shrub", 0.2]], extra: 0, field: ["shrub", 0.035] },
  Snow: { woods: [["snowPine", 1]], extra: 0 },
  Tropical: { woods: [["kapok", 0.55], ["palm", 0.3], ["oak", 0.15]], extra: 1 },
};

/** Na ordem de `TERRAIN`. */
export const MINIMAP_COLORS: Record<Climate, ByteRgb[]> = {
  Temperate: [[74, 104, 118], [212, 190, 142], [150, 152, 96], [84, 104, 62], [168, 146, 92], [112, 114, 118], [104, 142, 150]],
  Desert: [[74, 122, 124], [226, 204, 148], [218, 188, 126], [112, 128, 66], [196, 152, 94], [138, 100, 74], [104, 142, 150]],
  Snow: [[112, 146, 164], [198, 206, 210], [226, 231, 236], [92, 116, 108], [196, 202, 212], [118, 124, 136], [140, 176, 190]],
  Tropical: [[74, 112, 112], [196, 172, 118], [122, 148, 72], [44, 84, 42], [142, 140, 78], [104, 108, 104], [102, 152, 142]],
};

/** Carta impressa do menu, também na ordem de `TERRAIN`. */
export const CHART_COLORS: Record<Climate, ByteRgb[]> = {
  Temperate: [[178, 190, 180], [232, 214, 172], [222, 205, 158], [150, 150, 104], [200, 172, 122], [142, 112, 84], [160, 182, 178]],
  Desert: [[172, 192, 180], [240, 220, 168], [234, 206, 148], [156, 152, 92], [212, 168, 112], [158, 110, 78], [160, 182, 178]],
  Snow: [[172, 188, 194], [226, 226, 218], [240, 238, 230], [142, 156, 146], [214, 212, 206], [138, 134, 134], [172, 194, 200]],
  Tropical: [[172, 190, 176], [224, 204, 158], [196, 196, 134], [112, 132, 82], [186, 172, 112], [134, 112, 86], [140, 182, 172]],
};

/** Modelos de tamanho 1, virados para +X, repetidos em cada planta e pedra. */
export function propShapes(): Record<PropKind, THREE.BufferGeometry> {
  const bark: Rgb = [0.28, 0.18, 0.11];
  const conifer = (snow: boolean) => {
    const tree = new LowPoly();
    tree.addTaperedPrism(v3(0, 0, 0), 0.08, 0.05, 0.42, 5, 0, bark);
    const layers = [[0.3, 0.44, 0.56, 0.9], [0.64, 0.35, 0.5, 1], [0.95, 0.24, 0.44, 1.12]];
    layers.forEach(([y, radius, size, light], i) => {
      tree.addCone(v3(0, y, 0), radius, size, 6, i * 0.52, tint(snow ? [0.1, 0.23, 0.17] : [0.11, 0.29, 0.14], light));
      // A neve cobre o alto de cada camada de galhos, um pouco à frente deles.
      if (snow) tree.addCone(v3(0, y + size * 0.3, 0), radius * 0.76, size * 0.74, 6, i * 0.52, tint([0.84, 0.88, 0.94], 0.92 + 0.04 * i));
    });
    return tree.build();
  };

  const oak = new LowPoly();
  oak.addTaperedPrism(v3(0, 0, 0), 0.09, 0.055, 0.52, 5, 0, [0.32, 0.21, 0.13]);
  oak.addFacetedCrown(v3(0, 0.78, 0), 0.38, 0.34, 0, [0.18, 0.38, 0.12]);
  oak.addFacetedCrown(v3(0.14, 0.94, 0), 0.26, 0.25, 1.1, [0.23, 0.45, 0.14]);

  const stone = new LowPoly();
  stone.addFacetedCrown(v3(0, 0, 0), 1, 0.65, 0, [1, 1, 1]);

  const palm = new LowPoly();
  palm.addTaperedPrism(v3(0, 0, 0), 0.075, 0.055, 0.62, 5, 0, [0.4, 0.29, 0.17]);
  palm.addTaperedPrism(v3(0.03, 0.6, 0), 0.058, 0.045, 0.58, 5, 0.4, [0.44, 0.32, 0.19]);
  for (let i = 0; i < 7; i++) {
    // Cada folha sobe um pouco, abre e cai na ponta.
    const angle = (TAU * i) / 7;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at = (out: number, side: number, y: number) => v3(0.03 + c * out - s * side, y, s * out + c * side);
    const green = tint([0.2, 0.4, 0.12], 0.86 + 0.07 * (i % 4));
    const [root, middle, tip] = [at(0, 0, 1.17), at(0.32, 0, 1.3), at(0.6, 0, 1.02)];
    for (const side of [0.12, -0.12]) {
      const edge = at(0.32, side, 1.2);
      const faces = side > 0 ? [[root, edge, middle], [middle, edge, tip]] : [[root, middle, edge], [middle, tip, edge]];
      for (const [a, b, d] of faces) {
        palm.tri(a, b, d, green);
        palm.tri(a, d, b, tint(green, 0.7));
      }
    }
  }

  const cactus = new LowPoly();
  const flesh: Rgb = [0.2, 0.36, 0.17];
  cactus.addTaperedPrism(v3(0, 0, 0), 0.1, 0.085, 0.95, 6, 0, flesh);
  cactus.addCone(v3(0, 0.95, 0), 0.085, 0.07, 6, 0, tint(flesh, 1.15));
  for (const [side, base, height] of [[1, 0.36, 0.42], [-1, 0.5, 0.32]]) {
    cactus.addBox(v3(side * 0.15, base, 0), v3(0.2, 0.1, 0.1), tint(flesh, 0.95));
    cactus.addTaperedPrism(v3(side * 0.25, base - 0.05, 0), 0.062, 0.052, height, 5, 0, tint(flesh, 1.05));
    cactus.addCone(v3(side * 0.25, base - 0.05 + height, 0), 0.052, 0.05, 5, 0, tint(flesh, 1.18));
  }

  const shrub = new LowPoly();
  for (let i = 0; i < 6; i++) {
    const angle = (TAU * i) / 6;
    const lean = v2(Math.cos(angle), Math.sin(angle));
    const [a, b] = [v3(lean.x * 0.05 - lean.y * 0.05, 0, lean.y * 0.05 + lean.x * 0.05), v3(lean.x * 0.05 + lean.y * 0.05, 0, lean.y * 0.05 - lean.x * 0.05)];
    const tip = v3(lean.x * 0.3, 0.34 + 0.08 * (i % 2), lean.y * 0.3);
    const color = tint([0.45, 0.38, 0.2], 0.85 + 0.1 * (i % 3));
    shrub.tri(a, tip, b, color);
    shrub.tri(a, b, tip, tint(color, 0.8));
  }

  // Árvore alta da floresta tropical: tronco claro com raízes e a copa larga em andares.
  const kapok = new LowPoly();
  kapok.addTaperedPrism(v3(0, 0, 0), 0.15, 0.06, 0.3, 5, 0, [0.36, 0.28, 0.2]);
  kapok.addTaperedPrism(v3(0, 0.3, 0), 0.06, 0.05, 0.6, 5, 0, [0.4, 0.32, 0.23]);
  kapok.addFacetedCrown(v3(0.05, 0.92, 0), 0.5, 0.24, 0.3, [0.07, 0.25, 0.07]);
  kapok.addFacetedCrown(v3(-0.12, 1.12, 0.08), 0.36, 0.22, 1.2, [0.1, 0.32, 0.08]);
  kapok.addFacetedCrown(v3(0.14, 1.24, -0.08), 0.26, 0.2, 0.7, [0.14, 0.38, 0.1]);

  return {
    pine: conifer(false), snowPine: conifer(true), oak: oak.build(), stone: stone.build(), palm: palm.build(),
    cactus: cactus.build(), shrub: shrub.build(), kapok: kapok.build(),
  };
}
