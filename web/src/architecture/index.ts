// Construções procedurais: cada civilização tem arquitetura própria, que evolui por era.
// Salve qualquer arquivo desta pasta com o jogo aberto para ver a mudança na hora.

import type * as THREE from "three";
import { tint, type Rgb } from "../lowpoly";
import { Builder } from "./builder";
import { china } from "./china";
import { cartago } from "./cartago";
import { cityCenter } from "./centers";
import { buildSite, university, WORK_PLANS } from "./common";
import { egito } from "./egito";
import { grecia } from "./grecia";
import { india } from "./india";
import { inglaterra } from "./inglaterra";
import { japao } from "./japao";
import { khmer } from "./khmer";
import type { Ctx, Style } from "./kit";
import { archive } from "./libraries";
import { maias } from "./maias";
import { mali } from "./mali";
import { mesopotamia } from "./mesopotamia";
import { mongolia } from "./mongolia";
import { otomanos } from "./otomanos";
import { academy, forum, grandLibrary, supremeTemple } from "./principals";
import { roma } from "./roma";
import { tradingPost } from "./sites";
import { vikings } from "./vikings";
import { buildWonder } from "./wonders";

const STYLES: Record<string, Style> = {
  roma, grecia, egito, persia: mesopotamia, china,
  vikings, cartago, india, japao, mongolia, maias, mali, otomanos, inglaterra, khmer,
};

export interface BuildingLook {
  kind: string;
  wonder: string | null;
  nation: string;
  footprint: number;
  age: number;
  /** Tamanho da cidade, 0 a 2; só muda o Centro Urbano. */
  size: number;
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
      case "city_center": cityCenter(c, style, look.size); break;
      case "temple": style.temple(c); break;
      case "library": b.at(0, 0, 0, 0, () => university(c, style), footprint / 3); break;
      case "archive": archive(c, style, look.nation); break;
      case "barracks": style.barracks(c); break;
      case "tower": style.tower(c); break;
      case "castle": style.castle(c); break;
      case "palace": style.palace(c); break;
      case "forum": forum(c, style, look.nation); break;
      case "supreme_temple": supremeTemple(c, style, look.nation); break;
      case "grand_library": grandLibrary(c, style, look.nation); break;
      case "trading_post": tradingPost(c, style); break;
      case "academy": academy(c, style, look.nation); break;
      default: {
        const plan = WORK_PLANS[kind];
        if (plan) plan(c, style);
        else style.house(c, footprint * 0.72, footprint * 0.72, 0.7);
      }
    }
  }
  return b.build();
}
