/** Deux cartes dans le même jeu : la partie d'hier se rouvre sur la sienne, celle de demain se joue et se garde. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCommand, computePath, createGame, type GameSetup, type GameState, type HeroUid, type MapCoord, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import { CARTE_DU_JOUR } from '@auvergne/map/versions';
import { SaveUploadSchema, serializeState, serializeWorld, stateHash } from '@auvergne/protocol';
import { setupDePapier } from '../online/serveur-de-papier.js';
import { carteNeuve, decrireEmplacement, ecrireLocal, estUnEssai, garderLeMonde, lireLocal, mondeDe, type Sauvegarde } from './persistence.js';
import { chargerPartie, demarrerPartie, dispatch, getState, reinitialiser, viderSauvegarde } from './store.js';

vi.mock('../jeu/regie.js', () => ({ regie: () => ({ patienter: () => undefined }) }));

const PETITE = '4.0.0-forez';
const GRANDE = '5.0.0-forez';
const setup: GameSetup = { ...setupDePapier(), mapVersion: PETITE };
const PARTIE = 'auvergne.partie.v1';
const MONDE = 'auvergne.monde.v1';

let world: WorldMap;
let boite: Map<string, string>;
let place: number;
let envois: string[];
beforeAll(() => {
  bootstrapEngine();
  world = buildWorld(setup.seed);
});
beforeEach(() => {
  boite = new Map();
  place = Infinity;
  envois = [];
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => boite.get(k) ?? null,
    removeItem: (k: string) => void boite.delete(k),
    setItem: (k: string, v: string) => {
      const pris = [...boite].reduce((n, [c, x]) => (c === k ? n : n + x.length), v.length);
      if (pris > place) throw new DOMException('plein', 'QuotaExceededError');
      boite.set(k, v);
    },
  });
  vi.stubGlobal('fetch', (url: string, o?: RequestInit) => {
    envois.push(`${o?.method ?? 'GET'} ${url}`);
    return Promise.resolve(new Response('{}'));
  });
});
afterEach(() => {
  reinitialiser();
  vi.unstubAllGlobals();
});

/** Une partie d'hier, deux jours de jeu, écrite mot pour mot comme l'écrivait le jeu d'avant les deux cartes. */
function telephoneDHier(): GameState {
  let g = createGame(setup, world);
  for (let i = 0; i < 3; i++) g = applyCommand(g, { type: 'EndTurn' }, world).state;
  boite.set(PARTIE, JSON.stringify({ slot: decrireEmplacement(g, { id: 'auto-c2b5e', name: 'Thibaut et Agathe', autosave: true }), setup, state: serializeState(g), commands: [] }));
  boite.set(MONDE, `${setup.seed}|${serializeWorld(world)}`);
  return g;
}
const reprendre = async (): Promise<boolean> => (await import('../jeu/menus.js')).reprendre();
const sauvegarde = (g: GameState, s: GameSetup): Sauvegarde => ({ slot: decrireEmplacement(g, { id: 'auto-1', name: 'x', autosave: true }), setup: s, state: serializeState(g), commands: [] });

/** Pose le héros sur la dernière case du sud-est d'où il peut faire un pas vers l'ouest. */
function auBoutDuPays(g: GameState, w: WorldMap): { hero: HeroUid; to: MapCoord } {
  const h = g.heroes[g.players[g.activePlayer].heroes[0]!]!;
  for (let i = w.cols * w.rows - 1; i > 0; i--) {
    h.at = { col: i % w.cols, row: Math.floor(i / w.cols) };
    const to = { col: h.at.col - 1, row: h.at.row };
    if (h.at.col >= w.cols * 0.75 && w.flags[i]! & 1 && !w.objectAt[i] && !w.objectAt[i - 1] && computePath(w, g, h, to)) return { hero: h.uid, to };
  }
  throw new Error('aucun pas possible');
}

describe('une partie commencée avant les deux cartes', () => {
  it('se rouvre telle quelle, et la suite est la même au hash près', async () => {
    const hier = telephoneDHier();
    const suite = applyCommand(hier, { type: 'EndTurn' }, world).state;
    expect(await reprendre()).toBe(true);
    expect(stateHash(getState().game!)).toBe(hier.hash);
    expect(getState().world).toEqual(world);
    expect(dispatch({ type: 'EndTurn' }).ok).toBe(true);
    expect(getState().game!.hash).toBe(suite.hash);
    expect(boite.get(MONDE)!.startsWith(`${setup.seed}|{`)).toBe(true);
    await viderSauvegarde();
    expect(envois).toContain('PUT /api/saves/auto-c2b5e');
  });

  it('sa carte effacée du téléphone, elle se refait à l’identique', async () => {
    const hier = telephoneDHier();
    boite.delete(MONDE);
    expect(await reprendre()).toBe(true);
    expect(getState().game!.hash).toBe(hier.hash);
    expect(getState().world).toEqual({ ...world, version: PETITE });
    expect(boite.get(MONDE)!.startsWith(`${setup.seed}|${PETITE}|{`)).toBe(true);
  });
});

describe('une partie sur la grande carte', () => {
  const grande: GameSetup = { ...setup, mapVersion: GRANDE };

  it('se joue au-delà de l’ancienne carte, se garde, se rouvre, et ne va à l’archive qu’une fois ouverte à tous', async () => {
    await demarrerPartie(grande);
    const { game, world: w } = getState();
    expect([w!.cols, w!.rows, w!.version, game!.mapVersion]).toEqual([160, 262, GRANDE, GRANDE]);
    chargerPartie({ state: game!, world: w!, setup: grande, localPlayer: game!.activePlayer });

    const pas = auBoutDuPays(game!, w!);
    expect(pas.to.col).toBeGreaterThan(112);
    expect(pas.to.row).toBeGreaterThan(183);
    expect(dispatch({ type: 'MoveHero', ...pas })).toMatchObject({ ok: true });
    const { hash } = getState().game!;
    expect(getState().game!.heroes[pas.hero]!.at).toEqual(pas.to);

    const gardee = lireLocal()!;
    expect(gardee.commands).toEqual([{ type: 'MoveHero', ...pas }]);
    expect(SaveUploadSchema.safeParse(gardee).success).toBe(true);
    await viderSauvegarde();
    expect(envois.length > 0).toBe(!estUnEssai(GRANDE));

    reinitialiser();
    expect(await reprendre()).toBe(true);
    expect(stateHash(getState().game!)).toBe(hash);
    expect(getState().world).toEqual(w);
  });

  it('n’hérite pas de la petite carte gardée sous la même graine', async () => {
    boite.set(MONDE, `${setup.seed}|${serializeWorld(world)}`);
    expect((await mondeDe(grande)).cols).toBe(160);
    garderLeMonde(setup, world);
    garderLeMonde(grande, await mondeDe(grande));
    expect((await mondeDe(setup)).cols).toBe(113);
    expect(boite.get(MONDE)!.startsWith(`${setup.seed}|${GRANDE}|`)).toBe(true);
  });

  it('ne s’ouvre que par l’adresse, et la carte du jour reste celle de tous', () => {
    for (const [search, carte] of [['', CARTE_DU_JOUR], ['?carte=5', GRANDE], ['?qualite=eco&carte=5', GRANDE], ['?carte=4', PETITE], ['?carte=9', CARTE_DU_JOUR]] as const) {
      vi.stubGlobal('location', { search });
      expect(carteNeuve(), search).toBe(carte);
    }
  });
});

describe('quand le téléphone est plein', () => {
  it('la carte cède sa place à la partie', () => {
    const save = sauvegarde(createGame(setup, world), setup);
    garderLeMonde(setup, world);
    place = boite.get(MONDE)!.length + 1000;
    expect(ecrireLocal(save)).toBe(true);
    expect([...boite.keys()]).toEqual([PARTIE]);
  });

  it('sauf si plus personne ne sait refaire cette carte', () => {
    const ancien = { ...setup, mapVersion: '3.0.0-forez' };
    garderLeMonde(ancien, world);
    place = boite.get(MONDE)!.length + 1000;
    expect(ecrireLocal(sauvegarde(createGame(setup, world), ancien))).toBe(false);
    expect([...boite.keys()]).toEqual([MONDE]);
  });
});

it('une partie posée sur la carte d’une autre ne s’ouvre pas', async () => {
  const etat = createGame(setup, world);
  const autre = await mondeDe({ ...setup, mapVersion: GRANDE });
  expect(() => chargerPartie({ state: etat, world: autre, setup })).toThrow('sa carte');
  expect(getState().game).toBeNull();
  expect(boite.size).toBe(0);
});
