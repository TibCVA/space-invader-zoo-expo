/**
 * Ce qui fait une grotte d'un pays sans ciel : des lumières de couleur qui sortent des plantes, de la lave et des
 * lanternes, ce qui flotte dans l'air de chaque contrée, et le jour qui tombe droit par les remontées.
 */
import * as THREE from 'three';
import { REGIONS, TERRAINS, type RegionId, type WorldMap } from '@auvergne/engine';
import { communs, GLSL_BRUIT } from '../rendu/communs.js';
import type { Emission } from '../rendu/particules.js';
import type { Espece } from './foret.js';

export type Teinte = readonly [number, number, number];

/** Ce que chaque plante jette autour d'elle : force, rayon en cases, pour une plante d'une case. */
export const CLARTES: Partial<Record<Espece, readonly [number, number]>> = { cristal: [0.85, 1.9], eclat: [0.6, 1.3], champignon: [0.4, 1.5], mousseron: [0.42, 1.2] };
/** Une lumière posée au sol : où, combien, jusqu'où, de quelle couleur. */
export interface Clarte {
  readonly x: number;
  readonly z: number;
  readonly force: number;
  readonly rayon: number;
  readonly teinte?: Teinte;
}
/** points par case de la nappe */
const FIN = 2;
/** La nappe des lumières posées au sol, en plan : ce que `lueurs` (communs.ts) relit sur tout ce qui s'y tient. */
export class Nappe {
  readonly texture: THREE.DataTexture;
  private readonly data: Uint8Array;
  /** ce qui y brille toujours : plantes, lave, lanternes */
  private fond: Uint8Array | null = null;

  constructor(
    private readonly cols: number,
    private readonly rows: number,
  ) {
    this.data = new Uint8Array(cols * rows * FIN * FIN * 4);
    this.texture = new THREE.DataTexture(this.data as Uint8Array<ArrayBuffer>, cols * FIN, rows * FIN);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  private poser(data: Uint8Array, { x: px, z: pz, force, rayon, teinte = [1, 0.72, 0.44] }: Clarte): void {
    const [w, h] = [this.cols * FIN, this.rows * FIN];
    const [x, z, r] = [px * FIN, pz * FIN, rayon * FIN];
    for (let j = Math.max(0, Math.floor(z - r * 2)); j < Math.min(h, z + r * 2); j++)
      for (let i = Math.max(0, Math.floor(x - r * 2)); i < Math.min(w, x + r * 2); i++) {
        const v = 255 * Math.sqrt(force * Math.exp(-((i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2) / (r * r)));
        const k = (j * w + i) * 4;
        /* la valeur est rangée en racine : le lointain d'un halo garde ses nuances */
        for (const c of [0, 1, 2] as const) data[k + c] = Math.min(255, Math.hypot(data[k + c]!, v * teinte[c]));
      }
  }

  /** Une lumière qui ne s'éteindra plus. */
  garder(c: Clarte): void {
    this.poser((this.fond ??= new Uint8Array(this.data.length)), c);
  }

  /** Rallume tout : ce qui est gardé, et les lumières du moment. */
  peindre(l: readonly Clarte[] = []): void {
    if (this.fond) this.data.set(this.fond);
    else this.data.fill(0);
    for (const c of l) this.poser(this.data, c);
    this.texture.needsUpdate = true;
  }

  liberer(): void {
    this.texture.dispose();
  }
}

const [EAU, CHEMINEES] = [TERRAINS.indexOf('eau'), REGIONS.indexOf('cheminees')];
/** Ce que la lave des Cheminées éclaire, case par case. */
export function clartesDeLave(m: WorldMap): Clarte[] {
  const l: Clarte[] = [];
  for (let i = 0; i < m.terrain.length; i++) if (m.terrain[i] === EAU && m.region[i] === CHEMINEES) l.push({ x: (i % m.cols) + 0.5, z: Math.floor(i / m.cols) + 0.5, force: 0.3, rayon: 1.7, teinte: LAVE });
  return l;
}
/** Où l'eau d'En-Bas est de la lave, de 0 à 1 : chez les Cheminées, et le passage se fait doucement. */
export function laveDe(m: WorldMap): (x: number, z: number) => number {
  const en = (c: number, r: number): number => (m.region[Math.min(m.rows - 1, Math.max(0, r)) * m.cols + Math.min(m.cols - 1, Math.max(0, c))] === CHEMINEES ? 1 : 0);
  return (x, z) => {
    const [c, r] = [Math.floor(x - 0.5), Math.floor(z - 0.5)];
    const [u, v] = [x - 0.5 - c, z - 0.5 - r];
    return (en(c, r) * (1 - u) + en(c + 1, r) * u) * (1 - v) + (en(c, r + 1) * (1 - u) + en(c + 1, r + 1) * u) * v;
  };
}

export const LAVE: Teinte = [1, 0.36, 0.08];
export const LANTERNE: Teinte = [1, 0.68, 0.34];
export const JOUR: Teinte = [0.86, 0.95, 1];

/** La couleur d'une plante, ramenée à une lumière : la plus forte de ses trois teintes vaut un. */
export function lumiereDe(c: THREE.Color): Teinte {
  const m = Math.max(c.r, c.g, c.b, 1e-3);
  return [c.r / m, c.g / m, c.b / m];
}

/** Ce qui flotte : des lucioles au gour, des spores à la Vaure, de la poussière de fluorine, des gouttes, des braises. */
type Souffle = Omit<Emission, 'en' | 'nombre'>;
export const SOUFFLES: Partial<Record<RegionId, Souffle>> = {
  gour_des_fades: { grain: 'magie', couleur: 0x8ff5e4, couleur2: 0x3fb8c8, rayon: 0.3, vitesse: 0.12, vers: new THREE.Vector3(0.05, 0.1, 0.03), duree: 4.5, taille: 0.13 },
  cavernes_vaure: { grain: 'magie', couleur: 0xffc26a, couleur2: 0xb07cff, rayon: 0.4, vitesse: 0.08, vers: new THREE.Vector3(0.08, 0.16, 0.02), duree: 5, taille: 0.1 },
  filon_luisant: { grain: 'magie', couleur: 0xe6ff9a, couleur2: 0x8fd04a, rayon: 0.3, vitesse: 0.06, vers: new THREE.Vector3(0.02, 0.05, 0), duree: 3.6, taille: 0.09 },
  mer_sans_soleil: { grain: 'magie', couleur: 0xa8d8ff, couleur2: 0x5a8fe0, rayon: 0.4, vitesse: 0.06, vers: new THREE.Vector3(0.1, 0.06, 0.04), duree: 4.6, taille: 0.1 },
  cheminees: { grain: 'etincelle', couleur: 0xff9a3c, couleur2: 0xff3a10, rayon: 0.4, vitesse: 0.25, vers: new THREE.Vector3(0.12, 0.7, 0.05), gravite: 0.12, duree: 3.2, taille: 0.075 },
};

let colonne: THREE.BufferGeometry | null = null;
let rayon: THREE.ShaderMaterial | null = null;
/** Le jour descend par le trou d'une remontée : on le voit de loin, et l'on sait par où sortir. */
export function puitsDeJour(): THREE.Mesh {
  colonne ??= new THREE.CylinderGeometry(0.34, 0.86, 6.5, 28, 1, true).translate(0, 3.2, 0);
  rayon ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { uT: communs.uT, uBruit: communs.uBruit },
    vertexShader: 'varying vec2 vUv; varying vec3 vN,vV; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }',
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vN,vV; uniform float uT; ${GLSL_BRUIT}
      void main(){ float bord=abs(dot(normalize(vN),normalize(vV))); float raies=.55+.6*bruit(vec2(vUv.x*22.,uT*.12)); float a=pow(bord,1.6)*raies*smoothstep(0.,.1,vUv.y)*smoothstep(1.,.15,vUv.y);
        a*=.75+.5*bruit(vec2(vUv.x*9.+uT*.05,vUv.y*7.-uT*.22)); gl_FragColor=vec4(vec3(.8,.92,1.)*a*.34,a*.34); }`,
  });
  const m = new THREE.Mesh(colonne, rayon);
  m.renderOrder = 6;
  m.raycast = () => undefined;
  return m;
}
