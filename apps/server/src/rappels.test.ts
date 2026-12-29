/** Page fermée, le cousin attendu reçoit un signal : un seul, vide, signé, et seulement s'il l'a demandé. */
import { createPublicKey, verify } from 'node:crypto';
import { PARTIES_API, RAPPELS_API, type RappelsPayload } from '@auvergne/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adresseRecevable } from './rappels.js';
import { buildServer, type BuiltServer } from './server.js';
import { partieLancee, type PartieLancee } from './testkit.js';

let built: BuiltServer;
let p: PartieLancee;
const APPLE = 'https://web.push.apple.com/abonnement-d-agathe';
const poster = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(null, { status: 201 }));
const souffler = (): Promise<void> => new Promise((r) => setTimeout(r, 30));

beforeEach(async () => {
  poster.mockClear();
  built = await buildServer({ silent: true, production: false, databaseUrl: null, forceMemoryStorage: true, dataDir: '/inutilise', clientDirOverride: null, commit: 'essai' });
  built.ctx.poster = poster;
  p = await partieLancee(built);
  await souffler();
  poster.mockClear();
});
afterEach(async () => {
  await built.app.close();
  await built.ctx.storage.close();
});

describe('les rappels, page fermée', () => {
  it('sonnent chez le cousin suivant, sans rien dire de la partie', async () => {
    expect((await p.agathe.appel('POST', RAPPELS_API, { adresse: APPLE })).statusCode).toBe(204);
    expect((await p.thibaut.jouer({ type: 'EndTurn' })).statusCode).toBe(200);
    await souffler();
    expect(poster).toHaveBeenCalledTimes(1);
    const [adresse, envoi] = poster.mock.calls[0]!;
    expect(adresse).toBe(APPLE);
    expect(envoi!.body).toBeUndefined();
    const entetes = envoi!.headers as Record<string, string>;
    expect(JSON.stringify(entetes)).not.toContain(p.code);

    /* la messagerie vérifie la signature avec la clef qu'on a donnée au téléphone */
    const { clef } = await p.agathe.lire<RappelsPayload>(RAPPELS_API);
    const [, jeton, k] = /^vapid t=([^,]+), k=(.+)$/.exec(entetes['authorization']!)!;
    expect(k).toBe(clef);
    const brut = Buffer.from(clef, 'base64url');
    const publique = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: brut.subarray(1, 33).toString('base64url'), y: brut.subarray(33).toString('base64url') }, format: 'jwk' });
    const [entete, corps, signature] = jeton!.split('.') as [string, string, string];
    expect(verify('sha256', Buffer.from(`${entete}.${corps}`), { key: publique, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true);
    expect(JSON.parse(Buffer.from(corps, 'base64url').toString())).toMatchObject({ aud: 'https://web.push.apple.com' });
  });

  it('se taisent si la page est ouverte, ou si personne ne l’a demandé', async () => {
    await p.thibaut.jouer({ type: 'EndTurn' });
    await souffler();
    expect(poster).not.toHaveBeenCalled();
    await p.thibaut.appel('POST', RAPPELS_API, { adresse: APPLE });
    await p.thibaut.appel('GET', `${PARTIES_API.pouls(p.code)}?ici=1`);
    await p.agathe.jouer({ type: 'EndTurn' });
    await souffler();
    expect(poster).not.toHaveBeenCalled();
  });

  it('oublient un téléphone qui s’est désabonné, et n’empêchent jamais de jouer', async () => {
    await p.agathe.appel('POST', RAPPELS_API, { adresse: APPLE });
    poster.mockResolvedValueOnce(new Response(null, { status: 410 }));
    await p.thibaut.jouer({ type: 'EndTurn' });
    await souffler();
    await p.agathe.jouer({ type: 'EndTurn' });
    await p.thibaut.jouer({ type: 'EndTurn' });
    await souffler();
    expect(poster).toHaveBeenCalledTimes(1);

    await p.agathe.appel('POST', RAPPELS_API, { adresse: APPLE });
    poster.mockRejectedValueOnce(new Error('coupure'));
    await p.agathe.jouer({ type: 'EndTurn' });
    expect((await p.thibaut.jouer({ type: 'EndTurn' })).statusCode).toBe(200);
  });

  it('ne partent que vers la messagerie d’un navigateur', async () => {
    expect(adresseRecevable('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(adresseRecevable('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    for (const a of ['http://web.push.apple.com/x', 'https://push.apple.com.mechant.fr/x', 'https://127.0.0.1/x', 'https://web.push.apple.com:8443/x', 'n’importe quoi']) expect(adresseRecevable(a)).toBe(false);
    expect((await p.agathe.appel('POST', RAPPELS_API, { adresse: 'https://exemple.fr/x' })).statusCode).toBe(400);
  });
});
