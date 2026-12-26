/** Le champ de bataille en volume : arène découpée dans le pays, figurines, coups, sorts, sièges. */
import { allure, dureeTroupe } from '../logique/rythme.js';
import * as THREE from 'three';
import { SIEGE_WALL_COL, creatureDef, hexKey, hexLine, hexPath, livingUnits, unitDef } from '@auvergne/engine';
import type { CombatLogEntry, CombatObstacle, CombatState, CombatUnit, GameState, HexCoord, WorldMap } from '@auvergne/engine';
import { CameraStrategie, brancherGestes } from '../carte/camera.js';
import { chargerFeuillage, coussin, matiereFeuillage, uPercee, Vegetation } from '../carte/foret.js';
import { lieu } from '../carte/lieux.js';
import { construireRelief, type Relief } from '../carte/relief.js';
import { chargerSols, construireEau, Terrain } from '../carte/terrain.js';
import { SceneAventure } from '../carte/aventure.js';
import { Ambiance } from '../rendu/ambiance.js';
import { morphologie } from '../rendu/bestiaire.js';
import { communs, faireFace } from '../rendu/communs.js';
import { Figurine } from '../rendu/figurine.js';
import { exemplaire } from '../rendu/modeles.js';
import type { Moteur, Tableau } from '../rendu/moteur.js';
import { Particules } from '../rendu/particules.js';
import type { PostTraitement } from '../rendu/post.js';
import { centreHex, Grille, hexDe, RANG, type Teinte } from './grille.js';
import { COLS, CX, CZ, decouper, PAS, RAYON_ARENE, ROWS } from './lieu.js';
import { geoRempart, geoTour, matiereArdoise, matiereBois, matierePierre } from './murs.js';

export type SonCombat = 'epee' | 'arc' | 'impact' | 'sort' | 'mort' | 'pas' | 'mur';

export interface EvenementsCombat {
  clic?(h: HexCoord | null, u: string | null, au: THREE.Vector3 | null, bouton: number): void;
  survol?(h: HexCoord | null, u: string | null, au: THREE.Vector3 | null, x: number, y: number): void;
  son?(s: SonCombat): void;
  journal?(e: CombatLogEntry): void;
}

interface Pile {
  uid: string;
  camp: 0 | 1;
  creature: string;
  groupe: THREE.Group;
  fig: Figurine | null;
  hex: HexCoord;
  cap: number;
  capVoulu: number;
  compte: number;
  etiquette: HTMLElement;
  h: number;
  morte: boolean;
}

const ECOLES: Record<string, [number, number]> = { braises: [0xff7a22, 0xffd27a], sources: [0x4fb8ff, 0xd6f3ff], brumes: [0xb9a8ff, 0xf0eaff], racines: [0x7ed04a, 0xe6ffb0] };
const texte = (d: CombatLogEntry['detail'], k: string): string | null => (typeof d?.[k] === 'string' ? (d[k] as string) : null);
const nombre = (d: CombatLogEntry['detail'], k: string): number | null => (typeof d?.[k] === 'number' ? (d[k] as number) : null);

/** Le dernier mot utile d'une ligne de journal : « 6 Loups sont entravés » donne « Entravés ». */
function court(t: string): string {
  const est = /(?:est|sont) (\p{L}+)/u.exec(t);
  const m = est ? est[1]! : (t.split(/[:.!(]/)[0] ?? '').replace(/^\d+ (?:\p{Lu}[\p{L}'’-]*(?: (?:des?|du|de la|au|d['’]\p{L}+))? ?)+/u, '').trim();
  const mots = m.split(' ');
  let s = '';
  for (const x of mots) {
    if ((s + ' ' + x).length > 26) break;
    s += (s ? ' ' : '') + x;
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export class SceneCombat implements Tableau {
  readonly scene = new THREE.Scene();
  readonly cam: CameraStrategie;
  readonly camera: THREE.PerspectiveCamera;
  readonly ambiance: Ambiance;
  readonly particules: Particules;
  readonly grille: Grille;
  readonly etiquettes = document.createElement('div');
  evenements: EvenementsCombat = {};
  /** 1 = allure normale ; 2 = rapide */
  vitesse = 1;
  actif = true;
  private readonly piles = new Map<string, Pile>();
  private readonly taches = new Set<(dt: number) => boolean>();
  private readonly murs = new Map<string, { groupe: THREE.Object3D; etat: number }>();
  private readonly flash = new THREE.PointLight(0xffffff, 0, 6, 1.6);
  private readonly onde: THREE.Mesh;
  private ralenti = 0;
  private activeUid: string | null = null;
  private debranche: () => void;
  private portrait = false;
  /** téléphone couché : peu de hauteur, beaucoup de largeur */
  private bas = false;
  private tournee = 0;
  private battement = 0;
  private libere = false;
  private readonly heros: Figurine[] = [];
  private readonly y0: number;
  private readonly brume: THREE.DataTexture;

  private constructor(
    readonly moteur: Moteur,
    private readonly relief: Relief,
    private readonly terrain: Terrain,
    private readonly foret: Vegetation,
    private readonly feuilles: THREE.Texture,
    private combat: CombatState,
  ) {
    this.y0 = relief.hauteur(CX, CZ);
    const sol = (x: number, z: number): number => relief.hauteur(x, z);
    this.cam = new CameraStrategie(30, { x0: CX - 3, x1: CX + 3, z0: CZ - 1.8, z1: CZ + 1.8 }, sol);
    this.cam.min = 4.2;
    this.cam.max = 14;
    this.cam.incl = [0.52, 0.86];
    this.camera = this.cam.camera;
    this.camera.near = 0.1;
    this.camera.far = 160;
    this.ambiance = new Ambiance(moteur.rendu, this.scene, moteur.qualite.ombres);
    this.scene.add(terrain.groupe, foret.groupe, construireEau(relief), this.flash);
    this.particules = new Particules(2200, moteur.qualite.particules);
    this.grille = new Grille(this.y0 + 0.012);
    this.scene.add(this.particules.points, this.grille.mesh);
    this.etiquettes.className = 'etiquettes';
    this.brume = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
    this.brume.needsUpdate = true;
    this.onde = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { k: { value: 1 }, c: { value: new THREE.Color(1, 1, 1) } },
        vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 v; uniform float k; uniform vec3 c; void main(){ float d=length(v); float r=k*.95; float a=smoothstep(r-.22,r,d)*smoothstep(r+.03,r,d)*(1.-k)*2.4; gl_FragColor=vec4(c*a,a); }',
      }),
    );
    this.onde.visible = false;
    this.scene.add(this.onde);
    this.debranche = brancherGestes(
      moteur.canevas,
      this.cam,
      (x, y) => this.viser(x, y),
      {
        clic: (x, y, b) => {
          const c = this.cibler(x, y);
          this.evenements.clic?.(c.h, c.u, c.p, b);
        },
        survol: (x, y) => {
          const c = this.cibler(x, y);
          this.evenements.survol?.(c.h, c.u, c.p, x, y);
        },
        quitter: () => this.evenements.survol?.(null, null, null, 0, 0),
      },
      () => this.actif && moteur.tableau === this,
    );
  }

  static async creer(moteur: Moteur, monde: WorldMap, g: GameState, heure = 0.3): Promise<SceneCombat> {
    const c = g.combat!;
    const ville = c.defender.town ? g.towns[c.defender.town] : null;
    const hA = c.attacker.hero ? g.heroes[c.attacker.hero] : null;
    const hD = c.defender.hero ? g.heroes[c.defender.hero] : null;
    const ici = hA?.at ?? hD?.at ?? { col: 56, row: 60 };
    const petit = decouper(monde, ici, c.terrain);
    const relief = construireRelief(petit, [{ col: CX, row: CZ, r: RAYON_ARENE }]);
    const [sols, feuilles] = await Promise.all([chargerSols(moteur.qualite), chargerFeuillage(moteur.qualite)]);
    const libres = new Set<number>();
    for (let r = 0; r < ROWS; r++)
      for (let q = 0; q < COLS; q++) {
        const dx = q + 0.5 - CX;
        const dz = r + 0.5 - CZ;
        /* l'arène et tout ce qui masquerait la vue depuis le sud */
        if (Math.hypot(dx, dz * 1.35) < RAYON_ARENE + 0.2 || (dz > 0 && Math.abs(dx) < 7.5 + dz * 0.4)) libres.add(r * COLS + q);
        if (c.siege && dx > 3 && dx < 12 && Math.abs(dz) < 6) libres.add(r * COLS + q);
      }
    const foret = new Vegetation(petit, relief, moteur.qualite, feuilles, libres, (x, z) => Math.hypot(x - CX, (z - CZ) * 1.35) < RAYON_ARENE - 0.2);
    const s = new SceneCombat(moteur, relief, new Terrain(relief, sols), foret, feuilles, c);
    s.ambiance.heure = heure;
    s.ambiance.meteo = c.weather;
    await s.dresserObstacles(c, ville?.faction ?? 'granit');
    void s.planterDecor(monde, g, ici, Boolean(c.siege), ville?.faction ?? 'granit');
    const chefs: [typeof hA, number, number][] = [[hA, -1, 0], [hD, 1, 1]];
    for (const [h, cote] of chefs) {
      if (!h || (c.siege && cote === 1)) continue;
      const granit = (g.players[h.owner]?.faction ?? 'granit') === 'granit';
      void Figurine.creer(granit ? 'granit_t6' : 'ermitage_t5', { allure: granit ? 'cavalier' : 'quadrupede', hauteur: 0.98 }, true).then((f) => {
        if (s.libere) return f.liberer();
        const x = CX + cote * PAS * 8.9;
        const z = CZ - RANG * 3.4;
        f.groupe.position.set(x, relief.hauteur(x, z), z);
        f.orienter(-cote * 1.25);
        s.scene.add(f.groupe);
        s.heros[cote < 0 ? 0 : 1] = f;
      });
    }
    await s.synchroniser(c, true);
    return s;
  }

  activer(post: PostTraitement): void {
    communs.uCarteBrume.value = this.brume;
    communs.uCarteTaille.value.set(COLS, ROWS);
    communs.uAirPortee.value = 46;
    uPercee.value.z = 0;
    Object.assign(post.etalonnage, { saturation: 1.12, contraste: 1.07, halo: 0.6, vignette: 0.4, maquette: 0.5, peinture: 0, occlusion: true });
    this.ambiance.appliquer();
  }

  /* ───────────────── Décor ───────────────── */

  private async planterDecor(monde: WorldMap, g: GameState, ici: HexCoord, siege: boolean, faction: 'granit' | 'ermitage'): Promise<void> {
    const x0 = Math.floor(ici.col + 0.5 - CX);
    const z0 = Math.floor(ici.row + 0.5 - CZ);
    const poser = async (o: Parameters<typeof lieu>[0], f: 'granit' | 'ermitage', x: number, z: number, k = 1): Promise<void> => {
      for (const p of lieu(o, f).pieces) {
        const m = await exemplaire(p.m, p.t * k, { parHauteur: p.h, habit: { lueur: 2.2 } }).catch(() => null);
        if (!m || this.libere) return;
        const px = x + (p.x ?? 0) * k;
        const pz = z + (p.z ?? 0) * k;
        m.position.set(px, this.relief.hauteur(px, pz) - 0.02, pz);
        m.rotation.y = m.userData['peint'] ? 0 : (p.r ?? 0);
        this.scene.add(m);
      }
    };
    for (const o of monde.objects) {
      if (o.kind === 'garde' || o.kind === 'ressource' || o.kind === 'coffre' || o.kind === 'artefact') continue;
      const c = SceneAventure.centre(o);
      const x = c.x - x0;
      const z = c.z - z0;
      const d = Math.hypot(x - CX, z - CZ);
      if (d < RAYON_ARENE + 1.6 || d > 19 || x < 1 || z < 1 || x > COLS - 1 || z > CZ + 3) continue;
      if (siege && o.kind === 'ville') continue;
      const v = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
      void poser(o, v?.faction ?? 'granit', x, z);
    }
    if (siege) await poser({ kind: 'ville', data: {}, uid: 'O0' } as never, faction, CX + 7.4, CZ - 1.6, 1.7);
  }

  private async dresserObstacles(c: CombatState, faction: 'granit' | 'ermitage'): Promise<void> {
    const pierre = matierePierre({ horsCarte: true, teinte: faction === 'granit' ? 0x9b968c : 0x7e8068, mousse: faction === 'granit' ? 0.5 : 0.95 });
    const ombre = <T extends THREE.Mesh>(m: T): T => {
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    this.pierre = pierre;
    const attente: Promise<void>[] = [];
    for (const o of c.obstacles) {
      const p = centreHex(o.at, this.y0);
      const clef = `${o.at.col},${o.at.row}`;
      if (o.kind === 'mur') this.dresserMur(o);
      else if (o.kind === 'porte') this.dresserPorte(o);
      else if (o.kind === 'tour') {
        const g = new THREE.Group();
        const h = 1;
        const toit = ombre(new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.5, 14), matiereArdoise(faction === 'granit' ? 0x46505c : 0x54452a)));
        toit.position.y = h + 0.4;
        g.add(ombre(new THREE.Mesh(geoTour(0.2, h), pierre)), toit);
        g.position.copy(p);
        this.scene.add(g);
        this.murs.set(clef, { groupe: g, etat: o.state ?? 0 });
      } else if (o.kind === 'ronce') {
        const m = ombre(new THREE.Mesh(coussin(2, 3, 9, 0.42, 0.36, 1.05), matiereFeuillage(this.feuilles, 0.06, this.moteur.qualite, true)));
        m.position.copy(p);
        m.rotation.y = o.at.col * 1.7 + o.at.row;
        this.scene.add(m);
        this.murs.set(clef, { groupe: m, etat: 0 });
      } else if (o.kind !== 'fosse') {
        const nom = o.kind === 'souche' ? 'souche-0' : ['rocher-0', 'rocher-1', 'rocher-3', 'rocher-4'][(o.at.col * 3 + o.at.row) % 4]!;
        attente.push(
          exemplaire(nom, PAS * (o.kind === 'souche' ? 0.85 : 1.05), { habit: { horsCarte: true } })
            .then((m) => {
              m.position.copy(p);
              m.rotation.y = m.userData['peint'] ? 0 : o.at.col * 2.1 + o.at.row;
              this.scene.add(m);
              this.murs.set(clef, { groupe: m, etat: 0 });
            })
            .catch(() => undefined),
        );
      }
    }
    await Promise.all(attente);
  }
  private pierre!: THREE.MeshStandardMaterial;
  private granit: THREE.MeshStandardMaterial | null = null;

  private dresserMur(o: CombatObstacle): void {
    const clef = `${o.at.col},${o.at.row}`;
    const a = this.murs.get(clef);
    a?.groupe.removeFromParent();
    const m = new THREE.Mesh(geoRempart(RANG * 1.04, (o.state ?? 0) as 0 | 1 | 2, o.at.row + 5), this.pierre);
    m.castShadow = m.receiveShadow = true;
    m.position.copy(centreHex(o.at, this.y0));
    /* le mur est droit : on gomme le décalage d'un rang sur deux */
    m.position.x = centreHex({ col: SIEGE_WALL_COL, row: 0 }).x + PAS * 0.25;
    this.scene.add(m);
    this.murs.set(clef, { groupe: m, etat: o.state ?? 0 });
  }

  private dresserPorte(o: CombatObstacle): void {
    const clef = `${o.at.col},${o.at.row}`;
    this.murs.get(clef)?.groupe.removeFromParent();
    const g = new THREE.Group();
    const e = o.state ?? 0;
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(geoTour(0.125, 0.95), this.pierre);
      t.position.z = s * RANG * 0.62;
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 12), matiereArdoise());
      c.position.set(0, 1.22, s * RANG * 0.62);
      t.castShadow = c.castShadow = t.receiveShadow = true;
      g.add(t, c);
    }
    const arc = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, RANG), this.pierre);
    arc.position.y = 0.72;
    arc.castShadow = true;
    g.add(arc);
    if (e < 2) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, RANG * 0.92), matiereBois());
      p.position.set(-0.06, 0.31, 0);
      if (e === 1) p.rotation.set(0.05, 0.12, 0.09);
      p.castShadow = true;
      g.add(p);
    }
    g.position.copy(centreHex(o.at, this.y0));
    g.position.x = centreHex({ col: SIEGE_WALL_COL, row: 0 }).x + PAS * 0.25;
    this.scene.add(g);
    this.murs.set(clef, { groupe: g, etat: e });
  }

  private majMurs(c: CombatState): void {
    for (const o of c.obstacles) {
      const clef = `${o.at.col},${o.at.row}`;
      const m = this.murs.get(clef);
      if (!m) {
        if (o.kind === 'braise') this.allumer(o, clef);
        else if (o.kind !== 'porte' && o.kind !== 'tour' && o.kind !== 'fosse') this.dresserPierreLevee(o, clef);
        continue;
      }
      if ((o.kind === 'mur' || o.kind === 'porte') && m.etat !== (o.state ?? 0)) {
        const p = m.groupe.position.clone().add(new THREE.Vector3(0, 0.35, 0));
        this.particules.emettre({ grain: 'poussiere', en: p, nombre: 26, couleur: 0xb0a894, rayon: 0.3, vitesse: 0.9, gravite: 0.1, duree: 1.7, taille: 0.6 });
        this.particules.emettre({ grain: 'feuille', en: p, nombre: 22, couleur: 0x8d887c, couleur2: 0x5c5850, rayon: 0.25, vitesse: 1.6, gravite: -5, duree: 0.9, taille: 0.09 });
        this.cam.secouer(0.05);
        this.evenements.son?.('mur');
        if (o.kind === 'mur') this.dresserMur(o);
        else this.dresserPorte(o);
      }
    }
    const la = new Set(c.obstacles.map((o) => `${o.at.col},${o.at.row}`));
    for (const [k, m] of this.murs)
      if (!la.has(k)) {
        m.groupe.removeFromParent();
        this.murs.delete(k);
      }
  }

  /** Pierre levée : un menhir sort de terre. */
  private dresserPierreLevee(o: CombatObstacle, clef: string): void {
    const n = o.at.row * 7 + o.at.col;
    const geo = new THREE.CylinderGeometry(0.09, 0.2, 0.76 + (n % 3) * 0.09, 7, 3);
    const q = geo.attributes['position']!;
    for (let i = 0; i < q.count; i++) {
      const t = Math.sin(q.getX(i) * 31 + q.getY(i) * 17 + n) * 0.028;
      q.setXYZ(i, q.getX(i) + t, q.getY(i) + t * 0.6, q.getZ(i) * 0.72 - t);
    }
    geo.computeVertexNormals();
    const g = new THREE.Group();
    this.granit ??= matierePierre({ teinte: 0x8f8c84, assise: 90, mousse: 0.9 });
    const m = new THREE.Mesh(geo, this.granit);
    m.position.y = 0.36;
    m.rotation.set(((n % 5) - 2) * 0.035, n, ((n % 3) - 1) * 0.06);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    const p = centreHex(o.at, this.y0);
    g.position.copy(p);
    this.scene.add(g);
    this.murs.set(clef, { groupe: g, etat: o.state ?? 0 });
    this.particules.emettre({ grain: 'poussiere', en: p, nombre: 18, couleur: 0xa89c84, rayon: 0.2, vitesse: 0.5, gravite: 0.1, duree: 1.3, taille: 0.45 });
    void this.tween(0.55, (k) => (g.position.y = this.y0 - 1.05 * (1 - k)));
  }

  /** Mur de braises : un lit de charbons, des flammes, une lueur. */
  private allumer(o: CombatObstacle, clef: string): void {
    const g = new THREE.Group();
    const lit = new THREE.Mesh(
      new THREE.PlaneGeometry(PAS * 1.02, RANG * 1.2).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
        uniforms: { uT: communs.uT, n: { value: o.at.row * 3.7 } },
        vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: /* glsl */ `varying vec2 v; uniform float uT,n; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
          void main(){ vec2 p=v*3.6+n; vec2 c=floor(p); float m=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=c+vec2(x,y); vec2 r=q+.5+.38*(vec2(h(q),h(q+7.))-.5); float d=distance(p,r); if(d<m){ m=d; id=h(q+3.); } }
          float bord=smoothstep(1.,.62,length(v)); float charbon=smoothstep(.5,.3,m); float vie=.55+.45*sin(uT*(1.6+id*2.4)+id*30.);
          vec3 f=mix(vec3(1.5,.36,.05),vec3(.045,.032,.03),charbon*(1.-.5*vie)); gl_FragColor=vec4(f,bord*.95); }`,
      }),
    );
    lit.position.y = 0.014;
    g.add(lit);
    const p = centreHex(o.at, this.y0);
    g.position.copy(p);
    this.scene.add(g);
    this.murs.set(clef, { groupe: g, etat: o.state ?? 0 });
    this.particules.emettre({ grain: 'magie', en: p, nombre: 16, couleur: 0xe0540c, couleur2: 0xffb040, rayon: 0.2, vitesse: 0.5, vers: new THREE.Vector3(0, 1, 0), gravite: 0.6, duree: 0.8, taille: 0.16 });
    let t = 0;
    this.taches.add((dt) => {
      if (!g.parent) return false;
      t += dt;
      if (t > 0.09) {
        t = 0;
        const en = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * PAS * 0.8, 0.03, (Math.random() - 0.5) * RANG * 0.8));
        this.particules.emettre({ grain: 'magie', en, nombre: 1, couleur: 0xc23c08, couleur2: 0xf08a20, rayon: 0.03, vitesse: 0.05, vers: new THREE.Vector3(0, 0.7, 0), gravite: 0.5, duree: 0.6, taille: 0.13 });
        if (Math.random() < 0.12) this.particules.emettre({ grain: 'fumee', en, nombre: 1, couleur: 0x4a4440, rayon: 0.03, vitesse: 0.05, vers: new THREE.Vector3(0, 0.45, 0), duree: 1.3, taille: 0.26 });
      }
      return true;
    });
  }

  /* ───────────────── Piles ───────────────── */

  private async creerPile(u: CombatUnit): Promise<Pile> {
    const groupe = new THREE.Group();
    groupe.position.copy(centreHex(u.at, this.y0));
    this.scene.add(groupe);
    const e = document.createElement('div');
    e.className = `pile camp${u.side}`;
    e.textContent = String(u.count);
    this.etiquettes.append(e);
    const cap = u.side === 0 ? Math.PI / 2 : -Math.PI / 2;
    const p: Pile = { uid: u.uid, camp: u.side, creature: u.creature, groupe, fig: null, hex: { ...u.at }, cap, capVoulu: cap, compte: u.count, etiquette: e, h: 0.6, morte: !u.alive };
    this.piles.set(u.uid, p);
    const m = morphologie(u.creature);
    const f = await Figurine.creer(u.creature, { ...m, hauteur: m.hauteur * PAS * (m.hauteur > 1.8 ? 0.98 : 1.06) }, true).catch(() => null);
    if (f && !this.libere && this.piles.get(u.uid) === p) {
      p.fig = f;
      p.h = f.hauteur;
      f.regarder(u.side === 0);
      f.orienter(cap);
      groupe.add(f.groupe);
    }
    return p;
  }

  async synchroniser(c: CombatState, immediat = false): Promise<void> {
    this.combat = c;
    this.majMurs(c);
    const attente: Promise<unknown>[] = [];
    const vus = new Set<string>();
    for (const u of c.units) {
      if (!u.alive) {
        const p = this.piles.get(u.uid);
        if (p && !p.morte) this.enterrer(p);
        continue;
      }
      vus.add(u.uid);
      let p = this.piles.get(u.uid);
      if (p?.morte) {
        this.piles.delete(u.uid);
        p.etiquette.remove();
        p.groupe.removeFromParent();
        p = undefined;
      }
      if (!p) {
        attente.push(this.creerPile(u));
        continue;
      }
      if (p.hex.col !== u.at.col || p.hex.row !== u.at.row) {
        const de = p.groupe.position.clone();
        const vers = centreHex(u.at, this.y0);
        p.hex = { ...u.at };
        const q = p;
        if (immediat) q.groupe.position.copy(vers);
        else attente.push(this.tween(0.3, (k) => q.groupe.position.lerpVectors(de, vers, k)));
      }
      this.compter(p, u.count);
      p.capVoulu = p.camp === 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    await Promise.all(attente);
  }

  private compter(p: Pile, n: number): void {
    if (p.compte === n) return;
    p.compte = n;
    p.etiquette.textContent = String(Math.max(0, n));
    p.etiquette.classList.remove('frappe');
    void p.etiquette.offsetWidth;
    p.etiquette.classList.add('frappe');
  }

  private enterrer(p: Pile): void {
    p.morte = true;
    p.etiquette.style.display = 'none';
    if (p.fig) void p.fig.jouer('mort', undefined, this.vitesse).then(() => (p.groupe.visible = false));
    else p.groupe.visible = false;
  }

  /* ───────────────── Déroulé ───────────────── */

  tween(duree: number, f: (k: number) => void, doux = true): Promise<void> {
    return new Promise((fin) => {
      let t = 0;
      const pas = (dt: number): boolean => {
        t = Math.min(1, t + (dt * this.vitesse) / Math.max(0.001, duree));
        f(doux ? t * t * (3 - 2 * t) : t);
        if (t < 1) return true;
        fin();
        return false;
      };
      this.taches.add(pas);
    });
  }

  attendre(s: number): Promise<void> {
    return this.tween(s, () => undefined);
  }

  /** Joue le journal d'une action, ligne par ligne, puis cale l'état final. */
  async jouer(lignes: readonly CombatLogEntry[], avant: CombatState, apres: CombatState): Promise<void> {
    this.combat = avant;
    for (const e of lignes) {
      if (this.libere) return;
      this.evenements.journal?.(e);
      const d = e.detail;
      const uid = texte(d, 'unite');
      const p = uid ? this.piles.get(uid) : undefined;
      if (e.kind === 'attaque') await this.assaut(e);
      else if (e.kind === 'mort') {
        const m = this.piles.get(texte(d, 'cible') ?? '');
        if (m && !m.morte) {
          this.evenements.son?.('mort');
          this.compter(m, 0);
          this.enterrer(m);
          this.particules.emettre({ grain: 'fumee', en: m.groupe.position.clone().add(new THREE.Vector3(0, 0.15, 0)), nombre: 14, couleur: 0x6a6058, rayon: 0.2, vitesse: 0.25, vers: new THREE.Vector3(0, 0.3, 0), duree: 1.8, taille: 0.45 });
          await this.attendre(0.55);
        }
      } else if (e.kind === 'sort') await this.sort(e);
      else if (e.kind === 'capacite') {
        /* venin et feu du fossé rongent la pile elle-même ; seul un bloc jeté au mur ne compte pas de pertes */
        const blesse = this.piles.get(texte(d, 'cible') ?? '') ?? (nombre(d, 'pertes') !== null ? p : undefined);
        const pris = nombre(d, 'degats') ?? 0;
        if (blesse && pris > 0) {
          this.encaisser(blesse, null, pris, nombre(d, 'pertes') ?? 0);
          await this.attendre(0.45);
        } else if (p && pris > 0) await this.cogner(p);
        else if (p?.fig) {
          this.eclore(p, 0xffd27a, 0xfff2cc);
          this.mention(p, court(e.text), 'or');
          await p.fig.jouer('sort', undefined, this.vitesse);
        }
      } else if (e.kind === 'moral' || e.kind === 'fortune') {
        if (p) {
          const bon = /^(Élan|Fortune !)/.test(e.text);
          this.mention(p, e.kind === 'moral' ? (bon ? 'Élan !' : 'Flottement…') : bon ? 'Fortune !' : 'Malchance…', bon ? 'or' : 'gris');
          this.eclore(p, bon ? 0xffd27a : 0x8899aa, bon ? 0xfff2cc : 0x556677);
          await this.attendre(0.5);
        }
      } else if (p) {
        const col = nombre(d, 'colonne');
        const row = nombre(d, 'ligne');
        if (col !== null && row !== null) await this.marcher(p, { col, row });
        else if (/se met(tent)? en défense/.test(e.text)) {
          this.mention(p, 'En garde', 'bleu');
          this.eclore(p, 0x8fc4ff, 0xe8f4ff);
          await this.attendre(0.42);
        } else if (/patiente(nt)?\b/.test(e.text)) {
          this.mention(p, 'Attend', 'gris');
          await this.attendre(0.3);
        }
      }
    }
    if (!this.libere) await this.synchroniser(apres);
  }

  private async marcher(p: Pile, vers: HexCoord): Promise<void> {
    const u = this.combat.units.find((x) => x.uid === p.uid);
    if (!u) return;
    const vol = Boolean(unitDef(u).flying);
    const l = hexPath(this.combat, { ...u, at: p.hex }, vers) ?? hexLine(p.hex, vers);
    const pts = l.map((h) => centreHex(h, this.y0));
    if (pts.length < 2) return;
    pts[0] = p.groupe.position.clone();
    const courbe = new THREE.CatmullRomCurve3(vol ? [pts[0]!, pts[pts.length - 1]!] : pts, false, 'centripetal', 0.5);
    const n = pts.length - 1;
    if (p.fig) {
      p.fig.marche = true;
      p.fig.allonger(11 * this.vitesse);
    }
    let der = -1;
    await this.tween(dureeTroupe(vol ? Math.max(1, l.length - 1) : n, vol), (x) => {
      const k = allure(x, n);
      const q = courbe.getPoint(k);
      const t = courbe.getTangent(k);
      if (t.lengthSq() > 0) p.capVoulu = Math.atan2(t.x, t.z);
      if (vol) q.y += Math.sin(k * Math.PI) * Math.min(0.75, 0.25 + n * 0.08);
      p.groupe.position.copy(q);
      const pas = Math.floor(k * n * 1.6);
      if (pas !== der) {
        der = pas;
        if (!vol) {
          this.evenements.son?.('pas');
          this.particules.emettre({ grain: 'poussiere', en: q.clone().add(new THREE.Vector3(0, 0.03, 0)), nombre: 4, couleur: 0xa89878, rayon: 0.1, vitesse: 0.2, gravite: 0.05, duree: 0.8, taille: 0.17 });
        }
      }
    }, false);
    p.hex = { ...vers };
    if (p.fig) p.fig.marche = false;
    if (vol) this.particules.emettre({ grain: 'poussiere', en: p.groupe.position.clone(), nombre: 12, couleur: 0xa89878, rayon: 0.15, vitesse: 0.5, duree: 0.8, taille: 0.22 });
  }

  private regarder(p: Pile, q: THREE.Vector3): void {
    p.capVoulu = Math.atan2(q.x - p.groupe.position.x, q.z - p.groupe.position.z);
  }

  /** Coup porté à la muraille : le geste, le fracas, et la pierre qui vole. */
  private async cogner(a: Pile): Promise<void> {
    await a.fig?.jouer('assaut', () => {
      this.evenements.son?.('mur');
      this.cam.secouer(0.05);
      const vers = new THREE.Vector3(Math.sin(a.capVoulu), 0, Math.cos(a.capVoulu));
      this.particules.emettre({ grain: 'poussiere', en: a.groupe.position.clone().addScaledVector(vers, PAS * 0.8).add(new THREE.Vector3(0, 0.6, 0)), nombre: 16, couleur: 0xa89c8a, rayon: 0.3, vitesse: 0.9, gravite: -1.2, duree: 0.9, taille: 0.3 });
    }, this.vitesse);
    await this.attendre(0.12);
  }

  private async assaut(e: CombatLogEntry): Promise<void> {
    const d = e.detail;
    const c = this.piles.get(texte(d, 'cible') ?? '');
    const a = this.piles.get(texte(d, 'attaquant') ?? texte(d, 'unite') ?? '');
    const degats = nombre(d, 'degats') ?? 0;
    const pertes = nombre(d, 'pertes') ?? 0;
    const tc = nombre(d, 'tourCol');
    const tr = nombre(d, 'tourRow');
    if (!a && tc !== null && tr !== null && c) {
      await this.trait(centreHex({ col: tc, row: tr }, this.y0 + 1.3), c, 'pierre');
      this.encaisser(c, null, degats, pertes);
      await this.attendre(0.4);
      return;
    }
    if (!a) return;
    if (!c) return this.cogner(a);
    const tir = /tire(nt)? sur/.test(e.text) || a.groupe.position.distanceTo(c.groupe.position) > PAS * 2.6;
    const riposte = /riposte(nt)? contre/.test(e.text);
    this.regarder(a, c.groupe.position);
    if (!tir) this.regarder(c, a.groupe.position);
    await this.attendre(0.16);
    if (riposte) this.mention(a, 'Riposte', 'rouge');
    if (tir) {
      let lache: () => void = () => undefined;
      const pret = new Promise<void>((r) => (lache = r));
      const geste = a.fig?.jouer('tir', lache, this.vitesse) ?? (lache(), Promise.resolve());
      await pret;
      this.evenements.son?.('arc');
      await this.trait(a.groupe.position.clone().add(new THREE.Vector3(0, a.h * 0.66, 0)), c, a.creature.startsWith('ermitage_t6') ? 'pierre' : a.creature.includes('t4') || a.creature.startsWith('ermitage_t1') ? 'magie' : 'fleche');
      this.encaisser(c, a, degats, pertes);
      await geste;
      await this.attendre(0.16);
      return;
    }
    const de = a.groupe.position.clone();
    const vers = de.clone().lerp(c.groupe.position, 0.34);
    this.evenements.son?.('epee');
    void this.tween(0.3, (k) => a.groupe.position.lerpVectors(de, vers, k));
    let touche: () => void = () => undefined;
    const contact = new Promise<void>((r) => (touche = r));
    const geste = a.fig?.jouer('assaut', touche, this.vitesse) ?? (touche(), Promise.resolve());
    await contact;
    this.encaisser(c, a, degats, pertes);
    await geste;
    await this.tween(0.24, (k) => a.groupe.position.lerpVectors(vers, de, k));
    a.groupe.position.copy(centreHex(a.hex, this.y0));
  }

  private encaisser(c: Pile, a: Pile | null, degats: number, pertes: number): void {
    const p = c.groupe.position.clone().add(new THREE.Vector3(0, c.h * 0.55, 0));
    const sens = a ? c.groupe.position.clone().sub(a.groupe.position).setY(0).normalize() : new THREE.Vector3();
    const gros = Math.min(1, degats / 160);
    this.evenements.son?.('impact');
    void c.fig?.jouer('coup', undefined, this.vitesse);
    c.fig?.eclat(0xffe6c0, 0.85);
    this.particules.emettre({ grain: 'etincelle', en: p, nombre: 14 + gros * 22, couleur: 0xffb347, couleur2: 0xfff0c0, rayon: 0.06, vitesse: 1.6 + gros, vers: sens.clone().multiplyScalar(0.9), gravite: -3, duree: 0.45, taille: 0.075 });
    if (pertes > 0) this.particules.emettre({ grain: 'feuille', en: p, nombre: 8 + Math.min(26, pertes * 2), couleur: 0x7a1410, couleur2: 0x4a0d0a, rayon: 0.08, vitesse: 1, vers: sens.clone().multiplyScalar(0.7).setY(0.8), gravite: -5, duree: 0.7, taille: 0.05 });
    this.flash.color.set(0xffc070);
    this.flash.position.copy(p).add(new THREE.Vector3(0, 0.4, 0));
    this.flash.intensity = 1.5 + gros * 2.5;
    this.cam.secouer(0.012 + gros * 0.035);
    this.ralenti = 0.05 + gros * 0.06;
    this.compter(c, c.compte - pertes);
    this.flotter(c, `−${degats}`, pertes > 0 ? `${pertes} ${pertes > 1 ? 'tombés' : 'tombé'}` : null, 'rouge');
    const de = c.groupe.position.clone();
    const r = de.clone().addScaledVector(sens, 0.09 + gros * 0.07);
    void this.tween(0.1, (k) => c.groupe.position.lerpVectors(de, r, k)).then(() => this.tween(0.2, (k) => c.groupe.position.lerpVectors(r, centreHex(c.hex, this.y0), k)));
  }

  private async trait(de: THREE.Vector3, c: Pile, nature: 'fleche' | 'pierre' | 'magie'): Promise<void> {
    const vers = c.groupe.position.clone().add(new THREE.Vector3(0, c.h * 0.55, 0));
    const n = nature === 'fleche' ? 3 : 1;
    const d = de.distanceTo(vers);
    const objets = Array.from({ length: n }, (_, i) => {
      const g = nature === 'fleche' ? new THREE.CylinderGeometry(0.007, 0.007, 0.3, 4).rotateX(Math.PI / 2) : new THREE.DodecahedronGeometry(nature === 'pierre' ? 0.085 : 0.05, 0);
      const m = new THREE.Mesh(g, nature === 'magie' ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3, 1.4) }) : new THREE.MeshStandardMaterial({ color: nature === 'fleche' ? 0x5c4228 : 0x8d887c }));
      m.castShadow = true;
      m.position.copy(de);
      this.scene.add(m);
      return { m, dec: new THREE.Vector3((Math.random() - 0.5) * 0.14 * i, (Math.random() - 0.5) * 0.12 * i, (Math.random() - 0.5) * 0.14 * i), ret: i * 0.08 };
    });
    const haut = (nature === 'pierre' ? 0.34 : 0.13) * d;
    await this.tween(0.16 + d * (nature === 'pierre' ? 0.11 : 0.075), (k) => {
      for (const o of objets) {
        const t = Math.max(0, Math.min(1, k * (1 + o.ret) - o.ret));
        const av = o.m.position.clone();
        o.m.position.lerpVectors(de, vers, t).add(o.dec);
        o.m.position.y += Math.sin(t * Math.PI) * haut;
        if (nature === 'fleche' && av.distanceToSquared(o.m.position) > 1e-6) o.m.lookAt(o.m.position.clone().multiplyScalar(2).sub(av));
        else o.m.rotation.x += 0.2;
        this.particules.emettre(nature === 'magie' ? { grain: 'magie', en: o.m.position, nombre: 3, couleur: 0x7ed04a, couleur2: 0xf0ffc0, rayon: 0.04, vitesse: 0.15, duree: 0.5, taille: 0.11 } : { grain: 'poussiere', en: o.m.position, nombre: 1, couleur: 0xd8d0c0, rayon: 0.01, vitesse: 0.02, duree: 0.35, taille: nature === 'pierre' ? 0.14 : 0.05 });
      }
    }, false);
    for (const o of objets) {
      o.m.removeFromParent();
      o.m.geometry.dispose();
      (o.m.material as THREE.Material).dispose();
    }
  }

  private async sort(e: CombatLogEntry): Promise<void> {
    const d = e.detail;
    const c = this.piles.get(texte(d, 'cible') ?? texte(d, 'unite') ?? '');
    const degats = nombre(d, 'degats') ?? 0;
    const pertes = nombre(d, 'pertes') ?? 0;
    const ec = texte(d, 'ecole') ?? 'brumes';
    const [c1, c2] = ECOLES[ec] ?? ECOLES['brumes']!;
    this.evenements.son?.('sort');
    if (!c) {
      this.flash.color.set(c1);
      this.flash.position.set(CX, this.y0 + 2, CZ);
      this.flash.intensity = 5;
      await this.attendre(0.4);
      return;
    }
    const p = c.groupe.position.clone();
    const haut = p.clone().add(new THREE.Vector3(0, c.h * 0.6, 0));
    if (degats > 0) {
      const h = this.heros[c.camp === 0 ? 1 : 0];
      const de = h ? h.groupe.position.clone().add(new THREE.Vector3(0, 0.8, 0)) : haut.clone().add(new THREE.Vector3(-1.5, 3, 0));
      void h?.jouer('sort');
      await this.tween(0.42, (k) => {
        const q = de.clone().lerp(haut, k * k);
        q.y += Math.sin(k * Math.PI) * 0.8;
        this.particules.emettre({ grain: 'magie', en: q, nombre: 7, couleur: c1, couleur2: c2, rayon: 0.07, vitesse: 0.25, duree: 0.55, taille: 0.2 });
      });
      this.particules.emettre({ grain: 'magie', en: haut, nombre: 60, couleur: c1, couleur2: c2, rayon: 0.15, vitesse: 1.7, gravite: ec === 'braises' ? 1.4 : -1.2, duree: 0.8, taille: 0.17 });
      this.particules.emettre({ grain: 'fumee', en: haut, nombre: 12, couleur: 0x55504c, rayon: 0.2, vitesse: 0.4, vers: new THREE.Vector3(0, 0.6, 0), duree: 1.5, taille: 0.5 });
      this.encaisser(c, null, degats, pertes);
      this.cam.secouer(0.045);
    } else this.eclore(c, c1, c2);
    this.flash.color.set(c1);
    this.flash.position.copy(haut).add(new THREE.Vector3(0, 0.5, 0.3));
    this.flash.intensity = 6;
    this.cercle(p, c1);
    if (degats <= 0) {
      const soin = /récupère(nt)? (\d+)/.exec(e.text);
      const dit = soin ? `+${soin[2]} vie` : court(e.text);
      if (dit) this.mention(c, dit, soin ? 'vert' : 'bleu');
    }
    await this.attendre(0.75);
  }

  private cercle(p: THREE.Vector3, couleur: number): void {
    const m = this.onde.material as THREE.ShaderMaterial;
    this.onde.position.set(p.x, this.y0 + 0.03, p.z);
    this.onde.scale.setScalar(2.2);
    m.uniforms['c']!.value.set(couleur).multiplyScalar(2);
    this.onde.visible = true;
    void this.tween(0.7, (k) => (m.uniforms['k']!.value = k)).then(() => (this.onde.visible = false));
  }

  private eclore(p: Pile, c1: number, c2: number): void {
    p.fig?.eclat(c1, 0.5);
    this.cercle(p.groupe.position, c1);
    this.particules.emettre({ grain: 'magie', en: p.groupe.position.clone().add(new THREE.Vector3(0, 0.1, 0)), nombre: 28, couleur: c1, couleur2: c2, rayon: 0.22, vitesse: 0.15, vers: new THREE.Vector3(0, 0.9, 0), duree: 0.9, taille: 0.09, etale: 0.25 });
  }

  /* ───────────────── Textes flottants ───────────────── */

  private flotter(p: Pile, gros: string, petit: string | null, ton: string): void {
    const e = document.createElement('div');
    e.className = `degats ton-${ton}`;
    const b = document.createElement('b');
    b.textContent = gros;
    e.append(b);
    if (petit) {
      const s = document.createElement('small');
      s.textContent = petit;
      e.append(s);
    }
    this.poserTexte(e, p.groupe.position.clone().add(new THREE.Vector3(0, p.h + 0.1, 0)));
  }

  private mention(p: Pile, t: string, ton: string): void {
    const e = document.createElement('div');
    e.className = `mention ton-${ton}`;
    e.textContent = t;
    this.poserTexte(e, p.groupe.position.clone().add(new THREE.Vector3(0, p.h + 0.28, 0)));
  }

  private poserTexte(e: HTMLElement, p: THREE.Vector3): void {
    const q = this.ecran(p);
    if (!q) return;
    e.style.left = `${q.x}px`;
    e.style.top = `${q.y}px`;
    this.etiquettes.append(e);
    setTimeout(() => e.remove(), 1700);
  }

  ecran(p: THREE.Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    const c = this.moteur.canevas;
    return { x: ((v.x + 1) / 2) * c.clientWidth, y: ((1 - v.y) / 2) * c.clientHeight };
  }

  positionPile(uid: string): { x: number; y: number } | null {
    const p = this.piles.get(uid);
    return p ? this.ecran(p.groupe.position.clone().add(new THREE.Vector3(0, p.h, 0))) : null;
  }

  /* ───────────────── Visée ───────────────── */

  private rayon(x: number, y: number): THREE.Ray {
    const r = this.moteur.canevas.getBoundingClientRect();
    const o = this.camera.position.clone();
    return new THREE.Ray(o, new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1, 0.5).unproject(this.camera).sub(o).normalize());
  }

  private viser(x: number, y: number): THREE.Vector3 | null {
    return this.rayon(x, y).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.y0), new THREE.Vector3());
  }

  private cibler(x: number, y: number): { h: HexCoord | null; u: string | null; p: THREE.Vector3 | null } {
    const ray = this.rayon(x, y);
    const p = this.viser(x, y);
    const h = p ? hexDe(p.x, p.z) : null;
    const t = new THREE.Vector3();
    let u: string | null = null;
    let mieux = Infinity;
    for (const q of this.piles.values()) {
      if (q.morte) continue;
      /* la case d'abord, le corps ensuite */
      if (h && q.hex.col === h.col && q.hex.row === h.row) return { h, u: q.uid, p };
      const c = q.groupe.position;
      const b = new THREE.Box3(new THREE.Vector3(c.x - 0.15, c.y, c.z - 0.12), new THREE.Vector3(c.x + 0.15, c.y + q.h * 0.92, c.z + 0.12));
      const i = ray.intersectBox(b, t);
      if (i && i.distanceTo(ray.origin) < mieux) {
        mieux = i.distanceTo(ray.origin);
        u = q.uid;
      }
    }
    return { h: u ? this.piles.get(u)!.hex : h, u, p };
  }

  /** Met une pile en avant (tour en cours) et une autre sous le curseur. */
  designer(actif: string | null, survol: string | null = null, ennemi = false): void {
    this.activeUid = actif;
    for (const p of this.piles.values()) {
      p.fig?.lisere(p.uid === survol ? (ennemi ? 0xff5030 : 0xbfe0ff) : 0xffc862, p.uid === survol ? 1.1 : p.uid === actif ? 0.75 : 0);
      p.etiquette.classList.toggle('active', p.uid === actif);
    }
  }

  peindre(f: (clef: number, h: HexCoord) => Teinte): void {
    const fosses = new Set(this.combat.obstacles.filter((o) => o.kind === 'fosse').map((o) => hexKey(o.at)));
    this.grille.peindre((k, h) => {
      const t = f(k, h);
      return t === 'rien' && fosses.has(k) ? 'fosse' : t;
    });
  }

  /* ───────────────── Caméra ───────────────── */

  private cadrage(): number {
    const c = this.camera;
    const v = Math.tan((c.fov * Math.PI) / 360);
    const l = this.portrait ? 12.2 * RANG : 16.6 * PAS;
    const p = this.portrait ? 16 * PAS : 11.6 * RANG;
    return THREE.MathUtils.clamp(Math.max(l / 2 / (v * c.aspect), (p * 0.8) / 2 / (v * (this.bas ? 0.72 : 0.8))) + 0.6, 6, 15);
  }

  /** Ouverture : on survole les deux armées, puis on prend du champ. */
  async ouverture(): Promise<void> {
    const r = this.cadrage();
    this.cam.placer(CX - 2.4, CZ + 0.4, 4.6);
    const repos = this.cam.incl[0];
    this.cam.incl[0] = 0.3;
    await this.cam.voler(CX + 2.2, CZ + 0.4, 4.8, 1.5);
    this.cam.incl[0] = repos;
    await this.cam.voler(CX, CZ + (this.portrait ? 0 : 0.25), r, 1.1);
  }

  recadrer(): void {
    this.cam.placer(CX, CZ + (this.portrait ? 0 : 0.25), this.cadrage());
  }

  async victoire(camp: 0 | 1): Promise<void> {
    const g = livingUnits(this.combat, camp);
    for (const u of g) void this.piles.get(u.uid)?.fig?.jouer('joie');
    this.grille.mesh.visible = false;
    const p = g[0] ? centreHex(g[0].at) : new THREE.Vector3(CX, 0, CZ);
    await this.cam.voler(p.x, p.z, 4.6, 1.4);
  }

  taille(l: number, h: number): void {
    const portrait = l / h < 0.8;
    this.bas = !portrait && h <= 480;
    this.camera.fov = portrait ? 38 : 30;
    this.camera.updateProjectionMatrix();
    this.particules.taille(this.moteur.rendu.domElement.height, this.camera.fov);
    if (portrait !== this.portrait) {
      this.portrait = portrait;
      this.cam.azimutBase(portrait ? -Math.PI / 2 : 0);
      this.cam.incl = portrait ? [0.62, 1.02] : [0.52, 0.86];
      this.cam.dresse = portrait ? 0.3 : 0;
      for (const p of this.piles.values()) p.fig?.regarder(p.camp === 0);
    }
    /* en portrait, les ordres occupent le bas de l'écran : le champ remonte d'autant */
    if (portrait) this.camera.setViewOffset(l, h, 0, h * 0.05, l, h);
    /* téléphone couché : l'ordre de passage mange le haut, les ordres sont sur le côté */
    else if (this.bas) this.camera.setViewOffset(l, h, 0, -h * 0.03, l, h);
    else this.camera.clearViewOffset();
    this.cam.max = this.cadrage() * 1.15;
    this.recadrer();
  }

  animer(dt0: number, temps: number): void {
    let dt = dt0;
    if (this.ralenti > 0) {
      this.ralenti -= dt0;
      dt = dt0 * 0.12;
    }
    for (const t of [...this.taches]) if (!t(dt)) this.taches.delete(t);
    this.cam.animer(dt0, temps);
    if (this.cam.azimut !== this.tournee || ++this.battement % 30 === 0) {
      this.tournee = this.cam.azimut;
      faireFace(this.scene);
    }
    const e = this.moteur.post.etalonnage;
    e.exposition = this.ambiance.exposition * 0.9;
    e.foyer = this.cam.recul;
    this.ambiance.portee = 8.5;
    this.ambiance.suivre(this.cam.cible);
    this.terrain.ajuster(this.cam.cible, this.cam.recul);
    this.foret.ajuster(this.cam.cible, this.cam.recul);
    this.grille.animer(dt0);
    this.flash.intensity *= Math.exp(-dt0 * 6);
    for (const f of this.heros) f?.animer(dt);
    for (const p of this.piles.values()) {
      if (!p.groupe.visible) continue;
      let d = p.capVoulu - p.cap;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      p.cap += d * Math.min(1, dt * 11);
      if (p.fig) {
        p.fig.orienter(p.cap);
        p.fig.animer(dt * this.vitesse);
      }
      if (p.morte) continue;
      const c = p.groupe.position;
      const q = this.ecran(new THREE.Vector3(c.x + (this.portrait ? 0 : p.camp === 0 ? 0.13 : -0.13), c.y, c.z + (this.portrait ? 0 : 0.15)));
      if (q) p.etiquette.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    this.particules.envoyer();
  }

  liberer(): void {
    this.libere = true;
    this.debranche();
    for (const p of this.piles.values()) p.fig?.liberer();
    for (const f of this.heros) f?.liberer();
    this.etiquettes.remove();
    this.terrain.liberer();
    this.foret.liberer();
    this.particules.liberer();
    this.ambiance.liberer();
    this.taches.clear();
  }
}

export function nomCreature(id: string): string {
  return creatureDef(id).name;
}
