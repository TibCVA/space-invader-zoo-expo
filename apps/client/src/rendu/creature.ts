/**
 * Les créatures en vrai volume. Chaque forme sort de `tools/creatures3d` : elle épouse le contour de la peinture, la porte,
 * et une fine dentelle ajoute ce qu'aucun volume ne rend (cordes, barbes, flammes, bords de cape) avec le trait d'encre du tour.
 * Vue comme le peintre l'a vue, la créature est son dessin ; mais elle tourne, prend le soleil, jette son ombre, et un vrai
 * squelette (`squelette.ts`, `mouvements.ts`) la fait marcher, frapper, tomber. Sans modèle, elle garde sa peinture (`figurine.ts`).
 */
import * as THREE from 'three';
import { essayerFigure, figuresEnJeu, pilote } from './refonte/figures.js';
import { loupEnJeu } from './refonte/loup.js';
import { ANATOMIES } from './anatomie.js';
import { colonnes } from './batisse.js';
import { caractere } from './bestiaire.js';
import { communs, habiller, retenir, vue } from './communs.js';
import fiches from './creatures.json';
import { CLARTE, CONTOUR, DUREES, Figurine, peinture, PIXEL, pochoirDe, POCHOIR, type Geste, type Morphologie, type Troupe } from './figurine.js';
import { guetter, type Modele } from './modeles.js';
import { cadence, devant, MANIE, mouvoir, relever, type Caractere, type Corps } from './mouvements.js';
import { Squelette, type Os } from './squelette.js';

export interface Fiche {
  readonly v: string;
  readonly tri: number;
  /** le sommet du corps, et de combien la peinture le tourne vers nous, en degrés */
  readonly haut: number;
  readonly cap: number;
  /** où est la toile autour du point d'appui */
  readonly toile: readonly [number, number];
  readonly sol: Readonly<Record<string, number>>;
  readonly os: readonly Os[];
}
export const FICHES = fiches as unknown as Readonly<Record<string, Fiche | undefined>>;
/** Au plus tant d'os par créature (`tools/creatures3d` s'y tient) : trois lignes de matrice chacun. */
export const OS_MAX = 46;

interface Forme {
  readonly g: THREE.BufferGeometry;
  /** les faces entières d'abord, puis la version légère */
  readonly plein: number;
  readonly leger: number;
}
const formes = new Map<string, Promise<Forme>>();
guetter(formes);
function forme(nom: string, v: string): Promise<Forme> {
  return retenir(formes, nom, async () => {
    const rep = await fetch(`/modeles/${nom}.bin?v=${v}`);
    if (!rep.ok || !rep.body) throw new Error(`Modèle absent : ${nom}`);
    return lireForme(await new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  });
}

/** Va chercher une forme avant qu'on en ait besoin. */
export const devancerForme = (nom: string): Promise<unknown> => Promise.resolve(FICHES[nom] && forme(nom, FICHES[nom].v));

/** Le chemin inverse de `ecrire` dans `tools/creatures3d/monter.py`. */
export function lireForme(b: ArrayBuffer): Forme {
  const { ns, q, colonne, petite, index, leger, plein } = colonnes(b, true);
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(ns * 3);
  const face = new Uint16Array(ns * 2);
  const [nor, sorte, teinte, os, poids] = [new Int8Array(ns * 4), new Uint8Array(ns * 4), new Uint8Array(ns * 4), new Uint8Array(ns * 4), new Uint8Array(ns * 4)];
  for (let k = 0; k < 3; k++) colonne(ns, (i, x) => (pos[i * 3 + k] = (x / 32767) * q));
  for (let k = 0; k < 2; k++) colonne(ns, (i, x) => (face[i * 2 + k] = x * 2));
  for (const vers of [nor, sorte, teinte]) for (let k = 0; k < 3; k++) petite(vers, 4, k);
  for (let k = 0; k < 4; k++) petite(os, 4, k);
  for (let k = 1; k < 4; k++) petite(poids, 4, k);
  for (let i = 0; i < ns; i++) poids[i * 4] = 255 - poids[i * 4 + 1]! - poids[i * 4 + 2]! - poids[i * 4 + 3]!;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(face, 2, true));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aSorte', new THREE.BufferAttribute(sorte, 4, true));
  g.setAttribute('aTeinte', new THREE.BufferAttribute(teinte, 4, true));
  g.setAttribute('aOs', new THREE.BufferAttribute(os, 4, false));
  g.setAttribute('aPoids', new THREE.BufferAttribute(poids, 4, true));
  g.setIndex(index());
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 1.3);
  return { g, plein, leger };
}

/** La matrice d'un point, mêlée de celles de ses os ; les cavaliers s'en servent aussi. */
export const MEMBRE = /* glsl */ `mat3x4 membre(){ ivec4 k=ivec4(aOs+.5)*3; mat3x4 m=mat3x4(0.);
  m+=mat3x4(uOs[k.x],uOs[k.x+1],uOs[k.x+2])*aPoids.x; if(aPoids.y>0.) m+=mat3x4(uOs[k.y],uOs[k.y+1],uOs[k.y+2])*aPoids.y; if(aPoids.z>0.) m+=mat3x4(uOs[k.z],uOs[k.z+1],uOs[k.z+2])*aPoids.z; if(aPoids.w>0.) m+=mat3x4(uOs[k.w],uOs[k.w+1],uOs[k.w+2])*aPoids.w; return m; }`;
/** `aOs` arrive en flottants : quatre numéros d'os, quatre parts. */
const DECL = /* glsl */ `attribute vec4 aSorte,aTeinte,aOs,aPoids; varying vec4 vSorte; varying vec3 vTeinte,vPris,vPose; uniform vec4 uOs[${OS_MAX * 3}]; uniform vec3 uRecul,uMince; uniform vec2 uGit;
${MEMBRE}`;
const SOMMET = /* glsl */ `vSorte=aSorte; vTeinte=aTeinte.rgb*aTeinte.rgb;
{ mat3x4 mo=membre(); transformed=vec4(position,1.)*mo; transformed.xz-=uMince.xy*dot(transformed.xz,uMince.xy)*uMince.z; float yo=max(transformed.y,0.); transformed.y-=dot(transformed.xz,uRecul.xy)*uRecul.z*smoothstep(0.,.45,yo); transformed.xz+=uRecul.xy*yo; vPris=position; vPose=transformed;
  #ifndef SANS_NORMALE
    transformedNormal=vec4(normal,0.)*mo; transformedNormal=normalMatrix*transformedNormal; vNormal=transformedNormal/max(length(transformedNormal),1e-4);
  #endif
}`;

const FRAG_DECL = /* glsl */ `uniform sampler2D uRelief; uniform float uTon,uPixel,uPropre,uPresence; uniform vec4 uEclat,uContour,uLivree,uPeint; varying vec4 vSorte; varying vec3 vTeinte,vPris,vPose; float lumT(vec3 c){ return dot(c,vec3(.3,.59,.11)); } vec3 part=vec3(1.,0.,0.); vec4 rlf;`;
/** Le trait d'encre d'un volume : ses bords se superposent, il se pose donc deux fois plus fin que sur une peinture. */
const TRAIT = CONTOUR.replace('.7*uPixel', '.45*uPixel').replace('))*.8;', '))*.5;');
/** Une peau tendue entre deux membres qui s'écartent se rompt : sur le corps comme dans son ombre. */
const RUPTURE = /* glsl */ `{ vec3 ax=dFdx(vPris),ay=dFdy(vPris),bx=dFdx(vPose),by=dFdy(vPose); float ra=dot(ax,ax),rb=dot(ax,ay),rc=dot(ay,ay),de=max(ra*rc-rb*rb,1e-20); float pa=dot(bx,bx),pb=dot(bx,by),pc=dot(by,by); float tr=(rc*pa+ra*pc-2.*rb*pb)/de*.5; float et2=tr+sqrt(max(0.,tr*tr-(pa*pc-pb*pb)/de)); if(et2>(vSorte.z>.95?4.4:vSorte.z>.5?9.:5.2)) discard; }`;
/** Ce qui est à demi transparent : fondu par l'image, ou, sans échantillons, tramé comme une gravure. */
const FONDU = 'diffuseColor.a*=uPresence; if(diffuseColor.a<.04) discard;';
const TRAME = 'vec2 g2=floor(gl_FragCoord.xy*.5),g1=floor(gl_FragCoord.xy); if(diffuseColor.a<.5||uPresence<fract(g2.x*.5+g2.y*g2.y*.75)*.25+fract(g1.x*.5+g1.y*g1.y*.75)+.03) discard;';
/** Un corps à terre se lit comme posé sur le sol : les cases, les socles et les vivants passent devant lui. */
const AU_SOL = /* glsl */ `if(uGit.x>.5){ vec3 pw=(modelMatrix*vec4(transformed,1.)).xyz,av=pw-cameraPosition; float e=uGit.y+.001+.004*clamp((pw.y-uGit.y)*1.4,0.,1.); if(av.y<-.05){ vec4 cl=projectionMatrix*viewMatrix*vec4(cameraPosition+av*clamp((e-cameraPosition.y)/av.y,.5,4.),1.); gl_Position.z=cl.z/cl.w*gl_Position.w; } }`;
/**
 * La peinture là où le peintre voyait, la couleur devinée ailleurs ; puis la même livrée et les mêmes réglages que les héros
 * en volume (`cavalier.ts`). Sur la dentelle, la peinture découpe : au-delà d'elle, le trait d'encre, puis le halo.
 */
const COULEUR = /* glsl */ `${RUPTURE} {
  float peint=clamp(vSorte.x,0.,1.); vec3 devine=clamp(vTeinte,0.,1.); bool bord=vSorte.z>.5; rlf=texture2D(uRelief,vMapUv); vec4 net=texture2D(map,vMapUv,-.5);
  /* une déchirure montre la doublure : la couleur de l'étoffe, à l'ombre */
  if(!gl_FrontFacing&&!bord) peint=0.;
  /* ce que le peintre ne montre pas garde le grain de ce qu'il a peint devant */
  float grain=clamp((lumT(net.rgb)+.02)/(lumT(texture2D(map,vMapUv,4.).rgb)+.02),.45,1.7); vec3 q=mix(devine*mix(1.,grain,.75*step(.5,net.a)),net.rgb,peint); float l=lumT(q); float etf=mix(smoothstep(.2,.55,vSorte.y),max(smoothstep(.12,.6,rlf.b),smoothstep(.6,.95,vSorte.y)*smoothstep(.05,.14,l)),peint);
  diffuseColor=vec4(q,net.a);
  if(bord){ ${TRAIT} } else diffuseColor.a=1.;
  float ga=q.g/(q.r+.002); float dore=mix(1.,smoothstep(.34,.12,rlf.g),peint)*smoothstep(.03,.16,q.r-q.b)*smoothstep(.04,.16,l)*smoothstep(.2,.4,ga)*peint; q=mix(q,l*vec3(.62,.55,.46),dore*.72*(1.-etf));
  q*=mix(vec3(1.),vec3(.34,.74,1.05),smoothstep(.1,.35,q.b-q.r)); l=lumT(q); q=mix(vec3(l),q,.94)*(.88+.2*smoothstep(0.,.3,l));
  if(uLivree.a>.001){ float ors=smoothstep(.13,.3,ga)*smoothstep(1.02,.8,ga)*smoothstep(.012,.05,q.r-q.b); float et=etf*(1.-ors*.92)*uLivree.a; float pli=dot(q,vec3(.55,.4,.05))/uTon; vec3 teint=uLivree.rgb*(.1+.92*pow(pli,.85))+vec3(.09)*max(0.,pli-1.35); q=mix(q,teint,et); }
  q*=1.-.3*smoothstep(.45,1.,lumT(q)); diffuseColor.rgb=mix(max(q,0.),uEclat.rgb,uEclat.a*.75); ${FONDU} }`;
/** Le grain de la peinture accroche la lumière : écailles, mailles, plis fins. */
const NORMALE = /* glsl */ `{ vec2 ux=dFdx(vMapUv),uy=dFdy(vMapUv); float h=lumT(texture2D(map,vMapUv).rgb); vec2 dh=vec2(lumT(texture2D(map,vMapUv+ux).rgb)-h,lumT(texture2D(map,vMapUv+uy).rgb)-h)*vSorte.x*.02/max(length(ux)+length(uy),1e-5)*.012;
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); vec3 a=cross(py,normal),b=cross(normal,px); float d=dot(px,a); vec3 g=sign(d)*(dh.x*a+dh.y*b); vec3 nn=abs(d)*normal-g*clamp(length(px)*40.,0.,1.); if(dot(nn,nn)>1e-12) normal=normalize(nn); if(!(dot(normal,normal)>.1)) normal=vec3(0.,0.,1.);
  /* la peinture porte déjà ses ombres : là où elle se voit, la lumière la prend de face ; un bord découpé, vu de profil, virait au noir */
  if(vSorte.z>.5) normal=vec3(normal.xy*.5,abs(normal.z)); normal=normalize(normal+vec3(0.,.12,.55)*(vSorte.z>.5?1.6:clamp(vSorte.x,0.,1.))); }`;

const FACE = Math.PI / 2;
/** En points d'écran, la taille de toile sous laquelle la version légère suffit. */
const LEGER = 230;
/** De combien une créature se penche en arrière, pieds en place : vue de haut, on la lit comme sur sa peinture. */
const RECUL = 0.36;
/** Et de combien ce qui vient vers nous remonte, pieds au sol : le même mouvement, dans l'autre sens. */
const PLONGE = 0.3;
/** Le peintre serre ce qui vient vers nous : la profondeur se tasse d'autant, sinon une jambe tendue s'étire vue de haut. */
const MINCE = 0.36;
const [PENCHE_VERS, PENCHE_LOIN] = [-0.62, 0.72];
/** Pour frapper, il se tourne vraiment vers sa cible, champ en large ou en long : son arme doit la toucher. */
const [FRANC, FRANC_DRESSE] = [0.8, 1.15];
/** celui dont le visage nous regarde ne s'en détourne pas plus */
const DE_FACE = 0.12;
const { clamp, smoothstep } = THREE.MathUtils;
const [RAYON, INVERSE, POINT] = [new THREE.Ray(), new THREE.Matrix4(), new THREE.Vector3()];
const TEINTE = new THREE.Color();
const SOL = new THREE.Vector3();

/** Ce qui traîne derrière un corps, et combien ça résiste : [rappel, poids]. */
const SOUPLES: readonly (readonly [RegExp, readonly [raideur: number, poids: number, pend?: number]])[] = [
  [/^queue/, [16, 0.15]],
  [/^(cape|voile|fanion|linge)/, [8, 0.4, 0.75]],
  [/^(pan|basque)/, [12, 0.5, 0.5]],
  /* une robe suit déjà les jambes : elle n'a pas de pente à elle */
  [/^jupe/, [12, 0.5]],
  [/^(manche|meche|criniere|barbe)/, [12, 0.6, 0.3]],
  [/^antenne/, [34, 0]],
  [/^(corde|ruban|flamme|fouet)/, [9, 0.3]],
  [/^(lanterne|cloche|pendant|sac)/, [8, 0.6, 0.85]],
];
const souple = (nom: string): readonly [number, number, number?] | null => SOUPLES.find(([r]) => r.test(nom))?.[1] ?? null;

/** Une aile, un ruban ou une lanterne qui passe devant ne frappe personne. */
const SANS_COUP = /^(aile|ruban|antenne|queue|cape|jupe|pan|pendant|basque|flamme|lanterne|manche|meche|barbe|cuisse|jambe|pied)/;
/** L'azimut du bout qui frappe : le plus avancé, vu à mi-chemin entre le profil et le cap du corps. */
export function viser(bouts: readonly (readonly [number, number, number])[], cap: number): number {
  const mi = (cap * Math.PI) / 360;
  const loin = bouts.reduce((a, b) => (b[0] * Math.cos(mi) + b[2] * Math.sin(mi) > a[0] * Math.cos(mi) + a[2] * Math.sin(mi) ? b : a), [0, 0, 0] as const);
  return clamp(Math.atan2(loin[2], Math.max(0.05, loin[0])), -0.3, 1);
}

type Uniforme = 'uTon' | 'uPropre' | 'uPresence';
export class Creature implements Troupe {
  readonly groupe = new THREE.Group();
  readonly hauteur: number;
  readonly rayon: number;
  readonly tombera = true;
  gisant = false;
  marche = false;
  pente = 0;
  terrain: ((x: number, z: number) => number) | null = null;
  /** de combien le sol monte ou descend sous chacun de ses pieds */
  private readonly sols: number[] = [];
  private readonly corps = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly s: Squelette;
  private readonly c: Corps;
  private readonly graine = Math.random() * 40;
  private readonly pochoir: Uint8Array | null;
  private readonly u: Record<Uniforme, THREE.IUniform<number>> & Record<'uEclat' | 'uContour' | 'uLivree' | 'uPeint', THREE.IUniform<THREE.Vector4>> & { uOs: THREE.IUniform<Float32Array>; uRecul: THREE.IUniform<THREE.Vector3>; uMince: THREE.IUniform<THREE.Vector3>; uGit: THREE.IUniform<THREE.Vector2>; uRelief: THREE.IUniform<THREE.Texture | null>; uPixel: typeof PIXEL };
  private allant = 0;
  private phase = 0;
  private vitesse = 9;
  private lacet = FACE;
  private tour = 0;
  private cote = 1;
  private readonly la = new THREE.Vector3();
  private vu = false;
  private repos = 0;
  /** de quoi s'ennuyer : 0 dès qu'il agit ; une manie interrompue ne reprend pas au milieu */
  private loisir = 1;
  private saute = -1;
  private geste: { g: Geste; t: number; duree: number; impact: number; surImpact: (() => void) | null; fin: () => void } | null = null;

  constructor(nom: string, private readonly f: Fiche, private readonly forme: Forme, m: Modele, morpho: Morphologie, horsCarte: boolean, private readonly car: Caractere) {
    this.hauteur = morpho.hauteur;
    this.s = new Squelette(f.os, f.cap, souple);
    this.c = relever(this.s, car, f.sol);
    this.rayon = devant(this.c) * this.hauteur;
    const os = new Float32Array(OS_MAX * 12);
    const a = ANATOMIES[nom];
    this.u = {
      uOs: { value: os },
      uTon: { value: a?.ton ?? 0.1 },
      uPropre: { value: a?.lueur ? 1 : 0 },
      uPresence: { value: 1 },
      uPixel: PIXEL,
      uEclat: { value: new THREE.Vector4(1, 1, 1, 0) },
      uContour: { value: new THREE.Vector4(0, 0, 0, 0) },
      uLivree: { value: new THREE.Vector4(1, 1, 1, 0) },
      uPeint: { value: new THREE.Vector4(1, 1, 1, 0) },
      uRecul: { value: new THREE.Vector3(0, -RECUL, 1) },
      uMince: { value: new THREE.Vector3(0, 1, 0) },
      uGit: { value: new THREE.Vector2() },
      uRelief: { value: m.relief ?? null },
    };
    this.phase = this.graine;
    const uniforms = this.u as unknown as Record<string, THREE.IUniform>;
    const mat = habiller(new THREE.MeshStandardMaterial({ map: m.matiere.map, roughness: 0.8, side: THREE.DoubleSide, alphaToCoverage: vue.fondue }), {
      horsCarte,
      neige: false,
      ombre: 0.45,
      uniforms,
      sommetDecl: DECL,
      sommet: SOMMET,
      sommetFin: AU_SOL,
      fragDecl: FRAG_DECL,
      fragCouleur: vue.fondue ? COULEUR : COULEUR.replace(FONDU, TRAME),
      fragNormale: NORMALE,
      fragEmission: /* glsl */ `{ vec3 v=normalize(vViewPosition); float fr=pow(1.-clamp(dot(normal,v),0.,1.),2.5); vec3 so=(viewMatrix*vec4(uSoleilDir,0.)).xyz; totalEmissiveRadiance+=diffuseColor.rgb*(${CLARTE}+uSoleilCol*fr*max(0.,dot(normal,normalize(so*vec3(1.,1.,.3))))*.35)+uEclat.rgb*uEclat.a*.5; if(!gl_FrontFacing&&vSorte.z<.5) totalEmissiveRadiance+=diffuseColor.rgb*.24; totalEmissiveRadiance+=diffuseColor.rgb*rlf.b*vSorte.x*uPropre*(.35+uNuit*1.5)*(.88+.12*sin(uT*3.1+vMapUv.y*9.)); }`,
      fragFin: /* glsl */ `outgoingLight=mix(outgoingLight,diffuseColor.rgb*uPeint.rgb*(.86+.3*dot(normal,vec3(-.5,.6,.62)))+uEclat.rgb*uEclat.a*.5,uPeint.a); /* une facette étirée renvoyait parfois un éclat sans mesure, que le halo grossissait */
 outgoingLight=clamp(outgoingLight,vec3(0.),vec3(1.15)+uEclat.rgb*uEclat.a*2.); outgoingLight=outgoingLight*part.x+vec3(.016,.012,.012)*part.y+uContour.rgb*part.z;`,
    });
    this.mesh = new THREE.Mesh(forme.g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    /* l'ombre se contente de la version légère, et de ce que la peinture découpe */
    const ombre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, map: m.matiere.map });
    ombre.customProgramCacheKey = () => 'ombre-creature';
    ombre.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, { uT: communs.uT });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define SANS_NORMALE\nuniform float uT;\n${DECL}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SOMMET}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSorte; varying vec3 vPris,vPose;').replace('#include <map_fragment>', `#include <map_fragment>\n${RUPTURE} if(vSorte.z>.5&&diffuseColor.a<.5) discard;`);
    };
    this.mesh.customDepthMaterial = ombre;
    const { plein, leger, g } = forme;
    this.mesh.onBeforeShadow = () => g.setDrawRange(plein, leger);
    this.mesh.onBeforeRender = (rendu, _s, camera) => {
      /* petite à l'écran, elle se contente d'un quart de ses faces */
      const [m, p] = [this.mesh.matrixWorld.elements, camera.projectionMatrix.elements];
      const loin = camera instanceof THREE.PerspectiveCamera ? POINT.set(m[12]!, m[13]!, m[14]!).applyMatrix4(camera.matrixWorldInverse).z * -1 : 1;
      if (((this.hauteur * p[5]!) / Math.max(0.1, loin)) * rendu.domElement.height * 0.5 < LEGER) g.setDrawRange(plein, leger);
      else g.setDrawRange(0, plein);
    };
    this.pochoir = m.matiere.map ? pochoirDe(nom, m.matiere.map.image) : null;
    this.corps.add(this.mesh);
    this.groupe.add(this.corps);
    this.tourner(1);
    this.bouger(0);
  }

  /** En volume si sa forme existe et arrive ; sinon sa peinture, comme avant. */
  static async creer(nom: string, morpho: Morphologie, horsCarte = false): Promise<Troupe> {
    if (loupEnJeu(nom) || (figuresEnJeu && pilote(nom))) {
      const neuf = await essayerFigure(nom, morpho, horsCarte);
      if (neuf) return neuf;
    }
    const f = FICHES[nom];
    if (!f) return Figurine.creer(nom, morpho, horsCarte);
    const [m, g] = await Promise.all([peinture(nom, horsCarte), forme(nom, f.v).catch(() => null)]);
    return g ? new Creature(nom, f, g, m, morpho, horsCarte, caractere(nom)) : Figurine.creer(nom, morpho, horsCarte);
  }

  /** Une peinture de plus ne lui apprendrait rien : ses poses, c'est son squelette. */
  readonly peinte = false;
  private bouts: (readonly [number, number, number])[] = [];
  /** vers où part son coup dans le dessin : droit devant pour une hampe, en biais vers nous pour une gueule */
  private vise = 0;
  apprendre(): void {
    /* rien à retenir */
  }

  orienter(cap: number): void {
    this.lacet = cap - vue.azimut;
  }

  regarder(aDroite: boolean): void {
    this.lacet = aDroite ? FACE : -FACE;
    this.cote = aDroite ? 1 : -1;
  }

  get tournure(): number {
    return this.tour;
  }

  get sens(): number {
    return this.cote;
  }

  /** De combien il se tourne pour ce cap ; `franc` : la part où il fait face pour de bon, le temps de frapper. */
  private pivot(s: number, c: number, franc: number): number {
    /* en marche, il se met dans l'axe de son chemin ; à l'arrêt, il reprend la pose du peintre */
    const { face } = this.car;
    const axe = face ? 0 : ((this.f.cap * Math.PI) / 180) * 0.7 * this.allant;
    const but = clamp(-Math.atan2(c, Math.abs(s) + 0.15) * (0.45 + 0.4 * this.allant) + axe, PENCHE_VERS, face ? DE_FACE : PENCHE_LOIN);
    const bout = vue.dresse > 0 ? FRANC_DRESSE : FRANC;
    return but + (clamp(this.vise - Math.atan2(c, Math.abs(s)), -bout, face ? DE_FACE : bout) - but) * franc;
  }

  /** Le corps suit son cap autant que le dessin le permet ; vers la gauche, il se retourne comme dans un miroir. */
  private tourner(part: number): void {
    const [s, c] = [Math.sin(this.lacet), Math.cos(this.lacet)];
    if (Math.abs(s) > 0.2) this.cote = Math.sign(s);
    const g = this.geste;
    const but = this.pivot(s, c, g?.g === 'assaut' ? smoothstep(Math.min(g.t / 0.2, (1 - g.t) / 0.3), 0, 1) : 0);
    this.tour += (but - this.tour) * part;
    this.mesh.rotation.y = this.tour;
    this.corps.scale.set(this.hauteur * this.cote, this.hauteur, this.hauteur);
    /* couché, il n'est plus penché ni tassé : cela s'efface à mesure qu'il tombe */
    const debout = 1 - smoothstep(this.repos, 0.12, 0.52);
    const recul = debout * (RECUL + Math.tan(vue.dresse));
    this.u.uRecul.value.set(Math.sin(this.tour) * recul, -Math.cos(this.tour) * recul, (PLONGE * debout) / Math.max(0.1, recul));
    this.u.uMince.value.set(-Math.sin(this.tour), Math.cos(this.tour), MINCE * debout);
  }

  galoper(v: number): void {
    this.vitesse = cadence(this.c, this.car.pas, v / this.hauteur);
  }

  eclat(couleur: THREE.ColorRepresentation, force: number): void {
    const c = TEINTE.set(couleur);
    this.u.uEclat.value.set(c.r, c.g, c.b, force);
  }

  contour(couleur: THREE.ColorRepresentation, epais: number, force = 1): void {
    const c = TEINTE.set(couleur).multiplyScalar(force);
    this.u.uContour.value.set(c.r, c.g, c.b, epais);
  }

  livree(couleur: THREE.ColorRepresentation): void {
    const c = TEINTE.set(couleur).offsetHSL(0, 0.1, 0.01);
    this.u.uLivree.value.set(c.r, c.g, c.b, 1);
  }

  peindre(teinte: THREE.Color): void {
    this.u.uPeint.value.set(teinte.r, teinte.g, teinte.b, 1);
  }

  paraitre(k: number): void {
    this.u.uPresence.value = k;
    this.mesh.castShadow = k > 0.5;
  }

  get cime(): number {
    return this.hauteur * this.f.haut * 0.94;
  }

  get devant(): number {
    return devant(this.c) * this.hauteur * this.groupe.scale.x;
  }

  /** Où sont les bouts de son corps quand son coup touche, et lequel frappe : celui qui va le plus loin vers l'avant. */
  private mesurer(): void {
    if (this.bouts.length) return;
    const { s, c, f } = this;
    mouvoir(c, this.car, { t: 0, marche: 0, phase: 0, geste: 'assaut', k: DUREES.assaut[1] });
    s.poser(0);
    this.bouts = f.os.flatMap(([nom], i) => (SANS_COUP.test(nom) ? [] : [s.bout(i, [0, 0, 0])]));
    this.vise = viser(this.bouts, f.cap);
    this.bouger(0);
  }

  /** Jusqu'où porte son coup de ce côté-là : la pointe de son arme, son poing ou sa gueule, à l'instant où il touche. */
  portee(vers: THREE.Vector3): number {
    this.mesurer();
    const cap = Math.atan2(vers.x, vers.z) - vue.azimut;
    const [sx, sz] = [Math.sin(cap), Math.cos(cap)];
    const cote = Math.abs(sx) > 0.2 ? Math.sign(sx) : this.cote;
    const tour = this.pivot(sx, sz, 1);
    const [co, si, h] = [Math.cos(tour), Math.sin(tour), this.hauteur * this.groupe.scale.x];
    let loin = 0;
    for (const b of this.bouts) {
      const [x, z] = [(b[0] * co + b[2] * si) * cote * h, (b[2] * co - b[0] * si) * (1 - MINCE) * h];
      /* ce qui passe à côté de la cible ne la touche pas */
      if (Math.abs(x * sz - z * sx) < h * 0.32) loin = Math.max(loin, x * sx + z * sz);
    }
    return loin;
  }

  /** Ses appuis au sol tels qu'ils sont à cet instant : un pied levé n'y pèse plus. */
  pieds(): readonly (readonly [number, number, number, number])[] {
    const h = this.hauteur;
    const { s, c } = this;
    if (this.terrain) this.bouger(0);
    const [co, si] = [Math.cos(this.tour), Math.sin(this.tour)];
    const poser = (x: number, y: number, z: number, l: number, force: number): readonly [number, number, number, number] => [(x * co + z * si) * this.cote * h, (z * co - x * si) * h * (1 - this.u.uMince.value.z), l * h * 2.3, force * clamp(1 - Math.max(0, y) * 5, 0, 1)];
    if (this.gisant || !c.pieds.length) {
      const i = s.rang.get('bassin') ?? 0;
      const j = s.rang.get('cou') ?? i;
      return [i, j].map((k) => poser(s.p[k * 3]!, 0, s.p[k * 3 + 2]!, 0.17, 0.8));
    }
    const { x: rx, y: rz } = this.u.uRecul.value;
    return c.pieds.map((p, k) => {
      const m = s.membres.get(p.nom)!;
      const b = s.bout(m.pied, [0, 0, 0]);
      const i = m.pied * 3;
      const sol = this.sols[k] ?? 0;
      return poser((s.p[i]! + b[0]) / 2 + rx * Math.max(0, sol), b[1] - s.gros[m.pied]! - sol, (s.p[i + 2]! + b[2]) / 2 + rz * Math.max(0, sol), s.gros[m.pied]! * 1.25, 1);
    });
  }

  /** Le rayon passe-t-il par le dessin lui-même, et non à côté d'une aile ou d'une lance ? À quelle distance ? */
  touche(rayon: THREE.Ray): number | null {
    const { mesh, pochoir } = this;
    mesh.updateWorldMatrix(true, false);
    const r = RAYON.copy(rayon).applyMatrix4(INVERSE.copy(mesh.matrixWorld).invert());
    /* le plan de la peinture, penché comme le corps */
    const { x: rx, y: rz } = this.u.uRecul.value;
    const [co, si] = [Math.cos(this.tour), Math.sin(this.tour)];
    const n = SOL.set(-si, -(rx * -si + rz * co), co);
    const t = -r.origin.dot(n) / r.direction.dot(n);
    if (!pochoir || !(t > 0)) return null;
    const p = r.at(t, POINT);
    const [x, y] = [Math.floor(((p.x - rx * p.y) * co + (p.z - rz * p.y) * si + this.f.toile[0]) * POCHOIR), Math.floor((1 - p.y - this.f.toile[1]) * POCHOIR)];
    if (x < 0 || y < 0 || x >= POCHOIR || y >= POCHOIR || !pochoir[y * POCHOIR + x]) return null;
    return p.applyMatrix4(mesh.matrixWorld).distanceTo(rayon.origin);
  }

  jouer(g: Geste, surImpact?: () => void, vitesse = 1): Promise<void> {
    const [duree, impact] = DUREES[g];
    if (this.gisant && g !== 'releve') return Promise.resolve(surImpact?.());
    return new Promise((fin) => {
      if (g === 'assaut') this.mesurer();
      this.geste?.surImpact?.();
      this.geste?.fin();
      this.geste = { g, t: 0, duree: duree / vitesse, impact, surImpact: surImpact ?? null, fin };
    });
  }

  /** Tombé avant qu'on ouvre cette scène : son corps est déjà là. */
  gesir(): void {
    this.gisant = true;
    this.repos = 1;
    this.u.uEclat.value.set(0.05, 0.04, 0.03, 0.5);
    this.tourner(1);
    this.bouger(0);
  }

  animer(dt: number): void {
    const { u, groupe } = this;
    groupe.rotation.set(0, vue.azimut, groupe.rotation.z + ((this.terrain && this.c.pieds.length ? 0 : this.pente * this.cote) - groupe.rotation.z) * Math.min(1, dt * 8), 'YXZ');
    this.allant += ((this.marche ? 1 : 0) - this.allant) * Math.min(1, dt * 8);
    if (this.allant < 0.002) this.allant = 0;
    else this.phase += dt * this.vitesse;
    u.uEclat.value.w = Math.max(this.gisant ? 0.5 * this.repos : 0, u.uEclat.value.w - dt * 3.2);
    const avant = this.cote;
    this.tourner(Math.min(1, dt * 9));
    /* de combien il s'est déplacé, vu de lui : ses étoffes et sa queue traînent d'autant */
    groupe.getWorldPosition(SOL);
    if (this.vu && this.cote === avant && dt > 0) {
      const [dx, dy, dz] = [SOL.x - this.la.x, SOL.y - this.la.y, SOL.z - this.la.z];
      const [ca, sa] = [Math.cos(vue.azimut), Math.sin(vue.azimut)];
      const [x, z] = [(dx * ca - dz * sa) * this.cote, dx * sa + dz * ca];
      const [co, si] = [Math.cos(this.tour), Math.sin(this.tour)];
      const k = Math.min(1, 0.4 / Math.max(1e-6, Math.hypot(dx, dy, dz))) / this.hauteur;
      this.s.elan[0] = (x * co - z * si) * k;
      this.s.elan[1] = dy * k;
      this.s.elan[2] = (x * si + z * co) * k;
    }
    this.la.copy(SOL);
    this.vu = true;

    u.uGit.value.set(this.gisant && this.repos > 0.5 && !this.terrain ? 1 : 0, SOL.y);

    const g = this.geste;
    const n = Math.floor((communs.uT.value + this.graine) / MANIE);
    if (g || this.marche) this.saute = n;
    this.loisir += clamp((g || this.marche || this.saute === n ? 0 : 1) - this.loisir, -dt / 0.18, dt / 0.18);
    if (g) {
      g.t += dt / g.duree;
      if (g.g === 'mort' || g.g === 'releve') this.repos = g.g === 'mort' ? Math.min(1, g.t) : Math.max(0, 1 - g.t);
      if (g.g === 'mort' && g.t > 0.5 && !this.gisant) {
        this.gisant = true;
        u.uEclat.value.set(0.05, 0.04, 0.03, 0);
      }
    }
    this.bouger(dt);
    if (!g) return;
    if (g.surImpact && g.t >= g.impact) {
      g.surImpact();
      g.surImpact = null;
    }
    if (g.t < 1) return;
    this.geste = null;
    if (g.g === 'releve') this.gisant = false;
    g.fin();
  }

  /** Sur une pente, chaque pied cherche le sol là où il se pose ; le corps s'abaisse vers le plus bas, une bête s'y couche. */
  private fouler(): void {
    const { terrain, s, c, hauteur: h } = this;
    if (!terrain || !c.pieds.length) return;
    this.groupe.getWorldPosition(SOL);
    const [ca, sa] = [Math.cos(vue.azimut), Math.sin(vue.azimut)];
    const [co, si] = [Math.cos(this.tour), Math.sin(this.tour)];
    const sous = (x: number, z: number): number => {
      const [lx, lz] = [(x * co + z * si) * this.cote * h, (z * co - x * si) * h * (1 - MINCE)];
      return clamp((terrain(SOL.x + lx * ca + lz * sa, SOL.z - lx * sa + lz * ca) - SOL.y) / h, -0.2, 0.25);
    };
    const pieds = c.pieds.map((p) => ({ p, m: s.membres.get(p.nom)! }));
    /* plus la pente est raide, plus il resserre ses appuis */
    const raide = Math.max(...pieds.map(({ m }) => Math.abs(sous(m.but[0], m.but[2]))));
    const serre = clamp(1.2 - 3 * raide, 0.45, 1);
    let bas = 0.2;
    /* devant, derrière : hauteur du sol et place le long du corps */
    const bouts = [[0, 0, 0], [0, 0, 0]] as [[number, number, number], [number, number, number]];
    for (const [k, { p, m }] of pieds.entries()) {
      m.but[0] *= serre;
      m.but[2] *= serre;
      const dy = sous(m.but[0], m.but[2]);
      this.sols[k] = dy;
      s.viser(p.nom, 0, dy);
      /* ce qui s'élève se penche en arrière : un pied posé plus haut doit y échapper */
      m.but[0] -= this.u.uRecul.value.x * Math.max(0, dy);
      m.but[2] -= this.u.uRecul.value.y * Math.max(0, dy);
      bas = Math.min(bas, dy);
      const b = bouts[p.arriere ? 1 : 0];
      b[0] += dy;
      b[1] += p.avance;
      b[2]++;
    }
    s.glisser('bassin', 0, bas * 0.8);
    const [av, ar] = bouts;
    if (c.nature === 'pattes' && av[2] && ar[2]) s.plier('bassin', -0.7 * Math.atan2(av[0] / av[2] - ar[0] / ar[2], Math.max(0.2, av[1] / av[2] - ar[1] / ar[2])));
  }

  private bouger(dt: number): void {
    const { s, c } = this;
    const g = this.geste;
    const geste = this.repos > 0 ? 'mort' : g && g.g !== 'releve' && g.g !== 'mort' ? g.g : null;
    /* à terre, plus rien ne bouge : inutile de recalculer */
    if (this.gisant && !g && dt > 0) return;
    mouvoir(c, this.car, { t: communs.uT.value + this.graine, marche: this.allant, phase: this.phase, loisir: this.loisir, geste, k: this.repos > 0 ? this.repos : Math.min(1, g?.t ?? 0) });
    if (this.repos === 0) this.fouler();
    s.droit = 1 - smoothstep(this.repos, 0.05, 0.4);
    s.poser(dt);
    if (this.repos > 0.1) {
      s.coucher(clamp((this.repos - 0.12) / 0.4, 0, 1) ** 2, c.nature === 'reptile' && !c.pattes.length);
      s.hausser(Math.max(0, -s.plancher()));
    }
    this.u.uOs.value.set(s.sortie);
  }

  liberer(): void {
    this.groupe.removeFromParent();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.geste?.fin();
    this.geste = null;
  }
}
