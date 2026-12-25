// Barras, gaveta de pesquisas e maravilhas, dicas e avisos da partida.

import { button, h, onPress, setText, tips } from "./dom";
import { LIBRARY, type CommandMode, type Game } from "./game";
import { iconUrl } from "./icons";
import type { Building, BuildingDef, HudInfo, QueueItem, ResourceKey, Resources, TechDef, Unit, UnitDef } from "./types";

const RESOURCES: [ResourceKey, string][] = [
  ["food", "Alimento"], ["wood", "Madeira"], ["metal", "Ferro"], ["wealth", "Riqueza"], ["knowledge", "Conhecimento"],
];
const FORMATIONS = { Box: "Caixa", Line: "Linha", Wedge: "Cunha" } as const;
/** Categorias da Biblioteca. A cor de cada uma está em `style.css`, pela classe do ramo. */
const BRANCHES: [TechDef["branch"], string][] = [
  ["Military", "Militares"], ["Civic", "Civis"], ["Commerce", "Econômicas"], ["Science", "Científicas"],
];
const EFFECTS: Record<string, (n: number) => string> = {
  MilitaryAttackPct: (n) => `Ataque das tropas +${n}%`,
  MilitaryHpPct: (n) => `Vida das tropas +${n}%`,
  AttritionReductionPct: (n) => `Tropas sofrem ${n}% menos atrito em solo inimigo`,
  BorderRadiusBonus: (n) => `Alcance das cidades +${n} tiles`,
  EnemyAttritionPct: (n) => `Invasores sofrem ${n}% mais atrito`,
  CommerceCapBonus: (n) => `Limite de coleta +${n}/min`,
  GatherRatePct: (n) => `Coleta de recursos +${n}%`,
  TechDiscountPct: (n) => `Pesquisas e eras ${n}% mais baratas`,
  VisionBonus: (n) => `Visão +${n} tiles`,
  RevealMap: () => "Revela o mapa inteiro",
};
const RESOURCE_NAMES: Record<string, [string, string]> = {
  Food: ["alimento", "fazendas"], Wood: ["madeira", "madeireiras"], Metal: ["ferro", "minas"],
};
const TICKS_PER_SECOND = 20;
const MODE_HINTS: Record<Exclude<CommandMode, "default">, [string, string]> = {
  move: ["Mover", "Clique no destino."],
  attack: ["Atacar", "Clique no inimigo ou no terreno."],
  repair: ["Reformar", "Clique numa construção sua danificada ou em obras."],
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const canAfford = (have: Resources, cost: Resources) => RESOURCES.every(([key]) => have[key] >= cost[key]);

export function createHud(game: Game, ui: HTMLElement, minimap: HTMLElement, selectIdleCitizen: () => void) {
  const click = (action: () => void) => () => {
    action();
    game.playSound("click");
  };
  const toggleWonders = click(() => (game.drawer = game.drawer ? null : "wonders"));

  /** Custo com os ícones dos recursos; o que falta aparece em vermelho. */
  const costChips = (cost: Resources) => {
    const paid = RESOURCES.filter(([key]) => cost[key] > 0);
    return h("span.cost", {}, ...(paid.length ? paid.map(([key, name]) => {
      const chip = h("span.chip", { title: name }, h("img", { src: iconUrl(key), alt: name }), `${cost[key]}`);
      chip.classList.toggle("short", game.me.resources[key] < cost[key]);
      return chip;
    }) : ["grátis"]));
  };

  // --- Estrutura fixa ---

  const crest = h("span.crest");
  const empire = h("strong");
  const realm = h("small");
  const amounts = RESOURCES.map(([key, name]) => {
    const total = h("b");
    const rate = h("small");
    const plaque = h("div.plaque", { title: name }, h("img", { src: iconUrl(key), alt: name }), total, rate);
    return { key, name, total, rate, plaque };
  });
  const cap = h("small.cap", { title: "Limite de coleta por minuto. Funde cidades para aumentar." });
  const top = h("header.hud-top", {},
    h("div.empire", {}, crest, h("div", {}, empire, realm)),
    h("div.ledger", {}, ...amounts.map((a) => a.plaque), cap),
    h("div.buttons", {},
      button("Pesquisas", click(() => game.openLibrary()), { hotkey: "T" }),
      button("Maravilhas", toggleWonders, { hotkey: "W" }),
      button("Salvar", () => void game.save(), { hotkey: "F5" }),
      button("Menu", click(() => game.setMode("paused")), { hotkey: "F10" }),
    ),
  );
  const rival = h("p.rival");
  const fogToggle = button("Névoa", click(() => (game.showFog = !game.showFog)), { hotkey: "F" });
  const soundToggle = button("Som", () => game.toggleMute(), { hotkey: "M" });
  const atlas = h("section.atlas", {}, rival, h("div.frame", {}, minimap), h("div.buttons", {},
    button("Capital", click(() => game.focusCity(true)), { hotkey: "H" }),
    button("Inimigo", click(() => game.focusCity(false)), { hotkey: "E" }),
    fogToggle, soundToggle,
  ));
  // O atalho fica na dica: no botão não há espaço.
  for (const element of atlas.querySelectorAll("button")) {
    element.title = `Tecla ${element.querySelector("kbd")?.textContent}`;
  }
  const selectionTitle = h("h2");
  const selectionBody = h("p");
  const healthText = h("span");
  const health = h("div.health", { title: "Vida" }, healthText);
  const trainQueue = h("div.queue");
  const selection = h("div.selection.paper", {}, selectionTitle, health, selectionBody, trainQueue);
  const actions = h("div.actions");
  const bottom = h("footer.hud-bottom", {}, selection, actions);
  const drawer = h("aside.drawer.paper");
  const tipTitle = h("strong");
  const tipCost = h("div");
  const tipBody = h("p");
  const tip = h("div.tip.paper", {}, tipTitle, tipCost, tipBody);
  const victory = h("div.victory");
  const finish = button("", () => game.finishBattle(), { primary: true });
  const messages = h("div.messages.paper", {}, victory, finish);
  const toast = h("div.toast.paper", { role: "status" });
  const idleCount = h("b");
  const idle = h("button.idle", { type: "button", title: "Cidadãos ociosos: clique (ou tecle .) para ir ao próximo" },
    h("img", { src: iconUrl("citizen"), alt: "Cidadãos ociosos" }), idleCount);
  onPress(idle, selectIdleCitizen);
  const groups = h("nav.groups");
  ui.append(top, bottom, atlas, groups, idle, drawer, tip, messages, toast);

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
  const unitTitle = (kind: string) => {
    const def = game.data.units.find((d) => d.id === kind);
    return def ? unitName(def, game.me.age) : kind;
  };
  /** Fila da construção: unidades em treino ou, na Biblioteca, pesquisas. */
  const yieldText = (pct: number) =>
    `Rendimento ${pct}%${pct > 100 ? " (beneficiado na cidade)" : pct === 100 ? "" : pct > 70 ? " (fora das cidades)" : " (fora do império)"}`;
  /** O que a construção tem a fazer; a demolição passa na frente e para o resto. */
  const workQueue = (b: Building) =>
    [...(b.demolition ? [b.demolition] : []), ...(b.queue.length ? b.queue : b.research)];
  const TASK_NAMES: Record<string, string> = {
    demolish: "Demolição", move: "Mover", attack: "Atacar", wood: "Cortar madeira", metal: "Extrair ferro", build: "Obra",
  };
  const queueTitle = (kind: string) => TASK_NAMES[kind] ?? game.data.buildings.find((d) => d.id === kind)?.name ??
    [...game.data.techs, ...game.data.ages].find((d) => d.id === kind)?.name ?? unitTitle(kind);
  const queueProgress = ([first]: QueueItem[]) =>
    first ? Math.floor(100 * (1 - first.left / Math.max(1, first.total))) : 0;
  const buildingName = (kind: string, wonder: string | null) =>
    game.data.wonders.find((w) => w.id === wonder)?.name ??
    game.data.buildings.find((b) => b.id === kind)?.name ?? kind;
  const selectedUnits = () => game.selectedUnits.map((id) => game.unit(id)).filter((u) => u !== undefined);

  function opponentText(): string {
    if (game.net?.active) {
      const role = game.net.host ? "anfitrião" : "convidado";
      return `Multiplayer, ${role}, turno ${game.net.turn}${game.net.desync ? ". Dessincronizado!" : ""}`;
    }
    const enemy = game.snap.players.find((p) => p.id !== game.localPlayer);
    return enemy ? `Contra ${game.nation(enemy.nation)?.name}, IA ${(enemy.ai ?? "Passiva").toLowerCase()}` : "";
  }

  function updateTop(): void {
    const { me, snap, localPlayer } = game;
    const cities = snap.cities.filter((c) => c.owner === localPlayer).length;
    const units = snap.units.filter((u) => u.owner === localPlayer).length;
    const nation = game.nation(me.nation);
    crest.style.background = `rgb(${nation?.primaryColorRgb.join(" ")})`;
    setText(crest, nation?.name[0] ?? "");
    setText(empire, `${nation?.name}, ${game.data.ages[me.age]?.name}`);
    setText(realm, `${plural(cities, "cidade", "cidades")}, ${plural(units, "unidade", "unidades")}, ` +
      plural(me.techs.length, "pesquisa", "pesquisas"));
    setText(rival, opponentText());
    for (const { key, name, total, rate, plaque } of amounts) {
      const full = me.caps[key] > 0 && me.rates[key] >= me.caps[key];
      plaque.title = `${name}: ${me.rates[key]} de no máximo ${me.caps[key]} por minuto${full ? " (no limite)" : ""}`;
      rate.classList.toggle("full", full);
      setText(total, `${me.resources[key]}`);
      setText(rate, `+${me.rates[key]}`);
    }
    setText(cap, `limite +${me.commerceCap}/min`);
    empire.title = realm.title = `${game.nation(me.nation)?.summary}.`;
    fogToggle.classList.toggle("active", game.showFog);
    soundToggle.classList.toggle("active", !game.muted);
  }

  /** Título e linhas do cartão de seleção. */
  function selectionText(): [string, string] {
    const { placing } = game;
    if (placing) {
      const camp = placing.kind === "lumber_camp" && game.hoveredTile;
      const slots = camp ? `\nVagas neste local: ${plural(game.workerSlots("lumber_camp", camp, 2), "lenhador", "lenhadores")}.` : "";
      const free = game.data.buildings.some((d) => d.id === placing.kind && !d.requiresBorder);
      const output = free && game.hoveredTile ? `\n${yieldText(game.efficiency(placing.kind, game.hoveredTile))}.` : "";
      return [`Construir ${buildingName(placing.kind, placing.wonder)}`,
        `Clique onde a marca ficar verde. O botão direito ou Esc cancela.${slots}${output}`];
    }
    if (game.commandMode !== "default") {
      const [title, body] = MODE_HINTS[game.commandMode];
      return [title, `${body} Esc cancela.`];
    }
    const units = selectedUnits();
    if (units.length) return unitsText(units);
    const b = game.selectedBuilding !== null && game.building(game.selectedBuilding);
    if (b) return buildingText(b);
    return ["", ""];
  }

  function unitsText(units: Unit[]): [string, string] {
    const [u] = units;
    const def = game.data.units.find((d) => d.id === u.kind);
    const citizens = units.filter((x) => x.class === "Citizen").length;
    const suffering = units.filter((x) => x.attrition).length;
    const alert = suffering ? `\n${plural(suffering, "unidade sofre", "unidades sofrem")} atrito em solo inimigo!` : "";
    return units.length === 1
      ? [def ? unitName(def, u.tier) : u.kind,
          `Ataque ${u.attack}   Armadura ${u.armor}\n${u.order}${alert}`]
      : [`${units.length} unidades`, `${plural(citizens, "cidadão", "cidadãos")}. Formação em ${FORMATIONS[game.formation].toLowerCase()}.${alert}`];
  }

  function buildingText(b: Building): [string, string] {
    const city = game.snap.cities.find((c) => c.id === b.city);
    const workers = b.slots ? `Trabalhadores ${b.workers}/${b.slots}\n${b.efficiency !== 100 ? `${yieldText(b.efficiency)}\n` : ""}` : "";
    const status = b.demolition ? `Demolindo, ${queueProgress([b.demolition])}%. Clique no ícone para cancelar.`
      : !b.complete
      ? `Em construção ${Math.floor((b.progress * 100) / Math.max(1, b.required))}%`
      : b.queue.length ? `Treinando ${unitTitle(b.queue[0].kind)}, ${queueProgress(b.queue)}%`
      : b.research.length ? `Pesquisando ${queueTitle(b.research[0].kind)}, ${queueProgress(b.research)}%`
      : b.hp < b.maxHp ? "Danificada (use cidadãos para reformar)" : "Operacional";
    const rally = b !== game.trainingBuilding || b.queue.length || b.demolition ? ""
      : b.rally ? "\nPonto de encontro definido. Clique direito na construção remove."
      : "\nClique direito no mapa: ponto de encontro.";
    const hint = b === game.researchBuilding && !b.research.length && !b.demolition ? "\nClique numa pesquisa para começar." : "";
    return [city ? `${city.name}` : buildingName(b.kind, b.wonder),
      `${city ? `${buildingName(b.kind, b.wonder)}\n` : ""}${workers}${status}${rally}${hint}`];
  }

  /** Barra de vida da seleção, com os pontos dentro; num grupo, a soma de todos. */
  function updateHealth(): void {
    const units = selectedUnits();
    const b = game.selectedBuilding === null ? undefined : game.building(game.selectedBuilding);
    const shown = game.placing || game.commandMode !== "default" ? [] : units.length ? units : b ? [b] : [];
    health.hidden = !shown.length;
    if (health.hidden) return;
    const hp = shown.reduce((sum, x) => sum + Math.max(0, x.hp), 0);
    const max = Math.max(1, shown.reduce((sum, x) => sum + x.maxHp, 0));
    setText(healthText, `${hp} / ${max}`);
    health.style.setProperty("--hp", `${(100 * hp) / max}%`);
    health.classList.toggle("hurt", hp / max <= 0.6);
    health.classList.toggle("critical", hp / max <= 0.3);
  }

  // --- Botões de ação ---

  function commandButton(label: string, icon: string, mode: CommandMode, body: string) {
    return button(label, click(() => {
      game.placing = null;
      game.commandMode = mode;
    }), { icon: iconUrl(icon), active: game.commandMode === mode, tip: { title: label, body } });
  }

  function trainButtons(b: Building): HTMLElement[] {
    const { me } = game;
    return game.data.units
      .filter((d) => d.trainedAt === b.kind && d.minAge <= me.age && (!d.nationOnly || d.nationOnly === me.nation))
      .map((d) => {
        const name = unitName(d, me.age);
        return button(`${d.nationOnly ? "★ " : ""}${name}`, (e) => {
          // A simulação aceita só as que cabem na fila e nos recursos.
          for (let i = 0; i < (e.shiftKey ? 5 : 1); i++) {
            game.issue({ TrainUnit: { owner: game.localPlayer, building: b.id, unitKind: d.id } });
          }
          game.playSound("order");
        }, {
          note: costChips(d.cost),
          icon: iconUrl(d.id),
          tip: {
            title: `Treinar ${name}`,
            cost: costChips(d.cost),
            body: `Vida ${d.hp}   Ataque ${d.attack}   Armadura ${d.armor}\nShift + clique: enfileira 5.`,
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
    if (def.isCityCenter) lines.push("Requisito: dentro das suas fronteiras e a pelo menos 10 tiles de outra cidade.");
    if (def.boosts) {
      const [resource, producers] = RESOURCE_NAMES[def.boosts];
      lines[1] = `As ${producers} da cidade rendem +${def.boostPct}%, e o limite de coleta de ${resource} sobe ${def.boostCap}/min.`;
    }
    if (!def.requiresBorder) lines.push("Pode ficar fora do império, menos em solo inimigo. Rende 15% a menos fora das cidades e 33% a menos fora do império.");
    if (def.requiresShore) lines.push("Requisito: construir em costa próxima à água.");
    return button(def.name, () => {
      game.commandMode = "default";
      game.placing = { kind: def.id, wonder: null };
      game.playSound("build");
    }, {
      icon: iconUrl(def.id),
      badge: limit === null ? undefined : `${owned}/${limit}`,
      active: game.placing?.kind === def.id,
      disabled: (limit !== null && owned >= limit) || !canAfford(game.me.resources, def.cost),
      tip: { title: def.name, cost: costChips(def.cost), body: lines.join("\n") },
    });
  }

  /** Eras e pesquisas da Biblioteca, em grupos de ícones. Cada clique põe uma na fila. */
  function researchButtons(b: Building, hud: HudInfo): HTMLElement[] {
    const { me, data } = game;
    const seconds = (ticks: number) => `Duração: ${Math.round(ticks / TICKS_PER_SECOND)} s.`;
    const elsewhere = (id: string) => game.snap.buildings
      .some((o) => o.owner === me.id && o.id !== b.id && o.research.some((r) => r.kind === id));
    const place = (id: string) => b.research.findIndex((r) => r.kind === id);

    const age = (() => {
      const next = data.ages[me.age + 1];
      if (!next) return null;
      const cost = hud.ageCost ?? next.cost;
      const [queued, missing] = [place(next.id) >= 0 || elsewhere(next.id), next.requiredTechs - me.libraryTechs];
      return button(next.name, click(() => game.issue({ AdvanceAge: { owner: me.id, building: b.id } })), {
        icon: iconUrl(next.id), disabled: !hud.canAdvance, primary: hud.canAdvance, active: queued,
        badge: missing > 0 ? `${me.libraryTechs}/${next.requiredTechs}` : undefined,
        tip: {
          title: `Avançar para ${next.name}`, cost: costChips(cost),
          body: ["Melhora todas as tropas, amplia as fronteiras e libera construções e pesquisas.", seconds(next.researchTicks),
            queued ? "Em andamento." : missing > 0 ? `Faltam ${plural(missing, "pesquisa", "pesquisas")} da Biblioteca (requer ${next.requiredTechs}).` : ""]
            .filter(Boolean).join("\n"),
        },
      });
    })();

    const tech = (t: TechDef) => {
      const [done, position] = [me.techs.includes(t.id), place(t.id)];
      const queued = position >= 0 || elsewhere(t.id);
      const required = data.techs.find((r) => r.id === t.requires);
      const cost = hud.techs[t.id]?.cost ?? t.cost;
      const [effect, value] = typeof t.effect === "string" ? [t.effect, 0] : Object.entries(t.effect)[0];
      const gain = Array.isArray(value)
        ? `Coleta e limite de ${RESOURCE_NAMES[value[0]]?.[0]} +${value[1]}% em todo o império`
        : EFFECTS[effect]?.(value) ?? "";
      const status = done ? "Concluída."
        : queued ? (position > 0 ? `Na fila, posição ${position + 1}.` : "Em andamento.")
        : me.age < t.minAge ? `Requer ${data.ages[t.minAge].name}.`
        : required && !me.techs.includes(required.id) && place(required.id) < 0 ? `Requer ${required.name}.`
        : !canAfford(me.resources, cost) ? "Recursos insuficientes." : "";
      return button(t.name, click(() => game.issue({ ResearchTech: { owner: me.id, building: b.id, techId: t.id } })), {
        icon: iconUrl(t.id), active: done || queued, disabled: !hud.techs[t.id]?.can,
        badge: done ? "✓" : position >= 0 ? `${position + 1}º` : undefined,
        tip: {
          title: t.name, cost: done ? undefined : costChips(cost),
          body: [gain, t.borderBonus ? `Alcance das cidades +${t.borderBonus} tiles` : "",
            done ? "" : seconds(t.researchTicks), status].filter(Boolean).join("\n"),
        },
      });
    };

    const group = (id: string, title: string, buttons: HTMLElement[]) =>
      h(`section.research.${id}`, {}, h("h3", {}, h("img", { src: iconUrl(id), alt: "" }), title), h("div", {}, ...buttons));
    const here = data.techs.filter((t) => t.building === b.kind);
    if (b.kind !== LIBRARY) return [group("commerce", `Técnicas: ${buildingName(b.kind, null)}`, here.map(tech))];
    return [
      ...(age ? [group("age", "Era", [age])] : []),
      ...BRANCHES.map(([branch, title]) =>
        group(branch.toLowerCase(), title, here.filter((t) => t.branch === branch).map(tech))),
    ];
  }

  function actionButtons(hud: HudInfo): HTMLElement[] {
    const b = game.selectedBuilding !== null && game.building(game.selectedBuilding);
    if (b && b.demolition) return [];
    if (game.researchBuilding) return researchButtons(game.researchBuilding, hud);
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
          icon: iconUrl(id.toLowerCase()),
          active: game.formation === id,
          tip: { title: `Formação: ${label}`, body: "Define como o grupo se organiza ao marchar até o destino." },
        }));
      }
    }
    if (hasCitizen) {
      buttons.push(commandButton("Reformar", "repair", "repair",
        "Envia os cidadãos selecionados para reparar uma construção aliada ou concluir uma obra."));
    }
    if (hasCitizen) {
      buttons.push(...game.data.buildings.filter((d) => !d.isWonder && d.minAge <= game.me.age)
        .map((d) => buildButton(d, hud)));
    }
    return buttons;
  }

  // --- Gaveta ---

  function wonderPanel(hud: HudInfo): HTMLElement[] {
    return [
      h("h2", {}, "Maravilhas do mundo"),
      h("p", {}, "Cada uma só pode ser erguida uma vez por partida."),
      ...game.data.wonders.map((w) => {
        const { claimed, cost } = hud.wonders[w.id] ?? { claimed: false, cost: w.cost };
        const locked = game.me.age < w.minAge;
        return button(w.name, () => {
          game.commandMode = "default";
          game.placing = { kind: "wonder", wonder: w.id };
          game.drawer = null;
          game.playSound("build");
        }, {
          icon: iconUrl("wonder"), badge: `Era ${w.minAge + 1}`,
          note: h("span", {}, `${w.summary} `, claimed ? "Já construída." : costChips(cost)),
          disabled: claimed || locked || !canAfford(game.me.resources, cost),
        });
      }),
    ];
  }

  // --- Atualização ---

  let hud: HudInfo | null = null;
  let hudKey = "";
  let actionKey = "";
  let drawerKey = "";
  let queueKey = "";
  let known: { worldId: number; age: number; techs: string[] } | null = null;

  /** Avisa quando uma pesquisa ou era termina, mesmo com a Biblioteca fora da tela. */
  function announceResearch(): void {
    const { me, data, worldId } = game;
    const before = known;
    known = { worldId, age: me.age, techs: me.techs };
    if (before?.worldId !== worldId) return;
    const tech = me.techs.find((id) => !before.techs.includes(id));
    if (me.age > before.age) game.showToast(`${data.ages[me.age].name}: seu império avançou de era!`);
    else if (tech) game.showToast(`Pesquisa concluída: ${queueTitle(tech)}.`);
  }

  function updatePanels(): void {
    // Custos e limites mudam devagar: consulta a simulação quatro vezes por segundo.
    const key = `${game.worldId}:${game.localPlayer}:${Math.floor(game.snap.tick / 5)}:${game.me.age}:${game.selectedBuilding}`;
    if (key !== hudKey || !hud) {
      hudKey = key;
      hud = game.hudInfo();
    }
    announceResearch();
    const { buildings, wonders, units, techs } = game.data;
    const affordable = [...buildings, ...wonders, ...units, ...techs]
      .map((d) => RESOURCES.map(([key]) => Number(game.me.resources[key] >= d.cost[key])).join("")).join("");
    const classes = new Set(selectedUnits().map((u) => u.class === "Citizen"));
    const newActionKey = JSON.stringify([
      game.worldId, game.selectedBuilding, Boolean(game.building(game.selectedBuilding ?? -1)?.demolition), [...classes], game.me.age, game.formation, game.commandMode,
      game.placing, hud.buildings, affordable,
      game.researchBuilding && [hud.techs, hud.canAdvance, hud.ageCost, game.me.techs, game.snap.buildings.map((b) => b.research.map((r) => r.kind))],
    ]);
    if (newActionKey !== actionKey) {
      actionKey = newActionKey;
      actions.replaceChildren(...actionButtons(hud));
    }
    drawer.hidden = game.drawer === null;
    if (!game.drawer) drawerKey = "";
    else {
      const newKey = JSON.stringify([
        game.worldId, game.me.age, affordable, hud.wonders,
      ]);
      if (newKey !== drawerKey) {
        drawerKey = newKey;
        drawer.replaceChildren(...wonderPanel(hud));
      }
    }
  }

  /** Ícones das unidades enfileiradas; o primeiro mostra o progresso do treino. */
  function updateQueue(): void {
    updateHealth();
    const b = game.placing || game.selectedBuilding === null ? undefined : game.building(game.selectedBuilding);
    // De um cidadão ou grupo, as tarefas que esperam a vez.
    const tasks = b || game.placing ? [] : selectedUnits()[0]?.tasks ?? [];
    trainQueue.classList.toggle("tasks", tasks.length > 0);
    const queue: QueueItem[] = b ? workQueue(b) : tasks.map((kind) => ({ kind, left: 0, total: 0 }));
    trainQueue.hidden = !queue.length;
    const key = `${game.worldId}:${b?.id}:${game.me.age}:${queue.map((t) => t.kind).join()}`;
    if (key !== queueKey) {
      queueKey = key;
      trainQueue.replaceChildren(...queue.map(({ kind }, index) => {
        const icon = h("img", { src: iconUrl(kind), alt: queueTitle(kind) });
        const demolishing = kind === "demolish";
        if (!b || !(demolishing || b.queue.length)) return h("span.slot", { title: queueTitle(kind) }, icon);
        const slot = h("button.slot", { type: "button", title: demolishing ? "Cancelar a demolição" : `Cancelar ${queueTitle(kind)} e recuperar o custo`,
        }, icon);
        onPress(slot, click(() =>
          game.issue(demolishing
            ? { Demolish: { owner: game.localPlayer, building: b.id, start: false } }
            : { CancelTraining: {
                owner: game.localPlayer, building: b.id, index: index - Number(b.demolition !== null), unitKind: kind,
              } })));
        return slot;
      }));
    }
    if (b && queue.length) trainQueue.style.setProperty("--progress", `${queueProgress(queue)}%`);
  }

  let groupsKey = "";
  /** Um botão redondo por agrupamento, na ordem do teclado: 1 a 9 e 0. */
  function updateGroups(): void {
    const selected = [...game.selectedUnits].sort().join();
    const shown = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
      .map((n) => ({ n, units: game.groupUnits(n) }))
      .filter(({ units }) => units.length)
      .map(({ n, units }) => ({ n, count: units.length, active: [...units].sort().join() === selected }));
    const key = JSON.stringify(shown);
    if (key === groupsKey) return;
    groupsKey = key;
    groups.replaceChildren(...shown.map(({ n, count, active }) => {
      const element = h("button.group", {
        type: "button", title: `Agrupamento ${n}: ${plural(count, "unidade", "unidades")} (tecla ${n})`,
      }, `${n}`, h("b", {}, `${count}`));
      element.classList.toggle("active", active);
      onPress(element, () => game.selectGroup(n));
      return element;
    }));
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
    setText(finish.querySelector<HTMLElement>(".text")!, won ? "Anexar a província e voltar ao mapa" : "Recuar para o mapa da campanha");
  }

  return {
    update(): void {
      const visible = game.mode === "playing" || game.mode === "paused";
      top.hidden = bottom.hidden = atlas.hidden = groups.hidden = !visible;
      if (visible) updateGroups();
      const idlers = visible
        ? game.snap.units.filter((u) => u.owner === game.localPlayer && u.class === "Citizen" && u.idle).length : 0;
      idle.hidden = !idlers;
      setText(idleCount, `${idlers}`);
      if (visible) {
        updateTop();
        updatePanels();
        updateQueue();
        const [title, body] = selectionText();
        // Sem nada selecionado, o rodapé fica vazio.
        bottom.classList.toggle("empty", !title);
        setText(selectionTitle, title);
        setText(selectionBody, body);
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
        if (tipCost.firstChild !== (content.cost ?? null)) tipCost.replaceChildren(...(content.cost ? [content.cost] : []));
      }
    },
  };
}
