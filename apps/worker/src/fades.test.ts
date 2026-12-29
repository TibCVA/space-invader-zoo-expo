/** Ce que les Fades ont de bien à elles : creuser, étouffer, et le reflet qui prend le premier coup. */
import { FX, activeUnit, applyCombatAction, beginRound, fullPath, hasEffect, planDamage, reachableHexes, resolveAttack, type CombatState, type CombatUnit, type GameState, type HexCoord } from '@auvergne/engine';
import { army, makeBattle } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it } from 'vitest';

bootstrapEngine();

const bataille = (nous: [string, number][], eux: [string, number][], siege = false): { state: GameState; combat: CombatState; a: CombatUnit[]; b: CombatUnit[] } => {
  const { state, combat } = makeBattle({ attackerArmy: army(...nous), defenderArmy: army(...eux), seed: 20261229, regles: 4, ...(siege ? { siege: true, place: { walls: 2, towers: 0, faction: 'granit' as const } } : {}) });
  applyCombatAction(state, { kind: 'start' });
  if (!siege) combat.obstacles = [];
  return { state, combat, a: combat.units.filter((u) => u.side === 0), b: combat.units.filter((u) => u.side === 1) };
};
const poser = (u: CombatUnit, col: number, row: number): HexCoord => (u.at = { col, row });
const la = (l: readonly HexCoord[], col: number, row: number): boolean => l.some((h) => h.col === col && h.row === row);

describe('les Fades', () => {
  it('le Darbon passe sous un rempart fermé, le Manant reste devant', () => {
    const { combat, a } = bataille([['fades_t1', 10], ['granit_t1', 10]], [['ermitage_t1', 10]], true);
    poser(a[0]!, 9, 2);
    poser(a[1]!, 9, 8);
    expect(la(reachableHexes(combat, a[0]!), 12, 2)).toBe(true);
    expect(reachableHexes(combat, a[1]!).some((h) => h.col >= 12)).toBe(false);
    expect(fullPath(combat, a[0]!, { col: 13, row: 2 })).not.toBeNull();
    /* mais il ne s'arrête pas dans le mur */
    expect(la(reachableHexes(combat, a[0]!), 11, 2)).toBe(false);
  });

  it('le premier coup ne touche que le reflet, les suivants touchent la troupe', () => {
    const { state, combat, a, b } = bataille([['granit_t1', 40]], [['fades_t7', 2], ['ermitage_t7', 2]]);
    const [fade, autre] = [b[0]!, b[1]!];
    expect([hasEffect(fade, FX.reflet), hasEffect(autre, FX.reflet), hasEffect(a[0]!, FX.reflet)]).toEqual([true, false, false]);
    const avec = planDamage(combat, a[0]!, fade).modsBp;
    expect(planDamage(combat, a[0]!, fade).modifiers.some((m) => m.label.includes('reflet'))).toBe(true);
    resolveAttack(state, combat, a[0]!, fade, [], { ranged: false });
    expect(hasEffect(fade, FX.reflet)).toBe(false);
    expect(planDamage(combat, a[0]!, fade).modsBp).toBe(avec * 2);
    /* et il ne revient pas au round suivant */
    beginRound(state, combat, []);
    expect(hasEffect(fade, FX.reflet)).toBe(false);
  });

  it('la victime du Tsoutsu ne riposte plus et passe la dernière', () => {
    const { state, combat, a, b } = bataille([['fades_t2', 5]], [['granit_t7', 3], ['granit_t1', 20]]);
    const griffon = b[0]!;
    poser(a[0]!, 5, 5);
    poser(griffon, 6, 5);
    expect(planDamage(combat, a[0]!, griffon).retaliation).toBe(false);
    combat.activeIndex = 0;
    combat.order = [a[0]!.uid, griffon.uid, b[1]!.uid];
    resolveAttack(state, combat, a[0]!, griffon, [], { ranged: false });
    expect(combat.order).toEqual([a[0]!.uid, b[1]!.uid, griffon.uid]);
    expect(griffon.retaliationsLeft).toBe(0);
    /* elle n'avait pas encore joué : au round suivant, plus rien ne pèse */
    beginRound(state, combat, []);
    expect(griffon.retaliationsLeft).toBeGreaterThan(0);
    expect(combat.order[0]).toBe(griffon.uid);
  });

  it('celle qui avait déjà joué paie au round suivant, une seule fois', () => {
    const { state, combat, a, b } = bataille([['fades_t2', 5]], [['granit_t7', 3], ['granit_t1', 20]]);
    const griffon = b[0]!;
    griffon.hasMoved = true;
    resolveAttack(state, combat, a[0]!, griffon, [], { ranged: false });
    beginRound(state, combat, []);
    expect(combat.order.at(-1)).toBe(griffon.uid);
    beginRound(state, combat, []);
    expect(combat.order[0]).toBe(griffon.uid);
    expect(activeUnit(combat)?.uid).toBe(griffon.uid);
  });
});
