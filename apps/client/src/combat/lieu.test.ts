import { describe, expect, it } from 'vitest';
import { REGIONS, TERRAINS, type Terrain, type WorldMap } from '@auvergne/engine';
import { COLS, CX, CZ, decouper, RAYON_ARENE, ROWS, siteDe } from './lieu.js';

function pays(nature: Terrain, lac = false): WorldMap {
  const [cols, rows] = [80, 80];
  const n = cols * rows;
  const terrain = new Uint8Array(n).fill(TERRAINS.indexOf(nature));
  if (lac) for (let r = 28; r < 36; r++) for (let c = 34; c < 46; c++) terrain[r * cols + c] = TERRAINS.indexOf('eau');
  return { cols, rows, terrain, elevation: new Int16Array(n).fill(700), flags: new Uint16Array(n), region: new Uint8Array(n), slope: new Uint8Array(n), objectAt: new Uint32Array(n), objects: [], anchors: [] };
}
const ICI = { col: 40, row: 40 };

describe('le champ de bataille', () => {
  it('reconnaît le site à son terrain et à ses abords', () => {
    expect(siteDe(pays('foret'), ICI, 'foret')).toBe('foret');
    expect(siteDe(pays('prairie', true), ICI, 'prairie')).toBe('lac');
    expect(siteDe(pays('rocher'), ICI, 'rocher')).toBe('roc');
    expect(siteDe(pays('prairie'), { col: 0, row: 0 }, 'prairie')).toBe('pre');
  });

  it('garde l’arène plate et sèche, quel que soit le relief autour', () => {
    for (const nature of ['prairie', 'foret', 'rocher', 'humide', 'lande'] as const) {
      const m = decouper(pays(nature), ICI, nature, 'hauts_arconsat');
      const hauteurs = new Set<number>();
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          if (Math.hypot(c + 0.5 - CX, (r + 0.5 - CZ) * 1.15) >= RAYON_ARENE) continue;
          hauteurs.add(m.elevation[r * COLS + c]!);
          expect(['eau', 'falaise', 'foret']).not.toContain(TERRAINS[m.terrain[r * COLS + c]!]);
        }
      expect([...hauteurs]).toEqual([700]);
      expect(new Set(m.elevation).size).toBeGreaterThan(20);
    }
  });
  it('reste dans son pays, et laisse à l’est de quoi voir l’horizon sur un téléphone', () => {
    const m = decouper(pays('foret'), ICI, 'foret', 'pays_noiretable');
    const lire = (dx: number, dz: number): number => (CZ + dz) * COLS + CX + dx;
    expect(REGIONS[m.region[lire(0, 0)]!]).toBe('pays_noiretable');
    expect(TERRAINS[m.terrain[lire(-7, -8)]!]).toBe('foret');
    for (let dx = 5; dx < 20; dx++) {
      expect(TERRAINS[m.terrain[lire(dx, -1)]!]).not.toBe('foret');
      expect(m.elevation[lire(dx, -1)]!).toBeLessThan(730);
    }
  });
});
