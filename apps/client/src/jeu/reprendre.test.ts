/** « Reprendre » rouvre la bonne partie, et ne glisse jamais de l'une à l'autre en silence. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { construireMonde } from '@auvergne/map/versions';
import { installerTransport } from '../online/api.js';
import { installerPartieEnLigne } from '../online/partie.js';
import { CODE, serveurDePapier, setupDePapier } from '../online/serveur-de-papier.js';
import { derniereEnLigne } from '../state/persistence.js';
import { chargerPartie, dispatch, getState, quitterPartie, reinitialiser } from '../state/store.js';

vi.mock('./regie.js', () => ({ regie: () => ({ patienter: () => undefined }) }));

const setup = setupDePapier();
let world: WorldMap;
let s: ReturnType<typeof serveurDePapier>;
let reprendre: () => Promise<boolean>;

beforeAll(async () => {
  bootstrapEngine();
  world = await construireMonde(setup.mapVersion, setup.seed);
});
beforeEach(async () => {
  const boite = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => boite.get(k) ?? null, setItem: (k: string, v: string) => void boite.set(k, v), removeItem: (k: string) => void boite.delete(k) });
  vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}')));
  s = serveurDePapier(setup, world);
  s.latence = 1;
  installerTransport(s.transport);
  ({ reprendre } = await import('./menus.js'));
  /* une partie solo de deux jours, puis une partie en ligne ouverte après */
  const solo = createGame(setup, world);
  chargerPartie({ state: solo, world, setup, localPlayer: solo.activePlayer });
  dispatch({ type: 'EndTurn' });
  await installerPartieEnLigne(s.etat(s.moi));
  quitterPartie(); // la page se ferme
});
afterEach(() => {
  reinitialiser();
  installerTransport(null);
  vi.unstubAllGlobals();
});

describe('Reprendre', () => {
  it('rouvre la partie en ligne, la dernière jouée', async () => {
    expect(await reprendre()).toBe(true);
    expect(getState().enLigne).toBe(CODE);
  });

  it('serveur muet : le dit, et n’ouvre pas la partie solo à la place', async () => {
    s.coupe = true;
    expect(await reprendre()).toBe(false);
    expect(getState().game).toBeNull();
    expect(getState().notice).toContain('injoignable');
    expect(derniereEnLigne()).toBe(CODE);
  });

  it('partie disparue : on l’oublie, et la partie solo est toujours là, intacte', async () => {
    installerTransport(() => Promise.resolve(new Response(JSON.stringify({ erreur: 'Cette partie n’existe pas.', code: 'partie_introuvable' }), { status: 404, headers: { 'content-type': 'application/json' } })));
    expect(await reprendre()).toBe(false);
    expect(await reprendre()).toBe(true);
    expect(getState().enLigne).toBeNull();
    expect(getState().game!.activePlayer).not.toBe(s.moi);
  });
});
