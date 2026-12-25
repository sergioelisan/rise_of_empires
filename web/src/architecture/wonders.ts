// Maravilhas: monumentos únicos, iguais para qualquer civilização, com estandartes nas cores do dono.

import { tint, v2, v3, type Rgb } from "../lowpoly";
import { china } from "./china";
import { egito } from "./egito";
import { grecia } from "./grecia";
import { beast, brazier, BRONZE, DARK, figure, GOLD, palm, roundShield, roundTree, WATER, type Ctx, type Style } from "./kit";
import { roma } from "./roma";

const LIMESTONE: Rgb = [0.66, 0.46, 0.22];
const MARBLE: Rgb = [0.9, 0.87, 0.8];
const TERRACOTTA: Rgb = [0.56, 0.31, 0.18];

/** Reaproveita as peças de uma civilização na sua era de apogeu. */
const as = (c: Ctx, style: Style, age = 1): Ctx => ({ ...c, age, m: style.palettes[age] });

/** Pirâmide de fiadas com revestimento liso preservado no topo. */
function pyramid({ b }: Ctx, x: number, z: number, size: number, height: number, layers: number, cap: Rgb): void {
  const cased = 0.74;
  for (let i = 0; i < layers; i++) {
    const t = (i / layers) * cased;
    b.masonry(x, 0.1 + height * t, z, size * (1 - t), (height * cased) / layers, size * (1 - t), LIMESTONE, {
      course: height, block: size * 0.075, vary: 0.43,
    });
  }
  b.addPyramidRoof(v2(x, z), 0.1 + height * cased, v2(size * (1 - cased), size * (1 - cased)), height * 0.2, [0.92, 0.82, 0.6]);
  b.addPyramidRoof(v2(x, z), 0.1 + height * 0.885, v2(size * 0.095, size * 0.095), height * 0.12, cap);
}

function pyramids(c: Ctx): void {
  const { b } = c;
  const e = as(c, egito);
  b.box(0, -0.2, 0, 2.86, 0.3, 2.86, [0.72, 0.54, 0.29]);
  b.paving(0, 0.102, 0, 2.8, 2.8, [0.76, 0.58, 0.32], 0.35);
  pyramid(c, -0.34, -0.38, 2.0, 1.95, 17, GOLD);
  pyramid(c, 0.98, -0.86, 0.72, 0.68, 8, GOLD);
  pyramid(c, 1.04, -0.1, 0.52, 0.48, 7, GOLD);
  b.at(0, 0.1, 0, 0, () => {
    // Entrada, calçada processional e templo do vale
    b.at(-0.34, 0, 0.6, 0, () => {
      b.masonry(0, 0, -0.06, 0.32, 0.3, 0.2, LIMESTONE);
      b.opening(0, 0, 0.04, 0.12, 0.2, DARK, GOLD);
    });
    b.box(-0.34, 0, 0.92, 0.2, 0.025, 0.6, [0.88, 0.76, 0.52]);
    b.at(-0.86, 0, 1.08, 0, () => egito.house(e, 0.5, 0.42, 0.34));
    // Grande Esfinge
    b.at(0.56, 0, 0.74, 0.35, () => {
      b.box(0, 0, 0.1, 0.42, 0.08, 1.24, tint(LIMESTONE, 0.84));
      b.at(0, 0.08, 0, 0, () => {
        beast(b, 0, 0, 0, 1.2, tint(LIMESTONE, 1.06), { lying: true });
        b.box(0, 0.42, 0.5, 0.36, 0.28, 0.14, GOLD);
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(s * 0.155, 0.34 + i * 0.1, 0.57, 0.08, 0.05, 0.08, [0.05, 0.12, 0.42]);
        b.box(0, 0.7, 0.52, 0.25, 0.06, 0.2, GOLD);
      });
    });
    egito.monument(e, -0.04, 1.2, 1.2);
    palm(b, 1.24, 0.46, 0.72);
    palm(b, 1.2, 1.2, 0.66, -0.1);
    palm(b, -1.26, 0.74, 0.7);
    egito.flag(c, 0.22, 1.24, 1.0);
  });
}

function colossus(c: Ctx): void {
  const { b, primary } = c;
  // Hélio de Rodes sobre dois molhes, com coroa de raios e tocha.
  b.box(0, -0.2, 0, 2.86, 0.24, 2.86, tint(MARBLE, 0.62));
  b.box(0, 0.03, 0.2, 0.62, 0.025, 2.2, WATER);
  for (const s of [-1, 1]) {
    b.at(s * 0.78, 0.04, 0, 0, () => {
      b.masonry(0, 0, 0, 0.98, 0.2, 2.4, tint(MARBLE, 0.8));
      b.box(0, 0.2, 0, 1.02, 0.035, 2.44, MARBLE);
      b.masonry(s * -0.3, 0.235, 0, 0.5, 0.34, 0.62, MARBLE, { vary: 0.18 });
      b.box(s * -0.3, 0.575, 0, 0.56, 0.05, 0.68, MARBLE);
    });
  }
  const bronze: Rgb = [0.4, 0.21, 0.06];
  b.at(0, 0.66, 0, 0, () => {
    for (const s of [-1, 1]) {
      // Pés, panturrilhas, coxas
      b.box(s * 0.44, 0, 0.06, 0.18, 0.09, 0.32, bronze);
      b.beam([s * 0.44, 0.05, 0], [s * 0.32, 0.5, 0.03], 0.14, bronze);
      b.beam([s * 0.33, 0.48, 0.03], [s * 0.14, 0.95, 0], 0.18, tint(bronze, 1.08));
      b.box(s * 0.33, 0.45, 0.1, 0.17, 0.12, 0.08, tint(bronze, 1.2));
    }
    // Saiote com pregas e cinto
    b.lathe(0, 0.66, 0, [[0.38, 0], [0.33, 0.12], [0.21, 0.38]], tint(bronze, 1.1), 20, 0.6);
    b.lathe(0, 0.655, 0, [[0.385, 0], [0.37, 0.04]], GOLD, 20);
    b.lathe(0, 1.02, 0, [[0.225, 0], [0.225, 0.06]], GOLD, 12);
    // Tronco em V, peitoral e ombros
    b.lathe(0, 1.06, 0, [[0.18, 0], [0.24, 0.24], [0.28, 0.42], [0.2, 0.5], [0.08, 0.54]], bronze, 10, 0.92);
    for (const s of [-1, 1]) {
      b.box(s * 0.1, 1.36, 0.18, 0.17, 0.13, 0.08, tint(bronze, 1.18));
      b.addFacetedCrown(v3(s * 0.3, 1.5, 0), 0.12, 0.11, 0, tint(bronze, 1.1));
      for (let i = 0; i < 2; i++) b.box(s * 0.055, 1.14 + i * 0.1, 0.17, 0.09, 0.08, 0.05, tint(bronze, 1.12));
    }
    // Braço com a tocha e braço com o manto
    b.beam([0.3, 1.5, 0], [0.5, 1.78, 0.03], 0.13, bronze);
    b.beam([0.5, 1.76, 0.03], [0.46, 2.14, 0.05], 0.11, tint(bronze, 1.08));
    brazier(b, 0.46, 2.12, 0.05, 0.34);
    b.beam([-0.3, 1.5, 0], [-0.45, 1.16, 0.04], 0.13, bronze);
    b.beam([-0.45, 1.18, 0.04], [-0.36, 0.86, 0.14], 0.1, tint(bronze, 1.08));
    for (let i = 0; i < 4; i++) b.box(-0.43 + i * 0.035, 0.34 + i * 0.05, 0.05 - i * 0.02, 0.05, 0.82, 0.13, tint(primary, i % 2 ? 0.85 : 1.1));
    // Cabeça e coroa solar
    b.lathe(0, 1.58, 0, [[0.07, 0], [0.075, 0.08], [0.125, 0.13], [0.12, 0.28], [0.05, 0.35]], tint(bronze, 1.15), 10);
    b.box(0, 1.72, 0.11, 0.035, 0.07, 0.05, tint(bronze, 1.3));
    for (const s of [-1, 1]) b.box(s * 0.045, 1.79, 0.108, 0.03, 0.015, 0.02, DARK);
    b.lathe(0, 1.85, 0, [[0.135, 0], [0.135, 0.05]], GOLD, 12);
    for (let i = 0; i < 9; i++) {
      const angle = (i / 8) * Math.PI;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      b.beam([x * 0.12, 1.86 + y * 0.08, 0], [x * 0.3, 1.86 + y * 0.27, 0], 0.035, GOLD);
    }
  });
  // Barco passando entre as pernas
  b.at(0, 0.06, 0.92, 0, () => {
    b.box(0, 0.02, 0, 0.16, 0.08, 0.44, [0.34, 0.19, 0.09]);
    b.box(0, 0.05, 0.25, 0.09, 0.09, 0.1, [0.34, 0.19, 0.09]);
    b.box(0, 0.1, 0, 0.02, 0.36, 0.02, DARK);
    b.box(0, 0.22, 0.015, 0.26, 0.2, 0.015, [0.9, 0.85, 0.72]);
    b.box(0, 0.29, 0.02, 0.26, 0.05, 0.015, primary);
  });
  const g = as(c, grecia);
  b.at(0, 0.275, 0, 0, () => {
    for (const s of [-1, 1]) {
      grecia.monument(g, s * 1.08, 1.0, 0.85);
      brazier(b, s * 0.56, 0, 1.04, 0.32);
    }
    b.at(0.98, 0, -0.7, 0, () => grecia.house(g, 0.52, 0.62, 0.42));
    grecia.flag(c, -0.98, 0.5, 1.1);
  });
}

function greatLibrary(c: Ctx): void {
  const { b, primary } = c;
  const g = as(c, grecia);
  // Alexandria: templo do saber com cúpula celeste, alas e o farol ao fundo.
  b.masonry(0, -0.18, 0, 2.86, 0.3, 2.86, tint(MARBLE, 0.72));
  b.paving(0, 0.123, 0, 2.8, 2.8, tint(MARBLE, 0.88), 0.3);
  b.at(0, 0.12, 0, 0, () => {
    b.steps(0, 0, 0.62, 1.5, 0.2, 0.42, 5, MARBLE);
    b.masonry(0, 0, -0.32, 2.5, 0.2, 1.88, tint(MARBLE, 0.86));
    b.at(0, 0.2, -0.32, 0, () => {
      for (const s of [-1, 1]) {
        b.at(s * 0.86, 0, -0.04, 0, () => {
          b.masonry(0, 0, 0, 0.62, 0.74, 1.4, MARBLE, { vary: 0.14 });
          b.at(0, 0, 0.7, 0, () => {
            b.spread(3, 0.5, (x) => grecia.column(g, x, 0, 0.06, 0.74, 0.034));
            for (const x of [-0.125, 0.125]) b.opening(x, 0.2, 0, 0.09, 0.34, [0.1, 0.2, 0.34], GOLD, 0.02);
          });
          b.box(0, 0.74, 0.03, 0.7, 0.09, 1.52, MARBLE);
          b.box(0, 0.77, 0.03, 0.712, 0.03, 1.532, primary);
          b.gable(0, 0.83, 0.03, 0.74, 1.58, 0.2, [0.03, 0.12, 0.32], { front: primary, trim: MARBLE, spacing: 0.09 });
        });
      }
      b.at(1.17, 0, -0.04, Math.PI / 2, () => b.spread(5, 1.16, (x) => b.arch(x, 0.18, 0, 0.13, 0.36, [0.1, 0.2, 0.34], GOLD, 0.025)));
      // Corpo central e pórtico
      b.masonry(0, 0, -0.1, 1.2, 0.98, 1.2, MARBLE, { vary: 0.14 });
      b.at(0, 0, 0.5, 0, () => {
        b.opening(0, 0, 0, 0.28, 0.66, DARK, GOLD, 0.05);
        b.spread(6, 1.14, (x) => grecia.column(g, x, 0, 0.4, 0.9, 0.048));
        for (const x of [-0.57, 0.57]) grecia.column(g, x, 0, 0.18, 0.9, 0.048);
        b.box(0, 0.9, 0.18, 1.32, 0.08, 0.62, MARBLE);
        b.box(0, 0.98, 0.18, 1.3, 0.06, 0.6, primary);
        b.box(0, 1.04, 0.18, 1.4, 0.05, 0.7, MARBLE);
        b.gable(0, 1.09, 0.18, 1.42, 0.74, 0.34, [0.03, 0.12, 0.32], { front: primary, trim: MARBLE, spacing: 0.09 });
        // Livro aberto no frontão
        b.at(0, 1.16, 0.545, 0, () => {
          for (const s of [-1, 1]) b.plate(s > 0 ? [[0, 0], [0.13, 0.03], [0.13, 0.14], [0, 0.11]] : [[0, 0], [0, 0.11], [-0.13, 0.14], [-0.13, 0.03]], 0, 0, 0.01, 0.02, GOLD);
        });
      });
      // Tambor e cúpula estrelada
      b.at(0, 0.98, -0.14, 0, () => {
        b.lathe(0, 0, 0, [[0.6, 0], [0.6, 0.06], [0.54, 0.07], [0.54, 0.34], [0.6, 0.36], [0.6, 0.42]], MARBLE, 20, 0.95);
        for (let i = 0; i < 20; i++) b.at(0, 0.09, 0, ((i + 0.5) / 20) * Math.PI * 2, () => b.at(0, 0, 0.535, 0, () => b.arch(0, 0, 0, 0.09, 0.22, [0.1, 0.2, 0.34], GOLD, 0.015)));
        b.dome(0, 0.42, 0, 0.55, 0.52, [0.05, 0.16, 0.46], 20, 1.35);
        for (let i = 0; i < 20; i++) b.at(0, 0, 0, (i / 20) * Math.PI * 2, () => b.beam([0, 0.44, 0.55], [0, 0.72, 0.455], 0.022, GOLD));
        b.lathe(0, 0.92, 0, [[0.11, 0], [0.11, 0.12], [0.14, 0.14], [0, 0.26]], GOLD, 10);
      });
    });
    // Farol de Alexandria em três corpos
    b.at(-1.12, 0, -1.12, 0, () => {
      b.masonry(0, 0, 0, 0.42, 1.36, 0.42, MARBLE, { inset: 0.05 });
      b.box(0, 1.36, 0, 0.38, 0.05, 0.38, GOLD);
      b.cylinder(0, 1.41, 0, 0.15, 0.46, tint(MARBLE, 0.95), 8, 0.12);
      b.cylinder(0, 1.87, 0, 0.16, 0.04, GOLD, 8);
      b.cylinder(0, 1.91, 0, 0.08, 0.2, MARBLE, 8);
      brazier(b, 0, 2.08, 0, 0.3);
    });
    // Praça: escribas em pedestal, globo armilar e oliveiras
    for (const s of [-1, 1]) {
      b.box(s * 0.92, 0, 0.92, 0.26, 0.22, 0.26, MARBLE);
      figure(b, s * 0.92, 0.22, 0.92, 0.5, BRONZE);
      roundTree(b, s * 1.24, 1.22, 0.62, [0.12, 0.18, 0.06]);
    }
    b.at(0, 0, 1.18, 0, () => {
      b.cylinder(0, 0, 0, 0.12, 0.12, MARBLE, 10);
      b.dome(0, 0.2, 0, 0.09, 0.09, [0.08, 0.24, 0.5], 10);
      for (const yaw of [0, Math.PI / 2]) b.at(0, 0.24, 0, yaw, () => {
        for (let i = 0; i < 10; i++) {
          const [p, q] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
          b.beam([Math.cos(p) * 0.14, Math.sin(p) * 0.14, 0], [Math.cos(q) * 0.14, Math.sin(q) * 0.14, 0], 0.02, GOLD);
        }
      });
    });
    grecia.flag(c, 0.52, 1.22, 1.05);
  });
}

function colosseum(c: Ctx): void {
  const { b, primary, accent } = c;
  const travertine: Rgb = [0.82, 0.68, 0.48];
  b.box(0, -0.2, 0, 2.88, 0.24, 2.88, [0.58, 0.5, 0.4]);
  b.paving(0, 0.043, 0, 2.84, 2.84, [0.64, 0.56, 0.45], 0.3);
  const bays = 28;
  const [rx, rz] = [1.34, 1.16];
  const inner = 0.52;
  const at = (i: number, scale: number, y: number) => {
    const angle = (i / bays) * Math.PI * 2;
    return v3(Math.cos(angle) * rx * scale, y, Math.sin(angle) * rz * scale);
  };
  // O anel externo é baixo do lado da câmera, como na ruína real, e deixa ver a arena.
  const floors = (i: number) => {
    const angle = ((i + 0.5) / bays) * Math.PI * 2;
    const toCamera = Math.cos(angle - Math.PI / 4);
    return toCamera > 0.5 ? 2 : toCamera > 0.1 ? 3 : 4;
  };
  const H = 0.36;
  b.at(0, 0.04, 0, 0, () => {
    for (let i = 0; i < bays; i++) {
      const count = floors(i);
      const top = count * H;
      const [a0, a1] = [at(i, 1, 0), at(i + 1, 1, 0)];
      const tone = tint(travertine, i % 2 ? 0.95 : 1.02);
      const wallAt = (p: typeof a0, y: number, scale = 1) => v3(p.x * scale, y, p.z * scale);
      b.quad(wallAt(a1, 0), wallAt(a0, 0), wallAt(a0, top), wallAt(a1, top), tone);
      // Coroamento e face interna acima da arquibancada
      b.quad(wallAt(a0, top), wallAt(a0, top, 0.9), wallAt(a1, top, 0.9), wallAt(a1, top), tint(travertine, 1.12));
      b.quad(wallAt(a0, 0.4, 0.9), wallAt(a1, 0.4, 0.9), wallAt(a1, top, 0.9), wallAt(a0, top, 0.9), tint(travertine, 0.8));
      for (const [p, next] of [[a0, floors((i + bays - 1) % bays)], [a1, floors((i + 1) % bays)]] as const) {
        if (next >= count) continue;
        const cut = [wallAt(p, next * H), wallAt(p, next * H, 0.9), wallAt(p, top, 0.9), wallAt(p, top)];
        b.quad(cut[0], cut[1], cut[2], cut[3], tint(travertine, 0.72));
        b.quad(cut[3], cut[2], cut[1], cut[0], tint(travertine, 0.72));
      }
      // Arcos, meias-colunas e cornijas de cada andar
      const mid = at(i + 0.5, 1, 0);
      const width = a0.distanceTo(a1);
      const yaw = Math.atan2(a0.z - a1.z, a1.x - a0.x) + Math.PI;
      const chord = v3((a0.x + a1.x) / 2, 0, (a0.z + a1.z) / 2);
      if (mid.x + mid.z > -0.9) {
        b.at(chord.x, 0, chord.z, yaw, () => {
          for (let f = 0; f < count; f++) {
            const y = f * H;
            if (f < 3) b.arch(0, y + 0.02, 0, width * 0.52, H * 0.72, DARK, tint(travertine, 1.12), 0.028);
            else b.opening(0, y + H * 0.4, 0, width * 0.24, H * 0.28, DARK, tint(travertine, 1.1), 0.02);
            b.cylinder(-width / 2, y, 0.012, 0.028, H - 0.05, tint(travertine, 1.15), 6);
            b.box(0, y + H - 0.05, 0.012, width * 1.03, 0.05, 0.07, tint(travertine, 1.14));
            if (f === 1 && i % 2) figure(b, 0, y + 0.03, 0.03, 0.19, MARBLE);
          }
          if (count === 4) {
            b.beam([0, top - 0.06, 0.05], [0, top + 0.16, 0.05], 0.022, [0.3, 0.17, 0.08]);
            b.box(width * 0.24, top, 0.0, width * 0.4, 0.07, 0.05, tint(travertine, 1.1));
          }
        });
      }
      // Galeria interna acima da arquibancada
      if (count > 2) {
        b.at(chord.x * 0.9, 0, chord.z * 0.9, yaw + Math.PI, () => {
          for (let f = 2; f < count; f++) {
            b.arch(0, f * H + 0.03, 0, width * 0.48, H * 0.66, [0.2, 0.13, 0.08], tint(travertine, 1.05), 0.022);
            b.box(0, (f + 1) * H - 0.045, 0.01, width * 0.92, 0.045, 0.05, tint(travertine, 1.1));
          }
        });
      }
      // Arquibancada
      const rows = 7;
      for (let r = 0; r < rows; r++) {
        const [s0, s1] = [0.9 - ((0.9 - inner) * r) / rows, 0.9 - ((0.9 - inner) * (r + 1)) / rows];
        const y = 0.62 - r * 0.075;
        const aisle = i % 7 === 0;
        const color = aisle ? tint(travertine, 0.72) : r === rows - 1 ? primary : tint(MARBLE, r % 2 ? 0.8 : 0.94);
        b.quad(at(i, s0, y), at(i, s1, y), at(i + 1, s1, y), at(i + 1, s0, y), color);
        b.quad(at(i, s1, y - 0.075), at(i + 1, s1, y - 0.075), at(i + 1, s1, y), at(i, s1, y), tint(color, 0.7));
        // Público
        if (!aisle && (i * 5 + r * 3) % 4 !== 0) {
          const p = at(i + 0.3 + 0.4 * ((i + r) % 2), (s0 + s1) / 2, y);
          b.box(p.x, p.y, p.z, 0.04, 0.075, 0.04, [primary, accent, [0.8, 0.7, 0.5] as Rgb, [0.3, 0.2, 0.14] as Rgb][(i + r * 2) % 4]);
        }
      }
      // Muro do pódio e areia
      b.quad(at(i, inner, 0), at(i + 1, inner, 0), at(i + 1, inner, 0.1), at(i, inner, 0.1), [0.5, 0.12, 0.07]);
      b.tri(v3(0, 0.03, 0), at(i + 1, inner, 0.03), at(i, inner, 0.03), i % 2 ? [0.82, 0.62, 0.34] : [0.78, 0.58, 0.31]);
    }
    // Gladiadores e leão
    figure(b, -0.14, 0.03, 0.06, 0.24, primary);
    roundShield(b, -0.08, 0.13, 0.1, 0.055, accent, GOLD);
    figure(b, 0.16, 0.03, -0.08, 0.24, BRONZE);
    beast(b, 0.18, 0.03, 0.2, 0.28, [0.72, 0.46, 0.16], { yaw: -1.2 });
    const r = as(c, roma);
    roma.flag(r, 1.2, 1.2, 1.2);
    roma.flag(r, -1.24, 1.24, 1.0);
    b.at(1.24, 0, -1.2, 0, () => roma.tree(r, 0, 0, 0.8));
    b.at(-0.98, 0, 1.24, 0, () => roma.monument(r, 0, 0, 0.8));
  });
}

function terracotta(c: Ctx): void {
  const { b, primary } = c;
  const k = as(c, china, 2);
  // Mausoléu de Qin: colina funerária com pavilhão, e as fossas do exército de terracota à frente.
  b.box(0, -0.2, 0, 2.88, 0.26, 2.88, [0.46, 0.34, 0.2]);
  b.paving(0, 0.063, 0, 2.84, 2.84, [0.52, 0.42, 0.29], 0.34);
  b.at(0, 0.06, 0, 0, () => {
    b.at(0, 0, -0.74, 0, () => {
      b.masonry(0, 0, 0, 2.5, 0.24, 1.2, k.m.stone, { inset: 0.04 });
      b.masonry(0, 0.24, 0, 1.96, 0.2, 0.98, MARBLE, { vary: 0.14 });
      b.box(0, 0.44, 0, 2.02, 0.03, 1.04, MARBLE);
      b.at(0, 0.47, 0, 0, () => {
        b.box(0, 0, 0, 1.36, 0.42, 0.6, k.m.wall);
        b.faces(1.36, 0.6, (length) => {
          b.spread(Math.round(length / 0.19) + 1, length, (x) => china.column(k, x, 0, 0.09, 0.42, 0.032));
          b.spread(Math.round(length / 0.19), length - 0.2, (x) => b.arch(x, 0.03, 0, 0.1, 0.3, DARK, GOLD, 0.016));
        });
        b.box(0, 0.4, 0, 1.6, 0.08, 0.84, primary);
        b.curvedRoof(0, 0.48, 0, 1.98, 1.18, 0.26, 0.6, k.m.roof, GOLD);
        b.box(0, 0.62, 0, 1.0, 0.26, 0.42, k.m.column);
        b.faces(1.0, 0.42, (length) => b.spread(Math.round(length / 0.16), length - 0.12, (x) => b.arch(x, 0.09, 0, 0.07, 0.14, [0.8, 0.6, 0.3], GOLD, 0.012)));
        b.curvedRoof(0, 0.86, 0, 1.5, 0.9, 0.26, 0.42, k.m.roof, GOLD);
        b.box(0, 1.02, 0, 0.5, 0.22, 0.26, k.m.column);
        b.curvedRoof(0, 1.22, 0, 0.96, 0.62, 0.34, 0.2, k.m.roof, GOLD, 0.15);
      });
      b.steps(0, 0, 0.5, 0.4, 0.44, 0.34, 8, MARBLE);
    });
    // Fossas com fileiras de guerreiros
    b.box(0, 0, 0.62, 2.44, 0.05, 1.16, k.m.stone);
    b.box(0, 0.02, 0.62, 2.28, 0.036, 1.0, [0.34, 0.22, 0.12]);
    for (let lane = 0; lane < 5; lane++) {
      const z = 0.24 + lane * 0.19;
      if (lane) b.box(0, 0.03, z - 0.095, 2.28, 0.05, 0.035, [0.5, 0.36, 0.22]);
      for (let i = 0; i < 12; i++) {
        const x = -1.04 + i * 0.19;
        const tone = tint(TERRACOTTA, 0.85 + 0.3 * (((i * 7 + lane * 5) % 6) / 5));
        if (lane === 2 && i % 4 === 1) {
          beast(b, x, 0.055, z, 0.4, tone);
          continue;
        }
        b.lathe(x, 0.055, z, [[0.045, 0], [0.036, 0.07], [0.052, 0.17], [0.02, 0.2]], tone, 6, 0.86);
        b.lathe(x, 0.25, z, [[0.026, 0], [0.028, 0.045], [0.012, 0.075]], tint(tone, 1.15), 6);
        if ((i + lane) % 3 === 0) b.beam([x + 0.055, 0.06, z + 0.02], [x + 0.055, 0.42, z + 0.02], 0.012, BRONZE);
      }
    }
    for (const s of [-1, 1]) {
      china.monument(k, s * 0.4, -0.02, 0.62);
      china.flag(k, s * 1.26 - 0.12, 1.3, 1.1);
      roundTree(b, s * 1.26, -0.06, 0.6, [0.08, 0.24, 0.12]);
    }
  });
}

export function buildWonder(c: Ctx, id: string): void {
  switch (id) {
    case "pyramids": return pyramids(c);
    case "colossus": return colossus(c);
    case "great_library": return greatLibrary(c);
    case "colosseum": return colosseum(c);
    default: return terracotta(c);
  }
}
