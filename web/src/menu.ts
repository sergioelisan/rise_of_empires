// Menu principal e suas telas, sala do multiplayer, pausa e mapa da campanha.

import { button, h } from "./dom";
import { NET_PORT, type Game, type VolumeChannel } from "./game";
import { install } from "./install";
import logo from "./logo.svg";
import battle from "./menu-battle.webm";
import { media } from "./media";
import { net, quit } from "./platform";
import { hint, touchScreen } from "./touch";
import type { ByteRgb } from "./types";

/** Todos os autores de obras de terceiros, no rodapé do menu. Um teste confere com CREDITS.md quem fez as gravações. */
const CREDITS = [
  ["Música", "Kevin MacLeod (incompetech.com), CC BY 4.0."],
  ["Sons, editados do Wikimedia Commons", "Work With Sounds (Torsten Nilsson, Technical Museum of Slovenia, " +
    "Museum of Municipal Engineering, La Fonderie) e Gravity Sound, CC BY 4.0; Kerry Raymond (Wood chopping competition), " +
    "CC BY-SA 3.0; aldor, alys, aradlaw, avphillips, cori, ezwa, gradha, Hü ., stephan, stilgar, " +
    "United States Air Force Heritage of America Band e United States Navy Band, domínio público; Freesound Community e தகவலுழவன், CC0."],
  ["Fontes", "Alegreya Sans (Huerta Tipográfica), Playfair Display SC (Claus Eggers Sørensen) e " +
    "UnifrakturCook (j. 'mach' wust e Peter Wiegel), SIL OFL 1.1."],
  ["Gráficos 3D", "Three.js (three.js authors), MIT."],
];

/** Na ordem de `TERRAIN`, como numa carta impressa. */
const CHART_COLORS: ByteRgb[] = [
  [178, 190, 180], [232, 214, 172], [222, 205, 158], [150, 150, 104], [200, 172, 122], [142, 112, 84],
];
const COAST_COLOR: ByteRgb = [84, 74, 62];

/** Pontos de lado da prévia do mapa. */
const CHART_POINTS = 256;

/** Valor de "Aleatória" na lista de civilizações, e a cor de quem ainda não foi sorteado. */
const RANDOM = -1;
const UNKNOWN_COLOR: ByteRgb = [112, 102, 90];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Batalha gravada no próprio jogo, já desfocada no arquivo: um filtro em tempo real pesaria na placa de vídeo. */
function createBackdrop() {
  const video = h("video.backdrop", { muted: true, loop: true, playsInline: true, preload: "auto", tabIndex: -1 });
  video.ariaHidden = "true";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let shown = false;
  const play = () => {
    if (shown && !still && video.src) video.play().catch(() => {});
  };
  // Pelo blob, como na música, o vídeo repete igual no navegador e no protocolo `app://` do Electron.
  void (async () => {
    try {
      const { url, type } = media(battle);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      video.src = URL.createObjectURL(new Blob([await response.blob()], { type }));
      play();
    } catch (error) {
      console.warn("vídeo do menu indisponível", error);
    }
  })();
  video.addEventListener("loadeddata", () => video.classList.add("loaded"));
  return {
    video,
    show(visible: boolean): void {
      shown = visible;
      video.hidden = !visible;
      if (visible) play();
      else video.pause();
    },
  };
}

export function createMenu(game: Game, ui: HTMLElement) {
  const backdrop = createBackdrop();
  const root = h("div.menu");
  ui.append(backdrop.video, root);
  let page = "";
  install.onChange(() => game.uiVersion++);
  let key = "";
  let chart: { key: string; canvas: HTMLCanvasElement } | null = null;

  const act = (label: string, action: () => unknown, options: Parameters<typeof button>[2] = {}) =>
    button(label, () => {
      game.playSound("click");
      void action();
    }, options);
  const change = (update: () => void) => () => {
    update();
    game.uiVersion++;
  };

  const musicSwitch = () => act(`Música: ${game.musicMuted ? "desligada" : "ligada"}`, () => game.toggleMusic(), { hotkey: "N" });

  /** Linha com setas para percorrer as opções; `value` é o nome da atual ou a lista para escolher direto. */
  const stepper = (label: string, value: string | HTMLElement, step: (by: number) => void) =>
    h("div.stepper", {},
      h("span", {}, label),
      Object.assign(act("‹", change(() => step(-1))), { ariaLabel: `${label}: anterior` }),
      typeof value === "string" ? h("strong", {}, value) : value,
      Object.assign(act("›", change(() => step(1))), { ariaLabel: `${label}: próxima` }),
    );

  const colorOf = (index: number) => `rgb(${(game.data.nations[index]?.primaryColorRgb ?? UNKNOWN_COLOR).join(" ")})`;

  /** Lista de civilizações, com a cor da escolhida. `taken` é a do outro lado, que não se pode repetir. */
  function nationList(label: string, options: number[], chosen: number, taken: number, choose: (index: number) => void): HTMLElement {
    const list = h("select", {
      ariaLabel: label,
      onchange: () => {
        game.playSound("click");
        choose(Number(list.value));
        game.uiVersion++;
      },
    }, ...options.map((i) => h("option", { value: String(i), disabled: i !== RANDOM && i === taken, selected: i === chosen },
      game.data.nations[i]?.name ?? "Aleatória")));
    list.style.setProperty("--nation", colorOf(chosen));
    return list;
  }
  const alphabetical = () => {
    const { nations } = game.data;
    return nations.map((_, i) => i).sort((a, b) => nations[a].name.localeCompare(nations[b].name, "pt-BR"));
  };
  /** Lista com setas, que pulam a civilização do outro lado. */
  function nationStepper(label: string, options: number[], chosen: number, taken: number, choose: (index: number) => void): HTMLElement {
    return stepper(label, nationList(label, options, chosen, taken, choose), (by) => {
      let at = options.indexOf(chosen);
      do at = cycle(at, by, options.length); while (options[at] !== RANDOM && options[at] === taken);
      choose(options[at]);
    });
  }
  const cycle = (index: number, by: number, count: number) => (index + by + count) % count;

  /** Prévia do mapa escolhido, em tons de carta antiga, com as duas capitais marcadas. */
  function mapChart(): HTMLCanvasElement {
    const { seed, map, size } = game.setup;
    const { player, enemy } = sides();
    const wanted = [player, enemy, seed, map, size].join(":");
    // Gerar um mapa imenso demora: o menu é redesenhado a cada clique, mas a prévia só se o mapa mudar.
    if (chart?.key !== wanted) chart = { key: wanted, canvas: drawChart() };
    return chart.canvas;
  }

  function drawChart(): HTMLCanvasElement {
    const preview = game.mapPreview();
    // Nos mapas grandes, um ponto a cada tantos tiles: mais que isso não se vê neste tamanho.
    const step = Math.ceil(preview.width / CHART_POINTS);
    const [width, height] = [Math.floor(preview.width / step), Math.floor(preview.height / step)];
    const tiles = Array.from({ length: width * height }, (_, i) =>
      preview.tiles[Math.floor(i / width) * step * preview.width + (i % width) * step]);
    const capitals = preview.capitals.map(([x, y]) => [x / step, y / step]);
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
    const { player, enemy } = sides();
    const colors = [player, enemy].map(colorOf);
    capitals.forEach(([x, y], i) => {
      context.beginPath();
      context.arc(x + 1, y + 1, width / 32, 0, Math.PI * 2);
      context.fillStyle = colors[i];
      context.fill();
      context.lineWidth = width / 90;
      context.strokeStyle = "#fff6dc";
      context.stroke();
    });
    return canvas;
  }

  const back = () => act("Voltar", () => game.openPage("main"), { hotkey: "Esc" });

  const mainMenu = () =>
    h("div.title", {},
      h("h1", {}, h("span", {}, "Rise of "), h("img", { src: logo, alt: "" }), h("span", {}, "Empires")),
      h("nav", {},
        game.hasAutosave && act("Continuar partida", () => game.resumeAutosave(), { primary: true }),
        act("Nova Partida", () => game.openPage("match")),
        act("Conquista do Mundo", () => game.openConquest()),
        act("Jogar em Rede", () => game.openPage("net")),
        act("Opções", () => game.openPage("options")),
        install.way && act("Instalar no aparelho", () => (install.way === "prompt" ? install.ask() : game.openPage("install"))),
        quit && act("Sair", quit),
      ),
      h("footer", {}, ...CREDITS.map(([work, authors]) => h("p", {}, h("strong", {}, `${work}: `), authors))),
    );

  /** O que cada lado escolheu: o índice da civilização ou `RANDOM`. */
  const sides = () => {
    const { setup, drawn } = game;
    return { player: drawn.player ? RANDOM : setup.player, enemy: drawn.enemy ? RANDOM : setup.enemy };
  };

  /** Escolha dos impérios; um nunca é igual ao outro. */
  function empires(rival: string): HTMLElement[] {
    const chosen = sides();
    const options = [RANDOM, ...alphabetical()];
    const side = (label: string, key: "player" | "enemy", other: "player" | "enemy") => [
      nationStepper(label, options, chosen[key], chosen[other], (index) => {
        game.drawn[key] = index === RANDOM;
        if (index !== RANDOM) game.setup[key] = index;
      }),
      h("p.note.bonus", {}, chosen[key] === RANDOM ? "Sorteada quando a partida começar." : `${game.data.nations[chosen[key]].summary}.`),
    ];
    return [...side("Você", "player", "enemy"), ...side(rival, "enemy", "player")];
  }

  /** Na campanha só há um lado a escolher; a escolha não pode deixar os dois impérios iguais em Nova Partida. */
  function campaignEmpire(): HTMLElement {
    const { setup } = game;
    const choose = (index: number) => {
      if (index === setup.enemy) setup.enemy = setup.player;
      setup.player = index;
    };
    return nationStepper("Império", alphabetical(), setup.player, RANDOM, choose);
  }

  function battlefield(): HTMLElement {
    const { setup, data } = game;
    return h("section", {},
        h("h2", {}, "O campo de batalha"),
        h("div.chart", {},
          h("figure", {}, mapChart()),
          h("div.maps", {}, ...data.maps.map((m) =>
            act(m.label, change(() => (setup.map = m.id)), { active: m.id === setup.map }))),
        ),
        h("p.note", {}, data.maps.find((m) => m.id === setup.map)!.summary),
        h("div.sizes", {}, ...data.mapSizes.map((s) =>
          act(s.label, change(() => (setup.size = s.id)), { active: s.id === setup.size, note: `${s.tiles} × ${s.tiles}` }))),
        act("Sortear outro terreno", change(() => (setup.seed = 1 + Math.floor(Math.random() * 99_999))),
          { note: `Semente ${setup.seed}` }),
    );
  }

  function newMatch(): HTMLElement {
    const { setup, data } = game;
    const difficulty = data.difficulties.findIndex((d) => d.id === setup.ai);
    return h("div.card.paper.playbill", {},
      h("header", {}, h("h1", {}, "Nova Partida")),
      h("section", {},
        h("h2", {}, "Os impérios"),
        ...empires("Rival"),
        stepper("Dificuldade", data.difficulties[difficulty].label, (by) => {
          setup.ai = data.difficulties[cycle(difficulty, by, data.difficulties.length)].id;
        }),
        act("Iniciar partida", () => game.startMatch(), { primary: true }),
        game.hasSave && act("Carregar partida salva", () => game.load(), { hotkey: "F9" }),
        back(),
      ),
      battlefield(),
    );
  }

  function conquest(): HTMLElement {
    const c = game.campaign;
    return h("div.card.paper", {},
      h("h1", {}, "Conquista do Mundo"),
      h("p", {}, "Tome as províncias vizinhas, uma batalha por vez, até unificar o império."),
      c && act("Continuar campanha", () => game.openCampaign(), {
        primary: true,
        note: `${game.nation(c.nation)?.name}, turno ${c.turn}, ${c.owned} de ${c.provinces.length} províncias`,
      }),
      h("h2", {}, c ? "Ou comece outra" : "Seu império"),
      campaignEmpire(),
      h("p.note", {}, `${game.data.nations[game.setup.player].summary}.`),
      act("Nova campanha", () => game.newCampaign(), { primary: !c }),
      back(),
    );
  }

  function network(): HTMLElement {
    if (!net) {
      return h("div.card.paper", {},
        h("h1", {}, "Jogar em Rede"),
        h("p", {}, "O jogo em rede só está disponível no aplicativo desktop."),
        back(),
      );
    }
    const address = h("input", {
      value: game.joinAddress, spellcheck: false, ariaLabel: "Endereço do anfitrião",
      oninput: () => void (game.joinAddress = address.value.trim()),
    });
    return h("div.card.paper.playbill", {},
      h("header", {}, h("h1", {}, "Jogar em Rede")),
      h("section", {},
        h("h2", {}, "Criar uma partida"),
        ...empires("Oponente"),
        act("Hospedar", () => game.hostMatch(), { primary: true }),
        h("h2", {}, "Entrar numa partida"),
        h("p.note", {}, "Quem hospeda escolhe os impérios e o mapa. Informe o endereço dele."),
        h("div.net", {}, address, act("Conectar", () => game.joinMatch(), { primary: true })),
        back(),
      ),
      battlefield(),
    );
  }

  function volume(label: string, channel: VolumeChannel): HTMLElement {
    const shown = h("output");
    const slider = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(game.volumes[channel]) });
    const show = () => {
      shown.textContent = `${slider.value}%`;
      slider.style.setProperty("--level", shown.textContent);
    };
    slider.oninput = () => {
      game.setVolume(channel, slider.valueAsNumber);
      show();
    };
    // A música já está tocando; dos outros, uma amostra ao soltar o controle.
    slider.onchange = () => game.previewVolume(channel);
    show();
    return h("label.volume", {}, h("span", {}, label), slider, shown);
  }

  /** A mesma tela no menu principal e na pausa. */
  const options = () =>
    h("div.card.paper", {},
      h("h1", {}, "Opções"),
      act(`Som: ${game.muted ? "desligado" : "ligado"}`, () => game.toggleMute(), { hotkey: "M", note: "Efeitos e música" }),
      musicSwitch(),
      h("h2", {}, "Volume"),
      volume("Música", "music"),
      volume("Construções", "buildings"),
      volume("Unidades", "units"),
      h("p.note", {}, "Cliques e avisos seguem o volume das construções."),
      act(`Grade do mapa: ${game.showGrid ? "visível" : "oculta"}`, () => game.toggleGrid(),
        touchScreen ? {} : { note: "Na partida, a tecla Q faz o mesmo" }),
      h("p.note", {}, "Suas escolhas ficam guardadas para a próxima vez."),
      back(),
    );

  /** No iPhone e no iPad só o Safari instala, e só pelo menu Compartilhar. */
  const installSteps = () =>
    h("div.card.paper", {},
      h("h1", {}, "Instalar no aparelho"),
      h("p", {}, "O jogo vira um aplicativo na Tela de Início, em tela cheia, e abre até sem internet."),
      h("ol", {},
        h("li", {}, "Abra esta página no Safari."),
        h("li", {}, "Toque em Compartilhar, o quadrado com a seta para cima. Se ele não aparecer, toque antes em ••• ao lado do endereço."),
        h("li", {}, "Escolha Adicionar à Tela de Início. Se houver a opção Abrir como App da Web, deixe-a ligada."),
        h("li", {}, "Toque em Adicionar e abra o jogo pelo ícone novo."),
      ),
      h("p.note", {}, "As partidas salvas aqui no navegador não passam para o aplicativo."),
      back(),
    );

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
      musicSwitch(),
      act("Opções", () => game.openPage("options")),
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
            hint("Clique numa província vizinha, em vermelho, para invadir.")),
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
      const overVideo = game.mode === "menu" || game.mode === "lobby";
      backdrop.show(overVideo);
      root.classList.toggle("over-video", overVideo);
      if (root.hidden) return void root.replaceChildren();
      const pages = { main: mainMenu, match: newMatch, conquest, net: network, options, install: installSteps };
      const screens = { menu: pages[game.menuPage], lobby, paused: game.menuPage === "options" ? options : pause, campaign };
      // Redesenhar não pode tirar o foco de quem navega pelo teclado; numa tela nova, ele vai ao primeiro botão.
      const controls = () => root.querySelectorAll<HTMLElement>("button, select, input");
      const focused = [...controls()].indexOf(document.activeElement as HTMLElement);
      const newPage = `${game.mode}:${game.menuPage}`;
      root.replaceChildren(screens[game.mode as keyof typeof screens]());
      if (focused >= 0) controls()[newPage === page ? focused : 0]?.focus();
      if (newPage !== page) root.scrollTo(0, 0);
      page = newPage;
    },
  };
}
