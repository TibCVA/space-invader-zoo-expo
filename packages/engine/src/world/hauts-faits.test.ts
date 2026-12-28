/** Ce que l'affiche de la fin racontera : la bataille la plus folle, qui a gagné quoi, qui a marché le plus. */
import { expect, it } from 'vitest';
import { cloneState } from '../core/index.js';
import { newGame } from '../core/test-helpers.js';
import type { CombatState, CombatUnit } from '../types.js';
import { hautsFaits, noterLaBataille, noterLaMarche } from './hauts-faits.js';

const troupe = (side: 0 | 1, avant: number, apres: number): CombatUnit => ({ side, slot: 0, creature: 'granit_t1', startCount: avant, count: apres, alive: apres > 0 }) as CombatUnit;
const bataille = (perdant: 'P2' | null, morts: number): CombatState =>
  ({ winner: 0, attacker: { player: 'P1', hero: null }, defender: { player: perdant, hero: null, town: null }, units: [troupe(0, 20, 3), troupe(1, morts, 0)] }) as unknown as CombatState;

it('garde la plus folle, celle entre maisons avant celle contre des gardiens', () => {
  const { state } = newGame(5);
  expect(hautsFaits(state)).toEqual({ folle: null, gagnees: { P1: 0, P2: 0 }, pas: { P1: 0, P2: 0 } });
  noterLaBataille(state, bataille('P2', 30));
  noterLaBataille(state, bataille('P2', 10));
  noterLaMarche(state, 'P2', 7);
  noterLaMarche(state, 'P2', 5);
  const f = hautsFaits(cloneState(state))!;
  expect(f.folle).toMatchObject({ jour: 1, gagnant: 'P1', perdant: 'P2', cite: null, tombes: 47, debout: 3 });
  expect([f.gagnees.P1, f.pas.P2]).toEqual([2, 12]);
});

it('les parties d’avant n’en gardent aucune trace', () => {
  const { state } = newGame(5);
  delete state.regles;
  const avant = JSON.stringify(state.objects);
  noterLaBataille(state, bataille('P2', 30));
  noterLaMarche(state, 'P1', 4);
  expect(JSON.stringify(state.objects)).toBe(avant);
  expect(hautsFaits(state)).toBeNull();
});
