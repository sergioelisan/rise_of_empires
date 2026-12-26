// As lições do tutorial: o que cada uma ensina, passo a passo, e como saber que o jogador já fez.
// As partidas em que elas acontecem são montadas em crates/sim/src/tutorial.rs, com os mesmos ids.

import type { Game } from "./game";
import type { Building, Site, Tile, Unit } from "./types";

/** O que as lições olham do jogo; os testes jogam as lições com um substituto. */
export type Field = Pick<Game, "snap" | "data" | "localPlayer" | "camera" | "selectedUnits" | "selectedBuilding" | "groups" |
  "formation" | "me" | "site" | "unit" | "building" | "isGeneral" | "issue">;

/** Como o jogo estava quando o passo começou. */
export interface Before { camera: { x: number; z: number; viewHeight: number }; units: number[] }

export interface Scene {
  game: Field;
  before: Before;
  spots: Record<string, Tile>;
  /** Tropas inimigas, pelos ids. */
  squads: Record<string, number[]>;
}

export interface Step {
  title: string;
  text: string;
  /** No lugar de `text` nas telas de toque, quando trocar "clique" por "toque" não basta. */
  touch?: string;
  /** Quanto já foi feito e quanto falta fazer. Sem `goal` nem `done`, o passo só explica e espera um botão. */
  goal?(s: Scene): [number, number];
  done?(s: Scene): boolean;
  /** Lugar do mapa a marcar. */
  spot?(s: Scene): Tile | null;
  /** O que piscar na tela: ícones dos botões de ordens ou, começando com ponto, seletores. */
  point?: string[];
  enter?(s: Scene): void;
}

export interface Lesson {
  id: string;
  name: string;
  /** Uma linha, no menu. */
  summary: string;
  steps: Step[];
  /** Os passos são sugestões: cumprir um mais adiante dispensa os anteriores, e vencer a partida encerra a lição. */
  free?: boolean;
}

// --- O que os passos conferem ---

const mine = (s: Scene): Unit[] => s.game.snap.units.filter((u) => u.owner === s.game.localPlayer);
const soldiers = (s: Scene): Unit[] => mine(s).filter((u) => !["Citizen", "Trade", "Merchant", "Supply"].includes(u.class));
const ofClass = (s: Scene, name: Unit["class"]) => mine(s).filter((u) => u.class === name);
const fresh = (s: Scene, units: Unit[]) => units.filter((u) => !s.before.units.includes(u.id));
const owned = (s: Scene, kind: string): Building[] =>
  s.game.snap.buildings.filter((b) => b.owner === s.game.localPlayer && b.kind === kind);
const ready = (s: Scene, kind: string) => owned(s, kind).filter((b) => b.complete);
const workers = (s: Scene, kind: string) => ready(s, kind).reduce((sum, b) => sum + b.workers, 0);
const chosen = (s: Scene): Unit[] => s.game.selectedUnits.flatMap((id) => s.game.unit(id) ?? []);
const chosenKind = (s: Scene) => s.game.building(s.game.selectedBuilding ?? -1)?.kind;
const cities = (s: Scene) => s.game.snap.cities.filter((c) => c.owner === s.game.localPlayer);
const near = (u: { x: number; y: number }, [x, y]: Tile, reach: number) => Math.hypot(u.x - x - 0.5, u.y - y - 0.5) <= reach;
const alive = (s: Scene, squad: string) => s.squads[squad].flatMap((id) => s.game.unit(id) ?? []);
/** Baixas de um grupo inimigo. */
const beaten = (squad: string) => (s: Scene): [number, number] =>
  [s.squads[squad].length - alive(s, squad).length, s.squads[squad].length];
/** Onde está o primeiro que resta de um grupo inimigo. */
const target = (squad: string) => (s: Scene): Tile | null => {
  const [u] = alive(s, squad);
  return u ? [Math.floor(u.x), Math.floor(u.y)] : null;
};
const middle = (b: Building | undefined): Tile | null =>
  b ? [b.tile[0] + Math.floor(b.footprint / 2), b.tile[1] + Math.floor(b.footprint / 2)] : null;
const at = (kind: string) => (s: Scene) => middle(owned(s, kind)[0]);
/** O lugar sugerido, até haver uma construção do tipo em obras: daí em diante, ela. */
const plot = (spot: string, kind: string, already = 0) => (s: Scene) =>
  middle(owned(s, kind)[already]) ?? s.spots[spot];
const built = (kind: string, count = 1) => (s: Scene) => ready(s, kind).length >= count;
/** Unidades treinadas desde o começo do passo. */
const trained = (count: number, pick: (s: Scene) => Unit[]) => (s: Scene): [number, number] => [fresh(s, pick(s)).length, count];
const hasResearch = (s: Scene, building: string) => s.game.data.techs.some((t) => t.building === building &&
  (s.game.me.techs.includes(t.id) || s.game.snap.buildings.some((b) => b.owner === s.game.localPlayer && b.research.some((r) => r.kind === t.id))));
const wagon = (s: Scene): Tile | null => {
  const [u] = ofClass(s, "Trade");
  return u ? [Math.floor(u.x), Math.floor(u.y)] : null;
};
const general = (s: Scene) => mine(s).find((u) => s.game.isGeneral(u));
const underCommand = (s: Scene) => mine(s).filter((u) => u.commander !== null && u.commander === general(s)?.id);
/** Se um recurso exclusivo ou uma cidade independente já é do jogador. */
const held = (s: Scene, kind: Site["kind"]) => s.game.snap.sites.some((x) => x.kind === kind && x.holder === s.game.localPlayer);
/** A cidade inimiga mais perto da nossa capital. */
const nextCity = (s: Scene): Tile | null => {
  const home = cities(s).find((c) => c.capital)?.tile ?? [0, 0];
  const far = ([x, y]: Tile) => Math.hypot(x - home[0], y - home[1]);
  return s.game.snap.cities.filter((c) => c.owner !== s.game.localPlayer).map((c) => c.tile).sort((a, b) => far(a) - far(b))[0] ?? null;
};
const enemyCity = (s: Scene) => s.game.snap.cities.find((c) => c.tile.join() === s.spots.town.join());

// --- As lições ---

export const LESSON_GROUPS: { title: string; lessons: Lesson[] }[] = [
  {
    title: "Primeiros passos",
    lessons: [
      {
        id: "controls",
        name: "Câmera e tropas",
        summary: "Andar pelo mapa, selecionar e dar ordens",
        steps: [
          {
            title: "Passeie pelo mapa",
            text: "Use as setas do teclado ou encoste o mouse na borda da tela.",
            touch: "Arraste o mapa com um dedo.",
            done: ({ game: { camera }, before }) => Math.hypot(camera.x - before.camera.x, camera.z - before.camera.z) > 6,
          },
          {
            title: "Aproxime e afaste",
            text: "Gire a roda do mouse.",
            touch: "Junte ou afaste dois dedos sobre o mapa.",
            done: ({ game: { camera }, before }) => Math.abs(camera.viewHeight / before.camera.viewHeight - 1) > 0.15,
          },
          {
            title: "Volte à capital",
            text: "Clique no ícone com a estrela, no canto esquerdo. Cada cidade sua tem um. A tecla H faz o mesmo.",
            touch: "Toque no ícone com a estrela, no canto esquerdo. Cada cidade sua tem um.",
            point: [".town"],
            done: (s) => cities(s).some((c) => c.capital && near({ x: s.game.camera.x, y: s.game.camera.z }, c.tile, 4)),
          },
          {
            title: "Selecione uma tropa",
            text: "Clique em um dos soldados perto da cidade. Um clique duplo seleciona todos do mesmo tipo.",
            touch: "Toque em um dos soldados perto da cidade. Dois toques selecionam todos do mesmo tipo.",
            spot: (s) => { const [u] = soldiers(s); return u ? [Math.floor(u.x), Math.floor(u.y)] : null; },
            done: (s) => chosen(s).some((u) => u.class !== "Citizen"),
          },
          {
            title: "Selecione um grupo",
            text: "Clique num ponto vazio e arraste uma caixa em volta de pelo menos quatro soldados.",
            touch: "Toque em Área e arraste uma caixa em volta de pelo menos quatro soldados.",
            goal: (s) => [chosen(s).filter((u) => u.class !== "Citizen").length, 4],
          },
          {
            title: "Mande o grupo marchar",
            text: "Com ele selecionado, clique com o botão direito no lugar marcado. O botão direito sempre dá a ordem que faz sentido ali: andar, atacar, coletar ou reformar.",
            touch: "Com ele selecionado, toque no lugar marcado. O toque sempre dá a ordem que faz sentido ali: andar, atacar, coletar ou reformar.",
            spot: (s) => s.spots.flag,
            goal: (s) => [soldiers(s).filter((u) => near(u, s.spots.flag, 5)).length, 4],
          },
          {
            title: "Guarde o grupo",
            text: "Com as tropas selecionadas, aperte Ctrl + 1. Depois, a tecla 1 ou o botão redondo no canto direito seleciona o grupo de novo.",
            touch: "Com as tropas selecionadas, toque em Grupo. Depois, o botão redondo à direita seleciona o grupo de novo.",
            done: (s) => s.game.groups.some((g) => g?.length > 1),
          },
          {
            title: "Mande explorar",
            text: "Selecione um soldado e escolha Explorar, ou aperte X. Ele percorre sozinho as partes escuras do mapa.",
            touch: "Selecione um soldado e toque em Explorar. Ele percorre sozinho as partes escuras do mapa.",
            point: ["explore"],
            done: (s) => mine(s).some((u) => u.exploring),
          },
          {
            title: "O minimapa",
            text: "O losango no canto mostra o que você já descobriu. Clique nele para levar a câmera até lá, ou com o botão direito para mandar as tropas.",
            touch: "O losango no canto mostra o que você já descobriu. Toque nele para levar a câmera até lá. Para mandar tropas, escolha Mover antes de tocar.",
            point: [".frame"],
          },
        ],
      },
      {
        id: "work",
        name: "Cidadãos e recursos",
        summary: "Treinar cidadãos, coletar e produzir",
        steps: [
          {
            title: "Abra o Centro Urbano",
            text: "Clique na construção do meio da cidade. É nela que nascem os cidadãos.",
            spot: (s) => cities(s)[0]?.tile ?? null,
            done: (s) => chosenKind(s) === "city_center",
          },
          {
            title: "Treine dois cidadãos",
            text: "Clique duas vezes em Cidadão. Cada um custa 50 de alimento. Com Shift, um clique pede cinco.",
            touch: "Toque duas vezes em Cidadão. Cada um custa 50 de alimento. Com ×5 ligado, um toque pede cinco.",
            point: ["citizen"],
            goal: trained(2, (s) => ofClass(s, "Citizen")),
          },
          {
            title: "Encontre quem está parado",
            text: "O número acima do painel conta os cidadãos sem trabalho. Clique nele, ou aperte ponto (.), para ir ao próximo.",
            touch: "O botão com um número conta os cidadãos sem trabalho. Toque nele para ir ao próximo.",
            point: [".idle"],
            done: (s) => chosen(s).some((u) => u.class === "Citizen"),
          },
          {
            title: "Erga uma Madeireira",
            text: "Com o cidadão selecionado, escolha Madeireira e clique no lugar marcado. Ela só cabe na borda de uma floresta: o quadrado dela fica verde onde dá para construir.",
            touch: "Com o cidadão selecionado, escolha Madeireira, leve o quadrado dela até o lugar marcado e toque em Construir. Ela só cabe na borda de uma floresta: o quadrado fica verde onde dá.",
            point: ["lumber_camp"],
            spot: plot("forest", "lumber_camp"),
            done: built("lumber_camp"),
          },
          {
            title: "Ponha mais gente no corte",
            text: "Quem ergueu a Madeireira já trabalha nela. Selecione outro cidadão e clique com o botão direito na construção. Ela tem de 1 a 5 vagas, conforme a mata em volta.",
            touch: "Quem ergueu a Madeireira já trabalha nela. Selecione outro cidadão e toque na construção. Ela tem de 1 a 5 vagas, conforme a mata em volta.",
            spot: at("lumber_camp"),
            goal: (s) => [workers(s, "lumber_camp"), 2],
          },
          {
            title: "Erga uma Mina de Ferro",
            text: "Ela só cabe ao pé de uma montanha. O ferro serve para cavalaria, cerco, Torres e eras novas.",
            point: ["mine"],
            spot: plot("mountain", "mine"),
            done: (s) => built("mine")(s) && workers(s, "mine") > 0,
          },
          {
            title: "Encha a mina sem esforço",
            text: "No Centro Urbano, em Encontro automático, escolha Minas de Ferro. Cada cidadão novo vai sozinho para uma vaga livre.",
            point: ["mine"],
            spot: (s) => cities(s)[0]?.tile ?? null,
            done: (s) => owned(s, "city_center").some((b) => b.autoRally === "mine"),
          },
          {
            title: "Veja funcionar",
            text: "Treine mais um cidadão e deixe que ele encontre o trabalho.",
            point: ["citizen"],
            spot: at("mine"),
            goal: (s) => [workers(s, "mine"), 2],
          },
          {
            title: "Erga outra Fazenda",
            text: "Cada Fazenda dá trabalho a um cidadão só, então você vai precisar de várias. Se faltar gente, treine mais.",
            point: ["farm"],
            spot: plot("field", "farm", 1),
            done: built("farm", 2),
          },
          {
            title: "Leia a sua produção",
            text: "No alto, cada recurso mostra quanto você tem, quanto produz por minuto e o limite. O que passa do limite se perde. Pare o mouse sobre um recurso para ver de onde ele vem.",
            touch: "No alto, cada recurso mostra quanto você tem, quanto produz por minuto e o limite. O que passa do limite se perde. Toque em um recurso para ver de onde ele vem.",
            point: [".plaque"],
          },
        ],
      },
      {
        id: "city",
        name: "A cidade cresce",
        summary: "Aumentar o Centro Urbano e fundar outra cidade",
        steps: [
          {
            title: "Confira o tamanho da cidade",
            text: "Clique no Centro Urbano. Ele é pequeno e sustenta 3 fazendas, 1 madeireira e 1 mina. Com 5 tipos diferentes de construção em volta, passa a médio; você já tem 4.",
            spot: (s) => cities(s)[0]?.tile ?? null,
            done: (s) => chosenKind(s) === "city_center",
          },
          {
            title: "Erga um Moinho",
            text: "É o quinto tipo. Além de fazer o centro crescer, dá +20% às fazendas da cidade. A Serraria e a Fundição fazem o mesmo pela madeira e pelo ferro.",
            point: ["mill"],
            spot: plot("mill", "mill"),
            done: (s) => cities(s).some((c) => c.size > 0),
          },
          {
            title: "Use o espaço novo",
            text: "O centro médio tem mais vida e sustenta 5 fazendas, 2 madeireiras e 2 minas. Erga a quarta Fazenda. Com 8 tipos de construção, ele fica grande.",
            point: ["farm"],
            goal: (s) => [ready(s, "farm").length, 4],
          },
          {
            title: "Erga um Templo",
            text: "Ele aumenta em 3 tiles o alcance da cidade, empurra a fronteira e cura quem está por perto.",
            point: ["temple"],
            done: built("temple"),
          },
          {
            title: "Funde outra cidade",
            text: "Escolha Centro Urbano. Uma cidade nova precisa ficar dentro das suas fronteiras e a pelo menos 10 tiles de qualquer outra. A marca mostra um bom lugar.",
            point: ["city_center"],
            spot: (s) => cities(s)[1]?.tile ?? s.spots.town,
            goal: (s) => [cities(s).length, 2],
          },
          {
            title: "Por que ter várias cidades",
            text: "Cada uma aumenta o território e o limite de coleta, sustenta as próprias fazendas e pode ter o seu Mercado, Templo e Moinho. E você só perde a partida se perder a última.",
          },
        ],
      },
    ],
  },
  {
    title: "O império",
    lessons: [
      {
        id: "research",
        name: "Pesquisas e eras",
        summary: "Usar a Biblioteca e chegar à Era Clássica",
        steps: [
          {
            title: "Vá à Biblioteca",
            text: "Clique em Pesquisas, no alto, ou aperte T.",
            point: [".hud-top .buttons button:first-child"],
            done: (s) => chosenKind(s) === "archive",
          },
          {
            title: "Peça duas pesquisas",
            text: "Escolha duas quaisquer. Elas entram na fila e são feitas uma por vez. Clicar de novo em uma delas cancela e devolve o custo.",
            goal: (s) => [s.game.me.libraryTechs + owned(s, "archive").reduce((sum, b) => sum + b.research.length, 0), 2],
          },
          {
            title: "Espere as duas terminarem",
            text: "Cada uma leva 20 segundos. O andamento aparece no canto direito.",
            goal: (s) => [s.game.me.libraryTechs, 2],
          },
          {
            title: "Avance para a Era Clássica",
            text: "Com duas pesquisas da Biblioteca, a era nova fica disponível. As melhorias do Moinho, do Quartel e de outras construções não entram nessa conta.",
            point: ["classical"],
            done: (s) => s.game.me.age > 0 || owned(s, "archive").some((b) => b.research.some((r) => r.kind === "classical")),
          },
          {
            title: "Espere a era chegar",
            text: "Em 30 segundos, suas tropas ficam mais fortes, a fronteira cresce e surgem construções novas.",
            done: (s) => s.game.me.age > 0,
          },
          {
            title: "Erga uma Universidade",
            text: "Ela produz Conhecimento, que as pesquisas e eras seguintes pedem.",
            point: ["library"],
            done: built("library"),
          },
          {
            title: "Reúna três estudiosos",
            text: "Quem ergueu a Universidade já leciona nela. Mande mais dois cidadãos.",
            spot: at("library"),
            goal: (s) => [workers(s, "library"), 3],
          },
          {
            title: "Outras pesquisas",
            text: "Moinho, Serraria e Fundição melhoram a coleta; o Templo, a vida das unidades; Quartel e Estábulo, as próprias tropas. A tecla Tab vai à próxima construção que já pode pesquisar.",
            touch: "Moinho, Serraria e Fundição melhoram a coleta; o Templo, a vida das unidades; Quartel e Estábulo, as próprias tropas. Toque em cada construção para ver as dela.",
          },
        ],
      },
      {
        id: "trade",
        name: "Mercados e carruagens",
        summary: "Ganhar Riqueza ligando as suas cidades",
        steps: [
          {
            title: "Ponha dois mercadores no Mercado",
            text: "Selecione dois cidadãos parados e clique com o botão direito no Mercado. Sozinho, ele rende só 50%.",
            touch: "Selecione dois cidadãos parados e toque no Mercado. Sozinho, ele rende só 50%.",
            spot: at("market"),
            goal: (s) => [workers(s, "market"), 2],
          },
          {
            title: "Erga outro Mercado",
            text: "Só cabe um em cada cidade. Faça o segundo na outra cidade, no lugar marcado.",
            point: ["market"],
            spot: plot("market", "market", 1),
            done: built("market", 2),
          },
          {
            title: "Crie uma Carruagem de Comércio",
            text: "Selecione um dos Mercados e treine a carruagem. Cada Mercado tem uma só, que visita os outros sozinha, andando por ruas e estradas.",
            point: ["trade_wagon"],
            spot: at("market"),
            goal: (s) => [ofClass(s, "Trade").length, 1],
          },
          {
            title: "Acompanhe a primeira viagem",
            text: "Na primeira vez, a carruagem abre a estrada por onde passa. O destino começa a render quando ela volta dele: de 8 a 24 de Riqueza por minuto, mais quanto mais longe for.",
            spot: wagon,
            done: (s) => ofClass(s, "Trade").some((u) => u.route?.active),
          },
          {
            title: "Erga o terceiro Mercado",
            text: "Faça-o na cidade que ainda não tem um, no lugar marcado. A carruagem vai incluí-lo sozinha nas viagens.",
            point: ["market"],
            spot: plot("far", "market", 2),
            done: built("market", 3),
          },
          {
            title: "Espere a visita ao novo destino",
            text: "A carruagem vai a um Mercado de cada vez: volta de um e parte para o outro. Com 2 destinos visitados, os mercadores do Mercado dela rendem 75%; com 3 ou mais, 100%.",
            spot: wagon,
            done: (s) => ready(s, "market").some((b) => b.efficiency >= 75),
          },
          {
            title: "Uma carruagem para cada Mercado",
            text: "Os outros Mercados também podem criar a sua, e cada um só melhora com as visitas da própria carruagem.",
          },
          {
            title: "Compre e venda recursos",
            text: "Com um Mercado selecionado, troque Riqueza por Alimento, Madeira ou Ferro, de 100 em 100, ou o contrário. Cada compra sobe o preço, e cada venda o baixa, para todos os impérios. Com o tempo, ele volta ao normal.",
            spot: at("market"),
          },
          {
            title: "Proteja as rotas",
            text: "Se a carruagem for destruída, a renda dos destinos dela acaba. Se receber outra ordem, a renda para até você selecioná-la e usar Retomar rota.",
          },
        ],
      },
      {
        id: "principals",
        name: "Palácio e maravilhas",
        summary: "Coroar um Imperador e erguer grandes obras",
        steps: [
          {
            title: "Reúna os construtores",
            text: "Selecione pelo menos cinco cidadãos: quanto mais gente, mais rápida a obra.",
            goal: (s) => [chosen(s).filter((u) => u.class === "Citizen").length, 5],
          },
          {
            title: "Erga o Palácio Imperial",
            text: "Ele está no grupo Principais. Cada império só pode ter um, dentro do alcance de uma cidade, que passa a ser a capital.",
            point: ["palace"],
            spot: plot("palace", "palace"),
            done: built("palace"),
          },
          {
            title: "Espere a coroação",
            text: "Em 30 segundos o Palácio coroa, de graça, um Imperador: um General mais forte, que comanda até 25 tropas. Se ele morrer, outro assume.",
            spot: at("palace"),
            done: (s) => mine(s).some((u) => u.name !== null),
          },
          {
            title: "Erga o Fórum",
            text: "Outra construção principal: um mercado para 6 pessoas, que ainda dá +15% de coleta de todos os recursos. Ele fica no lugar do Mercado da cidade, se houver um. A Grande Biblioteca, o Templo Supremo e a Academia fazem o mesmo.",
            point: ["forum"],
            done: built("forum"),
          },
          {
            title: "Erga uma Maravilha",
            text: "Clique em Maravilhas, no alto, ou aperte W. Cada uma só existe uma vez no mundo: quem ergue primeiro fica com ela.",
            touch: "Toque em Maravilhas, no alto. Cada uma só existe uma vez no mundo: quem ergue primeiro fica com ela.",
            point: [".hud-top .buttons button:nth-child(2)"],
            done: built("wonder"),
          },
          {
            title: "Cuide da capital",
            text: "Se o inimigo tomar a cidade, as construções principais param de funcionar. Se você tomar as dele, pode reativá-las por metade do custo.",
          },
        ],
      },
    ],
  },
  {
    title: "A guerra",
    lessons: [
      {
        id: "combat",
        name: "Treinar e combater",
        summary: "Formar tropas e vencer com a tropa certa",
        steps: [
          {
            title: "Abra o Quartel",
            text: "Clique nele. Ali se treinam lanceiros e fundibulários.",
            spot: at("barracks"),
            done: (s) => chosenKind(s) === "barracks",
          },
          {
            title: "Marque o ponto de encontro",
            text: "Com o Quartel selecionado, clique com o botão direito no lugar marcado. As tropas novas vão para lá.",
            touch: "Com o Quartel selecionado, toque e segure no lugar marcado. As tropas novas vão para lá.",
            spot: (s) => s.spots.flag,
            done: (s) => owned(s, "barracks").some((b) => b.rally !== null),
          },
          {
            title: "Treine cinco lanceiros",
            text: "Shift + clique em Lanceiro pede os cinco de uma vez.",
            touch: "Ligue ×5 e toque em Lanceiro para pedir os cinco de uma vez.",
            point: ["infantry"],
            goal: trained(5, (s) => ofClass(s, "Infantry")),
          },
          {
            title: "Quem vence quem",
            text: "Infantaria vence cavalaria. Cavalaria vence arqueiros. Arqueiros vencem infantaria.",
          },
          {
            title: "Derrote os batedores",
            text: "É cavalaria: seus lanceiros levam vantagem. Selecione o grupo todo e clique com o botão direito em um inimigo.",
            touch: "É cavalaria: seus lanceiros levam vantagem. Selecione o grupo todo e toque em um inimigo.",
            spot: target("riders"),
            goal: beaten("riders"),
          },
          {
            title: "Treine quatro batedores",
            text: "O próximo grupo é de fundibulários, que castigam a infantaria. Use o Estábulo.",
            point: ["cavalry"],
            spot: at("stable"),
            goal: trained(4, (s) => ofClass(s, "Cavalry")),
          },
          {
            title: "Derrote os fundibulários",
            text: "Ataque com a cavalaria na frente.",
            spot: target("slingers"),
            goal: beaten("slingers"),
          },
          {
            title: "Melhore suas tropas",
            text: "No Quartel, comece uma das pesquisas: elas dão ataque ou armadura para sempre, uma por era para cada classe.",
            point: ["inf_1", "arc_1"],
            spot: at("barracks"),
            done: (s) => hasResearch(s, "barracks"),
          },
        ],
      },
      {
        id: "defense",
        name: "Defender a cidade",
        summary: "Reformar, erguer uma Torre e resistir a um ataque",
        steps: [
          {
            title: "Reforme o Quartel",
            text: "Um ataque o deixou danificado. Selecione cidadãos e clique com o botão direito nele.",
            touch: "Um ataque o deixou danificado. Selecione cidadãos e toque nele.",
            spot: at("barracks"),
            done: (s) => owned(s, "barracks").some((b) => b.hp >= b.maxHp),
          },
          {
            title: "Erga uma Torre",
            text: "Ela atira sozinha em quem se aproxima. O inimigo virá do lado marcado.",
            point: ["tower"],
            spot: plot("tower", "tower"),
            done: built("tower"),
          },
          {
            title: "Treine três fundibulários",
            text: "O inimigo traz lanceiros, e arqueiros vencem infantaria.",
            point: ["archer"],
            spot: at("barracks"),
            goal: trained(3, (s) => ofClass(s, "Archer")),
          },
          {
            title: "Ponha as tropas no modo Defesa",
            text: "Selecione pelo menos quatro soldados e escolha Defesa, ou aperte V até chegar nela. Assim eles lutam com quem se aproxima e voltam ao posto, em vez de perseguir o inimigo.",
            touch: "Selecione pelo menos quatro soldados e toque em Defesa. Assim eles lutam com quem se aproxima e voltam ao posto, em vez de perseguir o inimigo.",
            point: ["stance_defend"],
            goal: (s) => [soldiers(s).filter((u) => u.stance === "Defend").length, 4],
          },
          {
            title: "Espere o ataque perto da Torre",
            text: "Leve suas tropas para junto dela: o posto passa a ser ali. O inimigo parte quando você continuar.",
            spot: at("tower"),
          },
          {
            title: "Resista ao ataque",
            text: "Suas tropas e a Torre atacam sozinhas quem chega perto. Se alguém passar por elas, escolha o alvo você mesmo.",
            spot: target("raiders"),
            enter(s) {
              // As tropas de Cartago esperam por este passo.
              const center = cities(s)[0]?.building;
              const units = alive(s, "raiders").map((u) => u.id);
              if (center !== undefined) s.game.issue({ AttackBuilding: { owner: 1, units, target: center } });
            },
            goal: beaten("raiders"),
          },
          {
            title: "O território também defende",
            text: "Tropas inimigas perdem vida aos poucos dentro das suas fronteiras: é o atrito. O Templo cura os seus, e o Castelo, da Era Clássica, atira mais forte que a Torre.",
          },
        ],
      },
      {
        id: "general",
        name: "General e formações",
        summary: "Comandar um exército que marcha unido",
        steps: [
          {
            title: "Treine um General",
            text: "Selecione o Castelo e peça um. Em Roma, ele se chama Centurião. Cada Castelo mantém um.",
            point: ["general"],
            spot: at("castle"),
            goal: (s) => [general(s) ? 1 : 0, 1],
          },
          {
            title: "Ponha tropas sob o comando dele",
            text: "Selecione o General junto com pelo menos seis soldados. Quem fica a até 10 tiles dele ganha vida, anda mais rápido e sofre menos atrito.",
            spot: (s) => { const g = general(s); return g ? [Math.floor(g.x), Math.floor(g.y)] : null; },
            goal: (s) => [underCommand(s).length, 6],
          },
          {
            title: "Mude a formação para Linha",
            text: "Quadrado protege por todos os lados, Linha põe os atiradores atrás da infantaria e Cunha ataca com a cavalaria na ponta. Só existe formação com um General na seleção. A tecla G alterna.",
            point: ["line"],
            enter: (s) => void (s.game.formation = "Box"),
            done: (s) => s.game.formation === "Line" && chosen(s).some((u) => s.game.isGeneral(u)),
          },
          {
            title: "Marche em formação",
            text: "Mande o grupo inteiro ao lugar marcado. Todos andam no passo do mais lento. Tropas, ou a tecla C, seleciona o General com o grupo dele.",
            touch: "Mande o grupo inteiro ao lugar marcado. Todos andam no passo do mais lento. O botão Tropas seleciona o General com o grupo dele.",
            point: ["command"],
            spot: (s) => s.spots.flag,
            goal: (s) => [[...underCommand(s), ...(general(s) ? [general(s)!] : [])].filter((u) => near(u, s.spots.flag, 7)).length, 6],
          },
          {
            title: "Derrote o bando de Cartago",
            text: "Ataque com o grupo todo e mantenha o General por perto: longe dele, os bônus somem.",
            spot: target("warband"),
            goal: beaten("warband"),
          },
          {
            title: "Um comando maior",
            text: "O Castelo pesquisa, uma vez por era, como levar cada General a comandar mais tropas e dar mais vida a elas. O Imperador do Palácio também comanda.",
          },
        ],
      },
      {
        id: "merchant",
        name: "Mercadores e cidades livres",
        summary: "Explorar recursos exclusivos e tomar uma cidade independente",
        steps: [
          {
            title: "Conheça o recurso exclusivo",
            text: "Há uma manada de Cavalos Selvagens no lugar marcado. Clique nela para ver o que dá a quem a controla.",
            touch: "Há uma manada de Cavalos Selvagens no lugar marcado. Toque nela para ver o que dá a quem a controla.",
            spot: (s) => s.spots.resource,
            done: (s) => s.game.site?.kind === "Resource",
          },
          {
            title: "Crie um Mercador",
            text: "Selecione o Mercado e treine um Mercador. Cada Mercado sustenta dois ao mesmo tempo.",
            point: ["merchant"],
            spot: at("market"),
            goal: trained(1, (s) => ofClass(s, "Merchant")),
          },
          {
            title: "Explore os cavalos",
            text: "Com o Mercador selecionado, clique com o botão direito na manada. Ele ergue ali um entreposto e fica nele.",
            touch: "Com o Mercador selecionado, toque na manada. Ele ergue ali um entreposto e fica nele.",
            spot: (s) => s.spots.resource,
            done: (s) => held(s, "Resource"),
          },
          {
            title: "Uma vantagem para o império todo",
            text: "Sua cavalaria já está mais rápida e resistente, e a produção de Alimento subiu. Se um inimigo destruir o entreposto, a vantagem acaba e o recurso fica livre. Alguns recursos, como a Mina de Ouro, deixam até produzir acima do limite de coleta.",
          },
          {
            title: "Prepare uma expedição",
            text: "Bacatá, a cidade dos Muíscas, é independente e tem guarda própria. Para tomá-la é preciso um Mercador com tropas. Treine outro Mercador.",
            point: ["merchant"],
            spot: at("market"),
            goal: trained(1, (s) => ofClass(s, "Merchant")),
          },
          {
            title: "Vença a guarda",
            text: "Selecione as tropas junto com o Mercador e clique com o botão direito na cidade. As tropas atacam a guarda, e ele espera a salvo.",
            touch: "Selecione as tropas junto com o Mercador e toque na cidade. As tropas atacam a guarda, e ele espera a salvo.",
            spot: (s) => s.spots.town,
            done: (s) => held(s, "City") || !s.game.snap.sites.some((x) => x.kind === "City" && x.guarded),
          },
          {
            title: "Tome Bacatá",
            text: "Vencida a guarda, o Mercador entra na cidade. Mantenha as tropas perto dele até a barra encher.",
            spot: (s) => s.spots.town,
            done: (s) => held(s, "City"),
          },
          {
            title: "Deixe uma guarnição",
            text: "Bacatá rende para você, mas não conta como cidade do seu império. Sem tropas suas nela, qualquer inimigo com soldados a toma, e nem precisa de Mercador.",
          },
        ],
      },
      {
        id: "siege",
        name: "Cerco e conquista",
        summary: "Vencer o atrito e tomar uma cidade",
        steps: [
          {
            title: "Treine uma Carruagem de Suprimentos",
            text: "Em solo inimigo, suas tropas perdem vida aos poucos. A carruagem livra do atrito quem está a até 8 tiles dela. Ela sai da Oficina de Cerco.",
            point: ["supply_wagon"],
            spot: at("siege_workshop"),
            goal: (s) => [ofClass(s, "Supply").length, 1],
          },
          {
            title: "Treine mais uma Balista",
            text: "Armas de cerco causam 250% de dano às construções, mas são frágeis: mantenha soldados por perto.",
            point: ["siege"],
            spot: at("siege_workshop"),
            goal: (s) => [ofClass(s, "Siege").length, 2],
          },
          {
            title: "Reúna o exército",
            text: "Selecione as tropas, as balistas e a carruagem, e leve todos ao lugar marcado, antes da fronteira inimiga.",
            spot: (s) => s.spots.flag,
            goal: (s) => {
              const here = [...soldiers(s), ...ofClass(s, "Supply")].filter((u) => near(u, s.spots.flag, 7));
              // Sem a carruagem, o exército ainda não está completo.
              return [Math.min(here.length, here.some((u) => u.class === "Supply") ? 9 : 8), 9];
            },
          },
          {
            title: "Derrube o Centro Urbano",
            text: "Com todos selecionados, clique com o botão direito no centro da cidade de Cartago. A carruagem acompanha o ataque a distância.",
            touch: "Com todos selecionados, toque no centro da cidade de Cartago. A carruagem acompanha o ataque a distância.",
            spot: (s) => s.spots.town,
            done: (s) => {
              const city = enemyCity(s);
              return city?.owner === s.game.localPlayer || (s.game.building(city?.building ?? -1)?.hp ?? 0) <= 0;
            },
          },
          {
            title: "Tome a cidade",
            text: "Sem vida, a cidade espera um dono. Leve infantaria, arqueiros ou cavalaria até o centro e elimine os defensores por perto. Cerco, navios e aeronaves não conquistam.",
            spot: (s) => s.spots.town,
            done: (s) => enemyCity(s)?.owner === s.game.localPlayer,
          },
          {
            title: "A cidade é sua",
            text: "As construções dela vieram junto. Mande cidadãos reformarem o centro. Quem perde a última cidade perde a partida, e é assim que se vence.",
          },
        ],
      },
      {
        id: "fleet",
        name: "Navios e aeronaves",
        summary: "Dominar o mar e voar sobre o mapa",
        steps: [
          {
            title: "Erga um Estaleiro",
            text: "Ele precisa ficar na costa, dentro das suas fronteiras. Com um Estaleiro pronto, suas tropas também cruzam o mar: mande-as para o outro lado e elas embarcam sozinhas. No barco não lutam.",
            point: ["dock"],
            spot: plot("shore", "dock"),
            done: built("dock"),
          },
          {
            title: "Treine três Galeras",
            text: "Selecione o Estaleiro e peça as três.",
            point: ["galley"],
            spot: at("dock"),
            goal: trained(3, (s) => ofClass(s, "Naval")),
          },
          {
            title: "Leve a frota ao mar aberto",
            text: "Navios só andam na água. Selecione os três e mande-os ao lugar marcado.",
            spot: (s) => s.spots.sea,
            goal: (s) => [ofClass(s, "Naval").filter((u) => near(u, s.spots.sea, 7)).length, 3],
          },
          {
            title: "Afunde os navios de Cartago",
            text: "Ataque com a frota junta. Navios também bombardeiam construções perto da costa.",
            spot: target("pirates"),
            goal: beaten("pirates"),
          },
          {
            title: "Erga um Aeródromo",
            text: "Ele só existe na última era, a da Pólvora, e monta aeronaves.",
            point: ["airfield"],
            spot: plot("field", "airfield"),
            done: built("airfield"),
          },
          {
            title: "Treine um Biplano",
            text: "Ele voa sobre montanhas, matas e água, e enxerga longe.",
            point: ["airship"],
            spot: at("airfield"),
            goal: trained(1, (s) => ofClass(s, "Air")),
          },
          {
            title: "Descubra o mapa pelo ar",
            text: "Selecione o Biplano e escolha Explorar.",
            point: ["explore"],
            done: (s) => ofClass(s, "Air").some((u) => u.exploring),
          },
          {
            title: "Limites do mar e do ar",
            text: "Navios e aeronaves derrubam cidades, mas não as conquistam. Arqueiros causam mais dano às aeronaves.",
          },
        ],
      },
    ],
  },
  {
    title: "A batalha final",
    lessons: [
      {
        id: "war",
        name: "Roma contra Cartago",
        summary: "Entre numa guerra em andamento e vença",
        free: true,
        steps: [
          {
            title: "Reforce o exército",
            text: "Você comanda Roma na Era Clássica, com duas cidades e um General. Cartago ataca em cerca de dois minutos, com umas dez tropas. Fique perto das suas defesas e treine até ter 16.",
            goal: (s) => [soldiers(s).length, 16],
          },
          {
            title: "Prepare o cerco",
            text: "Na Oficina de Cerco, treine duas Balistas e uma Carruagem de Suprimentos.",
            point: ["siege", "supply_wagon"],
            spot: at("siege_workshop"),
            goal: (s) => [Math.min(2, ofClass(s, "Siege").length) + Math.min(1, ofClass(s, "Supply").length), 3],
          },
          {
            title: "Tome uma cidade de Cartago",
            text: "Boa hora para contra-atacar é logo depois de repelir um ataque. Marche com o General e a carruagem, derrube o Centro Urbano e ocupe-o com tropas a pé ou a cavalo.",
            spot: nextCity,
            done: (s) => cities(s).some((c) => s.game.building(c.building)?.founder !== s.game.localPlayer),
          },
          {
            title: "Vença a guerra",
            text: "Conquiste todas as cidades que restam a Cartago. A marca mostra a próxima.",
            spot: nextCity,
            done: (s) => s.game.snap.winner === s.game.localPlayer,
          },
        ],
      },
    ],
  },
];

export const LESSONS: Lesson[] = LESSON_GROUPS.flatMap((g) => g.lessons);

/** Se o passo só explica: quem o encerra é o jogador, no botão. */
export const isNote = (step: Step) => !step.goal && !step.done;

export function achieved(step: Step, scene: Scene): boolean {
  if (step.done) return step.done(scene);
  if (!step.goal) return false;
  const [have, want] = step.goal(scene);
  return have >= want;
}

/** O passo em que a lição está depois do que o jogador fez; igual a `steps.length` se ela acabou. */
export function advance(lesson: Lesson, step: number, scene: Scene): number {
  if (!lesson.free) return step < lesson.steps.length && achieved(lesson.steps[step], scene) ? step + 1 : step;
  for (let i = lesson.steps.length - 1; i >= step; i--) if (achieved(lesson.steps[i], scene)) return i + 1;
  return step;
}
