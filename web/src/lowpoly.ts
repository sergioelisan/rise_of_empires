import * as THREE from "three";
import type { ByteRgb } from "./types";

/** Cor linear, 0 a 1. */
export type Rgb = [number, number, number];
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const v2 = (x: number, y: number) => new THREE.Vector2(x, y);
type V3 = THREE.Vector3;
type V2 = THREE.Vector2;
const TAU = Math.PI * 2;

export const tint = (color: Rgb, factor: number): Rgb =>
  color.map((c) => Math.min(1, Math.max(0, c * factor))) as Rgb;

export function rgbToLinear([r, g, b]: ByteRgb): Rgb {
  const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return [c.r, c.g, c.b];
}

/** Material das malhas de `LowPoly`. Elas são abertas embaixo, então a sombra usa as faces da frente. */
export const lowPolyMaterial = (roughness: number) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness, shadowSide: THREE.FrontSide });

/** Malhas low-poly com sombreamento facetado (normal por triângulo) e cor por vértice. */
export class LowPoly {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];

  protected get vertexCount(): number {
    return this.positions.length / 3;
  }

  tri(a: V3, b: V3, c: V3, color: Rgb): void {
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    for (const p of [a, b, c]) {
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colors.push(...color);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, color: Rgb): void {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  /** Paralelepípedo centrado em `center`. */
  addBox(center: V3, size: V3, color: Rgb): void {
    const p = (sx: number, sy: number, sz: number) =>
      v3(center.x + (sx * size.x) / 2, center.y + (sy * size.y) / 2, center.z + (sz * size.z) / 2);
    this.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), tint(color, 1.08));
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), tint(color, 0.72));
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), color);
    this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), tint(color, 0.9));
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), tint(color, 0.95));
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), tint(color, 0.86));
  }

  addTaperedPrism(base: V3, bottom: number, top: number, height: number, sides: number, yaw: number, color: Rgb): void {
    const ring = (i: number, radius: number, y: number) => {
      const angle = yaw + (TAU * (i % sides)) / sides;
      return v3(base.x + Math.cos(angle) * radius, base.y + y, base.z + Math.sin(angle) * radius);
    };
    const center = v3(base.x, base.y + height, base.z);
    for (let i = 0; i < sides; i++) {
      this.tri(ring(i, bottom, 0), ring(i, top, height), ring(i + 1, bottom, 0), color);
      if (top <= 0.001) continue;
      this.tri(ring(i + 1, bottom, 0), ring(i, top, height), ring(i + 1, top, height), color);
      this.tri(ring(i, top, height), center, ring(i + 1, top, height), tint(color, 1.06));
    }
  }

  addCone(base: V3, radius: number, height: number, sides: number, yaw: number, color: Rgb): void {
    this.addTaperedPrism(base, radius, 0, height, sides, yaw, color);
  }

  addFacetedCrown(center: V3, radius: number, halfHeight: number, yaw: number, color: Rgb): void {
    const top = v3(center.x, center.y + halfHeight, center.z);
    const bottom = v3(center.x, center.y - halfHeight * 0.78, center.z);
    const ring = Array.from({ length: 6 }, (_, i) => {
      const angle = yaw + (TAU * i) / 6;
      const wobble = i % 2 ? 0.88 : 1.05;
      const lift = (i % 2 ? -0.06 : 0.08) * halfHeight;
      return v3(
        center.x + Math.cos(angle) * radius * wobble, center.y + lift, center.z + Math.sin(angle) * radius * wobble,
      );
    });
    ring.forEach((p0, i) => {
      const p1 = ring[(i + 1) % 6];
      this.tri(p0, top, p1, color);
      this.tri(p1, bottom, p0, tint(color, 0.85));
    });
  }

  /** Telhado piramidal de 4 águas. */
  addPyramidRoof(center: V2, baseY: number, size: V2, height: number, color: Rgb): void {
    const p = (sx: number, sz: number) => v3(center.x + (sx * size.x) / 2, baseY, center.y + (sz * size.y) / 2);
    const apex = v3(center.x, baseY + height, center.y);
    this.tri(p(-1, -1), p(-1, 1), apex, tint(color, 0.92));
    this.tri(p(-1, 1), p(1, 1), apex, color);
    this.tri(p(1, 1), p(1, -1), apex, tint(color, 1.05));
    this.tri(p(1, -1), p(-1, -1), apex, tint(color, 0.88));
  }

  /** Telhado de duas águas com cumeeira ao longo do eixo X. */
  addGabledRoof(center: V2, baseY: number, size: V2, height: number, color: Rgb): void {
    const p = (sx: number, sz: number, y = 0) =>
      v3(center.x + (sx * size.x) / 2, baseY + y, center.y + (sz * size.y) / 2);
    const r0 = p(-1, 0, height);
    const r1 = p(1, 0, height);
    this.quad(p(-1, 1), p(1, 1), r1, r0, color);
    this.quad(p(1, -1), p(-1, -1), r0, r1, tint(color, 0.9));
    this.tri(p(-1, -1), p(-1, 1), r0, tint(color, 0.82));
    this.tri(p(1, 1), p(1, -1), r1, tint(color, 0.86));
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    const attribute = (values: number[]) => new THREE.Float32BufferAttribute(values, 3);
    geometry.setAttribute("position", attribute(this.positions));
    geometry.setAttribute("normal", attribute(this.normals));
    geometry.setAttribute("color", attribute(this.colors));
    return geometry;
  }
}
