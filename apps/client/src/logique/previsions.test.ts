/** Ce que l'écran annonce avant un coup est ce que le moteur fait : murs, chemins qui blessent, sorts. */
import { REGLES_DU_JOUR, SIEGE_WALL_COL, applyCombatAction, fortificationAt, fortificationUid, hazardAt, hexDistance, hexKey, unitDef, type CombatState, type CombatUnit } from '@auvergne/engine';
import { army, makeBattle, makeHero } from '@auvergne/engine/combat/testkit';
import { CREATURES, spell } from '@auvergne/content';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it } from 'vitest';
import { aRaconter, actionAttaque, apercu, apercuMur, approches, blessureEnChemin, enBref, essayer, freins, mursPrenables, peutTirer, viseeDuSort } from './combat.js';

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

describe('à travers le fossé', () => {
  it('le coup au mur compte ceux qui y tombent, et l’on frappe au sec quand c’est possible', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { state: g, combat: c } = makeBattle({ seed, attackerArmy: army(['granit_t1', 100]), defenderArmy: army(['granit_t1', 20]), regles: REGLES_DU_JOUR, siege: true });
      const u = c.units[0]!;
      main(c, u);
      u.at = { col: 7, row: 2 };
      const nord = { col: SIEGE_WALL_COL, row: 2 };
      const o = fortificationAt(c, nord)!;
      o.hp = o.hpMax = 100000;
      const de = mursPrenables(c, u).get(hexKey(nord))!;
      expect(hazardAt(c, de)).not.toBeNull();
      const [min, max] = apercuMur(g, c, u, de);
      expect(min).toBeLessThan(apercuMur(g, c, u)[0]);
      expect(applyCombatAction(g, { kind: 'attack', unit: u.uid, target: fortificationUid(nord), from: de }).ok).toBe(true);
      const perdu = 100000 - fortificationAt(c, nord)!.hp!;
      expect(perdu).toBeGreaterThanOrEqual(min);
      expect(perdu).toBeLessThanOrEqual(max);
      /* le mur voisin de la porte se frappe depuis la levée de terre, au sec */
      u.at = { col: 5, row: 5 };
      const voisin = mursPrenables(c, u).get(hexKey({ col: SIEGE_WALL_COL, row: 4 }));
      if (voisin && hexDistance({ col: SIEGE_WALL_COL - 1, row: 5 }, { col: SIEGE_WALL_COL, row: 4 }) === 1) expect(hazardAt(c, voisin)).toBeNull();
    }
  });
});

describe('l’assaut', () => {
  /* toutes les créatures, en mêlée comme de loin, avec des braises sur le chemin et des amis de Granit alentour */
  it('dégâts, pertes et ripostes tombent toujours dans ce qui était annoncé', () => {
    const ids = Object.keys(CREATURES);
    const faux: string[] = [];
    let n = 0;
    for (const regles of [3, 4, REGLES_DU_JOUR])
      for (let i = 0; i < ids.length * 6; i++) {
        const [a, b] = [ids[i % ids.length]!, ids[(i * 7 + 3 * Math.floor(i / ids.length) + 1) % ids.length]!];
        const { state: g, combat: c } = makeBattle({ seed: i + 1, attackerArmy: army([a, 30], ['granit_t2', 20]), defenderArmy: army([b, 25]), regles });
        const [u, ami, q] = [c.units[0]!, c.units[1]!, c.units.find((x) => x.side === 1)!];
        main(c, u);
        c.obstacles = i % 3 ? [] : ([2, 3, 4, 5, 6, 7, 8].map((row) => ({ kind: 'braise', at: { col: 5, row }, state: 0, blocksMove: false, blocksSight: false, brulure: 20 })) as never);
        u.at = { col: 4, row: 5 };
        ami.at = { col: 4, row: i % 2 ? 4 : 9 };
        q.at = { col: 7, row: 5 };
        for (const x of c.units) [x.fortune, x.morale] = [0, 0];
        const loin = i % 4 === 1 && peutTirer(c, u, q);
        const l = loin ? [null] : approches(c, u, q);
        if (!l.length) continue;
        const au = l[i % l.length]!;
        const dit = apercu(c, u, q, au);
        const debut = c.log.length;
        if (!applyCombatAction(g, actionAttaque(u, q, au)).ok) continue;
        n++;
        const coups = c.log.slice(debut).filter((e) => e.kind === 'attaque');
        const somme = (de: string, a_: string, k: string): number => coups.filter((e) => e.detail?.['attaquant'] === de && e.detail['cible'] === a_).reduce((s, e) => s + Number(e.detail![k]), 0);
        const hors = (v: number, [x, y]: readonly [number, number]): boolean => v < x || v > y;
        const rendu = coups.some((e) => e.detail?.['attaquant'] === q.uid);
        const vus = [somme(u.uid, q.uid, 'degats'), somme(u.uid, q.uid, 'pertes'), somme(q.uid, u.uid, 'degats'), somme(q.uid, u.uid, 'pertes')] as const;
        if (hors(vus[0], [dit.min, dit.max]) || hors(vus[1], [dit.pertesMin, dit.pertesMax]) || (rendu && (!dit.riposte || hors(vus[2], dit.riposte) || hors(vus[3], dit.ripostePertes!)))) faux.push(`${regles} ${a} → ${b}${loin ? ' de loin' : ''} : ${vus.join(' ')} annoncé ${dit.min}-${dit.max} ${dit.pertesMin}-${dit.pertesMax} ${dit.riposte?.join('-')} ${dit.ripostePertes?.join('-')}`);
      }
    expect(n).toBeGreaterThan(300);
    expect(faux).toEqual([]);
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

describe('en fin de round', () => {
  it('l’essai d’un pouvoir ne lui prête pas les soins du round qui s’ouvre', () => {
    const { state: g, combat: c } = makeBattle({ attackerArmy: army(['ermitage_t6_up', 3], ['ermitage_t5', 5], ['ermitage_t1', 20]), defenderArmy: army(['granit_t2', 40]), regles: REGLES_DU_JOUR });
    const [colosse, cerf, loups, eux] = [c.units[0]!, c.units[1]!, c.units[2]!, c.units[3]!];
    c.obstacles = [];
    [colosse.at, cerf.at, loups.at, eux.at] = [{ col: 2, row: 2 }, { col: 3, row: 7 }, { col: 4, row: 7 }, { col: 8, row: 2 }];
    loups.topHp = 1;
    delete c.placement;
    c.order = [colosse.uid];
    c.activeIndex = 0;
    const e = essayer(g, { kind: 'ability', unit: colosse.uid, target: eux.uid } as never);
    expect(e.refus).toBeNull();
    expect(e.touches.map((t) => t.uid)).toEqual([eux.uid]);
    /* et ce round-là s'ouvre bien sur un soin : c'est lui qu'on n'a pas compté */
    const debut = c.log.length;
    expect(applyCombatAction(g, { kind: 'ability', unit: colosse.uid, target: eux.uid } as never).ok).toBe(true);
    expect(c.log.slice(debut).some((x) => x.detail?.['soin'] !== undefined && x.round > 1)).toBe(true);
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
