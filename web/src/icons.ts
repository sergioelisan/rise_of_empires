// Ícones procedurais em pixel-art 24x24 para recursos, ações e edificações.

type Rgba = [number, number, number, number];
const SIZE = 24;

class PixelCanvas {
  private pixels = new Map<number, Rgba>();

  set(x: number, y: number, c: Rgba): void {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.pixels.set(y * SIZE + x, c);
  }

  rect(x0: number, y0: number, x1: number, y1: number, c: Rgba): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }

  circle(cx: number, cy: number, r: number, c: Rgba): void {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) this.set(cx + x, cy + y, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Rgba): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      this.set(x0 + Math.trunc(((x1 - x0) * i) / steps), y0 + Math.trunc(((y1 - y0) * i) / steps), c);
    }
  }

  /** Data URL com contorno escuro de 1 px ao redor do desenho. */
  toUrl(): string {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const at = (dx: number, dy: number) =>
          x + dx >= 0 && x + dx < SIZE ? this.pixels.get((y + dy) * SIZE + x + dx) : undefined;
        const touches = at(-1, 0) || at(1, 0) || at(0, -1) || at(0, 1);
        const color = at(0, 0) ?? (touches ? [16, 18, 24, 225] : null);
        if (color) image.data.set(color, (y * SIZE + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }
}

// ============================================================================
// ÍCONES DOS 5 RECURSOS
// ============================================================================

/// Alimento: Maçã vermelha com caule e folha verde.
function drawApple(): PixelCanvas {
  const c = new PixelCanvas();
  const red: Rgba = [214, 38, 42, 255];
  const darkRed: Rgba = [156, 22, 28, 255];
  const shine: Rgba = [252, 160, 154, 255];
  const stem: Rgba = [108, 66, 30, 255];
  const leaf: Rgba = [68, 178, 62, 255];

  c.circle(9, 13, 6, red);
  c.circle(15, 13, 6, red);
  c.rect(7, 13, 17, 18, red);
  c.circle(12, 16, 5, red);
  // Sombra inferior direita
  c.rect(14, 15, 18, 18, darkRed);
  c.rect(10, 19, 14, 20, darkRed);
  // Brilho
  c.rect(7, 10, 9, 12, shine);
  // Caule e folha
  c.rect(11, 4, 12, 8, stem);
  c.rect(13, 4, 17, 6, leaf);
  c.rect(14, 3, 18, 5, [104, 212, 84, 255]);
  return c;
}

/// Madeira: Tábua de madeira com veios e chanfro.
function drawPlank(): PixelCanvas {
  const c = new PixelCanvas();
  const plank: Rgba = [174, 114, 58, 255];
  const light: Rgba = [208, 148, 84, 255];
  const dark: Rgba = [122, 74, 34, 255];

  // Tábua em diagonal leve / horizontal clássica
  c.rect(3, 8, 20, 16, plank);
  c.rect(3, 8, 20, 10, light);
  c.rect(3, 15, 20, 16, dark);
  // Topo cortado à direita (anel de madeira)
  c.rect(18, 9, 20, 15, [146, 92, 44, 255]);
  // Veios horizontais
  c.line(5, 11, 16, 11, dark);
  c.line(6, 13, 17, 13, dark);
  c.line(4, 14, 12, 14, light);
  return c;
}

/// Ferro/Metal: Lingote metálico chanfrado.
function drawIngot(): PixelCanvas {
  const c = new PixelCanvas();
  const top: Rgba = [212, 222, 234, 255];
  const side: Rgba = [132, 144, 160, 255];
  const dark: Rgba = [84, 94, 108, 255];
  const glint: Rgba = [250, 252, 255, 255];

  // Base do lingote
  c.rect(3, 13, 20, 18, side);
  c.rect(3, 16, 20, 18, dark);
  // Topo estreito brilhante
  c.rect(6, 8, 17, 13, top);
  c.rect(5, 10, 18, 13, top);
  // Brilho metálico
  c.rect(7, 9, 13, 10, glint);
  c.line(17, 9, 20, 15, dark);
  return c;
}

/// Riqueza: Pilha de moedas douradas.
function drawCoins(): PixelCanvas {
  const c = new PixelCanvas();
  const gold: Rgba = [242, 198, 52, 255];
  const light: Rgba = [255, 234, 122, 255];
  const shade: Rgba = [178, 130, 22, 255];

  // Pilha esquerda (3 moedas)
  for (const y of [16, 13, 10]) {
    c.rect(4, y, 13, y + 2, shade);
    c.rect(5, y - 1, 12, y, gold);
    c.rect(6, y - 1, 9, y - 1, light);
  }
  // Pilha direita (4 moedas)
  for (const y of [18, 15, 12, 9]) {
    c.rect(10, y, 19, y + 2, shade);
    c.rect(11, y - 1, 18, y, gold);
    c.rect(12, y - 1, 16, y - 1, light);
  }
  return c;
}

/// Conhecimento: Livro azul-real com páginas claras e fecho dourado.
function drawBook(): PixelCanvas {
  const c = new PixelCanvas();
  const cover: Rgba = [44, 96, 184, 255];
  const spine: Rgba = [28, 62, 128, 255];
  const page: Rgba = [242, 236, 214, 255];
  const gold: Rgba = [238, 194, 58, 255];

  c.rect(5, 4, 19, 19, cover);
  c.rect(5, 4, 8, 19, spine);
  // Páginas aparecendo na lateral direita e base
  c.rect(17, 6, 19, 18, page);
  c.rect(8, 17, 19, 19, page);
  // Detalhes dourados na capa
  c.rect(10, 7, 15, 9, gold);
  c.rect(10, 12, 15, 13, gold);
  return c;
}

// ============================================================================
// ÍCONES DE AÇÕES (Mover, Atacar, Construir, Reformar)
// ============================================================================

function drawMove(): PixelCanvas {
  const c = new PixelCanvas();
  const green: Rgba = [54, 212, 96, 255];
  const light: Rgba = [146, 246, 166, 255];

  // Seta larga apontando para a direita
  c.rect(4, 9, 13, 14, green);
  c.rect(4, 10, 13, 11, light);
  for (let i = 0; i <= 6; i++) {
    c.rect(13 + i, 5 + i, 13 + i, 18 - i, green);
  }
  c.line(13, 6, 18, 11, light);
  return c;
}

function drawAttack(): PixelCanvas {
  const c = new PixelCanvas();
  const blade: Rgba = [218, 226, 236, 255];
  const edge: Rgba = [150, 162, 178, 255];
  const hilt: Rgba = [234, 182, 48, 255];
  const grip: Rgba = [178, 42, 42, 255];

  // Duas espadas cruzadas
  for (let off = -1; off <= 1; off++) {
    c.line(5 + off, 5, 18 + off, 18, (off === 0 ? blade : edge));
    c.line(18 + off, 5, 5 + off, 18, (off === 0 ? blade : edge));
  }
  // Guardas e punhos
  c.rect(4, 15, 9, 17, hilt);
  c.rect(14, 15, 19, 17, hilt);
  c.rect(4, 18, 6, 20, grip);
  c.rect(17, 18, 19, 20, grip);
  return c;
}

function drawHammer(): PixelCanvas {
  const c = new PixelCanvas();
  const wood: Rgba = [166, 106, 52, 255];
  const steel: Rgba = [188, 198, 212, 255];
  const dark: Rgba = [110, 120, 136, 255];

  // Cabo em diagonal
  for (let off = 0; off <= 2; off++) {
    c.line(5 + off, 19, 14 + off, 10, wood);
  }
  // Cabeça do martelo
  c.rect(10, 4, 19, 10, steel);
  c.rect(10, 8, 19, 10, dark);
  c.rect(11, 5, 18, 6, [238, 244, 250, 255]);
  return c;
}

function drawRepair(): PixelCanvas {
  const c = new PixelCanvas();
  const gold: Rgba = [232, 182, 54, 255];
  const wood: Rgba = [156, 98, 48, 255];
  const green: Rgba = [54, 216, 104, 255];

  // Martelo dourado à esquerda
  c.rect(6, 10, 8, 20, wood);
  c.rect(3, 5, 12, 10, gold);
  // Cruz verde de reparo à direita
  c.rect(15, 9, 17, 19, green);
  c.rect(11, 13, 21, 15, green);
  return c;
}

// ============================================================================
// ÍCONES DAS 12 EDIFICAÇÕES
// ============================================================================

function drawCityCenter(): PixelCanvas {
  const c = new PixelCanvas();
  const wall: Rgba = [214, 204, 182, 255];
  const roof: Rgba = [186, 58, 48, 255];
  const door: Rgba = [72, 48, 30, 255];
  const flag: Rgba = [236, 190, 56, 255];

  // Torre esquerda
  c.rect(4, 7, 9, 19, wall);
  c.rect(3, 4, 10, 7, roof);
  // Salão central
  c.rect(9, 11, 19, 19, wall);
  c.rect(8, 8, 20, 11, roof);
  c.rect(13, 15, 15, 19, door);
  // Bandeira
  c.rect(16, 3, 17, 8, door);
  c.rect(17, 3, 20, 5, flag);
  return c;
}

function drawFarm(): PixelCanvas {
  const c = new PixelCanvas();
  const soil: Rgba = [124, 86, 42, 255];
  const wheat: Rgba = [234, 192, 52, 255];
  const barn: Rgba = [188, 66, 48, 255];
  const wall: Rgba = [220, 204, 172, 255];

  // Fileiras de trigo
  c.rect(3, 12, 20, 20, soil);
  for (const y of [13, 16, 19]) {
    c.rect(4, y, 19, y + 1, wheat);
  }
  // Celeiro no fundo
  c.rect(12, 7, 19, 12, wall);
  c.rect(11, 4, 20, 7, barn);
  return c;
}

function drawLumberCamp(): PixelCanvas {
  const c = new PixelCanvas();
  const tree: Rgba = [44, 138, 56, 255];
  const trunk: Rgba = [118, 72, 36, 255];
  const steel: Rgba = [212, 222, 232, 255];

  // Pinheiro à esquerda
  for (let i = 0; i < 6; i++) {
    c.rect(8 - i, 4 + i * 2, 8 + i, 6 + i * 2, tree);
  }
  c.rect(7, 16, 9, 20, trunk);
  // Machado à direita
  c.line(14, 19, 19, 8, trunk);
  c.rect(15, 7, 20, 12, steel);
  return c;
}

function drawMine(): PixelCanvas {
  const c = new PixelCanvas();
  const rock: Rgba = [128, 126, 124, 255];
  const dark: Rgba = [24, 26, 32, 255];
  const wood: Rgba = [156, 98, 46, 255];
  const ore: Rgba = [210, 224, 240, 255];

  c.circle(12, 14, 8, rock);
  c.rect(4, 14, 20, 20, rock);
  // Túnel da mina + arco de madeira
  c.rect(8, 12, 16, 20, dark);
  c.rect(7, 10, 17, 12, wood);
  c.rect(7, 12, 8, 20, wood);
  c.rect(16, 12, 17, 20, wood);
  // Minério brilhando
  c.rect(10, 17, 14, 19, ore);
  return c;
}

function drawMarket(): PixelCanvas {
  const c = new PixelCanvas();
  const red: Rgba = [204, 52, 48, 255];
  const cream: Rgba = [244, 234, 200, 255];
  const wood: Rgba = [138, 86, 42, 255];
  const gold: Rgba = [244, 200, 52, 255];

  // Toldo listrado
  for (let x = 3; x <= 20; x++) {
    const col = Math.floor(x / 3) % 2 === 0 ? red : cream;
    c.rect(x, 5, x, 10, col);
  }
  // Postes e balcão
  c.rect(4, 11, 5, 19, wood);
  c.rect(18, 11, 19, 19, wood);
  c.rect(4, 15, 19, 19, wood);
  // Moedas no balcão
  c.rect(9, 12, 14, 15, gold);
  return c;
}

function drawTemple(): PixelCanvas {
  const c = new PixelCanvas();
  const marble: Rgba = [232, 228, 214, 255];
  const shade: Rgba = [174, 168, 154, 255];
  const gold: Rgba = [242, 198, 56, 255];

  // Degraus
  c.rect(3, 18, 20, 20, shade);
  // 4 colunas
  for (const x of [5, 9, 14, 18]) {
    c.rect(x, 10, x + 1, 17, marble);
  }
  // Frontão triangular
  c.rect(3, 8, 20, 10, marble);
  c.rect(6, 6, 17, 8, marble);
  c.rect(9, 4, 14, 6, marble);
  // Chama/estrela dourada no topo
  c.rect(11, 2, 12, 4, gold);
  return c;
}

function drawUniversity(): PixelCanvas {
  const c = new PixelCanvas();
  const wall: Rgba = [226, 220, 204, 255];
  const dome: Rgba = [46, 104, 194, 255];
  const gold: Rgba = [240, 198, 58, 255];

  c.rect(4, 11, 19, 19, wall);
  c.circle(12, 10, 6, dome);
  c.rect(11, 3, 12, 5, gold);
  // Colunas
  for (const x of [6, 11, 16]) {
    c.rect(x, 13, x + 1, 19, [168, 162, 148, 255]);
  }
  return c;
}

function drawBarracks(): PixelCanvas {
  const c = new PixelCanvas();
  const shield: Rgba = [186, 44, 46, 255];
  const rim: Rgba = [230, 188, 62, 255];
  const spear: Rgba = [208, 216, 226, 255];

  // Lanças cruzadas atrás
  c.line(4, 4, 19, 19, spear);
  c.line(19, 4, 4, 19, spear);
  // Escudo central
  c.rect(7, 6, 16, 14, rim);
  c.rect(8, 7, 15, 13, shield);
  c.rect(9, 14, 14, 17, shield);
  c.rect(11, 17, 12, 19, rim);
  return c;
}

function drawStable(): PixelCanvas {
  const c = new PixelCanvas();
  const roof: Rgba = [144, 78, 38, 255];
  const gold: Rgba = [234, 192, 66, 255];
  const dark: Rgba = [90, 52, 26, 255];

  c.rect(3, 5, 20, 8, roof);
  c.rect(4, 9, 19, 19, dark);
  // Ferradura dourada no centro
  c.rect(7, 10, 16, 12, gold);
  c.rect(7, 11, 9, 17, gold);
  c.rect(14, 11, 16, 17, gold);
  return c;
}

function drawSiegeWorkshop(): PixelCanvas {
  const c = new PixelCanvas();
  const wood: Rgba = [166, 104, 48, 255];
  const iron: Rgba = [184, 194, 208, 255];

  // Roda de madeira com aro de ferro
  c.circle(12, 13, 7, iron);
  c.circle(12, 13, 5, wood);
  c.circle(12, 13, 2, iron);
  c.line(12, 6, 12, 20, iron);
  c.line(5, 13, 19, 13, iron);
  return c;
}

function drawTower(): PixelCanvas {
  const c = new PixelCanvas();
  const stone: Rgba = [164, 166, 172, 255];
  const dark: Rgba = [98, 102, 110, 255];
  const flag: Rgba = [204, 52, 48, 255];

  // Ameias
  c.rect(6, 5, 8, 8, stone);
  c.rect(10, 5, 13, 8, stone);
  c.rect(15, 5, 17, 8, stone);
  // Corpo da torre
  c.rect(7, 8, 16, 20, stone);
  c.rect(14, 8, 16, 20, dark);
  // Seteira
  c.rect(11, 11, 12, 15, [28, 30, 36, 255]);
  c.rect(11, 2, 15, 4, flag);
  return c;
}

function drawDock(): PixelCanvas {
  const c = new PixelCanvas();
  const water: Rgba = [44, 128, 212, 255];
  const foam: Rgba = [154, 212, 248, 255];
  const iron: Rgba = [196, 206, 220, 255];
  const gold: Rgba = [238, 194, 56, 255];

  // Ondas azuis na base
  c.rect(3, 16, 20, 20, water);
  c.rect(4, 16, 8, 17, foam);
  c.rect(14, 16, 19, 17, foam);
  // Âncora náutica central
  c.circle(12, 5, 2, gold);
  c.rect(11, 7, 12, 16, iron);
  c.rect(7, 9, 16, 10, iron);
  c.rect(6, 14, 17, 16, iron);
  c.rect(5, 12, 7, 15, iron);
  c.rect(16, 12, 18, 15, iron);
  return c;
}

function drawAirfield(): PixelCanvas {
  const c = new PixelCanvas();
  const sky: Rgba = [76, 156, 224, 255];
  const wing: Rgba = [238, 232, 210, 255];
  const red: Rgba = [204, 54, 48, 255];
  const gold: Rgba = [242, 198, 56, 255];

  // Fundo de céu leve circular
  c.circle(12, 12, 8, sky);
  // Asas abertas do biplano/dirigível
  c.rect(3, 9, 20, 12, wing);
  c.rect(5, 13, 18, 14, [186, 180, 164, 255]);
  // Fuselagem central e leme
  c.rect(10, 5, 13, 18, red);
  c.rect(8, 16, 15, 18, red);
  // Hélice dourada na ponta
  c.rect(9, 4, 14, 5, gold);
  return c;
}

function drawWonder(): PixelCanvas {
  const c = new PixelCanvas();
  const sand: Rgba = [220, 184, 92, 255];
  const shade: Rgba = [174, 138, 56, 255];
  const gold: Rgba = [255, 224, 88, 255];

  for (let step = 0; step < 7; step++) {
    const y = 19 - step * 2;
    c.rect(3 + step, y - 1, 20 - step, y, sand);
    c.rect(12, y - 1, 20 - step, y, shade);
  }
  c.rect(10, 3, 13, 6, gold);
  return c;
}

const DRAWINGS: Record<string, () => PixelCanvas> = {
  city_center: drawCityCenter,
  farm: drawFarm,
  lumber_camp: drawLumberCamp,
  mine: drawMine,
  market: drawMarket,
  temple: drawTemple,
  library: drawUniversity,
  barracks: drawBarracks,
  stable: drawStable,
  siege_workshop: drawSiegeWorkshop,
  tower: drawTower,
  dock: drawDock,
  airfield: drawAirfield,
  wonder: drawWonder,
  food: drawApple,
  wood: drawPlank,
  metal: drawIngot,
  wealth: drawCoins,
  knowledge: drawBook,
  move: drawMove,
  attack: drawAttack,
  build: drawHammer,
  repair: drawRepair,
};

const urls = new Map<string, string>();

/** URL do ícone; ids desconhecidos usam o martelo de construção. */
export function iconUrl(id: string): string {
  const key = id in DRAWINGS ? id : "build";
  let url = urls.get(key);
  if (!url) urls.set(key, (url = DRAWINGS[key]().toUrl()));
  return url;
}
