// Ícones em estilo de gravura vitoriana: traço de tinta e poucas cores, em SVG de 24x24.

const INK = "#2b1a10";
const BRASS = "#c9983f";
const PAPER = "#f3e6c4";
const STONE = "#b9a98a";
const BRICK = "#a5402f";
const WOOD = "#8a5a30";
const SKIN = "#d9a679";
const STEEL = "#8d99a3";
const NAVY = "#34517a";

const path = (d: string, fill = "none", width = 1.1) => `<path d="${d}" fill="${fill}" stroke-width="${width}"/>`;
const circle = (x: number, y: number, r: number, fill = "none") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
/** Traços finos de sombra, como a hachura de uma gravura. */
const hatch = (d: string) => path(d, "none", 0.6);

const DRAWINGS: Record<string, string> = {
  // Recursos
  food:
    path("M12 21V8", "none", 1.3) +
    path("M12 10c-3 0-4.500-2-4.500-4.500C10 5.500 12 7 12 10zM12 10c3 0 4.500-2 4.500-4.500C14 5.500 12 7 12 10z", BRASS) +
    path("M12 15c-3 0-4.500-2-4.500-4.500C10 10.500 12 12 12 15zM12 15c3 0 4.500-2 4.500-4.500C14 10.500 12 12 12 15z", BRASS) +
    path("M12 7c-1.600-1.400-1.600-3.600 0-5 1.600 1.400 1.600 3.600 0 5z", BRASS),
  wood:
    path("M3 13.500 15 7l5 3.500L8 17.500z", WOOD) + path("M8 17.500V21L20 14v-3.500z", "#6e4523") +
    path("M3 13.500V17l5 4v-3.500z", "#c08d55") + hatch("M7 13l9-5M9.500 14.500l8-4.500M11 18l6-3.500"),
  metal:
    path("M7 9h10l4 9H3z", STEEL) + path("M7 9l2-3h6l2 3z", "#c3ccd2") + hatch("M7 12h8M6 14.500h9M5 16.500h8"),
  wealth:
    path("M4 15v3.500c0 1.400 3.600 2.500 8 2.500s8-1.100 8-2.500V15", BRASS) +
    path("M4 10.500V15c0 1.400 3.600 2.500 8 2.500s8-1.100 8-2.500v-4.500", BRASS) +
    `<ellipse cx="12" cy="9" rx="8" ry="4.500" fill="#e6bd62"/>` + path("M12 6.500v5M10 8l2-1.500L14 8M10.500 11.500h3"),
  knowledge:
    path("M12 7C9.500 5 6 4.500 3 5v13c3-.500 6.500 0 9 2 2.500-2 6-2.500 9-2V5c-3-.500-6.500 0-9 2z", PAPER) +
    path("M12 7v13") + hatch("M5 8.500c2-.200 3.600.200 5 1M5 11.500c2-.200 3.600.200 5 1M5 14.500c2-.200 3.600.200 5 1M19 8.500c-2-.200-3.600.200-5 1M19 11.500c-2-.200-3.600.200-5 1"),

  // Ordens
  move:
    circle(12, 12, 9, PAPER) + path("M12 4.500 14.200 12h-4.400z", BRICK) + path("M12 19.500 9.800 12h4.400z", STEEL) +
    circle(12, 12, 1, INK) + hatch("M12 1.500v2M12 20.500v2M1.500 12h2M20.500 12h2"),
  attack:
    path("M4 3l12 12-1.500 1.500L3 5z", "#d5dadd") + path("M20 3 8 15l1.500 1.500L21 5z", "#d5dadd") +
    path("M13.500 18 18 13.500M10.500 18 6 13.500", "none", 1.8) + path("M16 16l4.500 4.500M8 16l-4.500 4.500", "none", 2.4),
  build:
    path("M9.500 8.500 4 18.500c-.600 1.200 1.400 2.400 2.200 1.200l5.800-9.700z", WOOD) +
    path("M7 5.500 13 3l7 4.500-1.500 3-3-1.500-3 1.500z", STEEL),
  demolish:
    path("M3 21.500V11h4V8h4v13.500z", STONE) + path("M11 21.500v-9l3 2.500 2-1.500 2 4 3 4z", STONE) + hatch("M3 14.500h8M3 18h8M7 11v3.500M5 14.500V18M9 18v3.500") +
    path("M12.500 9.500 19 3", "none", 2.200) + path("M15 1.500l6.500 6.500-2.500 1.500-5.500-5.500z", BRICK),
  repair:
    path("M15.500 3a5 5 0 0 0-4.500 7L3.500 17.500a2 2 0 0 0 3 3L14 13a5 5 0 0 0 6.800-5.500l-3 2.500-3-.800-.800-3z", STEEL) +
    circle(5.2, 18.8, 0.7, PAPER),
  box: [5, 12, 19].map((x) => [5, 12, 19].map((y) => circle(x, y, 2, BRICK)).join("")).join(""),
  line: [4, 9.3, 14.6, 20].map((x) => circle(x, 9, 2, BRICK) + circle(x, 15, 2, BRICK)).join(""),
  wedge: ([[12, 4], [8.5, 10], [15.5, 10], [5, 16], [12, 16], [19, 16]] as const).map(([x, y]) => circle(x, y, 2, BRICK)).join(""),

  // Biblioteca e categorias de pesquisa
  archive:
    path("M3 3h18v18H3z", WOOD) + path("M5 5h14v4H5zM5 10.500h14v4H5zM5 16h14v3.500H5z", INK) +
    [7, 10.300, 13.700, 17].map((x) => circle(x, 7.200, 1.500, PAPER) + circle(x, 12.700, 1.500, x === 10.300 ? BRICK : PAPER)).join("") +
    path("M6 16.500h2v3H6zM8.500 16.500h2v3h-2z", BRICK) + path("M11 16.500h2v3h-2z", NAVY) + path("M14 19.500l2-3 1.500 1-1.500 2z", BRASS),
  military:
    path("M12 2l8.500 3v7c0 5-4 8.500-8.500 10-4.500-1.500-8.500-5-8.500-10V5z", BRICK) + path("M12 5v13M8 14h8", PAPER, 2.200),
  civic:
    path("M2.500 9 12 3l9.500 6z", NAVY) + path("M4 19h16v2.500H4z", STONE) + path("M5.500 9.500h2.500V19H5.500zM10.800 9.500h2.500V19h-2.500zM16 9.500h2.500V19H16z", PAPER),
  commerce:
    circle(9.500, 14, 6.500, BRASS) + circle(9.500, 14, 4, "#e6bd62") + circle(16, 8.500, 5.500, "#4f8f4a") + circle(16, 8.500, 3, PAPER),
  science:
    path("M9.500 2.500h5M10.500 2.500V9L4.500 19c-.800 1.500 0 2.500 1.500 2.500h12c1.500 0 2.300-1 1.500-2.500L13.500 9V2.500", PAPER) +
    path("M7.500 15h9l2.500 4.200c.500 1 0 1.500-1 1.500H6c-1 0-1.500-.500-1-1.500z", "#d9782b") + circle(11, 17.500, 0.900, PAPER) + circle(14, 18.800, 0.700, PAPER),
  age:
    path("M6 2.500h12M6 21.500h12", "none", 2) + path("M7.500 3c0 5 3.500 6 3.500 9s-3.500 4-3.500 9h9c0-5-3.500-6-3.500-9s3.500-4 3.500-9z", PAPER) +
    path("M9 20.500c.500-2.500 2-3 3-4 1 1 2.500 1.500 3 4zM9.500 6h5c-.500 2-1.500 3-2.500 4-1-1-2-2-2.500-4z", BRASS),

  // Construções que beneficiam recursos
  mill:
    path("M8.500 21.500 9.800 10h4.400l1.300 11.500z", PAPER) + path("M9 10.500 12 7l3 3.500z", BRICK) + path("M11 21.500v-4h2v4z", INK) +
    path("M12 10.500 4.500 3M12 10.500 19.500 3M12 10.500 5 18M12 10.500l7 7.500", "none", 1.500) +
    path("M10.500 7.500 5.500 2.500 3.500 4.500l5 5zM15 9 20 4l-2-2-5 5zM9 12l-5 5 2 2 5-5zM13.500 13.500l5 5 2-2-5-5z", BRASS),
  sawmill:
    path("M1.500 14.500h21v3.500h-21z", WOOD) + circle(21, 16.300, 1.500, PAPER) + path("M4 18v3.500M19 18v3.500", "none", 1.800) +
    path("M11 4.500l1.800-.800 1 1.600 1.900.200.200 1.900 1.600 1-.800 1.800.800 1.800-1 1.500H6.500l-1-1.500.800-1.800-.800-1.800 1.600-1 .200-1.900 1.900-.200z", STEEL) + circle(11, 10, 1.700, BRICK) + hatch("M4 16.300h14"),
  foundry:
    path("M4 21.500 6.500 7h9L18 21.500z", BRICK) + path("M6 7h10V4.500H6z", STONE) + path("M8.500 21.500v-3.500a2.500 2.500 0 0 1 5 0v3.500z", "#f0852a") +
    path("M9.500 4.500c-1-1.500 1-2 .500-3.500 2 .500 2.500 2 2 3.500z", "#f0852a") + path("M13.500 20.500h9l-1 2h-8z", "#f0852a", 0.800) + hatch("M6 11h10M5.500 14.500h11.500"),

  // Técnicas do Moinho
  food_1: // Irrigação
    path("M2 6c3-2.500 5 2.500 8 0s5 2.500 8 0 3 0 4 0v4c-1 0-2 0-4 0-3 2.500-5-2.500-8 0s-5-2.500-8 0z", "#5f9fc0") +
    [6, 12, 18].map((x) => path(`M${x} 21.500v-7M${x} 17c-3 0-3-2.500-3-2.500s3-.500 3 2.500c0-3 3-2.500 3-2.500s0 2.500-3 2.500`, "#4f8f4a")).join(""),
  food_2: // Arado de Ferro
    path("M2.500 5 13 14M2.500 8.500l3-2", "none", 2.200) + path("M9 11h11", "none", 2) + path("M9 13.500h8l-6.500 6.500c-1.500-1.500-2-4-1.500-6.500z", STEEL) + circle(19.500, 14.500, 3, WOOD) + path("M2 21.500c3-1.500 5 0 8 0s7-1 12 0", "none", 1.400),
  food_3: // Rotação de Culturas
    path("M3 3h8.500v8.500H3z", BRASS) + path("M12.500 3H21v8.500h-8.500z", "#4f8f4a") + path("M12.500 12.500H21V21h-8.500z", WOOD) + path("M3 12.500h8.500V21H3z", "#8aa65a") +
    circle(12, 12, 4.200, PAPER) + path("M9.800 12a2.200 2.200 0 0 1 4-1.200M14.200 12a2.200 2.200 0 0 1-4 1.200M14 9v2h-2M10 15v-2h2", "none", 1.100),
  food_4: // Semeadeira
    path("M4 5h15l-2.500 6.500h-10z", WOOD) + circle(6.500, 16, 3.500, BRASS) + circle(16.500, 16, 3.500, BRASS) + path("M10 11.500v5M13 11.500v5", "none", 1.500) + path("M19 5l3-2.500", "none", 2) +
    [9, 11.500, 14].map((x) => circle(x, 20, 0.900, PAPER)).join("") + path("M6 5c1-2 10-2 11 0z", BRASS),

  // Técnicas da Serraria
  wood_1: // Machado de Bronze
    path("M6 21.500 15.500 4.500l2 1L8 22.500z", WOOD) + path("M13 6.500C9.500 7 7 5.500 5.500 3c4-1.500 8-1 10.500.500l2.500 1.500c2.500 1.500 3.500 4.500 3 8-1.500-3-3.500-4-6.500-4.500z", "#cf8b3a"),
  wood_2: // Serra de Ferro
    path("M2.500 8h14l5 3.500-19 4.500z", STEEL) + path("M3 16l1.500 1.800 1.200-2.300 1.500 1.700 1.200-2.200 1.500 1.600 1.200-2.200 1.500 1.600 1.200-2.200 1.500 1.600 1.200-2.100", "none", 1.200) + path("M16 6.500c3-1.500 6 0 6 3s-2 4-4 4l-.500-2c1.500 0 2.500-.500 2.500-2s-1.500-2-3.500-1z", WOOD),
  wood_3: // Serra Hidráulica
    circle(9.500, 11, 7.500, WOOD) + circle(9.500, 11, 4.800, PAPER) + circle(9.500, 11, 1.500, BRICK) + path("M9.500 3.500v15M2 11h15M4.200 5.700l10.600 10.600M14.800 5.700 4.200 16.300", "none", 1.200) +
    path("M1.500 19c3-2 5 1.500 8 0s5 1.500 8 0 3 0 5 0v3h-21z", "#5f9fc0") + path("M19 4h3v11h-3z", STEEL),
  wood_4: // Manejo Florestal
    path("M8 2.500 13 11h-2.500l3.500 6H2l3.500-6H3z", "#4f8f4a") + path("M7 17h2v4H7z", WOOD) + path("M18.500 21.500v-7M18.500 17c-3.500 0-3.500-3.500-3.500-3.500s3.500-.500 3.500 3.500c0-4 3.500-3.500 3.500-3.500s0 3.500-3.500 3.500", "#8aa65a") + path("M2 21.500h20", "none", 1.600),

  // Técnicas da Fundição
  metal_1: // Fole de Couro
    path("M3 7.500 15 11v3L3 17.500z", WOOD) + path("M6 8.500v8M9 9.300v6.400M12 10.200v4.600", "none", 0.900) + path("M15 11.500h4v2h-4z", STEEL) + path("M3 7.500 1.500 5.500M3 17.500l-1.500 2", "none", 2) + path("M19.500 12.500c1-2 2.500-2 2.500-4 1.500 2.500 1.500 6-2.500 4z", "#f0852a"),
  metal_2: // Galerias Escoradas
    path("M1.500 21.500V9L7 3h10l5.500 6v12.500z", STONE) + path("M6 21.500V9.500h12v12z", INK) + path("M5 21.500V9h2.500v12.500zM16.500 21.500V9H19v12.500zM4 7.500h16V10H4z", WOOD) + path("M7.500 13l3-3M16.500 13l-3-3", "none", 1.600) + path("M10 21.500l1.200-6h1.600l1.200 6", "none", 1) + circle(12, 13, 1, BRASS),
  metal_3: // Alto-Forno
    path("M6 21.500 8 5h8l2 16.500z", BRICK) + path("M7 5h10V2.500H7z", STONE) + path("M9.500 21.500V18a2.500 2.500 0 0 1 5 0v3.500z", "#f0852a") + hatch("M7.500 9h9M7 13h10") + path("M3 10h4M17 10h4M3 10v5M21 10v5", "none", 1.800),
  metal_4: // Pólvora de Mina
    path("M4 9h10v12.500H4z", WOOD) + path("M4 12h10M4 18.500h10", "none", 1.600) + path("M9 9c0-4 4-2 5-5s4-1.500 5-1", "none", 1.400) + path("M19 .800l.800 1.700 1.900.200-1.400 1.300.400 1.900-1.700-.900-1.700.900.400-1.900-1.400-1.300 1.900-.200z", "#f0852a", 0.700) + path("M16 21.500l2-4 3 1.500 1.500 2.500z", STEEL),

  // Eras
  classical:
    path("M7 21.500V7h10v14.500z", PAPER) + path("M4.500 4.500h15V7h-15z", STONE) + path("M5 21.500h14", "none", 2) + hatch("M9.500 7v14M12 7v14M14.500 7v14") +
    circle(5.500, 5.800, 1.700, PAPER) + circle(18.500, 5.800, 1.700, PAPER),
  medieval:
    path("M4 21.500V8h3V5.500h2.500V8h5V5.500H17V8h3v13.500z", STONE) + path("M9.500 21.500V16a2.500 2.500 0 0 1 5 0v5.500z", INK) +
    path("M12 8V1.500l5 1.800-5 1.700", BRICK) + hatch("M6 12h3M15 12h3M6 16h2M16 16h2"),
  gunpowder:
    circle(10.500, 14.500, 7, "#4a4a50") + path("M14.500 7.500 17 5l2 2-2.500 2.500z", STEEL) + path("M18 6c1-3 3-2 3.500-4", "none", 1.300) +
    path("M21.500 1.500l1 2M21.500 1.500l-2 .200", "#d9782b", 1.600) + path("M7 12c.500-2 1.500-2.800 3-3", "none", 1.200),

  // Pesquisas
  mil_1: // Arte da Guerra
    path("M5 3h12c2 0 2.500 3 0 3H7v15h11c2.500 0 2.500-3 0-3", PAPER) + path("M7 6h10v12H7z", PAPER) + path("M9 9l6 6M15 9l-6 6", "none", 1.800),
  mil_2: // Forja de Aço
    path("M2.500 11h13c0 0 3 0 6-2.500V13c-3 0-5 1.500-6 3h-2l1.500 4.500H6L7.500 16C5 16 3 14 2.500 11z", STEEL) +
    path("M8 8.500 14 3M12.500 1.500l3.500 3.500", "none", 2.400) + path("M4 6l1.500 1.500M3 9l1.500-.500", "#d9782b", 1.400),
  mil_3: // Logística Imperial
    path("M2.500 7h11v9h-11z", PAPER) + path("M2.500 7c2-4 9-4 11 0z", BRICK) + path("M13.500 11h6l2 3v2h-8z", WOOD) + circle(6.500, 17.500, 3, BRASS) + circle(17, 17.500, 3, BRASS) + circle(6.500, 17.500, 0.800, INK) + circle(17, 17.500, 0.800, INK),
  civ_1: // Cidades-Estado
    path("M2.500 21V12h4v-2h3v2h1v9zM13.500 21V12h1v-2h3v2h4v9z", STONE) + path("M8.500 21V7L12 3.500 15.500 7v14z", PAPER) + path("M11 21v-4h2v4z", INK) + path("M8 7h8", BRICK, 1.800),
  civ_2: // Império
    path("M3 18.500 4 7l4.500 4L12 4l3.500 7L20 7l1 11.500z", BRASS) + path("M3 18.500h18v2.500H3z", BRICK) + circle(4, 6.500, 1.300, NAVY) + circle(12, 3.500, 1.300, NAVY) + circle(20, 6.500, 1.300, NAVY),
  civ_3: // Nacionalismo
    path("M5 22V2.500", "none", 2) + path("M5 3.500c5-2.500 9 2.500 15.500 0v10c-6.500 2.500-10.500-2.500-15.500 0z", NAVY) + path("M12.500 5.500l1 2.200 2.300.200-1.700 1.600.500 2.300-2.100-1.200-2.100 1.200.500-2.300-1.700-1.600 2.300-.200z", PAPER, 0.700),
  com_1: // Escambo
    path("M3 8h13V5l5.500 5-5.500 5v-3H3z", "#4f8f4a") + path("M21 17H9v-2.500L3.500 18.500 9 22.500V20h12z", BRASS),
  com_2: // Moeda Cunhada
    circle(12, 12, 9.500, BRASS) + circle(12, 12, 7, "#e6bd62") + path("M10 17v-2l-1.500-.500V12l-1-.500L9 8.500C10 6.500 15 6 15.500 9.500c.200 2-.800 3-.800 4.500v3z", BRASS),
  com_3: // Mercantilismo
    path("M3 15.500h18c-.500 3.500-2.500 5.500-5 5.500H8c-2.500 0-4.500-2-5-5.500z", WOOD) + path("M12 15.500V2.500", "none", 1.600) + path("M12 3.500c5 2 6 6 5.500 9.500H12z", PAPER) + path("M11 5c-4 2-5 5-5 8h5z", "#4f8f4a"),
  sci_1: // Escrita
    path("M4 9.500h13v12H4z", PAPER) + hatch("M6 13h7M6 15.500h8M6 18h5") + path("M12 16.500 13 12 20 2.500c1.500.500 2 1.500 2 3L15 14.500z", "#d9782b"),
  sci_2: // Matemática
    path("M3 20.500 12 3l9 17.500z", "#d9a05a") + path("M8 17.500 12 9.500l4 8z", PAPER) + path("M12 3v17.500", "none", 0.700) + hatch("M5.500 20.500v-1.500M8.500 20.500v-1.500M15.500 20.500v-1.500M18.500 20.500v-1.500"),
  sci_3: // Cartografia
    path("M2.500 5 8.500 3l7 2 6-2v16l-6 2-7-2-6 2z", PAPER) + path("M8.500 3v16M15.500 5v16", "none", 0.700) + path("M4 9c2-1.500 3 1 5 0s3-2 4 0-1 4-3 4-5 1-6-4z", "#8aa65a", 0.700) + path("M16.500 14l3 3M19.500 14l-3 3", "none", 1.700),

  // Unidades
  citizen:
    circle(10, 7, 2.8, SKIN) + path("M4.500 6.500h11c-1-3.500-3-4.500-5.500-4.500s-4.500 1-5.500 4.500z", BRASS) +
    path("M5.500 21l1-9.500c1.500-1.500 5.500-1.500 7 0l1 9.500z", BRICK) + path("M19 21V7", "none", 1.8) + path("M15 8.500c1-3 6-3 7 0l-3-1z", STEEL) +
    path("M13 13.500l6 1", "none", 1.6),
  infantry:
    path("M18.500 22V7", "none", 1.8) + path("M18.500 1.500 21 6l-2.500 2L16 6z", STEEL) + circle(9, 14, 6.8, BRICK) +
    circle(9, 14, 4.500, PAPER) + circle(9, 14, 1.700, BRASS),
  archer:
    path("M7 2c11 3 11 17 0 20", "none", 2) + path("M7 2v20", "none", 0.7) + path("M3 12h16", "none", 1.4) +
    path("M18 9.500 22.500 12 18 14.500z", STEEL) + path("M3 12 1.500 9.800h3L6.500 12l-2 2.200h-3z", BRICK),
  cavalry:
    path("M6 22c0-6 1-8 3.500-10L6 13.500 3.500 11 9 5l1.500-3L13 4.500c5 1 7 6 7 10V22z", WOOD) + path("M13 4.500c5 1 7 6 7 10V20c-3-3-2-9-7-15.500z", INK) +
    path("M4.500 9.800 9.500 11M8.500 5.500l3 5", BRASS, 1.4) + circle(10, 7.300, 0.7, INK),
  siege:
    path("M2 18.500h18v2H2z", WOOD) + path("M6 18.500 11 9l5 9.500", "none", 1.8) + path("M20 12 4 4.500", "none", 2) +
    path("M17.500 11h5v5h-5z", STEEL) + circle(4, 4.500, 2, STONE) + circle(6, 20.500, 2, BRASS) + circle(16, 20.500, 2, BRASS),
  galley:
    path("M2 14h17l3-3c0 6-3 8.500-6 8.500H7C4 19.500 2.500 17 2 14z", WOOD) + path("M11 14V2", "none", 1.5) +
    path("M5.500 3.500h11c1.500 3 1.500 5 0 8h-11c1.500-3 1.500-5 0-8z", PAPER) + path("M9 3.500h4c1.200 3 1.200 5 0 8H9c1.200-3 1.200-5 0-8z", BRICK) +
    path("M6 16.500 4 22M10 16.500 8 22M14 16.500 12 22", "none", 1.2),
  warship:
    path("M2 11h4v3h12l4-2.500c0 6-2.500 9-5 9H6c-2.500 0-4-4-4-9.500z", WOOD) + path("M9 14V1.500M15.500 14V3", "none", 1.3) +
    path("M6 3h6c1 3 1 6 0 9H6.500c1-3 .500-6-.500-9z", PAPER) + path("M13.500 4.500h4.500c1 2.500 1 5 0 7.500h-4.500c.800-2.500.800-5 0-7.500z", BRICK) +
    circle(8, 17, 1, INK) + circle(12, 17, 1, INK) + circle(16, 17, 1, INK),
  airship:
    path("M2 5l4 2.500v3L2 13z", BRICK) + `<ellipse cx="13" cy="9" rx="9" ry="5.500" fill="${PAPER}"/>` +
    path("M10 3.800c-1.500 3-1.500 7.400 0 10.400h6c1.500-3 1.500-7.400 0-10.400z", BRICK) + path("M9.500 18h7l-1 3h-5z", WOOD) + path("M10.500 14.200 10 18M15.500 14.200 16 18"),
  legionary:
    path("M5 2.500h11c1 6 1 13 0 19H5c-1-6-1-13 0-19z", BRICK) + path("M6.500 5 14.500 19M14.500 5 6.500 19", "none", 0.9) +
    circle(10.5, 12, 2.4, BRASS) + path("M20.500 3v12", STEEL, 2.6) + path("M18 15.500h5M20.500 16v4", "none", 2),
  hoplite:
    path("M20.500 22V6", "none", 1.6) + path("M20.500 1 22.500 5l-2 2-2-2z", STEEL) + circle(10, 13, 8, BRASS) + circle(10, 13, 6.300, NAVY) +
    path("M6.800 17 10 9l3.200 8", "none", 2.6) + `<path d="M6.800 17 10 9l3.200 8" stroke="${PAPER}" stroke-width="1.4"/>`,
  immortal:
    path("M20 22V6", "none", 1.6) + path("M20 1.500 22 5.500l-2 2-2-2z", BRASS) + circle(20, 21, 1.5, BRASS) +
    path("M9.500 2.500c5 0 6 6 3 9.500 3 3.500 2 9.500-3 9.500s-6-6-3-9.500c-3-3.500-2-9.500 3-9.500z", "#6b3a86") + circle(9.5, 12, 2, BRASS),
  chu_ko_nu:
    path("M3 7c5-4 13-4 18 0", "none", 2) + path("M3 7l9 6 9-6", "none", 0.7) + path("M10.500 5h3v16h-3z", WOOD) +
    path("M9 8.500h6v6H9z", BRICK) + path("M12 5V1.500", "none", 1.4) + path("M10.700 2.500 12 .500l1.300 2z", STEEL) + path("M15 17l4 2", "none", 1.6),
  war_chariot:
    circle(8.5, 15.5, 6, PAPER) + path("M8.500 9.500v12M3.300 12.500l10.400 6M13.700 12.500l-10.400 6", "none", 1) + circle(8.5, 15.5, 1.5, BRASS) +
    path("M4 8h11l2-5h2l-2 9h-3.500a6 6 0 0 0-9.500-1z", BRASS) + path("M17 10.500l5.500 1", "none", 1.8),

  // Edificações
  city_center:
    path("M3 21V11h6v10zM15 21V11h6v10z", STONE) + path("M9 21V6h6v15z", PAPER) + path("M8 6l4-4.500L16 6z", BRICK) +
    path("M11 21v-4h2v4z", INK) + circle(12, 10, 1.8, "#fff8e2") + path("M12 9v1l.700.500") +
    path("M2.500 11h7M14.500 11h7") + hatch("M5 14v3M7 14v3M17 14v3M19 14v3"),
  farm:
    path("M3 12l5-5 5 5v9H3z", BRICK) + path("M6 21v-5h4v5M6 16l4 5M10 16l-4 5", PAPER, 0.8) +
    path("M15 21v-9M18 21v-9M21 21v-9", "none", 0.8) + path("M13.800 13 15 9.500l1.200 3.500zM16.800 13 18 9.500l1.200 3.500zM19.800 13 21 9.500l1.200 3.500z", BRASS),
  lumber_camp:
    circle(7, 17, 3.8, "#c08d55") + circle(16, 17, 3.8, "#c08d55") + circle(11.5, 10, 3.8, "#c08d55") +
    hatch("M7 15.200a1.800 1.800 0 1 0 .1 0M16 15.200a1.800 1.800 0 1 0 .1 0M11.500 8.200a1.800 1.800 0 1 0 .1 0") + path("M2 21h20"),
  mine:
    path("M2 21 9 7l3 3 3-5 7 16z", STONE) + path("M8.500 21v-5c0-2 1.500-3.500 3.500-3.500s3.500 1.500 3.500 3.500v5z", INK) +
    hatch("M6.500 16l2-4M17 11l2.500 5M15.500 9l1 2"),
  market:
    path("M4 10h16v11H4z", PAPER) + path("M3 10l2-6h14l2 6c0 2-3 2-3 0 0 2-3 2-3 0 0 2-3 2-3 0 0 2-3 2-3 0 0 2-3 2-3 0 0 2-3 2-3 0z", BRICK) +
    path("M7 21v-6h4v6zM13.500 15h4v3h-4z", WOOD) + hatch("M9 4 7.500 10M12 4v6M15 4l1.500 6"),
  temple:
    path("M3 9.500 12 3l9 6.500z", PAPER) + path("M4 9.500h16V12H4z", STONE) + path("M3 19h18v2H3z", STONE) +
    path("M5.500 12h2.200v7H5.500zM10.900 12h2.200v7h-2.200zM16.300 12h2.200v7h-2.200z", PAPER) + circle(12, 7.3, 1),
  library:
    path("M3 12h18v9H3z", BRICK) + path("M7 12a5 5 0 0 1 10 0z", NAVY) + path("M12 7V4M10 21v-5h4v5z", PAPER) +
    hatch("M5 14.500v3M7.500 14.500v3M16.500 14.500v3M19 14.500v3M12 7.200V12"),
  barracks:
    path("M4 21V9h2V7h2v2h2.700V7h2.600v2H16V7h2v2h2v12z", STONE) + path("M9.500 21v-5a2.500 2.500 0 0 1 5 0v5z", INK) +
    path("M12 7V1.500l5 1.700-5 1.700", BRICK) + hatch("M6 12h3M15 12h3M6 15h2M16 15h2M6 18h2M16 18h2"),
  stable:
    path("M6 21c0-5 1-7 3-9l-3 1.500L4 11l5-6 1.500-3L13 5c4 1 6 5 6 9v7z", WOOD) +
    path("M13 5c1.500 4 2 9 6 10") + circle(9.5, 8, 0.7, INK) + hatch("M9.500 18c0-2 1-4 3-5M13 19c0-2 .500-3 2-4"),
  siege_workshop:
    path("M4 15 17 5l3 3.500L8 18z", STEEL) + circle(9, 17, 4, WOOD) + circle(9, 17, 1.2, BRASS) +
    path("M9 13v8M5 17h8", "none", 0.7) + path("M13 18l8 3") + circle(19, 14.5, 1.8, INK),
  tower:
    path("M7 21 8 9h8l1 12z", STONE) + path("M6 9V5h2.200v1.500h2.600V5h2.400v1.500h2.600V5H18v4z", PAPER) +
    path("M11 14v-2.500a1 1 0 0 1 2 0V14z", INK) + path("M10.500 21v-3h3v3z", INK) + hatch("M8.500 12h1.500M14 16h2M8.500 17H10"),
  dock:
    path("M12 6.500V20", "none", 1.8) + circle(12, 4.5, 2, BRASS) + path("M7.500 9.500h9", "none", 1.8) +
    path("M4 13c0 5 4 8 8 8s8-3 8-8l-3 2M4 13l3 2", "none", 1.8),
  airfield:
    `<ellipse cx="12" cy="8.500" rx="9.500" ry="5.500" fill="${BRASS}"/>` + path("M8.500 16.500h7l-1 3.500h-5z", WOOD) +
    path("M7 13.500l2 3M17 13.500l-2 3M12 14v2.500") + hatch("M12 3c-3 3-3 8 0 11M12 3c3 3 3 8 0 11M2.500 8.500h19"),
  wonder:
    path("M2 21 12 4l10 17z", "#e6bd62") + path("M12 4l3 17") + hatch("M9 9.200l4.200.500M7 12.600l7 .700M5 16l9.500.800M3.500 18.600l11.300.700") +
    path("M12 .800v1.500M8.500 1.800l.800 1.400M15.500 1.800l-.800 1.400"),
};

const urls = new Map<string, string>();

/** URL do ícone; ids desconhecidos usam o martelo de construção. */
export function iconUrl(id: string): string {
  const key = id in DRAWINGS ? id : "build";
  let url = urls.get(key);
  if (!url) {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${INK}" ` +
      `stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round">${DRAWINGS[key]}</svg>`;
    urls.set(key, (url = `data:image/svg+xml,${encodeURIComponent(svg)}`));
  }
  return url;
}
