// Menu principal e suas telas, sala do multiplayer, pausa e mapa da campanha.

import { CHART_COLORS } from "./climate";
import { button, h } from "./dom";
import { mapKey, NET_PORT, type Game, type MapTab, type SavedMap, type VolumeChannel } from "./game";
import { install } from "./install";
import { LESSON_GROUPS } from "./lessons";
import logo from "./logo.svg";
import battle from "./menu-battle.webm";
import { media } from "./media";
import { net, quit } from "./platform";
import { hint, touchScreen } from "./touch";
import type { ByteRgb, Level, MapKind } from "./types";
import studio from "./united-gamers.svg";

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

/** Quem assina os commits do repositório. Ao entrar alguém novo, acrescente o nome aqui, sem o e-mail: o jogo é público. */
const PROGRAMMERS = ["Sergio Lisan"];
const REPOSITORY = "github.com/sergioelisan/rise_of_empires";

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

  /** Lista de civilizações, com a cor da escolhida. `taken` são as dos outros lados, que não se podem repetir. */
  function nationList(label: string, options: number[], chosen: number, taken: number[], choose: (index: number) => void): HTMLElement {
    const list = h("select", {
      ariaLabel: label,
      onchange: () => {
        game.playSound("click");
        choose(Number(list.value));
        game.uiVersion++;
      },
    }, ...options.map((i) => h("option", { value: String(i), disabled: i !== RANDOM && taken.includes(i), selected: i === chosen },
      game.data.nations[i]?.name ?? "Aleatória")));
    list.style.setProperty("--nation", colorOf(chosen));
    return list;
  }
  const alphabetical = () => {
    const { nations } = game.data;
    return nations.map((_, i) => i).sort((a, b) => nations[a].name.localeCompare(nations[b].name, "pt-BR"));
  };
  /** Lista com setas, que pulam as civilizações dos outros lados. */
  function nationStepper(label: string, options: number[], chosen: number, taken: number[], choose: (index: number) => void): HTMLElement {
    return stepper(label, nationList(label, options, chosen, taken, choose), (by) => {
      let at = options.indexOf(chosen);
      do at = cycle(at, by, options.length); while (options[at] !== RANDOM && taken.includes(options[at]));
      choose(options[at]);
    });
  }
  const cycle = (index: number, by: number, count: number) => (index + by + count) % count;

  /** Prévia do mapa escolhido, em tons de carta antiga, com as capitais marcadas. */
  function mapChart(chosen: number[]): HTMLCanvasElement {
    const wanted = `${chosen}:${mapKey(game.setup)}`;
    // Gerar um mapa imenso demora: o menu é redesenhado a cada clique, mas a prévia só se o mapa mudar.
    if (chart?.key !== wanted) chart = { key: wanted, canvas: drawChart(chosen) };
    return chart.canvas;
  }

  function drawChart(chosen: number[]): HTMLCanvasElement {
    const preview = game.mapPreview(chosen.length);
    const chartColors = CHART_COLORS[game.data.maps.find((m) => m.id === game.setup.map)?.climate ?? "Temperate"];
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
      image.data.set([...(coast ? COAST_COLOR : chartColors[Number(tiles[i])]), 255], i * 4);
    }
    context.putImageData(image, 0, 0);
    const colors = chosen.map(colorOf);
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
        act("Tutorial", () => game.openPage("tutorial")),
        act("Conquista do Mundo", () => game.openConquest()),
        act("Jogar em Rede", () => game.openPage("net")),
        // Na mesma linha, para os créditos do rodapé não saírem da tela.
        h("div.pair", {}, act("Opções", () => game.openPage("options")), act("Sobre", () => game.openPage("about"))),
        install.way && act("Instalar no aparelho", () => (install.way === "prompt" ? install.ask() : game.openPage("install"))),
        quit && act("Sair", quit),
      ),
      h("footer", {}, ...CREDITS.map(([work, authors]) => h("p", {}, h("strong", {}, `${work}: `), authors))),
    );

  function tutorial(): HTMLElement {
    const total = LESSON_GROUPS.reduce((sum, g) => sum + g.lessons.length, 0);
    const done = LESSON_GROUPS.flatMap((g) => g.lessons).filter((l) => game.lessonsDone.has(l.id)).length;
    const next = LESSON_GROUPS.flatMap((g) => g.lessons).find((l) => !game.lessonsDone.has(l.id));
    return h("div.card.paper.tutorial", {},
      h("header", {},
        h("h1", {}, "Tutorial"),
        h("p", {}, "Cada lição abre uma partida preparada. Faça na ordem ou escolha a que quiser."),
        done > 0 && h("p.note", {}, `${done} de ${total} concluídas`),
      ),
      ...LESSON_GROUPS.map(({ title, lessons }, group) => h("section", {},
        h("h2", {}, title),
        ...lessons.map((l) => {
          const element = act(l.name, () => game.startLesson(l.id), {
            note: l.summary, primary: l === next, badge: game.lessonsDone.has(l.id) ? "✓" : undefined,
          });
          if (game.lessonsDone.has(l.id)) element.ariaLabel = `${l.name}, concluída`;
          return element;
        }),
        group === LESSON_GROUPS.length - 1 && back(),
      )),
    );
  }

  /** O que cada lado escolheu, o jogador primeiro: o índice da civilização ou `RANDOM`. */
  const sides = (opponents: number) => {
    const { setup, drawn } = game;
    const rivals = Array.from({ length: opponents }, (_, i) => (drawn.enemies[i] ? RANDOM : setup.enemies[i]));
    return [drawn.player ? RANDOM : setup.player, ...rivals];
  };

  /** Escolha dos impérios, que nunca se repetem. `count` é a linha com o número de oponentes. */
  function empires(rival: string, chosen: number[], count?: HTMLElement): (HTMLElement | undefined)[] {
    const options = [RANDOM, ...alphabetical()];
    const choose = (side: number) => (index: number) => {
      const { setup, drawn } = game;
      if (side === 0) {
        drawn.player = index === RANDOM;
        if (index !== RANDOM) setup.player = index;
      } else {
        drawn.enemies[side - 1] = index === RANDOM;
        if (index !== RANDOM) setup.enemies[side - 1] = index;
      }
    };
    const others = (side: number) => chosen.filter((_, i) => i !== side);
    const side = (label: string, i: number) => [
      nationStepper(label, options, chosen[i], others(i), choose(i)),
      h("p.note.bonus", {}, chosen[i] === RANDOM ? "Sorteada quando a partida começar." : `${game.data.nations[chosen[i]].summary}.`),
    ];
    // Com vários rivais, só as listas, para todos caberem na tela.
    const rivals = chosen.length === 2 ? side(rival, 1) : [h("div.rivals", {}, ...chosen.slice(1).map((nation, i) =>
      nationList(`${rival} ${i + 1}`, options, nation, others(i + 1), choose(i + 1))))];
    return [...side("Você", 0), count, ...rivals];
  }

  /** Quantos oponentes enfrentar, até o que o mapa comporta. */
  function opponents(): HTMLElement {
    const { opponents: chosen, maxOpponents: most, data, setup } = game;
    const size = data.mapSizes.find((s) => s.id === setup.size)!.label.toLowerCase();
    return h("div.opponents", {},
      stepper("Oponentes", `${chosen}`, (by) => void (setup.opponents = cycle(chosen - 1, by, most) + 1)),
      h("p.note", {}, `Até ${most} no mapa ${size}. ${chosen > 1 ? "Todos lutam contra todos." : ""}`),
    );
  }

  /** Na campanha só há um lado a escolher; a escolha não pode deixar os dois impérios iguais em Nova Partida. */
  function campaignEmpire(): HTMLElement {
    const { setup } = game;
    const choose = (index: number) => {
      if (index === setup.enemies[0]) setup.enemies[0] = setup.player;
      setup.player = index;
    };
    return nationStepper("Império", alphabetical(), setup.player, [], choose);
  }

  /** O último mapa escolhido em cada aba, para voltar a ele. */
  const lastMap: Record<"preset" | "random", MapKind> = { preset: "GreatPlain", random: "Plains" };

  function openTab(tab: MapTab): void {
    const { setup } = game;
    lastMap[game.presetMap ? "preset" : "random"] = setup.map;
    game.mapTab = tab;
    if (tab === "saved") {
      // Já mostra um da lista, e não um mapa que não está nela.
      const current = game.savedMaps.some((m) => mapKey(m) === mapKey(setup));
      if (!current && game.savedMaps.length) useMap(game.savedMaps[0]);
    } else setup.map = lastMap[tab];
  }

  function useMap({ map, size, seed, options, opponents }: SavedMap): void {
    Object.assign(game.setup, { map, size, seed, options: { ...options }, opponents });
  }

  const LEVELS: Level[] = ["Low", "Normal", "High"];
  /** O que se diz de cada opção que não está no normal. */
  const RESOURCE_WORDS = {
    water: { Low: "pouca água", High: "muita água" }, wood: { Low: "pouca madeira", High: "muita madeira" },
    iron: { Low: "pouco ferro", High: "muito ferro" },
  };
  const describe = ({ size, seed, options: o }: SavedMap) => [
    game.data.mapSizes.find((s) => s.id === size)?.label, `semente ${seed}`,
    ...(["water", "wood", "iron"] as const).flatMap((k) => (o[k] === "Normal" ? [] : RESOURCE_WORDS[k][o[k]])),
    o.islands ? "ilhas" : o.ocean && "oceano em volta",
  ].filter(Boolean).join(", ");

  /** Opções avançadas dos mapas aleatórios. */
  function mapOptions(): HTMLElement {
    const { options } = game.setup;
    const level = (label: string, key: "water" | "wood" | "iron", names: [string, string, string]) => {
      const at = LEVELS.indexOf(options[key]);
      return stepper(label, names[at], (by) => void (options[key] = LEVELS[cycle(at, by, LEVELS.length)]));
    };
    const toggle = (label: string, key: "ocean" | "islands", note: string, disabled = false) =>
      act(`${label}: ${options[key] ? "sim" : "não"}`, change(() => (options[key] = !options[key])), { active: options[key], note, disabled });
    return h("div.options", {},
      level("Água", "water", ["Pouca", "Normal", "Muita"]),
      level("Madeira", "wood", ["Escassa", "Normal", "Abundante"]),
      level("Ferro", "iron", ["Escasso", "Normal", "Abundante"]),
      h("div.pair", {},
        toggle("Ilhas", "islands", "Cada império na sua"),
        toggle("Oceano em volta", "ocean", options.islands ? "As ilhas já têm" : "Cerca todo o mapa", options.islands)),
    );
  }

  function battlefield(chosen: number[]): HTMLElement {
    const { setup, data, mapTab: tab } = game;
    const saved: SavedMap = { ...setup, opponents: chosen.length - 1 };
    const isSaved = game.isSaved(saved);
    const tabs: [MapTab, string][] = [["preset", "Pré-definidos"], ["random", "Aleatórios"], ["saved", "Salvos"]];
    const chooseMap = (preset: boolean) => data.maps.filter((m) => Boolean(m.preset) === preset).map((m) =>
      act(m.label, change(() => (setup.map = m.id)), { active: m.id === setup.map }));
    const savedList = game.savedMaps.map((m) => h("div.saved", {},
      act(data.maps.find((d) => d.id === m.map)?.label ?? m.map, change(() => useMap(m)), { active: mapKey(m) === mapKey(setup), note: describe(m) }),
      Object.assign(act("×", () => game.toggleSavedMap(m)), { ariaLabel: `Tirar ${describe(m)} dos salvos`, title: "Tirar dos salvos" })));
    const list = tab === "saved" ? savedList : chooseMap(tab === "preset");
    return h("section", {},
        h("h2", {}, "O campo de batalha"),
        h("div.tabs", {}, ...tabs.map(([id, label]) => act(label, change(() => openTab(id)), { active: id === tab }))),
        tab === "saved" && !savedList.length
          ? h("p.note.empty", {}, "Nenhum mapa salvo ainda. Gostou de um mapa aleatório? Salve-o aqui, na aba Aleatórios, ou na pausa da partida.")
          : h("div.chart", {}, h("figure", {}, mapChart(chosen)), h(`div.maps${tab === "saved" ? ".many" : ""}`, {}, ...list)),
        h("p.note", {}, data.maps.find((m) => m.id === setup.map)!.summary),
        tab !== "saved" && h("div.sizes", {}, ...data.mapSizes.map((s) =>
          act(s.label, change(() => (setup.size = s.id)), { active: s.id === setup.size, note: `${s.tiles} × ${s.tiles}` }))),
        tab === "preset" && h("p.note", {}, "Sempre o mesmo mapa: as capitais, as matas e as montanhas ficam nos mesmos lugares."),
        tab === "random" && h("div.pair", {},
          act("Sortear outro", change(() => (setup.seed = 1 + Math.floor(Math.random() * 99_999))), { note: `Semente ${setup.seed}` }),
          act(isSaved ? "Mapa salvo" : "Salvar mapa", () => game.toggleSavedMap(saved), { active: isSaved, note: isSaved ? "Tirar dos salvos" : "Para jogar nele de novo" })),
        tab === "random" && act(`Opções avançadas ${game.advanced ? "▴" : "▾"}`, change(() => (game.advanced = !game.advanced))),
        tab === "random" && game.advanced && mapOptions(),
    );
  }

  function newMatch(): HTMLElement {
    const { setup, data } = game;
    const difficulty = data.difficulties.findIndex((d) => d.id === setup.ai);
    game.settleRivals();
    const chosen = sides(game.opponents);
    return h("div.card.paper.playbill", {},
      h("header", {}, h("h1", {}, "Nova Partida")),
      h("section", {},
        h("h2", {}, "Os impérios"),
        ...empires("Rival", chosen, opponents()),
        stepper("Dificuldade", data.difficulties[difficulty].label, (by) => {
          setup.ai = data.difficulties[cycle(difficulty, by, data.difficulties.length)].id;
        }),
        act("Iniciar partida", () => game.startMatch(), { primary: true }),
        game.hasSave && act("Carregar partida salva", () => game.load(), { hotkey: "F9" }),
        back(),
      ),
      battlefield(chosen),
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
    game.settleRivals(1);
    const chosen = sides(1);
    return h("div.card.paper.playbill", {},
      h("header", {}, h("h1", {}, "Jogar em Rede")),
      h("section", {},
        h("h2", {}, "Criar uma partida"),
        ...empires("Oponente", chosen),
        act("Hospedar", () => game.hostMatch(), { primary: true }),
        h("h2", {}, "Entrar numa partida"),
        h("p.note", {}, "Quem hospeda escolhe os impérios e o mapa. Informe o endereço dele."),
        h("div.net", {}, address, act("Conectar", () => game.joinMatch(), { primary: true })),
        back(),
      ),
      battlefield(chosen),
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

  const about = () =>
    h("div.card.paper.about", {},
      h("h1", {}, "Sobre"),
      h("p", {}, "Rise of Empires é uma produção da"),
      h("img", { src: studio, alt: "United Gamers of America" }),
      h("h2", {}, "Programação"),
      h("ul", {}, ...PROGRAMMERS.map((name) => h("li", {}, name))),
      h("p.note", {}, `Código aberto, sob a licença MIT, em ${REPOSITORY}`),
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
      ...(game.lesson ? [act("Recomeçar a lição", () => game.startLesson(game.lesson!.id))] : [
        act("Salvar partida", () => game.save(), { hotkey: "F5" }),
        game.hasSave && act("Carregar partida salva", () => game.load(), { hotkey: "F9" }),
      ]),
      musicSwitch(),
      game.playedMap && act(game.isSaved(game.playedMap) ? "Mapa salvo" : "Salvar este mapa", () => game.toggleSavedMap(game.playedMap!), {
        active: game.isSaved(game.playedMap), note: "Para jogar nele de novo, em Nova Partida",
      }),
      act("Opções", () => game.openPage("options")),
      act(game.lesson ? "Voltar às lições" : "Voltar ao menu principal", () => game.returnToMenu()),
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
      const pages = { main: mainMenu, tutorial, match: newMatch, conquest, net: network, options, install: installSteps, about };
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
