import { actif } from './option.js';

/** La variante des bâtiments et celle du loup se jugent séparément.
 * Le loup amélioré et les trois premières études gardent leurs propres modèles. */
export function loupEnJeu(nom: string): boolean {
  if (nom !== 'ermitage_t3' || !actif()) return false;
  const options = new URLSearchParams(location.search);
  return options.get('loup') === '1' && options.get('figures') !== 'origine';
}
