import * as THREE from "three";
import { FOG, type Game } from "./game";
import { lowPolyMaterial } from "./lowpoly";
import { buildBuildingMesh } from "./models";
import { playerColors } from "./terrain";
import type { Building } from "./types";

interface View { meshKey: string; group: THREE.Group; body: THREE.Mesh; ring: THREE.Mesh; barBack: THREE.Mesh; bar: THREE.Mesh }

export function createBuildings(game: Game, scene: THREE.Scene) {
  const views = new Map<number, View>();
  const meshes = new Map<string, THREE.BufferGeometry>();
  let worldId = -1;
  let lastTick = -1;

  const material = lowPolyMaterial(0.88);
  const ringShape = new THREE.RingGeometry(0.88, 1.04, 56).rotateX(-Math.PI / 2);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: "#38e6f2", transparent: true, opacity: 0.9, depthWrite: false,
  });
  const barShape = new THREE.BoxGeometry(1.8, 0.12, 0.12);
  const barBackMaterial = new THREE.MeshBasicMaterial({ color: "#1a1a1f" });
  const barMaterial = new THREE.MeshBasicMaterial({ color: "#f2c72e" });

  function geometryFor(b: Building, age: number, key: string): THREE.BufferGeometry {
    let geometry = meshes.get(key);
    if (!geometry) {
      const [primary, accent] = playerColors(game, b.owner);
      geometry = buildBuildingMesh(b.kind, b.wonder, b.footprint, age, b.complete, primary, accent);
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
    barBack.position.y = b.footprint >= 3 ? 2.85 : 2.15;
    bar.position.y = barBack.position.y + 0.03;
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
      const key = `${b.kind}:${b.wonder}:${b.footprint}:${b.owner}:${age}:${b.complete}`;
      let view = views.get(b.id);
      if (!view) views.set(b.id, (view = createView(b)));
      if (view.meshKey !== key) {
        view.meshKey = key;
        view.body.geometry = geometryFor(b, age, key);
      }
    }
    for (const [id, view] of views) {
      if (game.building(id)) continue;
      view.group.removeFromParent();
      views.delete(id);
    }
  }

  return {
    update(): void {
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
        view.bar.visible = view.barBack.visible = selected || !b.complete || b.hp < b.maxHp;
        const ratio = b.complete ? b.hp / Math.max(1, b.maxHp) : b.progress / Math.max(1, b.required);
        view.bar.scale.set(Math.min(1, Math.max(0.03, ratio)), 1.05, 1.05);
      }
    },
  };
}
