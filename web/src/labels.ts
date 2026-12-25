// Nome das cidades, escrito abaixo de cada Centro Urbano.

import * as THREE from "three";
import { h, setText } from "./dom";
import { FOG, type Game } from "./game";

export function createLabels(game: Game, camera: THREE.Camera, canvas: HTMLCanvasElement, ui: HTMLElement) {
  const layer = h("div.labels");
  ui.prepend(layer);
  const labels = new Map<number, HTMLElement>();
  let worldId = -1;
  const point = new THREE.Vector3();

  return {
    update(): void {
      if (worldId !== game.worldId) {
        worldId = game.worldId;
        labels.clear();
        layer.replaceChildren();
      }
      layer.hidden = game.mode !== "playing" && game.mode !== "paused";
      if (layer.hidden) return;
      for (const city of game.snap.cities) {
        const b = game.building(city.building);
        let label = labels.get(city.id);
        if (!label) {
          label = h("span.city");
          labels.set(city.id, label);
          layer.append(label);
        }
        label.hidden = !b || (city.owner !== game.localPlayer && game.fogAt(city.tile) === FOG.unexplored);
        if (!b || label.hidden) continue;
        setText(label, city.name);
        label.classList.toggle("capital", city.capital);
        const color = game.nation(game.player(city.owner)?.nation ?? "")?.primaryColorRgb;
        if (color) label.style.setProperty("--owner", `rgb(${color.join(" ")})`);
        // A quina da frente é o ponto mais baixo da construção na tela.
        const [x, z] = [b.tile[0] + b.footprint, b.tile[1] + b.footprint];
        point.set(x, game.heightAt(x, z), z).project(camera);
        const left = ((point.x + 1) / 2) * canvas.clientWidth;
        const top = ((1 - point.y) / 2) * canvas.clientHeight;
        label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
      }
    },
  };
}
