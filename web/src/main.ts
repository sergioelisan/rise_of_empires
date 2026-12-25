import * as THREE from "three";
import { createAudio } from "./audio";
import { createBuildings } from "./buildings";
import { createCamera } from "./camera";
import { h } from "./dom";
import { Game, message } from "./game";
import { createHud } from "./hud";
import { bindHotkeys, createInput, trackKeys } from "./input";
import { createLabels } from "./labels";
import { createMenu } from "./menu";
import { createMinimap } from "./minimap";
import "@fontsource/old-standard-tt/latin-400.css";
import "@fontsource/old-standard-tt/latin-400-italic.css";
import "@fontsource/old-standard-tt/latin-700.css";
import "@fontsource/playfair-display-sc/latin-700.css";
import "@fontsource/playfair-display-sc/latin-900.css";
import "@fontsource/unifrakturcook/latin-700.css";
import "./style.css";
import { createTerrain } from "./terrain";
import { createUnits } from "./units";

// Curva de Reinhard que preserva a saturação dos tons médios, ajustada contra a imagem do cliente original em Bevy.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  `vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    vec3 perChannel = color / ( 1.0 + color );
    float luma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
    return saturate( mix( color / ( 1.0 + luma ), perChannel, perChannel ) );
  }`,
);

const loadRules = async () => {
  const response = await fetch(`${import.meta.env.BASE_URL}sim.wasm`, { cache: "no-store" });
  if (!response.ok) throw new Error(`simulação indisponível (HTTP ${response.status})`);
  return response.arrayBuffer();
};

/** Monta a apresentação sobre `game` e devolve a função que a desmonta. */
function mount(game: Game): () => void {
  const abort = new AbortController();
  const { signal } = abort;
  const canvas = h("canvas.world");
  const ui = h("div.ui");
  document.body.append(canvas, ui);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1c2938");
  const sun = new THREE.DirectionalLight("#fff5e0", 16);
  const sunOffset = new THREE.Vector3(-12, 16, 5).setLength(70);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(4096);
  sun.shadow.camera.far = 160;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target, new THREE.AmbientLight("#a8c7fa", 0.65));

  const keys = trackKeys(signal);
  const view = createCamera(game, canvas, keys);
  canvas.addEventListener("wheel", (e) => {
    if (game.mode === "playing") view.zoom(e.deltaY);
  }, { signal, passive: true });
  bindHotkeys(game, signal);

  const audio = createAudio(game);
  const buildings = createBuildings(game, scene);
  const input = createInput(game, scene, view.camera, canvas, ui, signal, buildings.pick);
  const terrain = createTerrain(game, scene);
  const units = createUnits(game, scene);
  const minimap = createMinimap(game);
  const labels = createLabels(game, view.camera, canvas, ui);
  const hud = createHud(game, ui, minimap.canvas, input.selectIdleCitizen);
  const menu = createMenu(game, ui);

  function resize(): void {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  addEventListener("resize", resize, { signal });
  resize();

  function aimSun(): void {
    // Passos de 4 tiles e tamanhos fixos evitam que as sombras tremam ao mover a câmera.
    const reach = Math.ceil((game.camera.viewHeight * 1.5) / 8) * 8;
    const shadow = sun.shadow.camera;
    if (shadow.right !== reach) {
      shadow.left = shadow.bottom = -reach;
      shadow.right = shadow.top = reach;
      shadow.updateProjectionMatrix();
    }
    sun.target.position.set(Math.round(game.camera.x / 4) * 4, 0, Math.round(game.camera.z / 4) * 4);
    sun.position.copy(sun.target.position).add(sunOffset);
  }

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    game.advance(dt);
    view.update(dt);
    input.update(dt);
    terrain.update();
    buildings.update();
    units.update(dt, now / 1000);
    aimSun();
    audio.update();
    labels.update();
    minimap.update(dt);
    hud.update();
    menu.update();
    renderer.render(scene, view.camera);
  });

  return () => {
    renderer.setAnimationLoop(null);
    abort.abort();
    audio.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    ui.remove();
  };
}

const hot = import.meta.hot;
try {
  const previous = hot?.data.game as Game | undefined;
  const game = previous ? Game.resume(previous) : await Game.create(await loadRules());
  if (import.meta.env.DEV) Object.assign(window, { game }); // atalho para o console
  const unmount = mount(game);
  if (hot) {
    hot.dispose((data) => {
      data.game = game;
      unmount();
    });
    hot.on("roe:rules", async () => {
      document.querySelector("vite-error-overlay")?.remove();
      try {
        await game.replaceSim(await loadRules());
      } catch (error) {
        game.showToast(`Falha ao recarregar regras: ${message(error)}`);
      }
    });
  }
} catch (error) {
  document.body.append(h("pre.fatal", {}, `Não foi possível abrir o jogo: ${message(error)}`));
  throw error;
}
// O Vite só reconhece a chamada escrita por extenso.
import.meta.hot?.accept();
