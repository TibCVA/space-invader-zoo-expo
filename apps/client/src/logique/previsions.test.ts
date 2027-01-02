/** Ce que l'écran annonce avant un coup est ce que le moteur fait : murs, chemins qui blessent, sorts. */
import { REGLES_DU_JOUR, SIEGE_WALL_COL, applyCombatAction, fortificationAt, fortificationUid, unitDef, type CombatState, type CombatUnit } from '@auvergne/engine';
import { army, makeBattle, makeHero } from '@auvergne/engine/combat/testkit';
import { spell } from '@auvergne/content';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it } from 'vitest';
import { aRaconter, apercuMur, blessureEnChemin, enBref, essayer, freins, viseeDuSort } from './combat.js';

bootstrapEngine();
const main = (c: CombatState, u: CombatUnit): void => {
  delete c.placement;
  c.order = [u.uid, ...c.units.filter((x) => x !== u).map((x) => x.uid)];
  c.activeIndex = 0;
};

describe('les murs', () => {
  it('le coup porté à la porte tombe toujours dans la fourchette annoncée', () => {
    for (const [creature, nombre] of [['granit_t1', 40], ['granit_t5', 9], ['granit_t4', 12]] as const)
      for (let seed = 1; seed <= 12; seed++) {
        const { state: g, combat: c } = makeBattle({ seed, attackerArmy: army([creature, nombre]), defenderArmy: army(['granit_t1', 20]), regles: REGLES_DU_JOUR, siege: true });
        const u = c.units[0]!;
        main(c, u);
        const porte = { col: SIEGE_WALL_COL, row: 5 };
        u.at = { col: porte.col - 1, row: 5 };
        const o = fortificationAt(c, porte)!;
        o.hp = o.hpMax = 100000;
        const [min, max] = apercuMur(g, c, u);
        expect(applyCombatAction(g, { kind: 'attack', unit: u.uid, target: fortificationUid(porte) }).ok).toBe(true);
        const perdu = 100000 - fortificationAt(c, porte)!.hp!;
        expect(perdu).toBeGreaterThanOrEqual(min);
        expect(perdu).toBeLessThanOrEqual(max);
      }
  });
});

describe('le chemin', () => {
  it('prévient de la haie vive qui blesse, et seulement si elle est sur le passage', () => {
    const { state: g, combat: c } = makeBattle({ attackerArmy: army(['granit_t1', 40]), defenderArmy: army(['granit_t1', 20]), regles: REGLES_DU_JOUR });
    const u = c.units[0]!;
    main(c, u);
    u.at = { col: 3, row: 5 };
    c.obstacles = [{ kind: 'ronce', at: { col: 4, row: 5 }, state: 0, blocksMove: false, blocksSight: false, brulure: 30 } as never];
    expect(blessureEnChemin(c, u, { col: 3, row: 7 })).toBeNull();
    const dit = blessureEnChemin(c, u, { col: 4, row: 5 })!;
    expect(dit.par).toBe('la haie vive');
    const vie = (): number => (u.count - 1) * unitDef(u).hp + u.topHp;
    const avant = vie();
    expect(applyCombatAction(g, { kind: 'move', unit: u.uid, to: { col: 4, row: 5 } }).ok).toBe(true);
    expect(avant - vie()).toBe(dit.degats);
  });
});

describe('les sorts', () => {
  const scene = () => {
    const h = makeHero('H1', 'P1', { mystique: 5, spells: ['braises_1', 'braises_4'], mana: 40, manaMax: 40 });
    const b = makeBattle({ attackerArmy: army(['granit_t1', 40]), defenderArmy: army(['granit_t1', 40], ['granit_t1', 40]), attackerHero: h, regles: REGLES_DU_JOUR });
    main(b.combat, b.combat.units[0]!);
    b.combat.obstacles = [];
    b.combat.units[0]!.at = { col: 1, row: 4 };
    b.combat.units[1]!.at = { col: 8, row: 4 };
    b.combat.units[2]!.at = { col: 12, row: 4 };
    return b;
  };

  it('essayer un sort ne change rien à la partie, pas même ses dés', () => {
    const { state: g, combat: c } = scene();
    const avant = JSON.stringify(g);
    const e = essayer(g, { kind: 'cast', spell: 'braises_1', target: c.units[1]!.uid } as never);
    expect(e.refus).toBeNull();
    expect(e.touches.map((t) => t.uid)).toEqual([c.units[1]!.uid]);
    expect(e.touches[0]!.degats).toBeGreaterThan(0);
    expect(JSON.stringify(g)).toBe(avant);
  });

  it('un sort en ligne traverse toute la rangée, où que l’on touche, et fait ce qui était dit', () => {
    const { state: g, combat: c } = scene();
    const s = spell('braises_4');
    const vise = viseeDuSort(s, 0, c.units[1]!.at);
    expect(vise.row).toBe(4);
    const action = { kind: 'cast', spell: 'braises_4', target: vise } as never;
    const e = essayer(g, action);
    expect(e.touches.map((t) => t.uid).sort()).toEqual([c.units[1]!.uid, c.units[2]!.uid].sort());
    const avant = c.units.map((u) => u.count);
    expect(applyCombatAction(g, action).ok).toBe(true);
    for (const t of e.touches) {
      const i = c.units.findIndex((u) => u.uid === t.uid);
      expect(avant[i]! - c.units[i]!.count).toBe(t.pertes);
    }
  });
});

describe('les mots', () => {
  it('on ne dit que ce qui pèse vraiment', () => {
    expect(freins([{ label: 'Chance', bp: 500 }, { label: 'Par-dessus le rempart', bp: -5000 }, { label: 'Obstacle sur la ligne', bp: -5000 }] as never)).toEqual(['par-dessus le rempart']);
    expect(freins([{ label: 'Garde', bp: -500 }] as never)).toEqual([]);
  });
  it('le récit tait les marches et raccourcit les coups', () => {
    const l = (kind: string, text: string, detail = {}) => ({ round: 1, kind, text, detail }) as never;
    expect(aRaconter(l('info', 'Les Gabelous avancent.'))).toBe(false);
    expect(aRaconter(l('info', 'L’ennemi fuit.', { fuite: 1 }))).toBe(true);
    expect(enBref(l('degats', '24 Gabelous frappent 22 Chouettes : 56 points, 5 pertes.'))).toBe('24 Gabelous frappent 22 Chouettes : 5 pertes.');
    expect(enBref(l('degats', '24 Gabelous frappent 22 Chouettes : 3 points, 0 perte.'))).toBe('24 Gabelous frappent 22 Chouettes, sans perte.');
  });
});
