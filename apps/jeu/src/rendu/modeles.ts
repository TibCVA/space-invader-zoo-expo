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

function planche(url: string, habit: Habit): Promise<Modele> {
  return new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    const img = t.image as HTMLImageElement;
    const l = img.width / Math.max(img.width, img.height);
    const h = img.height / Math.max(img.width, img.height);
    const g = new THREE.PlaneGeometry(l, h);
    g.rotateX(-0.35);
    g.translate(0, h * 0.47, 0);
    const n = g.attributes['normal'] as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0.8, 0.6);
    return { geometrie: g, matiere: habiller(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), { ...habit, lueur: undefined }), boite: new THREE.Box3(new THREE.Vector3(-l / 2, 0, -0.1), new THREE.Vector3(l / 2, h, 0.1)), peint: true };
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
