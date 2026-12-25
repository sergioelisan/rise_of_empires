// Guarda-roupa de cada civilização: tropas de linha, atiradores, cavaleiros e cidadãos por era.

import { BRONZE, GOLD } from "../architecture/kit";
import type { Rgb } from "../lowpoly";
import { LINEN, RED, STEEL, type ShieldName, type WeaponName } from "./gear";
import type { Uniform } from "./soldier";

type Ages<T> = [T, T, T, T];
type Prow = "ram" | "eye" | "lotus" | "lion" | "dragon";

export interface Army {
  infantry: Ages<Uniform>;
  archer: Ages<Uniform>;
  rider: Ages<Uniform>;
  citizen: Ages<Uniform>;
  /** Unidade única a pé (o carro egípcio usa os uniformes de `rider`). */
  elite?: Uniform;
  shields: [ShieldName, ShieldName, ShieldName];
  /** Arma corpo a corpo da Era Clássica e haste da Idade Média. */
  sword: WeaponName;
  polearm: WeaponName;
  horse: Rgb;
  barding: "saddle" | "pelt" | "plumes" | "scale" | "tassels";
  prow: Prow;
  hull: Rgb;
  sail: "square" | "lateen" | "battened";
}

const BRONZE_BRIGHT: Rgb = [0.66, 0.4, 0.12];
const NAVY: Rgb = [0.05, 0.08, 0.16];
const WHITE: Rgb = [0.82, 0.79, 0.72];
const BLACK_IRON: Rgb = [0.13, 0.12, 0.12];

const uniform = (skin: Rgb, base: Partial<Uniform>) => (over: Partial<Uniform>): Uniform => ({
  skin, armor: "tunic", body: "primary", cloth: "primary", legs: "bare", legColor: LINEN, metal: BRONZE_BRIGHT, hat: "none",
  hem: 0.4, ...base, ...over,
});

const rome = uniform([0.62, 0.36, 0.22], {});
const greece = uniform([0.6, 0.34, 0.2], {});
const egypt = uniform([0.4, 0.2, 0.1], { cloth: LINEN });
const persia = uniform([0.5, 0.28, 0.16], { beard: true, legs: "trousers", legColor: "accent" });
const china = uniform([0.68, 0.42, 0.25], { legs: "trousers", legColor: NAVY });

export const ARMIES: Record<string, Army> = {
  roma: {
    infantry: [
      rome({ armor: "muscle", hat: "montefortino", legs: "greaves" }),
      rome({ armor: "mail", metal: STEEL, hat: "galea", hem: 0.45 }),
      rome({ armor: "plate", metal: STEEL, hat: "bascinet", legs: "trousers", legColor: "accent", hem: 0.25 }),
      rome({ armor: "plate", metal: STEEL, hat: "morion", legs: "baggy", legColor: "primary", hem: 0 }),
    ],
    archer: [
      rome({ body: WHITE, cloth: WHITE, hat: "hair", hem: 0.4 }),
      rome({ armor: "tunic", hat: "pilos", metal: BRONZE_BRIGHT }),
      rome({ armor: "mail", metal: STEEL, hat: "bascinet", legs: "trousers", legColor: "primary", hem: 0.3 }),
      rome({ armor: "coat", hat: "morion", metal: STEEL, legs: "boots", legColor: WHITE, hem: 0 }),
    ],
    rider: [
      rome({ armor: "muscle", hat: "montefortino", cape: "primary" }),
      rome({ armor: "scale", metal: STEEL, hat: "galea", cape: "primary" }),
      rome({ armor: "plate", metal: STEEL, hat: "bascinet", legs: "trousers", legColor: STEEL, cape: "accent" }),
      rome({ armor: "plate", metal: STEEL, hat: "morion", legs: "boots", legColor: "primary", cape: "primary" }),
    ],
    citizen: [
      rome({ body: "primary", hat: "hair" }), rome({ body: "primary", hat: "petasos" }),
      rome({ hat: "petasos", legs: "trousers", legColor: [0.24, 0.15, 0.08] }),
      rome({ hat: "petasos", legs: "boots", legColor: [0.24, 0.15, 0.08], cloth: LINEN }),
    ],
    elite: rome({ armor: "segmented", metal: STEEL, hat: "galea", cape: "primary", hem: 0.45 }),
    shields: ["round", "scutum", "kite"], sword: "gladius", polearm: "halberd",
    horse: [0.3, 0.14, 0.06], barding: "saddle", prow: "ram", hull: [0.26, 0.11, 0.05], sail: "square",
  },
  grecia: {
    infantry: [
      greece({ armor: "linen", body: "primary", hat: "pilos", hem: 0.35 }),
      greece({ armor: "linen", hat: "corinthian", legs: "greaves", hem: 0.4 }),
      greece({ armor: "lamellar", metal: STEEL, hat: "kranos", legs: "boots", legColor: "primary", hem: 0.5, beard: true }),
      greece({ armor: "tunic", body: "primary", cloth: WHITE, hat: "fez", legs: "trousers", legColor: WHITE, hem: 0.55 }),
    ],
    archer: [
      greece({ body: WHITE, cloth: WHITE, hat: "petasos" }),
      greece({ armor: "linen", hat: "felt" }),
      greece({ armor: "scale", metal: STEEL, hat: "kranos", legs: "boots", legColor: "primary", hem: 0.45 }),
      greece({ body: "primary", cloth: WHITE, hat: "fez", legs: "trousers", legColor: WHITE, hem: 0.5 }),
    ],
    rider: [
      greece({ armor: "tunic", hat: "petasos", cape: "primary" }),
      greece({ armor: "muscle", hat: "corinthian", cape: "primary" }),
      greece({ armor: "lamellar", metal: STEEL, hat: "kranos", legs: "trousers", legColor: STEEL, cape: "primary", beard: true }),
      greece({ armor: "coat", hat: "fez", legs: "boots", legColor: WHITE, cape: "accent" }),
    ],
    citizen: [
      greece({ body: "primary", cloth: "primary", hat: "petasos" }), greece({ body: "primary", hat: "petasos", hem: 0.5 }),
      greece({ hat: "petasos", hem: 0.55, beard: true }), greece({ cloth: WHITE, hat: "petasos", legs: "baggy", legColor: "primary", hem: 0 }),
    ],
    elite: greece({ armor: "muscle", hat: "corinthian", legs: "greaves", cape: "primary", hem: 0.4 }),
    shields: ["round", "aspis", "kite"], sword: "kopis", polearm: "pike",
    horse: [0.5, 0.44, 0.36], barding: "pelt", prow: "eye", hull: [0.24, 0.12, 0.05], sail: "square",
  },
  egito: {
    infantry: [
      egypt({ armor: "bare", hat: "wig", hem: 0.35 }),
      egypt({ armor: "scale", metal: BRONZE, hat: "nemes", hem: 0.45 }),
      egypt({ armor: "mail", metal: STEEL, hat: "mamluk", legs: "baggy", legColor: LINEN, hem: 0.4, cloth: "primary", beard: true }),
      egypt({ armor: "coat", hat: "tarboosh", legs: "baggy", legColor: LINEN, hem: 0, beard: true }),
    ],
    archer: [
      egypt({ armor: "bare", hat: "headcloth", hem: 0.3 }),
      egypt({ armor: "bare", hat: "nemes", hem: 0.45 }),
      egypt({ armor: "robe", hat: "mamluk", metal: STEEL, legs: "baggy", cloth: "primary", hem: 0.5, beard: true }),
      egypt({ armor: "tunic", hat: "tarboosh", legs: "baggy", legColor: "accent", hem: 0.2, beard: true }),
    ],
    rider: [
      egypt({ armor: "bare", hat: "wig" }),
      egypt({ armor: "scale", metal: GOLD, hat: "khepresh", cape: "accent" }),
      egypt({ armor: "mail", metal: STEEL, hat: "mamluk", legs: "baggy", legColor: "accent", cloth: "primary", cape: "primary", beard: true }),
      egypt({ armor: "coat", hat: "tarboosh", legs: "baggy", legColor: LINEN, cape: "accent", beard: true }),
    ],
    citizen: [
      egypt({ armor: "bare", hat: "headcloth", hem: 0.35 }), egypt({ armor: "bare", hat: "headcloth", hem: 0.5 }),
      egypt({ body: "primary", cloth: "primary", hat: "headcloth", hem: 0.8 }), egypt({ body: "primary", cloth: "primary", hat: "tarboosh", hem: 0.85 }),
    ],
    shields: ["cowhide", "cowhide", "round"], sword: "khopesh", polearm: "halberd",
    horse: [0.38, 0.2, 0.09], barding: "plumes", prow: "lotus", hull: [0.42, 0.27, 0.1], sail: "lateen",
  },
  persia: {
    infantry: [
      persia({ armor: "tunic", hat: "assyrian", hem: 0.5 }),
      persia({ armor: "scale", metal: BRONZE, hat: "assyrian", hem: 0.6 }),
      persia({ armor: "mail", metal: STEEL, hat: "kulahKhud", legs: "boots", hem: 0.5 }),
      persia({ armor: "robe", hat: "qizilbash", legs: "boots", hem: 0.6 }),
    ],
    archer: [
      persia({ armor: "tunic", hat: "headcloth", hem: 0.45 }),
      persia({ armor: "robe", hat: "felt", hem: 0.65 }),
      persia({ armor: "scale", metal: STEEL, hat: "kulahKhud", legs: "boots", hem: 0.45 }),
      persia({ armor: "coat", hat: "qizilbash", legs: "boots", hem: 0 }),
    ],
    rider: [
      persia({ armor: "tunic", hat: "felt" }),
      persia({ armor: "scale", metal: BRONZE, hat: "assyrian", cape: "primary" }),
      persia({ armor: "scale", metal: STEEL, hat: "kulahKhud", legColor: STEEL, cape: "primary" }),
      persia({ armor: "plate", metal: STEEL, hat: "qizilbash", legs: "boots", cape: "primary" }),
    ],
    citizen: [
      persia({ hat: "headcloth", hem: 0.5 }), persia({ hat: "felt", hem: 0.55 }),
      persia({ armor: "robe", hat: "headcloth", hem: 0.7 }), persia({ armor: "robe", hat: "qizilbash", hem: 0.7 }),
    ],
    elite: persia({ armor: "robe", hat: "tiara", hem: 0.85, cloth: "primary", metal: GOLD }),
    shields: ["round", "wicker", "round"], sword: "scimitar", polearm: "pike",
    horse: [0.09, 0.06, 0.05], barding: "scale", prow: "lion", hull: [0.2, 0.1, 0.05], sail: "lateen",
  },
  china: {
    infantry: [
      china({ armor: "tunic", hat: "topknot", hem: 0.45 }),
      china({ armor: "lamellar", metal: BLACK_IRON, hat: "han", hem: 0.5 }),
      china({ armor: "lamellar", metal: STEEL, hat: "ming", legs: "boots", legColor: "primary", hem: 0.6 }),
      china({ armor: "coat", hat: "qing", legs: "boots", hem: 0 }),
    ],
    archer: [
      china({ armor: "tunic", body: LINEN, hat: "topknot", hem: 0.4 }),
      china({ armor: "robe", hat: "topknot", hem: 0.55 }),
      china({ armor: "scale", metal: BLACK_IRON, hat: "ming", hem: 0.5 }),
      china({ armor: "coat", hat: "qing", legs: "boots", hem: 0 }),
    ],
    rider: [
      china({ armor: "tunic", hat: "topknot", cape: "accent" }),
      china({ armor: "lamellar", metal: BLACK_IRON, hat: "han", cape: "primary" }),
      china({ armor: "lamellar", metal: STEEL, hat: "ming", legs: "boots", cape: RED }),
      china({ armor: "coat", hat: "qing", legs: "boots", cape: "accent" }),
    ],
    citizen: [
      china({ hat: "bamboo", hem: 0.3 }), china({ hat: "bamboo", hem: 0.4 }),
      china({ hat: "bamboo", hem: 0.45, cloth: "primary" }), china({ hat: "bamboo", legs: "boots", hem: 0.4 }),
    ],
    elite: china({ armor: "lamellar", metal: BLACK_IRON, hat: "han", hem: 0.5, cape: "accent" }),
    shields: ["round", "tiger", "round"], sword: "jian", polearm: "ji",
    horse: [0.34, 0.2, 0.12], barding: "tassels", prow: "dragon", hull: [0.3, 0.08, 0.04], sail: "battened",
  },
};
