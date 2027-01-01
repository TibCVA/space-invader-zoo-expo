import { sculpte } from './sculptures.js';
/** Les premiers volumes restent disponibles sous leurs adresses d'origine.
 * Seuls ces compléments et le rempart complet ont une deuxième taille. */
const repris = new Set([
  'auberge', 'moulin-0', 'descente', 'monument-lavoir', 'monument-tour',
  'granit-enceinte-2', 'granit-enceinte-3', 'granit-enceinte-4', 'granit-enceinte-5', 'granit-donjon',
  'ermitage-enceinte-3', 'ermitage-enceinte-4', 'ermitage-capitole', 'ermitage-donjon',
]);

export function cheminPierre(nom: string): string {
  if (sculpte(nom)) return 'sculptures/' + nom;
  const cle = nom.startsWith('bati/') ? nom.slice(5) : nom;
  return repris.has(cle) ? 'reprises/' + cle : nom;
}
