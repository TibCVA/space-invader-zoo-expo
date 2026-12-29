import { SPELL_LIST } from '@auvergne/content';
import { describe, expect, it } from 'vitest';
import { GESTES } from './sorts.js';

describe('un sort, un geste', () => {
  const bataille = SPELL_LIST.filter((s) => s.scope !== 'aventure');

  it('chaque sort de bataille a le sien, et aucun n’est là pour rien', () => {
    expect(Object.keys(GESTES).sort()).toEqual(bataille.map((s) => s.id).sort());
  });

  it('deux sorts ne font jamais le même bruit', () => {
    const bruits = bataille.map((s) => GESTES[s.id]!.sons.join(' puis '));
    expect(new Set(bruits).size).toBe(bruits.length);
  });

  it('ce qui ne blesse pas a de quoi se montrer sur la troupe', () => {
    const muets = bataille.filter((s) => !s.effects.some((e) => e.kind === 'damage' || e.kind === 'wall') && !GESTES[s.id]!.sur);
    expect(muets.map((s) => s.id)).toEqual([]);
  });
});
