/** La grande carte montre le même pays : chaque lieu nommé tombe où sa latitude et sa longitude le mettent. */
import { describe, expect, it } from 'vitest';
import { FOREZ_ANCHORS as ORIGINE } from '../anchors.js';
import { FOREZ_ANCHORS, anchorCell } from './anchors.js';
import { COLS, ROWS } from './grid.js';
import { CELL_HEIGHT_M, CELL_WIDTH_M, METRES_PAR_CASE, projectToGrid } from './projection.js';
import { NEUTRAL_CENTERS, START_KEYS, START_POSITIONS } from './starts.js';

describe('grande carte : ancrages', () => {
  it('garde des cases carrées à 1 % près', () => {
    expect(Math.abs(CELL_WIDTH_M / CELL_HEIGHT_M - 1)).toBeLessThan(0.01);
    expect(METRES_PAR_CASE).toBeCloseTo((CELL_WIDTH_M + CELL_HEIGHT_M) / 2, 0);
  });

  it('pose chaque lieu nommé à moins d’une case de sa position réelle, tous sur des cases distinctes', () => {
    for (const a of FOREZ_ANCHORS) {
      const p = projectToGrid(a.lat, a.lon);
      expect(Math.hypot(a.col - p.col, a.row - p.row), a.key).toBeLessThan(1);
      expect(a.col >= 0 && a.row >= 0 && a.col < COLS && a.row < ROWS, a.key).toBe(true);
    }
    expect(new Set(FOREZ_ANCHORS.map((a) => `${a.col},${a.row}`)).size).toBe(FOREZ_ANCHORS.length);
  });

  it('n’oublie aucun lieu de la carte d’origine', () => {
    const clefs = new Set<string>(FOREZ_ANCHORS.map((a) => a.key));
    expect(ORIGINE.filter((a) => !clefs.has(a.key))).toEqual([]);
  });

  it('pose les capitales et les bourgs neutres sur leur ancrage', () => {
    for (const k of START_KEYS) expect(START_POSITIONS[k].at).toEqual(anchorCell(k));
    expect(NEUTRAL_CENTERS).toHaveLength(9);
    expect(new Set(NEUTRAL_CENTERS.map((n) => n.townUid)).size).toBe(9);
  });
});
