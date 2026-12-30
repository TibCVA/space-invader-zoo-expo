/**
 * L'assise d'une figure peinte sur le terrain de la carte : une nappe qui épouse le relief,
 * plus noire sous chaque pied, et au besoin un cercle à la couleur de sa maison.
 * Sans elle, un dessin flotte ; avec elle, il pèse.
 */
import * as THREE from 'three';
import { communs } from './communs.js';
import type { Personnage } from './figurine.js';

const [NX, NZ, LX, LZ] = [10, 8, 1.35, 1.05];
const SOMMETS = (NX + 1) * (NZ + 1);

const SOMMET = 'varying vec2 v; attribute vec2 plan; void main(){ v=plan; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const FRAGMENT = /* glsl */ `varying vec2 v; uniform vec3 uPieds[4]; uniform vec4 uCercle; uniform vec3 uCorps; uniform float uForce,uNuit;
void main(){
  float libre=1.; for(int i=0;i<4;i++){ if(uPieds[i].z<=0.) break; vec2 q=(v-uPieds[i].xy)/vec2(uPieds[i].z,uPieds[i].z*.6); libre*=1.-.88*exp(-dot(q,q)*1.4); }
  vec2 c=(v-uCorps.xy)/vec2(uCorps.z,uCorps.z*.5); libre*=1.-.62*exp(-dot(c,c)*1.3); float noir=(1.-libre)*uForce;
  vec2 a=(v-uCorps.xy)/vec2(uCercle.a+.0001,uCercle.a*.58+.0001); float r=length(a); float l=fwidth(r); float an=uCercle.a>0.?smoothstep(1.+l,1.,r)*(smoothstep(.89-l,.89,r)*.62+smoothstep(.2,.95,r)*.24):0.;
  float al=an+noir*(1.-an); gl_FragColor=vec4(mix(vec3(.02,.018,.03),uCercle.rgb*mix(1.,.55,uNuit),an/max(al,1e-3)),al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Assise {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ou = new THREE.Vector3(Infinity, 0, 0);
  private sens = 0;
  private cercle: boolean;

  /** `maison` : la couleur du cercle, s'il en faut un. */
  constructor(private readonly sol: (x: number, z: number) => number, maison?: THREE.Color) {
    this.cercle = Boolean(maison);
    const g = new THREE.BufferGeometry();
    const plan = new Float32Array(SOMMETS * 2);
    const tri: number[] = [];
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const n = j * (NX + 1) + i;
        plan.set([(i / NX - 0.5) * 2 * LX, (j / NZ - 0.5) * 2 * LZ], n * 2);
        if (i < NX && j < NZ) tri.push(n, n + NX + 1, n + 1, n + 1, n + NX + 1, n + NX + 2);
      }
    g.setAttribute('plan', new THREE.BufferAttribute(plan, 2));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SOMMETS * 3), 3));
    g.setIndex(tri);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -6,
        uniforms: {
          uPieds: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) },
          uCorps: { value: new THREE.Vector3(0, 0, 0.5) },
          uCercle: { value: new THREE.Vector4(maison?.r ?? 0, maison?.g ?? 0, maison?.b ?? 0, 0) },
          uForce: { value: 1 },
          uNuit: communs.uNuit,
        },
        vertexShader: SOMMET,
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Suit la figure ; tant qu'elle ne bouge pas, rien n'est recalculé. `groupe` porte la nappe et la figure. */
  poser(f: Personnage, groupe: THREE.Object3D, azimut: number, site: number): void {
    const p = f.groupe.position;
    const [x0, z0] = [groupe.position.x + p.x, groupe.position.z + p.z];
    const sens = f.sens * 100 + azimut + Math.round(site * 20) * 10 + Math.round((f.tournure ?? 0) * 25) * 1e4;
    if (sens === this.sens && (x0 - this.ou.x) ** 2 + (z0 - this.ou.z) ** 2 < 1e-6) return;
    this.sens = sens;
    this.ou.set(x0, 0, z0);
    const [c, s] = [Math.cos(azimut), Math.sin(azimut)];
    const plan = this.mesh.geometry.attributes['plan'] as THREE.BufferAttribute;
    const pos = this.mesh.geometry.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < plan.count; i++) {
      const [a, b] = [plan.getX(i), plan.getY(i)];
      const [x, z] = [a * c + b * s, b * c - a * s];
      pos.setXYZ(i, p.x + x, this.sol(x0 + x, z0 + z) - groupe.position.y + 0.012, p.z + z);
    }
    pos.needsUpdate = true;
    const u = this.mesh.material.uniforms;
    const pieds = f.pieds(site);
    let [x1, x2, z1, z2] = [Infinity, -Infinity, Infinity, -Infinity];
    (u['uPieds']!.value as THREE.Vector3[]).forEach((v, i) => {
      const q = pieds[i];
      v.set(q?.[0] ?? 0, q?.[1] ?? 0, q?.[2] ?? 0);
      if (q) [x1, x2, z1, z2] = [Math.min(x1, q[0]), Math.max(x2, q[0]), Math.min(z1, q[1]), Math.max(z2, q[1])];
    });
    if (pieds.length) (u['uCorps']!.value as THREE.Vector3).set((x1 + x2) / 2, (z1 + z2) / 2, f.hauteur * 0.36);
    /* quatre pattes suivent la pente ; deux pieds, eux, restent d'aplomb */
    const haut = (x: number): number => this.sol(x0 + x * c, z0 - x * s);
    f.pente = pieds.length > 2 ? THREE.MathUtils.clamp(Math.atan2(haut(x2) - haut(x1), x2 - x1), -0.22, 0.22) : 0;
    /* le cercle passe sous tous les pieds, sans jamais déborder sur le voisin */
    (u['uCercle']!.value as THREE.Vector4).w = this.cercle && pieds.length ? Math.min(0.74, (x2 - x1) / 2 + 0.15) : 0;
  }

  /** Montre ou cache le cercle de maison. */
  cercler(oui: boolean): void {
    if (oui !== this.cercle) [this.cercle, this.sens] = [oui, NaN];
  }

  liberer(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
