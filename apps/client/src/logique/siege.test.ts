/** Ce que l'écran propose pendant un siège : la porte et les murs à portée, les contacts des grandes bêtes, et la vraie raison d'un refus. */
import { REGLES_DU_JOUR, SIEGE_WALL_COL, applyCombatAction, fortificationAt, fortificationUid, hexDistance, hexKey, partenaireDEchange, unitDef, unitHexes, type CombatState, type CombatUnit, type GameState } from '@auvergne/engine';
import { army, makeBattle } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it } from 'vitest';
import { actionAttaque, approches, meilleureApproche, mursPrenables, refusDAttaque } from './combat.js';

bootstrapEngine();
const PORTE = { col: SIEGE_WALL_COL, row: 5 };

function siege(regles: number, att: Parameters<typeof army>, def: Parameters<typeof army>): { g: GameState; c: CombatState } {
  const { state: g, combat: c } = makeBattle({ attackerArmy: army(...att), defenderArmy: army(...def), regles, siege: true });
  delete c.placement;
  return { g, c };
}
const main = (c: CombatState, u: CombatUnit): void => {
  c.order = [u.uid, ...c.units.filter((x) => x !== u).map((x) => x.uid)];
  c.activeIndex = 0;
};

describe.each([1, REGLES_DU_JOUR])('devant les murs, règles %i', (regles) => {
  it('la porte se propose à qui peut l’atteindre, et le moteur accepte le coup', () => {
    const { g, c } = siege(regles, [['granit_t1', 40]], [['granit_t1', 20]]);
    const [u, d] = c.units as [CombatUnit, CombatUnit];
    main(c, u);
    expect(c.siege).toBeTruthy();
    u.at = { col: PORTE.col - 2, row: 5 };
    const de = mursPrenables(c, u).get(hexKey(PORTE));
    expect(de).toBeDefined();
    expect(hexDistance(de!, PORTE)).toBe(1);
    const avant = fortificationAt(c, PORTE)!.hp!;
    expect(applyCombatAction(g, { kind: 'attack', unit: u.uid, target: fortificationUid(PORTE), from: de! }).ok).toBe(true);
    expect(fortificationAt(c, PORTE)!.hp!).toBeLessThan(avant);
    /* de loin, rien ne s'allume ; et l'assiégé n'abat pas ses propres murs */
    u.at = { col: 0, row: 0 };
    expect(mursPrenables(c, u).has(hexKey(PORTE))).toBe(false);
    d.at = { col: PORTE.col + 1, row: 5 };
    expect(mursPrenables(c, d).size).toBe(0);
  });

  it('on dit pourquoi une troupe de la cour est hors d’atteinte', () => {
    const { c } = siege(regles, [['granit_t1', 40]], [['granit_t1', 20]]);
    const [u, d] = c.units as [CombatUnit, CombatUnit];
    expect(refusDAttaque(c, u, d)).toContain('la porte');
    for (const o of c.obstacles) if (o.kind === 'porte') o.state = 2;
    expect(refusDAttaque(c, u, d)).toContain('Hors d’atteinte');
  });
});

it('l’assiégé apprend ce qui le retient dans sa cour', () => {
  const dit = (regles: number, ennemi: { col: number; row: number }): string => {
    const { c } = siege(regles, [['granit_t1', 40]], [['granit_t1', 20]]);
    const [u, d] = c.units as [CombatUnit, CombatUnit];
    u.at = ennemi;
    d.at = { col: 14, row: 5 };
    return refusDAttaque(c, d, u);
  };
  expect(dit(REGLES_DU_JOUR, { col: 2, row: 5 })).toContain('s’abaissera pour la laisser sortir');
  expect(dit(REGLES_DU_JOUR, { col: PORTE.col - 1, row: 5 })).toContain('un ennemi se tient devant la porte');
  expect(dit(5, { col: 2, row: 5 })).toContain('enfermée');
  /* une troupe sortie dans le pré n'est plus derrière les murs : on ne parle pas d'abattre la porte */
  const { c } = siege(REGLES_DU_JOUR, [['granit_t1', 40]], [['granit_t1', 20]]);
  const [u, d] = c.units as [CombatUnit, CombatUnit];
  [u.at, d.at] = [{ col: 0, row: 0 }, { col: 9, row: 9 }];
  expect(refusDAttaque(c, u, d)).toContain('Hors d’atteinte ce tour-ci');
  expect(refusDAttaque(c, u, d)).not.toContain('mur');
});

describe('une grande bête tient deux cases', () => {
  const plaine = (): { g: GameState; c: CombatState; bete: CombatUnit; autre: CombatUnit } => {
    const { state: g, combat: c } = makeBattle({ attackerArmy: army(['granit_t6', 3]), defenderArmy: army(['granit_t1', 60]), regles: REGLES_DU_JOUR });
    delete c.placement;
    c.obstacles = [];
    const [bete, autre] = c.units as [CombatUnit, CombatUnit];
    main(c, bete);
    return { g, c, bete, autre };
  };

  it('qui touche sa croupe peut être frappé, sans changer le coup proposé quand il y en a un meilleur', () => {
    const { g, c, bete, autre } = plaine();
    expect(unitDef(bete).size).toBe(2);
    bete.at = { col: 6, row: 5 };
    autre.at = { col: 4, row: 5 };
    expect(unitHexes(bete)).toContainEqual({ col: 5, row: 5 });
    const l = approches(c, bete, autre);
    expect(l.some((a) => a.croupe && a.cout === 0)).toBe(true);
    /* une place où la tête fait face existe : c'est elle qu'on propose */
    expect(meilleureApproche(l)?.croupe).toBeUndefined();
    const surPlace = l.find((a) => a.cout === 0)!;
    expect(applyCombatAction(g, actionAttaque(bete, autre, surPlace)).ok).toBe(true);
  });

  it('un échange de places qui la mettrait hors du champ ne se fait pas', () => {
    const { c, bete, autre } = plaine();
    bete.at = { col: 7, row: 5 };
    autre.at = { col: 0, row: 5 };
    expect(partenaireDEchange(c, autre)).toBeNull();
    autre.at = { col: 9, row: 5 };
    expect(partenaireDEchange(c, autre)).toBe(bete);
    /* les places n'ont pas bougé pendant qu'on regardait */
    expect([bete.at, autre.at]).toEqual([{ col: 7, row: 5 }, { col: 9, row: 5 }]);
  });
});
