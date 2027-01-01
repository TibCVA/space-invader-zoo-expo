import * as THREE from 'three';
import { vue } from '../communs.js';
import { DUREES, type Geste, type Morphologie, type Troupe } from '../figurine.js';
import { alleger } from './allege.js';
import { chargerFigure } from './atelier.js';
export { volumeDuLoup } from './atelier.js';
import { poser } from './gestes.js';

type Uniformes = Record<'livree' | 'contour' | 'eclat' | 'peint', THREE.IUniform<THREE.Vector4>> & { presence: THREE.IUniform<number> };
type Action = { geste: Geste; k: number; duree: number; impact: number; surImpact?: () => void; fin: () => void };
type Appui = { i: number; centre: THREE.Vector3; rayon: number };

const VERTICAL = new THREE.Vector3(0, 1, 0);
const POINT = new THREE.Vector3();
const INVERSE = new THREE.Matrix4();
const RAYON = new THREE.Ray();
const COULEUR = new THREE.Color();
const { clamp } = THREE.MathUtils;

/**
 * Le placement des pastilles interroge chaque troupe plusieurs fois par image. Une boîte
 * dans le repère de chaque os suit sa pose sans recalculer toute la peau sur le processeur.
 * La semelle est dans ce même repère. Ces mesures au repos sont communes aux exemplaires.
 */
function mesurer(peau: THREE.SkinnedMesh) {
  const { geometry, skeleton, bindMatrix } = peau;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const boites = skeleton.bones.map(() => new THREE.Box3());
  const semelles = skeleton.bones.map((os) => /^pied[1-4]$/.test(os.name) ? new THREE.Box3() : null);
  let haut = 0;
  for (let j = 0; j < position.count; j++) {
    let k = 0;
    for (let n = 1; n < 4; n++) if (skinWeight.getComponent(j, n) > skinWeight.getComponent(j, k)) k = n;
    const i = skinIndex.getComponent(j, k);
    POINT.fromBufferAttribute(position, j);
    haut = Math.max(haut, POINT.y);
    semelles[i]?.expandByPoint(POINT);
    boites[i].expandByPoint(POINT.applyMatrix4(bindMatrix).applyMatrix4(skeleton.boneInverses[i]));
  }
  const pieds: Appui[] = [];
  let avant = 0, rayon = 0;
  for (const [i, semelle] of semelles.entries()) {
    if (!semelle || semelle.isEmpty()) continue;
    const centre = semelle.getCenter(new THREE.Vector3()).setY(semelle.min.y);
    const r = clamp(semelle.getSize(POINT).z * 0.85, 0.055, 0.18);
    rayon = Math.max(rayon, Math.hypot(centre.x, centre.z) + r * 0.5);
    avant = Math.max(avant, semelle.max.z);
    pieds.push({ i, centre: centre.applyMatrix4(bindMatrix).applyMatrix4(skeleton.boneInverses[i]), rayon: r });
  }
  if (!pieds.length || !(haut > 0)) throw new Error('Appuis ou hauteur absents du modèle');
  return { boites, pieds, haut, avant, rayon, frappe: 0 };
}

const mesures = new WeakMap<THREE.BufferGeometry, ReturnType<typeof mesurer>>();

function rendre(peau: THREE.SkinnedMesh): void {
  peau.skeleton.dispose();
  if (Array.isArray(peau.material)) peau.material.forEach((m) => m.dispose());
  else peau.material.dispose();
  peau.customDepthMaterial?.dispose();
}

let exemplaires = 0;

/** Le cap fourni par la scène est un cap du monde. La caméra ne sert qu'à projeter les appuis. */
export class Interprete implements Troupe {
  readonly groupe = new THREE.Group();
  readonly peinte = false;
  readonly tombera = true;
  gisant = false;
  marche = false;
  pente = 0;
  terrain: ((x: number, z: number) => number) | null = null;
  private readonly corps = new THREE.Group();
  private readonly u: Uniformes;
  private readonly mesures: ReturnType<typeof mesurer>;
  private readonly taille: number;
  /* chacun son souffle : deux meutes ne remuent pas la queue d'un même geste. Le premier part de zéro. */
  private temps = (exemplaires++ * 2.37) % 19;
  private phase = 0;
  private cadence = 9;
  private allant = 0;
  private action: Action | null = null;
  private libere = false;

  private constructor(private readonly nom: string, private readonly peau: THREE.SkinnedMesh, readonly hauteur: number) {
    if (!(peau.material instanceof THREE.MeshStandardMaterial)) throw new Error('Matière de figure absente');
    this.u = peau.material.userData as Uniformes;
    this.mesures = mesures.get(peau.geometry) ?? mesurer(peau);
    mesures.set(peau.geometry, this.mesures);
    this.taille = hauteur * 0.9;
    this.corps.scale.setScalar(this.taille);
    this.corps.add(peau);
    this.groupe.add(this.corps);
    peau.castShadow = peau.receiveShadow = true;
    alleger(peau, hauteur);
    // Le premier calcul automatique de Three ne connaît que la pose de repos.
    peau.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0), 1.55);
    this.poser();
  }

  static async creer(nom: string, morpho: Morphologie, horsCarte: boolean): Promise<Interprete> {
    const peau = await chargerFigure(nom, horsCarte);
    try {
      return new Interprete(nom, peau, morpho.hauteur);
    } catch (erreur) {
      rendre(peau);
      throw erreur;
    }
  }

  apprendre(): void { /* Les attitudes peintes ne sont utiles qu'au repli. */ }
  orienter(cap: number): void { if (!this.gisant) this.groupe.rotation.y = cap; }
  regarder(droite: boolean): void { this.orienter(droite ? Math.PI / 2 : -Math.PI / 2); }
  get tournure(): number { return this.groupe.rotation.y - vue.azimut; }
  get sens(): number { return Math.sin(this.tournure) < 0 ? -1 : 1; }
  get cime(): number { return this.taille * this.mesures.haut; }
  get rayon(): number { return this.taille * this.mesures.rayon; }
  get devant(): number { return this.taille * this.mesures.avant * this.groupe.scale.x; }

  galoper(v: number): void {
    const foulee = this.nom === 'ermitage_t3' ? 0.40 : this.mesures.pieds.length === 2 ? 0.72 : 0.64;
    this.cadence = 2 * Math.PI * v / (foulee * this.taille);
  }

  eclat(couleur: THREE.ColorRepresentation, force: number): void {
    const c = COULEUR.set(couleur);
    this.u.eclat.value.set(c.r, c.g, c.b, force);
  }

  contour(couleur: THREE.ColorRepresentation, epais: number, force = 1): void {
    const c = COULEUR.set(couleur);
    this.u.contour.value.set(c.r, c.g, c.b, epais > 0 ? force : 0);
  }

  livree(couleur: THREE.ColorRepresentation): void {
    const c = COULEUR.set(couleur).offsetHSL(0, 0.1, 0.01);
    this.u.livree.value.set(c.r, c.g, c.b, 1);
  }

  peindre(c: THREE.Color): void { this.u.peint.value.set(c.r, c.g, c.b, 1); }

  paraitre(k: number): void {
    this.u.presence.value = k;
    this.peau.castShadow = k > 0.5;
  }

  /** À l'impact, la cible est sur l'axe +Z du modèle, quel que soit le cap du monde. */
  portee(): number {
    const { peau, mesures: m } = this;
    if (!m.frappe) {
      poser(this.nom, peau, 0, 0, 0, 'assaut', DUREES.assaut[1]);
      this.groupe.updateMatrixWorld(true);
      const p = peau.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        peau.applyBoneTransform(i, POINT.fromBufferAttribute(p, i));
        if (Math.abs(POINT.x) <= 0.32) m.frappe = Math.max(m.frappe, POINT.z);
      }
      this.poser();
    }
    return this.taille * m.frappe * this.groupe.scale.x;
  }

  touche(rayon: THREE.Ray): number | null {
    if (this.gisant || this.libere || this.u.presence.value <= 0) return null;
    this.peau.updateWorldMatrix(true, false);
    RAYON.copy(rayon).applyMatrix4(INVERSE.copy(this.peau.matrixWorld).invert());
    if (!RAYON.intersectsSphere(this.peau.boundingSphere!)) return null;
    this.peau.updateMatrixWorld(true);
    let distance = Infinity;
    for (const [i, boite] of this.mesures.boites.entries()) {
      if (boite.isEmpty()) continue;
      const monde = this.peau.skeleton.bones[i].matrixWorld;
      RAYON.copy(rayon).applyMatrix4(INVERSE.copy(monde).invert());
      if (RAYON.intersectBox(boite, POINT)) distance = Math.min(distance, POINT.applyMatrix4(monde).distanceTo(rayon.origin));
    }
    return distance < Infinity ? distance : null;
  }

  /** Le jeu remet ensuite l'échelle du groupe et l'azimut de la caméra sur chaque ombre. */
  pieds(): readonly (readonly [number, number, number, number])[] {
    this.groupe.updateWorldMatrix(true, true);
    INVERSE.copy(this.groupe.matrixWorld).invert();
    const co = Math.cos(this.tournure), si = Math.sin(this.tournure);
    return this.mesures.pieds.map(({ i, centre, rayon }) => {
      const { x, y, z } = POINT.copy(centre).applyMatrix4(this.peau.skeleton.bones[i].matrixWorld).applyMatrix4(INVERSE);
      const force = clamp(1 - y * 8 / this.taille, 0, 1);
      return [x * co + z * si, z * co - x * si, rayon * this.taille, force] as const;
    });
  }

  /** Sur la carte, épouse la pente locale dans les deux axes du corps. Au combat le sol est horizontal. */
  private asseoir(): void {
    let dx = Math.cos(this.tournure) * this.pente, dz = Math.sin(this.tournure) * this.pente;
    if (this.terrain) {
      const sol = this.terrain;
      const { x, z } = this.groupe.getWorldPosition(POINT);
      const r = this.rayon, a = r * Math.cos(this.groupe.rotation.y), b = r * Math.sin(this.groupe.rotation.y);
      dx = (sol(x + a, z - b) - sol(x - a, z + b)) / (2 * r);
      dz = (sol(x + b, z + a) - sol(x - b, z - a)) / (2 * r);
    }
    this.corps.quaternion.setFromUnitVectors(VERTICAL, POINT.set(clamp(-dx, -0.32, 0.32), 1, clamp(-dz, -0.32, 0.32)).normalize());
  }

  private poser(): void {
    const action = this.action;
    poser(this.nom, this.peau, this.temps, this.phase, this.allant, action?.geste ?? (this.gisant ? 'mort' : null), action?.k ?? (this.gisant ? 1 : 0));
  }

  jouer(geste: Geste, surImpact?: () => void, vitesse = 1): Promise<void> {
    if (this.libere || (this.gisant && geste !== 'releve')) return Promise.resolve(surImpact?.());
    const [duree, impact] = DUREES[geste];
    return new Promise((fin) => {
      const precedent = this.action;
      this.action = { geste, k: 0, duree: duree / vitesse, impact, surImpact, fin };
      precedent?.fin();
      precedent?.surImpact?.();
    });
  }

  gesir(): void {
    this.action?.fin();
    this.action = null;
    this.gisant = true;
    this.allant = 0;
    this.u.eclat.value.set(0.05, 0.04, 0.03, 0.5);
    this.poser();
  }

  animer(dt: number): void {
    const a = this.action;
    if (this.libere || (!a && this.gisant)) return;
    this.temps += dt;
    this.allant += ((this.marche && !this.gisant ? 1 : 0) - this.allant) * Math.min(1, dt * 9);
    if (this.allant > 0.001) this.phase += this.cadence * dt;
    const e = this.u.eclat.value;
    e.w = Math.max(0, e.w - dt * 3.2);
    if (a) {
      a.k = Math.min(1, a.k + dt / a.duree);
      if (a.geste === 'mort' || a.geste === 'releve') {
        const chute = a.geste === 'mort' ? a.k : 1 - a.k;
        this.gisant = chute >= 0.5;
        if (chute >= 0.5) e.set(0.05, 0.04, 0.03, chute - 0.5);
      }
    }
    this.asseoir();
    this.poser();
    if (!a) return;
    if (a.surImpact && a.k >= a.impact) {
      const impact = a.surImpact;
      a.surImpact = undefined;
      impact();
    }
    if (a.k === 1 && this.action === a) {
      this.action = null;
      a.fin();
    }
  }

  liberer(): void {
    if (this.libere) return;
    this.libere = true;
    this.groupe.removeFromParent();
    rendre(this.peau);
    this.action?.fin();
    this.action = null;
  }
}
