import * as THREE from "three";
import type { Game } from "./game";
import type { Keys } from "./input";

const YAW = Math.PI / 4;
/** 30° acima do horizonte: sen(30°) = 0,5 dá tiles exatamente 2:1. */
const ELEVATION = Math.PI / 6;
const DISTANCE = 200;
const [MIN_VIEW, MAX_VIEW] = [8, 60];
const EDGE = 6;

/** Câmera ortográfica de ângulo fixo; foco e zoom ficam em `game.camera`. */
export function createCamera(game: Game, canvas: HTMLCanvasElement, keys: Keys) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, DISTANCE * 4);
  const offset = new THREE.Vector3(
    Math.sin(YAW) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(YAW) * Math.cos(ELEVATION),
  ).multiplyScalar(DISTANCE);

  function pan(dt: number): void {
    const held = (...codes: string[]) => codes.some((code) => keys.held.has(code));
    let x = Number(held("KeyD", "ArrowRight")) - Number(held("KeyA", "ArrowLeft"));
    let y = Number(held("KeyW", "ArrowUp")) - Number(held("KeyS", "ArrowDown"));
    const { pointer } = keys;
    if (pointer && document.hasFocus()) {
      if (pointer.x <= EDGE) x--;
      if (pointer.x >= innerWidth - EDGE) x++;
      if (pointer.y <= EDGE) y++;
      if (pointer.y >= innerHeight - EDGE) y--;
    }
    x = Math.sign(x);
    y = Math.sign(y) / Math.sin(ELEVATION);
    const speed = game.camera.viewHeight * 0.9 * dt;
    game.camera.x += (Math.cos(YAW) * x - Math.sin(YAW) * y) * speed;
    game.camera.z += (-Math.sin(YAW) * x - Math.cos(YAW) * y) * speed;
  }

  return {
    camera,
    zoom(deltaY: number): void {
      const view = game.camera.viewHeight * 0.9 ** (-deltaY / 100);
      game.camera.viewHeight = Math.min(MAX_VIEW, Math.max(MIN_VIEW, view));
    },
    update(dt: number): void {
      if (game.mode === "playing") pan(dt);
      const focus = game.camera;
      focus.x = Math.min(game.map.width, Math.max(0, focus.x));
      focus.z = Math.min(game.map.height, Math.max(0, focus.z));
      const halfHeight = focus.viewHeight / 2;
      const halfWidth = (halfHeight * canvas.clientWidth) / Math.max(1, canvas.clientHeight);
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.position.set(focus.x, 0, focus.z).add(offset);
      camera.lookAt(focus.x, 0, focus.z);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  };
}
