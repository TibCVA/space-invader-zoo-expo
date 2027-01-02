/** Comme dans Heroes : deux tours au plus, une de chaque côté, et un pont-levis qui ne s'abaisse que pour ceux de la place. */
import { describe, expect, it } from 'vitest';
import { REGLES_DU_JOUR } from '../core/index.js';
import type { CombatState, CombatUnit, HexCoord } from '../types.js';
import { applyCombatAction } from './actions.js';
import { chooseCombatAction } from './ai.js';
import { planDamage } from './damage.js';
import { neighbors } from './hex.js';
import { reachableHexes } from './move.js';
import { SIEGE_GATE_ROW, SIEGE_WALL_COL, damageFortification, fortificationAt, siegeTowerVolley, toursDe } from './siege.js';
import { army, makeBattle } from './testkit.js';
import { canStand, muraillePercee, piedDuPont } from './units.js';

const PORTE: HexCoord = { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW };
const PIED = piedDuPont(PORTE);

function place(regles: number, towers: number, graine = 5) {
  const b = makeBattle({ seed: graine, regles, siege: true, place: { walls: 4, towers, faction: 'granit' }, attackerArmy: army(['granit_t1', 900]), defenderArmy: army(['granit_t4', 20]) });
  return { ...b, assaillant: b.combat.units.find((u) => u.side === 0)!, assiege: b.combat.units.find((u) => u.side === 1)! };
}
const va = (c: CombatState, u: CombatUnit, h: HexCoord): boolean => reachableHexes(c, u).some((x) => x.col === h.col && x.row === h.row);

describe('les tours', () => {
  it.each([2, 3, 4, 5, 6])('règles %i : jamais plus de deux, une à chaque bout du mur', (regles) => {
    for (const n of [0, 1, 2, 3, 4]) {
      const tours = toursDe(place(regles, n).combat);
      expect(tours).toHaveLength(Math.min(2, n));
      expect(tours.map((t) => t.at)).toEqual([{ col: SIEGE_WALL_COL, row: 0 }, { col: SIEGE_WALL_COL, row: 10 }].slice(0, n));
    }
  });

  it('elles tirent et tiennent à deux comme les quatre d’avant', () => {
    for (const n of [1, 2, 3, 4]) {
      const { state, combat, assaillant } = place(REGLES_DU_JOUR, n);
      const simple = toursDe(place(REGLES_DU_JOUR, 1).combat)[0]!.hp!;
      expect(toursDe(combat).reduce((s, t) => s + t.hp!, 0)).toBe(simple * n);
      const vie = (): number => (assaillant.count - 1) * 10 + assaillant.topHp;
      combat.round = 2;
      const journal = combat.log.length;
      const avant = vie();
      siegeTowerVolley(state, combat, []);
      expect(vie()).toBeLessThan(avant);
      const traits = combat.log.slice(journal).map((e) => Number(e.detail?.['degats']));
      expect(traits).toHaveLength(Math.min(2, n));
      const un = place(REGLES_DU_JOUR, 1);
      un.combat.round = 2;
      const j = un.combat.log.length;
      siegeTowerVolley(un.state, un.combat, []);
      const seul = Number(un.combat.log[j]!.detail?.['degats']);
      expect(traits.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(seul * n - 2);
      expect(traits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(seul * n + n);
    }
  });

  it('une tour abattue se tait, mais n’ouvre pas de brèche', () => {
    const { state, combat, assaillant } = place(REGLES_DU_JOUR, 4);
    const coin = { col: SIEGE_WALL_COL, row: 0 };
    damageFortification(state, combat, coin, 99999, []);
    expect(fortificationAt(combat, coin)!.state).toBe(2);
    expect(fortificationAt(combat, { col: SIEGE_WALL_COL, row: 1 })!.state).toBe(0);
    expect(canStand(combat, assaillant, coin)).toBe(false);
  });
});

describe('le pont-levis', () => {
  it('s’abaisse pour l’assiégé, reste levé pour l’assaillant', () => {
    const { combat, assaillant, assiege } = place(REGLES_DU_JOUR, 2);
    assiege.at = { col: 12, row: 5 };
    expect(va(combat, assiege, PORTE)).toBe(true);
    expect(va(combat, assiege, PIED)).toBe(true);
    assaillant.at = { col: 9, row: 4 };
    expect(va(combat, assaillant, PORTE)).toBe(false);
    expect(reachableHexes(combat, assaillant).every((h) => h.col < SIEGE_WALL_COL)).toBe(true);
  });

  it('une troupe au pied de la porte le tient levé', () => {
    const { combat, assaillant, assiege } = place(REGLES_DU_JOUR, 2);
    assiege.at = { col: 12, row: 5 };
    assaillant.at = PIED;
    expect(neighbors(PORTE).filter((h) => h.col < SIEGE_WALL_COL)).toEqual([PIED]);
    expect(va(combat, assiege, PORTE)).toBe(false);
  });

  it('la porte abattue laisse passer tout le monde', () => {
    const { state, combat, assaillant } = place(REGLES_DU_JOUR, 2);
    damageFortification(state, combat, PORTE, 99999, []);
    assaillant.at = PIED;
    expect(va(combat, assaillant, PORTE)).toBe(true);
  });

  it('dehors, la muraille ne protège plus des tirs', () => {
    const { combat, assiege } = place(REGLES_DU_JOUR, 2);
    const tireur = { ...combat.units.find((u) => u.side === 0)!, creature: 'granit_t3', shots: 10, at: { col: 2, row: 5 } };
    const penalise = (col: number): boolean => {
      assiege.at = { col, row: 5 };
      return planDamage(combat, tireur, assiege, { ranged: true, fromHex: tireur.at }).modifiers.some((m) => m.label.includes('rempart'));
    };
    expect([penalise(13), penalise(8)]).toEqual([true, false]);
  });

  it('une partie commencée avant garde sa porte close', () => {
    const { combat, assiege } = place(5, 2);
    assiege.at = { col: 12, row: 5 };
    expect(va(combat, assiege, PORTE)).toBe(false);
  });

  it('l’ordinateur sort par le pont quand on le crible, et chaque siège finit', () => {
    let sorties = 0;
    for (let graine = 0; graine < 12; graine++) {
      const { state, combat } = makeBattle({
        seed: 300 + graine,
        regles: REGLES_DU_JOUR,
        siege: true,
        place: { walls: 4, towers: 2, faction: 'granit' },
        attackerArmy: army(['granit_t3', 40], ['granit_t3', 30], ['granit_t1', 30]),
        defenderArmy: army(['granit_t4', 20], ['granit_t5', 10]),
      });
      state.players.P1.kind = state.players.P2.kind = 'ia';
      let dehors = false;
      for (let n = 0; n < 600 && !combat.finished; n++) {
        const r = applyCombatAction(state, chooseCombatAction(state, combat));
        expect(r.ok, r.error).toBe(true);
        for (const u of combat.units) {
          if (!u.alive || muraillePercee(combat)) continue;
          if (u.side === 0) expect(u.at.col).toBeLessThan(SIEGE_WALL_COL);
          else if (u.at.col < SIEGE_WALL_COL) dehors = true;
        }
      }
      expect(combat.finished).toBe(true);
      if (dehors) sorties++;
    }
    expect(sorties).toBeGreaterThan(0);
  });
});
