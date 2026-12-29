/** Les nouveautés des règles 2 : placement, sort gratuit, catapulte, fuite, et un ordinateur qui réfléchit. */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  HEX_COLS,
  SIEGE_GATE_ROW,
  SIEGE_WALL_COL,
  activeUnit,
  applyCombatAction,
  autoResolve,
  casesPermises,
  chooseCombatAction,
  cibleDeCatapulte,
  cloneState,
  creatureDef,
  phraseDeParole,
  prixDuChantier,
  parleyChance,
  fortificationAt,
  resolveCombatOutcome,
  spellDef,
  unitHexes,
  zoneDePlacement,
  type CombatAction,
  type CombatState,
  type GameState,
  type HeroInstance,
} from '@auvergne/engine';
import { army, makeBattle, makeHero, type BattleOptions } from '@auvergne/engine/combat/testkit';
import { ARTIFACTS, BUILDINGS, CREATURES, SPELLS } from '@auvergne/content';
import { bootstrapEngine } from './index.js';

bootstrapEngine();

const regles = 2;
const attackerArmy = army(['granit_t1', 40], ['granit_t2', 20], ['granit_t5', 4]);
const defenderArmy = army(['ermitage_t1', 40], ['ermitage_t2', 20], ['ermitage_t4', 6]);
const place = { walls: 3, towers: 2, faction: 'granit' as const };

const capitaine = (uid: string, camp: 'P1' | 'P2', over: Partial<HeroInstance> = {}): HeroInstance =>
  makeHero(uid, camp, { mystique: 5, savoir: 5, mana: 50, manaMax: 50, spells: ['braises_1', 'racines_1'], ...over });

const bataille = (over: Partial<BattleOptions> = {}): { state: GameState; combat: CombatState } =>
  makeBattle({ regles, attackerArmy, defenderArmy, attackerHero: capitaine('H1', 'P1'), defenderHero: capitaine('H2', 'P2'), ...over });

const faire = (state: GameState, action: CombatAction): ReturnType<typeof applyCombatAction> => applyCombatAction(state, action);

/** Fait défendre tout le monde jusqu'au round demandé. */
function attendreLeRound(state: GameState, combat: CombatState, round: number): void {
  while (combat.round < round && !combat.finished) faire(state, { kind: 'defend', unit: activeUnit(combat)!.uid });
}

describe('le placement', () => {
  it('ouvre deux colonnes à tous, davantage avec la Tactique', () => {
    const largeur = (rank: 0 | 1 | 2 | 3): number => {
      const { combat } = bataille({ attackerHero: capitaine('H1', 'P1', { skills: rank ? [{ skill: 'tactique', rank }] : [] }) });
      return Math.max(...zoneDePlacement(combat, 0).map((h) => h.col)) + 1;
    };
    expect([0, 1, 2, 3].map((r) => largeur(r as 0 | 1 | 2 | 3))).toEqual([2, 3, 5, 7]);
  });

  it('range toute l’armée dans sa zone, sans chevauchement, dès l’ouverture', () => {
    /* des tours dans la cour, des bêtes à deux cases : c'est la croupe qui tombait sur le voisin */
    const tous = (seed: number): ReturnType<typeof army> => army(...([1, 2, 3, 4, 5, 6, 7].slice(seed % 3).map((r) => [`${(seed * r) % 5 < 2 ? 'granit' : 'ermitage'}_t${1 + ((seed + r * r) % 7)}`, 9]) as [string, number][]));
    for (let seed = 1; seed <= 200; seed++) {
      const { combat } = bataille({ seed, siege: seed % 2 === 0, place: { ...place, towers: seed % 5 }, attackerArmy: tous(seed), defenderArmy: tous(seed + 3) });
      const cases = combat.units.flatMap((u) => unitHexes(u)).map((h) => `${h.col},${h.row}`);
      expect(new Set(cases).size).toBe(cases.length);
      const ouvertes = new Set(([0, 1] as const).flatMap((s) => zoneDePlacement(combat, s)).map((h) => `${h.col},${h.row}`));
      expect(cases.filter((c) => !ouvertes.has(c))).toEqual([]);
    }
  });

  it('déplace une troupe sur les cases permises, échange avec une alliée, refuse le reste', () => {
    const { state, combat } = bataille();
    const u = combat.units.find((x) => x.side === 0)!;
    for (const to of casesPermises(combat, u)) {
      const essai = cloneState(state);
      expect(faire(essai, { kind: 'place', unit: u.uid, to }).ok).toBe(true);
      const cases = essai.combat!.units.flatMap((x) => unitHexes(x)).map((h) => `${h.col},${h.row}`);
      expect(new Set(cases).size).toBe(cases.length);
    }
    expect(faire(state, { kind: 'place', unit: u.uid, to: { col: 8, row: 5 } }).ok).toBe(false);
    expect(faire(state, { kind: 'start' }).ok).toBe(true);
    expect(casesPermises(combat, u)).toEqual([]);
    expect(faire(state, { kind: 'place', unit: u.uid, to: u.at }).ok).toBe(false);
  });

  it('se passe tout seul : la première action lance la bataille', () => {
    const { state, combat } = bataille();
    expect(combat.placement).toBeDefined();
    expect(faire(state, { kind: 'defend', unit: activeUnit(combat)!.uid }).ok).toBe(true);
    expect(combat.placement).toBeUndefined();
  });

  it('garde l’assiégé derrière ses murs', () => {
    const { combat } = bataille({ siege: true, place });
    const zone = zoneDePlacement(combat, 1);
    expect(Math.min(...zone.map((h) => h.col))).toBeGreaterThan(SIEGE_WALL_COL);
    expect(Math.max(...zone.map((h) => h.col))).toBe(HEX_COLS - 1);
  });
});

describe('le sort gratuit', () => {
  it('laisse la troupe active jouer, une fois par camp et par round', () => {
    const { state, combat } = bataille();
    faire(state, { kind: 'start' });
    const u = activeUnit(combat)!;
    const cible = combat.units.find((x) => x.side !== u.side)!.uid;
    expect(faire(state, { kind: 'cast', spell: 'braises_1', target: cible }).ok).toBe(true);
    expect(activeUnit(combat)!.uid).toBe(u.uid);
    expect(faire(state, { kind: 'cast', spell: 'braises_1', target: cible }).ok).toBe(false);
    expect(faire(state, { kind: 'defend', unit: u.uid }).ok).toBe(true);
  });

  it('l’ordinateur garde son mana devant trois poules, et le dépense dans une vraie bataille', () => {
    const depense = (def: ReturnType<typeof army>): number => {
      const { state } = bataille({ defenderArmy: def, defenderHero: undefined });
      state.players.P1.kind = 'ia';
      autoResolve(state);
      return 50 - state.heroes.H1.mana;
    };
    expect(depense(army(['ermitage_t1', 5]))).toBe(0);
    expect(depense(defenderArmy)).toBeGreaterThan(0);
  });
});

describe('une grande bête invoquée', () => {
  it('trouve ses deux cases sans marcher sur personne', () => {
    const { state, combat } = bataille({ attackerHero: capitaine('H1', 'P1', { spells: ['racines_8'], mana: 200, manaMax: 200, mystique: 9 }), attackerArmy: army(['granit_t1', 40], ['granit_t2', 20], ['granit_t3', 9], ['granit_t4', 9], ['granit_t5', 4]) });
    faire(state, { kind: 'start' });
    while (activeUnit(combat)!.side !== 0) faire(state, { kind: 'defend', unit: activeUnit(combat)!.uid });
    for (const [i, u] of combat.units.filter((x) => x.side === 0).entries()) u.at = { col: 1 + (i % 2), row: 3 + i };
    expect(faire(state, { kind: 'cast', spell: 'racines_8' }).ok).toBe(true);
    const cases = combat.units.flatMap((x) => unitHexes(x)).map((h) => `${h.col},${h.row}`);
    expect(new Set(cases).size).toBe(cases.length);
  });
});

describe('la catapulte', () => {
  it('tire seule à chaque round, sans prendre un tour, et dit tout au journal', () => {
    const { state, combat } = bataille({ siege: true, place });
    faire(state, { kind: 'start' });
    attendreLeRound(state, combat, 4);
    const tirs = combat.log.filter((l) => l.detail?.catapulte === 1);
    expect(tirs).toHaveLength(4);
    for (const t of tirs) {
      expect(t.detail).toMatchObject({ cible: expect.stringMatching(/^F\d+_\d+$/) as string, degats: expect.any(Number) as number, breche: expect.any(Number) as number, rate: expect.any(Number) as number });
      expect(t.detail!.rate === 1).toBe(t.detail!.degats === 0);
    }
  });

  it('ne se vise qu’avec la Balistique', () => {
    const cible = `F${SIEGE_WALL_COL}_2`;
    const sans = bataille({ siege: true, place });
    expect(cibleDeCatapulte(sans.combat)).toEqual({ col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW });
    expect(faire(sans.state, { kind: 'aim', target: cible }).ok).toBe(false);

    const { state, combat } = bataille({ siege: true, place, attackerHero: capitaine('H1', 'P1', { skills: [{ skill: 'balistique', rank: 3 }] }) });
    expect(faire(state, { kind: 'aim', target: cible }).ok).toBe(true);
    const avant = fortificationAt(combat, { col: SIEGE_WALL_COL, row: 2 })!.hp!;
    faire(state, { kind: 'start' });
    attendreLeRound(state, combat, 3);
    expect(fortificationAt(combat, { col: SIEGE_WALL_COL, row: 2 })!.hp!).toBeLessThan(avant);
  });

  it('n’existe pas en rase campagne', () => {
    const { state, combat } = bataille();
    faire(state, { kind: 'start' });
    expect(combat.catapulte).toBeUndefined();
    expect(combat.log.some((l) => l.detail?.catapulte === 1)).toBe(false);
  });
});

describe('la fuite', () => {
  const tour = (state: GameState, combat: CombatState, side: 0 | 1): void => {
    while (activeUnit(combat)!.side !== side) faire(state, { kind: 'defend', unit: activeUnit(combat)!.uid });
  };

  it('garde les trésors et le niveau, perd l’armée', () => {
    const [porte, sac] = Object.values(ARTIFACTS).filter((a) => a.rarity !== 'relique' && a.slot === 'tete');
    const { state, combat } = bataille({ attackerHero: capitaine('H1', 'P1', { level: 7, artifacts: { tete: porte!.id }, backpack: [sac!.id] }) });
    faire(state, { kind: 'start' });
    tour(state, combat, 0);
    expect(faire(state, { kind: 'flee' }).ok).toBe(true);
    expect(combat).toMatchObject({ finished: true, winner: 1, fuite: true });
    resolveCombatOutcome(state);
    expect(state.heroes.H1).toMatchObject({ level: 7, artifacts: { tete: porte!.id }, backpack: [sac!.id] });
    expect(state.heroes.H1!.army.every((s) => s === null)).toBe(true);
    expect(state.heroes.H1!.downUntilTurn).toBeGreaterThan(state.turn);
  });

  it('est refusée à l’assiégé, permise à l’assaillant', () => {
    const { state, combat } = bataille({ siege: true, place });
    faire(state, { kind: 'start' });
    tour(state, combat, 1);
    expect(faire(state, { kind: 'flee' }).ok).toBe(false);
    tour(state, combat, 0);
    expect(faire(state, { kind: 'flee' }).ok).toBe(true);
  });
});

describe('les fiches', () => {
  it('changent avec les règles de la partie, jamais celles d’avant', () => {
    for (const id of Object.keys(CREATURES)) expect(creatureDef(id)).toBe(CREATURES[id]);
    for (const id of Object.keys(SPELLS)) expect(spellDef(id)).toBe(SPELLS[id]);
    expect(creatureDef('ermitage_t4', { regles }).hp).toBeLessThan(CREATURES.ermitage_t4!.hp);
    expect(creatureDef('ermitage_t6_up', { regles }).abilities.map((a) => a.kind).sort()).toEqual(CREATURES.ermitage_t6_up!.abilities.map((a) => a.kind).sort());
  });
});

describe('la copie de l’état', () => {
  let state: GameState;
  beforeAll(() => {
    ({ state } = bataille({ siege: true, place, attackerHero: capitaine('H1', 'P1', { skills: [{ skill: 'balistique', rank: 1 }] }) }));
    faire(state, { kind: 'aim', target: `F${SIEGE_WALL_COL}_2` });
  });

  it('emporte placement, catapulte et règles', () => {
    const copie = cloneState(state);
    expect(copie.combat).toEqual(state.combat);
    expect(copie.combat!.catapulte).not.toBe(state.combat!.catapulte);
    expect(JSON.parse(JSON.stringify(copie.combat))).toEqual(JSON.parse(JSON.stringify(state.combat)));
  });
});

describe('l’ordinateur des règles 2', () => {
  it('sort de sa cour plutôt que de s’y laisser cribler sans répondre', () => {
    const { state, combat } = bataille({ siege: true, place: { ...place, walls: 1, towers: 0 }, attackerArmy: army(['granit_t3', 40], ['granit_t3', 40]), defenderArmy: army(['ermitage_t3', 40], ['ermitage_t5', 12]), attackerHero: undefined, defenderHero: undefined });
    faire(state, { kind: 'start' });
    while (combat.round < 9 && !combat.finished) {
      const u = activeUnit(combat)!;
      const cible = combat.units.find((x) => x.alive && x.side === 1)!.uid;
      if (u.side === 1 || !faire(state, { kind: 'shoot', unit: u.uid, target: cible }).ok) faire(state, u.side === 1 ? chooseCombatAction(state, combat) : { kind: 'defend', unit: u.uid });
    }
    expect(combat.log.some((l) => l.kind === 'attaque' && combat.units.some((u) => u.side === 1 && u.uid === l.detail?.attaquant))).toBe(true);
  });

  it('en « Promenade », le rival charge dans le tas comme avant ; ailleurs, il attend son heure', () => {
    const charge = (aiProfile: 'prudent' | 'equilibre'): boolean => {
      const { state, combat } = bataille({ attackerArmy: army(['granit_t1', 60], ['granit_t2', 40], ['granit_t5', 8]), defenderArmy: army(['ermitage_t6', 4]), attackerHero: undefined, defenderHero: undefined });
      Object.assign(state.players.P2, { kind: 'ia', aiProfile });
      while (combat.round < 3) faire(state, activeUnit(combat)!.side === 1 ? chooseCombatAction(state, combat) : { kind: 'defend', unit: activeUnit(combat)!.uid });
      return combat.log.some((l) => l.kind === 'attaque');
    };
    expect(charge('prudent')).toBe(true);
    expect(charge('equilibre')).toBe(false);
  });

  it('ne propose jamais un ordre refusé et finit ses batailles', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { state, combat } = bataille({ seed, ...(seed % 2 ? { siege: true, place } : {}) });
      state.players.P1.kind = state.players.P2.kind = 'ia';
      for (let i = 0; i < 2000 && !combat.finished; i++) {
        const r = faire(state, chooseCombatAction(state, combat));
        expect(r.ok, r.error).toBe(true);
      }
      expect(combat.finished).toBe(true);
    }
  });
});

describe('la parole des règles 2', () => {
  const garde = [{ creature: 'granit_t1', count: 10 }];
  const chance = (numero: number, skill: string): number => {
    const { state } = bataille({ regles: numero });
    return parleyChance(state, capitaine('H1', 'P1', { army: army(['granit_t1', 200]), skills: [{ skill, rank: 1 }] }), garde).totalBp;
  };

  it('s’ouvre aux veneurs et aux pèlerins, à l’égal des diplomates', () => {
    expect(chance(2, 'sylviculture')).toBe(chance(2, 'diplomatie'));
    expect(chance(2, 'pelerinage')).toBe(chance(2, 'diplomatie'));
    expect(chance(2, 'diplomatie')).toBeGreaterThan(0);
    expect(chance(2, 'forges')).toBe(0);
  });

  it('reste aux seuls diplomates dans les parties d’avant', () => {
    expect(chance(1, 'sylviculture')).toBe(0);
    expect(chance(1, 'diplomatie')).toBe(chance(2, 'diplomatie'));
    const { state } = bataille({ regles: 1 });
    expect(phraseDeParole(state, 'sylviculture', 1)).toBeNull();
    expect(phraseDeParole(state, 'diplomatie', 1)).not.toBeNull();
  });
});

describe('les chantiers des règles 2', () => {
  const total = (clan: string, numero: number, quoi: 'bois' | 'essence' | 'fer' | 'granit' | 'filDor'): number =>
    [1, 2, 3, 4, 5, 6, 7].reduce((n, k) => n + (prixDuChantier(`${clan}_demeure_${k}`, { regles: numero })[quoi] ?? 0), 0);

  it('l’Ermitage bâtit ses demeures avec autant de ressources que le Granit, sans changer un écu', () => {
    const tout = (clan: string, numero: number): number => (['bois', 'essence', 'fer', 'granit', 'filDor'] as const).reduce((n, q) => n + total(clan, numero, q), 0);
    expect(tout('ermitage', 2)).toBeLessThanOrEqual(tout('granit', 2));
    expect(total('ermitage', 2, 'essence')).toBeLessThan(total('ermitage', 1, 'essence') * 0.7);
    for (let k = 1; k <= 7; k++) for (const sorte of ['demeure', 'amelioration']) expect(prixDuChantier(`ermitage_${sorte}_${k}`, { regles: 2 }).ecus).toBe(BUILDINGS[`ermitage_${sorte}_${k}`]!.cost.ecus);
  });

  it('les parties d’avant gardent leurs prix, et un nom inconnu ne casse rien', () => {
    for (const b of Object.values(BUILDINGS)) expect(prixDuChantier(b.id, { regles: 1 })).toEqual(b.cost);
    for (const id of ['ermitage_demeure_7', 'ermitage_amelioration_7', 'ermitage_capitole']) expect(BUILDINGS[id]).toBeDefined();
    expect(prixDuChantier('rien', { regles: 2 })).toEqual({});
  });
});
