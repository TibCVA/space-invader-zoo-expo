/** Avec les vraies bêtes et les vrais sorts, le moteur ne propose jamais un coup que les règles refuseraient. */
import { expect, it } from 'vitest';
import { CREATURES, SPELLS } from '@auvergne/content';
import { activeUnit, applyCombatAction, chooseCombatAction, createRng, nextInt, type CreatureId } from '@auvergne/engine';
import { army, makeBattle, makeHero } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from './index.js';

bootstrapEngine();

it('le coup choisi est toujours accepté, quelles que soient les armées et la fortune', () => {
  const des = createRng(20260818);
  const tirer = (n: number): number => nextInt(des, 0, n - 1);
  const betes = Object.keys(CREATURES) as CreatureId[];
  const sorts = Object.values(SPELLS).filter((s) => s.scope !== 'aventure').map((s) => s.id);
  const troupes = () =>
    army(...Array.from({ length: 1 + tirer(6) }, () => [betes[tirer(betes.length)], 1 + tirer(40)] as [CreatureId, number]));
  const heros = (uid: string, j: 'P1' | 'P2') =>
    makeHero(uid, j, { mystique: tirer(8), vaillance: tirer(6), mana: 80, manaMax: 80, spells: sorts.filter(() => tirer(4) === 0) });

  for (let b = 0; b < 60; b++) {
    const { state, combat } = makeBattle({
      attackerArmy: troupes(),
      defenderArmy: troupes(),
      attackerHero: heros('H1', 'P1'),
      defenderHero: heros('H2', 'P2'),
      siege: tirer(2) === 0,
      seed: tirer(1_000_000),
    });
    state.combat = combat;
    for (let coup = 0; coup < 300 && !combat.finished; coup++) {
      const pile = activeUnit(combat);
      if (!pile) break;
      if (tirer(3) === 0) pile.morale = -3;
      const action = chooseCombatAction(state, combat);
      const res = applyCombatAction(state, action);
      expect(res.ok, `bataille ${b}, ${JSON.stringify(action)} : ${res.error}`).toBe(true);
    }
  }
});
