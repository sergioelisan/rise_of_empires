// O General: cavaleiro de armadura dourada com o estandarte do império às costas. No Egito antigo, vai de carro; na Índia e no Khmer, de elefante.
// O Imperador é um General maior, coroado, de couraça e montaria douradas sobre cavalo branco.

import type { Builder } from "../architecture/builder";
import { GOLD, WOOD } from "../architecture/kit";
import { tint, type Rgb } from "../lowpoly";
import { emblem } from "./machines";
import type { HatName } from "./gear";
import { chariot, horse, warElephant } from "./mounts";
import type { Army } from "./nations";
import { soldier, type Armor } from "./soldier";

type Player = { primary: Rgb; accent: Rgb };

/** Estandarte alto com o emblema da civilização dos dois lados, para ser visto no meio da tropa. */
function standard(b: Builder, army: Army, x: number, y: number, z: number, { primary, accent }: Player): void {
  b.at(x, y, z, 0.6, () => {
    b.beam([0, 0, 0], [0, 1.12, 0], 0.036, tint(WOOD, 1.5));
    b.lathe(0, 1.12, 0, [[0.03, 0], [0.055, 0.05], [0, 0.15]], GOLD, 6);
    b.beam([-0.23, 1.06, 0], [0.23, 1.06, 0], 0.03, GOLD);
    const cloth: [number, number][] = [[-0.2, 0.62], [-0.1, 0.56], [0, 0.62], [0.1, 0.56], [0.2, 0.62], [0.2, 1.05], [-0.2, 1.05]];
    // Em duas metades convexas, com a barra serrilhada
    b.slab([cloth[0], cloth[1], cloth[2], [0, 1.05], cloth[6]], 0, 0, 0.012, 0.024, primary);
    b.slab([cloth[2], cloth[3], cloth[4], cloth[5], [0, 1.05]], 0, 0, 0.012, 0.024, primary);
    for (const y0 of [0.66, 0.99]) b.box(0, y0, 0, 0.405, 0.03, 0.03, accent);
    for (const yaw of [Math.PI / 2, -Math.PI / 2]) b.at(0, 0, 0, yaw, () => emblem(b, army.prow, -0.02, 0.84, 0, 0.17, accent));
  });
}

const CROWNS: Record<string, HatName> = {
  roma: "laurel", grecia: "diadem", egito: "pschent", persia: "korymbos", china: "mianguan",
  vikings: "ringcrown", cartago: "sufete", india: "mukut", japao: "kanmuri", mongolia: "khanhat",
  maias: "quetzal", mali: "mansa", otomanos: "kavuk", inglaterra: "closedcrown", khmer: "mokot",
};
/** Couraça do Imperador; os demais povos usam escamas. */
const ROBES: Record<string, Armor> = {
  roma: "muscle", grecia: "muscle", cartago: "muscle", china: "lamellar", japao: "lamellar", mongolia: "lamellar",
  mali: "robe", otomanos: "robe", inglaterra: "plate", maias: "bare",
};
const WHITE_COAT: Rgb = [0.8, 0.77, 0.7];

export function emperor(b: Builder, army: Army, nation: string, age: number, player: Player): void {
  const robes = { armor: ROBES[nation] ?? "scale", metal: GOLD, hat: CROWNS[nation] ?? "laurel", cape: "primary" as const };
  b.at(0, 0, 0, 0, () => general(b, { ...army, horse: WHITE_COAT, general: army.general.map((g) => ({ ...g, ...robes })) }, nation, age, player), 1.2);
}

export function general(b: Builder, army: Army, nation: string, age: number, player: Player): void {
  const uniform = { ...army.rider[age], ...army.general[age] };
  if (nation === "egito" && age < 2) {
    chariot(b, army, age, player, (x, z, driver) => b.at(x, 0.29, z, 0, () => {
      if (driver) soldier(b, { ...army.rider[age], cape: undefined }, player, {});
      else soldier(b, uniform, player, { weapon: army.sword });
    }, driver ? 0.82 : 0.92));
    standard(b, army, -0.62, 0.3, 0, player);
    return;
  }
  if (nation === "india" || nation === "khmer") {
    // Vai de pé na torre do elefante, com um guarda e o condutor
    warElephant(b, army, age, { primary: player.accent, accent: player.primary }, (x, y, z, driver) => {
      if (driver) b.at(x, y, z, 0, () => soldier(b, army.citizen[age], player, { seated: true }), 0.62);
      else if (z > 0) b.at(x + 0.06, y, 0, 0, () => soldier(b, uniform, player, { weapon: age === 3 ? "sabre" : army.sword }), 0.82);
    });
    standard(b, army, -0.32, 0.98, 0, player);
    return;
  }
  b.at(0, 0, 0, 0, () => {
    horse(b, army, age, { primary: player.accent, accent: player.primary });
    b.at(-0.05, 0.4, 0, 0, () => soldier(b, uniform, player, { seated: true, weapon: age === 3 ? "sabre" : army.sword }), 0.98);
    standard(b, army, -0.27, 0.62, 0, player);
  }, 1.12);
}
