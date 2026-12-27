/** Projection WGS84 → grille 160 × 262 : même emprise au sol que la carte d'origine, cases plus fines. */
import type { MapCoord } from '@auvergne/engine';
import { GRID_ORIGIN_X, GRID_ORIGIN_Y, MAP_HEIGHT_M, MAP_WIDTH_M, lambert93, type GridPoint } from '../projection.js';
import { COLS, ROWS } from './grid.js';

export const CELL_WIDTH_M = MAP_WIDTH_M / COLS;
export const CELL_HEIGHT_M = MAP_HEIGHT_M / ROWS;
/** Côté d'une case, en mètres. */
export const METRES_PAR_CASE = 76.6;

/** WGS84 → position continue sur la grille, sans arrondi ni bornage. */
export function projectToGrid(lat: number, lon: number): GridPoint {
  const p = lambert93(lat, lon);
  return { col: (p.x - GRID_ORIGIN_X) / CELL_WIDTH_M, row: (GRID_ORIGIN_Y - p.y) / CELL_HEIGHT_M };
}

export function latLonToCell(lat: number, lon: number): MapCoord {
  const g = projectToGrid(lat, lon);
  const borner = (v: number, max: number): number => Math.max(0, Math.min(max, Math.round(v)));
  return { col: borner(g.col, COLS - 1), row: borner(g.row, ROWS - 1) };
}
