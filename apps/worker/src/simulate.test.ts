/** Le harnais ne doit rien mesurer d'autre que ce qu'il annonce : départ, siège, clan et profil se croisent. */
import { describe, expect, it } from 'vitest';
import { START_SETS, combinaisonsDeDeparts } from '@auvergne/map';
import type { BotProfileId } from '@auvergne/bots';
import { DEFAULT_OPTIONS, buildSetup } from './simulate.js';

/** Combien de fois chaque paire (départ, autre chose) revient, rapporté aux parties où ce départ joue. */
function croiser(players: 2 | 3 | 4 | 5, profiles: BotProfileId[]): Map<string, Set<number>> {
  const parties = players * combinaisonsDeDeparts(String(DEFAULT_OPTIONS.carte))[players].length * 3 * profiles.length;
  const comptes = new Map<string, number>();
  const joue = new Map<string, number>();
  for (let rotation = 0; rotation < parties; rotation++) {
    buildSetup({ ...DEFAULT_OPTIONS, players, profiles, rotation }).players.forEach((p, siege) => {
      joue.set(p.start, (joue.get(p.start) ?? 0) + 1);
      for (const [quoi, valeur] of [['siège', siege], ['clan', p.faction], ['profil', p.aiProfile]] as const) {
        const cle = `${quoi}|${p.start}|${String(valeur)}`;
        comptes.set(cle, (comptes.get(cle) ?? 0) + 1);
      }
    });
  }
  const parts = new Map<string, Set<number>>();
  for (const [cle, n] of comptes) {
    const [quoi, depart] = cle.split('|') as [string, string];
    const s = parts.get(quoi) ?? new Set();
    parts.set(quoi, s.add(n / joue.get(depart)!));
  }
  return parts;
}

describe('la rotation des parties', () => {
  for (const players of [2, 3, 4, 5] as const) {
    it(`à ${String(players)} bannières, chaque départ voit autant chaque siège, chaque clan et chaque profil`, () => {
      const parts = croiser(players, ['prudent', 'equilibre', 'agressif', 'expert']);
      expect([...parts.get('siège')!]).toEqual([1 / players]);
      expect([...parts.get('clan')!]).toEqual([1 / 3]);
      expect([...parts.get('profil')!]).toEqual([1 / 4]);
    });
  }

  it('à profil unique, quinze parties à cinq suffisent à tout croiser', () => {
    const parts = croiser(5, ['equilibre']);
    expect([...parts.get('siège')!]).toEqual([1 / 5]);
    expect([...parts.get('clan')!]).toEqual([1 / 3]);
  });

  it('et chaque départ reçoit exactement les mêmes héros', () => {
    const parties = Array.from({ length: 15 }, (_, rotation) => buildSetup({ ...DEFAULT_OPTIONS, players: 5, rotation }).players);
    const listes = START_SETS[5][0]!.map((d) => parties.map((p) => p.find((x) => x.start === d)!.hero).sort());
    for (const l of listes) expect(l).toEqual(listes[0]);
    expect(new Set(listes[0]).size).toBeGreaterThanOrEqual(6);
    for (const p of parties) expect(new Set(p.map((x) => x.hero)).size).toBe(5);
  });
});
