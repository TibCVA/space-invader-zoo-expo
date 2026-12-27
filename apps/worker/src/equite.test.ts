/** L'outil d'équité se lit sur les deux cartes, et ses comptes se tiennent. */
import { describe, expect, it } from 'vitest';
import { START_KEYS, objectValue } from '@auvergne/map';
import { RESOURCE_KEYS } from '@auvergne/engine';
import { carteNumero } from './cartes.js';
import { relever } from './equite.js';
import { ecart, hasard } from './tableau.js';

const GRAINE = 20250816;

describe.each([4, 5])('l’équité des départs, carte %i', (numero) => {
  const carte = carteNumero(numero);
  const releves = relever(carte, GRAINE);

  it('relève les cinq départs, et plus on marche plus on trouve', () => {
    expect(Object.keys(releves)).toEqual([...START_KEYS]);
    for (const r of Object.values(releves)) {
      for (const m of ['mines', 'coffres', 'lieux à visiter', 'gardes battables, semaine 2']) {
        const [un, deux, quatre, sept] = [1, 2.5, 4, 7].map((h) => r[`${String(h)}|${m}`]!);
        expect(un).toBeLessThanOrEqual(deux!);
        expect(deux).toBeLessThanOrEqual(quatre!);
        expect(quatre).toBeLessThan(sept!);
      }
      expect(r['4|gardes battables, semaine 1']).toBeLessThanOrEqual(r['4|gardes battables, semaine 2']!);
    }
  });

  it('compte chaque mine une fois, et chaque bourse chez un seul départ', () => {
    const objets = carte.buildWorld(GRAINE).objects;
    for (const r of Object.values(releves)) {
      const parRessource = Object.entries(r).filter(([k]) => k.startsWith('7|mines d')).reduce((s, [, n]) => s + n, 0);
      expect(parRessource).toBe(r['7|mines']);
      expect(Object.keys(r).filter((k) => k.startsWith('7|mines d'))).toHaveLength(RESOURCE_KEYS.length);
    }
    const bourses = objets.filter((o) => o.data.compensation === true);
    const versee = Object.values(releves).reduce((s, r) => s + r['compensation versée (écus)']!, 0);
    expect(versee).toBe(bourses.reduce((s, o) => s + objectValue(o), 0));
  });
});

it('l’écart vaut zéro quand tout est égal, et cent quand la distance vaut la moyenne', () => {
  expect(ecart([3, 3, 3, 3, 3])).toBe(0);
  expect(ecart([0, 0, 0])).toBe(0);
  expect(ecart([5, 10, 15])).toBe(100);
});

it('le hasard ne compte ni ce que la graine fait à tous, ni ce que la carte fait à un départ', () => {
  expect(hasard([[1, 5, 9], [2, 6, 10], [4, 8, 12]])).toBeCloseTo(0);
  expect(hasard([[1, 5], [5, 1]])).toBeGreaterThan(100);
});
