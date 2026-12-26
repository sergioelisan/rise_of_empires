// Marcas no chão dos pontos enfileirados com `Shift` para as unidades selecionadas.

import * as THREE from "three";
import type { Game } from "./game";

const LIMIT = 256;

export function createWaypoints(game: Game, scene: THREE.Scene) {
  const material = new THREE.MeshBasicMaterial({ color: "#38f56b", opacity: 0.88, transparent: true, depthWrite: false });
  const layer = (shape: THREE.BufferGeometry) => {
    const mesh = new THREE.InstancedMesh(shape.rotateX(-Math.PI / 2), material, LIMIT);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  };
  const layers = [layer(new THREE.RingGeometry(0.3, 0.42, 32)), layer(new THREE.CircleGeometry(0.13, 20))];
  const matrix = new THREE.Matrix4();
  let shown = "";

  return {
    update(): void {
      // Um grupo passa pelos mesmos pontos: cada um é marcado uma vez só.
      const points = new Map(game.selectedUnits.flatMap((id) => game.unit(id)?.waypoints ?? []).map((p) => [p.join(), p]));
      const key = `${game.worldId}:${[...points.keys()].join(";")}`;
      if (key === shown) return;
      shown = key;
      const visible = [...points.values()].slice(0, LIMIT);
      for (const mesh of layers) {
        mesh.count = visible.length;
        visible.forEach(([x, z], i) => {
          mesh.setMatrixAt(i, matrix.makeTranslation(x, Math.max(game.heightAt(x, z), 0.02) + 0.1, z));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
