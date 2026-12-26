// Terreno, água, árvores e a camada de fronteiras e névoa. O mapa é desenhado em pedaços, montados quando a
// câmera chega perto e descartados depois: um mapa imenso custa o mesmo por quadro que um pequeno.

import * as THREE from "three";
import { CHUNK, MARGIN, PADDED, type Range } from "./chunks";
import { FLORA, propShapes, type PropKind } from "./climate";
import { FOG, NATIVE, NO_OWNER, TERRAIN, type Game } from "./game";
import { createGroundPainter, GROUND_TILES, groundUv, waterUv } from "./ground";
import { lowPolyMaterial, rgbToLinear, v3, type Rgb } from "./lowpoly";
import { mountainGeometry } from "./mountains";
import { hash, hash01, mix } from "./noise";
import { touchScreen } from "./touch";
import { createRoads, ROAD_FRAGMENT, ROAD_PARS } from "./roads";

const TAU = Math.PI * 2;
const OVERLAY_PIXELS = 4;
/** Pedaços guardados fora da tela, para voltar a eles sem remontar. */
const SPARE_CHUNKS = 40;
/** Altura das montanhas mais altas e alcance das sombras delas, em tiles. */
const [HIGHEST, SHADOW] = [10, 7];

/** Cores principal e de destaque da civilização de um jogador. */
export function playerColors(game: Game, owner: number): [Rgb, Rgb] {
  if (owner === NATIVE) return [[0.5, 0.24, 0.07], [0.8, 0.72, 0.5]];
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

/** Malha do chão do pedaço, com a posição de cada vértice na textura dada por `uv`. */
function terrainGeometry(game: Game, { x0, y0, x1, y1 }: Range, lift: number, uv: (tiles: number) => number): THREE.BufferGeometry {
  const { width: w, height: h, heights } = game.map;
  const at = (x: number, y: number) =>
    heights[Math.min(h, Math.max(0, y)) * (w + 1) + Math.min(w, Math.max(0, x))];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = x1 - x0 + 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      positions.push(x, at(x, y) + lift, y);
      const dx = (at(x - 1, y) - at(x + 1, y)) / (x === 0 || x === w ? 1 : 2);
      const dz = (at(x, y - 1) - at(x, y + 1)) / (y === 0 || y === h ? 1 : 2);
      const length = Math.hypot(dx, 1, dz);
      normals.push(dx / length, 1 / length, dz / length);
      uvs.push(uv(x - x0), uv(y - y0));
      if (x < x1 && y < y1) {
        const i = (y - y0) * stride + x - x0;
        indices.push(i, i + stride, i + 1, i + 1, i + stride, i + stride + 1);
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

function groundMaterial(map: THREE.Texture, uniforms: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.96 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `uniform bool showGrid;\n${ROAD_PARS}\n${shader.fragmentShader}`.replace(
      "#include <map_fragment>",
      `#include <map_fragment>\nvec2 chunkTiles = ${GROUND_TILES};\n${ROAD_FRAGMENT}\nif (showGrid) diffuseColor.rgb *= diffuseColor.a;`,
    );
  };
  return material;
}

function waterGeometry({ x0, y0, x1, y1 }: Range): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const [u, v] = [waterUv(x1 - x0), waterUv(y1 - y0)];
  const o = waterUv(0);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([x0, 0, y0, x0, 0, y1, x1, 0, y0, x1, 0, y1], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([o, o, o, v, u, o, u, v], 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  return geometry;
}

interface Prop { position: THREE.Vector3; scale: number; yaw: number; color: Rgb }

/** Árvores e pedras do pedaço. */
function placeProps(game: Game, { x0, y0, x1, y1 }: Range): Partial<Record<PropKind, Prop[]>> {
  const { width, tiles, seed, climate } = game.map;
  const { woods, extra, field } = FLORA[climate];
  // No celular a mata fechada fica com menos árvores: são elas que mais pesam no desenho.
  const more = touchScreen ? 0 : extra;
  const props: ReturnType<typeof placeProps> = {};
  const add = (kind: PropKind, prop: Prop) => (props[kind] ??= []).push(prop);
  /** A planta sorteada por `at`, de 0 a 1. */
  const plant = (at: number): PropKind => {
    for (const [kind, share] of woods) if ((at -= share) < 0) return kind;
    return woods[woods.length - 1][0];
  };
  for (let ty = y0; ty < y1; ty++) {
    for (let tx = x0; tx < x1; tx++) {
      const kind = tiles[ty * width + tx];
      const random = (salt: number) => hash01(tx, ty, seed ^ salt);
      if (kind === TERRAIN.forest) {
        const count = 2 + more + (hash(tx, ty, seed ^ 0x11) % 2);
        for (let i = 0; i < count; i++) {
          const s = seed + Math.imul(i, 0x9e3779b9);
          const at = (salt: number) => hash01(tx, ty, s ^ salt);
          const wx = tx + 0.18 + 0.64 * at(0xa1);
          const wz = ty + 0.18 + 0.64 * at(0xb2);
          const wy = game.heightAt(wx, wz);
          if (wy < 0.12) continue;
          const shade = 0.85 + 0.3 * at(0xf6);
          add(plant(at(0xe5)), {
            position: v3(wx, wy - 0.08, wz), scale: 0.78 + 0.44 * at(0xc3), yaw: TAU * at(0xd4), color: [shade, shade, shade],
          });
        }
      } else if (field && kind === TERRAIN.grass && random(0x5151) < field[1]) {
        const [wx, wz] = [tx + 0.2 + 0.6 * random(0x5252), ty + 0.2 + 0.6 * random(0x5353)];
        const shade = 0.85 + 0.3 * random(0x5454);
        add(field[0], {
          position: v3(wx, game.heightAt(wx, wz) - 0.02, wz), scale: 0.6 + 0.5 * random(0x5555), yaw: TAU * random(0x5656), color: [shade, shade, shade],
        });
      } else if (kind === TERRAIN.mountain || kind === TERRAIN.hill) {
        // Pedras soltas nas colinas e, mais juntas, no sopé das montanhas; algumas com veios de ferro.
        const mountain = kind === TERRAIN.mountain;
        if (random(0x9999) >= (mountain ? 0.5 : 0.1)) continue;
        const wx = tx + 0.25 + 0.5 * random(0x2222);
        const wz = ty + 0.25 + 0.5 * random(0x3333);
        const wy = game.heightAt(wx, wz);
        if (wy - game.groundAt(wx, wz) > 0.9) continue;
        const scale = 0.16 + 0.18 * random(0xcccc);
        const tone = 0.2 + 0.1 * random(0xeeee);
        const color: Rgb = mountain && random(0x4444) < 0.45 ? [tone * 1.05, tone * 0.42, tone * 0.22] : [tone, tone * 1.01, tone * 1.02];
        add("stone", { position: v3(wx, wy - 0.05 + scale * 0.42, wz), scale, yaw: TAU * random(0x7777), color });
      }
    }
  }
  return props;
}

/** Cor do alcance da cidade selecionada. */
const CITY_RANGE: Rgb = [255, 228, 140];

/**
 * Fronteiras nacionais, véu da névoa de guerra e alcance da cidade selecionada, no pedaço que começa em
 * `(x0, y0)`. `painted` guarda o que cada tile mostra: a névoa muda várias vezes por segundo, mas em poucos
 * tiles. Devolve se algum mudou.
 */
function paintOverlay(game: Game, { x0, y0 }: Range, areas: Game["selectedAreas"], data: Uint8Array, painted: Int32Array): boolean {
  const { width: w, height: h } = game.map;
  const n = OVERLAY_PIXELS;
  let changed = false;
  // A mesma conta da simulação (`cityRange`): distância em tiles até o centro.
  const inCity = (x: number, y: number) =>
    areas.some(({ tile, range }) => (x - tile[0]) ** 2 + (y - tile[1]) ** 2 <= range ** 2);
  const colors = new Map(
    game.snap.players.map((p) => [p.id, game.playerNation(p.id)?.primaryColorRgb ?? [220, 56, 56]]),
  );
  for (let i = 0; i < PADDED * PADDED; i++) {
    const [px, py] = [i % PADDED, Math.floor(i / PADDED)];
    // Na beira do mapa, a margem repete o último tile.
    const tx = Math.min(w - 1, Math.max(0, x0 + px - MARGIN));
    const ty = Math.min(h - 1, Math.max(0, y0 + py - MARGIN));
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
    if (painted[i] === look) continue;
    painted[i] = look;
    changed = true;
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
        const at = ((py * n + sy) * PADDED * n + px * n + sx) * 4;
        data[at] = r;
        data[at + 1] = g;
        data[at + 2] = b;
        data[at + 3] = alpha * 255;
      }
    }
  }
  return changed;
}

/** No sopé a rocha fica rente ao chão: um pouco à frente dele na tela, as duas malhas não se misturam. */
const NEARER = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };

const overlayUv = (tiles: number) => (tiles + MARGIN) / PADDED;

/** Tudo que se desenha num pedaço do mapa. */
function createChunk(game: Game, range: Range, shared: ReturnType<typeof createShared>) {
  const { x0, y0, x1, y1 } = range;
  const { map } = game;
  const root = new THREE.Group();
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(resource: T): T => {
    own.push(resource);
    return resource;
  };

  const roads = keep(shared.roads.createMask(range));
  const painted = keep(shared.painter.paint("ground", x0, y0));
  const ground = new THREE.Mesh(
    keep(terrainGeometry(game, range, 0, groundUv)),
    keep(groundMaterial(painted.texture, { showGrid: shared.showGrid, ...roads.uniforms })),
  );
  ground.receiveShadow = true;

  const side = PADDED * OVERLAY_PIXELS;
  const pixels = new Uint8Array(side * side * 4);
  const looks = new Int32Array(PADDED * PADDED);
  const overlay = keep(colorTexture(pixels, side, side));
  const veilMaterial = (look: object = {}) => keep(new THREE.MeshBasicMaterial({ map: overlay, transparent: true, depthWrite: false, ...look }));
  const veil = new THREE.Mesh(keep(terrainGeometry(game, range, 0.04, overlayUv)), veilMaterial());
  veil.renderOrder = 1;
  root.add(ground, veil);

  let [wet, rocky] = [false, false];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) wet ||= map.heights[y * (map.width + 1) + x] < 0.02;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rocky ||= map.tiles[y * map.width + x] === TERRAIN.mountain;
  if (rocky) {
    const mountains = new THREE.Mesh(keep(mountainGeometry(game, range, overlayUv)), shared.rock);
    mountains.castShadow = mountains.receiveShadow = true;
    // Mesma malha por cima: as montanhas também recebem a névoa e as fronteiras.
    const mountainVeil = new THREE.Mesh(mountains.geometry, veilMaterial(NEARER));
    mountainVeil.renderOrder = 1;
    root.add(mountains, mountainVeil);
  }
  if (wet) {
    const water = new THREE.Mesh(
      keep(waterGeometry(range)),
      keep(new THREE.MeshStandardMaterial({
        map: keep(shared.painter.paint("water", x0, y0)).texture, transparent: true, depthWrite: false, roughness: 0.35,
      })),
    );
    water.renderOrder = 2;
    water.receiveShadow = true;
    root.add(water);
  }

  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  for (const [kind, props] of Object.entries(placeProps(game, range)) as [PropKind, Prop[]][]) {
    if (!props.length) continue;
    const mesh = keep(new THREE.InstancedMesh(shared.shapes[kind], shared.props, props.length));
    props.forEach((prop, i) => {
      pose.position.copy(prop.position);
      pose.rotation.y = -prop.yaw;
      pose.scale.setScalar(prop.scale);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      mesh.setColorAt(i, color.setRGB(...prop.color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }

  let key = "";
  return {
    root,
    lastSeen: 0,
    /** Acompanha a névoa, as fronteiras, a seleção e as ruas. */
    update(): void {
      roads.update();
      const near = ({ tile: [x, y], range: r }: Game["selectedAreas"][number]) =>
        x + r >= x0 - MARGIN && x - r <= x1 + MARGIN && y + r >= y0 - MARGIN && y - r <= y1 + MARGIN;
      const areas = game.selectedAreas.filter(near);
      const newKey = `${game.chunkVersion(x0, y0)}:${game.foggy}:${areas.map((a) => `${a.tile}/${a.range}`)}`;
      if (key === newKey) return;
      key = newKey;
      if (paintOverlay(game, range, areas, pixels, looks)) overlay.needsUpdate = true;
    },
    dispose(): void {
      root.removeFromParent();
      for (const resource of own) resource.dispose();
    },
  };
}

/** O que todos os pedaços de um mapa usam. */
function createShared(game: Game, renderer: THREE.WebGLRenderer) {
  const shapes = propShapes();
  const [painter, roads] = [createGroundPainter(renderer, game.map), createRoads(game)];
  const [rock, props] = [lowPolyMaterial(0.92), lowPolyMaterial(0.9)];
  Object.assign(rock, NEARER);
  return {
    shapes, painter, roads, rock, props,
    showGrid: { value: false },
    dispose(): void {
      for (const resource of [painter, rock, props, ...Object.values(shapes)]) resource.dispose();
    },
  };
}

export function createTerrain(game: Game, scene: THREE.Scene, camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
  const chunks = new Map<number, ReturnType<typeof createChunk>>();
  let shared: ReturnType<typeof createShared> | null = null;
  let worldId = -1;
  let frame = 0;
  const frustum = new THREE.Frustum();
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();

  function clear(): void {
    for (const chunk of chunks.values()) chunk.dispose();
    chunks.clear();
    shared?.dispose();
    shared = null;
  }

  /** Pedaços à vista e, em volta deles, os que a câmera pode alcançar em seguida. */
  function around(): { seen: number[]; next: number[] } {
    const { width, height } = game.map;
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // O pedaço de chão sob a tela é um retângulo girado: primeiro a caixa em volta dele, depois um a um.
    const area = new THREE.Box2();
    const down = camera.getWorldDirection(new THREE.Vector3());
    for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      corner.set(x, y, 0).unproject(camera);
      corner.addScaledVector(down, -corner.y / down.y);
      area.expandByPoint(new THREE.Vector2(corner.x, corner.z));
    }
    const reach = HIGHEST * 2 + SHADOW + CHUNK / 2;
    const first = (v: number) => Math.max(0, Math.floor((v - reach) / CHUNK));
    const last = (v: number, size: number) => Math.min(Math.ceil(size / CHUNK) - 1, Math.floor((v + reach) / CHUNK));
    const [seen, next]: number[][] = [[], []];
    for (let cy = first(area.min.y); cy <= last(area.max.y, height); cy++) {
      for (let cx = first(area.min.x); cx <= last(area.max.x, width); cx++) {
        const [x, y] = [cx * CHUNK, cy * CHUNK];
        box.min.set(x - SHADOW, -2, y - SHADOW);
        box.max.set(x + CHUNK + SHADOW, HIGHEST, y + CHUNK + SHADOW);
        const id = cy * Math.ceil(width / CHUNK) + cx;
        if (frustum.intersectsBox(box)) seen.push(id);
        else if (frustum.intersectsBox(box.expandByScalar(CHUNK / 2))) next.push(id);
      }
    }
    return { seen, next };
  }

  function build(id: number): void {
    const { width, height } = game.map;
    const columns = Math.ceil(width / CHUNK);
    const [x0, y0] = [(id % columns) * CHUNK, Math.floor(id / columns) * CHUNK];
    const range = { x0, y0, x1: Math.min(width, x0 + CHUNK), y1: Math.min(height, y0 + CHUNK) };
    const chunk = createChunk(game, range, shared!);
    chunk.lastSeen = frame;
    chunks.set(id, chunk);
    scene.add(chunk.root);
  }

  return {
    update(): void {
      frame++;
      if (worldId !== game.worldId || !shared) {
        worldId = game.worldId;
        clear();
        shared = createShared(game, renderer);
      }
      shared.showGrid.value = game.showGrid;
      shared.roads.update();
      const { seen, next } = around();
      for (const id of seen) {
        if (!chunks.has(id)) build(id);
        const chunk = chunks.get(id)!;
        chunk.lastSeen = frame;
        chunk.update();
      }
      // Um por quadro, para mover a câmera sem engasgar.
      const ahead = next.find((id) => !chunks.has(id));
      if (ahead !== undefined) build(ahead);
      if (chunks.size > seen.length + next.length + SPARE_CHUNKS) {
        const [oldest] = [...chunks].reduce((a, b) => (b[1].lastSeen < a[1].lastSeen ? b : a));
        chunks.get(oldest)!.dispose();
        chunks.delete(oldest);
      }
      for (const [id, chunk] of chunks) chunk.root.visible = seen.includes(id);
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
