/** Racheter son armée : on paie le vainqueur, on garde ce qui tient debout, et cela n'existe que dans les parties neuves. */
import { describe, expect, it } from 'vitest';
import { applyCombatAction } from './actions.js';
import { activeUnit } from './order.js';
import { resolveCombatOutcome } from './outcome.js';
import { prixDeLaRancon, refusDeRancon } from './placement.js';
import { army, makeBattle, makeHero } from './testkit.js';

const duel = (regles: number, bourse = 50000): ReturnType<typeof makeBattle> => {
  const troupes = [army(['granit_t1', 12], ['granit_t3', 6]), army(['ermitage_t1', 40])] as const;
  const b = makeBattle({ attackerArmy: troupes[0], defenderArmy: troupes[1], attackerHero: makeHero('H1', 'P1', { army: troupes[0] }), defenderHero: makeHero('H2', 'P2', { army: troupes[1], def: 'agathe' }), seed: 20260825, regles });
  for (const p of Object.values(b.state.players)) p.resources.ecus = bourse;
  return b;
};

describe('la rançon', () => {
  it('fait passer les écus d’un coffre à l’autre, et l’armée rentre avec son capitaine', () => {
    const { state, combat } = duel(4);
    const camp = activeUnit(combat)!.side;
    const [moi, lui] = camp === 0 ? [combat.attacker, combat.defender] : [combat.defender, combat.attacker];
    const debout = combat.units.filter((u) => u.side === camp).map((u) => [u.creature, u.count]);
    const prix = prixDeLaRancon(combat, camp);
    expect(prix).toBeGreaterThan(0);
    expect(prix % 100).toBe(0);
    applyCombatAction(state, { kind: 'start' });
    expect(applyCombatAction(state, { kind: 'ransom' }).ok).toBe(true);
    expect(combat.winner).toBe(camp === 0 ? 1 : 0);
    resolveCombatOutcome(state);
    expect(state.players[moi.player!]!.resources.ecus).toBe(50000 - prix);
    expect(state.players[lui.player!]!.resources.ecus).toBe(50000 + prix);
    const h = state.heroes[moi.hero!]!;
    expect(h.army.flatMap((x) => (x ? [[x.creature, x.count]] : []))).toEqual(debout);
    expect(h.downUntilTurn).toBeGreaterThan(state.turn);
  });

  it('se refuse sans écus, contre une bande sans capitaine, et dans les parties d’avant', () => {
    const pauvre = duel(4, 0);
    expect(refusDeRancon(pauvre.state, pauvre.combat, 0)).toContain('écus');
    expect(applyCombatAction(pauvre.state, { kind: 'ransom' }).ok).toBe(false);
    const bande = duel(4);
    bande.combat.defender.hero = null;
    bande.combat.defender.player = null;
    expect(refusDeRancon(bande.state, bande.combat, 0)).not.toBeNull();
    const avant = duel(3);
    expect(refusDeRancon(avant.state, avant.combat, 0)).toContain('dans cette partie');
  });
});
