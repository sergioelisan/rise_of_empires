// Os pedaços em que o mapa é desenhado e em que se acompanha o que mudou nele.

/** Lado de um pedaço do mapa, em tiles. */
export const CHUNK = 32;
/** Tiles repetidos em volta de cada pedaço nas camadas de fronteiras e ruas, para elas se emendarem. */
export const MARGIN = 1;
export const PADDED = CHUNK + 2 * MARGIN;

/** Um pedaço do mapa: do tile `(x0, y0)` até antes de `(x1, y1)`. */
export interface Range { x0: number; y0: number; x1: number; y1: number }
