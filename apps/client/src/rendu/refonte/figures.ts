import { retenir } from '../communs.js';
import type { Morphologie, Troupe } from '../figurine.js';
import { guetter } from '../modeles.js';
import { actif } from './option.js';

export const pilote = (nom: string): boolean => (nom === 'granit_t3' || nom === 'ermitage_t3' || nom === 'heros_paul') && actif();

/** Le rideau doit attendre aussi le premier import, avant même que le cache des formes existe. */
const modules = new Map<string, Promise<typeof import('./interprete.js')>>();
if (actif()) guetter(modules);

async function ouvrir() {
  let delai: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      import('./interprete.js'),
      new Promise<never>((_, rejeter) => { delai = setTimeout(() => rejeter(new Error('Délai dépassé pour les figures')), 8000); }),
    ]);
  } finally {
    clearTimeout(delai);
  }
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
