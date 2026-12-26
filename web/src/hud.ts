// Barras, gaveta de pesquisas e maravilhas, dicas e avisos da partida.

import { boonLines } from "./boons";
import { button, h, onPress, setText, tips } from "./dom";
import { isMilitary, LIBRARY, type CommandMode, type Game } from "./game";
import { iconUrl } from "./icons";
import { hint, onTap, tippedElement, touchScreen } from "./touch";
import type { Building, BuildingDef, City, Command, CommandAura, HudInfo, MarketTrade, Production, QueueItem, ResourceKey, Resources, Site, TechDef, Unit, UnitClass, UnitDef } from "./types";

const RESOURCES: [ResourceKey, string][] = [
  ["food", "Alimento"], ["wood", "Madeira"], ["metal", "Ferro"], ["wealth", "Riqueza"], ["knowledge", "Conhecimento"],
];
const STANCES = {
  Attack: ["Ataque", "Atacam qualquer inimigo, unidade ou construção, que entre no raio delas, e o perseguem."],
  Defend: ["Defesa", "Atacam o que entrar no raio delas, sem se afastar muito, e voltam para a posição em que estavam."],
  Hold: ["Parado", "Não saem do lugar: só atacam o que alcançam dali."],
} as const;
const FORMATIONS = { Box: "Quadrado", Line: "Linha", Wedge: "Cunha" } as const;
const STRATEGIES = {
  Box: "Defesa para todos os lados: a infantaria fecha o quadrado, com o General, os atiradores, o cerco e os suprimentos protegidos no meio.",
  Line: "Ordem de batalha: infantaria à frente, atiradores logo atrás, cavalaria nos dois flancos, o General atrás do centro e o cerco na retaguarda.",
  Wedge: "Ataque de choque: a cavalaria abre na ponta, a infantaria segue pelas bordas, atiradores e General vão no miolo e o cerco atrás.",
} as const;
/** Categorias da Biblioteca. A cor de cada uma está em `style.css`, pela classe do ramo. */
const BRANCHES: [TechDef["branch"], string][] = [
  ["Military", "Militares"], ["Civic", "Civis"], ["Commerce", "Econômicas"], ["Science", "Científicas"],
];
/** Grupos das construções que os cidadãos erguem. */
const BUILDING_GROUPS = [["economy", "Economia"], ["civic", "Cidade"], ["defense", "Militares"], ["principal", "Principais"]] as const;
const CITY_BUILDINGS = ["city_center", "temple", LIBRARY, "library"];
const buildingGroup = (d: BuildingDef): (typeof BUILDING_GROUPS)[number][0] =>
  d.isPrincipal ? "principal" : CITY_BUILDINGS.includes(d.id) ? "civic" : d.producesResource || d.boosts ? "economy" : "defense";
/** Grupos da Grande Biblioteca: título, cor e as construções cujas pesquisas ficam em cada um. */
const LIBRARY_GROUPS: [string, string, string[]][] = [
  ["civic", "Império", [LIBRARY]], ["commerce", "Produção", ["mill", "sawmill", "foundry"]], ["faith", "Fé e comando", ["temple", "castle"]],
  ["military", "Tropas", ["barracks", "stable", "siege_workshop", "dock", "airfield"]],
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
/** Quem recebe as melhorias de cada classe de tropa. */
const TROOP_NAMES: Partial<Record<UnitClass, string>> = {
  Infantry: "da infantaria", Archer: "dos arqueiros", Cavalry: "da cavalaria, do General e do Imperador", Siege: "das armas de cerco",
  Naval: "dos navios", Air: "das aeronaves",
};
const RESOURCE_NAMES: Record<string, [string, string]> = {
  Food: ["alimento", "fazendas"], Wood: ["madeira", "madeireiras"], Metal: ["ferro", "minas"],
};
/** Construções que o ponto de encontro automático do Centro Urbano preenche; o Fórum conta como Mercado, e a Academia, como Universidade. */
const AUTO_RALLIES: [string, string][] = [
  ["farm", "Fazendas"], ["lumber_camp", "Madeireiras"], ["mine", "Minas de Ferro"], ["market", "Mercados"], ["library", "Universidades"],
];
/** As que cada cidade sustenta conforme o tamanho do Centro Urbano, no singular e no plural. */
const SIZED: [string, string, string][] = [["farm", "fazenda", "fazendas"], ["lumber_camp", "madeireira", "madeireiras"], ["mine", "mina", "minas"]];
const TICKS_PER_SECOND = 20;
/** Pesquisas listadas sob a barra superior; as demais viram uma contagem. */
const MAX_STUDIES = 8;
const MODE_HINTS: Record<Exclude<CommandMode, "default">, [string, string]> = {
  move: ["Mover", "Clique no destino."],
  attack: ["Atacar", "Clique no inimigo ou no terreno."],
  repair: ["Reformar", "Clique numa construção sua danificada ou em obras."],
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const canAfford = (have: Resources, cost: Resources) => RESOURCES.every(([key]) => have[key] >= cost[key]);

/** Quanto tempo o aviso de vitória fica na tela. */
const VICTORY_NOTICE_MS = 30_000;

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
    const plaque = h("div.plaque", {}, h("img", { src: iconUrl(key), alt: name }), total, rate);
    return { key, name, total, rate, plaque };
  });
  const top = h("header.hud-top", {},
    h("div.empire", {}, crest, h("div", {}, empire, realm)),
    h("div.ledger", {}, ...amounts.map((a) => a.plaque)),
    h("div.buttons", {},
      button("Pesquisas", click(() => game.openLibrary()), { hotkey: "T" }),
      button("Maravilhas", toggleWonders, { hotkey: "W" }),
      button("Salvar", () => void game.save(), { hotkey: "F5" }),
      button("Menu", click(() => game.setMode("paused")), { hotkey: "F10" }),
    ),
  );
  const rival = h("p.rival");
  /** Com vários rivais, o brasão de cada um; o dos que já caíram fica riscado. */
  const rivals = h("div.crests");
  const fogToggle = button("Névoa", click(() => (game.showFog = !game.showFog)), { hotkey: "F" });
  const gridToggle = button("Grade", click(() => game.toggleGrid()), { hotkey: "Q" });
  const soundToggle = button("Som", () => game.toggleMute(), { hotkey: "M" });
  const musicToggle = button("Música", () => game.toggleMusic(), { hotkey: "N" });
  const atlas = h("section.atlas", {}, h("div.frame", {}, minimap), rival, rivals, h("div.buttons", {},
    button("Capital", click(() => game.focusCity(true)), { hotkey: "H" }),
    button("Inimigo", click(() => game.focusCity(false)), { hotkey: "E" }),
    fogToggle, gridToggle, soundToggle, musicToggle,
  ));
  // Sem mouse para apontar: tocar no recurso abre o relatório dele, e tocar em qualquer outro lugar o fecha.
  let reported: ResourceKey | null = null;
  if (touchScreen) {
    addEventListener("touchstart", (e) => {
      if (!amounts.some((a) => a.plaque.contains(e.target as Node))) reported = null;
    }, { passive: true });
    for (const { key, plaque } of amounts) onTap(plaque, () => void (reported = reported === key ? null : key));
    // Na tela pequena, o nome do império e a era não cabem na barra.
    onTap(crest, () => game.showToast(`${empire.textContent}. ${realm.textContent}. ${opponentText()}.`));
  }
  // O atalho fica na dica: no botão não há espaço.
  for (const element of atlas.querySelectorAll("button")) {
    element.title = `Tecla ${element.querySelector("kbd")?.textContent}`;
  }
  const selectionTitle = h("h2");
  const selectionBody = h("p");
  const healthText = h("span");
  const health = h("div.health", { title: "Vida" }, healthText);
  const portrait = h("img.portrait", { alt: "" });
  const squad = h("div.squad");
  const trainQueue = h("div.queue");
  const selection = h("div.selection.paper", {}, portrait, selectionTitle, health, squad, selectionBody, trainQueue);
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
  const towns = h("nav.cities");
  const studies = h("div.studies");
  const report = h("div.report.paper");
  ui.append(top, bottom, atlas, groups, towns, studies, idle, drawer, tip, messages, toast, report);

  // --- Textos ---

  const unitName = (def: UnitDef, age: number) => {
    const era = game.data.ages[age];
    const nation = game.nation(game.me.nation);
    if (def.command) return (def.automatic ? nation?.emperorTitle : nation?.generalTitle) ?? def.name;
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
  const commandText = (c: Omit<CommandAura, "radius" | "armor"> & { armor?: number }) =>
    `vida +${c.hpPct}%, ${c.armor ? `armadura +${c.armor}, ` : ""}atrito −${c.attritionPct}%, marcha +${c.speedPct}%`;
  /** Fila da construção: unidades em treino ou, na Biblioteca, pesquisas. */
  const yieldText = (pct: number) =>
    `Rendimento ${pct}%${pct > 100 ? " (beneficiado na cidade)" : pct === 100 ? "" : pct > 70 ? " (fora das cidades)" : " (fora do império)"}`;
  /** Rendimento dos mercadores conforme os destinos que a carruagem já visitou. */
  const marketText = ({ active, efficiency }: MarketTrade) => `Rendimento ${efficiency}%, com ${plural(active, "destino", "destinos")}`;
  /** O nome da cidade de um mercado e, sendo o Fórum, também o dele. */
  const marketName = (market: number, city: number | null) => {
    const kind = game.building(market)?.kind ?? "market";
    const place = game.snap.cities.find((c) => c.id === city)?.name;
    return kind === "market" ? place ?? buildingName(kind, null) : `${buildingName(kind, null)}${place ? `, ${place}` : ""}`;
  };
  /** Quantas do tipo a cidade do lugar apontado já tem, enquanto se escolhe onde construir. */
  const quotaText = (kind: string, tile: [number, number]) => {
    const sized = SIZED.find(([id]) => id === kind);
    const quota = sized && game.quota(kind, tile);
    const city = game.snap.cities.find((c) => c.id === quota?.city);
    if (!quota || !city) return "";
    return `${city.name}, centro ${game.citySizes[city.size].name}: ${quota.owned}/${quota.limit} ${sized?.[2]}` +
      (quota.owned < quota.limit ? ".\n" : ". Cheia!\n");
  };
  /** Que construção comum da cidade do lugar apontado sai quando a principal ficar pronta. */
  const replacedText = (def: BuildingDef | undefined, tile: [number, number]) => {
    const city = def?.replaces && game.cityOf(tile);
    const old = city && game.snap.buildings.find((b) => b.owner === game.localPlayer && b.kind === def.replaces &&
      game.cityOf([b.tile[0] + Math.floor(b.footprint / 2), b.tile[1] + Math.floor(b.footprint / 2)])?.id === city.id);
    return old ? `Em ${city.name}, fica no lugar de: ${buildingName(old.kind, null)}.\n` : "";
  };
  /** Do Centro Urbano: o tamanho e quantos tipos de construção a cidade tem, dos que faltam para crescer. */
  const cityText = ({ size, kinds }: City) => {
    const next = game.citySizes[size + 1];
    return `Centro ${game.citySizes[size].name} (${next ? `${kinds}/${next.minKinds}` : kinds} tipos)`;
  };
  /** Quantas construções de um tipo a cidade do Centro Urbano selecionado tem e sustenta. */
  const cityQuota = (kind: string) => game.selectedCity ? game.quota(kind, game.selectedCity.tile) : null;
  /** O que a construção tem a fazer; a demolição passa na frente e para o resto. */
  const workQueue = (b: Building) =>
    [...(b.demolition ? [b.demolition] : []), ...(b.queue.length ? b.queue : b.research)];
  const TASK_NAMES: Record<string, string> = {
    demolish: "Demolição", move: "Mover", attack: "Atacar", wood: "Cortar madeira", metal: "Extrair ferro", build: "Obra",
  };
  const queueTitle = (kind: string) => TASK_NAMES[kind] ?? (game.buildingDef(kind) && game.buildingName(kind)) ??
    [...game.data.techs, ...game.data.ages].find((d) => d.id === kind)?.name ?? unitTitle(kind);
  const cancelResearch = (b: Building, id: string) =>
    game.issue({ CancelResearch: { owner: game.localPlayer, building: b.id, id } });
  /** O que o clique numa pesquisa da fila de `b` faz, com as que dependem dela e saem junto. */
  const cancelText = (b: Building, id: string) => {
    const gone = [id];
    for (const { kind } of b.research) {
      const requires = game.data.techs.find((t) => t.id === kind)?.requires;
      if (requires && gone.includes(requires)) gone.push(kind);
    }
    const others = gone.slice(1).map(queueTitle).join(", ");
    return `Clique para cancelar e recuperar o custo.${others ? ` Sai junto: ${others}.` : ""}`;
  };
  const queueProgress = ([first]: QueueItem[]) =>
    first ? Math.floor(100 * (1 - first.left / Math.max(1, first.total))) : 0;
  const buildingName = (kind: string, wonder: string | null) =>
    game.data.wonders.find((w) => w.id === wonder)?.name ?? game.buildingName(kind);
  /** Quem o Palácio Imperial cria sozinho: nem se treina, nem se cancela. */
  const isAutomatic = (kind: string) => game.data.units.some((d) => d.id === kind && d.automatic);
  const selectedUnits = () => game.selectedUnits.map((id) => game.unit(id)).filter((u) => u !== undefined);

  function opponentText(): string {
    if (game.net?.active) {
      const role = game.net.host ? "anfitrião" : "convidado";
      return `Multiplayer, ${role}, turno ${game.net.turn}${game.net.desync ? ". Dessincronizado!" : ""}`;
    }
    const names = game.rivals.map((p) => `${game.nation(p.nation)?.name}${p.defeatedBy != null && game.rivals.length > 1 ? " (derrotado)" : ""}`);
    const ai = (game.rivals[0]?.ai ?? "Passiva").toLowerCase();
    return names.length ? `Contra ${names.join(", ")}, IA ${ai}` : "";
  }

  let rivalsKey = "";
  function updateRivals(): void {
    const several = game.rivals.length > 1;
    rivals.hidden = !several;
    rival.hidden = several;
    const key = JSON.stringify([game.worldId, game.rivals.map((p) => p.defeatedBy)]);
    if (!several || key === rivalsKey) return;
    rivalsKey = key;
    rivals.replaceChildren(...game.rivals.map((p) => {
      const nation = game.nation(p.nation);
      const out = p.defeatedBy != null;
      const title = `${nation?.name}, ${out ? `derrotado por ${game.playerNation(p.defeatedBy!)?.name}` : `IA ${(p.ai ?? "Passiva").toLowerCase()}`}`;
      const element = h(out ? "button.crest.out" : "button.crest", { type: "button", title, ariaLabel: title, disabled: out }, nation?.name[0]);
      element.style.background = `rgb(${nation?.primaryColorRgb.join(" ")})`;
      onPress(element, click(() => game.focusEmpire(p.id)));
      return element;
    }));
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
    updateRivals();
    for (const { key, total, rate } of amounts) {
      const [made, limit] = [me.rates[key], me.caps[key]];
      rate.classList.toggle("full", limit > 0 && made === limit);
      rate.classList.toggle("beyond", limit > 0 && made > limit);
      setText(total, `${me.resources[key]}`);
      // Cada recurso tem o seu limite: o geral, sozinho, pareceria ultrapassado.
      setText(rate, limit > 0 ? `+${made}/${limit}` : `+${made}`);
    }
    empire.title = realm.title = `${game.nation(me.nation)?.summary}.`;
    fogToggle.classList.toggle("active", game.showFog);
    gridToggle.classList.toggle("active", game.showGrid);
    soundToggle.classList.toggle("active", !game.muted);
    musicToggle.classList.toggle("active", !game.musicMuted && !game.muted);
  }

  const perMinute = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  let reportKey = "";
  /** Sob o recurso apontado, as vagas e o bônus da construção de suporte em cada cidade. */
  function updateReport(): void {
    const shown = amounts.find((a) => (touchScreen ? a.key === reported : a.plaque.matches(":hover")));
    const production = shown && hud?.production[shown.key];
    report.hidden = !production;
    if (!shown || !production) return;
    const key = JSON.stringify([game.worldId, shown.key, production, game.snap.cities.map((c) => c.name)]);
    if (key !== reportKey) {
      reportKey = key;
      report.replaceChildren(...reportRows(shown.key, shown.name, production));
    }
    // Abaixo da barra e à esquerda da gaveta ou da fila de pesquisas, sem cobri-las.
    const beside = [drawer, studies].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect().left);
    const right = Math.min(innerWidth, ...beside) - 8;
    const left = Math.min(shown.plaque.getBoundingClientRect().left, right - report.offsetWidth);
    report.style.left = `${Math.max(8, left)}px`;
    report.style.top = `${top.offsetHeight + 6}px`;
  }

  function reportRows(resource: ResourceKey, name: string, p: Production): HTMLElement[] {
    const row = (icon: string, on: boolean, label: string, value: string) => {
      const line = h("div.row", {}, h("img", { src: iconUrl(icon), alt: "" }), h("span", {}, label), h("b", {}, value));
      line.classList.toggle("off", !on);
      return line;
    };
    const total = (list: Production["producers"]) => ({
      workers: list.reduce((sum, b) => sum + b.workers, 0), slots: list.reduce((sum, b) => sum + b.slots, 0),
    });
    const seats = (icon: string, label: string, list: Production["producers"]) => {
      const { workers, slots } = total(list);
      return row(icon, workers === slots, label, `${workers}/${slots}`);
    };
    const all = total(p.producers);
    // Só as cidades que coletam este recurso: nas outras, a construção de suporte não faria falta.
    const cities = game.snap.cities
      .map((city) => ({ city, producers: p.producers.filter((b) => b.city === city.id) }))
      .filter(({ producers }) => producers.length);
    const outside = p.producers.filter((b) => b.city === null);
    const outsideKind = outside.length ? game.building(outside[0].building)?.kind ?? "build" : "build";

    const supporter = game.data.buildings.find((d) => d.boosts?.toLowerCase() === resource);
    const boosts = cities.map(({ city }) => {
      const support = p.supports.find((s) => s.city === city.id);
      return row("city_center", Boolean(support), city.name, support ? `+${support.pct}% (+${perMinute(support.gain)}/min)` : "");
    });
    const line = (label: string, value: string) => h("div", {}, label, h("b", {}, value));
    const markets = p.trade.map((t) => row(game.building(t.market)?.kind ?? "market", t.active > 0, marketName(t.market, t.city),
      `${t.active}/${t.destinations.length} · ${t.efficiency}%${t.income ? ` · +${perMinute(t.income)}` : ""}`));
    const wagons = p.trade.reduce((sum, t) => sum + t.active, 0);
    const principals = p.principals.map((x) => {
      const kind = game.building(x.building)?.kind ?? "build";
      return row(kind, true, buildingName(kind, null),
        [x.pct && `+${x.pct}%`, x.cap && `limite +${x.cap}`].filter(Boolean).join(", "));
    });
    const key = resource[0].toUpperCase() + resource.slice(1);
    const seen = new Set<string>();
    const places = game.snap.sites.filter((s) => s.holder === game.localPlayer).flatMap((s) => {
      const boon = game.siteBoon(s);
      const of = (list: [string, number][] = []) => list.filter(([r]) => r === key).reduce((sum, [, n]) => sum + n, 0);
      // De dois recursos iguais, só a renda se soma.
      const again = seen.has(s.def);
      seen.add(s.def);
      const [income, pct, beyond] = [of(boon?.income), again ? 0 : of(boon?.gather), again ? 0 : of(boon?.beyondCap)];
      const value = [income && `+${income}/min`, pct && `+${pct}%`, beyond && `além do limite +${beyond}%`].filter(Boolean).join(", ");
      return value ? [row(siteIcon(s), true, game.siteName(s), value)] : [];
    });
    return [
      h("h3", {}, name, h("b", {}, `+${p.total}/min`)),
      ...(all.slots ? [
        h("h4", {}, "Vagas ocupadas", h("b", {}, `${all.workers}/${all.slots}`)),
        ...cities.map(({ city, producers }) => seats("city_center", city.name, producers)),
        ...(outside.length ? [seats(outsideKind, "Fora das cidades", outside)] : []),
      ] : [h("p", {}, "Nenhuma construção coleta este recurso.")]),
      ...(markets.length ? [
        h("h4", {}, "Comércio entre mercados", h("b", {}, `+${perMinute(p.trade.reduce((sum, t) => sum + t.income, 0))}/min`)),
        ...markets,
        h("p", {}, wagons ? "Destinos já visitados, rendimento dos mercadores e renda da carruagem."
          : "Sem destinos visitados pela carruagem, os mercadores rendem 50%."),
      ] : []),
      ...(supporter && boosts.length ? [h("h4", {}, `Bônus: ${supporter.name}`), ...boosts] : []),
      ...(principals.length ? [h("h4", {}, "Construções principais"), ...principals] : []),
      ...(places.length ? [h("h4", {}, "Recursos exclusivos e cidades independentes"), ...places] : []),
      h("footer", {},
        p.bonusPct > 0 && line("Bônus do império", `+${p.bonusPct}%`),
        p.passive > p.siteIncome && line("Maravilhas", `+${p.passive - p.siteIncome}/min`),
        line("Limite geral do império", `${p.generalCap}/min`),
        p.extraCap > 0 && line("Construções deste recurso", `+${p.extraCap}/min`),
        p.capTechPct > 0 && line("Técnicas deste recurso", `+${p.capTechPct}%`),
        line("Limite de coleta", `${p.cap}/min`),
        p.beyond > 0 && line(p.siteBeyondPct ? "Vantagens além do limite" : `Vantagem: ${game.nation(game.me.nation)?.name}`, `até ${p.beyond}/min além`),
        p.uncapped > p.total && h("strong", {}, `${p.uncapped - p.total}/min perdidos acima do limite`)),
    ];
  }

  const siteIcon = (site: Site) => (site.kind === "City" ? "free_city" : site.def);
  /** O que o recurso exclusivo ou a cidade independente é, o que dá e como se consegue. */
  function siteText(site: Site): [string, string] {
    const holder = site.holder === null ? "" : site.holder === game.localPlayer ? "você" : game.playerNation(site.holder)?.name ?? "";
    const mine = site.holder === game.localPlayer;
    const people = game.data.sites.cities.find((c) => c.id === site.def)?.people;
    const status = site.kind === "Resource"
      ? mine ? "Explorado por você: proteja o entreposto." : holder ? `Explorado por ${holder}: destrua o entreposto para liberá-lo.`
        : "Livre. Com um Mercador selecionado, clique com o botão direito em cima dele."
      : mine ? `Sob seu controle. ${site.guarded ? "" : "Sem guarnição! "}Mantenha tropas aqui, ou um inimigo a toma.`
        : holder ? `Controlada por ${holder}: vença a guarnição e ela é sua.`
        : "Independente. Com um Mercador e tropas, clique com o botão direito em cima dela.";
    return [game.siteName(site), `${people ? `Cidade dos ${people}. ` : ""}${status}`];
  }
  /** No lugar das ordens, o que o recurso exclusivo ou a cidade independente dá. */
  function siteDetails(site: Site): HTMLElement[] {
    const boon = game.siteBoon(site);
    if (!boon) return [];
    const about = game.data.sites.resources.find((r) => r.id === site.def)?.description;
    return [h("section.orders.boon", {}, h("h3", {}, site.holder === game.localPlayer ? "Dá ao seu império" : "Dá ao império que controlar"),
      h("ul", {}, ...boonLines(boon).map((line) => h("li", {}, line[0].toUpperCase() + line.slice(1)))), about && h("p", {}, about))];
  }

  /** Título e linhas do cartão de seleção. */
  function selectionText(): [string, string] {
    const { placing } = game;
    if (placing) {
      // O mesmo canto que a marca no chão usa: o cursor fica no centro da construção.
      const corner = (t: number, side: number) => Math.max(0, Math.min(t - 1, side - 2));
      const spot: [number, number] | null = game.hoveredTile && [corner(game.hoveredTile[0], game.map.width), corner(game.hoveredTile[1], game.map.height)];
      const camp = placing.kind === "lumber_camp" && spot && game.canPlace("lumber_camp", spot, null) && spot;
      const slots = camp ? `Vagas neste local: ${plural(game.workerSlots("lumber_camp", camp, 2), "lenhador", "lenhadores")}.\n` : "";
      const def = game.data.buildings.find((d) => d.id === placing.kind);
      const free = def && !def.requiresBorder;
      const output = free && game.hoveredTile ? `\n${yieldText(game.efficiency(placing.kind, game.hoveredTile))}.` : "";
      const quota = game.hoveredTile ? quotaText(placing.kind, game.hoveredTile) + replacedText(def, game.hoveredTile) : "";
      return [`Construir ${buildingName(placing.kind, placing.wonder)}`,
        `${def?.requiresMountain ? "Só ao pé de uma montanha. " : def?.requiresForest ? "Só na borda de uma floresta. " : ""}${quota}${slots}Clique onde a marca ficar verde. O botão direito ou Esc cancela.${output}`];
    }
    if (game.commandMode !== "default") {
      const [title, body] = MODE_HINTS[game.commandMode];
      return [title, `${body} Esc cancela.`];
    }
    const units = selectedUnits();
    if (units.length) return unitsText(units);
    const b = game.selectedBuilding !== null && game.building(game.selectedBuilding);
    if (b) return buildingText(b);
    if (game.site) return siteText(game.site);
    return ["", ""];
  }

  function unitsText(units: Unit[]): [string, string] {
    const [u] = units;
    const def = game.data.units.find((d) => d.id === u.kind);
    const suffering = units.filter((x) => x.attrition).length;
    const supplied = units.some((x) => x.supplied && x.class !== "Supply");
    // Uma linha só, para caber no cartão; numa unidade sozinha, na mesma linha da ordem.
    const alert = units.length === 1 ? (suffering ? ", em atrito!" : supplied ? ", suprida" : "")
      : suffering ? `${suffering} em atrito no solo inimigo!` : supplied ? "Suprida: sem atrito." : "";
    // Do General, o grupo dele; das outras, se ele está por perto.
    const generals = units.filter((x) => game.isGeneral(x));
    const troops = generals.reduce((sum, g) => sum + game.troopsOf(g.id).length, 0);
    const auras = generals.flatMap((g) => hud?.command[g.kind] ?? []).sort((a, b) => b.troops - a.troops);
    const leader = game.unit(units.find((x) => x.commanded)?.commander ?? -1);
    const leaderName = leader?.name ? `de ${game.rulerName(leader)}` : `do ${game.nation(game.me.nation)?.generalTitle}`;
    const led = units.filter((x) => x.commanded).length;
    if (units.length === 1 && u.route) return [def?.name ?? u.kind, `${routeText(u.route)}${alert}`];
    if (units.length === 1 && u.class === "Merchant") {
      return [def?.name ?? u.kind, `${u.order}${alert}\nPara usá-lo, clique com o botão direito em um recurso exclusivo ou, com tropas, em uma cidade livre.`];
    }
    const command = `${troops}/${auras.reduce((sum, a) => sum + a.troops, 0)}`;
    if (units.length > 1) {
      // Os tipos e as quantidades estão nos ícones, e os bônus de comando, na dica do ícone de quem comanda.
      const orders = auras.length ? `Comanda ${command}` : led ? `${led} sob o comando ${leaderName}` : "";
      return [`${units.length} unidades`, [orders, alert].filter(Boolean).join("\n")];
    }
    const orders = auras.length ? `, comanda ${command}:\n${commandText(auras[0])}` : led ? `\nSob o comando ${leaderName}` : "";
    return [u.name ? game.rulerName(u) : def ? unitName(def, u.tier) : u.kind,
      `${def?.supplyRadius ? `Protege do atrito a até ${def.supplyRadius} tiles` : `Ataque ${u.attack}   Armadura ${u.armor}`}\n${u.order}${alert}${orders}`];
  }

  /** O que a carruagem de comércio faz agora e se já rende. */
  function routeText({ home, target, returning, trading, active }: NonNullable<Unit["route"]>): string {
    const name = (id: number) => {
      const m = game.building(id);
      const city = m && game.snap.cities.filter((c) => c.owner === m.owner)
        .sort((a, b) => Math.hypot(a.tile[0] - m.tile[0], a.tile[1] - m.tile[1]) - Math.hypot(b.tile[0] - m.tile[0], b.tile[1] - m.tile[1]))[0];
      return marketName(id, city?.id ?? null);
    };
    if (target === null) return "Sem outro mercado para visitar";
    if (!trading) return "Fora da rota: não rende";
    return `${returning ? "Voltando de" : "A caminho de"} ${name(target)}\n${active ? "Em operação: rende Riqueza" : `Primeira viagem: rende ao voltar a ${name(home)}`}`;
  }

  function buildingText(b: Building): [string, string] {
    const city = game.snap.cities.find((c) => c.id === b.city);
    const market = hud?.trade?.market === b.id ? hud.trade : null;
    const workers = b.slots ? `Trabalhadores ${b.workers}/${b.slots}\n${market ? `${marketText(market)}\n` : b.efficiency !== 100 ? `${yieldText(b.efficiency)}\n` : ""}` : "";
    if (b.disabled && b.complete && !b.demolition) {
      return [buildingName(b.kind, b.wonder), `Desativada: veio com uma cidade conquistada.${b.hp < b.maxHp ? "\nDanificada (use cidadãos para reformar)" : ""}`];
    }
    const source = game.snap.sites.find((s) => s.post === b.id);
    if (source && !b.demolition) return [`${buildingName(b.kind, null)}: ${game.siteName(source)}`, siteText(source)[1]];
    const status = b.demolition ? `Demolindo, ${queueProgress([b.demolition])}%. Clique no ícone para cancelar.`
      : !b.complete
      ? `Em construção ${Math.floor((b.progress * 100) / Math.max(1, b.required))}%`
      // As construções militares treinam e pesquisam ao mesmo tempo.
      : b.queue.length || b.research.length ? [
          b.queue.length && `${isAutomatic(b.queue[0].kind) ? "Sucessão em curso" : `Treinando ${unitTitle(b.queue[0].kind)}`}, ${queueProgress(b.queue)}%`,
          // Com as duas coisas, o nome da pesquisa fica só no cartão dela, para a fila de treino caber aqui.
          b.research.length && `${b.queue.length ? "Pesquisa em curso" : `Pesquisando ${queueTitle(b.research[0].kind)}`}, ${queueProgress(b.research)}%`,
        ].filter(Boolean).join("\n")
      : b.hp < b.maxHp ? "Danificada (use cidadãos para reformar)" : "Operacional";
    const rally = b !== game.trainingBuilding || b.queue.length || b.demolition ? ""
      : b.autoRally ? `\nEncontro automático: ${AUTO_RALLIES.find(([kind]) => kind === b.autoRally)?.[1].toLowerCase() ?? ""}${b.rally ? "" : ", sem vagas"}.`
      : b.rally ? "\nPonto de encontro definido. Clique direito na construção remove."
      : "\nClique direito no mapa: ponto de encontro.";
    const next = b === game.researchBuilding && b !== game.trainingBuilding && !b.research.length && !b.demolition ? "\nClique numa pesquisa para começar." : "";
    return [city ? `${city.name}` : buildingName(b.kind, b.wonder),
      `${city ? `${cityText(city)}\n` : ""}${workers}${status}${rally}${next}`];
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

  function trainButtons(b: Building, hud: HudInfo): HTMLElement[] {
    const { me } = game;
    return game.data.units
      .filter((d) => d.trainedAt === (game.buildingDef(b.kind)?.worksAs ?? b.kind) && !d.automatic && d.minAge <= me.age && (!d.nationOnly || d.nationOnly === me.nation))
      .map((d) => {
        const name = unitName(d, me.age);
        const wagon = d.class === "Trade";
        const quota = wagon ? hud.trade && { owned: hud.trade.owned, limit: Number(hud.trade.destinations.length > 0) } : hud.unitLimits[d.id];
        const aura = hud.command[d.id];
        const merchant = d.class === "Merchant";
        return button(`${d.nationOnly ? "★ " : ""}${name}`, (e) => {
          // A simulação aceita só as que cabem na fila e nos recursos.
          for (let i = 0; i < (e.shiftKey || game.queueing ? 5 : 1); i++) {
            game.issue({ TrainUnit: { owner: game.localPlayer, building: b.id, unitKind: d.id } });
          }
          game.playSound("order");
        }, {
          note: costChips(d.cost),
          icon: iconUrl(d.id),
          badge: quota ? `${quota.owned}/${quota.limit}` : undefined,
          disabled: quota ? quota.owned >= quota.limit : wagon,
          tip: {
            title: `Treinar ${name}`,
            cost: costChips(d.cost),
            body: wagon ? `Vida ${d.hp}. Não luta.\nCada mercado tem uma. Ela visita os seus outros mercados sozinha, um de cada vez, sempre pelas ruas e estradas. Cada destino rende Riqueza depois da primeira ida e volta, mais quanto maior a distância, e só enquanto ela existir.\nMercadores deste mercado: 50%; com 2 destinos visitados, 75%; com 3, 100%.\n` +
              (quota?.limit ? quota.owned >= quota.limit ? "Este mercado já tem a sua." : "" : "Requer outro mercado no império.")
              : merchant ? `Vida ${d.hp}. Não luta.\nErgue um entreposto num recurso exclusivo do mapa: enquanto ele estiver de pé, seu império recebe a produção e a vantagem dele. Com tropas junto, toma uma cidade independente.\nNos dois casos ele se estabelece ali e sai de cena.\nLimite: ${d.maxPerTrainer} por Mercado, em campo e em treino.`
              : `Vida ${d.hp}   ${d.supplyRadius ? "" : `Ataque ${d.attack}   `}Armadura ${d.armor}\n${d.supplyRadius
              ? `Não luta. Em solo inimigo, livra do atrito as suas tropas a até ${d.supplyRadius} tiles. Mandada atacar, acompanha o grupo a distância.\n` : ""}${aura
              ? `Selecione-o com tropas para pôr até ${aura.troops} sob o comando dele. A até ${aura.radius} tiles: ${commandText(aura)}. Com ele na seleção, todos marcham em formação.\nLimite: ${d.maxPerTrainer} por Castelo.`
              : "Shift + clique: enfileira 5."}`,
          },
        });
      });
  }

  /** Comprar e vender cada recurso por Riqueza, um embaixo do outro. A seta diz se o preço está acima ou abaixo do normal. */
  function exchangeButtons(b: Building, { exchange }: HudInfo): HTMLElement[] {
    if (!exchange) return [];
    const { lot, goods } = exchange;
    const { resources } = game.me;
    return goods.flatMap(({ resource, pct, buy, sell }) => [true, false].map((buying) => {
      const key = resource.toLowerCase() as ResourceKey;
      const name = RESOURCES.find(([id]) => id === key)![1];
      const price = buying ? buy : sell;
      const poor = buying ? resources.wealth < buy : resources[key] < lot;
      const verb = buying ? "Comprar" : "Vender";
      const trend = pct === 100 ? "normal" : `${Math.abs(pct - 100)}% ${pct > 100 ? "acima" : "abaixo"} do normal`;
      return button(verb, (e) => {
        // A simulação aceita só os que os recursos pagam, cada um pelo preço que o anterior deixou.
        for (let i = 0; i < (e.shiftKey || game.queueing ? 5 : 1); i++) {
          game.issue({ Exchange: { owner: game.localPlayer, building: b.id, resource, buy: buying } });
        }
        game.playSound("order");
      }, {
        icon: iconUrl(key), disabled: poor,
        note: h("span.price", {}, h("img", { src: iconUrl("wealth"), alt: "Riqueza" }), `${buying ? "−" : "+"}${price}`,
          pct !== 100 && h("i", {}, pct > 100 ? "▲" : "▼")),
        tip: {
          title: `${verb} ${lot} de ${name}`,
          body: `${buying ? "Custa" : "Rende"} ${price} de Riqueza. Preço ${trend}.\n` +
            `Cada compra sobe o preço, e cada venda o baixa, para todos os impérios. Com o tempo, ele volta ao normal.\n` +
            (poor ? buying ? "Riqueza insuficiente." : `Você tem menos de ${lot} de ${name}.` : `${touchScreen ? "Com ×5 ligado" : "Shift + clique"}: ${verb.toLowerCase()} 5 vezes.`),
        },
      });
    }));
  }

  /** Um por destino do mercado, com o que rende: clicar vai até a carruagem, se ela estiver a caminho dele, ou até o destino. */
  function routeButtons(hud: HudInfo): HTMLElement[] {
    const { wagon = null, destinations = [] } = hud.trade ?? {};
    const NOTES = { Pending: "não visitado", FirstTrip: "1ª viagem", Active: "", Stopped: "fora da rota" };
    return destinations.map(({ market, city, state, current, income }) => {
      const name = marketName(market, city);
      const gain = `+${perMinute(income)}/min`;
      return button(name, click(() => {
        const [unit, b] = [current && wagon !== null ? game.unit(wagon) : undefined, game.building(market)];
        if (unit) {
          game.selectedUnits = [unit.id];
          game.selectedBuilding = null;
          [game.camera.x, game.camera.z] = [unit.x, unit.y];
        } else if (b) [game.camera.x, game.camera.z] = [b.tile[0] + b.footprint / 2, b.tile[1] + b.footprint / 2];
      }), {
        icon: iconUrl(current ? "trade_wagon" : game.building(market)?.kind ?? "market"),
        active: state === "Active", note: NOTES[state] || gain,
        tip: {
          title: `Destino: ${name}`,
          body: `${{
            Pending: wagon === null ? "Este mercado não tem carruagem." : "A carruagem ainda não foi até lá.",
            FirstTrip: "Na primeira viagem: começa a render quando ela voltar.",
            Active: current ? "Já visitado. A carruagem está nesta viagem." : "Já visitado.",
            Stopped: "A carruagem saiu da rota e não rende. Selecione-a e use Retomar rota.",
          }[state]}\n${state === "Active" ? "Rende" : "Renderá"} ${gain} de Riqueza, sem contar o bônus do império.\nClique para ir até ${current ? "a carruagem" : "o destino"}.`,
        },
      });
    });
  }

  /** No Palácio Imperial, quem reina: clicar vai até ele. */
  function rulerButtons(b: Building, hud: HudInfo): HTMLElement[] {
    const kind = game.data.units.find((d) => d.trainedAt === b.kind && d.automatic);
    const ruler = kind && b.complete && game.rulerOf(b.owner);
    if (!ruler) return [];
    const deed = game.data.leaders.flatMap((l) => l.leaders).find((l) => l.name === ruler.name)?.deed;
    const aura = hud.command[kind.id];
    return [button(game.rulerName(ruler), click(() => game.showRuler()), {
      icon: iconUrl(kind.id), note: deed,
      tip: {
        title: game.rulerName(ruler),
        body: `${deed}.\nClique para ir até ele. Selecione-o com tropas para pôr até ${aura.troops} sob o comando dele. A até ${aura.radius} tiles: ${commandText(aura)}.\n` +
          `Se ele morrer, outro líder assume em ${Math.round(kind.trainTicks / TICKS_PER_SECOND)} s, sem custo, enquanto o Palácio estiver ativo.`,
      },
    })];
  }

  const freeJobs = (kind: string) => game.snap.buildings
    .filter((b) => b.owner === game.localPlayer && (game.buildingDef(b.kind)?.worksAs ?? b.kind) === kind && b.complete && !b.disabled && !b.demolition)
    .reduce((sum, b) => sum + Math.max(0, b.slots - b.workers), 0);

  /** Um por tipo de construção; só um fica ligado, e clicar nele de novo desliga. */
  function autoRallyButtons(b: Building): HTMLElement[] {
    if (!game.data.buildings.find((d) => d.id === b.kind)?.isCityCenter) return [];
    // As de eras futuras só aparecem quando já podem ser construídas.
    const available = AUTO_RALLIES.filter(([kind]) => game.data.buildings.some((d) => d.id === kind && d.minAge <= game.me.age));
    return available.map(([kind, label]) => {
      const active = b.autoRally === kind;
      const quota = cityQuota(kind);
      const growth = game.citySizes.map((s) => `${s.limits[kind]} no ${s.name}${s.minKinds ? ` (${s.minKinds} tipos de construção)` : ""}`).join(", ");
      return button(label, () => {
        game.issue({ SetAutoRally: { owner: game.localPlayer, building: b.id, kind: active ? null : kind } });
        game.playSound("order");
      }, {
        icon: iconUrl(kind), active, note: plural(freeJobs(kind), "vaga livre", "vagas livres"),
        badge: quota ? `${quota.owned}/${quota.limit}` : undefined,
        tip: {
          title: `Encontro automático: ${label.toLowerCase()}`,
          body: "Cada cidadão criado aqui vai sozinho ocupar a vaga livre mais próxima. Sem vagas, ele espera ocioso ao lado do Centro Urbano.\n" +
            (active ? "Ligado. Clique de novo para desligar." : "Substitui o ponto de encontro atual.") +
            (quota ? `\n${label} desta cidade: ${quota.owned} de ${quota.limit}. O limite sobe com o centro: ${growth}.` : ""),
        },
      });
    });
  }

  /** Numa construção principal conquistada, o que falta para ela voltar a funcionar. */
  function reactivationButtons(b: Building, hud: HudInfo): HTMLElement[] {
    if (!b.disabled || !b.complete || !hud.reactivation) return [];
    const { can, cost } = hud.reactivation;
    const name = buildingName(b.kind, null);
    const def = game.buildingDef(b.kind);
    const status = hud.buildings[b.kind]?.owned ? `Seu império já tem: ${name}. Para trocar, demola a outra (Delete).`
      : def && def.minAge > game.me.age ? `Requer ${game.data.ages[def.minAge].name}.`
      : !canAfford(game.me.resources, cost) ? "Recursos insuficientes." : "";
    return [button("Reativar", () => {
      game.issue({ Reactivate: { owner: game.localPlayer, building: b.id } });
      game.playSound("build");
    }, {
      icon: iconUrl(b.kind), note: costChips(cost), disabled: !can,
      tip: {
        title: `Reativar: ${name}`, cost: costChips(cost),
        body: [def?.description, "Metade do custo de uma nova. Cada império só mantém uma de cada construção principal ativa.", status].filter(Boolean).join("\n"),
      },
    })];
  }

  function buildButton(def: BuildingDef, hud: HudInfo): HTMLElement {
    const { owned, limit, full } = hud.buildings[def.id] ?? { owned: 0, limit: null, full: false };
    const workers = def.id === "lumber_camp"
      ? "Trabalhadores: 1 a 5 (conforme o tamanho da mata próxima)"
      : def.maxWorkers > 0 ? `Trabalhadores: até ${def.maxWorkers} cidadão(s)`
      : "Trabalhadores: nenhum (estrutura militar ou cívica)";
    const lines = [def.description, workers];
    if (def.maxPerCity !== null && limit !== null) {
      const principal = game.data.buildings.find((d) => d.replaces === def.id);
      lines.push(`Limite: ${def.maxPerCity} por cidade (atual: ${owned}/${limit}; funde mais cidades para ampliar).` +
        (principal ? ` Não cabe na cidade em que está: ${buildingName(principal.id, null)}.` : ""));
    }
    if (def.maxPerCity === null && limit !== null && !def.isPrincipal) {
      const sizes = game.citySizes.map((s) => `${s.limits[def.id]} no ${s.name}`).join(", ");
      lines.push(`Limite de cada cidade, pelo tamanho do Centro Urbano: ${sizes}. No império: ${owned}/${limit}.`,
        full ? "Todas as suas cidades estão cheias. Ergua tipos diferentes de construção para o centro crescer, ou funde outra cidade."
          : "Conta para a cidade mais próxima, mesmo fora do alcance dela.");
    }
    if (def.isPrincipal) {
      if (!def.maxWorkers) lines.pop();
      lines.push(`Única no império: para mudá-la de cidade, demola a atual. Se a cidade for conquistada, ela fica desativada. Requisito: dentro do alcance de uma cidade sua.`);
      if (def.replaces) {
        lines.push(`Ocupa o lugar da construção comum da cidade (${buildingName(def.replaces, null)}). Se já houver uma, ela sai quando esta fica pronta, e o que estava nela passa para cá.`);
      }
    }
    if (def.isCityCenter) {
      lines.push(`Cresce com os tipos diferentes de construção da cidade: ${game.citySizes.slice(1).map((s) => `${s.name} com ${s.minKinds}`).join(", ")}.`);
    }
    if (def.isCityCenter) lines.push("Requisito: dentro das suas fronteiras e a pelo menos 10 tiles de outra cidade. A primeira em outra terra, do outro lado do mar, pode ficar em qualquer lugar perto da costa.");
    if (def.boosts) {
      const [resource, producers] = RESOURCE_NAMES[def.boosts];
      lines[1] = `As ${producers} da cidade rendem +${def.boostPct}%, e o limite de coleta de ${resource} sobe ${def.boostCap}/min.`;
    }
    if (!def.requiresBorder) lines.push("Pode ficar fora do império, menos em solo inimigo. Rende 15% a menos fora das cidades e 33% a menos fora do império.");
    if (def.requiresShore) lines.push("Requisito: construir em costa próxima à água.");
    const name = game.buildingName(def.id);
    return button(name, () => {
      game.commandMode = "default";
      game.placing = { kind: def.id, wonder: null };
      game.playSound("build");
    }, {
      icon: iconUrl(def.id),
      badge: limit === null ? undefined : `${owned}/${limit}`,
      active: game.placing?.kind === def.id,
      disabled: full || (def.isPrincipal && owned > 0) || !canAfford(game.me.resources, def.cost),
      tip: { title: name, cost: costChips(def.cost), body: lines.join("\n") },
    });
  }

  /** A última pesquisa ou era pedida: o segundo clique de um clique duplo não a cancela. */
  let asked = { id: "", at: 0 };
  /** Eras e pesquisas da Biblioteca, em grupos de ícones. Cada clique põe uma na fila ou a tira de lá. */
  function researchButtons(b: Building, hud: HudInfo): HTMLElement[] {
    const { me, data } = game;
    const seconds = (ticks: number) => `Duração: ${Math.round(ticks / TICKS_PER_SECOND)} s.`;
    const elsewhere = (id: string) => game.snap.buildings
      .find((o) => o.owner === me.id && o.id !== b.id && o.research.some((r) => r.kind === id));
    const place = (id: string) => b.research.findIndex((r) => r.kind === id);
    const ask = (id: string, command: Command) => click(() => {
      asked = { id, at: performance.now() };
      game.issue(command);
    });
    const cancel = (id: string) => () => {
      if (asked.id === id && performance.now() - asked.at < 500) return;
      click(() => cancelResearch(elsewhere(id) ?? b, id))();
    };

    const age = (() => {
      const next = data.ages[me.age + 1];
      if (!next) return null;
      const cost = hud.ageCost ?? next.cost;
      const [queued, missing] = [place(next.id) >= 0 || Boolean(elsewhere(next.id)), next.requiredTechs - me.libraryTechs];
      return button(next.name, queued ? cancel(next.id) : ask(next.id, { AdvanceAge: { owner: me.id, building: b.id } }), {
        icon: iconUrl(next.id), disabled: !queued && !hud.canAdvance, primary: hud.canAdvance, active: queued,
        badge: missing > 0 ? `${me.libraryTechs}/${next.requiredTechs}` : undefined,
        tip: {
          title: `Avançar para ${next.name}`, cost: costChips(cost),
          body: ["Melhora todas as tropas, amplia as fronteiras e libera construções e pesquisas.", seconds(next.researchTicks),
            queued ? `Em andamento.\n${cancelText(elsewhere(next.id) ?? b, next.id)}` : missing > 0 ? `Faltam ${plural(missing, "pesquisa", "pesquisas")} da Biblioteca (requer ${next.requiredTechs}).` : ""]
            .filter(Boolean).join("\n"),
        },
      });
    })();

    const tech = (t: TechDef, step?: string) => {
      const [done, position] = [me.techs.includes(t.id), place(t.id)];
      const queued = position >= 0 || Boolean(elsewhere(t.id));
      const required = data.techs.find((r) => r.id === t.requires);
      const cost = hud.techs[t.id]?.cost ?? t.cost;
      const [effect, value] = typeof t.effect === "string" ? [t.effect, 0] : Object.entries(t.effect)[0];
      const gain = Array.isArray(value)
        ? `Coleta e limite de ${RESOURCE_NAMES[value[0]]?.[0]} +${value[1]}% em todo o império`
        : typeof value === "object" && "class" in value
        ? [value.attackPct && `Ataque ${TROOP_NAMES[value.class]} +${value.attackPct}%`,
            value.armor && `Armadura ${TROOP_NAMES[value.class]} +${value.armor}`].filter(Boolean).join("\n")
        : typeof value === "object" && "troops" in value
        ? `Cada General, e o Imperador, comanda mais ${value.troops} tropas e dá a elas mais ${commandText(value)}`
        : typeof value === "object"
        ? `Vida de todas as unidades +${value.hpPct}%\nInvasores sofrem ${value.attritionPct}% mais atrito`
        : EFFECTS[effect]?.(value) ?? "";
      const status = done ? "Concluída."
        : queued ? `${position > 0 ? `Na fila, posição ${position + 1}.` : "Em andamento."}\n${cancelText(elsewhere(t.id) ?? b, t.id)}`
        : me.age < t.minAge ? `Requer ${data.ages[t.minAge].name}.`
        : required && !me.techs.includes(required.id) && place(required.id) < 0 ? `Requer ${required.name}.`
        : !canAfford(me.resources, cost) ? "Recursos insuficientes." : "";
      return button(t.name, queued ? cancel(t.id) : ask(t.id, { ResearchTech: { owner: me.id, building: b.id, techId: t.id } }), {
        icon: iconUrl(t.id), active: done || queued, disabled: !queued && !hud.techs[t.id]?.can,
        badge: done ? "✓" : position >= 0 ? `${position + 1}º` : step,
        tip: {
          title: t.name, cost: done ? undefined : costChips(cost),
          body: [gain, t.borderBonus ? `Alcance das cidades +${t.borderBonus} tiles` : "",
            done ? "" : seconds(t.researchTicks), status].filter(Boolean).join("\n"),
        },
      });
    };

    const group = (id: string, title: string, buttons: HTMLElement[]) =>
      h(`section.research.${id}`, {}, h("h3", {}, h("img", { src: iconUrl(id), alt: "" }), title), h("div", {}, ...buttons));
    const ages = age ? [group("age", "Era", [age])] : [];
    const sources = game.buildingDef(b.kind)?.researchesFor ?? [];
    if (sources.includes(LIBRARY)) {
      // São pesquisas demais para mostrar todas: cada botão é uma linha, no próximo passo que ainda não foi pedido.
      const line = (first: TechDef) => {
        const steps = [first];
        for (let next; (next = data.techs.find((t) => t.requires === steps[steps.length - 1].id)); ) steps.push(next);
        const at = steps.findIndex((t) => !me.techs.includes(t.id) && place(t.id) < 0 && !elsewhere(t.id));
        const index = at < 0 ? steps.length - 1 : at;
        return tech(steps[index], `${index + 1}/${steps.length}`);
      };
      return [...ages, ...LIBRARY_GROUPS.map(([id, title, kinds]) =>
        group(id, title, kinds.flatMap((kind) => data.techs.filter((t) => t.building === kind && !t.requires)).map(line)))];
    }
    const here = data.techs.filter((t) => t.building === b.kind || sources.includes(t.building)).map((t) => ({ t, element: tech(t) }));
    const all = here.map(({ element }) => element);
    if (here.some(({ t }) => t.building === "temple")) return [group("faith", "Fé", all)];
    if (data.units.some((d) => d.trainedAt === b.kind)) return [group("military", "Pesquisas", all)];
    if (b.kind !== LIBRARY) return [group("commerce", `Técnicas: ${buildingName(b.kind, null)}`, all)];
    return [
      ...ages,
      ...BRANCHES.map(([branch, title]) =>
        group(branch.toLowerCase(), title, here.filter(({ t }) => t.branch === branch).map(({ element }) => element))),
    ];
  }

  /** Grupo com título; vazio, não aparece. */
  const orders = (id: string, title: string, buttons: HTMLElement[]) =>
    buttons.length ? [h(`section.orders.${id}`, {}, h("h3", {}, title), h("div", {}, ...buttons))] : [];

  function actionButtons(hud: HudInfo): HTMLElement[] {
    const b = game.selectedBuilding !== null && game.building(game.selectedBuilding);
    if (b && b.demolition) return [];
    const source = b && game.snap.sites.find((s) => s.post === b.id);
    if (source) return siteDetails(source);
    if (b) {
      if (b.disabled) return orders("reactivation.cards", "Construção desativada", reactivationButtons(b, hud));
      return [
        ...orders("training.cards", "Criação de unidades", trainButtons(b, hud)),
        ...orders("exchange", `Compra e venda, de ${hud.exchange?.lot} em ${hud.exchange?.lot}`, exchangeButtons(b, hud)),
        ...orders("routes.cards", "Rotas de comércio", routeButtons(hud)),
        ...orders("ruler.cards", "No trono", rulerButtons(b, hud)),
        ...orders("rally.cards", "Encontro automático", autoRallyButtons(b)),
        ...(b === game.researchBuilding ? researchButtons(b, hud) : []),
      ];
    }
    const units = selectedUnits();
    if (!units.length) return game.site ? siteDetails(game.site) : [];
    const troops = units.some(isMilitary);
    const citizens = units.some((u) => u.class === "Citizen");
    const available = game.data.buildings.filter((d) => citizens && !d.isWonder && !d.byMerchant && d.minAge <= game.me.age);

    const movement = [commandButton("Mover", "move", "move",
      "Marcha até o local clicado. O clique direito faz o mesmo. Com um General na seleção, o grupo vai em formação; sem ele, vai solto. As tropas andam juntas, na velocidade da mais lenta.")];
    if (troops) {
      movement.push(button("Explorar", () => game.toggleExplore(), {
        icon: iconUrl("explore"),
        active: game.exploring,
        tip: {
          title: "Explorar (X)",
          body: "As tropas vão sozinhas aos pontos do mapa ainda não explorados, sem parar para lutar, e deixam o território inimigo por último. Clique de novo, ou dê outra ordem, para encerrar.",
        },
      }));
    }
    if (units.every((u) => u.route)) {
      movement.push(button("Retomar rota", () => game.resumeTrade(), {
        icon: iconUrl("trade_wagon"), active: units.every((u) => u.route?.trading),
        tip: {
          title: "Retomar rota",
          body: "Volta a visitar os seus mercados. Fora da rota, a carruagem não rende, mas o que já visitou continua valendo na volta.\nPara escolher o próximo destino, clique com o botão direito em um mercado seu.",
        },
      }));
    }
    const combat = troops ? [commandButton("Atacar", "attack", "attack",
      "Ataca uma unidade ou construção inimiga. O clique direito no alvo faz o mesmo.")] : [];
    if (units.some((u) => game.isGeneral(u))) {
      combat.push(button("Tropas", () => game.selectCommand(), {
        icon: iconUrl("command"),
        tip: {
          title: "Tropas do General (C)",
          body: "Seleciona o General com todo o grupo dele, para dar uma ordem só. O grupo é o das tropas selecionadas com ele da última vez: selecione outras junto com ele para trocar.",
        },
      }));
    }
    const formations = game.leading ? (Object.entries(FORMATIONS) as [keyof typeof FORMATIONS, string][]).map(([id, label]) =>
      button(label, () => {
        game.setFormation(id);
        game.playSound("order");
      }, {
        icon: iconUrl(id.toLowerCase()),
        active: game.formation === id,
        tip: { title: `Formação: ${label}`, body: `${STRATEGIES[id]}\nA tecla G alterna.` },
      })) : [];
    const stances = units.some((u) => isMilitary(u) && u.class !== "Supply")
      ? (Object.entries(STANCES) as [keyof typeof STANCES, readonly [string, string]][]).map(([id, [label, body]]) =>
        button(label, () => game.setStance(id), {
          icon: iconUrl(`stance_${id.toLowerCase()}`),
          active: game.stances.includes(id),
          tip: {
            title: `Modo: ${label} (V)`,
            body: `${body}\nVale para tropas sem ordens; uma ordem sua vem sempre antes. A tecla V alterna os modos.`,
          },
        })) : [];
    const works = citizens ? [commandButton("Reformar", "repair", "repair",
      "Envia os cidadãos selecionados para reparar uma construção aliada ou concluir uma obra.")] : [];

    // Tropas e cidadãos juntos têm ordens demais: num grupo só, sobra espaço para todas as construções.
    const commands = troops && citizens ? orders("mixed", "Ordens", [...movement, ...combat, ...stances, ...formations, ...works]) : [
      ...orders("movement", "Movimento", movement),
      ...orders("combat", "Combate", combat),
      ...orders("stance", "Modo", stances),
      ...orders("formation", "Formação", formations),
      ...orders("works", "Obras", works),
    ];
    return [
      ...commands,
      ...BUILDING_GROUPS.flatMap(([id, title]) =>
        orders(id, title, available.filter((d) => buildingGroup(d) === id).map((d) => buildButton(d, hud)))),
    ];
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

  let caravans: { worldId: number; units: Map<number, number> } | null = null;
  /** Avisa quando uma carruagem de comércio é destruída: a renda dela acaba junto. */
  function announceWagons(): void {
    const { worldId, snap, localPlayer } = game;
    const before = caravans;
    caravans = { worldId, units: new Map(snap.units.filter((u) => u.owner === localPlayer && u.route).map((u) => [u.id, u.hp / u.maxHp])) };
    if (before?.worldId !== worldId) return;
    // Quem some com a vida cheia foi dispensado pelo jogador.
    const lost = [...before.units].filter(([id, hp]) => hp < 1 && !caravans!.units.has(id)).length;
    if (lost) game.showToast(`${plural(lost, "carruagem de comércio destruída", "carruagens de comércio destruídas")}: a renda dos destinos dela acabou.`);
  }

  let reign: { worldId: number; id?: number; name: string } | null = null;
  /** Avisa quando o Imperador assume e quando morre. */
  function announceRuler(): void {
    const { worldId, data, snap, localPlayer } = game;
    const before = reign;
    const ruler = game.rulerOf(localPlayer);
    if (before?.worldId === worldId && ruler?.id === before.id) return;
    reign = { worldId, id: ruler?.id, name: ruler ? game.rulerName(ruler) : "" };
    // Partida recém-aberta: quem já reinava não é novidade.
    if (before?.worldId !== worldId) return;
    if (ruler) return game.showToast(`${game.rulerName(ruler)} assume o trono.`);
    const palace = snap.buildings.some((b) =>
      b.owner === localPlayer && b.complete && !b.disabled && data.buildings.some((d) => d.id === b.kind && d.isPalace));
    game.showToast(`${before.name} morreu. ${palace ? "A sucessão já começou no Palácio Imperial." : "Sem Palácio Imperial, ninguém assume."}`);
  }

  let held: { worldId: number; sites: Map<number, number | null> } | null = null;
  /** Avisa quando um recurso exclusivo ou uma cidade independente passa a ser do jogador, ou deixa de ser. */
  function announceSites(): void {
    const { worldId, snap, localPlayer } = game;
    const before = held;
    held = { worldId, sites: new Map(snap.sites.map((s) => [s.id, s.holder])) };
    if (before?.worldId !== worldId) return;
    for (const site of snap.sites) {
      const old = before.sites.get(site.id);
      if (old === undefined || old === site.holder || (old !== localPlayer && site.holder !== localPlayer)) continue;
      const [name, boon] = [game.siteName(site), game.siteBoon(site)];
      if (site.holder === localPlayer) {
        game.playSound("complete");
        game.showToast(`Sob seu controle: ${name}. ${boon ? `${boonLines(boon).slice(0, 3).join(", ")}.` : ""}`);
      } else game.showToast(site.holder === null ? `Você perdeu ${name}.` : `${game.playerNation(site.holder)?.name} tomou ${name} de você.`);
    }
  }

  let sizes: { worldId: number; cities: Map<number, number> } | null = null;
  /** Avisa quando um Centro Urbano do jogador muda de tamanho. */
  function announceCitySizes(): void {
    const { worldId, snap, localPlayer, citySizes } = game;
    const before = sizes;
    const mine = snap.cities.filter((c) => c.owner === localPlayer);
    sizes = { worldId, cities: new Map(mine.map((c) => [c.id, c.size])) };
    if (before?.worldId !== worldId) return;
    for (const { id, name, size } of mine) {
      const old = before.cities.get(id);
      if (old === undefined || old === size) continue;
      const { name: label, limits } = citySizes[size];
      const room = SIZED.map(([kind, one, many]) => plural(limits[kind], one, many)).join(", ");
      game.showToast(`${name} ${size > old ? "cresceu" : "encolheu"}: centro ${label}, até ${room}.`);
    }
  }

  let seized: { worldId: number; ids: number[] } | null = null;
  /** Avisa quando uma construção principal chega desativada com a cidade conquistada. */
  function announceSeized(): void {
    const { worldId, snap, localPlayer } = game;
    const before = seized;
    const mine = snap.buildings.filter((b) => b.owner === localPlayer && b.disabled);
    seized = { worldId, ids: mine.map((b) => b.id) };
    if (before?.worldId !== worldId) return;
    const fresh = mine.filter((b) => !before.ids.includes(b.id)).map((b) => buildingName(b.kind, null));
    if (fresh.length) game.showToast(`Você conquistou ${fresh.join(", ")}. Selecione cada construção para reativá-la.`);
  }

  function updatePanels(): void {
    // Custos e limites mudam devagar: consulta a simulação quatro vezes por segundo.
    const key = `${game.worldId}:${game.localPlayer}:${Math.floor(game.snap.tick / 5)}:${game.me.age}:${game.selectedBuilding}`;
    if (key !== hudKey || !hud) {
      hudKey = key;
      hud = game.hudInfo();
    }
    announceResearch();
    announceRuler();
    announceWagons();
    announceSeized();
    announceCitySizes();
    announceSites();
    const { buildings, wonders, units, techs } = game.data;
    const affordable = [...buildings, ...wonders, ...units, ...techs]
      .map((d) => RESOURCES.map(([key]) => Number(game.me.resources[key] >= d.cost[key])).join("")).join("");
    const classes = new Set(selectedUnits().map((u) => u.class === "Citizen" ? "Citizen" : u.route ? `Trade ${u.route.trading}` : ""));
    const newActionKey = JSON.stringify([
      game.worldId, game.selectedBuilding, game.site?.id, game.site?.holder, game.rulerOf(game.localPlayer)?.id, game.building(game.selectedBuilding ?? -1)?.complete, game.building(game.selectedBuilding ?? -1)?.disabled, hud.reactivation, Boolean(game.building(game.selectedBuilding ?? -1)?.demolition), [...classes], game.me.age, game.formation, game.commandMode, game.exploring, game.stances,
      game.placing, hud.buildings, hud.unitLimits, hud.trade, hud.exchange, hud.exchange && [game.me.resources.wealth, ...hud.exchange.goods.map((g) => game.me.resources[g.resource.toLowerCase() as ResourceKey] >= hud!.exchange!.lot)], hud.command, selectedUnits().some((u) => game.isGeneral(u)), affordable,
      game.building(game.selectedBuilding ?? -1)?.autoRally, game.selectedBuilding !== null && AUTO_RALLIES.map(([kind]) => [freeJobs(kind), cityQuota(kind)]),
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

  let squadKey = "";
  /** Ícones da seleção: o da unidade sozinha ou, num grupo, um por tipo, que filtra a seleção. */
  function updateSquad(): void {
    const units = game.placing || game.commandMode !== "default" ? [] : selectedUnits();
    const site = game.placing ? undefined : game.site;
    portrait.hidden = units.length !== 1 && !site;
    squad.hidden = units.length < 2;
    const face = site ? siteIcon(site) : units[0]?.kind;
    if (!portrait.hidden && face && portrait.src !== iconUrl(face)) portrait.src = iconUrl(face);
    if (squad.hidden) return;
    const kinds = game.data.units
      .map((def) => ({ def, same: units.filter((u) => u.kind === def.id) }))
      .filter(({ same }) => same.length);
    const key = JSON.stringify([game.worldId, kinds.map(({ def, same }) => [def.id, same.length, same[0].tier, same[0].name, hud?.command[def.id]])]);
    if (key === squadKey) return;
    squadKey = key;
    squad.replaceChildren(...kinds.map(({ def, same }) => {
      const name = same[0].name ? game.rulerName(same[0]) : unitName(def, same[0].tier);
      const label = same.length > 1 ? `${name}: ${same.length}` : name;
      const content = [h("img", { src: iconUrl(def.id), alt: name }), same.length > 1 && h("b", {}, `${same.length}`)];
      const aura = hud?.command[def.id];
      // Com um tipo só não há o que filtrar.
      const choice = kinds.length > 1;
      const element = choice ? h("button.kind", { type: "button", ariaLabel: label }, ...content) : h("span.kind", {}, ...content);
      if (choice) {
        onPress(element, (e) => {
          game.selectedUnits = selectedUnits().filter((u) => (u.kind === def.id) !== (e.shiftKey || game.queueing)).map((u) => u.id);
          game.playSound("click");
        });
      }
      tips.set(element, {
        title: label,
        body: [aura && `Tropas a até ${aura.radius} tiles: ${commandText(aura)}.`,
          choice && "Clique: seleciona só este tipo.\nShift + clique: tira este tipo da seleção."].filter(Boolean).join("\n"),
      });
      return element;
    }));
  }

  /** Ícones das unidades ou pesquisas enfileiradas; o primeiro mostra o progresso. */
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
        if (!b || isAutomatic(kind)) return h("span.slot", { title: queueTitle(kind) }, icon);
        const researching = !demolishing && !b.queue.length;
        const slot = h("button.slot", { type: "button", title: demolishing ? "Cancelar a demolição"
          : researching ? `${queueTitle(kind)}. ${cancelText(b, kind)}` : `Cancelar ${queueTitle(kind)} e recuperar o custo`,
        }, icon);
        onPress(slot, click(() => researching ? cancelResearch(b, kind) :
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

  let studiesKey = "";
  /** Pesquisas e eras em curso em todas as construções do jogador, da que termina primeiro à última. */
  function updateStudies(): void {
    const all = game.snap.buildings.filter((b) => b.owner === game.localPlayer).flatMap((b) => {
      let end = 0;
      return b.research.map((item, index) => ({ b, item, index, end: (end += item.left) }));
    }).sort((x, y) => x.end - y.end);
    const shown = all.slice(0, MAX_STUDIES);
    studies.hidden = !all.length;
    studies.classList.toggle("aside", game.drawer !== null);
    const key = `${game.worldId}:${all.length}:${shown.map(({ b, item }) => `${b.id}/${item.kind}`).join()}`;
    if (key !== studiesKey) {
      studiesKey = key;
      studies.replaceChildren(
        ...shown.map(({ b, item }) => h("div.study.paper", {},
          h("img", { src: iconUrl(item.kind), alt: "" }),
          h("strong", {}, queueTitle(item.kind)), h("span"),
          h("small", {}, buildingName(b.kind, b.wonder)))),
        all.length > shown.length && h("div.study.more.paper", {}, `e mais ${all.length - shown.length} na fila`) || "",
      );
    }
    shown.forEach(({ b, item, index }, i) => {
      const row = studies.children[i] as HTMLElement;
      row.classList.toggle("waiting", index > 0 || b.demolition !== null);
      row.style.setProperty("--progress", `${100 * (1 - item.left / Math.max(1, item.total))}%`);
      setText(row.querySelector("span")!, b.demolition ? "parada" : index ? "na fila" : `${Math.ceil(item.left / TICKS_PER_SECOND)} s`);
    });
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

  let townsKey = "";
  /** Um botão por cidade do jogador, a capital primeiro. O nome aparece ao passar o mouse. */
  function updateTowns(): void {
    const mine = game.snap.cities.filter((c) => c.owner === game.localPlayer)
      .sort((a, b) => Number(b.capital) - Number(a.capital));
    const key = JSON.stringify([game.worldId, mine.map((c) => [c.id, c.name, c.capital])]);
    if (key === townsKey) return;
    townsKey = key;
    towns.replaceChildren(...mine.map((city) => {
      const element = h("button.town", { type: "button", ariaLabel: city.capital ? `${city.name}, capital` : city.name },
        h("img", { src: iconUrl("city_center"), alt: "" }), city.capital && h("b", {}, "★"), h("span", {}, city.name));
      onPress(element, click(() => game.centerOn(city)));
      return element;
    }));
  }

  /** Tempo que falta para o aviso de fim de jogo sumir; só corre com a partida em andamento. */
  let notice = { worldId: -1, ms: 0, last: 0 };
  /** Impérios que já tinham caído no último quadro. */
  let fallen = new Set<number>();

  /** Avisa quando um rival perde a última cidade e a guerra continua. */
  function announceFallen(fresh: boolean): void {
    const out = game.rivals.filter((p) => p.defeatedBy != null);
    const news = out.filter((p) => !fallen.has(p.id));
    fallen = new Set(out.map((p) => p.id));
    if (fresh || !news.length || game.snap.winner !== null || game.fallen) return;
    const left = game.rivals.length - out.length;
    game.showToast(`Império derrotado: ${news.map((p) => game.nation(p.nation)?.name).join(", ")}. ` +
      `Última cidade tomada por ${news.map((p) => game.playerNation(p.defeatedBy!)?.name).join(", ")}. ` +
      `${left === 1 ? "Resta 1 rival" : `Restam ${left} rivais`}.`);
  }

  function updateMessages(): void {
    const now = performance.now();
    const { snap, localPlayer, mode } = game;
    const won = snap.winner === localPlayer;
    const lost = !won && (snap.winner !== null || game.fallen);
    /** O jogador caiu, e os outros ainda lutam: ele pode assistir, sem o aviso na frente. */
    const watching = lost && snap.winner === null;
    const fresh = notice.worldId !== game.worldId;
    if (fresh) {
      // Uma partida que já chega decidida (save ou hot reload) não repete o aviso.
      notice = { worldId: game.worldId, ms: won || watching ? 0 : VICTORY_NOTICE_MS, last: now };
    }
    announceFallen(fresh);
    // Com a janela escondida os quadros param; esse intervalo não conta como aviso lido.
    const elapsed = Math.min(250, now - notice.last);
    notice.last = now;
    messages.hidden = !(won || lost) || (mode !== "playing" && mode !== "paused");
    if (messages.hidden) return;
    if ((won || watching) && mode === "playing") notice.ms -= elapsed;
    const conqueror = game.playerNation(game.me.defeatedBy ?? snap.winner!)?.name;
    const champion = game.playerNation(snap.winner ?? -1)?.name;
    setText(victory, won ? `Vitória de ${champion}! Todas as cidades inimigas foram conquistadas.`
      : watching ? `Derrota! ${conqueror} conquistou seu império. Os outros seguem em guerra, e você pode assistir com o mapa aberto.`
      : `Derrota! ${conqueror} conquistou seu império.${champion === conqueror ? "" : ` ${champion} venceu a guerra.`}`);
    finish.hidden = game.campaign?.battle == null || mode !== "playing";
    setText(finish.querySelector<HTMLElement>(".text")!, won ? "Anexar a província e voltar ao mapa" : "Recuar para o mapa da campanha");
    // Na campanha o botão fica: é só por ele que se anexa a província.
    victory.hidden = (won || watching) && notice.ms <= 0;
    messages.hidden = victory.hidden && finish.hidden;
  }

  return {
    update(): void {
      const visible = game.mode === "playing" || game.mode === "paused";
      top.hidden = bottom.hidden = atlas.hidden = groups.hidden = towns.hidden = studies.hidden = !visible;
      if (visible) {
        updateGroups();
        updateTowns();
        updateStudies();
      }
      const idlers = visible
        ? game.snap.units.filter((u) => u.owner === game.localPlayer && u.class === "Citizen" && u.idle).length : 0;
      idle.hidden = !idlers;
      setText(idleCount, `${idlers}`);
      if (visible) {
        updateTop();
        updatePanels();
        updateReport();
        updateSquad();
        updateQueue();
        const [title, body] = selectionText();
        // Sem nada selecionado, o rodapé fica vazio.
        bottom.classList.toggle("empty", !title);
        setText(selectionTitle, title);
        setText(selectionBody, hint(body));
      } else {
        game.drawer = null;
        drawer.hidden = report.hidden = true;
      }
      updateMessages();
      toast.hidden = game.toast.seconds <= 0;
      if (!toast.hidden) setText(toast, game.toast.text);
      const hovered = visible && (touchScreen ? tippedElement() : bottom.querySelector(".actions button:hover, .kind:hover"));
      const content = hovered && tips.get(hovered);
      tip.hidden = !content;
      if (content) {
        setText(tipTitle, hint(content.title));
        setText(tipBody, hint(content.body));
        if (tipCost.firstChild !== (content.cost ?? null)) tipCost.replaceChildren(...(content.cost ? [content.cost] : []));
      }
    },
  };
}
