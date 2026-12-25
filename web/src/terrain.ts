// Terreno, água, árvores e a camada de fronteiras e névoa, tudo gerado a partir do mapa da simulação.

import * as THREE from "three";
import { FOG, NO_OWNER, TERRAIN, type Game } from "./game";
import { LowPoly, lowPolyMaterial, rgbToLinear, tint, v3, type Rgb } from "./lowpoly";

const TAU = Math.PI * 2;
const TERRAIN_PIXELS = 16;
const WATER_PIXELS = 8;
const OVERLAY_PIXELS = 4;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const smoothstep = (lo: number, hi: number, x: number) => smooth(Math.min(1, Math.max(0, (x - lo) / (hi - lo))));
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(seed, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
const hash01 = (x: number, y: number, seed: number) => (hash(x, y, seed) >>> 8) / 2 ** 24;

function noise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  return lerp(
    lerp(hash01(x0, y0, seed), hash01(x0 + 1, y0, seed), fx),
    lerp(hash01(x0, y0 + 1, seed), hash01(x0 + 1, y0 + 1, seed), fx),
    smooth(y - y0),
  );
}

/** Cores principal e de destaque da civilização de um jogador. */
export function playerColors(game: Game, owner: number): [Rgb, Rgb] {
  const nation = game.playerNation(owner);
  return [
    rgbToLinear(nation?.primaryColorRgb ?? [196, 48, 48]),
    rgbToLinear(nation?.accentColorRgb ?? [224, 184, 72]),
  ];
}

function colorTexture(data: Uint8Array<ArrayBuffer>, width: number, height: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, width, height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Preenche uma textura RGBA com `paint(px, py)` em componentes de 0 a 1. */
function paintTexture(width: number, height: number, paint: (px: number, py: number) => [Rgb, number]) {
  const data = new Uint8Array(width * height * 4);
  for (let py = 0, i = 0; py < height; py++) {
    for (let px = 0; px < width; px++, i += 4) {
      const [color, alpha] = paint(px, py);
      for (let k = 0; k < 3; k++) data[i + k] = Math.min(1, Math.max(0, color[k])) * 255;
      data[i + 3] = alpha * 255;
    }
  }
  return colorTexture(data, width, height);
}

function terrainGeometry(game: Game, lift: number): THREE.BufferGeometry {
  const { width: w, height: h, heights } = game.map;
  const at = (x: number, y: number) =>
    heights[Math.min(h, Math.max(0, y)) * (w + 1) + Math.min(w, Math.max(0, x))];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      positions.push(x, at(x, y) + lift, y);
      const dx = (at(x - 1, y) - at(x + 1, y)) / (x === 0 || x === w ? 1 : 2);
      const dz = (at(x, y - 1) - at(x, y + 1)) / (y === 0 || y === h ? 1 : 2);
      const length = Math.hypot(dx, 1, dz);
      normals.push(dx / length, 1 / length, dz / length);
      uvs.push(x / w, y / h);
      if (x < w && y < h) {
        const i = y * (w + 1) + x;
        indices.push(i, i + w + 1, i + 1, i + 1, i + w + 1, i + w + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

function terrainTexture(game: Game): THREE.DataTexture {
  const { width, height, seed, tiles } = game.map;
  const forest = (x: number, y: number) => (tiles[y * width + x] === TERRAIN.forest ? 1 : 0);
  const forestWeight = (wx: number, wz: number) => {
    const gx = Math.min(width - 1, Math.max(0, wx - 0.5));
    const gz = Math.min(height - 1, Math.max(0, wz - 0.5));
    const [x0, z0] = [Math.floor(gx), Math.floor(gz)];
    const [x1, z1] = [Math.min(x0 + 1, width - 1), Math.min(z0 + 1, height - 1)];
    const fx = smooth(gx - x0);
    return lerp(lerp(forest(x0, z0), forest(x1, z0), fx), lerp(forest(x0, z1), forest(x1, z1), fx), smooth(gz - z0));
  };

  return paintTexture(width * TERRAIN_PIXELS, height * TERRAIN_PIXELS, (px, py) => {
    const wx = (px + 0.5) / TERRAIN_PIXELS;
    const wz = (py + 0.5) / TERRAIN_PIXELS;
    const h = game.heightAt(wx, wz);
    const slope = Math.hypot(
      game.heightAt(wx + 0.35, wz) - game.heightAt(wx - 0.35, wz),
      game.heightAt(wx, wz + 0.35) - game.heightAt(wx, wz - 0.35),
    ) / 0.7;
    const patches = noise(wx / 9, wz / 9, seed ^ 11);
    const clumps = noise(wx / 2.2, wz / 2.2, seed ^ 23);
    const dryness = noise(wx / 14, wz / 14, seed ^ 51);
    const woods = forestWeight(wx, wz);

    let color: Rgb;
    if (h < 0) {
      color = mix([0.08, 0.2, 0.27], [0.46, 0.52, 0.42], smoothstep(-0.95, -0.02, h));
    } else {
      const grass: Rgb = [0.24 + 0.14 * dryness, 0.44 + 0.04 * dryness, 0.16];
      const forestFloor: Rgb = [0.16 + 0.06 * clumps, 0.3 + 0.05 * patches, 0.11];
      const hillGrass: Rgb = [0.35 + 0.1 * dryness, 0.43, 0.19];
      const rock: Rgb = [0.42 + 0.07 * clumps, 0.4 + 0.06 * clumps, 0.38 + 0.05 * clumps];
      const sand = mix([0.56, 0.5, 0.35], [0.76, 0.69, 0.49], smoothstep(0, 0.09, h));
      const lowland = mix(mix(grass, forestFloor, woods * 0.82), hillGrass, smoothstep(1.05, 1.85, h));
      const land = mix(sand, lowland, smoothstep(0.08, 0.28, h));
      const stony = mix(land, rock, Math.max(smoothstep(1.85, 2.45, h), smoothstep(0.52, 0.95, slope) * 0.9));
      const snowLine = 2.6 + 0.3 * (patches - 0.5);
      const snow = smoothstep(snowLine, snowLine + 0.45, h) * (1 - smoothstep(0.95, 1.6, slope) * 0.55);
      color = mix(stony, [0.88, 0.9, 0.93], snow);
    }
    let detail = 0.8 + 0.22 * patches + 0.1 * clumps + 0.07 * hash01(px, py, seed ^ 37);
    const onGrid = px % TERRAIN_PIXELS === 0 || py % TERRAIN_PIXELS === 0;
    if (onGrid && h >= 0.05 && h < 2 && woods < 0.45) detail *= 0.94;
    return [[color[0] * detail, color[1] * detail, color[2] * detail], 1];
  });
}

function waterTexture(game: Game): THREE.DataTexture {
  const { width, height } = game.map;
  const seed = game.map.seed ^ 0x7a3195c2;
  return paintTexture(width * WATER_PIXELS, height * WATER_PIXELS, (px, py) => {
    const wx = (px + 0.5) / WATER_PIXELS;
    const wz = (py + 0.5) / WATER_PIXELS;
    const depth = -game.heightAt(wx, wz);
    if (depth <= -0.02) return [[0, 0, 0], 0];
    const rippleA = noise(wx * 0.85, wz * 1.45, seed ^ 19);
    const rippleB = noise(wx * 2.4, wz * 2.1, seed ^ 71);
    const wave = 0.86 + 0.18 * rippleA + 0.1 * rippleB;
    const base = tint(mix([0.11, 0.44, 0.52], [0.04, 0.17, 0.36], smoothstep(0, 0.75, depth)), wave);
    const foam = (1 - smoothstep(0, 0.12, depth)) * (0.45 + 0.55 * rippleB);
    return [mix(base, [0.84, 0.92, 0.95], foam * 0.65), lerp(0.45, 0.9, smoothstep(-0.02, 0.55, depth))];
  });
}

function waterGeometry({ map: { width, height } }: Game): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions = [0, 0, 0, 0, 0, height, width, 0, 0, width, 0, height];
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
}

function propsGeometry(game: Game): THREE.BufferGeometry {
  const { width, height, tiles, seed } = game.map;
  const b = new LowPoly();
  const up = (p: THREE.Vector3, y: number) => v3(p.x, p.y + y, p.z);

  const tree = (base: THREE.Vector3, scale: number, yaw: number, shade: number, pine: boolean) => {
    if (pine) {
      b.addTaperedPrism(base, 0.08 * scale, 0.05 * scale, 0.42 * scale, 5, yaw, tint([0.28, 0.18, 0.11], shade));
      const layers = [[0.3, 0.44, 0.56, 0.9], [0.64, 0.35, 0.5, 1], [0.95, 0.24, 0.44, 1.12]];
      layers.forEach(([y, radius, size, light], i) => {
        const color = tint([0.11, 0.29, 0.14], shade * light);
        b.addCone(up(base, y * scale), radius * scale, size * scale, 6, yaw + i * 0.52, color);
      });
      return;
    }
    b.addTaperedPrism(base, 0.09 * scale, 0.055 * scale, 0.52 * scale, 5, yaw, tint([0.32, 0.21, 0.13], shade));
    const center = up(base, 0.78 * scale);
    b.addFacetedCrown(center, 0.38 * scale, 0.34 * scale, yaw, tint([0.18, 0.38, 0.12], shade));
    const side = v3(
      center.x + Math.cos(yaw) * 0.14 * scale, center.y + 0.16 * scale, center.z + Math.sin(yaw) * 0.14 * scale,
    );
    b.addFacetedCrown(side, 0.26 * scale, 0.25 * scale, yaw + 1.1, tint([0.23, 0.45, 0.14], shade));
  };

  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const kind = tiles[ty * width + tx];
      const random = (salt: number) => hash01(tx, ty, seed ^ salt);
      if (kind === TERRAIN.forest) {
        const count = 2 + (hash(tx, ty, seed ^ 0x11) % 2);
        for (let i = 0; i < count; i++) {
          const s = seed + Math.imul(i, 0x9e3779b9);
          const at = (salt: number) => hash01(tx, ty, s ^ salt);
          const wx = tx + 0.18 + 0.64 * at(0xa1);
          const wz = ty + 0.18 + 0.64 * at(0xb2);
          const wy = game.heightAt(wx, wz);
          if (wy < 0.12) continue;
          tree(v3(wx, wy - 0.08, wz), 0.78 + 0.44 * at(0xc3), TAU * at(0xd4), 0.85 + 0.3 * at(0xf6), at(0xe5) < 0.58);
        }
      } else if (kind === TERRAIN.mountain || kind === TERRAIN.hill) {
        const mountain = kind === TERRAIN.mountain;
        const salt = mountain ? 0 : 0x6666;
        if (random(0x3333 + salt) >= (mountain ? 0.42 : 0.1)) continue;
        const wx = tx + 0.25 + 0.5 * random(0x4444 + salt);
        const wz = ty + 0.25 + 0.5 * random(0x5555 + salt);
        const wy = game.heightAt(wx, wz);
        const scale = mountain ? 0.24 + 0.32 * random(0x6666) : 0.16 + 0.18 * random(0xcccc);
        const tone = mountain ? 0.34 + 0.14 * random(0x8888) : 0.36 + 0.12 * random(0xeeee);
        const stone: Rgb = mountain
          ? mix([tone * 1.04, tone, tone * 0.96], [0.86, 0.88, 0.91], smoothstep(2.6, 3.3, wy))
          : [tone * 1.05, tone * 1.02, tone * 0.94];
        const center = v3(wx, wy - 0.05 + scale * 0.42, wz);
        b.addFacetedCrown(center, scale, scale * 0.65, TAU * random(0x7777 + salt), stone);
      }
    }
  }
  return b.build();
}

/** Cor do alcance da cidade selecionada. */
const CITY_RANGE: Rgb = [255, 228, 140];

/**
 * Fronteiras nacionais, véu da névoa de guerra e alcance da cidade selecionada. `painted` guarda o que
 * cada tile mostra: a névoa muda várias vezes por segundo, mas em poucos tiles.
 */
function paintOverlay(game: Game, data: Uint8Array, painted: Int32Array): void {
  const { width: w, height: h } = game.map;
  const n = OVERLAY_PIXELS;
  const city = game.selectedCity;
  // A mesma conta da simulação (`cityRange`): distância em tiles até o centro.
  const inCity = (x: number, y: number) =>
    city !== undefined && (x - city.tile[0]) ** 2 + (y - city.tile[1]) ** 2 <= city.range ** 2;
  const colors = new Map(
    game.snap.players.map((p) => [p.id, game.playerNation(p.id)?.primaryColorRgb ?? [220, 56, 56]]),
  );
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const fog = game.fogAt([tx, ty]);
      const owner = game.owners[ty * w + tx];
      const differs = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < w && y < h && game.owners[y * w + x] !== owner;
      const [left, right, above, below] = [
        differs(tx - 1, ty), differs(tx + 1, ty), differs(tx, ty - 1), differs(tx, ty + 1),
      ];
      const inside = fog !== FOG.unexplored && inCity(tx, ty);
      const [cityLeft, cityRight, cityAbove, cityBelow] = [
        !inCity(tx - 1, ty), !inCity(tx + 1, ty), !inCity(tx, ty - 1), !inCity(tx, ty + 1),
      ].map((outside) => inside && outside);
      const flags = [left, right, above, below, inside, cityLeft, cityRight, cityAbove, cityBelow]
        .reduce((bits, flag) => bits * 2 + Number(flag), 0);
      const look = 1 + flags + 512 * (fog + 4 * owner);
      if (painted[ty * w + tx] === look) continue;
      painted[ty * w + tx] = look;
      const color = colors.get(owner) ?? [0, 0, 0];
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const edge = (sx === 0 && left) || (sx === n - 1 && right) || (sy === 0 && above) || (sy === n - 1 && below);
          let [r, g, b] = color;
          let alpha = owner === NO_OWNER ? 0 : edge ? 0.88 : 0.09;
          if (fog === FOG.unexplored) {
            [r, g, b, alpha] = [13, 18, 26, 0.9];
          } else if (fog === FOG.explored) {
            const veil = 0.42;
            const out = veil + alpha * (1 - veil);
            const blend = (c: number, dark: number) => (dark * veil + c * alpha * (1 - veil)) / out;
            [r, g, b, alpha] = [blend(r, 10), blend(g, 15), blend(b, 23), out];
          }
          if (inside) {
            const rim = (sx === 0 && cityLeft) || (sx === n - 1 && cityRight)
              || (sy === 0 && cityAbove) || (sy === n - 1 && cityBelow);
            const top = rim ? 0.9 : 0.26;
            const out = top + alpha * (1 - top);
            [r, g, b] = mix([r, g, b], CITY_RANGE, top / out);
            alpha = out;
          }
          const i = ((ty * n + sy) * w * n + tx * n + sx) * 4;
          data[i] = r;
          data[i + 1] = g;
          data[i + 2] = b;
          data[i + 3] = alpha * 255;
        }
      }
    }
  }
}

export function createTerrain(game: Game, scene: THREE.Scene) {
  let root: THREE.Group | null = null;
  let overlay: THREE.DataTexture;
  let painted: Int32Array;
  let worldId = -1;
  let overlayKey = "";

  function rebuild(): void {
    if (root) disposeTree(root);
    root = new THREE.Group();
    const ground = new THREE.Mesh(
      terrainGeometry(game, 0), new THREE.MeshStandardMaterial({ map: terrainTexture(game), roughness: 0.96 }),
    );
    ground.receiveShadow = true;

    const { width, height } = game.map;
    const [w, h] = [width * OVERLAY_PIXELS, height * OVERLAY_PIXELS];
    overlay = colorTexture(new Uint8Array(w * h * 4), w, h);
    painted = new Int32Array(width * height);
    const veil = new THREE.Mesh(
      terrainGeometry(game, 0.04),
      new THREE.MeshBasicMaterial({ map: overlay, transparent: true, depthWrite: false }),
    );
    veil.renderOrder = 1;

    const water = new THREE.Mesh(
      waterGeometry(game),
      new THREE.MeshStandardMaterial({
        map: waterTexture(game), transparent: true, depthWrite: false, roughness: 0.35,
      }),
    );
    water.renderOrder = 2;
    water.receiveShadow = true;

    const props = new THREE.Mesh(propsGeometry(game), lowPolyMaterial(0.9));
    props.castShadow = props.receiveShadow = true;
    root.add(ground, veil, water, props);
    scene.add(root);
  }

  return {
    update(): void {
      if (worldId !== game.worldId) {
        worldId = game.worldId;
        overlayKey = "";
        rebuild();
      }
      if (overlayKey !== game.overlayKey) {
        overlayKey = game.overlayKey;
        paintOverlay(game, overlay.image.data as Uint8Array, painted);
        overlay.needsUpdate = true;
      }
    },
  };
}

/** Remove um objeto da cena e libera sua memória de vídeo. */
export function disposeTree(root: THREE.Object3D): void {
  root.removeFromParent();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat() as THREE.MeshStandardMaterial[]) {
      material.map?.dispose();
      material.dispose();
    }
  });
}
