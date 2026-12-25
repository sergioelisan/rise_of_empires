// Menu principal, sala do multiplayer, pausa e mapa da campanha.

import { button, h } from "./dom";
import { NET_PORT, type Game } from "./game";
import { net, quit } from "./platform";
import type { ByteRgb } from "./types";

/** Na ordem de `TERRAIN`, como numa carta impressa. */
const CHART_COLORS: ByteRgb[] = [
  [178, 190, 180], [232, 214, 172], [222, 205, 158], [150, 150, 104], [200, 172, 122], [142, 112, 84],
];
const COAST_COLOR: ByteRgb = [84, 74, 62];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function createMenu(game: Game, ui: HTMLElement) {
  const root = h("div.menu");
  ui.append(root);
  let key = "";

  const act = (label: string, action: () => unknown, options: Parameters<typeof button>[2] = {}) =>
    button(label, () => {
      game.playSound("click");
      void action();
    }, options);
  const change = (update: () => void) => () => {
    update();
    game.uiVersion++;
  };

  /** Linha com setas para percorrer as opções. */
  const stepper = (label: string, value: string, step: (by: number) => void) =>
    h("div.stepper", {},
      h("span", {}, label),
      Object.assign(act("‹", change(() => step(-1))), { ariaLabel: `${label}: anterior` }),
      h("strong", {}, value),
      Object.assign(act("›", change(() => step(1))), { ariaLabel: `${label}: próxima` }),
    );
  const cycle = (index: number, by: number, count: number) => (index + by + count) % count;

  /** Prévia do mapa escolhido, em tons de carta antiga, com as duas capitais marcadas. */
  function mapChart(): HTMLCanvasElement {
    const { width, height, tiles, capitals } = game.mapPreview();
    const canvas = h("canvas", { width, height, role: "img", ariaLabel: "Prévia do mapa" });
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(width, height);
    const isWater = (i: number) => tiles[i] === "0";
    for (let i = 0; i < tiles.length; i++) {
      const x = i % width;
      const coast = isWater(i) && ((x > 0 && !isWater(i - 1)) || (x + 1 < width && !isWater(i + 1)) ||
        (i >= width && !isWater(i - width)) || (i + width < tiles.length && !isWater(i + width)));
      image.data.set([...(coast ? COAST_COLOR : CHART_COLORS[Number(tiles[i])]), 255], i * 4);
    }
    context.putImageData(image, 0, 0);
    const nations = [game.data.nations[game.setup.player], game.data.nations[game.setup.enemy]];
    capitals.forEach(([x, y], i) => {
      context.beginPath();
      context.arc(x + 1, y + 1, width / 32, 0, Math.PI * 2);
      context.fillStyle = `rgb(${nations[i].primaryColorRgb.join(" ")})`;
      context.fill();
      context.lineWidth = width / 90;
      context.strokeStyle = "#fff6dc";
      context.stroke();
    });
    return canvas;
  }

  function mainMenu(): HTMLElement {
    const { setup, data } = game;
    const count = data.nations.length;
    const nation = data.nations[setup.player];
    const address = h("input", {
      value: game.joinAddress, spellcheck: false, ariaLabel: "Endereço do anfitrião",
      oninput: () => void (game.joinAddress = address.value.trim()),
    });
    const difficulty = data.difficulties.findIndex((d) => d.id === setup.ai);
    const map = data.maps.find((m) => m.id === setup.map)!;
    return h("div.card.paper.playbill", {},
      h("header", {},
        h("h1", {}, "Rise of Empires"),
        h("p", {}, "Conquista por terra, mar e ar"),
      ),
      h("section", {},
        h("h2", {}, "Os impérios"),
        stepper("Você", nation.name, (by) => {
          setup.player = cycle(setup.player, by, count);
          if (setup.player === setup.enemy) setup.enemy = cycle(setup.enemy, by, count);
        }),
        h("p.note", {}, `${nation.summary}.`),
        stepper("Rival", data.nations[setup.enemy].name, (by) => {
          setup.enemy = cycle(setup.enemy, by, count);
          if (setup.enemy === setup.player) setup.enemy = cycle(setup.enemy, by, count);
        }),
        stepper("Dificuldade", data.difficulties[difficulty].label, (by) => {
          setup.ai = data.difficulties[cycle(difficulty, by, data.difficulties.length)].id;
        }),
        act("Iniciar partida", () => game.startMatch(), { primary: true }),
        act("Campanha de conquista", () => game.openCampaign(), { primary: true }),
        game.hasSave && act("Carregar partida salva", () => game.load(), { hotkey: "F9" }),
        net
          ? h("div.net", {}, act("Hospedar", () => game.hostMatch()), address, act("Conectar", () => game.joinMatch()))
          : h("p.note", {}, "Multiplayer disponível no aplicativo desktop."),
        quit && act("Sair", quit),
      ),
      h("section", {},
        h("h2", {}, "O campo de batalha"),
        h("div.chart", {},
          h("figure", {}, mapChart()),
          h("div.maps", {}, ...data.maps.map((m) =>
            act(m.label, change(() => (setup.map = m.id)), { active: m.id === setup.map }))),
        ),
        h("p.note", {}, map.summary),
        h("div.sizes", {}, ...data.mapSizes.map((s) =>
          act(s.label, change(() => (setup.size = s.id)), { active: s.id === setup.size, note: `${s.tiles} × ${s.tiles}` }))),
        act("Sortear outro terreno", change(() => (setup.seed = 1 + Math.floor(Math.random() * 99_999))),
          { note: `Semente ${setup.seed}` }),
      ),
    );
  }

  const lobby = () =>
    h("div.card.paper", {},
      h("h1", {}, "Multiplayer 1v1"),
      h("p.status", {}, game.net?.status ?? ""),
      h("p", {}, `O segundo jogador informa o IP do anfitrião e a porta ${NET_PORT}, e clica em Conectar.`),
      act("Cancelar e voltar ao menu", () => game.cancelLobby()),
    );

  const pause = () =>
    h("div.card.paper", {},
      h("h1", {}, "Jogo pausado"),
      h("p", {}, `Tick ${game.snap.tick}, checksum ${game.checksum()}`),
      act("Continuar partida", () => game.setMode("playing"), { primary: true }),
      act("Salvar partida", () => game.save(), { hotkey: "F5" }),
      game.hasSave && act("Carregar partida salva", () => game.load(), { hotkey: "F9" }),
      act("Voltar ao menu principal", () => game.returnToMenu()),
      quit && act("Sair do jogo", quit),
    );

  function campaign(): HTMLElement {
    const c = game.campaign!;
    const nation = game.nation(c.nation)?.name ?? c.nation;
    const { resources: r, infantry, cavalry, citizens } = c.bonuses;
    const spot = (p: { pos: [number, number] }) =>
      [clamp(p.pos[0] / 10 - 8.5, 2, 80), clamp(p.pos[1] / 10 - 9, 4, 74)];
    /** Linhas de marcha entre províncias vizinhas. */
    const routes = () => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      for (const p of c.provinces) {
        for (const id of p.neighbors.filter((id) => id > p.id)) {
          const line = document.createElementNS(svg.namespaceURI, "path");
          const [[x0, y0], [x1, y1]] = [spot(p), spot(c.provinces[id])];
          line.setAttribute("d", `M${x0 + 8} ${y0 + 9}L${x1 + 8} ${y1 + 9}`);
          svg.append(line);
        }
      }
      return svg;
    };
    const provinces = c.provinces.map((p) => {
      const state = p.owned ? "owned" : p.invadable ? "invadable" : "locked";
      const card = h(p.invadable ? "button.province" : "div.province", {},
        h("strong", {}, `${p.name} `, h("em", {}, { owned: "conquistada", invadable: "invadir", locked: "distante" }[state])),
        h("span", {}, p.map),
        h("span", {}, p.owned ? `Controlada por ${nation}` : `Defesa: ${game.nation(p.nation)?.name} (IA ${p.ai})`),
        h("span", {}, `Bônus: ${p.bonus}`),
      );
      card.classList.add(state);
      const [left, top] = spot(p);
      card.style.left = `${left}%`;
      card.style.top = `${top}%`;
      if (p.invadable) card.onclick = () => game.invade(p.id);
      return card;
    });
    return h("div.campaign", {},
      h("header", {},
        h("div", {},
          h("h1", {}, `Campanha: ${nation}`),
          h("p", {}, `Turno ${c.turn}. ${c.owned} de ${c.provinces.length} províncias. ` +
            "Clique numa província vizinha, em vermelho, para invadir."),
        ),
        h("div.buttons", {},
          act("Salvar campanha", () => game.saveCampaign()),
          act("Reiniciar", () => game.restartCampaign()),
          act("Menu principal", () => game.setMode("menu")),
        ),
      ),
      h("section", {}, routes(), ...provinces),
      h("footer", {},
        `${c.complete ? "Império unificado! " : ""}Reforços em cada batalha: ` +
        `${r.food} de alimento, ${r.wood} de madeira, ${r.metal} de ferro, ${r.wealth} de riqueza, ` +
        `${infantry} de infantaria, ${cavalry} de cavalaria e ${citizens} cidadãos.`),
    );
  }

  return {
    update(): void {
      const newKey = `${game.mode}:${game.uiVersion}`;
      if (newKey === key) return;
      key = newKey;
      root.hidden = game.mode === "playing";
      if (root.hidden) return void root.replaceChildren();
      const screens = { menu: mainMenu, lobby, paused: pause, campaign };
      // Redesenhar não pode tirar o foco de quem navega pelo teclado.
      const focused = [...root.querySelectorAll("button")].indexOf(document.activeElement as HTMLButtonElement);
      root.replaceChildren(screens[game.mode as keyof typeof screens]());
      if (focused >= 0) root.querySelectorAll("button")[focused]?.focus();
    },
  };
}
