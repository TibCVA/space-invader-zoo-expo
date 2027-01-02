/** La revanche : les mêmes joueurs, les mêmes clans, les mêmes réglages, et une graine que personne n'a vue. */
import { CONTENT_VERSION } from '@auvergne/content';
import type { GameSetup } from '@auvergne/engine';
import { combinaisonsDeDeparts, departsDe, estCarteDeSoiree, placer } from '@auvergne/map';
import { CARTE_DE_SOIREE } from '@auvergne/map/versions';
import { PUBLIQUE } from '../edition/index.js';
import { mesurer } from '../edition/mesures.js';
import { demanderRevanche } from '../online/api.js';
import { navigate } from '../router.js';
import { carteNeuve, effacerLocal, retenirEnLigne, retenirRangee } from '../state/persistence.js';
import { demarrerPartie, getState, quitterPartie } from '../state/store.js';
import { graine } from './menus.js';
import { regie } from './regie.js';

/** La même table sur la carte du jour. Si elle a changé depuis, chacun y reçoit un départ. */
export function tableDeRevanche(s: GameSetup, seed: number, carteDuJour: string): GameSetup {
  const mapVersion = estCarteDeSoiree(s.mapVersion) ? CARTE_DE_SOIREE : carteDuJour;
  const connus = departsDe(mapVersion);
  const places = s.players.every((p) => connus.includes(p.start)) ? s.players.map((p) => p.start) : placer(combinaisonsDeDeparts(mapVersion)[s.players.length as 2 | 3 | 4 | 5], seed, null);
  return { ...s, seed, mapVersion, contentVersion: CONTENT_VERSION, players: s.players.map((p, i) => ({ ...p, start: places[i]! })) };
}

/** On range la partie finie et l'on revient à la porte. */
export function rentrer(vers: Parameters<typeof navigate>[0] = { name: 'accueil' }): void {
  /* la partie solo de l'appareil n'a rien à voir avec une partie en ligne finie */
  if (getState().enLigne) retenirEnLigne(null);
  else {
    effacerLocal();
    retenirRangee(getState().slotId);
  }
  navigate(vers, true);
  regie().quitter();
  quitterPartie();
}

/** On remet ça. En ligne, la table neuve attend tout le monde : reste à envoyer le lien. */
export async function relancer(): Promise<void> {
  const { setup, enLigne } = getState();
  if (enLigne) return rentrer({ name: 'en-ligne-partie', code: (await demanderRevanche(enLigne)).code });
  if (!setup) return;
  regie().patienter('On remet la table…');
  effacerLocal();
  retenirRangee(getState().slotId);
  /* le temps que l'écran d'attente se peigne */
  await new Promise((r) => setTimeout(r, 40));
  try {
    await demarrerPartie(tableDeRevanche(setup, graine(), carteNeuve()));
    if (PUBLIQUE) mesurer('partie-lancee', 'soiree');
  } catch (e) {
    regie().patienter(null);
    throw e;
  }
}
