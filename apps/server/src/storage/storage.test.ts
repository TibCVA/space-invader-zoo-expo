/**
 * Stockage : politique d'emplacements, repli automatique, et conformité des
 * trois implémentations au même contrat.
 *
 * `MemoryStorage` et `FileStorage` sont soumis à la **même** batterie de
 * tests : c'est la seule façon de garantir qu'une bascule PostgreSQL →
 * fichier → mémoire ne change pas le comportement observé par le joueur.
 * `PostgresStorage` passe la même batterie dès qu'on lui prête une base LOCALE,
 * qui sera vidée : `ESSAI_PG=postgresql://forez@127.0.0.1:5432/essai npx vitest run apps/server/src/storage`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import {
  AUTOSAVE_SLOTS,
  MANUAL_SLOTS,
  MAX_IDENTITY_BYTES,
  MAX_SAVE_BYTES,
  defaultProfile,
  type SaveSlot,
} from '@auvergne/protocol';
import {
  createStorage,
  emptySeat,
  formatOctets,
  planSlotWrite,
  scrubSecrets,
  sortSlots,
  usageOf,
  type SaveMeta,
  type Storage,
  type StoredParty,
  type StoredSave,
} from './index.js';
import { MemoryStorage } from './memory.js';
import { FileStorage } from './file.js';
import { PostgresStorage } from './postgres.js';
import { testSetup } from '../testkit.js';

const NOW = '2026-08-17T09:00:00.000Z';

function slot(over: Partial<SaveSlot> = {}): SaveSlot {
  return {
    id: 'emplacement-1',
    name: 'Marche du Forez',
    turn: 12,
    week: 2,
    players: [{ name: 'Granit', faction: 'granit', color: '#8C2230' }],
    createdAt: NOW,
    updatedAt: NOW,
    autosave: false,
    hash: '5631d03501bfb659',
    ...over,
  };
}

function meta(over: Partial<SaveSlot> = {}, bytes = 1000): SaveMeta {
  return {
    slot: slot(over),
    versions: { moteur: '1.0.0', contenu: '1.0.0', carte: '1.0.0' },
    bytes,
  };
}

function stored(over: Partial<SaveSlot> = {}, bytes = 1000): StoredSave {
  return {
    ...meta(over, bytes),
    setup: testSetup(),
    state: '{"engineVersion":"1.0.0-noyau"}',
    commands: [{ type: 'EndTurn' }],
  };
}

/**
 * L'ordre des clefs est volontairement anti-alphabétique : `etat` doit
 * ressortir du stockage **octet pour octet**, sans quoi le hash de la partie
 * ne serait plus vérifiable (cf. l'en-tête de `storage/parties.ts`).
 */
const ETAT_TEXTE = '{"zebre":1,"alpha":2}';

/** Une partie en ligne complète : hôte sans bannière, un cousin installé. */
function partieStockee(): StoredParty {
  return {
    code: 'FOREZ-7K2P',
    hote: IDENTITE,
    jetonHote: '0'.repeat(32),
    setup: { bannieres: 2, duree: 'standard', victoire: 'couronne', graine: 20260818 },
    statut: 'salon',
    seq: 3,
    seqJeu: 2,
    revanche: 'FOREZ-9Z9Z',
    activePlayer: null,
    versions: { moteur: '1.0.0', contenu: '1.0.0', carte: '1.0.0' },
    joueurs: [
      {
        ...emptySeat('P1'),
        jeton: 'a'.repeat(32),
        identite: AUTRE,
        nom: 'Jean',
        faction: 'ermitage',
        heros: 'agathe',
        avatar: 'agathe',
        depart: 'renaudie',
        kind: 'humain',
        pret: true,
        dernierVuLe: NOW,
      },
      emptySeat('P2'),
    ],
    etat: ETAT_TEXTE,
    hash: '5631d03501bfb659',
    instantanes: [{ seq: 3, etat: ETAT_TEXTE, hash: '5631d03501bfb659', creeLe: NOW }],
    commandes: [
      {
        seq: 3,
        joueur: 'P1',
        commande: { type: 'EndTurn' },
        cleIdempotence: 'cle-de-jean-1',
        appliqueLe: NOW,
        ok: true,
        erreur: null,
        journal: ['Jean lève le camp.'],
        toursIa: [],
      },
    ],
    creeLe: NOW,
    majLe: NOW,
    termineeLe: null,
    gagnant: null,
  };
}

/* ── Politique d'emplacements ───────────────────────────────────────────── */

describe('planSlotWrite', () => {
  it('accepte un premier emplacement manuel', () => {
    const plan = planSlotWrite([], 'a', false, 1000);
    expect(plan).toEqual({ ok: true, remplace: false, evince: null });
  });

  it('accepte la mise à jour d’un emplacement existant', () => {
    const plan = planSlotWrite([meta({ id: 'a' })], 'a', false, 2000);
    expect(plan.ok && plan.remplace).toBe(true);
  });

  it('refuse le treizième emplacement manuel, en français', () => {
    const existants = Array.from({ length: MANUAL_SLOTS }, (_, i) => meta({ id: `m${i}` }));
    const plan = planSlotWrite(existants, 'm-neuf', false, 1000);
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.code).toBe('emplacements_pleins');
      expect(plan.message).toContain('12 emplacements manuels');
      expect(plan.message).toMatch(/Supprimez/);
    }
  });

  it('évince la plus ancienne des sauvegardes automatiques', () => {
    const existants = [
      meta({ id: 'auto-a', autosave: true, updatedAt: '2026-08-17T08:00:00.000Z' }),
      meta({ id: 'auto-b', autosave: true, updatedAt: '2026-08-17T09:00:00.000Z' }),
      meta({ id: 'auto-c', autosave: true, updatedAt: '2026-08-17T10:00:00.000Z' }),
    ];
    const plan = planSlotWrite(existants, 'auto-d', true, 1000);
    expect(plan.ok && plan.evince).toBe('auto-a');
  });

  it('n’évince rien tant que les trois emplacements ne sont pas pris', () => {
    const existants = [meta({ id: 'auto-a', autosave: true })];
    const plan = planSlotWrite(existants, 'auto-b', true, 1000);
    expect(plan.ok && plan.evince).toBeNull();
    expect(AUTOSAVE_SLOTS).toBe(3);
  });

  it('refuse une sauvegarde au-delà de 24 Mo', () => {
    const plan = planSlotWrite([], 'a', false, MAX_SAVE_BYTES + 1);
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.code).toBe('charge_trop_lourde');
      expect(plan.message).toContain('24 Mo');
    }
  });

  it('refuse un dépassement du quota de 200 Mo par identité', () => {
    const gros = Math.floor(MAX_IDENTITY_BYTES / 4);
    const existants = [
      meta({ id: 'a' }, gros),
      meta({ id: 'b' }, gros),
      meta({ id: 'c' }, gros),
      meta({ id: 'd' }, gros),
    ];
    const plan = planSlotWrite(existants, 'e', false, 1024);
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.code).toBe('quota_depasse');
      expect(plan.message).toContain('Mo');
    }
  });

  it('tient compte de la place libérée par la rotation automatique', () => {
    // Sept parties manuelles volumineuses + trois automatiques frôlent les
    // 200 Mo : une quatrième automatique ne passe que parce que la rotation
    // libère la plus ancienne.
    const manuel = 24_000_000;
    const auto = 13_000_000;
    const existants = [
      ...Array.from({ length: 7 }, (_, i) => meta({ id: `m${i}` }, manuel)),
      meta({ id: 'auto-a', autosave: true, updatedAt: '2026-08-17T08:00:00.000Z' }, auto),
      meta({ id: 'auto-b', autosave: true, updatedAt: '2026-08-17T09:00:00.000Z' }, auto),
      meta({ id: 'auto-c', autosave: true, updatedAt: '2026-08-17T10:00:00.000Z' }, auto),
    ];
    const totalActuel = 7 * manuel + 3 * auto;
    expect(totalActuel).toBeLessThan(MAX_IDENTITY_BYTES);
    expect(totalActuel + auto).toBeGreaterThan(MAX_IDENTITY_BYTES);

    const plan = planSlotWrite(existants, 'auto-d', true, auto);
    expect(plan.ok).toBe(true);
    expect(plan.ok && plan.evince).toBe('auto-a');
  });
});

describe('aides', () => {
  it('met en forme les octets en français', () => {
    expect(formatOctets(512)).toBe('512 octets');
    expect(formatOctets(2048)).toBe('2 Ko');
    expect(formatOctets(24 * 1024 * 1024)).toContain('Mo');
  });

  it('classe les manuels avant les automatiques, du plus récent au plus ancien', () => {
    const items = [
      meta({ id: 'auto', autosave: true, updatedAt: '2026-08-17T12:00:00.000Z' }),
      meta({ id: 'vieux', updatedAt: '2026-08-16T12:00:00.000Z' }),
      meta({ id: 'recent', updatedAt: '2026-08-17T11:00:00.000Z' }),
    ];
    expect(sortSlots(items).map((m) => m.slot.id)).toEqual(['recent', 'vieux', 'auto']);
  });

  it('additionne la consommation', () => {
    const usage = usageOf([meta({ id: 'a' }, 10), meta({ id: 'b', autosave: true }, 32)]);
    expect(usage).toEqual({ bytes: 42, manuels: 1, automatiques: 1 });
  });

  it('masque les chaînes de connexion dans un message d’erreur', () => {
    const brut = 'connect ECONNREFUSED postgres://user:motdepasse@10.0.0.4:5432/forez';
    expect(scrubSecrets(brut)).not.toContain('motdepasse');
    expect(scrubSecrets(brut)).toContain('connexion masquée');
    expect(scrubSecrets('password: hunter2')).toContain('«masqué»');
  });
});

/* ── Contrat commun aux implémentations ─────────────────────────────────── */

const IDENTITE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const AUTRE = 'ffffffffffffffffffffffffffffffff';

function contratDeStockage(nom: string, fabrique: () => Promise<Storage>): void {
  describe(`contrat — ${nom}`, () => {
    let storage: Storage;

    beforeEach(async () => {
      storage = await fabrique();
      await storage.init();
    });

    afterEach(async () => {
      await storage.close();
    });

    it('rend une liste vide pour une identité inconnue', async () => {
      expect(await storage.listSaves(IDENTITE)).toEqual([]);
      expect(await storage.listMeta(IDENTITE)).toEqual([]);
      expect(await storage.getSave(IDENTITE, 'inconnue')).toBeNull();
      expect(await storage.getProfile(IDENTITE)).toBeNull();
    });

    it('écrit puis relit une sauvegarde à l’identique', async () => {
      const save = stored({ id: 'partie-1' }, 4242);
      await storage.putSave(IDENTITE, save);
      const relu = await storage.getSave(IDENTITE, 'partie-1');
      expect(relu).not.toBeNull();
      expect(relu?.slot).toEqual(save.slot);
      expect(relu?.state).toBe(save.state);
      expect(relu?.commands).toEqual(save.commands);
      expect(relu?.bytes).toBe(4242);
      expect(relu?.versions).toEqual(save.versions);
    });

    it('liste les descripteurs sans charger les états', async () => {
      await storage.putSave(IDENTITE, stored({ id: 'a' }, 100));
      await storage.putSave(IDENTITE, stored({ id: 'b', autosave: true }, 200));
      const metas = await storage.listMeta(IDENTITE);
      expect(metas.map((m) => m.slot.id)).toEqual(['a', 'b']);
      expect(usageOf(metas)).toEqual({ bytes: 300, manuels: 1, automatiques: 1 });
    });

    it('remplace une sauvegarde sans en créer une seconde', async () => {
      await storage.putSave(IDENTITE, stored({ id: 'a', name: 'Un' }));
      await storage.putSave(IDENTITE, stored({ id: 'a', name: 'Deux' }));
      const liste = await storage.listSaves(IDENTITE);
      expect(liste).toHaveLength(1);
      expect(liste[0].name).toBe('Deux');
    });

    it('supprime, puis signale l’absence', async () => {
      await storage.putSave(IDENTITE, stored({ id: 'a' }));
      expect(await storage.deleteSave(IDENTITE, 'a')).toBe(true);
      expect(await storage.deleteSave(IDENTITE, 'a')).toBe(false);
      expect(await storage.getSave(IDENTITE, 'a')).toBeNull();
    });

    it('renomme et met à jour l’horodatage', async () => {
      await storage.putSave(IDENTITE, stored({ id: 'a', name: 'Avant' }));
      const renomme = await storage.renameSave(IDENTITE, 'a', 'Après');
      expect(renomme?.name).toBe('Après');
      expect((await storage.getSave(IDENTITE, 'a'))?.slot.name).toBe('Après');
      expect(await storage.renameSave(IDENTITE, 'absent', 'X')).toBeNull();
    });

    it('isole strictement deux identités', async () => {
      await storage.putSave(IDENTITE, stored({ id: 'a' }));
      expect(await storage.listSaves(AUTRE)).toEqual([]);
      expect(await storage.getSave(AUTRE, 'a')).toBeNull();
      expect(await storage.deleteSave(AUTRE, 'a')).toBe(false);
      expect(await storage.getSave(IDENTITE, 'a')).not.toBeNull();
    });

    it('conserve un profil', async () => {
      const profil = defaultProfile(NOW);
      await storage.putProfile(IDENTITE, profil);
      expect(await storage.getProfile(IDENTITE)).toEqual(profil);
      expect(await storage.getProfile(AUTRE)).toBeNull();
    });

    it('garde ses petits papiers, et les remplace', async () => {
      expect(await storage.getNote(`postes:${IDENTITE}`)).toBeNull();
      await storage.putNote(`postes:${IDENTITE}`, ['a']);
      await storage.putNote(`postes:${IDENTITE}`, ['a', 'b']);
      expect(await storage.getNote(`postes:${IDENTITE}`)).toEqual(['a', 'b']);
      expect(await storage.getNote(`postes:${AUTRE}`)).toBeNull();
    });

    it('conserve un replay', async () => {
      await storage.putReplay(IDENTITE, {
        id: 'replay-1',
        saveId: 'a',
        setup: testSetup(),
        commands: [{ type: 'EndTurn' }],
        finalHash: '5631d03501bfb659',
        createdAt: NOW,
      });
      const replays = await storage.listReplays(IDENTITE);
      expect(replays).toHaveLength(1);
      expect(replays[0].finalHash).toBe('5631d03501bfb659');
      expect(await storage.listReplays(AUTRE)).toEqual([]);
    });

    it('compte les identités et les sauvegardes', async () => {
      await storage.putSave(IDENTITE, stored({ id: 'a' }));
      await storage.putSave(AUTRE, stored({ id: 'b' }));
      const stats = await storage.stats();
      expect(stats.identites).toBeGreaterThanOrEqual(2);
      expect(stats.sauvegardes).toBe(2);
    });

    it('ne partage jamais de référence mutable avec l’appelant', async () => {
      const save = stored({ id: 'a', name: 'Original' });
      await storage.putSave(IDENTITE, save);
      save.slot.name = 'Modifié après coup';
      expect((await storage.getSave(IDENTITE, 'a'))?.slot.name).toBe('Original');
    });

    /* ── Parties en ligne ─────────────────────────────────────────────── */

    it('écrit puis relit une partie en ligne à l’identique', async () => {
      const partie = partieStockee();
      await storage.createParty(partie);

      const relue = await storage.getParty('FOREZ-7K2P');
      expect(relue).not.toBeNull();
      expect(relue?.hote).toBe(IDENTITE);
      expect(relue?.setup).toEqual(partie.setup);
      expect(relue?.joueurs).toHaveLength(2);
      // `etat` est du texte, pas du JSON réordonné : le hash doit rester
      // vérifiable octet pour octet.
      expect(relue?.etat).toBe(partie.etat);
      expect(relue?.hash).toBe(partie.hash);
      expect(relue?.instantanes[0]?.etat).toBe(partie.etat);
      expect(relue?.commandes[0]?.cleIdempotence).toBe('cle-de-jean-1');
      expect(await storage.getParty('FOREZ-0000')).toBeNull();
    });

    it('garde ce qu’un absent apprendra à son retour', async () => {
      const partie = partieStockee();
      partie.joueurs[0]!.avis = [{ quoi: 'passe', par: 'Paul', jour: 3, le: NOW }];
      await storage.createParty(partie);
      expect((await storage.getParty('FOREZ-7K2P'))?.joueurs[0]?.avis).toEqual(partie.joueurs[0]!.avis);
      partie.joueurs[0]!.avis = [];
      await storage.putParty(partie);
      expect((await storage.getParty('FOREZ-7K2P'))?.joueurs[0]?.avis ?? []).toEqual([]);
    });

    it('refuse deux parties sous le même code', async () => {
      await storage.createParty(partieStockee());
      await expect(storage.createParty(partieStockee())).rejects.toThrow();
    });

    it('remplace une partie existante et fait avancer le `seq`', async () => {
      const partie = partieStockee();
      await storage.createParty(partie);

      partie.seq = 4;
      partie.statut = 'en_cours';
      partie.activePlayer = 'P2';
      partie.commandes.push({
        seq: 4,
        joueur: 'P1',
        commande: { type: 'EndTurn' },
        cleIdempotence: 'cle-de-thibaut-2',
        appliqueLe: NOW,
        ok: true,
        erreur: null,
        journal: ['Thibaut passe la main.'],
        toursIa: [],
      });
      await storage.putParty(partie);

      const relue = await storage.getParty('FOREZ-7K2P');
      expect(relue?.seq).toBe(4);
      expect(relue?.statut).toBe('en_cours');
      expect(relue?.activePlayer).toBe('P2');
      expect(relue?.commandes).toHaveLength(2);
      expect(await storage.countParties()).toBe(1);
    });

    it('rend le pouls d’une partie, à jour après chaque écriture', async () => {
      const partie = partieStockee();
      await storage.createParty(partie);
      expect(await storage.getPulse('FOREZ-7K2P')).toEqual({ seq: 3, activePlayer: null, majLe: NOW });
      await storage.putParty({ ...partie, seq: 4, activePlayer: 'P2' });
      expect(await storage.getPulse('FOREZ-7K2P')).toEqual({ seq: 4, activePlayer: 'P2', majLe: NOW });
      expect(await storage.getPulse('FOREZ-0000')).toBeNull();
    });

    it('garde le monde d’une partie, octet pour octet', async () => {
      await storage.createParty(partieStockee());
      expect(await storage.getWorld('FOREZ-7K2P')).toBeNull();
      const monde = Uint8Array.from({ length: 512 }, (_, i) => i % 256);
      await storage.putWorld('FOREZ-7K2P', monde);
      expect([...((await storage.getWorld('FOREZ-7K2P')) ?? [])]).toEqual([...monde]);
      // Le monde n'est pas une partie : il ne compte pas, et ne se liste pas.
      expect(await storage.countParties()).toBe(1);
      expect(await storage.listPartiesOf(IDENTITE)).toHaveLength(1);
    });

    it('retrouve les parties d’une identité, par bannière ou par hôte', async () => {
      await storage.createParty(partieStockee());

      // L'hôte n'a pas pris de bannière ; l'autre cousin tient la sienne.
      expect((await storage.listPartiesOf(IDENTITE)).map((p) => p.code)).toEqual(['FOREZ-7K2P']);
      expect((await storage.listPartiesOf(AUTRE)).map((p) => p.code)).toEqual(['FOREZ-7K2P']);
      expect(await storage.listPartiesOf('f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0')).toEqual([]);
    });

    it('retrouve aussi la partie d’un second appareil, et l’oublie quand il n’y est plus', async () => {
      const telephone = 'f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0';
      await storage.createParty(partieStockee());
      await storage.putParty({ ...partieStockee(), appareils: { [telephone]: 'P1' } });
      expect((await storage.listPartiesOf(telephone)).map((p) => p.appareils)).toEqual([{ [telephone]: 'P1' }]);
      await storage.putParty({ ...partieStockee(), appareils: {} });
      expect(await storage.listPartiesOf(telephone)).toEqual([]);
    });

    it('garde un nom par joueur, ses appareils et ses parties comptées', async () => {
      const PC = 'c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0c0';
      const j = (id: string, nom: string, pays = 'FR', jour = '01') => ({ id, nom, pays, creeLe: `2027-01-${jour}T10:00:00.000Z` });
      const r = (joueur: string, partie: string, points: number, victoire = false) => ({ joueur, partie, points, victoire, rang: victoire ? 1 : 2, maisons: 3, finieLe: '2027-01-02T10:00:00.000Z' });
      expect(await storage.getJoueur(IDENTITE)).toBeNull();
      expect(await storage.putJoueur(IDENTITE, j('a', 'Loïc'))).toBe(true);
      expect(await storage.putJoueur(AUTRE, j('b', 'LOIC', 'BE', '02'))).toBe(false); // le même nom, à l'accent près
      expect(await storage.getJoueur(AUTRE)).toBeNull();
      expect(await storage.putJoueur(AUTRE, j('b', 'Agathe', 'BE', '02'))).toBe(true);
      expect(await storage.getJoueur(AUTRE)).toEqual(j('b', 'Agathe', 'BE', '02'));
      expect(await storage.listClassement()).toEqual([]); // inscrit n'est pas classé

      await storage.putResultat(r('a', 'solo:1', 40));
      await storage.putResultat(r('a', 'solo:1', 20)); // moins bien rejouée : sans effet
      await storage.putResultat(r('b', 'solo:1', 80, true));
      await storage.putResultat(r('personne', 'solo:1', 999, true)); // un joueur effacé ne revient pas
      expect(await storage.listClassement()).toEqual([
        { joueur: 'b', nom: 'Agathe', pays: 'BE', points: 80, victoires: 1, parties: 1 },
        { joueur: 'a', nom: 'Loïc', pays: 'FR', points: 40, victoires: 0, parties: 1 },
      ]);

      /* l'ordinateur de Loïc avait son propre nom et ses propres points : tout se rejoint, une seule fois */
      expect(await storage.putJoueur(PC, j('c', 'Loïc du bureau', 'FR', '03'))).toBe(true);
      await storage.putResultat(r('c', 'solo:1', 60, true));
      await storage.putResultat(r('c', 'solo:2', 30));
      expect(await storage.lierAppareil(PC, 'inconnu')).toBeNull();
      expect(await storage.lierAppareil(PC, 'a')).toBe('reuni');
      expect((await storage.getJoueur(PC))?.nom).toBe('Loïc');
      expect(await storage.countJoueurs()).toBe(2);
      expect((await storage.listClassement())[0]).toEqual({ joueur: 'a', nom: 'Loïc', pays: 'FR', points: 90, victoires: 1, parties: 2 });

      /* en ligne, le dernier compte remplace le précédent, même s'il est plus bas */
      await storage.putResultat(r('a', 'ligne:X', 240, true));
      await storage.putResultat(r('a', 'ligne:X', 0));
      expect((await storage.listClassement())[0]).toMatchObject({ points: 90, victoires: 1, parties: 3 });

      await storage.putJoueur(IDENTITE, j('a', 'Loïc II', 'CH'));
      expect((await storage.getJoueur(PC))?.pays).toBe('CH'); // changé ici, changé partout
      await storage.deleteJoueur('a');
      expect([await storage.getJoueur(IDENTITE), await storage.getJoueur(PC), (await storage.listClassement()).length]).toEqual([null, null, 1]);
      expect(await storage.putJoueur(PC, j('d', 'Loïc'))).toBe(true); // le nom est de nouveau libre
    });
  });
}

/** Base jetable, et seulement sur cette machine : chaque essai repart d'un schéma vide. */
const PG = /@127\.0\.0\.1:/.test(process.env.ESSAI_PG ?? '') ? process.env.ESSAI_PG! : null;
const sql = async (...requetes: string[]): Promise<void> => {
  const c = new pg.Client({ connectionString: PG! });
  await c.connect();
  for (const r of requetes) await c.query(r);
  await c.end();
};
if (PG) {
  contratDeStockage('postgres', async () => {
    await sql('DROP SCHEMA public CASCADE', 'CREATE SCHEMA public');
    return new PostgresStorage(PG);
  });
  it('postgres : une base d’avant se met à jour toute seule, parties comprises', async () => {
    await sql('DROP SCHEMA public CASCADE', 'CREATE SCHEMA public');
    let s = new PostgresStorage(PG);
    await s.init();
    await s.createParty(partieStockee());
    await s.close();
    await sql('ALTER TABLE parties DROP COLUMN appareils, DROP COLUMN revanche', 'ALTER TABLE partie_joueurs DROP COLUMN avis');
    s = new PostgresStorage(PG);
    await s.init();
    expect(await s.getParty('FOREZ-7K2P')).toMatchObject({ appareils: {}, etat: ETAT_TEXTE });
    await s.close();
  });
}

contratDeStockage('mémoire', async () => new MemoryStorage());

let dossier = '';
contratDeStockage('fichier', async () => {
  dossier = await mkdtemp(join(tmpdir(), 'forez-stockage-'));
  return new FileStorage(dossier);
});

afterEach(async () => {
  if (dossier.length > 0) {
    await rm(dossier, { recursive: true, force: true });
    dossier = '';
  }
});

/* ── Spécificités du stockage fichier ───────────────────────────────────── */

describe('stockage fichier', () => {
  let racine = '';

  beforeEach(async () => {
    racine = await mkdtemp(join(tmpdir(), 'forez-fichier-'));
  });

  afterEach(async () => {
    await rm(racine, { recursive: true, force: true });
  });

  it('sépare le descripteur de la charge utile', async () => {
    const storage = new FileStorage(racine);
    await storage.init();
    await storage.putSave(IDENTITE, stored({ id: 'partie-1' }));

    const dir = join(racine, 'identites', IDENTITE, 'emplacements');
    const fichiers = (await readdir(dir)).sort();
    expect(fichiers).toEqual(['partie-1.meta.json', 'partie-1.save.json']);

    const metaBrut = JSON.parse(await readFile(join(dir, 'partie-1.meta.json'), 'utf8')) as {
      slot: SaveSlot;
      bytes: number;
    };
    expect(metaBrut.slot.id).toBe('partie-1');
    // Le descripteur ne contient pas l'état : la liste reste légère.
    expect(JSON.stringify(metaBrut)).not.toContain('engineVersion');
  });

  it('retrouve les joueurs et leurs points après un redémarrage', async () => {
    const avant = new FileStorage(racine);
    await avant.init();
    await avant.putJoueur(IDENTITE, { id: 'a', nom: 'Loïc', pays: 'FR', creeLe: '2027-01-01T10:00:00.000Z' });
    await Promise.all([1, 2, 3].map((n) => avant.putResultat({ joueur: 'a', partie: `solo:${n}`, points: n, victoire: false, rang: 2, maisons: 3, finieLe: '2027-01-02T10:00:00.000Z' })));
    const apres = new FileStorage(racine);
    expect((await apres.getJoueur(IDENTITE))?.nom).toBe('Loïc');
    expect((await apres.listClassement())[0]).toMatchObject({ points: 6, parties: 3 });
  });

  it('ne laisse aucun fichier temporaire derrière lui', async () => {
    const storage = new FileStorage(racine);
    await storage.init();
    for (let i = 0; i < 5; i++) await storage.putSave(IDENTITE, stored({ id: `p${i}` }));
    const dir = join(racine, 'identites', IDENTITE, 'emplacements');
    const fichiers = await readdir(dir);
    expect(fichiers.filter((f) => f.includes('.tmp-'))).toHaveLength(0);
  });

  it('refuse un identifiant hostile avant d’atteindre le disque', async () => {
    const storage = new FileStorage(racine);
    await storage.init();
    await expect(storage.getSave('../../etc', 'passwd')).rejects.toThrow(/invalide/);
    await expect(
      storage.putSave(IDENTITE, stored({ id: '../evasion' as unknown as string })),
    ).rejects.toThrow(/invalide/);
  });

  it('ignore un descripteur illisible plutôt que de faire échouer la liste', async () => {
    const storage = new FileStorage(racine);
    await storage.init();
    await storage.putSave(IDENTITE, stored({ id: 'bon' }));
    const { writeFile } = await import('node:fs/promises');
    await writeFile(
      join(racine, 'identites', IDENTITE, 'emplacements', 'casse.meta.json'),
      '{ ceci nest pas du json',
      'utf8',
    );
    const liste = await storage.listSaves(IDENTITE);
    expect(liste.map((s) => s.id)).toEqual(['bon']);
  });

  it('échoue à l’initialisation quand la racine n’est pas inscriptible', async () => {
    // Un fichier ordinaire en guise de dossier parent : `mkdir` refuse
    // immédiatement (ENOTDIR), comme le ferait un volume en lecture seule.
    const { writeFile } = await import('node:fs/promises');
    const barrage = join(racine, 'ceci-est-un-fichier');
    await writeFile(barrage, 'x', 'utf8');
    const storage = new FileStorage(join(barrage, 'forez'));
    await expect(storage.init()).rejects.toThrow();
  });
});

/* ── Sélection automatique ──────────────────────────────────────────────── */

describe('createStorage', () => {
  it('choisit le fichier sans base de données', async () => {
    const racine = await mkdtemp(join(tmpdir(), 'forez-selection-'));
    try {
      const { storage, notes } = await createStorage({ databaseUrl: null, dataDir: racine });
      expect(storage.kind).toBe('fichier');
      expect(notes.join(' ')).toContain('Aucune base de données');
      await storage.close();
    } finally {
      await rm(racine, { recursive: true, force: true });
    }
  });

  it('retombe sur la mémoire quand le disque est inutilisable', async () => {
    const racine = await mkdtemp(join(tmpdir(), 'forez-disque-'));
    try {
      const { writeFile } = await import('node:fs/promises');
      const barrage = join(racine, 'fichier-barrage');
      await writeFile(barrage, 'x', 'utf8');
      const { storage, notes } = await createStorage({
        databaseUrl: null,
        dataDir: join(barrage, 'forez'),
      });
      expect(storage.kind).toBe('memoire');
      expect(notes.join(' ')).toContain('Repli sur la mémoire');
      await storage.close();
    } finally {
      await rm(racine, { recursive: true, force: true });
    }
  });

  // Avant, une base muette faisait écrire les parties sur le disque du
  // conteneur, effacé à la mise en ligne suivante.
  it('attend PostgreSQL injoignable sans se rabattre sur des fichiers, ni divulguer l’URL', async () => {
    const racine = await mkdtemp(join(tmpdir(), 'forez-pg-'));
    try {
      const { storage, notes } = await createStorage({
        databaseUrl: 'postgresql://forez:motdepasse@127.0.0.1:1/forez',
        dataDir: racine,
      });
      expect(storage.kind).toBe('postgres');
      expect(storage.pret).toBe(false);
      await expect(storage.getParty('FOREZ-7K2P')).rejects.toThrow('ne répond pas');
      const texte = notes.join(' ');
      expect(texte).toContain('PostgreSQL indisponible');
      expect(texte).not.toContain('motdepasse');
      expect(await readdir(racine)).toEqual([]);
      await storage.close();
    } finally {
      await rm(racine, { recursive: true, force: true });
    }
  }, 30_000);

  it('rappelle la base jusqu’à la joindre', async () => {
    vi.useFakeTimers();
    try {
      const storage = new PostgresStorage('postgresql://forez@127.0.0.1:1/forez');
      const init = vi.spyOn(storage, 'init').mockRejectedValueOnce(new Error('muette')).mockResolvedValueOnce();
      const notes: string[] = [];
      storage.insister((n) => notes.push(n));
      await vi.advanceTimersByTimeAsync(5_000);
      expect(init).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(init).toHaveBeenCalledTimes(2);
      expect(notes).toEqual([
        'PostgreSQL toujours indisponible : muette.',
        'PostgreSQL enfin connecté, migrations appliquées.',
      ]);
      await vi.advanceTimersByTimeAsync(600_000);
      expect(init).toHaveBeenCalledTimes(2);
      await storage.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it('respecte le stockage mémoire imposé', async () => {
    const { storage, notes } = await createStorage({
      databaseUrl: null,
      dataDir: '/inutilise',
      forceMemory: true,
    });
    expect(storage.kind).toBe('memoire');
    expect(notes.join(' ')).toContain('imposé');
    await storage.close();
  });
});
