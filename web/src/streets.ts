// Traçado das ruas: liga cada construção pronta de uma cidade ao Centro Urbano dela. É só visual, a
// simulação não conhece as ruas.

import type { Building, City, Tile } from "./types";

export type Point = [number, number];
export interface Street {
  owner: number;
  city: number;
  building: number;
  /** Tiles do Centro Urbano até a construção. */
  tiles: Tile[];
  /** Trechos visíveis, de parede a parede. Só há mais de um quando outras construções fecham a passagem. */
  pieces: Point[][];
}
export interface Land {
  width: number;
  height: number;
  /** Custo de calçar um tile; infinito onde não se passa. */
  cost(x: number, y: number): number;
}

/** Desconto para seguir por uma rua que já existe, em vez de abrir outra ao lado. */
const REUSE = 0.4;
/** Passar por baixo de uma construção é o último recurso, para quem está cercado por outras. */
const BLOCKED = 1000;
/** Folga, em tiles, para uma rua dar a volta por fora do alcance da cidade. */
const DETOUR = 8;
/** Quanto a rua entra sob a fundação, que é um pouco menor que o terreno da construção. */
const UNDER_WALL = 0.15;
const STEPS = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];

type Plot = Pick<Building, "tile" | "footprint">;
const center = ({ tile: [x, y], footprint }: Plot): Tile => [x + Math.floor(footprint / 2), y + Math.floor(footprint / 2)];

/** Cidade de uma construção: a mais próxima do mesmo dono, se alcançar (como `cityInReach`, no Rust). */
function cityOf(b: Building, cities: City[]): City | undefined {
  const [x, y] = center(b);
  const far = (c: City) => (c.tile[0] - x) ** 2 + (c.tile[1] - y) ** 2;
  const [city] = cities.filter((c) => c.owner === b.owner).sort((a, c) => far(a) - far(c) || a.id - c.id);
  return city && far(city) <= city.range ** 2 ? city : undefined;
}

/** Tiles encostados numa construção, com o ponto da parede em frente e a preferência pela fachada (+Z). */
function doors({ tile: [x, y], footprint: f }: Plot): { tile: Tile; wall: Point; cost: number }[] {
  const inside = UNDER_WALL;
  return Array.from({ length: f }, (_, i) => {
    const aside = Math.abs(i + 0.5 - f / 2) * 0.2;
    return [
      { tile: [x + i, y + f] as Tile, wall: [x + i + 0.5, y + f - inside] as Point, cost: aside },
      { tile: [x + f, y + i] as Tile, wall: [x + f - inside, y + i + 0.5] as Point, cost: 1 + aside },
      { tile: [x - 1, y + i] as Tile, wall: [x + inside, y + i + 0.5] as Point, cost: 2 + aside },
      { tile: [x + i, y - 1] as Tile, wall: [x + i + 0.5, y + inside] as Point, cost: 2.5 + aside },
    ];
  }).flat();
}

/** Fila de prioridade: sai primeiro o menor custo e, no empate, o menor tile. */
class Heap {
  private items: [number, number][] = [];
  private before(a: number, b: number): boolean {
    const [x, y] = [this.items[a], this.items[b]];
    return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  }
  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
  }
  push(cost: number, tile: number): void {
    let i = this.items.push([cost, tile]) - 1;
    for (let up = (i - 1) >> 1; i > 0 && this.before(i, up); i = up, up = (i - 1) >> 1) this.swap(i, up);
  }
  pop(): [number, number] | undefined {
    if (this.items.length < 2) return this.items.pop();
    const top = this.items[0];
    this.items[0] = this.items.pop()!;
    for (let i = 0; ;) {
      let least = i;
      for (const child of [2 * i + 1, 2 * i + 2]) {
        if (child < this.items.length && this.before(child, least)) least = child;
      }
      if (least === i) return top;
      this.swap(i, least);
      i = least;
    }
  }
}

/**
 * As ruas de todas as cidades. As construções entram na ordem em que foram erguidas, então uma obra nova
 * só muda as ruas que passavam pelo lugar dela.
 */
export function planStreets(land: Land, buildings: Building[], cities: City[]): Street[] {
  const { width, height } = land;
  const occupied = new Set<number>();
  for (const { tile: [x, y], footprint: f } of buildings) {
    for (let i = 0; i < f * f; i++) occupied.add((y + Math.floor(i / f)) * width + x + (i % f));
  }
  const members = new Map<number, Building[]>();
  for (const b of [...buildings].sort((a, c) => a.id - c.id)) {
    const city = b.complete ? cityOf(b, cities) : undefined;
    if (city && city.building !== b.id) members.set(city.id, [...(members.get(city.id) ?? []), b]);
  }

  return cities.flatMap((city) => {
    const hall = buildings.find((b) => b.id === city.building);
    if (!hall) return [];
    const reach = city.range + DETOUR;
    const [x0, x1] = [Math.max(0, city.tile[0] - reach), Math.min(width - 1, city.tile[0] + reach)];
    const [y0, y1] = [Math.max(0, city.tile[1] - reach), Math.min(height - 1, city.tile[1] + reach)];
    const paved = new Set<number>();
    const enter = (x: number, y: number): number => {
      if (x < x0 || y < y0 || x > x1 || y > y1) return Infinity;
      const i = y * width + x;
      return land.cost(x, y) * (occupied.has(i) ? BLOCKED : paved.has(i) ? REUSE : 1);
    };
    const free = (x: number, y: number) => !occupied.has(y * width + x) && enter(x, y) < Infinity;
    const gates = new Map(doors(hall).map((d) => [d.tile[1] * width + d.tile[0], d]));

    const route = (b: Building): Street | undefined => {
      const ends = new Map(doors(b).map((d) => [d.tile[1] * width + d.tile[0], d]));
      const cost = new Map<number, number>();
      const from = new Map<number, number>();
      const heap = new Heap();
      const reachTile = (i: number, total: number, previous: number) => {
        if (total >= (cost.get(i) ?? Infinity)) return;
        cost.set(i, total);
        from.set(i, previous);
        heap.push(total, i);
      };
      for (const [i, gate] of gates) reachTile(i, enter(...gate.tile) + gate.cost, -1);
      let best = { total: Infinity, tile: -1 };
      for (let next = heap.pop(); next && next[0] < best.total; next = heap.pop()) {
        const [total, i] = next;
        if (total > cost.get(i)!) continue;
        const end = ends.get(i);
        if (end && total + end.cost < best.total) best = { total: total + end.cost, tile: i };
        const [x, y] = [i % width, Math.floor(i / width)];
        for (const [dx, dy] of STEPS) {
          // Na diagonal, os dois lados precisam estar livres para a rua não raspar em nada.
          const diagonal = dx !== 0 && dy !== 0;
          if (diagonal && !(free(x, y) && free(x + dx, y + dy) && free(x + dx, y) && free(x, y + dy))) continue;
          reachTile((y + dy) * width + x + dx, total + enter(x + dx, y + dy) * (diagonal ? Math.SQRT2 : 1), i);
        }
      }
      if (best.tile < 0) return undefined;

      const path: number[] = [];
      for (let i = best.tile; i >= 0; i = from.get(i)!) path.unshift(i);
      const tiles = path.map((i): Tile => [i % width, Math.floor(i / width)]);
      const pieces: Point[][] = [];
      let piece: Point[] = [];
      const close = () => {
        if (piece.length > 1) pieces.push(piece);
        piece = [];
      };
      path.forEach((i, k) => {
        const [x, y] = tiles[k];
        const middle: Point = [x + 0.5, y + 0.5];
        // Passo entre um tile livre e um ocupado: a parede fica no meio, e a rua entra um pouco nela.
        const wall = ([ox, oy]: Tile): Point => [
          middle[0] + (ox - x) * (0.5 + UNDER_WALL), middle[1] + (oy - y) * (0.5 + UNDER_WALL),
        ];
        if (occupied.has(i)) return close();
        if (k === 0) piece.push(gates.get(i)!.wall);
        else if (occupied.has(path[k - 1])) piece.push(wall(tiles[k - 1]));
        piece.push(middle);
        paved.add(i);
        if (k === path.length - 1) piece.push(ends.get(i)!.wall);
        else if (occupied.has(path[k + 1])) piece.push(wall(tiles[k + 1]));
      });
      close();
      return { owner: city.owner, city: city.id, building: b.id, tiles, pieces };
    };
    return (members.get(city.id) ?? []).flatMap((b) => route(b) ?? []);
  });
}
