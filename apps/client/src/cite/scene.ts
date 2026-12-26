/** La cité vue de sa rive : le bourg, ses murs, ses fumées, et ce qui s'y bâtit. */
import * as THREE from 'three';
import type { BuildingId, FactionId, GameState, TownState } from '@auvergne/engine';
import { geoRempart, geoTour, matiereArdoise, matiereBois, matierePierre } from '../combat/murs.js';
import { brancherGestes, CameraStrategie } from '../carte/camera.js';
import { chargerFeuillage, uPercee, Vegetation } from '../carte/foret.js';
import { alea, construireRelief, type Relief } from '../carte/relief.js';
import { chargerSols, construireEau, Terrain } from '../carte/terrain.js';
import { Ambiance } from '../rendu/ambiance.js';
import { morphologie } from '../rendu/bestiaire.js';
import { communs } from '../rendu/communs.js';
import { Figurine } from '../rendu/figurine.js';
import { exemplaire } from '../rendu/modeles.js';
import type { Moteur, Tableau } from '../rendu/moteur.js';
import { Particules } from '../rendu/particules.js';
import type { PostTraitement } from '../rendu/post.js';
import { construireMaisons, semer } from './maisons.js';
import { COLS, CX, modeleDe, pays, placeDe, REMPART, ROWS, type Place } from './plan.js';

export interface EvenementsCite {
  clic?(id: BuildingId | null): void;
  survol?(id: BuildingId | null): void;
}

interface Ouvrage {
  id: BuildingId;
  groupe: THREE.Group;
  place: Place;
  haut: number;
  naissance: number;
}

const DEFENSES = ['palissade', 'rempart', 'tours', 'citadelle', 'chateau'];
const V = THREE.Vector3;

export class SceneCite implements Tableau {
  readonly scene = new THREE.Scene();
  readonly cam: CameraStrategie;
  readonly camera: THREE.PerspectiveCamera;
  readonly ambiance: Ambiance;
  readonly particules: Particules;
  evenements: EvenementsCite = {};
  actif = true;
  /** accueil : la caméra flâne toute seule */
  flanerie = false;
  private readonly ouvrages = new Map<string, Ouvrage>();
  private readonly enceinte = new THREE.Group();
  private niveauEnceinte = -1;
  private readonly soldats: Figurine[] = [];
  private clefSoldats = '';
  /** un ouvrage particulier tient lieu de porte */
  private porteOuvragee = false;
  private fantome: { groupe: THREE.Object3D; id: BuildingId } | null = null;
  private survole: string | null = null;
  private libere = false;
  private portrait = false;
  private debranche: () => void;
  private readonly brume: THREE.DataTexture;
  private readonly projecteur = new THREE.SpotLight(0xffe2a0, 0, 14, 0.36, 0.8, 1.2);

  private constructor(
    readonly moteur: Moteur,
    readonly faction: FactionId,
    private readonly relief: Relief,
    private readonly terrain: Terrain,
    private readonly foret: Vegetation,
  ) {
    this.cam = new CameraStrategie(27, { x0: CX - 7, x1: CX + 7, z0: 13.5, z1: 21.5 }, () => relief.hauteur(CX, 18) * 0.7);
    this.cam.min = 9;
    this.cam.max = 38;
    this.cam.incl = [0.3, 0.44];
    this.camera = this.cam.camera;
    this.camera.near = 0.2;
    this.camera.far = 220;
    this.ambiance = new Ambiance(moteur.rendu, this.scene, moteur.qualite.ombres);
    this.particules = new Particules(1800, moteur.qualite.particules);
    this.scene.add(terrain.groupe, foret.groupe, construireEau(relief), this.particules.points, this.enceinte, this.projecteur, this.projecteur.target);
    this.brume = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
    this.brume.needsUpdate = true;
    this.debranche = brancherGestes(
      moteur.canevas,
      this.cam,
      (x, y) => this.rayon(x, y).intersectPlane(new THREE.Plane(new V(0, 1, 0), -1), new V()),
      {
        clic: (x, y) => this.evenements.clic?.(this.cibler(x, y)),
        survol: (x, y) => this.viserAu(this.cibler(x, y)),
        quitter: () => this.viserAu(null),
      },
      () => this.actif && moteur.tableau === this,
    );
  }

  static async creer(moteur: Moteur, t: TownState, g: GameState | null, heure = 0.3): Promise<SceneCite> {
    const monde = pays(t.faction);
    const socles: { col: number; row: number; r: number }[] = [];
    const libres = new Set<number>();
    const libre = (x: number, z: number, r: number): void => {
      for (let a = Math.floor(x - r); a <= x + r; a++) for (let b = Math.floor(z - r); b <= z + r; b++) if (a >= 0 && b >= 0 && a < COLS && b < ROWS) libres.add(b * COLS + a);
    };
    for (const id of ['hotel_ville_1', 'taverne', 'marche', 'forge', 'ecuries', 'halle_sel', 'caravanserail', 'capitaine', 'guilde_1', 'granit_atelier_fildor', 'granit_porte_farges', 'ermitage_source', 'ermitage_scriptorium', 'ermitage_clairiere', 'ermitage_mur_racines', ...[1, 2, 3, 4, 5, 6, 7].map((i) => `${t.faction}_demeure_${i}`)]) {
      const p = placeDe(id, t.faction);
      if (!p) continue;
      socles.push({ col: p.x, row: p.z, r: p.t * 0.6 });
      libre(p.x, p.z, p.t * 0.55);
    }
    for (const q of semer(t.faction, socles.map((k) => ({ x: k.col, z: k.row, t: k.r / 0.6 })))) libre(q.x, q.z, 0.3);
    /* rien ne doit pousser devant le bourg */
    for (let z = 21; z < 34; z++) libre(CX, z, 9 + (z - 21) * 0.5);
    const relief = construireRelief(monde, socles);
    const [sols, feuilles] = await Promise.all([chargerSols(moteur.qualite), chargerFeuillage(moteur.qualite)]);
    const foret = new Vegetation(monde, relief, moteur.qualite, feuilles, libres, (x, z) => z > 9 && z < 23.5 && Math.abs(x - CX) < 11.5 && t.faction === 'granit');
    const s = new SceneCite(moteur, t.faction, relief, new Terrain(relief, sols), foret);
    s.ambiance.heure = Math.min(0.8, heure);
    s.ambiance.meteo = g?.weather.current ?? 'eclaircie';
    const pris = socles.map((q) => ({ x: q.col, z: q.row, t: q.r / 0.6 }));
    const maisons = semer(t.faction, pris);
    s.bourg = construireMaisons(t.faction, maisons, (x, z) => relief.hauteur(x, z) - 0.02);
    s.scene.add(s.bourg);
    await s.synchroniser(t);
    s.decor();
    s.taille(moteur.canevas.clientWidth, moteur.canevas.clientHeight);
    return s;
  }

  activer(post: PostTraitement): void {
    communs.uCarteBrume.value = this.brume;
    communs.uCarteTaille.value.set(COLS, ROWS);
    communs.uAirPortee.value = 105;
    uPercee.value.z = 0;
    Object.assign(post.etalonnage, { saturation: 1.14, contraste: 1.06, halo: 0.65, vignette: 0.38, maquette: 0.4 });
    this.ambiance.appliquer();
  }

  /* ───────────────── Bâtiments ───────────────── */

  /** Un seul bâtiment par emplacement : le dernier de sa lignée. */
  private debout(t: TownState): Map<string, BuildingId> {
    const out = new Map<string, BuildingId>();
    const rang = (id: string): number => (/_capitole$/.test(id) ? 9 : /_amelioration_/.test(id) ? 5 : Number(id.match(/(\d)$/)?.[1] ?? 0));
    for (const id of t.built) {
      const p = placeDe(id, t.faction);
      if (!p) continue;
      const clef = `${p.x},${p.z}`;
      const deja = out.get(clef);
      if (!deja || rang(id) >= rang(deja) || /_amelioration_/.test(id)) out.set(clef, id);
    }
    return out;
  }

  private bourg: THREE.Group | null = null;
  private chapelle: THREE.Object3D | null = null;
  /** Avant l'hôtel de ville, une chapelle tient lieu de centre du monde. */
  private async tenirPlace(t: TownState): Promise<void> {
    const vide = !t.built.some((b) => /^hotel_ville|_capitole$/.test(b));
    if (!vide) {
      this.chapelle?.removeFromParent();
      this.chapelle = null;
      return;
    }
    if (this.chapelle) return;
    const m = await exemplaire('chapelle-0', 3, { habit: { lueur: 2.4 } }).catch(() => null);
    if (!m || this.chapelle || this.libere) return;
    const p = placeDe('hotel_ville_1', this.faction)!;
    m.position.set(p.x, this.relief.hauteur(p.x, p.z) - 0.03, p.z);
    this.chapelle = m;
    this.scene.add(m);
  }

  async synchroniser(t: TownState): Promise<void> {
    (this.bourg?.userData['peupler'] as ((k: number) => void) | undefined)?.(Math.min(1, 0.3 + t.built.length * 0.045));
    void this.tenirPlace(t);
    const voulus = this.debout(t);
    for (const [clef, o] of this.ouvrages)
      if (voulus.get(clef) !== o.id) {
        o.groupe.removeFromParent();
        this.ouvrages.delete(clef);
      }
    await Promise.all(
      [...voulus].map(async ([clef, id]) => {
        if (this.ouvrages.get(clef)?.id === id) return;
        const place = placeDe(id, this.faction)!;
        const m = await this.dresser(id, place).catch(() => null);
        if (!m || this.libere) return;
        this.ouvrages.get(clef)?.groupe.removeFromParent();
        this.scene.add(m.groupe);
        this.ouvrages.set(clef, { id, place, naissance: 0, ...m });
      }),
    );
    const n = Math.max(-1, ...t.built.map((b) => DEFENSES.indexOf(b)));
    const porte = t.built.some((b) => /porte_farges|mur_racines/.test(b));
    if (n !== this.niveauEnceinte || porte !== this.porteOuvragee) {
      this.porteOuvragee = porte;
      this.fortifier(n);
    }
    void this.ranger(t);
  }

  private async dresser(id: BuildingId, p: Place): Promise<{ groupe: THREE.Group; haut: number }> {
    const plus = /_amelioration_/.test(id) ? 1.1 : /_capitole$/.test(id) ? 1.14 : 1;
    const m = await exemplaire(modeleDe(id), p.t * plus, { habit: { lueur: 2.6 } });
    const groupe = new THREE.Group();
    m.geometry.computeBoundingBox();
    const haut = m.geometry.boundingBox!.max.y * m.scale.y;
    m.rotation.y = m.userData['peint'] ? 0 : (p.r ?? 0);
    groupe.add(m);
    if (/_amelioration_|_capitole$/.test(id)) groupe.add(this.oriflammes(p.t, haut));
    groupe.position.set(p.x, this.relief.hauteur(p.x, p.z) - 0.03, p.z);
    return { groupe, haut };
  }

  private oriflammes(t: number, h: number): THREE.Group {
    const g = new THREE.Group();
    const bois = new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 0.8 });
    const drap = new THREE.MeshStandardMaterial({ color: this.faction === 'granit' ? 0x4a1019 : 0x15331f, side: THREE.DoubleSide, roughness: 0.7, emissive: 0x100804 });
    for (const s of t > 4 ? [-1, 1] : [1]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, h * 0.56, 6), bois);
      m.position.set(s * t * 0.4, h * 0.28, t * 0.3);
      const d = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.42), drap);
      d.position.set(s * t * 0.4 + 0.1, h * 0.56 - 0.24, t * 0.3);
      m.castShadow = d.castShadow = true;
      g.add(m, d);
    }
    return g;
  }

  /** L'enceinte suit le terrain : pieux, puis murs, puis tours, puis château. */
  private fortifier(n: number): void {
    this.niveauEnceinte = n;
    this.enceinte.clear();
    if (n < 0) return;
    const pierre = matierePierre({ teinte: this.faction === 'granit' ? 0x9b968c : 0x7c8066, mousse: this.faction === 'granit' ? 0.45 : 0.95 });
    const toit = matiereArdoise(this.faction === 'granit' ? 0x46505c : 0x54452a, false);
    const ajouter = (m: THREE.Mesh, x: number, y: number, z: number): THREE.Mesh => {
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      this.enceinte.add(m);
      return m;
    };
    const k = [1, 1.05, 1.15, 1.35, 1.55][n]!;
    const pieux: THREE.Matrix4[] = [];
    for (let i = 0; i < REMPART.length - 1; i++) {
      if (i === 4) continue;
      const [ax, az] = REMPART[i]!;
      const [bx, bz] = REMPART[i + 1]!;
      const l = Math.hypot(bx - ax, bz - az);
      const cap = Math.atan2(bx - ax, bz - az);
      if (n === 0) {
        const nb = Math.round(l / 0.13);
        for (let j = 0; j < nb; j++) {
          const x = ax + ((bx - ax) * (j + 0.5)) / nb;
          const z = az + ((bz - az) * (j + 0.5)) / nb;
          const h = 0.72 + alea(i, j) * 0.14;
          pieux.push(new THREE.Matrix4().compose(new V(x, this.relief.hauteur(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((alea(j, i, 2) - 0.5) * 0.08, alea(i, j, 3) * 6, (alea(j, i, 4) - 0.5) * 0.08)), new V(1, h, 1)));
        }
      } else {
        const nb = Math.max(1, Math.round(l / 1.1));
        for (let j = 0; j < nb; j++) {
          const x = ax + ((bx - ax) * (j + 0.5)) / nb;
          const z = az + ((bz - az) * (j + 0.5)) / nb;
          const m = ajouter(new THREE.Mesh(geoRempart((l / nb) * 1.03, 0, i * 7 + j), pierre), x, this.relief.hauteur(x, z) - 0.12, z);
          m.rotation.y = cap + (i < 4 ? Math.PI : 0) + Math.PI;
          m.scale.set(1.15, k, 1);
        }
      }
    }
    if (n === 0) {
      const g = new THREE.CylinderGeometry(0.052, 0.06, 1, 7).translate(0, 0.5, 0);
      const pointe = g.attributes['position'] as THREE.BufferAttribute;
      for (let i = 0; i < pointe.count; i++) if (pointe.getY(i) > 0.99) pointe.setY(i, Math.hypot(pointe.getX(i), pointe.getZ(i)) < 0.01 ? 1.16 : 0.98);
      const m = new THREE.InstancedMesh(g, matiereBois(false), pieux.length);
      pieux.forEach((q, i) => m.setMatrixAt(i, q));
      m.castShadow = m.receiveShadow = true;
      this.enceinte.add(m);
    }
    const sommets = n >= 2 ? REMPART.map((_, i) => i) : n === 1 ? [4, 5] : [];
    for (const i of sommets) {
      const [x, z] = REMPART[i]!;
      const porte = i === 4 || i === 5;
      const h = (porte ? 1.35 : 1.2) * k;
      const r = (porte ? 0.34 : 0.3) * (n >= 3 ? 1.18 : 1);
      const y = this.relief.hauteur(x, z) - 0.15;
      ajouter(new THREE.Mesh(geoTour(r, h), pierre), x, y, z);
      if (n >= 3 || porte) ajouter(new THREE.Mesh(new THREE.ConeGeometry(r * 1.45, r * 2.3, 16), toit), x, y + h + 0.17 + r * 1.15, z);
      if (n >= 4) {
        const d = this.oriflammes(0.1, 1.4);
        d.position.set(x, y + h + r * 1.7, z - 0.03);
        this.enceinte.add(d);
      }
    }
    if (n >= 1 && !this.porteOuvragee) {
      const [x, z] = [22, 23.4];
      const y = this.relief.hauteur(x, z);
      ajouter(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.42 * k, 0.4), pierre), x, y + 1.02 * k, z);
    }
  }

  /** La garnison prend l'air sur la place. */
  private async ranger(t: TownState): Promise<void> {
    const piles = t.garrison.filter((s) => s && s.count > 0);
    const clef = piles.map((s) => s!.creature).join();
    if (clef === this.clefSoldats) return;
    this.clefSoldats = clef;
    for (const f of this.soldats.splice(0)) {
      f.groupe.removeFromParent();
      f.liberer();
    }
    let i = 0;
    for (const s of piles) {
      const rang = i++;
      const m = morphologie(s!.creature);
      const f = await Figurine.creer(s!.creature, { ...m, hauteur: Math.min(1.1, m.hauteur * 0.95) }, false).catch(() => null);
      if (!f) continue;
      if (this.libere || this.clefSoldats !== clef) return f.liberer();
      const x = CX + (rang % 2 ? 1 : -1) * (1.25 + Math.floor(rang / 2) * 0.95);
      const z = 22.2 - (rang % 2) * 0.1 + 2.9;
      f.groupe.position.set(x, this.relief.hauteur(x, z), z);
      f.orienter((alea(rang, 3) - 0.5) * 0.9);
      this.scene.add(f.groupe);
      this.soldats.push(f);
    }
  }

  /** Maisons, puits, fermes : le bourg vit autour des grands ouvrages. */
  private decor(): void {
    const g = this.faction === 'granit';
    const l: [string, number, number, number, number][] = g
      ? [['ferme-0', 9.2, 25.6, 1.8, 0.5], ['ferme-1', 35, 25.4, 1.8, -0.5], ['chapelle-0', 32.4, 27.4, 1.5, -0.4], ['moulin-0', 11.6, 28.2, 1.7, 0.5], ['croix-0', 24.6, 25.4, 0.7, 0], ['muret-0', 25.6, 26.4, 1.2, 0.2], ['muret-1', 18.2, 27.4, 1.2, -0.2], ['ferme-2', 7, 20.6, 1.7, 0.9], ['ferme-3', 37.2, 20.4, 1.7, -0.9]]
      : [['ferme-2', 9.4, 25.6, 1.7, 0.5], ['croix-1', 24.6, 25.3, 0.7, 0], ['borne-0', 19.4, 25.6, 0.7, 0], ['souche-0', 25.8, 26.4, 0.7, 0], ['souche-1', 17.6, 26.8, 0.7, 0], ['rocher-1', 33.4, 26, 1.4, 0]];
    for (const [nom, x, z, t, r] of l)
      void exemplaire(nom, t, { habit: { lueur: 2.4 } })
        .then((m) => {
          if (this.libere) return;
          m.position.set(x, this.relief.hauteur(x, z) - 0.02, z);
          m.rotation.y = m.userData['peint'] ? 0 : r;
          this.scene.add(m);
        })
        .catch(() => undefined);
  }

  /** L'ouvrage sort de terre sous les yeux du joueur. */
  async batir(id: BuildingId, g: GameState): Promise<void> {
    const t = Object.values(g.towns).find((x) => x.faction === this.faction && x.built.includes(id));
    if (!t || this.libere) return;
    this.previsualiser(null);
    await this.synchroniser(t);
    const o = [...this.ouvrages.values()].find((x) => x.id === id);
    const p = o ? new V(o.place.x, this.relief.hauteur(o.place.x, o.place.z), o.place.z) : new V(22, this.relief.hauteur(22, 23.4), 23.4);
    if (o) {
      o.naissance = 1.5;
      o.groupe.scale.y = 0.01;
    }
    for (let i = 0; i < 5; i++) {
      this.particules.emettre({ grain: 'poussiere', en: p.clone(), nombre: 26, couleur: 0xb7a27c, rayon: 1, vitesse: 0.9, gravite: 0.1, duree: 1.5, taille: 0.6 });
      await new Promise((r) => setTimeout(r, 230));
    }
    this.particules.emettre({ grain: 'eclat', en: p.clone().add(new V(0, 1.2, 0)), nombre: 40, couleur: 0xffd27a, couleur2: 0xfff2cc, rayon: 0.9, vitesse: 1.2, gravite: -0.7, duree: 1.4, taille: 0.2 });
  }

  /** Avant d'ouvrir la bourse : l'ouvrage apparaît en transparence à sa place. */
  previsualiser(id: BuildingId | null): void {
    if (this.fantome?.id === id) return;
    this.fantome?.groupe.removeFromParent();
    this.fantome = null;
    const p = id ? placeDe(id, this.faction) : null;
    this.projecteur.intensity = p ? 60 : 0;
    if (!id || !p) return;
    const y = this.relief.hauteur(p.x, p.z);
    this.projecteur.position.set(p.x, y + 8, p.z + 3);
    this.projecteur.target.position.set(p.x, y, p.z);
    const groupe = new THREE.Group();
    this.fantome = { groupe, id };
    this.scene.add(groupe);
    void exemplaire(modeleDe(id), p.t).then((m) => {
      if (this.fantome?.groupe !== groupe) return;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.transparent = true;
      mat.opacity = 0.55;
      mat.emissive = new THREE.Color(0x3a2c10);
      m.material = mat;
      m.castShadow = false;
      m.position.set(p.x, y, p.z);
      m.rotation.y = m.userData['peint'] ? 0 : (p.r ?? 0);
      groupe.add(m);
    });
  }

  /* ───────────────── Visée ───────────────── */

  private rayon(x: number, y: number): THREE.Ray {
    const r = this.moteur.canevas.getBoundingClientRect();
    const o = this.camera.position.clone();
    return new THREE.Ray(o, new V(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(o).normalize());
  }

  private cibler(x: number, y: number): BuildingId | null {
    const ray = this.rayon(x, y);
    const t = new V();
    let d = Infinity;
    let id: BuildingId | null = null;
    for (const o of this.ouvrages.values()) {
      const c = o.groupe.position;
      const r = o.place.t * 0.42;
      const i = ray.intersectBox(new THREE.Box3(new V(c.x - r, c.y, c.z - r * 0.7), new V(c.x + r, c.y + o.haut * 0.92, c.z + r * 0.7)), t);
      if (i && i.distanceTo(ray.origin) < d) {
        d = i.distanceTo(ray.origin);
        id = o.id;
      }
    }
    if (!id && this.niveauEnceinte >= 0) {
      const p = ray.intersectPlane(new THREE.Plane(new V(0, 0, 1), -23.3), new V());
      if (p && p.y > 0 && p.y < 1.6 && Math.abs(p.x - CX) < 8) id = DEFENSES[this.niveauEnceinte]!;
    }
    return id;
  }

  private viserAu(id: BuildingId | null): void {
    if (this.survole === id) return;
    this.survole = id;
    this.moteur.canevas.style.cursor = id ? 'pointer' : '';
    this.evenements.survol?.(id);
  }

  /** Où poser l'étiquette d'un bâtiment, à l'écran. */
  ancre(id: BuildingId): { x: number; y: number } | null {
    const o = [...this.ouvrages.values()].find((x) => x.id === id);
    const p = o ? o.groupe.position.clone().add(new V(0, o.haut + 0.15, 0)) : DEFENSES.includes(id) ? new V(22, this.relief.hauteur(22, 23.4) + 2.4, 23.4) : null;
    if (!p) return null;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * this.moteur.canevas.clientWidth, y: ((1 - p.y) / 2) * this.moteur.canevas.clientHeight };
  }

  /* ───────────────── Boucle ───────────────── */

  taille(l: number, h: number): void {
    const a = l / h;
    this.portrait = a < 0.8;
    this.camera.fov = this.portrait ? 44 : 27;
    this.camera.updateProjectionMatrix();
    this.particules.taille(this.moteur.rendu.domElement.height, this.camera.fov);
    const v = Math.tan((this.camera.fov * Math.PI) / 360);
    const recul = THREE.MathUtils.clamp((this.portrait ? 7 : 12.4) / (v * a), 12, 38);
    this.cam.max = recul * 1.08;
    this.cam.placer(CX, this.portrait ? 18 : 17.4, recul);
  }

  animer(dt: number, temps: number): void {
    if (this.flanerie) {
      this.cam.azimutBase(Math.sin(temps * 0.05) * 0.34);
      this.cam.placer(CX + (this.portrait ? 0 : -1.6) + Math.sin(temps * 0.037) * 1.6, 15.6 + Math.sin(temps * 0.029) * 1.2, (this.portrait ? 21 : 17) + Math.sin(temps * 0.043) * 2.2);
    }
    this.cam.animer(dt, temps);
    const e = this.moteur.post.etalonnage;
    e.exposition = this.ambiance.exposition;
    e.foyer = this.cam.recul;
    this.ambiance.portee = 20;
    this.ambiance.suivre(this.cam.cible);
    for (const o of this.ouvrages.values()) {
      if (o.naissance > 0) {
        o.naissance = Math.max(0, o.naissance - dt);
        const k = 1 - o.naissance / 1.5;
        o.groupe.scale.y = Math.max(0.01, k < 0.85 ? (k / 0.85) * 1.05 : 1.05 - ((k - 0.85) / 0.15) * 0.05);
      }
      if (o.place.fumee && Math.random() < dt * 5) this.particules.emettre({ grain: 'fumee', en: o.groupe.position.clone().add(new V(o.place.t * 0.18, o.haut * 0.92, 0)), nombre: 1, couleur: 0xb9b2a8, rayon: 0.05, vitesse: 0.08, vers: new V(0.12, 0.42, 0), duree: 3.4, taille: 0.5 });
    }
    if (Math.random() < dt * (this.faction === 'ermitage' ? 5 : 1.4)) this.particules.emettre({ grain: this.faction === 'ermitage' ? 'magie' : 'feuille', en: new V(CX + (Math.random() - 0.5) * 20, 1 + Math.random() * 3, 12 + Math.random() * 12), nombre: 1, couleur: this.faction === 'ermitage' ? 0xd8ff9a : 0xb87a3a, rayon: 0.3, vitesse: 0.12, vers: new V(0.2, this.faction === 'ermitage' ? 0.1 : -0.2, 0), duree: 4, taille: this.faction === 'ermitage' ? 0.09 : 0.14 });
    if (this.fantome) this.fantome.groupe.position.y = Math.sin(temps * 2.4) * 0.03;
    for (const f of this.soldats) f.animer(dt);
    this.terrain.ajuster(this.cam.cible, this.cam.recul);
    this.foret.ajuster(this.cam.cible, this.cam.recul);
    this.particules.envoyer();
  }

  liberer(): void {
    this.libere = true;
    this.debranche();
    for (const f of this.soldats) f.liberer();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.parent === this.enceinte) m.geometry.dispose();
    });
    this.terrain.liberer();
    this.foret.liberer();
    this.particules.liberer();
    this.ambiance.liberer();
    this.brume.dispose();
    this.moteur.canevas.style.cursor = '';
  }
}

/** La cité de l'accueil : tout y est bâti, personne n'y est chez soi. */
export function vitrine(faction: FactionId): TownState {
  const commun = ['hotel_ville_1', 'hotel_ville_2', 'hotel_ville_3', 'taverne', 'marche', 'halle_sel', 'caravanserail', 'capitaine', 'forge', 'ecuries', 'guilde_1', 'guilde_2', 'guilde_3', 'palissade', 'rempart', 'tours', 'citadelle', 'chateau'];
  const propres = faction === 'granit' ? ['granit_atelier_fildor', 'granit_porte_farges', 'granit_capitole'] : ['ermitage_source', 'ermitage_scriptorium', 'ermitage_clairiere', 'ermitage_mur_racines', 'ermitage_capitole'];
  return { uid: 'vitrine', name: '', faction, owner: 'P1', at: { col: 0, row: 0 }, built: [...commun, ...propres, ...[1, 2, 3, 4, 5, 6, 7].map((i) => `${faction}_demeure_${i}`)], builtThisTurn: false, available: {}, garrison: [], visitingHero: null, garrisonHero: null, spells: [], charter: null, isCapital: true, unrest: 0 };
}
