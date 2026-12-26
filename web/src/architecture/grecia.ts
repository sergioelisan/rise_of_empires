// Grécia: mármore branco, ordens dórica e jônica, frontões, acrotérios e azul egeu.

import { tint, type Rgb } from "../lowpoly";
import { beast, brazier, BRONZE, bush, cannon, crown, DARK, figure, GOLD, merlons, roundShield, roundTree, spearRack, WOOD, type Ctx, type Style } from "./kit";

const OLIVE: Rgb = [0.12, 0.18, 0.06];
const BLACK: Rgb = [0.06, 0.05, 0.05];

/** Coluna dórica canelada; na Antiguidade, a coluna minoica vermelha que afina para baixo. */
function column({ b, m, age }: Ctx, x: number, y: number, z: number, h: number, r: number): void {
  if (age === 0) {
    b.lathe(x, y, z, [[r * 0.75, 0], [r * 1.05, h * 0.86]], m.column, 8, 0.85);
    b.lathe(x, y + h * 0.86, z, [[r * 1.1, 0], [r * 1.5, h * 0.05], [r * 1.2, h * 0.09]], BLACK, 8);
  } else {
    b.lathe(x, y, z, [[r * 1.12, 0], [r * 1.06, h * 0.4], [r * 0.82, h * 0.88]], m.column, 12, 0.78);
    b.lathe(x, y + h * 0.88, z, [[r * 0.86, 0], [r * 1.4, h * 0.06]], m.trim, 10);
  }
  b.box(x, y + h * 0.94, z, r * 2.9, h * 0.06, r * 2.9, m.trim);
}

/** Arquitrave lisa, friso de tríglifos azuis e métopas, cornija. */
function entablature({ b, m, accent, primary }: Ctx, y: number, w: number, d: number, h: number): void {
  b.box(0, y, 0, w, h * 0.38, d, m.trim);
  b.box(0, y + h * 0.36, 0, w + 0.02, h * 0.06, d + 0.02, primary);
  b.box(0, y + h * 0.42, 0, w * 0.985, h * 0.36, d * 0.985, tint(accent, 0.86));
  b.faces(w, d, (length) => {
    b.spread(Math.round(length / 0.13), length - 0.05, (x) => {
      for (const s of [-1, 0, 1]) b.box(x + s * 0.017, y + h * 0.42, 0, 0.012, h * 0.36, 0.022, m.paint);
    });
  });
  b.box(0, y + h * 0.78, 0, w + 0.08, h * 0.22, d + 0.08, m.trim);
}

/** Faixa de meandro sobre as faces visíveis. */
function meander({ b, m }: Ctx, y: number, w: number, d: number, size: number): void {
  b.faces(w, d, (length) => {
    const count = Math.floor(length / (size * 1.5));
    b.spread(count, length - size * 1.6, (x) => {
      b.box(x, y, 0, size, size * 0.22, 0.018, m.paint);
      b.box(x - size * 0.4, y, 0, size * 0.22, size, 0.018, m.paint);
      b.box(x, y + size * 0.8, 0, size * 1.4, size * 0.22, 0.018, m.paint);
      b.box(x + size * 0.12, y + size * 0.4, 0, size * 0.5, size * 0.2, 0.018, m.paint);
    });
  });
}

function acroteria({ b }: Ctx, w: number, y: number, h: number, z: number, size: number): void {
  for (const [x, lift] of [[-w / 2, 0], [0, h], [w / 2, 0]]) {
    b.lathe(x, y + lift, z, [[size * 0.35, 0], [size * 0.2, size * 0.25], [size * 0.5, size * 0.6], [0, size]], GOLD, 6);
  }
}

function stylobate({ b, m }: Ctx, w: number, d: number, h: number): void {
  for (let i = 0; i < 3; i++) {
    b.masonry(0, (h * i) / 3, 0, w - i * 0.1, h / 3, d - i * 0.1, tint(m.stone, 1 + i * 0.05), { course: 0.2, vary: 0.18 });
  }
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  b.masonry(0, 0, 0, w + 0.06, h * 0.1, d + 0.06, m.stone);
  b.masonry(0, h * 0.1, 0, w, h * 0.9, d, m.wall, { vary: age === 1 ? 0.07 : 0.1 });
  if (age === 2) {
    // Aparelho bizantino: fiadas de tijolo entre as de pedra.
    for (const t of [0.3, 0.52, 0.74]) b.box(0, h * t, 0, w + 0.008, 0.028, d + 0.008, [0.58, 0.2, 0.1]);
  }
  meander(c, h * 0.86, w, d, 0.055);
  b.faces(w, d, (length, front) => {
    const count = Math.max(1, Math.floor(length / 0.36));
    b.spread(count, (count - 1) * 0.32, (x) => {
      if (front && Math.abs(x) < 0.16) return;
      b.opening(x, h * 0.46, 0, 0.1, h * 0.24, DARK, m.trim, 0.022);
      for (const s of [-1, 1]) b.box(x + s * 0.09, h * 0.46, 0.01, 0.055, h * 0.24, 0.03, m.paint);
    });
    if (!front) return;
    b.opening(0, 0, 0, 0.17, Math.min(0.42, h * 0.66), DARK, m.trim, 0.035);
    b.box(0.045, 0, 0.02, 0.075, Math.min(0.4, h * 0.64), 0.03, m.paint);
  });
  b.box(0, h, 0, w + 0.07, 0.035, d + 0.07, m.trim);
  const roof = () => {
    b.gable(0, 0, 0, w + 0.16, d + 0.16, w * 0.21, m.roof, { front: m.wall, trim: m.trim, spacing: age ? 0.09 : 0, rim: 0.035 });
    acroteria(c, w + 0.1, 0.02, w * 0.21, d / 2 + 0.05, 0.1);
  };
  if (w <= d * 1.25) b.at(0, h + 0.035, 0, 0, roof);
  else b.at(0, h + 0.035, 0, Math.PI / 2, () => {
    b.gable(0, 0, 0, d + 0.16, w + 0.16, d * 0.24, m.roof, { front: m.wall, trim: m.trim, spacing: age ? 0.09 : 0, rim: 0.035 });
    acroteria(c, d + 0.1, 0.02, d * 0.24, w / 2 + 0.05, 0.1);
  });
}

/** Pórtico coberto ao longo de X, aberto para +Z. */
function stoa(c: Ctx, w: number, d: number, h: number, columns: number): void {
  const { b, m } = c;
  b.masonry(0, 0, -d * 0.3, w, h, d * 0.4, m.wall, { vary: 0.13 });
  b.box(0, 0.12, -d * 0.09, w - 0.04, h * 0.5, 0.02, m.paint);
  b.spread(columns, w - 0.1, (x) => column(c, x, 0, d / 2 - 0.06, h, 0.036));
  b.at(0, 0, 0, 0, () => entablature(c, h, w, d, 0.13));
}

function flag({ b, primary, accent }: Ctx, x: number, z: number, h: number): void {
  b.cylinder(x, 0, z, 0.024, h, tint(WOOD, 1.3), 6, 0.018);
  b.lathe(x, h, z, [[0.035, 0], [0.05, 0.04], [0, 0.13]], GOLD, 6);
  b.beam([x - 0.02, h - 0.06, z + 0.02], [x + 0.36, h - 0.06, z + 0.02], 0.024, GOLD);
  // Pano com o lambda dos hoplitas e barra de meandro
  b.box(x + 0.18, h - 0.46, z + 0.02, 0.3, 0.4, 0.018, primary);
  for (const y of [0.44, 0.12]) b.box(x + 0.18, h - y, z + 0.024, 0.3, 0.025, 0.02, accent);
  for (let i = 0; i < 5; i++) b.box(x + 0.07 + i * 0.055, h - 0.41, z + 0.024, 0.03, 0.03, 0.02, accent);
  for (const s of [-1, 1]) b.beam([x + 0.18, h - 0.14, z + 0.032], [x + 0.18 + s * 0.08, h - 0.35, z + 0.032], 0.028, accent);
}

function monument({ b, m }: Ctx, x: number, z: number, scale: number): void {
  b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0, 0, 0.16, 0.05, m.stone, 10);
    b.cylinder(0, 0.05, 0, 0.12, 0.2, m.trim, 10, 0.11);
    b.cylinder(0, 0.25, 0, 0.14, 0.03, m.trim, 10);
    figure(b, 0, 0.28, 0, 0.42, tint(m.trim, 1.05));
  }, scale);
}

/** Atena Prômaco: bronze dourado, lança, escudo e elmo. */
function athena({ b, m, primary }: Ctx, x: number, z: number, h: number): void {
  b.at(x, 0, z, 0, () => {
    b.masonry(0, 0, 0, 0.42, 0.1, 0.42, m.stone);
    b.masonry(0, 0.1, 0, 0.3, 0.22, 0.3, m.trim, { vary: 0.14 });
    b.box(0, 0.32, 0, 0.35, 0.035, 0.35, m.paint);
    figure(b, 0, 0.355, 0, h, GOLD);
    b.beam([0.22 * h, 0.36, 0.12 * h], [0.24 * h, 0.4 + h * 1.25, 0.1 * h], 0.025, BRONZE);
    b.box(0, 0.355 + h * 0.97, -0.02, 0.035, 0.1, 0.16 * h, primary);
    b.at(-0.24 * h, 0.355, 0.1 * h, 0, () => roundShield(b, 0, h * 0.24, 0, h * 0.17, primary, GOLD));
  });
}

function cityCenter(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Ágora sobre terraço: estoa de dois andares, templo, tholos e Atena no centro.
  b.masonry(0, 0, -0.12, 2.7, 0.18, 2.36, m.stone);
  b.paving(0, 0.183, -0.05, 2.6, 2.1, tint(m.trim, 0.86));
  b.steps(0.1, 0, 1.06, 1.1, 0.18, 0.26, 4, m.trim);
  b.at(0, 0.18, 0, 0, () => {
    // Estoa ao fundo
    b.at(0.1, 0, -0.95, 0, () => {
      stoa(c, 2.3, 0.6, 0.56, 10);
      b.at(0, 0.69, 0, 0, () => stoa(c, 2.3, 0.56, 0.42, 10));
      b.at(0, 1.24, 0, Math.PI / 2, () => {
        b.gable(0, 0, 0, 0.72, 2.44, 0.24, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 });
        acroteria(c, 0.66, 0.03, 0.24, 1.2, 0.15);
      });
    });
    // Bouleutério com frontão dando para a praça
    b.at(-0.88, 0, -0.12, 0, () => {
      stylobate(c, 0.86, 1.02, 0.1);
      b.at(0, 0.1, 0, 0, () => {
        b.masonry(0, 0, -0.1, 0.58, 0.66, 0.66, m.wall, { vary: 0.13 });
        b.at(0, 0, 0.23, 0, () => b.opening(0, 0, 0, 0.18, 0.44, DARK, m.trim));
        b.spread(4, 0.6, (x) => column(c, x, 0, 0.38, 0.66, 0.04));
        for (const z of [-0.36, -0.11, 0.14]) for (const s of [-1, 1]) column(c, s * 0.3, 0, z, 0.66, 0.04);
        entablature(c, 0.66, 0.74, 0.9, 0.14);
        b.gable(0, 0.8, 0, 0.84, 1.0, 0.24, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 });
        acroteria(c, 0.8, 0.83, 0.24, 0.47, 0.14);
        for (const [x, h] of [[-0.14, 0.09], [0, 0.15], [0.14, 0.09]]) figure(b, x, 0.82, 0.51, h, GOLD);
      });
    });
    // Tholos
    b.at(0.92, 0, 0.0, 0, () => {
      b.cylinder(0, 0, 0, 0.42, 0.05, m.stone, 16);
      b.cylinder(0, 0.05, 0, 0.38, 0.04, m.trim, 16);
      b.cylinder(0, 0.09, 0, 0.22, 0.54, m.wall, 14);
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 + 0.3;
        column(c, Math.cos(angle) * 0.32, 0.09, Math.sin(angle) * 0.32, 0.54, 0.032);
      }
      b.lathe(0, 0.63, 0, [[0.36, 0], [0.36, 0.05], [0.35, 0.05], [0.35, 0.09], [0.4, 0.1], [0.4, 0.13]], m.trim, 16);
      b.lathe(0, 0.685, 0, [[0.356, 0], [0.356, 0.035]], primary, 16);
      if (age >= 2) b.dome(0, 0.76, 0, 0.36, 0.34, age === 3 ? m.paint : m.roof, 16, 0.88);
      else b.lathe(0, 0.76, 0, [[0.42, 0], [0.2, 0.17], [0, 0.3]], m.roof, 18, 0.8);
      b.lathe(0, 1.04, 0, [[0.05, 0], [0.03, 0.05], [0.06, 0.1], [0, 0.18]], GOLD, 6);
    });
    athena(c, 0.12, 0.16, 0.74);
  });
  b.at(0, 0.18, 0, 0, () => {
    roundTree(b, 1.08, 0.72, 0.75, OLIVE);
    roundTree(b, -1.14, 0.74, 0.62, OLIVE);
  });
  for (const s of [-1, 1]) brazier(b, 0.1 + s * 0.68, 0.18, 0.9, 0.3);
  flag(c, 0.95, 1.18, 1.25);
  if (age >= 2) b.at(-0.85, 0, 1.12, 0, () => wall(c, 0.8, 0.26));
}

function temple(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Partenon: três degraus, colunata em toda a volta, tríglifos e frontão esculpido.
  stylobate(c, 1.6, 1.84, 0.21);
  b.at(0, 0.21, 0, 0, () => {
    b.masonry(0, 0, -0.04, 0.9, 0.78, 1.18, m.wall, { vary: 0.13 });
    meander(c, 0.66, 0.9, 1.1, 0.07);
    b.at(0, 0, 0.55, 0, () => b.opening(0, 0, 0, 0.26, 0.58, DARK, m.trim, 0.04));
    figure(b, 0, 0, 0.6, 0.5, GOLD);
    b.spread(6, 1.18, (x) => {
      column(c, x, 0, 0.72, 0.78, 0.055);
      column(c, x, 0, -0.72, 0.78, 0.055);
    });
    b.spread(7, 1.44, (z, i) => {
      if (i === 0 || i === 6) return;
      for (const s of [-1, 1]) column(c, s * 0.59, 0, z, 0.78, 0.055);
    });
    entablature(c, 0.78, 1.34, 1.6, 0.2);
    b.gable(0, 0.98, 0, 1.46, 1.74, 0.36, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 });
    // Esculturas do frontão, menores nas pontas
    b.spread(7, 0.9, (x, i) => figure(b, x, 1.0, 0.885, 0.26 - Math.abs(i - 3) * 0.055, i === 3 ? GOLD : accent));
    acroteria(c, 1.38, 1.0, 0.37, 0.83, 0.2);
  });
  for (const s of [-1, 1]) brazier(b, s * 0.86, 0, 0.84, 0.32);
}

function library(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Academia: pórtico jônico, alas e odeão semicircular para as aulas.
  b.masonry(0, 0, -0.2, 1.78, 0.12, 1.38, m.stone);
  b.at(0, 0.12, -0.42, 0, () => {
    b.at(0, 0, -0.04, 0, () => house(c, 1.66, 0.72, 0.6));
    b.at(0, 0, 0.18, 0, () => {
      b.masonry(0, 0, -0.1, 0.74, 0.84, 0.5, m.wall, { vary: 0.13 });
      b.at(0, 0, 0.15, 0, () => b.opening(0, 0, 0, 0.2, 0.52, DARK, m.trim));
      b.spread(4, 0.72, (x) => {
        column(c, x, 0, 0.32, 0.84, 0.042);
        if (age) for (const s of [-1, 1]) b.at(x + s * 0.052, 0.77, 0.375, 0, () => b.beam([0, 0, -0.1], [0, 0, 0], 0.045, m.trim));
      });
      entablature(c, 0.84, 0.88, 0.76, 0.14);
      b.gable(0, 0.98, 0, 0.98, 0.88, 0.27, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 });
      acroteria(c, 0.92, 1.0, 0.28, 0.41, 0.15);
      // Coruja de Atena
      b.lathe(0, 1.0, 0.43, [[0.05, 0], [0.065, 0.07], [0.055, 0.13], [0.02, 0.16]], GOLD, 7);
    });
  });
  // Odeão
  b.at(-0.36, 0, 0.42, 0, () => {
    b.cylinder(0, 0, 0.02, 0.22, 0.03, m.trim, 14);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 9; i++) {
        const angle = Math.PI + (Math.PI * (i + 0.5)) / 9;
        const r = 0.29 + row * 0.085;
        b.at(Math.cos(angle) * r, 0, Math.sin(angle) * r, -angle + Math.PI / 2, () =>
          b.box(0, 0, 0, r * 0.37, 0.07 + row * 0.06, 0.085, tint(m.trim, i % 2 ? 0.92 : 1.02)));
      }
    }
    figure(b, 0, 0.03, 0.04, 0.26, primary);
  });
  monument(c, 0.42, 0.62, 0.95);
  roundTree(b, 0.76, 0.32, 0.72, OLIVE);
  // Estante com rolos de papiro
  b.box(0.16, 0.12, 0.36, 0.24, 0.12, 0.1, WOOD);
  for (let i = 0; i < 4; i++) b.beam([0.08 + i * 0.053, 0.27, 0.3], [0.08 + i * 0.053, 0.27, 0.42], 0.045, [0.86, 0.76, 0.54]);
  flag(c, 0.72, 0.76, 1.1);
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h, 0.1, m.wall, { course: 0.08, block: 0.2 });
  b.box(0, h, 0, length + 0.02, 0.035, 0.14, m.trim);
  merlons(b, h + 0.035, 0, length, 0.08, m.trim, { depth: 0.08 });
}

function barracks(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Palestra: pátio de areia cercado por colunata, com os escudos dos hoplitas à mostra.
  b.masonry(0, 0, 0, 1.8, 0.08, 1.8, m.stone);
  b.paving(0.05, 0.083, 0.26, 1.2, 1.1, [0.74, 0.58, 0.36], 0.3);
  b.at(0, 0.08, 0, 0, () => {
    b.at(0.02, 0, -0.56, 0, () => house(c, 1.66, 0.56, 0.68));
    b.at(-0.66, 0, 0.26, Math.PI / 2, () => {
      stoa(c, 1.06, 0.42, 0.46, 5);
      b.at(0, 0.59, 0, Math.PI / 2, () => b.gable(0, 0, 0, 0.54, 1.16, 0.16, m.roof, { trim: m.trim, spacing: age ? 0.09 : 0, front: primary }));
    });
    b.spread(5, 1.3, (x, i) => {
      if (i !== 2) roundShield(b, x, 0.42, -0.26, 0.095, i % 2 ? accent : primary, BRONZE);
    });
    b.at(0.81, 0, 0.3, Math.PI / 2, () => wall(c, 1.06, 0.26));
    b.at(0.5, 0, 0.82, 0, () => wall(c, 0.6, 0.26));
    b.at(-0.55, 0, 0.82, 0, () => wall(c, 0.52, 0.26));
    // Propileu
    for (const x of [-0.24, 0.16]) column(c, x, 0, 0.82, 0.56, 0.045);
    b.box(-0.04, 0.56, 0.82, 0.58, 0.08, 0.14, m.trim);
    b.gable(-0.04, 0.64, 0.82, 0.62, 0.2, 0.17, m.roof, { front: primary, trim: m.trim, spacing: 0, rim: 0.035 });
    spearRack(b, 0.5, 0.06, -0.4);
    // Boneco de treino e estátua de atleta
    b.box(0.46, 0, 0.46, 0.035, 0.36, 0.035, WOOD);
    b.box(0.46, 0.22, 0.46, 0.24, 0.035, 0.035, WOOD);
    b.box(0.46, 0.13, 0.46, 0.12, 0.17, 0.08, [0.7, 0.54, 0.24]);
    monument(c, 0.08, 0.2, 0.75);
    flag(c, 0.72, -0.18, 1.2);
    if (age >= 3) cannon(b, 0.14, 0, 0.56, 0.2, 0.9);
  });
}

function tower(c: Ctx): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 0.82, 0.14, 0.82, m.stone);
  // Torre redonda de cantaria em fiadas
  const rows = 11;
  for (let i = 0; i < rows; i++) {
    const r = 0.36 - i * 0.005;
    b.cylinder(0, 0.14 + i * 0.115, 0, r, 0.115, tint(m.wall, i % 2 ? 0.9 : 1.02), 14, r - 0.005);
  }
  b.lathe(0, 0.74, 0, [[0.345, 0], [0.365, 0.02], [0.365, 0.07], [0.335, 0.08]], m.paint, 14);
  b.at(0, 0, 0, Math.PI / 4, () => {
    b.at(0, 0, 0.35, 0, () => b.opening(0, 0.14, 0, 0.17, 0.36, DARK, m.trim));
    b.at(0, 0, 0.325, 0, () => roundShield(b, 0, 1.02, 0, 0.11, primary, GOLD));
  });
  for (const yaw of [0, Math.PI / 2]) {
    b.at(0, 0, 0, yaw, () => b.at(0, 0, 0.325, 0, () => b.opening(0, 0.95, 0, 0.07, 0.2, DARK, m.trim, 0.02)));
  }
  b.lathe(0, 1.4, 0, [[0.31, 0], [0.42, 0.08], [0.42, 0.14]], m.trim, 14);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    column(c, Math.cos(angle) * 0.33, 1.54, Math.sin(angle) * 0.33, 0.34, 0.03);
  }
  b.cylinder(0, 1.54, 0, 0.17, 0.34, tint(m.wall, 0.8), 10);
  b.lathe(0, 1.88, 0, [[0.38, 0], [0.38, 0.05], [0.42, 0.06], [0.42, 0.09]], m.trim, 14);
  if (age === 3) b.dome(0, 1.96, 0, 0.36, 0.32, m.paint, 14);
  else b.lathe(0, 1.96, 0, [[0.44, 0], [0.22, 0.16], [0, 0.3]], m.roof, 16, 0.8);
  b.lathe(0, 2.23, 0, [[0.04, 0], [0.02, 0.05], [0.05, 0.1], [0, 0.18]], GOLD, 6);
  if (age >= 2) crown(b, 0.14, 0.82, 0.82, 0.08, m.stone);
  bush(b, 0.36, 0, 0.44, 0.07, OLIVE);
}

/** Castelo: acrópole murada sobre a rocha, com porta dos leões, torres redondas e o mégaro no alto. */
function castle(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  const bastion = (x: number, z: number, r: number, h: number) => b.at(x, 0, z, 0, () => {
    for (let i = 0; i < 8; i++) b.cylinder(0, (h * i) / 8, 0, r * (1.06 - i * 0.008), h / 8, tint(m.wall, i % 2 ? 0.88 : 1.02), 12, r * (1.052 - i * 0.008));
    b.lathe(0, h, 0, [[r, 0], [r * 1.18, 0.06], [r * 1.18, 0.12]], m.trim, 12);
    b.lathe(0, h * 0.68, 0, [[r * 1.02, 0], [r * 1.06, 0.02], [r * 1.02, 0.07]], m.paint, 12);
    if (age >= 1) b.lathe(0, h + 0.12, 0, [[r * 1.28, 0], [r * 0.6, r * 0.42], [0, r * 0.75]], m.roof, 14, 0.8);
    else for (let i = 0; i < 8; i++) b.box(Math.cos(i * 0.785) * r, h + 0.12, Math.sin(i * 0.785) * r, 0.09, 0.09, 0.09, m.trim);
    if (age >= 1) b.lathe(0, h + 0.1 + r * 0.75, 0, [[0.03, 0], [0.045, 0.05], [0, 0.14]], GOLD, 6);
  });
  // Rocha e muralha ciclópica
  b.masonry(0, 0, 0, 2.76, 0.3, 2.76, tint(m.stone, 0.85), { inset: 0.1, course: 0.15, block: 0.34, vary: 0.4 });
  b.paving(0, 0.305, 0, 2.5, 2.5, tint(m.trim, 0.82));
  for (const [x, z] of [[1.24, 0.5], [1.26, -0.4], [-0.9, 1.25], [0.86, 1.26]]) bush(b, x, 0.1, z, 0.11, OLIVE);
  b.steps(0, 0, 1.1, 0.5, 0.3, 0.3, 5, m.trim);
  b.at(0, 0.3, 0, 0, () => {
    b.at(0, 0, -1.12, 0, () => wall(c, 2.2, 0.56));
    b.at(-1.12, 0, 0, Math.PI / 2, () => wall(c, 2.2, 0.56));
    b.at(1.12, 0, 0, Math.PI / 2, () => wall(c, 2.2, 0.44));
    for (const s of [-1, 1]) b.at(s * 0.72, 0, 1.12, 0, () => wall(c, 0.76, 0.44));
    bastion(-1.1, -1.1, 0.24, 1.05);
    bastion(1.1, -1.1, 0.24, 1.0);
    bastion(-1.1, 1.1, 0.23, 0.78);
    bastion(1.1, 1.1, 0.23, 0.78);
    // Porta dos leões
    b.at(0, 0, 1.12, 0, () => {
      for (const s of [-1, 1]) b.masonry(s * 0.27, 0, 0, 0.2, 0.62, 0.26, m.wall, { course: 0.12, block: 0.2 });
      b.box(0, 0, 0.02, 0.36, 0.5, 0.1, DARK);
      b.box(0, 0.5, 0, 0.76, 0.12, 0.3, m.trim);
      b.plate([[-0.3, 0], [0.3, 0], [0, 0.34]], 0, 0.62, 0.12, 0.18, primary);
      b.box(0, 0.62, 0.13, 0.05, 0.22, 0.03, accent);
      for (const s of [-1, 1]) b.beam([s * 0.2, 0.65, 0.14], [s * 0.05, 0.82, 0.14], 0.07, GOLD);
    });
    // Mégaro sobre o estilóbata, com pórtico e frontão
    b.at(-0.1, 0, -0.34, 0, () => {
      stylobate(c, 1.5, 1.2, 0.18);
      b.at(0, 0.18, 0, 0, () => {
        b.masonry(0, 0, -0.12, 1.06, 0.86, 0.76, m.wall, { vary: 0.13 });
        meander(c, 0.74, 1.06, 0.52, 0.07);
        b.at(0, 0, 0.26, 0, () => b.opening(0, 0, 0, 0.24, 0.56, DARK, m.trim, 0.04));
        b.spread(5, 1.1, (x) => column(c, x, 0, 0.44, 0.86, 0.055));
        for (const z of [-0.4, -0.12, 0.16]) for (const s of [-1, 1]) column(c, s * 0.6, 0, z, 0.86, 0.05);
        entablature(c, 0.86, 1.32, 1.08, 0.18);
        if (age >= 2) {
          // Tambor e cúpula bizantinos
          b.box(0, 1.04, 0, 1.3, 0.06, 1.06, m.roof);
          b.cylinder(0, 1.1, 0, 0.42, 0.24, m.wall, 16);
          for (let i = 0; i < 8; i++) b.at(0, 0, 0, (i + 0.5) * (Math.PI / 4), () => b.at(0, 0, 0.415, 0, () => b.arch(0, 1.13, 0, 0.1, 0.17, DARK, m.trim, 0.02)));
          b.dome(0, 1.34, 0, 0.45, 0.4, age === 3 ? m.paint : m.roof, 16, 0.88);
          b.lathe(0, 1.72, 0, [[0.04, 0], [0.05, 0.06], [0, 0.18]], GOLD, 6);
        } else {
          b.gable(0, 1.04, 0, 1.44, 1.22, 0.36, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 });
          acroteria(c, 1.36, 1.06, 0.37, 0.57, 0.18);
          roundShield(b, 0, 1.18, 0.6, 0.1, accent, GOLD);
        }
      });
    });
    athena(c, 0.76, 0.42, 0.62);
    b.spread(3, 0.5, (x, i) => roundShield(b, -0.7 + x, 0.2, 1.2, 0.09, i % 2 ? accent : primary, BRONZE));
    spearRack(b, -0.72, 0.66, 0.3);
    flag(c, 0.5, 1.18, 1.1);
    if (age >= 3) for (const x of [-0.62, 0.62]) cannon(b, x, 0.46, 1.1, 0, 0.8);
  });
}

/** Palácio Imperial: o palácio macedônio, com mégaro de dois andares, estoas em volta do pátio e o rei a cavalo. */
function palace(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  b.masonry(0, 0, 0, 3.72, 0.18, 3.72, m.stone);
  b.paving(0, 0.185, 0.3, 3.6, 3.0, tint(m.trim, 0.88));
  b.steps(0, 0, 1.68, 1.3, 0.18, 0.2, 4, m.trim);
  b.at(0, 0.18, 0, 0, () => {
    // Pavilhões dos dois lados do salão
    for (const s of [-1, 1]) b.at(s * 1.36, 0, -1.16, 0, () => {
      stoa(c, 0.86, 1.0, 0.62, 4);
      b.at(0, 0.75, 0, 0, () => stoa(c, 0.82, 0.92, 0.46, 4));
      b.at(0, 1.34, 0, 0, () => {
        b.gable(0, 0, 0, 0.98, 1.1, 0.24, m.roof, { front: primary, trim: m.trim, spacing: age ? 0.09 : 0 });
        acroteria(c, 0.92, 0.02, 0.24, 0.52, 0.15);
      });
    });
    // Mégaro sobre três degraus altos
    b.at(0, 0, -0.96, 0, () => {
      stylobate(c, 1.84, 1.72, 0.24);
      b.at(0, 0.24, 0, 0, () => {
        b.masonry(0, 0, -0.14, 1.3, 1.16, 1.16, m.wall, { vary: 0.13 });
        meander(c, 1.02, 1.3, 1.16, 0.09);
        b.at(0, 0, 0.44, 0, () => {
          b.opening(0, 0, 0, 0.3, 0.76, DARK, GOLD, 0.05);
          for (const s of [-1, 1]) roundShield(b, s * 0.42, 0.62, 0, 0.12, primary, GOLD);
        });
        b.spread(6, 1.44, (x) => column(c, x, 0, 0.68, 1.16, 0.064));
        for (const z of [-0.68, -0.34, 0, 0.34]) for (const s of [-1, 1]) column(c, s * 0.74, 0, z, 1.16, 0.058);
        entablature(c, 1.16, 1.66, 1.6, 0.22);
        if (age >= 2) {
          // Salão coroado por cúpula, à moda de Constantinopla
          b.box(0, 1.38, 0, 1.64, 0.08, 1.56, m.roof);
          b.cylinder(0, 1.46, -0.04, 0.56, 0.28, m.wall, 18);
          for (let i = 0; i < 10; i++) b.at(0, 0, -0.04, (i + 0.5) * (Math.PI / 5), () => b.at(0, 0, 0.555, 0, () => b.arch(0, 1.5, 0, 0.12, 0.2, DARK, GOLD, 0.02)));
          b.dome(0, 1.74, -0.04, 0.6, 0.52, age === 3 ? m.paint : m.roof, 18, 0.88);
          b.lathe(0, 2.24, -0.04, [[0.06, 0], [0.07, 0.08], [0.02, 0.14], [0.04, 0.19], [0, 0.28]], GOLD, 7);
          b.gable(0, 1.38, 0.64, 1.1, 0.4, 0.28, m.roof, { front: primary, trim: GOLD, spacing: 0.09 });
        } else {
          b.gable(0, 1.38, 0, 1.8, 1.74, 0.46, m.roof, { front: primary, trim: GOLD, spacing: age ? 0.09 : 0 });
          b.spread(7, 1.1, (x, i) => figure(b, x, 1.41, 0.885, 0.33 - Math.abs(i - 3) * 0.07, i === 3 ? GOLD : accent));
          acroteria(c, 1.7, 1.42, 0.47, 0.83, 0.26);
        }
      });
    });
    // Estoas do pátio
    for (const s of [-1, 1]) {
      b.at(s * 1.52, 0, 0.6, Math.PI / 2, () => {
        for (const z of [-0.16, 0.16]) b.spread(6, 1.42, (x) => column(c, x, 0, z, 0.58, 0.038));
        entablature(c, 0.58, 1.54, 0.42, 0.14);
        b.at(0, 0.72, 0, Math.PI / 2, () => b.gable(0, 0, 0, 0.54, 1.62, 0.16, m.roof, { trim: m.trim, spacing: age ? 0.09 : 0, front: primary }));
      });
      brazier(b, s * 0.78, 0, 1.6, 0.34);
      roundTree(b, s * 1.0, 1.02, 0.66, OLIVE);
      figure(b, s * 0.62, 0, 0.3, 0.42, tint(m.trim, 1.05));
    }
    // O rei a cavalo, em ouro
    b.at(0, 0, 0.86, 0, () => {
      b.masonry(0, 0, 0, 0.5, 0.1, 0.76, m.stone);
      b.masonry(0, 0.1, 0, 0.36, 0.26, 0.62, m.trim, { vary: 0.14 });
      b.box(0, 0.36, 0, 0.42, 0.04, 0.68, m.paint);
      beast(b, 0, 0.4, 0, 0.62, GOLD);
      figure(b, 0, 0.62, -0.05, 0.44, GOLD);
      b.beam([0.12, 0.92, 0], [0.16, 1.1, 0.42], 0.024, BRONZE);
    });
    flag(c, 1.0, 1.58, 1.5);
    flag(c, -1.3, 1.58, 1.5);
  });
}

export const grecia: Style = {
  palettes: [
    { wall: [0.72, 0.58, 0.4], stone: [0.52, 0.46, 0.38], trim: [0.66, 0.52, 0.34], column: [0.52, 0.09, 0.05], roof: [0.4, 0.22, 0.1], paint: [0.1, 0.26, 0.46] },
    { wall: [0.88, 0.85, 0.79], stone: [0.7, 0.67, 0.6], trim: [0.93, 0.91, 0.86], column: [0.94, 0.92, 0.88], roof: [0.48, 0.15, 0.06], paint: [0.05, 0.2, 0.5] },
    { wall: [0.74, 0.62, 0.46], stone: [0.54, 0.5, 0.44], trim: [0.82, 0.77, 0.68], column: [0.8, 0.76, 0.7], roof: [0.36, 0.09, 0.04], paint: [0.08, 0.22, 0.42] },
    { wall: [0.94, 0.94, 0.94], stone: [0.66, 0.66, 0.66], trim: [0.96, 0.95, 0.93], column: [0.96, 0.96, 0.95], roof: [0.46, 0.14, 0.06], paint: [0.03, 0.2, 0.62] },
  ],
  crop: "olives",
  house, wall, flag, monument, column, cityCenter, temple, library, barracks, tower, castle, palace,
  villageHall(c) {
    stylobate(c, 1.5, 1.14, 0.1);
    c.b.at(0, 0.1, -0.1, 0, () => house(c, 1.16, 0.72, 0.58));
    c.b.at(0, 0.1, 0.42, 0, () => stoa(c, 1.3, 0.24, 0.42, 6));
  },
  shed(c, w, d, h) {
    const { b, m, age } = c;
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) column(c, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), h, 0.034);
    b.box(0, h, 0, w + 0.03, 0.06, d + 0.03, m.trim);
    b.at(0, h + 0.06, 0, Math.PI / 2, () => {
      b.gable(0, 0, 0, d + 0.16, w + 0.14, d * 0.24, m.roof, { front: m.paint, trim: m.trim, spacing: age ? 0.09 : 0, rim: 0.035 });
    });
  },
  tree: ({ b }, x, z, scale) => roundTree(b, x, z, scale, OLIVE),
};
