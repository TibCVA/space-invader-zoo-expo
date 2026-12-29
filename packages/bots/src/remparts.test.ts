/** Un rival attaque un joueur présent : le tour de l'ordinateur s'arrête, puis reprend, et personne n'attend un absent. */
import { beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, createGame, isPassable, linkEngineModules, type GameSetup, type GameState, type HeroInstance, type PlayerId, type WorldMap } from '@auvergne/engine';
import { CONTENT_VERSION } from '@auvergne/content';
import { bootstrapEngine } from '@auvergne/game';
import * as soiree from '@auvergne/map/soiree/index';

import { runBotTurn } from './index.js';
import { veutLivrer, type Defense, type Veille } from './remparts.js';
import { finirLeTour, jouerTour } from './tour.js';

let monde: WorldMap;
beforeAll(() => {
  bootstrapEngine();
  linkEngineModules({ map: soiree });
  monde = soiree.buildWorld(7);
});

const setup = (regles?: number): GameSetup => ({
  seed: 7,
  mapVersion: soiree.MAP_VERSION,
  contentVersion: CONTENT_VERSION,
  duration: 'eclair',
  victory: 'derniere_banniere',
  ...(regles ? { regles } : {}),
  players: [
    { id: 'P1', name: 'Loïc', faction: 'granit', kind: 'ia', aiProfile: 'agressif', start: 'arconsat', hero: 'thibaut' },
    { id: 'P2', name: 'Paul', faction: 'ermitage', kind: 'humain', start: 'viscomtat', hero: 'agathe' },
  ],
});

const armee = (h: HeroInstance, nombre: number): void => void (h.army[0] = { creature: `${h.owner === 'P1' ? 'granit' : 'ermitage'}_t3`, count: nombre });

/** Trente jours plus tard, le capitaine de Paul campe à deux pas de celui de Loïc, qui a la main et bien plus de monde. */
function faceAFace(regles?: number): GameState {
  const s = createGame(setup(regles), monde);
  s.turn = 30;
  s.activePlayer = 'P1';
  const [eux, nous] = (['P1', 'P2'] as const).map((p) => s.heroes[s.players[p]!.heroes[0]!]!) as [HeroInstance, HeroInstance];
  for (const h of [eux, nous]) {
    if (h.inTown) s.towns[h.inTown]!.visitingHero = null;
    h.inTown = null;
  }
  const at = { ...eux.at };
  const libre = [2, 3, 4].flatMap((d) => [[d, 0], [0, d], [-d, 0], [0, -d]] as const).map(([c, r]) => ({ col: at.col + c, row: at.row + r })).find((p) => isPassable(monde, p.col, p.row) && !Object.values(s.objects).some((o) => o.entrance.col === p.col && o.entrance.row === p.row))!;
  nous.at = libre;
  s.players.P1!.fog.fill(2);
  armee(eux, 160);
  armee(nous, 60);
  return s;
}

const present = (defense: Defense = 'compte', deja = 0): Veille => ({ defense, appels: { P2: deja } });
const jusquAuBout = (s: GameState): GameState => {
  const r = applyCommand(s, { type: 'AutoResolveCombat' }, monde);
  expect(r.ok, r.error).toBe(true);
  return r.state;
};

describe('aux remparts', () => {
  it('le tour s’arrête sur la bataille, rien n’est réglé, et la main n’a pas bougé', () => {
    const depart = faceAFace();
    const tour = jouerTour(depart, monde, 'P1', { veille: present() });
    expect(tour.attend).toBe('P2');
    expect(tour.state.phase).toBe('combat');
    expect(tour.state.combat?.defender.player).toBe('P2');
    expect(tour.state.combat?.placement).toBeDefined();
    expect([tour.state.turn, tour.state.activePlayer]).toEqual([30, 'P1']);
  });

  it('il reprend après la bataille sans refaire sa journée au château, et rend la main', () => {
    const arret = jouerTour(faceAFace(), monde, 'P1', { veille: present() });
    const apres = jusquAuBout(arret.state);
    const suite = runBotTurn(apres, monde, 'P1', { veille: present('compte', 1), reprise: true });
    expect(suite.commands.at(-1)?.type).toBe('EndTurn');
    expect(suite.state.activePlayer).toBe('P2');
    expect(suite.commands.filter((c) => ['BuildInTown', 'HireHero', 'TradeResources', 'UpgradeCreatures'].includes(c.type))).toEqual([]);
  });

  it('personne devant l’écran, ou un « jamais » : les capitaines s’en chargent et le tour va au bout', () => {
    const temoin = jouerTour(faceAFace(), monde, 'P1');
    expect(temoin.state.activePlayer).toBe('P2');
    expect(temoin.attend).toBeNull();
    for (const veille of [present('jamais'), { defense: 'toujours', appels: {} } satisfies Veille]) expect(jouerTour(faceAFace(), monde, 'P1', { veille }).state.hash).toBe(temoin.state.hash);
  });

  it('une partie commencée avant la V3 se défend aussi à la main', () => {
    expect(jouerTour(faceAFace(1), monde, 'P1', { veille: present() }).attend).toBe('P2');
  });

  it('celui qui ne revient pas ne bloque personne : la bataille se règle, placement compris', () => {
    const arret = jouerTour(faceAFace(), monde, 'P1', { veille: present() });
    const fin = finirLeTour(arret.state, monde);
    expect(fin.ok).toBe(true);
    expect([fin.state.phase, fin.state.activePlayer]).toEqual(['aventure', 'P2']);
  });
});

describe('ce qui mérite qu’on dérange quelqu’un', () => {
  /** La même bataille, où l'attaqué n'est plus que le second de Paul. */
  const second = (sesHommes: number): GameState => {
    const { state } = jouerTour(faceAFace(), monde, 'P1', { veille: present() });
    const nous = state.heroes[state.combat!.defender.hero!]!;
    const chef: HeroInstance = { ...structuredClone(nous), uid: 'h_chef' };
    armee(chef, 400);
    state.heroes[chef.uid] = chef;
    state.players.P2!.heroes.push(chef.uid);
    for (const u of state.combat!.units) if (u.side === 1) u.count = sesHommes;
    return state;
  };
  const oui = (s: GameState, defense: Defense, deja: number, qui: PlayerId = 'P2'): boolean => veutLivrer(s, { defense, appels: { [qui]: deja } });

  it('le premier capitaine toujours, une cité aussi, mais pas plus de trois fois par jour', () => {
    const { state } = jouerTour(faceAFace(), monde, 'P1', { veille: present() });
    expect([0, 1, 2, 3].map((n) => oui(state, 'compte', n))).toEqual([true, true, true, false]);
    const cite = second(1);
    cite.combat!.defender.town = cite.players.P2!.towns[0]!;
    expect([2, 3].map((n) => oui(cite, 'compte', n))).toEqual([true, false]);
  });

  it('une escarmouche va aux capitaines ; un second à la tête d’une vraie troupe, non, sauf si le dernier appel est entamé', () => {
    expect(oui(second(5), 'compte', 0)).toBe(false);
    expect(oui(second(150), 'compte', 0)).toBe(true);
    expect(oui(second(150), 'compte', 2)).toBe(false);
  });

  it('« toujours » veut dire toujours, « jamais » jamais, et l’attaque d’un autre ne regarde pas ce joueur', () => {
    expect(oui(second(5), 'toujours', 12)).toBe(true);
    expect(oui(second(150), 'jamais', 0)).toBe(false);
    expect(oui(second(150), 'toujours', 0, 'P1')).toBe(false);
  });
});
