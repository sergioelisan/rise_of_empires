// Menu principal, sala do multiplayer, pausa e mapa da campanha.

import { button, h } from "./dom";
import { NET_PORT, type Game } from "./game";
import { net, quit } from "./platform";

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

  function mainMenu(): HTMLElement {
    const { setup, data } = game;
    const count = data.nations.length;
    const nation = data.nations[setup.player];
    const next = (index: number, avoid: number) => {
      const n = (index + 1) % count;
      return n === avoid ? (n + 1) % count : n;
    };
    const address = h("input", {
      value: game.joinAddress, spellcheck: false, ariaLabel: "Endereço do anfitrião",
      oninput: () => void (game.joinAddress = address.value.trim()),
    });
    const difficulty = data.difficulties.findIndex((d) => d.id === setup.ai);
    return h("div.card", {},
      h("h1", {}, "Rise of Empires"),
      h("p", {}, "RTS histórico  |  Terra, mar, ar, campanha e multiplayer"),
      act(`Sua civilização: ${nation.name}  (clique para trocar)`, change(() => {
        setup.player = (setup.player + 1) % count;
        if (setup.player === setup.enemy) setup.enemy = (setup.enemy + 1) % count;
      })),
      h("p.gold", {}, `Bônus: ${nation.summary}`),
      act(`Civilização oponente: ${data.nations[setup.enemy].name}  (clique para trocar)`,
        change(() => (setup.enemy = next(setup.enemy, setup.player)))),
      act(`Dificuldade da IA: ${data.difficulties[difficulty].label}`,
        change(() => (setup.ai = data.difficulties[(difficulty + 1) % data.difficulties.length].id))),
      act(`Semente do mapa: ${setup.seed}  (gerar outra)`,
        change(() => (setup.seed = 1 + Math.floor(Math.random() * 99_999)))),
      act("Iniciar partida rápida", () => game.startMatch(), { primary: true }),
      act("Campanha de conquista (8 províncias)", () => game.openCampaign(), { primary: true }),
      net
        ? h("div.net", {},
            act(`Hospedar (porta ${NET_PORT})`, () => game.hostMatch()), address,
            act("Conectar", () => game.joinMatch()))
        : h("p", {}, "Multiplayer disponível no aplicativo desktop."),
      game.hasSave && act("Carregar último save (F9)", () => game.load()),
      quit && act("Sair", quit),
    );
  }

  const lobby = () =>
    h("div.card", {},
      h("h1", {}, "Multiplayer 1v1"),
      h("p.status", {}, game.net?.status ?? ""),
      h("p", {}, `O segundo jogador informa o IP do anfitrião e a porta ${NET_PORT}, e clica em Conectar.`),
      act("Cancelar e voltar ao menu", () => game.cancelLobby()),
    );

  const pause = () =>
    h("div.card", {},
      h("h1", {}, "Jogo pausado"),
      h("p", {}, `Tick ${game.snap.tick}  |  Checksum ${game.checksum()}`),
      act("Continuar partida", () => game.setMode("playing"), { primary: true }),
      act("Salvar partida (F5)", () => game.save()),
      game.hasSave && act("Carregar último save (F9)", () => game.load()),
      act("Voltar ao menu principal", () => game.returnToMenu()),
      quit && act("Sair do jogo", quit),
    );

  function campaign(): HTMLElement {
    const c = game.campaign!;
    const nation = game.nation(c.nation)?.name ?? c.nation;
    const { resources: r, infantry, cavalry, citizens } = c.bonuses;
    const provinces = c.provinces.map((p) => {
      const state = p.owned ? "owned" : p.invadable ? "invadable" : "locked";
      const card = h(p.invadable ? "button.province" : "div.province", {},
        h("strong", {}, `${p.name} ${{ owned: "(conquistada)", invadable: "(invadir)", locked: "(distante)" }[state]}`),
        h("span", {}, p.owned ? `Controlada por ${nation}` : `Defesa: ${game.nation(p.nation)?.name} (IA ${p.ai})`),
        h("span.gold", {}, `Bônus: ${p.bonus}`),
        h("small", {}, `Rotas: ${p.neighbors.map((id) => c.provinces[id].name).join(", ")}`),
      );
      card.classList.add(state);
      card.style.left = `${clamp(p.pos[0] / 10 - 8.5, 2, 80)}%`;
      card.style.top = `${clamp(p.pos[1] / 10 - 9, 6, 74)}%`;
      if (p.invadable) card.onclick = () => game.invade(p.id);
      return card;
    });
    return h("div.campaign", {},
      h("header", {},
        h("div", {},
          h("h1", {}, `Campanha de conquista  |  Império: ${nation}`),
          h("p", {}, `Turno ${c.turn}  |  Províncias controladas: ${c.owned}/${c.provinces.length}  |  ` +
            "Clique em uma província vizinha em vermelho para invadir."),
        ),
        h("div.buttons", {},
          act("Salvar campanha", () => game.saveCampaign()),
          act("Reiniciar", () => game.restartCampaign()),
          act("Menu principal", () => game.setMode("menu")),
        ),
      ),
      h("section", {}, h("p", {}, "Mapa do mundo antigo"), ...provinces),
      h("footer", {},
        `${c.complete ? "Império unificado! Todas as províncias conquistadas!  |  " : ""}Bônus nas batalhas:  ` +
        `+${r.food} Alim  +${r.wood} Mad  +${r.metal} Fer  +${r.wealth} Riq  |  ` +
        `Tropas extras: +${infantry} Inf  +${cavalry} Cav  +${citizens} Cid`),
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
      root.replaceChildren(screens[game.mode as keyof typeof screens]());
    },
  };
}
