/** Règles 5, avec les vraies troupes des trois clans : des batailles entières où les tireurs se font coller. */
import { applyCombatAction, chooseCombatAction, tireurColle, type CreatureId } from '@auvergne/engine';
import { army, makeBattle } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from '@auvergne/game';
import { expect, it } from 'vitest';

bootstrapEngine();

const TIREURS: readonly CreatureId[] = ['granit_t3', 'granit_t3_up', 'ermitage_t4', 'ermitage_t4_up', 'fades_t3', 'fades_t3_up'];

it.each(['prudent', 'equilibre'] as const)('l’ordinateur « %s » ne fait jamais tirer une troupe collée, et aucun de ses ordres n’est refusé', (profil) => {
  let colles = 0;
  TIREURS.forEach((qui, i) => {
    const { state, combat } = makeBattle({ seed: 77 + i, regles: 5, attackerArmy: army([qui, 30], ['granit_t1', 40]), defenderArmy: army(['granit_t2', 30], ['ermitage_t1', 40], [TIREURS[(i + 2) % 6]!, 20]) });
    for (const p of Object.values(state.players)) { p.kind = 'ia'; p.aiProfile = profil; }
    for (let n = 0; n < 400 && !combat.finished; n++) {
      const a = chooseCombatAction(state, combat);
      const u = combat.units.find((x) => x.uid === combat.order[combat.activeIndex]);
      if (!combat.placement && u && tireurColle(combat, u)) {
        colles++;
        expect(a.kind).not.toBe('shoot');
      }
      const r = applyCombatAction(state, a);
      expect(r.ok, `${a.kind} : ${r.error ?? ''}`).toBe(true);
    }
    expect(combat.finished, qui).toBe(true);
  });
  expect(colles).toBeGreaterThan(5);
});
