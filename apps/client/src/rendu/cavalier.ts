/**
 * Les héros en vrai volume. Chaque forme sort de `tools/figures3d` : elle est calée sur la peinture du héros, et c'est
 * cette peinture qu'elle porte. Là où le peintre ne voyait rien (le dos, le poitrail, le dessus), chaque point garde la
 * couleur relevée à côté. Un cheval tourne donc avec son cap, prend le soleil et jette sa vraie ombre, et l'on
 * reconnaît toujours son cavalier.
 */
import * as THREE from 'three';
import { essayerFigure, figuresEnJeu, pilote } from './refonte/figures.js';
import { ANATOMIES } from './anatomie.js';
import { colonnes } from './batisse.js';
import fiches from './cavaliers.json';
import releves from './cavaliers-os.json';
import { communs, habiller, retenir, vue } from './communs.js';
import { MEMBRE, OS_MAX } from './creature.js';
import { CLARTE, DUREES, Figurine, peinture, type Geste, type Morphologie, type Personnage } from './figurine.js';
import { cadence, MANIE, mouvoir, relever, type Caractere, type Corps } from './mouvements.js';
import { dresser, tenir, type Ossature, type Releve } from './ossature.js';
import { Squelette } from './squelette.js';

interface Fiche {
  readonly v: string;
  readonly tri: number;
  /** hanche x, y, z, pied x, y, z, demi-largeur, phase du pas en tours : x devant, y en haut, z vers son flanc droit */
  readonly membres: readonly (readonly [number, number, number, number, number, number, number, number])[];
}
export const FICHES = fiches as unknown as Readonly<Record<string, Fiche | undefined>>;
export const RELEVES = releves as unknown as Readonly<Record<string, Releve | undefined>>;

interface Forme {
  readonly g: THREE.BufferGeometry;
  readonly o: Ossature;
}
const formes = new Map<string, Promise<Forme>>();
/** Un sommet : sa place sur la peinture, la même vue de l'autre flanc, ce que vaut chacune, l'étoffe, et la couleur relevée à côté. */
function forme(nom: string, v: string, r: Releve): Promise<Forme> {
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
    const o = dresser(r);
    const t = tenir(pos, (i) => sorte[i * 4 + 2]! / 255, g.index!.array, o);
    g.setAttribute('aOs', new THREE.BufferAttribute(t.os, 4, false));
    g.setAttribute('aPoids', new THREE.BufferAttribute(t.parts, 4, true));
    /* il se cabre, sa cape vole : large, pour que rien ne disparaisse au bord de l'écran */
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 1.2);
    return { g, o };
  });
}

/** Le modèle regarde vers +x ; l'avant du monde est +z. */
const AVANT = -Math.PI / 2;
/** De combien il s'incline en arrière, les pieds en place : vu de haut, on lit son flanc et non son dos. */
const RECUL = 0.3;
export const MONTE: Caractere = { coup: 'charge', pas: 'galop', monte: true };
/** Ce qui traîne, et combien ça résiste : [rappel, poids, pente gardée]. */
const souple = (nom: string): readonly [number, number, number?] | null => (nom.startsWith('queue') ? [14, 0.2] : nom.startsWith('cape') ? [9, 0.3, 0.72] : null);
const DECL = /* glsl */ `attribute vec2 aFlanc; attribute vec4 aSorte,aTeinte,aOs,aPoids; varying vec2 vFlanc; varying vec4 vSorte; varying vec3 vTeinte,vPris,vPose;
uniform vec4 uOs[${OS_MAX * 3}]; uniform vec2 uRecul; uniform float uSouffle;
${MEMBRE}`;
/** Chaque point suit ses os, l'étoffe frissonne, puis tout s'incline. */
const SOMMET = /* glsl */ `vFlanc=aFlanc; vSorte=aSorte; vTeinte=aTeinte.rgb*aTeinte.rgb;
{ mat3x4 mo=membre(); transformed=vec4(position,1.)*mo; float cape=smoothstep(.5,.9,aSorte.z)*smoothstep(-.04,-.3,position.x)*smoothstep(.1,.3,position.y);
  transformed+=vec3(sin(uT*4.6+position.y*11.),sin(uT*5.3+position.x*13.),sin(uT*6.1+position.x*15.+position.y*6.)*1.5)*.009*cape*uSouffle; vPris=position; vPose=transformed; transformed.xz+=uRecul*max(transformed.y,0.);
  #ifndef SANS_NORMALE
    transformedNormal=vec4(normal,0.)*mo; transformedNormal=normalMatrix*transformedNormal; vNormal=transformedNormal/max(length(transformedNormal),1e-4);
  #endif
}`;
/** Deux pattes que la forme soude se séparent quand elles s'écartent : la peau tendue entre elles se rompt. Une étoffe, elle, s'étire. */
const RUPTURE = /* glsl */ `{ vec3 ax=dFdx(vPris),ay=dFdy(vPris),bx=dFdx(vPose),by=dFdy(vPose); float ra=dot(ax,ax),rb=dot(ax,ay),rc=dot(ay,ay),de=max(ra*rc-rb*rb,1e-20); float pa=dot(bx,bx),pb=dot(bx,by),pc=dot(by,by); float tr=(rc*pa+ra*pc-2.*rb*pb)/de*.5; if(tr+sqrt(max(0.,tr*tr-(pa*pc-pb*pb)/de))>mix(9.,90.,smoothstep(.45,.8,vSorte.z))) discard; }`;

const FRAG_DECL = /* glsl */ `uniform sampler2D uRelief; uniform float uTon; uniform vec4 uEclat,uContour,uLivree; varying vec2 vFlanc; varying vec4 vSorte; varying vec3 vTeinte,vPris,vPose; float lumT(vec3 c){ return dot(c,vec3(.3,.59,.11)); }`;
/** La peinture de face, la même pour l'autre flanc, la couleur voisine ailleurs ; puis la même livrée que les peintures, ses reflets adoucis : ici, c'est le soleil qui les pose. */
const COULEUR = /* glsl */ `${RUPTURE} { vec3 pd=vec3(vSorte.xy,0.); pd.z=max(1.-pd.x-pd.y,0.); pd.z*=pd.z; pd/=pd.x+pd.y+pd.z; vec3 rl=vec3(texture2D(uRelief,vMapUv).gb,0.)*pd.x+vec3(texture2D(uRelief,vFlanc).gb,0.)*pd.y+vec3(.5,smoothstep(.2,.55,vSorte.z),0.)*pd.z;
  vec3 q=texture2D(map,vMapUv,-.4).rgb*pd.x+texture2D(map,vFlanc,-.4).rgb*pd.y+vTeinte*pd.z; float l=lumT(q); rl.y=max(smoothstep(.12,.6,rl.y),smoothstep(.6,.95,vSorte.z)*smoothstep(.05,.14,l));
  float gr=q.g/(q.r+.002); float ors=smoothstep(.34,.5,gr)*smoothstep(.86,.7,gr)*smoothstep(.012,.05,q.r-q.b)*smoothstep(.45,.7,(q.r-q.b)/(q.r+.002))*smoothstep(.98,.6,vSorte.z);
  float dore=smoothstep(.34,.12,rl.x)*smoothstep(.03,.16,q.r-q.b)*smoothstep(.04,.16,l)*smoothstep(.2,.4,q.g/(q.r+.002)); q=mix(q,l*vec3(.62,.55,.46),dore*.72*(1.-rl.y));
  q*=mix(vec3(1.),vec3(.34,.74,1.05),smoothstep(.1,.35,q.b-q.r)); l=lumT(q); q=mix(vec3(l),q,.94)*(.88+.2*smoothstep(0.,.3,l));
  float et=rl.y*(1.-ors*.92*(1.-pd.z))*uLivree.a;
  float pli=dot(q,vec3(.55,.4,.05))/uTon; pli=pli/(1.+1.2*pli)*2.1; vec3 teint=uLivree.rgb*(.12+.72*pow(max(pli,0.),.8)); q=mix(q,teint,et); l=lumT(q); q*=1.04-.45*smoothstep(.18,.8,l);
  diffuseColor=vec4(mix(max(q,0.),uEclat.rgb,uEclat.a*.75),1.); }`;

const { clamp, smoothstep } = THREE.MathUtils;
const ICI = new THREE.Vector3();

export class Cavalier implements Personnage {
  readonly groupe = new THREE.Group();
  readonly hauteur: number;
  marche = false;
  pente = 0;
  private readonly corps = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly s: Squelette;
  private readonly c: Corps;
  private readonly graine = Math.random() * 40;
  private allant = 0;
  private phase = this.graine;
  private vitesse = 9;
  /** vers où il regarde, et vers où il doit regarder : il prend son virage, il ne pivote pas d'un coup */
  private cap: number | null = null;
  private vers = 0;
  private lacet = 0;
  private penche = 0;
  private readonly la = new THREE.Vector3();
  private vu = false;
  private loisir = 1;
  private saute = -1;
  private geste: { g: Geste; t: number; duree: number; impact: number; surImpact: (() => void) | null; fin: () => void } | null = null;
  private readonly u: Record<'uTon' | 'uSouffle', THREE.IUniform<number>> & Record<'uEclat' | 'uContour' | 'uLivree', THREE.IUniform<THREE.Vector4>> & { uOs: THREE.IUniform<Float32Array>; uRecul: THREE.IUniform<THREE.Vector2>; uRelief: THREE.IUniform<THREE.Texture | null> };

  private constructor(nom: string, { g, o }: Forme, toile: THREE.Texture, relief: THREE.Texture | null, morpho: Morphologie, horsCarte: boolean) {
    this.hauteur = morpho.hauteur;
    this.s = new Squelette(o.os, 0, souple);
    this.c = relever(this.s, MONTE, o.sol);
    this.u = {
      uOs: { value: new Float32Array(OS_MAX * 12) },
      uSouffle: { value: 1 },
      uTon: { value: ANATOMIES[nom]?.ton ?? 0.1 },
      uEclat: { value: new THREE.Vector4(1, 1, 1, 0) },
      uContour: { value: new THREE.Vector4() },
      uLivree: { value: new THREE.Vector4(1, 1, 1, 0) },
      uRecul: { value: new THREE.Vector2() },
      uRelief: { value: relief },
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
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define SANS_NORMALE\nuniform float uT;\n${DECL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SOMMET}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPris,vPose; varying vec4 vSorte;').replace('#include <map_fragment>', `#include <map_fragment>\n${RUPTURE}`);
    };
    this.mesh.customDepthMaterial = ombre;
    this.corps.scale.setScalar(this.hauteur);
    this.corps.add(this.mesh);
    this.groupe.add(this.corps);
    this.bouger(0);
  }

  /** En volume si sa forme existe et arrive ; sinon sa peinture, comme avant. */
  static async creer(nom: string, morpho: Morphologie, horsCarte = false): Promise<Personnage> {
    if (figuresEnJeu && pilote(nom)) {
      const neuf = await essayerFigure(nom, morpho, horsCarte);
      if (neuf) return neuf;
    }
    const [f, r] = [FICHES[nom], RELEVES[nom]];
    if (!f || !r) return Figurine.creer(nom, morpho, horsCarte);
    const [m, g] = await Promise.all([peinture(nom, horsCarte), forme(nom, f.v, r).catch(() => null)]);
    return g && m.matiere.map ? new Cavalier(nom, g, m.matiere.map, m.relief ?? null, morpho, horsCarte) : Figurine.creer(nom, morpho, horsCarte);
  }

  orienter(cap: number): void {
    this.vers = cap;
    if (this.cap === null) {
      this.cap = cap;
      this.tourner(0);
    }
  }

  private tourner(dt: number): void {
    let d = (this.vers - (this.cap ?? this.vers)) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    const pas = d * Math.min(1, dt * 7);
    this.cap = (this.cap ?? this.vers) + pas;
    this.lacet = this.cap - vue.azimut;
    this.corps.rotation.y = this.lacet;
    /* le peintre n'a vu que son flanc droit : qui va vers la gauche se retourne comme dans un miroir, et garde son beau côté vers nous */
    const s = Math.sin(this.lacet);
    if (Math.abs(s) > 0.1) this.mesh.scale.z = Math.sign(s);
    /* il se couche dans son virage */
    const roule = dt > 0 ? clamp((pas / dt) * 0.09 * this.allant, -0.3, 0.3) * this.mesh.scale.z : 0;
    this.penche += (roule - this.penche) * Math.min(1, dt * 7);
    /* s'incliner loin du spectateur, dit dans le repère du modèle : x vers l'avant, z vers son flanc */
    const recul = RECUL + Math.tan(vue.dresse);
    this.u.uRecul.value.set(-Math.cos(this.lacet) * recul, -s * recul * this.mesh.scale.z);
  }

  galoper(v: number): void {
    this.vitesse = cadence(this.c, MONTE.pas, v / this.hauteur);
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

  /** Ce qui change quand il tourne, part ou s'arrête : l'assise se recalcule alors. */
  get sens(): number {
    return Math.round(this.lacet * 12) + Math.round(this.allant * 12) * 200;
  }

  /** Ses quatre appuis au sol tels qu'ils sont à cet instant, tournés avec lui : [vers la droite de l'écran, vers le spectateur, rayon, force]. */
  pieds(): readonly (readonly [number, number, number, number])[] {
    const h = this.hauteur;
    const [c, s] = [Math.cos(this.lacet), Math.sin(this.lacet)];
    const cote = this.mesh.scale.z;
    return this.c.pieds.map((p) => {
      const i = this.s.membres.get(p.nom)!.pied;
      const [x, y, z] = this.s.bout(i, [0, 0, 0]);
      const gros = this.s.gros[i]!;
      return [(x * s - z * cote * c) * h, (x * c + z * cote * s) * h, gros * h * 2.2, 0.9 * clamp(1 - (y - gros) * 5, 0.15, 1)] as const;
    });
  }

  private readonly ou = new THREE.Vector3();
  get selle(): THREE.Vector3 {
    const { s, hauteur: h } = this;
    const i = (s.rang.get('tronc') ?? 0) * 3;
    const r = this.u.uRecul.value;
    const y = s.p[i + 1]!;
    const [x, z] = [s.p[i]! - 0.07 + r.x * y, (s.p[i + 2]! + r.y * y) * this.mesh.scale.z];
    const [c, a] = [Math.cos(this.cap ?? 0), Math.sin(this.cap ?? 0)];
    return this.ou.set((a * x - c * z) * h, y * h, (c * x + a * z) * h);
  }

  jouer(g: Geste, surImpact?: () => void, vitesse = 1): Promise<void> {
    const [duree, impact] = DUREES[g];
    return new Promise((fin) => {
      this.geste?.surImpact?.();
      this.geste?.fin();
      this.geste = { g, t: 0, duree: duree / vitesse, impact, surImpact: surImpact ?? null, fin };
    });
  }

  animer(dt: number): void {
    const { u, groupe } = this;
    groupe.rotation.set(0, vue.azimut, groupe.rotation.z + (this.pente * Math.abs(Math.sin(this.lacet)) - groupe.rotation.z) * Math.min(1, dt * 8), 'YXZ');
    this.allant += ((this.marche ? 1 : 0) - this.allant) * Math.min(1, dt * (this.marche ? 9 : 5));
    if (this.allant < 0.002) this.allant = 0;
    else this.phase += dt * this.vitesse;
    u.uEclat.value.w = Math.max(0, u.uEclat.value.w - dt * 3.2);
    u.uSouffle.value = 1 + this.allant * 1.6;
    const cote = this.mesh.scale.z;
    this.tourner(dt);
    /* de combien il s'est déplacé, vu de lui : sa cape et sa queue traînent d'autant */
    groupe.getWorldPosition(ICI);
    if (this.vu && cote === this.mesh.scale.z && dt > 0) {
      const [dx, dy, dz] = [ICI.x - this.la.x, ICI.y - this.la.y, ICI.z - this.la.z];
      const k = Math.min(1, 0.4 / Math.max(1e-6, Math.hypot(dx, dy, dz))) / this.hauteur;
      const [c, s] = [Math.cos(this.cap ?? 0), Math.sin(this.cap ?? 0)];
      /* la moitié de sa course suffit à la tendre : davantage la ferait claquer par-dessus sa tête */
      this.s.elan[0] = (dx * s + dz * c) * k * 0.5;
      this.s.elan[1] = dy * k;
      this.s.elan[2] = (dz * s - dx * c) * k * cote;
    }
    this.la.copy(ICI);
    this.vu = true;
    const g = this.geste;
    const n = Math.floor((communs.uT.value + this.graine) / MANIE);
    if (g || this.marche) this.saute = n;
    this.loisir += clamp((g || this.marche || this.saute === n ? 0 : 1) - this.loisir, -dt / 0.18, dt / 0.18);
    if (g) g.t += dt / g.duree;
    this.bouger(dt);
    if (!g) return;
    if (g.surImpact && g.t >= g.impact) {
      g.surImpact();
      g.surImpact = null;
    }
    if (g.t < 1) return;
    this.geste = null;
    g.fin();
  }

  private bouger(dt: number): void {
    const g = this.geste;
    const geste = g && g.g !== 'releve' && g.g !== 'mort' ? g.g : null;
    mouvoir(this.c, MONTE, { t: communs.uT.value + this.graine, marche: this.allant, phase: this.phase, loisir: this.loisir, geste, k: Math.min(1, g?.t ?? 0) });
    if (this.penche) this.s.plier('bassin', 0, 0, this.penche);
    /* au galop, l'air couche la cape et la queue derrière lui */
    this.s.vent = 1 + 2 * smoothstep(this.allant, 0, 1);
    this.s.poser(dt);
    this.u.uOs.value.set(this.s.sortie);
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.geste?.fin();
    this.geste = null;
  }
}
