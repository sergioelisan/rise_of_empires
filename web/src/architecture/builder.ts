// Primitivas de arquitetura sobre `LowPoly`: alvenaria, telhas, arcos, cúpulas e telhados curvos.
// Convenções: `y` é sempre a base da peça, a fachada olha para +Z, e a câmera (de ângulo fixo) só vê
// as faces +X, +Z e o topo. Por isso os detalhes de parede ficam nesses dois lados.

import * as THREE from "three";
import { LowPoly, tint, v3, type Rgb } from "../lowpoly";

type V3 = THREE.Vector3;
type Draw = () => void;
/** Cor única ou por anel e gomo, para escamas, listras e fileiras de placas. */
export type Paint = Rgb | ((row: number, side: number) => Rgb);
const TAU = Math.PI * 2;
export const QUARTER = Math.PI / 2;

/** Ruído estável por posição: a mesma parede sai igual em toda reconstrução. */
function speckle(a: number, b: number, c: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

export class Builder extends LowPoly {
  private matrix = new THREE.Matrix4();

  override tri(a: V3, b: V3, c: V3, color: Rgb): void {
    const place = (p: V3) => p.clone().applyMatrix4(this.matrix);
    super.tri(place(a), place(b), place(c), color);
  }

  /** Desenha com a origem deslocada, girada em torno de Y e escalada (por igual ou por eixo). */
  at(x: number, y: number, z: number, yaw: number, draw: Draw, scale: number | [number, number, number] = 1): void {
    const outer = this.matrix;
    this.matrix = outer.clone().multiply(new THREE.Matrix4().compose(
      v3(x, y, z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), yaw), typeof scale === "number" ? v3(scale, scale, scale) : v3(...scale),
    ));
    draw();
    this.matrix = outer;
  }

  /** Chama `draw(largura)` com a origem no meio de cada uma das duas faces visíveis de um bloco. */
  faces(w: number, d: number, draw: (width: number, front: boolean) => void): void {
    this.at(0, 0, d / 2, 0, () => draw(w, true));
    this.at(w / 2, 0, 0, QUARTER, () => draw(d, false));
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb): void {
    this.addBox(v3(x, y + h / 2, z), v3(w, h, d), color);
  }

  /** Barra de seção quadrada entre dois pontos quaisquer. */
  beam(from: [number, number, number], to: [number, number, number], thick: number, color: Rgb): void {
    const p = v3(...from);
    const q = v3(...to);
    const dir = q.clone().sub(p).normalize();
    const side = Math.abs(dir.y) > 0.98 ? v3(1, 0, 0) : v3(0, 1, 0).cross(dir).normalize();
    const up = dir.clone().cross(side).normalize();
    const corner = (base: V3, s: number, u: number) =>
      base.clone().addScaledVector(side, (s * thick) / 2).addScaledVector(up, (u * thick) / 2);
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    ring.forEach(([s0, u0], i) => {
      const [s1, u1] = ring[(i + 1) % 4];
      const light = [0.75, 0.95, 1.08, 0.9][i];
      this.quad(corner(p, s0, u0), corner(p, s1, u1), corner(q, s1, u1), corner(q, s0, u0), tint(color, light));
    });
    this.quad(corner(p, -1, -1), corner(p, -1, 1), corner(p, 1, 1), corner(p, 1, -1), color);
    this.quad(corner(q, -1, -1), corner(q, 1, -1), corner(q, 1, 1), corner(q, -1, 1), color);
  }

  /** Bloco de alvenaria com fiadas de pedra em tons variados. `inset` recua o topo (parede em talude). */
  masonry(
    x: number, y: number, z: number, w: number, h: number, d: number, color: Rgb,
    { inset = 0, course = 0.11, block = 0.24, vary = 0.28 } = {},
  ): void {
    const p = (sx: number, t: number, sz: number) =>
      v3(x + sx * (w / 2 - inset * t), y + h * t, z + sz * (d / 2 - inset * t));
    this.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), tint(color, 1.08));
    this.quad(p(1, 0, -1), p(-1, 0, -1), p(-1, 1, -1), p(1, 1, -1), tint(color, 0.9));
    this.quad(p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, 1), p(-1, 1, -1), tint(color, 0.86));
    const rows = Math.max(1, Math.round(h / course));
    const face = (length: number, at: (u: number, t: number) => V3, salt: number) => {
      const columns = Math.max(1, Math.round(length / block));
      for (let r = 0; r < rows; r++) {
        // Juntas desencontradas: as fiadas ímpares começam com meio bloco.
        const cuts = [0];
        for (let k = r % 2 ? 0.5 : 1; k < columns; k++) cuts.push(k / columns);
        cuts.push(1);
        for (let k = 0; k + 1 < cuts.length; k++) {
          const tone = 1 - vary / 2 + vary * speckle(k + x * 3, r + y * 5, salt + z * 7);
          this.quad(
            at(cuts[k], r / rows), at(cuts[k + 1], r / rows),
            at(cuts[k + 1], (r + 1) / rows), at(cuts[k], (r + 1) / rows), tint(color, tone),
          );
        }
      }
    };
    face(w, (u, t) => p(u * 2 - 1, t, 1), 1);
    face(d, (u, t) => p(1, t, 1 - u * 2), 2);
  }

  /** Piso de lajes em tons variados. */
  paving(x: number, y: number, z: number, w: number, d: number, color: Rgb, size = 0.26): void {
    const [nx, nz] = [Math.max(1, Math.round(w / size)), Math.max(1, Math.round(d / size))];
    const p = (i: number, k: number) => v3(x - w / 2 + (w * i) / nx, y, z - d / 2 + (d * k) / nz);
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        this.quad(p(i, k), p(i, k + 1), p(i + 1, k + 1), p(i + 1, k), tint(color, 0.9 + 0.2 * speckle(i, k, 9)));
      }
    }
  }

  /** Sólido de revolução; `profile` é [raio, altura] de baixo para cima. `stripe` alterna o tom dos gomos. */
  lathe(x: number, y: number, z: number, profile: [number, number][], color: Rgb, sides = 10, stripe = 1): void {
    const p = (i: number, [r, h]: [number, number]) => {
      const angle = (TAU * (i % sides)) / sides + Math.PI / sides;
      return v3(x + Math.cos(angle) * r, y + h, z + Math.sin(angle) * r);
    };
    for (let i = 0; i < sides; i++) {
      const tone = i % 2 ? tint(color, stripe) : color;
      for (let k = 0; k + 1 < profile.length; k++) {
        const [low, high] = [profile[k], profile[k + 1]];
        if (low[0] > 0.001) this.tri(p(i, low), p(i, high), p(i + 1, low), tone);
        if (high[0] > 0.001) this.tri(p(i + 1, low), p(i, high), p(i + 1, high), tone);
      }
      const top = profile[profile.length - 1];
      if (top[0] > 0.001) this.tri(p(i, top), v3(x, y + top[1], z), p(i + 1, top), tint(color, 1.06));
    }
  }

  cylinder(x: number, y: number, z: number, r: number, h: number, color: Rgb, sides = 8, top = r): void {
    this.lathe(x, y, z, [[r, 0], [top, h]], color, sides);
  }

  dome(x: number, y: number, z: number, r: number, h: number, color: Rgb, sides = 14, stripe = 0.92): void {
    const steps = 5;
    const profile = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const angle = (QUARTER * i) / steps;
      return [i === steps ? 0 : r * Math.cos(angle), h * Math.sin(angle)];
    });
    this.lathe(x, y, z, profile, color, sides, stripe);
  }

  /** Polígono convexo (anti-horário visto de +Z), com espessura para trás. */
  plate(points: [number, number][], x: number, y: number, z: number, depth: number, color: Rgb): void {
    const p = ([px, py]: [number, number], back = 0) => v3(x + px, y + py, z - back);
    for (let i = 1; i + 1 < points.length; i++) this.tri(p(points[0]), p(points[i]), p(points[i + 1]), color);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      this.quad(p(a, depth), p(b, depth), p(b), p(a), tint(color, 0.88));
    });
  }

  /** Chapa solta, visível também por trás: escudos, bandeirolas, lemes. */
  slab(points: [number, number][], x: number, y: number, z: number, depth: number, color: Rgb, back: Rgb = color): void {
    this.plate(points, x, y, z, depth, color);
    const p = ([px, py]: [number, number]) => v3(x + px, y + py, z - depth);
    for (let i = 1; i + 1 < points.length; i++) this.tri(p(points[0]), p(points[i + 1]), p(points[i]), back);
  }

  /** Vão em arco sobre uma face +Z, com moldura de aduelas. */
  arch(x: number, y: number, z: number, w: number, h: number, inside: Rgb, frame: Rgb, rim = 0.035): void {
    const outline = (width: number, height: number): [number, number][] => {
      const r = width / 2;
      const curve = Array.from({ length: 7 }, (_, i): [number, number] => {
        const angle = (Math.PI * i) / 6;
        return [Math.cos(angle) * r, height - r + Math.sin(angle) * r];
      });
      return [[-r, 0], [r, 0], ...curve];
    };
    this.plate(outline(w + rim * 2, h + rim), x, y, z + 0.022, 0.03, frame);
    this.plate(outline(w, h), x, y, z + 0.028, 0.01, inside);
  }

  /** Vão reto com verga e peitoril sobre uma face +Z. */
  opening(x: number, y: number, z: number, w: number, h: number, inside: Rgb, frame: Rgb, rim = 0.03): void {
    this.box(x, y, z, w + rim * 2, h + rim, 0.04, frame);
    this.box(x, y, z + 0.004, w, h, 0.044, inside);
  }

  /** Degraus que descem para +Z a partir de `z`. */
  steps(x: number, y: number, z: number, w: number, h: number, depth: number, count: number, color: Rgb): void {
    for (let i = 0; i < count; i++) {
      const run = (depth * (count - i)) / count;
      this.box(x, y + (h * i) / count, z + run / 2, w, h / count, run, tint(color, i % 2 ? 0.95 : 1.02));
    }
  }

  /** Água de telhado (beiral a-b, cumeeira d-c) com fileiras de telhas em relevo. */
  slope(a: V3, b: V3, c: V3, d: V3, color: Rgb, spacing: number): void {
    this.quad(a, b, c, d, color);
    if (spacing <= 0) return;
    const along = b.clone().sub(a);
    const length = along.length();
    along.normalize();
    const uD = d.clone().sub(a).dot(along);
    const uC = c.clone().sub(a).dot(along);
    const up = d.clone().sub(a).addScaledVector(along, -uD);
    const normal = along.clone().cross(up).normalize().multiplyScalar(0.024);
    const half = along.clone().multiplyScalar(spacing * 0.24);
    const count = Math.max(2, Math.round(length / spacing));
    for (let i = 0; i <= count; i++) {
      const u = Math.min(length - 0.012, Math.max(0.012, (length * i) / count));
      const reach = u < uD ? u / uD : u > uC ? (length - u) / (length - uC) : 1;
      if (reach < 0.06) continue;
      const p = a.clone().addScaledVector(along, u);
      const q = p.clone().addScaledVector(up, reach);
      const tone = tint(color, 0.98 + 0.2 * speckle(i, length, 3));
      const [pn, qn] = [p.clone().add(normal), q.clone().add(normal)];
      this.quad(p.clone().sub(half), pn, qn, q.clone().sub(half), tone);
      this.quad(pn, p.clone().add(half), q.clone().add(half), qn, tint(tone, 0.94));
    }
  }

  /** Telhado de duas águas com o frontão voltado para +Z. */
  gable(
    x: number, y: number, z: number, w: number, d: number, h: number, roof: Rgb,
    { spacing = 0.1, front = roof, trim = roof, rim = 0.05 } = {},
  ): void {
    const p = (sx: number, sz: number, up = 0) => v3(x + (sx * w) / 2, y + up, z + (sz * d) / 2);
    const [back, face] = [p(0, -1, h), p(0, 1, h)];
    this.slope(p(1, 1), p(1, -1), back, face, roof, spacing);
    this.slope(p(-1, -1), p(-1, 1), face, back, tint(roof, 0.95), spacing);
    this.tri(p(1, -1), p(-1, -1), back, tint(roof, 0.8));
    const inner = z + d / 2 - 0.03;
    this.tri(v3(x - w / 2, y, inner + 0.028), v3(x + w / 2, y, inner + 0.028), v3(x, y + h, inner + 0.028), front);
    for (const s of [-1, 1]) {
      this.beam([x + (s * w) / 2, y + rim / 2, inner + 0.03], [x, y + h + rim / 4, inner + 0.03], rim, trim);
    }
    this.beam([x, y + h + 0.012, z - d / 2], [x, y + h + 0.012, z + d / 2], 0.045, tint(roof, 0.82));
  }

  /** Telhado de quatro águas; a cumeeira segue o lado maior. */
  hip(x: number, y: number, z: number, w: number, d: number, h: number, roof: Rgb, spacing = 0.1): void {
    if (d > w) {
      this.at(x, y, z, QUARTER, () => this.hip(0, 0, 0, d, w, h, roof, spacing));
      return;
    }
    const ridge = (w - d) / 2;
    const p = (sx: number, sz: number) => v3(x + (sx * w) / 2, y, z + (sz * d) / 2);
    const [left, right] = [v3(x - ridge, y + h, z), v3(x + ridge, y + h, z)];
    this.slope(p(-1, 1), p(1, 1), right, left, roof, spacing);
    this.slope(p(1, 1), p(1, -1), right, right, tint(roof, 0.96), spacing);
    this.quad(p(1, -1), p(-1, -1), left, right, tint(roof, 0.9));
    this.tri(p(-1, -1), p(-1, 1), left, tint(roof, 0.86));
    const edge = tint(roof, 0.8);
    for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1]]) {
      this.beam([x + (sx * w) / 2, y + 0.01, z + (sz * d) / 2], [x + sx * ridge, y + h + 0.01, z], 0.04, edge);
    }
    if (ridge > 0.01) this.beam([x - ridge, y + h + 0.01, z], [x + ridge, y + h + 0.01, z], 0.045, edge);
  }

  /** Telhado chinês: águas côncavas, cantos erguidos, espigões e cumeeira ornamentada. */
  curvedRoof(
    x: number, y: number, z: number, w: number, d: number, h: number, ridge: number, roof: Rgb, trim: Rgb,
    lift = 0.13,
  ): void {
    const levels = 4;
    // `s` de -1 a 1 ao longo do beiral, `t` de 0 (beiral) a 1 (cumeeira).
    const point = (side: number, s: number, t: number, drop = 0): V3 => {
      const [sin, cos] = [Math.round(Math.sin(side * QUARTER)), Math.round(Math.cos(side * QUARTER))];
      const flare = 1 + 0.05 * s ** 4 * (1 - t);
      const eave = side % 2 ? v3(sin * w / 2, 0, -s * sin * d / 2) : v3(s * cos * w / 2, 0, cos * d / 2);
      const top = side % 2 ? v3(sin * ridge, 0, 0) : v3(s * cos * ridge, 0, 0);
      const flat = eave.multiplyScalar(flare).lerp(top, t);
      return v3(x + flat.x, y + h * t ** 1.55 + lift * s ** 4 * (1 - t) ** 2 - drop, z + flat.z);
    };
    for (let side = 0; side < 4; side++) {
      const strips = Math.max(6, Math.round((side % 2 ? d : w) / 0.085));
      for (let i = 0; i < strips; i++) {
        const [s0, s1] = [(2 * i) / strips - 1, (2 * (i + 1)) / strips - 1];
        const tone = tint(roof, i % 2 ? 0.8 : 1.12);
        for (let k = 0; k < levels; k++) {
          const [t0, t1] = [k / levels, (k + 1) / levels];
          this.quad(point(side, s0, t0), point(side, s1, t0), point(side, s1, t1), point(side, s0, t1), tone);
        }
        this.quad(point(side, s0, 0, 0.04), point(side, s1, 0, 0.04), point(side, s1, 0), point(side, s0, 0), trim);
      }
      for (let k = 0; k < levels; k++) {
        const [a, b] = [point(side, 1, k / levels), point(side, 1, (k + 1) / levels)];
        this.beam([a.x, a.y + 0.012, a.z], [b.x, b.y + 0.012, b.z], 0.036, tint(trim, 0.92));
      }
    }
    if (ridge > 0.02) {
      this.box(x, y + h - 0.01, z, ridge * 2, 0.07, 0.05, trim);
      for (const s of [-1, 1]) {
        this.box(x + s * ridge, y + h - 0.01, z, 0.055, 0.14, 0.06, trim);
        this.box(x + s * (ridge - 0.03), y + h + 0.1, z, 0.07, 0.035, 0.05, trim);
      }
    } else {
      this.lathe(x, y + h - 0.02, z, [[0.05, 0], [0.03, 0.05], [0.055, 0.1], [0, 0.2]], trim, 6);
    }
  }

  /** Volume por seções elípticas ao longo de X: [x, y, raio vertical, raio em Z]. */
  loftX(sections: [number, number, number, number][], color: Paint, sides = 8): void {
    const p = ([x, y, ry, rz]: [number, number, number, number], k: number) => {
      const angle = (TAU * ((k % sides) + 0.5)) / sides;
      return v3(x, y + Math.cos(angle) * ry, Math.sin(angle) * rz);
    };
    const paint = (row: number, side: number) => (typeof color === "function" ? color(row, side) : color);
    const last = sections.length - 1;
    for (let k = 0; k < sides; k++) {
      for (let i = 0; i < last; i++) {
        const [a, b] = [sections[i], sections[i + 1]];
        this.quad(p(a, k), p(a, k + 1), p(b, k + 1), p(b, k), paint(i, k));
      }
      const [back, front] = [sections[0], sections[last]];
      this.tri(v3(back[0], back[1], 0), p(back, k + 1), p(back, k), paint(0, k));
      this.tri(v3(front[0], front[1], 0), p(front, k), p(front, k + 1), paint(last - 1, k));
    }
  }

  /** Volume por seções elípticas empilhadas: [y, raio em X, raio em Z, deslocamento em X]. */
  loftY(sections: [number, number, number, number?][], color: Paint, sides = 8): void {
    const p = ([y, rx, rz, x = 0]: [number, number, number, number?], k: number) => {
      const angle = (TAU * ((k % sides) + 0.5)) / sides;
      return v3(x + Math.cos(angle) * rx, y, Math.sin(angle) * rz);
    };
    const paint = (row: number, side: number) => (typeof color === "function" ? color(row, side) : color);
    const last = sections.length - 1;
    for (let k = 0; k < sides; k++) {
      for (let i = 0; i < last; i++) {
        const [a, b] = [sections[i], sections[i + 1]];
        this.quad(p(a, k), p(b, k), p(b, k + 1), p(a, k + 1), paint(i, k));
      }
      const top = sections[last];
      this.tri(v3(top[3] ?? 0, top[0], 0), p(top, k + 1), p(top, k), paint(last - 1, k));
    }
  }

  /** Repete `draw` em `count` posições igualmente espaçadas ao longo de `length`, centradas em zero. */
  spread(count: number, length: number, draw: (x: number, i: number) => void): void {
    for (let i = 0; i < count; i++) draw(count === 1 ? 0 : (i / (count - 1) - 0.5) * length, i);
  }

  get triangles(): number {
    return this.vertexCount / 3;
  }
}
