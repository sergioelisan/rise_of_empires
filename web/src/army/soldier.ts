// O corpo comum a toda unidade humana, vestido segundo um uniforme.

import type { Builder } from "../architecture/builder";
import { DARK, GOLD, WOOD } from "../architecture/kit";
import { tint, v3, type Rgb } from "../lowpoly";
import { HAIR, HATS, LEATHER, LINEN, SHIELDS, WEAPONS, type Colors, type HatName, type ShieldName, type WeaponName } from "./gear";

export type Armor =
  | "bare" | "tunic" | "robe" | "linen" | "muscle" | "segmented" | "scale" | "lamellar" | "mail" | "plate" | "coat";
/** Uma cor fixa ou uma das cores do jogador. */
export type Cloth = Rgb | "primary" | "accent";

export interface Uniform {
  skin: Rgb;
  armor: Armor;
  /** Cor da couraça, do tecido ou da casaca. */
  body: Cloth;
  /** Mangas e barra da túnica. */
  cloth: Cloth;
  legs: "bare" | "greaves" | "trousers" | "baggy" | "boots";
  legColor: Cloth;
  metal: Rgb;
  hat: HatName;
  beard?: boolean;
  cape?: Cloth;
  /** Comprimento da barra, de 0 (nenhuma) a 1 (até o pé). */
  hem: number;
}

export interface Kit {
  weapon?: WeaponName;
  shield?: ShieldName;
  back?: "quiver" | "basket" | "bow" | "pack";
  seated?: boolean;
}

const HANDS: Partial<Record<WeaponName, { right: Point; left: Point; held?: "left" }>> = {
  bow: { right: [0.1, 0.55, 0.07], left: [0.3, 0.55, -0.02], held: "left" },
  longbow: { right: [0.1, 0.58, 0.07], left: [0.31, 0.58, -0.02], held: "left" },
  javelin: { right: [0.02, 0.76, 0.2], left: [0.18, 0.48, -0.14] },
  atlatl: { right: [0.0, 0.74, 0.22], left: [0.2, 0.5, -0.14] },
  daneaxe: { right: [0.16, 0.5, 0.12], left: [0.15, 0.4, -0.08] },
  katana: { right: [0.17, 0.5, 0.08], left: [0.13, 0.42, -0.04] },
  crossbow: { right: [0.13, 0.5, 0.05], left: [0.26, 0.5, -0.04] },
  repeater: { right: [0.13, 0.48, 0.05], left: [0.27, 0.48, -0.04] },
  musket: { right: [0.13, 0.48, 0.08], left: [0.34, 0.54, 0.02] },
  sling: { right: [0.02, 0.8, 0.24], left: [0.2, 0.5, -0.16] },
  sabre: { right: [0.14, 0.64, 0.24], left: [0.16, 0.46, -0.1] },
  book: { right: [0.2, 0.46, 0.09], left: [0.2, 0.46, -0.09] },
  pointer: { right: [0.2, 0.64, 0.2], left: [0.16, 0.5, -0.2] },
  lance: { right: [0.12, 0.48, 0.2], left: [0.16, 0.46, -0.1] },
};
type Point = [number, number, number];

export function soldier(b: Builder, u: Uniform, player: { primary: Rgb; accent: Rgb }, kit: Kit): void {
  const c: Colors = { ...player, metal: u.metal };
  const dye = (cloth: Cloth): Rgb => (typeof cloth === "string" ? player[cloth] : cloth);
  const [body, cloth, legs] = [dye(u.body), dye(u.cloth), dye(u.legColor)];

  // Pernas
  const covered = u.legs === "trousers" || u.legs === "baggy" || u.legs === "boots";
  for (const s of [-1, 1]) {
    const stride = s * 0.045;
    const [hip, knee, foot]: Point[] = kit.seated
      ? [[0, 0.34, s * 0.07], [0.13, 0.27, s * 0.19], [0.06, 0.05, s * 0.2]]
      : [[0, 0.36, s * 0.065], [0.02 + stride, 0.19, s * 0.075], [stride - 0.01, 0.035, s * 0.08]];
    b.beam(hip, knee, u.legs === "baggy" ? 0.125 : 0.095, covered ? legs : u.skin);
    b.beam(knee, foot, u.legs === "baggy" ? 0.105 : 0.078, u.legs === "boots" ? LEATHER : covered ? legs : u.legs === "greaves" ? u.metal : u.skin);
    b.box(foot[0] + 0.025, foot[1] - 0.035, foot[2], 0.13, 0.05, 0.075, LEATHER);
  }

  // Barra da túnica, saiote de tiras ou manto longo
  const drop = 0.36 - 0.33 * u.hem;
  const strips = ["muscle", "segmented", "linen"].includes(u.armor);
  if (u.hem > 0 && !kit.seated) {
    const wide = 0.13 + 0.05 * u.hem;
    b.loftY([[drop, wide, wide * 1.12], [drop + 0.03, wide * 0.98, wide * 1.1], [0.38, 0.108, 0.13]],
      (row, k) => (row === 0 ? player.accent : strips && k % 2 ? tint(LEATHER, 2.2) : tint(cloth, k % 2 ? 0.88 : 1.06)), 12);
  } else if (u.hem > 0) {
    b.loftY([[0.3, 0.15, 0.17], [0.39, 0.108, 0.13]], cloth, 10);
  }

  // Tronco: seções comuns, com o desenho da couraça por cima
  const chest: [number, number, number][] = [[0.35, 0.108, 0.13], [0.45, 0.1, 0.122], [0.57, 0.12, 0.152], [0.64, 0.1, 0.14], [0.675, 0.05, 0.06]];
  const plates = (rows: number, paint: (row: number, side: number) => Rgb, sides = 12) => {
    // Fileiras que se sobrepõem como telhas: cada uma abre um pouco na borda de baixo
    const step = 0.3 / rows;
    for (let r = 0; r < rows; r++) {
      const y = 0.35 + r * step;
      const swell = 0.112 + 0.012 * Math.sin((r / rows) * Math.PI);
      b.loftY([[y, swell + 0.012, swell * 1.24 + 0.012], [y + step + 0.004, swell, swell * 1.22]], (_, k) => paint(r, k), sides);
    }
    b.loftY([[0.64, 0.105, 0.14], [0.675, 0.05, 0.06]], paint(rows, 0), 10);
  };
  switch (u.armor) {
    case "segmented":
      plates(6, (r) => tint(u.metal, r % 2 ? 0.78 : 1.15), 10);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0, 0.655 - i * 0.035, s * (0.12 + i * 0.028), 0.17, 0.035, 0.07, tint(u.metal, i % 2 ? 0.8 : 1.2));
      b.box(0.125, 0.4, 0, 0.02, 0.2, 0.025, GOLD);
      break;
    case "scale":
      plates(6, (r, k) => tint(u.metal, (r + k) % 2 ? 0.68 : 1.15));
      break;
    case "lamellar":
      plates(5, (r, k) => (r % 2 ? tint(body, k % 2 ? 0.9 : 1.15) : tint(u.metal, k % 2 ? 0.6 : 1)), 14);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0, 0.6 - i * 0.055, s * (0.165 + i * 0.01), 0.14, 0.05, 0.045, i % 2 ? body : tint(u.metal, 0.85));
      break;
    case "mail":
      plates(7, (r, k) => tint(u.metal, (r * 3 + k) % 2 ? 0.5 : 0.8), 14);
      // Sobreveste nas cores da nação
      b.box(0.115, 0.34, 0, 0.04, 0.3, 0.15, body);
      b.box(-0.115, 0.34, 0, 0.04, 0.3, 0.15, body);
      b.box(0.134, 0.47, 0, 0.012, 0.08, 0.08, player.accent);
      break;
    case "plate":
      b.loftY([[0.35, 0.13, 0.15], [0.42, 0.105, 0.125], [0.55, 0.14, 0.155], [0.64, 0.1, 0.14], [0.675, 0.05, 0.06]], tint(u.metal, 1.15), 10);
      b.beam([0.12, 0.62, -0.1], [0.12, 0.4, 0.1], 0.035, body);
      for (const s of [-1, 1]) b.addFacetedCrown(v3(0, 0.62, s * 0.16), 0.085, 0.065, 0, tint(u.metal, 1.3));
      break;
    case "muscle":
      b.loftY(chest, u.metal, 10);
      for (const s of [-1, 1]) {
        b.box(0.095, 0.53, s * 0.052, 0.05, 0.075, 0.085, tint(u.metal, 1.25));
        for (const y of [0.42, 0.475]) b.box(0.09, y, s * 0.032, 0.035, 0.04, 0.05, tint(u.metal, 1.12));
        b.box(0, 0.625, s * 0.1, 0.18, 0.04, 0.06, tint(u.metal, 0.85));
      }
      break;
    case "linen":
      b.loftY(chest, (row) => (row === 0 ? body : row === 1 ? LINEN : tint(LINEN, 1.08)), 10);
      b.loftY([[0.45, 0.108, 0.13], [0.49, 0.112, 0.138]], (_, k) => (k % 2 ? GOLD : body), 14);
      for (const s of [-1, 1]) b.beam([-0.09, 0.64, s * 0.085], [0.12, 0.58, s * 0.07], 0.05, body);
      break;
    case "coat":
      b.loftY([[0.22, 0.165, 0.18], [0.38, 0.115, 0.135], [0.57, 0.12, 0.152], [0.64, 0.1, 0.14], [0.675, 0.05, 0.06]], (row, k) => tint(body, row === 0 && k % 2 ? 0.86 : 1), 10);
      b.box(0.118, 0.28, 0, 0.03, 0.34, 0.055, player.accent);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box(0.124, 0.42 + i * 0.05, s * 0.042, 0.025, 0.016, 0.016, GOLD);
      for (const s of [-1, 1]) b.beam([0.115, 0.62, s * 0.1], [0.125, 0.39, s * -0.1], 0.032, LINEN);
      break;
    case "bare":
      b.loftY(chest, u.skin, 10);
      for (const s of [-1, 1]) b.box(0.09, 0.54, s * 0.05, 0.045, 0.06, 0.08, tint(u.skin, 1.12));
      // Colar largo em faixas
      b.loftY([[0.6, 0.128, 0.158], [0.635, 0.112, 0.142], [0.67, 0.07, 0.085]], (row, k) => (row ? player.primary : k % 2 ? GOLD : player.accent), 12);
      break;
    case "robe":
      b.loftY(chest, (_, k) => (k % 2 ? body : tint(body, 0.82)), 12);
      b.beam([0.115, 0.63, -0.09], [0.12, 0.39, 0.1], 0.045, player.accent);
      for (const [y, z] of [[0.45, -0.06], [0.52, 0.06], [0.58, -0.02]]) b.box(0.122, y, z, 0.02, 0.035, 0.035, GOLD);
      break;
    default:
      b.loftY(chest, body, 10);
      b.box(0.09, 0.6, 0, 0.04, 0.05, 0.07, u.skin);
  }
  // Cinto
  b.loftY([[0.375, 0.122, 0.146], [0.41, 0.12, 0.144]], LEATHER, 10);
  b.box(0.124, 0.37, 0, 0.022, 0.045, 0.05, GOLD);

  if (u.cape) {
    const cape = dye(u.cape);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.075;
      b.beam([-0.1, 0.65, z * 0.8], [-0.2, kit.seated ? 0.24 : 0.14, z * 1.25], 0.074, tint(cape, i % 2 ? 0.82 : 1.1));
    }
    for (const s of [-1, 1]) b.beam([-0.08, 0.655, s * 0.11], [0.09, 0.64, s * 0.05], 0.04, cape);
  }

  // Cabeça
  b.cylinder(0, 0.655, 0, 0.045, 0.05, u.skin, 7);
  b.at(0, 0.69, 0, 0, () => {
    b.loftY([[0, 0.06, 0.055, 0.012], [0.04, 0.092, 0.085], [0.13, 0.1, 0.096], [0.19, 0.06, 0.06], [0.205, 0.01, 0.01]], u.skin, 9);
    b.box(0.1, 0.07, 0, 0.035, 0.04, 0.024, tint(u.skin, 1.12));
    for (const s of [-1, 1]) b.box(0.093, 0.105, s * 0.038, 0.014, 0.016, 0.022, DARK);
    if (u.beard) b.loftY([[-0.06, 0.022, 0.026, 0.075], [-0.01, 0.045, 0.055, 0.05], [0.035, 0.058, 0.076, 0.036]], (row, k) => tint(HAIR, (row + k) % 2 ? 1.8 : 2.8), 8);
    HATS[u.hat](b, c);
  });

  // Braços e o que eles seguram
  const hold = (kit.weapon && HANDS[kit.weapon]) ?? { right: [0.17, 0.44, 0.19] as Point, left: [0.17, 0.45, -0.17] as Point };
  const sleeve = u.armor === "bare" ? u.skin : u.armor === "coat" ? body : cloth;
  const long = u.armor === "coat" || u.armor === "robe" || u.armor === "lamellar" || u.armor === "mail" || u.armor === "plate";
  for (const [s, hand] of [[1, hold.right], [-1, hold.left]] as const) {
    const shoulder: Point = [0, 0.6, s * 0.155];
    const elbow: Point = [(shoulder[0] + hand[0]) / 2 - 0.045, (shoulder[1] + hand[1]) / 2 - 0.06, (shoulder[2] + hand[2]) / 2 + s * 0.045];
    b.beam(shoulder, elbow, 0.082, sleeve);
    b.beam(elbow, hand, 0.066, long ? tint(sleeve, 0.9) : u.skin);
    if (!long) b.box(hand[0] - 0.03, hand[1] - 0.01, hand[2], 0.045, 0.045, 0.078, u.armor === "bare" ? GOLD : LEATHER);
    b.box(hand[0] - 0.005, hand[1] - 0.03, hand[2], 0.06, 0.06, 0.06, u.skin);
  }
  if (kit.weapon) {
    const [x, y, z] = "held" in hold && hold.held === "left" ? hold.left : hold.right;
    b.at(x, y, z, 0, () => WEAPONS[kit.weapon!](b, c));
  }
  if (kit.shield) b.at(0.225, 0.46, -0.2, 0, () => SHIELDS[kit.shield!](b, c));

  switch (kit.back) {
    case "quiver":
      b.beam([-0.15, 0.36, -0.05], [-0.17, 0.64, 0.07], 0.085, tint(LEATHER, 1.8));
      b.beam([-0.165, 0.58, 0.045], [-0.168, 0.61, 0.058], 0.096, player.accent);
      for (const [dx, dz] of [[-0.02, 0], [0.02, 0.02], [0, -0.025]]) {
        b.beam([-0.17 + dx, 0.62, 0.07 + dz], [-0.175 + dx, 0.74, 0.11 + dz], 0.013, tint(WOOD, 2));
        b.box(-0.175 + dx, 0.71, 0.11 + dz, 0.034, 0.06, 0.012, player.primary);
      }
      break;
    case "basket":
      b.at(-0.19, 0.38, 0, 0, () => {
        b.loftY([[0, 0.07, 0.085], [0.12, 0.085, 0.105], [0.23, 0.09, 0.115]], (row, k) => tint([0.46, 0.29, 0.11], (row + k) % 2 ? 0.75 : 1.2), 9);
        b.loftY([[0.215, 0.096, 0.121], [0.245, 0.096, 0.121]], player.accent, 9);
      });
      for (const s of [-1, 1]) b.beam([-0.12, 0.63, s * 0.09], [0.1, 0.58, s * 0.09], 0.028, LEATHER);
      break;
    case "bow":
      b.at(-0.17, 0.5, 0, 0.9, () => WEAPONS.bow(b, c), 0.85);
      break;
    case "pack":
      b.box(-0.17, 0.42, 0, 0.1, 0.17, 0.2, LEATHER);
      b.beam([-0.17, 0.62, -0.12], [-0.17, 0.62, 0.12], 0.075, player.accent);
      break;
  }
}

