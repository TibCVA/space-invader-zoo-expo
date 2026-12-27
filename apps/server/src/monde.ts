/**
 * LE MONDE FIGÉ — chaque partie en ligne garde la carte de son lancement.
 *
 * Une partie dure des semaines ; une mise en ligne peut redessiner la carte
 * entre deux tours. Refaire le monde depuis la graine poserait alors l'état
 * d'hier sur le relief d'aujourd'hui : routes coupées, lieux déplacés, et un
 * navigateur qui refuse les coups que le serveur accepte.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import type { WorldMap } from '@auvergne/engine';
import { carteConnue, construireMonde } from '@auvergne/map/versions';
import { deserializeState, deserializeWorld, memeCarte, serializeWorld } from '@auvergne/protocol';
import type { ServerContext } from './context.js';
import { HttpError, fail } from './errors.js';
import type { StoredParty } from './storage/index.js';

/** Mondes gardés dépliés, un demi-méga-octet chacun : bien plus que de parties actives. */
const MAX_MONDES = 12;

const PERDUE =
  "La carte du Forez a été redessinée depuis le début de cette partie, et l'ancienne n'avait pas été gardée. Cette partie ne peut plus continuer : il faut en lancer une neuve.";

const DEPAREILLEE =
  "Cette partie et la carte gardée avec elle ne vont pas ensemble : elle ne peut pas continuer.";

const INDISPONIBLE =
  "Le stockage des parties en ligne est momentanément indisponible. Rien n'est perdu : réessayez dans un instant.";

export interface Mondes {
  /** Construit la carte de cette partie et la fige avec elle. */
  figer(party: StoredParty): Promise<WorldMap>;
  /** Le monde de la partie. Refuse (409) si sa carte est perdue. */
  de(party: StoredParty): Promise<WorldMap>;
  /** Le même, compressé, pour l'envoyer tel quel. */
  compresse(party: StoredParty): Promise<Uint8Array>;
}

export function mondesDe(ctx: ServerContext): Mondes {
  /* Rangés par PARTIE et non par graine : le moteur accroche ses caches (cases
     barrées, coûts) à l'objet, et deux parties n'ont pas les mêmes barrières. */
  const deplies = new Map<string, WorldMap>();

  function retenir(code: string, monde: WorldMap): WorldMap {
    deplies.delete(code);
    deplies.set(code, monde);
    if (deplies.size > MAX_MONDES) deplies.delete(deplies.keys().next().value as string);
    return monde;
  }

  async function lire(code: string): Promise<Uint8Array | null> {
    try {
      return await ctx.storage.getWorld(code);
    } catch {
      throw new HttpError('stockage_indisponible', INDISPONIBLE);
    }
  }

  async function graver(party: StoredParty): Promise<Uint8Array> {
    const gz = gzipSync(serializeWorld(await construireMonde(party.versions.carte, party.setup.graine)));
    try {
      await ctx.storage.putWorld(party.code, gz);
    } catch {
      throw new HttpError('stockage_indisponible', INDISPONIBLE);
    }
    return gz;
  }

  async function compresse(party: StoredParty): Promise<Uint8Array> {
    const gz = await lire(party.code);
    if (gz !== null) return gz;
    // Lancée avant le gel des cartes : on refait la sienne, qui n'est pas
    // forcément celle du jour, et cette fois on la garde.
    if (carteConnue(party.versions.carte)) return await graver(party);
    fail('versions_incompatibles', PERDUE, {
      cartePartie: party.versions.carte,
      carteServeur: ctx.versions.carte,
    });
  }

  // On joue toujours sur la copie relue : celle, à l'octet près, que reçoivent
  // les navigateurs.
  const deplier = (gz: Uint8Array): WorldMap => deserializeWorld(gunzipSync(gz).toString('utf8'));

  async function ouvrir(party: StoredParty): Promise<WorldMap> {
    const monde = deplier(await compresse(party));
    if (party.etat !== null && !memeCarte(deserializeState(party.etat), monde)) fail('versions_incompatibles', DEPAREILLEE);
    return monde;
  }

  return {
    compresse,
    figer: async (party) => retenir(party.code, deplier(await graver(party))),
    de: async (party) => retenir(party.code, deplies.get(party.code) ?? (await ouvrir(party))),
  };
}
