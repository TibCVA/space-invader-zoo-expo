/** La partie de l'appareil survit à une nouvelle carte, et l'ordinateur ne joue pas pour des absents. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, type GameSetup, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { construireMonde } from '@auvergne/map/versions';
import { setupDePapier } from '../online/serveur-de-papier.js';
import { decrireEmplacement, dejaRangee, ecrireLocal, garderLeMonde, mondeDe, partieReprenable, retenirRangee } from './persistence.js';
import { chargerPartie, dispatch, getState, reinitialiser, resteUnHumain } from './store.js';

const setup: GameSetup = { ...setupDePapier() };
let world: WorldMap;
beforeAll(async () => {
  bootstrapEngine();
  world = await construireMonde(setup.mapVersion, setup.seed);
});
beforeEach(() => {
  const boite = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => boite.get(k) ?? null, setItem: (k: string, v: string) => void boite.set(k, v), removeItem: (k: string) => void boite.delete(k) });
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}')));
});
afterEach(() => {
  reinitialiser();
  vi.unstubAllGlobals();
});

describe('la carte d’une partie solo', () => {
  it('est rendue telle qu’au premier jour, même après une refonte', async () => {
    const ancien = { ...setup, mapVersion: '1.0.0-forez' };
    const hier = { ...world, elevation: world.elevation.map((v) => v + 7) } as WorldMap;
    garderLeMonde(ancien, hier);
    const relu = await mondeDe(ancien);
    expect(relu.elevation[500]).toBe(hier.elevation[500]);
    expect(relu.elevation).toBeInstanceOf(Int16Array);
  });
  it('perdue et refaite depuis : on le dit, on n’ouvre pas une partie de travers', async () => {
    await expect(mondeDe({ ...setup, mapVersion: '1.0.0-forez' })).rejects.toThrow('ancienne carte');
  });
  it('finies et rangées, deux de suite : aucune ne se repropose', () => {
    retenirRangee('auto-une');
    retenirRangee('auto-deux');
    retenirRangee(null);
    expect(['auto-une', 'auto-deux', 'auto-trois'].map(dejaRangee)).toEqual([true, true, false]);
  });
  it('perdue mais inchangée : on la refait', async () => {
    expect((await mondeDe(setup)).objects.length).toBe(world.objects.length);
  });
});

describe('« Reprendre » au menu', () => {
  const ranger = (s: GameSetup): boolean => ecrireLocal({ slot: decrireEmplacement(createGame(setup, world), { id: 'auto-1', name: 'x', autosave: true }), setup: s, state: '{}', commands: [] });
  it('ne propose pas une partie dont la carte a disparu', () => {
    const ancien = { ...setup, mapVersion: '3.0.0-forez' };
    ranger(ancien);
    expect(partieReprenable()).toBe(false);
    garderLeMonde(ancien, world);
    expect(partieReprenable()).toBe(true);
  });
  it('propose la partie d’aujourd’hui', () => {
    ranger(setup);
    expect(partieReprenable()).toBe(true);
  });
});

describe('le tour de l’ordinateur', () => {
  it('se joue et rend la main', async () => {
    const solo: GameSetup = { ...setup, players: setup.players.map((p, i) => ({ ...p, kind: i === 0 ? 'humain' : 'ia', ...(i ? { aiProfile: 'prudent' as const } : {}) })) };
    const g = createGame(solo, world);
    chargerPartie({ state: g, world, setup: solo, localPlayer: g.activePlayer });
    const moi = g.activePlayer;
    expect(dispatch({ type: 'EndTurn' }).ok).toBe(true);
    await vi.waitFor(() => expect(getState().game?.activePlayer).toBe(moi), { timeout: 20_000, interval: 50 });
    expect(getState().game!.turn).toBe(2);
  }, 30_000);
  it('ne se joue plus quand la dernière maison humaine est tombée', async () => {
    const solo: GameSetup = { ...setup, players: setup.players.map((p, i) => ({ ...p, kind: i === 0 ? 'humain' : 'ia' })) };
    const g = createGame(solo, world);
    const [moi, lui] = [solo.players[0]!.id, solo.players[1]!.id];
    g.players[moi]!.alive = false;
    g.activePlayer = lui;
    expect(resteUnHumain(g, solo)).toBe(false);
    chargerPartie({ state: g, world, setup: solo, localPlayer: moi });
    await new Promise((r) => setTimeout(r, 600));
    expect(getState().game).toBe(g);
  });
});
