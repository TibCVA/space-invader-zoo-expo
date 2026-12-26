/** Un héros doit peser sur ses combats : compétences, spécialité, humeur, et le niveau gagné au champ d'honneur. */
import { beforeAll, describe, expect, it } from 'vitest';
import { START_SETS, buildWorld } from '@auvergne/map';
import { ARTIFACTS } from '@auvergne/content';
import { applyCommand, createGame, damageRange, heroCombatBonuses, heroStats, spellPowerOf, startCombat, resolveCombatOutcome, xpForLevel, type CombatState, type GameState, type HeroId, type HeroInstance, type SkillId, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from './index.js';

let monde: WorldMap;
beforeAll(() => {
  bootstrapEngine();
  monde = buildWorld(7);
});
const partie = (hero: HeroId): { g: GameState; h: HeroInstance } => {
  const [a, b] = START_SETS[2][0]!;
  const g = createGame({ seed: 7, mapVersion: 'x', contentVersion: 'x', duration: 'standard', victory: 'derniere_banniere', players: [{ id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: a!, hero }, { id: 'P2', name: 'B', faction: 'ermitage', kind: 'humain', start: b!, hero: 'agathe' }] } as never, monde);
  return { g, h: Object.values(g.heroes).find((x) => x.owner === 'P1')! };
};
const nu = (hero: HeroId): { g: GameState; h: HeroInstance } => {
  const p = partie(hero);
  p.h.skills = [];
  return p;
};
const combat = (g: GameState, h: HeroInstance, camp: 0 | 1 = 0): CombatState => {
  const moi = { player: 'P1' as const, hero: h.uid, army: [{ creature: 'granit_t3', count: 20 }] };
  const eux = { player: 'P2' as const, hero: null, army: [{ creature: 'ermitage_t3', count: 20 }] };
  return startCombat(g, { attacker: camp === 0 ? moi : eux, defender: { ...(camp === 0 ? eux : moi), town: null }, terrain: 'plaine', region: 'plaine', siege: false } as never);
};
const coup = (c: CombatState, de: 0 | 1 = 0): number => {
  const [a, b] = [c.units.find((u) => u.side === de)!, c.units.find((u) => u.side !== de)!];
  return damageRange(c, a, b, false, { col: b.at.col + (de === 0 ? -1 : 1), row: b.at.row }).max;
};
const avec = (hero: HeroId, skill: SkillId, rank: 1 | 2 | 3): { g: GameState; h: HeroInstance } => {
  const p = nu(hero);
  p.h.skills = [{ skill, rank }];
  return p;
};

describe('un capitaine compte', () => {
  it('Commandement et Tactique renforcent les assauts', () => {
    const base = nu('georges');
    const fort = avec('georges', 'commandement', 3);
    const r = coup(combat(fort.g, fort.h)) / coup(combat(base.g, base.h));
    expect(r).toBeGreaterThan(1.12);
    expect(r).toBeLessThan(1.25);
  });

  it('Forges réduit les coups reçus', () => {
    const base = nu('thibaut');
    const fort = avec('thibaut', 'forges', 3);
    const r = coup(combat(fort.g, fort.h, 1)) / coup(combat(base.g, base.h, 1));
    expect(r).toBeLessThan(0.92);
    expect(r).toBeGreaterThan(0.75);
  });

  it('Occultisme rend les sorts plus forts, sans les doubler', () => {
    const p = avec('thibaut', 'occultisme', 1);
    p.h.mystique = 20;
    expect(spellPowerOf(p.h)).toBe(22);
    expect(heroCombatBonuses(avec('thibaut', 'balistique', 1).h).siegeDamageBp).toBe(1500);
  });

  it('la troupe favorite de Thomas frappe plus fort à chaque niveau', () => {
    const p = nu('thomas');
    const jeune = coup(combat(p.g, p.h));
    p.h.level = 8;
    const vieux = coup(combat(p.g, p.h));
    expect(vieux / jeune).toBeGreaterThan(1.15);
  });

  it('Paul commande mieux que les autres, et de mieux en mieux', () => {
    const paul = avec('paul', 'commandement', 2);
    const autre = avec('georges', 'commandement', 2);
    expect(heroCombatBonuses(paul.h).firstStrikeBp).toBeGreaterThan(heroCombatBonuses(autre.h).firstStrikeBp);
    const avant = heroCombatBonuses(paul.h).firstStrikeBp;
    paul.h.level = 10;
    expect(heroCombatBonuses(paul.h).firstStrikeBp).toBeGreaterThan(avant);
  });

  it('le combat lit le moral de la fiche : bénédictions comprises', () => {
    const p = nu('thibaut');
    p.h.benedictions = [{ kind: 'morale', value: 2, jusquau: p.g.turn + 3, source: 'test' }];
    const fiche = heroStats(p.g, p.h).morale;
    /* on se poste à côté d'une mine gardée, et l'on marche dessus */
    const garde = Object.values(p.g.objects).find((o) => o.guard?.length && o.kind === 'mine')!;
    let r = applyCommand(p.g, { type: 'EndTurn' }, monde);
    for (let dx = -2; dx <= 2 && !r.state.combat; dx++) {
      for (let dy = -2; dy <= 2 && !r.state.combat; dy++) {
        const essai = structuredClone(p.g);
        const h = essai.heroes[p.h.uid]!;
        h.at = { col: garde.at.col + dx, row: garde.at.row + dy };
        h.movement = 2000;
        r = applyCommand(essai, { type: 'MoveHero', hero: h.uid, to: garde.at }, monde);
      }
    }
    expect(r.state.combat, r.error ?? '').toBeTruthy();
    expect(r.state.combat!.camps![0].moral).toBe(fiche);
  });

  it('Clotilde relève une part de ses blessés après une victoire', () => {
    const releves = (hero: HeroId): number => {
      const p = avec(hero, 'guerison', 2);
      p.h.level = 5;
      const c = combat(p.g, p.h);
      const u = c.units.find((x) => x.side === 0)!;
      u.startCount = 100;
      u.count = 40;
      for (const x of c.units) if (x.side === 1) { x.alive = false; x.count = 0; }
      c.finished = true;
      c.winner = 0;
      resolveCombatOutcome(p.g);
      return p.h.army.reduce((t, s) => t + (s?.count ?? 0), 0) - 40;
    };
    expect(releves('thibaut')).toBe(7);
    expect(releves('clotilde')).toBeGreaterThan(releves('thibaut'));
  });

  it('le niveau tombe à la victoire, pas au prochain tas de bois', () => {
    const p = nu('thibaut');
    p.h.xp = xpForLevel(2) - 1;
    const c = combat(p.g, p.h);
    p.g.activePlayer = 'P1';
    const e = c.units.find((x) => x.side === 1)!;
    e.count = 1;
    e.topHp = 1;
    const r = applyCommand(p.g, { type: 'AutoResolveCombat' }, monde);
    expect(r.ok, r.error).toBe(true);
    const h = r.state.heroes[p.h.uid]!;
    expect(h.level).toBeGreaterThanOrEqual(2);
    expect(h.pendingLevelUp).toBeTruthy();
  });

  it('toute relique et toute compétence de combat a un effet lu par le combat', () => {
    const p = nu('thibaut');
    const nue = JSON.stringify(heroCombatBonuses(p.h));
    for (const a of Object.values(ARTIFACTS)) {
      if (!a.effects.some((e) => ['first_strike_bp', 'defense_bp', 'flank_bp', 'heal_bp', 'summon_bp', 'siege_damage_bp', 'spell_power_bp', 'resist_bp'].includes(e.kind))) continue;
      p.h.artifacts = { [a.slot]: a.id } as never;
      expect(JSON.stringify(heroCombatBonuses(p.h)), a.id).not.toBe(nue);
    }
  });
});
