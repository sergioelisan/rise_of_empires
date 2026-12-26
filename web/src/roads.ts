// Pintura das ruas das cidades e das estradas entre mercados no chão: uma máscara com a distância até a rua mais próxima, que o
// material do terreno transforma em terra batida na Antiguidade e em calçamento de pedra depois dela.

import * as THREE from "three";
import { MARGIN, PADDED, type Range } from "./chunks";
import { FOG, type Game } from "./game";
import type { Street, Tile } from "./types";

/** Pontos da máscara por tile. */
const PIXELS = 8;
/** Distância, em tiles, em que a máscara zera, e metade da largura da rua. */
const REACH = 0.8;
const HALF_WIDTH = 0.27;

/** Declarações do fragment shader do terreno. */
export const ROAD_PARS = `
uniform sampler2D roadMask;
uniform vec2 chunkOrigin;
vec2 roadHash( vec2 p ) {
  p = fract( p * vec2( 0.1031, 0.1030 ) );
  p += dot( p, p.yx + 33.33 );
  return fract( ( p.xx + p.yx ) * p.xy );
}
float roadNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = smoothstep( 0.0, 1.0, p - i );
  return mix( mix( roadHash( i ).x, roadHash( i + vec2( 1.0, 0.0 ) ).x, f.x ),
    mix( roadHash( i + vec2( 0.0, 1.0 ) ).x, roadHash( i + 1.0 ).x, f.x ), f.y );
}
/** \`tiles\` é a posição do ponto no pedaço do mapa. */
vec3 roadPaint( vec3 ground, vec2 tiles ) {
  vec2 mask = texture2D( roadMask, ( tiles + ${MARGIN.toFixed(1)} ) / ${PADDED.toFixed(1)} ).rg;
  if ( mask.r < 0.3 ) return ground;
  vec2 p = chunkOrigin + tiles;
  float edge = ( 1.0 - mask.r ) * ${REACH.toFixed(2)} + ( roadNoise( p * 5.0 ) - 0.5 ) * 0.1;
  float inside = 1.0 - smoothstep( ${(HALF_WIDTH - 0.04).toFixed(2)}, ${(HALF_WIDTH + 0.04).toFixed(2)}, edge );
  float verge = 1.0 - smoothstep( ${HALF_WIDTH.toFixed(2)}, ${(HALF_WIDTH + 0.14).toFixed(2)}, edge );
  float patches = roadNoise( p * 2.3 );
  vec3 dirt = mix( vec3( 0.2, 0.125, 0.062 ), vec3( 0.31, 0.21, 0.115 ), patches ) * ( 0.88 + 0.24 * roadNoise( p * 17.0 ) );

  // Pedras irregulares: a borda entre as duas mais próximas é a junta.
  vec2 cell = p * 5.0;
  vec2 base = floor( cell );
  float first = 8.0;
  float second = 8.0;
  vec2 stone = base;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec2 id = base + vec2( x, y );
    float d = distance( cell, id + 0.2 + 0.6 * roadHash( id ) );
    if ( d < first ) { second = first; first = d; stone = id; }
    else if ( d < second ) second = d;
  }
  float tone = 0.78 + 0.44 * roadHash( stone + 7.0 ).y;
  float joint = smoothstep( 0.04, 0.16, second - first );
  // De longe as pedras somem num tom médio, sem cintilar.
  float near = 1.0 - smoothstep( 0.25, 0.7, fwidth( cell.x ) + fwidth( cell.y ) );
  vec3 paving = mix( vec3( 0.21, 0.21, 0.19 ), vec3( 0.28, 0.27, 0.235 ), patches ) * mix( 0.88, tone * mix( 0.42, 1.0, joint ), near );

  vec3 color = mix( ground, ground * vec3( 0.72, 0.62, 0.5 ), verge * 0.7 );
  return mix( color, mix( dirt, paving, mask.g ), inside );
}
`;
export const ROAD_FRAGMENT = "diffuseColor.rgb = roadPaint( diffuseColor.rgb, chunkTiles );";

/** Curva pelos pontos médios do trajeto: arredonda as esquinas sem sair dos tiles dele. */
function smoothPath(points: Tile[]): Tile[] {
  const middle = (a: Tile, b: Tile): Tile => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const path = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [middle(points[i - 1], points[i]), points[i], middle(points[i], points[i + 1])];
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const at = (k: 0 | 1) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k];
      path.push([at(0), at(1)]);
    }
  }
  return [...path, points[points.length - 1]];
}

interface Segment { from: Tile; to: Tile; owner: number; paved: number }

/** As ruas e estradas do mundo atual de `game`. */
export function createRoads(game: Game) {
  let streets: Street[] = [];
  let tick = -1;
  let planKey = "";
  let overlayKey = "";
  let paintKey = "";
  /** Trechos retos de todas as ruas, e um número que muda com eles. */
  let segments: Segment[] = [];
  /** O mesmo para as estradas, que crescem um tile por vez enquanto a carruagem anda. */
  let roads: Segment[] = [];
  let roadKey = "";
  let version = 0;
  let roadVersion = 0;

  /** Ruas inimigas só aparecem no terreno que já exploramos, como as construções. */
  const known = (owner: number, x: number, y: number) =>
    owner === game.localPlayer || game.fogAt(game.tileAt(x, y)) !== FOG.unexplored;

  /** Pinta um trecho na máscara do pedaço do mapa que começa no tile `(left, top)`, margem inclusive. */
  function paintSegment(data: Uint8Array, left: number, top: number, { from: [ax, ay], to: [bx, by], owner, paved }: Segment): void {
    const [dx, dy] = [bx - ax, by - ay];
    const length = dx * dx + dy * dy || 1;
    const size = PADDED * PIXELS;
    const range = (a: number, b: number, start: number) => [
      Math.max(0, Math.floor((Math.min(a, b) - REACH - start) * PIXELS)),
      Math.min(size - 1, Math.ceil((Math.max(a, b) + REACH - start) * PIXELS)),
    ];
    const [x0, x1] = range(ax, bx, left);
    const [y0, y1] = range(ay, by, top);
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const [x, y] = [left + (px + 0.5) / PIXELS, top + (py + 0.5) / PIXELS];
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length));
        const near = 1 - Math.hypot(x - ax - dx * t, y - ay - dy * t) / REACH;
        const i = (py * size + px) * 2;
        if (near * 255 <= data[i] || !known(owner, x, y) || game.groundAt(x, y) < 0.02) continue;
        data[i] = near * 255;
        data[i + 1] = paved;
      }
    }
  }

  return {
    update(): void {
      if (tick === game.snap.tick && overlayKey === game.overlayKey) return;
      tick = game.snap.tick;
      overlayKey = game.overlayKey;
      const { buildings, cities, players } = game.snap;
      const ages = `${players.map((p) => p.age > 0)}`;
      /** Trechos retos de um trajeto, já arredondado. */
      const straighten = (owner: number, pieces: Tile[][]): Segment[] => {
        const paved = (game.player(owner)?.age ?? 0) > 0 ? 255 : 0;
        return pieces.flatMap((piece) => {
          const path = smoothPath(piece);
          return path.slice(1).map((to, i) => ({ from: path[i], to, owner, paved }));
        });
      };
      // As inimigas aparecem aos poucos, com a exploração.
      const met = game.roads.map((r) => r.owner === game.localPlayer ? 0
        : r.pieces.reduce((sum, p) => sum + p.filter(([x, y]) => known(r.owner, x, y)).length, 0));
      const newRoads = `${game.roadVersion}|${ages}|${met}`;
      if (roadKey !== newRoads) {
        roadKey = newRoads;
        roadVersion++;
        roads = game.roads.flatMap((r) => straighten(r.owner, r.pieces));
      }
      const plan = [
        ...buildings.map((b) => `${b.id},${b.owner},${b.tile},${b.footprint},${b.complete}`),
        ...cities.map((c) => `${c.id},${c.owner},${c.building},${c.range}`),
      ].join(";");
      if (planKey !== plan) {
        planKey = plan;
        streets = game.streets();
      }
      const seen = streets.map((s) => s.tiles.filter(([x, y]) => known(s.owner, x, y)).length);
      const paint = `${plan}|${ages}|${seen}`;
      if (paintKey === paint) return;
      paintKey = paint;
      version++;
      segments = streets.flatMap(({ owner, pieces }) => straighten(owner, pieces));
    },
    /** Máscara das ruas de um pedaço do mapa. */
    createMask({ x0, y0 }: Range) {
      const size = PADDED * PIXELS;
      const data = new Uint8Array(size * size * 2);
      const mask = new THREE.DataTexture(data, size, size, THREE.RGFormat);
      mask.magFilter = mask.minFilter = THREE.LinearFilter;
      mask.needsUpdate = true;
      const [left, top] = [x0 - MARGIN, y0 - MARGIN];
      const touches = ({ from, to }: Segment) =>
        [left, top].every((start, k) =>
          Math.max(from[k], to[k]) + REACH >= start && Math.min(from[k], to[k]) - REACH <= start + PADDED);
      let painted = 0;
      let paintedRoads = 0;
      let roadsHere = "";
      let empty = true;
      return {
        uniforms: { roadMask: { value: mask }, chunkOrigin: { value: new THREE.Vector2(x0, y0) } },
        update(): void {
          if (painted === version && paintedRoads === roadVersion) return;
          const near = roads.filter(touches);
          // Uma estrada que cresce longe daqui não obriga a pintar este pedaço de novo.
          const look = near.map(({ from, to, owner, paved }) =>
            `${from},${to},${paved}${owner === game.localPlayer ? "" : [from, to].map(([x, y]) => known(owner, x, y))}`).join(";");
          const same = painted === version && look === roadsHere;
          [painted, paintedRoads, roadsHere] = [version, roadVersion, look];
          if (same) return;
          const here = [...segments.filter(touches), ...near];
          if (empty && !here.length) return;
          empty = !here.length;
          data.fill(0);
          for (const segment of here) paintSegment(data, left, top, segment);
          mask.needsUpdate = true;
        },
        dispose: () => mask.dispose(),
      };
    },
  };
}
