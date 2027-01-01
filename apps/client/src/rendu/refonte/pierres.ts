import type { BufferGeometry, DataArrayTexture } from 'three';
import { retenir } from '../communs.js';
import { actif } from './option.js';

type Couches = (url: string, srgb: boolean) => Promise<DataArrayTexture>;
type Paire = [DataArrayTexture, DataArrayTexture];
type Bibliotheque = { paire: Paire; secours: boolean };
const bibliotheques = new Map<string, Promise<Bibliotheque>>();

/** Couleurs et reliefs de tous les lieux, contrôlés une fois à leur arrivée.
 * Après l'envoi à WebGL, Three peut relâcher les pixels côté processeur. */
async function planches(s: string, couches: Couches): Promise<Paire> {
  let delai: ReturnType<typeof setTimeout> | undefined;
  try {
    const paire = await Promise.race([
      Promise.all([couches(`/modeles/matieres-${s}.webp`, true), couches(`/modeles/reliefs-${s}.webp`, false)]),
      new Promise<never>((_, rejet) => { delai = setTimeout(() => rejet(new Error('Délai des textures dépassé')), 12000); }),
    ]);
    const cote = s === 'fine' ? 1024 : 512;
    if (paire.some(({ image }) => image.width !== cote || image.height !== cote || image.depth !== 16 || !image.data)) {
      throw new Error('Planches incomplètes');
    }
    return paire;
  } finally {
    clearTimeout(delai);
  }
}

/** Les anciens modèles aussi ont besoin de ces deux planches. En cas d'échec,
 * refaire un essai en simple, sans jamais demander les 4K à un téléphone en moyen. */
export function bibliotheque(s: string, couches: Couches): Promise<Bibliotheque> {
  return retenir(bibliotheques, s, async () => {
    try {
      return { paire: await planches(s, couches), secours: false };
    } catch (erreur) {
      console.warn('[refonte] Textures communes indisponibles, retour aux lieux habituels en qualité simple', erreur);
      return { paire: await planches('simple', couches), secours: true };
    }
  });
}

/** Même repère, mêmes couches de matière et mêmes portes. La cité conserve sa fusion en un appel. */
const cache = new Map<string, Promise<BufferGeometry>>();
export const nouvellePierre = (nom: string): boolean => (nom === 'temple' || nom === 'granit-enceinte-2') && actif();

async function charger(nom: string, lire: (b: ArrayBuffer) => BufferGeometry): Promise<BufferGeometry> {
  const controle = new AbortController();
  const delai = setTimeout(() => controle.abort(), 8000);
  try {
    const rep = await fetch(`/modeles/refonte/${nom}.bin`, { signal: controle.signal });
    if (!rep.ok || !rep.body) throw new Error('HTTP ' + rep.status);
    const b = await new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const h = new DataView(b);
    const n = h.getUint32(0, true), i = h.getUint32(4, true), q = h.getFloat32(8, true);
    // Cinq colonnes de trois octets, dix d'un octet puis les indices sur trois octets.
    if (!n || !i || i % 3 || !(q > 0 && q < 100) || b.byteLength !== 12 + 25 * n + 3 * i) {
      throw new Error('Volume incomplet');
    }
    const g = lire(b);
    if (!g.index?.array.every((v) => v < n) || !g.attributes.aSorte.array.every((v, j) => j % 4 !== 0 || v < 16) ||
        !g.boundingSphere || !(g.boundingSphere.radius > 0 && g.boundingSphere.radius < 50)) {
      g.dispose();
      throw new Error('Indices, matières ou dimensions invalides');
    }
    console.info('[refonte]', nom, 'nouveau modèle', i / 3, 'triangles');
    return g;
  } finally {
    clearTimeout(delai);
  }
}

/** Un échec s'oublie. Le repli ne prend jamais la place du neuf dans le cache. */
export async function pierre(nom: string, lire: (b: ArrayBuffer) => BufferGeometry, origine: (nom: string) => Promise<BufferGeometry>, matieres: Promise<Bibliotheque>): Promise<BufferGeometry> {
  try {
    if ((await matieres).secours) return origine(nom);
    return await retenir(cache, nom, () => charger(nom, lire));
  } catch (erreur) {
    console.warn('[refonte]', nom, 'retour au modèle habituel', erreur);
    return origine(nom);
  }
}
