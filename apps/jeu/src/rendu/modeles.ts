/**
 * Bibliothèque des modèles : charge une fois, sert autant de fois qu'il faut.
 * Un modèle encore absent est remplacé par son dessin peint, dressé face à la
 * caméra : la partie reste jouable quoi qu'il manque.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { habiller, type Habit } from './communs.js';

export interface Modele {
  readonly geometrie: THREE.BufferGeometry;
  readonly matiere: THREE.MeshStandardMaterial;
  /** boîte du modèle, posé au sol, centré */
  readonly boite: THREE.Box3;
  readonly peint: boolean;
  /** profondeur (rouge) et épaisseur (vert) d'un dessin peint */
  readonly relief?: THREE.Texture;
}

/** `r` : quart de tour à appliquer pour que l'avant regarde +Z ; `m` : version mobile */
interface Fiche {
  f: string;
  m?: string;
  r?: number;
}

let manifeste: Promise<Record<string, Fiche>> | null = null;
const cache = new Map<string, Promise<Modele>>();
const chargeur = new GLTFLoader();
chargeur.setMeshoptDecoder(MeshoptDecoder);
let mobile = false;
export function reglerModeles(o: { mobile: boolean }): void {
  mobile = o.mobile;
}

export async function lireManifeste(): Promise<Record<string, Fiche>> {
  return (manifeste ??= fetch('/modeles/manifeste.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({})));
}

const REPLIS: [RegExp, (n: string) => string][] = [
  [/^(granit|ermitage)_t\d/, (n) => `/img/creatures/${n}.webp`],
  [/^(sapin|hetre|rocher|aiguille|ferme|chapelle|moulin|pont|muret|croix|tour|souche)-\d/, (n) => `/img/decor/${n}.webp`],
];
const LIEUX = /^(artefact|auberge|banque|belvedere|borne|caravane|cartographe|coffre|demeure|ecole|fontaine|garde-frontiere|garde|maison-tresor|marche-noir|mine|monolithe|moulin|obelisque|quete|ressource.*|sanctuaire|sceau|source|temple|tente-clef|village|ville)$/;

function dessin(nom: string): string {
  for (const [r, f] of REPLIS) if (r.test(nom)) return f(nom);
  return LIEUX.test(nom) ? `/img/carte/${nom}.webp` : `/img/batiments/${nom}.webp`;
}

/** Inclinaison des peintures vers le spectateur. */
const PENTE = 0.35;
const [CP, SP] = [Math.cos(PENTE).toFixed(4), Math.sin(PENTE).toFixed(4)];
let neutre: THREE.DataTexture | null = null;
function plat(): THREE.Texture {
  if (!neutre) {
    neutre = new THREE.DataTexture(new Uint8Array([128, 255, 0, 255]), 1, 1);
    neutre.needsUpdate = true;
  }
  return neutre;
}

/** GLSL des peintures en relief : la profondeur soulève la toile, le soleil fait le reste. */
export const RELIEF = {
  sommetDecl: /* glsl */ `uniform sampler2D uRelief; uniform float uBosse; varying vec2 vToile; varying vec3 vAxeX,vAxeY,vAxeZ; const vec3 HAUT_T=vec3(0.,${CP},-${SP}); const vec3 FACE_T=vec3(0.,${SP},${CP});`,
  sommet: /* glsl */ `{ vToile=uv; vec2 rl=texture2D(uRelief,uv).rg; transformed+=FACE_T*(rl.r-.5)*uBosse*smoothstep(0.,.5,rl.g); vAxeX=normalMatrix*vec3(1.,0.,0.); vAxeY=normalMatrix*HAUT_T; vAxeZ=normalMatrix*FACE_T; }`,
  fragDecl: /* glsl */ `uniform sampler2D uRelief; varying vec2 vToile; varying vec3 vAxeX,vAxeY,vAxeZ; float lumT(vec3 c){ return dot(c,vec3(.3,.59,.11)); }`,
  fragNormale: /* glsl */ `{ vec2 e=vec2(1./160.,0.); vec2 gx=texture2D(uRelief,vToile+e.xy).rg-texture2D(uRelief,vToile-e.xy).rg; vec2 gy=texture2D(uRelief,vToile+e.yx).rg-texture2D(uRelief,vToile-e.yx).rg;
    vec2 f=vec2(1./420.,0.); float lx=lumT(texture2D(map,vToile+f.xy).rgb)-lumT(texture2D(map,vToile-f.xy).rgb); float ly=lumT(texture2D(map,vToile+f.yx).rgb)-lumT(texture2D(map,vToile-f.yx).rgb);
    vec3 nt=normalize(vec3(-(clamp(gx.x,-.25,.25)*2.2+gx.y*1.1+lx*.55),-(clamp(gy.x,-.25,.25)*2.2+gy.y*1.1+ly*.55)+.55,.85));
    normal=normalize(vAxeX*nt.x+vAxeY*nt.y+vAxeZ*nt.z); }`,
} as const;

function planche(url: string, habit: Habit): Promise<Modele> {
  const c = new THREE.TextureLoader();
  return Promise.all([c.loadAsync(url), c.loadAsync(url.replace(/([^/]+)$/, 'relief/$1')).catch(() => null)]).then(([t, r]) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const img = t.image as HTMLImageElement;
    const l = img.width / Math.max(img.width, img.height);
    const h = img.height / Math.max(img.width, img.height);
    const n = r ? (mobile ? 36 : 60) : 1;
    const g = new THREE.PlaneGeometry(l, h, Math.max(1, Math.round(n * l)), Math.max(1, Math.round(n * h)));
    g.rotateX(-PENTE);
    g.translate(0, h * 0.47, 0);
    const nor = g.attributes['normal'] as THREE.BufferAttribute;
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 0.8, 0.6);
    const relief = r ?? plat();
    const batiment = /batiments|carte|decor/.test(url);
    const m = habiller(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.82 }), {
      ...habit,
      lueur: undefined,
      uniforms: { uRelief: { value: relief }, uBosse: { value: r ? (batiment ? 0.3 : 0.2) : 0 } },
      sommetDecl: RELIEF.sommetDecl,
      sommet: RELIEF.sommet,
      fragDecl: RELIEF.fragDecl,
      fragNormale: r ? RELIEF.fragNormale : undefined,
      /* fenêtres et foyers peints : ce qui est chaud et vif s'allume avec la nuit */
      fragEmission: batiment ? '{ vec3 q=diffuseColor.rgb; float ch=smoothstep(.32,.7,q.r)*smoothstep(.12,.4,q.r-q.b)*smoothstep(.02,.2,q.r-q.g*.8); totalEmissiveRadiance+=vec3(1.,.5,.16)*ch*(.06+uNuit*1.5); }' : undefined,
    });
    return { geometrie: g, matiere: m, boite: new THREE.Box3(new THREE.Vector3(-l / 2, 0, -0.1), new THREE.Vector3(l / 2, h, 0.1)), peint: true, relief };
  });
}

export function charger(nom: string, habit: Habit = {}): Promise<Modele> {
  const clef = `${nom}|${JSON.stringify(habit)}`;
  let p = cache.get(clef);
  if (!p) {
    p = lireManifeste().then(async (m) => {
      const e = m[nom];
      if (!e) return planche(dessin(nom), habit);
      const gltf = await chargeur.loadAsync(`/modeles/${mobile && e.m ? e.m : e.f}`);
      let mesh: THREE.Mesh | null = null;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
      });
      if (!mesh) throw new Error(`Modèle vide : ${nom}`);
      const src = mesh as THREE.Mesh;
      const g = src.geometry;
      g.applyMatrix4(src.matrixWorld);
      if (e.r) g.rotateY((e.r * Math.PI) / 180);
      g.computeBoundingBox();
      const mat = src.material as THREE.MeshStandardMaterial;
      mat.envMapIntensity = 0.9;
      if (mat.map) mat.map.anisotropy = 4;
      const lueur = mat.emissiveMap ? (habit.lueur ?? 2.4) : undefined;
      return { geometrie: g, matiere: habiller(mat, { ...habit, lueur }), boite: g.boundingBox!.clone(), peint: false };
    });
    cache.set(clef, p);
  }
  return p;
}

/** Un exemplaire à l'échelle voulue (`envergure` = plus grande dimension au sol, ou hauteur si `parHauteur`). */
export async function exemplaire(nom: string, envergure: number, o: { parHauteur?: boolean; habit?: Habit } = {}): Promise<THREE.Mesh> {
  const m = await charger(nom, o.habit);
  const t = m.boite.getSize(new THREE.Vector3());
  const k = envergure / (o.parHauteur ? t.y : Math.max(t.x, t.z));
  const mesh = new THREE.Mesh(m.geometrie, m.matiere);
  mesh.scale.setScalar(k);
  mesh.castShadow = true;
  mesh.receiveShadow = !m.peint;
  mesh.userData['peint'] = m.peint;
  return mesh;
}
