import { beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, armyPower, cloneState, createGame, hashState, weekOf, type Command, type GameSetup, type GameState, type WorldMap } from '@auvergne/engine';
import { buildWorld } from '@auvergne/map';
import { bootstrapEngine } from '@auvergne/game';
import { finirLeTour } from './tour.js';

const setup = (plus: Partial<GameSetup> = {}): GameSetup => ({
  seed: 77, mapVersion: '4.0.0-forez', contentVersion: '1.0.0', duration: 'standard', victory: 'derniere_banniere',
  players: [
    { id: 'P1', name: 'Paul', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'clotilde' },
    { id: 'P2', name: 'Ordi', faction: 'ermitage', kind: 'ia', aiProfile: 'equilibre', start: 'noiretable', hero: 'anastasia' },
  ],
  ...plus,
});
let monde: WorldMap;
beforeAll(() => {
  bootstrapEngine();
  monde = buildWorld(77);
});

const jouer = (g: GameState, c: Command): GameState => {
  const r = applyCommand(g, c, monde);
  expect(r.ok, r.error).toBe(true);
  return r.state;
};
/** Tout le monde rend la main jusqu'à ce que Paul se réveille ce jour-là. */
const jusquau = (g: GameState, jour: number): GameState => {
  let s = g;
  while (s.turn < jour || s.activePlayer !== 'P1') s = finirLeTour(s, monde).state;
  return s;
};
const depart = (plus?: Partial<GameSetup>): GameState => createGame(setup(plus), monde);
const cite = (g: GameState) => g.towns[g.assauts![0]!.cite]!;

describe('les assauts de la semaine', () => {
  it('s’annoncent le deuxième lundi, pas avant, et grossissent avec les forces du joueur', () => {
    expect(jusquau(depart(), 7).assauts).toBeUndefined();
    const g = jusquau(depart(), 8);
    expect(g.assauts).toMatchObject([{ joueur: 'P1', jour: 10, solde: 'P2' }]);
    expect(g.journal.some((l) => l.player === 'P1' && l.text.includes('routiers'))).toBe(true);
    const riche = depart();
    for (const s of riche.heroes[riche.players.P1!.heroes[0]!]!.army) if (s) s.count *= 40;
    expect(armyPower(jusquau(riche, 8).assauts![0]!.armee)).toBeGreaterThan(armyPower(g.assauts![0]!.armee) * 3);
  });

  it('frappent quand le joueur rend la main : c’est lui qui défend, et sa journée continue après', () => {
    const g = jusquau(depart(), 10);
    const la = cite(g);
    la.garrison[0] = { creature: 'granit_t2', count: 300 };
    const siege = jouer(g, { type: 'EndTurn' });
    expect([siege.phase, siege.activePlayer, siege.turn]).toEqual(['combat', 'P1', 10]);
    expect(siege.combat).toMatchObject({ assaut: true, attacker: { player: 'P2', hero: null }, defender: { player: 'P1', town: la.uid } });
    expect(hashState(cloneState(siege) as unknown as Record<string, unknown>)).toBe(hashState(siege as unknown as Record<string, unknown>));
    const apres = jouer(siege, { type: 'AutoResolveCombat' });
    expect([apres.phase, apres.activePlayer, apres.turn, apres.assauts]).toEqual(['aventure', 'P1', 10, undefined]);
    expect(apres.towns[la.uid]!.owner).toBe('P1');
    expect(apres.players.P1!.resources.ecus).toBeGreaterThanOrEqual(g.players.P1!.resources.ecus + 400 * weekOf(10));
    expect(jouer(apres, { type: 'EndTurn' }).activePlayer).toBe('P2');
  });

  it('pillent une cité mal gardée, sans la prendre', () => {
    const g = jusquau(depart(), 10);
    const la = cite(g);
    la.garrison.fill(null);
    la.garrison[0] = { creature: 'granit_t1', count: 1 };
    g.players.P1!.resources.ecus = 4000;
    const apres = jouer(jouer(g, { type: 'EndTurn' }), { type: 'AutoResolveCombat' });
    expect(apres.towns[la.uid]).toMatchObject({ owner: 'P1', garrison: Array(7).fill(null) });
    expect(apres.players.P1!.towns).toContain(la.uid);
    expect(apres.players.P1!.resources.ecus).toBe(3000);
    /* personne sur les murs : pas de bataille, et la main passe */
    const vide = cloneState(g);
    vide.towns[la.uid]!.garrison.fill(null);
    const nuit = applyCommand(vide, { type: 'EndTurn' }, monde);
    expect([nuit.state.phase, nuit.state.activePlayer]).toEqual(['aventure', 'P2']);
    expect(nuit.events).toContainEqual(expect.objectContaining({ type: 'ResourcesChanged', player: 'P1', delta: expect.objectContaining({ ecus: -1000 }) as unknown }));
  });

  it('le héros dans la place mène la défense', () => {
    const g = jusquau(depart(), 10);
    const la = cite(g);
    const u = g.players.P1!.heroes[0]!;
    const dedans = g.heroes[u]!.inTown === la.uid ? g : jouer(g, { type: 'MoveHero', hero: u, to: la.at });
    expect(jouer(dedans, { type: 'EndTurn' }).combat?.defender.hero).toBe(u);
  });

  it('n’existent ni dans une partie d’avant, ni entre joueurs seulement', () => {
    expect(jusquau(depart({ regles: 2 }), 11).assauts).toBeUndefined();
    const entreNous = setup();
    for (const p of entreNous.players) p.kind = 'humain';
    expect(jusquau(createGame(entreNous, monde), 8).assauts).toBeUndefined();
  });
});
