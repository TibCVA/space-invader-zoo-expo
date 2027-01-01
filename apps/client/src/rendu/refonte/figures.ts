import { borner } from './attente.js';
import { retenir } from '../communs.js';
import type { Morphologie, Troupe } from '../figurine.js';
import { guetter } from '../modeles.js';
import { actif } from './option.js';
import { loupEnJeu } from './loup.js';

/** Permet de juger les deux bâtiments en gardant tous les portraits actuels. */
const choisirFigures = () => actif() && new URLSearchParams(location.search).get('figures') !== 'origine';
export const pilote = (nom: string): boolean => (nom === 'granit_t3' || nom === 'ermitage_t3' || nom === 'heros_paul') && choisirFigures();

/** Les trois études restent consultables dans l’atelier, hors de la sélection du jeu. */
export const figuresEnJeu = false;

/** Le rideau doit attendre aussi le premier import, avant même que le cache des formes existe. */
const modules = new Map<string, Promise<typeof import('./interprete.js')>>();
const ouvrir = () => borner('interprète', () => import('./interprete.js'));
if (loupEnJeu('ermitage_t3')) {
  guetter(modules); // Lecture à la première rencontre seulement.
} else if (figuresEnJeu && choisirFigures()) {
  guetter(modules);
  // Lancer cette lecture avant de créer la carte. Le rideau du jeu gère déjà son délai.
  void retenir(modules, 'figures', ouvrir).catch(() => { /* Le constructeur réessaiera. */ });
}

/** Pendant que le joueur lit le menu : le code du nouveau loup, puis son volume. Une panne se tait, la première meute redemandera. */
export async function devancerLoup(): Promise<void> {
  await (await retenir(modules, 'figures', ouvrir)).volumeDuLoup();
}

/** Le constructeur historique prend le relais, y compris si le code du pilote n'arrive pas. */
export async function essayerFigure(nom: string, morpho: Morphologie, horsCarte: boolean): Promise<Troupe | null> {
  try {
    const { Interprete } = await retenir(modules, 'figures', ouvrir);
    const f = await Interprete.creer(nom, morpho, horsCarte);
    console.info('[refonte]', nom, 'nouveau modèle');
    return f;
  } catch (erreur) {
    console.warn('[refonte]', nom, 'retour au modèle habituel', erreur);
    return null;
  }
}
