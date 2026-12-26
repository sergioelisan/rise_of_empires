// Os recursos exclusivos e as cidades independentes no mapa: modelos, bandeira de quem os controla e avanço da tomada.

import * as THREE from "three";
import { buildFreeCity, buildResource } from "./architecture/sites";
import { buildFlag } from "./buildings";
import { FOG, type Game } from "./game";
import { lowPolyMaterial, type Rgb } from "./lowpoly";
import { playerColors } from "./terrain";
import type { Site } from "./types";

interface View { key: string; flagKey: string; group: THREE.Group; body: THREE.Mesh; flag: THREE.Mesh | null; ring: THREE.Mesh; barBack: THREE.Mesh; bar: THREE.Mesh }

/** Bandeira de uma cidade ainda independente. */
const FREE: [Rgb, Rgb] = [[0.85, 0.82, 0.72], [0.5, 0.42, 0.28]];

export function createSites(game: Game, scene: THREE.Scene) {
  const material = lowPolyMaterial(0.88);
  const ringShape = new THREE.RingGeometry(0.94, 1.02, 64).rotateX(-Math.PI / 2);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: "#f0c24a", transparent: true, opacity: 0.9, depthWrite: false });
  const barShape = new THREE.BoxGeometry(2.4, 0.14, 0.14);
  const barBackMaterial = new THREE.MeshBasicMaterial({ color: "#1a1a1f" });
  const barMaterial = new THREE.MeshBasicMaterial({ color: "#f2c72e" });
  const views = new Map<number, View>();
  let worldId = -1;
  let lastTick = -1;

  function clear(view: View): void {
    view.group.removeFromParent();
    view.body.geometry.dispose();
    view.flag?.geometry.dispose();
  }

  function create(site: Site): View {
    const group = new THREE.Group();
    const [x, z] = [site.tile[0] + 0.5, site.tile[1] + 0.5];
    group.position.set(x, game.heightAt(x, z), z);
    const body = new THREE.Mesh(new THREE.BufferGeometry(), material);
    body.castShadow = body.receiveShadow = true;
    const ring = new THREE.Mesh(ringShape, ringMaterial);
    ring.position.y = 0.1;
    ring.scale.setScalar(site.kind === "City" ? 6 : 1.9);
    ring.renderOrder = 3;
    const barBack = new THREE.Mesh(barShape, barBackMaterial);
    const bar = new THREE.Mesh(barShape, barMaterial);
    barBack.rotation.y = bar.rotation.y = Math.PI / 4;
    barBack.position.y = site.kind === "City" ? 3.4 : 2.1;
    bar.position.y = barBack.position.y + 0.03;
    group.add(body, ring, barBack, bar);
    scene.add(group);
    return { key: "", flagKey: "", group, body, flag: null, ring, barBack, bar };
  }

  function sync(): void {
    if (worldId !== game.worldId) {
      worldId = game.worldId;
      for (const view of views.values()) clear(view);
      views.clear();
    }
    for (const site of game.snap.sites) {
      let view = views.get(site.id);
      if (!view) views.set(site.id, (view = create(site)));
      const { position } = view.group;
      const heightAt = (x: number, z: number) => game.heightAt(position.x + x, position.z + z) - position.y;
      const key = `${site.def}:${site.post !== null}`;
      if (view.key !== key) {
        view.key = key;
        view.body.geometry.dispose();
        view.body.geometry = site.kind === "Resource" ? buildResource(site.def, site.post !== null, heightAt)
          : buildFreeCity(game.data.sites.cities.some((c) => c.id === site.def && c.native),
            site.houses.map(({ tile, footprint }) => ({ x: tile[0] - position.x, z: tile[1] - position.z, footprint })), heightAt);
      }
      if (site.kind === "Resource" || view.flagKey === `${site.holder}`) continue;
      view.flagKey = `${site.holder}`;
      view.flag?.geometry.dispose();
      view.flag?.removeFromParent();
      view.flag = new THREE.Mesh(buildFlag(...(site.holder === null ? FREE : playerColors(game, site.holder))), material);
      view.flag.castShadow = true;
      // De lado para a câmera o bastante para o sol bater no pano: é a cor dele que diz quem controla a cidade.
      view.flag.rotation.y = 0.05;
      view.flag.scale.setScalar(1.7);
      view.flag.position.set(0.4, heightAt(0.4, 2.3), 2.3);
      view.group.add(view.flag);
    }
  }

  return {
    update(): void {
      if (lastTick !== game.snap.tick || worldId !== game.worldId) {
        lastTick = game.snap.tick;
        sync();
      }
      const selected = game.site?.id;
      for (const site of game.snap.sites) {
        const view = views.get(site.id);
        if (!view) continue;
        view.group.visible = game.fogAt(site.tile) !== FOG.unexplored;
        view.ring.visible = site.id === selected;
        view.bar.visible = view.barBack.visible = site.claimant !== null && game.fogAt(site.tile) === FOG.visible;
        view.bar.scale.set(Math.max(0.03, site.progress), 1.05, 1.05);
      }
    },
  };
}
