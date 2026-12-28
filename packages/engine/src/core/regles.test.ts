import { describe, expect, it } from 'vitest';
import { REGLES_DU_JOUR, cloneState, regles } from './index.js';
import { newGame } from './test-helpers.js';

describe('numéro de règles', () => {
  it('une partie neuve porte les règles du jour, une copie les garde', () => {
    const g = newGame().state;
    expect(g.regles).toBe(REGLES_DU_JOUR);
    expect(regles(cloneState(g)).numero).toBe(REGLES_DU_JOUR);
  });

  it("une partie d'avant la V3 suit les règles 1, sans qu'on lui ajoute de champ", () => {
    const g = newGame().state;
    delete g.regles;
    expect(regles(g).numero).toBe(1);
    expect('regles' in cloneState(g)).toBe(false);
  });

  it('un numéro inconnu est refusé', () => {
    expect(() => regles({ regles: 99 })).toThrow(/version plus récente/);
  });
});
