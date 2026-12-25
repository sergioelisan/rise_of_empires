// Unidades procedurais: cada civilização tem trajes, armas, montarias, navios e máquinas próprios,
// que evoluem por era. Salve qualquer arquivo desta pasta com o jogo aberto para ver a mudança na hora.

import type * as THREE from "three";
import { Builder } from "../architecture/builder";
import type { Rgb } from "../lowpoly";
import type { UnitClass } from "../types";
import type { WeaponName } from "./gear";
import { aircraft, ship, siege } from "./machines";
import { chariot, horse } from "./mounts";
import { ARMIES, type Army } from "./nations";
import { soldier, type Kit } from "./soldier";

export interface UnitLook {
  unitClass: UnitClass;
  kind: string;
  nation: string;
  /** Era em que a unidade está equipada, de 0 a 3. */
  tier: number;
  primary: Rgb;
  accent: Rgb;
  /** Cidadão na Universidade: em pé com a vareta ou sentado com um livro. */
  study?: "Teaching" | "Learning";
}

/** Tropas de linha: lança, espada, haste longa e mosquete. */
function infantryKit(army: Army, tier: number): Kit {
  const weapons: WeaponName[] = ["spear", army.sword, army.polearm, "musket"];
  return { weapon: weapons[tier], shield: army.shields[tier], back: tier === 3 ? "pack" : undefined };
}

const ARCHER_WEAPONS: WeaponName[] = ["sling", "bow", "crossbow", "musket"];

/** Unidades únicas a pé: mantêm a identidade em qualquer era. */
const ELITE_KITS: Record<string, Kit> = {
  legionary: { weapon: "gladius", shield: "scutum" },
  hoplite: { weapon: "dory", shield: "aspis" },
  immortal: { weapon: "pomegranate", shield: "dipylon", back: "bow" },
  chu_ko_nu: { weapon: "repeater", back: "quiver" },
};

export function buildUnitMesh(look: UnitLook): THREE.BufferGeometry {
  const { unitClass, kind } = look;
  const b = new Builder();
  const army = ARMIES[look.nation] ?? ARMIES.roma;
  const tier = Math.min(3, Math.max(0, look.tier));
  const player = { primary: look.primary, accent: look.accent };
  switch (unitClass) {
    case "Citizen":
      soldier(b, army.citizen[tier], player,
        look.study === "Teaching" ? { weapon: "pointer" }
        : look.study === "Learning" ? { weapon: "book", seated: true }
        : { weapon: "tool", back: "basket" });
      break;
    case "Infantry":
    case "Archer": {
      const elite = ELITE_KITS[kind];
      if (elite && army.elite) soldier(b, army.elite, player, elite);
      else if (unitClass === "Infantry") soldier(b, army.infantry[tier], player, infantryKit(army, tier));
      else soldier(b, army.archer[tier], player, { weapon: ARCHER_WEAPONS[tier], back: tier === 1 || tier === 2 ? "quiver" : "pack" });
      break;
    }
    case "Cavalry": {
      const rider = army.rider[tier];
      if (kind === "war_chariot") {
        chariot(b, army, tier, player, (x, z, driver) => b.at(x, 0.29, z, 0, () => {
          if (driver) soldier(b, { ...rider, cape: undefined }, player, {});
          else soldier(b, rider, player, { weapon: tier === 3 ? "musket" : "bow", back: "quiver" });
        }, 0.82));
        break;
      }
      horse(b, army, tier, player);
      b.at(-0.05, 0.4, 0, 0, () => soldier(b, rider, player, { seated: true, weapon: tier === 3 ? "sabre" : "lance" }), 0.94);
      break;
    }
    case "Siege": siege(b, army, tier, player); break;
    case "Naval": ship(b, army, kind === "warship", tier, player); break;
    case "Air": aircraft(b, army, tier, player); break;
  }
  return b.build();
}
