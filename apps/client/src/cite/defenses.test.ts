import { bootstrapEngine } from '@auvergne/game';
import { beforeAll, expect, it } from 'vitest';
import { apportDeDefense } from './defenses.js';

beforeAll(() => bootstrapEngine());

it('dit ce que chaque défense ajoute vraiment à ce que la cité a déjà', () => {
  const dit = (id: string, ...built: string[]): string => apportDeDefense(id, { built, faction: 'granit' });
  expect(dit('palissade')).toBe('Un mur de bois à enfoncer avant d’entrer');
  expect(dit('rempart', 'palissade')).toBe('Mur plus solide de 67 %, fossé qui blesse, 1 tour qui tire');
  expect(dit('tours', 'palissade', 'rempart')).toBe('Mur plus solide de 33 %, 2 tours qui tirent au lieu d’une');
  expect(dit('citadelle', 'palissade', 'rempart', 'tours')).toBe('Tours plus fortes de 50 %');
  /* la porte des Farges donnait déjà tout cela ; et sans cité, on compte depuis ce que l'ouvrage demande */
  expect(dit('tours', 'palissade', 'rempart', 'granit_porte_farges')).toBe('');
  expect(apportDeDefense('chateau')).toBe('Mur plus solide de 30 %, tours plus fortes de 33 %');
  expect(dit('chateau', 'palissade', 'rempart', 'tours', 'citadelle', 'chateau')).toBe('Mur de pierre à enfoncer, fossé qui blesse, 2 tours qui tirent comme 4');
  /* une partie des toutes premières règles en dresse vraiment quatre */
  expect(apportDeDefense('chateau', undefined, false)).toBe('Mur plus solide de 30 %, 4 tours qui tirent au lieu de 3');
});
