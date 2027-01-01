import type { BufferGeometry } from 'three';
import type { FicheBatie } from '../batisse.js';
import { actif } from './option.js';
import releves from './coulisses.json';
import reprises from './coulisses-reprises.json';

interface Releve {
  readonly v: string;
  readonly avant: number;
  readonly apres: number;
  readonly empreinte: string;
  readonly masque: string;
}
const masques: Readonly<Record<string, Releve | undefined>> = { ...releves, ...reprises };
const triangles = new Map<string, number>();

/** À la première lecture uniquement, sur la copie de la variante. Le relevé hors ligne
 * décrit l'ordre exact des faces. Si l'atelier a changé, dessiner la pièce complète. */
function faces(g: BufferGeometry, plan: Releve): void {
  const i = g.index!;
  if (i.count !== 3 * plan.avant || plan.masque.length !== Math.ceil(plan.avant / 8) * 2) return;
  let h = 2166136261;
  for (const v of i.array) h = Math.imul(h ^ v, 16777619);
  if ((h >>> 0).toString(16).padStart(8, '0') !== plan.empreinte) return;
  const retenus = new Array<number>(plan.apres * 3);
  let k = 0, bits = 0;
  for (let t = 0; t < plan.avant; t++) {
    if ((t & 7) === 0) {
      const p = (t >> 3) * 2;
      bits = Number.parseInt(plan.masque.slice(p, p + 2), 16);
    }
    if (bits & (1 << (t & 7))) continue;
    for (let j = 0; j < 3; j++) retenus[k++] = i.array[t * 3 + j]!;
  }
  if (k === plan.apres * 3) g.setIndex(retenus);
}

export function achever(nom: string, g: BufferGeometry, v?: string): BufferGeometry {
  const plan = masques[nom];
  if (plan && (v === undefined || v === plan.v)) faces(g, plan);
  triangles.set(nom, g.index!.count / 3);
  return g;
}

/** Nombre réellement dessiné. Les seuils, axes, feux et emprises restent dans le repère initial. */
export function ficheComplete(nom: string, f?: FicheBatie): FicheBatie | undefined {
  const tri = triangles.get(nom);
  return f && tri && actif() ? { ...f, tri } : f;
}
