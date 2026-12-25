import { h } from "./dom";
import { FOG, NO_OWNER, type Game } from "./game";
import type { ByteRgb } from "./types";

const SCALE = 2;
const REFRESH_SECONDS = 0.1;
/** Na ordem de `TERRAIN`. */
const TERRAIN_COLORS: ByteRgb[] = [
  [74, 104, 118], [212, 190, 142], [150, 152, 96], [84, 104, 62], [168, 146, 92], [122, 106, 88],
];

export function createMinimap(game: Game) {
  const canvas = h("canvas.minimap");
  const context = canvas.getContext("2d")!;
  let elapsed = REFRESH_SECONDS;
  let image = new ImageData(1, 1);

  const target = (e: PointerEvent): [number, number] => [
    Math.min(1, Math.max(0, e.offsetX / canvas.clientWidth)) * game.map.width,
    Math.min(1, Math.max(0, e.offsetY / canvas.clientHeight)) * game.map.height,
  ];
  function onPointer(e: PointerEvent): void {
    if (game.mode !== "playing") return;
    if (e.buttons & 1) [game.camera.x, game.camera.z] = target(e);
    else if (e.type === "pointerdown" && e.button === 2 && (game.selectedUnits.length || game.trainingBuilding)) {
      if (game.selectedUnits.length) game.moveSelected(...target(e));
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

  function draw(): void {
    const { width: w, height: h, tiles } = game.map;
    const [W, H] = [w * SCALE, h * SCALE];
    if (image.width !== W || image.height !== H) {
      canvas.width = W;
      canvas.height = H;
      image = new ImageData(W, H);
    }
    const colors = new Map(
      game.snap.players.map((p) => [p.id, game.playerNation(p.id)?.primaryColorRgb ?? [220, 64, 64]]),
    );
    const colorOf = (owner: number) => (colors.get(owner) ?? [220, 64, 64]) as ByteRgb;
    const set = (x: number, y: number, [r, g, b]: ByteRgb) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (y * W + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    };

    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const i = ty * w + tx;
        const owner = game.owners[i];
        const fog = game.fogAt([tx, ty]);
        let color = TERRAIN_COLORS[tiles[i]];
        if (fog === FOG.unexplored) color = [58, 44, 32];
        else if (owner !== NO_OWNER) {
          const nation = colorOf(owner);
          const border =
            (tx > 0 && game.owners[i - 1] !== owner) || (tx + 1 < w && game.owners[i + 1] !== owner) ||
            (ty > 0 && game.owners[i - w] !== owner) || (ty + 1 < h && game.owners[i + w] !== owner);
          color = border ? nation : (color.map((c, k) => (c * 4 + nation[k]) / 5) as ByteRgb);
        }
        if (fog === FOG.explored) color = color.map((c) => c / 2) as ByteRgb;
        for (let s = 0; s < SCALE * SCALE; s++) set(tx * SCALE + (s % SCALE), ty * SCALE + Math.floor(s / SCALE), color);
      }
    }

    for (const b of game.snap.buildings) {
      const half = Math.floor(b.footprint / 2);
      const [bx, by] = [b.tile[0] + half, b.tile[1] + half];
      if (b.owner !== game.localPlayer && game.fogAt([bx, by]) === FOG.unexplored) continue;
      const major = b.wonder !== null || b.city !== null;
      const color: ByteRgb = b.wonder !== null
        ? [248, 214, 68]
        : (colorOf(b.owner).map((c) => (b.city !== null ? c + 45 : c)) as ByteRgb);
      const r = major ? 3 : 1;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) set(bx * SCALE + 1 + dx, by * SCALE + 1 + dy, color);
      }
    }

    for (const u of game.snap.units) {
      const mine = u.owner === game.localPlayer;
      if (!mine && !game.isVisible(u.x, u.y)) continue;
      const [x, y] = [Math.min(W - 1, Math.round(u.x * SCALE)), Math.min(H - 1, Math.round(u.y * SCALE))];
      for (let i = 0; i < 4; i++) set(x + (i % 2), y + (i >> 1), i % 2 ? colorOf(u.owner) : mine ? [255, 255, 255] : [255, 90, 90]);
    }
    context.putImageData(image, 0, 0);

    const { x, z, viewHeight } = game.camera;
    const [halfW, halfH] = [viewHeight * 0.72 * SCALE, viewHeight * 0.56 * SCALE];
    const left = Math.max(0, Math.floor(x * SCALE - halfW)) + 0.5;
    const top = Math.max(0, Math.floor(z * SCALE - halfH)) + 0.5;
    const right = Math.min(W - 1, Math.floor(x * SCALE + halfW)) + 0.5;
    const bottom = Math.min(H - 1, Math.floor(z * SCALE + halfH)) + 0.5;
    context.strokeStyle = "#fff6dc";
    context.lineWidth = 2;
    context.strokeRect(left, top, right - left, bottom - top);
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
