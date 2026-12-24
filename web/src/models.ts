// Modelos low-poly procedurais. Salve este arquivo com o jogo aberto para ver a mudança na hora.
// Convenção: unidades olham para +X no espaço local.

import type * as THREE from "three";
import { LowPoly, tint, v2, v3, type Rgb } from "./lowpoly";
import type { UnitClass } from "./types";

const SKIN: Rgb = [0.78, 0.56, 0.40];
const WOOD: Rgb = [0.28, 0.16, 0.08];
const IRON: Rgb = [0.42, 0.45, 0.49];
const BRONZE: Rgb = [0.64, 0.45, 0.16];
const GOLD: Rgb = [0.85, 0.68, 0.18];
const DARK_LEATHER: Rgb = [0.18, 0.11, 0.07];

export function buildUnitMesh(
  unitClass: UnitClass, kind: string, age: number, primary: Rgb, accent: Rgb,
): THREE.BufferGeometry {
  const b = new LowPoly();
  switch (unitClass) {
    case "Citizen": buildCitizen(b, primary, accent); break;
    case "Infantry": buildInfantry(b, kind, age, primary, accent); break;
    case "Archer": buildArcher(b, kind, age, primary, accent); break;
    case "Cavalry": buildCavalry(b, kind, age, primary, accent); break;
    case "Siege": buildSiege(b, age, primary, accent); break;
    case "Naval": buildNaval(b, kind, age, primary, accent); break;
    case "Air": buildAir(b, age, primary, accent); break;
  }
  return b.build();
}

function buildHumanoidBase(b: LowPoly, tunic: Rgb, pants: Rgb, scale: number): void {
  // Pernas
  b.addBox(v3(0.0, 0.16 * scale, -0.07 * scale), v3(0.11, 0.32, 0.10).multiplyScalar(scale), pants);
  b.addBox(v3(0.0, 0.16 * scale, 0.07 * scale), v3(0.11, 0.32, 0.10).multiplyScalar(scale), pants);
  // Torso
  b.addBox(v3(0.0, 0.48 * scale, 0.0), v3(0.24, 0.36, 0.28).multiplyScalar(scale), tunic);
  // Cabeça
  b.addBox(v3(0.0, 0.78 * scale, 0.0), v3(0.18, 0.19, 0.18).multiplyScalar(scale), SKIN);
}

function buildCitizen(b: LowPoly, primary: Rgb, accent: Rgb): void {
  const tunic = tint(primary, 0.85);
  buildHumanoidBase(b, tunic, DARK_LEATHER, 0.92);
  // Chapéu de palha / trabalho
  b.addCone(v3(0.0, 0.78, 0.0), 0.19, 0.14, 6, 0.0, [0.76, 0.62, 0.28]);
  // Mochila de coleta nas costas
  b.addBox(v3(-0.16, 0.44, 0.0), v3(0.12, 0.24, 0.20), accent);
  // Braço + ferramenta (machado/enxada/picareta) bem visível durante a animação de trabalho
  b.addBox(v3(0.16, 0.46, 0.17), v3(0.16, 0.08, 0.08), tunic);
  b.addBox(v3(0.28, 0.54, 0.17), v3(0.06, 0.56, 0.05), WOOD);
  b.addBox(v3(0.35, 0.78, 0.17), v3(0.16, 0.11, 0.06), IRON);
}

function buildInfantry(b: LowPoly, kind: string, age: number, primary: Rgb, accent: Rgb): void {
  const armorMetal = (age >= 2 ? IRON : BRONZE);
  const torsoCol = (age >= 2 ? tint(primary, 0.9) : primary);
  buildHumanoidBase(b, torsoCol, DARK_LEATHER, 1.0);

  // Capacete / cobertura por era e unidade única
  switch (kind) {
    case "legionary": {
      b.addBox(v3(0.0, 0.90, 0.0), v3(0.21, 0.10, 0.21), IRON);
      b.addBox(v3(0.0, 0.98, 0.0), v3(0.24, 0.09, 0.06), primary);
      break;
    }
    case "hoplite": {
      b.addBox(v3(0.0, 0.90, 0.0), v3(0.21, 0.12, 0.21), BRONZE);
      b.addBox(v3(-0.02, 1.01, 0.0), v3(0.26, 0.10, 0.07), accent);
      break;
    }
    case "immortal": {
      b.addTaperedPrism(v3(0.0, 0.86, 0.0), 0.11, 0.13, 0.18, 6, 0.0, GOLD);
      break;
    }
    default: switch (age) {
      case 0: b.addBox(v3(0.0, 0.89, 0.0), v3(0.20, 0.08, 0.20), DARK_LEATHER); break;
      case 1: {
        b.addBox(v3(0.0, 0.90, 0.0), v3(0.21, 0.10, 0.21), BRONZE);
        b.addBox(v3(0.0, 0.97, 0.0), v3(0.16, 0.07, 0.05), accent);
        break;
      }
      case 2: {
        b.addCone(v3(0.0, 0.86, 0.0), 0.14, 0.18, 6, 0.0, IRON);
        // Ombreiras de placa
        b.addBox(v3(0.0, 0.62, 0.0), v3(0.28, 0.10, 0.36), IRON);
        break;
      }
      default: {
        // Chapéu tricórnio (Era da Pólvora)
        b.addBox(v3(0.0, 0.90, 0.0), v3(0.26, 0.06, 0.26), DARK_LEATHER);
        b.addBox(v3(0.0, 0.95, 0.0), v3(0.16, 0.08, 0.16), primary);
        break;
      }
    }
  }

  // Escudo (ausente no mosqueteiro da Era da Pólvora)
  if (age < 3 || kind === "legionary" || kind === "hoplite") {
    const [shieldW, shieldH, shieldCol]: [number, number, Rgb] =
      kind === "legionary" ? [0.06, 0.50, primary] : kind === "hoplite" ? [0.06, 0.42, BRONZE] : [0.06, 0.36, accent];
    b.addBox(v3(0.16, 0.46, -0.18), v3(shieldW, shieldH, 0.30), shieldCol);
    b.addBox(v3(0.19, 0.46, -0.18), v3(0.03, 0.10, 0.10), GOLD);
  }

  // Arma (lança -> espada -> pique -> mosquete)
  if (age >= 3 && kind !== "legionary" && kind !== "hoplite") {
    // Mosquete
    b.addBox(v3(0.32, 0.52, 0.12), v3(0.68, 0.06, 0.06), WOOD);
    b.addBox(v3(0.55, 0.55, 0.12), v3(0.45, 0.04, 0.04), IRON);
  } else if (age === 2) {
    // Pique longo
    b.addBox(v3(0.20, 0.72, 0.18), v3(0.05, 1.15, 0.05), WOOD);
    b.addCone(v3(0.20, 1.28, 0.18), 0.05, 0.18, 4, 0.0, IRON);
  } else if (age === 1 || kind === "legionary") {
    // Espada curta / gládio
    b.addBox(v3(0.32, 0.48, 0.18), v3(0.42, 0.05, 0.05), armorMetal);
    b.addBox(v3(0.14, 0.48, 0.18), v3(0.05, 0.14, 0.05), GOLD);
  } else {
    // Lança
    b.addBox(v3(0.18, 0.64, 0.18), v3(0.05, 0.95, 0.05), WOOD);
    b.addCone(v3(0.18, 1.10, 0.18), 0.05, 0.15, 4, 0.0, armorMetal);
  }
}

function buildArcher(b: LowPoly, kind: string, age: number, primary: Rgb, accent: Rgb): void {
  buildHumanoidBase(b, primary, DARK_LEATHER, 0.95);
  // Capuz / elmo leve
  b.addCone(v3(0.0, 0.84, 0.0), 0.13, 0.14, 5, 0.0, accent);
  // Aljava nas costas
  b.addBox(v3(-0.16, 0.52, -0.06), v3(0.08, 0.30, 0.10), WOOD);

  if (kind === "chu_ko_nu" || age === 2) {
    // Besta / besta de repetição
    b.addBox(v3(0.26, 0.50, 0.06), v3(0.38, 0.07, 0.08), WOOD);
    b.addBox(v3(0.36, 0.50, 0.06), v3(0.06, 0.05, 0.42), IRON);
  } else if (age >= 3) {
    // Carabina / atirador
    b.addBox(v3(0.34, 0.52, 0.08), v3(0.68, 0.05, 0.06), WOOD);
    b.addBox(v3(0.56, 0.54, 0.08), v3(0.42, 0.04, 0.04), IRON);
  } else {
    // Arco longo
    b.addBox(v3(0.24, 0.52, 0.10), v3(0.06, 0.58, 0.05), WOOD);
    b.addBox(v3(0.20, 0.52, 0.10), v3(0.26, 0.03, 0.03), accent);
  }
}

function buildCavalry(b: LowPoly, kind: string, age: number, primary: Rgb, accent: Rgb): void {
  const horseCol: Rgb = [0.40, 0.24, 0.13];
  // Corpo do cavalo
  b.addBox(v3(0.0, 0.54, 0.0), v3(0.76, 0.30, 0.30), horseCol);
  // 4 patas
  for (const [lx, lz] of [[-0.26, -0.10], [-0.26, 0.10], [0.26, -0.10], [0.26, 0.10]] as const) {
    b.addBox(v3(lx, 0.22, lz), v3(0.09, 0.44, 0.09), tint(horseCol, 0.85));
  }
  // Pescoço e cabeça
  b.addBox(v3(0.38, 0.72, 0.0), v3(0.16, 0.28, 0.16), horseCol);
  b.addBox(v3(0.48, 0.82, 0.0), v3(0.22, 0.14, 0.14), tint(horseCol, 0.92));

  // Barda / sela da era
  const caparison = (age >= 2 ? IRON : primary);
  b.addBox(v3(0.0, 0.62, 0.0), v3(0.42, 0.18, 0.34), caparison);

  if (kind === "war_chariot") {
    // Carro de guerra atrás do cavalo
    b.addBox(v3(-0.56, 0.38, 0.0), v3(0.42, 0.30, 0.44), GOLD);
    b.addTaperedPrism(v3(-0.56, 0.20, -0.26), 0.22, 0.22, 0.06, 8, 0.0, WOOD);
    b.addTaperedPrism(v3(-0.56, 0.20, 0.20), 0.22, 0.22, 0.06, 8, 0.0, WOOD);
    // Condutor no carro
    b.addBox(v3(-0.52, 0.74, 0.0), v3(0.20, 0.34, 0.22), primary);
    b.addBox(v3(-0.52, 0.98, 0.0), v3(0.16, 0.16, 0.16), SKIN);
  } else {
    // Cavaleiro
    b.addBox(v3(-0.02, 0.86, 0.0), v3(0.22, 0.34, 0.24), primary);
    b.addBox(v3(-0.02, 1.12, 0.0), v3(0.16, 0.17, 0.16), SKIN);
    b.addCone(v3(-0.02, 1.19, 0.0), 0.12, 0.15, 6, 0.0, (age >= 2 ? IRON : accent));
    // Lança de cavalaria
    b.addBox(v3(0.42, 0.88, 0.18), v3(0.95, 0.05, 0.05), WOOD);
    b.addBox(v3(0.86, 0.88, 0.18), v3(0.16, 0.07, 0.07), IRON);
  }
}

function buildSiege(b: LowPoly, age: number, primary: Rgb, accent: Rgb): void {
  // Base com rodas
  b.addBox(v3(0.0, 0.26, 0.0), v3(0.95, 0.14, 0.62), WOOD);
  for (const [wx, wz] of [[-0.32, -0.34], [-0.32, 0.34], [0.32, -0.34], [0.32, 0.34]] as const) {
    b.addBox(v3(wx, 0.18, wz), v3(0.24, 0.28, 0.08), DARK_LEATHER);
  }

  switch (age) {
    case 0: {
      // Aríete coberto
      b.addGabledRoof(v2(0, 0), 0.34, v2(0.92, 0.66), 0.38, tint(WOOD, 1.15));
      b.addBox(v3(0.32, 0.34, 0.0), v3(0.60, 0.14, 0.14), IRON);
      break;
    }
    case 1: {
      // Balista
      b.addBox(v3(0.0, 0.44, 0.0), v3(0.82, 0.12, 0.18), WOOD);
      b.addBox(v3(0.24, 0.46, 0.0), v3(0.12, 0.12, 0.88), tint(WOOD, 1.2));
      b.addBox(v3(0.44, 0.50, 0.0), v3(0.50, 0.05, 0.05), IRON);
      b.addBox(v3(-0.32, 0.52, 0.0), v3(0.14, 0.18, 0.30), primary);
      break;
    }
    case 2: {
      // Trabuco
      b.addBox(v3(0.0, 0.62, -0.22), v3(0.12, 0.72, 0.10), WOOD);
      b.addBox(v3(0.0, 0.62, 0.22), v3(0.12, 0.72, 0.10), WOOD);
      b.addBox(v3(0.0, 0.94, 0.0), v3(0.10, 0.10, 0.52), IRON);
      b.addBox(v3(-0.18, 0.96, 0.0), v3(1.05, 0.09, 0.09), tint(WOOD, 1.15));
      b.addBox(v3(0.28, 0.68, 0.0), v3(0.24, 0.24, 0.26), accent);
      break;
    }
    default: {
      // Canhão de bronze (Era da Pólvora)
      b.addBox(v3(-0.08, 0.36, 0.0), v3(0.75, 0.16, 0.34), primary);
      b.addBox(v3(0.20, 0.52, 0.0), v3(0.92, 0.22, 0.22), BRONZE);
      b.addBox(v3(0.64, 0.52, 0.0), v3(0.08, 0.26, 0.26), GOLD);
      break;
    }
  }
}

function buildNaval(b: LowPoly, kind: string, age: number, primary: Rgb, accent: Rgb): void {
  const hullWood = tint(WOOD, 1.05);
  const deckWood = tint(WOOD, 1.30);
  const sailWhite: Rgb = [0.92, 0.89, 0.80];

  if (kind === "warship" || age >= 2 && kind !== "galley") {
    // Galeão / Navio de Guerra com castelo de popa, 2 mastros e canhões laterais.
    b.addBox(v3(0.0, 0.22, 0.0), v3(1.55, 0.34, 0.72), hullWood);
    b.addBox(v3(0.84, 0.24, 0.0), v3(0.32, 0.26, 0.44), hullWood);
    b.addBox(v3(-0.56, 0.46, 0.0), v3(0.46, 0.24, 0.66), deckWood);
    b.addBox(v3(0.0, 0.40, 0.0), v3(1.45, 0.06, 0.66), deckWood);
    // Gurupés na proa
    b.addBox(v3(1.08, 0.42, 0.0), v3(0.44, 0.06, 0.06), WOOD);
    // Canhões laterais
    for (const cx of [-0.25, 0.12, 0.45]) {
      b.addBox(v3(cx, 0.30, 0.39), v3(0.09, 0.09, 0.12), IRON);
      b.addBox(v3(cx, 0.30, -0.39), v3(0.09, 0.09, 0.12), IRON);
    }
    // Mastro principal + vela com faixa da nação
    b.addBox(v3(0.10, 0.98, 0.0), v3(0.08, 1.25, 0.08), WOOD);
    b.addBox(v3(0.18, 1.05, 0.0), v3(0.06, 0.72, 0.92), sailWhite);
    b.addBox(v3(0.20, 1.05, 0.0), v3(0.04, 0.24, 0.94), primary);
    // Mastro secundário na popa
    b.addBox(v3(-0.48, 0.88, 0.0), v3(0.07, 0.92, 0.07), WOOD);
    b.addBox(v3(-0.42, 0.95, 0.0), v3(0.05, 0.52, 0.66), accent);
    // Estandarte no topo
    b.addBox(v3(0.24, 1.58, 0.0), v3(0.28, 0.14, 0.04), GOLD);
  } else {
    // Galera clássica: casco esguio, aríete de bronze, remos laterais e vela quadrada.
    b.addBox(v3(0.0, 0.16, 0.0), v3(1.38, 0.24, 0.52), hullWood);
    b.addBox(v3(0.76, 0.14, 0.0), v3(0.30, 0.14, 0.22), BRONZE);
    b.addBox(v3(0.0, 0.29, 0.0), v3(1.25, 0.05, 0.46), deckWood);
    // Remos
    for (const ox of [-0.36, -0.12, 0.12, 0.36]) {
      b.addBox(v3(ox, 0.14, 0.42), v3(0.05, 0.04, 0.42), deckWood);
      b.addBox(v3(ox, 0.14, -0.42), v3(0.05, 0.04, 0.42), deckWood);
    }
    // Mastro e vela
    b.addBox(v3(0.05, 0.78, 0.0), v3(0.07, 1.02, 0.07), WOOD);
    b.addBox(v3(0.12, 0.84, 0.0), v3(0.05, 0.58, 0.74), sailWhite);
    b.addBox(v3(0.14, 0.84, 0.0), v3(0.04, 0.22, 0.76), primary);
    b.addBox(v3(0.18, 1.28, 0.0), v3(0.24, 0.12, 0.04), accent);
  }
}

function buildAir(b: LowPoly, age: number, primary: Rgb, accent: Rgb): void {
  const canvas: Rgb = [0.88, 0.84, 0.74];
  if (age >= 3) {
    // Biplano da Era da Pólvora/Industrial: fuselagem, asas duplas e hélice frontal.
    b.addBox(v3(0.0, 0.20, 0.0), v3(1.25, 0.22, 0.24), primary);
    b.addBox(v3(0.56, 0.20, 0.0), v3(0.18, 0.20, 0.22), IRON);
    // Hélice frontal
    b.addBox(v3(0.68, 0.20, 0.0), v3(0.04, 0.42, 0.06), WOOD);
    b.addBox(v3(0.68, 0.20, 0.0), v3(0.04, 0.06, 0.42), WOOD);
    // Asa inferior e asa superior
    b.addBox(v3(0.14, 0.12, 0.0), v3(0.36, 0.05, 1.56), canvas);
    b.addBox(v3(0.16, 0.48, 0.0), v3(0.38, 0.05, 1.66), accent);
    // Montantes entre asas
    for (const sz of [-0.52, 0.52]) {
      b.addBox(v3(0.15, 0.30, sz), v3(0.04, 0.36, 0.04), WOOD);
    }
    // Cauda e leme
    b.addBox(v3(-0.56, 0.24, 0.0), v3(0.24, 0.05, 0.58), canvas);
    b.addBox(v3(-0.56, 0.36, 0.0), v3(0.22, 0.24, 0.05), primary);
  } else {
    // Dirigível de reconhecimento/bombardeio: balão alongado + gôndola suspensa.
    b.addBox(v3(0.0, 0.72, 0.0), v3(1.38, 0.56, 0.62), canvas);
    b.addBox(v3(0.76, 0.72, 0.0), v3(0.28, 0.40, 0.44), canvas);
    b.addBox(v3(-0.76, 0.72, 0.0), v3(0.28, 0.40, 0.44), canvas);
    // Faixa da nação no balão
    b.addBox(v3(0.0, 0.72, 0.0), v3(0.42, 0.59, 0.65), primary);
    // Leme e estabilizadores
    b.addBox(v3(-0.84, 0.72, 0.0), v3(0.26, 0.48, 0.05), accent);
    b.addBox(v3(-0.84, 0.72, 0.0), v3(0.26, 0.05, 0.52), accent);
    // Gôndola e cabos
    b.addBox(v3(0.0, 0.14, 0.0), v3(0.68, 0.22, 0.28), WOOD);
    b.addBox(v3(0.0, 0.20, 0.0), v3(0.56, 0.08, 0.30), primary);
    for (const sx of [-0.22, 0.22]) {
      b.addBox(v3(sx, 0.36, -0.10), v3(0.03, 0.28, 0.03), DARK_LEATHER);
      b.addBox(v3(sx, 0.36, 0.10), v3(0.03, 0.28, 0.03), DARK_LEATHER);
    }
  }
}

// ============================================================================
// MODELOS LOW-POLY DE CONSTRUÇÕES E MARAVILHAS (mudam visualmente por Era!)
// ============================================================================

interface EraPalette {
  wall: Rgb;
  trim: Rgb;
  roof: Rgb;
}

const ERA_PALETTES: EraPalette[] = [
  { wall: [0.68, 0.56, 0.38], trim: [0.42, 0.28, 0.16], roof: [0.64, 0.50, 0.22] },
  { wall: [0.84, 0.80, 0.72], trim: [0.72, 0.66, 0.56], roof: [0.68, 0.28, 0.18] },
  { wall: [0.56, 0.56, 0.58], trim: [0.36, 0.36, 0.40], roof: [0.24, 0.30, 0.40] },
  { wall: [0.66, 0.38, 0.28], trim: [0.82, 0.78, 0.70], roof: [0.20, 0.34, 0.32] },
];

export function buildBuildingMesh(kind: string, wonderId: string | null, footprint: number, age: number, isComplete: boolean, primary: Rgb, accent: Rgb): THREE.BufferGeometry {
  const b = new LowPoly();
  const span = footprint;

  if (!isComplete) {
    buildScaffold(b, span, primary);
    return b.build();
  }

  const pal = ERA_PALETTES[Math.min(age, 3)];
  if (kind === "wonder") {
    buildWonder(b, wonderId ?? "pyramids", span, primary, accent);
    return b.build();
  }

  // Fundação leve para assentar em terrenos inclinados.
  b.addBox(
    v3(0.0, -0.10, 0.0),
    v3(span * 0.92, 0.36, span * 0.92),
    tint(pal.trim, 0.85),
  );

  switch (kind) {
    case "city_center": {
      // Salão central + alas laterais + torre de vigia + bandeira da nação.
      b.addBox(v3(0.0, 0.55, 0.0), v3(1.75, 1.05, 1.55), pal.wall);
      b.addGabledRoof(v2(0, 0), 1.08, v2(1.90, 1.70), 0.65, pal.roof);
      // Torre lateral
      b.addBox(v3(-0.85, 0.95, -0.70), v3(0.68, 1.85, 0.68), pal.wall);
      b.addPyramidRoof(v2(-0.85, -0.70), 1.88, v2(0.80, 0.80), 0.55, primary);
      // Mastro e estandarte
      b.addBox(v3(0.95, 1.05, 0.85), v3(0.07, 2.05, 0.07), WOOD);
      b.addBox(v3(1.18, 1.85, 0.85), v3(0.45, 0.28, 0.05), primary);
      b.addBox(v3(1.18, 1.85, 0.85), v3(0.18, 0.14, 0.07), accent);
      // Colunas na Era Clássica+
      if (age >= 1) {
        for (const ix of [-0.6, 0.0, 0.6]) {
          b.addBox(v3(ix, 0.52, 0.84), v3(0.14, 0.96, 0.14), pal.trim);
        }
      }
      break;
    }
    case "farm": {
      // Campo cultivado + celeiro pequeno
      b.addBox(v3(0.0, 0.09, 0.0), v3(1.78, 0.06, 1.78), [0.34, 0.24, 0.12]);
      for (const row of [-0.55, -0.18, 0.18, 0.55]) {
        b.addBox(
          v3(-0.22, 0.20, row),
          v3(1.10, 0.18, 0.18),
          [0.76, 0.62, 0.18],
        );
      }
      b.addBox(v3(0.52, 0.36, -0.42), v3(0.60, 0.54, 0.66), pal.wall);
      b.addGabledRoof(v2(0.52, -0.42), 0.63, v2(0.70, 0.74), 0.30, pal.roof);
      break;
    }
    case "lumber_camp": {
      b.addBox(v3(-0.25, 0.40, -0.20), v3(0.95, 0.65, 0.85), WOOD);
      b.addGabledRoof(v2(-0.25, -0.20), 0.72, v2(1.10, 0.95), 0.34, pal.roof);
      // Pilha de toras
      for (let i = 0; i < 3; i++) {
        b.addBox(
          v3(0.45, 0.16 + i * 0.14, 0.32),
          v3(0.68, 0.13, 0.28 - i * 0.06),
          tint(WOOD, 1.25),
        );
      }
      b.addBox(v3(-0.70, 0.50, 0.55), v3(0.06, 0.90, 0.06), primary);
      break;
    }
    case "mine": {
      // Arco de pedra da mina + pilha de minério
      b.addBox(v3(0.0, 0.45, -0.15), v3(1.25, 0.82, 0.95), [0.36, 0.35, 0.34]);
      b.addBox(v3(0.0, 0.34, 0.34), v3(0.56, 0.52, 0.12), [0.06, 0.06, 0.07]);
      b.addBox(v3(0.0, 0.66, 0.38), v3(0.76, 0.12, 0.16), WOOD);
      b.addFacetedCrown(v3(0.52, 0.22, 0.42), 0.26, 0.20, 0.4, IRON);
      b.addFacetedCrown(v3(-0.48, 0.20, 0.45), 0.20, 0.16, 1.2, GOLD);
      break;
    }
    case "market": {
      // Pátio aberto pavimentado com barracas coloridas ao redor para os mercadores circularem dentro!
      b.addBox(v3(0.0, 0.09, 0.0), v3(1.86, 0.06, 1.86), [0.58, 0.54, 0.46]);
      // Barraca traseira esquerda
      b.addBox(v3(-0.56, 0.34, -0.62), v3(0.68, 0.46, 0.44), WOOD);
      b.addGabledRoof(v2(-0.56, -0.62), 0.58, v2(0.76, 0.54), 0.24, primary);
      // Barraca traseira direita
      b.addBox(v3(0.56, 0.34, -0.62), v3(0.68, 0.46, 0.44), WOOD);
      b.addGabledRoof(v2(0.56, -0.62), 0.58, v2(0.76, 0.54), 0.24, accent);
      // Barraca lateral esquerda + balcão de moedas
      b.addBox(v3(-0.68, 0.30, 0.46), v3(0.42, 0.38, 0.66), WOOD);
      b.addGabledRoof(v2(-0.68, 0.46), 0.50, v2(0.50, 0.74), 0.20, accent);
      // Pilha de caixas/moedas no canto direito
      b.addBox(v3(0.64, 0.22, 0.56), v3(0.32, 0.24, 0.32), GOLD);
      b.addBox(v3(0.72, 0.66, -0.76), v3(0.06, 1.20, 0.06), WOOD);
      b.addBox(v3(0.90, 1.12, -0.76), v3(0.34, 0.20, 0.05), primary);
      break;
    }
    case "temple": {
      // Santuário clássico sobre degraus com colunas e braseiro dourado.
      b.addBox(v3(0.0, 0.16, 0.0), v3(1.78, 0.22, 1.66), pal.trim);
      b.addBox(v3(0.0, 0.62, -0.05), v3(1.22, 0.76, 1.05), pal.wall);
      for (const ix of [-0.72, -0.24, 0.24, 0.72]) {
        b.addBox(v3(ix, 0.62, 0.66), v3(0.13, 0.86, 0.13), [0.90, 0.88, 0.82]);
      }
      b.addGabledRoof(v2(0, 0), 1.04, v2(1.72, 1.64), 0.46, primary);
      b.addCone(v3(0.0, 1.48, 0.0), 0.20, 0.34, 6, 0.0, GOLD);
      break;
    }
    case "library": {
      // Edifício colunado com cúpula/frontão de saber
      b.addBox(v3(0.0, 0.52, 0.0), v3(1.45, 0.92, 1.35), pal.wall);
      b.addPyramidRoof(v2(0, 0), 0.98, v2(1.60, 1.50), 0.55, [0.18, 0.36, 0.64]);
      b.addTaperedPrism(v3(0.0, 1.20, 0.0), 0.42, 0.20, 0.38, 8, 0.0, GOLD);
      for (const ix of [-0.52, 0.0, 0.52]) {
        b.addBox(v3(ix, 0.48, 0.72), v3(0.13, 0.85, 0.13), pal.trim);
      }
      break;
    }
    case "barracks": {
      b.addBox(v3(0.0, 0.48, -0.10), v3(1.50, 0.86, 1.25), pal.wall);
      b.addGabledRoof(v2(0.0, -0.10), 0.91, v2(1.62, 1.38), 0.44, pal.roof);
      // Escudo e bandeira militar na fachada
      b.addBox(v3(0.0, 0.56, 0.56), v3(0.36, 0.42, 0.08), primary);
      b.addBox(v3(-0.68, 0.88, 0.58), v3(0.07, 1.60, 0.07), WOOD);
      b.addBox(v3(-0.46, 1.50, 0.58), v3(0.40, 0.24, 0.05), primary);
      break;
    }
    case "stable": {
      b.addBox(v3(-0.15, 0.42, -0.15), v3(1.35, 0.72, 1.15), tint(WOOD, 1.18));
      b.addGabledRoof(v2(-0.15, -0.15), 0.78, v2(1.50, 1.28), 0.45, pal.roof);
      // Cercado de cavalaria
      b.addBox(v3(0.55, 0.22, 0.52), v3(0.65, 0.08, 0.08), WOOD);
      b.addBox(v3(0.84, 0.22, 0.15), v3(0.08, 0.08, 0.80), WOOD);
      b.addBox(v3(0.68, 0.65, -0.68), v3(0.07, 1.15, 0.07), primary);
      break;
    }
    case "siege_workshop": {
      b.addBox(v3(0.0, 0.48, 0.0), v3(1.50, 0.82, 1.35), pal.wall);
      b.addGabledRoof(v2(0, 0), 0.90, v2(1.62, 1.48), 0.42, tint(WOOD, 0.95));
      // Guindaste de cerco
      b.addBox(v3(0.62, 0.86, 0.58), v3(0.10, 1.55, 0.10), WOOD);
      b.addBox(v3(0.32, 1.52, 0.58), v3(0.75, 0.10, 0.10), IRON);
      break;
    }
    case "tower": {
      b.addBox(v3(0.0, 0.92, 0.0), v3(0.66, 1.75, 0.66), pal.wall);
      b.addBox(v3(0.0, 1.84, 0.0), v3(0.82, 0.18, 0.82), pal.trim);
      b.addPyramidRoof(v2(0, 0), 1.94, v2(0.84, 0.84), 0.48, primary);
      break;
    }
    case "dock": {
      // Píer de madeira + oficina náutica + guindaste costeiro.
      b.addBox(v3(0.0, 0.16, 0.20), v3(1.86, 0.12, 1.56), tint(WOOD, 1.18));
      for (const [px, pz] of [[-0.78, -0.45], [0.78, -0.45], [-0.78, 0.82], [0.78, 0.82]] as const) {
        b.addBox(v3(px, -0.10, pz), v3(0.14, 0.68, 0.14), WOOD);
      }
      // Galpão de barcos
      b.addBox(v3(-0.36, 0.52, -0.25), v3(0.98, 0.64, 0.84), pal.wall);
      b.addGabledRoof(v2(-0.36, -0.25), 0.84, v2(1.10, 0.94), 0.36, primary);
      // Guindaste portuário
      b.addBox(v3(0.58, 0.72, 0.36), v3(0.10, 1.15, 0.10), WOOD);
      b.addBox(v3(0.32, 1.24, 0.36), v3(0.64, 0.09, 0.09), IRON);
      b.addBox(v3(-0.74, 0.92, 0.64), v3(0.06, 1.35, 0.06), WOOD);
      b.addBox(v3(-0.56, 1.48, 0.64), v3(0.36, 0.22, 0.05), accent);
      break;
    }
    case "airfield": {
      // Pista pavimentada + hangar de aeronaves + biruta.
      b.addBox(v3(0.0, 0.10, 0.44), v3(1.86, 0.06, 0.76), [0.34, 0.36, 0.38]);
      for (const sx of [-0.62, 0.0, 0.62]) {
        b.addBox(v3(sx, 0.14, 0.44), v3(0.30, 0.02, 0.08), GOLD);
      }
      // Hangar amplo
      b.addBox(v3(-0.18, 0.56, -0.34), v3(1.42, 0.84, 0.92), pal.wall);
      b.addGabledRoof(v2(-0.18, -0.34), 0.98, v2(1.54, 1.02), 0.42, IRON);
      // Torre de controle / biruta
      b.addBox(v3(0.72, 0.78, -0.45), v3(0.32, 1.35, 0.32), pal.trim);
      b.addBox(v3(0.72, 1.48, -0.45), v3(0.42, 0.18, 0.42), primary);
      b.addBox(v3(0.84, 1.66, -0.18), v3(0.28, 0.12, 0.12), accent);
      break;
    }
    default: {
      b.addBox(v3(0.0, 0.45, 0.0), v3(span * 0.72, 0.8, span * 0.72), pal.wall);
      b.addPyramidRoof(v2(0, 0), 0.85, v2(span * 0.80, span * 0.80), 0.40, primary);
      break;
    }
  }

  return b.build();
}

function buildScaffold(b: LowPoly, span: number, primary: Rgb): void {
  const s = span * 0.82;
  b.addBox(v3(0.0, 0.12, 0.0), v3(s, 0.24, s), [0.46, 0.42, 0.36]);
  const h = s * 0.46;
  for (const [x, z] of [[-h, -h], [h, -h], [-h, h], [h, h]] as const) {
    b.addBox(v3(x, 0.55, z), v3(0.08, 1.10, 0.08), WOOD);
  }
  b.addBox(v3(0.0, 0.85, -h), v3(s, 0.07, 0.07), tint(WOOD, 1.2));
  b.addBox(v3(0.0, 0.85, h), v3(s, 0.07, 0.07), tint(WOOD, 1.2));
  b.addBox(v3(0.0, 1.08, 0.0), v3(0.32, 0.20, 0.05), primary);
}

function buildWonder(b: LowPoly, wonderId: string, span: number, primary: Rgb, accent: Rgb): void {
  const sandstone: Rgb = [0.80, 0.68, 0.40];
  const marble: Rgb = [0.88, 0.86, 0.80];

  b.addBox(v3(0.0, -0.08, 0.0), v3(span * 0.96, 0.36, span * 0.96), tint(marble, 0.78));

  switch (wonderId) {
    case "pyramids": {
      // Grande Pirâmide escalonada com topo dourado.
      for (let tier = 0; tier < 5; tier++) {
        const s = 2.60 - tier * 0.44;
        b.addBox(v3(0.0, 0.24 + tier * 0.36, 0.0), v3(s, 0.36, s), sandstone);
      }
      b.addPyramidRoof(v2(0, 0), 2.04, v2(0.65, 0.65), 0.58, GOLD);
      break;
    }
    case "colossus": {
      // Dois pedestais + estátua colossal de bronze com tocha dourada.
      b.addBox(v3(-0.55, 0.45, 0.0), v3(0.65, 0.90, 0.75), marble);
      b.addBox(v3(0.55, 0.45, 0.0), v3(0.65, 0.90, 0.75), marble);
      b.addBox(v3(-0.35, 1.30, 0.0), v3(0.28, 0.90, 0.30), BRONZE);
      b.addBox(v3(0.35, 1.30, 0.0), v3(0.28, 0.90, 0.30), BRONZE);
      b.addBox(v3(0.0, 2.05, 0.0), v3(0.75, 0.85, 0.46), BRONZE);
      b.addBox(v3(0.0, 2.66, 0.0), v3(0.34, 0.36, 0.34), BRONZE);
      b.addBox(v3(0.52, 2.55, 0.0), v3(0.18, 0.75, 0.18), BRONZE);
      b.addFacetedCrown(v3(0.52, 3.05, 0.0), 0.24, 0.26, 0.0, GOLD);
      break;
    }
    case "great_library": {
      // Templo monumental de mármore com colunas e cúpula azul/ouro.
      b.addBox(v3(0.0, 0.65, 0.0), v3(2.35, 1.15, 1.95), marble);
      for (const ix of [-0.95, -0.48, 0.0, 0.48, 0.95]) {
        b.addBox(v3(ix, 0.62, 1.05), v3(0.16, 1.12, 0.16), tint(marble, 1.05));
      }
      b.addGabledRoof(v2(0, 0), 1.24, v2(2.55, 2.25), 0.65, [0.16, 0.38, 0.68]);
      b.addTaperedPrism(v3(0.0, 1.65, 0.0), 0.56, 0.28, 0.52, 8, 0.0, GOLD);
      break;
    }
    case "colosseum": {
      // Anfiteatro de 3 anéis em pedra clara.
      b.addTaperedPrism(v3(0.0, 0.10, 0.0), 1.32, 1.28, 0.65, 10, 0.0, sandstone);
      b.addTaperedPrism(v3(0.0, 0.75, 0.0), 1.22, 1.18, 0.55, 10, 0.0, marble);
      b.addTaperedPrism(v3(0.0, 1.30, 0.0), 1.14, 1.10, 0.40, 10, 0.0, primary);
      break;
    }
    default: {
      // Pavilhão imperial Terracota com telhados curvos de jade e dourado.
      b.addBox(v3(0.0, 0.52, 0.0), v3(2.15, 0.85, 2.15), primary);
      b.addPyramidRoof(v2(0, 0), 0.95, v2(2.55, 2.55), 0.55, [0.14, 0.48, 0.36]);
      b.addBox(v3(0.0, 1.48, 0.0), v3(1.30, 0.62, 1.30), accent);
      b.addPyramidRoof(v2(0, 0), 1.80, v2(1.75, 1.75), 0.55, [0.14, 0.48, 0.36]);
      b.addCone(v3(0.0, 2.32, 0.0), 0.20, 0.45, 6, 0.0, GOLD);
      break;
    }
  }
}
