/**
 * Une cité est faite de quelques pièces de l'atelier, fondues en une seule géométrie : elle se
 * dessine d'un seul appel, quel que soit son rang. Et quand on y a bâti, le nouvel ouvrage monte
 * de terre dans la poussière, l'ancien s'y enfonce, puis tout se fond à nouveau.
 */
import * as THREE from 'three';
import type { FactionId } from '@auvergne/engine';
import type { CleEffet } from '../landing/audio-bridge.js';
import { toitCommun } from '../rendu/refonte/batiments.js';
import { habillerCite } from '../rendu/refonte/pose.js';
import { ficheBatie, geometrieBatie, reliefBati, matiereBatie, type FicheBatie, type PorteBatie } from '../rendu/batisse.js';
import type { Particules } from '../rendu/particules.js';
import type { Effets } from './effets.js';
import type { Piece } from './lieux.js';

/** Chaque clan habille à ses couleurs ce que le Granit couvre d'ardoise : couche de matière, puis ce qui multiplie sa teinte (rangée en racine). */
const HABITS: Readonly<Partial<Record<FactionId, Readonly<Record<number, readonly [number, number, number]>>>>> = {
  ermitage: { 6: [0.52, 0.92, 0.72], 1: [0.97, 1, 0.88], 7: [0.86, 0.98, 0.72] },
  fades: { 6: [1.28, 0.74, 0.46], 1: [0.72, 0.74, 0.9], 3: [0.86, 0.82, 0.96], 7: [0.9, 0.72, 0.86] },
};

type Sol = (x: number, z: number) => number;

/** Au bord d'un talus, ce qui touche terre (chemin, douve, pied des murs) descend jusqu'au sol ; `y` : hauteur dans la pièce, `ecart` : du sol d'ici à celui de la pièce. */
export const descente = (y: number, ecart: number): number => Math.min(0, ecart) * Math.min(1, Math.max(0, (0.16 - y) / 0.1));

/** Fond des pièces en un seul maillage posé à l'origine, à l'échelle 1 : cases de la carte. */
export async function fondre(pieces: readonly Piece[], sol: Sol = () => 0, horsCarte = false): Promise<THREE.Mesh> {
  const volumes = pieces.filter((p) => ficheBatie(p.m));
  const [lots, { m, ombre }] = await Promise.all([Promise.all(volumes.map(async (p) => ({ p, g: await geometrieBatie(p.m) }))), matiereBatie(horsCarte)]);
  const assembler = () => assemblerCite(lots, sol, m, ombre);
  const mesh = assembler();
  habillerCite(mesh, lots, reliefBati, assembler);
  return mesh;
}

function assemblerCite(lots: { p: Piece; g: THREE.BufferGeometry }[], sol: Sol, m: THREE.Material, ombre: THREE.Material): THREE.Mesh {
  let [ns, ni] = [0, 0];
  for (const { g } of lots) [ns, ni] = [ns + g.attributes['position']!.count, ni + g.index!.count];
  const pos = new Float32Array(ns * 3);
  const nor = new Int8Array(ns * 4);
  const toile = new Int16Array(ns * 2);
  const sorte = new Uint8Array(ns * 4);
  const teinte = new Uint8Array(ns * 4);
  const index = ns > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const portes: PorteBatie[] = [];
  const fumees: [number, number, number][] = [];
  let [s, i] = [0, 0];
  for (const { p, g } of lots) {
    const f = ficheBatie(p.m)!;
    const [x0, , z0, x1, y1, z1] = f.boite as [number, number, number, number, number, number];
    const k = p.t / (p.h ? y1 : Math.max(x1 - x0, z1 - z0));
    const [c, d] = [Math.cos(p.r ?? 0), Math.sin(p.r ?? 0)];
    const [dx, dz] = [p.x ?? 0, p.z ?? 0];
    const dy = sol(dx, dz) - 0.01;
    const tourner = (x: number, y: number, z: number): [number, number, number] => [(x * c + z * d) * k + dx, y * k + dy, (z * c - x * d) * k + dz];
    const [P, N, T, S, C] = (['position', 'normal', 'aToile', 'aSorte', 'aTeinte'] as const).map((n) => g.attributes[n]!.array) as [Float32Array, Int8Array, Int16Array, Uint8Array, Uint8Array];
    const toit = toitCommun(g, p.habit);
    const n = g.attributes['position']!.count;
    for (let j = 0; j < n; j++) {
      const [a, b] = [j * 3, j * 4];
      const [q, r] = [(s + j) * 3, (s + j) * 4];
      const [x, z, u, w] = [P[a]!, P[a + 2]!, N[b]!, N[b + 2]!];
      pos[q] = (x * c + z * d) * k + dx;
      const y = P[a + 1]! * k;
      pos[q + 1] = y + dy + (y < 0.16 ? descente(y, sol(pos[q]!, (z * c - x * d) * k + dz) - dy) : 0);
      pos[q + 2] = (z * c - x * d) * k + dz;
      nor[r] = u * c + w * d;
      nor[r + 1] = N[b + 1]!;
      nor[r + 2] = w * c - u * d;
      const v = toit && S[b] === 6 ? toit : p.habit && HABITS[p.habit]?.[S[b]!];
      for (let e = 0; e < 3; e++) teinte[r + e] = v ? Math.min(255, C[b + e]! * v[e]!) : C[b + e]!;
      sorte.set(S.subarray(b, b + 3), r);
      /* le balancement est en unités du modèle : il rapetisse avec lui */
      sorte[r + 3] = S[b + 3]! && Math.max(1, S[b + 3]! * k);
    }
    toile.set(T, s * 2);
    const I = g.index!.array;
    for (let j = 0; j < I.length; j++) index[i + j] = I[j]! + s;
    for (const [x, y, z, l, h, cap] of f.portes ?? []) portes.push([...tourner(x, y, z), l * k, h * k, cap + (p.r ?? 0)]);
    for (const [x, y, z] of f.fumees ?? []) fumees.push(tourner(x!, y!, z!));
    s += n;
    i += I.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aToile', new THREE.BufferAttribute(toile, 2));
  g.setAttribute('aSorte', new THREE.BufferAttribute(sorte, 4));
  g.setAttribute('aTeinte', new THREE.BufferAttribute(teinte, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, m);
  mesh.customDepthMaterial = ombre;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'cite';
  const b = g.boundingBox!;
  /* la porte de la ville d'abord : c'est la plus en avant */
  portes.sort((a, z) => z[2] - a[2]);
  mesh.userData['bati'] = { tri: ni / 3, v: '', boite: [...b.min.toArray(), ...b.max.toArray()], ...(portes.length && { portes: portes.slice(0, 1) }), fumees } satisfies FicheBatie;
  return mesh;
}

/** Rend la mémoire de tout ce qui a été fondu sous `racine` : contrairement aux modèles de l'atelier, ces maillages ne servent qu'une fois. */
export function oublier(racine: THREE.Object3D): void {
  racine.traverse((m) => m.name === 'cite' && (m as THREE.Mesh).geometry.dispose());
}

const memePiece = (a: Piece, b: Piece): boolean => a.m === b.m && a.x === b.x && a.z === b.z && a.t === b.t;

/** Ce qui sort de terre et ce qui y rentre, d'un aspect à l'autre. */
export function difference(avant: readonly Piece[], apres: readonly Piece[]): { reste: Piece[]; neuf: Piece[]; vieux: Piece[] } {
  const reste = apres.filter((p) => avant.some((q) => memePiece(p, q)));
  return { reste, neuf: apres.filter((p) => !reste.includes(p)), vieux: avant.filter((p) => !apres.some((q) => memePiece(p, q))) };
}

interface Leve {
  groupe: THREE.Group;
  t: number;
  /** ce qui monte, de quelle profondeur ; ce qui s'enfonce ; la cité finie qui prendra leur place */
  neuf: THREE.Mesh;
  vieux: THREE.Mesh | null;
  reste: THREE.Mesh | null;
  fini: THREE.Mesh;
  ensuite: () => void;
  creux: number;
  rayon: number;
  souffles: number;
}

/** Le temps de voir où l'on est, puis la montée, puis l'éclat. */
const ATTENTE = 0.55;
const MONTEE = 1.7;

export class Chantiers {
  private readonly encours = new Map<THREE.Group, Leve>();
  constructor(
    private readonly effets: Effets,
    private readonly particules: Particules,
    private readonly poussiere: (p: THREE.Vector3, rayon: number, nombre: number) => void,
    private readonly bruit: (b: CleEffet) => void,
  ) {}

  get actifs(): boolean {
    return this.encours.size > 0;
  }

  /** Remplace d'un coup ce que le groupe montre. */
  poser(groupe: THREE.Group, fini: THREE.Mesh): void {
    const l = this.encours.get(groupe);
    if (l && l.fini !== fini) l.fini.geometry.dispose();
    this.encours.delete(groupe);
    for (const m of [...groupe.children] as THREE.Mesh[]) if (m.name === 'cite') this.jeter(m);
    groupe.add(fini);
  }

  /** Le nouvel ouvrage monte de terre à la prochaine image de la carte. */
  async lever(groupe: THREE.Group, avant: readonly Piece[], apres: readonly Piece[], fini: THREE.Mesh, sol: Sol, valide: () => boolean, ensuite: () => void): Promise<void> {
    const { reste, neuf, vieux } = difference(avant, apres);
    if (!neuf.length || document.documentElement.dataset['animations'] === 'reduites') {
      this.poser(groupe, fini);
      return ensuite();
    }
    const [a, b, c] = await Promise.all([reste.length ? fondre(reste, sol) : null, fondre(neuf, sol), vieux.length ? fondre(vieux, sol) : null]);
    if (!valide()) return;
    this.poser(groupe, b);
    for (const m of [a, c]) if (m) groupe.add(m);
    const boite = b.geometry.boundingBox!;
    const creux = boite.max.y + 0.15;
    b.position.y = -creux;
    /* invisible tant qu'il est sous terre : rien ne doit dépasser au flanc d'une butte */
    b.visible = false;
    this.encours.set(groupe, { groupe, t: 0, neuf: b, vieux: c, reste: a, fini, ensuite, creux, rayon: Math.max(0.5, Math.min(1.6, (boite.max.x - boite.min.x) / 2)), souffles: 0 });
  }

  animer(dt: number): void {
    for (const l of this.encours.values()) {
      if (!l.groupe.visible) continue;
      l.t += dt;
      const p = l.groupe.position;
      const k = Math.min(1, Math.max(0, (l.t - ATTENTE) / MONTEE));
      if (k > 0 && !l.neuf.visible) {
        l.neuf.visible = true;
        this.bruit('explosion');
        this.effets.jouer('onde', { en: p.clone().setY(p.y + 0.06), couleur: 0xffd98a, duree: 1.1, taille: [4.6, 4.6] });
      }
      /* il pousse par à-coups, dépasse un peu, puis se tasse */
      const m = 1 - (1 - k) ** 2.4;
      l.neuf.position.y = -l.creux * (1 - m) + Math.sin(k * Math.PI) ** 6 * 0.02 * Math.sin(l.t * 60);
      l.neuf.position.x = (1 - k) * 0.012 * Math.sin(l.t * 71) * (k > 0 ? 1 : 0);
      if (l.vieux) {
        const v = Math.min(1, k * 1.8);
        l.vieux.position.y = -(l.vieux.geometry.boundingBox!.max.y + 0.15) * v * v;
        l.vieux.visible = v < 1;
      }
      while (k > 0 && k < 1 && l.souffles < k * 9) {
        const a = l.souffles++ * 2.4;
        this.poussiere(new THREE.Vector3(p.x + Math.sin(a) * l.rayon * 0.8, p.y, p.z + Math.cos(a) * l.rayon * 0.8), 0.55, 20);
        if (l.souffles % 3 === 1) this.bruit('masse');
      }
      if (k < 1) continue;
      this.poser(l.groupe, l.fini);
      l.ensuite();
      const haut = l.fini.geometry.boundingBox!.max.y;
      l.groupe.scale.setScalar(1.06);
      this.bruit('faveur');
      this.poussiere(p, l.rayon, 30);
      this.effets.jouer('rayon', { en: p.clone().setY(p.y + 0.06), couleur: 0xffd98a, duree: 1.3, taille: [1.5, haut * 1.5] });
      this.particules.emettre({ grain: 'eclat', en: p.clone().setY(p.y + haut * 0.55), nombre: 60, couleur: 0xffc24a, couleur2: 0xfff2c8, rayon: l.rayon, vitesse: 1.1, vers: new THREE.Vector3(0, 0.9, 0), gravite: -1.4, duree: 1.3, taille: 0.2, etale: 0.25 });
    }
  }

  private jeter(m: THREE.Mesh): void {
    m.removeFromParent();
    m.geometry.dispose();
  }
}
