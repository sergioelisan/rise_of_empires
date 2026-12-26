// Guarda-roupa de cada civilização: tropas de linha, atiradores, cavaleiros e cidadãos por era.

import { BRONZE, GOLD } from "../architecture/kit";
import type { Rgb } from "../lowpoly";
import type { Crest } from "./emblems";
import { LEATHER, LINEN, RED, STEEL, type ShieldName, type WeaponName } from "./gear";
import type { Uniform } from "./soldier";

type Ages<T> = [T, T, T, T];
type Prow = "ram" | "eye" | "lotus" | "lion" | "dragon" | Crest;

export interface Army {
  infantry: Ages<Uniform>;
  archer: Ages<Uniform>;
  rider: Ages<Uniform>;
  citizen: Ages<Uniform>;
  /** O que o General usa por cima do uniforme de cavaleiro. */
  general: Partial<Uniform>[];
  /** Uniforme da unidade única; os carros e elefantes usam os de `rider`. */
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
const norse = uniform([0.68, 0.44, 0.32], { beard: true, legs: "trousers", legColor: [0.24, 0.16, 0.09] });
const punic = uniform([0.5, 0.28, 0.16], {});
const hindu = uniform([0.34, 0.18, 0.09], { legs: "baggy", legColor: LINEN });
const nippon = uniform([0.68, 0.44, 0.28], { legs: "baggy", legColor: NAVY });
const mongol = uniform([0.62, 0.38, 0.22], { legs: "boots", legColor: [0.24, 0.13, 0.06] });
const maya = uniform([0.46, 0.25, 0.13], { cloth: LINEN });
const mande = uniform([0.16, 0.08, 0.045], { legs: "baggy", legColor: LINEN });
const turk = uniform([0.58, 0.34, 0.21], { legs: "baggy", legColor: "accent" });
const english = uniform([0.68, 0.45, 0.33], { legs: "trousers", legColor: [0.3, 0.24, 0.17] });
const angkor = uniform([0.42, 0.23, 0.12], {});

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
    general: [{ armor: "muscle", hat: "centurion" }, { armor: "muscle", hat: "centurion" }, { metal: GOLD }, { metal: GOLD }],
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
    general: [{ armor: "muscle", metal: BRONZE_BRIGHT }, { metal: GOLD }, { metal: GOLD }, { cape: "primary" }],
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
    general: [{ armor: "scale", metal: GOLD, hat: "nemes" }, { cape: "primary" }, { metal: GOLD }, { cape: "primary" }],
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
    general: [{ armor: "scale", metal: GOLD, hat: "tiara" }, { metal: GOLD, hat: "tiara" }, { metal: GOLD }, { metal: GOLD }],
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
    general: [{ armor: "lamellar", metal: GOLD, hat: "han", cape: "primary" }, { metal: GOLD, cape: RED }, { metal: GOLD, cape: "primary" }, { cape: "primary" }],
    horse: [0.34, 0.2, 0.12], barding: "tassels", prow: "dragon", hull: [0.3, 0.08, 0.04], sail: "battened",
  },
  vikings: {
    infantry: [
      norse({ armor: "tunic", hat: "hair", hem: 0.4 }),
      norse({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.35 }),
      norse({ armor: "mail", metal: STEEL, hat: "kettle", hem: 0.45, cape: "accent" }),
      norse({ armor: "coat", hat: "tricorne", legs: "boots", legColor: WHITE, hem: 0, beard: false }),
    ],
    archer: [
      norse({ body: LINEN, hat: "hair", hem: 0.35 }),
      norse({ armor: "tunic", hat: "hood", hem: 0.4 }),
      norse({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.3 }),
      norse({ armor: "coat", hat: "tricorne", legs: "boots", hem: 0 }),
    ],
    rider: [
      norse({ armor: "tunic", hat: "hair", cape: [0.24, 0.17, 0.12] }),
      norse({ armor: "mail", metal: STEEL, hat: "spangenhelm", cape: "primary" }),
      norse({ armor: "plate", metal: STEEL, hat: "spangenhelm", legColor: STEEL, cape: "accent" }),
      norse({ armor: "plate", metal: STEEL, hat: "tricorne", legs: "boots", cape: "primary" }),
    ],
    citizen: [norse({ hat: "hair" }), norse({ hat: "hood" }), norse({ hat: "hood", hem: 0.5 }), norse({ hat: "petasos", legs: "boots", hem: 0.4 })],
    elite: norse({ armor: "bare", hat: "wolf", hem: 0.3, cloth: [0.24, 0.17, 0.12], cape: [0.2, 0.16, 0.13] }),
    shields: ["planks", "planks", "kite"], sword: "axe", polearm: "daneaxe",
    general: [{ armor: "mail", hat: "spangenhelm", metal: GOLD }, { metal: GOLD }, { metal: GOLD, cape: "primary" }, { metal: GOLD }],
    horse: [0.56, 0.42, 0.24], barding: "saddle", prow: "raven", hull: [0.24, 0.13, 0.06], sail: "square",
  },
  cartago: {
    infantry: [
      punic({ armor: "linen", hat: "pilos", hem: 0.35 }),
      punic({ armor: "linen", hat: "phrygian", legs: "greaves", hem: 0.4 }),
      punic({ armor: "mail", metal: STEEL, hat: "phrygian", legs: "boots", hem: 0.45, beard: true }),
      punic({ armor: "coat", hat: "tarboosh", legs: "baggy", legColor: LINEN, hem: 0, beard: true }),
    ],
    archer: [
      punic({ body: WHITE, cloth: WHITE, hat: "headcloth", hem: 0.4 }),
      punic({ armor: "tunic", hat: "pilos", hem: 0.4 }),
      punic({ armor: "scale", metal: STEEL, hat: "phrygian", hem: 0.45 }),
      punic({ armor: "robe", hat: "tarboosh", legs: "baggy", hem: 0.3, beard: true }),
    ],
    rider: [
      punic({ armor: "tunic", hat: "hair", cape: "primary" }),
      punic({ armor: "muscle", hat: "phrygian", cape: "primary" }),
      punic({ armor: "mail", metal: STEEL, hat: "phrygian", legs: "boots", cape: "primary", beard: true }),
      punic({ armor: "plate", metal: STEEL, hat: "tarboosh", legs: "boots", cape: "accent", beard: true }),
    ],
    citizen: [
      punic({ hat: "headcloth" }), punic({ hat: "headcloth", hem: 0.6, beard: true }),
      punic({ armor: "robe", hat: "headcloth", hem: 0.75, beard: true }), punic({ armor: "robe", hat: "tarboosh", hem: 0.75, beard: true }),
    ],
    elite: uniform([0.24, 0.12, 0.06], { hat: "hair", hem: 0.3 })({ body: LINEN, cloth: LINEN, cape: [0.6, 0.36, 0.1] }),
    shields: ["round", "aspis", "round"], sword: "kopis", polearm: "pike",
    general: [{ armor: "muscle", hat: "phrygian" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.44, 0.32, 0.2], barding: "pelt", prow: "tanit", hull: [0.26, 0.08, 0.08], sail: "square",
  },
  india: {
    infantry: [
      hindu({ armor: "bare", hat: "turban", hem: 0.4, cloth: LINEN }),
      hindu({ armor: "linen", hat: "turban", hem: 0.4 }),
      hindu({ armor: "mail", metal: STEEL, hat: "kulahKhud", hem: 0.45, beard: true }),
      hindu({ armor: "coat", hat: "turban", hem: 0, beard: true }),
    ],
    archer: [
      hindu({ armor: "bare", hat: "headcloth", hem: 0.35, cloth: LINEN }),
      hindu({ armor: "tunic", hat: "turban", hem: 0.5 }),
      hindu({ armor: "scale", metal: STEEL, hat: "turban", hem: 0.45, beard: true }),
      hindu({ armor: "robe", hat: "turban", hem: 0.45, beard: true }),
    ],
    rider: [
      hindu({ armor: "tunic", hat: "turban", cape: "accent" }),
      hindu({ armor: "scale", metal: BRONZE, hat: "turban", cape: "primary" }),
      hindu({ armor: "mail", metal: STEEL, hat: "kulahKhud", cape: "primary", beard: true }),
      hindu({ armor: "plate", metal: STEEL, hat: "turban", cape: "accent", beard: true }),
    ],
    citizen: [
      hindu({ armor: "bare", hat: "headcloth", hem: 0.3, cloth: LINEN }), hindu({ body: LINEN, cloth: LINEN, hat: "turban", hem: 0.5 }),
      hindu({ body: LINEN, cloth: LINEN, hat: "turban", hem: 0.55 }), hindu({ armor: "robe", hat: "turban", hem: 0.6 }),
    ],
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.68, 0.6, 0.5], barding: "plumes", prow: "wheel", hull: [0.34, 0.16, 0.06], sail: "lateen",
  },
  japao: {
    infantry: [
      nippon({ armor: "tunic", hat: "topknot", hem: 0.35 }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "jingasa", hem: 0.3 }),
      nippon({ armor: "lamellar", metal: STEEL, hat: "kabuto", hem: 0.35 }),
      nippon({ armor: "coat", hat: "jingasa", hem: 0 }),
    ],
    archer: [
      nippon({ armor: "tunic", body: LINEN, hat: "topknot", hem: 0.4 }),
      nippon({ armor: "robe", hat: "topknot", hem: 0.45 }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "jingasa", hem: 0.3 }),
      nippon({ armor: "robe", hat: "jingasa", hem: 0.3 }),
    ],
    rider: [
      nippon({ armor: "tunic", hat: "topknot", cape: "accent" }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "kabuto" }),
      nippon({ armor: "lamellar", metal: BLACK_IRON, hat: "kabuto", cape: "accent" }),
      nippon({ armor: "plate", metal: BLACK_IRON, hat: "kabuto", cape: "primary" }),
    ],
    citizen: [
      nippon({ hat: "bamboo", hem: 0.3 }), nippon({ hat: "bamboo", hem: 0.45 }),
      nippon({ armor: "robe", hat: "bamboo", hem: 0.5 }), nippon({ armor: "robe", hat: "bamboo", legColor: "accent", hem: 0.5 }),
    ],
    elite: nippon({ armor: "lamellar", metal: BLACK_IRON, body: "accent", cloth: "primary", hat: "kabuto", hem: 0.4 }),
    shields: ["round", "wicker", "round"], sword: "katana", polearm: "naginata",
    general: [{ armor: "lamellar", metal: GOLD, hat: "kabuto" }, { metal: GOLD, cape: "accent" }, { metal: GOLD }, { metal: GOLD, cape: "accent" }],
    horse: [0.16, 0.1, 0.07], barding: "tassels", prow: "mon", hull: [0.2, 0.09, 0.05], sail: "battened",
  },
  mongolia: {
    infantry: [
      mongol({ armor: "tunic", hat: "malgai", hem: 0.55 }),
      mongol({ armor: "lamellar", metal: LEATHER, hat: "mongolHelm", hem: 0.5 }),
      mongol({ armor: "lamellar", metal: STEEL, hat: "mongolHelm", hem: 0.55, beard: true }),
      mongol({ armor: "coat", hat: "malgai", hem: 0 }),
    ],
    archer: [
      mongol({ armor: "tunic", hat: "malgai", hem: 0.5 }),
      mongol({ armor: "robe", hat: "malgai", hem: 0.55 }),
      mongol({ armor: "scale", metal: LEATHER, hat: "mongolHelm", hem: 0.5 }),
      mongol({ armor: "coat", hat: "malgai", hem: 0 }),
    ],
    rider: [
      mongol({ armor: "tunic", hat: "malgai" }),
      mongol({ armor: "lamellar", metal: LEATHER, hat: "mongolHelm", cape: "primary" }),
      mongol({ armor: "lamellar", metal: STEEL, hat: "mongolHelm", cape: "primary", beard: true }),
      mongol({ armor: "plate", metal: STEEL, hat: "mongolHelm", cape: "accent" }),
    ],
    citizen: [
      mongol({ hat: "malgai", hem: 0.5 }), mongol({ armor: "robe", hat: "malgai", hem: 0.6 }),
      mongol({ armor: "robe", hat: "malgai", hem: 0.65 }), mongol({ armor: "robe", hat: "malgai", hem: 0.7 }),
    ],
    elite: mongol({ armor: "lamellar", metal: LEATHER, hat: "malgai", hem: 0.5 }),
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "halberd",
    general: [{ armor: "lamellar", metal: GOLD, hat: "mongolHelm", cape: "primary" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.4, 0.24, 0.11], barding: "tassels", prow: "tamga", hull: [0.26, 0.13, 0.06], sail: "battened",
  },
  maias: {
    infantry: [
      maya({ armor: "bare", hat: "featherband", hem: 0.3 }),
      maya({ armor: "linen", hat: "featherband", hem: 0.35 }),
      maya({ armor: "scale", metal: [0.05, 0.4, 0.27], hat: "jaguar", hem: 0.35 }),
      maya({ armor: "linen", hat: "jaguar", legs: "trousers", legColor: "primary", hem: 0.3 }),
    ],
    archer: [
      maya({ armor: "bare", hat: "hair", hem: 0.3 }),
      maya({ armor: "bare", hat: "featherband", hem: 0.35 }),
      maya({ armor: "linen", hat: "featherband", hem: 0.35 }),
      maya({ armor: "tunic", hat: "featherband", legs: "trousers", legColor: LINEN, hem: 0.3 }),
    ],
    rider: [
      maya({ armor: "bare", hat: "featherband", cape: "accent" }),
      maya({ armor: "linen", hat: "jaguar", cape: "primary" }),
      maya({ armor: "scale", metal: [0.05, 0.4, 0.27], hat: "jaguar", cape: "primary" }),
      maya({ armor: "linen", hat: "jaguar", legs: "trousers", legColor: "primary", cape: "accent" }),
    ],
    citizen: [
      maya({ armor: "bare", hat: "hair", hem: 0.3 }), maya({ armor: "bare", hat: "petasos", hem: 0.4 }),
      maya({ body: LINEN, hat: "petasos", hem: 0.5 }), maya({ body: LINEN, hat: "petasos", legs: "trousers", hem: 0.4 }),
    ],
    elite: maya({ armor: "linen", hat: "jaguar", cape: [0.64, 0.38, 0.1], hem: 0.35 }),
    shields: ["chimalli", "chimalli", "chimalli"], sword: "macuahuitl", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "jaguar" }, { armor: "scale", metal: GOLD }, { metal: GOLD }, { armor: "scale", metal: GOLD }],
    horse: [0.46, 0.26, 0.12], barding: "plumes", prow: "glyph", hull: [0.3, 0.17, 0.07], sail: "square",
  },
  mali: {
    infantry: [
      mande({ armor: "bare", hat: "kufi", hem: 0.35, cloth: LINEN }),
      mande({ armor: "tunic", hat: "kufi", hem: 0.5 }),
      mande({ armor: "linen", hat: "quilted", hem: 0.5 }),
      mande({ armor: "robe", hat: "turban", hem: 0.5 }),
    ],
    archer: [
      mande({ armor: "bare", hat: "headcloth", hem: 0.3, cloth: LINEN }),
      mande({ armor: "tunic", body: LINEN, cloth: LINEN, hat: "kufi", hem: 0.5 }),
      mande({ armor: "robe", hat: "turban", hem: 0.55 }),
      mande({ armor: "robe", hat: "turban", hem: 0.5 }),
    ],
    rider: [
      mande({ armor: "tunic", hat: "kufi", cape: "accent" }),
      mande({ armor: "linen", hat: "quilted", cape: "primary" }),
      mande({ armor: "mail", metal: STEEL, hat: "quilted", cape: "accent" }),
      mande({ armor: "robe", hat: "turban", cape: "primary" }),
    ],
    citizen: [
      mande({ armor: "bare", hat: "headcloth", hem: 0.35, cloth: LINEN }), mande({ body: LINEN, cloth: LINEN, hat: "kufi", hem: 0.7 }),
      mande({ armor: "robe", hat: "kufi", hem: 0.8 }), mande({ armor: "robe", body: LINEN, cloth: LINEN, hat: "turban", hem: 0.85 }),
    ],
    elite: mande({ armor: "mail", metal: GOLD, hat: "quilted", cape: "accent" }),
    shields: ["cowhide", "cowhide", "round"], sword: "scimitar", polearm: "pike",
    general: [{ armor: "linen", hat: "quilted" }, { armor: "mail", metal: GOLD }, { metal: GOLD }, { armor: "mail", metal: GOLD, hat: "quilted" }],
    horse: [0.3, 0.15, 0.07], barding: "tassels", prow: "sun", hull: [0.34, 0.2, 0.08], sail: "square",
  },
  otomanos: {
    infantry: [
      turk({ armor: "tunic", hat: "felt", hem: 0.5 }),
      turk({ armor: "robe", hat: "turban", hem: 0.5, beard: true }),
      turk({ armor: "mail", metal: STEEL, hat: "chichak", hem: 0.45, beard: true }),
      turk({ armor: "coat", hat: "fez", hem: 0 }),
    ],
    archer: [
      turk({ armor: "tunic", body: LINEN, hat: "felt", hem: 0.45 }),
      turk({ armor: "robe", hat: "turban", hem: 0.55, beard: true }),
      turk({ armor: "scale", metal: STEEL, hat: "chichak", hem: 0.45, beard: true }),
      turk({ armor: "coat", hat: "fez", hem: 0 }),
    ],
    rider: [
      turk({ armor: "tunic", hat: "felt", cape: "primary" }),
      turk({ armor: "mail", metal: STEEL, hat: "chichak", cape: "primary", beard: true }),
      turk({ armor: "plate", metal: STEEL, hat: "chichak", cape: "accent", beard: true }),
      turk({ armor: "coat", hat: "turban", cape: [0.6, 0.34, 0.1], beard: true }),
    ],
    citizen: [
      turk({ hat: "felt", hem: 0.4 }), turk({ hat: "turban", hem: 0.5, beard: true }),
      turk({ armor: "robe", hat: "turban", hem: 0.65, beard: true }), turk({ armor: "robe", hat: "fez", hem: 0.6 }),
    ],
    elite: turk({ armor: "robe", hat: "bork", body: "primary", cloth: "primary", hem: 0.6 }),
    shields: ["round", "round", "round"], sword: "scimitar", polearm: "halberd",
    general: [{ armor: "scale", metal: GOLD, hat: "chichak" }, { metal: GOLD }, { metal: GOLD }, { armor: "plate", metal: GOLD, hat: "chichak" }],
    horse: [0.5, 0.47, 0.44], barding: "scale", prow: "crescent", hull: [0.28, 0.13, 0.05], sail: "lateen",
  },
  inglaterra: {
    infantry: [
      english({ armor: "tunic", hat: "hair", hem: 0.4, beard: true }),
      english({ armor: "mail", metal: STEEL, hat: "spangenhelm", hem: 0.45 }),
      english({ armor: "plate", metal: STEEL, hat: "kettle", legColor: STEEL, hem: 0.25 }),
      english({ armor: "coat", hat: "tricorne", legs: "boots", legColor: WHITE, hem: 0 }),
    ],
    archer: [
      english({ body: LINEN, hat: "hood", hem: 0.35 }),
      english({ armor: "tunic", hat: "hood", hem: 0.4 }),
      english({ armor: "linen", hat: "kettle", hem: 0.35 }),
      english({ armor: "coat", hat: "tricorne", legs: "boots", hem: 0 }),
    ],
    rider: [
      english({ armor: "tunic", hat: "hair", cape: "primary" }),
      english({ armor: "mail", metal: STEEL, hat: "spangenhelm", cape: "primary" }),
      english({ armor: "plate", metal: STEEL, hat: "bascinet", legColor: STEEL, cape: "accent" }),
      english({ armor: "plate", metal: STEEL, hat: "tricorne", legs: "boots", cape: "primary" }),
    ],
    citizen: [
      english({ hat: "hair", hem: 0.4 }), english({ hat: "hood", hem: 0.45 }),
      english({ hat: "hood", hem: 0.5 }), english({ hat: "petasos", legs: "boots", hem: 0.35, cloth: LINEN }),
    ],
    elite: english({ armor: "linen", hat: "hood", hem: 0.4 }),
    shields: ["round", "kite", "heater"], sword: "gladius", polearm: "halberd",
    general: [{ armor: "mail", metal: GOLD, hat: "spangenhelm" }, { metal: GOLD }, { metal: GOLD, cape: "primary" }, { metal: GOLD }],
    horse: [0.24, 0.13, 0.07], barding: "saddle", prow: "cross", hull: [0.3, 0.16, 0.07], sail: "square",
  },
  khmer: {
    infantry: [
      angkor({ armor: "bare", hat: "topcloth", hem: 0.3, cloth: "primary" }),
      angkor({ armor: "scale", metal: BRONZE, hat: "topcloth", hem: 0.35 }),
      angkor({ armor: "scale", metal: STEEL, hat: "lotushelm", hem: 0.4 }),
      angkor({ armor: "tunic", hat: "lotushelm", legs: "baggy", legColor: "accent", hem: 0.25 }),
    ],
    archer: [
      angkor({ armor: "bare", hat: "hair", hem: 0.3, cloth: LINEN }),
      angkor({ armor: "bare", hat: "topcloth", hem: 0.35, cloth: "primary" }),
      angkor({ armor: "tunic", hat: "topcloth", hem: 0.35 }),
      angkor({ armor: "tunic", hat: "topcloth", legs: "baggy", legColor: LINEN, hem: 0.2 }),
    ],
    rider: [
      angkor({ armor: "bare", hat: "topcloth", cape: "primary" }),
      angkor({ armor: "scale", metal: BRONZE, hat: "lotushelm", cape: "primary" }),
      angkor({ armor: "scale", metal: STEEL, hat: "lotushelm", cape: "accent" }),
      angkor({ armor: "scale", metal: GOLD, hat: "lotushelm", legs: "baggy", legColor: "accent", cape: "primary" }),
    ],
    citizen: [
      angkor({ armor: "bare", hat: "hair", hem: 0.3, cloth: LINEN }), angkor({ armor: "bare", hat: "bamboo", hem: 0.35, cloth: "primary" }),
      angkor({ hat: "bamboo", hem: 0.45 }), angkor({ hat: "bamboo", legs: "baggy", legColor: LINEN, hem: 0.3 }),
    ],
    shields: ["round", "wicker", "round"], sword: "scimitar", polearm: "naginata",
    general: [{ armor: "scale", metal: GOLD, hat: "lotushelm" }, { metal: GOLD }, { metal: GOLD }, { metal: GOLD }],
    horse: [0.36, 0.22, 0.13], barding: "plumes", prow: "naga", hull: [0.32, 0.15, 0.06], sail: "square",
  },
};
