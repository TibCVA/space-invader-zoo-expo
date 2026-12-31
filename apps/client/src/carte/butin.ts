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

export type Tapis = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** Le disque lui-même, posé sur le relief autour de `position`. */
export function disque({ x: x0, y: y0, z: z0 }: THREE.Vector3, sol: (x: number, z: number) => number, rayon: number): THREE.BufferGeometry {
  /* quatre mailles par case, comme le relief : un grand anneau ne s'enterre plus sous une bosse */
  const [TOURS, PAS] = [Math.max(4, Math.ceil(rayon * 4)), Math.max(36, Math.ceil(rayon * 25))];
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
  return g;
}

/**
 * Un disque qui épouse le relief autour du groupe ; `peint` reçoit `r`, du milieu au bord, et rend la couleur. Les
 * mesures passent par `nombres`, jamais dans le texte : toutes les nappes d'une sorte partagent le même programme.
 */
export function nappe(groupe: THREE.Object3D, sol: (x: number, z: number) => number, ton: THREE.Color, rayon: number, peint: string, nombres: Readonly<Record<string, number>> = {}): Tapis {
  const mesh = new THREE.Mesh(
    disque(groupe.position, sol, rayon),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -6,
      uniforms: { uTon: { value: ton }, uRayon: { value: rayon }, uT: communs.uT, uNuit: communs.uNuit, ...Object.fromEntries(Object.entries(nombres).map(([k, value]) => [k, { value }])) },
      vertexShader: `varying vec2 v; uniform float uRayon; void main(){ v=position.xz/uRayon; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v; uniform vec3 uTon; uniform float uT,uNuit${Object.keys(nombres).map((k) => `,${k}`).join('')}; void main(){ float r=length(v), l=fwidth(r)+.012; ${peint} ${FIN} }`,
    }),
  );
  mesh.renderOrder = 2;
  groupe.add(mesh);
  return mesh;
}
export function defaire(m: Tapis): void {
  m.removeFromParent();
  m.geometry.dispose();
  m.material.dispose();
}

/** un trait net au bord, une clarté dedans, l'ombre de contact au milieu */
const CLARTE = `float vie=.86+.14*sin(uT*2.1); float bord=smoothstep(.98+l,.98,r)*smoothstep(.915-l,.915,r); float noir=smoothstep(1.,.95,r)*smoothstep(.8,.91,r)*.4;
  float clair=smoothstep(.98,.2,r)*.24*vie; float pied=exp(-r*r*9.)*.5; float a=max(bord*.62*vie,clair); float al=clamp(a+(noir+pied)*(1.-a),0.,1.);
  gl_FragColor=vec4(uTon*mix(1.,.62,uNuit)*a/max(al,1e-3),al);`;

export class Butin {
  private readonly nappe: Tapis;
  private readonly habilles = new WeakSet<THREE.Object3D>();

  constructor(
    private readonly groupe: THREE.Object3D,
    sol: (x: number, z: number) => number,
    ton: THREE.Color,
  ) {
    this.nappe = nappe(groupe, sol, ton, 0.68, CLARTE);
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

/** les trois cases sur trois d'une garde, un rien rentrées, et le rayon qui en couvre les coins */
const PAS_DE_GARDE = 1.46;
const COINS = PAS_DE_GARDE * 1.3;

/** des dents tournées vers le dehors, qui battent lentement : on n'entre pas ici par hasard. Le tapis couvre les huit cases guettées, coins compris. */
const MENACE = `vec2 c=v*${(COINS / PAS_DE_GARDE).toFixed(4)}; r=pow(pow(abs(c.x),7.)+pow(abs(c.y),7.),1./7.); l=fwidth(r)+.012; if(r>1.) discard;
  float a=atan(v.y,v.x)*24./6.28318+uT*.12, dent=smoothstep(.62,.5,abs(fract(a)-.5)*1.2), vie=.78+.22*sin(uT*2.6);
  float bord=smoothstep(.97+l,.97,r)*smoothstep(.9-l,.9,r)*dent; float fond=smoothstep(.25,.97,r)*step(r,.97)*.26; float al=max(bord*.9,fond)*vie;
  gl_FragColor=vec4(uTon*mix(1.,.7,uNuit),al);`;
const BRAISE = new THREE.Color(0xff3018);

/** Les abords d'une compagnie plus forte que le héros qu'on mène : à un pas, elle attaque. */
export class Guet {
  private readonly nappe: Tapis;
  constructor(groupe: THREE.Object3D, sol: (x: number, z: number) => number) {
    this.nappe = nappe(groupe, sol, BRAISE, COINS, MENACE);
  }
  liberer(): void {
    defaire(this.nappe);
  }
}

/** Ce qui est à quelqu'un se cerne de sa couleur ; ce qui est encore à prendre, d'un trait clair en pointillés. */
const LIBRE = new THREE.Color(0xf4efe0);
/** La couleur d'une maison, assez vive pour se lire sur l'herbe, la neige et la nuit. */
export function vive(champ: string): THREE.Color {
  const h = { h: 0, s: 0, l: 0 };
  new THREE.Color(champ).getHSL(h);
  return new THREE.Color().setHSL(h.h, Math.max(0.92, h.s), 0.42);
}

/** `uQuoi` : 0 une cité, 1 un lieu tenu, 2 un lieu à prendre. Un ruban plein bordé de sombre, qu'on ne prend ni pour un butin ni pour les dents d'un guet. */
const RUBAN = `vec2 c=abs(v)*1.19; if(uQuoi<.5) r=pow(pow(c.x,4.)+pow(c.y,4.),.25); l=fwidth(r)+.006; if(r>1.) discard;
  float libre=step(1.5,uQuoi), cite=step(uQuoi,.5), dehors=1.-uOurlet, dedans=dehors-uLarge;
  float trait=smoothstep(dehors+l,dehors,r)*smoothstep(dedans-l,dedans,r), noir=smoothstep(1.,1.-l,r)*smoothstep(dedans-uOurlet-l,dedans-uOurlet,r)*.62;
  float pas=abs(fract(atan(v.y,v.x)*uPas)-.5); trait*=mix(1.,smoothstep(.3,.26,pas),libre); noir*=mix(1.,smoothstep(.36,.32,pas),libre);
  float fond=smoothstep(.15,.95,r)*step(r,dehors)*mix(mix(.2,.3,cite),.05,libre);
  float a=max(trait*mix(1.,.8,libre),fond); float al=clamp(a+noir*(1.-a),0.,1.); gl_FragColor=vec4(uTon*mix(1.,.8,uNuit)*a/max(al,1e-3),al);`;

/** L'anneau d'un lieu qui se capture. Une cité a le sien presque carré, plus large et plus fort. */
export class Enceinte {
  private readonly nappe: Tapis;

  constructor(groupe: THREE.Object3D, sol: (x: number, z: number) => number, rayon: number, champ: string | null, cite: boolean) {
    /* il fait le tour du lieu, il ne grimpe pas aux falaises d'à côté */
    const { x: x0, y: y0, z: z0 } = groupe.position;
    const plat = (x: number, z: number): number => (Math.hypot(x - x0, z - z0) < 0.1 ? y0 : Math.min(y0 + 0.5, sol(x, z)));
    const quoi = champ === null ? 2 : cite ? 0 : 1;
    this.nappe = nappe(groupe, plat, champ ? vive(champ) : LIBRE, rayon * (quoi ? 1 : 1.19), RUBAN, { uQuoi: quoi, uLarge: (cite ? 0.17 : 0.1) / rayon, uOurlet: 0.045 / rayon, uPas: Math.round(rayon * 9) / (2 * Math.PI) });
    this.nappe.renderOrder = 1;
  }

  liberer(): void {
    defaire(this.nappe);
  }
}
