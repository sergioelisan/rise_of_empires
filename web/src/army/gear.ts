// Peças de equipamento: elmos, couraças, escudos e armas históricas de cada civilização.
// Convenção: a unidade olha para +X, com a mão direita em +Z e a esquerda em -Z.

import { BRONZE, DARK, GOLD, IRON, roundShield, WOOD } from "../architecture/kit";
import { QUARTER, type Builder } from "../architecture/builder";
import { tint, v3, type Rgb } from "../lowpoly";

export const STEEL: Rgb = [0.36, 0.39, 0.43];
export const LEATHER: Rgb = [0.17, 0.085, 0.04];
export const LINEN: Rgb = [0.78, 0.72, 0.6];
export const HAIR: Rgb = [0.045, 0.028, 0.02];
export const STRAW_HAT: Rgb = [0.6, 0.42, 0.14];
export const RED: Rgb = [0.52, 0.05, 0.03];

export interface Colors { primary: Rgb; accent: Rgb; metal: Rgb }

/** Bate de cabeça; a origem é a base do crânio, que vai até 0,2 com raio 0,1. */
export type Hat = (b: Builder, c: Colors) => void;

const skull = (b: Builder, color: Rgb, y = 0.09, r = 0.112) =>
  b.loftY([[y, r, r], [y + 0.07, r * 0.94, r * 0.94], [y + 0.125, r * 0.55, r * 0.55], [y + 0.14, 0.01, 0.01]], color, 9);

/** Penacho ao longo da cabeça: cerdas altas em arco. */
function crest(b: Builder, color: Rgb, y: number, height: number, across = false): void {
  b.at(0, 0, 0, across ? QUARTER : 0, () => {
    for (let i = 0; i < 6; i++) {
      const t = i / 5 - 0.5;
      const lift = -0.22 * t * t;
      b.box(t * 0.27, y + lift, 0, 0.056, height * (1 - 0.7 * t * t), 0.045, tint(color, i % 2 ? 0.82 : 1.12));
    }
  });
}
const cheeks = (b: Builder, color: Rgb) => {
  for (const s of [-1, 1]) b.box(0.05, 0.0, s * 0.092, 0.075, 0.12, 0.022, color);
};
const neckGuard = (b: Builder, color: Rgb) => b.box(-0.115, 0.03, 0, 0.055, 0.035, 0.2, color);
/** Cota ou tecido que cai do elmo sobre a nuca e os ombros. */
const aventail = (b: Builder, color: Rgb) => {
  b.loftY([[-0.06, 0.135, 0.15, -0.025], [0.03, 0.118, 0.122, -0.03], [0.11, 0.108, 0.112, -0.012]], (_, k) => tint(color, k % 2 ? 0.8 : 1.1), 10);
  // Abertura do rosto
  b.box(0.1, 0.02, 0, 0.03, 0.1, 0.105, [0.5, 0.28, 0.16]);
};
const plume = (b: Builder, x: number, y: number, z: number, height: number, color: Rgb) => {
  b.beam([x, y, z], [x - 0.03, y + height * 0.6, z], 0.04, color);
  b.beam([x - 0.03, y + height * 0.55, z], [x - 0.11, y + height, z], 0.034, tint(color, 1.2));
};
const wrap = (b: Builder, color: Rgb, stripe: Rgb, y = 0.1, r = 0.135) =>
  b.loftY([[y, r * 0.86, r * 0.86], [y + 0.035, r, r], [y + 0.08, r * 0.95, r * 0.95], [y + 0.11, r * 0.7, r * 0.7]], (row, k) => ((row + k) % 3 ? color : stripe), 10);

export const HATS = {
  none: (() => {}) as Hat,
  hair: ((b) => skull(b, HAIR, 0.085, 0.108)) as Hat,

  // Roma
  montefortino: ((b, { metal, primary }) => {
    skull(b, metal);
    cheeks(b, metal);
    neckGuard(b, metal);
    b.box(0, 0.22, 0, 0.03, 0.04, 0.03, metal);
    for (const s of [-1, 0, 1]) b.beam([0, 0.24, s * 0.01], [-0.02, 0.4, s * 0.045], 0.026, s ? primary : HAIR);
  }) as Hat,
  galea: ((b, { metal, primary }) => {
    skull(b, metal);
    b.box(0.1, 0.105, 0, 0.05, 0.025, 0.2, BRONZE);
    cheeks(b, tint(metal, 0.9));
    neckGuard(b, metal);
    b.box(0, 0.22, 0, 0.2, 0.025, 0.025, BRONZE);
    crest(b, primary, 0.24, 0.12);
  }) as Hat,
  centurion: ((b, { metal, primary }) => {
    skull(b, metal);
    b.box(0.1, 0.105, 0, 0.05, 0.025, 0.2, GOLD);
    cheeks(b, GOLD);
    neckGuard(b, metal);
    crest(b, primary, 0.23, 0.13, true);
  }) as Hat,
  bascinet: ((b, { metal, primary }) => {
    aventail(b, tint(STEEL, 0.75));
    b.loftY([[0.09, 0.118, 0.115], [0.16, 0.108, 0.105], [0.24, 0.05, 0.05, -0.02], [0.28, 0.008, 0.008, -0.03]], metal, 9);
    b.box(0.115, 0.09, 0, 0.02, 0.03, 0.17, BRONZE);
    plume(b, -0.03, 0.25, 0, 0.16, primary);
  }) as Hat,
  morion: ((b, { metal, primary }) => {
    skull(b, metal, 0.09, 0.115);
    // Aba em barco e crista
    b.loftY([[0.085, 0.19, 0.12], [0.1, 0.17, 0.13], [0.115, 0.11, 0.11]], tint(metal, 1.15), 10);
    b.beam([0.12, 0.1, 0], [0.21, 0.145, 0], 0.045, metal);
    b.beam([-0.12, 0.1, 0], [-0.21, 0.145, 0], 0.045, metal);
    b.box(0, 0.2, 0, 0.19, 0.05, 0.02, GOLD);
    plume(b, -0.1, 0.16, 0.06, 0.2, primary);
    b.beam([-0.12, 0.2, 0.06], [-0.24, 0.23, 0.06], 0.045, tint(primary, 1.25));
  }) as Hat,

  // Grécia
  petasos: ((b, { primary }) => {
    b.loftY([[0.12, 0.21, 0.21], [0.135, 0.2, 0.2], [0.14, 0.1, 0.1], [0.2, 0.08, 0.08]], STRAW_HAT, 11);
    b.loftY([[0.14, 0.104, 0.104], [0.16, 0.098, 0.098]], primary, 10);
  }) as Hat,
  pilos: ((b, { metal }) => {
    b.loftY([[0.09, 0.122, 0.122], [0.11, 0.112, 0.112], [0.2, 0.075, 0.075], [0.29, 0.008, 0.008]], metal, 9);
  }) as Hat,
  corinthian: ((b, { metal, primary }) => {
    skull(b, metal, 0.1, 0.12);
    // Máscara com fenda em T
    b.loftY([[-0.02, 0.105, 0.1], [0.1, 0.12, 0.12]], metal, 9);
    b.box(0.108, 0.075, 0, 0.028, 0.028, 0.13, DARK);
    b.box(0.108, -0.025, 0, 0.026, 0.11, 0.024, DARK);
    b.box(-0.01, 0.23, 0, 0.18, 0.02, 0.03, tint(metal, 0.7));
    crest(b, primary, 0.245, 0.14);
    b.beam([-0.13, 0.24, 0], [-0.19, 0.02, 0], 0.045, primary);
  }) as Hat,
  kranos: ((b, { metal, primary }) => {
    aventail(b, tint(STEEL, 0.8));
    b.loftY([[0.09, 0.118, 0.118], [0.17, 0.1, 0.1], [0.27, 0.02, 0.02], [0.31, 0.012, 0.012]], (_, k) => (k % 3 ? metal : GOLD), 9);
    b.beam([-0.0, 0.3, 0], [-0.13, 0.27, 0], 0.045, primary);
    b.beam([-0.12, 0.28, 0], [-0.18, 0.14, 0], 0.04, tint(primary, 0.85));
  }) as Hat,
  fez: ((b, { primary }) => {
    skull(b, HAIR, 0.05, 0.106);
    b.loftY([[0.13, 0.108, 0.108], [0.24, 0.09, 0.09]], RED, 10);
    b.beam([0, 0.245, 0], [-0.11, 0.23, 0.03], 0.02, primary);
    b.beam([-0.11, 0.24, 0.03], [-0.15, 0.03, 0.04], 0.034, primary);
  }) as Hat,

  // Egito
  wig: ((b, { primary }) => {
    b.loftY([[-0.03, 0.105, 0.135, -0.035], [0.1, 0.112, 0.122, -0.015], [0.19, 0.085, 0.09], [0.215, 0.02, 0.02]], (_, k) => tint(HAIR, k % 2 ? 1 : 2), 10);
    b.box(0.096, 0.0, 0, 0.022, 0.11, 0.12, [0.36, 0.18, 0.09]);
    b.loftY([[0.12, 0.118, 0.126, -0.01], [0.145, 0.112, 0.12, -0.008]], primary, 10);
  }) as Hat,
  nemes: ((b, { primary, accent }) => {
    b.loftY([[0.09, 0.114, 0.124], [0.17, 0.1, 0.108], [0.215, 0.03, 0.04]], (_, k) => (k % 2 ? primary : accent), 12);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0.0, -0.075 + i * 0.045, s * (0.135 - i * 0.004), 0.08, 0.045, 0.045, i % 2 ? primary : accent);
    b.box(-0.11, -0.04, 0, 0.05, 0.16, 0.16, tint(accent, 0.8));
    b.box(0.112, 0.105, 0, 0.02, 0.025, 0.2, GOLD);
    b.beam([0.115, 0.12, 0], [0.14, 0.18, 0], 0.025, GOLD);
  }) as Hat,
  khepresh: ((b, { primary }) => {
    // Coroa azul de guerra, com discos dourados e a naja
    const blue: Rgb = [0.03, 0.12, 0.4];
    b.loftY([[0.08, 0.116, 0.112], [0.16, 0.13, 0.125, -0.02], [0.25, 0.115, 0.1, -0.05], [0.28, 0.05, 0.04, -0.07]], (row, k) => (row === 1 && k % 2 ? GOLD : blue), 10);
    b.loftY([[0.075, 0.12, 0.116], [0.1, 0.12, 0.116]], primary, 10);
    b.beam([0.12, 0.1, 0], [0.15, 0.19, 0], 0.028, GOLD);
  }) as Hat,
  mamluk: ((b, { metal, primary, accent }) => {
    aventail(b, tint(STEEL, 0.75));
    b.loftY([[0.14, 0.1, 0.1], [0.22, 0.07, 0.07], [0.33, 0.006, 0.006]], (_, k) => tint(metal, k % 2 ? 0.8 : 1.15), 10);
    wrap(b, LINEN, accent, 0.09);
    b.box(0.135, 0.13, 0, 0.02, 0.055, 0.045, primary);
  }) as Hat,
  tarboosh: ((b, { primary }) => {
    b.loftY([[0.14, 0.1, 0.1], [0.26, 0.082, 0.082]], RED, 10);
    wrap(b, LINEN, primary, 0.08, 0.13);
    b.beam([0, 0.265, 0], [-0.1, 0.16, 0.05], 0.022, HAIR);
  }) as Hat,

  // Pérsia e Mesopotâmia
  assyrian: ((b, { metal, primary }) => {
    b.loftY([[0.08, 0.116, 0.116], [0.18, 0.09, 0.09], [0.33, 0.006, 0.006]], metal, 9);
    b.loftY([[0.075, 0.121, 0.121], [0.105, 0.118, 0.118]], primary, 9);
    for (const s of [-1, 1]) b.box(-0.01, 0, s * 0.108, 0.07, 0.09, 0.02, metal);
  }) as Hat,
  // Coroas dos Imperadores
  laurel: ((b, { primary }) => {
    skull(b, HAIR, 0.085, 0.108);
    for (let i = 0; i < 10; i++) {
      const a = 0.35 + (i / 9) * (Math.PI * 2 - 0.7);
      b.beam([Math.cos(a) * 0.112, 0.11, Math.sin(a) * 0.112], [Math.cos(a) * 0.125, 0.19, Math.sin(a) * 0.125], 0.042, tint(GOLD, i % 2 ? 0.85 : 1.15));
    }
    b.box(-0.13, 0.03, 0, 0.02, 0.11, 0.06, primary);
  }) as Hat,
  diadem: ((b, { primary }) => {
    skull(b, HAIR, 0.085, 0.112);
    b.loftY([[0.1, 0.12, 0.12], [0.145, 0.12, 0.12]], GOLD, 10);
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * Math.PI;
      b.beam([Math.cos(a) * 0.115, 0.13, Math.sin(a) * 0.115], [Math.cos(a) * 0.16, 0.25, Math.sin(a) * 0.16], 0.028, GOLD);
    }
    for (const s of [-1, 1]) b.beam([-0.11, 0.12, s * 0.02], [-0.19, 0.0, s * 0.05], 0.03, primary);
  }) as Hat,
  pschent: ((b) => {
    // Coroa dupla: a vermelha do Baixo Egito em volta da branca do Alto Egito
    b.loftY([[0.07, 0.118, 0.118], [0.16, 0.13, 0.13], [0.22, 0.125, 0.125]], [0.62, 0.06, 0.04], 10);
    b.beam([-0.1, 0.18, 0], [-0.13, 0.42, 0], 0.07, [0.62, 0.06, 0.04]);
    b.loftY([[0.2, 0.105, 0.105, 0.01], [0.32, 0.09, 0.09, 0], [0.42, 0.045, 0.045, -0.01], [0.47, 0.055, 0.055, -0.01], [0.5, 0.02, 0.02, -0.01]], [0.92, 0.89, 0.8], 10);
    b.beam([0.11, 0.1, 0], [0.16, 0.24, 0], 0.035, GOLD);
    for (const s of [-1, 1]) b.box(-0.02, -0.03, s * 0.105, 0.09, 0.13, 0.025, GOLD);
  }) as Hat,
  korymbos: ((b, { primary }) => {
    // Coroa sassânida: ameias de ouro e o globo de seda
    b.loftY([[0.08, 0.12, 0.12], [0.17, 0.125, 0.125]], GOLD, 10);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box(Math.cos(a) * 0.112, 0.16, Math.sin(a) * 0.112, 0.055, 0.075, 0.055, tint(GOLD, i % 2 ? 0.85 : 1.15));
    }
    b.addFacetedCrown(v3(0, 0.33, 0), 0.105, 0.115, 0.4, primary);
    b.box(0, 0.43, 0, 0.03, 0.06, 0.03, GOLD);
    for (const s of [-1, 1]) b.beam([-0.11, 0.13, s * 0.05], [-0.24, 0.0, s * 0.09], 0.036, primary);
  }) as Hat,
  mianguan: ((b, { primary }) => {
    // Tábua com fios de jade à frente e atrás
    skull(b, HAIR, 0.085, 0.11);
    b.loftY([[0.1, 0.105, 0.105], [0.23, 0.1, 0.1]], GOLD, 10);
    b.box(0.01, 0.235, 0, 0.4, 0.026, 0.23, [0.05, 0.04, 0.05]);
    b.box(0.01, 0.226, 0, 0.412, 0.012, 0.242, primary);
    for (const x of [-0.185, 0.205]) for (let i = 0; i < 5; i++) b.box(x, 0.11, (i - 2) * 0.05, 0.015, 0.12, 0.018, i % 2 ? [0.7, 0.08, 0.05] : [0.3, 0.62, 0.42]);
    b.beam([0, 0.17, -0.15], [0, 0.17, 0.15], 0.022, GOLD);
  }) as Hat,
  tiara: ((b, { primary }) => {
    b.loftY([[0.1, 0.108, 0.108], [0.27, 0.13, 0.13]], (_, k) => tint(GOLD, k % 2 ? 0.7 : 1.05), 14);
    b.loftY([[0.09, 0.112, 0.112], [0.12, 0.115, 0.115]], primary, 12);
  }) as Hat,
  felt: ((b, { primary }) => {
    // Gorro medo de feltro, com a ponta caída e abas no queixo
    b.loftY([[0.08, 0.116, 0.116], [0.17, 0.112, 0.108], [0.25, 0.07, 0.07, 0.02]], primary, 9);
    b.beam([0.02, 0.23, 0], [0.1, 0.25, 0], 0.075, tint(primary, 1.15));
    for (const s of [-1, 1]) b.box(0, -0.03, s * 0.105, 0.075, 0.13, 0.025, tint(primary, 0.85));
    b.box(-0.115, -0.05, 0, 0.03, 0.15, 0.15, tint(primary, 0.85));
  }) as Hat,
  kulahKhud: ((b, { metal, primary }) => {
    aventail(b, tint(STEEL, 0.75));
    b.loftY([[0.09, 0.12, 0.12], [0.17, 0.105, 0.105], [0.225, 0.04, 0.04]], (_, k) => (k % 3 ? metal : GOLD), 12);
    b.beam([0, 0.21, 0], [0, 0.36, 0], 0.022, GOLD);
    for (const s of [-1, 1]) plume(b, 0.07, 0.16, s * 0.08, 0.2, primary);
  }) as Hat,
  qizilbash: ((b, { primary, accent }) => {
    b.beam([0, 0.18, 0], [-0.01, 0.4, 0], 0.045, RED);
    wrap(b, LINEN, primary, 0.085, 0.15);
    wrap(b, LINEN, accent, 0.145, 0.115);
    plume(b, 0.1, 0.2, 0, 0.14, HAIR);
  }) as Hat,

  // China
  topknot: ((b, { primary }) => {
    skull(b, HAIR, 0.085, 0.108);
    b.lathe(-0.02, 0.21, 0, [[0.035, 0], [0.05, 0.035], [0.02, 0.085]], HAIR, 7);
    b.loftY([[0.1, 0.112, 0.112], [0.13, 0.11, 0.11]], primary, 9);
    b.beam([-0.02, 0.24, -0.08], [-0.02, 0.24, 0.08], 0.014, GOLD);
  }) as Hat,
  bamboo: ((b) => {
    b.loftY([[0.1, 0.24, 0.24], [0.115, 0.23, 0.23], [0.26, 0.012, 0.012]], (_, k) => tint(STRAW_HAT, k % 2 ? 0.85 : 1.1), 14);
  }) as Hat,
  han: ((b, { primary }) => {
    // Elmo de lamelas laqueadas com protetores de nuca
    b.loftY([[-0.04, 0.13, 0.135, -0.03], [0.03, 0.118, 0.122, -0.022], [0.1, 0.114, 0.116, -0.01], [0.17, 0.095, 0.095], [0.22, 0.03, 0.03]], (row, k) => tint([0.11, 0.1, 0.1], (row + k) % 2 ? 1.7 : 0.9), 11);
    b.box(0.1, 0.0, 0, 0.03, 0.105, 0.115, [0.56, 0.33, 0.2]);
    plume(b, 0, 0.21, 0, 0.13, primary);
  }) as Hat,
  ming: ((b, { metal, primary }) => {
    b.loftY([[-0.05, 0.13, 0.14, -0.03], [0.09, 0.112, 0.118, -0.012]], (_, k) => (k % 2 ? primary : GOLD), 10);
    b.box(0.1, -0.01, 0, 0.03, 0.105, 0.115, [0.56, 0.33, 0.2]);
    b.loftY([[0.085, 0.165, 0.165], [0.1, 0.15, 0.15], [0.11, 0.11, 0.11], [0.19, 0.085, 0.085], [0.25, 0.02, 0.02]], metal, 11);
    b.beam([0, 0.24, 0], [0, 0.38, 0], 0.014, GOLD);
    b.lathe(0, 0.29, 0, [[0.05, 0], [0.035, 0.05], [0, 0.07]], RED, 7);
  }) as Hat,
  qing: ((b, { primary }) => {
    b.box(-0.13, -0.24, 0, 0.03, 0.32, 0.03, HAIR); // trança
    b.loftY([[0.09, 0.175, 0.175], [0.13, 0.17, 0.17], [0.13, 0.11, 0.11]], primary, 12);
    b.loftY([[0.13, 0.16, 0.16], [0.23, 0.02, 0.02]], (_, k) => tint(RED, k % 2 ? 0.8 : 1.3), 12);
    b.lathe(0, 0.225, 0, [[0.022, 0], [0.028, 0.025], [0, 0.05]], GOLD, 6);
  }) as Hat,
  // Vikings
  spangenhelm: ((b, { metal, primary }) => {
    skull(b, metal, 0.09, 0.115);
    b.loftY([[0.085, 0.12, 0.12], [0.115, 0.118, 0.118]], BRONZE, 10);
    b.box(0, 0.12, 0, 0.21, 0.09, 0.022, BRONZE);
    // Óculos e guarda-nariz
    for (const s of [-1, 1]) b.box(0.112, 0.085, s * 0.045, 0.02, 0.026, 0.07, metal);
    b.box(0.118, 0.03, 0, 0.022, 0.09, 0.022, metal);
    aventail(b, tint(STEEL, 0.7));
    b.lathe(0, 0.225, 0, [[0.02, 0], [0.03, 0.02], [0, 0.06]], primary, 6);
  }) as Hat,
  wolf: ((b) => {
    // Pele de lobo, com o focinho sobre a testa
    const fur: Rgb = [0.2, 0.17, 0.14];
    b.loftY([[-0.08, 0.14, 0.17, -0.05], [0.08, 0.125, 0.13, -0.02], [0.2, 0.09, 0.09], [0.24, 0.03, 0.03]], (row, k) => tint(fur, (row + k) % 2 ? 0.8 : 1.2), 10);
    b.box(0.1, 0.0, 0, 0.03, 0.11, 0.12, [0.56, 0.32, 0.2]);
    b.beam([0.06, 0.18, 0], [0.19, 0.15, 0], 0.09, tint(fur, 1.3));
    b.box(0.195, 0.14, 0, 0.03, 0.03, 0.04, DARK);
    for (const s of [-1, 1]) {
      b.beam([0, 0.21, s * 0.06], [-0.02, 0.31, s * 0.075], 0.045, fur);
      b.box(0.12, 0.185, s * 0.035, 0.02, 0.018, 0.018, GOLD);
      b.box(0.15, 0.1, s * 0.03, 0.02, 0.035, 0.014, LINEN);
    }
  }) as Hat,
  ringcrown: ((b, { primary }) => {
    b.loftY([[-0.05, 0.115, 0.13, -0.03], [0.09, 0.112, 0.116], [0.2, 0.07, 0.07]], [0.42, 0.22, 0.07], 9);
    b.box(0.1, -0.0, 0, 0.03, 0.1, 0.11, [0.62, 0.38, 0.26]);
    b.loftY([[0.1, 0.122, 0.122], [0.15, 0.124, 0.124]], GOLD, 10);
    for (let i = 0; i < 6; i++) b.box(Math.cos(i * 1.047) * 0.12, 0.15, Math.sin(i * 1.047) * 0.12, 0.035, 0.06, 0.035, i % 2 ? GOLD : primary);
  }) as Hat,

  // Cartago
  phrygian: ((b, { metal, primary }) => {
    b.loftY([[0.09, 0.118, 0.116], [0.18, 0.105, 0.1], [0.27, 0.06, 0.055, 0.03], [0.3, 0.02, 0.02, 0.06]], metal, 9);
    b.box(0.105, 0.09, 0, 0.05, 0.022, 0.18, tint(metal, 1.2));
    cheeks(b, tint(metal, 0.9));
    neckGuard(b, metal);
    crest(b, primary, 0.25, 0.08);
  }) as Hat,
  sufete: ((b, { primary }) => {
    // Mitra alta púnica com faixa de ouro
    skull(b, HAIR, 0.06, 0.108);
    b.loftY([[0.09, 0.116, 0.116], [0.24, 0.1, 0.1], [0.36, 0.03, 0.03]], primary, 10);
    b.loftY([[0.09, 0.122, 0.122], [0.135, 0.12, 0.12]], GOLD, 10);
    b.beam([0.115, 0.14, 0], [0.05, 0.34, 0], 0.03, GOLD);
    b.addFacetedCrown(v3(0, 0.38, 0), 0.035, 0.035, 0, GOLD);
  }) as Hat,

  // Índia
  turban: ((b, { primary, accent }) => {
    wrap(b, primary, accent, 0.07, 0.15);
    wrap(b, primary, tint(primary, 1.25), 0.14, 0.12);
    b.box(-0.13, -0.1, 0, 0.03, 0.2, 0.07, primary);
  }) as Hat,
  mukut: ((b, { primary }) => {
    // Turbante de seda sob a coroa de joias, com a aigrette
    wrap(b, primary, LINEN, 0.07, 0.145);
    b.loftY([[0.12, 0.135, 0.135], [0.17, 0.14, 0.14]], GOLD, 10);
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.5;
      b.beam([Math.cos(a) * 0.12, 0.15, Math.sin(a) * 0.12], [Math.cos(a) * 0.13, 0.32 - Math.abs(i - 2) * 0.045, Math.sin(a) * 0.13], 0.045, tint(GOLD, i % 2 ? 0.85 : 1.15));
    }
    b.box(0.15, 0.18, 0, 0.02, 0.05, 0.04, [0.5, 0.04, 0.08]);
    plume(b, 0.03, 0.22, 0, 0.24, LINEN);
  }) as Hat,

  // Japão
  jingasa: ((b, { primary, accent }) => {
    b.loftY([[0.1, 0.23, 0.23], [0.115, 0.22, 0.22], [0.23, 0.012, 0.012]], (_, k) => tint([0.07, 0.06, 0.06], k % 2 ? 1 : 1.8), 12);
    b.box(0.13, 0.16, 0, 0.02, 0.05, 0.05, accent);
    b.box(-0.12, -0.03, 0, 0.02, 0.13, 0.16, primary);
  }) as Hat,
  kabuto: ((b, { metal, primary }) => {
    // Protetor de nuca em lamelas, máscara e o maedate em crescente
    b.loftY([[-0.06, 0.17, 0.18, -0.03], [0.0, 0.145, 0.155, -0.024], [0.09, 0.122, 0.126, -0.01]], (row, k) => tint(row ? primary : metal, k % 2 ? 0.82 : 1.1), 10);
    b.box(0.108, -0.03, 0, 0.034, 0.09, 0.13, tint(metal, 0.6));
    b.box(0.12, 0.06, 0, 0.02, 0.05, 0.12, [0.6, 0.38, 0.24]);
    b.loftY([[0.09, 0.128, 0.128], [0.17, 0.108, 0.108], [0.225, 0.03, 0.03]], (_, k) => tint(metal, k % 2 ? 0.75 : 1.15), 10);
    b.box(0.13, 0.095, 0, 0.06, 0.02, 0.17, metal);
    for (const s of [-1, 1]) {
      b.beam([0.13, 0.13, s * 0.02], [0.13, 0.24, s * 0.13], 0.034, GOLD);
      b.beam([0.13, 0.23, s * 0.125], [0.12, 0.33, s * 0.11], 0.026, GOLD);
    }
  }) as Hat,
  kanmuri: ((b, { primary }) => {
    // Gorro preto da corte, com a cauda erguida e o disco do sol
    skull(b, HAIR, 0.085, 0.11);
    b.loftY([[0.11, 0.108, 0.108], [0.18, 0.09, 0.09]], [0.03, 0.03, 0.035], 10);
    b.box(-0.05, 0.16, 0, 0.09, 0.16, 0.07, [0.03, 0.03, 0.035]);
    b.box(-0.09, 0.28, 0, 0.022, 0.26, 0.075, [0.04, 0.04, 0.05]);
    b.beam([-0.05, 0.22, -0.12], [-0.05, 0.22, 0.12], 0.018, GOLD);
    b.at(0.11, 0.26, 0, QUARTER, () => b.slab(polygon(0.06, 10), 0, 0, 0, 0.02, GOLD));
    b.beam([0.1, 0.14, 0], [0.11, 0.22, 0], 0.018, GOLD);
    b.loftY([[0.1, 0.114, 0.114], [0.125, 0.112, 0.112]], primary, 10);
  }) as Hat,

  // Mongólia
  malgai: ((b, { primary, accent }) => {
    // Gorro de aba de pele e topo pontudo
    b.loftY([[0.07, 0.135, 0.135], [0.13, 0.145, 0.145]], (_, k) => tint([0.24, 0.13, 0.06], k % 2 ? 0.8 : 1.3), 11);
    b.loftY([[0.12, 0.12, 0.12], [0.2, 0.08, 0.08], [0.29, 0.02, 0.02]], primary, 9);
    b.lathe(0, 0.28, 0, [[0.02, 0], [0.032, 0.025], [0, 0.06]], accent, 6);
    b.box(-0.12, -0.06, 0, 0.03, 0.14, 0.13, [0.24, 0.13, 0.06]);
  }) as Hat,
  mongolHelm: ((b, { metal, primary }) => {
    b.loftY([[-0.07, 0.14, 0.155, -0.025], [0.09, 0.116, 0.12, -0.01]], (row, k) => tint([0.3, 0.15, 0.07], (row + k) % 2 ? 0.8 : 1.3), 10);
    b.box(0.1, -0.01, 0, 0.03, 0.105, 0.115, [0.62, 0.4, 0.24]);
    b.loftY([[0.085, 0.124, 0.124], [0.16, 0.1, 0.1], [0.26, 0.02, 0.02]], (_, k) => (k % 3 ? metal : GOLD), 9);
    b.beam([0, 0.25, 0], [0, 0.36, 0], 0.018, GOLD);
    b.beam([0, 0.35, 0], [-0.1, 0.26, 0], 0.05, primary);
  }) as Hat,
  khanhat: ((b, { primary }) => {
    b.loftY([[0.06, 0.15, 0.15], [0.14, 0.165, 0.165]], (_, k) => tint([0.86, 0.83, 0.76], k % 2 ? 0.8 : 1.05), 11);
    b.loftY([[0.13, 0.13, 0.13], [0.22, 0.1, 0.1], [0.34, 0.03, 0.03]], (_, k) => (k % 2 ? GOLD : primary), 10);
    b.lathe(0, 0.33, 0, [[0.03, 0], [0.05, 0.035], [0.015, 0.07], [0.03, 0.09], [0, 0.14]], GOLD, 7);
    for (const s of [-1, 1]) b.beam([0.02, 0.06, s * 0.14], [0.02, -0.12, s * 0.15], 0.028, GOLD);
  }) as Hat,

  // Maias
  featherband: ((b, { primary, accent }) => {
    skull(b, HAIR, 0.085, 0.108);
    b.loftY([[0.1, 0.116, 0.116], [0.14, 0.114, 0.114]], accent, 10);
    for (let i = 0; i < 4; i++) b.beam([-0.09, 0.13, (i - 1.5) * 0.045], [-0.17, 0.32, (i - 1.5) * 0.09], 0.034, i % 2 ? primary : [0.03, 0.4, 0.2]);
  }) as Hat,
  jaguar: ((b, { primary }) => {
    const fur: Rgb = [0.66, 0.4, 0.1];
    b.loftY([[-0.04, 0.125, 0.14, -0.03], [0.08, 0.124, 0.128, -0.01], [0.19, 0.09, 0.09], [0.23, 0.03, 0.03]], (row, k) => (((row * 3 + k) % 4) ? fur : DARK), 11);
    b.box(0.1, 0.0, 0, 0.03, 0.105, 0.115, [0.46, 0.25, 0.13]);
    b.box(0.13, 0.13, 0, 0.09, 0.06, 0.11, tint(fur, 1.2));
    for (const s of [-1, 1]) {
      b.box(0.14, 0.1, s * 0.035, 0.024, 0.035, 0.016, LINEN);
      b.addFacetedCrown(v3(-0.01, 0.24, s * 0.075), 0.034, 0.04, 0, fur);
    }
    for (let i = 0; i < 5; i++) b.beam([-0.07, 0.18, (i - 2) * 0.035], [-0.17, 0.4 - Math.abs(i - 2) * 0.04, (i - 2) * 0.085], 0.036, i % 2 ? primary : [0.03, 0.42, 0.22]);
  }) as Hat,
  quetzal: ((b, { primary, accent }) => {
    // Cocar de plumas de quetzal, com a máscara de jade
    skull(b, HAIR, 0.06, 0.108);
    b.loftY([[0.09, 0.125, 0.125], [0.18, 0.13, 0.13]], [0.05, 0.45, 0.3], 10);
    b.box(0.13, 0.11, 0, 0.03, 0.08, 0.1, GOLD);
    for (const s of [-1, 1]) b.box(0.148, 0.14, s * 0.025, 0.012, 0.02, 0.02, DARK);
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 4) * 1.25;
      b.beam([-0.03, 0.16, Math.sin(a) * 0.09], [-0.1, 0.2 + Math.cos(a) * 0.36, Math.sin(a) * 0.38], 0.052, i % 3 === 0 ? accent : i % 3 === 1 ? [0.02, 0.4, 0.2] : primary);
      b.beam([-0.1, 0.18 + Math.cos(a) * 0.34, Math.sin(a) * 0.36], [-0.19, 0.18 + Math.cos(a) * 0.44, Math.sin(a) * 0.46], 0.036, [0.03, 0.5, 0.28]);
    }
  }) as Hat,

  // Mali
  kufi: ((b, { primary, accent }) => {
    b.loftY([[0.09, 0.112, 0.112], [0.18, 0.104, 0.104], [0.2, 0.06, 0.06]], (row, k) => ((row + k) % 2 ? primary : accent), 12);
  }) as Hat,
  quilted: ((b, { metal, primary, accent }) => {
    // Capacete acolchoado da cavalaria do Sahel, com pluma
    b.loftY([[-0.07, 0.135, 0.15, -0.025], [0.08, 0.124, 0.126, -0.008], [0.18, 0.1, 0.1], [0.23, 0.03, 0.03]], (_, k) => (k % 2 ? primary : tint(accent, 0.9)), 12);
    b.box(0.1, 0.0, 0, 0.03, 0.1, 0.115, [0.2, 0.1, 0.05]);
    b.loftY([[0.1, 0.13, 0.13], [0.13, 0.128, 0.128]], metal, 10);
    plume(b, 0, 0.21, 0, 0.2, LINEN);
  }) as Hat,
  mansa: ((b, { primary }) => {
    b.loftY([[0.08, 0.12, 0.12], [0.2, 0.14, 0.14], [0.24, 0.13, 0.13]], (_, k) => tint(GOLD, k % 2 ? 0.8 : 1.1), 12);
    for (let i = 0; i < 6; i++) b.lathe(Math.cos(i * 1.047) * 0.115, 0.23, Math.sin(i * 1.047) * 0.115, [[0.03, 0], [0.02, 0.05], [0, 0.1]], GOLD, 6);
    b.loftY([[0.23, 0.09, 0.09], [0.3, 0.06, 0.06], [0.33, 0.02, 0.02]], primary, 9);
    for (const s of [-1, 1]) b.beam([0.01, 0.09, s * 0.12], [0.02, -0.08, s * 0.13], 0.03, GOLD);
  }) as Hat,

  // Otomanos
  bork: ((b, { primary }) => {
    // Börk do janízaro: feltro branco dobrado para trás, com placa de latão e penacho
    b.loftY([[0.08, 0.116, 0.116], [0.13, 0.116, 0.116]], GOLD, 10);
    b.loftY([[0.13, 0.108, 0.108], [0.3, 0.1, 0.1, -0.01], [0.36, 0.09, 0.1, -0.05]], LINEN, 10);
    b.box(-0.15, 0.02, 0, 0.035, 0.34, 0.17, tint(LINEN, 0.92));
    b.box(-0.09, 0.32, 0, 0.13, 0.04, 0.17, LINEN);
    b.box(0.115, 0.1, 0, 0.022, 0.13, 0.05, GOLD);
    plume(b, 0.12, 0.2, 0, 0.24, primary);
  }) as Hat,
  chichak: ((b, { metal, primary }) => {
    aventail(b, tint(STEEL, 0.75));
    b.loftY([[0.09, 0.122, 0.122], [0.16, 0.11, 0.11], [0.32, 0.02, 0.02]], (_, k) => tint(metal, k % 2 ? 0.75 : 1.15), 12);
    b.box(0.12, 0.09, 0, 0.07, 0.018, 0.17, GOLD);
    b.box(0.13, 0.03, 0, 0.016, 0.12, 0.024, GOLD);
    b.loftY([[0.085, 0.127, 0.127], [0.105, 0.126, 0.126]], primary, 10);
    b.beam([0, 0.3, 0], [0, 0.38, 0], 0.02, GOLD);
  }) as Hat,
  kavuk: ((b, { primary }) => {
    // Grande turbante do sultão, com aigrettes
    b.loftY([[0.07, 0.13, 0.13], [0.13, 0.19, 0.19], [0.24, 0.2, 0.2], [0.32, 0.15, 0.15]], (row, k) => tint([0.9, 0.88, 0.82], (row + k) % 2 ? 0.86 : 1.05), 12);
    b.loftY([[0.31, 0.09, 0.09], [0.38, 0.07, 0.07], [0.4, 0.02, 0.02]], primary, 10);
    b.box(0.19, 0.17, 0, 0.03, 0.07, 0.06, GOLD);
    for (const z of [-0.03, 0.03]) plume(b, 0.17, 0.23, z, 0.24, [0.07, 0.06, 0.06]);
  }) as Hat,

  // Inglaterra
  kettle: ((b, { metal, primary }) => {
    skull(b, metal, 0.1, 0.112);
    b.loftY([[0.085, 0.19, 0.19], [0.1, 0.18, 0.18], [0.115, 0.112, 0.112]], tint(metal, 1.12), 12);
    b.box(0, 0.2, 0, 0.2, 0.024, 0.02, tint(metal, 0.8));
    b.loftY([[0.11, 0.115, 0.115], [0.13, 0.113, 0.113]], primary, 10);
  }) as Hat,
  hood: ((b, { primary }) => {
    b.loftY([[-0.06, 0.15, 0.17, -0.02], [0.02, 0.118, 0.122, -0.015], [0.12, 0.118, 0.118, -0.008], [0.2, 0.08, 0.08, -0.01], [0.23, 0.02, 0.02, -0.03]], (_, k) => tint(primary, k % 2 ? 0.85 : 1.08), 10);
    b.box(0.1, 0.0, 0, 0.03, 0.12, 0.115, [0.66, 0.42, 0.3]);
    b.beam([-0.06, 0.2, 0], [-0.19, 0.1, 0], 0.05, primary);
  }) as Hat,
  tricorne: ((b, { accent }) => {
    skull(b, LINEN, 0.05, 0.108);
    b.loftY([[0.12, 0.11, 0.11], [0.19, 0.09, 0.09]], [0.05, 0.045, 0.045], 9);
    for (let i = 0; i < 3; i++) {
      const [p, q] = [i * 2.094, (i + 1) * 2.094];
      const at = (a: number, y: number): [number, number, number] => [Math.cos(a) * 0.2, y, Math.sin(a) * 0.2];
      b.beam(at(p, 0.14), at(q, 0.14), 0.05, [0.06, 0.055, 0.055]);
      b.beam(at(p, 0.17), at(q, 0.17), 0.02, accent);
    }
    b.box(-0.12, -0.04, 0, 0.03, 0.12, 0.03, tint(LINEN, 0.9));
  }) as Hat,
  closedcrown: ((b) => {
    // Coroa de Santo Eduardo: arcos, cruzes e o gorro púrpura
    b.loftY([[-0.03, 0.112, 0.125, -0.03], [0.09, 0.11, 0.112]], [0.3, 0.16, 0.06], 9);
    b.box(0.1, 0.0, 0, 0.03, 0.1, 0.11, [0.66, 0.42, 0.3]);
    b.loftY([[0.12, 0.112, 0.112], [0.21, 0.1, 0.1], [0.25, 0.04, 0.04]], [0.24, 0.03, 0.16], 10);
    b.loftY([[0.09, 0.124, 0.124], [0.095, 0.132, 0.132], [0.14, 0.128, 0.128]], (row, k) => (row === 1 && k % 3 === 0 ? RED : GOLD), 12);
    for (let i = 0; i < 4; i++) {
      const [x, z] = [Math.cos(i * 1.571) * 0.125, Math.sin(i * 1.571) * 0.125];
      b.beam([x, 0.13, z], [x * 0.9, 0.24, z * 0.9], 0.03, GOLD);
      b.beam([x * 0.9, 0.235, z * 0.9], [0, 0.28, 0], 0.026, GOLD);
      b.box(x, 0.17, z, 0.05, 0.022, 0.05, GOLD);
    }
    b.addFacetedCrown(v3(0, 0.3, 0), 0.026, 0.026, 0, GOLD);
    b.box(0, 0.32, 0, 0.016, 0.06, 0.016, GOLD);
    b.box(0, 0.34, 0, 0.016, 0.016, 0.05, GOLD);
  }) as Hat,

  // Khmer
  topcloth: ((b, { primary, accent }) => {
    skull(b, HAIR, 0.085, 0.106);
    b.loftY([[0.09, 0.114, 0.114], [0.125, 0.113, 0.113]], (_, k) => (k % 2 ? primary : accent), 10);
    b.lathe(0, 0.2, 0, [[0.045, 0], [0.05, 0.03], [0.02, 0.07]], HAIR, 7);
  }) as Hat,
  lotushelm: ((b, { metal, primary }) => {
    b.loftY([[-0.02, 0.122, 0.13, -0.02], [0.09, 0.12, 0.12], [0.17, 0.1, 0.1]], metal, 10);
    b.box(0.1, 0.0, 0, 0.03, 0.1, 0.115, [0.42, 0.23, 0.12]);
    for (const [i, r] of [0.1, 0.078, 0.052].entries()) b.lathe(0, 0.16 + i * 0.05, 0, [[r, 0], [r * 1.15, 0.018], [r * 0.7, 0.055]], i % 2 ? primary : GOLD, 9);
    b.lathe(0, 0.3, 0, [[0.024, 0], [0, 0.09]], GOLD, 6);
  }) as Hat,
  mokot: ((b, { primary }) => {
    // Diadema e torre de ouro em anéis
    b.loftY([[0.07, 0.124, 0.124], [0.12, 0.13, 0.13], [0.15, 0.118, 0.118]], GOLD, 11);
    for (let i = 0; i < 5; i++) b.lathe(0, 0.14 + i * 0.058, 0, [[0.1 - i * 0.017, 0], [0.108 - i * 0.017, 0.02], [0.07 - i * 0.012, 0.06]], i % 2 ? tint(GOLD, 0.82) : GOLD, 10);
    b.lathe(0, 0.43, 0, [[0.026, 0], [0.012, 0.08], [0, 0.17]], GOLD, 6);
    for (const s of [-1, 1]) {
      b.beam([0, 0.1, s * 0.125], [-0.03, 0.27, s * 0.165], 0.04, GOLD);
      b.box(0.02, -0.02, s * 0.112, 0.03, 0.09, 0.022, GOLD);
    }
    b.box(0.13, 0.09, 0, 0.02, 0.05, 0.04, primary);
  }) as Hat,
  headcloth: ((b, { primary }) => {
    b.loftY([[0.08, 0.116, 0.116], [0.17, 0.1, 0.1], [0.215, 0.03, 0.03]], LINEN, 9);
    b.box(-0.11, -0.05, 0, 0.035, 0.17, 0.15, LINEN);
    b.loftY([[0.09, 0.12, 0.12], [0.12, 0.118, 0.118]], primary, 9);
  }) as Hat,
};
export type HatName = keyof typeof HATS;

/** Escudos centrados na mão esquerda, com a face para +X. */
export const SHIELDS = {
  scutum(b: Builder, { primary }: Colors): void {
    // Retangular e curvo, com asas, raios e umbo
    for (let i = -2; i <= 2; i++) {
      b.box(-0.018 * i * i, -0.26, i * 0.066, 0.03, 0.52, 0.068, tint(primary, 1 - Math.abs(i) * 0.06));
      for (const y of [-0.27, 0.245]) b.box(-0.018 * i * i + 0.003, y, i * 0.066, 0.034, 0.024, 0.068, GOLD);
    }
    for (const s of [-1, 1]) {
      b.box(-0.075, -0.26, s * 0.164, 0.034, 0.52, 0.018, GOLD);
      b.beam([0.012, 0.03, s * 0.035], [-0.0, 0.17, s * 0.085], 0.022, GOLD);
      b.beam([0.012, -0.03, s * 0.035], [-0.0, -0.17, s * 0.085], 0.022, GOLD);
    }
    b.box(0.016, -0.2, 0, 0.014, 0.4, 0.018, GOLD);
    b.at(0.015, 0, 0, QUARTER, () => b.plate(polygon(0.055, 8), 0, 0, 0.03, 0.04, STEEL));
  },
  kite(b: Builder, { primary, accent }: Colors): void {
    b.at(0, 0, 0, QUARTER, () => {
      const outline = (k: number): [number, number][] => [
        [0, -0.3 * k], [0.12 * k, 0.02 * k], [0.13 * k, 0.12 * k], [0.08 * k, 0.2 * k], [-0.08 * k, 0.2 * k], [-0.13 * k, 0.12 * k], [-0.12 * k, 0.02 * k],
      ];
      b.slab(outline(1), 0, 0, 0.012, 0.03, accent, tint(WOOD, 1.5));
      b.plate(outline(0.84), 0, 0, 0.02, 0.01, primary);
      b.box(0, -0.18, 0.02, 0.028, 0.34, 0.012, accent);
      b.box(0, 0.045, 0.02, 0.18, 0.028, 0.012, accent);
    });
  },
  aspis(b: Builder, { primary, accent }: Colors): void {
    b.at(0, 0, 0, QUARTER, () => {
      b.slab(polygon(0.215, 14), 0, 0, 0.0, 0.03, tint(BRONZE, 1.1), tint(WOOD, 1.5));
      b.plate(polygon(0.18, 14), 0, 0, 0.016, 0.02, primary);
      for (const s of [-1, 1]) b.beam([0, 0.12, 0.022], [s * 0.085, -0.1, 0.022], 0.032, accent);
    });
  },
  cowhide(b: Builder, { primary }: Colors): void {
    // Couro bovino malhado, de topo arredondado
    b.at(0, 0, 0, QUARTER, () => {
      const outline = (k: number): [number, number][] => [
        [-0.13 * k, -0.24 * k], [0.13 * k, -0.24 * k], [0.12 * k, 0.1 * k], [0.085 * k, 0.2 * k], [0, 0.245 * k], [-0.085 * k, 0.2 * k], [-0.12 * k, 0.1 * k],
      ];
      b.slab(outline(1), 0, 0, 0.0, 0.03, primary, tint(WOOD, 1.5));
      b.plate(outline(0.86), 0, 0, 0.01, 0.02, LINEN);
      for (const [x, y, r] of [[-0.04, 0.1, 0.05], [0.055, -0.02, 0.04], [-0.05, -0.12, 0.045]]) b.plate(polygon(r, 6), x, y, 0.016, 0.01, [0.2, 0.09, 0.04]);
    });
  },
  wicker(b: Builder, { primary, accent }: Colors): void {
    // Spara: painel alto de vime trançado com couro
    b.box(0, -0.27, 0, 0.03, 0.54, 0.29, tint(WOOD, 1.4));
    for (let i = 0; i < 7; i++) for (let k = 0; k < 4; k++) b.box(0.014, -0.25 + i * 0.072, (k - 1.5) * 0.068, 0.014, 0.062, 0.06, (i + k) % 2 ? primary : accent);
  },
  dipylon(b: Builder, { primary }: Colors): void {
    // Escudo em oito dos Imortais
    b.at(0, 0, 0, QUARTER, () => {
      for (const s of [-1, 1]) {
        b.slab(polygon(0.135, 10), 0, s * 0.115, 0.0, 0.03, GOLD, tint(WOOD, 1.5));
        b.plate(polygon(0.108, 10), 0, s * 0.115, 0.012, 0.02, primary);
      }
      roundShield(b, 0, 0, -0.015, 0.06, GOLD, tint(GOLD, 0.7));
    });
  },
  round(b: Builder, { primary, accent }: Colors): void {
    b.at(0, 0, 0, QUARTER, () => {
      b.slab(polygon(0.18, 12), 0, 0, 0.0, 0.025, GOLD, tint(WOOD, 1.5));
      b.plate(polygon(0.155, 12), 0, 0, 0.01, 0.02, primary);
      b.plate(polygon(0.09, 10), 0, 0, 0.018, 0.02, accent);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.78;
        b.plate(polygon(0.022, 6), Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.024, 0.02, GOLD);
      }
      b.plate(polygon(0.035, 6), 0, 0, 0.035, 0.03, GOLD);
    });
  },
  /** Escudo de tábuas viking, com umbo de ferro e gomos pintados. */
  planks(b: Builder, { primary, accent }: Colors): void {
    b.at(0, 0, 0, QUARTER, () => {
      b.slab(polygon(0.21, 14), 0, 0, 0, 0.026, LEATHER, tint(WOOD, 1.5));
      for (let i = 0; i < 8; i++) {
        const at = (a: number): [number, number] => [Math.cos(a) * 0.192, Math.sin(a) * 0.192];
        b.plate([[0, 0], at((i / 8) * Math.PI * 2), at(((i + 0.5) / 8) * Math.PI * 2), at(((i + 1) / 8) * Math.PI * 2)], 0, 0, 0.01, 0.008, i % 2 ? primary : accent);
      }
      b.plate(polygon(0.062, 8), 0, 0, 0.036, 0.03, STEEL);
    });
  },
  /** Chimalli: disco de mosaico com franja de plumas. */
  chimalli(b: Builder, { primary, accent }: Colors): void {
    b.at(0, 0, 0, QUARTER, () => {
      for (let i = 0; i < 7; i++) b.beam([(i - 3) * 0.045, -0.12, -0.012], [(i - 3) * 0.055, -0.34 + Math.abs(i - 3) * 0.02, -0.012], 0.036, i % 2 ? [0.03, 0.42, 0.22] : accent);
      b.slab(polygon(0.175, 12), 0, 0, 0, 0.026, GOLD, tint(WOOD, 1.5));
      b.plate(polygon(0.15, 12), 0, 0, 0.01, 0.01, primary);
      for (let i = 0; i < 6; i++) b.beam([Math.cos(i * 1.047) * 0.05, Math.sin(i * 1.047) * 0.05, 0.014], [Math.cos(i * 1.047) * 0.13, Math.sin(i * 1.047) * 0.13, 0.014], 0.03, accent);
      b.plate(polygon(0.05, 8), 0, 0, 0.024, 0.02, [0.05, 0.45, 0.3]);
    });
  },
  /** Escudo inglês em ponta, com a cruz. */
  heater(b: Builder, { primary, accent }: Colors): void {
    b.at(0, 0, 0, QUARTER, () => {
      const outline = (k: number): [number, number][] => [[0, -0.24 * k], [0.12 * k, -0.06 * k], [0.15 * k, 0.18 * k], [-0.15 * k, 0.18 * k], [-0.12 * k, -0.06 * k]];
      b.slab(outline(1), 0, 0, 0.012, 0.03, accent, tint(WOOD, 1.5));
      b.plate(outline(0.86), 0, 0, 0.02, 0.01, primary);
      b.box(0, -0.17, 0.02, 0.045, 0.32, 0.012, accent);
      b.box(0, 0.03, 0.02, 0.25, 0.045, 0.012, accent);
    });
  },
  tiger(b: Builder, { primary, accent }: Colors): void {
    // Escudo chinês com cara de tigre
    b.at(0, 0, 0, QUARTER, () => {
      const outline: [number, number][] = [[-0.11, -0.25], [0.11, -0.25], [0.13, 0.1], [0.07, 0.22], [0, 0.26], [-0.07, 0.22], [-0.13, 0.1]];
      b.slab(outline, 0, 0, 0.0, 0.03, primary, tint(WOOD, 1.5));
      for (const s of [-1, 1]) {
        b.plate(polygon(0.034, 6), s * 0.052, 0.1, 0.014, 0.02, LINEN);
        b.plate(polygon(0.016, 5), s * 0.052, 0.1, 0.02, 0.02, DARK);
        b.beam([s * 0.02, 0.15, 0.012], [s * 0.1, 0.18, 0.012], 0.022, accent);
      }
      b.box(0, -0.06, 0.008, 0.16, 0.07, 0.016, RED);
      for (const x of [-0.055, -0.018, 0.018, 0.055]) b.box(x, -0.02, 0.014, 0.02, 0.03, 0.016, LINEN);
      b.box(0, -0.2, 0.004, 0.18, 0.03, 0.016, accent);
    });
  },
};
export type ShieldName = keyof typeof SHIELDS;

export const polygon = (r: number, sides: number): [number, number][] =>
  Array.from({ length: sides }, (_, i) => [Math.cos((i / sides) * Math.PI * 2) * r, Math.sin((i / sides) * Math.PI * 2) * r]);

type Point = [number, number, number];
const path = (b: Builder, points: Point[], thick: number, color: Rgb) => {
  for (let i = 0; i + 1 < points.length; i++) b.beam(points[i], points[i + 1], thick, color);
};
const grip = (b: Builder, guard: Rgb) => {
  b.beam([-0.03, -0.06, 0], [0.01, 0.02, 0], 0.03, WOOD);
  b.box(0.012, 0.015, 0, 0.03, 0.025, 0.1, guard);
  b.box(-0.035, -0.085, 0, 0.04, 0.035, 0.04, guard);
};
const spearhead = (b: Builder, x: number, y: number, metal: Rgb, size = 1) => {
  b.at(x, y, 0, 0, () => b.lathe(0, 0, 0, [[0.018, 0], [0.042, 0.045], [0, 0.17]], metal, 4), size);
};

/** Armas com a origem na mão direita. */
export const WEAPONS = {
  spear(b: Builder, { metal, primary }: Colors): void {
    b.beam([0, -0.42, 0], [0, 0.56, 0], 0.028, tint(WOOD, 1.5));
    spearhead(b, 0, 0.55, metal);
    b.box(0, 0.5, 0, 0.042, 0.05, 0.042, primary);
  },
  /** Dória do hoplita, com contrapeso de bronze. */
  dory(b: Builder, { primary }: Colors): void {
    b.beam([-0.05, -0.42, 0], [0.09, 0.74, 0], 0.028, tint(WOOD, 1.5));
    b.at(0.09, 0, 0, 0, () => spearhead(b, 0, 0.73, BRONZE, 1.2));
    b.beam([-0.05, -0.42, 0], [-0.062, -0.5, 0], 0.036, BRONZE);
    b.box(0.0, -0.03, 0, 0.042, 0.1, 0.042, primary);
  },
  /** Lança dos Imortais, com a romã dourada na base. */
  pomegranate(b: Builder, { primary }: Colors): void {
    b.beam([0, -0.4, 0], [0, 0.62, 0], 0.028, tint(WOOD, 1.5));
    spearhead(b, 0, 0.61, GOLD, 1.1);
    b.addFacetedCrown(v3(0, -0.38, 0), 0.045, 0.05, 0, GOLD);
    b.box(0, 0.54, 0, 0.044, 0.06, 0.044, primary);
  },
  gladius(b: Builder, { metal }: Colors): void {
    grip(b, GOLD);
    b.beam([0.01, 0.03, 0], [0.25, 0.23, 0], 0.045, tint(metal, 1.4));
    b.beam([0.25, 0.23, 0], [0.31, 0.28, 0], 0.028, tint(metal, 1.5));
  },
  /** Kopis: lâmina que se curva para a frente. */
  kopis(b: Builder, { metal }: Colors): void {
    grip(b, GOLD);
    path(b, [[0.01, 0.03, 0], [0.08, 0.15, 0], [0.2, 0.24, 0], [0.32, 0.25, 0]], 0.042, tint(metal, 1.35));
  },
  /** Khopesh: a foice de guerra egípcia. */
  khopesh(b: Builder): void {
    grip(b, GOLD);
    path(b, [[0, 0.03, 0], [0.05, 0.17, 0], [0.16, 0.2, 0], [0.24, 0.28, 0], [0.22, 0.4, 0]], 0.04, tint(BRONZE, 1.25));
  },
  scimitar(b: Builder, { metal }: Colors): void {
    grip(b, GOLD);
    path(b, [[0, 0.03, 0], [0.12, 0.13, 0], [0.2, 0.27, 0], [0.21, 0.42, 0]], 0.036, tint(metal, 1.45));
  },
  jian(b: Builder, { metal, primary }: Colors): void {
    grip(b, GOLD);
    b.beam([0.01, 0.03, 0], [0.24, 0.36, 0], 0.03, tint(metal, 1.5));
    b.beam([-0.035, -0.08, 0], [-0.07, -0.2, 0], 0.024, primary);
  },
  pike(b: Builder, { metal, primary }: Colors): void {
    b.beam([-0.03, -0.44, 0], [0.08, 0.9, 0], 0.03, tint(WOOD, 1.4));
    b.at(0.08, 0, 0, 0, () => spearhead(b, 0, 0.88, metal, 1.25));
    b.plate([[0, 0], [0.2, 0.05], [0.0, 0.11]], 0.075, 0.74, 0.008, 0.016, primary);
    b.plate([[0, 0], [0, 0.11], [0.2, 0.05]].map(([x, y]) => [-x, y] as [number, number]).reverse(), -0.075, 0.74, 0.008, 0.016, primary);
  },
  /** Ji: alabarda chinesa com lâmina em crescente. */
  ji(b: Builder, { metal, primary }: Colors): void {
    b.beam([0, -0.44, 0], [0, 0.76, 0], 0.03, RED);
    spearhead(b, 0, 0.74, metal, 1.2);
    path(b, [[0.02, 0.6, 0], [0.12, 0.6, 0]], 0.022, metal);
    path(b, [[0.1, 0.5, 0], [0.15, 0.6, 0], [0.12, 0.74, 0]], 0.036, tint(metal, 1.3));
    b.lathe(0, 0.5, 0, [[0.045, 0], [0.02, 0.08]], primary, 6);
  },
  /** Alabarda italiana e pique turco compartilham a lâmina de machado. */
  halberd(b: Builder, { metal, primary }: Colors): void {
    b.beam([0, -0.44, 0], [0, 0.78, 0], 0.03, tint(WOOD, 1.4));
    spearhead(b, 0, 0.76, metal, 1.25);
    b.box(0.075, 0.57, 0, 0.12, 0.16, 0.022, tint(metal, 1.3));
    b.beam([-0.01, 0.65, 0], [-0.1, 0.62, 0], 0.03, metal);
    b.lathe(0, 0.45, 0, [[0.05, 0], [0.022, 0.09]], primary, 6);
  },
  /** Machado dinamarquês de lâmina larga. */
  daneaxe(b: Builder, { metal, primary }: Colors): void {
    b.beam([-0.04, -0.36, 0], [0.1, 0.5, 0], 0.03, tint(WOOD, 1.5));
    b.box(0.13, 0.4, 0, 0.09, 0.07, 0.026, metal);
    b.at(0.17, 0.36, 0, 0, () => b.slab([[0, 0.03], [0.09, -0.07], [0.12, 0.06], [0.09, 0.2], [0, 0.11]], 0, 0, 0.012, 0.024, tint(metal, 1.4)));
    b.beam([-0.02, -0.2, 0], [0.0, -0.08, 0], 0.042, primary);
  },
  axe(b: Builder, { metal }: Colors): void {
    b.beam([0, -0.14, 0], [0.12, 0.3, 0], 0.03, tint(WOOD, 1.5));
    b.at(0.13, 0.22, 0, 0, () => b.slab([[0, 0.02], [0.08, -0.05], [0.1, 0.05], [0.08, 0.13], [0, 0.08]], 0, 0, 0.012, 0.024, tint(metal, 1.4)));
  },
  katana(b: Builder, { metal, primary }: Colors): void {
    b.beam([-0.06, -0.12, 0], [0.01, 0.02, 0], 0.03, primary);
    b.cylinder(0.012, 0.015, 0, 0.036, 0.014, GOLD, 8);
    path(b, [[0.01, 0.03, 0], [0.1, 0.19, 0], [0.23, 0.35, 0], [0.38, 0.46, 0]], 0.026, tint(metal, 1.6));
  },
  /** Naginata: lâmina curva na ponta de uma haste. */
  naginata(b: Builder, { metal, primary }: Colors): void {
    b.beam([0, -0.44, 0], [0, 0.52, 0], 0.028, [0.12, 0.05, 0.03]);
    b.cylinder(0, 0.5, 0, 0.034, 0.03, GOLD, 8);
    path(b, [[0, 0.53, 0], [0.02, 0.68, 0], [0.09, 0.82, 0]], 0.034, tint(metal, 1.5));
    b.box(0, 0.4, 0, 0.04, 0.08, 0.04, primary);
  },
  /** Macuahuitl: clava com lâminas de obsidiana. */
  macuahuitl(b: Builder, { primary }: Colors): void {
    b.beam([-0.04, -0.1, 0], [0.04, 0.06, 0], 0.03, tint(WOOD, 1.4));
    b.beam([0.04, 0.05, 0], [0.24, 0.42, 0], 0.062, tint(WOOD, 1.9));
    for (let i = 0; i < 5; i++) {
      const [x, y] = [0.06 + i * 0.044, 0.09 + i * 0.081];
      b.beam([x - 0.035, y + 0.018, 0], [x - 0.055, y + 0.03, 0], 0.045, [0.05, 0.06, 0.07]);
      b.beam([x + 0.035, y - 0.018, 0], [x + 0.055, y - 0.03, 0], 0.045, [0.05, 0.06, 0.07]);
    }
    b.beam([-0.045, -0.11, 0], [-0.08, -0.2, 0], 0.026, primary);
  },
  /** Atlatl: propulsor com o dardo pronto para o arremesso. */
  atlatl(b: Builder, { primary, accent }: Colors): void {
    b.beam([-0.2, 0.02, 0], [0.04, 0.04, 0], 0.034, tint(WOOD, 1.3));
    b.beam([-0.22, 0.07, 0], [0.5, 0.16, 0], 0.02, tint(WOOD, 2));
    b.beam([0.49, 0.158, 0], [0.6, 0.172, 0], 0.036, [0.05, 0.06, 0.07]);
    for (const s of [-1, 1]) b.box(-0.17, 0.06, s * 0.018, 0.1, 0.045, 0.01, s > 0 ? primary : accent);
  },
  /** Arco longo de teixo, mais alto que o arqueiro. */
  longbow(b: Builder, { primary }: Colors): void {
    path(b, [[-0.06, -0.5, 0], [0.04, -0.34, 0], [0.09, -0.14, 0], [0.1, 0, 0], [0.09, 0.14, 0], [0.04, 0.34, 0], [-0.06, 0.5, 0]], 0.03, [0.5, 0.26, 0.09]);
    b.box(0.095, -0.05, 0, 0.042, 0.1, 0.042, primary);
    path(b, [[-0.06, -0.5, 0], [-0.19, 0, 0], [-0.06, 0.5, 0]], 0.009, LINEN);
    b.beam([-0.21, 0, 0], [0.28, 0, 0], 0.014, tint(WOOD, 2));
    b.beam([0.27, 0, 0], [0.35, 0, 0], 0.028, IRON);
    b.box(-0.17, -0.03, 0, 0.08, 0.06, 0.01, LINEN);
  },
  /** Dardo leve, pronto para o arremesso. */
  javelin(b: Builder, { metal, primary }: Colors): void {
    b.beam([-0.36, 0.04, 0], [0.36, 0.16, 0], 0.024, tint(WOOD, 1.7));
    b.beam([0.35, 0.158, 0], [0.47, 0.178, 0], 0.036, metal);
    b.box(-0.02, 0.075, 0, 0.09, 0.034, 0.034, primary);
  },
  musket(b: Builder, { primary, metal }: Colors): void {
    b.beam([-0.2, -0.05, 0], [-0.02, 0.02, 0], 0.062, tint(WOOD, 1.4));
    b.beam([-0.03, 0.02, 0], [0.42, 0.11, 0], 0.042, tint(WOOD, 1.4));
    b.beam([0, 0.05, 0], [0.52, 0.155, 0], 0.028, metal);
    b.beam([0.5, 0.15, 0.0], [0.68, 0.19, 0], 0.016, tint(metal, 1.6));
    for (const t of [0.35, 0.75]) b.box(0.42 * t, 0.02 + 0.1 * t, 0, 0.03, 0.065, 0.05, GOLD);
    b.beam([-0.12, -0.05, 0.02], [0.3, 0.05, 0.03], 0.014, primary);
  },
  bow(b: Builder, { primary }: Colors): void {
    // Arco recurvo na mão esquerda, com a flecha puxada até a direita
    path(b, [[-0.05, -0.36, 0], [0.05, -0.27, 0], [0.1, -0.12, 0], [0.08, 0, 0], [0.1, 0.12, 0], [0.05, 0.27, 0], [-0.05, 0.36, 0]], 0.03, tint(WOOD, 1.6));
    b.box(0.08, -0.05, 0, 0.042, 0.1, 0.042, primary);
    path(b, [[-0.05, -0.36, 0], [-0.17, 0, 0], [-0.05, 0.36, 0]], 0.009, LINEN);
    b.beam([-0.19, 0, 0], [0.24, 0, 0], 0.014, tint(WOOD, 2));
    b.beam([0.23, 0, 0], [0.3, 0, 0], 0.028, IRON);
    b.box(-0.16, -0.025, 0, 0.07, 0.05, 0.01, primary);
  },
  crossbow(b: Builder, { primary, metal }: Colors): void {
    b.beam([-0.2, -0.03, 0], [0.24, 0.03, 0], 0.05, tint(WOOD, 1.4));
    path(b, [[0.1, 0.03, -0.24], [0.2, 0.03, -0.12], [0.22, 0.03, 0], [0.2, 0.03, 0.12], [0.1, 0.03, 0.24]], 0.032, metal);
    path(b, [[0.1, 0.035, -0.24], [-0.04, 0.035, 0], [0.1, 0.035, 0.24]], 0.009, LINEN);
    b.beam([-0.04, 0.045, 0], [0.32, 0.055, 0], 0.016, tint(WOOD, 2));
    b.box(0.24, 0.0, 0, 0.03, 0.05, 0.07, primary);
  },
  /** Chu-ko-nu: besta com carregador de caixa e alavanca. */
  repeater(b: Builder, { primary, metal }: Colors): void {
    b.beam([-0.22, -0.02, 0], [0.24, 0.0, 0], 0.052, RED);
    b.box(0.03, 0.03, 0, 0.2, 0.14, 0.062, tint(WOOD, 1.5));
    b.box(0.03, 0.07, 0, 0.21, 0.025, 0.07, GOLD);
    b.box(0.03, 0.17, 0, 0.21, 0.02, 0.075, primary);
    b.beam([-0.07, 0.04, 0], [-0.16, 0.24, 0], 0.028, tint(WOOD, 1.2));
    path(b, [[0.08, 0.01, -0.26], [0.2, 0.01, -0.13], [0.22, 0.01, 0], [0.2, 0.01, 0.13], [0.08, 0.01, 0.26]], 0.034, tint(metal, 0.9));
    path(b, [[0.08, 0.015, -0.26], [-0.03, 0.015, 0], [0.08, 0.015, 0.26]], 0.009, LINEN);
    b.beam([0.1, 0.045, 0], [0.34, 0.045, 0], 0.016, IRON);
  },
  sling(b: Builder): void {
    path(b, [[0, 0, 0], [0.08, 0.15, 0.01], [0.04, 0.3, 0.02], [-0.08, 0.34, 0.03]], 0.016, tint(LEATHER, 2.4));
    b.addFacetedCrown(v3(-0.11, 0.33, 0.03), 0.045, 0.04, 0, [0.42, 0.4, 0.37]);
  },
  /** Lança de cavalaria deitada, com flâmula. */
  lance(b: Builder, { metal, primary, accent }: Colors): void {
    b.beam([-0.4, -0.08, 0], [0.68, 0.14, 0], 0.03, tint(WOOD, 1.5));
    b.beam([0.67, 0.138, 0], [0.76, 0.156, 0], 0.045, metal);
    b.beam([0.75, 0.154, 0], [0.84, 0.172, 0], 0.024, tint(metal, 1.3));
    for (const [i, color] of [primary, accent].entries()) b.box(0.51 - i * 0.012, 0.015 - i * 0.05, 0, 0.14 - i * 0.03, 0.055, 0.014, color);
  },
  sabre(b: Builder, { metal }: Colors): void {
    grip(b, GOLD);
    path(b, [[0, 0.03, 0], [0.06, 0.2, 0], [0.16, 0.36, 0], [0.29, 0.46, 0]], 0.034, tint(metal, 1.5));
  },
  /** Machado, usado para derrubar, construir e minerar. */
  tool(b: Builder, { metal }: Colors): void {
    b.beam([0, -0.2, 0], [0.07, 0.34, 0], 0.036, tint(WOOD, 1.6));
    b.beam([-0.05, 0.31, 0], [0.18, 0.28, 0], 0.052, metal);
    b.box(0.17, 0.215, 0, 0.055, 0.13, 0.026, tint(metal, 1.4));
  },
  /** Livro aberto, apoiado nas duas mãos. */
  book(b: Builder, { primary }: Colors): void {
    for (const s of [-1, 1]) {
      b.beam([-0.05, 0.02, -0.09 + s * 0.065], [0.09, 0.1, -0.09 + s * 0.065], 0.118, primary);
      b.beam([-0.062, 0.05, -0.09 + s * 0.06], [0.078, 0.13, -0.09 + s * 0.06], 0.1, s > 0 ? LINEN : tint(LINEN, 1.15));
    }
  },
  /** Vareta de quem leciona, apontada para a turma. */
  pointer(b: Builder, { accent }: Colors): void {
    b.beam([-0.06, -0.05, 0], [0.34, 0.24, -0.04], 0.026, tint(WOOD, 1.8));
    b.box(0.34, 0.22, -0.04, 0.045, 0.045, 0.045, accent);
  },
};
export type WeaponName = keyof typeof WEAPONS;
