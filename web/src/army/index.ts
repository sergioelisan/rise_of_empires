// Unidades procedurais: cada civilização tem trajes, armas, montarias, navios e máquinas próprios,
// que evoluem por era. Salve qualquer arquivo desta pasta com o jogo aberto para ver a mudança na hora.

import type * as THREE from "three";
import { Builder } from "../architecture/builder";
import type { Rgb } from "../lowpoly";
import type { UnitClass } from "../types";
import { beast, sack, WOOD } from "../architecture/kit";
import { ballista } from "./emblems";
import type { WeaponName } from "./gear";
import { emperor, general } from "./general";
import { aircraft, ship, siege, supplyWagon, tradeCart } from "./machines";
import { chariot, horse, warElephant } from "./mounts";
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
  berserker: { weapon: "daneaxe" },
  samurai: { weapon: "katana" },
  holkan: { weapon: "atlatl", shield: "chimalli" },
  janissary: { weapon: "bow", back: "quiver" },
  longbowman: { weapon: "longbow", back: "quiver" },
};

/** Cavaleiros próprios de um povo, com o uniforme `elite` dele. */
const LIGHT_RIDERS: Record<string, (tier: number) => Kit> = {
  numidian: () => ({ weapon: "javelin", shield: "cowhide" }),
  mangudai: (tier) => ({ weapon: tier === 3 ? "musket" : "bow", back: "quiver" }),
  mandekalu: () => ({ weapon: "lance", shield: "round" }),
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
      // O janízaro troca o arco pelo mosquete quando a pólvora chega.
      if (elite && army.elite) soldier(b, army.elite, player, kind === "janissary" && tier === 3 ? { weapon: "musket", back: "pack" } : elite);
      else if (unitClass === "Infantry") soldier(b, army.infantry[tier], player, infantryKit(army, tier));
      else soldier(b, army.archer[tier], player, { weapon: ARCHER_WEAPONS[tier], back: tier === 1 || tier === 2 ? "quiver" : "pack" });
      break;
    }
    case "Cavalry": {
      if (kind === "general") {
        general(b, army, look.nation, tier, player);
        break;
      }
      if (kind === "emperor") {
        emperor(b, army, look.nation, tier, player);
        break;
      }
      const rider = army.rider[tier];
      if (kind === "war_chariot") {
        chariot(b, army, tier, player, (x, z, driver) => b.at(x, 0.29, z, 0, () => {
          if (driver) soldier(b, { ...rider, cape: undefined }, player, {});
          else soldier(b, rider, player, { weapon: tier === 3 ? "musket" : "bow", back: "quiver" });
        }, 0.82));
        break;
      }
      if (kind === "war_elephant") {
        warElephant(b, army, tier, player, (x, y, z, driver) => b.at(x, y, z, 0, () => soldier(b, rider, player,
          driver ? { seated: true } : { weapon: tier === 3 ? "musket" : z > 0 ? "lance" : "bow", back: "quiver" }), 0.66));
        break;
      }
      horse(b, army, tier, player);
      const light = LIGHT_RIDERS[kind];
      if (light) {
        b.at(-0.05, 0.4, 0, 0, () => soldier(b, army.elite ?? rider, player, { seated: true, ...light(tier) }), 0.94);
        break;
      }
      b.at(-0.05, 0.4, 0, 0, () => soldier(b, rider, player, { seated: true, weapon: tier === 3 ? "sabre" : "lance" }), 0.94);
      break;
    }
    case "Siege":
      if (kind === "ballista_elephant") {
        warElephant(b, army, tier, player, (x, y, z, driver) => {
          if (driver) b.at(x, y, z, 0, () => soldier(b, army.rider[tier], player, { seated: true }), 0.62);
          else if (z > 0) b.at(x + 0.06, y, 0, 0, () => ballista(b, WOOD));
          else b.at(x - 0.2, y, 0, 0, () => soldier(b, army.infantry[tier], player, {}), 0.6);
        });
      } else siege(b, army, tier, player);
      break;
    case "Supply":
      supplyWagon(b, army, tier, player, (x, y) => b.at(x, y, 0, 0, () => soldier(b, army.citizen[tier], player, { seated: true }), 0.8));
      break;
    case "Trade":
      tradeCart(b, army, tier, player, (x, y) => b.at(x, y, 0, 0, () => soldier(b, army.citizen[tier], player, { seated: true }), 0.8));
      break;
    case "Merchant":
      // A pé, com a mula carregada atrás
      b.at(0.24, 0, 0.1, 0, () => soldier(b, army.citizen[tier], player, { back: "basket" }));
      b.at(-0.38, 0, -0.06, Math.PI / 2, () => {
        beast(b, 0, 0, 0, 0.78, [0.3, 0.22, 0.16], { head: [0.36, 0.28, 0.21] });
        b.box(0, 0.42, -0.06, 0.24, 0.05, 0.34, look.primary);
        for (const side of [-1, 1]) b.box(side * 0.18, 0.26, -0.06, 0.13, 0.2, 0.28, WOOD);
        sack(b, 0, 0.46, -0.08, 0.1, look.accent);
      });
      break;
    case "Naval": ship(b, army, kind === "warship", tier, player); break;
    case "Air": aircraft(b, army, tier, player); break;
  }
  return b.build();
}
