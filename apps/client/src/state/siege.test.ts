import { beforeAll, describe, expect, it } from 'vitest';
import { activeUnit, applyCombatAction, hexDistance, livingUnits, reachableHexes, type CombatAction, type CombatState, type GameState, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { actionAttaque, actionDuMoteur, approches, moteurJoue, ordreDuRoundSuivant, peutTirer } from '../logique/combat.js';
import { leconDuMoment, MOTS } from '../logique/lecon.js';
import { monterLeSiege, siegeDOuverture } from './siege.js';

let world: WorldMap;
beforeAll(async () => {
  bootstrapEngine();
  world = (await siegeDOuverture()).world;
});

/** Quelqu'un qui n'a jamais joué : il tape sur le plus proche, il avance sinon, et n'ouvre jamais le grimoire. */
function novice(c: CombatState): CombatAction {
  const u = activeUnit(c)!;
  const ennemis = livingUnits(c, 1).sort((a, b) => hexDistance(u.at, a.at) - hexDistance(u.at, b.at));
  for (const e of ennemis) {
    const l = approches(c, u, e);
    if (peutTirer(c, u, e) || l.length) return actionAttaque(u, e, l[0] ?? null);
  }
  const pas = reachableHexes(c, u).sort((a, b) => hexDistance(a, ennemis[0]!.at) - hexDistance(b, ennemis[0]!.at))[0];
  return pas && hexDistance(pas, ennemis[0]!.at) < hexDistance(u.at, ennemis[0]!.at) ? { kind: 'move', unit: u.uid, to: pas } : { kind: 'defend', unit: u.uid };
}
function jouer(g: GameState, suivre: (l: ReturnType<typeof leconDuMoment>) => unknown = () => undefined): CombatState {
  const c = g.combat!;
  if (c.placement) applyCombatAction(g, { kind: 'start' });
  for (let i = 0; i < 600 && !c.finished; i++) {
    const u = activeUnit(c)!;
    const a = u.side === 0 ? novice(c) : actionDuMoteur(g);
    if (!a || !applyCombatAction(g, a).ok) applyCombatAction(g, { kind: 'defend', unit: u.uid });
    suivre(leconDuMoment(c));
  }
  return c;
}

describe('le siège d’ouverture', () => {
  it('s’ouvre sur le rangement des troupes, une catapulte qu’on peut pointer et un sort à lancer', () => {
    const g = monterLeSiege(world, 1);
    const c = g.combat!;
    expect(c.siege).toBe(true);
    expect(c.attacker.player).toBe('P1');
    expect(c.placement?.[0]).toBeGreaterThan(2);
    expect(c.catapulte?.vise).toBe(true);
    expect(g.heroes[c.attacker.hero!]!.spells.length).toBeGreaterThan(0);
    /* mêmes murs et mêmes troupes à chaque fois : seuls les dés changent */
    expect(monterLeSiege(world, 2).combat!.units.map((u) => [u.creature, u.count])).toEqual(c.units.map((u) => [u.creature, u.count]));
  });

  it('attend que le joueur ait rangé, puis annonce l’ordre que suivra le moteur', () => {
    const g = monterLeSiege(world, 3);
    const c = g.combat!;
    expect(moteurJoue(c, 0)).toBe(false);
    expect(moteurJoue(c, null), 'une bataille qu’on regarde n’attend personne').toBe(true);
    applyCombatAction(g, { kind: 'start' });
    let prevu: string[] = [];
    while (c.round === 1 && !c.finished) {
      prevu = ordreDuRoundSuivant(c).map((u) => u.uid);
      applyCombatAction(g, { kind: 'defend', unit: activeUnit(c)!.uid });
    }
    expect(c.order).toEqual(prevu);
  });

  it('dit une leçon à la fois, dans l’ordre où elle sert', () => {
    const g = monterLeSiege(world, 1000);
    const c = g.combat!;
    const lecons = [leconDuMoment(c)];
    applyCombatAction(g, { kind: 'start' });
    lecons.push(leconDuMoment(c));
    const tireurs = c.units.find((u) => u.creature === 'ermitage_t4')!;
    expect(applyCombatAction(g, { kind: 'cast', spell: 'braises_4', target: tireurs.at }).ok).toBe(true);
    lecons.push(leconDuMoment(c));
    jouer(g, (x) => x && x !== lecons.at(-1) && lecons.push(x));
    expect(lecons).toEqual(['ranger', 'sort', 'catapulte', 'breche', 'charge']);
    /* au téléphone, elle tient en trois lignes au-dessus des boutons */
    for (const m of Object.values(MOTS)) expect(m.length, m).toBeLessThan(150);
  });

  it('se gagne sans rien savoir, et pas d’une pichenette', () => {
    const parties = Array.from({ length: 6 }, (_, i) => jouer(monterLeSiege(world, 1000 + i)));
    expect(parties.filter((c) => c.winner === 0).length).toBeGreaterThanOrEqual(5);
    for (const c of parties) expect(c.round).toBeGreaterThan(4);
    expect(parties.every((c) => c.log.some((l) => l.detail?.['breche'] === 1))).toBe(true);
  });
});
