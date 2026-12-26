// Botões que, nas telas de toque, fazem o que no computador é do teclado e do botão direito.

import { h, onPress, setText } from "./dom";
import type { Game } from "./game";
import { iconUrl } from "./icons";
import { touchScreen } from "./touch";
import type { createInput } from "./input";

export function createTouchBar(game: Game, ui: HTMLElement, input: ReturnType<typeof createInput>) {
  if (!touchScreen) return { update(): void {} };
  const bar = h("nav.touchbar");
  ui.append(bar);

  const units = () => game.selectedUnits.length > 0;
  const building = () => game.selectedBuilding !== null;
  const aiming = () => game.placing !== null || (game.commandMode !== "default" && units());
  const tool = (icon: string, label: string | (() => string), shown: () => boolean, action: () => void, active = () => false, kind = "") => {
    const text = h("span");
    const element = h("button.tool", { type: "button" }, h("img", { src: iconUrl(icon), alt: "" }), text);
    if (kind) element.classList.add(kind);
    onPress(element, action);
    bar.append(element);
    return () => {
      element.hidden = !shown();
      element.classList.toggle("active", active());
      setText(text, typeof label === "string" ? label : label());
    };
  };
  const click = (action: () => void) => () => {
    action();
    game.playSound("click");
  };

  const tools = [
    tool("marquee", "Área", () => !aiming(), click(() => input.toggleBoxing()), () => input.boxing),
    tool("attack", "Exército", () => !aiming() && !units() && !building(), click(() => input.selectArmy())),
    tool("queue", () => (building() && !units() && !game.placing ? "×5" : "Fila"),
      () => units() || game.placing !== null || game.trainingBuilding !== null, click(() => (game.queueing = !game.queueing)), () => game.queueing),
    tool("command", "Grupo", () => units() && !aiming(), () => game.toggleGroup()),
    tool("demolish", () => (units() ? "Eliminar" : "Demolir"),
      () => !aiming() && (units() || (building() && !game.building(game.selectedBuilding!)?.demolition)), () => game.deleteSelected()),
    tool("cancel", "Cancelar", () => aiming() || units() || building() || game.site !== undefined, click(() => {
      if (aiming()) {
        game.placing = null;
        game.commandMode = "default";
      } else {
        game.selectedUnits = [];
        game.selectedBuilding = game.selectedSite = null;
      }
    })),
    tool("confirm", "Construir", () => game.placing !== null, () => input.confirmPlacing(), () => false, "primary"),
  ];

  return {
    update(): void {
      bar.hidden = game.mode !== "playing";
      if (bar.hidden) return;
      // A fila é da seleção: sem nada selecionado, ela não pode ficar ligada às escondidas.
      if (!units() && !building() && !game.placing) game.queueing = false;
      for (const refresh of tools) refresh();
    },
  };
}
