/**
 * Les petits riens d'un pays : moutons sur les estives, gerbes en plaine, ruches à l'Hermitage.
 * Semés par tuiles à l'approche, et fondus en un seul maillage : une tuile coûte un trait de dessin.
 * Rien ne s'y visite ; quand le héros passe, ils s'effacent dans le sol comme les arbres devant lui.
 */
import * as THREE from 'three';
import { TERRAINS, type WorldMap } from '@auvergne/engine';
import { geometrieBatie, matiereBatie, reliefBati } from '../rendu/batisse.js';
import { habillerPre, signeDuPre } from '../rendu/refonte/vaches.js';
import { LANTERNE, LAVE, type Clarte } from './antre.js';
import type { Pays } from './pays.js';
import { alea, type Relief } from './relief.js';

/** côté d'une tuile, en cases */
const COTE = 24;
/** cases par mètre de l'atelier */
const ECHELLE = 0.44;
/** les bêtes montrent un flanc ou l'autre ; le reste nous fait face */
const BETES = /moutons|vache/;
const OU: Readonly<Record<string, 'pre' | 'bois' | undefined>> = { prairie: 'pre', pente: 'pre', lande: 'pre', humide: 'pre', foret: 'bois' };

interface Pose {
  readonly nom: string;
  readonly x: number;
  readonly z: number;
  readonly tour: number;
  readonly taille: number;
}
interface Tuile {
  readonly c: number;
  readonly r: number;
  etat: 'friche' | 'monte' | 'semee';
  mesh: THREE.Mesh | null;
  /** ses lumières sont comptées : une fois pour toutes, même si la tuile s'oublie et revient */
  luit?: true;
}
/** Sous terre, ces petits riens éclairent : force, rayon, couleur. */
const LUISANTS: Readonly<Record<string, Pick<Clarte, 'force' | 'rayon' | 'teinte'>>> = {
  'signe-lanterne': { force: 1, rayon: 2.1, teinte: LANTERNE },
  'signe-cristaux': { force: 0.6, rayon: 1.5, teinte: [0.35, 0.72, 1] },
  'signe-filon': { force: 0.6, rayon: 1.4, teinte: [0.72, 1, 0.28] },
  'signe-fumerolle': { force: 0.75, rayon: 1.5, teinte: LAVE },
};

export class Signes {
  readonly groupe = new THREE.Group();
  private readonly tuiles: Tuile[] = [];
  private mort = false;
  readonly clartes: Clarte[] = [];

  constructor(
    private readonly monde: WorldMap,
    private readonly relief: Relief,
    private readonly pays: Pays,
    private readonly libres: ReadonlySet<number>,
  ) {
    for (let r = 0; r < monde.rows; r += COTE) for (let c = 0; c < monde.cols; c += COTE) this.tuiles.push({ c, r, etat: 'friche', mesh: null });
  }

  /** Sème ce qui approche, une tuile par image et la plus proche d'abord, et rend la mémoire de ce qui est loin. */
  ajuster(cible: THREE.Vector3, portee: number): void {
    let proche: Tuile | null = null;
    let mieux = portee;
    for (const t of this.tuiles) {
      const loin = Math.max(Math.abs(t.c + COTE / 2 - cible.x), Math.abs(t.r + COTE / 2 - cible.z)) - COTE / 2;
      if (t.mesh) t.mesh.visible = loin < portee;
      if (t.etat === 'friche' && loin < mieux) {
        mieux = loin;
        proche = t;
      } else if (t.etat === 'semee' && loin > portee + 40) {
        t.mesh?.geometry.dispose();
        t.mesh?.removeFromParent();
        t.mesh = null;
        t.etat = 'friche';
      }
    }
    if (proche) void this.semer(proche);
  }

  /** Ce qui se pose dans une tuile : jamais sur l'eau, la roche ou la chaussée, ni contre un lieu. */
  private poses(t: Tuile): Pose[] {
    const { cols, rows, terrain, objectAt } = this.monde;
    const r0 = this.relief;
    const l: Pose[] = [];
    for (let r = t.r; r < Math.min(rows, t.r + COTE); r++)
      for (let c = t.c; c < Math.min(cols, t.c + COTE); c++) {
        const i = r * cols + c;
        const ou = OU[TERRAINS[terrain[i]!]!];
        if (!ou || objectAt[i] || this.libres.has(i)) continue;
        const x = c + 0.15 + alea(c, r, 301) * 0.7;
        const z = r + 0.15 + alea(c, r, 302) * 0.7;
        const voie = r0.voisinage[Math.round(z * 4) * r0.hc + Math.round(x * 4)]!;
        let h = alea(c, r, 303);
        for (const [nom, place, part] of this.pays.en(x, z).signes) {
          if (place === 'voie' ? voie < 0.12 || voie > 0.6 : place !== ou || voie > 0.3) continue;
          if ((h -= part) >= 0) continue;
          if (r0.peint(x, z, 2) < 0.7 || r0.peint(x, z, 1) > 0.02 || r0.normale(x, z)[1] < 0.92) break;
          l.push({ nom: signeDuPre(nom, c, r), x, z, tour: (alea(c, r, 304) - 0.5) * 1.1 + (BETES.test(nom) && alea(c, r, 306) < 0.5 ? Math.PI : 0), taille: ECHELLE * (0.88 + alea(c, r, 305) * 0.26) });
          break;
        }
      }
    return l;
  }

  private async semer(t: Tuile): Promise<void> {
    t.etat = 'monte';
    const poses = this.poses(t);
    if (this.monde.dessous === 0 && !t.luit) for (const p of poses) if (LUISANTS[p.nom]) this.clartes.push({ x: p.x, z: p.z, ...LUISANTS[p.nom]! });
    t.luit = true;
    if (!poses.length) return void (t.etat = 'semee');
    try {
      const [{ m, ombre }, ...formes] = await Promise.all([matiereBatie(), ...poses.map((p) => geometrieBatie(p.nom))]);
      if (this.mort) return;
      t.mesh = new THREE.Mesh(fondre(poses, formes, this.relief), m);
      t.mesh.customDepthMaterial = ombre;
      t.mesh.castShadow = t.mesh.receiveShadow = true;
      this.groupe.add(t.mesh);
      t.etat = 'semee';
      habillerPre(t.mesh, poses, formes, reliefBati, g => fondre(poses, g, this.relief));
    } catch {
      /* sans réseau, on retente plus tard, pas à chaque image */
      setTimeout(() => (t.etat = 'friche'), 5000);
    }
  }

  liberer(): void {
    this.mort = true;
    for (const t of this.tuiles) t.mesh?.geometry.dispose();
  }
}

/** Toutes les formes d'une tuile en un maillage, chacune à sa place, à sa taille et les pieds au sol. */
function fondre(poses: readonly Pose[], formes: readonly THREE.BufferGeometry[], relief: Relief): THREE.BufferGeometry {
  const ns = formes.reduce((s, g) => s + g.getAttribute('position').count, 0);
  const ni = formes.reduce((s, g) => s + g.index!.count, 0);
  const pos = new Float32Array(ns * 3);
  const nor = new Int8Array(ns * 4);
  const toile = new Int16Array(ns * 2);
  const sorte = new Uint8Array(ns * 4);
  const teinte = new Uint8Array(ns * 4);
  const index = ns > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let s = 0;
  let k = 0;
  for (const [j, g] of formes.entries()) {
    const { x, z, tour, taille } = poses[j]!;
    const y = relief.hauteur(x, z) - 0.015;
    const [co, si] = [Math.cos(tour), Math.sin(tour)];
    const a = (nom: string): THREE.TypedArray => (g.getAttribute(nom) as THREE.BufferAttribute).array;
    const [p, n] = [a('position'), a('normal')];
    const nb = p.length / 3;
    for (let i = 0; i < nb; i++) {
      const [px, pz, nx, nz] = [p[i * 3]!, p[i * 3 + 2]!, n[i * 4]!, n[i * 4 + 2]!];
      pos[(s + i) * 3] = x + (px * co + pz * si) * taille;
      pos[(s + i) * 3 + 1] = y + p[i * 3 + 1]! * taille;
      pos[(s + i) * 3 + 2] = z + (pz * co - px * si) * taille;
      nor[(s + i) * 4] = nx * co + nz * si;
      nor[(s + i) * 4 + 1] = n[i * 4 + 1]!;
      nor[(s + i) * 4 + 2] = nz * co - nx * si;
    }
    toile.set(a('aToile'), s * 2);
    sorte.set(a('aSorte'), s * 4);
    teinte.set(a('aTeinte'), s * 4);
    /* le quatrième octet dit : je m'efface devant le héros */
    for (let i = 0; i < nb; i++) teinte[(s + i) * 4 + 3] = 255;
    const id = g.index!.array;
    for (let i = 0; i < id.length; i++) index[k + i] = id[i]! + s;
    s += nb;
    k += id.length;
  }
  const f = new THREE.BufferGeometry();
  f.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  f.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  f.setAttribute('aToile', new THREE.BufferAttribute(toile, 2));
  f.setAttribute('aSorte', new THREE.BufferAttribute(sorte, 4));
  f.setAttribute('aTeinte', new THREE.BufferAttribute(teinte, 4, true));
  f.setIndex(new THREE.BufferAttribute(index, 1));
  f.computeBoundingSphere();
  return f;
}
