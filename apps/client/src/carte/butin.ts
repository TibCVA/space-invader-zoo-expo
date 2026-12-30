/**
 * Ce qui se ramasse se voit du premier coup d'œil : un trait clair doublé d'un trait sombre détache la chose
 * de n'importe quel sol, et un cercle de lumière la pose sur sa case. Or pour les ressources et les coffres,
 * violet pour les trésors. Et ce qui attaque à un pas porte un cercle rouge.
 */
import * as THREE from 'three';
import { communs } from '../rendu/communs.js';

/** largeur et hauteur de l'image, et ses points par point d'écran */
export const cadre = { value: new THREE.Vector3(1280, 720, 1) };

const FIN = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const TRAITS = [
  { couleur: 0xfff0c2, epais: 1.4 },
  { couleur: 0x2a180b, epais: 2.3 },
] as const;

const traits = new WeakMap<THREE.BufferGeometry, THREE.ShaderMaterial[]>();
/** Le même volume, vu de dos et gonflé de quelques points d'écran depuis son milieu : il n'en dépasse que le bord. */
function traitsDe(g: THREE.BufferGeometry): THREE.ShaderMaterial[] {
  let l = traits.get(g);
  if (!l) {
    if (!g.boundingBox) g.computeBoundingBox();
    const milieu = g.boundingBox!.getCenter(new THREE.Vector3());
    l = TRAITS.map(
      ({ couleur, epais }) =>
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { uMilieu: { value: milieu }, uCadre: cadre, uTrait: { value: epais }, uTon: { value: new THREE.Color(couleur) } },
          vertexShader: `uniform vec3 uMilieu,uCadre; uniform float uTrait;
            void main(){ vec4 c=projectionMatrix*modelViewMatrix*vec4(uMilieu,1.); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
              vec2 d=(p.xy/p.w-c.xy/c.w)*uCadre.xy; p.xy+=normalize(d+1e-5)*uTrait*uCadre.z*2./uCadre.xy*p.w;
              /* rangé derrière la chose entière : le trait en suit le bord, jamais les détails */
              vec4 l=projectionMatrix*(modelViewMatrix*vec4(uMilieu,1.)+vec4(0.,0.,-.42,0.)); p.z=max(p.z/p.w,l.z/l.w)*p.w; gl_Position=p; }`,
          fragmentShader: `uniform vec3 uTon; void main(){ gl_FragColor=vec4(uTon,1.); ${FIN} }`,
        }),
    );
    traits.set(g, l);
  }
  return l;
}

const [TOURS, PAS] = [4, 36];
type Nappe = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** Un disque qui épouse le relief autour du groupe ; `peint` reçoit `r`, du milieu au bord, et rend la couleur. */
function nappe(groupe: THREE.Object3D, sol: (x: number, z: number) => number, ton: THREE.Color, rayon: number, peint: string): Nappe {
  const { x: x0, y: y0, z: z0 } = groupe.position;
  const pos: number[] = [0, sol(x0, z0) - y0 + 0.02, 0];
  const tri: number[] = [];
  for (let t = 1; t <= TOURS; t++)
    for (let i = 0; i < PAS; i++) {
      const [a, r] = [(i / PAS) * Math.PI * 2, (t / TOURS) * rayon];
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      pos.push(x, sol(x0 + x, z0 + z) - y0 + 0.02, z);
      const [n, m] = [(t - 1) * PAS + i + 1, (t - 1) * PAS + ((i + 1) % PAS) + 1];
      if (t === 1) tri.push(0, m, n);
      else tri.push(n - PAS, m - PAS, n, n, m - PAS, m);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(tri);
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
      uniforms: { uTon: { value: ton }, uT: communs.uT, uNuit: communs.uNuit },
      vertexShader: `varying vec2 v; void main(){ v=position.xz/${rayon.toFixed(2)}; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v; uniform vec3 uTon; uniform float uT,uNuit; void main(){ float r=length(v), l=fwidth(r)+.012; ${peint} ${FIN} }`,
    }),
  );
  mesh.renderOrder = 2;
  groupe.add(mesh);
  return mesh;
}
function defaire(m: Nappe): void {
  m.removeFromParent();
  m.geometry.dispose();
  m.material.dispose();
}

/** un trait net au bord, une clarté dedans, l'ombre de contact au milieu */
const CLARTE = `float vie=.86+.14*sin(uT*2.1); float bord=smoothstep(.98+l,.98,r)*smoothstep(.915-l,.915,r); float noir=smoothstep(1.,.95,r)*smoothstep(.8,.91,r)*.4;
  float clair=smoothstep(.98,.2,r)*.34*vie; float pied=exp(-r*r*9.)*.5; float a=max(bord*.85*vie,clair); float al=clamp(a+(noir+pied)*(1.-a),0.,1.);
  gl_FragColor=vec4(uTon*mix(1.,.62,uNuit)*a/max(al,1e-3),al);`;

export class Butin {
  private readonly nappe: Nappe;
  private readonly habilles = new WeakSet<THREE.Object3D>();

  constructor(
    private readonly groupe: THREE.Object3D,
    sol: (x: number, z: number) => number,
    ton: THREE.Color,
  ) {
    this.nappe = nappe(groupe, sol, ton, 0.78, CLARTE);
  }

  /** Cerne ce qui vient d'arriver dans le groupe ; un modèle se charge après sa case. */
  cerner(): void {
    if (this.habilles.has(this.groupe.children.at(-1)!)) return;
    const l: THREE.Mesh[] = [];
    this.groupe.traverse((m) => {
      if (m instanceof THREE.Mesh && m !== this.nappe && !m.userData['trait'] && !this.habilles.has(m)) l.push(m);
    });
    for (const m of l) {
      for (const trait of traitsDe(m.geometry as THREE.BufferGeometry)) {
        const t = new THREE.Mesh(m.geometry as THREE.BufferGeometry, trait);
        t.userData['trait'] = true;
        /* à la même profondeur, le dernier dessiné l'emporte : le sombre d'abord, le clair par-dessus */
        t.renderOrder = trait.uniforms['uTrait']!.value === TRAITS[0].epais ? 1 : 0;
        t.raycast = () => undefined;
        m.add(t);
      }
      this.habilles.add(m);
    }
    this.habilles.add(this.groupe.children.at(-1)!);
  }

  liberer(): void {
    defaire(this.nappe);
  }
}

/** des dents tournées vers le dehors, qui battent lentement : on n'entre pas ici par hasard */
const MENACE = `float a=atan(v.y,v.x)*18./6.28318+uT*.12, dent=smoothstep(.62,.5,abs(fract(a)-.5)*1.2), vie=.78+.22*sin(uT*2.6);
  float bord=smoothstep(.97+l,.97,r)*smoothstep(.9-l,.9,r)*dent; float fond=smoothstep(.25,.97,r)*step(r,.97)*.26; float al=max(bord*.9,fond)*vie;
  gl_FragColor=vec4(uTon*mix(1.,.7,uNuit),al);`;
const BRAISE = new THREE.Color(0xff3018);

/** Les abords d'une compagnie plus forte que le héros qu'on mène : à un pas, elle attaque. */
export class Guet {
  private readonly nappe: Nappe;
  constructor(groupe: THREE.Object3D, sol: (x: number, z: number) => number) {
    this.nappe = nappe(groupe, sol, BRAISE, 1.5, MENACE);
  }
  liberer(): void {
    defaire(this.nappe);
  }
}
