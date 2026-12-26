// Mesopotâmia e Pérsia: tijolo com contrafortes, ameias escalonadas, zigurates, azulejo azul,
// touros alados e as colunas de touros de Persépolis.

import { tint, type Rgb } from "../lowpoly";
import { banner, beast, brazier, BRONZE, bush, cannon, crown, DARK, figure, GOLD, LEAF, merlons, palm, roundShield, spearRack, WATER, WOOD, type Ctx, type Style } from "./kit";

const CREAM: Rgb = [0.86, 0.76, 0.56];
const STEPPED = { steps: 3, depth: 0.06 };

/** Coluna persa: base em sino, fuste canelado esguio e capitel de dois touros. */
function column({ b, m, age }: Ctx, x: number, y: number, z: number, h: number, r: number): void {
  b.lathe(x, y, z, [[r * 1.7, 0], [r * 1.5, h * 0.05], [r * 1.05, h * 0.1]], m.stone, 9);
  b.lathe(x, y + h * 0.1, z, [[r, 0], [r * 0.82, h * 0.7]], m.column, 10, 0.8);
  if (age === 0) {
    b.box(x, y + h * 0.8, z, r * 2.4, h * 0.2, r * 2.4, m.trim);
    return;
  }
  b.lathe(x, y + h * 0.8, z, [[r * 0.85, 0], [r * 1.3, h * 0.05], [r * 0.9, h * 0.08]], GOLD, 8);
  b.box(x, y + h * 0.87, z, r * 3.6, h * 0.08, r * 1.6, m.trim);
  for (const s of [-1, 1]) {
    b.box(x + s * r * 1.9, y + h * 0.89, z, r * 1.1, h * 0.09, r * 1.3, m.trim);
    b.box(x + s * r * 1.9, y + h * 0.97, z, r * 0.5, h * 0.03, r * 1.8, GOLD);
  }
  b.box(x, y + h * 0.95, z, r * 2, h * 0.05, r * 2, m.trim);
}

/** Contrafortes verticais que dão o ritmo de luz e sombra das paredes de tijolo. */
function buttresses({ b, m }: Ctx, y: number, w: number, d: number, h: number, pitch = 0.2): void {
  b.faces(w, d, (length) => {
    const count = Math.max(2, Math.round(length / pitch) + 1);
    b.spread(count, length - 0.06, (x) => {
      b.box(x, y, 0, 0.065, h, 0.045, tint(m.wall, 1.07));
      b.box(x, y, 0, 0.03, h * 0.96, 0.062, m.wall);
    });
  });
}

/** Faixa de azulejo com rosetas claras entre dois filetes dourados. */
function glazedBand({ b, m, age }: Ctx, y: number, w: number, d: number, h: number): void {
  if (age === 0) {
    b.box(0, y, 0, w + 0.02, h, d + 0.02, m.trim);
    return;
  }
  b.box(0, y, 0, w + 0.024, h, d + 0.024, m.paint);
  for (const t of [0, 0.86]) b.box(0, y + h * t, 0, w + 0.034, h * 0.14, d + 0.034, GOLD);
  b.faces(w, d, (length) => {
    const size = h * 0.34;
    b.spread(Math.max(2, Math.round(length / (h * 1.1))), length - h * 0.8, (x) => {
      b.box(x, y + h * 0.33, 0.012, size, size, 0.016, CREAM);
      b.at(x, y + h * 0.33 + size / 2, 0.012, 0, () => b.plate([[-size * 0.7, 0], [0, -size * 0.7], [size * 0.7, 0], [0, size * 0.7]], 0, 0, 0.011, 0.01, CREAM));
      b.box(x, y + h * 0.33 + size * 0.32, 0.016, size * 0.36, size * 0.36, 0.024, GOLD);
    });
  });
}

/** Piso de tijolo de um terraço; cobre as emendas entre a parede e a faixa de azulejo. */
function terrace({ b, m }: Ctx, y: number, w: number, d: number): void {
  b.paving(0, y + 0.006, 0, w, d, tint(m.wall, 0.86), 0.15);
}

/** Relevo de animal caminhando (leão ou dragão mušḫuššu) sobre uma face +Z. */
function walkingBeast({ b }: Ctx, x: number, y: number, s: number, color: Rgb): void {
  b.box(x, y + s * 0.35, 0, s * 0.8, s * 0.26, 0.02, color);
  b.box(x + s * 0.42, y + s * 0.46, 0, s * 0.26, s * 0.3, 0.026, color);
  b.box(x + s * 0.56, y + s * 0.5, 0, s * 0.18, s * 0.12, 0.026, color);
  for (const k of [-0.34, -0.16, 0.18, 0.34]) b.box(x + s * k, y, 0, s * 0.09, s * 0.36, 0.02, color);
  b.beam([x - s * 0.4, y + s * 0.55, 0.005], [x - s * 0.58, y + s * 0.8, 0.005], s * 0.08, color);
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, w + 0.05, h * 0.12, d + 0.05, m.stone);
  b.masonry(0, h * 0.12, 0, w, h * 0.88, d, m.wall, { course: 0.065, block: 0.13, vary: 0.36 });
  buttresses(c, h * 0.12, w, d, h * 0.68);
  glazedBand(c, h * 0.82, w, d, h * 0.14);
  // Pontas das vigas de palmeira
  b.faces(w, d, (length, front) => {
    b.spread(Math.round(length / 0.14), length - 0.14, (x) => b.box(x, h * 0.75, 0.03, 0.03, 0.03, 0.07, WOOD));
    const count = Math.max(1, Math.floor(length / 0.4));
    b.spread(count + 1, (count + 0.2) * 0.3, (x) => {
      if (front && Math.abs(x) < 0.16) return;
      b.arch(x, h * 0.44, 0.012, 0.08, h * 0.2, DARK, m.trim, 0.018);
    });
    if (!front) return;
    b.masonry(0, 0, 0.02, 0.36, h * 0.74, 0.07, m.wall, { block: 0.1, course: 0.065 });
    b.arch(0, 0, 0.055, 0.18, h * 0.58, DARK, age ? m.paint : m.trim, 0.045);
  });
  b.box(0, h, 0, w + 0.05, 0.03, d + 0.05, m.trim);
  terrace(c, h + 0.03, w - 0.02, d - 0.02);
  crown(b, h + 0.03, w + 0.05, d + 0.05, 0.105, m.wall, STEPPED);
  if (age >= 2) {
    b.cylinder(-w * 0.15, h + 0.03, -d * 0.08, Math.min(w, d) * 0.27, 0.07, m.wall, 12);
    b.dome(-w * 0.15, h + 0.1, -d * 0.08, Math.min(w, d) * 0.26, Math.min(w, d) * 0.27, age >= 3 ? m.paint : m.trim, 14);
    b.lathe(-w * 0.15, h + 0.08 + Math.min(w, d) * 0.27, -d * 0.08, [[0.025, 0], [0.04, 0.05], [0, 0.13]], GOLD, 6);
  } else {
    // Toldo de junco no terraço
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(-w * 0.14 + sx * w * 0.18, h, -d * 0.08 + sz * d * 0.17, 0.024, 0.26, 0.024, WOOD);
    for (let i = 0; i < 5; i++) b.box(-w * 0.14 + (i - 2) * w * 0.085, h + 0.26, -d * 0.08, w * 0.085, 0.02, d * 0.44, i % 2 ? tint(m.roof, 1.1) : primary);
  }
}

/** Torre de porta revestida de azulejo, com relevos em fileiras. */
function gateTower(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age } = c;
  const skin = age ? m.paint : m.wall;
  b.masonry(0, 0, 0, w + 0.03, h * 0.12, d + 0.03, m.stone);
  b.masonry(0, h * 0.12, 0, w, h * 0.88, d, skin, { course: 0.07, block: 0.12, vary: 0.45 });
  b.faces(w, d, (length) => {
    const count = Math.max(1, Math.round(length / 0.24));
    for (const [row, t] of [0.2, 0.42, 0.64].entries()) {
      b.spread(count, (count - 1) * 0.2, (x) => walkingBeast(c, x - 0.015, h * t, 0.15, age ? (row % 2 ? CREAM : GOLD) : m.trim));
      b.box(0, h * (t - 0.035), 0, length, 0.016, 0.016, age ? CREAM : m.trim);
    }
  });
  glazedBand(c, h * 0.86, w, d, h * 0.1);
  b.box(0, h, 0, w + 0.06, 0.03, d + 0.06, age ? GOLD : m.trim);
  terrace(c, h + 0.03, w, d);
  crown(b, h + 0.03, w + 0.06, d + 0.06, 0.12, age ? tint(skin, 1.3) : skin, STEPPED);
}

/** Lamassu: touro alado de cabeça humana e barba. */
function lamassu({ b, m }: Ctx, x: number, y: number, z: number, scale: number, yaw = 0): void {
  const body = tint(m.trim, 1.02);
  b.at(x, y, z, yaw, () => {
    b.box(0, 0, 0, 0.36, 0.06, 0.86, m.stone);
    b.at(0, 0.06, 0, 0, () => {
      b.box(0, 0.28, -0.05, 0.25, 0.28, 0.66, body);
      for (const s of [-1, 1]) {
        for (const pz of [-0.32, 0.22]) b.box(s * 0.08, 0, pz, 0.08, 0.3, 0.1, body);
        // Asas em três camadas de penas
        for (let i = 0; i < 3; i++) b.beam([s * 0.14, 0.42 + i * 0.07, 0.2], [s * 0.15, 0.62 + i * 0.1, -0.34 + i * 0.05], 0.075, tint(i % 2 ? GOLD : body, 1 - i * 0.05));
      }
      b.box(0, 0.36, 0.26, 0.26, 0.32, 0.14, body);
      b.box(0, 0.64, 0.3, 0.17, 0.2, 0.17, tint(body, 1.1));
      b.box(0, 0.52, 0.38, 0.14, 0.2, 0.07, tint(m.stone, 0.55));
      b.lathe(0, 0.84, 0.3, [[0.11, 0], [0.1, 0.1], [0.12, 0.13]], GOLD, 8);
    });
  }, scale);
}

function flag({ b, primary, accent }: Ctx, x: number, z: number, h: number): void {
  // Derafsh Kaviani: estandarte quadrado com estrela e fitas pendentes.
  b.cylinder(x, 0, z, 0.026, h, WOOD, 6, 0.018);
  b.lathe(x, h, z, [[0.03, 0], [0.05, 0.05], [0, 0.14]], GOLD, 6);
  b.box(x, h - 0.38, z + 0.022, 0.34, 0.34, 0.018, primary);
  b.box(x, h - 0.06, z + 0.022, 0.4, 0.028, 0.03, GOLD);
  b.plate([[-0.13, 0], [0, -0.13], [0.13, 0], [0, 0.13]], x, h - 0.21, z + 0.036, 0.01, accent);
  b.box(x, h - 0.27, z + 0.034, 0.12, 0.12, 0.012, GOLD);
  for (let i = 0; i < 5; i++) b.box(x - 0.14 + i * 0.07, h - 0.5, z + 0.022, 0.035, 0.12, 0.012, i % 2 ? accent : primary);
}

function monument(c: Ctx, x: number, z: number, scale: number): void {
  lamassu(c, x, 0, z, 0.55 * scale, 0.35);
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h, 0.12, m.wall, { course: 0.06, block: 0.12, vary: 0.36 });
  b.spread(Math.max(2, Math.round(length / 0.22)), length - 0.08, (x) => b.box(x, 0, 0.055, 0.06, h * 0.9, 0.04, tint(m.wall, 1.08)));
  merlons(b, h, 0, length, 0.1, m.wall, { steps: 3, depth: 0.09 });
}

function hangingGarden({ b, m }: Ctx, x: number, y: number, z: number, w: number, d: number, seed: number): void {
  b.box(x, y, z, w, 0.05, d, m.trim);
  b.box(x, y + 0.05, z, w * 0.94, 0.012, d * 0.9, [0.2, 0.13, 0.06]);
  const count = Math.round(w / 0.1);
  for (let i = 0; i < count; i++) {
    const px = x + (i / Math.max(1, count - 1) - 0.5) * w * 0.88;
    bush(b, px, y + 0.04, z, 0.055 + 0.02 * ((i + seed) % 3), tint(LEAF, 0.9 + 0.35 * ((i * 2 + seed) % 3)));
    // Trepadeira que cai pela borda
    b.box(px, y - 0.06 - 0.05 * ((i + seed) % 3), z + d / 2 + 0.008, 0.045, 0.1 + 0.05 * ((i + seed) % 3), 0.02, tint(LEAF, 1.2));
    if ((i + seed) % 3 === 0) b.box(px, y + 0.13, z + 0.02, 0.035, 0.03, 0.035, [0.75, 0.2, 0.32]);
  }
}

function cityCenter(c: Ctx): void {
  const { b, m, age } = c;
  // Babilônia: porta de Ishtar à frente, palácio em terraços e jardins suspensos atrás.
  b.masonry(0, 0, -0.12, 2.74, 0.12, 2.42, m.stone);
  b.paving(0, 0.123, 0.36, 2.6, 1.4, m.trim);
  b.paving(0, 0.012, 1.22, 0.7, 0.3, CREAM);
  b.at(0, 0.12, 0, 0, () => {
    // Palácio em três terraços
    b.at(0, 0, -0.74, 0, () => {
      b.masonry(0, 0, 0, 2.44, 0.62, 1.0, m.wall, { course: 0.065, block: 0.14, vary: 0.32 });
      buttresses(c, 0, 2.44, 1.0, 0.46);
      glazedBand(c, 0.5, 2.44, 1.0, 0.1);
      terrace(c, 0.62, 2.48, 1.04);
      crown(b, 0.62, 2.48, 1.04, 0.11, m.wall, STEPPED);
      b.at(-0.24, 0.62, -0.1, 0, () => {
        b.masonry(0, 0, 0, 1.5, 0.46, 0.68, m.wall, { course: 0.065, block: 0.14, vary: 0.32 });
        buttresses(c, 0, 1.5, 0.68, 0.34);
        b.at(0, 0, 0.34, 0, () => b.spread(4, 1.06, (x) => b.arch(x, 0.04, 0.012, 0.13, 0.27, DARK, m.paint, 0.025)));
        glazedBand(c, 0.36, 1.5, 0.68, 0.08);
        terrace(c, 0.46, 1.54, 0.72);
        crown(b, 0.46, 1.54, 0.72, 0.1, m.wall, STEPPED);
        b.at(-0.12, 0.46, -0.02, 0, () => {
          b.masonry(0, 0, 0, 0.8, 0.34, 0.44, age ? m.paint : m.wall, { course: 0.06, block: 0.1, vary: 0.45 });
          b.at(0, 0, 0.22, 0, () => b.spread(3, 0.5, (x) => b.arch(x, 0, 0, 0.11, 0.23, DARK, GOLD, 0.02)));
          if (age >= 2) {
            b.box(0, 0.34, 0, 0.84, 0.03, 0.48, GOLD);
            b.cylinder(0, 0.37, 0, 0.22, 0.07, m.wall, 14);
            b.dome(0, 0.44, 0, 0.23, 0.27, age >= 3 ? [0.04, 0.44, 0.46] : m.paint, 16);
            b.lathe(0, 0.69, 0, [[0.03, 0], [0.05, 0.05], [0, 0.17]], GOLD, 6);
          } else {
            terrace(c, 0.34, 0.8, 0.44);
            crown(b, 0.34, 0.84, 0.48, 0.1, m.wall, STEPPED);
          }
        });
        hangingGarden(c, 0, -0.0, 0.42, 1.44, 0.14, 1);
      });
      hangingGarden(c, 0.88, 0.62, 0.36, 0.56, 0.2, 2);
      b.at(0.86, 0.62, -0.12, 0, () => palm(b, 0, 0, 0.62, 0.1));
      hangingGarden(c, -0.9, 0.0, 0.62, 0.52, 0.18, 0);
    });
    // Porta de Ishtar
    b.at(0, 0, 0.6, 0, () => {
      for (const s of [-1, 1]) b.at(s * 0.43, 0, 0, 0, () => gateTower(c, 0.42, 0.44, 1.12));
      b.at(0, 0, -0.04, 0, () => {
        b.masonry(0, 0, 0, 0.5, 0.86, 0.32, age ? m.paint : m.wall, { course: 0.07, block: 0.12, vary: 0.45 });
        glazedBand(c, 0.74, 0.46, 0.32, 0.1);
        terrace(c, 0.86, 0.46, 0.34);
        crown(b, 0.86, 0.46, 0.34, 0.1, age ? tint(m.paint, 1.3) : m.wall, STEPPED);
        b.at(0, 0, 0.16, 0, () => b.arch(0, 0, 0, 0.3, 0.64, DARK, GOLD, 0.045));
      });
    });
    for (const s of [-1, 1]) {
      lamassu(c, s * 0.44, 0, 0.96, 0.42);
      b.at(s * 0.98, 0, 0.6, 0, () => wall(c, 0.7, 0.34));
    }
    // Tanque
    b.box(1.02, 0, 0.92, 0.44, 0.05, 0.3, m.trim);
    b.box(1.02, 0.035, 0.92, 0.36, 0.02, 0.22, WATER);
    palm(b, -1.08, 0.9, 0.78);
    palm(b, 1.2, 0.18, 0.72, -0.1);
  });
  flag(c, 0.76, 1.26, 1.2);
  flag(c, -0.76, 1.26, 1.2);
}

function temple(c: Ctx): void {
  const { b, m, age } = c;
  // Zigurate: três plataformas em talude, escadaria tripla e santuário azul no topo.
  const tiers = [[1.5, 0.42, 0, -0.17], [1.06, 0.34, 0.42, -0.21], [0.66, 0.26, 0.76, -0.25]] as const;
  for (const [i, [size, h, y, z]] of tiers.entries()) {
    const inset = h * 0.14;
    b.at(0, y, z, 0, () => {
      b.masonry(0, 0, 0, size, h, size, i === 1 ? tint(m.wall, 0.86) : m.wall, { inset, course: 0.06, block: 0.13, vary: 0.36 });
      b.at(0, 0, 0, 0, () => buttresses(c, 0, size - inset * 0.9, size - inset * 0.9, h * 0.88, 0.17));
      const top = size - inset * 2;
      b.box(0, h - 0.03, 0, top + 0.05, 0.05, top + 0.05, i === 2 ? GOLD : age ? m.paint : m.trim);
      terrace(c, h + 0.02, top, top);
      if (i < 2) {
        for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1]]) bush(b, sx * (top / 2 - 0.08), h, sz * (top / 2 - 0.08), 0.07);
        bush(b, top / 2 - 0.07, h, 0.1, 0.06, tint(LEAF, 1.3));
        bush(b, top / 2 - 0.07, h, -0.2, 0.065);
      }
    });
  }
  // Escadaria central em rampa até a segunda plataforma, e lances laterais encostados na base
  const flight = (from: number, zTop: number, height: number, run: number, width: number, y: number) => {
    b.steps(0, y, zTop, width, height, run, from, m.trim);
    for (const s of [-1, 1]) b.beam([s * (width / 2 + 0.02), y + height + 0.03, zTop], [s * (width / 2 + 0.02), y + 0.05, zTop + run], 0.055, m.wall);
  };
  flight(9, 0.52, 0.44, 0.4, 0.3, 0);
  flight(7, 0.27, 0.34, 0.25, 0.24, 0.42);
  flight(5, 0.05, 0.26, 0.19, 0.18, 0.76);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) b.box(s * (0.73 - i * 0.085), 0, 0.645, 0.085, 0.06 * (i + 1), 0.13, tint(m.trim, i % 2 ? 0.92 : 1));
  }
  // Portal na união das escadas
  b.at(0, 0.42, 0.5, 0, () => {
    for (const s of [-1, 1]) b.masonry(s * 0.17, 0, 0, 0.08, 0.24, 0.1, m.wall, { block: 0.06, course: 0.05 });
    b.box(0, 0.24, 0, 0.44, 0.045, 0.13, age ? m.paint : m.trim);
  });
  // Santuário com cornos de bronze
  b.at(0, 1.02, -0.27, 0, () => {
    b.masonry(0, 0, 0, 0.5, 0.34, 0.44, age ? m.paint : m.wall, { course: 0.06, block: 0.1, vary: 0.45 });
    b.at(0, 0, 0.22, 0, () => b.arch(0, 0, 0, 0.14, 0.27, DARK, GOLD, 0.03));
    b.box(0, 0.34, 0, 0.54, 0.03, 0.48, GOLD);
    crown(b, 0.37, 0.54, 0.48, 0.09, age ? tint(m.paint, 1.35) : m.wall, STEPPED);
    if (age >= 2) b.dome(0, 0.37, 0, 0.17, 0.2, GOLD, 12);
    else for (const s of [-1, 1]) {
      b.beam([s * 0.12, 0.38, 0], [s * 0.2, 0.52, 0], 0.045, BRONZE);
      b.beam([s * 0.2, 0.52, 0], [s * 0.15, 0.62, 0], 0.03, BRONZE);
    }
  });
  for (const s of [-1, 1]) brazier(b, s * 0.36, 0.42, 0.45, 0.2);
  flag(c, 0.8, 0.84, 0.95);
}

function library(c: Ctx): void {
  const { b, m, age } = c;
  // Biblioteca de Assurbanípal: apadana com colunas de touros, tabuletas e torre de observação.
  b.masonry(0, 0, -0.08, 1.78, 0.14, 1.56, m.stone);
  b.at(0, 0, 0.7, 0, () => {
    b.steps(0, 0, 0, 0.7, 0.14, 0.18, 3, m.trim);
    // Tributários em relevo no embasamento
    for (const s of [-1, 1]) b.spread(4, 0.32, (x) => {
      b.box(s * 0.62 + x, 0.02, 0.004, 0.035, 0.075, 0.016, m.trim);
      b.box(s * 0.62 + x, 0.095, 0.004, 0.025, 0.025, 0.016, GOLD);
    });
  });
  b.at(0, 0.14, -0.18, 0, () => {
    b.at(0.06, 0, -0.18, 0, () => {
      b.masonry(0, 0, 0, 1.46, 0.78, 0.8, m.wall, { course: 0.065, block: 0.13, vary: 0.32 });
      buttresses(c, 0, 1.46, 0.8, 0.62, 0.18);
      glazedBand(c, 0.64, 1.46, 0.8, 0.12);
      terrace(c, 0.78, 1.5, 0.84);
      crown(b, 0.78, 1.5, 0.84, 0.11, m.wall, STEPPED);
    });
    b.at(0, 0, 0.22, 0, () => b.arch(0, 0, 0.025, 0.24, 0.54, DARK, m.paint, 0.05));
    b.spread(5, 1.36, (x) => column(c, x, 0, 0.66, 0.7, 0.036));
    for (const s of [-1, 1]) column(c, s * 0.68, 0, 0.42, 0.7, 0.036);
    b.box(0, 0.7, 0.48, 1.52, 0.06, 0.48, tint(WOOD, 1.3));
    b.at(0, 0, 0.48, 0, () => glazedBand(c, 0.76, 1.5, 0.46, 0.1));
    b.at(0, 0, 0.48, 0, () => {
      terrace(c, 0.86, 1.52, 0.48);
      crown(b, 0.86, 1.52, 0.48, 0.085, m.trim, STEPPED);
    });
    // Torre de astronomia com rampa em espiral
    b.at(-0.44, 0.78, -0.2, 0, () => {
      for (let i = 0; i < 4; i++) {
        const r = 0.27 - i * 0.05;
        b.cylinder(0, i * 0.15, 0, r, 0.15, i % 2 ? tint(m.wall, 0.88) : m.wall, 14, r - 0.015);
        b.lathe(0, i * 0.15 + 0.125, 0, [[r, 0], [r + 0.012, 0.025]], i % 2 ? m.trim : age ? m.paint : m.trim, 14);
      }
      if (age >= 3) b.dome(0, 0.6, 0, 0.11, 0.13, GOLD, 10);
      else b.lathe(0, 0.6, 0, [[0.09, 0], [0.09, 0.09], [0.12, 0.1], [0, 0.18]], GOLD, 8);
    });
  });
  // Estela com cuneiforme e pilha de tabuletas
  b.arch(0.5, 0, 0.84, 0.17, 0.42, tint(m.stone, 0.45), m.trim, 0.02);
  for (let i = 0; i < 6; i++) b.box(0.5, 0.05 + i * 0.045, 0.87, 0.12 - (i % 3) * 0.02, 0.014, 0.012, GOLD);
  for (const [x, y, z] of [[-0.56, 0, 0.78], [-0.46, 0, 0.8], [-0.52, 0.045, 0.79]]) b.box(x, y, z, 0.1, 0.045, 0.14, tint(m.wall, 1.15));
  lamassu(c, -0.76, 0, 0.72, 0.32, 0.2);
  flag(c, 0.8, 0.82, 1.0);
}

function barracks(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Fortaleza dos Imortais: muralha com ameias escalonadas, porta azul e pátio de treino.
  b.paving(0, 0.012, 0, 1.78, 1.78, tint(m.stone, 0.95));
  b.at(0, 0, -0.82, 0, () => wall(c, 1.7, 0.42));
  b.at(-0.82, 0, 0, Math.PI / 2, () => wall(c, 1.7, 0.42));
  b.at(0.82, 0, 0, Math.PI / 2, () => wall(c, 1.7, 0.32));
  for (const s of [-1, 1]) b.at(s * 0.62, 0, 0.82, 0, () => wall(c, 0.4, 0.32));
  b.at(-0.1, 0, -0.44, 0, () => house(c, 1.14, 0.58, 0.64));
  for (const [x, z, h] of [[-0.76, -0.76, 0.9], [0.76, -0.76, 0.82], [0.78, 0.78, 0.52]]) {
    b.at(x, 0, z, 0, () => {
      b.masonry(0, 0, 0, 0.32, h, 0.32, m.wall, { course: 0.065, block: 0.12, vary: 0.36 });
      buttresses(c, 0, 0.32, 0.32, h * 0.8, 0.13);
      glazedBand(c, h * 0.84, 0.32, 0.32, 0.075);
      terrace(c, h, 0.35, 0.35);
      crown(b, h, 0.36, 0.36, 0.1, m.wall, STEPPED);
    });
  }
  for (const s of [-1, 1]) b.at(s * 0.29, 0, 0.76, 0, () => gateTower(c, 0.26, 0.26, 0.76));
  b.at(0, 0, 0.74, 0, () => {
    b.masonry(0, 0, 0, 0.34, 0.54, 0.16, age ? m.paint : m.wall, { block: 0.1, course: 0.07, vary: 0.45 });
    merlons(b, 0.54, 0, 0.34, 0.09, m.wall, { steps: 3 });
    b.at(0, 0, 0.08, 0, () => b.arch(0, 0, 0, 0.21, 0.42, DARK, GOLD, 0.03));
  });
  b.spread(4, 0.86, (x, i) => roundShield(b, x - 0.1, 0.26, -0.1, 0.09, i % 2 ? accent : primary, BRONZE));
  spearRack(b, 0.5, 0.16, -0.5);
  figure(b, -0.42, 0, 0.3, 0.42, tint(primary, 1.1));
  beast(b, 0.3, 0, 0.32, 0.5, [0.32, 0.19, 0.1], { yaw: 0.9 });
  flag(c, 0.6, -0.3, 1.3);
  if (age >= 3) cannon(b, -0.44, 0, 0.52, 0.2, 0.9);
}

function tower(c: Ctx): void {
  const { b, m, age, primary } = c;
  b.masonry(0, 0, 0, 0.84, 0.16, 0.84, m.stone, { inset: 0.03 });
  b.masonry(0, 0.16, 0, 0.68, 1.3, 0.68, m.wall, { inset: 0.03, course: 0.07, block: 0.13, vary: 0.36 });
  buttresses(c, 0.16, 0.65, 0.65, 1.0, 0.18);
  b.at(0, 0.16, 0.34, 0, () => b.arch(0, 0, 0.03, 0.18, 0.38, DARK, age ? m.paint : m.trim, 0.045));
  b.at(0.335, 0, 0, Math.PI / 2, () => banner(b, 0, 0.42, 0.045, 0.2, 0.4, primary, GOLD));
  b.faces(0.65, 0.65, () => b.spread(2, 0.24, (x) => b.arch(x, 0.98, 0.03, 0.07, 0.19, DARK, m.trim, 0.02)));
  glazedBand(c, 1.24, 0.66, 0.66, 0.17);
  b.box(0, 1.46, 0, 0.78, 0.06, 0.78, m.trim);
  terrace(c, 1.52, 0.76, 0.76);
  crown(b, 1.52, 0.78, 0.78, 0.14, m.wall, STEPPED);
  b.masonry(0, 1.52, 0, 0.42, 0.3, 0.42, age ? m.paint : m.wall, { course: 0.06, block: 0.1, vary: 0.45 });
  b.faces(0.42, 0.42, () => b.arch(0, 1.54, 0, 0.12, 0.22, DARK, GOLD, 0.02));
  b.box(0, 1.82, 0, 0.47, 0.03, 0.47, GOLD);
  if (age >= 2) {
    b.dome(0, 1.85, 0, 0.21, 0.24, age >= 3 ? [0.04, 0.44, 0.46] : m.paint, 14);
    b.lathe(0, 2.07, 0, [[0.03, 0], [0.045, 0.05], [0, 0.15]], GOLD, 6);
  } else {
    crown(b, 1.85, 0.47, 0.47, 0.1, m.wall, STEPPED);
    brazier(b, 0, 1.85, 0, 0.26);
  }
}

/** Castelo: cidadela de tijolo com baluartes redondos, porta esmaltada e o salão de iwan no terraço alto. */
function castle(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  const glaze = age ? m.paint : m.wall;
  const bastion = (x: number, z: number, r: number, h: number) => b.at(x, 0, z, 0, () => {
    b.cylinder(0, 0, 0, r * 1.14, h * 0.7, m.wall, 14, r * 1.02);
    b.cylinder(0, h * 0.7, 0, r * 1.02, h * 0.3, tint(m.wall, 1.06), 14, r);
    b.lathe(0, h * 0.74, 0, [[r * 1.02, 0], [r * 1.07, 0.015], [r * 1.07, 0.1], [r * 1.02, 0.115]], glaze, 14);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      b.box(Math.cos(a) * r, h, Math.sin(a) * r, 0.1, 0.07, 0.1, m.wall);
      b.box(Math.cos(a) * r, h + 0.07, Math.sin(a) * r, 0.05, 0.06, 0.05, m.wall);
    }
    b.cylinder(0, h - 0.02, 0, r, 0.03, tint(m.wall, 0.86), 14);
  });
  b.masonry(0, 0, 0, 2.76, 0.14, 2.76, m.stone, { inset: 0.03 });
  b.paving(0, 0.145, 0, 2.6, 2.6, m.trim);
  b.at(0, 0.14, 0, 0, () => {
    b.at(0, 0, -1.14, 0, () => wall(c, 2.2, 0.66));
    b.at(-1.14, 0, 0, Math.PI / 2, () => wall(c, 2.2, 0.66));
    b.at(1.14, 0, 0, Math.PI / 2, () => wall(c, 2.2, 0.5));
    for (const s of [-1, 1]) b.at(s * 0.82, 0, 1.14, 0, () => wall(c, 0.64, 0.5));
    bastion(-1.1, -1.1, 0.25, 1.1);
    bastion(1.1, -1.1, 0.25, 1.05);
    bastion(-1.1, 1.1, 0.23, 0.78);
    bastion(1.1, 1.1, 0.23, 0.78);
    bastion(1.14, 0, 0.17, 0.68);
    // Porta azul entre duas torres
    for (const s of [-1, 1]) b.at(s * 0.38, 0, 1.12, 0, () => gateTower(c, 0.34, 0.34, 0.98));
    b.at(0, 0, 1.08, 0, () => {
      b.masonry(0, 0, 0, 0.44, 0.72, 0.22, glaze, { block: 0.1, course: 0.07, vary: 0.45 });
      merlons(b, 0.72, 0, 0.44, 0.1, m.wall, { steps: 3 });
      b.at(0, 0, 0.11, 0, () => b.arch(0, 0, 0, 0.28, 0.54, DARK, GOLD, 0.04));
    });
    // Cidadela em terraço, com contrafortes e azulejo
    b.at(-0.12, 0, -0.42, 0, () => {
      b.masonry(0, 0, 0, 1.36, 0.6, 1.08, m.wall, { inset: 0.02, course: 0.065, block: 0.13, vary: 0.34 });
      buttresses(c, 0, 1.34, 1.06, 0.44);
      glazedBand(c, 0.48, 1.33, 1.05, 0.11);
      terrace(c, 0.6, 1.36, 1.08);
      crown(b, 0.6, 1.4, 1.12, 0.11, m.wall, STEPPED);
      b.steps(0.42, 0, 0.54, 0.26, 0.6, 0.4, 8, m.trim);
      b.at(-0.06, 0.6, -0.1, 0, () => {
        b.masonry(0, 0, 0, 0.94, 0.6, 0.64, m.wall, { course: 0.065, block: 0.13, vary: 0.34 });
        buttresses(c, 0, 0.94, 0.64, 0.44, 0.18);
        // Iwan: o grande arco aberto na fachada
        b.at(0, 0, 0.33, 0, () => {
          b.box(0, 0, 0, 0.5, 0.72, 0.08, glaze);
          b.box(0, 0.7, 0, 0.54, 0.05, 0.1, GOLD);
          b.arch(0, 0, 0.03, 0.32, 0.58, DARK, GOLD, 0.03);
        });
        glazedBand(c, 0.48, 0.94, 0.6, 0.1);
        terrace(c, 0.6, 0.94, 0.64);
        crown(b, 0.6, 0.98, 0.68, 0.1, m.wall, STEPPED);
        b.at(0, 0.6, -0.04, 0, () => {
          b.cylinder(0, 0, 0, 0.25, 0.12, m.wall, 14);
          if (age >= 2) {
            b.dome(0, 0.12, 0, 0.27, 0.33, age >= 3 ? [0.04, 0.44, 0.46] : m.paint, 16);
            b.lathe(0, 0.43, 0, [[0.03, 0], [0.05, 0.05], [0, 0.17]], GOLD, 6);
          } else {
            crown(b, 0.12, 0.4, 0.4, 0.1, m.wall, STEPPED);
            brazier(b, 0, 0.12, 0, 0.32);
          }
        });
      });
    });
    for (const s of [-1, 1]) {
      lamassu(c, s * 0.36, 0, 1.33, 0.3);
      flag(c, s * 0.7, 1.26, 1.25);
    }
    b.spread(3, 0.46, (x, i) => roundShield(b, x - 0.82, 0.26, 1.24, 0.08, i % 2 ? accent : primary, BRONZE));
    beast(b, 0.66, 0, 0.46, 0.52, [0.12, 0.08, 0.06], { yaw: 0.8 });
    spearRack(b, -0.7, 0.6, 0.3);
    palm(b, 0.8, -0.44, 0.76, -0.1);
    if (age >= 3) for (const x of [-0.84, 0.84]) cannon(b, x, 0.52, 1.12, 0, 0.8);
  });
}

/** Palácio Imperial: Persépolis, com o terraço de relevos, a Porta de Todas as Nações e a apadana de colunas de touros. */
function palace(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Terraço alto, com a fila de tributários em relevo
  b.masonry(0, 0, 0, 3.72, 0.34, 3.72, m.stone, { block: 0.3 });
  b.box(0, 0.32, 0, 3.76, 0.04, 3.76, m.trim);
  b.paving(0, 0.365, 0, 3.6, 3.6, m.trim);
  b.faces(3.72, 3.72, (length, front) => b.spread(26, length - 0.2, (x, i) => {
    if (front && Math.abs(x) < 0.86) return;
    b.box(x, 0.06, 0.006, 0.05, 0.13, 0.02, i % 3 ? m.trim : primary);
    b.box(x, 0.19, 0.006, 0.035, 0.035, 0.02, i % 3 ? m.trim : GOLD);
  }));
  // Escadaria central
  b.steps(0, 0, 1.6, 0.9, 0.34, 0.26, 7, m.trim);
  b.at(0, 0.36, 0, 0, () => {
    // Apadana: torres nos cantos, pórtico de colunas altas e o salão do trono acima do telhado
    b.at(0, 0, -0.76, 0, () => {
      b.masonry(0, 0, -0.18, 2.5, 1.12, 1.4, m.wall, { course: 0.065, block: 0.14, vary: 0.32 });
      buttresses(c, 0, 2.5, 1.04, 0.9);
      b.spread(3, 1.4, (x) => b.at(x, 0, 0.52, 0, () => b.arch(0, 0, 0, 0.24, 0.62, DARK, GOLD, 0.04)));
      b.spread(9, 2.3, (x) => column(c, x, 0, 0.92, 1.12, 0.048));
      b.spread(8, 2.02, (x) => column(c, x, 0, 0.68, 1.12, 0.044));
      b.at(0, 1.12, 0.1, 0, () => {
        b.spread(16, 2.4, (x) => b.box(x, 0, 0, 0.05, 0.05, 2.0, WOOD));
        b.box(0, 0.05, 0, 2.62, 0.06, 2.0, m.trim);
        glazedBand(c, 0.11, 2.58, 1.96, 0.16);
        terrace(c, 0.27, 2.62, 2.0);
        crown(b, 0.27, 2.64, 2.02, 0.14, m.wall, STEPPED);
      });
      for (const s of [-1, 1]) b.at(s * 1.46, 0, 0.72, 0, () => gateTower(c, 0.5, 0.56, 1.5));
      for (const s of [-1, 1]) b.at(s * 1.46, 0, -0.62, 0, () => gateTower(c, 0.5, 0.56, 1.36));
      b.at(0, 1.4, -0.14, 0, () => {
        b.masonry(0, 0, 0, 1.3, 0.5, 0.94, age ? m.paint : m.wall, { course: 0.06, block: 0.1, vary: 0.45 });
        b.at(0, 0, 0.47, 0, () => b.spread(5, 1.0, (x) => b.arch(x, 0, 0, 0.13, 0.32, DARK, GOLD, 0.022)));
        b.at(0.65, 0, 0, Math.PI / 2, () => b.spread(3, 0.6, (x) => b.arch(x, 0, 0, 0.13, 0.32, DARK, GOLD, 0.022)));
        b.box(0, 0.5, 0, 1.36, 0.04, 1.0, GOLD);
        if (age >= 2) {
          b.cylinder(0, 0.54, 0, 0.42, 0.1, m.wall, 16);
          b.dome(0, 0.64, 0, 0.44, 0.52, age >= 3 ? [0.04, 0.44, 0.46] : m.paint, 18);
          b.lathe(0, 1.13, 0, [[0.04, 0], [0.07, 0.07], [0.02, 0.13], [0, 0.26]], GOLD, 7);
        } else {
          terrace(c, 0.54, 1.3, 0.94);
          crown(b, 0.54, 1.36, 1.0, 0.13, GOLD, STEPPED);
          brazier(b, 0, 0.54, 0, 0.4);
        }
      });
    });
    // Porta de Todas as Nações, guardada por touros alados
    b.at(0, 0, 1.12, 0, () => {
      for (const s of [-1, 1]) {
        b.at(s * 0.42, 0, 0, 0, () => gateTower(c, 0.36, 0.42, 1.0));
        lamassu(c, s * 0.42, 0, 0.42, 0.4);
      }
      b.masonry(0, 0.62, 0, 0.5, 0.22, 0.3, age ? m.paint : m.wall, { course: 0.07, block: 0.12, vary: 0.45 });
      b.box(0, 0, 0, 0.48, 0.62, 0.1, DARK);
      b.box(0, 0.84, 0, 0.5, 0.03, 0.34, GOLD);
      crown(b, 0.87, 0.5, 0.34, 0.1, age ? tint(m.paint, 1.3) : m.wall, STEPPED);
    });
    for (const s of [-1, 1]) {
      hangingGarden(c, s * 1.3, 0, 0.74, 0.72, 0.24, s + 1);
      palm(b, s * 1.6, 1.1, 0.8, -0.1 * s);
      brazier(b, s * 0.84, 0, 1.56, 0.36);
      flag(c, s * 1.22, 1.56, 1.45);
    }
    beast(b, 1.0, 0, 1.12, 0.56, GOLD, { lying: true });
    beast(b, -1.0, 0, 1.12, 0.56, GOLD, { lying: true });
    b.spread(4, 0.6, (x, i) => roundShield(b, x + 1.4, 0.2, 1.4, 0.07, i % 2 ? accent : primary, BRONZE));
  });
}

export const mesopotamia: Style = {
  palettes: [
    { wall: [0.43, 0.28, 0.14], stone: [0.31, 0.22, 0.13], trim: [0.68, 0.5, 0.29], column: [0.36, 0.21, 0.1], roof: [0.62, 0.45, 0.2], paint: [0.4, 0.17, 0.08] },
    { wall: [0.56, 0.35, 0.18], stone: [0.37, 0.27, 0.17], trim: [0.8, 0.62, 0.38], column: [0.8, 0.66, 0.46], roof: [0.68, 0.48, 0.22], paint: [0.02, 0.12, 0.46] },
    { wall: [0.51, 0.32, 0.18], stone: [0.33, 0.27, 0.2], trim: [0.82, 0.66, 0.44], column: [0.76, 0.66, 0.5], roof: [0.64, 0.46, 0.24], paint: [0.02, 0.22, 0.46] },
    { wall: [0.61, 0.42, 0.24], stone: [0.4, 0.33, 0.26], trim: [0.88, 0.76, 0.55], column: [0.86, 0.78, 0.62], roof: [0.68, 0.5, 0.28], paint: [0.02, 0.3, 0.42] },
  ],
  crop: "canal",
  vaulted: true,
  house, wall, flag, monument, column, cityCenter, temple, library, barracks, tower, castle, palace,
  villageHall(c) {
    house(c, 1.34, 0.86, 0.62);
    for (const s of [-1, 1]) c.b.at(s * 0.3, 0, 0.5, 0, () => gateTower(c, 0.24, 0.24, 0.7));
  },
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) column(c, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), h, 0.034);
    b.spread(Math.round(w / 0.16), w - 0.04, (x) => b.box(x, h, 0, 0.04, 0.05, d + 0.14, WOOD));
    b.at(0, h + 0.05, 0, 0, () => {
      b.box(0, 0, 0, w + 0.04, 0.07, d + 0.04, m.wall);
      b.box(0, 0.02, 0, w + 0.055, 0.03, d + 0.055, primary);
      terrace(c, 0.07, w + 0.03, d + 0.03);
      crown(b, 0.07, w + 0.04, d + 0.04, 0.09, m.wall, STEPPED);
    });
  },
  tree: ({ b }, x, z, scale) => palm(b, x, z, scale, -0.1),
};
