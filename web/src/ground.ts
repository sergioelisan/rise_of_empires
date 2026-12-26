// Pintura do chão e da água na placa de vídeo. Cada pedaço do mapa vira uma textura quando a câmera chega
// perto dele: o mapa imenso inteiro, nesta nitidez, não caberia na memória.

import * as THREE from "three";
import { CHUNK } from "./chunks";
import { CLIMATE_CODE } from "./climate";
import type { GameMap } from "./game";

const GROUND_PIXELS = 16;
const WATER_PIXELS = 8;
/** Lado da textura do chão: um pixel a mais em cada borda, para os pedaços se emendarem sem costura. */
const GROUND_SIZE = CHUNK * GROUND_PIXELS + 2;
/** Quanto da luz do terreno sobra nas linhas da grade. */
const GRID_SHADE = 0.87;

/** Posição na textura do chão ou da água de um ponto a `tiles` do começo do pedaço. */
export const groundUv = (tiles: number) => (tiles * GROUND_PIXELS + 1) / GROUND_SIZE;
export const waterUv = (tiles: number) => (tiles * WATER_PIXELS + 1) / (CHUNK * WATER_PIXELS + 2);
/** O caminho inverso, em GLSL: da textura do chão aos tiles do pedaço. */
export const GROUND_TILES = `( vMapUv * ${GROUND_SIZE.toFixed(1)} - 1.0 ) / ${GROUND_PIXELS.toFixed(1)}`;

// As mesmas contas de `noise.ts`, de `groundAt` e dos tiles, em GLSL.
const COMMON = `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
uniform sampler2D heights;
uniform usampler2D tiles;
uniform ivec2 mapSize;
uniform ivec2 origin;
uniform uint seed;
uniform int climate;

uint hash( ivec2 p, uint salt ) {
  uint h = uint( p.x ) * 0x9e3779b1u ^ uint( p.y ) * 0x85ebca77u ^ salt * 0xc2b2ae3du;
  h = ( h ^ ( h >> 15 ) ) * 0x2c1b3c6du;
  h = ( h ^ ( h >> 12 ) ) * 0x297a2d39u;
  return h ^ ( h >> 15 );
}
float hash01( ivec2 p, uint salt ) { return float( hash( p, salt ) >> 8 ) / 16777216.0; }
vec2 smoothT( vec2 t ) { return t * t * ( 3.0 - 2.0 * t ); }
float noise( vec2 p, uint salt ) {
  ivec2 i = ivec2( floor( p ) );
  vec2 f = smoothT( p - floor( p ) );
  return mix( mix( hash01( i, salt ), hash01( i + ivec2( 1, 0 ), salt ), f.x ),
    mix( hash01( i + ivec2( 0, 1 ), salt ), hash01( i + 1, salt ), f.x ), f.y );
}
float groundAt( vec2 p ) {
  p = clamp( p, vec2( 0.0 ), vec2( mapSize ) );
  ivec2 i = min( ivec2( p ), mapSize - 1 );
  vec2 f = p - vec2( i );
  return mix( mix( texelFetch( heights, i, 0 ).r, texelFetch( heights, i + ivec2( 1, 0 ), 0 ).r, f.x ),
    mix( texelFetch( heights, i + ivec2( 0, 1 ), 0 ).r, texelFetch( heights, i + 1, 0 ).r, f.x ), f.y );
}
vec4 encoded( vec3 color, float alpha ) {
  color = clamp( color, 0.0, 1.0 );
  // A textura guarda sRGB e a placa de vídeo converte ao gravar.
  return vec4( mix( pow( ( color + 0.055 ) / 1.055, vec3( 2.4 ) ), color / 12.92, vec3( lessThanEqual( color, vec3( 0.04045 ) ) ) ), alpha );
}
`;

/** Cor do terreno; o alfa guarda as linhas da grade, que o material só aplica quando ela está ligada. */
const GROUND_SHADER = `${COMMON}
/** Quanto do entorno do ponto é do terreno \`kind\`, de 0 a 1. */
float weight( uint kind, vec2 p ) {
  vec2 g = clamp( p - 0.5, vec2( 0.0 ), vec2( mapSize - 1 ) );
  ivec2 a = ivec2( g );
  ivec2 b = min( a + 1, mapSize - 1 );
  vec2 f = smoothT( g - vec2( a ) );
  vec4 is = vec4( equal( uvec4( texelFetch( tiles, a, 0 ).r, texelFetch( tiles, ivec2( b.x, a.y ), 0 ).r,
    texelFetch( tiles, ivec2( a.x, b.y ), 0 ).r, texelFetch( tiles, b, 0 ).r ), uvec4( kind ) ) );
  return mix( mix( is.x, is.y, f.x ), mix( is.z, is.w, f.x ), f.y );
}
void main() {
  ivec2 pixel = origin * ${GROUND_PIXELS} + ivec2( gl_FragCoord.xy ) - 1;
  vec2 p = ( vec2( pixel ) + 0.5 ) / ${GROUND_PIXELS.toFixed(1)};
  float h = groundAt( p );
  float slope = length( vec2( groundAt( p + vec2( 0.35, 0.0 ) ) - groundAt( p - vec2( 0.35, 0.0 ) ),
    groundAt( p + vec2( 0.0, 0.35 ) ) - groundAt( p - vec2( 0.0, 0.35 ) ) ) ) / 0.7;
  float patches = noise( p / 9.0, seed ^ 11u );
  float clumps = noise( p / 2.2, seed ^ 23u );
  float dryness = noise( p / 14.0, seed ^ 51u );
  float woods = weight( 3u, p );
  float scree = weight( 5u, p );

  vec3 color;
  if ( h < 0.0 ) {
    color = mix( vec3( 0.08, 0.2, 0.27 ), vec3( 0.46, 0.52, 0.42 ), smoothstep( -0.95, -0.02, h ) );
  } else {
    vec3 grass = vec3( 0.24 + 0.14 * dryness, 0.44 + 0.04 * dryness, 0.16 );
    vec3 forestFloor = vec3( 0.16 + 0.06 * clumps, 0.3 + 0.05 * patches, 0.11 );
    vec3 hillGrass = vec3( 0.29 + 0.1 * dryness, 0.42, 0.18 );
    vec3 rock = vec3( 0.37, 0.39, 0.38 ) + vec3( 0.07, 0.06, 0.06 ) * clumps;
    vec3 sand = mix( vec3( 0.56, 0.5, 0.35 ), vec3( 0.76, 0.69, 0.49 ), smoothstep( 0.0, 0.09, h ) );
    vec3 lowland = mix( mix( grass, forestFloor, woods * 0.82 ), hillGrass, smoothstep( 1.05, 1.85, h ) );
    float shore = smoothstep( 0.08, 0.28, h );
    if ( climate == ${CLIMATE_CODE.Desert} ) {
      // Dunas claras em faixas, e um pouco de verde em volta da água.
      float dunes = noise( vec2( p.x + p.y * 0.6, p.y * 2.6 - p.x ) / 5.0, seed ^ 61u );
      vec3 dune = mix( vec3( 0.72, 0.58, 0.36 ), vec3( 0.86, 0.73, 0.49 ), 0.6 * dunes + 0.4 * dryness );
      vec3 oasis = vec3( 0.5, 0.5, 0.25 ) + vec3( 0.06, 0.05, 0.02 ) * clumps;
      lowland = mix( mix( dune, oasis, woods * 0.75 ), vec3( 0.68, 0.5, 0.32 ) + 0.08 * dryness, smoothstep( 1.05, 1.85, h ) );
      sand = mix( vec3( 0.5, 0.46, 0.28 ), vec3( 0.62, 0.58, 0.33 ), smoothstep( 0.0, 0.09, h ) );
      rock = vec3( 0.52, 0.38, 0.28 ) + vec3( 0.09, 0.07, 0.05 ) * clumps;
    } else if ( climate == ${CLIMATE_CODE.Snow} ) {
      // Neve, com sombras azuladas onde o vento a acumula, e gelo na beira dos lagos.
      vec3 snow = mix( vec3( 0.74, 0.82, 0.92 ), vec3( 0.88, 0.93, 0.98 ), 0.5 * dryness + 0.5 * clumps );
      lowland = mix( mix( snow, vec3( 0.7, 0.75, 0.8 ), woods * 0.6 ), vec3( 0.84, 0.87, 0.91 ), smoothstep( 1.05, 1.85, h ) );
      // Terra à mostra aqui e ali.
      lowland = mix( lowland, vec3( 0.52, 0.5, 0.46 ), 0.55 * smoothstep( 0.72, 0.86, patches ) * smoothstep( 0.35, 0.7, clumps ) );
      sand = mix( vec3( 0.66, 0.76, 0.82 ), vec3( 0.8, 0.86, 0.9 ), smoothstep( 0.0, 0.09, h ) );
      rock = vec3( 0.5, 0.53, 0.58 ) + vec3( 0.14 ) * clumps;
    } else if ( climate == ${CLIMATE_CODE.Tropical} ) {
      vec3 lush = vec3( 0.19 + 0.09 * dryness, 0.42 + 0.05 * dryness, 0.13 );
      lowland = mix( mix( lush, vec3( 0.1 + 0.04 * clumps, 0.22 + 0.05 * patches, 0.08 ), woods * 0.9 ), vec3( 0.25 + 0.08 * dryness, 0.4, 0.15 ), smoothstep( 1.05, 1.85, h ) );
      sand = mix( vec3( 0.42, 0.36, 0.22 ), vec3( 0.58, 0.51, 0.32 ), smoothstep( 0.0, 0.09, h ) );
    }
    vec3 land = mix( sand, lowland, shore );
    // Cascalho no sopé das montanhas e nos barrancos; a montanha em si tem malha própria.
    float foot = smoothstep( 0.1, 0.7, scree + 0.35 * ( clumps - 0.5 ) );
    color = mix( land, rock, max( foot * 0.85, smoothstep( 0.52, 0.95, slope ) * 0.9 ) );
  }
  float detail = 0.8 + 0.22 * patches + 0.1 * clumps + 0.07 * hash01( pixel, seed ^ 37u );
  bool onGrid = ( pixel.x % ${GROUND_PIXELS} == 0 || pixel.y % ${GROUND_PIXELS} == 0 ) && h >= 0.05 && h < 2.0 && woods < 0.45;
  gl_FragColor = encoded( color * detail, onGrid ? ${GRID_SHADE} : 1.0 );
}`;

const WATER_SHADER = `${COMMON}
void main() {
  vec2 p = vec2( origin ) + ( gl_FragCoord.xy - 1.0 ) / ${WATER_PIXELS.toFixed(1)};
  float depth = -groundAt( p );
  if ( depth <= -0.02 ) {
    gl_FragColor = vec4( 0.0 );
    return;
  }
  uint salt = seed ^ 0x7a3195c2u;
  float rippleA = noise( p * vec2( 0.85, 1.45 ), salt ^ 19u );
  float rippleB = noise( p * vec2( 2.4, 2.1 ), salt ^ 71u );
  float wave = 0.86 + 0.18 * rippleA + 0.1 * rippleB;
  vec3 base = mix( vec3( 0.11, 0.44, 0.52 ), vec3( 0.04, 0.17, 0.36 ), smoothstep( 0.0, 0.75, depth ) ) * wave;
  if ( climate == ${CLIMATE_CODE.Snow} ) {
    // Placas de gelo boiando.
    float floes = smoothstep( 0.56, 0.66, 0.65 * noise( p / 1.7, salt ^ 5u ) + 0.35 * rippleB );
    base = mix( mix( base, vec3( 0.32, 0.52, 0.6 ), 0.55 ), vec3( 0.82, 0.89, 0.93 ), floes * 0.8 );
  } else if ( climate == ${CLIMATE_CODE.Tropical} ) {
    base = mix( base, vec3( 0.17, 0.42, 0.34 ), 0.6 );
  }
  float foam = ( 1.0 - smoothstep( 0.0, 0.12, depth ) ) * ( 0.45 + 0.55 * rippleB );
  gl_FragColor = encoded( mix( base, vec3( 0.84, 0.92, 0.95 ), foam * 0.65 ), mix( 0.45, 0.9, smoothstep( -0.02, 0.55, depth ) ) );
}`;

/** Pinta as texturas dos pedaços de um mapa. Quem as recebe chama `dispose` nelas. */
export function createGroundPainter(renderer: THREE.WebGLRenderer, map: GameMap) {
  const heights = new THREE.DataTexture(map.heights as Float32Array<ArrayBuffer>, map.width + 1, map.height + 1, THREE.RedFormat, THREE.FloatType);
  const tiles = new THREE.DataTexture(map.tiles as Uint8Array<ArrayBuffer>, map.width, map.height, THREE.RedIntegerFormat, THREE.UnsignedByteType);
  tiles.internalFormat = "R8UI";
  // As linhas não são múltiplas de 4 bytes nos mapas de lado qualquer.
  tiles.unpackAlignment = 1;
  heights.needsUpdate = tiles.needsUpdate = true;
  const uniforms = {
    heights: { value: heights }, tiles: { value: tiles }, seed: { value: map.seed >>> 0 }, climate: { value: CLIMATE_CODE[map.climate] },
    mapSize: { value: new THREE.Vector2(map.width, map.height) }, origin: { value: new THREE.Vector2() },
  };
  const material = (fragmentShader: string) => new THREE.ShaderMaterial({
    uniforms, fragmentShader, vertexShader: "void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }",
    depthTest: false, depthWrite: false,
  });
  const materials = { ground: material(GROUND_SHADER), water: material(WATER_SHADER) };
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const scene = new THREE.Scene().add(screen);
  const camera = new THREE.Camera();

  return {
    paint(kind: keyof typeof materials, x: number, y: number): THREE.WebGLRenderTarget {
      const size = kind === "ground" ? GROUND_SIZE : CHUNK * WATER_PIXELS + 2;
      const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace });
      uniforms.origin.value.set(x, y);
      screen.material = materials[kind];
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      return target;
    },
    dispose(): void {
      heights.dispose();
      tiles.dispose();
      materials.ground.dispose();
      materials.water.dispose();
      screen.geometry.dispose();
    },
  };
}
