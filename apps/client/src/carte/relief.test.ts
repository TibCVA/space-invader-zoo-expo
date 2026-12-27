import { describe, expect, it } from 'vitest';
import { TERRAINS, type WorldMap } from '@auvergne/engine';
import { construireRelief } from './relief.js';

/** Un versant tout droit, qui monte de `pente` mètres par case vers l'est. */
function versant(pente: number, metresParCase?: number): WorldMap {
  const [cols, rows] = [24, 20];
  const n = cols * rows;
  return {
    cols,
    rows,
    terrain: new Uint8Array(n).fill(TERRAINS.indexOf('prairie')),
    region: new Uint8Array(n),
    elevation: Int16Array.from({ length: n }, (_, i) => 700 + (i % cols) * pente),
    slope: new Uint8Array(n),
    flags: new Uint16Array(n),
    objectAt: new Uint32Array(n),
    objects: [],
    anchors: [],
    ...(metresParCase ? { metresParCase } : {}),
  };
}

describe('relief', () => {
  it('garde les pentes du pays quand la case rapetisse', () => {
    const grandes = construireRelief(versant(20));
    const petites = construireRelief(versant(10, 54.25));
    const montee = (r: typeof grandes): number => r.hauteur(18, 10) - r.hauteur(6, 10);
    expect(montee(grandes)).toBeGreaterThan(5);
    expect(montee(petites)).toBeCloseTo(montee(grandes), 5);
  });

  it('rend l’altitude vraie, quelle que soit la case', () => {
    const [a, b] = [construireRelief(versant(20)), construireRelief(versant(20, 54.25))];
    expect(a.echelle).toBe(1);
    expect(a.hauteur(6, 10) - b.hauteur(6, 10) * b.echelle).toBeCloseTo(0, 0);
  });
});
