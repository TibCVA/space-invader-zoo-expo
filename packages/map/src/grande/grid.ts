/** Grille de la grande carte. Tout ce qui ne dépend pas de la taille vient de la grille d'origine, qui est figée. */
export { IntHeap, NDC, NDR, NEIGHBOURS, T, distToSegment2, isqrt, line, polyline, slopeDegrees } from '../grid.js';

export const COLS = 160;
export const ROWS = 262;
export const CELLS = COLS * ROWS;

export const idx = (col: number, row: number): number => row * COLS + col;
export const inGrid = (col: number, row: number): boolean => col >= 0 && row >= 0 && col < COLS && row < ROWS;
