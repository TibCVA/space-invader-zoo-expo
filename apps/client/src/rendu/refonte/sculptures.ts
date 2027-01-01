/** Volumes complets de la carte. Ne pas y superposer les reliefs du premier atelier. */
const sculptures = new Set([
  'banque', 'tour-3', 'auberge', 'ermitage-source', 'ferme-1', 'fontaine', 'mine',
  'granit-atelier-fildor', 'moulin-0', 'halle-sel',
]);
export const sculpte = (nom: string): boolean => sculptures.has(nom);
