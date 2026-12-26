/** L'ordinateur joue à côté de l'écran, et la partie avance même quand l'ouvrier manque ou se tait. */
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld, MAP_VERSION, START_SETS } from '@auvergne/map';
import { createGame, type GameSetup } from '@auvergne/engine';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { jouerTour } from '@auvergne/bots';

beforeAll(() => bootstrapEngine());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});

const world = buildWorld(4242);
const setup = (): GameSetup => ({
  seed: 4242,
  mapVersion: MAP_VERSION,
  contentVersion: '',
  duration: 'standard',
  victory: 'derniere_banniere',
  players: (['P1', 'P2'] as const).map((id, i) => ({ id, name: id, faction: i ? 'ermitage' : 'granit', kind: 'ia', aiProfile: 'equilibre', start: START_SETS[2][0]![i]!, hero: i ? 'agathe' : 'paul' })),
});

/** Un ouvrier d'essai : il ne reçoit que des copies, comme le vrai. */
class Ouvrier extends EventTarget {
  static recus: { world?: unknown }[] = [];
  static muet = false;
  monde: typeof world | null = null;
  terminate(): void {}
  postMessage(m: { id: number; game: never; world?: never; joueur: never }): void {
    const c = structuredClone(m);
    Ouvrier.recus.push(c);
    if (c.world) this.monde = c.world;
    if (Ouvrier.muet) return;
    queueMicrotask(() => this.dispatchEvent(Object.assign(new Event('message'), { data: structuredClone({ id: c.id, tour: jouerTour(c.game, this.monde!, c.joueur) }) })));
  }
}

describe('le tour de l’ordinateur', () => {
  it('donne à côté de l’écran le même résultat que dedans, et n’envoie la carte qu’une fois', async () => {
    vi.stubGlobal('Worker', Ouvrier);
    Ouvrier.recus = [];
    Ouvrier.muet = false;
    const { jouerTourIa } = await import('./ia.js');
    const depart = createGame(setup(), world);
    const attendu = jouerTour(depart, world, depart.activePlayer);
    const un = await jouerTourIa(depart, world, depart.activePlayer);
    expect(un.state.hash).toBe(attendu.state.hash);
    expect(un.state.activePlayer).not.toBe(depart.activePlayer);
    await jouerTourIa(un.state, world, un.state.activePlayer);
    expect(Ouvrier.recus.map((m) => Boolean(m.world))).toEqual([true, false]);
  }, 30_000);

  it('se joue dans l’écran quand l’ouvrier se tait ou n’existe pas', async () => {
    vi.stubGlobal('Worker', Ouvrier);
    Ouvrier.muet = true;
    vi.useFakeTimers();
    const { jouerTourIa } = await import('./ia.js');
    const depart = createGame(setup(), world);
    const tour = jouerTourIa(depart, world, depart.activePlayer);
    await vi.advanceTimersByTimeAsync(20_001);
    vi.useRealTimers();
    expect((await tour).state.activePlayer).not.toBe(depart.activePlayer);
    vi.stubGlobal('Worker', undefined);
    expect((await jouerTourIa(depart, world, depart.activePlayer)).secours).toBe(false);
  }, 30_000);
});
