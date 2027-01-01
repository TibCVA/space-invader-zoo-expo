import { Color, type BufferGeometry } from 'three';
import { CUIVRE_FADES } from './cuivre.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FicheBatie } from '../batisse.js';
import { retenir } from '../communs.js';
import { achever } from './coulisses.js';
import { borner } from './attente.js';
import { actif } from './option.js';
import { chargerPierre } from './pierres.js';

/** Liste fermée. Les monuments naturels, véhicules et accessoires ne passent pas par cet atelier. */
const catalogue = new Set([
  'cite-cour', 'cite-guilde', 'cite-hameau', 'cite-marche', 'cite-taverne',
  'cite-maison-1', 'cite-maison-2', 'cite-maison-3', 'hotel-ville-1', 'hotel-ville-2', 'hotel-ville-3',
  'auberge', 'banque', 'belvedere', 'chapelle-0', 'chapelle-1', 'demeure', 'descente', 'ermitage-scriptorium',
  'ermitage-source', 'ferme-0', 'ferme-1', 'ferme-3', 'fontaine', 'garde-frontiere', 'granit-atelier-fildor',
  'granit-porte-farges', 'halle-sel', 'maison-tresor', 'marche-noir', 'mine', 'moulin-0', 'moulin-0-roue',
  'remontee', 'sanctuaire', 'taverne', 'tente-clef', 'tour-3',
  ...['chapelle', 'chevalement', 'chevalement-roue', 'clocher', 'lavoir', 'moulin', 'moulin-roue',
    'porte', 'tour', 'viaduc'].map((m) => 'monument-' + m),
]);
for (const clan of ['granit', 'ermitage', 'fades']) {
  for (const m of ['capitole', 'donjon', 'repaire']) catalogue.add(clan + '-' + m);
  for (let i = 1; i <= 5; i++) if (clan !== 'granit' || i !== 2) catalogue.add(clan + '-enceinte-' + i);
  if (clan !== 'fades') for (let i = 1; i <= 7; i++) catalogue.add(clan + '-demeure-' + i);
}

export const restaurer = (nom: string): boolean => catalogue.has(nom) && actif();
const cache = new Map<string, Promise<BufferGeometry>>();

// La planche d'ardoise est elle-même bleue (moyenne RVB 77, 87, 102).
// Les teintes sont stockées en racine de la couleur linéaire. Compenser le
// fond pour obtenir le même cuivre que sur les tours du siège, même à l'ombre.
const cuivre = new Color(CUIVRE_FADES);
const ardoise = new Color(0x4d5766);
const tons = {
  granit: [.87, 1.02, 1.10],
  ermitage: [.58, 1, .73],
  fades: cuivre.toArray().map((v, i) => .72 * Math.sqrt(v / ardoise.toArray()[i]!)),
  neutre: [1.24, 1, .75],
};

/** Les bâtiments partagés changent de toit à la fusion, selon le clan qui
 * les reçoit. Les autres matières conservent l'habit de la cité. */
export function toitCommun(g: BufferGeometry, clan?: string): number[] | undefined {
  if (!g.userData.toitCommun) return;
  return clan === 'granit' || clan === 'ermitage' || clan === 'fades' ? tons[clan] : tons.neutre;
}

/** Lavis dans la copie fusionnée uniquement. Les étoffes ne changent pas. */
function patiner(nom: string, g: BufferGeometry): void {
  const commun = nom.startsWith('cite-') || nom.startsWith('hotel-ville-');
  g.userData.toitCommun = commun;
  const fades = nom.startsWith('fades-');
  const toit = fades ? tons.fades : nom.startsWith('granit-') ? tons.granit :
    nom.startsWith('ermitage-') ? tons.ermitage : tons.neutre;
  const { position, normal, aSorte, aTeinte } = g.attributes;
  const t = aTeinte!.array;
  for (let i = 0; i < position!.count; i++) {
    const p = i * 4;
    const m = aSorte!.array[p]!;
    if (m > 7 && m !== 11 && m !== 14) continue;
    const y = position!.getY(i), ciel = normal!.getY(i);
    const ombre = Math.max(0, -ciel) + Math.max(0, 1 - y * 1.5) * .48;
    const l = 1 + .055 * Math.max(0, ciel) - .11 * ombre;
    if (m === 6) {
      // Le vert porte la valeur du lavis, y compris sur les pièces déjà
      // teintes en cuivre par l'atelier des Fades.
      const valeur = t[p + 1]! * l * (fades ? 1.15 : 1);
      for (let c = 0; c < 3; c++) t[p + c] = Math.min(255, Math.round(valeur * (commun ? 1 : toit[c]!)));
      continue;
    }
    const pierre = m === 0 || m === 1;
    const chaud = m === 5 || m === 7 || m === 14 || m === 11;
    const r = chaud ? 1.1 : pierre ? 1.06 : 1;
    const b = chaud ? .87 : .97;
    t[p] = Math.min(255, Math.round(t[p]! * r * l * (1 - .07 * ombre)));
    t[p + 1] = Math.min(255, Math.round(t[p + 1]! * l));
    t[p + 2] = Math.min(255, Math.round(t[p + 2]! * b * l * (1 + .08 * ombre)));
  }
}

export async function restaurerBati(nom: string, f: FicheBatie, lire: (b: ArrayBuffer) => BufferGeometry,
  origine: (nom: string) => Promise<BufferGeometry>, matieres: Promise<{ secours: boolean }>): Promise<BufferGeometry> {
  try {
    return await retenir(cache, nom, async () => {
      const [socle, couches, relief] = await Promise.all([
        origine(nom), matieres, borner(nom, (signal) => chargerPierre('bati/' + nom, lire, signal)),
      ]);
      if (couches.secours) throw new Error('Matières de secours');
      const g = mergeGeometries([socle, relief]);
      if (!g) throw new Error('Raccord impossible');
      patiner(nom, g);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return achever(nom, g, f.v);
    });
  } catch (erreur) {
    console.warn('[refonte]', nom, 'retour au modèle habituel', erreur);
    return origine(nom);
  }
}
