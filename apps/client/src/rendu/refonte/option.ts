/** La refonte est le jeu de tous. `?refonte=0` remontre les modèles d'origine, pour comparer ou dépanner.
 * Lu dans l'adresse à chaque chargement : ni préférence persistée, ni donnée de partie. */
export function actif(): boolean {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).get('refonte') !== '0';
}
