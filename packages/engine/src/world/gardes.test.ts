/** Le pays résiste un peu plus chaque lundi, et seulement dans les parties neuves. */
import { describe, expect, it } from 'vitest';
import { createGame, regles } from '../core/index.js';
import { testSetup, testWorld } from '../core/test-helpers.js';
import type { GameState } from '../types.js';
import { renforcerLesGardes } from './week-events.js';

const partie = (r: number): GameState => createGame({ ...testSetup(7, 3), regles: r }, testWorld(7));
const force = (s: GameState): number => Object.values(s.objects).reduce((n, o) => n + (o.owner === null ? (o.guard ?? []).reduce((m, x) => m + x.count, 0) : 0), 0);
const semaines = (s: GameState, de: number, a: number): void => {
  for (let w = de; w <= a; w++) {
    s.turn = (w - 1) * 7 + 1;
    renforcerLesGardes(s);
  }
};

describe('les gardes', () => {
  it('grossissent comme promis, petites troupes comprises, puis s’arrêtent', () => {
    const s = partie(4);
    const r = regles(s).gardes!;
    const avant = force(s);
    semaines(s, 1, r.deLaSemaine - 1);
    expect(force(s)).toBe(avant);
    semaines(s, r.deLaSemaine, r.aLaSemaine);
    const attendu = (1 + r.bp / 10000) ** (r.aLaSemaine - r.deLaSemaine + 1);
    expect(force(s) / avant).toBeGreaterThan(attendu * 0.93);
    expect(force(s) / avant).toBeLessThan(attendu * 1.07);
    const plafond = force(s);
    semaines(s, r.aLaSemaine + 1, r.aLaSemaine + 6);
    expect(force(s)).toBe(plafond);
  });

  it('ne bougent pas dans une partie d’avant', () => {
    const s = partie(3);
    const avant = force(s);
    semaines(s, 1, 14);
    expect(force(s)).toBe(avant);
  });
});
