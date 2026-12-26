/**
 * La partie en ligne qui dure : ce qui peut arriver entre deux tours joués à
 * des semaines d'intervalle. Le serveur est le vrai, comme dans
 * `parties.test.ts` ; seul l'écoulement du temps est simulé, en reculant une
 * date dans le stockage.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELL_PASSABLE, type GameState, type WorldMap } from '@auvergne/engine';
import { buildWorld } from '@auvergne/map';
import {
  DELAI_CONFIER_MS,
  PARTIES_API,
  deserializeState,
  deserializeWorld,
  serializeState,
  serializeWorld,
  type MyPartiesPayload,
  type PartyPulsePayload,
  type PartySalonPayload,
  type PartyStatePayload,
} from '@auvergne/protocol';
import { buildServer, type BuiltServer } from '../server.js';
import { Cousin, TEST_SEED, partieLancee, type PartieLancee } from '../testkit.js';
import type { StoredParty } from '../storage/index.js';

let dossier = '';
let built: BuiltServer;

async function demarrer(): Promise<BuiltServer> {
  return await buildServer({
    silent: true,
    production: false,
    databaseUrl: null,
    forceMemoryStorage: false,
    dataDir: dossier,
    clientDirOverride: null,
    commit: 'essai0000',
  });
}

/** Une mise en ligne : le même stockage, un serveur neuf, une autre carte. */
async function mettreEnLigne(carte?: string): Promise<void> {
  await built.app.close();
  built = await demarrer();
  if (carte !== undefined) built.ctx.versions.carte = carte;
}

/** Rebranche les cousins sur le serveur redémarré. */
function rebrancher(p: PartieLancee): void {
  for (const c of [p.thibaut, p.agathe]) Object.assign(c, { built });
}

async function stockee(code: string): Promise<StoredParty> {
  const p = await built.ctx.storage.getParty(code);
  if (p === null) throw new Error('partie absente du stockage');
  return p;
}

/** Réécrit l'état de la partie sans passer par une commande. */
async function truquer(code: string, geste: (s: GameState, p: StoredParty) => void): Promise<void> {
  const p = await stockee(code);
  const s = deserializeState(p.etat ?? '');
  geste(s, p);
  p.etat = serializeState(s);
  await built.ctx.storage.putParty(p);
}

const erreur = (corps: string): { code: string; erreur: string; details?: Record<string, unknown> } =>
  JSON.parse(corps) as { code: string; erreur: string; details?: Record<string, unknown> };

beforeEach(async () => {
  dossier = await mkdtemp(join(tmpdir(), 'forez-ligne-'));
  built = await demarrer();
});

afterEach(async () => {
  await built.app.close();
  await built.ctx.storage.close();
  await rm(dossier, { recursive: true, force: true });
});

/* ── Le monde figé ──────────────────────────────────────────────────────── */

describe('le monde figé avec la partie', () => {
  it('sert la carte du lancement, une fois pour toutes', async () => {
    const { thibaut, code } = await partieLancee(built);

    const r = await thibaut.appel('GET', PARTIES_API.monde(code));
    expect(r.statusCode).toBe(200);
    expect(r.headers['cache-control']).toBe('private, max-age=31536000, immutable');
    expect(deserializeWorld(r.body)).toEqual(buildWorld(TEST_SEED));

    const serre = await thibaut.appel('GET', PARTIES_API.monde(code), undefined, {
      'accept-encoding': 'gzip, deflate, br',
    });
    expect(serre.headers['content-encoding']).toBe('gzip');
    expect(gunzipSync(serre.rawPayload).toString('utf8')).toBe(r.body);
    expect(serre.rawPayload.length).toBeLessThan(150_000);

    // La carte porte le trésor enterré : elle ne se donne qu'aux joueurs.
    thibaut.jeton = '0'.repeat(32);
    expect((await thibaut.appel('GET', PARTIES_API.monde(code))).statusCode).toBe(403);
  });

  it('continue de jouer sur la carte du lancement après une mise en ligne', async () => {
    const p = await partieLancee(built);
    const depart = deserializeState((await stockee(p.code)).etat ?? '');
    const heros = depart.heroes[depart.players.P1.heroes[0]];

    // Sur la carte d'origine, le héros de Thibaut est emmuré ; la carte que
    // reconstruirait le serveur d'aujourd'hui, elle, le laisserait passer.
    const ancien: WorldMap = deserializeWorld(
      (await p.thibaut.appel('GET', PARTIES_API.monde(p.code))).body,
    );
    for (let l = -1; l <= 1; l++) {
      for (let c = -1; c <= 1; c++) {
        if (l === 0 && c === 0) continue;
        ancien.flags[(heros.at.row + l) * ancien.cols + heros.at.col + c] &= ~CELL_PASSABLE;
      }
    }
    await built.ctx.storage.putWorld(p.code, gzipSync(serializeWorld(ancien)));

    await mettreEnLigne('9.9.9-ailleurs');
    rebrancher(p);

    const etat = await p.thibaut.appel('GET', PARTIES_API.etat(p.code));
    expect(etat.statusCode).toBe(200);
    const pas = { type: 'MoveHero', hero: heros.uid, to: { col: heros.at.col, row: heros.at.row + 3 } } as const;
    const refus = await p.thibaut.jouer(pas);
    expect(refus.statusCode).toBe(422);
    expect((await p.thibaut.finir()).ok).toBe(true);
  });

  it('refuse clairement une vieille partie dont la carte est perdue', async () => {
    const p = await partieLancee(built);
    await rm(join(dossier, 'parties', `${p.code}.monde.gz`), { force: true });
    await mettreEnLigne('9.9.9-ailleurs');
    rebrancher(p);

    const refus = await p.thibaut.appel('GET', PARTIES_API.etat(p.code));
    expect(refus.statusCode).toBe(409);
    expect(erreur(refus.body).code).toBe('versions_incompatibles');
    expect(erreur(refus.body).erreur).toContain('carte');
    for (const r of [await p.thibaut.jouer({ type: 'EndTurn' }), await p.thibaut.appel('GET', PARTIES_API.monde(p.code))]) {
      expect(r.statusCode).toBe(409);
      expect(erreur(r.body).code).toBe('versions_incompatibles');
    }

    // On peut toujours s'en aller.
    expect((await p.thibaut.appel('POST', PARTIES_API.abandonner(p.code))).statusCode).toBe(200);
  });

  it('fige à la première visite une partie lancée avant le gel des cartes', async () => {
    const p = await partieLancee(built);
    await rm(join(dossier, 'parties', `${p.code}.monde.gz`), { force: true });
    await mettreEnLigne();
    rebrancher(p);
    expect((await p.thibaut.appel('GET', PARTIES_API.etat(p.code))).statusCode).toBe(200);

    await mettreEnLigne('9.9.9-ailleurs');
    rebrancher(p);
    expect((await p.thibaut.finir()).ok).toBe(true);
  });
});

/* ── Confier, reprendre ─────────────────────────────────────────────────── */

describe('le cousin qui tarde', () => {
  const vieillir = async (code: string, ms: number): Promise<void> => {
    const p = await stockee(code);
    p.majLe = new Date(Date.now() - ms).toISOString();
    await built.ctx.storage.putParty(p);
  };

  it('ne se remplace pas avant quarante-huit heures', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    const refus = await agathe.appel('POST', PARTIES_API.confier(code));
    expect(refus.statusCode).toBe(409);
    expect(erreur(refus.body).code).toBe('trop_tot');
    expect(erreur(refus.body).erreur).toContain('48');

    // Après deux jours, on ne se confie pas soi-même par mégarde.
    await vieillir(code, DELAI_CONFIER_MS + 1000);
    expect((await thibaut.appel('POST', PARTIES_API.confier(code))).statusCode).toBe(422);
    const seq = (await stockee(code)).seq;
    expect(seq).toBe((await agathe.lire<PartyPulsePayload>(PARTIES_API.pouls(code))).seq);
  });

  it('laisse sa bannière à l’ordinateur, puis la reprend', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    await vieillir(code, DELAI_CONFIER_MS + 1000);

    const r = await agathe.appel('POST', PARTIES_API.confier(code));
    expect(r.statusCode).toBe(200);
    const salon = JSON.parse(r.body) as PartySalonPayload;
    const siege = salon.joueurs[0];
    expect([siege.kind, siege.confiee]).toEqual(['ia', true]);
    expect(salon.activePlayer).toBe('P2');

    // Le tour repart de zéro pour Agathe, et Thibaut voit toujours sa partie.
    const chezLui = await thibaut.lire<PartyStatePayload>(PARTIES_API.etat(code));
    expect(chezLui.monSlot).toBe('P1');
    expect(Date.now() - Date.parse(chezLui.majLe ?? '')).toBeLessThan(60_000);
    const etat = deserializeState((await stockee(code)).etat ?? '');
    expect(etat.players.P1.kind).toBe('ia');
    expect(etat.journal.some((l) => l.player === null && l.text.includes('Thibaut se fait attendre'))).toBe(true);

    // Tant qu'il n'est pas revenu, l'ordinateur joue pour lui.
    const tour = await agathe.finir();
    expect(tour.toursIa).toEqual(['P1']);
    expect(tour.activePlayer).toBe('P2');

    const majLe = (await stockee(code)).majLe;
    const reprise = await thibaut.appel('POST', PARTIES_API.reprendre(code));
    expect(reprise.statusCode).toBe(200);
    const apres = JSON.parse(reprise.body) as PartySalonPayload;
    expect([apres.joueurs[0].kind, apres.joueurs[0].confiee]).toEqual(['humain', false]);
    // Revenir n'est pas jouer : l'attente d'Agathe ne repart pas de zéro.
    expect((await stockee(code)).majLe).toBe(majLe);

    const suite = await agathe.finir();
    expect(suite.toursIa).toEqual([]);
    expect(suite.activePlayer).toBe('P1');
    expect((await thibaut.finir()).ok).toBe(true);
  });

  it('se retrouve par le seul cookie, et dans « mes parties »', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    await vieillir(code, DELAI_CONFIER_MS + 1000);
    await agathe.appel('POST', PARTIES_API.confier(code));
    thibaut.jeton = null;
    const mes = await thibaut.lire<{ parties: { code: string }[] }>(PARTIES_API.mesParties);
    expect(mes.parties.map((e) => e.code)).toEqual([code]);
    expect((await thibaut.appel('POST', PARTIES_API.reprendre(code))).statusCode).toBe(200);
    // Rien à reprendre deux fois, et la bannière d'Agathe n'a jamais bougé.
    expect((await agathe.appel('POST', PARTIES_API.reprendre(code))).statusCode).toBe(422);
  });

  it('publie la date du dernier ordre', async () => {
    const { agathe, code } = await partieLancee(built);
    await vieillir(code, 3_600_000);
    const attendu = (await stockee(code)).majLe;
    expect((await agathe.lire<PartyPulsePayload>(PARTIES_API.pouls(code))).majLe).toBe(attendu);
    expect((await agathe.lire<PartyStatePayload>(PARTIES_API.etat(code))).majLe).toBe(attendu);
  });
});

/* ── Changer d'appareil ─────────────────────────────────────────────────── */

describe('le même cousin sur un autre appareil', () => {
  const mes = async (c: Cousin): Promise<string[]> =>
    (await c.lire<MyPartiesPayload>(PARTIES_API.mesParties)).parties.map((e) => `${e.code} ${e.monSlot}${e.monTour ? ' à vous' : ''}`);
  /** Un navigateur neuf, qui n'a pour lui que la clef du lien privé. */
  const ouvrirLeLien = async (de: Cousin, code: string, route = PARTIES_API.etat(code)): Promise<Cousin> => {
    const c = new Cousin(built, () => code);
    c.jeton = de.jeton;
    expect((await c.appel('GET', route)).statusCode).toBe(200);
    return c;
  };

  it('y retrouve sa partie dans la liste, sans la perdre sur le premier', async () => {
    const { thibaut, code } = await partieLancee(built);
    const avant = await stockee(code);
    for (const route of [PARTIES_API.partie(code), PARTIES_API.etat(code)]) {
      const telephone = await ouvrirLeLien(thibaut, code, route);
      expect(await mes(telephone)).toEqual([`${code} P1 à vous`]);
      // Le stockage local s'efface tout seul au bout de sept jours sur iPhone : reste le cookie.
      telephone.jeton = null;
      expect((await telephone.appel('GET', PARTIES_API.etat(code))).statusCode).toBe(200);
    }
    expect(await mes(thibaut)).toEqual([`${code} P1 à vous`]);
    // Ouvrir un lien n'est pas jouer.
    const apres = await stockee(code);
    expect([apres.seq, apres.majLe]).toEqual([avant.seq, avant.majLe]);
  });

  it('tient la bannière du dernier lien ouvert', async () => {
    const { thibaut, agathe, code } = await partieLancee(built);
    const tablette = await ouvrirLeLien(thibaut, code);
    tablette.jeton = agathe.jeton;
    await tablette.appel('GET', PARTIES_API.etat(code));
    expect(await mes(tablette)).toEqual([`${code} P2`]);
  });

  it('n’a plus rien à y voir une fois la bannière rendue', async () => {
    const { thibaut, code } = await partieLancee(built);
    const telephone = await ouvrirLeLien(thibaut, code);
    await thibaut.appel('POST', PARTIES_API.abandonner(code));
    telephone.jeton = null;
    expect(await mes(telephone)).toEqual([]);
    expect((await telephone.appel('GET', PARTIES_API.etat(code))).statusCode).toBe(403);
  });

  it('ne laisse pas gonfler la liste quand un navigateur refuse les cookies', async () => {
    const { thibaut, code } = await partieLancee(built);
    for (let i = 0; i < 60; i++) await ouvrirLeLien(thibaut, code, PARTIES_API.partie(code));
    expect(Object.keys((await stockee(code)).appareils ?? {}).length).toBe(50);
  });
});

/* ── La fin ─────────────────────────────────────────────────────────────── */

describe('quand il n’y a plus de cousin en lice', () => {
  /** Une bannière sans cité ni héros : le moteur l'élimine au prochain contrôle. */
  const ruiner = (s: GameState, id: 'P1' | 'P2'): void => {
    for (const uid of s.players[id].towns) s.towns[uid].owner = null;
    for (const uid of s.players[id].heroes) delete s.heroes[uid];
    s.players[id].towns = [];
    s.players[id].heroes = [];
  };

  it('la partie se termine, et l’ordinateur l’emporte', async () => {
    const { agathe, thibaut, code } = await partieLancee(built, { ia: 2 });
    await truquer(code, (s) => {
      ruiner(s, 'P2');
    });
    const reddition = await thibaut.jouer({ type: 'Surrender' });
    expect(reddition.statusCode).toBe(200);

    const p = await stockee(code);
    expect(p.statut).toBe('terminee');
    expect(['P3', 'P4']).toContain(p.gagnant);
    expect(p.termineeLe).not.toBeNull();

    const vue = await agathe.lire<PartyStatePayload>(PARTIES_API.etat(code));
    const etat = deserializeState(vue.etat);
    expect([vue.statut, etat.phase, etat.combat]).toEqual(['terminee', 'termine', null]);
    expect(etat.winner).toBe(p.gagnant);
    expect(etat.endReason).toBeTruthy();
    expect(etat.journal.at(-1)).toMatchObject({ player: null, text: etat.endReason });
  });

  it('se termine aussi quand tout le monde est parti', async () => {
    const { agathe, thibaut, code } = await partieLancee(built, { ia: 1 });
    await thibaut.appel('POST', PARTIES_API.abandonner(code));
    expect((await stockee(code)).statut).toBe('en_cours');
    await agathe.appel('POST', PARTIES_API.abandonner(code));
    expect((await stockee(code)).statut).toBe('terminee');
  });
});

/* ── Le pouls ───────────────────────────────────────────────────────────── */

describe('le pouls', () => {
  it('ne relit jamais la partie entière', async () => {
    const { agathe, code } = await partieLancee(built);
    const lecture = vi.spyOn(built.ctx.storage, 'getParty');
    const r = await agathe.appel('GET', PARTIES_API.pouls(code));
    expect(JSON.parse(r.body)).toMatchObject({ seq: 3, activePlayer: 'P1' });
    expect(lecture).not.toHaveBeenCalled();
    expect((await agathe.appel('GET', PARTIES_API.pouls('FOREZ-2222'))).statusCode).toBe(404);
  });
});
