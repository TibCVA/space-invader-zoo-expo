/** La carte d'aventure : le pays, ses lieux, ses héros, et ce qui s'y passe. */
import * as THREE from 'three';
import { estGrandeQuete } from '@auvergne/engine';
import type { GameState, HeroInstance, HeroUid, MapCoord, MapObject, ObjectUid, PlayerId, WorldMap } from '@auvergne/engine';
import { CameraStrategie, brancherGestes } from './camera.js';
import { chargerFeuillage, uPercee, Vegetation } from './foret.js';
import { lieu, type Lieu } from './lieux.js';
import { construireRelief, type Relief } from './relief.js';
import { allure, dureeMarche } from '../logique/rythme.js';
import { peindreLavis, peindreParchemin } from './parchemin.js';
import { chargerSols, construireEau, construireParchemin, Terrain } from './terrain.js';
import { Ambiance } from '../rendu/ambiance.js';
import { morphologie } from '../rendu/bestiaire.js';
import { communs, faireFace, habiller, vue } from '../rendu/communs.js';
import { Figurine } from '../rendu/figurine.js';
import { charger, exemplaire } from '../rendu/modeles.js';
import type { Moteur, Tableau } from '../rendu/moteur.js';
import { Particules } from '../rendu/particules.js';
import type { PostTraitement } from '../rendu/post.js';

export interface Cible {
  case: MapCoord;
  objet: MapObject | null;
  heros: HeroInstance | null;
}

export interface EvenementsCarte {
  clic?(c: Cible, bouton: number): void;
  survol?(c: Cible | null, x: number, y: number): void;
  pas?(h: HeroUid, terrain: number): void;
}

interface Pose {
  objet: MapObject;
  lieu: Lieu;
  groupe: THREE.Group;
  figurine: Figurine | null;
  taille: number;
  clef: string;
}

interface Jeton {
  groupe: THREE.Group;
  fig: Figurine | null;
  banniere: THREE.Mesh;
  clef: string;
  pos: THREE.Vector3;
  cap: number;
  enMarche: boolean;
}

const HAUT = new THREE.Vector3(0, 1, 0);
/** Ce qu'on ramasse en passant : une case libre suffit. */
const MENUS: ReadonlySet<MapObject['kind']> = new Set(['ressource', 'garde', 'coffre', 'artefact', 'caravane']);

/** Drap d'étendard : ondule sous le vent, teinté à la couleur de la maison. */
function matiereDrap(): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), {
    neige: false,
    sommet: 'transformed.z+=sin(uT*5.*uVent+position.x*9.+float(gl_InstanceID)*1.7)*.09*position.x*2.2; transformed.y+=sin(uT*3.+position.x*5.)*.03*position.x*2.;',
    fragNormale: 'normal*=faceDirection;',
  });
}

function geoDrap(l: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(l, h, 8, 3);
  g.translate(l / 2, 0, 0);
  /* pointe d'hirondelle */
  const p = g.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > l * 0.8 && Math.abs(p.getY(i)) < h * 0.2) p.setX(i, p.getX(i) - l * 0.18);
  return g;
}

export class SceneAventure implements Tableau {
  readonly scene = new THREE.Scene();
  readonly cam: CameraStrategie;
  readonly camera: THREE.PerspectiveCamera;
  readonly ambiance: Ambiance;
  readonly particules: Particules;
  evenements: EvenementsCarte = {};
  actif = true;
  /** on presse le pas (un clic pendant la marche) */
  private presse = 1;

  private tournee = 0;
  private battement = 0;
  private readonly poses = new Map<ObjectUid, Pose>();
  private readonly jetons = new Map<HeroUid, Jeton>();
  private readonly parCase = new Map<number, ObjectUid>();
  private drapeaux!: { mats: THREE.InstancedMesh; draps: THREE.InstancedMesh };
  private readonly brumeCible: Uint8Array;
  private readonly brumeVal: Float32Array;
  private readonly brumeTex: THREE.DataTexture;
  private brumeReste = 0;
  private readonly fleche: THREE.Mesh;
  private readonly marques: THREE.InstancedMesh;
  private readonly destination: THREE.Group;
  private selection: HeroUid | null = null;
  private heureVoulue = 0.2;
  private etat: GameState | null = null;
  private vu: PlayerId | null = null;
  private debranche: () => void;
  private survole: Pose | null = null;
  private prochaineFumee = 0;
  /** la carte ancienne en petit, pour la mini-carte (4 points par case) */
  readonly miniParchemin: HTMLCanvasElement;
  private porteeTex: THREE.DataTexture;
  private readonly pluie: THREE.LineSegments;

  private constructor(
    readonly moteur: Moteur,
    readonly monde: WorldMap,
    readonly relief: Relief,
    readonly terrain: Terrain,
    private readonly foret: Vegetation,
  ) {
    const sol = (x: number, z: number): number => relief.hauteur(x, z);
    this.cam = new CameraStrategie(32, { x0: 1, x1: monde.cols - 1, z0: 1, z1: monde.rows - 1 }, sol);
    this.camera = this.cam.camera;
    this.ambiance = new Ambiance(moteur.rendu, this.scene, moteur.qualite.ombres);
    this.scene.add(terrain.groupe, foret.groupe, construireEau(relief), construireParchemin(relief, peindreParchemin(monde, relief, moteur.qualite.texturesFines ? 20 : 15), peindreLavis(monde, relief), moteur.qualite.anisotropie));
    this.miniParchemin = peindreParchemin(monde, relief, 4, false);
    this.particules = new Particules(2600, moteur.qualite.particules);
    this.scene.add(this.particules.points);

    const n = monde.cols * monde.rows;
    this.brumeCible = new Uint8Array(n * 2);
    this.brumeVal = new Float32Array(n * 2);
    this.brumeTex = new THREE.DataTexture(new Uint8Array(n * 2), monde.cols, monde.rows, THREE.RGFormat);
    this.brumeTex.minFilter = this.brumeTex.magFilter = THREE.LinearFilter;
    this.brumeTex.unpackAlignment = 1;
    this.brumeTex.needsUpdate = true;
    this.porteeTex = new THREE.DataTexture(new Uint8Array(n), monde.cols, monde.rows, THREE.RedFormat);
    this.porteeTex.minFilter = this.porteeTex.magFilter = THREE.LinearFilter;
    this.porteeTex.unpackAlignment = 1;
    this.porteeTex.needsUpdate = true;
    terrain.uPortee.value = this.porteeTex;

    /* repères de sélection */
    const lum = (c: number, k: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: true, depthWrite: false, toneMapped: false });
    const gf = new THREE.ConeGeometry(0.13, 0.24, 4);
    gf.rotateX(Math.PI);
    this.fleche = new THREE.Mesh(gf, lum(0xffc862, 1.05));
    this.fleche.visible = false;
    this.scene.add(this.fleche);

    /* chevrons du chemin */
    const s = new THREE.Shape();
    s.moveTo(-0.17, -0.13);
    s.lineTo(0, 0.13);
    s.lineTo(0.17, -0.13);
    s.lineTo(0, -0.03);
    const gc = new THREE.ShapeGeometry(s);
    gc.rotateX(-Math.PI / 2);
    gc.rotateY(Math.PI);
    this.marques = new THREE.InstancedMesh(gc, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, opacity: 0.95, side: THREE.DoubleSide, toneMapped: false }), 260);
    this.marques.count = 0;
    this.marques.frustumCulled = false;
    this.marques.renderOrder = 7;
    this.scene.add(this.marques);
    this.destination = new THREE.Group();
    const croix = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 6, 32).rotateX(-Math.PI / 2), lum(0xffc862, 2.2));
    croix.material.depthTest = false;
    croix.renderOrder = 7;
    this.destination.add(croix);
    this.destination.visible = false;
    this.scene.add(this.destination);

    /* pluie et neige : un volume qui suit la caméra */
    const gp = new THREE.BufferGeometry();
    const nb = Math.round(1300 * moteur.qualite.particules);
    const pp = new Float32Array(nb * 6);
    const bout = new Float32Array(nb * 2);
    for (let i = 0; i < nb; i++) {
      const [x, y, z] = [Math.random(), Math.random(), Math.random()];
      pp.set([x, y, z, x, y, z], i * 6);
      bout[i * 2 + 1] = 1;
    }
    gp.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    gp.setAttribute('bout', new THREE.BufferAttribute(bout, 1));
    this.pluie = new THREE.LineSegments(
      gp,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uT: communs.uT, uC: { value: new THREE.Vector3() }, uGivre: communs.uGivre, uR: { value: 20 } },
        vertexShader: 'attribute float bout; uniform float uT,uGivre,uR; uniform vec3 uC; varying float vA; void main(){ float v=mix(1.5,.12,uGivre); vec3 p=position; p.y=fract(p.y-uT*v); p.x=fract(p.x+uT*.05*mix(1.,.6,uGivre)-uC.x/uR); p.z=fract(p.z-uC.z/uR); vec3 w=vec3((p.x-.5)*uR,p.y*uR*.7-2.,(p.z-.5)*uR)+uC; w+=bout*mix(vec3(.05,.55,0.),vec3(.03,.03,.03),uGivre); w.x+=sin(uT+position.x*40.)*.25*uGivre; vA=mix(.28,.8,uGivre); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
        fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(.75,.83,.92,vA); }',
      }),
    );
    this.pluie.frustumCulled = false;
    this.pluie.visible = false;
    this.pluie.renderOrder = 9;
    this.scene.add(this.pluie);

    this.debranche = brancherGestes(
      moteur.canevas,
      this.cam,
      (x, y) => this.viser(x, y),
      {
        clic: (x, y, b) => {
          const c = this.cibler(x, y);
          if (c) this.evenements.clic?.(c, b);
        },
        survol: (x, y) => {
          const c = this.cibler(x, y);
          this.surligner(c);
          this.evenements.survol?.(c, x, y);
        },
        quitter: () => {
          this.surligner(null);
          this.evenements.survol?.(null, 0, 0);
        },
      },
      () => this.actif && moteur.tableau === this,
      true,
    );
  }

  static async creer(moteur: Moteur, monde: WorldMap, avance: (k: number) => void = () => undefined): Promise<SceneAventure> {
    const socles = monde.objects.flatMap((o) => {
      const c = SceneAventure.centre(o);
      if (o.kind === 'ville') return [{ col: c.x, row: c.z, r: 1.9 }];
      if (o.kind === 'village' || o.kind === 'maison_tresor') return [{ col: c.x, row: c.z, r: 1.35 }];
      return o.kind === 'ressource' || o.kind === 'garde' ? [] : [{ col: c.x, row: c.z, r: 0.6 }];
    });
    const libres = new Set<number>();
    for (const o of monde.objects) {
      if (o.kind === 'obstacle') continue;
      /* Un lieu se voit de loin ou n'existe pas : les plus grands ont leur clairière, tous ont une
         rangée libre du côté de la caméra, là où un sapin les cacherait. */
      const r = o.kind === 'ville' || estGrandeQuete(o) ? 2 : MENUS.has(o.kind) ? 0 : 1;
      const devant = r + (o.kind === 'garde' || o.kind === 'ressource' ? 0 : 1);
      for (const f of [...o.footprint, o.entrance])
        for (let a = -r; a <= devant; a++)
          for (let b = -r; b <= r; b++) {
            const [c, l] = [f.col + b, f.row + a];
            if (c >= 0 && l >= 0 && c < monde.cols && l < monde.rows) libres.add(l * monde.cols + c);
          }
    }
    const relief = construireRelief(monde, socles, libres);
    avance(0.35);
    const [sols, feuilles] = await Promise.all([
      chargerSols(moteur.qualite),
      chargerFeuillage(moteur.qualite),
      /* la carte ancienne s'écrit avec les polices du jeu : sans elles, elle serait en Times */
      ...['700 40px Cinzel', '900 40px Cinzel', "italic 600 40px 'EB Garamond'"].map((p) => document.fonts.load(p).catch(() => [])),
    ]);
    avance(0.6);
    const foret = new Vegetation(monde, relief, moteur.qualite, feuilles, libres);
    avance(0.75);
    const s = new SceneAventure(moteur, monde, relief, new Terrain(relief, sols), foret);
    await s.poserDrapeaux();
    avance(0.8);
    return s;
  }

  activer(post: PostTraitement): void {
    communs.uCarteBrume.value = this.brumeTex;
    communs.uCarteTaille.value.set(this.monde.cols, this.monde.rows);
    communs.uAirPortee.value = 95;
    Object.assign(post.etalonnage, { saturation: 1.1, contraste: 1.05, halo: 0.5, vignette: 0.32, maquette: 0.65, peinture: 0, occlusion: true });
    this.ambiance.appliquer();
  }

  /* ───────────────── Géométrie ───────────────── */

  static centre(o: MapObject): THREE.Vector3 {
    let x = 0;
    let z = 0;
    const f = o.kind === 'garde' ? [o.at] : o.footprint.length ? o.footprint : [o.at];
    for (const c of f) {
      x += c.col + 0.5;
      z += c.row + 0.5;
    }
    return new THREE.Vector3(x / f.length, 0, z / f.length);
  }

  point(c: MapCoord): THREE.Vector3 {
    return new THREE.Vector3(c.col + 0.5, this.hauteurMarche(c.col + 0.5, c.row + 0.5), c.row + 0.5);
  }

  private hauteurMarche(x: number, z: number): number {
    let h = this.relief.hauteur(x, z);
    for (const p of this.relief.ponts) {
      const d = Math.hypot(p.col + 0.5 - x, p.row + 0.5 - z);
      if (d < 0.95) h = Math.max(h, this.niveauPont(p) * THREE.MathUtils.smoothstep(0.95 - d, 0, 0.4) + h * (1 - THREE.MathUtils.smoothstep(0.95 - d, 0, 0.4)));
    }
    return h;
  }

  private niveauPont(p: { col: number; row: number }): number {
    const i = Math.round((p.row + 0.5) * 4) * this.relief.hc + Math.round((p.col + 0.5) * 4);
    return this.relief.eauNiveau[i]! + 0.36;
  }

  private rayon(x: number, y: number): THREE.Ray {
    const r = this.moteur.canevas.getBoundingClientRect();
    const o = this.camera.position.clone();
    const d = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(o).normalize();
    return new THREE.Ray(o, d);
  }

  /** Point du relief sous le curseur : marche le long du rayon, puis dichotomie. */
  viser(x: number, y: number): THREE.Vector3 | null {
    const { origin: o, direction: d } = this.rayon(x, y);
    let a = 0;
    for (let t = 1; t < 220; t += Math.max(0.25, t * 0.012)) {
      const px = o.x + d.x * t;
      const py = o.y + d.y * t;
      const pz = o.z + d.z * t;
      if (px >= 0 && pz >= 0 && px < this.monde.cols && pz < this.monde.rows && py < this.relief.hauteur(px, pz)) {
        let b = t;
        for (let k = 0; k < 12; k++) {
          const m = (a + b) / 2;
          if (o.y + d.y * m < this.relief.hauteur(o.x + d.x * m, o.z + d.z * m)) b = m;
          else a = m;
        }
        return new THREE.Vector3(o.x + d.x * b, o.y + d.y * b, o.z + d.z * b);
      }
      a = t;
      if (d.y > 0 && py > 30) break;
    }
    return null;
  }

  cibler(x: number, y: number): Cible | null {
    const e = this.etat;
    if (!e) return null;
    const ray = this.rayon(x, y);
    const p = this.viser(x, y);
    /* les volumes dressés d'abord : on clique un clocher, pas la case derrière */
    let mieux = p ? p.distanceTo(ray.origin) + 0.35 : Infinity;
    let objet: MapObject | null = null;
    let heros: HeroInstance | null = null;
    const boite = new THREE.Box3();
    const t = new THREE.Vector3();
    const essai = (c: THREE.Vector3, r: number, h: number): number => {
      boite.min.set(c.x - r, c.y - 0.1, c.z - r);
      boite.max.set(c.x + r, c.y + h, c.z + r);
      return ray.intersectBox(boite, t) ? t.distanceTo(ray.origin) : Infinity;
    };
    for (const [uid, j] of this.jetons) {
      if (!j.groupe.visible) continue;
      const d = essai(j.groupe.position, 0.4, 1.2);
      if (d < mieux) {
        mieux = d;
        heros = e.heroes[uid] ?? null;
      }
    }
    for (const q of this.poses.values()) {
      if (!q.groupe.visible) continue;
      const c = q.groupe.position;
      if (Math.abs(c.x - this.cam.cible.x) > 60 || Math.abs(c.z - this.cam.cible.z) > 60) continue;
      const d = essai(c, q.taille * 0.42, q.lieu.haut * 0.85);
      if (d < mieux) {
        mieux = d;
        objet = q.objet;
        heros = null;
      }
    }
    if (heros) return { case: heros.at, objet: null, heros };
    if (objet) return { case: objet.entrance, objet, heros: null };
    if (!p) return null;
    const c = { col: Math.floor(p.x), row: Math.floor(p.z) };
    if (c.col < 0 || c.row < 0 || c.col >= this.monde.cols || c.row >= this.monde.rows) return null;
    const uid = this.parCase.get(c.row * this.monde.cols + c.col);
    const h = Object.values(e.heroes).find((q) => q.at.col === c.col && q.at.row === c.row && this.jetons.get(q.uid)?.groupe.visible) ?? null;
    return { case: c, objet: uid && this.poses.get(uid)?.groupe.visible ? (e.objects[uid] ?? null) : null, heros: h };
  }

  /** Position écran d'un point du monde, ou null s'il est derrière la caméra. */
  ecran(p: THREE.Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    const r = this.moteur.canevas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top };
  }

  /** Une fiche s'ouvre par-dessus la case qu'on vient de toucher : la carte s'écarte pour la laisser voir. */
  degager(at: MapCoord, sous: DOMRect): void {
    const p = this.ecran(this.point(at));
    if (!p || p.x < sous.left - 24 || p.x > sous.right + 24 || p.y < sous.top - 24 || p.y > sous.bottom + 24) return;
    const c = this.ecran(this.point(at).add(new THREE.Vector3(1, 0, 0)));
    const r = this.ecran(this.point(at).add(new THREE.Vector3(0, 0, 1)));
    if (!c || !r) return;
    const large = sous.width > innerWidth * 0.55;
    const [ex, ey] = large ? [0, p.y - (sous.top - 70)] : [p.x - (sous.right + 90), 0];
    const [a, b, d, e] = [c.x - p.x, r.x - p.x, c.y - p.y, r.y - p.y];
    const det = a * e - b * d;
    if (Math.abs(det) < 1) return;
    void this.cam.voler(this.cam.cible.x + (ex * e - ey * b) / det, this.cam.cible.z + (ey * a - ex * d) / det, undefined, 0.4);
  }

  /* ───────────────── Synchronisation avec la partie ───────────────── */

  explore(i: number): boolean {
    return this.brumeCible[i * 2]! > 0;
  }

  synchroniser(g: GameState, vu: PlayerId, immediat = false): void {
    const change = this.vu !== vu;
    this.etat = g;
    this.vu = vu;
    const fog = g.players[vu]?.fog;
    if (fog) this.reveler(fog, immediat || change);
    this.parCase.clear();
    const presents = new Set<ObjectUid>();
    for (const o of Object.values(g.objects)) {
      if (o.kind === 'obstacle') continue;
      if (o.spent && (o.kind === 'ressource' || o.kind === 'artefact' || o.kind === 'coffre' || o.kind === 'garde' || o.kind === 'caravane' || o.kind === 'garde_frontiere')) continue;
      presents.add(o.uid);
      for (const c of o.kind === 'garde' ? [o.at] : [...o.footprint, o.entrance]) this.parCase.set(c.row * this.monde.cols + c.col, o.uid);
      this.poserObjet(g, o);
    }
    for (const [uid, p] of this.poses) if (!presents.has(uid)) this.retirer(uid, p, !immediat);
    this.synchroniserHeros(g, vu);
    this.majDrapeaux(g);
    this.ambiance.meteo = g.weather.current;
    this.pluie.visible = g.weather.current === 'pluie' || g.weather.current === 'givre';
    this.ambiance.appliquer();
  }

  /** Met à jour le pays connu ; le parchemin se consume doucement là où l'on arrive. */
  private reveler(fog: Uint8Array, immediat: boolean): void {
    let neuf = false;
    for (let i = 0; i < fog.length; i++) {
      const [connu, vu] = [fog[i]! > 0 ? 255 : 0, fog[i]! > 1 ? 255 : 0];
      if (this.brumeCible[i * 2] !== connu || this.brumeCible[i * 2 + 1] !== vu) neuf = true;
      this.brumeCible[i * 2] = connu;
      this.brumeCible[i * 2 + 1] = vu;
    }
    if (immediat) {
      this.brumeVal.set(this.brumeCible);
      (this.brumeTex.image.data as Uint8Array).set(this.brumeCible);
      this.brumeTex.needsUpdate = true;
      this.brumeReste = 0;
    } else if (neuf) this.brumeReste = 1.6;
  }

  private animerBrume(dt: number): void {
    communs.uBraise.value += ((this.brumeReste > 0.5 ? 1 : 0) - communs.uBraise.value) * Math.min(1, dt * 4);
    if (this.brumeReste <= 0) return;
    this.brumeReste -= dt;
    const d = this.brumeTex.image.data as Uint8Array;
    const k = this.brumeReste <= 0 ? 1 : 1 - Math.exp(-dt * 3.4);
    for (let i = 0; i < d.length; i++) {
      const c = this.brumeCible[i]!;
      const v = this.brumeVal[i]!;
      if (v !== c) {
        const w = v + (c - v) * k;
        this.brumeVal[i] = w;
        d[i] = w;
      }
    }
    this.brumeTex.needsUpdate = true;
  }

  private poserObjet(g: GameState, o: MapObject): void {
    const ville = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
    const garde = !ville ? [...(o.guard ?? [])].sort((a, b) => Number(b.creature.match(/t(\d)/)?.[1] ?? 0) - Number(a.creature.match(/t(\d)/)?.[1] ?? 0))[0]?.creature : null;
    const clef = `${o.kind}|${ville?.faction ?? ''}|${garde ?? ''}`;
    const deja = this.poses.get(o.uid);
    if (deja && deja.clef === clef) {
      deja.objet = o;
      return;
    }
    if (deja) this.retirer(o.uid, deja, false);
    const l = lieu(o, ville?.faction ?? 'granit');
    const groupe = new THREE.Group();
    const c = SceneAventure.centre(o);
    groupe.position.set(c.x, this.relief.hauteur(c.x, c.z), c.z);
    groupe.visible = false;
    this.scene.add(groupe);
    const taille = l.pieces.reduce((m, p) => Math.max(m, (p.h ? p.t * 0.7 : p.t) + Math.abs(p.x ?? 0)), 0.9);
    const pose: Pose = { objet: o, lieu: l, groupe, figurine: null, taille, clef };
    this.poses.set(o.uid, pose);
    const tour = (((Number(o.uid.replace(/\D/g, '')) || 0) * 37) % 100) / 100 - 0.5;
    for (const p of l.pieces)
      void exemplaire(p.m, p.t, { parHauteur: p.h, habit: { lueur: 2.2 } })
        .then((m) => {
          if (this.poses.get(o.uid) !== pose) return;
          m.position.set(p.x ?? 0, 0, p.z ?? 0);
          const seulement = l.pieces.length === 1;
          m.rotation.y = m.userData['peint'] ? 0 : (p.r ?? 0) + (seulement ? tour * 0.7 : 0);
          m.position.y = this.relief.hauteur(c.x + m.position.x, c.z + m.position.z) - groupe.position.y - 0.01;
          groupe.add(m);
        })
        .catch(() => undefined);
    if (garde) {
      const mo = morphologie(garde);
      const seul = o.kind === 'garde';
      void Figurine.creer(garde, { ...mo, hauteur: (0.62 + mo.hauteur * 0.3) * (seul ? 1 : 0.8) })
        .then((f) => {
          if (this.poses.get(o.uid) !== pose) {
            f.liberer();
            return;
          }
          f.orienter(tour * 1.2);
          pose.figurine = f;
          if (!seul) {
            /* il se tient devant ce qu'il garde, un peu de côté : on voit les deux */
            const [x, z] = [taille * 0.5 + 0.28, taille * 0.3 + 0.32];
            f.groupe.position.set(x, this.relief.hauteur(c.x + x, c.z + z) - groupe.position.y, z);
          }
          groupe.add(f.groupe);
        })
        .catch(() => undefined);
    }
  }

  private readonly mourants = new Set<Pose>();

  private retirer(uid: ObjectUid, p: Pose, effet: boolean): void {
    this.poses.delete(uid);
    if (this.survole === p) this.survole = null;
    if (effet && p.groupe.visible) {
      const en = p.groupe.position.clone().add(new THREE.Vector3(0, 0.4, 0));
      if (p.figurine) {
        /* il n'est plus un lieu, mais il faut encore l'animer jusqu'au bout de sa chute */
        this.mourants.add(p);
        void p.figurine.jouer('mort').then(() => {
          this.mourants.delete(p);
          p.figurine?.liberer();
          p.groupe.removeFromParent();
        });
        return;
      }
      this.particules.emettre({ grain: 'eclat', en, nombre: 18, couleur: 0xffd36b, couleur2: 0xfff2c0, rayon: 0.35, vitesse: 0.9, gravite: -0.6, duree: 1, taille: 0.22 });
      const d = performance.now();
      const monte = (): void => {
        const t = (performance.now() - d) / 420;
        p.groupe.scale.setScalar(Math.max(0.001, 1 - t * t));
        p.groupe.position.y += 0.02;
        if (t < 1) requestAnimationFrame(monte);
        else p.groupe.removeFromParent();
      };
      monte();
    } else {
      p.figurine?.liberer();
      p.groupe.removeFromParent();
    }
  }

  /* ───────────────── Drapeaux ───────────────── */

  private async poserDrapeaux(): Promise<void> {
    const mats = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.02, 1, 5).translate(0, 0.5, 0), habiller(new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.8 })), 220);
    const draps = new THREE.InstancedMesh(geoDrap(0.42, 0.26), matiereDrap(), 220);
    for (const m of [mats, draps]) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
    }
    draps.setColorAt(0, new THREE.Color(1, 1, 1));
    this.drapeaux = { mats, draps };
    /* les ponts, posés une fois pour toutes */
    await charger('pont-0', {})
      .then((m) => {
        if (m.peint) return;
        const t = m.boite.getSize(new THREE.Vector3());
        const im = new THREE.InstancedMesh(m.geometrie, m.matiere, this.relief.ponts.length);
        const long = Math.max(t.x, t.z);
        this.relief.ponts.forEach((p, i) => {
          const k = 1.75 / long;
          im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.col + 0.5, this.niveauPont(p) - t.y * k * 0.62, p.row + 0.5), new THREE.Quaternion().setFromAxisAngle(HAUT, p.angle + (t.z > t.x ? Math.PI / 2 : 0)), new THREE.Vector3(k, k, k)));
        });
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        this.scene.add(im);
      })
      .catch(() => undefined);
  }

  private majDrapeaux(g: GameState): void {
    const { mats, draps } = this.drapeaux;
    let i = 0;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(HAUT, 0.35);
    for (const p of this.poses.values()) {
      const f = p.lieu.drapeau;
      if (!f || i >= 220) continue;
      const o = p.objet;
      const ville = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
      const proprio = ville ? ville.owner : (o.owner ?? (o.kind === 'sceau' ? (Object.entries(g.seals).find(([k]) => k === o.data['seal'])?.[1].owner ?? null) : null));
      if (!proprio && !ville) continue;
      const c = p.groupe.position;
      const cell = Math.floor(c.z) * this.monde.cols + Math.floor(c.x);
      if (!this.explore(cell)) continue;
      const h = o.kind === 'ville' ? 1.7 : o.kind === 'village' ? 1.45 : 1.05;
      const x = c.x + f[0];
      const z = c.z + f[2];
      const y = this.relief.hauteur(x, z);
      mats.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, h, 1)));
      const s = o.kind === 'ville' ? 1.5 : 1.1;
      draps.setMatrixAt(i, m.compose(new THREE.Vector3(x, y + h - 0.14 * s, z), q, new THREE.Vector3(s, s, s)));
      draps.setColorAt(i, new THREE.Color(proprio ? (g.players[proprio]?.color ?? '#888') : '#8c8a82'));
      i++;
    }
    mats.count = draps.count = i;
    mats.instanceMatrix.needsUpdate = draps.instanceMatrix.needsUpdate = true;
    if (draps.instanceColor) draps.instanceColor.needsUpdate = true;
  }

  /* ───────────────── Héros ───────────────── */

  private synchroniserHeros(g: GameState, vu: PlayerId): void {
    for (const [uid, j] of this.jetons)
      if (!g.heroes[uid]) {
        j.fig?.liberer();
        j.groupe.removeFromParent();
        this.jetons.delete(uid);
      }
    for (const h of Object.values(g.heroes)) {
      let j = this.jetons.get(h.uid);
      if (!j) {
        const groupe = new THREE.Group();
        const drap = new THREE.Group();
        const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 1.3, 5).translate(0, 0.65, 0), habiller(new THREE.MeshStandardMaterial({ color: 0x4d3a28 })));
        const toile = new THREE.Mesh(geoDrap(0.5, 0.32), matiereDrap());
        toile.material.color.set(g.players[h.owner]?.color ?? '#888');
        toile.position.y = 1.14;
        toile.castShadow = true;
        drap.add(mat, toile);
        drap.position.set(-0.2, 0.25, -0.22);
        groupe.add(drap);
        this.scene.add(groupe);
        j = { groupe, fig: null, banniere: toile, clef: '', pos: this.point(h.at), cap: 0.5, enMarche: false };
        groupe.position.copy(j.pos);
        this.jetons.set(h.uid, j);
        const jet = j;
        const faction = g.players[h.owner]?.faction ?? 'granit';
        void Figurine.creer(faction === 'granit' ? 'granit_t6_up' : 'granit_t6', { allure: 'cavalier', hauteur: 1.5 }).then((f) => {
          if (this.jetons.get(h.uid) !== jet) {
            f.liberer();
            return;
          }
          jet.fig = f;
          f.livree(g.players[h.owner]?.color ?? '#999');
          jet.groupe.add(f.groupe);
        }).catch(() => undefined);
      }
      if (!j.enMarche) {
        j.pos.copy(this.point(h.at));
        j.groupe.position.copy(j.pos);
      }
      const i = h.at.row * this.monde.cols + h.at.col;
      const visible = h.downUntilTurn <= g.turn && (h.owner === vu || this.brumeCible[i * 2 + 1]! > 0);
      j.groupe.visible = visible && h.inTown === null ? true : visible && !this.garnison(g, h);
    }
  }

  private garnison(g: GameState, h: HeroInstance): boolean {
    return Object.values(g.towns).some((t) => t.garrisonHero === h.uid);
  }

  choisir(uid: HeroUid | null, centrer = false): void {
    this.selection = uid;
    const j = uid ? this.jetons.get(uid) : null;
    this.fleche.visible = Boolean(j?.groupe.visible);
    if (j && centrer) void this.cam.voler(j.groupe.position.x, j.groupe.position.z);
  }

  /** Fait marcher un héros case après case, à une allure que l'œil suit. */
  async marcher(uid: HeroUid, chemin: readonly MapCoord[], o: { suivre: boolean; rapide?: number } = { suivre: true }): Promise<void> {
    const j = this.jetons.get(uid);
    if (!j || !chemin.length) return;
    const pts = [j.groupe.position.clone(), ...chemin.map((c) => this.point(c))];
    j.enMarche = true;
    if (j.fig) {
      j.fig.marche = true;
    }
    if (o.suivre) this.cam.suivi = () => j.groupe.position;
    const courbe = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const n = pts.length - 1;
    const duree = dureeMarche(n) * (o.rapide ?? 1);
    /* la foulée suit la vitesse au sol : un cheval ne patine pas */
    j.fig?.allonger(Math.min(21, 4.1 * (n / duree)));
    this.presse = 1;
    await new Promise<void>((fin) => {
      let t = 0;
      let dernierPas = -1;
      this.marches.set(uid, (dt) => {
        t = Math.min(1, t + (dt * this.presse) / duree);
        const lisse = allure(t, n);
        const p = courbe.getPoint(lisse);
        const tan = courbe.getTangent(lisse);
        p.y = this.hauteurMarche(p.x, p.z);
        j.groupe.position.copy(p);
        const cap = Math.atan2(tan.x, tan.z);
        let d = cap - j.cap;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        j.cap += d * Math.min(1, dt * 10);
        const pas = Math.floor(lisse * n);
        if (pas !== dernierPas) {
          dernierPas = pas;
          const c = chemin[Math.min(n - 1, pas)]!;
          this.evenements.pas?.(uid, this.monde.terrain[c.row * this.monde.cols + c.col]!);
        }
        if (Math.random() < dt * 14) this.particules.emettre({ grain: 'poussiere', en: p.clone().add(new THREE.Vector3(0, 0.05, 0)), nombre: 2, couleur: 0x9c8a68, rayon: 0.15, vitesse: 0.25, gravite: 0.1, duree: 0.8, taille: 0.22 });
        if (t >= 1) {
          this.marches.delete(uid);
          fin();
        }
      });
    });
    j.enMarche = false;
    if (j.fig) j.fig.marche = false;
    if (o.suivre) this.cam.suivi = null;
  }
  private readonly marches = new Map<HeroUid, (dt: number) => void>();

  /** On quitte la carte : chacun est rendu à destination, et personne n'attend plus une marche. */
  acheverLesMarches(): void {
    for (const m of [...this.marches.values()]) m(1e6);
  }

  /** Un clic pendant la marche : on arrive trois fois plus vite, sans rien sauter. */
  presserLePas(): void {
    if (this.marches.size) this.presse = 3;
  }

  /* ───────────────── Chemins et portée ───────────────── */

  montrerChemin(chemin: readonly MapCoord[] | null, atteignables = 0, combat = false): void {
    const m = this.marques;
    if (!chemin?.length) {
      m.count = 0;
      this.destination.visible = false;
      return;
    }
    const q = new THREE.Quaternion();
    const mat = new THREE.Matrix4();
    const auj = new THREE.Color(0xffd060).multiplyScalar(1.25);
    const tard = new THREE.Color(0xe0572e).multiplyScalar(0.95);
    const n = Math.min(chemin.length, 259);
    for (let i = 0; i < n; i++) {
      const p = this.point(chemin[i]!);
      const s = this.point(chemin[Math.min(chemin.length - 1, i + 1)]!);
      const v = i + 1 < chemin.length ? s : p.clone().multiplyScalar(2).sub(this.point(chemin[Math.max(0, i - 1)]!));
      q.setFromAxisAngle(HAUT, Math.atan2(v.x - p.x, v.z - p.z));
      p.y += 0.13;
      const k = i === n - 1 ? 0.001 : 1;
      m.setMatrixAt(i, mat.compose(p, q, new THREE.Vector3(k, k, k)));
      m.setColorAt(i, i < atteignables ? auj : tard);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    const f = this.point(chemin[chemin.length - 1]!);
    this.destination.position.copy(f).add(new THREE.Vector3(0, 0.12, 0));
    this.destination.visible = true;
    const c = (this.destination.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    c.color.set(combat ? 0xff4326 : chemin.length <= atteignables ? 0xffd060 : 0xe0572e).multiplyScalar(2.1);
  }

  /** Cases accessibles aujourd'hui, en liseré doré ; null pour effacer. */
  montrerPortee(cases: Iterable<number> | null): void {
    const d = this.porteeTex.image.data as Uint8Array;
    if (cases) {
      d.fill(0);
      for (const i of cases) d[i] = 255;
      /* un seul liseré, dehors : les rochers et les mares pris dedans n'ont pas à être cerclés un par un */
      const { cols, rows } = this.monde;
      const dehors = new Uint8Array(d.length);
      const file: number[] = [];
      const voir = (i: number): void => {
        if (dehors[i] || d[i]) return;
        dehors[i] = 1;
        file.push(i);
      };
      for (let c = 0; c < cols; c++) (voir(c), voir((rows - 1) * cols + c));
      for (let r = 0; r < rows; r++) (voir(r * cols), voir(r * cols + cols - 1));
      while (file.length) {
        const i = file.pop()!;
        const c = i % cols;
        if (c > 0) voir(i - 1);
        if (c < cols - 1) voir(i + 1);
        if (i >= cols) voir(i - cols);
        if (i < d.length - cols) voir(i + cols);
      }
      for (let i = 0; i < d.length; i++) if (!dehors[i]) d[i] = 255;
      this.porteeTex.needsUpdate = true;
    }
    this.porteeVoulue = cases ? 1 : 0;
  }
  private porteeVoulue = 0;

  private surligner(c: Cible | null): void {
    const u = this.terrain.uSurvol.value;
    const p = c?.objet ? (this.poses.get(c.objet.uid) ?? null) : null;
    this.survole = p;
    this.moteur.canevas.style.cursor = c && (c.objet || c.heros) ? 'pointer' : '';
    if (!c || p) u.z = 0;
    else u.set(c.case.col, c.case.row, 1, 0);
  }

  /** L'heure suit les pas des héros : on part au matin, on arrive le soir. */
  reglerHeure(h: number, immediat = false): void {
    this.heureVoulue = h;
    if (immediat) this.ambiance.heure = h;
  }

  /** La nuit tombe, les fenêtres s'allument, l'aube revient. */
  async nuit(): Promise<void> {
    this.heureVoulue = 1;
    this.vitesseHeure = 0.62;
    await new Promise((r) => setTimeout(r, 1500));
  }
  async aube(): Promise<void> {
    this.ambiance.heure = 0;
    this.heureVoulue = 0.16;
    this.vitesseHeure = 0.1;
    setTimeout(() => (this.vitesseHeure = 0.12), 1500);
  }
  private vitesseHeure = 0.12;

  recolter(en: MapCoord, couleur: number): void {
    const p = this.point(en).add(new THREE.Vector3(0, 0.5, 0));
    this.particules.emettre({ grain: 'eclat', en: p, nombre: 26, couleur, couleur2: 0xfff0c0, rayon: 0.4, vitesse: 1.1, gravite: -0.8, duree: 1.1, taille: 0.26 });
  }

  /* ───────────────── Boucle ───────────────── */

  taille(_l: number, _h: number): void {
    this.camera.fov = this.camera.aspect < 0.8 ? 42 : 32;
    this.camera.updateProjectionMatrix();
    this.particules.taille(this.moteur.rendu.domElement.height, this.camera.fov);
  }

  animer(dt: number, temps: number): void {
    for (const f of [...this.marches.values()]) f(dt);
    this.cam.animer(dt, temps);
    /* la boussole tourne : les dessins nous suivent du regard */
    if (Math.abs(vue.azimut - this.tournee) > 0.002 || (vue.azimut !== 0 && ++this.battement % 30 === 0)) {
      this.tournee = vue.azimut;
      faireFace(this.scene);
    }
    this.animerBrume(dt);
    const a = this.ambiance;
    if (Math.abs(a.heure - this.heureVoulue) > 0.0005) {
      a.heure += Math.sign(this.heureVoulue - a.heure) * Math.min(Math.abs(this.heureVoulue - a.heure), dt * this.vitesseHeure);
      a.appliquer();
    }
    const e = this.moteur.post.etalonnage;
    e.exposition = a.exposition;
    e.foyer = this.cam.recul;
    a.portee = THREE.MathUtils.clamp(this.cam.recul * 1.15, 13, 46);
    a.suivre(this.cam.cible);
    this.terrain.ajuster(this.cam.cible, this.cam.recul);
    this.foret.ajuster(this.cam.cible, this.cam.recul);
    this.terrain.uPorteeForce.value += (this.porteeVoulue - this.terrain.uPorteeForce.value) * Math.min(1, dt * 6);
    (this.pluie.material as THREE.ShaderMaterial).uniforms['uC']!.value.copy(this.cam.cible);
    (this.pluie.material as THREE.ShaderMaterial).uniforms['uR']!.value = Math.max(14, this.cam.recul * 1.3);

    const portee = 26 + this.cam.recul * 1.3;
    const cible = this.cam.cible;
    for (const p of this.poses.values()) {
      const c = p.groupe.position;
      const pres = Math.abs(c.x - cible.x) < portee && Math.abs(c.z - cible.z) < portee;
      const cell = Math.floor(c.z) * this.monde.cols + Math.floor(c.x);
      const vu = pres && this.brumeVal[cell * 2]! > 90;
      if (vu !== p.groupe.visible) {
        p.groupe.visible = vu;
        if (vu && this.brumeReste > 0) p.groupe.scale.setScalar(0.01);
      }
      if (!vu) continue;
      const k = p === this.survole ? 1.07 : 1;
      const s = p.groupe.scale.x;
      if (Math.abs(s - k) > 0.002) p.groupe.scale.setScalar(s + (k - s) * Math.min(1, dt * 8));
      p.figurine?.animer(dt);
      if (p.lieu.lueur && Math.random() < dt * p.lieu.lueur * 1.6 && this.cam.recul < 30) this.particules.emettre({ grain: 'eclat', en: c.clone().add(new THREE.Vector3(0, p.lieu.haut * 0.45, 0)), nombre: 1, couleur: 0xffe09a, rayon: p.taille * 0.45, vitesse: 0.05, duree: 0.9, taille: 0.16 });
      if (p === this.survole) p.figurine?.lisere(0xffd27a, 0.9);
      else p.figurine?.lisere(0xffd27a, 0);
    }
    for (const p of this.mourants) p.figurine?.animer(dt);
    if (temps > this.prochaineFumee) {
      this.prochaineFumee = temps + 0.16;
      for (const p of this.poses.values()) {
        const f = p.lieu.fumee;
        if (!f || !p.groupe.visible || Math.random() > 0.5 || this.cam.recul > 34) continue;
        this.particules.emettre({ grain: 'fumee', en: p.groupe.position.clone().add(new THREE.Vector3(f[0], f[1], f[2])), nombre: 1, couleur: 0x99958f, rayon: 0.03, vitesse: 0.04, vers: new THREE.Vector3(0.2 * communs.uVent.value, 0.42, 0.04), gravite: 0.02, duree: 2.4, taille: 0.2 });
      }
      if (communs.uVent.value > 1.5 && this.brumeCible[(Math.floor(cible.z) * this.monde.cols + Math.floor(cible.x)) * 2]) this.particules.emettre({ grain: 'feuille', en: cible.clone().add(new THREE.Vector3((Math.random() - 0.7) * 14, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 12)), nombre: 1, couleur: 0xc9822e, couleur2: 0x8a9a3c, vers: new THREE.Vector3(2.4, -0.2, 0.5), duree: 4, taille: 0.1 });
    }
    for (const [uid, j] of this.jetons) {
      if (!j.groupe.visible) continue;
      j.fig?.animer(dt);
      j.fig?.orienter(j.cap);
      const choisi = uid === this.selection;
      j.fig?.lisere(0xffd27a, choisi ? 0.45 : 0);
      if (choisi) {
        const p = j.groupe.position;
        this.terrain.uAnneau.value.set(p.x, p.z, 0.62, 1);
        this.fleche.position.set(p.x, p.y + 2.05 + Math.sin(temps * 4) * 0.08, p.z);
        this.fleche.rotation.y = temps * 2;
      }
    }
    const sel = this.selection ? this.jetons.get(this.selection) : null;
    this.fleche.visible = Boolean(sel?.groupe.visible);
    if (sel) uPercee.value.set(sel.groupe.position.x, sel.groupe.position.z, 1, 0);
    else {
      uPercee.value.z = 0;
      this.terrain.uAnneau.value.w = 0;
    }
    if (this.destination.visible) this.destination.scale.setScalar(1 + Math.sin(temps * 5) * 0.09);
    this.particules.envoyer();
  }

  liberer(): void {
    this.acheverLesMarches();
    this.debranche();
    for (const p of [...this.poses.values(), ...this.mourants]) p.figurine?.liberer();
    for (const j of this.jetons.values()) j.fig?.liberer();
    this.terrain.liberer();
    this.foret.liberer();
    this.particules.liberer();
    this.ambiance.liberer();
  }
}
