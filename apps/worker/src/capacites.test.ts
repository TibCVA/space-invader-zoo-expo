/** Les capacités de la V4 : frapper deux fois, balayer, se régénérer, lancer un sort, résister à la magie. */
import { activeAbilityOf, activeUnit, applyCombatAction, applySweep, canUseAbility, castCombatSpell, creatureDef, creatureSpells, damageRange, beginRound, planDamage, resolveAttack, sweepTargets, useAbility, type CombatState, type CombatUnit, type GameState, type HexCoord } from '@auvergne/engine';
import { army, makeBattle, makeHero } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it, onTestFinished } from 'vitest';

bootstrapEngine();

const bataille = (nous: [string, number][], eux: [string, number][], regles = 4): { state: GameState; combat: CombatState; a: CombatUnit[]; b: CombatUnit[] } => {
  const [x, y] = [army(...nous), army(...eux)];
  const { state, combat } = makeBattle({ attackerArmy: x, defenderArmy: y, attackerHero: makeHero('H1', 'P1', { army: x, spells: ['braises_1'], mana: 500 }), defenderHero: makeHero('H2', 'P2', { army: y, def: 'agathe' }), seed: 20261229, regles });
  applyCombatAction(state, { kind: 'start' });
  combat.obstacles = [];
  return { state, combat, a: combat.units.filter((u) => u.side === 0), b: combat.units.filter((u) => u.side === 1) };
};
const poser = (u: CombatUnit, col: number, row: number): HexCoord => (u.at = { col, row });
/** Au tour de cette troupe, sans attendre le sien. */
const aToi = (combat: CombatState, u: CombatUnit): void => {
  combat.activeIndex = combat.order.indexOf(u.uid);
  expect(activeUnit(combat)?.uid).toBe(u.uid);
};
const coups = (combat: CombatState, de: CombatUnit): number => combat.log.filter((l) => l.kind === 'attaque' && l.detail?.attaquant === de.uid).length;

describe('les capacités de la V4', () => {
  it('le loup des brumes frappe deux fois, la riposte entre les deux ; pas dans les parties d’avant', () => {
    for (const [regles, attendu] of [[4, 2], [3, 1]] as const) {
      const { state, combat, a, b } = bataille([['ermitage_t3_up', 10]], [['granit_t1', 120]], regles);
      poser(a[0]!, 5, 5);
      poser(b[0]!, 6, 5);
      a[0]!.facing = 0;
      b[0]!.facing = 3;
      const vu = damageRange(combat, a[0]!, b[0]!, false);
      const avant = b[0]!.count * creatureDef('granit_t1', combat).hp;
      aToi(combat, a[0]!);
      expect(applyCombatAction(state, { kind: 'attack', unit: a[0]!.uid, target: b[0]!.uid }).ok).toBe(true);
      expect(coups(combat, a[0]!)).toBe(attendu);
      expect(planDamage(combat, b[0]!, a[0]!, { retaliation: true }).coups).toBe(1);
      const inflige = avant - (b[0]!.count - 1) * creatureDef('granit_t1', combat).hp - b[0]!.topHp;
      expect(inflige).toBeLessThanOrEqual(vu.max);
      expect(inflige).toBeGreaterThanOrEqual(Math.floor(vu.min * 0.6));
    }
  });

  it('le maître-arbalétrier tire deux traits pour une munition, et ne frappe qu’une fois au contact', () => {
    const { state, combat, a, b } = bataille([['granit_t3_up', 10]], [['ermitage_t6', 9]]);
    const carquois = a[0]!.shots;
    aToi(combat, a[0]!);
    applyCombatAction(state, { kind: 'shoot', unit: a[0]!.uid, target: b[0]!.uid });
    expect(coups(combat, a[0]!)).toBe(2);
    expect(a[0]!.shots).toBe(carquois - 1);
    expect(planDamage(combat, a[0]!, b[0]!, { ranged: false }).coups).toBe(1);
  });

  it('le griffon couronné balaie ceux qui le serrent, sans toucher les siens ni celui qu’il a déjà frappé', () => {
    const { state, combat, a, b } = bataille([['granit_t7_up', 2], ['granit_t1', 10]], [['ermitage_t1', 50], ['ermitage_t1', 50], ['ermitage_t1', 50]]);
    poser(a[0]!, 6, 5);
    poser(a[1]!, 5, 5);
    poser(b[0]!, 9, 5);
    poser(b[1]!, 6, 4);
    poser(b[2]!, 12, 9);
    const voisins = sweepTargets(combat, a[0]!, b[0]!);
    expect(voisins.map((u) => u.uid)).toEqual([b[1]!.uid]);
    applySweep(combat, a[0]!, b[0]!, 50, []);
    expect(b[1]!.count).toBeLessThan(50);
    expect([a[1]!.count, b[0]!.count, b[2]!.count]).toEqual([10, 50, 50]);
    /* une riposte ne balaie pas */
    const reste = b[1]!.count;
    resolveAttack(state, combat, a[0]!, b[0]!, [], { ranged: false, retaliation: true });
    expect(b[1]!.count).toBe(reste);
  });

  it('une chair de pierre se referme au round suivant, celle des autres non', () => {
    const { state, combat, a } = bataille([['ermitage_t6_up', 2], ['ermitage_t5_up', 2]], [['granit_t1', 5]]);
    /* aucune troupe des deux clans ne la porte encore : on la prête au colosse le temps de l'essai */
    const def = creatureDef('ermitage_t6_up', combat) as { abilities: unknown[] };
    const siennes = def.abilities;
    def.abilities = [...siennes, { kind: 'regenerate' }];
    onTestFinished(() => void (def.abilities = siennes));
    a[0]!.topHp = 3;
    a[1]!.topHp = 3;
    poser(a[1]!, 0, 0);
    poser(a[0]!, 2, 9);
    beginRound(state, combat, []);
    expect(a[0]!.topHp).toBe(creatureDef('ermitage_t6_up', combat).hp);
    expect(a[1]!.topHp).toBe(3);
  });

  it('un sort glisse sur le sel, à peu près aussi souvent qu’annoncé, et jamais dans les parties d’avant', () => {
    for (const regles of [4, 3]) {
      const { state, combat, b } = bataille([['ermitage_t1', 9]], [['granit_t2_up', 5000]], regles);
      let glisse = 0;
      for (let i = 0; i < 300; i++) {
        combat.spellCastThisRound.P1 = false;
        state.heroes.H1!.mana = 500;
        const r = castCombatSpell(state, combat, 0, 'braises_1', b[0]!.uid, []);
        expect(r.ok, r.error).toBe(true);
        if (r.damage === 0) glisse++;
      }
      if (regles === 3) expect(glisse).toBe(0);
      else expect(Math.abs(glisse - 90)).toBeLessThan(30);
    }
  });

  it('le cerf miraculeux relève deux fois les siens, puis retrouve sa purification ; jamais l’ennemi', () => {
    const { state, combat, a, b } = bataille([['ermitage_t5_up', 20], ['ermitage_t1', 60]], [['granit_t1', 50]]);
    const cerf = a[0]!;
    expect(activeAbilityOf(cerf)?.kind).toBe('caster');
    a[1]!.count = 20;
    expect(useAbility(state, combat, cerf, b[0]!.uid, []).ok).toBe(false);
    expect(creatureSpells(cerf)).toBe(2);
    expect(useAbility(state, combat, cerf, a[1]!.uid, []).ok).toBe(true);
    /* 30 + 30 par point ; un point, plus trois pour vingt cerfs : 150 points de vie, soit 30 pèlerins */
    expect(a[1]!.count).toBeGreaterThan(45);
    expect(useAbility(state, combat, cerf, a[1]!.uid, []).ok).toBe(true);
    expect(creatureSpells(cerf)).toBe(0);
    expect(activeAbilityOf(cerf)?.kind).toBe('cleanse');
    expect(canUseAbility(combat, cerf).ok).toBe(true);
  });
});
