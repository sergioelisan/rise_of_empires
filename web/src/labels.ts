// Nome das cidades, escrito abaixo de cada Centro Urbano, e dos Imperadores, acima deles.

import * as THREE from "three";
import { h, setText } from "./dom";
import { FOG, type Game } from "./game";
import { unitHeights } from "./units";

export function createLabels(game: Game, camera: THREE.Camera, canvas: HTMLCanvasElement, ui: HTMLElement) {
  const layer = h("div.labels");
  ui.prepend(layer);
  const labels = new Map<number, HTMLElement>();
  const rulers = new Map<number, HTMLElement>();
  const sites = new Map<number, HTMLElement>();
  let worldId = -1;
  const point = new THREE.Vector3();

  /** Centraliza a etiqueta no ponto do mundo; `anchor` é a parte da altura dela que fica acima dele. */
  function place(label: HTMLElement, x: number, y: number, z: number, anchor: string): void {
    point.set(x, y, z).project(camera);
    const left = ((point.x + 1) / 2) * canvas.clientWidth;
    const top = ((1 - point.y) / 2) * canvas.clientHeight;
    label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, ${anchor})`;
  }

  function paint(label: HTMLElement, owner: number): void {
    const color = game.playerNation(owner)?.primaryColorRgb;
    if (color) label.style.setProperty("--owner", `rgb(${color.join(" ")})`);
  }

  function updateRulers(): void {
    for (const unit of game.snap.units) {
      if (unit.name === null) continue;
      let label = rulers.get(unit.id);
      if (!label) {
        label = h("span.city.ruler", {}, game.rulerName(unit));
        rulers.set(unit.id, label);
        paint(label, unit.owner);
        layer.append(label);
      }
      label.hidden = unit.owner !== game.localPlayer && !game.isVisible(unit.x, unit.y);
      if (label.hidden) continue;
      const x = unit.px + (unit.x - unit.px) * game.alpha;
      const z = unit.py + (unit.y - unit.py) * game.alpha;
      place(label, x, unitHeights(game, unit, x, z)[0] + 2.1, z, "-100%");
    }
    for (const [id, label] of rulers) {
      if (game.unit(id)) continue;
      label.remove();
      rulers.delete(id);
    }
  }

  /** Recursos exclusivos e cidades independentes, com a cor de quem os controla. */
  function updateSites(): void {
    for (const site of game.snap.sites) {
      let label = sites.get(site.id);
      if (!label) {
        label = h(site.kind === "City" ? "span.city.free" : "span.city.resource", {}, game.siteName(site));
        sites.set(site.id, label);
        layer.append(label);
      }
      label.hidden = game.fogAt(site.tile) === FOG.unexplored;
      if (label.hidden) continue;
      if (site.holder === null) label.style.removeProperty("--owner");
      else paint(label, site.holder);
      const front = site.kind === "City" ? 4 : 2;
      const [x, z] = [site.tile[0] + front, site.tile[1] + front];
      place(label, x, game.heightAt(x, z), z, "0");
    }
  }

  return {
    update(): void {
      if (worldId !== game.worldId) {
        worldId = game.worldId;
        labels.clear();
        rulers.clear();
        sites.clear();
        layer.replaceChildren();
      }
      layer.hidden = game.mode !== "playing" && game.mode !== "paused";
      if (layer.hidden) return;
      updateRulers();
      updateSites();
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
        paint(label, city.owner);
        // A quina da frente é o ponto mais baixo da construção na tela.
        const [x, z] = [b.tile[0] + b.footprint, b.tile[1] + b.footprint];
        place(label, x, game.heightAt(x, z), z, "0");
      }
    },
  };
}
