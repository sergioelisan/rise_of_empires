import * as THREE from "three";
import icon from "../electron/icon.png";
import { createAudio } from "./audio";
import { createBuildings } from "./buildings";
import { createCamera } from "./camera";
import { h } from "./dom";
import { Game, message, opensOnMenu } from "./game";
import { createHud } from "./hud";
import { bindHotkeys, createInput, trackKeys } from "./input";
import { keepOffline } from "./install";
import { showIntro } from "./intro";
import { createLabels } from "./labels";
import { createMenu } from "./menu";
import { createMinimap } from "./minimap";
import { createMusic } from "./music";
import { env } from "./platform";
import "@fontsource/playfair-display-sc/latin-700.css";
import "@fontsource/playfair-display-sc/latin-900.css";
import "@fontsource/unifrakturcook/latin-700.css";
import "./style.css";
import "./touch.css";
import { createSites } from "./sites";
import { createTerrain } from "./terrain";
import { touchScreen } from "./touch";
import { createTouchBar } from "./touchbar";
import { createTutor } from "./tutor";
import { createUnits } from "./units";
import { createWaypoints } from "./waypoints";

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

document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href = icon;

const loadRules = async () => {
  const response = await fetch(`${import.meta.env.BASE_URL}sim.wasm`, { cache: "no-store" });
  if (!response.ok) throw new Error(`simulação indisponível (HTTP ${response.status})`);
  return response.arrayBuffer();
};

/** Não deixa a tela do celular apagar durante a partida: há muito o que olhar sem tocar nela. */
function keepAwake(game: Game, signal: AbortSignal): () => void {
  let lock: WakeLockSentinel | null = null;
  let asking = false;
  const release = () => {
    void lock?.release();
    lock = null;
  };
  signal.addEventListener("abort", release);
  return () => {
    const wanted = game.mode === "playing" && !document.hidden;
    if (!wanted && lock) return release();
    if (!wanted || asking || (lock && !lock.released) || !navigator.wakeLock) return;
    asking = true;
    navigator.wakeLock.request("screen").then((granted) => {
      lock = granted;
      asking = false;
    }, () => {}); // Recusado, como na economia de bateria: não insiste.
  };
}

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
  sun.shadow.mapSize.setScalar(touchScreen ? 2048 : 4096);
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
  const music = createMusic(game, signal, audio.context);
  const buildings = createBuildings(game, scene);
  const sites = createSites(game, scene);
  const input = createInput(game, scene, view.camera, canvas, ui, signal, buildings.pick, view);
  const terrain = createTerrain(game, scene, view.camera, renderer);
  const units = createUnits(game, scene);
  const waypoints = createWaypoints(game, scene);
  const minimap = createMinimap(game);
  const labels = createLabels(game, view.camera, canvas, ui);
  const hud = createHud(game, ui, minimap.canvas, input.selectIdleCitizen);
  const touchBar = createTouchBar(game, ui, input);
  const tutor = createTutor(game, scene, ui);
  const menu = createMenu(game, ui);

  /** Pixels desenhados por ponto da tela. No celular, cai se a placa de vídeo não der conta. */
  let sharpness = 2;
  let height = 0;
  function resize(): void {
    renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    // Ao girar o celular, o mapa continua do mesmo tamanho na tela.
    if (touchScreen && height) game.camera.viewHeight *= canvas.clientHeight / height;
    height = canvas.clientHeight;
  }
  // O iPhone avisa que girou antes de saber o tamanho novo: vale o da própria tela do jogo.
  const sized = new ResizeObserver(resize);
  sized.observe(canvas);
  addEventListener("resize", resize, { signal });
  resize();

  let [frames, elapsed] = [0, 0];
  /** Abaixo de 26 quadros por segundo durante uns segundos de partida, desenha com menos pixels. */
  function lighten(dt: number): void {
    if (game.mode !== "playing" || document.hidden || sharpness <= 1) return void (frames = elapsed = 0);
    // Um engasgo isolado, como o de abrir a partida, não conta.
    if (dt >= 0.25) return;
    frames++;
    elapsed += dt;
    if (elapsed < 3) return;
    if (frames / elapsed < 26) {
      sharpness = Math.max(1, Math.min(devicePixelRatio, sharpness) * 0.8);
      resize();
    }
    frames = elapsed = 0;
  }

  if (touchScreen) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) game.autosave();
    }, { signal });
    addEventListener("pagehide", () => game.autosave(), { signal });
  }
  const awake = touchScreen ? keepAwake(game, signal) : null;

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
  let drawnWorld = -1;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    game.advance(dt);
    if (touchScreen) lighten(dt);
    awake?.();
    view.update(dt);
    input.update(dt);
    terrain.update();
    buildings.update();
    sites.update();
    units.update(dt, now / 1000);
    waypoints.update();
    aimSun();
    audio.update();
    music.update(dt);
    labels.update();
    minimap.update(dt);
    hud.update();
    touchBar.update();
    tutor.update(now / 1000);
    menu.update();
    // Os menus cobrem o mapa inteiro: basta um quadro por mundo, que deixa os shaders prontos para a partida.
    if (game.mode === "playing" || drawnWorld !== game.worldId) renderer.render(scene, view.camera);
    drawnWorld = game.worldId;
  });

  return () => {
    renderer.setAnimationLoop(null);
    abort.abort();
    sized.disconnect();
    audio.dispose();
    music.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    ui.remove();
  };
}

const hot = import.meta.hot;
const previous = hot?.data.game as Game | undefined;
const intro = !previous && opensOnMenu && !env.ROE_SCREENSHOT ? showIntro() : null;
// Até aqui a página é branca como a abertura; daqui em diante, o que aparecer atrás do jogo é escuro.
document.body.classList.add("stage");
try {
  const game = previous ? Game.resume(previous) : await Game.create(await loadRules());
  if (import.meta.env.DEV) Object.assign(window, { game }); // atalho para o console
  const unmount = mount(game);
  intro?.ready();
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
  intro?.remove();
  document.body.append(h("pre.fatal", {}, `Não foi possível abrir o jogo: ${message(error)}`));
  throw error;
}
keepOffline();
// O Vite só reconhece a chamada escrita por extenso.
import.meta.hot?.accept();
