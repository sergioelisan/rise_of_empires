// Barras, gaveta de pesquisas e maravilhas, dicas e avisos da partida.

import { button, h, setText, tips } from "./dom";
import type { CommandMode, Game } from "./game";
import { iconUrl } from "./icons";
import type { Building, BuildingDef, HudInfo, ResourceKey, Resources, Unit, UnitDef } from "./types";

const RESOURCES: [ResourceKey, string, string][] = [
  ["food", "Alim", "Alimento"], ["wood", "Mad", "Madeira"], ["metal", "Fer", "Ferro"],
  ["wealth", "Riq", "Riqueza"], ["knowledge", "Con", "Conhecimento"],
];
const FORMATIONS = { Box: "Caixa", Line: "Linha", Wedge: "Cunha" } as const;
const BRANCHES = { Military: "Militar", Civic: "Cívico", Commerce: "Comércio", Science: "Ciência" };
const MODE_HINTS: Record<CommandMode, string> = {
  default: "",
  move: "Modo mover: clique esquerdo no destino no mapa.",
  attack: "Modo atacar: clique esquerdo no inimigo ou no terreno.",
  repair: "Modo reformar: clique esquerdo numa construção aliada danificada.",
};

const shortCost = (cost: Resources) =>
  RESOURCES.filter(([key]) => cost[key] > 0).map(([key, label]) => `${cost[key]} ${label}`).join(" ") || "grátis";
const canAfford = (have: Resources, cost: Resources) => RESOURCES.every(([key]) => have[key] >= cost[key]);

export function createHud(game: Game, ui: HTMLElement) {
  const click = (action: () => void) => () => {
    action();
    game.playSound("click");
  };
  const toggleDrawer = (drawer: "tech" | "wonders") =>
    click(() => (game.drawer = game.drawer === drawer ? null : drawer));

  // --- Estrutura fixa ---

  const info = h("div.info");
  const amounts = RESOURCES.map(([key, , name]) => {
    const text = h("span");
    return { key, text, pill: h("div.pill", { title: name }, h("img", { src: iconUrl(key), alt: name }), text) };
  });
  const cap = h("span");
  const top = h("header.hud-top", {},
    h("div.row", {}, info, h("div.buttons", {},
      button("[T] Pesquisas", toggleDrawer("tech")),
      button("[W] Maravilhas", toggleDrawer("wonders"), { icon: iconUrl("wonder") }),
      button("[F] Névoa", click(() => (game.showFog = !game.showFog))),
      button("[M] Som", () => game.toggleMute()),
      button("[H] Capital", click(() => game.focusCity(true))),
      button("[E] Inimigo", click(() => game.focusCity(false))),
      button("[F5] Salvar", () => void game.save()),
      button("Menu", click(() => game.setMode("paused"))),
    )),
    h("div.row.resources", {}, ...amounts.map((a) => a.pill), cap),
  );
  const selection = h("div.selection");
  const actions = h("div.actions");
  const bottom = h("footer.hud-bottom", {}, selection, actions);
  const drawer = h("aside.drawer");
  const tipTitle = h("strong");
  const tipBody = h("p");
  const tip = h("div.tip", {}, tipTitle, tipBody);
  const victory = h("div.victory");
  const finish = button("", () => game.finishBattle(), { primary: true });
  const messages = h("div.messages", {}, victory, finish);
  const toast = h("div.toast", { role: "status" });
  ui.append(top, bottom, drawer, tip, messages, toast);

  // --- Textos ---

  const unitName = (def: UnitDef, age: number) => {
    const era = game.data.ages[age];
    if (def.nationOnly || !era) return def.name;
    switch (def.class) {
      case "Infantry": return era.infantryTitle;
      case "Archer": return era.archerTitle;
      case "Cavalry": return era.cavalryTitle;
      case "Siege": return era.siegeTitle;
      case "Air": return age >= 3 ? "Biplano" : def.name;
      default: return def.name;
    }
  };
  const buildingName = (kind: string, wonder: string | null) =>
    game.data.wonders.find((w) => w.id === wonder)?.name ??
    game.data.buildings.find((b) => b.id === kind)?.name ?? kind;
  const selectedUnits = () => game.selectedUnits.map((id) => game.unit(id)).filter((u) => u !== undefined);

  function opponentText(): string {
    if (game.net?.active) {
      const role = game.net.host ? "anfitrião" : "convidado";
      return `Multiplayer (${role}) turno ${game.net.turn}${game.net.desync ? " DESSINCRONIZADO!" : ""}`;
    }
    const enemy = game.snap.players.find((p) => p.id !== game.localPlayer);
    return enemy ? `vs ${game.nation(enemy.nation)?.name} [IA ${enemy.ai ?? "Passiva"}]` : "";
  }

  function updateTop(): void {
    const { me, snap, localPlayer } = game;
    const cities = snap.cities.filter((c) => c.owner === localPlayer).length;
    const units = snap.units.filter((u) => u.owner === localPlayer).length;
    setText(info, [
      `${game.nation(me.nation)?.name} (${game.data.ages[me.age]?.name})`,
      opponentText(),
      `Cidades: ${cities}  Unidades: ${units}  Pesquisas: ${me.techs.length}  Maravilhas: ${me.wonders.length}`,
      `Névoa: ${game.showFog ? "sim" : "não"}  Som: ${game.muted ? "não" : "sim"}`,
    ].join("  |  "));
    for (const { key, text } of amounts) setText(text, `${me.resources[key]} (+${me.rates[key]})`);
    setText(cap, `[Limite de coleta: +${me.commerceCap}/min]`);
  }

  function selectionText(): string {
    const { placing } = game;
    if (placing) {
      const camp = placing.kind === "lumber_camp" && game.hoveredTile;
      const slots = camp ? `\nVagas estimadas neste local: ${game.workerSlots("lumber_camp", camp, 2)} lenhador(es).` : "";
      return `Construindo: ${buildingName(placing.kind, placing.wonder)}${slots}\n` +
        "Clique esquerdo no terreno verde para posicionar. Direito ou Esc cancela.";
    }
    if (game.commandMode !== "default") return `${MODE_HINTS[game.commandMode]} Esc cancela.`;
    const units = selectedUnits();
    if (units.length) return unitsText(units);
    const b = game.selectedBuilding !== null && game.building(game.selectedBuilding);
    if (b) return buildingText(b);
    const nation = game.nation(game.me.nation);
    return `Bônus ${nation?.name}: ${nation?.summary}\n` +
      "Passe o mouse nos ícones das edificações para ver função, vagas e limites.";
  }

  function unitsText(units: Unit[]): string {
    const [u] = units;
    const def = game.data.units.find((d) => d.id === u.kind);
    const citizens = units.filter((x) => x.class === "Citizen").length;
    const suffering = units.filter((x) => x.attrition).length;
    const detail = units.length === 1
      ? `${def ? unitName(def, u.tier) : u.kind}  |  HP ${u.hp}/${u.maxHp}  ATQ ${u.attack}  ARM ${u.armor}\nOrdem: ${u.order}`
      : `${units.length} unidades selecionadas (${citizens} cidadãos)  |  Formação: ${FORMATIONS[game.formation]}`;
    return `${detail}\n` + (suffering
      ? `Alerta: ${suffering} unidade(s) sofrendo atrito em solo inimigo!`
      : "Passe o mouse nos ícones para ver detalhes e limites.");
  }

  function buildingText(b: Building): string {
    const city = game.snap.cities.find((c) => c.id === b.city);
    const workers = b.slots ? `  |  Trabalhadores: ${b.workers}/${b.slots}` : "";
    const status = !b.complete
      ? `Em construção ${Math.floor((b.progress * 100) / Math.max(1, b.required))}%`
      : b.queue ? `Treinando: ${b.queue} na fila`
      : b.hp < b.maxHp ? "Danificada (use cidadãos para reformar)" : "Operacional";
    return `${buildingName(b.kind, b.wonder)}${city ? ` (${city.name})` : ""}  |  HP ${b.hp}/${b.maxHp}${workers}\nStatus: ${status}`;
  }

  // --- Botões de ação ---

  function commandButton(label: string, icon: string, mode: CommandMode, body: string) {
    return button(label, click(() => {
      game.placing = null;
      game.commandMode = mode;
    }), { icon: iconUrl(icon), active: game.commandMode === mode, tip: { title: `Ação: ${label}`, body } });
  }

  function trainButtons(b: Building): HTMLElement[] {
    const { me } = game;
    return game.data.units
      .filter((d) => d.trainedAt === b.kind && d.minAge <= me.age && (!d.nationOnly || d.nationOnly === me.nation))
      .map((d) => {
        const name = unitName(d, me.age);
        return button(`${d.nationOnly ? "★ " : ""}${name} (${shortCost(d.cost)})`, () => {
          game.issue({ TrainUnit: { owner: game.localPlayer, building: b.id, unitKind: d.id } });
          game.playSound("order");
        }, {
          icon: iconUrl(d.class === "Citizen" ? "build" : "attack"),
          tip: {
            title: `Treinar ${name}`,
            body: `HP: ${d.hp}  |  Ataque: ${d.attack}  |  Armadura: ${d.armor}\nCusto: ${shortCost(d.cost)}`,
          },
        });
      });
  }

  function buildButton(def: BuildingDef, hud: HudInfo): HTMLElement {
    const { owned, limit } = hud.buildings[def.id] ?? { owned: 0, limit: null };
    const workers = def.id === "lumber_camp"
      ? "Trabalhadores: 1 a 5 (conforme o tamanho da mata próxima)"
      : def.maxWorkers > 0 ? `Trabalhadores: até ${def.maxWorkers} cidadão(s)`
      : "Trabalhadores: nenhum (estrutura militar ou cívica)";
    const lines = [def.description, workers];
    if (def.maxPerCity !== null && limit !== null) {
      lines.push(`Limite: ${def.maxPerCity} por cidade (atual: ${owned}/${limit}; funde mais cidades para ampliar)`);
    }
    if (def.requiresShore) lines.push("Requisito: construir em costa próxima à água.");
    return button(`${def.name}${limit === null ? "" : ` [${owned}/${limit}]`}`, () => {
      game.commandMode = "default";
      game.placing = { kind: def.id, wonder: null };
      game.playSound("build");
    }, {
      icon: iconUrl(def.id),
      active: game.placing?.kind === def.id,
      disabled: (limit !== null && owned >= limit) || !canAfford(game.me.resources, def.cost),
      tip: { title: `${def.name}  (${shortCost(def.cost)})`, body: lines.join("\n") },
    });
  }

  function actionButtons(hud: HudInfo): HTMLElement[] {
    const b = game.selectedBuilding !== null && game.building(game.selectedBuilding);
    if (b) return trainButtons(b);
    const units = selectedUnits();
    const hasCitizen = units.some((u) => u.class === "Citizen");
    const buttons: HTMLElement[] = [];
    if (units.length) {
      buttons.push(commandButton("Mover", "move", "move",
        "Marcha em formação até o local clicado. O clique direito faz o mesmo."));
    }
    if (units.some((u) => u.class !== "Citizen")) {
      buttons.push(commandButton("Atacar", "attack", "attack",
        "Ataca uma unidade ou construção inimiga. O clique direito no alvo faz o mesmo."));
      for (const [id, label] of Object.entries(FORMATIONS) as [keyof typeof FORMATIONS, string][]) {
        buttons.push(button(label, () => {
          game.setFormation(id);
          game.playSound("order");
        }, {
          active: game.formation === id,
          tip: { title: `Formação: ${label}`, body: "Define como o grupo se organiza ao marchar até o destino." },
        }));
      }
    }
    if (hasCitizen) {
      buttons.push(commandButton("Reformar", "repair", "repair",
        "Envia os cidadãos selecionados para reparar uma construção aliada ou concluir uma obra."));
    }
    if (hasCitizen || !units.length) {
      buttons.push(...game.data.buildings.filter((d) => !d.isWonder && d.minAge <= game.me.age)
        .map((d) => buildButton(d, hud)));
    }
    return buttons;
  }

  // --- Gaveta ---

  function techPanel(hud: HudInfo): HTMLElement[] {
    const { me, data } = game;
    const next = data.ages[me.age + 1];
    const cost = hud.ageCost ?? next?.cost;
    const issue = (command: Parameters<Game["issue"]>[0]) => click(() => game.issue(command));
    return [
      h("h2", {}, "Pesquisas e eras"),
      next
        ? button(`Avançar para ${next.name} (requer ${next.requiredTechs} pesquisas | ${shortCost(cost!)})`,
            issue({ AdvanceAge: { owner: game.localPlayer } }), { disabled: !hud.canAdvance, primary: hud.canAdvance })
        : h("p.good", {}, "Era máxima alcançada!"),
      ...Object.entries(BRANCHES).flatMap(([branch, title]) => [
        h("h3", {}, title),
        ...data.techs.filter((t) => t.branch === branch).map((t) => {
          const done = me.techs.includes(t.id);
          const state = hud.techs[t.id];
          const detail = done ? "" : ` | ${shortCost(state?.cost ?? t.cost)}`;
          return button(`${done ? "✓ " : ""}${t.name} (Era ${t.minAge + 1}${detail})`,
            issue({ ResearchTech: { owner: game.localPlayer, techId: t.id } }),
            { icon: iconUrl("knowledge"), disabled: !state?.can });
        }),
      ]),
    ];
  }

  function wonderPanel(hud: HudInfo): HTMLElement[] {
    return [
      h("h2", {}, "Maravilhas do mundo (únicas por partida)"),
      ...game.data.wonders.map((w) => {
        const { claimed, cost } = hud.wonders[w.id] ?? { claimed: false, cost: w.cost };
        const locked = game.me.age < w.minAge;
        const status = claimed ? " [já construída]" : locked ? " [era bloqueada]" : "";
        return button(`${w.name}${status} (Era ${w.minAge + 1} | ${shortCost(cost)})\n${w.summary}`, () => {
          game.commandMode = "default";
          game.placing = { kind: "wonder", wonder: w.id };
          game.drawer = null;
          game.playSound("build");
        }, { icon: iconUrl("wonder"), disabled: claimed || locked || !canAfford(game.me.resources, cost) });
      }),
    ];
  }

  // --- Atualização ---

  let hud: HudInfo | null = null;
  let hudKey = "";
  let actionKey = "";
  let drawerKey = "";

  function updatePanels(): void {
    // Custos e limites mudam devagar: consulta a simulação quatro vezes por segundo.
    const key = `${game.worldId}:${game.localPlayer}:${Math.floor(game.snap.tick / 5)}:${game.me.age}`;
    if (key !== hudKey || !hud) {
      hudKey = key;
      hud = game.hudInfo();
    }
    const affordable = [...game.data.buildings, ...game.data.wonders]
      .map((d) => Number(canAfford(game.me.resources, d.cost))).join("");
    const classes = new Set(selectedUnits().map((u) => u.class === "Citizen"));
    const newActionKey = JSON.stringify([
      game.worldId, game.selectedBuilding, [...classes], game.me.age, game.formation, game.commandMode,
      game.placing, hud.buildings, affordable,
    ]);
    if (newActionKey !== actionKey) {
      actionKey = newActionKey;
      actions.replaceChildren(...actionButtons(hud));
    }
    drawer.hidden = game.drawer === null;
    if (!game.drawer) drawerKey = "";
    else {
      const newKey = JSON.stringify([
        game.worldId, game.drawer, game.me.age, game.me.techs, affordable, hud.canAdvance, hud.ageCost, hud.techs, hud.wonders,
      ]);
      if (newKey !== drawerKey) {
        drawerKey = newKey;
        drawer.replaceChildren(...(game.drawer === "tech" ? techPanel(hud) : wonderPanel(hud)));
      }
    }
  }

  function updateMessages(): void {
    const winner = game.mode === "playing" || game.mode === "paused" ? game.snap.winner : null;
    messages.hidden = winner === null;
    if (winner === null) return;
    const name = game.playerNation(winner)?.name;
    const won = winner === game.localPlayer;
    setText(victory, won
      ? `Vitória de ${name}! Todas as cidades inimigas foram conquistadas.`
      : `Derrota! ${name} conquistou seu império.`);
    finish.hidden = game.campaign?.battle == null || game.mode !== "playing";
    setText(finish.querySelector("span")!, won ? "Conquistar província e voltar ao mapa" : "Recuar para o mapa da campanha");
  }

  return {
    update(): void {
      const visible = game.mode === "playing" || game.mode === "paused";
      top.hidden = bottom.hidden = !visible;
      if (visible) {
        updateTop();
        updatePanels();
        setText(selection, selectionText());
      } else {
        game.drawer = null;
        drawer.hidden = true;
      }
      updateMessages();
      toast.hidden = game.toast.seconds <= 0;
      if (!toast.hidden) setText(toast, game.toast.text);
      const hovered = visible && actions.querySelector("button:hover");
      const content = hovered && tips.get(hovered);
      tip.hidden = !content;
      if (content) {
        setText(tipTitle, content.title);
        setText(tipBody, content.body);
      }
    },
  };
}
