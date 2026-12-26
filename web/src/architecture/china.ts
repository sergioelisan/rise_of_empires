// China: estrutura de madeira laqueada, telhados côncavos de beirais erguidos, terraços de mármore e lanternas.

import { tint, v3, type Rgb } from "../lowpoly";
import { banner, beast, BRONZE, brazier, bush, cannon, crown, DARK, GOLD, LEAF, merlons, roundShield, roundTree, spearRack, WATER, WOOD, type Ctx, type Style } from "./kit";

const LACQUER: Rgb = [0.55, 0.05, 0.03];
const MARBLE: Rgb = [0.86, 0.85, 0.8];
const LATTICE: Rgb = [0.78, 0.62, 0.38];
const PLUM: Rgb = [0.6, 0.15, 0.24];

const ridgeColor = ({ m, age }: Ctx): Rgb => (age >= 2 ? GOLD : m.trim);

function column({ b, m }: Ctx, x: number, y: number, z: number, h: number, r: number): void {
  b.lathe(x, y, z, [[r * 1.7, 0], [r * 1.5, h * 0.05], [r, h * 0.07]], m.stone, 8);
  b.cylinder(x, y + h * 0.07, z, r, h * 0.93, m.column, 8);
}

/** Dougong: fileiras de mísulas pintadas entre a viga e o beiral. */
function brackets({ b, m, primary }: Ctx, y: number, w: number, d: number, h: number): void {
  b.box(0, y, 0, w, h * 0.4, d, m.paint);
  b.faces(w, d, (length) => {
    b.spread(Math.max(2, Math.round(length / 0.13)), length - 0.04, (x, i) => {
      const color = i % 2 ? primary : m.paint;
      b.box(x, y + h * 0.4, 0.01, 0.035, h * 0.3, 0.07, color);
      b.box(x, y + h * 0.66, 0.025, 0.09, h * 0.34, 0.1, tint(color, 1.3));
    });
    b.spread(Math.max(2, Math.round(length / 0.2)), length - 0.12, (x) => b.box(x, y + h * 0.1, 0.004, 0.1, h * 0.2, 0.012, GOLD));
  });
  b.box(0, y + h * 0.4, 0, w - 0.04, h * 0.6, d - 0.04, tint(m.column, 0.7));
}

/** Corpo de um pavilhão: colunas, painéis de treliça e portas. */
function bays(c: Ctx, w: number, d: number, h: number, pitch = 0.26): void {
  const { b, m, age } = c;
  b.box(0, 0, 0, w - 0.05, h, d - 0.05, m.wall);
  b.faces(w - 0.05, d - 0.05, (length, front) => {
    const count = Math.max(1, Math.round(length / pitch));
    const bay = length / count;
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5 - count / 2) * bay;
      const door = front && Math.abs(x) < bay * 0.6;
      const [wide, tall, base] = [bay - 0.07, door ? h * 0.8 : h * 0.44, door ? 0 : h * 0.36];
      if (!door) b.box(x, 0, 0, wide, h * 0.3, 0.014, age >= 2 ? m.wall : tint(m.stone, 0.95));
      b.box(x, base, 0, wide, tall, 0.012, door ? LACQUER : LATTICE);
      // Treliça
      const bars = Math.max(2, Math.round(wide / 0.045));
      if (!door) {
        b.spread(bars, wide, (bx) => b.box(x + bx, base, 0.006, 0.011, tall, 0.014, m.column));
        for (const t of [0, 0.33, 0.66, 0.96]) b.box(x, base + tall * t, 0.006, wide, 0.011, 0.014, m.column);
      } else {
        b.box(x, 0, 0.006, 0.012, tall, 0.012, DARK);
        for (const s of [-1, 1]) for (const t of [0.25, 0.5, 0.75]) b.box(x + s * wide * 0.24, tall * t, 0.008, 0.02, 0.02, 0.014, GOLD);
      }
    }
    for (let i = 0; i <= count; i++) b.cylinder((i - count / 2) * bay, 0, 0.012, 0.027, h, m.column, 7);
  });
}

function lantern({ b }: Ctx, x: number, y: number, z: number, s: number): void {
  b.box(x, y + s * 0.95, z, 0.01, s * 0.7, 0.01, DARK);
  b.lathe(x, y, z, [[s * 0.22, 0], [s * 0.46, s * 0.3], [s * 0.46, s * 0.62], [s * 0.22, s * 0.92]], [0.85, 0.1, 0.03], 8, 0.8);
  b.cylinder(x, y + s * 0.9, z, s * 0.26, s * 0.1, GOLD, 8);
  b.box(x, y - s * 0.4, z, s * 0.12, s * 0.42, s * 0.12, GOLD);
}

/** Balaustrada de mármore nas faces visíveis, com abertura para a escada. */
function balustrade({ b }: Ctx, y: number, w: number, d: number, h: number, gap: number): void {
  b.faces(w - 0.04, d - 0.04, (length, front) => {
    b.spread(Math.round(length / 0.17), length, (x) => {
      if (front && Math.abs(x) < gap / 2) return;
      b.box(x, y, 0, 0.034, h * 1.15, 0.034, MARBLE);
      b.lathe(x, y + h * 1.15, 0, [[0.012, 0], [0.024, 0.02], [0, 0.045]], MARBLE, 6);
    });
    const parts = front && gap ? [-1, 1] : [0];
    for (const s of parts) {
      const span = s ? (length - gap) / 2 : length;
      const x = s * (gap / 2 + span / 2);
      b.box(x, y + h * 0.75, 0, span, h * 0.18, 0.024, MARBLE);
      b.box(x, y, 0, span, h * 0.5, 0.016, tint(MARBLE, 0.86));
    }
  });
}

/** Pavilhão completo com base de pedra e telhado curvo. */
function hall(c: Ctx, w: number, d: number, h: number, roofH: number, overhang = 0.3): void {
  const { b, m } = c;
  bays(c, w, d, h);
  brackets(c, h, w, d, 0.1);
  b.curvedRoof(0, h + 0.09, 0, w + overhang, d + overhang, roofH, Math.max(0.02, (w - d) / 2 + d * 0.2), m.roof, ridgeColor(c));
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, w + 0.1, h * 0.12, d + 0.1, m.stone);
  b.at(0, h * 0.12, 0, 0, () => {
    const wide = w >= d;
    const draw = () => hall(c, wide ? w : d, wide ? d : w, h * 0.76, Math.min(w, d) * 0.46, 0.26);
    if (wide) draw();
    else {
      // O telhado acompanha o lado maior; a fachada continua em +Z.
      bays(c, w, d, h * 0.76);
      brackets(c, h * 0.76, w, d, 0.1);
      b.at(0, h * 0.76 + 0.09, 0, Math.PI / 2, () => b.curvedRoof(0, 0, 0, d + 0.26, w + 0.26, w * 0.46, (d - w) / 2 + w * 0.2, m.roof, ridgeColor(c)));
    }
    if (age >= 1) for (const s of [-1, 1]) lantern(c, s * 0.18, h * 0.56, d / 2 + 0.1, 0.08);
  });
}

function wall(c: Ctx, length: number, h: number): void {
  const { b, m } = c;
  b.masonry(0, 0, 0, length, h * 0.3, 0.12, m.stone, { block: 0.14, course: 0.07 });
  b.box(0, h * 0.3, 0, length, h * 0.7, 0.09, m.wall);
  // Capeamento de telhas em duas águas
  b.at(0, h, 0, Math.PI / 2, () => b.gable(0, 0, 0, 0.2, length + 0.02, 0.09, m.roof, { spacing: 0.07, rim: 0.02 }));
}

function flag({ b, primary, accent }: Ctx, x: number, z: number, h: number): void {
  // Estandarte vertical de borda serrilhada.
  b.cylinder(x, 0, z, 0.026, h, LACQUER, 6, 0.02);
  b.lathe(x, h, z, [[0.02, 0], [0.045, 0.05], [0, 0.15]], GOLD, 6);
  b.beam([x, h - 0.05, z], [x + 0.28, h - 0.05, z], 0.022, GOLD);
  b.box(x + 0.15, h - 0.64, z, 0.22, 0.58, 0.018, primary);
  b.box(x + 0.15, h - 0.58, z + 0.004, 0.13, 0.46, 0.018, accent);
  for (const t of [0.5, 0.36, 0.22]) {
    b.box(x + 0.15, h - 0.09 - t, z + 0.009, 0.08, 0.018, 0.018, DARK);
    b.box(x + 0.15, h - 0.12 - t, z + 0.009, 0.018, 0.085, 0.018, DARK);
  }
  for (let i = 0; i < 4; i++) b.plate([[0, 0], [0, -0.1], [0.06, -0.05]], x + 0.26, h - 0.1 - i * 0.13, z + 0.008, 0.016, accent);
}

/** Leão guardião sobre pedestal. */
function monument({ b, m }: Ctx, x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.masonry(0, 0, 0, 0.3, 0.16, 0.36, m.stone, { block: 0.1, course: 0.05 });
    b.box(0, 0.16, 0, 0.34, 0.03, 0.4, MARBLE);
    b.at(0, 0.19, 0, 0, () => {
      b.box(0, 0, -0.06, 0.2, 0.16, 0.22, BRONZE);
      b.beam([0, 0.08, -0.05], [0, 0.32, 0.06], 0.17, BRONZE);
      for (const s of [-1, 1]) b.box(s * 0.065, 0, 0.12, 0.055, 0.24, 0.06, BRONZE);
      b.addFacetedCrown(v3(0, 0.38, 0.06), 0.15, 0.14, 0.5, tint(BRONZE, 0.8));
      b.box(0, 0.32, 0.16, 0.13, 0.13, 0.1, tint(BRONZE, 1.15));
    });
  }, scale);
}

/** Paifang: portal comemorativo de três vãos. */
function pailou(c: Ctx, w: number, h: number): void {
  const { b, m, primary } = c;
  for (const x of [-0.5, -0.2, 0.2, 0.5]) {
    b.box(x * w, 0, 0, 0.09, h * 0.14, 0.13, m.stone);
    b.cylinder(x * w, h * 0.14, 0, 0.032, h * (Math.abs(x) < 0.3 ? 0.76 : 0.52), m.column, 8);
  }
  b.box(0, h * 0.62, 0, w * 0.42, h * 0.2, 0.05, primary);
  b.box(0, h * 0.67, 0.006, w * 0.22, h * 0.1, 0.05, GOLD);
  b.curvedRoof(0, h * 0.86, 0, w * 0.56, 0.26, h * 0.16, w * 0.2, m.roof, ridgeColor(c), 0.06);
  for (const s of [-1, 1]) {
    b.box(s * w * 0.35, h * 0.46, 0, w * 0.28, h * 0.12, 0.045, m.paint);
    b.curvedRoof(s * w * 0.37, h * 0.6, 0, w * 0.36, 0.22, h * 0.13, w * 0.1, m.roof, ridgeColor(c), 0.05);
  }
}

function cityCenter(c: Ctx): void {
  const { b, m, age } = c;
  // Salão da Suprema Harmonia: terraços de mármore, beiral duplo, alas e portal.
  b.masonry(0, 0, -0.14, 2.74, 0.14, 2.36, m.stone);
  b.paving(0, 0.143, 0.5, 2.6, 1.0, tint(m.stone, 1.1));
  b.steps(0, 0, 1.04, 0.62, 0.14, 0.2, 4, MARBLE);
  b.at(0, 0.14, 0, 0, () => {
    b.at(0, 0, -0.52, 0, () => {
      for (const [w, d, y] of [[2.1, 1.42, 0], [1.88, 1.2, 0.13]]) {
        b.masonry(0, y, 0, w, 0.11, d, MARBLE, { vary: 0.14 });
        b.box(0, y + 0.11, 0, w + 0.05, 0.02, d + 0.05, MARBLE);
        balustrade(c, y + 0.13, w, d, 0.07, 0.56);
      }
      b.steps(0, 0, 0.56, 0.52, 0.26, 0.4, 6, MARBLE);
      // Rampa do dragão
      b.beam([0, 0.27, 0.58], [0, 0.04, 0.94], 0.12, tint(MARBLE, 0.8));
      for (let i = 0; i < 4; i++) b.beam([-0.03, 0.29 - i * 0.055, 0.63 + i * 0.08], [0.03, 0.265 - i * 0.055, 0.665 + i * 0.08], 0.05, GOLD);
      b.at(0, 0.26, -0.06, 0, () => {
        bays(c, 1.56, 0.84, 0.5, 0.22);
        brackets(c, 0.5, 1.56, 0.84, 0.11);
        // Beiral inferior
        b.curvedRoof(0, 0.6, 0, 1.94, 1.2, 0.3, 0.56, m.roof, ridgeColor(c));
        b.at(0, 0.74, 0, 0, () => {
          b.box(0, 0, 0, 1.2, 0.18, 0.56, m.column);
          brackets(c, 0.1, 1.22, 0.58, 0.12);
          b.at(0, 0.02, 0.3, 0, () => {
            b.box(0, 0.02, 0.05, 0.2, 0.13, 0.03, [0.05, 0.12, 0.36]);
            b.box(0, 0.045, 0.056, 0.13, 0.075, 0.03, GOLD);
          });
          b.curvedRoof(0, 0.21, 0, 1.62, 0.96, 0.46, 0.46, m.roof, ridgeColor(c), 0.16);
        });
      });
    });
    // Alas laterais
    for (const s of [-1, 1]) b.at(s * 1.08, 0, 0.36, 0, () => house(c, 0.34, 0.62, 0.42));
    // Incensário de bronze
    b.lathe(0, 0, 0.66, [[0.1, 0], [0.05, 0.06], [0.12, 0.13], [0.11, 0.2], [0.06, 0.22]], BRONZE, 9);
    b.curvedRoof(0, 0.26, 0.66, 0.26, 0.26, 0.09, 0.01, BRONZE, GOLD, 0.03);
    for (const s of [-1, 1]) monument(c, s * 0.46, 0.84, 0.62);
  });
  b.at(0, 0, 1.26, 0, () => pailou(c, 0.92, 0.72));
  flag(c, 1.0, 1.2, 1.25);
  flag(c, -1.2, 1.2, 1.25);
  roundTree(b, -0.86, 1.2, 0.5, age === 0 ? LEAF : PLUM);
}

function temple(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Templo do Céu: três terraços circulares e três telhados cônicos com remate dourado.
  for (const [i, r] of [0.92, 0.78, 0.64].entries()) {
    b.cylinder(0, i * 0.1, 0, r, 0.085, tint(MARBLE, 0.94), 24);
    b.lathe(0, i * 0.1 + 0.075, 0, [[r + 0.01, 0], [r + 0.02, 0.025]], MARBLE, 24);
    for (let k = 0; k < 24; k++) {
      const angle = (k / 24) * Math.PI * 2 + 0.13;
      if (Math.abs(Math.sin(angle) - 1) < 0.06) continue;
      b.box(Math.cos(angle) * (r - 0.03), i * 0.1 + 0.1, Math.sin(angle) * (r - 0.03), 0.028, 0.07, 0.028, MARBLE);
    }
  }
  b.steps(0, 0, 0.56, 0.34, 0.3, 0.38, 7, MARBLE);
  const roofColor = age === 0 ? m.roof : ([0.03, 0.14, 0.42] as Rgb);
  b.at(0, 0.3, 0, 0, () => {
    const levels = [[0.42, 0, 0.5], [0.33, 0.66, 0.2], [0.24, 1.0, 0.18]] as const;
    for (const [i, [r, y, h]] of levels.entries()) {
      b.cylinder(0, y, 0, r, h, i ? m.column : LATTICE, 18);
      for (let k = 0; k < 12; k++) {
        const angle = ((k + 0.5) / 12) * Math.PI * 2;
        b.cylinder(Math.cos(angle) * r, y, Math.sin(angle) * r, 0.026, h, m.column, 6);
        if (i === 0) {
          b.at(0, 0, 0, (k / 12) * Math.PI * 2, () => {
            b.box(0, 0.02, r - 0.01, 0.11, 0.4, 0.02, k % 3 ? LACQUER : DARK);
            for (const t of [0.12, 0.24, 0.34]) b.box(0, t, r, 0.1, 0.012, 0.02, GOLD);
          });
        }
      }
      b.lathe(0, y + h - 0.09, 0, [[r + 0.02, 0], [r + 0.06, 0.09]], i === 1 ? primary : m.paint, 24, 1.9);
      const eave = r + 0.24 - i * 0.02;
      const rise = i === 2 ? 0.4 : 0.22;
      const top = i === 2 ? 0.05 : levels[i + 1][0] - 0.01;
      const profile = Array.from({ length: 6 }, (_, k): [number, number] => {
        const t = k / 5;
        return [eave + (top - eave) * t, rise * t ** 1.6];
      });
      b.lathe(0, y + h - 0.02, 0, [[eave, 0], [eave + 0.012, 0.03]], GOLD, 40);
      b.lathe(0, y + h + 0.01, 0, profile, roofColor, 40, 1.45);
    }
    b.lathe(0, 1.56, 0, [[0.07, 0], [0.05, 0.04], [0.085, 0.1], [0.03, 0.17], [0.045, 0.2], [0, 0.28]], GOLD, 9);
  });
  for (const s of [-1, 1]) {
    b.at(s * 0.76, 0, 0.8, 0, () => b.lathe(0, 0, 0, [[0.07, 0], [0.04, 0.05], [0.09, 0.12], [0.08, 0.17]], BRONZE, 8));
    roundTree(b, s * 0.84, -0.78, 0.6, [0.03, 0.12, 0.06]);
  }
}

function library(c: Ctx): void {
  const { b, m, age } = c;
  // Academia: pagode ao fundo, salão de leitura, portal da lua, lago e bambu.
  b.masonry(0, 0, 0, 1.82, 0.08, 1.82, m.stone);
  b.paving(0, 0.083, 0.3, 1.74, 1.1, tint(m.stone, 1.12));
  b.at(0, 0.08, 0, 0, () => {
    b.at(-0.44, 0, -0.44, 0, () => {
      b.masonry(0, 0, 0, 0.76, 0.08, 0.76, MARBLE, { vary: 0.14 });
      let y = 0.08;
      for (let i = 0; i < 5; i++) {
        const size = 0.54 - i * 0.07;
        const h = i ? 0.17 : 0.3;
        b.at(0, y, 0, 0, () => {
          b.box(0, 0, 0, size, h, size, m.wall);
          b.faces(size, size, (length) => {
            b.spread(3, length, (x) => b.box(x, 0, 0, 0.035, h, 0.035, m.column));
            for (const s of [-1, 1]) b.arch(s * length * 0.25, h * 0.12, 0, length * 0.24, h * 0.7, i ? LATTICE : DARK, m.column, 0.012);
            if (i) b.box(0, 0, 0.03, length + 0.05, 0.02, 0.07, LACQUER);
          });
          b.box(0, h - 0.045, 0, size + 0.05, 0.045, size + 0.05, m.paint);
          b.curvedRoof(0, h, 0, size + 0.26, size + 0.26, i === 4 ? 0.22 : 0.12, i === 4 ? 0.01 : size / 2 - 0.06, m.roof, ridgeColor(c), 0.08);
        });
        y += h + 0.075;
      }
      b.lathe(0, y + 0.14, 0, [[0.03, 0], [0.05, 0.05], [0.02, 0.09], [0.035, 0.13], [0, 0.26]], GOLD, 7);
    });
    b.at(0.42, 0, -0.5, 0, () => house(c, 0.72, 0.54, 0.56));
    // Lago com ponte e lótus
    b.lathe(0.4, 0, 0.3, [[0.36, 0], [0.34, 0.03]], tint(m.stone, 0.8), 11);
    b.cylinder(0.4, 0.025, 0.3, 0.3, 0.012, WATER, 11);
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      b.box(0.1 + t * 0.6, 0.02 + Math.sin(t * Math.PI) * 0.11, 0.3, 0.13, 0.03, 0.17, MARBLE);
      for (const s of [-1, 1]) b.box(0.1 + t * 0.6, 0.05 + Math.sin(t * Math.PI) * 0.11, 0.3 + s * 0.08, 0.022, 0.07, 0.022, LACQUER);
    }
    // Muro com portal da lua
    b.at(-0.42, 0, 0.62, 0, () => {
      wall(c, 0.84, 0.42);
      const disc = (r: number) => Array.from({ length: 14 }, (_, i): [number, number] => [
        Math.cos((i / 14) * Math.PI * 2) * r, Math.max(-0.17, Math.sin((i / 14) * Math.PI * 2) * r),
      ]);
      b.plate(disc(0.18), 0, 0.2, 0.075, 0.04, MARBLE);
      b.plate(disc(0.145), 0, 0.2, 0.082, 0.02, [0.14, 0.2, 0.1]);
    });
    for (const [x, z, h] of [[-0.78, 0.34, 0.66], [-0.7, 0.4, 0.8], [-0.62, 0.32, 0.6], [-0.72, 0.28, 0.72]]) {
      b.beam([x, 0, z], [x + 0.03, h, z], 0.022, [0.32, 0.46, 0.12]);
      for (let i = 0; i < 4; i++) bush(b, x + 0.03 * (i % 2 ? 1 : -1), h * (0.5 + i * 0.15), z, 0.055, [0.24, 0.44, 0.1]);
    }
    roundTree(b, 0.78, 0.66, 0.6, PLUM);
  });
  flag(c, 0.24, 0.84, age ? 1.0 : 0.9);
}

function barracks(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Guarnição murada com torre de portão (chenglou), tambor de guerra e campo de treino.
  b.paving(0, 0.012, 0, 1.8, 1.8, tint(m.stone, 1.05));
  b.at(0, 0, -0.84, 0, () => wall(c, 1.76, 0.4));
  b.at(-0.84, 0, 0, Math.PI / 2, () => wall(c, 1.76, 0.4));
  b.at(0.84, 0, 0, Math.PI / 2, () => wall(c, 1.7, 0.3));
  b.at(-0.06, 0, -0.44, 0, () => house(c, 1.2, 0.52, 0.62));
  for (const s of [-1, 1]) b.at(s * 0.64, 0, 0.84, 0, () => wall(c, 0.42, 0.3));
  b.at(0, 0, 0.74, 0, () => {
    b.masonry(0, 0, 0, 0.84, 0.42, 0.32, m.stone, { inset: 0.02, course: 0.06, block: 0.12 });
    b.at(0, 0, 0.15, 0, () => {
      b.arch(0, 0, 0, 0.22, 0.34, DARK, MARBLE, 0.03);
      for (const s of [-1, 1]) roundShield(b, s * 0.29, 0.2, 0, 0.075, primary, accent);
    });
    crown(b, 0.42, 0.84, 0.32, 0.075, m.stone);
    b.at(0, 0.42, -0.02, 0, () => hall(c, 0.6, 0.2, 0.26, 0.2, 0.24));
  });
  // Tambor de guerra
  b.at(0.48, 0, 0.18, -0.5, () => {
    for (const s of [-1, 1]) b.beam([s * 0.13, 0, 0], [s * 0.1, 0.24, 0], 0.03, WOOD);
    b.beam([0, 0.24, -0.1], [0, 0.24, 0.1], 0.22, LACQUER);
    roundShield(b, 0, 0.24, 0.09, 0.14, [0.88, 0.76, 0.54], GOLD);
  });
  spearRack(b, -0.46, 0.2, 0.3);
  // Alvos de besta
  for (const x of [-0.06, 0.14]) {
    b.box(x, 0, 0.12, 0.025, 0.24, 0.025, WOOD);
    roundShield(b, x, 0.26, 0.13, 0.07, [0.8, 0.1, 0.06], [0.86, 0.72, 0.42]);
  }
  beast(b, -0.52, 0, 0.44, 0.46, [0.3, 0.18, 0.1], { yaw: 0.7 });
  flag(c, 0.52, -0.1, 1.3);
  flag(c, -0.72, 0.62, 1.05);
  if (age >= 3) cannon(b, 0.52, 0, 0.5, 0.2, 0.9);
}

function tower(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Torre de vigia da Grande Muralha com pavilhão de beiral duplo.
  b.masonry(0, 0, 0, 0.84, 0.18, 0.84, tint(m.stone, 0.88), { inset: 0.02 });
  b.masonry(0, 0.18, 0, 0.72, 0.94, 0.72, m.stone, { inset: 0.04, course: 0.07, block: 0.14 });
  b.faces(0.68, 0.68, (_, front) => {
    if (front) b.arch(0, 0.18, 0.022, 0.18, 0.36, DARK, MARBLE, 0.03);
    b.spread(3, 0.4, (x) => b.arch(x, 0.78, -0.006, 0.09, 0.18, DARK, tint(m.stone, 1.3), 0.018));
  });
  b.at(0.345, 0, 0, Math.PI / 2, () => banner(b, 0, 0.28, 0.02, 0.2, 0.38, primary, GOLD));
  b.box(0, 1.12, 0, 0.74, 0.05, 0.74, MARBLE);
  crown(b, 1.17, 0.74, 0.74, 0.09, m.stone);
  b.at(0, 1.17, 0, 0, () => {
    bays(c, 0.44, 0.44, 0.34, 0.2);
    brackets(c, 0.34, 0.44, 0.44, 0.08);
    b.curvedRoof(0, 0.42, 0, 0.8, 0.8, 0.18, 0.14, m.roof, ridgeColor(c), 0.09);
    b.box(0, 0.54, 0, 0.3, 0.12, 0.3, m.column);
    b.curvedRoof(0, 0.66, 0, 0.6, 0.6, 0.28, 0.01, m.roof, ridgeColor(c), 0.09);
    b.at(0, 0, 0, 0, () => {
      for (const [x, z] of [[0.36, 0.36], [-0.36, 0.36], [0.36, -0.36]]) lantern(c, x, 0.3, z, 0.08);
    });
  });
  if (age >= 3) b.at(0, 1.17, 0.27, 0, () => cannon(b, 0, 0, 0, 0, 0.6));
  if (age === 2) brazier(b, 0.3, 1.17, 0.3, 0.16);
  merlons(b, 0.18, 0.4, 0.8, 0.06, m.stone);
}

/** Castelo: muralha de tijolo com torres de canto, portal de beiral duplo e o pavilhão do general. */
function castle(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Muralha larga com caminho de ronda, em talude
  const rampart = (x: number, z: number, w: number, d: number, h: number) => {
    b.masonry(x, 0, z, w, h, d, m.stone, { inset: 0.03, course: 0.07, block: 0.15 });
    b.box(x, h, z, w - 0.03, 0.03, d - 0.03, MARBLE);
    b.at(x, 0, z, 0, () => crown(b, h + 0.03, w - 0.04, d - 0.04, 0.08, m.stone, { depth: 0.05 }));
  };
  const corner = (x: number, z: number, base: number) => b.at(x, 0, z, 0, () => {
    b.masonry(0, 0, 0, 0.5, base, 0.5, m.stone, { inset: 0.03, course: 0.07, block: 0.13 });
    b.box(0, base, 0, 0.52, 0.03, 0.52, MARBLE);
    b.at(0, base + 0.03, 0, 0, () => {
      bays(c, 0.34, 0.34, 0.26, 0.16);
      brackets(c, 0.26, 0.34, 0.34, 0.07);
      b.curvedRoof(0, 0.33, 0, 0.64, 0.64, 0.26, 0.01, m.roof, ridgeColor(c), 0.09);
    });
  });
  b.masonry(0, 0, 0, 2.76, 0.08, 2.76, m.stone);
  b.paving(0, 0.085, 0, 2.6, 2.6, tint(m.stone, 1.1));
  b.at(0, 0.08, 0, 0, () => {
    rampart(0, -1.16, 2.0, 0.3, 0.6);
    rampart(-1.16, 0, 0.3, 2.0, 0.6);
    rampart(1.16, 0, 0.3, 2.0, 0.46);
    for (const s of [-1, 1]) rampart(s * 0.76, 1.16, 0.56, 0.3, 0.46);
    corner(-1.12, -1.12, 0.78);
    corner(1.12, -1.12, 0.74);
    corner(-1.12, 1.12, 0.58);
    corner(1.12, 1.12, 0.58);
    // Torre do portão
    b.at(0, 0, 1.12, 0, () => {
      b.masonry(0, 0, 0, 0.96, 0.6, 0.42, m.stone, { inset: 0.03, course: 0.07, block: 0.14 });
      b.at(0, 0, 0.2, 0, () => {
        b.arch(0, 0, 0, 0.3, 0.46, DARK, MARBLE, 0.04);
        for (const s of [-1, 1]) roundShield(b, s * 0.33, 0.26, 0, 0.085, primary, accent);
      });
      crown(b, 0.6, 0.94, 0.4, 0.08, m.stone);
      b.at(0, 0.6, -0.02, 0, () => {
        bays(c, 0.72, 0.26, 0.22, 0.18);
        brackets(c, 0.22, 0.72, 0.26, 0.07);
        b.curvedRoof(0, 0.29, 0, 0.98, 0.52, 0.14, 0.26, m.roof, ridgeColor(c), 0.08);
        b.box(0, 0.36, 0, 0.5, 0.14, 0.18, m.column);
        b.curvedRoof(0, 0.5, 0, 0.8, 0.44, 0.22, 0.24, m.roof, ridgeColor(c), 0.09);
      });
    });
    // Pavilhão do general, em três andares sobre terraço
    b.at(-0.08, 0, -0.4, 0, () => {
      b.masonry(0, 0, 0, 1.44, 0.2, 1.16, MARBLE, { vary: 0.14 });
      balustrade(c, 0.2, 1.44, 1.16, 0.07, 0.36);
      b.steps(0, 0, 0.58, 0.32, 0.2, 0.24, 4, MARBLE);
      let y = 0.2;
      for (const [i, [w, d, h]] of ([[1.06, 0.76, 0.4], [0.8, 0.54, 0.26], [0.54, 0.34, 0.22]] as const).entries()) {
        b.at(0, y, -0.02, 0, () => {
          bays(c, w, d, h, 0.2);
          brackets(c, h, w, d, 0.08);
          b.curvedRoof(0, h + 0.08, 0, w + 0.34, d + 0.34, i === 2 ? 0.32 : 0.17, i === 2 ? 0.16 : (w - d) / 2 + 0.12, m.roof, ridgeColor(c), 0.11);
        });
        y += h + 0.19;
      }
      for (const s of [-1, 1]) lantern(c, s * 0.3, 0.42, 0.5, 0.1);
    });
    // Tambor de guerra e estandartes
    b.at(0.74, 0, 0.5, -0.4, () => {
      for (const s of [-1, 1]) b.beam([s * 0.15, 0, 0], [s * 0.11, 0.28, 0], 0.035, WOOD);
      b.beam([0, 0.28, -0.12], [0, 0.28, 0.12], 0.25, LACQUER);
      roundShield(b, 0, 0.28, 0.1, 0.16, [0.88, 0.76, 0.54], GOLD);
    });
    spearRack(b, -0.72, 0.56, 0.3);
    for (const s of [-1, 1]) {
      monument(c, s * 0.34, 1.0 + 0.42, 0.5);
      flag(c, s * 0.56, 1.3, 1.2);
    }
    if (age === 2) brazier(b, 0.42, 0, 0.66, 0.24);
    if (age >= 3) for (const x of [-0.78, 0.78]) cannon(b, x, 0.49, 1.14, 0, 0.8);
  });
}

/** Palácio Imperial: a Cidade Proibida, com o Portão do Meio-Dia, o pátio de mármore e o salão do trono sob telhas amarelas. */
function palace(outer: Ctx): void {
  // O amarelo era a cor reservada ao imperador.
  const c: Ctx = outer.age ? { ...outer, m: { ...outer.m, roof: [0.66, 0.34, 0.03], trim: GOLD, wall: [0.6, 0.1, 0.06] } } : outer;
  const { b, m, primary } = c;
  b.masonry(0, 0, 0, 3.72, 0.1, 3.72, m.stone);
  b.paving(0, 0.105, 0, 3.6, 3.6, tint(m.stone, 1.18));
  b.at(0, 0.1, 0, 0, () => {
    // Muralha vermelha
    b.at(0, 0, -1.76, 0, () => wall(c, 3.5, 0.5));
    b.at(-1.76, 0, 0, Math.PI / 2, () => wall(c, 3.5, 0.5));
    b.at(1.76, 0, 0, Math.PI / 2, () => wall(c, 3.5, 0.34));
    for (const s of [-1, 1]) b.at(s * 1.32, 0, 1.7, 0, () => wall(c, 0.84, 0.34));
    // Salão do trono sobre três terraços de mármore
    b.at(0, 0, -0.8, 0, () => {
      for (const [w, d, y] of [[2.72, 1.72, 0], [2.48, 1.5, 0.13], [2.24, 1.28, 0.26]]) {
        b.masonry(0, y, 0, w, 0.11, d, MARBLE, { vary: 0.14 });
        b.box(0, y + 0.11, 0, w + 0.05, 0.02, d + 0.05, MARBLE);
        balustrade(c, y + 0.13, w, d, 0.07, 0.62);
      }
      b.steps(0, 0, 0.6, 0.58, 0.39, 0.62, 9, MARBLE);
      b.beam([0, 0.41, 0.62], [0, 0.05, 1.18], 0.14, tint(MARBLE, 0.8));
      for (let i = 0; i < 5; i++) b.beam([-0.035, 0.435 - i * 0.068, 0.68 + i * 0.105], [0.035, 0.405 - i * 0.068, 0.725 + i * 0.105], 0.055, GOLD);
      b.at(0, 0.39, -0.06, 0, () => {
        bays(c, 1.9, 0.9, 0.62, 0.21);
        brackets(c, 0.62, 1.9, 0.9, 0.13);
        b.curvedRoof(0, 0.74, 0, 2.36, 1.34, 0.36, 0.76, m.roof, ridgeColor(c));
        b.at(0, 0.94, 0, 0, () => {
          b.box(0, 0, 0, 1.52, 0.22, 0.62, m.column);
          brackets(c, 0.13, 1.54, 0.64, 0.13);
          b.at(0, 0.02, 0.34, 0, () => {
            b.box(0, 0.02, 0.05, 0.26, 0.16, 0.03, [0.05, 0.12, 0.36]);
            b.box(0, 0.05, 0.056, 0.17, 0.09, 0.03, GOLD);
          });
          b.curvedRoof(0, 0.25, 0, 1.98, 1.08, 0.54, 0.62, m.roof, ridgeColor(c), 0.18);
        });
        for (const s of [-1, 1]) for (const x of [0.36, 0.76]) lantern(c, s * x, 0.4, 0.56, 0.11);
      });
    });
    // Pavilhões laterais de dois andares
    for (const s of [-1, 1]) b.at(s * 1.36, 0, 0.66, 0, () => {
      b.masonry(0, 0, 0, 0.62, 0.1, 0.94, MARBLE, { vary: 0.14 });
      b.at(0, 0.1, 0, Math.PI / 2, () => {
        bays(c, 0.8, 0.46, 0.34, 0.2);
        brackets(c, 0.34, 0.8, 0.46, 0.08);
        b.curvedRoof(0, 0.41, 0, 1.06, 0.74, 0.16, 0.34, m.roof, ridgeColor(c), 0.09);
        b.box(0, 0.5, 0, 0.6, 0.16, 0.28, m.column);
        b.curvedRoof(0, 0.65, 0, 0.92, 0.58, 0.26, 0.28, m.roof, ridgeColor(c), 0.1);
      });
    });
    // Rio das Águas Douradas com ponte
    b.box(0, 0, 0.92, 1.36, 0.03, 0.22, MARBLE);
    b.box(0, 0.02, 0.92, 1.3, 0.02, 0.15, WATER);
    for (const x of [-0.42, 0, 0.42]) for (const s of [-1, 1]) {
      b.box(x, 0.03, 0.92, 0.2, 0.035, 0.26, MARBLE);
      b.box(x + s * 0.1, 0.05, 0.92, 0.024, 0.07, 0.28, MARBLE);
    }
    // Portão do Meio-Dia, com dois torreões
    b.at(0, 0, 1.54, 0, () => {
      b.masonry(0, 0, 0, 1.36, 0.56, 0.44, tint(m.wall, 0.95), { inset: 0.03, course: 0.07, block: 0.14 });
      b.at(0, 0, 0.21, 0, () => {
        b.arch(0, 0, 0, 0.26, 0.42, DARK, MARBLE, 0.035);
        for (const s of [-1, 1]) {
          b.arch(s * 0.34, 0, 0, 0.17, 0.32, DARK, MARBLE, 0.03);
          roundShield(b, s * 0.54, 0.3, 0, 0.075, primary, GOLD);
        }
      });
      b.box(0, 0.56, 0, 1.36, 0.03, 0.44, MARBLE);
      b.at(0, 0.59, 0, 0, () => {
        balustrade(c, 0, 1.36, 0.44, 0.06, 0);
        bays(c, 0.78, 0.26, 0.24, 0.18);
        brackets(c, 0.24, 0.78, 0.26, 0.07);
        b.curvedRoof(0, 0.31, 0, 1.06, 0.54, 0.15, 0.28, m.roof, ridgeColor(c), 0.08);
        b.box(0, 0.38, 0, 0.54, 0.14, 0.18, m.column);
        b.curvedRoof(0, 0.52, 0, 0.88, 0.46, 0.24, 0.26, m.roof, ridgeColor(c), 0.1);
        for (const s of [-1, 1]) b.at(s * 0.57, 0, 0, 0, () => {
          bays(c, 0.2, 0.2, 0.2, 0.2);
          b.curvedRoof(0, 0.2, 0, 0.42, 0.42, 0.24, 0.01, m.roof, ridgeColor(c), 0.08);
        });
      });
    });
    for (const s of [-1, 1]) {
      monument(c, s * 0.46, 0.62, 0.76);
      b.lathe(s * 0.82, 0, 0.42, [[0.1, 0], [0.05, 0.06], [0.12, 0.13], [0.11, 0.2], [0.06, 0.24]], GOLD, 9);
      roundTree(b, s * 1.5, 1.36, 0.56, PLUM);
      flag(c, s * 0.92, 1.72, 1.4);
    }
  });
}

export const china: Style = {
  palettes: [
    { wall: [0.62, 0.46, 0.27], stone: [0.42, 0.37, 0.3], trim: [0.32, 0.22, 0.12], column: [0.32, 0.17, 0.08], roof: [0.34, 0.23, 0.09], paint: [0.3, 0.2, 0.1] },
    { wall: [0.84, 0.79, 0.68], stone: [0.45, 0.45, 0.44], trim: [0.14, 0.15, 0.16], column: LACQUER, roof: [0.05, 0.06, 0.07], paint: [0.04, 0.24, 0.3] },
    { wall: [0.62, 0.12, 0.07], stone: [0.42, 0.42, 0.44], trim: [0.7, 0.5, 0.14], column: LACQUER, roof: [0.02, 0.16, 0.08], paint: [0.04, 0.2, 0.36] },
    { wall: [0.64, 0.1, 0.06], stone: [0.55, 0.54, 0.52], trim: [0.84, 0.58, 0.12], column: LACQUER, roof: [0.64, 0.28, 0.02], paint: [0.03, 0.26, 0.38] },
  ],
  crop: "rice",
  house, wall, flag, monument, column, cityCenter, temple, library, barracks, tower, castle, palace,
  villageHall(c) {
    c.b.masonry(0, 0, 0, 1.6, 0.12, 1.16, c.m.stone);
    c.b.at(0, 0.12, 0, 0, () => hall(c, 1.2, 0.74, 0.46, 0.44));
  },
  shed(c, w, d, h) {
    const { b, m } = c;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) column(c, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), h, 0.032);
    b.at(0, 0, 0, 0, () => brackets(c, h, w, d, 0.09));
    const long = Math.max(w, d);
    const short = Math.min(w, d);
    b.at(0, h + 0.08, 0, w >= d ? 0 : Math.PI / 2, () => b.curvedRoof(0, 0, 0, long + 0.24, short + 0.24, short * 0.44, (long - short) / 2 + short * 0.2, m.roof, ridgeColor(c)));
  },
  tree: ({ b, age }, x, z, scale) => roundTree(b, x, z, scale, age ? PLUM : LEAF),
};
