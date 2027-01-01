/**
 * Les lieux en vrai volume : murs, toits, tours et portes sortis de l'atelier
 * (`tools/lieux3d`). Seize matières rangées dans deux textures en couches, une
 * seule matière pour tous : un lieu entier se dessine d'un seul appel.
 */
import * as THREE from 'three';
import fiches from './batis.json';
import { ficheComplete } from './refonte/coulisses.js';
import { restaurer, restaurerBati } from './refonte/batiments.js';
import { commencerVisite, livraison, premierePose } from './refonte/pose.js';
import { actif } from './refonte/option.js';
import { nomHabituel } from './refonte/vaches.js';
import { sculpte } from './refonte/sculptures.js';
import { bibliotheque, nouvellePierre, pierre } from './refonte/pierres.js';
import { communs, habiller, retenir, uPercee } from './communs.js';

/** Une porte du modèle, en mètres de l'atelier : milieu du seuil, largeur, hauteur, cap. */
export type PorteBatie = readonly [number, number, number, number, number, number];
export interface FicheBatie {
  readonly tri: number;
  /** empreinte du fichier : un modèle refait ne ressort pas du cache */
  readonly v: string;
  readonly boite: readonly number[];
  readonly portes?: readonly PorteBatie[];
  readonly fumees?: readonly (readonly number[])[];
  readonly foyers?: readonly (readonly number[])[];
  /** pièces articulées : modèle, point d'attache, axe, tours par seconde (0 : un couvercle, qu'on lève à la main) */
  readonly mobiles?: readonly (readonly [string, number, number, number, 'x' | 'y' | 'z', number])[];
}
const FICHES = fiches as unknown as Readonly<Record<string, FicheBatie | undefined>>;

/** La fiche d'un modèle en volume, ou rien s'il n'existe encore qu'en peinture. */
export const ficheBatie = (nom: string): FicheBatie | undefined => ficheComplete(nom, FICHES[nomHabituel(nom)]);
export const NOMS_BATIS: readonly string[] = Object.keys(FICHES);

const COTE = 4;
let fines = true;
export function reglerMatieres(o: { fines: boolean; progressif?: boolean }): void {
  fines = o.fines;
  commencerVisite(!!o.progressif && actif());
}

/** Une planche de 4 × 4 matières devient une texture à seize couches, chacune se répétant sans déborder sur sa voisine. */
async function couches(url: string, srgb: boolean): Promise<THREE.DataArrayTexture> {
  const rep = await fetch(url);
  if (!rep.ok) throw new Error(`Texture absente : ${url}`);
  const img = await createImageBitmap(await rep.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = img.width / COTE;
  const toile = document.createElement('canvas');
  toile.width = toile.height = t;
  const g = toile.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(t * t * 4 * COTE * COTE);
  for (let i = 0; i < COTE * COTE; i++) {
    g.clearRect(0, 0, t, t);
    g.drawImage(img, (i % COTE) * t, Math.floor(i / COTE) * t, t, t, 0, 0, t, t);
    data.set(g.getImageData(0, 0, t, t).data, i * t * t * 4);
  }
  img.close();
  const tex = new THREE.DataArrayTexture(data, t, t, COTE * COTE);
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.onUpdate = () => {
    (tex.image as { data: Uint8Array | null }).data = null;
  };
  return tex;
}

const SOMMET_DECL = /* glsl */ `attribute vec4 aSorte,aTeinte; attribute vec2 aToile; varying vec2 vToile; varying vec3 vTeinte; flat out vec4 vSorte;`;
/* semé en tuile, donc déjà à sa place sur la carte : rentre sous terre devant le héros, et tant que nul n'est venu */
const ENFOUIR = /* glsl */ `if(aTeinte.a>0.) transformed.y-=1.6*max(uPercee.z*smoothstep(1.25,.6,distance(position.xz,uPercee.xy)),1.-smoothstep(.12,.7,texture2D(uCarteBrume,position.xz/uCarteTaille).r));`;
const SOMMET = /* glsl */ `${ENFOUIR}
  vToile=aToile/2048.; vTeinte=aTeinte.rgb*aTeinte.rgb*4.; vSorte=vec4(floor(aSorte.x+.5),aSorte.yzw/255.);
  if(aSorte.w>0.){ vec3 wo=(modelMatrix*vec4(position,1.)).xyz; float ph=wo.x*2.1+wo.z*1.7+wo.y*1.3; float raf=.4+bruit(wo.xz*.3-vec2(uT*.6*uVent,uT*.2)); transformed+=vec3(sin(uT*2.3+ph)*.6+sin(uT*4.9+ph*1.7)*.25,0.,.5+sin(uT*3.1+ph)*.6)*aSorte.w/255.*uVent*raf*uSouplesse; }`;
/* relief posé sans tangentes : la dérivée de la toile à l'écran donne le sens du grain */
const FRAG_DECL = /* glsl */ `precision highp sampler2DArray; uniform sampler2DArray uMatC,uMatR; varying vec2 vToile; varying vec3 vTeinte; flat in vec4 vSorte; vec4 gRel; uniform float uSaillant,uCalme; uniform vec4 uEtoffe;`;
const FRAG_COULEUR = /* glsl */ `if(vSorte.x==16.){ /* l'eau vive : deux nappes de filets qui glissent, et l'écume */
    vec3 nm=normalize(cross(dFdx(vMonde),dFdy(vMonde))); if(abs(nm.y)>.85){ /* à plat : des rides qui se croisent */ float a=bruit(vToile*4.+vec2(uT*.35,uT*.2)),b=bruit(vToile*6.5-vec2(uT*.3,-uT*.25)); float cr=smoothstep(.16,.0,abs(a-b)); gRel=vec4(.5+(a-.5)*.3,.5+(b-.5)*.3,.08,1.); diffuseColor=vec4(vTeinte*(.5+.5*a)+vec3(.5,.75,.75)*cr*.28,1.); }
    else { float l1=bruit(vec2(vToile.x*7.,vToile.y*1.6-uT*1.7)),l2=bruit(vec2(vToile.x*15.+4.,vToile.y*3.2-uT*2.6)); float ec=smoothstep(.55,.85,l1*.6+l2*.5); gRel=vec4(.5+(l1-.5)*.35,.5+(l2-.5)*.35,.12,1.); diffuseColor=vec4(mix(vTeinte*(.55+.7*l1),vec3(.86,.95,1.),ec*.7),1.); } }
  else { vec4 q=texture(uMatC,vec3(vToile,vSorte.x)); gRel=texture(uMatR,vec3(vToile,vSorte.x)); if(vSorte.x==13.&&q.a<.42) discard; diffuseColor=vec4(q.rgb*vTeinte,1.); if(uEtoffe.a>0.&&vSorte.x==12.&&vTeinte.r>2.8*max(vTeinte.g,vTeinte.b)) diffuseColor.rgb=q.rgb*uEtoffe.rgb; if(vSorte.x==15.&&vSorte.y>0.) diffuseColor.rgb*=.55; }
  /* ce qu'on visite : des sombres qui se lisent, des couleurs franches */
  if(uSaillant>0.){ vec3 c=diffuseColor.rgb; float g=dot(c,vec3(.3,.59,.11)); diffuseColor.rgb=max(mix(vec3(g),c,1.16),0.)*(1.06+.62*exp(-g*6.)); }
  /* on n'a plus rien à y faire : ses couleurs s'endorment */
  if(uCalme>0.){ float g=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(g)*vec3(.94,.98,1.04),.62)*.74; }`;
const FRAG_NORMALE = /* glsl */ `if(vSorte.x!=13.){ vec3 p1=dFdx(-vViewPosition),p2=dFdy(-vViewPosition); vec2 u1=dFdx(vToile),u2=dFdy(vToile); vec3 q2=cross(p2,normal),q1=cross(normal,p1); vec3 T=q2*u1.x+q1*u2.x,B=-(q2*u1.y+q1*u2.y); float l=max(dot(T,T),dot(B,B)); if(l>1e-20){ vec2 nn=(gRel.rg-.5)*2.4; float s=inversesqrt(l); normal=normalize(T*s*nn.x+B*s*nn.y+normal); } }`;

const uSouplesse = { value: 0.12 };
type Matieres = { m: THREE.MeshStandardMaterial; ombre: THREE.MeshDepthMaterial };
const matieres = new Map<string, Promise<Matieres>>();
const toiles = new Map<string, Promise<[THREE.DataArrayTexture, THREE.DataArrayTexture]>>();

/** Comment un lieu se présente : endormi quand on n'y a plus rien à faire ; ses drapeaux peints en rouge prennent la couleur de qui le tient. */
export interface Tenue {
  readonly calme: boolean;
  /** couleur `#rrggbb` ; sans elle, l'étoffe garde sa teinte d'atelier */
  readonly etoffe: string | null;
}
const NEUVE: Tenue = { calme: false, etoffe: null };
/** Sans maître, l'opacité vaut zéro : un `Vector4` nu vaut (0, 0, 0, 1) et teignait les étoffes en noir. */
export const teindre = (etoffe: string | null): THREE.Vector4 => (etoffe ? new THREE.Vector4(...new THREE.Color(etoffe).toArray(), 1) : new THREE.Vector4(0, 0, 0, 0));

/** La matière commune à tous les lieux ; `horsCarte` ignore le brouillard des terres inconnues, `saillant` détache du décor ce qu'on visite. */
export function matiereBatie(horsCarte = false, saillant = false, tenue = NEUVE): Promise<Matieres> {
  return retenir(matieres, `${horsCarte} ${saillant} ${tenue.calme} ${tenue.etoffe}`, async () => {
    const s = fines ? 'fine' : 'simple';
    const [c, r] = actif() ? (await bibliotheque(s, couches)).paire : await retenir(toiles, s, () => Promise.all([couches(`/modeles/matieres-${s}.webp`, true), couches(`/modeles/reliefs-${s}.webp`, false)]));
    const uniforms = { uMatC: { value: c }, uMatR: { value: r }, uSouplesse, uPercee, uSaillant: { value: saillant ? 1 : 0 }, uCalme: { value: tenue.calme ? 1 : 0 }, uEtoffe: { value: teindre(tenue.etoffe) } };
    const m = habiller(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }), {
      neige: false,
      horsCarte,
      uniforms,
      sommetDecl: `${SOMMET_DECL} uniform float uSouplesse; uniform vec4 uPercee;`,
      sommet: SOMMET,
      fragDecl: FRAG_DECL,
      fragCouleur: FRAG_COULEUR,
      fragNormale: FRAG_NORMALE,
      fragRugosite: 'roughnessFactor=clamp(mix(gRel.b,.34,vSorte.z),.2,1.);',
      fragMetal: 'metalnessFactor=vSorte.z*mix(.85,.45,uSaillant);',
      /* vitraux : une lueur au crépuscule, un vrai feu la nuit ; ailleurs, ce qui luit porte sa propre couleur, jour et nuit */
      fragEmission: `if(uSaillant>0.){ /* un filet de ciel sur les bords tournés vers le haut : la silhouette se découpe sur n'importe quel sol */
        float bord=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.); float ciel=.35+.65*clamp(inverseTransformDirection(normal,viewMatrix).y,0.,1.);
        totalEmissiveRadiance+=(diffuseColor.rgb*.55+.05)*vec3(1.,.95,.84)*bord*ciel*mix(.85,.35,uNuit); }
      if(vSorte.y>0.){ float vac=.9+.1*sin(uT*6.+vMonde.x*5.)*sin(uT*2.7+vMonde.z*7.); totalEmissiveRadiance+=(vSorte.x==15.?texture(uMatC,vec3(vToile,vSorte.x)).rgb*vec3(1.,.5,.17)*(.12+uNuit*2.3):diffuseColor.rgb*(.35+uNuit*1.5))*vSorte.y*vac; }`,
    });
    /* les feuilles et les bannières portent leur vraie ombre */
    const ombre = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    ombre.onBeforeCompile = (x) => {
      Object.assign(x.uniforms, communs, uniforms);
      x.vertexShader = x.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSorte,aTeinte; attribute vec2 aToile; varying vec2 vToile; flat out float vCouche; uniform vec4 uPercee; uniform sampler2D uCarteBrume; uniform vec2 uCarteTaille;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${ENFOUIR} vToile=aToile/2048.; vCouche=floor(aSorte.x+.5);`);
      x.fragmentShader = x.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uMatC; varying vec2 vToile; flat in float vCouche;').replace('#include <map_fragment>', 'if(vCouche==13.&&texture(uMatC,vec3(vToile,vCouche)).a<.42) discard;');
    };
    ombre.customProgramCacheKey = () => 'ombre-batie';
    return { m, ombre };
  });
}

/** Un lieu prêt à poser, à l'échelle 1 (mètres de l'atelier), avec ses pièces articulées. */
export async function batisse(nom: string, horsCarte = false, saillant = false): Promise<THREE.Mesh> {
  const fiche = FICHES[nomHabituel(nom)]!;
  const [g, { m, ombre }] = await Promise.all([geometrieBatie(nom), matiereBatie(horsCarte, saillant)]);
  const mesh = new THREE.Mesh(g, m);
  mesh.customDepthMaterial = ombre;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = nom;
  mesh.userData['bati'] = ficheBatie(nom)!;
  reliefBati(nom)?.then(neuf => {
    if (mesh.geometry !== g || neuf === g) return;
    mesh.geometry = neuf;
    mesh.userData['bati'] = ficheBatie(nom)!;
  });
  for (const [piece, x, y, z, axe, vitesse] of fiche.mobiles ?? []) {
    const q = await batisse(piece, horsCarte, saillant);
    q.position.set(x, y, z);
    if (vitesse) q.userData['tourne'] = { axe, vitesse: vitesse * Math.PI * 2 };
    mesh.add(q);
  }
  return mesh;
}

/** Change la tenue d'un lieu déjà posé : même programme, même forme, seules ses couleurs changent. */
export async function vetir(lieu: THREE.Object3D, tenue: Tenue): Promise<void> {
  const { m } = await matiereBatie(false, true, tenue);
  lieu.traverse((x) => {
    if (x instanceof THREE.Mesh && x.userData['bati']) x.material = m;
  });
}

const cache = new Map<string, Promise<THREE.BufferGeometry>>();

/** Les colonnes d'un modèle rangé par `ranger` (tools/lieux3d/atelier.py, tools/figures3d/relever.py), à lire dans l'ordre. */
export function colonnes(b: ArrayBuffer, deux = false): {
  readonly ns: number;
  /** combien d'index pour la forme entière, et pour sa version légère rangée à la suite */
  readonly plein: number;
  readonly leger: number;
  readonly q: number;
  colonne(n: number, poser: (i: number, v: number) => void): void;
  petite(vers: Int8Array | Uint8Array, pas: number, k: number): void;
  index(): THREE.BufferAttribute;
} {
  const tete = new DataView(b);
  const [ns, plein, leger, q] = [tete.getUint32(0, true), tete.getUint32(4, true), deux ? tete.getUint32(8, true) : 0, tete.getFloat32(deux ? 12 : 8, true)];
  const ni = plein + leger;
  const o = new Uint8Array(b, deux ? 16 : 12);
  let p = 0;
  /* des écarts sur trois octets, signe replié */
  const colonne = (n: number, poser: (i: number, v: number) => void): void => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const e = o[p + i]! | (o[p + n + i]! << 8) | (o[p + n * 2 + i]! << 16);
      v += (e >>> 1) ^ -(e & 1);
      poser(i, v);
    }
    p += n * 3;
  };
  const petite = (vers: Int8Array | Uint8Array, pas: number, k: number): void => {
    let v = 0;
    for (let i = 0; i < ns; i++) vers[i * pas + k] = v = (v + o[p + i]!) & 255;
    p += ns;
  };
  const index = (): THREE.BufferAttribute => {
    const t = ns > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    colonne(ni, (i, v) => (t[i] = v));
    return new THREE.BufferAttribute(t, 1);
  };
  return { ns, plein, leger, q, colonne, petite, index };
}

function lireModele(b: ArrayBuffer): THREE.BufferGeometry {
  const { ns, q, colonne, petite, index } = colonnes(b);
  const pos = new Float32Array(ns * 3);
  const toile = new Int16Array(ns * 2);
  const nor = new Int8Array(ns * 4);
  const sorte = new Uint8Array(ns * 4);
  const teinte = new Uint8Array(ns * 4);
  for (let k = 0; k < 3; k++) colonne(ns, (i, v) => (pos[i * 3 + k] = (v / 32767) * q));
  for (let k = 0; k < 2; k++) colonne(ns, (i, v) => (toile[i * 2 + k] = v));
  for (let k = 0; k < 3; k++) petite(nor, 4, k);
  for (let k = 0; k < 4; k++) petite(sorte, 4, k);
  for (let k = 0; k < 3; k++) petite(teinte, 4, k);
  /* positions en mètres dès le départ : la mise à l'échelle, l'ombre et les effets n'ont rien à savoir du rangement */
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aToile', new THREE.BufferAttribute(toile, 2));
  g.setAttribute('aSorte', new THREE.BufferAttribute(sorte, 4));
  g.setAttribute('aTeinte', new THREE.BufferAttribute(teinte, 4, true));
  g.setIndex(index());
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** La géométrie d'un lieu, en mètres de l'atelier. */
export function geometrieBatie(nom: string): Promise<THREE.BufferGeometry> {
  if (!restaurer(nom) && !nouvellePierre(nom)) return geometrieHabituelle(nom);
  return premierePose(nom, () => geometrieHabituelle(nom), () => volumeAcheve(nom));
}

/** Appelé seulement une fois que le bâtiment et ses textures sont disponibles. */
export function reliefBati(nom: string): Promise<THREE.BufferGeometry> | undefined {
  if (restaurer(nom) || nouvellePierre(nom)) return livraison(nom, async () => {
    const [neuf, origine] = [await volumeAcheve(nom), await geometrieHabituelle(nom)];
    /* Une fois tous les exemplaires changés, la forme d'origine quitte la carte graphique. Three l'y remonte si on la redessine. */
    if (neuf !== origine) setTimeout(() => origine.dispose(), 4000);
    return neuf;
  });
}

function volumeAcheve(nom: string): Promise<THREE.BufferGeometry> {
  if (sculpte(nom) && actif()) return pierre(nom, lireModele, geometrieHabituelle, bibliotheque(fines ? 'fine' : 'simple', couches));
  if (restaurer(nom)) return restaurerBati(nom, FICHES[nom]!, lireModele, geometrieHabituelle, bibliotheque(fines ? 'fine' : 'simple', couches));
  return nouvellePierre(nom) ? pierre(nom, lireModele, geometrieHabituelle, bibliotheque(fines ? 'fine' : 'simple', couches)) : geometrieHabituelle(nom);
}

function geometrieHabituelle(modele: string): Promise<THREE.BufferGeometry> {
  const nom = nomHabituel(modele);
  return retenir(cache, nom, async () => {
    const rep = await fetch(`/modeles/${nom}.bin?v=${FICHES[nom]?.v ?? ''}`);
    if (!rep.ok || !rep.body) throw new Error(`Modèle absent : ${nom}`);
    return lireModele(await new Response(rep.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  });
}
