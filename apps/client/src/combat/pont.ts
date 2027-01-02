/** Le pont-levis : le battant de la porte, qui bascule au-dehors et se couche au pied du mur, retenu par ses deux chaînes. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { habiller } from '../rendu/communs.js';

const MAILLONS = 9;
/** Où la chaîne sort du mur, et où elle tient le tablier (le long du battant, puis de part et d'autre). */
const POULIE = [-0.15, 0.71] as const;
const ANNEAU = 0.55;
const ECART = 0.135;

let fer: THREE.MeshStandardMaterial | null = null;

/** Une chaîne longue d'une unité, pendue sous son point d'attache : on l'étire d'un bout à l'autre. */
function chaine(): THREE.BufferGeometry {
  return mergeGeometries(
    Array.from({ length: MAILLONS }, (_, i) =>
      new THREE.TorusGeometry(0.5, 0.17, 4, 7).scale(0.017, 1.25 / MAILLONS, 0.017).rotateY(i % 2 ? Math.PI / 2 : 0).translate(0, (i + 0.5) / MAILLONS, 0),
    ),
  )!;
}

export class PontLevis {
  private readonly chaines: THREE.Mesh[] = [];
  private readonly pied: THREE.Vector3;
  private readonly repos: THREE.Euler;

  /** `porte` : la pièce dressée, son battant posé sur son pied. Rien si elle est abattue. */
  static de(porte: THREE.Object3D): PontLevis | null {
    const battant = porte.getObjectByName('battant');
    return battant ? new PontLevis(porte, battant) : null;
  }

  private constructor(porte: THREE.Object3D, private readonly battant: THREE.Object3D) {
    this.pied = battant.position.clone();
    this.repos = battant.rotation.clone();
    fer ??= habiller(new THREE.MeshStandardMaterial({ color: 0x3b3a3c, roughness: 0.5, metalness: 0.6 }), { neige: false, horsCarte: true });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(chaine(), fer);
      m.name = 'chaine';
      m.castShadow = true;
      porte.add(m);
      this.chaines.push(m);
    }
  }

  /** 0 : levé, il ferme la porte. 1 : couché, on passe. */
  pencher(k: number): void {
    const a = k * (Math.PI / 2);
    this.battant.rotation.set(this.repos.x * (1 - k), this.repos.y * (1 - k), this.repos.z * (1 - k) + a);
    this.battant.position.set(this.pied.x - 0.03 * k, this.pied.y + 0.012 * k, this.pied.z);
    const bout = new THREE.Vector3(this.pied.x - ANNEAU * Math.sin(a) - 0.03, this.pied.y + ANNEAU * Math.cos(a) + 0.03 * k, 0);
    this.chaines.forEach((m, i) => {
      const s = i ? 1 : -1;
      m.position.set(POULIE[0], POULIE[1], s * (ECART + 0.03));
      const vers = new THREE.Vector3(bout.x, bout.y, s * ECART).sub(m.position);
      const l = vers.length();
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vers.divideScalar(l));
      m.scale.set(1, l, 1);
    });
  }
}

/** Ce qui s'abaisse ne cache plus la porte : le doigt y désigne la case, pas l'ouvrage. */
export const duPont = (o: THREE.Object3D): boolean => o.name === 'battant' || o.name === 'chaine';
