/** La carte d'aventure : le pays, ses lieux, ses héros, et ce qui s'y passe. */
import * as THREE from 'three';
import { chebyshev, estGrandeQuete, isPassableIndex, REGIONS, sameCoord, visionOf } from '@auvergne/engine';
import type { EtatDuLieu, GameState, HeroInstance, HeroUid, MapCoord, MapObject, ObjectUid, PlayerId, TownUid, WorldMap } from '@auvergne/engine';
import { clartesDeLave, JOUR, laveDe, Nappe, puitsDeJour, SOUFFLES } from './antre.js';
import { CameraStrategie, brancherGestes } from './camera.js';
import { Chantiers, fondre, oublier } from './chantier.js';
import { aspectDe } from './cites.js';
import { Effets } from './effets.js';
import { Etendards } from './etendards.js';
import { chargerFeuillage, uPercee, Vegetation } from './foret.js';
import { lieu, type Lieu } from './lieux.js';
import { hauteurPassage } from './ponts.js';
import { construireRelief, TUILE, type Relief, type Socle } from './relief.js';
import { PASSAGE, RAMASSES, Seuils } from './seuils.js';
import type { CleEffet } from '../landing/audio-bridge.js';
import { allure, dureeMarche } from '../logique/rythme.js';
import { Parchemin } from './feuilles.js';
import { Signes } from './signes.js';
import { Monuments, placesDe } from './monuments.js';
import { eteinte, glisser, Pays } from './pays.js';
import { peindreMini } from './parchemin.js';
import { chargerSols, Terrain } from './terrain.js';
import { Ambiance } from '../rendu/ambiance.js';
import { vetir, type FicheBatie } from '../rendu/batisse.js';
import { cavalier, morphologie } from '../rendu/bestiaire.js';
import { communs, faireFace, habiller, vue } from '../rendu/communs.js';
import { Assise } from '../rendu/assise.js';
import { enEtoffe, teindre } from '../rendu/etoffes.js';
import { Cavalier } from '../rendu/cavalier.js';
import { Creature } from '../rendu/creature.js';
import { PIXEL, type Personnage, type Troupe } from '../rendu/figurine.js';
import { exemplaire } from '../rendu/modeles.js';
import type { Moteur, Tableau } from '../rendu/moteur.js';
import { Particules, type Emission } from '../rendu/particules.js';
import { Butin, cadre, Enceinte, Guet } from './butin.js';
import { curseur } from './curseurs.js';
import { Lueurs, rangDe, TONS, type Promis } from './lueurs.js';
import { Pastilles, type Pastille, type Signe } from './pastilles.js';
import { PAVOISABLE } from './pavois.js';
import { Trace, type Etape } from './trace.js';
import type { PostTraitement } from '../rendu/post.js';
import { LIN, blasonDe, rangDuBlason } from '../ui/blason.js';

export interface Cible {
  case: MapCoord;
  objet: MapObject | null;
  heros: HeroInstance | null;
}

/** Où l'on a touché la carte. */
export interface Touche {
  readonly x: number;
  readonly y: number;
  readonly doigt: boolean;
}

export interface EvenementsCarte {
  /** où, à l'écran, et si c'était du doigt */
  clic?(c: Cible, bouton: number, ou: Touche): void;
  survol?(c: Cible | null, x: number, y: number): void;
  pas?(h: HeroUid, terrain: number): void;
  bruit?(b: CleEffet): void;
  /** un héros touche un lieu, à ce point du pays */
  touche?(o: ObjectUid, en: THREE.Vector3): void;
}

export interface Marche {
  suivre: boolean;
  rapide?: number;
  /** la partie telle qu'elle est après cette marche, et les lieux que le héros y a visités */
  apres?: GameState;
  visites?: ReadonlySet<ObjectUid>;
}

/** Ce qu'un lieu occupe, pour le doigt qui le touche. */
const envergure = (l: Lieu): number => l.pieces.reduce((m, p) => Math.max(m, (p.h ? p.t * 0.7 : p.t) + Math.abs(p.x ?? 0)), 0.9);

/** Ce qui garde sa taille quoi qu'il arrive : une troupe, un tas, ce qu'on ramasse. */
const ENTIERS: ReadonlySet<MapObject['kind']> = new Set(['garde', 'ressource', 'coffre', 'artefact', 'caravane', 'obstacle']);

/**
 * De combien chaque lieu se resserre pour ne pas mordre sur son voisin : deux lieux qu'on ne distingue pas n'en font
 * qu'un à l'œil. Sur les cartes neuves, tous ont leur place et presque rien ne change.
 */
export function gabarits(objets: readonly MapObject[]): ReadonlyMap<ObjectUid, number> {
  const l = objets.filter((o) => o.kind !== 'obstacle').map((o) => ({ o, c: SceneAventure.centre(o), t: ENTIERS.has(o.kind) ? 0.9 : o.kind === 'ville' ? 3.4 : envergure(lieu(o, 'granit')) }));
  const par = new Map<number, typeof l>();
  const clef = (x: number, z: number): number => Math.floor(x / 4) * 4096 + Math.floor(z / 4);
  for (const x of l) (par.get(clef(x.c.x, x.c.z)) ?? par.set(clef(x.c.x, x.c.z), []).get(clef(x.c.x, x.c.z))!).push(x);
  const k = new Map<ObjectUid, number>();
  for (const a of l) {
    if (ENTIERS.has(a.o.kind)) continue;
    let mieux = 1;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const b of par.get(clef(a.c.x + i * 4, a.c.z + j * 4)) ?? []) if (b !== a) mieux = Math.min(mieux, Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z) / ((a.t + b.t) / 2));
    if (mieux < 0.97) k.set(a.o.uid, Math.max(a.o.kind === 'ville' ? 0.84 : a.o.kind === 'village' ? 0.8 : 0.72, mieux));
  }
  return k;
}

/** Le signe qu'un lieu porte à son pied, quand on n'y a rien à faire aujourd'hui. Chez soi, le drapeau suffit. */
function signeDe(e: EtatDuLieu | null | undefined, moi: PlayerId | null): Signe | null {
  if (!e || e.de === moi) return null;
  if (e.statut === 'fait') return 'coche';
  if (e.statut === 'revient') return 'sablier';
  return e.statut === 'empeche' && e.motif && FERMES.has(e.motif.quoi) ? 'cadenas' : null;
}
/** ce qui manque ne s'achète pas : la porte est fermée, et le restera un moment */
const FERMES: ReadonlySet<string> = new Set(['sceaux', 'laissez_passer', 'carte', 'niveau', 'ressource', 'treve']);

/** Les laissez-passer ont leur couleur : le bureau qui le donne et le dépôt qui l'attend portent la même étoffe. */
const PASSES: Readonly<Record<string, string>> = { grenat: '#a3265c', azur: '#2f7fd0', sinople: '#3f9a46' };
/** ce qui n'appartient jamais à personne : une étoffe de lin gris, que l'on ne prend pas pour une bannière */
const PAILLE = '#b3a894';
const champDe = (maitre: string | null): string => (maitre ? blasonDe(maitre).champ : LIN);
function etoffeDe(o: MapObject, maitre: PlayerId | null): string | null {
  if (PAVOISABLE.has(o.kind)) return champDe(maitre);
  if (o.kind === 'tente_clef' || o.kind === 'garde_frontiere') return PASSES[String(o.data['couleur'] ?? 'grenat')] ?? PAILLE;
  return PAILLE;
}

interface Pose {
  objet: MapObject;
  lieu: Lieu;
  groupe: THREE.Group;
  figurine: Troupe | null;
  assise?: Assise;
  /** ce qui se ramasse porte un trait clair et son cercle au sol */
  butin?: Butin;
  guet?: Guet | undefined;
  /** un lieu qui se capture porte à son pied la couleur de qui le tient */
  enceinte?: { a: Enceinte; de: string | null } | undefined;
  taille: number;
  /** de combien il se resserre auprès d'un voisin */
  gabarit: number;
  /** la tenue qu'il porte : ses couleurs changent quand on y est passé */
  tenue: string;
  clef: string;
  /** place de son drapeau, à qui il est, et jusqu'où il est hissé */
  rang: number;
  maitre: string | null;
  leve: number;
  /** d'où sort sa fumée */
  fumee: THREE.Vector3 | null;
}

interface Depart {
  o: MapObject;
  groupe: THREE.Group;
  t: number;
  duree: number;
  y: number;
}

interface Jeton {
  groupe: THREE.Group;
  fig: Personnage | null;
  assise: Assise;
  at: MapCoord | null;
  /** la case d'où il vient : un gardien, on l'aborde de ce côté-là */
  de?: MapCoord | null;
  pos: THREE.Vector3;
  cap: number;
  enMarche: boolean;
  /** celle de sa maison, éclaircie pour se lire en filet */
  couleur: THREE.Color;
}

const HAUT = new THREE.Vector3(0, 1, 0);
/** le cercle des compagnies qui barrent la route : brique sourde, le rouge vif est à celles qui attaquent */
const HOSTILE = new THREE.Color(0x9a3a1c);
const [MAT, PT, ECH, TON] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
const HEROS_MAX = 64;
const BIAIS = new THREE.Quaternion().setFromAxisAngle(HAUT, 0.35);
/** Ce qu'on ramasse en passant : une case libre suffit. */
const MENUS: ReadonlySet<MapObject['kind']> = new Set(['ressource', 'garde', 'coffre', 'artefact', 'caravane']);
/** Ce que chaque lieu éclaire : force, rayon en cases. */
const FOYERS: Partial<Record<MapObject['kind'], readonly [number, number]>> = { ville: [1, 2.6], village: [0.8, 1.9], auberge: [0.9, 1.6], maison_tresor: [0.9, 2], demeure: [0.5, 1.3], moulin: [0.45, 1.2], mine: [0.4, 1.2], temple: [0.5, 1.3], sanctuaire: [0.45, 1.1], ecole: [0.5, 1.2], marche_noir: [0.6, 1.2], belvedere: [0.4, 1.2], cartographe: [0.5, 1.1], garde_frontiere: [0.6, 1.2], tente_clef: [0.6, 1.2], banque: [0.25, 1], caravane: [0.4, 0.9], sceau: [0.35, 1.1] };
/** Où le héros s'arrête, depuis le centre du lieu : à côté de l'entrée, jamais devant ; derrière ce qu'il ramasse, face à qui garde. */
const HALTES: Partial<Record<MapObject['kind'], readonly [number, number]>> = { ville: [1.5, 1.9], village: [1.2, 1.35], maison_tresor: [1.15, 1.05], coffre: [0.68, -0.4], artefact: [0.68, -0.4], garde: [1, 0.1] };
/** Faute de mieux, tout autour de l'entrée : devant d'abord, derrière en dernier. */
const VOISINES: readonly (readonly [number, number])[] = [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, -1]];

/** Ce que soulèvent les sabots, terrain par terrain (indices du moteur). */
type Foulee = Omit<Emission, 'en'>;
const terre = (couleur: number, nombre = 7): Foulee => ({ grain: 'poussiere', nombre, couleur, duree: 0.9, taille: 0.34 });
const brins = (couleur: number, couleur2: number): Foulee => ({ grain: 'feuille', nombre: 9, couleur, couleur2, vitesse: 0.9, gravite: -3.2, duree: 0.75, taille: 0.062 });
const SOLS: Readonly<Record<number, readonly Foulee[]>> = {
  0: [terre(0xb8ad98, 4), { grain: 'etincelle', nombre: 5, couleur: 0xffa040, vitesse: 1.1, gravite: -4, duree: 0.35, taille: 0.05 }],
  1: [terre(0xb08e5c)],
  2: [brins(0x7d9a3c, 0xb0b860), terre(0x9a8a58, 4)],
  3: [brins(0x9a6a2c, 0x6d7a34), terre(0x7a6444, 4)],
  4: [terre(0x9c948a)],
  5: [
    { grain: 'eau', nombre: 14, couleur: 0xcfe4ee, vitesse: 0.8, gravite: -4.5, duree: 0.5, taille: 0.09 },
    { grain: 'etincelle', nombre: 16, couleur: 0x4f7488, couleur2: 0x8fb4c4, vitesse: 1, gravite: -5.5, duree: 0.55, taille: 0.055 },
  ],
  6: [terre(0xb4aea4, 5)],
  7: [terre(0xa8895c, 3)],
  9: [brins(0x9a5f86, 0x8a8a4c), terre(0x8a7460, 4)],
};
const NEIGE: readonly Foulee[] = [terre(0xeef4fa, 9), { grain: 'etincelle', nombre: 8, couleur: 0x8fa4b8, vitesse: 0.9, gravite: -4, duree: 0.5, taille: 0.05 }];

/** Drap d'étendard, brodé aux armes de la maison : il ondule sous le vent. */
function matiereDrap(): THREE.MeshStandardMaterial {
  return enEtoffe(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), {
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
  private readonly lueurs: Lueurs;
  private lueursSales = true;
  private prochainesLueurs = 0;
  /** points d'image par point d'écran */
  private pixels = 1;
  evenements: EvenementsCarte = {};
  actif = true;
  /** on presse le pas (un clic pendant la marche) */
  private presse = 1;
  private readonly effets: Effets;
  private readonly seuils: Seuils;
  private readonly chantiers: Chantiers;
  /** ce que les héros emportent, et ce qui tombe : plus un lieu, mais encore un spectacle */
  private readonly departs = new Set<Depart>();
  private readonly mourants = new Set<Troupe>();
  /** ceux qui s'effacent une fois à terre, et ce qu'on en voit encore */
  private readonly effaces = new Map<Troupe, number>();
  private readonly hissages = new Set<Pose>();

  private tournee = 0;
  private battement = 0;
  private readonly poses = new Map<ObjectUid, Pose>();
  private readonly jetons = new Map<HeroUid, Jeton>();
  private readonly parCase = new Map<number, ObjectUid>();
  private drapeaux!: { mats: THREE.InstancedMesh; draps: THREE.InstancedMesh; etoffes: THREE.InstancedBufferAttribute };
  private readonly brumeCible: Uint8Array;
  private readonly brumeVal: Float32Array;
  private readonly brumeTex: THREE.DataTexture;
  private brumeReste = 0;
  /** chaque héros porte l'étendard de sa maison, planté à sa selle : on le voit de loin, et il dit à qui l'on a affaire */
  private readonly etendards = new Etendards(HEROS_MAX);
  private readonly trace: Trace;
  private readonly pastilles: Pastilles;
  private readonly serres: ReadonlyMap<ObjectUid, number>;
  /** ce que chaque lieu vaut encore pour le héros qu'on mène */
  private etats: ReadonlyMap<ObjectUid, EtatDuLieu> = new Map();
  private selection: HeroUid | null = null;
  /** l'heure où la course du soleil s'arrêtera : celle qu'il est, une fois la marche finie */
  heureVoulue = 0.2;
  private etat: GameState | null = null;
  private vu: PlayerId | null = null;
  private debranche: () => void;
  private survole: Pose | null = null;
  private prochaineFumee = 0;
  private readonly parchemin: Parchemin;
  /** les tuiles du pays qui peuvent se voir : celles où l'on a mis le pied, et une d'avance tout autour */
  private readonly ouvertes: Uint8Array;
  /** le Pays d'En-Bas : ni jour, ni nuit, ni pluie */
  private readonly antre: boolean;
  /** les lanternes, que l'on baisse d'un jour à l'autre faute de voir le soleil se coucher */
  private veille = 1;
  private veilleVoulue = 1;
  private readonly regardee = new THREE.Vector3(Infinity);
  private readonly lumierePays = eteinte();
  private readonly ombres = new THREE.Color();
  private readonly lumieres = new THREE.Color();
  private porteeTex: THREE.DataTexture;
  private readonly pluie: THREE.LineSegments;

  private constructor(
    readonly moteur: Moteur,
    readonly monde: WorldMap,
    readonly relief: Relief,
    readonly terrain: Terrain,
    private readonly foret: Vegetation,
    private readonly pays: Pays,
    private readonly monuments: Monuments,
    private readonly signes: Signes,
  ) {
    const sol = (x: number, z: number): number => relief.hauteur(x, z);
    this.cam = new CameraStrategie(32, { x0: 1, x1: monde.cols - 1, z0: 1, z1: monde.rows - 1 }, sol);
    this.camera = this.cam.camera;
    this.antre = monde.dessous === 0;
    this.ambiance = new Ambiance(moteur.rendu, this.scene, moteur.qualite.ombres);
    this.ambiance.antre = this.antre;
    this.parchemin = new Parchemin(monde, relief, moteur.rendu, moteur.qualite.texturesFines ? 20 : 15, moteur.qualite.anisotropie);
    this.ouvertes = new Uint8Array(Math.ceil(monde.cols / TUILE) * Math.ceil(monde.rows / TUILE));
    this.scene.add(terrain.groupe, foret.groupe, monuments.groupe, signes.groupe, this.parchemin.groupe);
    this.particules = new Particules(2600, moteur.qualite.particules);
    this.lueurs = new Lueurs(monde.objects.length + 40);
    this.serres = gabarits(monde.objects);
    this.pastilles = new Pastilles(monde.objects.length, 0.42, [13, 22]);
    this.scene.add(this.particules.points, this.lueurs.points, this.pastilles.points);
    this.effets = new Effets(this.scene);
    this.seuils = new Seuils(this.effets, this.particules, (b) => this.evenements.bruit?.(b));
    this.chantiers = new Chantiers(this.effets, this.particules, (p, r, n) => this.seuils.poussiere(p, r, n), (b) => this.evenements.bruit?.(b));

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
    this.foyers = new Nappe(monde.cols, monde.rows);

    /* repères de sélection */
    this.scene.add(this.etendards.groupe);

    this.trace = new Trace(2 * (monde.cols + monde.rows), (x, z) => this.hauteurMarche(x, z));
    this.scene.add(this.trace.groupe);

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
        clic: (x, y, b, doigt) => {
          const c = this.cibler(x, y);
          if (c) this.evenements.clic?.(c, b, { x, y, doigt });
        },
        /* le doigt qui insiste demande ce que c'est, comme le bouton droit */
        appuyer: (x, y) => {
          const c = this.cibler(x, y);
          if (c) this.evenements.clic?.(c, 2, { x, y, doigt: true });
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
    const socles = monde.objects.flatMap((o): Socle[] => {
      const c = SceneAventure.centre(o);
      /* le terre-plein d'une cité porte aussi son anneau : une falaise voisine ne le coupe plus */
      if (o.kind === 'ville') return [{ col: c.x, row: c.z, r: 2.6 }];
      if (o.kind === 'village') return [{ col: c.x, row: c.z, r: 1.95 }];
      if (o.kind === 'maison_tresor') return [{ col: c.x, row: c.z, r: 1.35, aire: 1.7 }];
      return o.kind === 'ressource' || o.kind === 'garde' ? [] : [{ col: c.x, row: c.z, r: 0.7, ...(MENUS.has(o.kind) ? {} : { aire: envergure(lieu(o, 'granit')) * 0.62 + 0.3 }) }];
    });
    const libres = new Set<number>();
    for (const o of monde.objects) {
      if (o.kind === 'obstacle') continue;
      /* Un lieu se voit de loin ou n'existe pas : les plus grands ont leur clairière, tous ont une
         rangée libre du côté de la caméra, là où un sapin les cacherait. */
      const r = o.kind === 'ville' || estGrandeQuete(o) ? 2 : 1;
      const devant = r + (MENUS.has(o.kind) ? 0 : 1);
      for (const f of [...o.footprint, o.entrance])
        for (let a = -r; a <= devant; a++)
          for (let b = -r; b <= r; b++) {
            const [c, l] = [f.col + b, f.row + a];
            if (c >= 0 && l >= 0 && c < monde.cols && l < monde.rows) libres.add(l * monde.cols + c);
          }
    }
    /* ni hautes herbes ni buissons au pied d'un lieu ou d'un butin, moins encore du côté d'où on le regarde */
    const pieds = new Map<number, { x: number; z: number; r: number }>();
    for (const o of monde.objects)
      if (o.kind !== 'obstacle') {
        const c = SceneAventure.centre(o);
        pieds.set(Math.floor(c.z) * monde.cols + Math.floor(c.x), { x: c.x, z: c.z, r: ENTIERS.has(o.kind) ? 0.8 : Math.min(1.9, envergure(lieu(o, 'granit')) * 0.5 + 0.35) });
      }
    const auPied = (x: number, z: number): boolean => {
      for (let r = Math.floor(z) - 2; r <= Math.floor(z) + 2; r++)
        for (let c = Math.floor(x) - 2; c <= Math.floor(x) + 2; c++) {
          const p = pieds.get(r * monde.cols + c);
          if (p && Math.hypot((x - p.x) / p.r, (z - p.z - 0.2) / (p.r + 0.15)) < 1) return true;
        }
      return false;
    };
    const places = placesDe(monde);
    for (const p of places) {
      socles.push({ col: p.col + p.large / 2, row: p.row + p.profond / 2, r: Math.max(p.large, p.profond) / 2 });
      for (let i = 0; i < p.large * p.profond; i++) libres.add((p.row + Math.floor(i / p.large)) * monde.cols + p.col + (i % p.large));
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
    const pays = new Pays(monde);
    const foret = new Vegetation(monde, relief, moteur.qualite, feuilles, libres, auPied, pays);
    avance(0.75);
    const s = new SceneAventure(moteur, monde, relief, new Terrain(relief, sols, pays, monde.dessous === 0 ? laveDe(monde) : undefined), foret, pays, new Monuments(places, relief), new Signes(monde, relief, pays, libres));
    await s.poserDrapeaux();
    avance(0.8);
    return s;
  }

  private mini: HTMLCanvasElement | null = null;
  /** la carte ancienne en petit : elle ne se peint que si une mini-carte la montre */
  get miniParchemin(): HTMLCanvasElement {
    return (this.mini ??= peindreMini(this.monde, this.relief));
  }

  activer(post: PostTraitement): void {
    communs.uCarteBrume.value = this.brumeTex;
    communs.uFoyers.value = this.foyers.texture;
    communs.uCarteTaille.value.set(this.monde.cols, this.monde.rows);
    communs.uAirPortee.value = 95;
    Object.assign(post.etalonnage, { saturation: 1.1, contraste: 1.05, halo: 0.5, vignette: 0.32, maquette: 0.65, peinture: 0, occlusion: true });
    this.ambiance.appliquer();
  }

  private repetes: { g: THREE.Object3D; vu: boolean }[] = [];
  /** Un lieu de chaque sorte monte d'avance, même caché par la brume : on les découvrira sans que la marche trébuche. */
  repeter(debut: boolean): THREE.Object3D[] {
    if (debut) {
      const formes = new Set<THREE.BufferGeometry>();
      this.repetes = [...this.poses.values()]
        .filter((p) => {
          const n = formes.size;
          p.groupe.traverse((o) => void ((o as THREE.Mesh).isMesh && formes.add((o as THREE.Mesh).geometry)));
          return formes.size > n;
        })
        .map((p) => ({ g: p.groupe, vu: p.groupe.visible }));
    }
    for (const { g, vu } of this.repetes) this.montrerLieu(g, debut || vu);
    return this.repetes.map((r) => r.g);
  }

  /** Un lieu qu'on ne voit pas quitte la scène : ils sont des centaines, et chacun s'y calcule à chaque image. */
  private montrerLieu(g: THREE.Object3D, vu: boolean): void {
    g.visible = vu;
    if (!vu) g.removeFromParent();
    else if (!g.parent) {
      faireFace(g);
      this.scene.add(g);
    }
  }

  /* ───────────────── Géométrie ───────────────── */

  static centre(o: MapObject): THREE.Vector3 {
    /* une cité se dessine autour de sa porte, au milieu du bord bas : on entre là où l'on voit l'entrée, sur toutes les cartes */
    if (o.kind === 'ville' || o.kind === 'village') return new THREE.Vector3(o.entrance.col + 0.5, 0, o.entrance.row - (o.kind === 'ville' ? 0.5 : 0));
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
    return hauteurPassage(this.relief, x, z);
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
    /* un cavalier se touche partout où on le voit, drapeau compris, et un doigt est plus large qu'un cheval */
    const bord = this.moteur.canevas.getBoundingClientRect();
    const ici = new THREE.Vector2(x - bord.left, y - bord.top);
    for (const [uid, j] of this.jetons) {
      if (!j.groupe.visible) continue;
      const c = j.groupe.position;
      let d = essai(c, 0.4, 1.2);
      const vu = this.etendards.silhouette(uid);
      /* celui qu'on mène ne prend que sa case : sinon son drapeau gênerait ses propres pas */
      if (d === Infinity && vu && uid !== this.selection && c.distanceTo(this.cam.cible) < 60) {
        const [a, b, f] = [c, vu.tete, vu.drap].map((q) => this.surEcran(q));
        if (a && b && f) {
          const large = Math.max(16, a.distanceTo(b) * 0.42);
          const t = THREE.MathUtils.clamp(ici.clone().sub(a).dot(b.clone().sub(a)) / Math.max(1, a.distanceToSquared(b)), 0, 1);
          if (ici.distanceTo(a.clone().lerp(b, t)) < large || ici.distanceTo(f) < Math.max(12, large * 0.7)) d = c.distanceTo(ray.origin) - 0.4;
        }
      }
      if (d < mieux) {
        mieux = d;
        heros = e.heroes[uid] ?? null;
      }
    }
    for (const q of this.poses.values()) {
      if (!q.groupe.visible) continue;
      const c = q.groupe.position;
      if (Math.abs(c.x - this.cam.cible.x) > 60 || Math.abs(c.z - this.cam.cible.z) > 60) continue;
      /* une cité déborde de tours : le doigt n'y prend que son emprise, sinon elle avale la source et l'auberge d'à côté */
      const d = essai(c, Math.min(q.taille * 0.42, q.objet.data.townUid ? 1.05 : Infinity), q.lieu.haut * q.gabarit * 0.85);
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
    const lieu = uid && this.poses.get(uid)?.groupe.visible ? (e.objects[uid] ?? null) : null;
    /* toucher les murs d'un lieu, c'est vouloir y entrer : on vise sa porte, jamais la pierre, où aucun chemin ne mène */
    return { case: lieu && !h && lieu.kind !== 'obstacle' ? lieu.entrance : c, objet: lieu, heros: h };
  }

  /** Le même, mesuré depuis le coin de la carte. */
  private surEcran(p: THREE.Vector3): THREE.Vector2 | null {
    const v = p.clone().project(this.camera);
    const { width, height } = this.moteur.canevas.getBoundingClientRect();
    return v.z > 1 ? null : new THREE.Vector2(((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height);
  }

  /** Position écran d'un point du monde, ou null s'il est derrière la caméra. */
  ecran(p: THREE.Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    const r = this.moteur.canevas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top };
  }

  /** Les lieux que l'on a sous les yeux, et où finit leur toit à l'écran. */
  enVue(): { uid: ObjectUid; x: number; y: number }[] {
    const r = this.moteur.canevas.getBoundingClientRect();
    const l: { uid: ObjectUid; x: number; y: number }[] = [];
    for (const [uid, p] of this.poses) {
      if (!p.groupe.visible) continue;
      const v = PT.copy(p.groupe.position);
      v.y += p.lieu.haut * p.gabarit * 0.9 + 0.15;
      v.project(this.camera);
      if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) l.push({ uid, x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top });
    }
    return l;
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
      if (o.spent && RAMASSES.has(o.kind)) continue;
      presents.add(o.uid);
      for (const c of o.kind === 'garde' ? [o.at] : [...o.footprint, o.entrance]) this.parCase.set(c.row * this.monde.cols + c.col, o.uid);
      this.poserObjet(g, o, immediat);
    }
    for (const [uid, p] of this.poses) if (!presents.has(uid)) this.retirer(uid, p, !immediat);
    this.synchroniserHeros(g, vu);
    this.majDrapeaux(g, immediat || change);
    this.lueursSales = true;
    this.majFoyers();
    this.ambiance.meteo = g.weather.current;
    this.pluie.visible = g.weather.current === 'pluie' || g.weather.current === 'givre';
    this.ambiance.appliquer();
  }

  private readonly foyers: Nappe;
  private clefFoyers = '';
  /** combien de plantes et de lanternes ont déjà versé leur lumière ; -1 : la lave et les remontées attendent */
  private readonly peintes = [-1, 0];
  private prochainFond = 0;

  /** Ce que la terre d'En-Bas éclaire d'elle-même ; les plantes n'y entrent qu'à mesure qu'elles poussent. */
  private majFond(temps: number): void {
    if (!this.antre || temps < this.prochainFond) return;
    this.prochainFond = temps + 0.25;
    let neuf = false;
    if (this.peintes[0]! < 0) {
      this.peintes[0] = 0;
      neuf = true;
      for (const c of clartesDeLave(this.monde)) this.foyers.garder(c);
      for (const { objet, groupe } of this.poses.values()) if (objet.data['portail']) this.foyers.garder({ x: groupe.position.x, z: groupe.position.z, force: 1, rayon: 2.6, teinte: JOUR });
    }
    for (const [i, l] of [this.foret.clartes, this.signes.clartes].entries())
      for (; this.peintes[i]! < l.length; this.peintes[i]!++, neuf = true) this.foyers.garder(l[this.peintes[i]!]!);
    if (!neuf) return;
    this.clefFoyers = '-';
    this.majFoyers();
  }

  /** Une nappe de lumière chaude autour de chaque lieu habité et connu : la nuit, les fenêtres éclairent le pays. */
  private majFoyers(): void {
    const { cols } = this.monde;
    const connue = (x: number, z: number): boolean => this.brumeCible[(Math.floor(z) * cols + Math.floor(x)) * 2]! > 0;
    const l = [
      ...[...this.poses.values()].flatMap((p) => {
        const { x, z } = p.groupe.position;
        const f = p.lieu.foyer ?? [0, 0.35];
        const [force, rayon] = FOYERS[p.objet.kind] ?? [0, 0];
        return force && connue(x, z) ? [{ clef: String(p.objet.uid), x: x + f[0], z: z + f[1], force, rayon }] : [];
      }),
      ...this.monuments.feux.filter((f) => connue(f.x, f.z)).map((f) => ({ ...f, force: 0.6, rayon: 2 })),
    ];
    const clef = l.map((p) => p.clef).join();
    if (clef === this.clefFoyers) return;
    this.clefFoyers = clef;
    this.foyers.peindre(l);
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
      this.regardee.setScalar(Infinity);
    } else if (neuf) this.brumeReste = 1.6;
    if (immediat || neuf) this.ouvrir();
  }

  /** Dit au pays ce qui peut s'en voir : il ne se construit qu'une tuile en avant des héros. */
  private ouvrir(): void {
    const { cols, rows } = this.monde;
    const large = Math.ceil(cols / TUILE);
    const haut = Math.ceil(rows / TUILE);
    this.ouvertes.fill(0);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        if (!this.brumeCible[(row * cols + col) * 2]) continue;
        const [x, z] = [Math.floor(col / TUILE), Math.floor(row / TUILE)];
        for (let b = Math.max(0, z - 1); b <= Math.min(haut - 1, z + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(large - 1, x + 1); a++) this.ouvertes[b * large + a] = 1;
        col = (x + 1) * TUILE - 1;
      }
    this.parchemin.explorer(this.brumeCible, this.brumeVal);
  }

  /** En marche, le pays se découvre à mesure qu'on avance : jamais un cavalier sous le parchemin. */
  private decouvrir(at: MapCoord, fog: Uint8Array, rayon: number): void {
    const { cols, rows } = this.monde;
    for (let row = Math.max(0, at.row - rayon); row <= Math.min(rows - 1, at.row + rayon); row++)
      for (let col = Math.max(0, at.col - rayon); col <= Math.min(cols - 1, at.col + rayon); col++) {
        const i = row * cols + col;
        if (!fog[i] || Math.hypot(col - at.col, row - at.row) > rayon + 0.5) continue;
        if (!this.brumeCible[i * 2]) this.brumeReste = 1.6;
        this.brumeCible[i * 2] = this.brumeCible[i * 2 + 1] = 255;
      }
    this.ouvrir();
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
    if (this.brumeReste <= 0) this.parchemin.explorer(this.brumeCible, this.brumeVal);
  }

  private poserObjet(g: GameState, o: MapObject, immediat: boolean): void {
    const ville = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
    const garde = !ville ? [...(o.guard ?? [])].sort((a, b) => Number(b.creature.match(/t(\d)/)?.[1] ?? 0) - Number(a.creature.match(/t(\d)/)?.[1] ?? 0))[0]?.creature : null;
    const cite = ville && lieu(o, ville.faction, ville.built);
    const clef = `${o.kind}|${cite ? `${ville.faction} ${aspectDe(cite)}` : ''}|${garde ?? ''}`;
    const deja = this.poses.get(o.uid);
    if (deja && deja.clef === clef) {
      deja.objet = o;
      return;
    }
    /* la cité a grandi : on la rebâtit sur place ; chez soi, le nouvel ouvrage sort de terre */
    if (deja && cite) {
      const avant = deja.clef.split(' ')[0] === clef.split(' ')[0] ? deja.lieu.pieces : null;
      Object.assign(deja, { objet: o, lieu: cite, clef, taille: envergure(cite) * deja.gabarit });
      this.batir(deja, !immediat && ville.owner === this.vu ? avant : null);
      return;
    }
    /* le lieu reste, sa garde tombe */
    if (deja && !garde && deja.clef.startsWith(clef)) {
      if (deja.figurine && !immediat && deja.groupe.visible) this.abattre(deja.figurine);
      else deja.figurine?.liberer();
      deja.assise?.liberer();
      delete deja.assise;
      deja.figurine = null;
      deja.clef = clef;
      deja.objet = o;
      return;
    }
    if (deja) this.retirer(o.uid, deja, false);
    const l = cite ?? lieu(o, 'granit');
    const groupe = new THREE.Group();
    const c = SceneAventure.centre(o);
    groupe.position.set(c.x, this.relief.hauteur(c.x, c.z), c.z);
    groupe.visible = false;
    const taille = envergure(l);
    const gabarit = this.serres.get(o.uid) ?? 1;
    const pose: Pose = { objet: o, lieu: l, groupe, figurine: null, taille: taille * gabarit, gabarit, tenue: '', clef, rang: -1, maitre: null, leve: 1, fumee: l.fumee ? new THREE.Vector3(...l.fumee) : null };
    this.poses.set(o.uid, pose);
    if (this.antre && o.data['portail']) groupe.add(puitsDeJour());
    const tour = (((Number(o.uid.replace(/\D/g, '')) || 0) * 37) % 100) / 100 - 0.5;
    if (cite) this.batir(pose, null);
    for (const p of cite ? [] : l.pieces)
      void exemplaire(p.m, p.t, { parHauteur: p.h, saillant: true, habit: { lueur: 2.2 } })
        .then((m) => {
          if (this.poses.get(o.uid) !== pose) return;
          m.position.set(p.x ?? 0, 0, p.z ?? 0);
          const seulement = l.pieces.length === 1;
          m.rotation.y = m.userData['peint'] ? 0 : (p.r ?? 0) + (seulement ? tour * 0.7 : 0);
          m.position.y = this.relief.hauteur(c.x + m.position.x, c.z + m.position.z) - groupe.position.y - 0.01;
          groupe.add(m);
          pose.tenue = '';
          this.vetir(pose);
          /* la fumée sort de la vraie cheminée */
          const f = (m.userData['bati'] as FicheBatie | undefined)?.fumees?.[0];
          if (f) pose.fumee = new THREE.Vector3(f[0], f[1], f[2]).multiplyScalar(m.scale.x).applyAxisAngle(m.up, m.rotation.y).add(m.position);
        })
        .catch(() => undefined);
    if (garde) {
      const mo = morphologie(garde);
      const seul = o.kind === 'garde';
      void Creature.creer(garde, { ...mo, hauteur: (0.62 + mo.hauteur * 0.3) * (seul ? 1 : 0.8) })
        .then((f) => {
          /* battue avant d'être dessinée, la garde ne revient pas */
          if (this.poses.get(o.uid) !== pose || pose.clef !== clef) {
            f.liberer();
            return;
          }
          f.orienter(tour * 1.2);
          f.terrain = (x, z) => this.relief.hauteur(x, z);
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

  /** Donne à un lieu la tenue de son état : endormi quand on n'y a plus rien à faire, ses étoffes à la couleur de qui le tient. */
  private vetir(p: Pose): void {
    if (p.objet.data['townUid']) return;
    const s = signeDe(this.etats.get(p.objet.uid), this.vu);
    const tenue = { calme: s === 'coche' || s === 'sablier', etoffe: etoffeDe(p.objet, p.maitre as PlayerId | null) };
    const clef = `${tenue.calme} ${tenue.etoffe}`;
    if (p.tenue === clef) return;
    p.tenue = clef;
    void vetir(p.groupe, tenue).catch(() => undefined);
  }

  /** Ce que chaque lieu connu vaut encore : ce qui reste à faire brille, ce qui est fait s'endort et porte sa coche. */
  montrerEtats(l: ReadonlyMap<ObjectUid, EtatDuLieu>): void {
    this.etats = l;
    this.lueursSales = true;
    for (const p of this.poses.values()) this.vetir(p);
  }

  /** Pose la cité telle qu'elle est bâtie, d'un seul tenant ; `avant` : d'où elle vient, quand on doit la voir grandir. */
  private batir(p: Pose, avant: Lieu['pieces'] | null): void {
    const { clef, groupe, lieu: l } = p;
    const { x, y, z } = groupe.position;
    const sol = (dx: number, dz: number): number => this.relief.hauteur(x + dx, z + dz) - y;
    const valide = (): boolean => p.clef === clef && this.poses.get(p.objet.uid) === p;
    if (avant) p.leve = 0;
    void fondre(l.pieces, sol)
      .then(async (m) => {
        if (!valide()) return m.geometry.dispose();
        const f = (m.userData['bati'] as FicheBatie).fumees?.[0];
        p.fumee = f ? new THREE.Vector3(...(f as [number, number, number])) : null;
        /* on revient de la cité, parfois de loin : le regard se pose sur ce qui va sortir de terre */
        if (avant && !this.marches.size && Math.hypot(this.cam.cible.x - x, this.cam.cible.z - z) > this.cam.recul * 0.35) void this.cam.voler(x, z + 0.4, undefined, 0.6);
        /* le chantier fini, le drapeau remonte au nouveau sommet */
        if (avant) await this.chantiers.lever(groupe, avant, l.pieces, m, sol, valide, () => void this.hissages.add(p));
        else this.chantiers.poser(groupe, m);
      })
      .catch(() => undefined);
  }

  /** Un garde tombe : il faut l'animer jusqu'au bout de sa chute. */
  private abattre(f: Troupe): void {
    this.mourants.add(f);
    this.seuils.abattre(f.groupe.getWorldPosition(new THREE.Vector3()));
    void f.jouer('mort').then(() => {
      this.mourants.delete(f);
      /* une peinture s'est déjà défaite en tombant ; un corps en volume s'efface */
      this.effaces.set(f, f.peinte ? 0 : 1);
    });
  }

  /** Un gardien est en train de tomber : on le laisse finir avant de parler d'autre chose. */
  get enChute(): boolean {
    return this.mourants.size > 0;
  }

  private retirer(uid: ObjectUid, p: Pose, effet: boolean): void {
    this.poses.delete(uid);
    this.hissages.delete(p);
    this.lueursSales = true;
    this.prochainesLueurs = 0;
    if (this.survole === p) this.survole = null;
    if (!effet || !p.groupe.visible) {
      p.figurine?.liberer();
      p.assise?.liberer();
      p.butin?.liberer();
      p.guet?.liberer();
      p.enceinte?.a.liberer();
      p.groupe.removeFromParent();
      return;
    }
    p.assise?.liberer();
    p.butin?.liberer();
    p.guet?.liberer();
    p.enceinte?.a.liberer();
    if (p.figurine) this.abattre(p.figurine);
    else this.seuils.emporter(p.objet, p.groupe);
    /* la place se libère : le héros s'y range */
    this.effets.puis(1, () => {
      for (const j of this.jetons.values()) if (!j.enMarche && j.at && sameCoord(j.at, p.objet.entrance)) j.pos.copy(this.point(j.at));
    });
    this.departs.add({ o: p.objet, groupe: p.groupe, t: 0, duree: p.figurine ? (p.figurine.peinte ? 1.8 : 2.2) : p.objet.kind === 'coffre' || p.objet.kind === 'artefact' ? 1.15 : 0.55, y: p.groupe.position.y });
  }

  private animerDeparts(dt: number): void {
    for (const d of this.departs) {
      d.t = Math.min(1, d.t + dt / d.duree);
      const k = d.t;
      const g = d.groupe;
      if (d.o.kind === 'artefact') {
        /* il monte dans la lumière, et s'y fond */
        g.position.y = d.y + 1.15 * (1 - (1 - k) ** 3);
        g.scale.setScalar((1 + Math.sin(k * Math.PI) * 0.45) * (1 - THREE.MathUtils.smoothstep(k, 0.7, 1)) + 0.001);
      } else if (d.o.kind === 'garde_frontiere') {
        g.position.y = d.y - k * k * 1.2;
        g.rotation.z = Math.sin(k * 34) * 0.05 * (1 - k);
      } else if (d.o.kind === 'coffre') {
        /* le couvercle bascule sur ses charnières, dépasse un peu, puis tout s'efface */
        const c = g.children[0]?.children[0];
        const a = Math.min(1, k / 0.32);
        if (c) c.rotation.x = -1.95 * (1 - (1 - a) ** 3) - Math.sin(a * Math.PI) * 0.22;
        g.scale.setScalar(1 - THREE.MathUtils.smoothstep(k, 0.86, 1) + 0.001);
      } else if (d.o.kind !== 'garde') {
        g.position.y = d.y + Math.sin(k * 1.9) * 0.75;
        g.scale.setScalar((1 + Math.sin(k * Math.PI) * 0.5) * (1 - k ** 4) + 0.001);
      }
      if (k < 1) continue;
      this.departs.delete(d);
      g.removeFromParent();
    }
  }

  private poseEn(c: MapCoord): Pose | null {
    const u = this.parCase.get(c.row * this.monde.cols + c.col);
    return (u && this.poses.get(u)) || null;
  }

  /** Le héros touche la case : ce qu'elle porte s'ouvre, résonne ou se laisse prendre. */
  private toucher(c: MapCoord, m: Marche, fin: boolean): void {
    const p = this.poseEn(c);
    /* un lieu qui se défend n'ouvre qu'après la bataille */
    if (!p || p.objet.kind === 'garde' || !(m.visites?.has(p.objet.uid) || (fin && !m.apres?.combat))) return;
    const en = p.groupe.position.clone().setY(p.groupe.position.y + p.lieu.haut * 0.6);
    if (!RAMASSES.has(p.objet.kind)) this.seuils.toucher(p.objet, p.groupe, p.taille);
    else if (m.apres?.objects[p.objet.uid]?.spent) this.retirer(p.objet.uid, p, true);
    else return;
    if (fin && m.suivre && p.objet.kind !== 'ressource' && document.documentElement.dataset['animations'] !== 'reduites') this.cam.pencher(p.objet.kind === 'coffre' ? 1.4 : 1);
    this.evenements.touche?.(p.objet.uid, en);
  }

  /** Le même geste, sans marche : on était déjà sur place, ou l'on sort d'un combat. */
  saluer(uid: ObjectUid): void {
    const p = this.poses.get(uid);
    if (p?.groupe.visible) this.toucher(p.objet.entrance, { suivre: false }, true);
  }

  /** On fond sur la porte d'une cité, qui s'ouvre. */
  plonger(uid: TownUid): Promise<void> {
    const p = [...this.poses.values()].find((q) => q.objet.data['townUid'] === uid);
    if (!p) return Promise.resolve();
    const { x, z } = p.groupe.position;
    this.seuils.toucher(p.objet, p.groupe, p.taille);
    return this.cam.voler(x, z + (p.objet.kind === 'ville' ? 0.8 : 0.1), 3.8, 0.8);
  }

  /* ───────────────── Drapeaux ───────────────── */

  private async poserDrapeaux(): Promise<void> {
    const place = this.monde.objects.length;
    const mats = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.02, 1, 5).translate(0, 0.5, 0), habiller(new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.8 })), place);
    const draps = new THREE.InstancedMesh(geoDrap(0.42, 0.26), matiereDrap(), place);
    for (const m of [mats, draps]) {
      m.castShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
    }
    this.drapeaux = { mats, draps, etoffes: teindre(draps, place) };
  }

  private majDrapeaux(g: GameState, immediat: boolean): void {
    const { mats, draps, etoffes } = this.drapeaux;
    let i = 0;
    for (const p of this.poses.values()) {
      p.rang = -1;
      if (!p.lieu.drapeau) continue;
      const o = p.objet;
      const ville = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
      const maitre = ville ? ville.owner : (o.owner ?? (o.kind === 'sceau' ? (Object.entries(g.seals).find(([k]) => k === o.data['seal'])?.[1].owner ?? null) : null));
      const c = p.groupe.position;
      const connu = this.explore(Math.floor(c.z) * this.monde.cols + Math.floor(c.x));
      const prenable = PAVOISABLE.has(o.kind);
      if (maitre !== p.maitre && maitre && !immediat && connu && p.groupe.visible) {
        p.leve = 0;
        this.hissages.add(p);
      }
      p.maitre = maitre;
      this.vetir(p);
      /* le drap gris dit : à prendre */
      if ((!maitre && !prenable) || !connu) continue;
      etoffes.setX(i, rangDuBlason(maitre));
      p.rang = i++;
      this.hisser(p);
    }
    mats.count = draps.count = i;
    mats.instanceMatrix.needsUpdate = draps.instanceMatrix.needsUpdate = true;
    etoffes.needsUpdate = true;
  }

  /** La hampe se plante, puis le drap monte et se déploie. */
  private hisser(p: Pose): void {
    const o = p.objet;
    const f = p.lieu.drapeau!;
    /* sur un toit, la hampe est courte ; plantée au sol, elle doit dépasser ce qui l'entoure */
    const h = f[1] ? 0.95 : o.kind === 'village' ? 1.55 : 1.2;
    const s = o.kind === 'ville' ? 1.7 : o.kind === 'village' ? 1.5 : 1.35;
    const x = p.groupe.position.x + f[0] * p.gabarit;
    const z = p.groupe.position.z + f[2] * p.gabarit;
    const y = f[1] ? p.groupe.position.y + f[1] * p.gabarit : this.relief.hauteur(x, z);
    const mat = THREE.MathUtils.smoothstep(p.leve, 0, 0.3);
    const drap = THREE.MathUtils.smootherstep(p.leve, 0.25, 1);
    MAT.compose(PT.set(x, y, z), BIAIS, ECH.set(1, h * mat + 0.001, 1));
    this.drapeaux.mats.setMatrixAt(p.rang, MAT);
    /* il dépasse un peu la hampe avant de s'y poser */
    const k = s * (0.2 + 0.8 * drap + Math.sin(drap * Math.PI) * 0.35);
    MAT.compose(PT.set(x, y + (h - 0.14 * s) * (0.18 + 0.82 * drap) * mat, z), BIAIS, ECH.set(k * Math.max(0.001, drap), k * mat + 0.001, k));
    this.drapeaux.draps.setMatrixAt(p.rang, MAT);
  }

  private animerDrapeaux(dt: number): void {
    if (!this.hissages.size) return;
    for (const p of this.hissages) {
      p.leve = Math.min(1, p.leve + dt / 0.95);
      if (p.rang >= 0) this.hisser(p);
      if (p.leve < 1) continue;
      this.hissages.delete(p);
      if (p.rang < 0) continue;
      TON.set(champDe(p.maitre));
      const f = p.lieu.drapeau!;
      const en = p.groupe.position.clone().add(new THREE.Vector3(f[0] + 0.2, f[1] ? f[1] + 0.7 : 1, f[2]));
      this.particules.emettre({ grain: 'eclat', en, nombre: 26, couleur: TON, couleur2: 0xfff2c8, rayon: 0.2, vitesse: 1.4, gravite: -1.2, duree: 0.9, taille: 0.24 });
    }
    this.drapeaux.mats.instanceMatrix.needsUpdate = this.drapeaux.draps.instanceMatrix.needsUpdate = true;
  }

  /* ───────────────── Héros ───────────────── */

  private synchroniserHeros(g: GameState, vu: PlayerId): void {
    for (const [uid, j] of this.jetons)
      if (!g.heroes[uid]) {
        j.fig?.liberer();
        j.assise.liberer();
        j.groupe.removeFromParent();
        this.jetons.delete(uid);
        this.etendards.oublier(uid);
      }
    for (const h of Object.values(g.heroes)) {
      let j = this.jetons.get(h.uid);
      if (!j) {
        const groupe = new THREE.Group();
        const maison = new THREE.Color(g.players[h.owner]?.color ?? '#999').offsetHSL(0, 0.15, 0.1);
        const assise = new Assise((x, z) => this.hauteurMarche(x, z), maison);
        groupe.add(assise.mesh);
        this.scene.add(groupe);
        j = { groupe, fig: null, assise, at: null, pos: new THREE.Vector3(), cap: 1, enMarche: false, couleur: maison };
        this.jetons.set(h.uid, j);
        const jet = j;
        const faction = g.players[h.owner]?.faction ?? 'granit';
        const { nom, morpho } = cavalier(h.def, faction, false);
        void Cavalier.creer(nom, morpho).then((f) => {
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
        const ailleurs = !j.at || !sameCoord(j.at, h.at);
        if (ailleurs) [j.de, j.at] = [j.at, h.at];
        /* la garde battue, le coffre vidé : il n'a plus de raison de se tenir à côté, il glisse sur sa case, une fois la bête à terre (`retirer`) */
        const attend = !ailleurs && [...this.departs].some((d) => sameCoord(d.o.entrance, h.at));
        if (!attend) j.pos.copy(this.appui(h.at, j.de ?? null, true, h.uid));
        if (ailleurs) j.groupe.position.copy(j.pos);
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
    const j = uid ? this.jetons.get(uid) : null;
    /* on l'appelle : sa monture se cabre */
    if (uid !== this.selection && j?.fig && !j.enMarche) void j.fig.jouer('joie');
    this.selection = uid;
    if (j && centrer) void this.cam.voler(j.groupe.position.x, j.groupe.position.z);
  }

  /** Où se tient un héros dans sa case : au bord du seuil, pour qu'on voie le lieu et sa porte. */
  private appui(c: MapCoord, de: MapCoord | null, halte = true, qui?: HeroUid): THREE.Vector3 {
    const q = this.poseEn(c);
    const ecart = q && HALTES[q.objet.kind];
    if (!q || (MENUS.has(q.objet.kind) && !(ecart && halte))) return this.point(c);
    const o = q.groupe.position;
    const [dx, dz] = ecart ?? [0.95, 0.5];
    const la = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, this.hauteurMarche(x, z), z);
    if (!halte) return la(c.col + 0.5, o.z + dz);
    /* jamais dans un rocher, dans l'eau, dans le lieu d'à côté ni sur quelqu'un : on le croirait coincé hors de la carte */
    const libre = (x: number, z: number): boolean => {
      const [col, row] = [Math.floor(x), Math.floor(z)];
      const i = row * this.monde.cols + col;
      const u = this.parCase.get(i);
      if (col < 0 || row < 0 || col >= this.monde.cols || row >= this.monde.rows || !isPassableIndex(this.monde, i) || (u && u !== q.objet.uid)) return false;
      for (const [uid, j] of this.jetons) if (uid !== qui && j.groupe.visible && j.at && !sameCoord(j.at, c) && j.at.col === col && j.at.row === row) return false;
      return true;
    };
    /* le drapeau flotte à gauche, la garde veille à droite ; un gardien, on l'aborde du côté d'où l'on vient */
    const cote = q.objet.kind === 'garde' ? (de && de.col > c.col ? 1 : -1) : q.figurine || (!q.lieu.drapeau && de && de.col < c.col) ? -1 : 1;
    const places: [number, number][] = [
      [o.x + cote * dx, o.z + dz],
      [o.x - cote * dx, o.z + dz],
      ...VOISINES.map(([a, b]): [number, number] => [c.col + 0.5 + a * 0.85, c.row + 0.5 + b * 0.85]),
    ];
    const [x, z] = places.find((k) => libre(...k)) ?? [c.col + 0.5, c.row + 0.5];
    return la(x, z);
  }

  /** Un rival ne se montre que là où l'on voit ; les nôtres, toujours. */
  private paraitre(uid: HeroUid, j: Jeton): boolean {
    const { x, z } = j.enMarche || !j.at ? j.groupe.position : { x: j.at.col, z: j.at.row };
    return (j.groupe.visible = this.etat?.heroes[uid]?.owner === this.vu || this.brumeCible[(Math.floor(z) * this.monde.cols + Math.floor(x)) * 2 + 1]! > 0);
  }

  /** Des pas que personne n'a vus : le pion est déjà au bout. */
  deplacer(uid: HeroUid, c: MapCoord): void {
    const j = this.jetons.get(uid);
    if (!j || j.enMarche) return;
    [j.de, j.at] = [j.at, c];
    j.pos.copy(this.appui(c, j.de ?? null, true, uid));
    j.groupe.position.copy(j.pos);
    this.paraitre(uid, j);
  }

  /** Fait marcher un héros case après case, à une allure que l'œil suit. */
  async marcher(uid: HeroUid, chemin: readonly MapCoord[], o: Marche = { suivre: true }): Promise<void> {
    const j = this.jetons.get(uid);
    if (!j || !chemin.length) return;
    const fin = chemin[chemin.length - 1]!;
    if (j.at && chemin.length === 1 && chebyshev(j.at, fin) > 1) return this.passer(uid, j, fin, o);
    const pts = [j.groupe.position.clone(), ...chemin.map((c, i) => this.appui(c, chemin[i - 1] ?? j.at, i === chemin.length - 1, uid))];
    j.enMarche = true;
    if (j.fig) {
      j.fig.marche = true;
    }
    if (o.suivre) this.cam.suivi = () => j.groupe.position;
    const courbe = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const n = pts.length - 1;
    const duree = dureeMarche(n) * (o.rapide ?? 1);
    /* la foulée suit la vitesse au sol : un cheval ne patine pas */
    j.fig?.galoper(n / duree);
    this.presse = 1;
    const mien = o.apres && this.vu && o.apres.heroes[uid]?.owner === this.vu ? { fog: o.apres.players[this.vu]!.fog, rayon: visionOf(o.apres, uid) } : null;
    await new Promise<void>((fin) => {
      let t = 0;
      let dernierPas = -1;
      let foulee = 0;
      let touchees = 0;
      this.marches.set(uid, (dt) => {
        t = Math.min(1, t + (dt * this.presse) / duree);
        const lisse = allure(t, n);
        const p = courbe.getPoint(lisse);
        const tan = courbe.getTangent(lisse);
        p.y = this.hauteurMarche(p.x, p.z);
        j.groupe.position.copy(p);
        const vu = this.paraitre(uid, j);
        const cap = Math.atan2(tan.x, tan.z);
        let d = cap - j.cap;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        j.cap += d * Math.min(1, dt * 10);
        const pas = Math.floor(lisse * n);
        if (pas !== dernierPas) {
          dernierPas = pas;
          const c = chemin[Math.min(n - 1, pas)]!;
          if (mien) this.decouvrir(c, mien.fog, mien.rayon);
          if (vu) this.evenements.pas?.(uid, this.monde.terrain[c.row * this.monde.cols + c.col]!);
        }
        if (Math.floor(lisse * n * 2.5) > foulee) {
          foulee = Math.floor(lisse * n * 2.5);
          if (vu) this.fouler(p, tan);
        }
        /* la porte s'ouvre un peu avant qu'on y soit */
        for (; touchees < n && lisse * n > touchees + 0.45; touchees++) if (vu) this.toucher(chemin[touchees]!, o, touchees === n - 1);
        if (t >= 1) {
          this.marches.delete(uid);
          fin();
        }
      });
    });
    j.enMarche = false;
    j.de = chemin[n - 2] ?? j.at;
    j.at = fin;
    j.pos.copy(pts[pts.length - 1]!);
    /* il fait face à la porte */
    const q = this.poseEn(fin);
    if (q && (q.lieu.pieces.length || q.figurine)) j.cap = Math.atan2(q.groupe.position.x - j.pos.x, q.groupe.position.z - j.pos.z);
    if (j.fig) j.fig.marche = false;
    if (o.suivre) this.cam.suivi = null;
  }

  /** Les sabots marquent le sol : poussière, brins d'herbe, éclaboussures ou neige. */
  private fouler(p: THREE.Vector3, tan: THREE.Vector3): void {
    const t = this.monde.terrain[Math.floor(p.z) * this.monde.cols + Math.floor(p.x)]!;
    for (const s of communs.uGivre.value > 0.4 && t !== 7 ? NEIGE : (SOLS[t] ?? SOLS[1]!)) {
      const vers = tan.clone().multiplyScalar(s.gravite ? -0.8 : -0.35).setY(s.gravite ? 1.3 : 0.2);
      this.particules.emettre({ rayon: 0.16, vitesse: 0.35, gravite: 0.1, ...s, en: p.clone().addScaledVector(tan, -0.2).setY(p.y + 0.05), vers });
    }
  }

  /** teinte du prochain passage : celle de l'école quand un sort l'ouvre, sinon celle des bornes */
  magie: number | null = null;
  /** Borne, monolithe ou sort : on disparaît ici, on reparaît là-bas. */
  private async passer(uid: HeroUid, j: Jeton, c: MapCoord, o: Marche): Promise<void> {
    const g = j.groupe;
    const vers = this.appui(c, null, true, uid);
    const teinte = this.magie ?? PASSAGE;
    this.magie = null;
    j.enMarche = true;
    this.presse = 1;
    if (g.visible) this.seuils.passage(g.position, teinte);
    const la = o.suivre ? 0.95 : 0.5;
    await new Promise<void>((fin) => {
      let t = 0;
      this.marches.set(uid, (dt) => {
        const avant = t;
        t += dt * this.presse;
        /* il s'étire en un trait de lumière, puis se rassemble */
        const k = t < la ? Math.max(0, 1 - t / 0.35) : Math.min(1, (t - la) / 0.3);
        g.scale.set(Math.max(0.001, k * k), 1 + (1 - k) * 1.1, Math.max(0.001, k * k));
        if (avant < 0.35 && t >= 0.35 && o.suivre) void this.cam.voler(vers.x, vers.z, undefined, 0.55 / this.presse);
        if (avant < la && t >= la) {
          const f = this.vu ? o.apres?.players[this.vu]?.fog : null;
          if (f) this.reveler(f, false);
          g.position.copy(vers);
          if (this.paraitre(uid, j)) this.seuils.passage(vers, teinte);
        }
        if (t < la + 0.3) return;
        this.marches.delete(uid);
        fin();
      });
    });
    g.scale.setScalar(1);
    j.enMarche = false;
    /* il n'arrive d'aucune case voisine : la pierre garde le côté où elle l'a posé */
    [j.de, j.at] = [null, c];
    j.pos.copy(vers);
  }

  /** Il quitte cet étage : un trait de lumière, et plus personne. */
  engloutir(uid: HeroUid): Promise<void> {
    const j = this.jetons.get(uid);
    if (!j?.groupe.visible || j.enMarche) return Promise.resolve();
    this.seuils.passage(j.groupe.position, this.magie ?? PASSAGE);
    return this.etirer(uid, j, (t) => Math.max(0, 1 - t / 0.4), 0.6).then(() => void (j.groupe.visible = false));
  }
  /** Il arrive de l'autre étage. */
  surgir(uid: HeroUid): Promise<void> {
    const j = this.jetons.get(uid);
    if (!j) return Promise.resolve();
    this.seuils.passage(j.groupe.position, this.magie ?? PASSAGE);
    this.magie = null;
    return this.etirer(uid, j, (t) => Math.min(1, t / 0.35), 0.45);
  }
  private async etirer(uid: HeroUid, j: Jeton, large: (t: number) => number, duree: number): Promise<void> {
    j.enMarche = true;
    this.presse = 1;
    await new Promise<void>((fin) => {
      let t = 0;
      this.marches.set(uid, (dt) => {
        t += dt * this.presse;
        const k = large(t);
        j.groupe.scale.set(Math.max(0.001, k * k), 1 + (1 - k) * 1.1, Math.max(0.001, k * k));
        if (t < duree) return;
        this.marches.delete(uid);
        fin();
      });
    });
    j.groupe.scale.setScalar(1);
    j.enMarche = false;
  }

  /** Un sort de voyage : le cercle de son école s'ouvre sous le héros. */
  incanter(uid: HeroUid, couleur: number, cible?: MapCoord): void {
    const j = this.jetons.get(uid);
    if (!j?.groupe.visible) return;
    this.seuils.cercle(j.groupe.position, couleur);
    if (cible) this.seuils.cercle(this.point(cible), couleur);
  }

  private readonly marches = new Map<HeroUid, (dt: number) => void>();

  /** On quitte la carte : chacun est rendu à destination, et personne n'attend plus une marche. */
  acheverLesMarches(): void {
    for (const m of [...this.marches.values()]) m(1e6);
  }

  /** Un clic pendant la marche ou un effet : on y est trois fois plus vite, sans rien sauter. */
  presserLePas(): void {
    this.presse = 3;
  }

  /* ───────────────── Chemins et portée ───────────────── */

  montrerChemin(chemin: readonly MapCoord[] | null, e: Etape = { aujourdhui: 0, jours: [], combat: false }): void {
    const fin = chemin?.at(-1);
    if (!chemin || !fin) return this.trace.montrer(null, e, { x: 0, z: 0, r: 1, vide: 0 });
    const p = this.point(fin);
    const q = this.poseEn(fin);
    /* d'une cité, on ne cercle que la porte ; de tout le reste, le lieu entier */
    const entier = q && !q.objet.data['townUid'] && !ENTIERS.has(q.objet.kind) ? q : null;
    const { x, z } = (q && !q.objet.data['townUid'] ? q.groupe.position : p) as THREE.Vector3;
    const r = entier ? Math.max(0.55, entier.taille * 0.5 + 0.12) : 0.55;
    this.trace.montrer(chemin.map((c) => this.point(c)), e, { x, z, r, vide: r + 0.12 });
  }

  /** Les compagnies qui attaqueraient à un pas le héros qu'on mène. */
  montrerGuets(l: ReadonlySet<ObjectUid>): void {
    this.guets = l;
  }
  private guets: ReadonlySet<ObjectUid> = new Set();

  /** Cases accessibles aujourd'hui, d'un trait froid et discret ; null pour effacer. */
  montrerPortee(cases: Iterable<number> | null): void {
    const d = this.porteeTex.image.data as Uint8Array;
    if (cases) {
      d.fill(0);
      for (const i of cases) d[i] = 255;
      /* les murs d'un lieu qu'on touche sont dedans : le trait ne tourne pas autour de chaque bâtiment */
      for (const o of this.monde.objects) {
        const { col, row } = o.entrance;
        if (o.kind === 'obstacle' || !d[row * this.monde.cols + col]) continue;
        for (const f of o.footprint) d[f.row * this.monde.cols + f.col] = 255;
      }
      /* un seul liseré, dehors : les rochers et les mares pris dedans n'ont pas à être cerclés un par un */
      const { cols } = this.monde;
      const dehors = new Uint8Array(d.length);
      const file: number[] = [];
      const voir = (i: number): void => {
        if (dehors[i] || d[i]) return;
        dehors[i] = 1;
        file.push(i);
      };
      for (let i = 0; i < d.length; i++) if (i < cols || i >= d.length - cols || i % cols === 0 || i % cols === cols - 1) voir(i);
      while (file.length) {
        const i = file.pop()!;
        const c = i % cols;
        if (c > 0) voir(i - 1);
        if (c < cols - 1) voir(i + 1);
        if (i >= cols) voir(i - cols);
        if (i < d.length - cols) voir(i + cols);
      }
      for (let i = 0; i < d.length; i++) if (!dehors[i] && !isPassableIndex(this.monde, i)) d[i] = 255;
      this.porteeTex.needsUpdate = true;
    }
    this.portee = cases !== null;
  }
  /** la portée du jour se montre ; elle s'efface à demi derrière un chemin tracé */
  private portee = false;

  private surligner(c: Cible | null): void {
    const u = this.terrain.uSurvol.value;
    const p = c?.objet ? (this.poses.get(c.objet.uid) ?? null) : null;
    this.survole = p;
    this.moteur.canevas.style.cursor = c ? curseur(this.geste(c)) : '';
    if (!c) return void (u.z = 0);
    const i = c.case.row * this.monde.cols + c.case.col;
    /* la porte d'une cité se montre ; un lieu d'une case, on le voit déjà grandir sous la souris */
    if (p && !p.objet.data['townUid']) u.z = 0;
    else u.set(c.case.col, c.case.row, 1, p || isPassableIndex(this.monde, i) || !this.explore(i) ? 0 : 1);
  }

  /** Ce que ferait un clic ici : la souris prend la forme du geste. */
  private geste({ case: c, objet, heros }: Cible): Parameters<typeof curseur>[0] {
    if (heros) return heros.owner === this.vu ? 'main' : 'epees';
    if (objet) {
      const e = this.etats.get(objet.uid);
      if (objet.data['townUid'] && e?.de === this.vu) return 'porte';
      return objet.kind === 'garde' || (e?.garde && e.de !== this.vu) ? 'epees' : 'main';
    }
    if (!this.selection) return '';
    const i = c.row * this.monde.cols + c.col;
    return this.explore(i) && !isPassableIndex(this.monde, i) ? 'non' : 'pas';
  }

  /** L'heure suit les pas des héros : on part au matin, on arrive le soir. */
  reglerHeure(h: number, immediat = false): void {
    this.heureVoulue = h;
    if (!immediat) return;
    this.veille = this.veilleVoulue = 1;
    this.ambiance.heure = h;
    this.ambiance.appliquer(true);
  }

  /** La nuit tombe, les fenêtres s'allument, l'aube revient. */
  async nuit(): Promise<void> {
    this.veilleVoulue = 0.34;
    this.heureVoulue = 1;
    this.vitesseHeure = 0.62;
    await new Promise((r) => setTimeout(r, 1500));
  }
  async aube(): Promise<void> {
    this.veilleVoulue = 1;
    this.ambiance.heure = 0;
    this.heureVoulue = 0.16;
    this.vitesseHeure = 0.1;
    setTimeout(() => (this.vitesseHeure = 0.12), 1500);
  }
  private vitesseHeure = 0.12;

  /* ───────────────── Boucle ───────────────── */

  taille(_l: number, _h: number): void {
    this.camera.fov = this.camera.aspect < 0.8 ? 42 : 32;
    this.camera.updateProjectionMatrix();
    const { height, clientHeight } = this.moteur.rendu.domElement;
    this.pixels = PIXEL.value = clientHeight ? height / clientHeight : 1;
    this.particules.taille(height, this.camera.fov);
    this.lueurs.taille(height, this.camera.fov, this.pixels);
    this.pastilles.taille(height, this.camera.fov, this.pixels);
    this.trace.taille(height, this.camera.fov, this.pixels);
    cadre.value.set(this.moteur.rendu.domElement.width, height, this.pixels);
  }

  get mouvement(): boolean {
    return this.marches.size > 0;
  }

  /** Ce qui se touche et que l'on connaît scintille ; ce qu'on vient de prendre s'éteint. */
  private majLueurs(temps: number): void {
    if (this.brumeReste > 0) this.lueursSales = true;
    if (!this.lueursSales || temps < this.prochainesLueurs || !this.vu) return;
    this.lueursSales = false;
    this.prochainesLueurs = temps + 0.3;
    const vus: Promis[] = [];
    const signes: Pastille[] = [];
    for (const p of this.poses.values()) {
      const en = p.groupe.position;
      if (this.brumeVal[(Math.floor(en.z) * this.monde.cols + Math.floor(en.x)) * 2]! <= 90) continue;
      const etat = this.etats.get(p.objet.uid);
      vus.push({ objet: p.objet, etat, en, large: p.taille, haut: p.lieu.haut * p.gabarit });
      const signe = signeDe(etat, this.vu);
      /* au pied du lieu, devant sa porte : là où l'on regarde pour y entrer */
      const z = en.z + p.taille * 0.42 + 0.12;
      if (signe) signes.push({ signe, x: en.x, y: this.relief.hauteur(en.x, z) + 0.2, z });
    }
    this.lueurs.poser(vus);
    this.pastilles.poser(signes);
  }

  /** Ce qui flotte dans l'air d'une contrée d'En-Bas : lucioles, spores, braises. */
  private flotter(dt: number): void {
    if (!this.antre || !this.vu) return;
    const { x, z } = this.cam.cible;
    const large = Math.min(22, 4 + this.cam.recul * 0.7);
    this.souffle += dt * (this.moteur.qualite.herbe > 0 ? 9 : 5);
    for (; this.souffle > 1; this.souffle--) {
      const [a, b] = [x + (Math.random() - 0.5) * 2 * large, z + (Math.random() - 0.6) * 1.5 * large];
      if (a < 0 || b < 0 || a >= this.monde.cols || b >= this.monde.rows) continue;
      const i = Math.floor(b) * this.monde.cols + Math.floor(a);
      const s = SOUFFLES[REGIONS[this.monde.region[i]!]!];
      if (s && this.brumeVal[i * 2]! > 90) this.particules.emettre({ ...s, en: new THREE.Vector3(a, this.relief.hauteur(a, b) + 0.2 + Math.random() * 1.6, b), nombre: 1 });
    }
  }
  private souffle = 0;

  /** La lumière glisse vers celle du pays qu'on regarde. */
  private eclairer(dt: number): void {
    const { x, z } = this.cam.cible;
    const a = this.ambiance;
    const net = a.pays === null || this.regardee.distanceTo(this.cam.cible) > 40;
    const ecart = glisser(this.lumierePays, this.pays.lumiere(x, z), net ? 1 : 1 - Math.exp(-dt * 1.6));
    if (ecart < 0.002 && !net) return;
    a.pays = this.lumierePays;
    a.appliquer();
  }

  animer(dt: number, temps: number): void {
    const vif = dt * this.presse;
    for (const f of [...this.marches.values()]) f(dt);
    this.effets.animer(vif);
    this.animerDeparts(vif);
    this.animerDrapeaux(vif);
    this.chantiers.animer(vif);
    if (this.presse > 1 && !this.marches.size && !this.effets.actifs && !this.hissages.size) this.presse = 1;
    this.cam.animer(dt, temps);
    /* la boussole tourne : les dessins nous suivent du regard */
    if (Math.abs(vue.azimut - this.tournee) > 0.002 || (vue.azimut !== 0 && ++this.battement % 30 === 0)) {
      this.tournee = vue.azimut;
      faireFace(this.scene);
    }
    this.animerBrume(dt);
    const a = this.ambiance;
    this.eclairer(dt);
    if (Math.abs(a.heure - this.heureVoulue) > 0.0005) {
      a.heure += Math.sign(this.heureVoulue - a.heure) * Math.min(Math.abs(this.heureVoulue - a.heure), dt * this.vitesseHeure);
      a.appliquer();
    }
    a.tisser();
    const e = this.moteur.post.etalonnage;
    if (this.antre) this.veille += (this.veilleVoulue - this.veille) * Math.min(1, dt * 2.6);
    e.exposition = a.exposition * this.veille;
    e.saturation = a.sature * 1.04;
    e.ombres = this.ombres.fromArray(this.lumierePays.ombres);
    e.lumieres = this.lumieres.fromArray(this.lumierePays.lumieres);
    /* la nuit refroidit et ternit les couleurs ; là-dessous, ce sont elles qui éclairent */
    e.nuit = this.antre ? 0.12 : a.nuit;
    e.foyer = this.cam.recul;
    /* par paliers : tant qu'elle ne change pas, le bord des ombres ne bouge pas d'un point quand on zoome */
    a.portee = Math.min(46, 13 * 1.25 ** Math.max(0, Math.ceil(Math.log((this.cam.recul * 1.15) / 13) / Math.log(1.25))));
    a.suivre(this.cam.cible);
    /* le regard a sauté ailleurs : tout ce qu'il y voit doit être prêt ; en marche ou en vol, le pays se plante à mesure */
    const saut = this.regardee.distanceTo(this.cam.cible);
    const bond = dt === 0 || saut === Infinity || (saut > 8 && !this.cam.enVol);
    this.regardee.copy(this.cam.cible);
    this.terrain.ajuster(this.cam.cible, this.cam.recul, this.ouvertes);
    const occupe = this.parchemin.ajuster(this.camera, this.cam.cible, bond);
    this.foret.ajuster(this.cam.cible, this.cam.recul, this.ouvertes, bond ? Infinity : occupe ? 0 : 2.5);
    this.terrain.uPorteeForce.value += ((this.portee ? (this.trace.vide ? 1 : 0.4) : 0) - this.terrain.uPorteeForce.value) * Math.min(1, dt * 6);
    (this.pluie.material as THREE.ShaderMaterial).uniforms['uC']!.value.copy(this.cam.cible);
    (this.pluie.material as THREE.ShaderMaterial).uniforms['uR']!.value = Math.max(14, this.cam.recul * 1.3);

    const portee = 26 + this.cam.recul * 1.3;
    const cible = this.cam.cible;
    const site = Math.asin(-this.camera.getWorldDirection(PT).y);
    const cerne = this.moteur.qualite.texturesFines && this.cam.recul < 34 ? 1.6 : 0;
    this.monuments.ajuster(cible, portee, (x, z) => this.brumeVal[(Math.floor(z) * this.monde.cols + Math.floor(x)) * 2]! > 90);
    this.signes.ajuster(cible, portee);
    this.majFond(temps);
    this.flotter(vif);
    for (const p of this.poses.values()) {
      const c = p.groupe.position;
      const pres = Math.abs(c.x - cible.x) < portee && Math.abs(c.z - cible.z) < portee;
      const cell = Math.floor(c.z) * this.monde.cols + Math.floor(c.x);
      const vu = pres && this.brumeVal[cell * 2]! > 90;
      if (vu !== p.groupe.visible) {
        this.montrerLieu(p.groupe, vu);
        if (vu && this.brumeReste > 0) p.groupe.scale.setScalar(0.01);
      }
      if (!vu) continue;
      const k = p.gabarit * (p === this.survole ? 1.07 : 1);
      const s = p.groupe.scale.x;
      if (Math.abs(s - k) > 0.002) p.groupe.scale.setScalar(s + (k - s) * Math.min(1, dt * 8));
      p.figurine?.animer(dt);
      if (PAVOISABLE.has(p.objet.kind) && p.enceinte?.de !== p.maitre) {
        p.enceinte?.a.liberer();
        const cite = p.objet.kind === 'ville' ? 2.15 : p.objet.kind === 'village' ? 1.6 : 0;
        p.enceinte = { de: p.maitre, a: new Enceinte(p.groupe, (x, z) => this.relief.hauteur(x, z), cite || Math.min(1.35, p.lieu.pieces.length ? envergure(p.lieu) * 0.5 + 0.16 : 0.8), p.maitre && blasonDe(p.maitre).champ, cite > 0) };
      }
      if (MENUS.has(p.objet.kind) && p.objet.kind !== 'garde') {
        p.butin ??= new Butin(p.groupe, (x, z) => this.relief.hauteur(x, z), TONS[rangDe(p.objet)][0]);
        p.butin.cerner();
      }
      if (this.guets.has(p.objet.uid)) p.guet ??= new Guet(p.groupe, (x, z) => this.relief.hauteur(x, z));
      else if (p.guet) p.guet = void p.guet.liberer();
      if (!p.figurine) continue;
      /* une compagnie brune sur la terre brune ne se voyait pas : un trait sombre la détache, l'or dit qu'on la vise */
      const vise = p === this.survole;
      p.figurine.contour(vise ? 0xffd27a : 0x140a06, vise ? 3.5 : cerne, vise ? 0.7 : 0.8);
      /* son ombre naît quand on la voit : des centaines de gardes attendent hors du champ */
      if (!p.assise) p.groupe.add((p.assise = new Assise((x, z) => this.relief.hauteur(x, z), HOSTILE)).mesh);
      p.assise.poser(p.figurine, p.groupe, vue.azimut, site);
    }
    for (const f of this.mourants) f.animer(vif);
    for (const [f, reste] of this.effaces) {
      const k = reste - vif / 0.55;
      if (k > 0) {
        this.effaces.set(f, k);
        f.paraitre(k);
        continue;
      }
      this.effaces.delete(f);
      f.liberer();
    }
    if (temps > this.prochaineFumee) {
      this.prochaineFumee = temps + 0.16;
      for (const p of this.poses.values()) {
        const f = p.fumee;
        if (!f || !p.groupe.visible || Math.random() > 0.5 || this.cam.recul > 34) continue;
        this.particules.emettre({ grain: 'fumee', en: p.groupe.position.clone().add(f), nombre: 1, couleur: 0x99958f, rayon: 0.03, vitesse: 0.04, vers: new THREE.Vector3(0.2 * communs.uVent.value, 0.42, 0.04), gravite: 0.02, duree: 2.4, taille: 0.2 });
      }
      if (communs.uVent.value > 1.5 && this.brumeCible[(Math.floor(cible.z) * this.monde.cols + Math.floor(cible.x)) * 2]) this.particules.emettre({ grain: 'feuille', en: cible.clone().add(new THREE.Vector3((Math.random() - 0.7) * 14, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 12)), nombre: 1, couleur: 0xc9822e, couleur2: 0x8a9a3c, vers: new THREE.Vector3(2.4, -0.2, 0.5), duree: 4, taille: 0.1 });
    }
    for (const [uid, j] of this.jetons) {
      if (!j.groupe.visible) continue;
      if (!j.enMarche && j.groupe.position.distanceToSquared(j.pos) > 1e-5) j.groupe.position.lerp(j.pos, Math.min(1, dt * 5));
      j.fig?.animer(dt);
      j.fig?.orienter(j.cap);
      const choisi = uid === this.selection;
      /* un halo doux détache le héros du décor ; aux couleurs de sa maison quand ce n'est pas lui qu'on mène */
      if (choisi) j.fig?.contour(0xffdc96, 2.4, 0.45 - a.nuit * 0.1);
      else j.fig?.contour(j.couleur, 2.4, 0.5 - a.nuit * 0.1);
      /* celui qu'on mène a déjà l'anneau d'or du terrain */
      j.assise.cercler(!choisi);
      if (j.fig) j.assise.poser(j.fig, j.groupe, vue.azimut, site);
      if (choisi) {
        const p = j.groupe.position;
        this.terrain.uAnneau.value.set(p.x, p.z, 0.66, 1);
        communs.uTorche.value.set(p.x + 0.3, p.y + 0.7, p.z + 0.5, a.nuit * 0.85);
      }
      this.etendards.porter(uid, j.groupe, j.cap, j.fig, j.enMarche, choisi, rangDuBlason(this.etat?.heroes[uid]?.owner), dt);
    }
    this.etendards.montrer();
    const sel = this.selection ? this.jetons.get(this.selection) : null;
    if (sel) uPercee.value.set(sel.groupe.position.x, sel.groupe.position.z, 1, 0);
    else {
      uPercee.value.z = communs.uTorche.value.w = 0;
      this.terrain.uAnneau.value.w = 0;
    }
    this.trace.ajuster(this.cam.recul);
    this.majLueurs(temps);
    this.particules.envoyer();
  }

  liberer(): void {
    this.acheverLesMarches();
    this.debranche();
    for (const p of this.poses.values()) {
      p.figurine?.liberer();
      p.assise?.liberer();
      p.butin?.liberer();
      p.guet?.liberer();
      p.enceinte?.a.liberer();
    }
    oublier(this.scene);
    /* les lieux cachés par la brume ne sont plus dans la scène */
    for (const p of this.poses.values()) oublier(p.groupe);
    for (const f of [...this.mourants, ...this.effaces.keys()]) f.liberer();
    this.effets.liberer();
    for (const j of this.jetons.values()) {
      j.fig?.liberer();
      j.assise.liberer();
    }
    this.etendards.liberer();
    this.terrain.liberer();
    this.foret.liberer();
    this.particules.liberer();
    this.lueurs.liberer();
    this.pastilles.liberer();
    this.trace.liberer();
    this.ambiance.liberer();
    this.parchemin.liberer();
    this.pays.liberer();
    this.signes.liberer();
    this.foyers.liberer();
    for (const t of [this.brumeTex, this.porteeTex]) t.dispose();
  }
}
