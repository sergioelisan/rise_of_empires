// Construções procedurais: cada civilização tem arquitetura própria, que evolui por era.
// Salve qualquer arquivo desta pasta com o jogo aberto para ver a mudança na hora.

import type * as THREE from "three";
import { tint, type Rgb } from "../lowpoly";
import { Builder } from "./builder";
import { china } from "./china";
import { buildSite, university, WORK_PLANS } from "./common";
import { egito } from "./egito";
import { grecia } from "./grecia";
import type { Ctx, Style } from "./kit";
import { LIBRARIES } from "./libraries";
import { mesopotamia } from "./mesopotamia";
import { roma } from "./roma";
import { buildWonder } from "./wonders";

const STYLES: Record<string, Style> = { roma, grecia, egito, persia: mesopotamia, china };

export interface BuildingLook {
  kind: string;
  wonder: string | null;
  nation: string;
  footprint: number;
  age: number;
  complete: boolean;
  primary: Rgb;
  accent: Rgb;
}

export function buildBuildingMesh(look: BuildingLook): THREE.BufferGeometry {
  const { kind, footprint, primary, accent } = look;
  const b = new Builder();
  const style = STYLES[look.nation] ?? roma;
  const age = Math.min(3, Math.max(0, look.age));
  const c: Ctx = { b, m: style.palettes[age], age, primary, accent };
  if (!look.complete) buildSite(c, footprint);
  else if (kind === "wonder") buildWonder(c, look.wonder ?? "pyramids");
  else {
    // Fundação que assenta a construção em terreno inclinado.
    const size = footprint * 0.93;
    if (kind !== "dock") b.box(0, -0.3, 0, size, 0.31, size, tint(c.m.stone, 0.8));
    switch (kind) {
      case "city_center": style.cityCenter(c); break;
      case "temple": style.temple(c); break;
      case "library": b.at(0, 0, 0, 0, () => university(c, style), footprint / 3); break;
      case "archive": (LIBRARIES[look.nation] ?? LIBRARIES.roma)(c, style); break;
      case "barracks": style.barracks(c); break;
      case "tower": style.tower(c); break;
      default: {
        const plan = WORK_PLANS[kind];
        if (plan) plan(c, style);
        else style.house(c, footprint * 0.72, footprint * 0.72, 0.7);
      }
    }
  }
  return b.build();
}
