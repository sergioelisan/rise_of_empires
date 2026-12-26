// Egito: paredes em talude, cornija em gola, pilonos, obeliscos, colunas papiriformes e pintura viva.

import { tint, v2, v3, type Rgb } from "../lowpoly";
import { banner, beast, brazier, cannon, crown, DARK, figure, GOLD, merlons, palm, roundShield, spearRack, WATER, WOOD, type Ctx, type Style } from "./kit";

const TEAL: Rgb = [0.04, 0.34, 0.4];
const RED: Rgb = [0.55, 0.12, 0.06];
const LAPIS: Rgb = [0.05, 0.12, 0.42];

/** Coluna papiriforme: base estreita, fuste com faixas pintadas e capitel em campânula. */
function column({ b, m, age }: Ctx, x: number, y: number, z: number, h: number, r: number): void {
  b.cylinder(x, y, z, r * 1.4, h * 0.05, m.stone, 9);
  b.lathe(x, y + h * 0.05, z, [[r * 0.8, 0], [r * 1.08, h * 0.12], [r * 0.85, h * 0.62]], m.column, 9, 0.84);
  const bands = age ? [m.paint, GOLD, RED] : [m.trim, m.stone, m.trim];
  bands.forEach((color, i) => b.cylinder(x, y + h * (0.67 + i * 0.035), z, r * 0.94, h * 0.035, color, 9));
  b.lathe(x, y + h * 0.775, z, [[r * 0.85, 0], [r * 1.05, h * 0.07], [r * 1.65, h * 0.16]], age ? TEAL : m.column, 9, 1.35);
  b.box(x, y + h * 0.935, z, r * 1.9, h * 0.065, r * 1.9, m.trim);
}

/** Cornija em gola egípcia com caneluras coloridas e toro na base. */
function cavetto({ b, m, age, primary }: Ctx, y: number, w: number, d: number, h: number): void {
  b.box(0, y, 0, w + 0.03, h * 0.2, d + 0.03, m.trim);
  const p = (sx: number, sz: number, t: number) => {
    const out = 0.05 * t * t;
    return v3(sx * (w / 2 + out), y + h * (0.2 + 0.62 * t), sz * (d / 2 + out));
  };
  const colors = age ? [m.paint, m.trim, primary, m.trim] : [m.trim, tint(m.trim, 0.85)];
  const strip = (length: number, at: (u: number, t: number) => ReturnType<typeof v3>) => {
    const count = Math.max(4, Math.round(length / 0.045));
    for (let i = 0; i < count; i++) {
      for (const [t0, t1] of [[0, 0.55], [0.55, 1]]) {
        const [u0, u1] = [i / count, (i + 1) / count];
        b.quad(at(u0, t0), at(u1, t0), at(u1, t1), at(u0, t1), colors[i % colors.length]);
      }
    }
  };
  const mix = (a: ReturnType<typeof v3>, c: ReturnType<typeof v3>, u: number) => a.lerp(c, u);
  strip(w, (u, t) => mix(p(-1, 1, t), p(1, 1, t), u));
  strip(d, (u, t) => mix(p(1, 1, t), p(1, -1, t), u));
  b.box(0, y + h * 0.8, 0, w + 0.11, h * 0.2, d + 0.11, m.trim);
  b.paving(0, y + h + 0.004, 0, w + 0.02, d + 0.02, tint(m.wall, 0.82), 0.17);
}

/** Fileira de hieróglifos: sinais simples em cores alternadas sobre as duas faces visíveis. */
function glyphs({ b, m, age }: Ctx, y: number, w: number, d: number, size: number): void {
  if (age === 0) return;
  const inks = [LAPIS, RED, TEAL, tint(m.wall, 0.45)];
  b.faces(w, d, (length) => {
    const count = Math.floor((length - 0.06) / (size * 1.25));
    b.spread(count, length - size * 1.6, (x, i) => {
      const ink = inks[(i * 7 + 3) % inks.length];
      switch ((i * 5) % 4) {
        case 0: // olho
          b.box(x, y + size * 0.35, 0, size * 0.85, size * 0.2, 0.012, ink);
          b.box(x, y + size * 0.15, 0, size * 0.2, size * 0.7, 0.012, ink);
          break;
        case 1: // cana
          b.box(x - size * 0.15, y, 0, size * 0.16, size, 0.012, ink);
          b.box(x + size * 0.12, y + size * 0.4, 0, size * 0.36, size * 0.5, 0.012, ink);
          break;
        case 2: // água
          for (const t of [0.05, 0.4, 0.75]) b.box(x, y + size * t, 0, size * 0.8, size * 0.16, 0.012, ink);
          break;
        default: // disco e cajado
          b.box(x, y + size * 0.62, 0, size * 0.45, size * 0.36, 0.012, ink);
          b.box(x, y, 0, size * 0.14, size * 0.6, 0.012, ink);
      }
    });
  });
}

function house(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const inset = h * 0.07;
  b.masonry(0, 0, 0, w, h, d, m.wall, { inset, vary: 0.22 });
  b.box(0, 0, 0, w + 0.02, h * 0.1, d + 0.02, m.stone);
  const [tw, td] = [w - inset * 2, d - inset * 2];
  cavetto(c, h, tw, td, 0.12);
  const lean = inset * 0.6;
  b.faces(w, d, (length, front) => {
    b.at(0, 0, -lean, 0, () => {
      const count = Math.max(1, Math.floor(length / 0.3));
      b.spread(count, (count - 1) * 0.27, (x) => {
        if (front && Math.abs(x) < 0.14) return;
        b.opening(x, h * 0.62, 0.008, 0.08, h * 0.2, DARK, m.trim, 0.02);
      });
      if (!front) return;
      b.box(0, 0, 0.03, 0.3, h * 0.72, 0.05, m.trim);
      b.box(0, 0, 0.036, 0.16, h * 0.56, 0.05, DARK);
      b.box(0, h * 0.6, 0.04, 0.2, h * 0.07, 0.05, m.paint);
      b.box(0, h * 0.6, 0.046, 0.06, h * 0.07, 0.05, GOLD);
    });
  });
  // Toldo do terraço e captador de vento
  const roofY = h + 0.12;
  const [ax, az] = [-w * 0.18, -d * 0.12];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(ax + sx * w * 0.17, roofY, az + sz * d * 0.18, 0.024, 0.22, 0.024, WOOD);
  for (let i = 0; i < 5; i++) {
    b.box(ax + (i - 2) * w * 0.078, roofY + 0.22, az, w * 0.078, 0.02, d * 0.44, i % 2 ? m.trim : primary);
  }
  b.masonry(w * 0.26, roofY, -d * 0.2, 0.15, 0.17, 0.15, m.wall, { block: 0.08, course: 0.06 });
  b.at(w * 0.26, roofY, -d * 0.2 + 0.075, 0, () => b.box(0, 0.06, 0, 0.09, 0.08, 0.012, DARK));
  if (age >= 3) b.dome(w * 0.26, roofY + 0.17, -d * 0.2, 0.085, 0.1, m.trim, 8);
}

/** Um torreão de pilono com cornija e relevos. */
function pylon(c: Ctx, w: number, d: number, h: number): void {
  const { b, m, age, primary } = c;
  const inset = h * 0.075;
  b.masonry(0, 0, 0, w, h, d, m.wall, { inset, vary: 0.18 });
  b.box(0, 0, 0, w + 0.02, h * 0.07, d + 0.02, m.stone);
  cavetto(c, h, w - inset * 2, d - inset * 2, 0.13);
  // Relevo do faraó e fileiras de hieróglifos, encostados na parede inclinada
  b.at(0, 0, -inset * 0.35, 0, () => {
    b.at(0, 0, d / 2, 0, () => {
      b.box(0, h * 0.18, 0, w * 0.6, h * 0.36, 0.014, tint(m.wall, 1.16));
      if (!age) return;
      b.box(-0.02, h * 0.19, 0.01, w * 0.13, h * 0.17, 0.014, primary);
      b.box(-0.02, h * 0.36, 0.01, w * 0.17, h * 0.09, 0.014, RED);
      b.box(-0.02, h * 0.45, 0.01, w * 0.1, h * 0.07, 0.014, GOLD);
      b.beam([w * 0.05, h * 0.41, 0.02], [w * 0.24, h * 0.49, 0.02], 0.022, RED);
    });
  });
  const near = inset * 1.25;
  glyphs(c, h * 0.62, w - near, d - near, 0.07);
  glyphs(c, h * 0.78, w - near * 1.2, d - near * 1.2, 0.07);
}

function obelisk({ b, m, age }: Ctx, x: number, z: number, h: number): void {
  const granite: Rgb = age ? [0.64, 0.36, 0.25] : m.stone;
  b.at(x, 0, z, 0, () => {
    b.masonry(0, 0, 0, 0.2, 0.07, 0.2, m.stone);
    b.masonry(0, 0.07, 0, 0.13, h, 0.13, granite, { inset: 0.022, block: 0.13, course: 0.25, vary: 0.14 });
    b.faces(0.112, 0.112, () => {
      for (let i = 0; i < 8; i++) b.box(0, 0.13 + (h - 0.16) * (i / 8), 0, i % 2 ? 0.045 : 0.025, h * 0.055, 0.012, tint(granite, 0.5));
    });
    b.addPyramidRoof(v2(0, 0), h + 0.07, v2(0.09, 0.09), 0.12, GOLD);
  });
}

function sphinx({ b, m }: Ctx, x: number, z: number, scale: number, yaw = 0): void {
  b.at(x, 0, z, yaw, () => {
    b.box(0, 0, 0.08, 0.32, 0.12, 0.98, m.stone);
    b.at(0, 0.12, 0, 0, () => {
      beast(b, 0, 0, 0, 1, m.trim, { lying: true });
      // Toucado listrado
      b.box(0, 0.36, 0.42, 0.28, 0.2, 0.12, GOLD);
      b.box(0, 0.56, 0.44, 0.2, 0.05, 0.16, GOLD);
      for (const s of [-1, 1]) b.box(s * 0.12, 0.28, 0.48, 0.06, 0.26, 0.05, LAPIS);
    });
  }, scale);
}

function flag({ b, primary, accent }: Ctx, x: number, z: number, h: number): void {
  b.cylinder(x, 0, z, 0.028, h, tint(WOOD, 1.5), 6, 0.018);
  b.lathe(x, h, z, [[0.045, 0], [0.05, 0.05], [0, 0.09]], GOLD, 7);
  // Flâmulas compridas em duas cores
  for (const [y, color, length] of [[0.95, primary, 0.42], [0.85, accent, 0.34], [0.75, primary, 0.26]] as const) {
    b.plate([[0, 0], [length * 0.6, -0.03], [length, -0.09], [length * 0.6, 0.07], [0, 0.085]], x, h * y - 0.05, z + 0.01, 0.018, color);
  }
}

function monument(c: Ctx, x: number, z: number, scale: number): void {
  c.b.at(x, 0, z, 0, () => obelisk(c, 0, 0, 0.62), scale);
}

/** Faraó sentado, em granito com ouro. */
function pharaoh({ b, m }: Ctx, x: number, y: number, z: number, scale: number): void {
  b.at(x, y, z, 0, () => {
    b.box(0, 0, 0, 0.34, 0.08, 0.44, m.stone);
    b.box(0, 0.08, -0.06, 0.3, 0.24, 0.28, m.trim);
    b.box(0, 0.32, -0.17, 0.3, 0.16, 0.06, m.trim);
    const skin = tint(m.trim, 1.08);
    for (const s of [-1, 1]) {
      b.box(s * 0.07, 0.08, 0.13, 0.09, 0.27, 0.09, skin);
      b.box(s * 0.07, 0.31, 0.04, 0.1, 0.08, 0.27, skin);
      b.box(s * 0.16, 0.36, -0.03, 0.06, 0.28, 0.09, skin);
      b.box(s * 0.1, 0.66, -0.01, 0.06, 0.17, 0.08, LAPIS);
    }
    b.box(0, 0.36, -0.06, 0.25, 0.32, 0.15, skin);
    b.box(0, 0.58, 0.02, 0.2, 0.06, 0.02, GOLD);
    b.box(0, 0.69, -0.03, 0.15, 0.17, 0.15, skin);
    b.box(0, 0.8, -0.05, 0.2, 0.08, 0.17, GOLD);
    b.lathe(0, 0.88, -0.05, [[0.07, 0], [0.085, 0.07], [0.04, 0.18], [0.05, 0.22]], [0.88, 0.84, 0.74], 7);
  }, scale);
}

function wall({ b, m }: Ctx, length: number, h: number): void {
  b.masonry(0, 0, 0, length, h, 0.14, m.wall, { inset: 0.02, course: 0.07, block: 0.15 });
  b.box(0, h, 0, length, 0.03, 0.12, m.trim);
  merlons(b, h + 0.03, 0, length, 0.1, m.trim, { round: true, depth: 0.08 });
}

function cityCenter(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Palácio do faraó: salão hipostilo elevado ao fundo, pilono de entrada, tanque sagrado e obelisco.
  b.masonry(0, 0, -0.1, 2.72, 0.12, 2.4, m.stone);
  b.paving(0, 0.123, 0.4, 2.6, 1.3, m.stone);
  b.at(0, 0.12, 0, 0, () => {
    b.at(0, 0, -0.78, 0, () => {
      b.at(-0.02, 0, 0, 0, () => {
        b.masonry(0, 0, 0, 2.3, 0.86, 0.94, m.wall, { inset: 0.05, vary: 0.2 });
        glyphs(c, 0.68, 2.23, 0.87, 0.075);
        glyphs(c, 0.5, 2.25, 0.9, 0.075);
        cavetto(c, 0.86, 2.2, 0.84, 0.13);
      });
      // Segundo pavimento com clerestório
      b.at(0, 0.98, -0.02, 0, () => {
        b.masonry(0, 0, 0, 1.16, 0.46, 0.68, m.wall, { inset: 0.03, vary: 0.2 });
        b.faces(1.14, 0.66, (length) => b.spread(Math.round(length / 0.16), length - 0.16, (x) => b.opening(x, 0.18, -0.006, 0.055, 0.18, DARK, m.trim, 0.018)));
        cavetto(c, 0.46, 1.1, 0.62, 0.11);
        if (age >= 2) crown(b, 0.57, 1.16, 0.68, 0.1, m.trim, { round: true });
        // Disco solar alado
        b.at(0, 0.38, 0.335, 0, () => {
          roundShield(b, 0, 0.02, 0, 0.075, RED, GOLD);
          for (const s of [-1, 1]) for (const [k, len] of [[0, 0.3], [1, 0.22]] as const) b.beam([s * 0.07, 0.03 - k * 0.04, 0.02], [s * len, 0.06 - k * 0.05, 0.02], 0.034, k ? TEAL : GOLD);
        });
      });
      // Toldos e claraboias no terraço
      for (const s of [-1, 1]) {
        b.at(s * 0.85, 0.99, 0.02, 0, () => {
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.17, 0, sz * 0.2, 0.026, 0.24, 0.026, WOOD);
          for (let i = 0; i < 5; i++) b.box((i - 2) * 0.08, 0.24, 0, 0.08, 0.02, 0.48, i % 2 ? m.trim : primary);
        });
      }
      b.at(0, 1.55, 0, 0, () => {
        for (const x of [-0.3, 0.3]) b.masonry(x, 0, -0.05, 0.16, 0.13, 0.2, m.wall, { block: 0.08, course: 0.06 });
      });
      // Pórtico de papiros
      b.spread(8, 2.02, (x) => column(c, x, 0, 0.66, 0.68, 0.052));
      b.box(0, 0.68, 0.6, 2.16, 0.07, 0.26, m.trim);
      b.at(0, 0, 0.6, 0, () => cavetto(c, 0.75, 2.14, 0.24, 0.1));
      b.at(0, 0, 0.45, 0, () => b.opening(0, 0, 0.02, 0.26, 0.54, DARK, GOLD, 0.04));
    });
    // Pilono de entrada
    for (const s of [-1, 1]) {
      b.at(s * 0.36, 0, 0.72, 0, () => pylon(c, 0.44, 0.3, 0.82));
      sphinx(c, s * 0.3, 1.06, 0.3);
    }
    b.at(0, 0, 0.72, 0, () => {
      b.masonry(0, 0.46, 0, 0.34, 0.14, 0.2, m.wall);
      cavetto(c, 0.6, 0.32, 0.18, 0.09);
      b.box(0, 0.46, 0.1, 0.24, 0.06, 0.02, primary);
    });
    pharaoh(c, -0.98, 0, 0.36, 0.72);
    obelisk(c, -0.98, 0.86, 1.05);
    // Tanque sagrado com lótus
    b.box(0.98, 0, 0.42, 0.56, 0.06, 0.8, m.trim);
    b.box(0.98, 0.045, 0.42, 0.46, 0.02, 0.7, WATER);
    for (const [x, z] of [[0.88, 0.24], [1.06, 0.4], [0.9, 0.6]]) {
      b.cylinder(x, 0.065, z, 0.045, 0.008, [0.16, 0.4, 0.14], 7);
      b.lathe(x, 0.07, z, [[0.012, 0], [0.032, 0.035]], [0.86, 0.5, 0.6], 6);
    }
    palm(b, 1.22, 0.92, 0.78, -0.1);
    palm(b, 0.72, 0.88, 0.62, 0.1);
    palm(b, -1.24, 0.1, 0.8);
  });
  for (const s of [-1, 1]) flag(c, s * 0.62, 1.06, 1.35);
}

function temple(c: Ctx): void {
  const { b, m, age } = c;
  // Luxor: pilono monumental com mastros, dois obeliscos, esfinges e nave hipostila.
  b.masonry(0, 0, 0, 1.76, 0.08, 1.8, m.stone);
  b.paving(0, 0.083, 0.62, 1.7, 0.52, m.stone);
  b.at(0, 0.08, 0, 0, () => {
    b.masonry(0, 0, -0.42, 1.32, 0.62, 0.84, m.wall, { inset: 0.03, vary: 0.2 });
    b.at(0, 0, -0.42, 0, () => {
      glyphs(c, 0.44, 1.28, 0.8, 0.07);
      cavetto(c, 0.62, 1.24, 0.76, 0.11);
      b.masonry(0, 0.72, -0.02, 0.56, 0.24, 0.66, m.wall, { vary: 0.2 });
      b.faces(0.56, 0.62, (length) => b.spread(4, length - 0.14, (x) => b.opening(x, 0.78, 0, 0.05, 0.12, DARK, m.trim, 0.014)));
      b.at(0, 0, -0.02, 0, () => cavetto(c, 0.96, 0.54, 0.64, 0.09));
    });
    for (const s of [-1, 1]) {
      b.at(s * 0.47, 0, 0.26, 0, () => pylon(c, 0.66, 0.34, 1.16));
      flag(c, s * 0.24, 0.48, 1.52);
      obelisk(c, s * 0.62, 0.62, 0.86);
      pharaoh(c, s * 0.36, 0, 0.58, 0.46);
      sphinx(c, s * 0.2, 0.76, 0.24);
    }
    b.at(0, 0, 0.26, 0, () => {
      b.masonry(0, 0.56, 0, 0.3, 0.2, 0.24, m.wall);
      cavetto(c, 0.76, 0.3, 0.24, 0.1);
      b.at(0, 0, 0.1, 0, () => {
        b.box(0, 0, -0.02, 0.26, 0.56, 0.04, DARK);
        roundShield(b, 0, 0.67, 0.02, 0.05, RED, GOLD);
        for (const s of [-1, 1]) b.beam([s * 0.04, 0.67, 0.035], [s * 0.14, 0.69, 0.035], 0.026, TEAL);
      });
    });
    if (age >= 2) brazier(b, 0, 0, 0.84, 0.2);
  });
}

function library(c: Ctx): void {
  const { b, m, age, primary } = c;
  // Casa da Vida: pórtico pintado, Thoth e o escriba sentado, observatório no terraço.
  b.masonry(0, 0, -0.1, 1.76, 0.1, 1.52, m.stone);
  b.steps(0, 0, 0.66, 0.5, 0.1, 0.16, 3, m.trim);
  b.at(0, 0.1, -0.22, 0, () => {
    b.masonry(0, 0, -0.1, 1.5, 0.76, 0.96, m.wall, { inset: 0.04, vary: 0.2 });
    b.at(0, 0, -0.1, 0, () => {
      glyphs(c, 0.58, 1.44, 0.9, 0.075);
      glyphs(c, 0.4, 1.46, 0.92, 0.075);
      glyphs(c, 0.22, 1.48, 0.94, 0.075);
      cavetto(c, 0.76, 1.42, 0.88, 0.13);
    });
    b.at(0, 0, 0.4, 0, () => b.opening(0, 0, 0, 0.24, 0.5, DARK, GOLD, 0.035));
    b.spread(6, 1.36, (x) => column(c, x, 0, 0.62, 0.64, 0.05));
    b.box(0, 0.64, 0.56, 1.5, 0.06, 0.34, m.trim);
    b.at(0, 0, 0.56, 0, () => cavetto(c, 0.7, 1.48, 0.32, 0.1));
    // Observatório escalonado
    b.at(-0.2, 0.88, -0.12, 0, () => {
      b.masonry(0, 0, 0, 0.66, 0.26, 0.54, m.wall, { inset: 0.02 });
      cavetto(c, 0.26, 0.6, 0.48, 0.08);
      b.masonry(0, 0.34, 0, 0.36, 0.22, 0.32, m.wall, { inset: 0.015 });
      b.at(0, 0.38, 0.155, 0, () => b.box(0, 0, 0, 0.1, 0.12, 0.012, DARK));
      cavetto(c, 0.56, 0.32, 0.28, 0.07);
      if (age >= 3) b.dome(0, 0.63, 0, 0.15, 0.16, GOLD, 10);
      else {
        // Relógio de sol
        b.cylinder(0, 0.63, 0, 0.1, 0.02, GOLD, 10);
        b.plate([[-0.05, 0], [0.05, 0], [-0.05, 0.11]], 0, 0.65, 0.01, 0.02, primary);
      }
    });
    b.spread(3, 0.24, (x) => b.beam([0.5 + x, 0.9, -0.3], [0.5 + x, 0.9, 0.06], 0.06, [0.88, 0.76, 0.5]));
  });
  // Thoth de cabeça de íbis
  b.box(0.62, 0, 0.72, 0.22, 0.14, 0.22, m.stone);
  figure(b, 0.62, 0.14, 0.72, 0.42, TEAL);
  b.beam([0.62, 0.54, 0.75], [0.62, 0.45, 0.87], 0.028, GOLD);
  b.cylinder(0.62, 0.56, 0.72, 0.045, 0.03, GOLD, 8);
  b.at(-0.62, 0, 0.72, 0, () => pharaoh(c, 0, 0, 0, 0.56));
  palm(b, 0.86, 0.36, 0.62, -0.08);
  flag(c, -0.84, 0.74, 1.1);
}

function barracks(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  // Buhen: fortaleza de tijolo cru com ameias arredondadas, portão em pilono e pátio de carros.
  b.paving(0, 0.012, 0, 1.78, 1.78, tint(m.stone, 0.9));
  b.at(0, 0, -0.82, 0, () => wall(c, 1.7, 0.42));
  b.at(-0.82, 0, 0, Math.PI / 2, () => wall(c, 1.7, 0.42));
  b.at(0.82, 0, 0, Math.PI / 2, () => wall(c, 1.7, 0.32));
  for (const s of [-1, 1]) b.at(s * 0.66, 0, 0.82, 0, () => wall(c, 0.36, 0.32));
  b.at(-0.1, 0, -0.44, 0, () => house(c, 1.1, 0.58, 0.64));
  for (const [x, z, h] of [[-0.78, -0.78, 0.86], [0.78, -0.78, 0.78], [0.78, 0.78, 0.5]]) {
    b.at(x, 0, z, 0, () => {
      b.masonry(0, 0, 0, 0.3, h, 0.3, m.wall, { inset: 0.025, course: 0.08, block: 0.13 });
      b.box(0, h, 0, 0.3, 0.035, 0.3, m.trim);
      crown(b, h + 0.035, 0.3, 0.3, 0.09, m.trim, { round: true });
    });
  }
  for (const s of [-1, 1]) b.at(s * 0.3, 0, 0.78, 0, () => pylon(c, 0.32, 0.24, 0.66));
  b.masonry(0, 0.42, 0.78, 0.32, 0.12, 0.14, m.wall);
  b.box(0, 0, 0.77, 0.3, 0.42, 0.06, DARK);
  b.box(0, 0.44, 0.85, 0.18, 0.08, 0.02, primary);
  // Escudos de couro bovino, de topo arredondado
  b.spread(4, 0.84, (x, i) => b.arch(x - 0.1, 0.1, -0.12, 0.12, 0.23, i % 2 ? accent : primary, [0.86, 0.78, 0.62], 0.018));
  chariot(c, 0.3, 0.24, -0.5, 0.85);
  spearRack(b, -0.44, 0.24, 0.3);
  flag(c, 0.62, -0.3, 1.3);
  if (age >= 3) cannon(b, -0.4, 0, 0.5, 0.2, 0.9);
}

function chariot({ b, primary }: Ctx, x: number, z: number, yaw: number, scale: number): void {
  b.at(x, 0, z, yaw, () => {
    for (const s of [-1, 1]) {
      b.at(0, 0, s * 0.15, 0, () => {
        for (let i = 0; i < 8; i++) {
          const [p, q] = [(i * Math.PI) / 4, ((i + 1) * Math.PI) / 4];
          b.beam([Math.cos(p) * 0.13, 0.13 + Math.sin(p) * 0.13, 0], [Math.cos(q) * 0.13, 0.13 + Math.sin(q) * 0.13, 0], 0.025, GOLD);
          if (i < 4) b.beam([Math.cos(p) * -0.13, 0.13 - Math.sin(p) * 0.13, 0], [Math.cos(p) * 0.13, 0.13 + Math.sin(p) * 0.13, 0], 0.016, WOOD);
        }
      });
      b.box(0.02, 0.15, s * 0.1, 0.24, 0.18, 0.02, primary);
    }
    b.box(0.02, 0.13, 0, 0.26, 0.025, 0.22, WOOD);
    b.box(0.14, 0.15, 0, 0.02, 0.22, 0.22, primary);
    b.beam([0.1, 0.14, 0], [0.56, 0.24, 0], 0.028, WOOD);
    b.beam([0.55, 0.25, -0.12], [0.55, 0.25, 0.12], 0.025, GOLD);
  }, scale);
}

function tower(c: Ctx): void {
  const { b, m, age, primary } = c;
  b.box(0, 0, 0, 0.84, 0.1, 0.84, m.stone);
  b.masonry(0, 0.1, 0, 0.76, 1.42, 0.76, m.wall, { inset: 0.09, course: 0.09, block: 0.17 });
  b.at(0, 0.1, 0.36, 0, () => {
    b.box(0, 0, 0, 0.26, 0.42, 0.04, m.trim);
    b.box(0, 0, 0.006, 0.15, 0.33, 0.04, DARK);
  });
  glyphs(c, 0.62, 0.695, 0.695, 0.08);
  glyphs(c, 0.76, 0.68, 0.68, 0.08);
  b.faces(0.63, 0.63, () => {
    b.spread(2, 0.24, (x) => b.opening(x, 1.14, 0, 0.055, 0.19, DARK, m.trim, 0.018));
  });
  b.at(0.335, 0, 0, Math.PI / 2, () => banner(b, 0, 0.26, 0.05, 0.2, 0.32, primary, GOLD));
  cavetto(c, 1.52, 0.58, 0.58, 0.15);
  crown(b, 1.67, 0.7, 0.7, 0.13, m.trim, { round: true });
  // Pavilhão do vigia
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) column(c, sx * 0.17, 1.67, sz * 0.17, 0.3, 0.026);
  b.at(0, 0, 0, 0, () => cavetto(c, 1.97, 0.42, 0.42, 0.09));
  b.box(0, 2.06, 0, 0.3, 0.03, 0.3, primary);
  if (age >= 2) brazier(b, 0, 2.09, 0, 0.22);
}

/** Castelo: fortaleza de tijolo com muralha dupla, portão migdol entre torreões e a torre do comandante. */
function castle(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  const turret = (x: number, z: number, w: number, h: number) => b.at(x, 0, z, 0, () => {
    b.masonry(0, 0, 0, w, h, w, m.wall, { inset: 0.035, course: 0.085, block: 0.15 });
    glyphs(c, h * 0.7, w - 0.045, w - 0.045, 0.06);
    b.box(0, h, 0, w, 0.04, w, m.trim);
    crown(b, h + 0.04, w, w, 0.11, m.trim, { round: true });
  });
  // Antemuro baixo e fosso
  b.masonry(0, 0, 0, 2.76, 0.16, 2.76, tint(m.stone, 0.9), { inset: 0.05 });
  b.paving(0, 0.165, 0, 2.6, 2.6, m.stone);
  b.at(0, 0.16, 0, 0, () => {
    b.at(0, 0, -1.14, 0, () => wall(c, 2.2, 0.68));
    b.at(-1.14, 0, 0, Math.PI / 2, () => wall(c, 2.2, 0.68));
    b.at(1.14, 0, 0, Math.PI / 2, () => wall(c, 2.2, 0.5));
    for (const s of [-1, 1]) b.at(s * 0.84, 0, 1.14, 0, () => wall(c, 0.6, 0.5));
    turret(-1.12, -1.12, 0.42, 1.15);
    turret(1.12, -1.12, 0.42, 1.1);
    turret(-1.12, 1.12, 0.36, 0.76);
    turret(1.12, 1.12, 0.36, 0.76);
    turret(1.14, 0.02, 0.3, 0.7);
    // Migdol: dois torreões altos com janelas do harém e o portão recuado
    for (const s of [-1, 1]) b.at(s * 0.4, 0, 1.08, 0, () => {
      pylon(c, 0.42, 0.42, 1.02);
      crown(b, 1.15, 0.36, 0.36, 0.09, m.trim, { round: true });
    });
    b.at(0, 0, 0.98, 0, () => {
      b.masonry(0, 0.52, 0, 0.44, 0.3, 0.26, m.wall);
      b.box(0, 0, 0.06, 0.4, 0.52, 0.08, DARK);
      b.at(0, 0.66, 0.14, 0, () => {
        roundShield(b, 0, 0, 0, 0.06, RED, GOLD);
        for (const s of [-1, 1]) b.beam([s * 0.05, 0, 0.02], [s * 0.17, 0.03, 0.02], 0.03, TEAL);
      });
      cavetto(c, 0.82, 0.42, 0.24, 0.09);
    });
    // Torre do comandante, em talude
    b.at(-0.16, 0, -0.42, 0, () => {
      b.masonry(0, 0, 0, 1.24, 1.0, 1.0, m.wall, { inset: 0.07, vary: 0.2 });
      glyphs(c, 0.76, 1.14, 0.9, 0.08);
      glyphs(c, 0.58, 1.165, 0.925, 0.08);
      b.at(0, 0, 0.5, 0, () => b.opening(0, 0, -0.01, 0.22, 0.44, DARK, GOLD, 0.04));
      for (const s of [-1, 1]) b.at(s * 0.36, 0, 0.485, 0, () => banner(b, 0, 0.06, 0.02, 0.18, 0.42, s > 0 ? primary : accent, GOLD));
      cavetto(c, 1.0, 1.1, 0.86, 0.13);
      crown(b, 1.13, 1.18, 0.94, 0.12, m.trim, { round: true });
      b.at(-0.1, 1.13, -0.06, 0, () => {
        b.masonry(0, 0, 0, 0.64, 0.42, 0.56, m.wall, { inset: 0.03, vary: 0.2 });
        b.faces(0.62, 0.54, () => b.spread(2, 0.26, (x) => b.opening(x, 0.14, 0, 0.07, 0.17, DARK, m.trim, 0.018)));
        cavetto(c, 0.42, 0.58, 0.5, 0.1);
        if (age >= 2) {
          b.dome(0, 0.52, 0, 0.24, 0.27, age >= 3 ? TEAL : m.trim, 14);
          b.lathe(0, 0.78, 0, [[0.025, 0], [0.045, 0.05], [0, 0.16]], GOLD, 6);
        } else brazier(b, 0, 0.52, 0, 0.26);
      });
    });
    chariot(c, 0.62, 0.5, -0.6, 0.95);
    spearRack(b, -0.68, 0.56, 0.3);
    palm(b, 0.78, -0.3, 0.72, 0.1);
    for (const s of [-1, 1]) {
      sphinx(c, s * 0.26, 1.44 - 0.12, 0.22);
      flag(c, s * 0.68, 1.26, 1.35);
    }
    if (age >= 3) for (const x of [-0.86, 0.86]) cannon(b, x, 0.52, 1.12, 0, 0.8);
  });
}

/** Palácio Imperial: pilono monumental com colossos, avenida de esfinges, tanques e o salão do trono em três andares. */
function palace(c: Ctx): void {
  const { b, m, age, primary, accent } = c;
  b.masonry(0, 0, 0, 3.72, 0.12, 3.72, m.stone, { inset: 0.03 });
  b.paving(0, 0.125, 0.4, 3.6, 2.8, tint(m.trim, 0.86));
  b.at(0, 0.12, 0, 0, () => {
    // Salão hipostilo e, sobre ele, o salão do trono
    b.at(0, 0, -1.06, 0, () => {
      b.masonry(0, 0, 0, 3.3, 0.94, 1.36, m.wall, { inset: 0.06, vary: 0.2 });
      for (const y of [0.74, 0.54]) glyphs(c, y, 3.2, 1.27, 0.09);
      cavetto(c, 0.94, 3.18, 1.24, 0.16);
      b.spread(12, 3.0, (x) => column(c, x, 0, 0.86, 0.78, 0.056));
      b.box(0, 0.78, 0.82, 3.16, 0.08, 0.3, m.trim);
      b.at(0, 0, 0.82, 0, () => cavetto(c, 0.86, 3.12, 0.26, 0.12));
      b.at(0, 0, 0.66, 0, () => b.opening(0, 0, 0, 0.36, 0.64, DARK, GOLD, 0.05));
      b.at(0, 1.1, -0.06, 0, () => {
        b.masonry(0, 0, 0, 1.84, 0.56, 0.98, m.wall, { inset: 0.04, vary: 0.2 });
        glyphs(c, 0.4, 1.78, 0.92, 0.08);
        cavetto(c, 0.56, 1.74, 0.88, 0.14);
        // Janela das aparições, com o disco solar alado
        b.at(0, 0, 0.47, 0, () => {
          b.opening(0, 0.06, 0, 0.34, 0.3, DARK, GOLD, 0.05);
          b.box(0, 0, 0.06, 0.6, 0.08, 0.14, primary);
          roundShield(b, 0, 0.47, 0, 0.08, RED, GOLD);
          for (const s of [-1, 1]) for (const [k, len] of [[0, 0.46], [1, 0.34]] as const) b.beam([s * 0.08, 0.48 - k * 0.045, 0.02], [s * len, 0.51 - k * 0.055, 0.02], 0.04, k ? TEAL : GOLD);
        });
        b.at(0, 0.7, -0.04, 0, () => {
          b.masonry(0, 0, 0, 0.98, 0.4, 0.62, m.wall, { inset: 0.03, vary: 0.2 });
          b.faces(0.95, 0.6, (length) => b.spread(Math.round(length / 0.18), length - 0.18, (x) => b.opening(x, 0.12, 0, 0.06, 0.18, DARK, m.trim, 0.018)));
          cavetto(c, 0.4, 0.92, 0.56, 0.12);
          if (age >= 2) {
            b.dome(0, 0.52, 0, 0.26, 0.3, age >= 3 ? TEAL : GOLD, 14);
            b.lathe(0, 0.8, 0, [[0.03, 0], [0.05, 0.05], [0, 0.18]], GOLD, 6);
          } else b.addPyramidRoof(v2(0, 0), 0.52, v2(0.66, 0.5), 0.3, GOLD);
        });
      });
      // Toldos nos terraços laterais
      for (const s of [-1, 1]) b.at(s * 1.26, 1.1, 0, 0, () => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.2, 0, sz * 0.3, 0.03, 0.28, 0.03, WOOD);
        for (let i = 0; i < 5; i++) b.box((i - 2) * 0.095, 0.28, 0, 0.095, 0.022, 0.72, i % 2 ? m.trim : primary);
      });
    });
    // Tanques com palmeiras, dos dois lados da avenida
    for (const s of [-1, 1]) {
      b.box(s * 1.18, 0, 0.42, 0.66, 0.06, 0.9, m.trim);
      b.box(s * 1.18, 0.045, 0.42, 0.54, 0.02, 0.78, WATER);
      for (const [x, z] of [[-0.1, -0.22], [0.12, 0.02], [-0.06, 0.24]]) b.cylinder(s * 1.18 + x, 0.065, 0.42 + z, 0.05, 0.008, [0.16, 0.4, 0.14], 7);
      palm(b, s * 1.62, 0.1, 0.86, -0.08 * s);
      palm(b, s * 1.62, 0.78, 0.74, -0.08 * s);
      for (const z of [0.2, 0.62]) sphinx(c, s * 0.42, z, 0.34);
    }
    // Pilono de entrada, com mastros e colossos do faraó
    for (const s of [-1, 1]) {
      b.at(s * 0.86, 0, 1.24, 0, () => pylon(c, 1.24, 0.42, 1.18));
      pharaoh(c, s * 0.46, 0, 1.6, 0.72);
      obelisk(c, s * 1.52, 1.66, 0.98);
      for (const x of [0.7, 1.1]) flag(c, s * x, 1.5, 1.72);
    }
    b.at(0, 0, 1.24, 0, () => {
      b.masonry(0, 0.62, 0, 0.5, 0.24, 0.3, m.wall);
      cavetto(c, 0.86, 0.48, 0.28, 0.12);
      b.box(0, 0, 0.04, 0.46, 0.62, 0.1, DARK);
      b.box(0, 0.66, 0.155, 0.36, 0.09, 0.02, primary);
      b.box(0, 0.68, 0.165, 0.1, 0.05, 0.02, accent);
    });
  });
}

export const egito: Style = {
  palettes: [
    { wall: [0.45, 0.3, 0.16], stone: [0.36, 0.25, 0.15], trim: [0.66, 0.49, 0.28], column: [0.6, 0.43, 0.22], roof: [0.6, 0.44, 0.2], paint: RED },
    { wall: [0.64, 0.46, 0.24], stone: [0.49, 0.36, 0.2], trim: [0.86, 0.68, 0.4], column: [0.86, 0.66, 0.38], roof: [0.7, 0.5, 0.24], paint: TEAL },
    { wall: [0.62, 0.51, 0.34], stone: [0.43, 0.36, 0.24], trim: [0.88, 0.76, 0.54], column: [0.84, 0.7, 0.48], roof: [0.66, 0.5, 0.28], paint: LAPIS },
    { wall: [0.69, 0.57, 0.38], stone: [0.46, 0.31, 0.23], trim: [0.92, 0.84, 0.66], column: [0.88, 0.76, 0.56], roof: [0.7, 0.54, 0.3], paint: TEAL },
  ],
  crop: "canal",
  house, wall, flag, monument, column, cityCenter, temple, library, barracks, tower, castle, palace,
  villageHall(c) {
    house(c, 1.36, 0.86, 0.66);
    for (const s of [-1, 1]) c.b.at(s * 0.36, 0, 0.62, 0, () => pylon(c, 0.36, 0.22, 0.56));
  },
  shed(c, w, d, h) {
    const { b, m, primary } = c;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) column(c, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), h, 0.036);
    b.box(0, h, 0, w + 0.04, 0.05, d + 0.04, m.trim);
    b.at(0, h + 0.05, 0, 0, () => cavetto(c, 0, w + 0.02, d + 0.02, 0.09));
    // Esteira de junco com barras da nação
    const strips = Math.round(w / 0.12);
    b.spread(strips, w - 0.12, (x, i) => b.box(x, h + 0.14, 0, 0.12, 0.02, d, i % 3 === 1 ? primary : tint(m.roof, i % 2 ? 0.9 : 1.1)));
  },
  tree: ({ b }, x, z, scale) => palm(b, x, z, scale),
};
