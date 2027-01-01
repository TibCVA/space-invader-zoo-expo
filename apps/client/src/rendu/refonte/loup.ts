import { actif } from './option.js';

/** `?loup=0` remontre le loup d'origine, sans toucher aux bâtiments.
 * Le loup amélioré et les trois premières études gardent leurs propres modèles. */
export function loupEnJeu(nom: string): boolean {
  if (nom !== 'ermitage_t3' || !actif()) return false;
  const options = new URLSearchParams(location.search);
  return options.get('loup') !== '0' && options.get('figures') !== 'origine';
}
