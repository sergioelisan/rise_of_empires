import * as THREE from "three";
import { buildBuildingMesh } from "./architecture";
import { Builder } from "./architecture/builder";
import { GOLD, WOOD } from "./architecture/kit";
import { FOG, type Game } from "./game";
import { lowPolyMaterial, type Rgb } from "./lowpoly";
import { playerColors } from "./terrain";
import type { Building } from "./types";

/** Bandeira do ponto de encontro, na origem e com o pano para +X. */
export function buildFlag(primary: Rgb, accent: Rgb): THREE.BufferGeometry {
  const b = new Builder();
  b.cylinder(0, 0, 0, 0.2, 0.06, [0.3, 0.28, 0.25], 8, 0.15);
  b.cylinder(0, 0.05, 0, 0.035, 1.5, WOOD, 7, 0.026);
  b.lathe(0, 1.54, 0, [[0.02, 0], [0.065, 0.05], [0, 0.14]], GOLD, 6);
  b.slab([[0, 0], [0.62, 0.05], [0.44, 0.23], [0.62, 0.41], [0, 0.46]], 0.02, 1.04, 0.012, 0.024, primary);
  b.slab([[0, 0], [0.12, 0.01], [0.12, 0.45], [0, 0.46]], 0.02, 1.04, 0.02, 0.04, accent);
  return b.build();
}

interface View { meshKey: string; group: THREE.Group; body: THREE.Mesh; ring: THREE.Mesh; barBack: THREE.Mesh; bar: THREE.Mesh }

export function createBuildings(game: Game, scene: THREE.Scene) {
  const views = new Map<number, View>();
  const meshes = new Map<string, THREE.BufferGeometry>();
  let worldId = -1;
  let lastTick = -1;

  const material = lowPolyMaterial(0.88);
  // Construção principal desativada: as mesmas cores, apagadas.
  const dimMaterial = lowPolyMaterial(1);
  dimMaterial.color.set("#6f7075");
  const ringShape = new THREE.RingGeometry(0.88, 1.04, 56).rotateX(-Math.PI / 2);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: "#38e6f2", transparent: true, opacity: 0.9, depthWrite: false,
  });
  const barShape = new THREE.BoxGeometry(1.8, 0.12, 0.12);
  const barBackMaterial = new THREE.MeshBasicMaterial({ color: "#1a1a1f" });
  const barMaterial = new THREE.MeshBasicMaterial({ color: "#f2c72e" });

  // Ponto de encontro da construção selecionada: bandeira e traços no chão até ela
  const flag = new THREE.Mesh<THREE.BufferGeometry>(undefined, material);
  flag.castShadow = true;
  flag.rotation.y = Math.PI / 4;
  const trail = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.34, 0.12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#f0d48a", transparent: true, opacity: 0.85, depthWrite: false }), 200,
  );
  trail.renderOrder = 3;
  trail.frustumCulled = false;
  flag.visible = trail.visible = false;
  scene.add(flag, trail);
  let flagNation = "";
  let trailKey = "";

  function updateRally(): void {
    const b = game.trainingBuilding;
    flag.visible = trail.visible = Boolean(b?.rally);
    if (!b?.rally) return;
    const [x, z] = b.rally;
    const nation = `${game.worldId}:${b.owner}`;
    if (flagNation !== nation) {
      flagNation = nation;
      flag.geometry.dispose();
      flag.geometry = buildFlag(...playerColors(game, b.owner));
    }
    const key = `${nation}:${b.id}:${x}:${z}`;
    if (trailKey === key) return;
    trailKey = key;
    flag.position.set(x, Math.max(game.heightAt(x, z), 0.02), z);
    const [cx, cz] = [b.tile[0] + b.footprint / 2, b.tile[1] + b.footprint / 2];
    const length = Math.hypot(x - cx, z - cz);
    const [dx, dz] = [(x - cx) / (length || 1), (z - cz) / (length || 1)];
    // Começa fora da construção e aumenta o passo em rotas muito longas.
    const start = (b.footprint / 2) / Math.max(Math.abs(dx), Math.abs(dz), 0.01) + 0.3;
    const room = Math.max(0, length - 0.3 - start);
    const step = Math.max(0.6, room / 199);
    const dash = new THREE.Object3D();
    dash.rotation.y = -Math.atan2(dz, dx);
    trail.count = Math.min(200, Math.floor(room / step) + 1);
    for (let i = 0; i < trail.count; i++) {
      const [px, pz] = [cx + dx * (start + i * step), cz + dz * (start + i * step)];
      dash.position.set(px, Math.max(game.heightAt(px, pz), 0.02) + 0.09, pz);
      dash.updateMatrix();
      trail.setMatrixAt(i, dash.matrix);
    }
    trail.instanceMatrix.needsUpdate = true;
  }

  function geometryFor(b: Building, age: number, size: number, key: string): THREE.BufferGeometry {
    let geometry = meshes.get(key);
    if (!geometry) {
      const [primary, accent] = playerColors(game, b.owner);
      const { kind, wonder, footprint, complete } = b;
      // Construção conquistada: a arquitetura é de quem a ergueu, as cores são do dono atual.
      const nation = game.player(b.founder)?.nation ?? "";
      geometry = buildBuildingMesh({ kind, wonder, nation, footprint, age, size, complete, primary, accent });
      geometry.computeBoundingBox();
      meshes.set(key, geometry);
    }
    return geometry;
  }

  function createView(b: Building): View {
    const group = new THREE.Group();
    const x = b.tile[0] + b.footprint / 2;
    const z = b.tile[1] + b.footprint / 2;
    group.position.set(x, game.heightAt(x, z), z);
    const body = new THREE.Mesh(undefined, material);
    body.castShadow = body.receiveShadow = true;
    const ring = new THREE.Mesh(ringShape, ringMaterial);
    ring.position.y = 0.08;
    ring.scale.setScalar(b.footprint * 0.65);
    ring.renderOrder = 3;
    const barBack = new THREE.Mesh(barShape, barBackMaterial);
    const bar = new THREE.Mesh(barShape, barMaterial);
    barBack.rotation.y = bar.rotation.y = Math.PI / 4;
    group.add(body, ring, barBack, bar);
    scene.add(group);
    return { meshKey: "", group, body, ring, barBack, bar };
  }

  function sync(): void {
    if (worldId !== game.worldId) {
      worldId = game.worldId;
      for (const view of views.values()) view.group.removeFromParent();
      views.clear();
      for (const geometry of meshes.values()) geometry.dispose();
      meshes.clear();
    }
    for (const b of game.snap.buildings) {
      const age = game.player(b.owner)?.age ?? 0;
      const size = b.city === null ? 0 : game.snap.cities.find((c) => c.id === b.city)?.size ?? 0;
      const key = `${b.kind}:${b.wonder}:${b.footprint}:${b.owner}:${b.founder}:${age}:${size}:${b.complete}`;
      let view = views.get(b.id);
      if (!view) views.set(b.id, (view = createView(b)));
      if (view.meshKey !== key) {
        view.meshKey = key;
        view.body.geometry = geometryFor(b, age, size, key);
        // A barra de vida flutua logo acima do ponto mais alto do modelo.
        view.barBack.position.y = view.body.geometry.boundingBox!.max.y + 0.25;
        view.bar.position.y = view.barBack.position.y + 0.03;
      }
    }
    for (const [id, view] of views) {
      if (game.building(id)) continue;
      view.group.removeFromParent();
      views.delete(id);
    }
  }

  return {
    /** Construção cujo modelo o raio atinge primeiro, telhado e paredes inclusive. */
    pick(ray: THREE.Raycaster): number | undefined {
      const bodies = new Map([...views].filter(([, v]) => v.group.visible).map(([id, v]) => [v.body as THREE.Object3D, id]));
      const [hit] = ray.intersectObjects([...bodies.keys()], false);
      return hit && bodies.get(hit.object);
    },
    update(): void {
      updateRally();
      if (lastTick !== game.snap.tick || worldId !== game.worldId) {
        lastTick = game.snap.tick;
        sync();
      }
      for (const [id, view] of views) {
        const b = game.building(id)!;
        const half = Math.floor(b.footprint / 2);
        const selected = game.selectedBuilding === id;
        view.group.visible =
          b.owner === game.localPlayer || game.fogAt([b.tile[0] + half, b.tile[1] + half]) !== FOG.unexplored;
        view.ring.visible = selected;
        view.body.material = b.disabled ? dimMaterial : material;
        view.bar.visible = view.barBack.visible = selected || !b.complete || b.hp < b.maxHp;
        const ratio = b.complete ? b.hp / Math.max(1, b.maxHp) : b.progress / Math.max(1, b.required);
        view.bar.scale.set(Math.min(1, Math.max(0.03, ratio)), 1.05, 1.05);
      }
    },
  };
}
