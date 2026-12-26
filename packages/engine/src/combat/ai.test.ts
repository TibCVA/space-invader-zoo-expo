/** Le moteur ne propose jamais un coup que les règles refuseraient. */
import { describe, expect, it } from 'vitest';
import { applyCombatAction } from './actions.js';
import { chooseCombatAction } from './ai.js';
import { activeUnit } from './order.js';
import { FX, hasEffect } from './units.js';
import { army, makeBattle } from './testkit.js';

describe('le choix du moteur', () => {
  it('se passe de la capacité quand le moral va faire flotter la pile', () => {
    let flottements = 0;
    let capacites = 0;
    for (let graine = 1; graine <= 80; graine++) {
      const { state, combat } = makeBattle({
        attackerArmy: army(['ermitage_t5_up', 6]),
        defenderArmy: army(['granit_t1', 30]),
        seed: graine,
      });
      const pile = activeUnit(combat)!;
      if (pile.side !== 0) continue;
      pile.morale = -3;
      // Une pile entravée, sinon rien à purifier et la capacité ne tente personne.
      pile.effects.push({ id: 'boue', kind: 'debuff', stat: 'vitesse', value: -1, turnsLeft: 3, source: 'essai' });
      const action = chooseCombatAction(state, combat);
      if (action.kind === 'ability') capacites++;
      const res = applyCombatAction(state, action);
      expect(res.ok, `${graine} ${JSON.stringify(action)} ${res.error}`).toBe(true);
      if (hasEffect(pile, FX.noAbility)) flottements++;
    }
    expect(flottements).toBeGreaterThan(0);
    expect(capacites).toBeGreaterThan(0);
  });
});
