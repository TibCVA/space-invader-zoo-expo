/**
 * Les héros en vrai volume. Chaque forme sort de `tools/figures3d` : elle est calée sur la peinture du héros, et c'est
 * cette peinture qu'elle porte. Là où le peintre ne voyait rien (le dos, le poitrail, le dessus), chaque point garde la
 * couleur relevée à côté. Un cheval tourne donc avec son cap, prend le soleil et jette sa vraie ombre, et l'on
 * reconnaît toujours son cavalier.
 */
import * as THREE from 'three';
import { essayerFigure, figuresEnJeu, pilote } from './refonte/figures.js';
import { ANATOMIES, type Anatomie } from './anatomie.js';
import { colonnes } from './batisse.js';
import fiches from './cavaliers.json';
import { communs, habiller, retenir, vue } from './communs.js';
import { CLARTE, course, Figurine, FOULEE, peinture, type Geste, type Morphologie, type Personnage } from './figurine.js';

interface Fiche {
  readonly v: string;
  readonly tri: number;
  /** hanche x, y, z, pied x, y, z, demi-largeur, phase du pas en tours : x devant, y en haut, z vers son flanc droit */
  readonly membres: readonly (readonly [number, number, number, number, number, number, number, number])[];
}
export const FICHES = fiches as unknown as Readonly<Record<string, Fiche | undefined>>;

const formes = new Map<string, Promise<THREE.BufferGeometry>>();
/** Un sommet : sa place sur la peinture, la même vue de l'autre flanc, ce que vaut chacune, l'étoffe, et la couleur relevée à côté. */
function forme(nom: string, v: string): Promise<THREE.BufferGeometry> {
  return retenir(formes, nom, async () => {
    const rep = await fetch(`/modeles/${nom}.bin?v=${v}`);
    if (!rep.ok || !rep.body) throw new Error(`Modèle absent : ${nom}`);
    const { ns, q, colonne, petite, index } = colonnes(await new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(ns * 3);
    const [face, flanc] = [new Int16Array(ns * 2), new Int16Array(ns * 2)];
    const [nor, sorte, teinte] = [new Int8Array(ns * 4), new Uint8Array(ns * 4), new Uint8Array(ns * 4)];
    for (let k = 0; k < 3; k++) colonne(ns, (i, x) => (pos[i * 3 + k] = (x / 32767) * q));
    for (const vers of [face, flanc]) for (let k = 0; k < 2; k++) colonne(ns, (i, x) => (vers[i * 2 + k] = x));
    for (const vers of [nor, sorte, teinte]) for (let k = 0; k < 3; k++) petite(vers, 4, k);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(face, 2, true));
    g.setAttribute('aFlanc', new THREE.BufferAttribute(flanc, 2, true));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('aSorte', new THREE.BufferAttribute(sorte, 4, true));
    g.setAttribute('aTeinte', new THREE.BufferAttribute(teinte, 4, true));
    g.setIndex(index());
    g.computeBoundingSphere();
    return g;
  });
}

/** Le modèle regarde vers +x ; l'avant du monde est +z. */
const AVANT = -Math.PI / 2;
const QUATRE = [0, 1, 2, 3] as const;
/** De combien il s'incline en arrière, les pieds en place : vu de haut, on lit son flanc et non son dos. */
const RECUL = 0.3;
const DECL = /* glsl */ `attribute vec2 aFlanc; attribute vec4 aSorte,aTeinte; varying vec2 vFlanc; varying vec4 vSorte; varying vec3 vTeinte;
uniform float uPhase,uMarche,uTir,uGraine; uniform vec2 uRecul; uniform vec4 uHanche[4],uSabot[4];
vec2 enjambee(vec3 o){ vec2 d=vec2(0.); float w=1e-4;
  for(int i=0;i<4;i++){ float l=uHanche[i].w; if(l<=0.) break; vec3 h=uHanche[i].xyz,a=uSabot[i].xyz-h; float t=dot(o-h,a)/dot(a,a); float k=smoothstep(l*1.7,l*.75,length(o-h-a*clamp(t,0.,1.)))*smoothstep(.05,.95,t);
    float f=uPhase+uSabot[i].w; d+=k*k*length(a.xy)*vec2(sin(f)*${FOULEE.toFixed(2)},max(0.,cos(f))*.24); w+=k; }
  return d/w; }`;
/** Le pas, la respiration, la cape, puis l'inclinaison. */
const SOMMET = /* glsl */ `vFlanc=aFlanc; vSorte=aSorte; vTeinte=aTeinte.rgb*aTeinte.rgb;
{ float vie=sin(uT*1.9+uGraine); vec2 o=position.xy; vec2 r=o; float corps=smoothstep(.03,.36,o.y),haut=smoothstep(.46,.74,o.y);
  float cape=smoothstep(-.06,-.34,o.x)*smoothstep(.12,.34,o.y); r+=vec2(sin(uT*2.6+o.y*8.),sin(uT*2.1+o.x*10.))*.010*cape*(1.+uMarche*1.8);
  if(uMarche>.001) r+=enjambee(position)*uMarche; r.y+=abs(sin(uPhase))*.03*uMarche*corps; r.x+=(sin(uPhase+.5)*.014*uMarche-uTir*.05)*haut; r.y+=(vie*.007+uTir*.02)*haut;
  float a=sin(uPhase+.8)*.035*uMarche+uTir*.05; vec2 c=vec2(0.,.12); r=mat2(cos(a),sin(a),-sin(a),cos(a))*(r-c)+c;
  transformed+=vec3(r-o,sin(uT*2.3+o.x*9.+o.y*4.)*.012*cape*(1.+uMarche*1.6)); transformed.xz+=uRecul*transformed.y; }`;

const FRAG_DECL = /* glsl */ `uniform sampler2D uRelief; uniform float uTon; uniform vec4 uEclat,uContour,uLivree; varying vec2 vFlanc; varying vec4 vSorte; varying vec3 vTeinte; float lumT(vec3 c){ return dot(c,vec3(.3,.59,.11)); }`;
/** La peinture de face, la même pour l'autre flanc, la couleur voisine ailleurs ; puis la même livrée que les peintures, ses reflets adoucis : ici, c'est le soleil qui les pose. */
const COULEUR = /* glsl */ `{ vec3 pd=vec3(vSorte.xy,0.); pd.z=max(1.-pd.x-pd.y,0.); pd.z*=pd.z; pd/=pd.x+pd.y+pd.z; vec3 rl=vec3(texture2D(uRelief,vMapUv).gb,0.)*pd.x+vec3(texture2D(uRelief,vFlanc).gb,0.)*pd.y+vec3(.5,smoothstep(.2,.55,vSorte.z),0.)*pd.z;
  vec3 q=texture2D(map,vMapUv,-.4).rgb*pd.x+texture2D(map,vFlanc,-.4).rgb*pd.y+vTeinte*pd.z; float l=lumT(q); rl.y=max(smoothstep(.12,.6,rl.y),smoothstep(.6,.95,vSorte.z)*smoothstep(.05,.14,l));
  float gr=q.g/(q.r+.002); float ors=smoothstep(.34,.5,gr)*smoothstep(.86,.7,gr)*smoothstep(.012,.05,q.r-q.b)*smoothstep(.45,.7,(q.r-q.b)/(q.r+.002))*smoothstep(.98,.6,vSorte.z);
  float dore=smoothstep(.34,.12,rl.x)*smoothstep(.03,.16,q.r-q.b)*smoothstep(.04,.16,l)*smoothstep(.2,.4,q.g/(q.r+.002)); q=mix(q,l*vec3(.62,.55,.46),dore*.72*(1.-rl.y));
  q*=mix(vec3(1.),vec3(.34,.74,1.05),smoothstep(.1,.35,q.b-q.r)); l=lumT(q); q=mix(vec3(l),q,.94)*(.88+.2*smoothstep(0.,.3,l));
  float et=rl.y*(1.-ors*.92*(1.-pd.z))*uLivree.a;
  float pli=dot(q,vec3(.55,.4,.05))/uTon; pli=pli/(1.+1.2*pli)*2.1; vec3 teint=uLivree.rgb*(.12+.72*pow(max(pli,0.),.8)); q=mix(q,teint,et); l=lumT(q); q*=1.04-.45*smoothstep(.18,.8,l);
  diffuseColor=vec4(mix(max(q,0.),uEclat.rgb,uEclat.a*.75),1.); }`;

export class Cavalier implements Personnage {
  readonly groupe = new THREE.Group();
  readonly hauteur: number;
  marche = false;
  pente = 0;
  private readonly corps = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly anatomie: Anatomie;
  private vitesse = 9;
  private lacet = 0;
  private geste: { t: number; duree: number; surImpact: (() => void) | null; fin: () => void } | null = null;
  private readonly u: Record<'uPhase' | 'uMarche' | 'uTir' | 'uGraine' | 'uTon', THREE.IUniform<number>> &
    Record<'uEclat' | 'uContour' | 'uLivree', THREE.IUniform<THREE.Vector4>> & { uRecul: THREE.IUniform<THREE.Vector2>; uRelief: THREE.IUniform<THREE.Texture | null> }
    & Record<'uHanche' | 'uSabot', THREE.IUniform<THREE.Vector4[]>>;

  private constructor(nom: string, private readonly membres: Fiche['membres'], g: THREE.BufferGeometry, toile: THREE.Texture, relief: THREE.Texture | null, morpho: Morphologie, horsCarte: boolean) {
    this.anatomie = ANATOMIES[nom]!;
    this.hauteur = morpho.hauteur;
    const graine = Math.random() * 20;
    this.u = {
      uPhase: { value: graine },
      uGraine: { value: graine },
      uMarche: { value: 0 },
      uTir: { value: 0 },
      uTon: { value: this.anatomie.ton ?? 0.1 },
      uEclat: { value: new THREE.Vector4(1, 1, 1, 0) },
      uContour: { value: new THREE.Vector4() },
      uLivree: { value: new THREE.Vector4(1, 1, 1, 0) },
      uRecul: { value: new THREE.Vector2() },
      uRelief: { value: relief },
      uHanche: { value: QUATRE.map((i) => new THREE.Vector4(...(membres[i] ? [membres[i][0], membres[i][1], membres[i][2], membres[i][6]] : [0, 0, 0, 0]))) },
      uSabot: { value: QUATRE.map((i) => new THREE.Vector4(...(membres[i] ? [membres[i][3], membres[i][4], membres[i][5], membres[i][7] * Math.PI * 2] : [0, 0, 0, 0]))) },
    };
    const uniforms = this.u as unknown as Record<string, THREE.IUniform>;
    const m = habiller(new THREE.MeshStandardMaterial({ map: toile, roughness: 0.78, side: THREE.DoubleSide }), {
      horsCarte,
      neige: false,
      uniforms,
      sommetDecl: DECL,
      sommet: SOMMET,
      fragDecl: FRAG_DECL,
      fragCouleur: COULEUR,
      fragEmission: /* glsl */ `{ vec3 v=normalize(vViewPosition); float fr=pow(1.-clamp(dot(normal,v),0.,1.),2.5); totalEmissiveRadiance+=diffuseColor.rgb*(${CLARTE}+uContour.rgb*fr*uContour.a*3.)+uEclat.rgb*uEclat.a*.5; }`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.rotation.y = AVANT;
    const ombre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    ombre.customProgramCacheKey = () => 'ombre-cavalier';
    ombre.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, { uT: communs.uT });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT;\n${DECL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SOMMET}`);
    };
    this.mesh.customDepthMaterial = ombre;
    this.corps.scale.setScalar(this.hauteur);
    this.corps.add(this.mesh);
    this.groupe.add(this.corps);
  }

  /** En volume si sa forme existe et arrive ; sinon sa peinture, comme avant. */
  static async creer(nom: string, morpho: Morphologie, horsCarte = false): Promise<Personnage> {
    if (figuresEnJeu && pilote(nom)) {
      const neuf = await essayerFigure(nom, morpho, horsCarte);
      if (neuf) return neuf;
    }
    const f = FICHES[nom];
    if (!f) return Figurine.creer(nom, morpho, horsCarte);
    const [m, g] = await Promise.all([peinture(nom, horsCarte), forme(nom, f.v).catch(() => null)]);
    return g && m.matiere.map ? new Cavalier(nom, f.membres, g, m.matiere.map, m.relief ?? null, morpho, horsCarte) : Figurine.creer(nom, morpho, horsCarte);
  }

  orienter(cap: number): void {
    this.lacet = cap - vue.azimut;
    this.corps.rotation.y = this.lacet;
    /* le peintre n'a vu que son flanc droit : qui va vers la gauche se retourne comme dans un miroir, et garde son beau côté vers nous */
    const s = Math.sin(this.lacet);
    if (Math.abs(s) > 0.1) this.mesh.scale.z = Math.sign(s);
    /* s'incliner loin du spectateur, dit dans le repère du modèle : x vers l'avant, z vers son flanc */
    const recul = RECUL + Math.tan(vue.dresse);
    this.u.uRecul.value.set(-Math.cos(this.lacet) * recul, -s * recul * this.mesh.scale.z);
  }

  galoper(v: number): void {
    this.vitesse = course(this.anatomie, this.hauteur, v);
  }

  eclat(couleur: THREE.ColorRepresentation, force: number): void {
    const c = new THREE.Color(couleur);
    this.u.uEclat.value.set(c.r, c.g, c.b, force);
  }

  /** Une lumière qui prend son bord : discrète, elle dit à qui il est. */
  contour(couleur: THREE.ColorRepresentation, epais: number, force = 1): void {
    const c = new THREE.Color(couleur);
    this.u.uContour.value.set(c.r, c.g, c.b, epais > 0 ? force : 0);
  }

  livree(couleur: THREE.ColorRepresentation): void {
    const c = new THREE.Color(couleur).offsetHSL(0, 0.1, 0.01);
    this.u.uLivree.value.set(c.r, c.g, c.b, 1);
  }

  /** Ce qui change quand il tourne : l'assise se recalcule alors. */
  get sens(): number {
    return Math.round(this.lacet * 12);
  }

  /** Ses quatre appuis au sol, tournés avec lui : [vers la droite de l'écran, vers le spectateur, rayon, force]. */
  pieds(): readonly (readonly [number, number, number, number])[] {
    const h = this.hauteur;
    const [c, s] = [Math.cos(this.lacet), Math.sin(this.lacet)];
    const cote = this.mesh.scale.z;
    return this.membres.map(([, , , x, , z, l]) => [(x * s - z * cote * c) * h, (x * c + z * cote * s) * h, l * h * 2, 0.9] as const);
  }

  jouer(_: Geste, surImpact?: () => void, vitesse = 1): Promise<void> {
    return new Promise((fin) => {
      this.geste?.surImpact?.();
      this.geste?.fin();
      this.geste = { t: 0, duree: 1 / vitesse, surImpact: surImpact ?? null, fin };
    });
  }

  animer(dt: number): void {
    const u = this.u;
    this.groupe.rotation.set(0, vue.azimut, this.groupe.rotation.z + (this.pente * Math.abs(Math.sin(this.lacet)) - this.groupe.rotation.z) * Math.min(1, dt * 8), 'YXZ');
    u.uMarche.value += ((this.marche ? 1 : 0) - u.uMarche.value) * Math.min(1, dt * 9);
    if (u.uMarche.value > 0.01) u.uPhase.value += dt * this.vitesse;
    u.uEclat.value.w = Math.max(0, u.uEclat.value.w - dt * 3.2);
    const g = this.geste;
    if (!g) return;
    g.t += dt / g.duree;
    u.uTir.value = Math.sin(Math.min(1, g.t) * Math.PI);
    if (g.surImpact && g.t >= 0.5) {
      g.surImpact();
      g.surImpact = null;
    }
    if (g.t < 1) return;
    u.uTir.value = 0;
    this.geste = null;
    g.fin();
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.geste?.fin();
    this.geste = null;
  }
}
