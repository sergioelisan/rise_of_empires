import { CHUNK } from "./chunks";
import { h } from "./dom";
import { FOG, NO_OWNER, type Game } from "./game";
import type { ByteRgb } from "./types";

/** Largura do desenho em pixels; a altura é a metade, como nos tiles 2:1 da câmera. */
const WIDTH = 640;
const REFRESH_SECONDS = 0.1;
/** Na ordem de `TERRAIN`. */
const TERRAIN_COLORS: ByteRgb[] = [
  [74, 104, 118], [212, 190, 142], [150, 152, 96], [84, 104, 62], [168, 146, 92], [112, 114, 118],
];
const UNEXPLORED: ByteRgb = [58, 44, 32];

/** Losango na projeção da câmera: o canto (0, 0) do mapa em cima e o (largura, 0) à direita. */
export function createMinimap(game: Game) {
  const canvas = h("canvas.minimap", { width: WIDTH, height: WIDTH / 2 });
  const context = canvas.getContext("2d")!;
  /** Terreno e territórios, um pixel por tile, antes da projeção. */
  const ground = h("canvas");
  const groundContext = ground.getContext("2d")!;
  let elapsed = REFRESH_SECONDS;
  let image = new ImageData(1, 1);
  /** Versão com que cada pedaço do mapa foi pintado, na partida e na névoa de `paintedWorld`. */
  const painted = new Map<number, number>();
  let paintedWorld = "";

  /** Pixels do desenho por unidade de `x - z`, que cresce para a direita. */
  const scale = () => WIDTH / (game.map.width + game.map.height);
  const project = (x: number, z: number): [number, number] => [
    (x - z + game.map.height) * scale(), ((x + z) / 2) * scale(),
  ];
  const target = (e: PointerEvent): [number, number] => {
    const { width, height } = game.map;
    const across = (e.offsetX / canvas.clientWidth) * (width + height) - height;
    const down = (e.offsetY / canvas.clientHeight) * (width + height);
    return [
      Math.min(width, Math.max(0, (down + across) / 2)),
      Math.min(height, Math.max(0, (down - across) / 2)),
    ];
  };
  function onPointer(e: PointerEvent): void {
    if (game.mode !== "playing") return;
    // No celular não há botão direito: com Mover ligado, o toque no minimapa é o destino.
    if (e.pointerType === "touch" && game.commandMode === "move" && game.selectedUnits.length) {
      if (e.type !== "pointerdown") return;
      game.moveSelected(...target(e), game.queueing);
      if (!game.queueing) game.commandMode = "default";
      return game.playSound("order");
    }
    if (e.buttons & 1) [game.camera.x, game.camera.z] = target(e);
    else if (e.type === "pointerdown" && e.button === 2 && (game.selectedUnits.length || game.trainingBuilding)) {
      if (game.selectedUnits.length) game.moveSelected(...target(e), e.shiftKey);
      else game.setRally(...target(e));
      game.playSound("order");
    }
  }
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    onPointer(e);
  });
  canvas.addEventListener("pointermove", onPointer);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  /** Cor de um tile no minimapa, com a névoa e as fronteiras. */
  function paintTile(tx: number, ty: number, colorOf: (owner: number) => ByteRgb): void {
    const { width: w, height: h, tiles } = game.map;
    const i = ty * w + tx;
    const owner = game.owners[i];
    const fog = game.fogAt([tx, ty]);
    let color = TERRAIN_COLORS[tiles[i]];
    if (fog === FOG.unexplored) color = UNEXPLORED;
    else if (owner !== NO_OWNER) {
      const nation = colorOf(owner);
      const border =
        (tx > 0 && game.owners[i - 1] !== owner) || (tx + 1 < w && game.owners[i + 1] !== owner) ||
        (ty > 0 && game.owners[i - w] !== owner) || (ty + 1 < h && game.owners[i + w] !== owner);
      color = border ? nation : (color.map((c, k) => (c * 4 + nation[k]) / 5) as ByteRgb);
    }
    const light = fog === FOG.explored ? 0.5 : 1;
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] = color[k] * light;
    image.data[i * 4 + 3] = 255;
  }

  /** Repinta só os pedaços do mapa em que a névoa ou as fronteiras mudaram. */
  function paintGround(colorOf: (owner: number) => ByteRgb): void {
    const { width: w, height: h } = game.map;
    const world = `${game.worldId}:${game.showFog}`;
    if (paintedWorld !== world) {
      paintedWorld = world;
      painted.clear();
      if (image.width !== w || image.height !== h) {
        ground.width = w;
        ground.height = h;
        image = new ImageData(w, h);
      }
    }
    for (let y0 = 0; y0 < h; y0 += CHUNK) {
      for (let x0 = 0; x0 < w; x0 += CHUNK) {
        const version = game.chunkVersion(x0, y0);
        if (painted.get(y0 * w + x0) === version) continue;
        painted.set(y0 * w + x0, version);
        for (let ty = y0; ty < Math.min(h, y0 + CHUNK); ty++) {
          for (let tx = x0; tx < Math.min(w, x0 + CHUNK); tx++) paintTile(tx, ty, colorOf);
        }
        groundContext.putImageData(image, 0, 0, x0, y0, CHUNK, CHUNK);
      }
    }
  }

  function draw(): void {
    const { height: h } = game.map;
    const colors = new Map(
      game.snap.players.map((p) => [p.id, game.playerNation(p.id)?.primaryColorRgb ?? [220, 64, 64]]),
    );
    const colorOf = (owner: number) => (colors.get(owner) ?? [220, 64, 64]) as ByteRgb;
    /** Marcador quadrado, de pé, centrado no ponto do mapa. */
    const mark = (x: number, z: number, size: number, [r, g, b]: ByteRgb) => {
      const [px, py] = project(x, z);
      context.fillStyle = `rgb(${r} ${g} ${b})`;
      context.fillRect(Math.round(px - size / 2), Math.round(py - size / 2), size, size);
    };

    paintGround(colorOf);
    const k = scale();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(k, k / 2, -k, k / 2, h * k, 0);
    context.drawImage(ground, 0, 0);
    context.resetTransform();

    for (const b of game.snap.buildings) {
      const half = Math.floor(b.footprint / 2);
      const [bx, by] = [b.tile[0] + half, b.tile[1] + half];
      if (b.owner !== game.localPlayer && game.fogAt([bx, by]) === FOG.unexplored) continue;
      const major = b.wonder !== null || b.city !== null;
      const color: ByteRgb = b.wonder !== null
        ? [248, 214, 68]
        : (colorOf(b.owner).map((c) => (b.city !== null ? c + 45 : c)) as ByteRgb);
      mark(bx + 0.5, by + 0.5, major ? 13 : 6, color);
    }

    for (const u of game.snap.units) {
      const mine = u.owner === game.localPlayer;
      if (!mine && !game.isVisible(u.x, u.y)) continue;
      mark(u.x, u.y, 5, colorOf(u.owner));
      mark(u.x, u.y, 3, mine ? [255, 255, 255] : [255, 90, 90]);
    }

    // O retângulo da tela continua retângulo: aqui e na câmera, um tile tem √2 de largura por √2/2 de altura.
    const { x, z, viewHeight } = game.camera;
    const [cx, cy] = project(x, z);
    const viewH = viewHeight * Math.SQRT2 * k;
    const viewW = (viewH * innerWidth) / Math.max(1, innerHeight);
    context.strokeStyle = "#fff6dc";
    context.lineWidth = 3;
    context.strokeRect(cx - viewW / 2, cy - viewH / 2, viewW, viewH);
  }

  return {
    canvas,
    update(dt: number): void {
      const visible = game.mode === "playing" || game.mode === "paused";
      elapsed += dt;
      if (!visible || elapsed < REFRESH_SECONDS) return;
      elapsed = 0;
      draw();
    },
  };
}
