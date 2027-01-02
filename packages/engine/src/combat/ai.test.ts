/** Le moteur ne propose jamais un coup que les règles refuseraient. */
import { describe, expect, it } from 'vitest';
import { applyCombatAction } from './actions.js';
import { chooseCombatAction } from './ai.js';
import { activeUnit } from './order.js';
import { FX, hasEffect } from './units.js';
import { TOURS_DU_REMPART, cibleDeCatapulte } from './siege.js';
import { startCombat } from './start.js';
import { army, makeBattle, makeHero } from './testkit.js';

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

  it('fait taire les tours d’abord quand ses servants savent viser, et laisse viser les joueurs', () => {
    const cible = (kind: 'ia' | 'humain', balistique: boolean) => {
      const { state } = makeBattle({ attackerArmy: army(['granit_t1', 20]), defenderArmy: army(['granit_t1', 20]), regles: 4 });
      state.players.P1.kind = kind;
      const hero = makeHero('H1', 'P1', { skills: balistique ? [{ skill: 'balistique', rank: 1 }] : [] });
      state.heroes.H1 = hero;
      return cibleDeCatapulte(startCombat(state, {
        attacker: { player: 'P1', hero: 'H1', army: army(['granit_t1', 20]) },
        defender: { player: 'P2', hero: null, town: null, army: army(['granit_t1', 20]), place: { walls: 4, towers: 2, faction: 'granit' } },
        terrain: 'prairie', region: 'pays_noiretable', siege: true,
      }));
    };
    expect(TOURS_DU_REMPART).toContainEqual(cible('ia', true));
    expect(TOURS_DU_REMPART).not.toContainEqual(cible('ia', false));
    expect(TOURS_DU_REMPART).not.toContainEqual(cible('humain', true));
  });
});
