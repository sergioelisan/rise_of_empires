// O painel da lição em andamento, a marca no mapa e o destaque dos botões que o passo pede.

import * as THREE from "three";
import { button, h, setText } from "./dom";
import type { Game } from "./game";
import { iconUrl } from "./icons";
import { advance, isNote, LESSONS, type Lesson, type Scene, type Step } from "./lessons";
import { hint, touchScreen } from "./touch";
import type { Tile } from "./types";

/** De quanto em quanto tempo, em segundos, o passo é conferido e o destaque refeito: os painéis mudam sozinhos. */
const CHECK_SECONDS = 0.2;

export function createTutor(game: Game, scene: THREE.Scene, ui: HTMLElement) {
  const click = (action: () => void) => () => {
    game.playSound("click");
    action();
  };

  // --- Marca no mapa ---

  const glow = (opacity: number) =>
    new THREE.MeshBasicMaterial({ color: "#ffd75e", opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.45, 48).rotateX(-Math.PI / 2), glow(0.95));
  // Uma seta de cabeça para baixo, que se vê por cima das construções e das árvores.
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 4).rotateX(Math.PI), glow(0.95));
  const marker = new THREE.Group();
  marker.add(ring, arrow);
  marker.visible = false;
  for (const mesh of [ring, arrow]) mesh.renderOrder = 6;
  scene.add(marker);

  function placeMarker(spot: Tile | null, time: number): void {
    marker.visible = spot !== null;
    if (!spot) return;
    const [x, z] = [spot[0] + 0.5, spot[1] + 0.5];
    const y = Math.max(game.heightAt(x, z), 0.02);
    ring.position.set(x, y + 0.12, z);
    ring.scale.setScalar(1 + 0.12 * Math.sin(time * 4));
    arrow.position.set(x, y + 3.4 + 0.3 * Math.sin(time * 4), z);
    arrow.rotation.y = time;
  }

  // --- Painel ---

  const heading = h("small");
  const title = h("strong");
  const text = h("p");
  const progress = h("b");
  const bar = h("div.steps");
  const show = button("Ver no mapa", click(() => {
    const spot = target();
    if (spot) [game.camera.x, game.camera.z] = [spot[0] + 0.5, spot[1] + 0.5];
  }));
  const next = button("Continuar", click(() => primary()), { primary: true });
  const leave = button("Voltar às lições", click(() => game.returnToMenu()));
  const panel = h("aside.lesson.paper", { role: "status" }, heading, title, text, bar, h("div.buttons", {}, progress, show, next, leave));
  ui.append(panel);

  const lesson = (): Lesson | undefined => LESSONS.find((l) => l.id === game.lesson?.id);
  const step = (): Step | undefined => game.lesson?.state === "playing" ? lesson()?.steps[game.lesson.step] : undefined;
  function context(): Scene | null {
    const run = game.lesson;
    return run?.before ? { game, before: run.before, spots: run.spots, squads: run.squads } : null;
  }
  function target(): Tile | null {
    const now = context();
    return (now && step()?.spot?.(now)) || null;
  }

  function primary(): void {
    const run = game.lesson;
    if (!run) return;
    if (run.state === "lost") game.startLesson(run.id);
    else if (run.state === "playing") moveTo(run.step + 1);
    else if (game.nextLesson) game.startLesson(game.nextLesson);
  }

  function moveTo(index: number): void {
    const run = game.lesson!;
    run.step = index;
    run.before = null;
    if (index >= lesson()!.steps.length) game.finishLesson(true);
    else game.playSound("complete");
  }

  /** Começa o passo que ainda não começou e passa adiante os que o jogador já cumpriu. */
  function check(): void {
    const [run, current] = [game.lesson, lesson()];
    if (!run || !current || run.state !== "playing") return;
    const { snap, localPlayer, camera } = game;
    if (snap.winner !== null && snap.winner !== localPlayer) return game.finishLesson(false);
    if (!run.before) {
      run.before = { camera: { ...camera }, units: snap.units.filter((u) => u.owner === localPlayer).map((u) => u.id) };
      current.steps[run.step].enter?.(context()!);
      return;
    }
    const reached = advance(current, run.step, context()!);
    if (reached !== run.step) moveTo(reached);
  }

  let pointed: Element[] = [];
  function highlight(): void {
    const icons = (step()?.point ?? []).filter((p) => !p.startsWith("."));
    const found = (step()?.point ?? []).flatMap((p) => p.startsWith(".") ? [...ui.querySelectorAll(p)]
      : [...ui.querySelectorAll<HTMLImageElement>(".actions button > img")].filter((img) => img.src === iconUrl(p)).map((img) => img.parentElement!));
    for (const element of pointed) if (!found.includes(element)) element.classList.remove("pointed");
    for (const element of found) element.classList.add("pointed");
    // No celular as ordens rolam para o lado: o botão pedido pode estar fora da vista.
    const fresh = found.find((element) => !pointed.includes(element));
    const key = `${game.worldId}:${game.lesson?.step}:${game.selectedBuilding}:${game.selectedUnits.length > 0}`;
    if (fresh && icons.length && key !== scrolled) {
      scrolled = key;
      fresh.scrollIntoView({ block: "nearest", inline: "center" });
    }
    pointed = found;
  }
  let scrolled = "";

  let drawn = "";
  function draw(): void {
    const [run, current] = [game.lesson!, lesson()!];
    const now = step();
    const key = `${game.worldId}:${run.step}:${run.state}`;
    if (key !== drawn) {
      drawn = key;
      const last = run.state === "done" && !game.nextLesson;
      setText(heading, now ? `${current.name}: passo ${run.step + 1} de ${current.steps.length}` : current.name);
      setText(title, now?.title ?? (run.state === "lost" ? "Seu império caiu" : last ? "Você concluiu o tutorial" : "Lição concluída"));
      setText(text, now ? (touchScreen && now.touch) || hint(now.text)
        : run.state === "lost" ? "Tente outra vez: a lição recomeça como estava no início."
        : last ? "Cartago caiu, e você já sabe o que precisa. Nova Partida e Conquista do Mundo esperam por você."
        : "Continue jogando aqui, se quiser, ou siga para a próxima.");
      bar.replaceChildren(...current.steps.map((_, i) => {
        const dot = h("i");
        dot.classList.toggle("done", i < run.step);
        dot.classList.toggle("now", i === run.step);
        return dot;
      }));
      setText(next.querySelector<HTMLElement>(".text")!, now ? "Continuar" : run.state === "lost" ? "Tentar de novo" : "Próxima lição");
      next.hidden = now ? !isNote(now) : last;
      leave.hidden = now !== undefined;
      panel.classList.toggle("finished", run.state === "done");
      panel.classList.remove("fresh");
      void panel.offsetWidth; // Recomeça a animação que chama atenção para o passo novo.
      panel.classList.add("fresh");
    }
    const scene = context();
    const goal = scene && now?.goal?.(scene);
    progress.hidden = !goal;
    if (goal) setText(progress, `${Math.min(goal[0], goal[1])}/${goal[1]}`);
    show.hidden = target() === null;
  }

  let checked = -Infinity;
  return {
    update(time: number): void {
      const active = game.lesson !== null && (game.mode === "playing" || game.mode === "paused");
      panel.hidden = !active;
      if (!active) {
        marker.visible = false;
        for (const element of pointed) element.classList.remove("pointed");
        pointed = [];
        drawn = "";
        return;
      }
      if (time - checked >= CHECK_SECONDS || time < checked) {
        checked = time;
        if (game.mode === "playing") check();
        draw();
        highlight();
      }
      placeMarker(target(), time);
    },
  };
}
