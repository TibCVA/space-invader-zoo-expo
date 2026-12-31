/** La partie d'une soirée : une fin annoncée, un compte qui ne paie que la conquête, et rien de changé ailleurs. */
import { describe, expect, it } from 'vitest';
import { cloneState, createGame, estGrandeCarte, gameConfig, soireeDe, treveJusquau } from '../core/index.js';
import { testSetup, testWorld } from '../core/test-helpers.js';
import type { GameSetup, GameState, PlayerId } from '../types.js';
import { classementDesConquerants, compterLaBataille, conquete, joursAvantLaFin, lieuxTenus } from './conquete.js';
import { checkVictory, joursDeSursis, objectiveSentence, standings } from './victory.js';

const partie = (victory: GameSetup['victory'], joueurs = 3): GameState => createGame({ ...testSetup(7, joueurs), victory }, testWorld(7));

/** Donne à un clan les `n` premières mines qui ne sont à personne. */
function miner(s: GameState, p: PlayerId, n: number): void {
  const libres = Object.values(s.objects).filter((o) => o.kind === 'mine' && o.owner === null);
  for (const o of libres.slice(0, n)) o.owner = p;
}

describe('le meilleur conquérant', () => {
  it('compte les cités, les lieux et les rivaux battus ; jamais le trésor ni l’armée', () => {
    const s = partie('conquerant');
    const bareme = soireeDe(s)!.points;
    expect(conquete(s, 'P1').total).toBe(bareme.capitale);
    s.players.P1!.resources.ecus = 500000;
    s.heroes[s.players.P1!.heroes[0]!]!.army[0] = { creature: 'granit_t7', count: 900 };
    expect(conquete(s, 'P1').total).toBe(bareme.capitale);
    miner(s, 'P1', 4);
    compterLaBataille(s, 'P1');
    compterLaBataille(s, 'P1');
    const c = conquete(s, 'P1');
    expect(c.lignes.map((l) => [l.nature, l.nombre])).toEqual([['capitales', 1], ['bourgs', 0], ['tresor', 0], ['lieux', 4], ['batailles', 2]]);
    expect(c.total).toBe(bareme.capitale + 4 * bareme.lieu + 2 * bareme.bataille);
    expect(c.total).toBe(c.lignes.reduce((a, l) => a + l.points, 0));
    expect(standings(s)[0]).toMatchObject({ player: 'P1', total: c.total });
  });

  it('retient les batailles d’une copie à l’autre, et laisse voir combien de lieux tient un rival caché', () => {
    const s = partie('conquerant');
    compterLaBataille(s, 'P2');
    expect(conquete(cloneState(s), 'P2').lignes.at(-1)!.nombre).toBe(1);
    s.objects.O_chronique!.data['victoire.lieux.P2'] = 6;
    expect(lieuxTenus(s, 'P2')).toBe(6);
  });

  it('départage : batailles, cités, lieux, puis le dernier à jouer ; un clan tombé passe derrière', () => {
    const s = partie('conquerant');
    const ordre = (): PlayerId[] => classementDesConquerants(s).map((c) => c.player);
    expect(ordre()).toEqual([...s.turnOrder].reverse());
    const { lieu, bataille } = soireeDe(s)!.points;
    miner(s, 'P1', bataille / lieu);
    compterLaBataille(s, 'P2');
    expect(conquete(s, 'P1').total).toBe(conquete(s, 'P2').total);
    expect(ordre()).toEqual(['P2', 'P1', 'P3']);
    s.players.P2!.alive = false;
    expect(ordre()).toEqual(['P1', 'P3', 'P2']);
  });

  it('s’arrête au soir du jour annoncé, et nomme le premier du classement', () => {
    const s = partie('conquerant');
    miner(s, 'P2', 3);
    s.turn = soireeDe(s)!.jours;
    expect(joursAvantLaFin(s)).toBe(1);
    expect(checkVictory(s)).toEqual([]);
    expect(objectiveSentence(s)).toContain('Dernier jour');
    s.turn++;
    checkVictory(s);
    expect([s.phase, s.winner]).toEqual(['termine', 'P2']);
    expect(s.endReason).toContain('Meilleur Conquérant');
  });

  it('finit plus tôt s’il ne reste qu’un clan, et ne laisse que trois jours sans cité', () => {
    const s = partie('conquerant', 2);
    const p = s.players.P2!;
    for (const u of p.towns) s.towns[u]!.owner = 'P1';
    s.players.P1!.towns.push(...p.towns.splice(0));
    p.sansCiteDepuis = s.turn;
    s.turn += joursDeSursis(s) - 1;
    checkVictory(s);
    expect(s.phase).not.toBe('termine');
    s.turn++;
    checkVictory(s);
    expect([joursDeSursis(s), s.winner]).toEqual([3, 'P1']);
  });
});

describe('ce que la soirée ne change pas', () => {
  it('une grande partie, même sous les nouvelles règles, n’a ni fin annoncée ni compte', () => {
    const s = partie('derniere_banniere');
    expect([soireeDe(s), joursAvantLaFin(s), conquete(s, 'P1').total, joursDeSursis(s)]).toEqual([null, null, 0, 7]);
    compterLaBataille(s, 'P1');
    expect(s.objects.O_chronique?.data['victoire.batailles.P1']).toBeUndefined();
    s.turn = 400;
    checkVictory(s);
    expect(s.phase).not.toBe('termine');
    expect(gameConfig(s).victory).toBe('derniere_banniere');
  });

  it('une partie d’avant la V3 ne connaît pas la soirée', () => {
    const s = partie('conquerant');
    delete s.regles;
    expect(soireeDe(s)).toBeNull();
    expect(gameConfig(s).victory).toBe('derniere_banniere');
  });

  it('donne au départ des murs, des troupes et une trêve courte, à la soirée seulement', () => {
    const [soiree, grande] = [partie('conquerant'), partie('derniere_banniere')];
    const cite = (s: GameState) => s.towns[s.players.P1!.towns[0]!]!;
    const armee = (s: GameState): number => s.heroes[s.players.P1!.heroes[0]!]!.army.reduce((a, x) => a + (x?.count ?? 0), 0);
    expect(cite(soiree).built).toEqual(expect.arrayContaining(['granit_demeure_3', 'marche', 'palissade']));
    expect(cite(grande).built).not.toContain('granit_demeure_3');
    expect(armee(soiree)).toBeGreaterThan(armee(grande));
    expect(treveJusquau(soiree)).toBeLessThan(treveJusquau(grande));
  });

  it('le petit pays n’est pas la grande carte, malgré son numéro', () => {
    expect(['4.0.0-forez', '5.0.0-forez', '6.0.0-soiree', '7.0.0-forez', '8.0.0-dessous', '9.0.0-soiree'].map((mapVersion) => estGrandeCarte({ mapVersion }))).toEqual([false, true, false, true, true, false]);
  });
});
