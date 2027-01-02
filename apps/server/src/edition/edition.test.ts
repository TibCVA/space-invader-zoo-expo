/** La démo publique refuse, côté serveur, ce que son écran ne propose pas ; le jeu de la famille l'accepte toujours. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GameState } from '@auvergne/engine';
import { deserializeState, PARTIES_API, PLAYER_TOKEN_HEADER, serializeState, stateHash, type PartyCreatedPayload, type PartyJoinedPayload, type PartySalonPayload } from '@auvergne/protocol';
import { cadresPermis } from './index.js';
import { startTestServer, testUpload, type TestServer } from '../testkit.js';

const table = { bannieres: 3, duree: 'eclair', victoire: 'conquerant' } as const;

describe.each([['la démo', true, 400], ['la famille', false, 201]] as const)('%s', (_, publique, refus) => {
  let srv: TestServer;
  beforeAll(async () => {
    srv = await startTestServer({ publique });
  });
  afterAll(() => srv.stop());
  const poster = (url: string, payload: object) => srv.call({ method: 'POST', url, payload });
  const ouvrir = async (): Promise<PartyCreatedPayload> => {
    const r = await poster(PARTIES_API.racine, table);
    expect(r.statusCode).toBe(201);
    return r.json() as PartyCreatedPayload;
  };

  it('ouvre une table courte à trois', async () => void (await ouvrir()));

  it.each([
    [{ ...table, bannieres: 5, duree: 'saga', victoire: 'derniere_banniere' }],
    [{ ...table, bannieres: 2, duree: 'standard', victoire: 'couronne' }],
    [{ ...table, duree: 'saga' }],
  ])('grande guerre ou longue partie : %o', async (t) => expect((await poster(PARTIES_API.racine, t)).statusCode).toBe(refus));

  it('les Fades, à l’arrivée comme après', async () => {
    const { code } = await ouvrir();
    const salon = (await srv.call({ method: 'GET', url: `${PARTIES_API.racine}/${code}` })).json() as PartySalonPayload;
    expect(salon.versions.carte).toMatch(/soiree/);
    const entrer = (faction: string, heros: string) => poster(`${PARTIES_API.racine}/${code}/rejoindre`, { slot: 'P1', nom: 'Essai', faction, heros, depart: 'arconsat' });
    const r = await entrer('fades', 'vaure');
    expect(r.statusCode).toBe(refus);
    if (!publique) return;
    const entree = await entrer('ermitage', 'agathe');
    expect(entree.statusCode).toBe(201);
    const { jeton } = entree.json() as PartyJoinedPayload;
    const modif = await srv.call({ method: 'POST', url: `${PARTIES_API.racine}/${code}/modifier`, headers: { [PLAYER_TOKEN_HEADER]: jeton }, payload: { faction: 'fades', heros: 'vaure' } });
    expect([modif.statusCode, modif.body]).toEqual([400, expect.stringContaining('full version')]);
    /* les deux places vides vont à l'ordinateur : chacune au clan le moins servi, et jamais « Comte » */
    for (const profil of ['agressif', 'expert']) expect((await poster(`${PARTIES_API.racine}/${code}/ia`, { slot: 'P2', action: 'confier', profil })).statusCode).toBe(400);
    for (const slot of ['P2', 'P3']) expect((await poster(`${PARTIES_API.racine}/${code}/ia`, { slot, action: 'confier' })).statusCode).toBe(200);
    const plein = (await srv.call({ method: 'GET', url: `${PARTIES_API.racine}/${code}` })).json() as PartySalonPayload;
    expect(plein.joueurs.map((j) => j.faction)).toEqual(['ermitage', 'granit', 'granit']);
  });

  it('une sauvegarde de grande partie', async () => {
    const upload = testUpload();
    expect((await srv.call({ method: 'PUT', url: `/api/saves/${upload.slot.id}`, payload: upload })).statusCode).toBe(refus);
  });
});

it('ne se montre dans la page d’un autre site que si on l’y invite', () => {
  const CADRES = 'https://itch.io  https://*.itch.zone http://clair.test https://a.test;script-src *';
  expect(cadresPermis({ CADRES }, true)).toEqual(['https://itch.io', 'https://*.itch.zone']);
  expect(cadresPermis({}, true)).toEqual([]);
  expect(cadresPermis({ CADRES }, false)).toEqual([]);
});

describe('un état fabriqué', () => {
  let srv: TestServer;
  beforeAll(async () => void (srv = await startTestServer()));
  afterAll(() => srv.stop());
  const envoyer = (abimer: (e: GameState) => void, autre: object = {}) => {
    const u = testUpload();
    const e = deserializeState(u.state);
    abimer(e);
    e.hash = stateHash(e);
    return srv.call({ method: 'PUT', url: '/api/saves/emplacement-1', payload: { ...u, ...autre, slot: { ...u.slot, hash: e.hash }, state: serializeState(e) } });
  };
  it('intact, il passe', async () => expect((await envoyer(() => undefined)).statusCode).toBe(201));
  it.each<[string, (e: GameState) => void]>([
    ['un ordre du tour répété, qui ferait enfler la réponse', (e) => void (e.turnOrder = Array.from({ length: 1900 }, () => 'P1' as const))],
    ['une couleur sans fin', (e) => void (e.players.P1.color = 'x'.repeat(200_000))],
    ['un numéro à la place d’un nom', (e) => void Object.assign(e, { id: 12 })],
    ['une version qui n’en est pas une', (e) => void Object.assign(e, { contentVersion: {} })],
    ['un jour hors du temps', (e) => void (e.turn = 3e9)],
    ['un signe nul dans un nom', (e) => void (e.players.P1.name = 'a\u0000b')],
  ])('%s : refusé', async (_, abimer) => {
    const r = await envoyer(abimer);
    expect([r.statusCode, r.body.length < 2_000]).toEqual([400, true]);
  });
});
