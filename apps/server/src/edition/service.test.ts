/** Ce que le service public ajoute : des nombres sans cookie, des noms lisibles par tous, des freins, des pages. */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PARTIES_API, PLAYER_TOKEN_HEADER } from '@auvergne/protocol';
import { RateLimiter } from '../rate-limit.js';
import { setCookies, startTestServer, type TestServer } from '../testkit.js';
import { PostgresStorage } from '../storage/postgres.js';
import { AUTEURS_DES_SONS } from './auteurs.js';
import { POIDS, SEUILS } from './limites.js';
import { faireLeMenage } from './menage.js';
import { examinerNom } from './noms.js';
import { casesVides, editeurDuService } from './pages.js';
import { exigerLesReglages } from './service.js';

const CLEF = 'une-clef-pour-les-essais';
let srv: TestServer;
let famille: TestServer;
beforeAll(async () => {
  process.env['MESURES_CLEF'] = CLEF;
  [srv, famille] = await Promise.all([startTestServer({ publique: true }), startTestServer()]);
});
afterAll(async () => {
  delete process.env['MESURES_CLEF'];
  await Promise.all([srv.stop(), famille.stop()]);
});
const de = (adresse: string) => ({ 'x-real-ip': adresse });
const clef = { authorization: `Basic ${Buffer.from(`moi:${CLEF}`).toString('base64')}` };

describe('les mesures', () => {
  const dire = (payload: object, headers: Record<string, string> = {}) => srv.app.inject({ method: 'POST', url: '/m', payload, headers });
  it('comptent sans poser de cookie, et ne croient que les événements connus', async () => {
    const r = await dire({ quoi: 'arrivee', de: 'https://www.reddit.com/r/webgames/comments/1' });
    expect([r.statusCode, setCookies(r)]).toEqual([204, []]);
    expect((await dire({ quoi: 'premier-ordre', detail: '<30s' })).statusCode).toBe(204);
    expect((await dire({ quoi: 'inconnu' })).statusCode).toBe(400);
    expect((await dire({ quoi: 'arrivee' }, { 'sec-fetch-site': 'cross-site' })).statusCode).toBe(400);
    expect((await famille.app.inject({ method: 'POST', url: '/m', payload: { quoi: 'arrivee' } })).statusCode).toBe(404);
  });
  it('se lisent avec la clef, et seulement avec elle', async () => {
    expect((await srv.app.inject('/mesures')).statusCode).toBe(401);
    const r = await srv.app.inject({ url: '/mesures', headers: clef });
    expect([r.statusCode, setCookies(r)]).toEqual([200, []]);
    expect(r.body).toContain('reddit.com');
    expect(r.body).not.toContain('comments');
  });
});

describe('les noms', () => {
  it.each(['FUCK', 'f u c k', 'sh1t', 'n1gg3r', 'fаggot', 'Adolf Hitler', 'c0nnard', 'enculé', 'nique ta mère', 'ｆｕｃｋ', 'Moderator', 'www.x.com', '06 12 34 56 78', 'a\u200Bb', '12345', 'kike', 'coon', 'suck my dick', 'dickface', 'bastard', 'hurensohn', 'kurwa', 'блядь', 'хуй', 'niqqer', 'Adolf', 'SS88', 'adm1n', 'Moderator Bob', 'phuk', 'cu nt', 'a.co', 'bit.ly/x', '\u3164\u3164\u3164', '\u115F\u1160', 'mother fucker', 'fuuuck'])('refuse %s', (n) => expect(examinerNom(n)).not.toBeNull());
  it.each(['Scunthorpe', 'Peacock', 'Monique', 'Yoshitaka', 'Niger', 'Montenegro', 'Jean-Claude', 'Анна', 'さくら', 'Roi 1er', 'xX_Kevin_Xx', 'P. D. James', 'Lord of Forez', 'Bertrand the Mild', 'Ewan Kerr', 'Who Reads', 'Rowan Kerr', 'Erwan Kermarrec', 'Snow Horeb', 'Mother Fern', 'Dick Van Dyke', 'Jo Li', 'Kevin88', 'Zoé ❤️', 'St. Clair', 'Сергей', 'Хулиан', '김민수', 'Cockburn', 'Dickens', 'Bob the Server'])('accepte %s', (n) => expect(examinerNom(n)).toBeNull());
  it('le refus vaut au classement comme à table', async () => {
    const r = await srv.call({ method: 'PUT', url: '/api/joueur', payload: { nom: 'f u c k', pays: 'GB' } });
    expect([r.statusCode, r.body]).toEqual([400, expect.stringContaining('Babette')]);
    const { code } = (await srv.call({ method: 'POST', url: PARTIES_API.racine, payload: { bannieres: 2, duree: 'eclair', victoire: 'conquerant' } })).json() as { code: string };
    const entrer = (nom: string) => srv.call({ method: 'POST', url: `${PARTIES_API.racine}/${code}/rejoindre`, payload: { slot: 'P1', nom, faction: 'granit', heros: 'thomas', depart: 'arconsat' } });
    expect((await entrer('Adolf Hitler')).statusCode).toBe(400);
    expect((await entrer('Bertrand')).statusCode).toBe(201);
  });
});

describe('les freins', () => {
  const ouvrir = (s: TestServer, adresse: string) => s.app.inject({ method: 'POST', url: PARTIES_API.racine, headers: de(adresse), payload: { bannieres: 2, duree: 'eclair', victoire: 'conquerant' } });
  it('une adresse ouvre tant de tables par heure, même en changeant de cookie ; sa voisine n’en pâtit pas', async () => {
    for (let i = 0; i < SEUILS.tables; i++) expect((await ouvrir(srv, '203.0.113.7')).statusCode).toBe(201);
    const r = await ouvrir(srv, '203.0.113.7');
    expect([r.statusCode, Number(r.headers['retry-after']) > 0]).toEqual([429, true]);
    expect((await ouvrir(srv, '203.0.113.8')).statusCode).toBe(201);
  });
  it('ce qu’une adresse envoie se compte au poids, avec ou sans cookie', async () => {
    const r = new RateLimiter(SEUILS.octets, 3_600_000, () => 0);
    for (let i = 0; i < 50; i++) expect(r.hit('a', 4 * 1024 * 1024).allowed).toBe(true);
    expect([r.hit('a', 1).allowed, r.hit('b', 1).allowed, r.plein('a'), r.plein('b')]).toEqual([false, true, true, false]);
  });
  it('un refus ne donne pas d’identité, et la demander d’abord ne sert à rien', async () => {
    const demander = () => srv.app.inject({ url: '/api/identite', headers: de('203.0.113.50') });
    for (let i = 0; i < SEUILS.inconnus; i++) await demander();
    const r = await demander();
    expect([r.statusCode, setCookies(r).some((c) => /forez_identite=[^;]{8}/.test(c))]).toEqual([429, false]);
  });
  it('tous ses appareils ensemble ne dépassent pas le plafond de la minute', async () => {
    const appels = await Promise.all(Array.from({ length: SEUILS.requetes + 20 }, () => srv.app.inject({ url: '/api/joueur', headers: de('2001:db8:1:2:aaaa::1') })));
    expect(appels.filter((r) => r.statusCode === 429).length).toBeGreaterThan(0);
    expect((await srv.app.inject({ url: '/api/joueur', headers: de('2001:db8:1:2:bbbb::9') })).statusCode).toBe(429);
    expect((await srv.app.inject({ url: '/api/joueur', headers: de('2001:db8:1:3::1') })).statusCode).toBe(200);
  });
});

describe('les devinettes', () => {
  const table = async (s: TestServer) => {
    const { code } = (await s.app.inject({ method: 'POST', url: PARTIES_API.racine, headers: de('198.51.100.1'), payload: { bannieres: 2, duree: 'eclair', victoire: 'conquerant' } })).json() as { code: string };
    const r = await s.app.inject({ method: 'POST', url: `${PARTIES_API.racine}/${code}/rejoindre`, headers: de('198.51.100.1'), payload: { slot: 'P1', nom: 'Ann', faction: 'granit', heros: 'thomas', depart: 'arconsat' } });
    expect(r.statusCode).toBe(201);
    return { code, jeton: (r.json() as { jeton: string }).jeton };
  };
  const lire = (code: string, adresse: string, jeton?: string) => srv.app.inject({ url: `${PARTIES_API.racine}/${code}`, headers: { ...de(adresse), ...(jeton ? { [PLAYER_TOKEN_HEADER]: jeton } : {}) } });

  it('qui essaie des codes au hasard n’apprend bientôt plus rien ; qui est assis ne s’en aperçoit pas', async () => {
    const { code, jeton } = await table(srv);
    for (let i = 0; i < SEUILS.codesRates; i++) await lire(code.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), '198.51.100.9');
    expect((await lire(code, '198.51.100.9')).statusCode).toBe(429);
    expect((await lire(code, '198.51.100.9', jeton)).statusCode).toBe(200);
    expect((await lire(code, '198.51.100.10')).statusCode).toBe(200);
  });
  it('on ne prend pas la place de quelqu’un qui joue, sauf dans la famille', async () => {
    for (const [s, attendu] of [[srv, 409], [famille, 200]] as const) {
      const { code, jeton } = await table(s);
      expect((await s.app.inject({ url: `${PARTIES_API.racine}/${code}/pouls?ici=1`, headers: { ...de('198.51.100.1'), [PLAYER_TOKEN_HEADER]: jeton } })).statusCode).toBe(200);
      const r = await s.app.inject({ method: 'POST', url: `${PARTIES_API.racine}/${code}/prendre`, headers: de('198.51.100.2'), payload: { slot: 'P1' } });
      expect(r.statusCode).toBe(attendu);
    }
  });
});

describe('les pages', () => {
  it('se lisent sans cookie, et n’existent pas chez la famille', async () => {
    for (const url of ['/credits', '/privacy', '/legal', '/robots.txt', '/edition/refus.js']) {
      const r = await srv.app.inject(url);
      expect([url, r.statusCode, setCookies(r)]).toEqual([url, 200, []]);
      expect(r.body).not.toMatch(/\{\{|undefined|lords? of the forez/i);
    }
    expect((await famille.app.inject('/robots.txt')).statusCode).toBe(404);
  });
  it('disent ce qui manque encore à l’éditeur', () => {
    expect(casesVides(editeurDuService({}))).toEqual(['EDITEUR_MODE', 'EDITEUR_COURRIEL', 'HEBERGEUR_ADRESSE']);
    expect(casesVides({ EDITEUR_MODE: 'professionnel', EDITEUR_COURRIEL: 'x' })).toHaveLength(4);
  });
  it('remercient chaque auteur de docs/SONS.md', () => {
    const cites = [...readFileSync(new URL('../../../../docs/SONS.md', import.meta.url), 'utf8').matchAll(/\]\(https:\/\/(?:freesound|opengameart)[^)]*\) — ([^;|]+)/g)].map((m) => m[1]!.trim().replace(/,? .*(?:abrégé|boucle).*/, '')).filter((n) => !n.startsWith('deleted_user'));
    expect([...new Set(cites)].filter((n) => !AUTEURS_DES_SONS.includes(n))).toEqual([]);
  });
  it('le diagnostic se ferme, la santé reste ouverte', async () => {
    expect((await srv.app.inject('/api/diagnostic')).statusCode).toBe(404);
    expect((await srv.app.inject({ url: '/api/diagnostic', headers: clef })).statusCode).toBe(200);
    expect((await srv.app.inject('/health')).json()).toMatchObject({ ok: true, edition: 'publique' });
    expect((await famille.app.inject('/health')).json()).not.toHaveProperty('edition');
  });
});

it('ne démarre pas à moitié réglé', () => {
  const ctx = (publique: boolean, secretDerived: boolean, databaseUrl: string | null) => ({ secretDerived, config: { ...srv.ctx.config, publique, production: true, databaseUrl } });
  expect(() => exigerLesReglages(ctx(true, true, null))).toThrow(/SESSION_SECRET et DATABASE_URL/);
  expect(() => exigerLesReglages(ctx(true, false, 'postgres://x'))).not.toThrow();
  expect(() => exigerLesReglages(ctx(false, true, null))).not.toThrow();
});

/* `ESSAI_PG=postgresql://forez@127.0.0.1:5432/essai` : une base d'essai, sur cette machine seulement */
const PG = /@127\.0\.0\.1:/.test(process.env['ESSAI_PG'] ?? '') ? process.env['ESSAI_PG']! : null;
it.skipIf(PG === null)('le ménage efface ce qui est vieux, et rien d’autre', async () => {
  const s = new PostgresStorage(PG!);
  await s.init();
  const q = (t: string) => s.bassin.query(t);
  await q('TRUNCATE parties, players, joueurs CASCADE');
  const vieux = "now() - interval '200 days'";
  await q(`INSERT INTO parties (code, hote, jeton_hote, setup, statut, engine_version, content_version, map_version, maj_le, terminee_le) VALUES
    ('SALON-VIEUX', 'a', 'j', '{}', 'salon', '1', '1', '9', now() - interval '20 days', null), ('SALON-NEUF', 'a', 'j', '{}', 'salon', '1', '1', '9', now(), null),
    ('FINIE-VIEILLE', 'a', 'j', '{}', 'terminee', '1', '1', '9', now() - interval '70 days', now() - interval '70 days'), ('EN-COURS', 'a', 'j', '{}', 'en_cours', '1', '1', '9', now() - interval '100 days', null)`);
  await q(`INSERT INTO partie_joueurs (code, slot, identite, kind) VALUES ('EN-COURS', 'P1', 'joue', 'humain')`);
  await q(`INSERT INTO players (id, last_seen_at) VALUES ('parti', ${vieux}), ('joue', ${vieux}), ('la', now())`);
  await q(`INSERT INTO joueurs (id, nom, cle, pays, maj_le) VALUES ('n1', 'Parti', 'parti', 'FR', ${vieux}), ('n2', 'Joue', 'joue', 'FR', ${vieux}), ('n3', 'Neuf', 'neuf', 'FR', now())`);
  await q(`INSERT INTO joueur_appareils (identite, joueur) VALUES ('parti', 'n1'), ('joue', 'n2')`);
  await q('DELETE FROM notes');
  await q(`INSERT INTO notes (cle, valeur, updated_at) VALUES ('postes:parti', '[]', ${vieux}), ('postes:joue', '[]', ${vieux}), ('postes:inconnu', '[]', now()), ('clef-des-rappels', '{}', ${vieux})`);
  expect(Number((await q(POIDS)).rows[0].n)).toBeGreaterThanOrEqual(0);
  await faireLeMenage(s.bassin);
  const l = async (t: string) => (await q(t)).rows.map((r) => Object.values(r as object)[0]);
  expect(await l('SELECT code FROM parties ORDER BY 1')).toEqual(['EN-COURS', 'SALON-NEUF']);
  expect(await l('SELECT id FROM players ORDER BY 1')).toEqual(['joue', 'la']);
  expect(await l('SELECT nom FROM joueurs ORDER BY 1')).toEqual(['Joue', 'Neuf']);
  expect(await l('SELECT cle FROM notes ORDER BY 1')).toEqual(['clef-des-rappels', 'postes:inconnu', 'postes:joue']);
  await s.close();
});
