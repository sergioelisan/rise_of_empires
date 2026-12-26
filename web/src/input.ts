// Mouse e teclado: seleção, ordens contextuais, posicionamento de construções e atalhos.

import * as THREE from "three";
import { isMilitary, TERRAIN, type Game } from "./game";
import { h, setText } from "./dom";
import { bindGestures, hint, touchScreen, type Point } from "./touch";
import type { Building, Tile, Unit } from "./types";

/** Quem escreve num campo, ou busca pela letra numa lista, não aciona os atalhos. Nos controles de volume não se escreve. */
const isTyping = (e: KeyboardEvent) =>
  (e.target instanceof HTMLInputElement && e.target.type !== "range") || (e.target instanceof HTMLSelectElement && e.key.length === 1);

export interface Keys {
  held: Set<string>;
  /** Posição do mouse na janela, ou `null` fora dela. */
  pointer: { x: number; y: number } | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function trackKeys(signal: AbortSignal): Keys {
  const keys: Keys = { held: new Set(), pointer: null };
  addEventListener("keydown", (e) => {
    if (!isTyping(e)) keys.held.add(e.code);
  }, { signal });
  addEventListener("keyup", (e) => keys.held.delete(e.code), { signal });
  addEventListener("blur", () => keys.held.clear(), { signal });
  // O dedo não fica na tela: na borda, moveria a câmera para sempre.
  addEventListener("pointermove", (e) => {
    keys.pointer = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY };
  }, { signal });
  document.documentElement.addEventListener("pointerleave", () => (keys.pointer = null), { signal });
  return keys;
}

export function bindHotkeys(game: Game, signal: AbortSignal): void {
  addEventListener("keydown", (e) => {
    // Na partida, segurar TAB também não pode passar o foco pelos botões.
    if (e.code === "Tab" && game.mode === "playing") e.preventDefault();
    if (e.repeat || e.altKey || isTyping(e)) return;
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
        // No Android, o botão Voltar vira Esc, e só sai do jogo se ninguém aproveitar a tecla.
        if (onEscape(game)) e.preventDefault();
        break;
      case "KeyM":
        game.toggleMute();
        break;
      case "KeyN":
        game.toggleMusic();
        break;
      default:
        if (game.mode !== "playing") return;
        if (e.code === "KeyF") game.showFog = !game.showFog;
        else if (e.code === "KeyQ") game.toggleGrid();
        else if (e.code === "Delete") game.deleteSelected();
        else if (e.code === "KeyX") game.toggleExplore();
        else if (e.code === "KeyV") game.setStance();
        else if (e.code === "KeyC") game.selectCommand();
        else if (e.code === "KeyG") {
          const order = ["Box", "Line", "Wedge"] as const;
          game.setFormation(order[(order.indexOf(game.formation) + 1) % 3]);
        } else if (e.code === "KeyH") game.focusCity(true);
        else if (e.code === "KeyE") game.focusCity(false);
        else if (e.code === "Tab") {
          game.selectResearch();
          click();
        } else if (e.code === "KeyT" || e.code === "KeyW") {
          if (e.code === "KeyT") game.openLibrary();
          else game.drawer = game.drawer ? null : "wonders";
          click();
        } else return;
    }
    e.preventDefault();
  }, { signal });
}

/** Volta um passo; `false` se não havia para onde. */
function onEscape(game: Game): boolean {
  if (game.mode === "menu") {
    if (game.menuPage === "main") return false;
    game.openPage("main");
  } else if (game.mode === "lobby") game.cancelLobby();
  else if (game.mode === "campaign") game.setMode("menu");
  else if (game.mode === "paused" && game.menuPage === "options") game.openPage("main");
  else if (game.mode === "paused") game.setMode("playing");
  else if (game.placing || game.commandMode !== "default") {
    game.placing = null;
    game.commandMode = "default";
    return true;
  } else if (game.selectedUnits.length || game.selectedBuilding !== null || game.site) {
    game.selectedUnits = [];
    game.selectedBuilding = game.selectedSite = null;
    return true;
  } else game.setMode("paused");
  game.playSound("click");
  return true;
}

export function createInput(
  game: Game, scene: THREE.Scene, camera: THREE.Camera, canvas: HTMLCanvasElement, ui: HTMLElement,
  signal: AbortSignal, pickBuilding: (ray: THREE.Raycaster) => number | undefined,
  view: { drag(dx: number, dy: number): void; pinch(scale: number, center: Point): void },
) {
  const flat = (color: string, opacity: number) =>
    new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false });
  const valid = flat("#2ee057", 0.5);
  const invalid = flat("#eb332e", 0.52);
  const repeated = flat("#ffd91a", 0.82);
  repeated.toneMapped = false; // senão o amarelo vira ocre e some na grama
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

  /** Aviso preso ao lugar em que se tentou erguer uma construção que a cidade já tem. */
  const spotTitle = h("strong");
  const spotBody = h("p");
  const spotTip = h("div.spot-tip.paper", { role: "status", hidden: true }, spotTitle, spotBody);
  ui.append(spotTip);
  let warning: { x: number; z: number; footprint: number; until: number } | null = null;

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
    // Passos curtos para não atravessar um pico de montanha.
    const step = 0.4;
    for (let t = zero - 25; t < zero + 25; t += step) {
      if (above(t) < 0 || above(t + step) > 0) continue;
      let [lo, hi] = [t, t + step];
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

  function runCommandMode(ground: THREE.Vector3, point: THREE.Vector2, queued: boolean): void {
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
    const found = game.placementAt(kind, spot.origin, wonder);
    warning = null;
    if (found.state === "repeated") warnRepeated(spot, game.repeatedText(kind, spot.origin, found));
    if (found.state !== "free") return;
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

  function warnRepeated({ origin: [x, z], footprint }: { origin: Tile; footprint: number }, [title, body]: [string, string]): void {
    setText(spotTitle, title);
    setText(spotBody, hint(body));
    warning = { x: x + footprint / 2, z: z + footprint / 2, footprint, until: performance.now() + 4500 };
  }

  /** O aviso acompanha o lugar enquanto a câmera se move, sem sair da tela. */
  function updateWarning(): void {
    if (warning && (performance.now() > warning.until || !game.placing || game.mode !== "playing")) warning = null;
    spotTip.hidden = !warning;
    if (!warning) return;
    const { x, z, footprint } = warning;
    const at = toScreen(x, game.heightAt(x, z), z);
    const reach = toScreen(x + footprint / 2, game.heightAt(x, z), z - footprint / 2).distanceTo(at);
    const [width, height] = [spotTip.offsetWidth, spotTip.offsetHeight];
    const left = clamp(at.x - width / 2, 8, Math.max(8, canvas.clientWidth - width - 8));
    const above = at.y - reach - height - 8;
    const top = above >= 60 ? above : at.y + reach + 8;
    spotTip.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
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
    ghost.material = { free: valid, repeated, blocked: invalid }[game.placementAt(game.placing!.kind, spot.origin, game.placing!.wonder).state];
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
    const caught = game.snap.units.filter((u) => u.owner === game.localPlayer &&
      (inside(bodyOnScreen(u)) || inside(toScreen(u.x, game.heightAt(u.x, u.y) + 0.25, u.y))));
    // Uma carruagem de comércio que passava por ali não entra no grupo: uma ordem a tiraria da rota.
    const others = caught.filter((u) => u.class !== "Trade");
    selectUnits(others.length ? others : caught, add);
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
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || isTyping(e)) return;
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
      game.playBuilding(b);
    } else if (!add) {
      const ground = groundAt(point);
      game.selectedUnits = [];
      game.selectedBuilding = null;
      game.selectedSite = game.siteAt(game.tileAt(ground.x, ground.z))?.id ?? null;
    }
  }

  const hasCitizen = () => game.selectedUnits.some((id) => game.unit(id)?.class === "Citizen");
  /** Se um cidadão tem o que fazer na construção: obra, reforma ou coleta. */
  const employs = (b: Building) =>
    needsWork(b) || (!b.disabled && Boolean(game.data.buildings.find((d) => d.id === b.kind)?.producesResource));

  // --- Botão direito: ordem conforme o que está sob o cursor ---

  function contextOrder(point: THREE.Vector2, queued: boolean): void {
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
    const tile = game.tileAt(ground.x, ground.z);
    if (game.trading) {
      const b = buildingUnder(point, ground);
      if (b && game.isOwnMarket(b)) {
        game.resumeTrade(b.id);
        mark(b.tile[0] + b.footprint / 2, b.tile[1] + b.footprint / 2);
        return;
      }
    }
    game.playSound("order");
    const civil = game.trading || game.merchants;
    // Um inimigo bem embaixo do cursor vem antes da cidade em que ele está.
    const foe = civil ? undefined : nearestUnit(ground, point, 0.7, visibleEnemy);
    const site = foe ? undefined : game.siteAt(tile);
    if (site && game.settle(site, queued)) {
      mark(site.tile[0] + 0.5, site.tile[1] + 0.5, site.guarded && site.holder !== game.localPlayer);
      return;
    }
    if (!civil && attackAt(ground, point, queued)) return;

    if (hasCitizen()) {
      const b = game.buildingAt(tile);
      const terrain = game.map.tiles[tile[1] * game.map.width + tile[0]];
      const gatherable = b
        ? employs(b)
        : terrain === TERRAIN.forest || terrain === TERRAIN.mountain;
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
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") cursor = position(e);
  }, { signal });
  let touched = false;
  canvas.addEventListener("pointerdown", (e) => {
    touched = e.pointerType === "touch";
    if (touched || game.mode !== "playing") return;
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
    if (!touched && game.mode === "playing" && !game.placing && game.commandMode === "default") selectSimilar(position(e), e.shiftKey);
  }, { signal });
  canvas.addEventListener("pointercancel", () => (dragStart = null), { signal });

  // --- Toque ---

  /** Onde fica a marca da construção que se está posicionando: o dedo não tem cursor que a leve. */
  let spot: THREE.Vector2 | null = null;
  let spotTile: Tile | null = null;
  /** Se o próximo arrasto desenha a caixa de seleção em vez de mover o mapa. */
  let boxing = false;
  const vector = ({ x, y }: Point) => new THREE.Vector2(x, y);
  const holdRing = document.createElement("div");
  holdRing.className = "hold-ring";
  holdRing.hidden = true;
  ui.append(holdRing);

  /** A unidade própria mais perto do dedo, que é bem mais largo que o cursor. */
  function unitNear(point: THREE.Vector2, reach: number): Unit | undefined {
    let best: { unit: Unit; distance: number } | undefined;
    for (const unit of game.snap.units) {
      if (unit.owner !== game.localPlayer) continue;
      const distance = bodyOnScreen(unit).distanceTo(point);
      if (distance <= reach && (!best || distance < best.distance)) best = { unit, distance };
    }
    return best?.unit;
  }

  /** Um toque só faz as vezes dos dois botões do mouse: escolhe o que é do jogador e, no resto, dá a ordem. */
  function tap(point: THREE.Vector2): void {
    const queued = game.queueing;
    const ground = groundAt(point);
    if (game.commandMode !== "default" && game.selectedUnits.length) return runCommandMode(ground, point, queued);
    if (game.placing) {
      spotTile = game.tileAt(ground.x, ground.z);
      // Num computador com tela de toque não há os botões de confirmar.
      if (!touchScreen) {
        game.hoveredTile = spotTile;
        construct(false);
      }
      return;
    }
    if (!game.selectedUnits.length) {
      const unit = unitNear(point, 22);
      return unit ? selectUnits([unit], false) : selectAt(point, false);
    }
    // No meio de uma luta, o toque é no inimigo.
    if (!game.trading && !game.merchants && nearestUnit(ground, point, 1.3, visibleEnemy)) return contextOrder(point, queued);
    const near = unitNear(point, 22);
    if (near) {
      if (!game.selectedUnits.includes(near.id)) return selectUnits([near], queued);
      // Bem em cima de alguém do grupo, fica só ele; ao lado, é uma ordem.
      if (unitNear(point, 12)) return selectUnits([near], false);
    }
    const b = buildingUnder(point, ground);
    if (b?.owner === game.localPlayer && !(hasCitizen() && employs(b)) && !(game.trading && game.isOwnMarket(b))) return selectAt(point, false);
    contextOrder(point, queued);
  }

  function similar(point: THREE.Vector2): void {
    const unit = unitNear(point, 26);
    if (unit) selectUnits(game.snap.units.filter((u) => u.owner === game.localPlayer && u.kind === unit.kind && inView(u)), false);
  }

  const playing = () => game.mode === "playing";
  bindGestures(canvas, signal, {
    tap: (at) => playing() && tap(vector(at)),
    doubleTap(at) {
      if (!playing()) return;
      if (game.placing || game.commandMode !== "default" || !unitNear(vector(at), 26)) tap(vector(at));
      else similar(vector(at));
    },
    hold(at) {
      if (playing() && !game.placing && game.commandMode === "default") contextOrder(vector(at), game.queueing);
    },
    holding(at) {
      holdRing.hidden = !at || !playing() || game.placing !== null;
      if (at) holdRing.style.transform = `translate(${at.x}px, ${at.y}px)`;
    },
    pan: (dx, dy) => playing() && view.drag(dx, dy),
    pinch: (scale, center) => playing() && view.pinch(scale, center),
    grabs(at) {
      if (game.placing) {
        const area = placement();
        if (!area) return null;
        const [x, z] = area.origin.map((v) => v + area.footprint / 2);
        spot = toScreen(x, game.heightAt(x, z), z);
        const radius = toScreen(x + area.footprint / 2, game.heightAt(x, z), z - area.footprint / 2).distanceTo(spot);
        return spot.distanceTo(vector(at)) <= Math.max(44, radius) ? "ghost" : null;
      }
      return boxing ? "box" : null;
    },
    ghost(dx, dy) {
      if (!spot) return;
      spot.add(new THREE.Vector2(dx, dy));
      spotTile = tileUnder(spot);
    },
    box(from, to, done) {
      if (!playing() || game.placing) return (dragStart = cursor = null), undefined;
      [dragStart, cursor] = [vector(from), vector(to)];
      if (!done) return;
      selectBox(dragStart, cursor, game.queueing);
      dragStart = cursor = null;
      boxing = false;
    },
    cancelBox: () => void (dragStart = cursor = null),
  });

  function tileUnder(point: THREE.Vector2): Tile {
    const ground = groundAt(point);
    return game.tileAt(ground.x, ground.z);
  }

  return {
    selectIdleCitizen,
    /** Todas as unidades militares à vista, como dois toques em ",". */
    selectArmy(): void {
      game.placing = null;
      game.commandMode = "default";
      pickArmy = true;
    },
    get boxing(): boolean {
      return boxing;
    },
    toggleBoxing(): void {
      boxing = !boxing;
    },
    /** Ergue a construção onde a marca está. */
    confirmPlacing(): void {
      const area = placement();
      if (!area || !game.placing) return;
      if (game.placementAt(game.placing.kind, area.origin, game.placing.wonder).state !== "blocked") construct(game.queueing);
      else game.showToast("Aí não dá: leve a marca até um lugar em que ela fique verde.");
    },
    update(dt: number): void {
      if (game.mode !== "playing") dragStart = null;
      if (pickArmy) selectVisibleArmy();
      if (!game.placing) spot = spotTile = null;
      else if (touchScreen) spotTile ??= tileUnder(new THREE.Vector2(canvas.clientWidth / 2, canvas.clientHeight * 0.4));
      game.hoveredTile = cursor ? tileUnder(cursor) : spotTile;
      updateGhost();
      updateWarning();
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
