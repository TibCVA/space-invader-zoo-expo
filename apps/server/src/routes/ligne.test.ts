/**
 * La partie en ligne qui dure : ce qui peut arriver entre deux tours joués à
 * des semaines d'intervalle. Le serveur est le vrai, comme dans
 * `parties.test.ts` ; seul l'écoulement du temps est simulé, en reculant une
 * date dans le stockage.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELL_BRIDGE, CELL_PASSABLE, REGLES_DU_JOUR, computePath, type GameState, type WorldMap } from '@auvergne/engine';
import { MAP_VERSION, buildWorld } from '@auvergne/map';
import { CARTE_DU_JOUR, construireMonde } from '@auvergne/map/versions';
import {
  PARTIES_API,
  deserializeState,
  deserializeWorld,
  serializeState,
  serializeWorld,
  type MyPartiesPayload,
  type PartyJoinedPayload,
  type PartyPulsePayload,
  type PartyRematchPayload,
  type PartySalonPayload,
  type PartyStatePayload,
} from '@auvergne/protocol';
import { buildServer, type BuiltServer } from '../server.js';
import { Cousin, TEST_SEED, partieLancee, startTestServer, type PartieLancee } from '../testkit.js';
import { invitation, signerPartage } from '../static.js';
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
    const monde = await construireMonde(CARTE_DU_JOUR, TEST_SEED);
    expect(deserializeWorld(r.body)).toEqual(monde);

    const serre = await thibaut.appel('GET', PARTIES_API.monde(code), undefined, {
      'accept-encoding': 'gzip, deflate, br',
    });
    expect(serre.headers['content-encoding']).toBe('gzip');
    expect(gunzipSync(serre.rawPayload).toString('utf8')).toBe(r.body);
    expect(serre.rawPayload.length).toBeLessThan(7 * monde.cols * monde.rows);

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
        ancien.flags[(heros.at.row + l) * ancien.cols + heros.at.col + c] &= ~(CELL_PASSABLE | CELL_BRIDGE);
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

  it('dit à une page trop ancienne de se recharger, et seulement pour une partie aux règles neuves', async () => {
    const p = await partieLancee(built);
    p.agathe.regles = null;
    const refus = await p.agathe.appel('GET', PARTIES_API.etat(p.code));
    expect(refus.statusCode).toBe(409);
    expect(erreur(refus.body).code).toBe('versions_incompatibles');
    expect(erreur(refus.body).erreur).toContain('Rechargez');
    /* rechargée, elle entre ; et personne d'autre n'a été dérangé */
    p.agathe.regles = REGLES_DU_JOUR;
    expect((await p.agathe.appel('GET', PARTIES_API.etat(p.code))).statusCode).toBe(200);
    expect((await p.thibaut.appel('GET', PARTIES_API.etat(p.code))).statusCode).toBe(200);

    /* une partie commencée sous les règles 4 reste ouverte à la même page */
    await truquer(p.code, (g) => {
      g.regles = 4;
    });
    p.agathe.regles = null;
    expect((await p.agathe.appel('GET', PARTIES_API.etat(p.code))).statusCode).toBe(200);
  });

  it('refuse clairement une vieille partie dont la carte est perdue', async () => {
    const p = await partieLancee(built);
    await rm(join(dossier, 'parties', `${p.code}.monde.gz`), { force: true });
    await truquer(p.code, (_, party) => {
      party.versions.carte = '1.0.0-forez'; // plus personne ne sait la bâtir
    });
    await mettreEnLigne();
    rebrancher(p);

    const refus = await p.thibaut.appel('GET', PARTIES_API.etat(p.code));
    expect(refus.statusCode).toBe(409);
    expect(erreur(refus.body).code).toBe('versions_incompatibles');
    expect(erreur(refus.body).erreur).toContain('carte');
    for (const r of [await p.thibaut.jouer({ type: 'EndTurn' }), await p.thibaut.appel('GET', PARTIES_API.monde(p.code))]) {
      expect(r.statusCode).toBe(409);
      expect(erreur(r.body).code).toBe('versions_incompatibles');
    }

    // Et l'accueil ne la propose plus : « à vous ! » y mènerait à un mur.
    expect((await p.thibaut.appel('GET', PARTIES_API.mesParties)).json<{ parties: unknown[]; monTour: number }>()).toMatchObject({ parties: [], monTour: 0 });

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

describe('deux cartes sur le même serveur', () => {
  const GRANDE = '5.0.0-forez';

  it('une partie de la petite carte, jamais figée, la retrouve même quand la grande est celle du jour', async () => {
    built.ctx.versions.carte = MAP_VERSION;
    const p = await partieLancee(built);
    await rm(join(dossier, 'parties', `${p.code}.monde.gz`), { force: true });
    await mettreEnLigne(GRANDE);
    rebrancher(p);

    expect((await p.thibaut.lire<MyPartiesPayload>(PARTIES_API.mesParties)).parties).toHaveLength(1);
    const etat = await p.thibaut.lire<PartyStatePayload>(PARTIES_API.etat(p.code));
    expect(deserializeState(etat.etat).mapVersion).toBe(MAP_VERSION);
    const monde = deserializeWorld((await p.thibaut.appel('GET', PARTIES_API.monde(p.code))).body);
    expect(monde).toEqual({ ...buildWorld(TEST_SEED), version: MAP_VERSION });

    // Le protocole admet la case ; c'est le moteur qui voit qu'elle n'est pas sur cette carte.
    const heros = deserializeState(etat.etat).players.P1.heroes[0];
    expect((await p.thibaut.jouer({ type: 'MoveHero', hero: heros, to: { col: 150, row: 200 } })).statusCode).toBe(422);
    expect((await p.thibaut.finir()).ok).toBe(true);
  });

  it('une partie neuve prend la grande, s’y joue au-delà de l’ancienne, et la garde si l’on revient en arrière', async () => {
    built.ctx.versions.carte = GRANDE;
    const p = await partieLancee(built);
    const r = await p.thibaut.appel('GET', PARTIES_API.monde(p.code), undefined, { 'accept-encoding': 'gzip' });
    const monde = deserializeWorld(gunzipSync(r.rawPayload).toString('utf8'));
    expect([monde.cols, monde.rows, monde.version]).toEqual([160, 262, GRANDE]);

    let to = { col: 0, row: 0 };
    await truquer(p.code, (s) => {
      const heros = s.heroes[s.players.P1.heroes[0]];
      for (let i = monde.cols * monde.rows - 1; to.row === 0; i--) {
        heros.at = { col: i % monde.cols, row: Math.floor(i / monde.cols) };
        const but = { col: heros.at.col - 1, row: heros.at.row };
        if (heros.at.col > 120 && monde.flags[i] & CELL_PASSABLE && !monde.objectAt[i] && !monde.objectAt[i - 1] && computePath(monde, s, heros, but)) to = but;
      }
    });
    expect(to.row).toBeGreaterThan(183);
    const { P1 } = deserializeState((await stockee(p.code)).etat ?? '').players;

    await mettreEnLigne(MAP_VERSION);
    rebrancher(p);
    const coup = await p.thibaut.jouer({ type: 'MoveHero', hero: P1.heroes[0], to });
    expect(coup.statusCode, coup.body.slice(0, 200)).toBe(200);
    expect(deserializeState((await stockee(p.code)).etat ?? '').heroes[P1.heroes[0]].at).toEqual(to);
    expect((await p.thibaut.finir()).ok).toBe(true);
  });

  it('une partie et une carte dépareillées ne se jouent pas ensemble', async () => {
    const p = await partieLancee(built);
    const autre = [MAP_VERSION, GRANDE].find((v) => v !== CARTE_DU_JOUR)!;
    await built.ctx.storage.putWorld(p.code, gzipSync(serializeWorld(await construireMonde(autre, TEST_SEED))));
    await mettreEnLigne();
    rebrancher(p);
    const refus = await p.thibaut.jouer({ type: 'EndTurn' });
    expect(refus.statusCode).toBe(409);
    expect(erreur(refus.body).erreur).toContain('ne vont pas ensemble');
  });
});

/* ── Passer, confier, reprendre ─────────────────────────────────────────── */

describe('le joueur qu’on attend', () => {
  const vieillir = async (code: string, ms: number): Promise<void> => {
    const p = await stockee(code);
    p.majLe = new Date(Date.now() - ms).toISOString();
    await built.ctx.storage.putParty(p);
  };

  it('on passe son tour tout de suite ; la chronique le dit, et il l’apprend à son retour', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    const r = await agathe.appel('POST', PARTIES_API.passer(code), { slot: 'P1' });
    expect(r.statusCode, r.body).toBe(200);
    expect((JSON.parse(r.body) as PartySalonPayload).activePlayer).toBe('P2');

    // Pour tous, une ligne de chronique ; pour lui seul, l'avis à fermer.
    const chezElle = await agathe.lire<PartyStatePayload>(PARTIES_API.etat(code));
    expect(deserializeState(chezElle.etat).journal.some((l) => l.text.includes('Agathe passe le tour de Thibaut'))).toBe(true);
    expect(chezElle.avis).toBeUndefined();
    const chezLui = await thibaut.lire<PartyStatePayload>(PARTIES_API.etat(code));
    expect(chezLui.avis).toEqual([expect.objectContaining({ quoi: 'passe', par: 'Agathe', jour: 1 })]);
    expect(chezLui.joueurs[0].kind).toBe('humain');

    // Une seconde fois au tour suivant : les deux y sont. Lu, l'avis s'en va.
    await agathe.finir();
    await agathe.appel('POST', PARTIES_API.passer(code), { slot: 'P1' });
    const salon = await thibaut.lire<PartySalonPayload>(PARTIES_API.partie(code));
    expect(salon.avis?.map((a) => a.jour)).toEqual([1, 2]);
    expect((await thibaut.appel('POST', PARTIES_API.vu(code))).statusCode).toBe(204);
    expect((await thibaut.lire<PartySalonPayload>(PARTIES_API.partie(code))).avis).toBeUndefined();

    // Il joue son tour suivant comme si de rien n'était.
    await agathe.finir();
    expect((await thibaut.finir()).ok).toBe(true);
  });

  it('il vient de jouer pendant qu’on lisait l’alerte : personne d’autre n’est passé', async () => {
    const { agathe, thibaut, code } = await partieLancee(built, { ia: 1 });
    await thibaut.finir();
    const seq = (await stockee(code)).seq;
    const trop = await thibaut.appel('POST', PARTIES_API.passer(code), { slot: 'P1' });
    expect(trop.statusCode).toBe(422);
    const tard = await agathe.appel('POST', PARTIES_API.passer(code), { slot: 'P1' });
    expect(tard.statusCode).toBe(422);
    expect(erreur(tard.body).erreur).toContain('Thibaut vient de jouer');
    expect((await stockee(code)).seq).toBe(seq);
    // L'ordinateur ne se passe pas, un inconnu ne décide de rien.
    expect((await agathe.appel('POST', PARTIES_API.passer(code), { slot: 'P3' })).statusCode).toBe(422);
    const curieux = new Cousin(built, () => code);
    expect((await curieux.appel('POST', PARTIES_API.passer(code), { slot: 'P2' })).statusCode).toBe(403);
  });

  it('laisse sa bannière à l’ordinateur, puis la reprend', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    expect((await agathe.appel('POST', PARTIES_API.confier(code), { slot: 'P2' })).statusCode).toBe(422);
    const r = await agathe.appel('POST', PARTIES_API.confier(code), { slot: 'P1' });
    expect(r.statusCode, r.body).toBe(200);
    const salon = JSON.parse(r.body) as PartySalonPayload;
    expect([salon.joueurs[0].kind, salon.joueurs[0].confiee]).toEqual(['ia', true]);
    expect(salon.activePlayer).toBe('P2');

    // Le tour repart de zéro pour Agathe, et Thibaut voit toujours sa partie.
    const chezLui = await thibaut.lire<PartyStatePayload>(PARTIES_API.etat(code));
    expect(chezLui.monSlot).toBe('P1');
    expect(chezLui.avis?.[0]).toMatchObject({ quoi: 'confie', par: 'Agathe' });
    const etat = deserializeState((await stockee(code)).etat ?? '');
    expect(etat.players.P1.kind).toBe('ia');
    expect(etat.journal.some((l) => l.player === null && l.text.includes('Agathe confie la bannière de Thibaut'))).toBe(true);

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

  it('se retrouve par le seul cookie, ou par le seul jeton, dans « mes parties »', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    await agathe.appel('POST', PARTIES_API.confier(code), { slot: 'P1' });
    const jeton = thibaut.jeton!;
    thibaut.jeton = null;
    const mes = await thibaut.lire<MyPartiesPayload>(PARTIES_API.mesParties);
    expect(mes.parties.map((e) => e.code)).toEqual([code]);
    expect((await thibaut.appel('POST', PARTIES_API.reprendre(code))).statusCode).toBe(200);
    // Rien à reprendre deux fois, et la bannière d'Agathe n'a jamais bougé.
    expect((await agathe.appel('POST', PARTIES_API.reprendre(code))).statusCode).toBe(422);

    const ailleurs = new Cousin(built, () => code);
    const r = await ailleurs.appel('POST', PARTIES_API.mesParties, { jetons: { [code]: jeton } });
    expect((JSON.parse(r.body) as MyPartiesPayload).parties.map((e) => e.monNom)).toEqual(['Thibaut']);
    expect((JSON.parse((await ailleurs.appel('POST', PARTIES_API.mesParties, { jetons: { [code]: '0'.repeat(32) } })).body) as MyPartiesPayload).parties).toEqual([]);
  });

  it('publie la date du dernier ordre', async () => {
    const { agathe, code } = await partieLancee(built);
    await vieillir(code, 3_600_000);
    const attendu = (await stockee(code)).majLe;
    expect((await agathe.lire<PartyPulsePayload>(PARTIES_API.pouls(code))).majLe).toBe(attendu);
    expect((await agathe.lire<PartyStatePayload>(PARTIES_API.etat(code))).majLe).toBe(attendu);
  });
});

/* ── Le lien suffit ─────────────────────────────────────────────────────── */

describe('ouvrir le lien quand la partie est lancée', () => {
  const asseoir = async (qui: Cousin, code: string, corps: object): Promise<PartyJoinedPayload> => {
    const r = await qui.appel('POST', PARTIES_API.prendre(code), corps);
    expect(r.statusCode, r.body).toBe(200);
    const lu = JSON.parse(r.body) as PartyJoinedPayload;
    qui.jeton = lu.jeton;
    return lu;
  };

  it('un nouveau venu prend la bannière d’un ordinateur, et joue', async () => {
    const { agathe, thibaut, code } = await partieLancee(built, { ia: 1 });
    const loic = new Cousin(built, () => code);
    const vu = await loic.lire<PartySalonPayload>(PARTIES_API.partie(code));
    expect(vu.monSlot).toBeNull();
    const { salon } = await asseoir(loic, code, { slot: 'P3', nom: 'Loïc' });
    expect(salon.monSlot).toBe('P3');
    expect(salon.joueurs[2]).toMatchObject({ kind: 'humain', nom: 'Loïc', confiee: false });
    await thibaut.finir();
    expect((await agathe.finir()).activePlayer).toBe('P3');
    expect((await loic.finir()).activePlayer).toBe('P1');
    const { etat } = await agathe.lire<PartyStatePayload>(PARTIES_API.etat(code));
    const s = deserializeState(etat);
    expect(s.players.P3).toMatchObject({ kind: 'humain', name: 'Loïc' });
    expect(s.journal.some((l) => l.text.startsWith('Loïc s’assoit à la table'))).toBe(true);
    // Une seule bannière par personne.
    expect((await loic.appel('POST', PARTIES_API.prendre(code), { slot: 'P1' })).statusCode).toBe(422);
  });

  it('un ordre parti juste avant que quelqu’un s’assoie est pris, mais jamais un ordre d’avant le dernier coup', async () => {
    const { agathe, thibaut, code } = await partieLancee(built, { ia: 1 });
    const envoyer = (seqAttendu: number, cle: string): ReturnType<Cousin['appel']> =>
      thibaut.appel('POST', PARTIES_API.commande(code), { commande: { type: 'EndTurn' }, cleIdempotence: cle, seqAttendu });
    const avant = (await stockee(code)).seq;
    const loic = new Cousin(built, () => code);
    await asseoir(loic, code, { slot: 'P3', nom: 'Loïc' });
    expect((await stockee(code)).seq).toBe(avant + 1);
    // Un écran d'avant le lancement, ou en avance sur le serveur, reste refusé.
    expect((await envoyer(avant - 1, 'ordre-trop-vieux-1')).statusCode).toBe(409);
    expect((await envoyer(avant + 2, 'ordre-du-futur-1')).statusCode).toBe(409);
    expect((await envoyer(avant, 'ordre-croise-en-route')).statusCode).toBe(200);
    expect((await agathe.finir()).activePlayer).toBe('P3');
    expect((await loic.finir()).activePlayer).toBe('P1');
    // Le plateau a bougé depuis : ce numéro-là ne vaut plus rien.
    expect((await envoyer(avant + 1, 'ordre-du-tour-passe')).statusCode).toBe(409);
  });

  it('« C’est moi » : un appareil neuf retrouve sa place, l’ancien garde la sienne, et tous le savent', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    const neuf = new Cousin(built, () => code);
    const { slot } = await asseoir(neuf, code, { slot: 'P1' });
    expect(slot).toBe('P1');
    expect((await neuf.lire<PartyStatePayload>(PARTIES_API.etat(code))).monTour).toBe(true);
    expect((await thibaut.lire<PartyStatePayload>(PARTIES_API.etat(code))).monSlot).toBe('P1');
    expect((await neuf.finir()).ok).toBe(true);
    const { etat } = await agathe.lire<PartyStatePayload>(PARTIES_API.etat(code));
    expect(deserializeState(etat).journal.some((l) => l.text === 'Thibaut retrouve sa bannière sur un autre appareil.')).toBe(true);
    // Rouvrir le lien au même endroit ne remplit pas la chronique.
    const seq = (await stockee(code)).seq;
    await asseoir(neuf, code, { slot: 'P1' });
    expect((await stockee(code)).seq).toBe(seq);
  });

  it('partir, puis revenir : la place était gardée au chaud', async () => {
    const { agathe, thibaut, code } = await partieLancee(built);
    await thibaut.appel('POST', PARTIES_API.abandonner(code));
    thibaut.jeton = null;
    expect((await agathe.lire<PartySalonPayload>(PARTIES_API.partie(code))).hote).toBe(true);
    expect((await agathe.finir()).toursIa).toEqual(['P1']);
    await asseoir(thibaut, code, { slot: 'P1', nom: 'Thibaut' });
    const s = deserializeState((await stockee(code)).etat ?? '');
    expect(s.journal.at(-1)?.text).toBe('Thibaut est de retour et reprend sa bannière.');
    expect((await agathe.finir()).activePlayer).toBe('P1');
  });

  it('une maison tombée ne se reprend pas', async () => {
    const { code } = await partieLancee(built, { ia: 1 });
    await truquer(code, (s) => void (s.players.P3.alive = false));
    const loic = new Cousin(built, () => code);
    expect((await loic.lire<PartySalonPayload>(PARTIES_API.partie(code))).joueurs[2].eteinte).toBe(true);
    expect((await loic.appel('POST', PARTIES_API.prendre(code), { slot: 'P3', nom: 'Loïc' })).statusCode).toBe(422);
  });

  it('avant le lancement aussi, un navigateur oublieux retrouve sa place, et l’hôte ses clefs', async () => {
    built.ctx.limiter.hit = () => ({ allowed: true, limit: 0, remaining: 0, retryAfter: 0 });
    let code = '';
    const hote = new Cousin(built, () => code);
    ({ code } = JSON.parse((await hote.appel('POST', PARTIES_API.racine, { bannieres: 2, duree: 'standard', victoire: 'derniere_banniere' })).body) as { code: string });
    await hote.appel('POST', PARTIES_API.rejoindre(code), { slot: 'P1', nom: 'Paul', faction: 'granit', heros: 'thibaut', depart: 'arconsat' });
    const neuf = new Cousin(built, () => code);
    const { salon } = await asseoir(neuf, code, { slot: 'P1' });
    expect([salon.monSlot, salon.hote]).toEqual(['P1', true]);
  });
});

describe('l’aperçu dans la conversation', () => {
  const siege = (o: object): StoredParty['joueurs'][number] => ({ slot: 'P1', kind: 'libre', nom: null, identite: null, ...o }) as never;
  it('dit qui invite et ce qu’il reste, sans rien laisser passer d’un nom farceur', () => {
    const carte = invitation({ code: 'FOREZ-7K2P', hote: 'h', statut: 'salon', joueurs: [siege({ kind: 'humain', nom: 'Loïc', identite: 'x' }), siege({ kind: 'humain', nom: 'Paul "<script>$1', identite: 'h' }), siege({})] });
    expect(carte.titre).toBe('Paul "<script>$1 vous attend dans le Forez');
    expect(carte.texte).toBe('Loïc est déjà de la partie. Il reste une place. Touchez le lien, choisissez votre cousin, jouez. Rien à installer.');
    const page = signerPartage('<meta property="og:title" content="Les Comtes du Forez" /><meta\n property="og:description"\n content="Rien."\n />', carte);
    expect(page).toContain('content="Paul &quot;&lt;script&gt;$1 vous attend dans le Forez"');
    expect(page).toContain('Rien à installer."');
    expect(page).not.toContain('<script>');
  });
  it('est servi à l’adresse du lien, et la page du jeu s’ouvre même si la partie n’existe plus', async () => {
    const srv = await startTestServer({ clientDir: fileURLToPath(new URL('../../../client', import.meta.url)) });
    const { code } = JSON.parse((await srv.call({ method: 'POST', url: PARTIES_API.racine, payload: { bannieres: 3, duree: 'eclair', victoire: 'derniere_banniere' } })).body) as { code: string };
    const lire = async (c: string): Promise<string> => {
      const r = await srv.call({ method: 'GET', url: `/p/${c}`, headers: { accept: '*/*', 'user-agent': 'WhatsApp/2.24' } });
      expect([r.statusCode, String(r.headers['content-type'])]).toEqual([200, 'text/html; charset=utf-8']);
      return r.body;
    };
    expect(await lire(code)).toContain('content="On vous attend dans le Forez"');
    expect(await lire(code.toLowerCase())).toContain('Il reste 3 places.');
    expect(await lire('FOREZ-ZZZZ')).toContain('content="Les Comtes du Forez"');
    await srv.stop();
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

/* ── La revanche ────────────────────────────────────────────────────────── */

describe('la revanche', () => {
  const REVANCHE = (c: string): string => PARTIES_API.revanche(c);

  it('remet la même table, une seule fois, et chacun y a déjà sa place', async () => {
    const { agathe, thibaut, code } = await partieLancee(built, { ia: 1 });
    expect((await agathe.appel('POST', REVANCHE(code))).statusCode).toBeGreaterThanOrEqual(400); // on ne se venge pas d'une partie en cours
    const ancienne = await stockee(code);
    await built.ctx.storage.putParty({ ...ancienne, statut: 'terminee', gagnant: 'P1' });

    const reponse = await thibaut.appel('POST', REVANCHE(code));
    expect(reponse.statusCode).toBe(201);
    const r = reponse.json<PartyRematchPayload>();
    const neuve = await stockee(r.code);
    expect(r.lien.endsWith(`/p/${r.code}`)).toBe(true);
    expect(r.salon).toMatchObject({ statut: 'salon', hote: true, monSlot: 'P1', obstacles: [] });
    const table = (p: StoredParty): unknown[] => p.joueurs.map((s) => [s.slot, s.kind, s.faction, s.heros, s.depart]);
    expect(table(neuve)).toEqual(table(ancienne));
    expect(neuve.setup).toEqual({ ...ancienne.setup, graine: expect.any(Number) as number });
    expect(neuve.setup.graine).not.toBe(ancienne.setup.graine);
    /* une clef neuve : celle de la partie finie n'ouvre pas la suivante */
    expect(neuve.joueurs[0]!.jeton).toBe(r.jeton);
    expect(ancienne.joueurs.map((s) => s.jeton)).not.toContain(r.jeton);

    const d = (await agathe.appel('POST', REVANCHE(code))).json<PartyRematchPayload>();
    expect([d.code, d.salon.monSlot, d.salon.hote]).toEqual([r.code, 'P2', false]);
    expect(d.jeton).toBe(neuve.joueurs[1]!.jeton);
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
