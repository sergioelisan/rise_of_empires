// Mouse e teclado: seleção, ordens contextuais, posicionamento de construções e atalhos.

import * as THREE from "three";
import { TERRAIN, type Game } from "./game";
import type { Building, Tile, Unit } from "./types";

export interface Keys {
  held: Set<string>;
  /** Posição do mouse na janela, ou `null` fora dela. */
  pointer: { x: number; y: number } | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function trackKeys(signal: AbortSignal): Keys {
  const keys: Keys = { held: new Set(), pointer: null };
  addEventListener("keydown", (e) => {
    if (!(e.target instanceof HTMLInputElement)) keys.held.add(e.code);
  }, { signal });
  addEventListener("keyup", (e) => keys.held.delete(e.code), { signal });
  addEventListener("blur", () => keys.held.clear(), { signal });
  addEventListener("pointermove", (e) => (keys.pointer = { x: e.clientX, y: e.clientY }), { signal });
  document.documentElement.addEventListener("pointerleave", () => (keys.pointer = null), { signal });
  return keys;
}

export function bindHotkeys(game: Game, signal: AbortSignal): void {
  addEventListener("keydown", (e) => {
    if (e.repeat || e.altKey || e.target instanceof HTMLInputElement) return;
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (digit && game.mode === "playing") {
      if (e.ctrlKey || e.metaKey) game.saveGroup(Number(digit[1]));
      else game.selectGroup(Number(digit[1]));
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey) return;
    const inMatch = game.mode === "playing" || game.mode === "paused";
    const click = () => game.playSound("click");
    switch (e.code) {
      case "F5":
        if (inMatch) void game.save();
        break;
      case "F9":
        if (game.mode !== "lobby") void game.load();
        break;
      case "F10":
        if (inMatch) {
          game.setMode(game.mode === "playing" ? "paused" : "playing");
          click();
        }
        break;
      case "Escape":
        onEscape(game);
        break;
      case "KeyM":
        game.toggleMute();
        break;
      default:
        if (game.mode !== "playing") return;
        if (e.code === "KeyF") game.showFog = !game.showFog;
        else if (e.code === "Delete") game.demolishSelected();
        else if (e.code === "KeyG") {
          const order = ["Box", "Line", "Wedge"] as const;
          game.setFormation(order[(order.indexOf(game.formation) + 1) % 3]);
        } else if (e.code === "KeyH") game.focusCity(true);
        else if (e.code === "KeyE") game.focusCity(false);
        else if (e.code === "KeyT" || e.code === "KeyW") {
          if (e.code === "KeyT") game.openLibrary();
          else game.drawer = game.drawer ? null : "wonders";
          click();
        } else return;
    }
    e.preventDefault();
  }, { signal });
}

function onEscape(game: Game): void {
  if (game.mode === "menu") return;
  if (game.mode === "lobby") game.cancelLobby();
  else if (game.mode === "campaign") game.setMode("menu");
  else if (game.mode === "paused") game.setMode("playing");
  else if (game.placing || game.commandMode !== "default") {
    game.placing = null;
    game.commandMode = "default";
    return;
  } else if (game.selectedUnits.length || game.selectedBuilding !== null) {
    game.selectedUnits = [];
    game.selectedBuilding = null;
    return;
  } else game.setMode("paused");
  game.playSound("click");
}

export function createInput(
  game: Game, scene: THREE.Scene, camera: THREE.Camera, canvas: HTMLCanvasElement, ui: HTMLElement,
  signal: AbortSignal, pickBuilding: (ray: THREE.Raycaster) => number | undefined,
) {
  const flat = (color: string, opacity: number) =>
    new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false });
  const valid = flat("#2ee057", 0.5);
  const invalid = flat("#eb332e", 0.52);
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 1), valid);
  ghost.visible = false;
  ghost.renderOrder = 4;
  scene.add(ghost);

  const markerShape = new THREE.RingGeometry(0.24, 0.36, 32).rotateX(-Math.PI / 2);
  const moveMarker = flat("#38f56b", 0.88);
  const attackMarker = flat("#f53d33", 0.88);
  const markers: { mesh: THREE.Mesh; age: number }[] = [];

  const box = document.createElement("div");
  box.className = "selection-box";
  box.hidden = true;
  ui.append(box);

  let cursor: THREE.Vector2 | null = null;
  let dragStart: THREE.Vector2 | null = null;
  let ghostKey = "";

  // --- Tela <-> mundo ---

  function toScreen(x: number, y: number, z: number): THREE.Vector2 {
    const p = new THREE.Vector3(x, y, z).project(camera);
    return new THREE.Vector2(((p.x + 1) / 2) * canvas.clientWidth, ((1 - p.y) / 2) * canvas.clientHeight);
  }

  /** Ponto do relevo sob o cursor: marcha pelo raio e refina por busca binária. */
  function groundAt(point: THREE.Vector2): THREE.Vector3 {
    const at = (depth: number) =>
      new THREE.Vector3(
        (point.x / canvas.clientWidth) * 2 - 1, 1 - (point.y / canvas.clientHeight) * 2, depth,
      ).unproject(camera);
    const origin = at(-1);
    const direction = at(1).sub(origin).normalize();
    const along = (t: number) => origin.clone().addScaledVector(direction, t);
    const above = (t: number) => {
      const p = along(t);
      return p.y - game.heightAt(p.x, p.z);
    };
    const zero = -origin.y / direction.y;
    let hit = zero;
    for (let t = zero - 25; t < zero + 25; t++) {
      if (above(t) < 0 || above(t + 1) > 0) continue;
      let [lo, hi] = [t, t + 1];
      for (let i = 0; i < 8; i++) {
        const middle = (lo + hi) / 2;
        if (above(middle) >= 0) lo = middle;
        else hi = middle;
      }
      hit = (lo + hi) / 2;
      break;
    }
    const p = along(hit);
    p.x = clamp(p.x, 0, game.map.width);
    p.z = clamp(p.z, 0, game.map.height);
    p.y = game.heightAt(p.x, p.z);
    return p;
  }

  function mark(x: number, z: number, attack = false): void {
    const mesh = new THREE.Mesh(markerShape, attack ? attackMarker : moveMarker);
    mesh.position.set(x, game.heightAt(x, z) + 0.1, z);
    mesh.renderOrder = 4;
    scene.add(mesh);
    markers.push({ mesh, age: 0 });
  }

  // --- Alvos ---

  function nearestUnit(ground: THREE.Vector3, point: THREE.Vector2, reach: number, accept: (u: Unit) => boolean) {
    let best: { unit: Unit; distance: number } | null = null;
    for (const unit of game.snap.units) {
      if (!accept(unit)) continue;
      let distance = Math.hypot(unit.x - ground.x, unit.y - ground.z);
      if (unit.domain === "Air") {
        const y = Math.max(game.heightAt(unit.x, unit.y), 0.02) + 3.6;
        const pixels = toScreen(unit.x, y, unit.y).distanceTo(point);
        if (pixels <= 30) distance = Math.min(distance, pixels / 30);
      }
      if (distance <= reach && (!best || distance < best.distance)) best = { unit, distance };
    }
    return best?.unit;
  }

  const pickRay = new THREE.Raycaster();
  /** Construção sob o cursor: pelo modelo desenhado ou, no pátio e em volta dele, pela base. */
  function buildingUnder(point: THREE.Vector2, ground: THREE.Vector3): Building | undefined {
    pickRay.setFromCamera(new THREE.Vector2(
      (point.x / canvas.clientWidth) * 2 - 1, 1 - (point.y / canvas.clientHeight) * 2,
    ), camera);
    const id = pickBuilding(pickRay);
    return (id === undefined ? undefined : game.building(id)) ?? game.buildingAt(game.tileAt(ground.x, ground.z));
  }

  /** Unidade própria cujo corpo está bem embaixo do cursor. */
  function unitUnder(point: THREE.Vector2): Unit | undefined {
    let best: { unit: Unit; distance: number } | undefined;
    for (const unit of game.snap.units) {
      if (unit.owner !== game.localPlayer) continue;
      const base = unit.domain === "Air" ? Math.max(game.heightAt(unit.x, unit.y), 0.02) + 3.4 : game.heightAt(unit.x, unit.y);
      const feet = toScreen(unit.x, base, unit.y);
      const body = toScreen(unit.x, base + 0.95, unit.y).sub(feet);
      const along = clamp(point.clone().sub(feet).dot(body) / body.lengthSq(), 0, 1);
      const distance = feet.addScaledVector(body, along).distanceTo(point) / body.length();
      if (distance <= 0.28 && (!best || distance < best.distance)) best = { unit, distance };
    }
    return best?.unit;
  }

  /**
   * O que um clique seleciona. Longe das construções basta clicar perto da unidade; sobre uma delas,
   * só no corpo, senão quem trabalha ali dentro impediria de selecioná-la.
   */
  function ownTarget(point: THREE.Vector2): { unit?: Unit; building?: Building } {
    const ground = groundAt(point);
    const under = buildingUnder(point, ground);
    const building = under?.owner === game.localPlayer ? under : undefined;
    const unit = unitUnder(point)
      ?? (building ? undefined : nearestUnit(ground, point, 1.2, (u) => u.owner === game.localPlayer));
    return unit ? { unit } : { building };
  }

  const visibleEnemy = (unit: Unit) => unit.owner !== game.localPlayer && game.isVisible(unit.x, unit.y);
  const needsWork = (b: Building) => !b.complete || b.hp < b.maxHp;

  /** Ataca o inimigo sob o cursor; devolve `false` se não houver nenhum. */
  function attackAt(ground: THREE.Vector3, point: THREE.Vector2, queued: boolean): boolean {
    const order = { owner: game.localPlayer, units: [...game.selectedUnits] };
    const unit = nearestUnit(ground, point, 1.3, visibleEnemy);
    if (unit) {
      game.order({ AttackUnit: { ...order, target: unit.id } }, queued);
      mark(unit.x, unit.y, true);
      return true;
    }
    const b = game.buildingAt(game.tileAt(ground.x, ground.z));
    if (!b || b.owner === game.localPlayer) return false;
    game.order({ AttackBuilding: { ...order, target: b.id } }, queued);
    mark(b.tile[0] + b.footprint / 2, b.tile[1] + b.footprint / 2, true);
    return true;
  }

  function runCommandMode(ground: THREE.Vector3, point: THREE.Vector2, shift: boolean): void {
    const queued = shift && game.canQueue();
    const attack = game.commandMode === "attack";
    if (game.commandMode === "repair") {
      const b = game.buildingAt(game.tileAt(ground.x, ground.z));
      if (b && b.owner === game.localPlayer && needsWork(b)) {
        game.order({ RepairBuilding: { owner: game.localPlayer, builders: [...game.selectedUnits], target: b.id } }, queued);
        mark(ground.x, ground.z);
      }
    } else if (!attack || !attackAt(ground, point, queued)) {
      game.moveSelected(ground.x, ground.z, queued);
      mark(ground.x, ground.z, attack);
    }
    if (!queued) game.commandMode = "default";
    game.playSound("order");
  }

  // --- Construção ---

  function placement(): { origin: Tile; footprint: number } | null {
    const def = game.data.buildings.find((b) => b.id === game.placing?.kind);
    if (!def || !game.hoveredTile) return null;
    const { footprint } = def;
    const half = Math.floor(footprint / 2);
    const [tx, ty] = game.hoveredTile;
    const origin: Tile = [
      clamp(tx - half, 0, game.map.width - footprint), clamp(ty - half, 0, game.map.height - footprint),
    ];
    return { origin, footprint };
  }

  /** Com `Shift`, a obra entra na fila dos construtores e o modo de construção continua. */
  function construct(keepPlacing: boolean): void {
    const spot = placement();
    if (!spot || !game.placing) return;
    const { kind, wonder } = game.placing;
    if (!game.canPlace(kind, spot.origin, wonder)) return;
    const citizens = game.snap.units.filter((u) => u.owner === game.localPlayer && u.class === "Citizen");
    let builders = citizens.filter((u) => game.selectedUnits.includes(u.id));
    if (!builders.length) {
      // Sem cidadão selecionado, chama o mais próximo.
      const [x, y] = spot.origin;
      const distance = (u: Unit) => Math.hypot(u.x - x - 0.5, u.y - y - 0.5);
      builders = citizens.sort((a, b) => distance(a) - distance(b)).slice(0, 1);
    }
    game.order({
      ConstructBuilding: {
        owner: game.localPlayer, builders: builders.map((u) => u.id), kind, tile: spot.origin, wonderId: wonder,
      },
    }, keepPlacing);
    game.playSound("build");
    if (!keepPlacing) game.placing = null;
  }

  function updateGhost(): void {
    const spot = game.mode === "playing" && game.placing ? placement() : null;
    ghost.visible = spot !== null;
    if (!spot) {
      ghostKey = "";
      return;
    }
    const { origin: [x, z], footprint } = spot;
    const key = `${x}:${z}:${game.placing!.kind}:${game.placing!.wonder}:${game.snap.tick}`;
    if (key === ghostKey) return;
    ghostKey = key;
    ghost.material = game.canPlace(game.placing!.kind, spot.origin, game.placing!.wonder) ? valid : invalid;
    const [cx, cz] = [x + footprint / 2, z + footprint / 2];
    ghost.position.set(cx, game.heightAt(cx, cz) + 0.22, cz);
    ghost.scale.set(footprint * 0.96, 1, footprint * 0.96);
  }

  // --- Seleção ---

  /** Centro do corpo da unidade na tela. */
  function bodyOnScreen(u: Unit): THREE.Vector2 {
    const lift = { Land: 0.45, Naval: 0.55, Air: 3.6 };
    const y = game.heightAt(u.x, u.y);
    return toScreen(u.x, (u.domain === "Land" ? y : Math.max(y, 0.02)) + lift[u.domain], u.y);
  }

  function selectUnits(units: Unit[], add: boolean): void {
    const ids = units.map((u) => u.id);
    game.selectedUnits = add ? [...new Set([...game.selectedUnits, ...ids])] : ids;
    if (game.selectedUnits.length) game.selectedBuilding = null;
  }

  function selectBox(a: THREE.Vector2, b: THREE.Vector2, add: boolean): void {
    const min = a.clone().min(b);
    const max = a.clone().max(b);
    const inside = (p: THREE.Vector2) => p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y;
    selectUnits(game.snap.units.filter((u) => u.owner === game.localPlayer &&
      (inside(bodyOnScreen(u)) || inside(toScreen(u.x, game.heightAt(u.x, u.y) + 0.25, u.y)))), add);
  }

  /** Clique duplo: todas as unidades próprias do mesmo tipo à vista, fora as cobertas pelos painéis. */
  function selectSimilar(point: THREE.Vector2, add: boolean): void {
    const { unit } = ownTarget(point);
    if (!unit) return;
    selectUnits(game.snap.units.filter((u) =>
      u.id === unit.id || (u.owner === game.localPlayer && u.kind === unit.kind && inView(u))), add);
  }

  /** À vista na tela, fora das partes cobertas pelos painéis. */
  function inView(u: Unit): boolean {
    const { x, y } = bodyOnScreen(u);
    return document.elementFromPoint(x, y) === canvas;
  }

  // --- Teclas "." e ",": unidades ociosas ---

  const isCitizen = (u: Unit) => u.class === "Citizen";
  const isMilitary = (u: Unit) => !isCitizen(u);
  /** Toque anterior em ",": quando foi e onde a câmera estava. */
  let militaryTap = { time: -Infinity, x: 0, z: 0 };

  /** Seleciona a próxima unidade parada, levando a câmera até ela se estiver fora da vista. */
  function selectIdle(accept: (u: Unit) => boolean, missing: string): void {
    const idle = game.snap.units.filter((u) => u.owner === game.localPlayer && u.idle && accept(u)).sort((a, b) => a.id - b.id);
    if (!idle.length) return game.showToast(missing);
    const current = game.selectedUnits.length === 1 ? game.selectedUnits[0] : -1;
    const unit = idle.find((u) => u.id > current) ?? idle[0];
    selectUnits([unit], false);
    if (inView(unit)) return;
    game.camera.x = unit.x;
    game.camera.z = unit.y;
  }

  function selectIdleCitizen(): void {
    game.placing = null;
    game.commandMode = "default";
    game.playSound("click");
    selectIdle(isCitizen, "Nenhum cidadão ocioso.");
  }

  addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target instanceof HTMLInputElement) return;
    if (game.mode !== "playing" || (e.code !== "Period" && e.code !== "Comma")) return;
    e.preventDefault();
    if (e.code === "Period") return selectIdleCitizen();
    game.placing = null;
    game.commandMode = "default";
    game.playSound("click");
    if (e.timeStamp - militaryTap.time < 350) {
      // O primeiro toque pode ter movido a câmera: vale o que estava à vista antes dele.
      game.camera.x = militaryTap.x;
      game.camera.z = militaryTap.z;
      militaryTap.time = -Infinity;
      pickArmy = true;
      return;
    }
    militaryTap = { time: e.timeStamp, x: game.camera.x, z: game.camera.z };
    selectIdle(isMilitary, "Nenhuma unidade militar ociosa.");
  }, { signal });

  /** Espera a câmera do quadro seguinte para saber quem está à vista. */
  let pickArmy = false;
  function selectVisibleArmy(): void {
    pickArmy = false;
    const army = game.snap.units.filter((u) => u.owner === game.localPlayer && isMilitary(u) && inView(u));
    if (army.length) selectUnits(army, false);
    else game.showToast("Nenhuma unidade militar à vista.");
  }

  function selectAt(point: THREE.Vector2, add: boolean): void {
    const { unit, building: b } = ownTarget(point);
    if (unit) {
      game.selectedBuilding = null;
      const others = game.selectedUnits.filter((id) => id !== unit.id);
      if (!add) game.selectedUnits = [unit.id];
      else game.selectedUnits = others.length < game.selectedUnits.length ? others : [...others, unit.id];
      return;
    }
    if (b) {
      game.selectedUnits = [];
      game.selectedBuilding = b.id;
    } else if (!add) {
      game.selectedUnits = [];
      game.selectedBuilding = null;
    }
  }

  // --- Botão direito: ordem conforme o que está sob o cursor ---

  function contextOrder(point: THREE.Vector2, shift: boolean): void {
    if (game.placing || game.commandMode !== "default") {
      game.placing = null;
      game.commandMode = "default";
      return;
    }
    if (!game.selectedUnits.length) {
      if (!game.trainingBuilding) return;
      const { x, z } = groundAt(point);
      game.setRally(x, z);
      game.playSound("order");
      mark(x, z);
      return;
    }
    const ground = groundAt(point);
    const queued = shift && game.canQueue();
    game.playSound("order");
    if (attackAt(ground, point, queued)) return;

    const tile = game.tileAt(ground.x, ground.z);
    const hasCitizen = game.selectedUnits.some((id) => game.unit(id)?.class === "Citizen");
    if (hasCitizen) {
      const b = game.buildingAt(tile);
      const produces = game.data.buildings.find((d) => d.id === b?.kind)?.producesResource;
      const terrain = game.map.tiles[tile[1] * game.map.width + tile[0]];
      const gatherable = b
        ? needsWork(b) || Boolean(produces)
        : terrain === TERRAIN.forest || terrain === TERRAIN.hill || terrain === TERRAIN.mountain;
      if (gatherable) {
        game.order({ GatherAt: { owner: game.localPlayer, units: [...game.selectedUnits], tile } }, queued);
        mark(ground.x, ground.z);
        return;
      }
    }
    game.moveSelected(ground.x, ground.z, queued);
    mark(ground.x, ground.z);
  }

  // --- Eventos ---

  const position = (e: MouseEvent) => new THREE.Vector2(e.offsetX, e.offsetY);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
  canvas.addEventListener("pointerleave", () => (cursor = null), { signal });
  canvas.addEventListener("pointermove", (e) => (cursor = position(e)), { signal });
  canvas.addEventListener("pointerdown", (e) => {
    if (game.mode !== "playing") return;
    const point = (cursor = position(e));
    game.hoveredTile = tileUnder(point);
    if (e.button === 2) contextOrder(point, e.shiftKey);
    if (e.button !== 0) return;
    if (game.commandMode !== "default" && game.selectedUnits.length) runCommandMode(groundAt(point), point, e.shiftKey);
    else if (game.placing) construct(e.shiftKey);
    else {
      dragStart = point;
      canvas.setPointerCapture(e.pointerId);
    }
  }, { signal });
  canvas.addEventListener("pointerup", (e) => {
    if (e.button !== 0 || !dragStart) return;
    const [start, end] = [dragStart, position(e)];
    dragStart = null;
    if (game.mode !== "playing") return;
    if (start.distanceTo(end) > 8) selectBox(start, end, e.shiftKey);
    else selectAt(end, e.shiftKey);
  }, { signal });
  canvas.addEventListener("dblclick", (e) => {
    if (game.mode === "playing" && !game.placing && game.commandMode === "default") selectSimilar(position(e), e.shiftKey);
  }, { signal });
  canvas.addEventListener("pointercancel", () => (dragStart = null), { signal });

  function tileUnder(point: THREE.Vector2): Tile {
    const ground = groundAt(point);
    return game.tileAt(ground.x, ground.z);
  }

  return {
    selectIdleCitizen,
    update(dt: number): void {
      if (game.mode !== "playing") dragStart = null;
      if (pickArmy) selectVisibleArmy();
      game.hoveredTile = cursor ? tileUnder(cursor) : null;
      updateGhost();
      box.hidden = !(dragStart && cursor && dragStart.distanceTo(cursor) > 6);
      if (!box.hidden) {
        const [a, b] = [dragStart!, cursor!];
        box.style.cssText =
          `left:${Math.min(a.x, b.x)}px;top:${Math.min(a.y, b.y)}px;` +
          `width:${Math.abs(a.x - b.x)}px;height:${Math.abs(a.y - b.y)}px`;
      }
      for (let i = markers.length - 1; i >= 0; i--) {
        const marker = markers[i];
        marker.age += dt;
        marker.mesh.scale.setScalar(0.55 + Math.min(1, marker.age / 0.45) * 1.4);
        if (marker.age < 0.45) continue;
        marker.mesh.removeFromParent();
        markers.splice(i, 1);
      }
    },
  };
}
