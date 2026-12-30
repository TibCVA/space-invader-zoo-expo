/**
 * Bibliothèque des modèles : chaque dessin peint devient un bas-relief, soulevé
 * par sa carte de profondeur et éclairé par le soleil de la scène. Chargé une
 * fois, servi autant de fois qu'il faut.
 */
import * as THREE from 'three';
import { batisse, ficheBatie } from './batisse.js';
import { habiller, lireToile, retenir, toile, type Habit } from './communs.js';

export interface Modele {
  readonly geometrie: THREE.BufferGeometry;
  readonly matiere: THREE.MeshStandardMaterial;
  /** boîte du modèle, posé au sol, centré */
  readonly boite: THREE.Box3;
  readonly peint: boolean;
  /** profondeur (rouge), épaisseur (vert) d'un dessin peint ; pour une figure, étoffe ou lueur (bleu) et champ de contour (alpha) */
  readonly relief?: THREE.Texture;
}

const cache = new Map<string, Promise<Modele>>();
let mobile = false;
export function reglerModeles(o: { mobile: boolean }): void {
  mobile = o.mobile;
}

const REPLIS: [RegExp, (n: string) => string][] = [
  [/^((granit|ermitage|fades)_t\d|heros_|bete_)/, (n) => `/img/creatures/${n}.webp`],
  [/^(sapin|hetre|buisson|fougere|rocher|aiguille|ferme|chapelle|moulin|pont|muret|croix|tour|souche|borne)-\d/, (n) => `/img/decor/${n}.webp`],
];
const LIEUX = /^(artefact|auberge|banque|belvedere|borne|caravane|cartographe|coffre|demeure|ecole|fontaine|garde-frontiere|garde|maison-tresor|marche-noir|mine|monolithe|moulin|obelisque|quete|ressource.*|sanctuaire|sceau|source|temple|tente-clef|village|ville)$/;

export function dessin(nom: string): string {
  for (const [r, f] of REPLIS) if (r.test(nom)) return f(nom);
  return LIEUX.test(nom) ? `/img/carte/${nom}.webp` : `/img/batiments/${nom}.webp`;
}

/** Inclinaison des peintures vers le spectateur. */
export const PENTE = 0.35;
const [CP, SP] = [Math.cos(PENTE).toFixed(4), Math.sin(PENTE).toFixed(4)];
let neutre: THREE.DataTexture | null = null;
/** Relief de secours, si le vrai n'arrive pas : ni bosse, ni étoffe, ni contour. */
export function plat(): THREE.DataTexture {
  if (!neutre) {
    neutre = new THREE.DataTexture(new Uint8Array([128, 255, 0, 0]), 1, 1);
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

function planche(url: string, habit: Habit, lire = toile): Promise<Modele> {
  return Promise.all([lire(url), lire(url.replace(/([^/]+)$/, 'relief/$1')).catch(() => null)]).then(([t, r]) => {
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
      neige: habit.neige ?? false,
      lueur: undefined,
      uniforms: { uRelief: { value: relief }, uBosse: { value: r ? (batiment ? 0.3 : 0.2) : 0 } },
      sommetDecl: RELIEF.sommetDecl,
      sommet: RELIEF.sommet,
      fragDecl: RELIEF.fragDecl,
      fragNormale: r ? RELIEF.fragNormale : undefined,
      /* fenêtres et foyers peints : ce qui est chaud et vif s'allume avec la nuit */
      fragEmission: batiment && !/ressource|coffre|artefact|rocher|aiguille|caravane/.test(url) ? '{ vec3 q=diffuseColor.rgb; float ch=smoothstep(.32,.7,q.r)*smoothstep(.12,.4,q.r-q.b)*smoothstep(.02,.2,q.r-q.g*.8); totalEmissiveRadiance+=vec3(1.,.5,.16)*ch*(.03+uNuit*.85); }' : undefined,
    });
    return { geometrie: g, matiere: m, boite: new THREE.Box3(new THREE.Vector3(-l / 2, 0, -0.1), new THREE.Vector3(l / 2, h, 0.1)), peint: true, relief };
  });
}

export function charger(nom: string, habit: Habit = {}): Promise<Modele> {
  return retenir(cache, `${nom}|${JSON.stringify(habit)}`, () => planche(dessin(nom), habit));
}

/** Les dessins d'une seule bataille : lus un par un une fois qu'elle est dressée, rendus dès qu'elle est finie. */
export class Garderobe {
  private readonly modeles = new Map<string, Promise<Modele>>();
  private file: Promise<unknown> = Promise.resolve();
  private fermee = false;

  constructor(private readonly rendu: Pick<THREE.WebGLRenderer, 'initTexture'>) {}

  /** Manqué ou arrivé trop tard : rien, et la troupe garde son dessin. */
  prendre(nom: string): Promise<Modele | null> {
    const m = retenir(this.modeles, nom, () => {
      const p = this.file.then(async () => {
        if (this.fermee) throw new Error('bataille finie');
        const q = await planche(dessin(nom), { neige: false, horsCarte: true }, lireToile);
        /* chaque image monte sur la carte graphique à son tour : aucune ne fait trébucher le jeu */
        for (const t of [q.matiere.map, q.relief]) if (t && !this.fermee) this.rendu.initTexture(t);
        if (this.fermee) this.rendre(q);
        return q;
      });
      this.file = p.catch(() => undefined);
      return p;
    });
    return m.then((q) => (this.fermee ? null : q), () => null);
  }

  private rendre(m: Modele): void {
    m.matiere.map?.dispose();
    if (m.relief !== neutre) m.relief?.dispose();
    m.matiere.dispose();
    m.geometrie.dispose();
  }

  liberer(): void {
    this.fermee = true;
    for (const p of this.modeles.values()) void p.then((m) => this.rendre(m), () => undefined);
  }
}

/** Ce qu'il faut aussi attendre avant de lever le rideau : les formes des créatures s'y inscrivent. */
const attendus: Map<string, Promise<unknown>>[] = [cache];
export const guetter = (m: Map<string, Promise<unknown>>): void => void attendus.push(m);

/** Attend que les dessins et les formes demandés soient là, sans jamais retenir le joueur plus longtemps que `ms`. */
export async function modelesPrets(ms: number): Promise<void> {
  const fin = performance.now() + ms;
  const combien = (): number => attendus.reduce((n, m) => n + m.size, 0);
  for (let vus = -1; combien() !== vus && performance.now() < fin; ) {
    vus = combien();
    await Promise.race([Promise.allSettled(attendus.flatMap((m) => [...m.values()])), new Promise((r) => setTimeout(r, fin - performance.now()))]);
    /* ce qui vient d'arriver se pose dans la scène avant qu'on la prépare */
    await new Promise((r) => setTimeout(r));
  }
}

/** Un exemplaire à l'échelle voulue (`envergure` = plus grande dimension au sol, ou hauteur si `parHauteur`). */
export async function exemplaire(nom: string, envergure: number, o: { parHauteur?: boolean; saillant?: boolean; habit?: Habit } = {}): Promise<THREE.Mesh> {
  const fiche = ficheBatie(nom);
  if (fiche) {
    const mesh = await batisse(nom, o.habit?.horsCarte, o.saillant);
    const [x0, , z0, x1, y1, z1] = fiche.boite as [number, number, number, number, number, number];
    mesh.scale.setScalar(envergure / (o.parHauteur ? y1 : Math.max(x1 - x0, z1 - z0)));
    return mesh;
  }
  const m = await charger(nom, o.habit);
  const t = m.boite.getSize(new THREE.Vector3());
  const k = envergure / (o.parHauteur ? t.y : Math.max(t.x, t.z));
  const mesh = new THREE.Mesh(m.geometrie, m.matiere);
  mesh.scale.setScalar(k);
  mesh.castShadow = true;
  mesh.receiveShadow = !m.peint;
  mesh.name = nom;
  mesh.userData['peint'] = m.peint;
  mesh.userData['relief'] = m.relief;
  return mesh;
}
