import * as THREE from "three";
import { buildUnitMesh } from "./army";
import { NATIVE, type Game } from "./game";
import { LowPoly, lowPolyMaterial, tint, v3, type Rgb } from "./lowpoly";
import { disposeTree, playerColors } from "./terrain";
import type { Unit } from "./types";

const QUARTER = Math.PI / 4;
const basic = (color: string, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1 });

interface View {
  meshKey: string;
  body: THREE.Mesh;
  ring: THREE.Mesh;
  attrition: THREE.Mesh;
  log: THREE.Mesh;
  barBack: THREE.Mesh;
  bar: THREE.Mesh;
  /** Criado na primeira travessia. */
  boat?: THREE.Mesh;
}
interface Effect { mesh: THREE.Mesh; age: number; duration: number; move(mesh: THREE.Mesh, t: number, dt: number): void }

/** Altura desenhada da unidade e altura do chão (ou da água) sob ela. */
export function unitHeights(game: Game, unit: Unit, x: number, z: number): [number, number] {
  const terrain = game.heightAt(x, z);
  if (unit.domain === "Land" && !unit.afloat) return [terrain, terrain];
  const ground = Math.max(terrain, 0.02);
  // De pé no fundo do barco.
  if (unit.afloat) return [ground + 0.12, ground];
  return [unit.domain === "Air" ? ground + 3.4 : ground, ground];
}

/** Barco que leva uma tropa pelo mar, virado para +X, com a vela na cor do império. */
function boatShape(primary: Rgb): THREE.BufferGeometry {
  const boat = new LowPoly();
  const wood: Rgb = [0.3, 0.19, 0.1];
  // Casco: popa, meio e proa, cada seção com a quilha e as duas bordas.
  const sections = [[-0.62, 0.2, 0.24], [-0.3, 0.32, 0.16], [0.3, 0.32, 0.16], [0.82, 0.02, 0.32]]
    .map(([x, half, top]) => ({ keel: v3(x * 0.86, -0.12, 0), left: v3(x, top, -half), right: v3(x, top, half) }));
  for (let i = 0; i + 1 < sections.length; i++) {
    const [a, b] = [sections[i], sections[i + 1]];
    boat.quad(a.right, a.keel, b.keel, b.right, wood);
    boat.quad(a.left, b.left, b.keel, a.keel, tint(wood, 0.85));
    // Por dentro.
    boat.quad(a.right, b.right, b.keel, a.keel, tint(wood, 0.6));
    boat.quad(a.left, a.keel, b.keel, b.left, tint(wood, 0.65));
  }
  const stern = sections[0];
  boat.tri(stern.left, stern.keel, stern.right, tint(wood, 0.8));
  boat.tri(stern.left, stern.right, stern.keel, tint(wood, 0.6));
  boat.addTaperedPrism(v3(-0.38, 0, 0), 0.035, 0.022, 1.25, 5, 0, tint(wood, 1.2));
  const [low, high] = [[v3(-0.36, 0.5, -0.36), v3(-0.36, 0.5, 0.36)], [v3(-0.36, 1.16, -0.3), v3(-0.36, 1.16, 0.3)]];
  const belly = [v3(-0.2, 0.8, -0.34), v3(-0.2, 0.8, 0.34)];
  for (const [[a, b], [c, d]] of [[low, belly], [belly, high]]) {
    boat.quad(a, c, d, b, primary);
    boat.quad(a, b, d, c, tint(primary, 0.75));
  }
  return boat.build();
}

/** Montarias com torre no lombo: a barra de vida sobe para não cortar quem vai em cima. */
const TALL = new Set(["war_elephant", "ballista_elephant"]);

const studyOf = ({ work }: Unit) => (work === "Teaching" || work === "Learning" ? work : undefined);

/** Pose procedural: marcha, trabalho, ataque, ondas e voo. */
function pose(unit: Unit, time: number) {
  const phase = unit.id * 1.73;
  const wave = (speed: number) => Math.sin(time * speed + phase);
  const strike = (speed: number, power: number) => Math.max(0, wave(speed)) ** power;
  const moving = unit.x !== unit.px || unit.y !== unit.py;
  const p = { lift: 0, yaw: 0, tilt: 0, sway: 0 };
  if (unit.domain === "Naval" || unit.afloat) {
    p.lift = wave(2.4) * 0.05;
    p.sway = Math.cos(time * 1.8 + phase) * 0.06;
    p.tilt = moving ? -0.05 : 0;
    return p;
  }
  if (unit.domain === "Air") {
    p.lift = wave(2.1) * 0.14;
    p.sway = wave(1.6) * (moving ? 0.1 : 0.04);
    p.tilt = moving ? 0.06 : 0;
    return p;
  }
  switch (unit.work) {
    case "Chopping": {
      const s = strike(7.5, 2);
      p.tilt = -0.14 + s * 0.56;
      p.yaw = -0.18 + s * 0.38;
      p.lift = (1 - s) * 0.05;
      break;
    }
    case "Mining": {
      const s = strike(6.8, 2.2);
      p.tilt = -0.18 + s * 0.62;
      p.lift = (1 - s) * 0.06;
      break;
    }
    case "Building": {
      const s = strike(10.5, 1.8);
      p.tilt = s * 0.42;
      p.yaw = wave(5.2) * 0.16;
      p.lift = s * 0.04;
      break;
    }
    case "Farming": {
      const s = 0.5 + 0.5 * wave(5.2);
      p.tilt = 0.22 + 0.24 * s;
      p.sway = wave(2.6) * 0.14;
      p.lift = -0.04 * s;
      break;
    }
    case "Market": {
      const s = Math.abs(wave(6.4));
      p.yaw = wave(3.1) * 0.34;
      p.tilt = 0.1 + 0.14 * s;
      p.lift = s * 0.055;
      break;
    }
    case "Teaching":
      // Gesticula e percorre a turma com o olhar
      p.yaw = wave(1.3) * 0.32;
      p.tilt = 0.04 + 0.07 * Math.max(0, wave(3.4));
      p.lift = Math.abs(wave(2.6)) * 0.02;
      break;
    case "Learning":
      // Alterna entre ler e olhar para quem leciona
      p.tilt = 0.09 + 0.1 * wave(1.1);
      p.yaw = wave(0.7) * 0.12;
      break;
    case "Working":
      p.tilt = 0.08 + 0.1 * wave(4.5);
      p.yaw = wave(2.2) * 0.18;
      break;
    case "None":
      if (moving) {
        p.lift = Math.abs(wave(13)) * 0.065;
        p.sway = wave(13) * 0.065;
      } else if (unit.lunging) p.tilt = 0.34;
  }
  return p;
}

export function createUnits(game: Game, scene: THREE.Scene) {
  const root = new THREE.Group();
  scene.add(root);
  const views = new Map<number, View>();
  const meshes = new Map<string, THREE.BufferGeometry>();
  const effects: Effect[] = [];
  let worldId = -1;
  let lastEventTick = 0;
  let lastParticleTick = 0;

  const material = lowPolyMaterial(0.78);
  const ringShape = new THREE.RingGeometry(0.36, 0.48, 40).rotateX(-Math.PI / 2);
  const barShape = new THREE.BoxGeometry(0.7, 0.08, 0.08);
  const logShape = new THREE.BoxGeometry(0.42, 0.12, 0.16);
  const chipShape = new THREE.BoxGeometry(0.07, 0.07, 0.07);
  const shotShape = new THREE.SphereGeometry(0.08, 10, 8);
  const selectMaterial = basic("#29eb57", 0.9);
  const troopMaterial = basic("#f0c24a", 0.85);
  const attritionMaterial = basic("#f22e29", 0.85);
  const oreShape = new THREE.DodecahedronGeometry(0.15);
  const oreMaterial = new THREE.MeshStandardMaterial({ color: "#7d4a36", roughness: 0.85, flatShading: true });
  const logMaterial = new THREE.MeshStandardMaterial({ color: "#6b401f", roughness: 0.92 });
  const barBackMaterial = basic("#1f1f24");
  const barMaterial = basic("#33db52");
  const arrowMaterial = basic("#ffe06b");
  const siegeMaterial = basic("#fa6b1f");
  const chipMaterials = { wood: basic("#8f5c29"), stone: basic("#f2db75"), wheat: basic("#e0bd3d") };

  function geometryFor(unit: Unit, key: string): THREE.BufferGeometry {
    let geometry = meshes.get(key);
    if (!geometry) {
      const [primary, accent] = playerColors(game, unit.owner);
      const nation = unit.owner === NATIVE ? game.guardNation(unit) : game.player(unit.owner)?.nation ?? "";
      geometry = buildUnitMesh({
        unitClass: unit.class, kind: unit.kind, nation, tier: unit.tier, primary, accent, study: studyOf(unit),
      });
      meshes.set(key, geometry);
    }
    return geometry;
  }

  function boatFor(owner: number): THREE.BufferGeometry {
    const key = `boat:${owner}`;
    let geometry = meshes.get(key);
    if (!geometry) meshes.set(key, (geometry = boatShape(playerColors(game, owner)[0])));
    return geometry;
  }

  function sync(): void {
    if (worldId !== game.worldId) {
      worldId = game.worldId;
      for (const id of views.keys()) remove(id);
      for (const effect of effects.splice(0)) effect.mesh.removeFromParent();
      for (const geometry of meshes.values()) geometry.dispose();
      meshes.clear();
      lastEventTick = lastParticleTick = game.snap.tick;
    }
    for (const unit of game.snap.units) {
      const meshKey = `${unit.kind}:${unit.owner}:${unit.tier}:${studyOf(unit) ?? ""}${unit.owner === NATIVE ? game.guardNation(unit) : ""}`;
      let view = views.get(unit.id);
      if (!view) {
        const mesh = (shape: THREE.BufferGeometry, look: THREE.Material) => {
          const m = new THREE.Mesh(shape, look);
          root.add(m);
          return m;
        };
        view = {
          meshKey,
          body: mesh(geometryFor(unit, meshKey), material),
          ring: mesh(ringShape, selectMaterial),
          attrition: mesh(ringShape, attritionMaterial),
          log: mesh(logShape, logMaterial),
          barBack: mesh(barShape, barBackMaterial),
          bar: mesh(barShape, barMaterial),
        };
        view.body.castShadow = view.body.receiveShadow = true;
        view.body.rotation.order = "YZX";
        view.attrition.scale.setScalar(1.22);
        view.ring.renderOrder = view.attrition.renderOrder = 3;
        view.barBack.rotation.y = view.bar.rotation.y = QUARTER;
        views.set(unit.id, view);
      } else if (view.meshKey !== meshKey) {
        view.meshKey = meshKey;
        view.body.geometry = geometryFor(unit, meshKey);
      }
    }
    for (const id of views.keys()) if (!game.unit(id)) remove(id);
  }

  function remove(id: number): void {
    const { meshKey: _, ...parts } = views.get(id)!;
    for (const mesh of Object.values(parts)) mesh?.removeFromParent();
    views.delete(id);
  }

  const canSee = (unit: Unit) => unit.owner === game.localPlayer || game.isVisible(unit.x, unit.y);

  function place(time: number): void {
    const selected = new Set(game.selectedUnits);
    for (const [id, view] of views) {
      const unit = game.unit(id)!;
      const visible = canSee(unit);
      const isSelected = selected.has(id);
      const land = unit.domain === "Land";
      const x = unit.px + (unit.x - unit.px) * game.alpha;
      const z = unit.py + (unit.y - unit.py) * game.alpha;
      const [y, ground] = unitHeights(game, unit, x, z);
      const yaw = unit.fx ** 2 + unit.fy ** 2 > 0.001 ? Math.atan2(-unit.fy, unit.fx) : 0;
      const p = pose(unit, time);

      view.body.visible = visible;
      view.body.position.set(x, y + p.lift, z);
      view.body.rotation.set(p.sway, yaw + p.yaw, -p.tilt);

      if (unit.afloat && !view.boat) {
        view.boat = new THREE.Mesh(boatFor(unit.owner), material);
        view.boat.castShadow = view.boat.receiveShadow = true;
        view.boat.rotation.order = "YZX";
        root.add(view.boat);
      }
      if (view.boat) {
        view.boat.visible = visible && unit.afloat;
        view.boat.position.set(x, ground + p.lift + 0.05, z);
        view.boat.rotation.set(p.sway, yaw, -p.tilt);
      }

      // Em dourado, as tropas do General selecionado.
      const led = !isSelected && unit.commander !== null && selected.has(unit.commander);
      view.ring.visible = visible && (isSelected || led);
      view.ring.material = led ? troopMaterial : selectMaterial;
      view.ring.position.set(x, ground + 0.08, z);
      view.ring.scale.setScalar(land && !unit.afloat ? 1 : 1.65);
      view.attrition.visible = visible && unit.attrition;
      view.attrition.position.set(x, ground + 0.07, z);

      const ore = unit.carrying === "ore";
      view.log.geometry = ore ? oreShape : logShape;
      view.log.material = ore ? oreMaterial : logMaterial;
      view.log.visible = visible && unit.carrying !== null;
      view.log.position.set(x + Math.cos(yaw) * 0.22, y + 0.56, z - Math.sin(yaw) * 0.22);
      view.log.rotation.y = yaw + Math.PI / 2;

      view.bar.visible = view.barBack.visible = visible && (isSelected || unit.hp < unit.maxHp);
      const barY = y + (land && !TALL.has(unit.kind) ? 1.45 : 1.95);
      view.barBack.position.set(x, barY, z);
      view.bar.position.set(x, barY + 0.03, z);
      view.bar.scale.set(Math.min(1, Math.max(0.05, unit.hp / Math.max(1, unit.maxHp))), 1.05, 1.05);
    }
  }

  function addEffect(shape: THREE.BufferGeometry, look: THREE.Material, duration: number, move: Effect["move"]) {
    const mesh = new THREE.Mesh(shape, look);
    root.add(mesh);
    effects.push({ mesh, age: 0, duration, move });
    return mesh;
  }

  function spawnParticles(): void {
    const { tick, units } = game.snap;
    if (tick < lastParticleTick + 9) return;
    lastParticleTick = tick;
    for (const unit of units) {
      if (unit.work === "None" || unit.work === "Working" || studyOf(unit) || !canSee(unit)) continue;
      const kind = unit.work === "Chopping" ? "wood" : unit.work === "Mining" || unit.work === "Building" ? "stone" : "wheat";
      for (let k = 0; k < 2; k++) {
        const angle = (((tick + unit.id * 31 + k * 97) % 360) * Math.PI) / 180;
        const velocity = new THREE.Vector3(Math.cos(angle) * 0.9, 1.8 + k * 0.4, Math.sin(angle) * 0.9);
        const mesh = addEffect(chipShape, chipMaterials[kind], 0.36, (m, t, dt) => {
          velocity.y -= 7.5 * dt;
          m.position.addScaledVector(velocity, dt);
          m.scale.setScalar(Math.max(0.05, 1 - t));
        });
        mesh.position.set(
          unit.x + unit.fx * 0.36, game.heightAt(unit.x, unit.y) + 0.45, unit.y + unit.fy * 0.36,
        );
      }
    }
  }

  function spawnShots(): void {
    const seen = lastEventTick;
    for (const event of game.snap.combat) {
      if (event.tick <= seen || !event.ranged) continue;
      lastEventTick = Math.max(lastEventTick, event.tick);
      if (!game.isVisible(...event.from) && !game.isVisible(...event.to)) continue;
      const point = ([x, z]: [number, number], y: number) => new THREE.Vector3(x, game.heightAt(x, z) + y, z);
      const [from, to] = [point(event.from, 0.85), point(event.to, 0.65)];
      const mesh = addEffect(
        shotShape, event.siege ? siegeMaterial : arrowMaterial, event.siege ? 0.45 : 0.28,
        (m, t) => {
          m.position.lerpVectors(from, to, t);
          m.position.y += 4.4 * t * (1 - t);
        },
      );
      mesh.position.copy(from);
      mesh.scale.setScalar(event.siege ? 2.2 : 1);
    }
  }

  let lastTick = -1;
  return {
    update(dt: number, time: number): void {
      if (lastTick !== game.snap.tick || worldId !== game.worldId) {
        lastTick = game.snap.tick;
        sync();
        spawnShots();
        spawnParticles();
      }
      place(time);
      for (let i = effects.length - 1; i >= 0; i--) {
        const effect = effects[i];
        effect.age += dt;
        if (effect.age >= effect.duration) {
          effect.mesh.removeFromParent();
          effects.splice(i, 1);
        } else effect.move(effect.mesh, effect.age / effect.duration, dt);
      }
    },
    dispose: () => disposeTree(root),
  };
}
