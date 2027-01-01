import { Mesh, type BufferGeometry } from 'three';
import { alea } from '../../carte/relief.js';
import { actif } from './option.js';
import { habillerCite } from './pose.js';

const BROUTE = 'signe-vache';
const LEVEE = 'signe-vache-levee';

export const estVache = (nom: string): boolean => nom === BROUTE || nom === LEVEE;

/** Une même fiche et un seul fichier de secours pour les deux attitudes. */
export const nomHabituel = (nom: string): string => nom === LEVEE ? BROUTE : nom;

/** La même bête relève la tête quand on revient dans ce pré. */
export function signeDuPre(nom: string, c: number, r: number): string {
  return nom === 'vache' && actif() && alea(c, r, 307) < 0.36 ? LEVEE : 'signe-' + nom;
}

/** Garde un seul maillage pour toute la tuile. Comme pour une cité, les
 * livraisons d'une image sont groupées et l'abandon du maillage les annule. */
export function habillerPre(mesh: Mesh, poses: readonly { nom: string }[], formes: readonly BufferGeometry[],
  recevoir: (nom: string) => Promise<BufferGeometry> | undefined, fondre: (formes: BufferGeometry[]) => BufferGeometry): void {
  if (!poses.some(p => estVache(p.nom)) || !actif()) return;
  const lots = poses.map(({ nom }, i) => ({ p: { m: nom }, g: formes[i] }));
  habillerCite(mesh, lots, recevoir, () => new Mesh(fondre(lots.map(l => l.g)), mesh.material));
}
