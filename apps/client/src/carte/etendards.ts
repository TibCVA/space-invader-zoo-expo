/**
 * L'étendard de chaque héros : une hampe plantée à sa selle, un grand drap aux armes de sa maison qui flotte derrière lui.
 * Il monte et descend avec sa bête, se couche au galop et passe de l'autre côté quand le cavalier se retourne.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { communs, habiller, vue } from '../rendu/communs.js';
import { enEtoffe, teindre } from '../rendu/etoffes.js';
import type { Personnage } from '../rendu/figurine.js';

/** En cases : la hampe, puis le drap. */
const [HAMPE, LARGE, HAUT] = [1.12, 0.62, 0.4];
/** Ils penchent comme le cavalier : loin du spectateur, pour qu'on les lise d'en haut. */
const PENCHE = 0.3;
const [X, Y, Z, PIED, MAT] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];

function hampe(): THREE.BufferGeometry {
  const teinter = (g: THREE.BufferGeometry, c: number): THREE.BufferGeometry => {
    const t = new THREE.Color(c);
    const n = g.attributes['position']!.count;
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => t.toArray()[i % 3]!), 3));
    return g;
  };
  return mergeGeometries([
    teinter(new THREE.CylinderGeometry(0.011, 0.016, HAMPE, 6).translate(0, HAMPE / 2, 0), 0x6b4a2c),
    teinter(new THREE.SphereGeometry(0.026, 8, 6).translate(0, HAMPE, 0), 0xe0b04a),
    teinter(new THREE.ConeGeometry(0.022, 0.085, 6).translate(0, HAMPE + 0.06, 0), 0xe0b04a),
  ])!;
}

function drap(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(LARGE, HAUT, 14, 4).translate(LARGE / 2, -HAUT / 2, 0);
  const p = g.attributes['position'] as THREE.BufferAttribute;
  /* deux pointes, et un bas qui remonte un peu vers elles */
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i) / LARGE;
    const m = 1 - Math.abs(p.getY(i) / HAUT + 0.5) * 2;
    p.setX(i, p.getX(i) - Math.max(0, k - 0.45) * m * LARGE * 0.42);
    p.setY(i, p.getY(i) * (1 - 0.16 * k) - 0.05 * k * k);
  }
  return g;
}

export class Etendards {
  readonly groupe = new THREE.Group();
  private readonly hampes: THREE.InstancedMesh;
  private readonly draps: THREE.InstancedMesh;
  private readonly armes: THREE.InstancedBufferAttribute;
  /** de quel côté flotte chacun : 1 vers la droite de l'écran, −1 vers la gauche ; et l'élan qui le couche */
  private readonly etats = new Map<string, { cote: number; elan: number; tete: THREE.Vector3; drap: THREE.Vector3 }>();
  private n = 0;

  constructor(private readonly place: number) {
    this.hampes = new THREE.InstancedMesh(hampe(), habiller(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), { neige: false }), place);
    this.draps = new THREE.InstancedMesh(
      drap(),
      enEtoffe(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), {
        sommet: /* glsl */ `{ float k=position.x/${LARGE.toFixed(2)}, w=uT*(5.2+uVent)-position.x*11.+float(gl_InstanceID)*2.1; transformed.z+=(sin(w)+.35*sin(w*1.7+position.y*7.))*.07*k; transformed.y+=sin(w*.8+1.)*.022*k; transformed.x-=.03*k*(.5+.5*cos(w)); }`,
        fragNormale: '{ vec3 dn=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition))); normal=normalize(mix(normal*faceDirection,dot(dn,normalize(vViewPosition))<0.?-dn:dn,.8)); }',
        /* de nuit aussi, on sait qui vient */
        fragEmission: 'totalEmissiveRadiance+=diffuseColor.rgb*(.16+uNuit*.55);',
      }),
      place,
    );
    this.armes = teindre(this.draps, place);
    for (const m of [this.hampes, this.draps]) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      this.groupe.add(m);
    }
  }

  /** Pose l'étendard d'un héros pour cette image ; `montrer` termine. */
  porter(uid: string, groupe: THREE.Object3D, cap: number, f: Personnage | null, enMarche: boolean, choisi: boolean, rang: number, dt: number): void {
    if (this.n >= this.place) return;
    const lacet = cap - vue.azimut;
    const s = Math.sin(lacet);
    let e = this.etats.get(uid);
    if (!e) this.etats.set(uid, (e = { cote: s < 0 ? 1 : -1, elan: 0, tete: new THREE.Vector3(), drap: new THREE.Vector3() }));
    /* il flotte derrière : vers la gauche quand on va à droite, et il ne bat pas d'un côté à l'autre quand on vient droit sur nous */
    const vers = Math.abs(s) > 0.25 ? -Math.sign(s) : Math.sign(e.cote) || -1;
    e.cote += (vers - e.cote) * Math.min(1, dt * 6);
    e.elan += ((enMarche ? 1 : 0) - e.elan) * Math.min(1, dt * 5);
    const t = vue.azimut + Math.PI / 2 - e.cote * (Math.PI / 2 - 0.45 * Math.cos(lacet));
    X.set(Math.cos(t), 0, -Math.sin(t));
    const [fx, fz] = [Math.sin(cap), Math.cos(cap)];
    const recul = PENCHE + Math.tan(vue.dresse);
    const dos = 0.1 + e.elan * 0.16 + Math.sin(communs.uT.value * 1.7 + this.n) * 0.015;
    Y.set(-Math.sin(vue.azimut) * recul - fx * dos, 1, -Math.cos(vue.azimut) * recul - fz * dos).normalize();
    X.addScaledVector(Y, -X.dot(Y)).normalize();
    Z.crossVectors(X, Y);
    const selle = f?.selle;
    PIED.copy(groupe.position);
    if (selle) PIED.add(selle);
    else PIED.y += 0.45;
    const k = groupe.scale.x * (choisi ? 1.14 : 1);
    MAT.makeBasis(Z.clone().multiplyScalar(k), Y.clone().multiplyScalar(k), X.clone().multiplyScalar(-k)).setPosition(PIED);
    this.hampes.setMatrixAt(this.n, MAT);
    e.tete.copy(groupe.position).addScaledVector(Y, (f?.hauteur ?? 1) * groupe.scale.x);
    PIED.addScaledVector(Y, (HAMPE - 0.03) * k);
    e.drap.copy(PIED).addScaledVector(X, LARGE * 0.5 * k).addScaledVector(Y, -HAUT * 0.5 * k);
    MAT.makeBasis(X.multiplyScalar(k), Y.multiplyScalar(k), Z.multiplyScalar(k)).setPosition(PIED);
    this.draps.setMatrixAt(this.n, MAT);
    this.armes.setX(this.n++, rang);
  }

  /** Où sont, à l'image, la tête du cavalier et le milieu de son drapeau : on le touche là aussi. */
  silhouette(uid: string): { readonly tete: THREE.Vector3; readonly drap: THREE.Vector3 } | null {
    return this.etats.get(uid) ?? null;
  }

  montrer(): void {
    this.hampes.count = this.draps.count = this.n;
    this.hampes.instanceMatrix.needsUpdate = this.draps.instanceMatrix.needsUpdate = this.armes.needsUpdate = true;
    this.n = 0;
  }

  oublier(uid: string): void {
    this.etats.delete(uid);
  }

  liberer(): void {
    for (const m of [this.hampes, this.draps]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
