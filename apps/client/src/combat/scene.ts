/** Le champ de bataille en volume : arène découpée dans le pays, figurines, coups, sorts, sièges. */
import { etatsDe, lieuDuCombat } from '../logique/combat.js';
import { allure, dureeTroupe } from '../logique/rythme.js';
import * as THREE from 'three';
import { HEROES } from '@auvergne/content';
import { SIEGE_GATE_ROW, SIEGE_SEGMENT_ROWS, SIEGE_WALL_COL, activeUnit, cibleDeCatapulte, creatureDef, etageDe, fortificationAt, hazardDamage, hexDistance, hexKey, hexLine, hexPath, livingUnits, parseFortificationUid, piedDuPont, regles, segmentHexes, segmentOf, unitDef, unitHexes, isExplored } from '@auvergne/engine';
import type { CombatLogEntry, CombatObstacle, CombatState, CombatUnit, FactionId, GameState, HexCoord, MapObject, PlayerId, WorldMap } from '@auvergne/engine';
import { clartesDeLave, laveDe, Nappe, SOUFFLES } from '../carte/antre.js';
import { CameraStrategie, brancherGestes } from '../carte/camera.js';
import { mondeDeLEtage, partieDeLEtage, type Etage } from '../carte/etages.js';
import { chargerFeuillage, matiereFeuillage, uPercee, Vegetation } from '../carte/foret.js';
import { fondre, oublier } from '../carte/chantier.js';
import { cite, defenseDe, donjon } from '../carte/cites.js';
import { lieu, type Piece } from '../carte/lieux.js';
import { Pays, PAYS } from '../carte/pays.js';
import { alea, construireRelief, type Relief } from '../carte/relief.js';
import { chargerSols, Terrain } from '../carte/terrain.js';
import { SceneAventure } from '../carte/aventure.js';
import { Ambiance } from '../rendu/ambiance.js';
import { batisse, ficheBatie } from '../rendu/batisse.js';
import { attitudesDe, cavalier, morphologie } from '../rendu/bestiaire.js';
import { communs, faireFace, vue } from '../rendu/communs.js';
import { Feux } from '../rendu/feux.js';
import { Cavalier } from '../rendu/cavalier.js';
import { Creature, FICHES } from '../rendu/creature.js';
import { PIXEL, type Attitude, type Personnage, type Troupe } from '../rendu/figurine.js';
import { exemplaire, Garderobe } from '../rendu/modeles.js';
import type { Moteur, Tableau } from '../rendu/moteur.js';
import { Particules } from '../rendu/particules.js';
import type { PostTraitement } from '../rendu/post.js';
import { blasonDe, livreeDe } from '../ui/blason.js';
import { Catapulte } from './catapulte.js';
import { CHAMPS, obstacleDe } from './champs.js';
import { Contacts, Decor, rocherDeCase, Socles } from './decor.js';
import { Effets, FEU, VENIN, type SonCombat, type Theatre } from './effets.js';
import { signes, Traces } from './etats.js';
import { centreHex, Grille, hexDe, RANG, type Teinte } from './grille.js';
import { Horizon, reperesDe } from './horizon.js';
import { COLS, CX, CZ, decouper, PAS, RAYON_ARENE, ROWS, siteDe } from './lieu.js';
import { matierePierre, Place, rangAssiege } from './murs.js';
import { PontLevis, duPont } from './pont.js';
import { coupDeGrace, Realisateur, type GrandCoup } from './realisateur.js';
import { GESTE_SIMPLE, GESTES } from './sorts.js';
import { loadSettings, motionDisabled } from '../landing/settings.js';

export interface EvenementsCombat {
  /** `mur` : la porte, le pan de mur ou la tour qu'on voit vraiment sous le doigt */
  /** `false` à un doigt qui insiste : rien à en dire, qu'il soit un toucher ordinaire */
  clic?(h: HexCoord | null, u: string | null, au: THREE.Vector3 | null, bouton: number, x: number, y: number, mur: HexCoord | null): unknown;
  survol?(h: HexCoord | null, u: string | null, au: THREE.Vector3 | null, x: number, y: number, mur: HexCoord | null): void;
  /** `cote` : de -1 (à gauche) à 1 (à droite) */
  son?(s: SonCombat, volume: number, cote: number): void;
  /** une ligne du journal commence à se jouer */
  journal?(e: CombatLogEntry): void;
}

/** Ranger ses troupes avant la bataille : la scène les fait suivre la main, l'écran dit où elles vont. */
export interface Rangement {
  /** les cases où cette troupe peut aller ; `null` si elle ne se range pas */
  cases(uid: string): readonly HexCoord[] | null;
  /** la troupe en main passe au-dessus d'une case ; `null` : hors de la zone */
  survol(uid: string, h: HexCoord | null): void;
  /** lâchée ; `null` : elle est revenue à sa place */
  poser(uid: string, h: HexCoord | null): void;
}

type Ecart = readonly [x: number, y: number, z: number];

/** Un ouvrage rendu transparent, le temps qu'une troupe se tienne derrière. */
interface Voile {
  k: number;
  pieces: { mesh: THREE.Mesh; avant: THREE.Material; apres: THREE.Material }[];
}
const VOILE = 0.42;
/** hauteur gardée par les pierres d'un pan tombé */
const GRAVATS = 0.45;

const PORTE: HexCoord = { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW };
const PIED_DU_PONT = piedDuPont(PORTE);

interface Pile {
  uid: string;
  camp: 0 | 1;
  creature: string;
  groupe: THREE.Group;
  fig: Troupe | null;
  hex: HexCoord;
  /** une grande bête tient deux cases : celle de sa tête, et celle de derrière */
  grande: boolean;
  cap: number;
  capVoulu: number;
  compte: number;
  etiquette: HTMLElement;
  /** le nombre, et au-dessus les signes de ce qui dure */
  effectif: HTMLElement;
  signes: HTMLElement;
  etats: string;
  traces: Traces | null;
  h: number;
  morte: boolean;
  /** où se pose son effectif, autour de son point d'appui */
  place?: Ecart;
  /** une autre troupe lui passe-t-elle devant ? */
  masquee?: boolean;
  /** les ouvrages qui la cachent */
  derriere?: readonly string[];
}

/** Vue couchée : assez basse pour que le champ ait de la profondeur, assez haute pour lire les cases. */
const BLEU_ORAGE = new THREE.Color(0xb8ccff);
const INCLINAISON = [0.3, 0.74] as const;
/** Téléphone tenu droit : le champ se lit de bas en haut, vu de plus haut. */
const DROIT = [0.62, 1.02] as const;
/** la troupe en jeu ; les autres sont cerclées aux couleurs de leur maison */
const TOUR = new THREE.Color(0xffc23c);
/** La toile d'une troupe : les petites se voient bien, les grandes dominent sans cacher leurs voisines. */
const gabarit = (hauteur: number): number => PAS * (1 + 0.55 * hauteur);
/** Le téléphone tenu droit montre le champ en long : les cases y sont petites, tout y grandit d'un cran. */
const loupe = (hauteur: number): number => (PAS * (1.45 + 0.5 * hauteur)) / gabarit(hauteur);
/** une case, en mètres de l'atelier (tools/lieux3d/obstacles.py) */
const CASE = 2.4;
const REGARD = new THREE.Vector3();
const EAU = [0xf2fdff, 0x3fb4ff, 0x20405a] as const;
const OR = [0xfff6d8, 0xffc24a, 0x3a2a14] as const;
const ACIER = [0xffffff, 0xffe2b0, 0x2a2622] as const;
const texte = (d: CombatLogEntry['detail'], k: string): string | null => (typeof d?.[k] === 'string' ? (d[k] as string) : null);
const nombre = (d: CombatLogEntry['detail'], k: string): number | null => (typeof d?.[k] === 'number' ? (d[k] as number) : null);

const texteOuNombre = (d: CombatLogEntry['detail'], k: string): boolean => d?.[k] !== undefined;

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

/** Ce qu'on entend quand une troupe s'élance : une bête ne tire pas l'épée. */
const ELANS: Partial<Record<ReturnType<typeof morphologie>['allure'], SonCombat>> = { colosse: 'lancer', serpent: 'spectre', rapace: 'ailes', aile: 'ailes' };

/** Ce qui se dresse là se voit du champ, à sa vraie place : ni sur les cases, ni dans notre dos. */
function surPlace(x: number, z: number, loin = 19): boolean {
  const d = Math.hypot(x - CX, z - CZ);
  return d > RAYON_ARENE + 1.6 && d <= loin && x >= 1 && z >= 1 && x <= COLS - 1 && z <= CZ + 3;
}

/** Ceux qui crachent de leur place, sans aller au corps, et ceux qui y vont de la griffe. */
const CRACHEUR = /^(ermitage|fades)_t7/;
/** Le verre du reflet qui se brise ; le mauvais sommeil des tsoutsus. */
const MIROIR = [0xf0ecff, 0x8f9cff, 0x2a2448] as const;
const SOMMEIL = [0xe2d0ff, 0x8a5ac8, 0x2c1c40] as const;
const GRIFFES = /^(ermitage_t3|fades_t4)/;

export class SceneCombat implements Tableau {
  readonly scene = new THREE.Scene();
  readonly cam: CameraStrategie;
  readonly camera: THREE.PerspectiveCamera;
  readonly ambiance: Ambiance;
  readonly particules: Particules;
  readonly grille: Grille;
  readonly etiquettes = document.createElement('div');
  evenements: EvenementsCombat = {};
  rangement: Rangement | null = null;
  /** la troupe qu'on traîne : où elle peut aller, où elle se poserait, et de combien elle devance le doigt */
  private enMain: { p: Pile; cases: readonly HexCoord[]; h: HexCoord | null; avance: number } | null = null;
  /** 1 = allure normale ; 2 = rapide */
  vitesse = 1;
  /** le camp de qui regarde : l'or et le rouge des pertes lui parlent, à lui */
  monCamp: 0 | 1 | null = null;
  actif = true;
  private readonly piles = new Map<string, Pile>();
  private readonly taches = new Set<(dt: number) => boolean>();
  private readonly murs = new Map<string, { groupe: THREE.Object3D; etat: number; pied?: number; voile?: Voile }>();
  private readonly effets: Effets;
  private readonly theatre: Theatre;
  private machine: Catapulte | null = null;
  /** les ouvrages d'un siège et leur jauge : la porte, les trois pans de mur, chaque tour */
  private readonly ouvrages: { cases: readonly HexCoord[]; tour: boolean; en: THREE.Vector3; jauge: THREE.Vector3; face: THREE.Vector3; e: HTMLElement }[] = [];
  /** ouvrages que la catapulte va toucher plus loin dans le récit : leur état attend la pierre */
  private readonly promis = new Set<string>();
  private ralenti = 0;
  private readonly garderobe: Garderobe;
  private readonly realisateur = new Realisateur();
  /** où porte le grand coup que la caméra va voir de près */
  private foyer: { en: THREE.Vector3; acteurs: ReadonlySet<Pile>; incl: number } | null = null;
  /** ce qui est écrit au-dessus du champ, et le point du champ que cela suit pendant un plan rapproché */
  private readonly ecrits = new Map<HTMLElement, { p: THREE.Vector3; large: number; sous: number; x: number; y: number }>();
  private activeUid: string | null = null;
  private debranche: () => void;
  private portrait = false;
  /** téléphone couché : peu de hauteur, beaucoup de largeur */
  private bas = false;
  private tournee = 0;
  private battement = 0;
  private ombre = 0;
  private libere = false;
  private readonly heros: Personnage[] = [];
  private readonly y0: number;
  private readonly brume: THREE.DataTexture;
  private readonly contacts: Contacts;
  private readonly socles: Socles;
  /** de combien le regard plonge vers le champ */
  private site = 0.5;
  /** troupe sous le doigt, et si c'est un ennemi à frapper */
  private vise: { uid: string; ennemi: boolean } | null = null;
  /** le contre-jour : il ourle troupes et rochers, et s'embrase quand la foudre tombe */
  private readonly contre = new THREE.DirectionalLight(0xffffff, 0);
  private decor: Decor | null = null;
  /** la nuit, quatre braseros bordent le champ ; devant une place, ceux d'en face brûlent au pied des murs */
  private feux: Feux | null = null;
  private horizon: Horizon | null = null;
  /** sous terre : cristaux, champignons et lave éclairent le champ */
  private antre = false;
  private readonly nappe = new Nappe(COLS, ROWS);
  private luisent = -1;
  private souffle = 0;
  /** l'assaillant, le défenseur ; personne derrière les bêtes et les brigands */
  private readonly maisons: readonly [PlayerId | null, PlayerId | null];
  private readonly tons: readonly THREE.Color[];
  /** un écran d'ordinateur : les nombres y sont plus grands, le doigt n'y vise pas */
  private get grand(): boolean {
    return this.toile.l >= 1000 && this.toile.h >= 700;
  }
  /** le prénom de chaque capitaine, pour dire de qui vient un sort */
  private readonly noms: [string, string] = ['', ''];

  private constructor(
    readonly moteur: Moteur,
    private readonly relief: Relief,
    private readonly terrain: Terrain,
    private readonly foret: Vegetation,
    private readonly feuilles: THREE.Texture,
    private combat: CombatState,
    private readonly pays: Pays,
  ) {
    this.maisons = [combat.attacker.player, combat.defender.player];
    this.tons = this.maisons.map((j) => new THREE.Color(blasonDe(j).champ).offsetHSL(0, 0.2, 0.12));
    this.y0 = relief.hauteur(CX, CZ);
    this.garderobe = new Garderobe(moteur.rendu);
    const sol = (x: number, z: number): number => relief.hauteur(x, z);
    this.cam = new CameraStrategie(30, { x0: CX - 3, x1: CX + 3, z0: CZ - 1.8, z1: CZ + 1.8 }, sol);
    this.cam.min = 4.2;
    this.cam.max = 14;
    this.cam.incl = [...INCLINAISON];
    this.camera = this.cam.camera;
    this.camera.near = 0.1;
    this.camera.far = 160;
    this.ambiance = new Ambiance(moteur.rendu, this.scene, moteur.qualite.ombres);
    this.scene.add(terrain.groupe, foret.groupe);
    this.particules = new Particules(3600, moteur.qualite.particules);
    this.grille = new Grille(this.y0 + 0.012);
    this.contacts = new Contacts(this.y0, 120);
    this.socles = new Socles(this.y0);
    this.contre.target.position.set(CX, this.y0, CZ);
    this.scene.add(this.particules.points, this.grille.mesh, this.contacts.mesh, this.socles.mesh, this.contre, this.contre.target);
    this.etiquettes.className = 'etiquettes';
    this.brume = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
    this.brume.needsUpdate = true;
    this.theatre = {
      scene: this.scene,
      camera: this.camera,
      cam: this.cam,
      particules: this.particules,
      sol: this.y0,
      qualite: moteur.qualite.nom,
      tween: (d, f, doux) => this.tween(d, f, doux),
      attendre: (d) => this.attendre(d),
      son: (x, v, ou) => this.bruit(x, v, ou),
    };
    this.effets = new Effets(this.theatre);
    this.debranche = brancherGestes(
      moteur.canevas,
      this.cam,
      (x, y) => this.viser(x, y),
      {
        clic: (x, y, b) => {
          const c = this.cibler(x, y);
          this.evenements.clic?.(c.h, c.u, c.p, b, x, y, c.mur);
        },
        survol: (x, y) => {
          const c = this.cibler(x, y);
          this.evenements.survol?.(c.h, c.u, c.p, x, y, c.mur);
        },
        /* le doigt qui insiste demande qui c'est ; pendant qu'on range, il tient sa troupe */
        appuyer: (x, y) => {
          if (this.rangement) return false;
          const c = this.cibler(x, y);
          /* personne dessous : un doigt lent reste un toucher, l'ordre part quand il se lève */
          if (!(c.u ?? this.frole)) return false;
          return this.evenements.clic?.(c.h, c.u, c.p, 2, x, y, c.mur) !== false;
        },
        quitter: () => this.evenements.survol?.(null, null, null, 0, 0, null),
        saisir: (x, y, doigt) => this.saisir(x, y, doigt),
        trainer: (x, y) => this.trainer(x, y),
        lacher: (pose) => this.lacher(pose),
      },
      () => this.actif && moteur.tableau === this,
    );
  }

  static async creer(moteur: Moteur, entier: WorldMap, partie: GameState, heure = 0.3, vu: PlayerId | null = null, /** le siège d'ouverture de la démo, dont on connaît le champ : on se passe des lieux que la caméra n'y montre jamais */ allege = false): Promise<SceneCombat> {
    /* on se bat à un étage, et l'autre n'existe pas */
    const etage = etageDe(entier, lieuDuCombat(partie, entier)) as Etage;
    const [monde, g] = [mondeDeLEtage(entier, etage), partieDeLEtage(partie, entier, etage)];
    const c = g.combat!;
    /* une cité jamais vue ne se trahit pas au bout du champ ; celle qu'on assiège est déjà devant nous */
    const connue = (o: MapObject): boolean => !(c.siege && o.data['townUid'] === c.defender.town) && (!vu || isExplored(g, vu, monde, o.at));
    const ville = c.defender.town ? g.towns[c.defender.town] : null;
    const hA = c.attacker.hero ? g.heroes[c.attacker.hero] : null;
    const hD = c.defender.hero ? g.heroes[c.defender.hero] : null;
    const ici = lieuDuCombat(g, monde);
    /* une cité a déjà ses abords : le pays n'y ajoute ni lac, ni carrière, ni sapinière */
    const site = siteDe(monde, ici, c.terrain, c.siege ? undefined : c.region);
    const petit = decouper(monde, ici, c.terrain, c.region, site);
    /* plat jusque sous les corps tombés dans les coins du champ */
    const relief = construireRelief(petit, [{ col: CX, row: CZ, r: RAYON_ARENE + 1.1 }]);
    const [sols, feuilles] = await Promise.all([chargerSols(moteur.qualite), chargerFeuillage(moteur.qualite)]);
    const libres = new Set<number>();
    for (let r = 0; r < ROWS; r++)
      for (let q = 0; q < COLS; q++) {
        const dx = q + 0.5 - CX;
        const dz = r + 0.5 - CZ;
        /* l'arène et tout ce qui masquerait la vue depuis le sud */
        if (Math.hypot(dx, dz * 1.35) < RAYON_ARENE + 0.2 || (dz > 0 && Math.abs(dx) < 7.5 + dz * 0.4)) libres.add(r * COLS + q);
        /* le téléphone tenu droit regarde depuis l'ouest : rien entre lui et le champ */
        if (dx < 0 && Math.abs(dz) < 2.6) libres.add(r * COLS + q);
        if (c.siege && dx > 3 && dx < 12 && Math.abs(dz) < 6) libres.add(r * COLS + q);
      }
    /* sur les cases, le pays se fait discret : aucune mare ne doit passer pour un trou, ni un tapis noyer les troupes */
    const { tapis } = CHAMPS[c.region];
    const part = [1, tapis, 0, tapis * 0.6];
    const pays = new Pays(petit, (i, mesure) => (Math.hypot((i % COLS) + 0.5 - CX, (Math.floor(i / COLS) + 0.5 - CZ) * 1.3) < RAYON_ARENE + 0.4 ? part[mesure]! : 1));
    const foret = new Vegetation(petit, relief, moteur.qualite, feuilles, libres, (x, z) => Math.hypot(x - CX, (z - CZ) * 1.35) < RAYON_ARENE - 0.2, pays);
    const s = new SceneCombat(moteur, relief, new Terrain(relief, sols, pays, etage ? laveDe(petit) : undefined), foret, feuilles, c, pays);
    s.ambiance.heure = heure;
    s.ambiance.meteo = etage ? 'eclaircie' : c.weather;
    s.ambiance.antre = s.antre = etage === 1;
    if (s.antre) for (const l of clartesDeLave(petit)) s.nappe.garder(l);
    s.ambiance.pays = PAYS[c.region].lumiere;
    const graine = (ici.col * 7 + ici.row * 13) % 97;
    const sol = (x: number, z: number): number => relief.hauteur(x, z);
    s.decor = new Decor(sol, s.y0, site, c.region, moteur.qualite, graine, Boolean(c.siege), s.maisons);
    const coins: [number, number][] = [[-2.75, -2.75], [-4.5, 2.1], ...(c.siege ? [] : [[2.75, -2.75], [4.5, 2.1]] as [number, number][])];
    s.feux = new Feux(coins.map(([dx, dz]) => [CX + dx, CZ + dz] as const), sol);
    s.horizon = new Horizon(sol, s.y0, c.region, graine, moteur.qualite);
    s.scene.add(s.decor.groupe, s.horizon.groupe, s.feux.groupe);
    /* sans ce décor on se bat quand même : un fichier absent ne bloque rien */
    await Promise.all([s.dresserObstacles(c, ville?.faction ?? 'granit'), s.dresserLaMachine(c), s.decor.planter().catch(() => undefined), allege ? null : s.horizon.peupler(reperesDe(monde, g, ici, c.region, graine, (o) => connue(o) && !surPlace(o.at.col - Math.floor(ici.col + 0.5 - CX), o.at.row - Math.floor(ici.row + 0.5 - CZ)))).catch(() => undefined)]);
    void s.planterDecor(monde, g, ici, connue, Boolean(c.siege), ville?.faction ?? 'granit', ville?.built ?? [], site === 'lac', allege ? 8 : 19);
    const chefs: [typeof hA, number, number][] = [[hA, -1, 0], [hD, 1, 1]];
    for (const [h, cote] of chefs) {
      if (h) s.noms[cote < 0 ? 0 : 1] = HEROES[h.def]?.name ?? '';
      if (!h || (c.siege && cote === 1)) continue;
      const { nom, morpho } = cavalier(h.def, g.players[h.owner]?.faction ?? 'granit', true);
      void Cavalier.creer(nom, morpho, true).then((f) => {
        if (s.libere) return f.liberer();
        const x = CX + cote * PAS * 9.6;
        const z = CZ - RANG * 4.2;
        f.groupe.position.set(x, relief.hauteur(x, z), z);
        f.orienter(-cote * 1.25);
        f.livree(g.players[h.owner]?.color ?? '#999');
        s.scene.add(f.groupe);
        s.heros[cote < 0 ? 0 : 1] = f;
      });
    }
    await s.synchroniser(c, true);
    s.vetir([...s.piles.values()]);
    return s;
  }

  /** Les autres poses des troupes : elles arrivent une fois le champ dressé, les corps à terre en dernier ; un petit appareil s'en passe. */
  private vetir(l: readonly Pile[]): void {
    for (const quoi of ['garde', 'frappe', 'chute'] as const)
      for (const p of l) {
        if (!p.fig?.peinte || !this.poses(p.creature).includes(quoi)) continue;
        void this.garderobe.prendre(`${p.creature}_${quoi}`).then((m) => {
          if (!m || !p.fig) return;
          p.fig.apprendre(quoi, m);
          if (quoi !== 'chute' || !p.morte || p.groupe.visible) return;
          p.fig.gesir();
          p.groupe.visible = true;
        });
      }
  }
  private poses(creature: string): Attitude[] {
    return attitudesDe(creature).filter((q) => q !== 'chute' || this.moteur.qualite.nom !== 'eco');
  }

  repeter(debut: boolean): THREE.Object3D[] {
    if (debut) this.scene.add(this.effets.coulisses);
    else this.effets.coulisses.removeFromParent();
    return [this.scene];
  }

  activer(post: PostTraitement): void {
    communs.uCarteBrume.value = this.brume;
    communs.uCarteTaille.value.set(COLS, ROWS);
    communs.uFoyers.value = this.nappe.texture;
    communs.uAirPortee.value = 46;
    uPercee.value.z = communs.uTorche.value.w = 0;
    Object.assign(post.etalonnage, { saturation: 1.12, contraste: 1.07, halo: 0.6, vignette: 0.4, maquette: 0.5, peinture: 0, occlusion: true });
    const { ombres, lumieres } = PAYS[this.combat.region].lumiere;
    post.etalonnage.ombres = new THREE.Color(...ombres);
    post.etalonnage.lumieres = new THREE.Color(...lumieres);
    this.ambiance.appliquer();
  }

  /* ───────────────── Décor ───────────────── */

  private async planterDecor(monde: WorldMap, g: GameState, ici: HexCoord, connue: (o: MapObject) => boolean, siege: boolean, faction: FactionId, bati: readonly string[], lac: boolean, loin: number): Promise<void> {
    const x0 = Math.floor(ici.col + 0.5 - CX);
    const z0 = Math.floor(ici.row + 0.5 - CZ);
    const semer = async (toutes: readonly Piece[], x: number, z: number, k = 1): Promise<void> => {
      /* ce qui sort de l'atelier se fond en un seul maillage, comme sur la carte ; un moulin garde sa roue, donc reste à part */
      const volumes = toutes.filter((p) => ficheBatie(p.m) && !ficheBatie(p.m)!.mobiles);
      if (volumes.length) {
        const m = await fondre(volumes.map((p) => ({ ...p, t: p.t * k, x: (p.x ?? 0) * k, z: (p.z ?? 0) * k })), (a, b) => this.relief.hauteur(x + a, z + b)).catch(() => null);
        if (this.libere) return m?.geometry.dispose();
        if (m) this.scene.add(m);
        m?.position.set(x, 0, z);
      }
      for (const p of toutes) {
        if (volumes.includes(p)) continue;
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
      if (!surPlace(x, z, loin)) continue;
      if (o.kind === 'ville' && !connue(o)) continue;
      /* rien ne se bâtit au milieu du lac */
      if (lac && z < CZ - 4 && this.relief.hauteur(x, z) < this.y0 - 0.25) continue;
      const v = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : null;
      void semer(lieu(o, v?.faction ?? 'granit', v?.built).pieces, x, z);
    }
    if (!siege) return;
    /* derrière le rempart, la cité telle qu'on la voit sur la carte, et son donjon si elle en a un */
    await semer(cite(faction, bati, true).pieces, CX + 5.2, CZ - 3.7, 1.4);
    if (defenseDe(bati) > 3) await semer([donjon(faction, 0.21, 0, 0)], CX + 4.8, CZ - 2.15);
    for (const [dx, dz, t, r] of [[4.7, -0.55, 1.35, -1.9], [4.75, 1.75, 1.35, -1.2]] as const) {
      const m = await exemplaire('auberge', t, { habit: { horsCarte: true, lueur: 2.2 } }).catch(() => null);
      if (!m || this.libere) return;
      m.position.set(CX + dx, this.relief.hauteur(CX + dx, CZ + dz) - 0.02, CZ + dz);
      m.rotation.y = m.userData['peint'] ? 0 : r;
      this.scene.add(m);
    }
  }

  private async dresserObstacles(c: CombatState, faction: FactionId): Promise<void> {
    this.assiege = Boolean(c.siege);
    this.place = new Place(faction, rangAssiege(c.obstacles), matiereFeuillage(this.feuilles, 0.04, this.moteur.qualite, true));
    const attente: Promise<void>[] = [];
    for (const o of c.obstacles) {
      const p = centreHex(o.at, this.y0);
      const clef = `${o.at.col},${o.at.row}`;
      if (this.assiege && (o.kind === 'mur' || o.kind === 'porte')) this.dresserMur(o);
      else if (o.kind === 'tour' && o.state === 2) this.ruinerTour(o);
      else if (o.kind === 'tour') {
        const g = this.place.tour(o.force);
        g.position.copy(this.surLeMur(o.at));
        this.poserOuvrage(clef, g, o.state ?? 0);
      } else if (o.kind !== 'fosse') {
        const nom = obstacleDe(c.region, o, this.assiege);
        attente.push(
          (nom ? batisse(nom).then((m) => (m.scale.setScalar((PAS / CASE) * 1.18), m)) : rocherDeCase(this.moteur.qualite, PAS, o.at.col * 3 + o.at.row))
            .catch(() => rocherDeCase(this.moteur.qualite, PAS, o.at.col * 3 + o.at.row))
            .then((m) => {
              m.position.copy(p);
              /* de trois quarts, d'un côté ou de l'autre : le volume se lit, et deux voisins ne sont pas jumeaux */
              m.rotation.y = (alea(o.at.col, o.at.row, 92) - 0.5) * 1.5;
              this.scene.add(m);
              this.murs.set(clef, { groupe: m, etat: 0, pied: 0.34 });
            })
            .catch(() => undefined),
        );
      }
    }
    await Promise.all(attente);
  }
  /** La catapulte, derrière les lignes de l'assaillant, et l'état de chaque ouvrage au-dessus de lui. */
  private async dresserLaMachine(c: CombatState): Promise<void> {
    if (!c.siege) return;
    const pans = SIEGE_SEGMENT_ROWS.map((_, i) => segmentHexes(i).filter((h) => fortificationAt(c, h)?.kind === 'mur'));
    const tours = c.obstacles.filter((o) => o.kind === 'tour').map((o) => [o.at]);
    for (const cases of [...pans, [PORTE], ...tours]) {
      const e = document.createElement('div');
      e.className = 'ouvrage';
      e.append(document.createElement('i'));
      this.etiquettes.append(e);
      const tour = tours.includes(cases as [HexCoord]);
      const milieu = cases.length > 2 ? cases[1]! : cases[0]!;
      const en = this.surLeMur(milieu).setY(this.y0 + (tour ? 1.72 : milieu.row === SIEGE_GATE_ROW ? 1.2 : 0.98));
      if (cases.length === 4) en.z += RANG * 0.5;
      /* vu de face, au téléphone, le faîte d'un mur se perd parmi ceux qu'il protège : la jauge va sur la pierre */
      const porte = !tour && milieu.row === SIEGE_GATE_ROW;
      const face = new THREE.Vector3(en.x - PAS * 0.6, this.y0 + (porte ? 0.8 : 0.42), en.z);
      /* de côté, chaque jauge à sa hauteur : sur le battant, sur le faîte du mur, à mi-tour */
      const jauge = en.clone().setY(this.y0 + (tour ? 0.95 : porte ? 0.5 : 0.98));
      this.ouvrages.push({ cases, tour, en, jauge, face, e });
    }
    if (!c.catapulte) return;
    const [x, z] = [CX - PAS * 8.75, CZ - RANG * 0.9];
    /* sans son modèle, la pierre part quand même */
    this.machine = await Catapulte.creer(this.theatre, this.effets, new THREE.Vector3(x, this.relief.hauteur(x, z), z)).catch(() => null);
    if (this.machine) this.scene.add(this.machine.groupe);
  }

  private jauger(c: CombatState): void {
    const but = c.catapulte ? cibleDeCatapulte(c) : null;
    for (const { cases, e } of this.ouvrages) {
      const o = fortificationAt(c, cases[0]!);
      if (this.promis.has(`${cases[0]!.col},${cases[0]!.row}`)) continue;
      const debout = Boolean(o && o.state !== 2 && o.hpMax);
      e.hidden = !debout;
      if (!o || !debout) continue;
      e.style.setProperty('--k', ((o.hp ?? 0) / o.hpMax!).toFixed(3));
      e.classList.toggle('fendu', o.state === 1);
      e.classList.toggle('entame', (o.hp ?? 0) < o.hpMax!);
      e.classList.toggle('mire', but !== null && cases.some((h) => hexDistance(h, but) === 0));
    }
  }

  /** Les ouvrages que la troupe en jeu peut frapper à la main, ce tour-ci : un cercle discret le dit. */
  prenables(l: ReadonlySet<number>): void {
    this.aPortee = l;
    for (const { cases, e } of this.ouvrages) e.classList.toggle('prenable', cases.some((h) => l.has(hexKey(h))));
  }

  private aPortee: ReadonlySet<number> = new Set();

  private jaugeDe(o: { jauge: THREE.Vector3; face: THREE.Vector3 }): THREE.Vector3 {
    return this.portrait ? o.face : o.jauge;
  }

  /** On choisit ce que la catapulte abattra : chaque ouvrage debout se cercle. */
  pointer(oui: boolean): void {
    this.etiquettes.classList.toggle('pointage', oui);
  }

  /** L'ouvrage debout le plus proche du doigt, à l'écran : un mur se touche par son faîte autant que par son pied. */
  ouvrageSous(x: number, y: number): HexCoord | null {
    const vu = this.ouvrageVu(this.rayon(x, y));
    if (vu) return vu.h;
    const r = this.moteur.canevas.getBoundingClientRect();
    let mieux: HexCoord | null = null;
    let d = 46;
    for (const { cases, en } of this.ouvrages)
      for (const h of cases) {
        if ((fortificationAt(this.combat, h)?.state ?? 2) === 2) continue;
        const pied = centreHex(h, this.y0);
        for (const haut of [0.2, (en.y - this.y0) * 0.7]) {
          const q = this.ecran(new THREE.Vector3(en.x, this.y0 + haut, pied.z));
          const e = q ? Math.hypot(q.x - x + r.left, q.y - y + r.top) : Infinity;
          if (e < d) [d, mieux] = [e, h];
        }
      }
    return mieux;
  }

  private place!: Place;
  private assiege = false;
  private granit: THREE.MeshStandardMaterial | null = null;

  /** Seulement les volumes fabriqués pour ce combat, y compris les pans en
   * train de tomber. Les modèles empruntés au décor restent dans leur cache. */
  private readonly volumesDuCombat = new Set<THREE.Object3D>();

  private poserOuvrage(clef: string, groupe: THREE.Object3D, etat: number): void {
    this.volumesDuCombat.add(groupe);
    this.scene.add(groupe);
    this.murs.set(clef, { groupe, etat });
  }

  /** La pierre qui cache une troupe se laisse voir au travers : on n'attaque bien que ce qu'on voit. */
  private devoiler(dt: number): void {
    const voulus = new Set<string>();
    for (const p of this.piles.values()) if (!p.morte) for (const k of p.derriere ?? []) voulus.add(k);
    for (const [clef, m] of this.murs) {
      const but = voulus.has(clef) && m.etat !== 2 ? VOILE : 1;
      const v = m.voile;
      if (!v && but === 1) continue;
      if (!v) m.voile = { k: 1, pieces: [] };
      const q = m.voile!;
      if (!q.pieces.length) {
        const doubles = new Map<THREE.Material, THREE.Material>();
        m.groupe.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh || Array.isArray(mesh.material)) return;
          const d = doubles.get(mesh.material) ?? mesh.material.clone();
          /* `clone` oublie l'habillage du jeu : lumière, mousse, neige */
          [d.onBeforeCompile, d.customProgramCacheKey, d.transparent] = [mesh.material.onBeforeCompile, mesh.material.customProgramCacheKey, true];
          doubles.set(mesh.material, d);
          q.pieces.push({ mesh, avant: mesh.material, apres: d });
          mesh.material = d;
        });
      }
      q.k += THREE.MathUtils.clamp(but - q.k, -dt * 2.2, dt * 2.2);
      for (const { apres } of q.pieces) apres.opacity = q.k;
      if (q.k >= 1) this.refermer(m);
    }
  }

  private refermer(m: { voile?: Voile }): void {
    for (const { mesh, avant, apres } of m.voile?.pieces ?? []) {
      mesh.material = avant;
      apres.dispose();
    }
    delete m.voile;
  }

  /** Les ouvrages debout qui passent devant son corps. */
  private couvertures(p: Pile): string[] {
    const o = this.camera.position;
    const haut = p.h * (p.fig?.groupe.scale.x ?? 1);
    return [0.3, 0.7].flatMap((k) => {
      const en = p.groupe.position.clone().setY(p.groupe.position.y + haut * k);
      const loin = en.distanceTo(o);
      return this.ouvragesVus(new THREE.Ray(o.clone(), en.sub(o).normalize())).flatMap((m) => (m.loin < loin ? [`${m.h.col},${m.h.row}`] : []));
    });
  }

  private libererOuvrage(groupe: THREE.Object3D): void {
    if (this.volumesDuCombat.delete(groupe)) groupe.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
  }

  private dresserMur(o: CombatObstacle): void {
    const clef = `${o.at.col},${o.at.row}`;
    const ancien = this.murs.get(clef);
    if (ancien) this.refermer(ancien);
    const vieux = ancien?.groupe;
    vieux?.removeFromParent();
    const etat = o.state ?? 0;
    /* le battant s'abat depuis sa place, pas depuis l'herbe où le pont était couché */
    if (o.kind === 'porte' && etat === 2) this.pont?.pencher((this.baisse = 0));
    const m = o.kind === 'porte' ? this.place.porte(RANG, etat) : this.place.mur(RANG * 1.04, etat, o.at.row + 5);
    m.position.copy(this.surLeMur(o.at));
    /* par la brèche on passe : ses pierres restent basses, et le vert de la case se voit entre elles */
    if (o.kind === 'mur' && etat === 2) m.scale.y = GRAVATS;
    this.poserOuvrage(clef, m, etat);
    if (o.kind === 'porte') {
      /* une partie commencée avant garde sa porte close, pour tout le monde */
      this.pont = this.assiege && regles(this.combat).pontLevis ? PontLevis.de(m) : null;
      this.pont?.pencher(this.baisse);
    }
    if (vieux && this.assiege && etat === 2) this.ecrouler(vieux, m, o.kind === 'porte');
    else if (vieux) this.libererOuvrage(vieux);
  }

  /** Ce qui reste d'une tour : une souche haute, où l'on ne passe pas. Une brèche, elle, n'est qu'un lit de pierres. */
  private ruinerTour(o: CombatObstacle): void {
    /* les tours des anciens sièges, dans la cour, n'arrêtent plus personne une fois à terre */
    const ruine = this.place.mur(RANG, o.barre ? 1 : 2, o.at.row);
    ruine.scale.y = o.barre ? 0.6 : GRAVATS;
    ruine.position.copy(this.surLeMur(o.at));
    this.poserOuvrage(`${o.at.col},${o.at.row}`, ruine, 2);
  }

  /** Le mur d'une place est droit : on y gomme le décalage d'un rang sur deux. Une tour bâtie dans la cour, elle, reste sur sa case. */
  private surLeMur(h: HexCoord): THREE.Vector3 {
    const p = centreHex(h, this.y0);
    if (h.col === SIEGE_WALL_COL) p.x = centreHex({ col: SIEGE_WALL_COL, row: 0 }).x + PAS * 0.25;
    return p;
  }

  /* ───────────────── Le pont-levis ───────────────── */

  private pont: PontLevis | null = null;
  /** de 0, levé, à 1, couché dans l'herbe */
  private baisse = 0;
  private abaisse = false;
  /** troupes de la place en train de le franchir */
  private passages = 0;
  private annonce = false;

  /** Il s'abaisse devant les troupes de la place, et se relève dès que la dernière a passé. */
  private manoeuvrer(dt: number): void {
    if (!this.pont) return;
    const dessus = (p: Pile): boolean => !p.morte && p.camp === 1 && [p.hex.col, ...(p.grande ? [p.hex.col + 1] : [])].some((col) => col === PORTE.col || col === PIED_DU_PONT.col) && p.hex.row === PORTE.row;
    const ouvrir = this.passages > 0 || [...this.piles.values()].some(dessus);
    const la = this.surLeMur(PORTE);
    if (ouvrir !== this.abaisse) {
      this.abaisse = ouvrir;
      this.bruit('treuil', ouvrir ? 0.8 : 0.5, la);
    }
    const but = ouvrir ? 1 : 0;
    if (this.baisse === but) return;
    this.baisse = THREE.MathUtils.clamp(this.baisse + (ouvrir ? dt / 0.5 : -dt / 0.7), 0, 1);
    /* il tombe de tout son poids, et remonte au treuil */
    this.pont.pencher(ouvrir ? this.baisse ** 1.8 : THREE.MathUtils.smoothstep(this.baisse, 0, 1));
    if (this.baisse !== but) return;
    this.bruit('masse', ouvrir ? 0.55 : 0.3, la);
    if (!ouvrir) return;
    this.cam.secouer(0.02);
    this.particules.emettre({ grain: 'poussiere', en: centreHex(PIED_DU_PONT, this.y0 + 0.04), nombre: 16, couleur: 0xa89878, rayon: 0.24, vitesse: 0.5, duree: 0.9, taille: 0.24 });
  }

  /** La brèche s'ouvre sous les yeux : le pan bascule dans la cour et s'y défait, le battant de la porte s'abat d'un bloc. */
  private ecrouler(vieux: THREE.Object3D, ruine: THREE.Object3D, porte: boolean): void {
    const pivot = new THREE.Group();
    const tombe = porte ? vieux.getObjectByName('battant') : vieux;
    if (!tombe) return this.libererOuvrage(vieux);
    if (porte) {
      // Le battant reste au sol avec la ruine. Seul l'ancien châtelet disparaît.
      tombe.position.x = 0;
      ruine.add(pivot);
    } else {
      pivot.position.copy(vieux.position);
      tombe.position.set(0, 0, 0);
      ruine.scale.y = 0.01;
      this.scene.add(pivot);
    }
    pivot.add(tombe);
    if (porte) this.libererOuvrage(vieux);
    void this.tween(porte ? 0.5 : 0.7, (k) => {
      pivot.rotation.z = -k * k * (porte ? Math.PI / 2 - 0.05 : 1.15);
      if (porte) return;
      pivot.position.y = this.y0 - k * k * 0.5;
      ruine.scale.y = Math.max(0.01, k * GRAVATS);
    }, false).then(() => {
      if (porte) this.effets.fracasser(ruine.position.clone().add(new THREE.Vector3(0.3, 0.05, 0)), 0.3, 'porte_brisee');
      else {
        pivot.removeFromParent();
        this.libererOuvrage(vieux);
      }
    });
  }

  private majMurs(c: CombatState): void {
    this.jauger(c);
    for (const o of c.obstacles) {
      const clef = `${o.at.col},${o.at.row}`;
      if (this.promis.has(clef)) continue;
      const m = this.murs.get(clef);
      if (!m) {
        if (o.kind === 'braise') this.allumer(o, clef);
        else if (o.kind !== 'porte' && o.kind !== 'tour' && o.kind !== 'fosse') this.dresserPierreLevee(o, clef);
        continue;
      }
      if ((o.kind === 'mur' || o.kind === 'porte') && m.etat !== (o.state ?? 0)) {
        this.effets.fracasser(m.groupe.position.clone().add(new THREE.Vector3(0, 0.35, 0)), (o.state ?? 0) === 2 ? 1 : 0.55);
        this.dresserMur(o);
      } else if (o.kind === 'tour' && o.state === 2 && m.etat !== 2) {
        /* abattue par la catapulte : elle ne tire plus, il faut que cela se voie */
        this.effets.fracasser(m.groupe.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 1);
        this.refermer(m);
        m.groupe.removeFromParent();
        this.libererOuvrage(m.groupe);
        this.ruinerTour(o);
      }
    }
    const la = new Set(c.obstacles.map((o) => `${o.at.col},${o.at.row}`));
    for (const [k, m] of this.murs)
      if (!la.has(k)) {
        this.refermer(m);
        m.groupe.removeFromParent();
        this.libererOuvrage(m.groupe);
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
    this.poserOuvrage(clef, g, o.state ?? 0);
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
    this.poserOuvrage(clef, g, o.state ?? 0);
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

  /** Où se tient une troupe dont la tête est en `h` : au milieu de sa case, ou à cheval sur ses deux cases. */
  private poste(p: { camp: 0 | 1; grande: boolean }, h: HexCoord): THREE.Vector3 {
    const v = centreHex(h, this.y0);
    if (p.grande) v.x += p.camp === 0 ? -PAS / 2 : PAS / 2;
    return v;
  }

  private async creerPile(u: CombatUnit): Promise<Pile> {
    const groupe = new THREE.Group();
    const grande = unitHexes(u).length > 1;
    groupe.position.copy(this.poste({ camp: u.side, grande }, u.at));
    this.scene.add(groupe);
    const e = document.createElement('div');
    e.className = 'pile';
    for (const [k, v] of Object.entries(livreeDe(this.maisons[u.side]))) e.style.setProperty(k, v);
    const [effectif, etats] = [document.createElement('b'), document.createElement('i')];
    effectif.textContent = String(u.count);
    e.append(effectif, etats);
    this.etiquettes.append(e);
    const cap = u.side === 0 ? Math.PI / 2 : -Math.PI / 2;
    const p: Pile = { uid: u.uid, camp: u.side, creature: u.creature, groupe, fig: null, hex: { ...u.at }, grande, cap, capVoulu: cap, compte: u.count, etiquette: e, effectif, signes: etats, etats: '', traces: null, h: 0.6, morte: !u.alive };
    if (p.morte) {
      e.style.display = 'none';
      groupe.visible = false;
    }
    this.piles.set(u.uid, p);
    const m = morphologie(u.creature);
    const f = await Creature.creer(u.creature, { ...m, hauteur: gabarit(m.hauteur) }, true).catch(() => null);
    if (f && !this.libere && this.piles.get(u.uid) === p) {
      p.fig = f;
      p.h = f.cime;
      f.regarder(u.side === 0);
      f.orienter(cap);
      groupe.add(f.groupe);
      /* en volume, un mort n'attend aucun dessin : il gît là où il est tombé */
      if (p.morte && !f.peinte) {
        f.gesir();
        groupe.visible = true;
      }
    }
    if (!p.morte) this.marquer(p, u);
    return p;
  }

  /** Ce qui dure se voit : les signes au-dessus du nombre, la trace sur le champ. */
  private marquer(p: Pile, u: CombatUnit): void {
    const l = etatsDe(u);
    const clef = l.join();
    if (clef === p.etats) return;
    p.etats = clef;
    /* le reflet, toute la maison des Fades l'a en entrant : un liseré suffit, sept signes pareils ne distinguent personne */
    p.signes.innerHTML = signes(l.filter((x) => x !== 'reflet'));
    p.etiquette.classList.toggle('reflet', l.includes('reflet'));
    p.traces ??= new Traces(this.effets, this.particules, p.groupe, p.h);
    p.traces.regler(l);
  }

  async synchroniser(c: CombatState, immediat = false): Promise<void> {
    this.combat = c;
    this.promis.clear();
    this.majMurs(c);
    const attente: Promise<unknown>[] = [];
    const vus = new Set<string>();
    for (const u of c.units) {
      if (!u.alive) {
        const p = this.piles.get(u.uid);
        if (p && !p.morte) this.enterrer(p);
        /* bataille reprise en route : qui est déjà tombé gît là où il était */
        else if (!p && immediat && (FICHES[u.creature] || this.poses(u.creature).includes('chute'))) attente.push(this.creerPile(u));
        continue;
      }
      vus.add(u.uid);
      let p = this.piles.get(u.uid);
      if (p?.morte && p.fig?.gisant) {
        p.morte = false;
        p.etiquette.style.display = '';
        attente.push(p.fig.jouer('releve'));
      } else if (p?.morte) {
        this.piles.delete(u.uid);
        p.etiquette.remove();
        p.groupe.removeFromParent();
        p = undefined;
      }
      if (!p) {
        attente.push(this.creerPile(u).then((q) => (immediat ? undefined : this.vetir([q]))));
        continue;
      }
      if (p.hex.col !== u.at.col || p.hex.row !== u.at.row) {
        const de = p.groupe.position.clone();
        const vers = this.poste(p, u.at);
        p.hex = { ...u.at };
        const q = p;
        if (immediat) q.groupe.position.copy(vers);
        else attente.push(this.tween(0.3, (k) => q.groupe.position.lerpVectors(de, vers, k)));
      }
      this.compter(p, u.count);
      this.marquer(p, u);
      p.etiquette.classList.toggle('garde', u.defending);
      p.capVoulu = p.camp === 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    await Promise.all(attente);
  }

  private compter(p: Pile, n: number): void {
    if (p.compte === n) return;
    p.compte = n;
    p.effectif.textContent = String(Math.max(0, n));
    p.etiquette.classList.remove('frappe');
    void p.etiquette.offsetWidth;
    p.etiquette.classList.add('frappe');
  }

  private enterrer(p: Pile): void {
    p.morte = true;
    p.etiquette.style.display = 'none';
    p.traces?.regler([]);
    p.etats = '';
    p.signes.innerHTML = '';
    /* peint à terre, il y reste jusqu'à la fin de la bataille */
    if (p.fig) void p.fig.jouer('mort').then(() => (p.groupe.visible = p.fig!.gisant));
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
    this.realisateur.tourner();
    const grace = coupDeGrace(lignes, apres);
    let round = avant.round;
    let dite: CombatLogEntry | null = null;
    for (const l of lignes) if (nombre(l.detail, 'catapulte')) for (const h of this.pans(texte(l.detail, 'cible'))) this.promis.add(`${h.col},${h.row}`);
    for (let i = 0; i < lignes.length; i++) {
      if (this.libere) return;
      const e = lignes[i]!;
      /* la phrase s'écrit quand le geste est fini : elle n'en dit pas l'issue d'avance */
      if (dite) this.evenements.journal?.(dite);
      dite = e;
      const d = e.detail;
      const uid = texte(d, 'unite');
      const p = uid ? this.piles.get(uid) : undefined;
      if (e.round > round) {
        round = e.round;
        this.clamer(`Round ${round}`, 0xffc24a, 'round');
        /* les tours, la pierre et le venin ouvrent le round : on leur laisse un souffle, qu'on ne les prenne pas pour la suite du coup d'avant */
        if (e.kind !== 'info') await this.attendre(0.5);
      }
      if (e.kind === 'attaque') await this.assaut(e, e === grace);
      else if (e.kind === 'mort' || e.kind === 'sort') {
        /* un sort et tous ses effets, ou toutes les chutes d'un coup, se jouent ensemble */
        const suite = [e];
        while (lignes[i + 1]?.kind === e.kind && nombre(lignes[i + 1]!.detail, 'cout') === null) {
          suite.push(lignes[++i]!);
        }
        dite = suite.at(-1)!;
        await (e.kind === 'sort' ? this.sortilege(suite, apres, grace !== null && suite.includes(grace)) : this.tomber(suite));
      } else if (e.kind === 'capacite') await this.capacite(e, p, apres);
      else if (e.kind === 'moral' || e.kind === 'fortune') {
        if (p) {
          const presage = nombre(d, 'presage');
          const bon = presage !== null ? presage > 0 : /^(Élan|Fortune !)/.test(e.text);
          if (presage === 0) {
            this.mention(p, 'Rien à signaler', 'gris');
            await this.attendre(0.4);
            continue;
          }
          this.mention(p, e.kind === 'moral' ? (bon ? 'Élan : rejoue !' : 'Flottement…') : presage !== null ? (bon ? 'Bon présage' : 'Mauvais présage') : bon ? 'Fortune !' : 'Malchance…', bon ? 'or' : 'gris');
          this.bruit(bon ? 'faveur' : 'malefice', 0.6, p.groupe.position);
          this.eclore(p, bon ? OR : [0xc8d4e0, 0x74869a, 0x2a3038]);
          await this.attendre(0.5);
        }
      } else if (p) {
        const col = nombre(d, 'colonne');
        const row = nombre(d, 'ligne');
        if (col !== null && row !== null) await this.marcher(p, { col, row });
        else if (/se met(tent)? en défense/.test(e.text)) {
          this.mention(p, 'En garde', 'bleu');
          this.bruit('lame', 0.45, p.groupe.position);
          this.eclore(p, [0xf0f8ff, 0x7fb8ff, 0x22303c]);
          await this.attendre(0.42);
        } else if (/patiente(nt)?\b/.test(e.text)) {
          this.mention(p, 'Attend', 'gris');
          await this.attendre(0.3);
        }
      } else if (texteOuNombre(d, 'fuite') || texteOuNombre(d, 'rancon')) {
        this.clamer(texteOuNombre(d, 'fuite') ? 'Le capitaine s’enfuit !' : 'Rançon payée', 0xc8d4e0, 'round');
        await this.attendre(0.9);
      }
    }
    if (this.libere) return;
    if (dite) this.evenements.journal?.(dite);
    await this.synchroniser(apres);
  }

  /** Les troupes anéanties s'effondrent, l'une sur l'autre. */
  private async tomber(l: readonly CombatLogEntry[]): Promise<void> {
    for (const e of l) {
      const m = this.piles.get(texte(e.detail, 'cible') ?? '');
      if (!m || m.morte) continue;
      this.bruit('mort', 1, m.groupe.position);
      this.compter(m, 0);
      this.enterrer(m);
      const p = m.groupe.position.clone().add(new THREE.Vector3(0, 0.15, 0));
      this.effets.onde(p, 0.8, [0, 0x8d7a60, 0], 0.7);
      /* un corps qui reste : un peu de poussière, qu'on le voie tomber ; sinon la fumée couvre sa disparition */
      this.particules.emettre({ grain: 'fumee', en: p, nombre: m.fig?.tombera ? 5 : 18, couleur: m.fig?.tombera ? 0x8d8068 : 0x6a6058, rayon: 0.24, vitesse: 0.35, vers: new THREE.Vector3(0, 0.3, 0), duree: 1.9, taille: 0.5 });
      this.particules.emettre({ grain: 'magie', en: p, nombre: m.fig?.tombera ? 10 : 22, couleur: 0xff9a3c, couleur2: 0xfff0c0, rayon: 0.25, vitesse: 0.15, vers: new THREE.Vector3(0, 0.8, 0), duree: 1.6, taille: 0.055, etale: 0.5 });
      await this.attendre(0.14);
    }
    await this.attendre(0.45);
  }

  /** Ce que font les troupes hors des coups ordinaires : venin, bloc lancé, souffle, soin. */
  private async capacite(e: CombatLogEntry, p: Pile | undefined, apres: CombatState): Promise<void> {
    const d = e.detail;
    if (nombre(d, 'catapulte')) return this.bombarder(d, apres);
    const c = this.piles.get(texte(d, 'cible') ?? '');
    /* venin et feu du fossé rongent la pile elle-même ; seul un bloc jeté au mur ne compte pas de pertes */
    const blesse = c ?? (nombre(d, 'pertes') !== null ? p : undefined);
    const pris = nombre(d, 'degats') ?? 0;
    if (blesse && pris > 0) {
      const en = this.coeur(blesse);
      if (p && p !== blesse) {
        /* le colosse arrache un bloc et le lance */
        this.regarder(p, en);
        void p.fig?.jouer('tir');
        await this.effets.rocher(this.main(p, en), en, 0.15);
      } else if (/venin/i.test(e.text)) {
        this.effets.maudire(blesse.groupe.position, blesse.h, VENIN);
        this.bruit('malefice', 0.7, blesse.groupe.position);
      } else if (/souffle/i.test(e.text)) this.effets.exploser(en, 0.5, VENIN);
      else if (/braises/i.test(e.text)) this.effets.brasier(blesse.groupe.position, 0.2, 5, FEU, 0.8);
      this.encaisser(blesse, null, pris, nombre(d, 'pertes') ?? 0);
      return this.attendre(0.45);
    }
    if (nombre(d, 'structure') !== null) {
      const breche = apres.obstacles.filter((x) => x.state === 2 && !this.promis.has(`${x.at.col},${x.at.row}`) && (this.murs.get(`${x.at.col},${x.at.row}`)?.etat ?? 2) !== 2);
      const en = breche.reduce((v, x) => v.addScaledVector(centreHex(x.at, this.y0), 1 / breche.length), new THREE.Vector3());
      const touche = this.ouvrages.find(({ cases }) => cases.some((h) => (fortificationAt(this.combat, h)?.hp ?? 0) > (fortificationAt(apres, h)?.hp ?? 0) && !this.promis.has(`${h.col},${h.row}`)));
      if (breche.length && this.approcher('breche', en, 0.3)) await this.attendre(0.3);
      this.majMurs(apres);
      if (touche) this.direOuvrage(touche, breche.length > 0, nombre(d, 'degats') ?? 0);
      return this.attendre(breche.length ? 0.7 : 0.35);
    }
    if (p && pris > 0) {
      const o = apres.obstacles.find((x) => this.murs.has(`${x.at.col},${x.at.row}`) && this.murs.get(`${x.at.col},${x.at.row}`)!.etat !== (x.state ?? 0));
      if (!o || !/lance/.test(e.text)) return this.cogner(p);
      const en = centreHex(o.at, this.y0 + 0.4);
      this.regarder(p, en);
      void p.fig?.jouer('tir');
      return this.effets.rocher(this.main(p, en), en, 0.15);
    }
    const cible = c ?? p;
    if (!cible) return;
    if (nombre(d, 'reflet')) return this.dedoubler(cible);
    if (nombre(d, 'etouffe')) {
      this.effets.maudire(cible.groupe.position, cible.h, SOMMEIL);
      this.bruit('malefice', 0.6, cible.groupe.position);
      this.mention(cible, 'Plus d’air !', 'gris');
      return this.attendre(0.4);
    }
    const soin = nombre(d, 'soin');
    this.bruit(soin ? 'soin' : 'faveur', 0.6, cible.groupe.position);
    this.eclore(cible, soin ? EAU : OR);
    this.mention(cible, soin ? `+${soin} vie` : court(e.text), soin ? 'vert' : 'or');
    if (p?.fig) await p.fig.jouer('sort');
    else await this.attendre(0.4);
  }

  /** Le coup n'a trouvé qu'un reflet : il se brise, et la troupe reparaît juste à côté. */
  private async dedoubler(p: Pile): Promise<void> {
    const en = this.coeur(p);
    this.effets.onde(p.groupe.position.clone().add(new THREE.Vector3(0, 0.06, 0)), 0.9, MIROIR, 0.7);
    this.effets.eclairer(p.groupe.position, MIROIR[1], 4);
    this.particules.emettre({ grain: 'magie', en, nombre: 26, couleur: MIROIR[1], couleur2: MIROIR[0], rayon: 0.26, vitesse: 0.7, duree: 0.8, taille: 0.075, etale: 0.5 });
    this.bruit('spectre', 0.6, p.groupe.position);
    this.mention(p, 'Un reflet !', 'bleu');
    const de = p.groupe.position.clone();
    const cote = p.camp === 0 ? -0.3 : 0.3;
    /* le reflet s'efface, puis la troupe se montre un pas en retrait et reprend sa place */
    await this.tween(0.2, (k) => p.fig?.paraitre(1 - 0.92 * k));
    await this.tween(0.42, (k) => {
      p.fig?.paraitre(0.08 + 0.92 * k);
      p.groupe.position.set(de.x + cote * (1 - k), de.y, de.z);
    });
    p.fig?.paraitre(1);
    p.groupe.position.copy(de);
  }

  /** Toutes les cases que désigne la cible d'un tir : un pan de mur tombe d'un seul tenant. */
  private pans(cible: string | null): HexCoord[] {
    const at = cible ? parseFortificationUid(cible) : null;
    const s = at && fortificationAt(this.combat, at)?.kind === 'mur' ? segmentOf(at) : null;
    return s !== null ? segmentHexes(s).filter((h) => fortificationAt(this.combat, h)?.kind === 'mur') : at ? [at] : [];
  }

  /** La pierre du round : elle ébranle l'ouvrage, ouvre la brèche, ou laboure le pré. */
  private async bombarder(d: CombatLogEntry['detail'], apres: CombatState): Promise<void> {
    const pans = this.pans(texte(d, 'cible'));
    const o = this.ouvrages.find((x) => x.cases.some((h) => pans.some((q) => hexDistance(h, q) === 0)));
    if (!o || !pans.length) return;
    const [rate, breche] = [nombre(d, 'rate') === 1, nombre(d, 'breche') === 1];
    const { tour } = o;
    const but = o.en.clone().setY(this.y0 + (rate ? 0.04 : tour ? 0.85 : 0.5));
    but.x -= rate ? 0.95 : tour ? 0.2 : 0.16;
    if (rate) but.z += (this.battement % 3) * 0.3 - 0.3;
    if (breche) this.approcher('breche', o.en.clone().setY(this.y0), 1.45);
    if (this.machine) await this.machine.tirer(but);
    else await this.effets.rocher(new THREE.Vector3(CX - PAS * 9, this.y0 + 1, but.z), but, 0.12);
    if (rate) {
      this.effets.labourer(but);
      this.dire(but.clone().add(new THREE.Vector3(0, 0.5, 0)), 'Raté !', 'gris');
      return this.attendre(0.4);
    }
    for (const h of pans) this.promis.delete(`${h.col},${h.row}`);
    this.effets.fracasser(but, breche ? 1.1 : 0.7, breche ? (o.cases[0]!.row === SIEGE_GATE_ROW && !tour ? 'porte_brisee' : 'breche') : 'impact_mur');
    this.cam.secouer(breche ? 0.14 : 0.07);
    this.majMurs(apres);
    this.direOuvrage(o, breche, nombre(d, 'degats') ?? 0);
    await this.attendre(breche ? 0.95 : 0.4);
  }
  /** Ce qu'un ouvrage vient de perdre, qui que ce soit qui l'ait frappé. */
  private direOuvrage(o: { cases: readonly HexCoord[]; tour: boolean; en: THREE.Vector3 }, tombe: boolean, degats: number): void {
    const porte = !o.tour && o.cases.length === 1;
    this.dire(o.en, tombe ? (o.tour ? 'La tour s’écroule !' : porte ? 'La porte cède !' : 'Brèche !') : `−${degats} sur ${o.tour ? 'la tour' : porte ? 'la porte' : 'le mur'}`, tombe ? 'or' : this.monCamp === 1 ? 'rouge' : 'or');
  }

  private async marcher(p: Pile, vers: HexCoord): Promise<void> {
    const u = this.combat.units.find((x) => x.uid === p.uid);
    if (!u) return;
    const vol = Boolean(unitDef(u).flying);
    const l = hexPath(this.combat, { ...u, at: p.hex }, vers) ?? hexLine(p.hex, vers);
    const pts = l.map((h) => this.poste(p, h));
    if (pts.length < 2) return;
    pts[0] = p.groupe.position.clone();
    const courbe = new THREE.CatmullRomCurve3(vol ? [pts[0]!, pts[pts.length - 1]!] : pts, false, 'centripetal', 0.5);
    const n = pts.length - 1;
    if (p.fig) p.fig.marche = true;
    const { allure: port } = morphologie(p.creature);
    const sabots = port === 'cavalier' || /_t5/.test(p.creature);
    const lourd = port === 'colosse';
    if (vol) this.bruit('ailes', 1, p.groupe.position);
    let der = -1;
    /* le darbon passe dessous : il plonge, la terre se soulève sur son passage, il ressort */
    const sape = !vol && n > 1 && Boolean(unitDef(u).abilities.some((a) => a.kind === 'burrow'));
    const pont = this.pont !== null && p.camp === 1 && !vol && !sape && l.some((h) => h.row === PORTE.row && h.col === PORTE.col);
    if (pont) {
      this.passages++;
      if (!this.annonce) this.dire(this.surLeMur(PORTE).setY(this.y0 + 1), 'Le pont s’abaisse !', 'or');
      this.annonce = true;
      if (this.baisse < 1) await this.attendre(0.55 * (1 - this.baisse));
    }
    const duree = dureeTroupe(vol ? Math.max(1, l.length - 1) : n, vol);
    p.fig?.galoper((n * PAS) / duree);
    await this.tween(duree, (x) => {
      const k = allure(x, n);
      const q = courbe.getPoint(k);
      const t = courbe.getTangent(k);
      if (t.lengthSq() > 0) p.capVoulu = Math.atan2(t.x, t.z);
      if (vol) q.y += Math.sin(k * Math.PI) * Math.min(port === 'serpent' ? 0.35 : 0.6, 0.2 + n * 0.08);
      if (sape) p.fig?.groupe.position.setY(-p.h * 1.1 * Math.min(1, Math.min(x, 1 - x) * 6));
      p.groupe.position.copy(q);
      const pas = Math.floor(k * n * (sape ? 5 : 1.6));
      if (pas !== der) {
        der = pas;
        if (sape) {
          const sol = new THREE.Vector3(q.x, this.y0 + 0.04, q.z);
          if (pas % 3 === 0) this.bruit('masse', 0.35, sol);
          this.particules.emettre({ grain: 'debris', en: sol, nombre: 7, couleur: 0x5a4430, couleur2: 0x8a6c4a, rayon: 0.16, vitesse: 0.9, vers: new THREE.Vector3(0, 1.4, 0), gravite: -6, duree: 0.6, taille: 0.07 });
          this.particules.emettre({ grain: 'poussiere', en: sol, nombre: 4, couleur: 0x7d6750, rayon: 0.2, vitesse: 0.25, duree: 1.3, taille: 0.3 });
        } else if (!vol) {
          this.bruit(sabots ? 'galop' : lourd ? 'masse' : 'pas', lourd ? 0.45 : 0.7, p.groupe.position);
          if (lourd) this.cam.secouer(0.014);
          this.particules.emettre({ grain: 'poussiere', en: q.clone().add(new THREE.Vector3(0, 0.03, 0)), nombre: 4, couleur: 0xa89878, rayon: 0.1, vitesse: 0.2, gravite: 0.05, duree: 0.8, taille: 0.17 });
        }
      }
    }, false);
    p.hex = { ...vers };
    if (pont) this.passages--;
    if (p.fig) p.fig.marche = false;
    if (sape) p.fig?.groupe.position.setY(0);
    if (vol) this.particules.emettre({ grain: 'poussiere', en: p.groupe.position.clone(), nombre: 12, couleur: 0xa89878, rayon: 0.15, vitesse: 0.5, duree: 0.8, taille: 0.22 });
  }

  private regarder(p: Pile, q: THREE.Vector3): void {
    p.capVoulu = Math.atan2(q.x - p.groupe.position.x, q.z - p.groupe.position.z);
  }

  /** Coup porté à la muraille : le geste, le fracas, et la pierre qui vole. */
  private async cogner(a: Pile): Promise<void> {
    await a.fig?.jouer('assaut', () => {
      const vers = new THREE.Vector3(Math.sin(a.capVoulu), 0, Math.cos(a.capVoulu));
      this.effets.fracasser(a.groupe.position.clone().addScaledVector(vers, PAS * 0.8).add(new THREE.Vector3(0, 0.4, 0)), 0.5, 'masse');
    });
    await this.attendre(0.12);
  }

  /** La caméra va voir un grand coup de près, si le réalisateur l'accorde : `contact`, dans combien de temps il porte. */
  private approcher(coup: GrandCoup | null, en: THREE.Vector3, contact: number, acteurs: readonly Pile[] = [], qui?: string): boolean {
    const r = loadSettings();
    if (this.vitesse > 1 || !r.grandsPlans || motionDisabled(r) || !this.realisateur.accorder(coup, qui)) return false;
    const large = coup === 'sort' || coup === 'breche';
    const recul = (this.portrait ? 7.4 : this.bas ? 3.9 : 4.4) * (large ? 1.25 : 1);
    void this.attendre(contact - 0.3).then(() => {
      if (this.libere || this.cam.recul < recul * 1.15) return;
      /* un mur qui tombe se regarde de plus haut : ses tours le cacheraient */
      const incl = this.portrait ? 0.66 : coup === 'breche' ? 0.64 : 0.36;
      this.foyer = { en: en.clone(), acteurs: new Set(acteurs), incl };
      /* une brèche s'ouvre, se défait et fume, un grand sort retombe : on leur laisse le temps */
      this.cam.approcher(en.x, en.z, recul, incl, coup === 'breche' ? 1.5 : coup === 'sort' || coup === 'legende' ? 1.35 : 1);
    });
    return true;
  }

  private async assaut(e: CombatLogEntry, fin: boolean): Promise<void> {
    const d = e.detail;
    const c = this.piles.get(texte(d, 'cible') ?? '');
    const a = this.piles.get(texte(d, 'attaquant') ?? texte(d, 'unite') ?? '');
    const degats = nombre(d, 'degats') ?? 0;
    const pertes = nombre(d, 'pertes') ?? 0;
    const tc = nombre(d, 'tourCol');
    const tr = nombre(d, 'tourRow');
    if (!a && tc !== null && tr !== null && c) {
      c.fig?.contour(0xff4a24, 3.5, 0.9);
      await this.effets.volee(centreHex({ col: tc, row: tr }, this.y0 + 1.15), c.groupe.position, c.h, 5, { carreau: true, couleur: 0xffb060 });
      this.encaisser(c, null, degats, pertes);
      await this.attendre(0.45);
      this.designer(this.activeUid);
      return;
    }
    if (!a) return;
    if (!c) return this.cogner(a);
    const tir = /tire(nt)? sur/.test(e.text) || a.groupe.position.distanceTo(c.groupe.position) > PAS * 2.6;
    const riposte = /riposte(nt)? contre/.test(e.text);
    this.regarder(a, c.groupe.position);
    if (!tir) this.regarder(c, a.groupe.position);
    /* qui va prendre le coup s'ourle de rouge ; quand l'autre camp frappe, on laisse le temps de le voir */
    if (!tir) c.fig?.contour(0xff4a24, 3.5, 0.9);
    await this.attendre(!riposte && this.monCamp !== null && a.camp !== this.monCamp ? 0.3 : 0.16);
    const { coup, qui } = this.realisateur.juger(e, this.combat, fin);
    const milieu = a.groupe.position.clone().lerp(c.groupe.position, tir ? 0.92 : 0.6);
    /* le temps que met chaque coup à porter : l'élan, puis ce qui jaillit de lui */
    const porte = CRACHEUR.test(a.creature) ? 0.87 : a.creature === 'granit_t7_up' ? 0.72 : 0.37;
    this.approcher(coup, milieu, tir ? 0.8 + a.groupe.position.distanceTo(c.groupe.position) * 0.095 : porte, [a, c], qui);
    if (tir) {
      const geste = a.fig?.jouer('tir') ?? Promise.resolve();
      c.fig?.contour(0xff4a24, 3.5, 0.9);
      await this.attendre(0.12);
      const carreau = a.creature.startsWith('granit');
      /* une grosse troupe tire dru : dix traits au plus, l'œil doit pouvoir les suivre */
      const n = Math.min(this.moteur.qualite.nom === 'eco' ? 6 : 10, 3 + Math.round(Math.log2(Math.max(1, a.compte))));
      await this.effets.volee(this.main(a, c.groupe.position), c.groupe.position, c.h, n, { carreau, couleur: carreau ? 0xffd48a : a.creature.startsWith('fades') ? 0x8fd0ff : 0x9be86a });
      this.encaisser(c, a, degats, pertes);
      await geste;
      await this.attendre(0.3);
      this.designer(this.activeUid);
      return;
    }
    const de = a.groupe.position.clone();
    /* la vouivre crache de sa place ; les autres vont au corps */
    /* en volume, on sait où porte l'arme : il s'arrête là où sa pointe touche le corps d'en face, sans s'y confondre */
    const loin = de.distanceTo(c.groupe.position);
    const porteLa = a.fig?.portee?.(c.groupe.position.clone().sub(de));
    const vers = de.clone().lerp(c.groupe.position, CRACHEUR.test(a.creature) ? -0.12 : porteLa ? THREE.MathUtils.clamp(1 - Math.max(porteLa * 0.94 + (c.fig?.devant ?? 0) * 0.45, c.h * (c.fig?.groupe.scale.x ?? 1) * 0.36) / loin, -0.3, 0.4) : 0.34);
    const charge = /_t5|(granit|fades)_t6/.test(a.creature);
    this.bruit(charge ? 'galop' : ELANS[morphologie(a.creature).allure] ?? (/_t3/.test(a.creature) && a.creature.startsWith('ermitage') || a.creature.startsWith('fades_t4') ? 'griffe' : 'lame'), 0.8, a.groupe.position);
    void this.tween(0.3, (k) => {
      a.groupe.position.lerpVectors(de, vers, k);
      if (charge) this.particules.emettre({ grain: 'poussiere', en: a.groupe.position.clone().add(new THREE.Vector3(0, 0.05, 0)), nombre: 2, couleur: 0xa89878, rayon: 0.12, vitesse: 0.4, duree: 0.9, taille: 0.26 });
    });
    let touche: () => void = () => undefined;
    const contact = new Promise<void>((r) => (touche = r));
    const geste = a.fig?.jouer('assaut', touche) ?? (touche(), Promise.resolve());
    await contact;
    await this.porter(a, c);
    this.encaisser(c, a, degats, pertes, 0, riposte);
    await geste;
    await this.tween(0.24, (k) => a.groupe.position.lerpVectors(vers, de, k));
    a.groupe.position.copy(this.poste(a, a.hex));
    this.designer(this.activeUid);
  }

  /** Chacun frappe à sa manière : la lame, la griffe, la charge, le poing de granit, le venin. */
  private async porter(a: Pile, c: Pile): Promise<void> {
    const en = this.coeur(c);
    /* l'axe du coup se lit de pied à pied : la différence de taille ne doit pas l'incliner */
    const de = a.groupe.position.clone().setY(en.y);
    const f = this.effets;
    const port = morphologie(a.creature).allure;
    if (CRACHEUR.test(a.creature)) {
      await f.souffler(this.main(a, en), en, VENIN);
      f.exploser(en, 0.45, VENIN);
    } else if (port === 'colosse') f.fracasser(c.groupe.position.clone().setY(this.y0 + 0.1), 0.8);
    else if (port === 'cavalier') {
      f.transpercer(de, en, 1, ACIER);
      this.bruit('masse', 1, c.groupe.position);
    } else if (port === 'aile' || port === 'rapace' || GRIFFES.test(a.creature)) {
      f.entailler(de, en, port === 'aile' ? 0.8 : 0.58, a.camp === 0 ? OR : [0xffffff, 0xff7a5a, 0], true);
      this.bruit('griffe', 1, c.groupe.position);
      /* le Griffon Couronné commande à l'orage de Pamole */
      if (a.creature === 'granit_t7_up') await f.foudre(en.clone().add(new THREE.Vector3(-0.5, 3.4, -0.9)), c.groupe.position.clone().setY(this.y0 + 0.05), [0xffffff, 0x6fb0ff, 0x1c2230]);
    } else if (/^(granit_t5|fades_t2)/.test(a.creature)) f.fracasser(c.groupe.position.clone().setY(this.y0 + 0.1), 0.45, 'masse');
    else {
      f.entailler(de, en, 0.58, a.creature.includes('t4') ? OR : /^(ermitage|fades)_t5/.test(a.creature) ? EAU : ACIER);
      if (port === 'robe') this.bruit('masse', 0.6, c.groupe.position);
    }
    if (port !== 'colosse') await this.attendre(0.07);
  }

  /** Le milieu du corps, là où portent les coups. */
  private coeur(p: Pile): THREE.Vector3 {
    return p.groupe.position.clone().add(new THREE.Vector3(0, p.h * 0.52, 0));
  }

  /** La main, l'arc ou la gueule, du côté de la cible. */
  private main(p: Pile, vers: THREE.Vector3): THREE.Vector3 {
    const s = vers.clone().sub(p.groupe.position).setY(0).normalize();
    return p.groupe.position.clone().addScaledVector(s, 0.17).add(new THREE.Vector3(0, p.h * 0.62, 0));
  }

  private encaisser(c: Pile, a: Pile | null, degats: number, pertes: number, saut = 0, riposte = false): void {
    const p = c.groupe.position.clone().add(new THREE.Vector3(0, c.h * 0.55, 0));
    const sens = a ? c.groupe.position.clone().sub(a.groupe.position).setY(0).normalize() : new THREE.Vector3();
    const gros = Math.min(1, degats / 160);
    this.bruit('impact', 1, c.groupe.position);
    void c.fig?.jouer('coup');
    c.fig?.eclat(0xffe6c0, 0.34);
    /* l'éclat jaillit là où le coup touche, du côté d'où il vient : au milieu du corps, il cacherait celui qu'on frappe */
    this.effets.flash(p.clone().addScaledVector(sens, -0.17).add(new THREE.Vector3(0, c.h * 0.12, 0)), 0.19 + gros * 0.24, ACIER, 0.13);
    this.particules.emettre({ grain: 'etincelle', en: p, nombre: 14 + gros * 26, couleur: 0xc06a1c, couleur2: 0xb89a60, rayon: 0.16, vitesse: 1.9 + gros * 1.4, vers: sens.clone().multiplyScalar(1.1).setY(0.5), gravite: -4, duree: 0.5, taille: 0.07 });
    if (pertes > 0) {
      this.particules.emettre({ grain: 'debris', en: p, nombre: 10 + Math.min(34, pertes * 2), couleur: 0x8a1510, couleur2: 0x4a0d0a, rayon: 0.08, vitesse: 1.2, vers: sens.clone().multiplyScalar(0.9).setY(0.9), gravite: -5, duree: 0.7, taille: 0.036 });
      this.particules.emettre({ grain: 'fumee', en: p, nombre: 4, couleur: 0x5a1410, rayon: 0.06, vitesse: 0.3, vers: sens.clone().multiplyScalar(0.6), duree: 0.6, taille: 0.24 });
    }
    this.effets.eclairer(p, 0xffc070, 1.6 + gros * 2.6);
    this.cam.secouer(0.018 + gros * 0.05);
    this.ralenti = this.foyer ? 0.16 : 0.055 + gros * 0.075;
    const reste = c.compte - pertes;
    this.compter(c, reste);
    /* d'abord combien sont tombés : c'est ce nombre-là que l'effectif vient de perdre */
    const gros_ = reste <= 0 ? 'Plus personne !' : pertes > 0 ? `${pertes} ${pertes > 1 ? 'tombés' : 'tombé'}` : 'Aucune perte';
    this.flotter(c, gros_, `${riposte ? 'riposte · ' : ''}${degats} ${degats > 1 ? 'dégâts' : 'dégât'}`, pertes <= 0 ? 'gris' : this.monCamp === null || c.camp === this.monCamp ? 'rouge' : 'or');
    const de = c.groupe.position.clone();
    const r = de.clone().addScaledVector(sens, 0.09 + gros * 0.1).add(new THREE.Vector3(0, saut, 0));
    void this.tween(0.1, (k) => c.groupe.position.lerpVectors(de, r, k)).then(() => this.tween(0.2 + saut * 0.6, (k) => c.groupe.position.lerpVectors(r, this.poste(c, c.hex), k * k)));
  }

  /* ───────────────── Sortilèges ───────────────── */

  /** Un sort entier : le geste de qui le lance, le trajet, puis chaque cible à son tour, en cascade. */
  private async sortilege(l: readonly CombatLogEntry[], apres: CombatState, fin: boolean): Promise<void> {
    const tete = l[0]!;
    const id = texte(tete.detail, 'sort') ?? '';
    /* une troupe jette parfois le sien : tout part alors de sa main à elle */
    const troupe = this.piles.get(texte(tete.detail, 'lanceur') ?? '');
    const camp = nombre(tete.detail, 'camp') ?? this.piles.get(this.activeUid ?? '')?.camp ?? 0;
    const nom = /«\s*(.+?)\s*»/.exec(tete.text)?.[1] ?? '';
    const geste = GESTES[id] ?? GESTE_SIMPLE;
    const c = geste.c;
    const f = this.effets;
    const h = troupe ? null : this.heros[camp];
    const premiere = this.piles.get(l.map((e) => texte(e.detail, 'cible')).find((u) => u !== null && this.piles.has(u)) ?? '');
    const main = troupe
      ? troupe.groupe.position.clone().add(new THREE.Vector3(camp === 0 ? 0.16 : -0.16, troupe.h * 0.78, 0.04))
      : h
        ? h.groupe.position.clone().add(new THREE.Vector3(camp === 0 ? 0.25 : -0.25, 0.82, 0))
        : new THREE.Vector3(CX + (camp === 0 ? -1 : 1) * PAS * 7.5, this.y0 + 2.6, CZ - RANG * 5);
    /* ce que fait un sort sans blessure est écrit une fois, sous son nom : « défense +3 pendant 3 rounds » */
    const portee = l.map((e) => (e.detail?.['cible'] === undefined ? / : ([^:]+)\.$/.exec(e.text)?.[1] : undefined)).find((t) => t);
    const qui = troupe ? '' : (this.noms[camp] ?? '');
    if (nom) this.clamer(nom, c[1], '', [qui, portee].filter(Boolean).join(' · '));
    if (troupe && premiere && premiere !== troupe) this.regarder(troupe, premiere.groupe.position);
    void (troupe?.fig ?? h)?.jouer('sort');
    const pied = troupe?.groupe.position ?? h?.groupe.position;
    if (pied) f.cercle(pied, 0.6, c, 1.3);
    f.eclairer(main, c[1], 5);
    this.particules.emettre({ grain: 'magie', en: main, nombre: 26, couleur: c[1], couleur2: c[0], rayon: 0.42, vitesse: 0.1, duree: 0.6, taille: 0.1 });
    this.bruit(geste.sons[0], 0.85, main);
    const { coup } = this.realisateur.juger(tete, this.combat, fin);
    await this.attendre(0.4);

    const indemnes = l.flatMap((e) => (nombre(e.detail, 'resiste') ? (this.piles.get(texte(e.detail, 'cible') ?? '') ?? []) : []));
    /** le sort arrive, et glisse sur elles */
    const glisser = async (): Promise<void> => {
      await Promise.all(indemnes.map(async (p, i) => {
        await this.attendre(i * 0.1);
        if (geste.file !== false) await f.filer(main, this.coeur(p), c);
        f.bulle(p.groupe.position, p.h, OR, 0.9);
        f.flash(this.coeur(p), 0.34, OR, 0.18);
        this.mention(p, 'Résiste !', 'or');
        this.bruit('givre', 0.6, p.groupe.position);
      }));
    };

    const blesses = l.filter((e) => (nombre(e.detail, 'degats') ?? 0) > 0).flatMap((e) => {
      const p = this.piles.get(texte(e.detail, 'cible') ?? '');
      return p ? [{ p, degats: nombre(e.detail, 'degats')!, pertes: nombre(e.detail, 'pertes') ?? 0 }] : [];
    });
    type Blesse = (typeof blesses)[number];
    const frapper = (b: Blesse, saut = 0.16): void => this.encaisser(b.p, null, b.degats, b.pertes, saut);
    /* de proche en proche depuis la main : l'œil suit la vague */
    blesses.sort((a, b) => a.p.groupe.position.distanceToSquared(main) - b.p.groupe.position.distanceToSquared(main));
    const cascade = async (ecart: number, un: (b: Blesse) => Promise<void> | void): Promise<void> => {
      const tous = blesses.map(async (b, i) => {
        await this.attendre(i * ecart);
        await un(b);
      });
      await Promise.all(tous);
    };

    if (blesses.length) {
      const manques = glisser();
      /* la caméra va droit à la première touchée ; la barre rougie, elle, traverse tout le champ : on la regarde de loin */
      const { p } = blesses[0]!;
      const vol = 0.45 + p.groupe.position.distanceTo(main) * 0.105;
      const porte = id === 'braises_6' ? 0.7 : id === 'braises_8' ? 0.9 : id === 'braises_7' || id === 'racines_2' ? 0.3 : 0.34 + vol;
      if (id !== 'braises_4' && this.approcher(coup, p.groupe.position, porte, blesses.map((b) => b.p)) && porte === 0.3) await this.attendre(0.3);
      if (id === 'braises_1') await cascade(0.12, async (b) => {
        /* une poignée d'étincelles, pas une boule : la forge jette ce qu'elle a sous la main */
        const en = this.coeur(b.p);
        await f.etinceler(main, en, FEU);
        this.bruit(geste.sons[1], 0.8, en);
        frapper(b);
      });
      else if (id === 'braises_4') {
        /* la barre entre par le bord du champ, sur la rangée visée : la main du héros l'allume là-bas */
        const row = blesses.at(-1)!.p.hex.row;
        const y = this.y0 + 0.62;
        const de = centreHex({ col: camp === 0 ? -1 : 15, row }, y);
        blesses.sort((a, b) => a.p.groupe.position.distanceToSquared(de) - b.p.groupe.position.distanceToSquared(de));
        const loin = blesses.at(-1)!.p.groupe.position.clone().setY(y);
        const bout = loin.clone().add(loin.clone().sub(de).normalize().multiplyScalar(0.9));
        const long = de.distanceTo(bout);
        await f.filer(main, de, c);
        await f.lance(de, bout, blesses.map((b) => ({ k: b.p.groupe.position.clone().setY(y).distanceTo(de) / long, passe: () => { f.exploser(this.coeur(b.p), 0.5); frapper(b); } })));
      } else if (id === 'braises_6') await cascade(0.2, async (b) => {
        await f.marteau(b.p.groupe.position);
        f.exploser(this.coeur(b.p), 0.95);
        frapper(b, 0.05);
      });
      else if (id === 'braises_7') await cascade(0.13, (b) => {
        f.brasier(b.p.groupe.position, 0.3, 9, FEU, 1.3);
        f.exploser(this.coeur(b.p), 0.42, FEU, 'flamme');
        frapper(b, 0.1);
      });
      else if (id === 'braises_8') await cascade(0.2, async (b) => {
        const en = this.coeur(b.p);
        f.cercle(b.p.groupe.position, 0.6, FEU, 1.4);
        await f.boule(en.clone().add(new THREE.Vector3(camp === 0 ? -2.1 : 2.1, 3.6, -1)), en, 0.2, FEU, { charge: 0, haut: 0 });
        f.exploser(en, 0.9);
        f.brasier(b.p.groupe.position, 0.3, 6, FEU, 1.2);
        frapper(b, 0.22);
      });
      else if (id === 'racines_2') await cascade(0.1, (b) => {
        f.ronces(b.p.groupe.position, b.p.h);
        frapper(b, 0.05);
      });
      else await cascade(0.12, async (b) => {
        const en = this.coeur(b.p);
        await f.boule(main, en, 0.2, c);
        f.exploser(en, 0.8, c);
        frapper(b);
      });
      await manques;
      return this.attendre(0.7);
    }

    /* un mur sort de terre case après case, du plus proche au plus lointain */
    if (/^(braises_5|racines_6)$/.test(id)) {
      const la = new Set(this.combat.obstacles.map((o) => hexKey(o.at)));
      const cases = apres.obstacles.filter((o) => !la.has(hexKey(o.at))).map((o) => centreHex(o.at, this.y0)).sort((a, b) => a.distanceToSquared(main) - b.distanceToSquared(main));
      const milieu = cases[Math.floor(cases.length / 2)];
      if (milieu) await f.filer(main, milieu.clone().setY(this.y0 + 0.2), c);
      this.bruit(geste.sons[1], 1, milieu);
      await Promise.all(cases.map(async (p, i) => {
        await this.attendre(i * 0.13);
        if (id === 'braises_5') {
          f.brasier(p, 0.26, 6, FEU, 1.2);
          f.eclairer(p, FEU[1], 9, 3);
        } else f.fracasser(p.clone().setY(this.y0 + 0.1), 0.42, 'masse');
        this.cam.secouer(0.03);
      }));
      this.majMurs(apres);
      return this.attendre(0.8);
    }

    /* sans blessure : qui le sort a-t-il touché ? les lignes le disent, sinon l'effet posé sur la troupe */
    const epargnees = new Set(indemnes.map((p) => p.uid));
    const nommes = l.flatMap((e) => ['cible', 'a', 'b'].map((k) => texte(e.detail, k))).filter((u): u is string => u !== null);
    const touches = (nommes.length ? [...new Set(nommes)] : apres.units.filter((u) => u.alive && u.effects.some((x) => x.source === nom)).map((u) => u.uid)).filter((u) => !epargnees.has(u));
    const dit = new Map(l.flatMap((e) => {
      const u = texte(e.detail, 'cible');
      const soin = nombre(e.detail, 'soin');
      return u ? [[u, soin ? `+${soin} vie` : court(e.text)] as const] : [];
    }));
    const lieuDe = (uid: string): THREE.Vector3 | null => {
      const u = apres.units.find((x) => x.uid === uid);
      return this.piles.get(uid)?.groupe.position.clone() ?? (u ? this.poste({ camp: u.side, grande: unitHexes(u).length > 1 }, u.at) : null);
    };
    const loin = (uid: string): number => lieuDe(uid)?.distanceToSquared(main) ?? 0;
    touches.sort((a, b) => loin(a) - loin(b));
    const lieux = touches.flatMap((u) => lieuDe(u) ?? []);
    /* la nuit tombe, l'orage monte de la main du héros, puis la foudre aveugle les rangs l'un après l'autre */
    const orage = id === 'brumes_7';
    if (orage) {
      f.nuit = 0.7;
      await this.attendre(0.35);
      await f.foudre(main.clone().add(new THREE.Vector3(0, 3.4, -0.6)), main, c);
      await this.attendre(0.3);
    }
    const vues = touches.flatMap((u) => this.piles.get(u) ?? []);
    const coeur = vues.reduce((v, q) => v.addScaledVector(q.groupe.position, 1 / vues.length), new THREE.Vector3());
    if (vues.length) this.approcher(coup, coeur, orage ? 0.35 : 0.3 + coeur.distanceTo(main) * 0.07, vues);
    const manques = glisser();
    if (lieux.length) await geste.champ?.(f, lieux, main);
    let entendu = false;
    const tous: Promise<void>[] = [];
    let i = 0;
    for (const uid of touches) {
      let p = this.piles.get(uid);
      const u = apres.units.find((x) => x.uid === uid);
      if (!p && u) {
        /* appelée par le sort, elle sort de la brume */
        const q = this.poste({ camp: u.side, grande: unitHexes(u).length > 1 }, u.at);
        this.particules.emettre({ grain: 'fumee', en: q.clone().add(new THREE.Vector3(0, 0.25, 0)), nombre: 26, couleur: c[2], couleur2: 0x9aa58c, rayon: 0.3, vitesse: 0.4, vers: new THREE.Vector3(0, 0.3, 0), duree: 1.6, taille: 0.6 });
        f.fracasser(q, 0.35, 'ronces');
        p = await this.creerPile(u);
        this.vetir([p]);
      }
      if (!p) continue;
      const q = p;
      const rang = i++;
      tous.push((async () => {
        await this.attendre(rang * (orage ? 0.3 : 0.09));
        const en = q.groupe.position;
        if (orage) {
          const pied = en.clone().setY(this.y0 + 0.05);
          await f.foudre(pied.clone().add(new THREE.Vector3(-0.7, 3.6, -1.1)), pied, c);
          void q.fig?.jouer('coup');
        } else if (geste.file !== false) await f.filer(main, this.coeur(q), c);
        if (!entendu) {
          entendu = true;
          this.bruit(geste.sons[1], 1, en);
        }
        geste.sur?.(f, en, q.h);
        q.fig?.eclat(c[1], 0.4);
        const m = dit.get(uid);
        if (m) this.mention(q, m, m.startsWith('+') ? 'vert' : 'bleu');
        else if (nom && touches.length === 1) this.mention(q, nom, 'bleu');
        if (!u || (q.hex.col === u.at.col && q.hex.row === u.at.row)) return;
        const vers = this.poste(q, u.at);
        q.hex = { ...u.at };
        await this.tween(0.5, (k) => {
          q.groupe.scale.setScalar(Math.abs(k * 2 - 1));
          if (k > 0.5) q.groupe.position.copy(vers);
        });
      })());
    }
    await Promise.all([...tous, manques]);
    await this.attendre(0.85);
    f.nuit = 0;
  }

  /** Le nom du sort, en grand, une seconde. */
  private clamer(nom: string, couleur: number, classe = '', sous = ''): void {
    /* même place pour tous : le nom du sort chasse l'annonce du round */
    this.etiquettes.querySelector('.incantation.round')?.remove();
    const e = document.createElement('div');
    e.className = `incantation ${classe}`;
    e.textContent = nom;
    if (sous) {
      const s = document.createElement('small');
      s.textContent = sous;
      e.append(s);
    }
    e.style.setProperty('--c', `#${new THREE.Color(couleur).getHexString()}`);
    this.etiquettes.append(e);
    setTimeout(() => e.remove(), classe ? 1300 : 2300);
  }

  private eclore(p: Pile, c: readonly [number, number, number]): void {
    p.fig?.eclat(c[1], 0.5);
    this.effets.benir(p.groupe.position, p.h * 0.7, c);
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
    this.dire(p.groupe.position.clone().add(new THREE.Vector3(0, p.h + 0.28, 0)), t, ton);
  }
  private dire(en: THREE.Vector3, t: string, ton: string): void {
    const e = document.createElement('div');
    e.className = `mention ton-${ton}`;
    e.textContent = t;
    this.poserTexte(e, en);
  }

  private poserTexte(e: HTMLElement, p: THREE.Vector3): void {
    const q = this.ecran(p);
    if (!q) return;
    this.etiquettes.append(e);
    /* un texte encore frais au même endroit : le nouveau se range dessous */
    const ici = { ...q, large: e.offsetWidth / 2 };
    let sous = 0;
    for (const a of this.ecrits.values()) if (Math.abs(a.x - ici.x) < a.large + ici.large && Math.abs(a.y - ici.y - sous) < 34) sous = a.y - ici.y + 36;
    const t = { p, large: ici.large, sous, x: q.x, y: q.y + sous };
    this.caler(e, t, q);
    this.ecrits.set(e, t);
    setTimeout(() => {
      e.remove();
      this.ecrits.delete(e);
    }, 2000);
  }

  /** Dans l'écran, et sous la barre du haut : ce qui s'écrit au-dessus d'une tête du fond passerait derrière les boutons. */
  private caler(e: HTMLElement, t: { large: number; sous: number; x: number; y: number }, q: { x: number; y: number }): void {
    const haut = this.portrait ? 154 : this.bas ? 98 : 128;
    t.x = THREE.MathUtils.clamp(q.x, t.large + 6, Math.max(t.large + 6, this.toile.l - t.large - 6));
    t.y = Math.max(haut, q.y + t.sous);
    Object.assign(e.style, { left: `${t.x}px`, top: `${t.y}px` });
    /* rabattu, il n'a plus de place pour monter */
    e.style.setProperty('--monte', `${THREE.MathUtils.clamp(t.y - haut, 6, 44)}px`);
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

  private readonly sonde = new THREE.Raycaster();
  /** L'ouvrage debout que le doigt voit : le premier volume de porte, de mur ou de tour sur son rayon. */
  private ouvrageVu(ray: THREE.Ray): { h: HexCoord; loin: number } | null {
    return this.ouvragesVus(ray).reduce<{ h: HexCoord; loin: number } | null>((a, b) => (a && a.loin <= b.loin ? a : b), null);
  }

  private ouvragesVus(ray: THREE.Ray): { h: HexCoord; loin: number }[] {
    const l: { h: HexCoord; loin: number }[] = [];
    if (!this.combat.siege) return l;
    this.sonde.ray.copy(ray);
    for (const [clef, m] of this.murs) {
      const [col, row] = clef.split(',').map(Number) as [number, number];
      if (m.etat === 2 || (fortificationAt(this.combat, { col, row })?.state ?? 2) === 2) continue;
      const t = this.sonde.intersectObject(m.groupe, true).find((x) => this.baisse < 0.2 || !duPont(x.object));
      if (t) l.push({ h: { col, row }, loin: t.distance });
    }
    return l;
  }

  /** Quand le doigt ne désigne personne : la troupe dont il touche tout de même l'aile, la corne ou la cape. */
  frole: string | null = null;
  /** la troupe amie dont le doigt touche le nombre : la case verte qu'il couvre ne se prend pas par mégarde */
  surNombre: string | null = null;
  private cibler(x: number, y: number): { h: HexCoord | null; u: string | null; p: THREE.Vector3 | null; mur: HexCoord | null } {
    const ray = this.rayon(x, y);
    const p = this.viser(x, y);
    const h = p ? hexDe(p.x, p.z) : null;
    /* une troupe se touche par son effectif, toujours à découvert : c'est lui qu'on lit, c'est lui qu'on vise */
    const r = this.moteur.canevas.getBoundingClientRect();
    let etiquette: { q: Pile; d: number } | null = null;
    for (const q of this.piles.values()) {
      const e = !q.morte && q.place ? this.ecran(new THREE.Vector3(...q.place).add(q.groupe.position)) : null;
      const [dx, dy] = e ? [Math.abs(x - r.left - e.x), Math.abs(y - r.top - e.y)] : [99, 99];
      if (dx < (this.grand ? 23 : 15) && dy < (this.grand ? 12 : 11) && dx + dy < (etiquette?.d ?? 99)) etiquette = { q, d: dx + dy };
    }
    this.frole = this.surNombre = null;
    const nous = this.piles.get(this.activeUid ?? '')?.camp;
    if (etiquette && (this.rangement || etiquette.q.camp !== nous)) return { h: etiquette.q.hex, u: etiquette.q.uid, p, mur: null };
    let dessus: string | null = null;
    const touches: { q: Pile; loin: number }[] = [];
    for (const q of this.piles.values()) {
      if (q.morte) continue;
      /* une grande bête se touche par ses deux cases */
      if (h && q.hex.row === h.row && (q.hex.col === h.col || (q.grande && h.col === q.hex.col + (q.camp === 0 ? -1 : 1)))) dessus = q.uid;
      const loin = q.fig?.touche(ray) ?? null;
      if (loin !== null) touches.push({ q, loin });
    }
    touches.sort((a, b) => a.loin - b.loin);
    /* de la plus proche à la plus lointaine : une aile, une cape ou un casque ne prend ni la case ni la troupe qu'on voit derrière, seul le corps l'emporte */
    const corps = ({ q, loin }: (typeof touches)[number]): boolean => {
      if (q.uid === dessus) return true;
      const { x, y, z } = ray.at(loin, new THREE.Vector3()).sub(q.groupe.position);
      return Math.abs(x * Math.cos(vue.azimut) - z * Math.sin(vue.azimut)) <= PAS * (q.grande && !dessus ? 0.8 : 0.36) && !(dessus && y > q.h * 0.6);
    };
    const francs = touches.filter(corps);
    const franc = francs[0];
    /* posé sur son propre corps, le nombre est bien le sien */
    if (etiquette && franc?.q === etiquette.q) return { h: etiquette.q.hex, u: etiquette.q.uid, p, mur: null };
    /* le nombre d'un des nôtres ne prend pas la case libre qu'il recouvre, ni l'ennemi derrière : il ne fait que le frôler */
    if (etiquette && (!franc || franc.q.camp === nous)) {
      this.frole = this.surNombre = etiquette.q.uid;
      return { h, u: null, p, mur: null };
    }
    /* de même pour un ouvrage à portée : son cercle le désigne, d'où qu'on le regarde */
    let cercle: { la: HexCoord; d: number } | null = null;
    for (const o of this.ouvrages) {
      const la = o.cases.find((q) => this.aPortee.has(hexKey(q)));
      const e = la && !o.e.hidden ? this.ecran(this.jaugeDe(o)) : null;
      const d = e ? Math.hypot(x - r.left - e.x, y - r.top - e.y) : 99;
      if (la && d < Math.min(17, cercle?.d ?? 99)) cercle = { la, d };
    }
    /* la jauge d'un mur se dessine devant la cour : si l'on y voit un ennemi, c'est à lui qu'on pense d'abord */
    if (cercle) return { h: cercle.la, u: franc && franc.q.camp !== nous ? franc.q.uid : null, p, mur: cercle.la };
    /* la pierre cache le sol derrière elle : le doigt y désigne le mur, pas la case ni la troupe de la cour */
    const mur = this.ouvrageVu(ray);
    const u = franc?.q.uid ?? (mur ? null : dessus);
    this.frole = u || (mur && !(touches[0] && touches[0].loin < mur.loin)) ? null : (touches[0]?.q.uid ?? null);
    return { h: u ? (u === dessus && !franc ? h : this.piles.get(u)!.hex) : h, u, p, mur: mur && !(franc && franc.loin < mur.loin) ? mur.h : null };
  }

  /* ───────────────── Ranger ses troupes ───────────────── */

  private saisir(x: number, y: number, doigt: boolean): boolean {
    const u = this.rangement ? this.cibler(x, y).u : null;
    const p = u ? this.piles.get(u) : undefined;
    const cases = u ? this.rangement!.cases(u) : null;
    if (!p || !cases) return false;
    /* au doigt, la troupe marche devant lui : on la voit, et la case où elle va aussi */
    this.enMain = { p, cases, h: null, avance: doigt ? 46 : 8 };
    this.rangement!.survol(p.uid, null);
    this.bruit('pas', 0.6, p.groupe.position);
    return true;
  }

  private trainer(x: number, y: number): void {
    const m = this.enMain;
    const q = m && this.viser(x, y - m.avance);
    if (!m || !q) return;
    m.p.groupe.position.set(q.x, this.y0 + 0.1, q.z);
    let h: HexCoord | null = null;
    let d = PAS * 1.15;
    for (const k of [m.p.hex, ...m.cases]) {
      const c = centreHex(k);
      const e = Math.hypot(c.x - q.x, c.z - q.z);
      if (e < d) [d, h] = [e, k];
    }
    if (h?.col === m.h?.col && h?.row === m.h?.row) return;
    m.h = h;
    this.rangement?.survol(m.p.uid, h);
  }

  private lacher(pose: boolean): void {
    const m = this.enMain;
    if (!m) return;
    this.enMain = null;
    const h = pose && this.rangement && m.h && hexDistance(m.h, m.p.hex) > 0 ? m.h : null;
    const de = m.p.groupe.position.clone();
    const vers = this.poste(m.p, h ?? m.p.hex);
    void this.tween(0.14, (k) => m.p.groupe.position.lerpVectors(de, vers, k));
    this.rangement?.poser(m.p.uid, h);
  }

  /** Met une pile en avant (tour en cours) et une autre sous le curseur. */
  designer(actif: string | null, survol: string | null = null, ennemi = false): void {
    this.activeUid = actif;
    this.vise = survol ? { uid: survol, ennemi } : null;
    for (const p of this.piles.values()) {
      const vu = p.uid === survol;
      const joue = p.uid === actif;
      /* l'or est à qui regarde : quand l'autre camp joue, sa troupe s'ourle aux couleurs de sa maison */
      if (vu) p.fig?.contour(ennemi ? 0xff4a24 : 0xbfe0ff, 3.5, 0.9);
      else if (joue) p.fig?.contour(this.or(p), 3.5, 0.9);
      /* un trait sombre détache chaque corps de celui d'à côté, sans rien ajouter aux couleurs */
      else p.fig?.contour(0x140a06, 0.9, 0.75);
      p.etiquette.classList.toggle('active', joue && this.or(p) === TOUR);
      p.etiquette.classList.toggle('joue', joue && this.or(p) !== TOUR);
      p.etiquette.classList.toggle('vue', vu);
    }
  }
  private or(p: Pile): THREE.Color {
    return this.monCamp === null || p.camp === this.monCamp ? TOUR : this.tons[p.camp]!;
  }

  /** Ceux que la troupe en jeu, son sort ou son pouvoir peut toucher : leur nombre porte la marque, toujours visible au-dessus de la mêlée. */
  marquerCibles(l: ReadonlySet<string>, sorte: 'coup' | 'sort'): void {
    for (const p of this.piles.values()) {
      const oui = l.has(p.uid);
      p.etiquette.classList.toggle('prenable', oui && sorte === 'coup');
      p.etiquette.classList.toggle('ensorcelable', oui && sorte === 'sort');
    }
  }

  peindre(f: (clef: number, h: HexCoord) => Teinte): void {
    /* une case prise se voit au sol, avant même de reconnaître ce qui la barre */
    const prises = new Map<number, Teinte>();
    /* qui vole ou creuse n'y laisse rien : pour lui, ces cases sont comme les autres */
    const marcheur = activeUnit(this.combat);
    const craint = !marcheur || hazardDamage(marcheur) > 0;
    const blessent = new Set<number>();
    for (const o of this.combat.obstacles) {
      const k = hexKey(o.at);
      if (o.kind === 'fosse') prises.set(k, 'fosse');
      /* une tour à terre barre encore sa case ; une brèche, non */
      else if (this.assiege ? o.state === 2 && o.barre : o.blocksMove) prises.set(k, 'barree');
      if (!craint) continue;
      if (o.kind === 'fosse' || o.kind === 'braise' || (this.assiege && o.kind === 'ronce')) blessent.add(k);
    }
    for (const u of this.combat.units) if (u.alive) for (const h of unitHexes(u)) prises.set(hexKey(h), 'occupee');
    this.grille.peindre((k, h) => {
      const t = f(k, h);
      if (t === 'rien') return prises.get(k) ?? t;
      return (t === 'portee' || t === 'risque') && blessent.has(k) ? 'gue' : t;
    });
  }

  /* ───────────────── Caméra ───────────────── */

  private toile = { l: 1, h: 1 };
  private cadrage(): number {
    const c = this.camera;
    const v = Math.tan((c.fov * Math.PI) / 360);
    /* en portrait, c'est la rangée la plus proche qui déborde : ses deux bouts tiennent, ailes et effectifs compris ;
       sur un écran court, c'est la hauteur, moins les 215 points que prennent les boutons du haut et du bas */
    if (this.portrait) return Math.max(2.6 / (v * c.aspect) + 7.25 * PAS * Math.cos(DROIT[1]), 3.65 / (v * (1 - 215 / this.toile.h)));
    return THREE.MathUtils.clamp(Math.max(((this.machine ? 19.6 : 18.6) * PAS) / 2 / (v * c.aspect), (11.6 * RANG * 0.8) / 2 / (v * (this.bas ? 0.72 : 0.8))) + 0.6, 6, 15);
  }

  private ras = 0;
  /** De la vue de jeu (0) à celle de l'ouverture (1), au ras du champ, où l'on voit le pays derrière l'ennemi. */
  private poserVue(k: number): void {
    const { l, h } = this.toile;
    this.ras = k;
    const vers = (jeu: number, ras: number): number => jeu + (ras - jeu) * k;
    this.cam.incl = this.portrait ? [vers(DROIT[0], 0.12), vers(DROIT[1], 0.12)] : [vers(INCLINAISON[0], 0.2), INCLINAISON[1]];
    this.cam.plancher = vers(2, this.portrait ? 1.5 : 1.3);
    /* en portrait, les ordres occupent le bas de l'écran : le champ remonte d'autant */
    if (this.portrait) this.camera.setViewOffset(l, h, 0, h * vers(0.024, -0.15), l, h);
    /* téléphone couché : l'ordre de passage mange le haut, les ordres sont sur le côté */
    else if (this.bas) this.camera.setViewOffset(l, h, 0, -h * 0.03, l, h);
    else this.camera.clearViewOffset();
  }

  /** Un bruit vient du côté où l'œil voit le coup. */
  private bruit(s: SonCombat, volume = 1, ou?: THREE.Vector3): void {
    this.evenements.son?.(s, volume, ou ? THREE.MathUtils.clamp(ou.clone().project(this.camera).x, -1, 1) * 0.7 : 0);
  }

  /** Ouverture : on survole les deux armées, qui se défient, puis on prend du champ. */
  async ouverture(): Promise<void> {
    this.poserVue(1);
    if (this.portrait) this.cam.placer(CX - 0.6, CZ, 7.6);
    else this.cam.placer(CX - 2.4, CZ + 0.4, 4.6);
    this.evenements.son?.('clameur', 0.7, -0.6);
    void this.attendre(1.2).then(() => this.evenements.son?.('clameur', 0.7, 0.6));
    await (this.portrait ? this.cam.voler(CX + 0.8, CZ, 9, 1.5) : this.cam.voler(CX + 2.2, CZ + 0.4, 4.8, 1.5));
    /* le téléphone a pu tourner pendant le survol : on se cadre sur l'écran d'à présent */
    await Promise.all([this.tween(1.1 * this.vitesse, (k) => this.poserVue(1 - k)), this.cam.voler(CX, CZ + (this.portrait ? 0 : 0.25), this.cadrage(), 1.1)]);
  }

  recadrer(): void {
    this.cam.placer(CX, CZ + (this.portrait ? 0 : 0.25), this.cadrage());
  }

  async victoire(camp: 0 | 1): Promise<void> {
    const g = livingUnits(this.combat, camp);
    for (const u of g) void this.piles.get(u.uid)?.fig?.jouer('joie');
    this.evenements.son?.('clameur', 0.9, 0);
    this.grille.mesh.visible = false;
    const p = g[0] ? centreHex(g[0].at) : new THREE.Vector3(CX, 0, CZ);
    await this.cam.voler(p.x, p.z, 4.6, 1.4);
  }

  taille(l: number, h: number): void {
    const portrait = l / h < 0.8;
    this.bas = !portrait && h <= 480;
    /* vu de loin avec un angle serré : les troupes du fond restent presque aussi grandes que les proches */
    this.camera.fov = portrait ? 32 : 37;
    this.camera.updateProjectionMatrix();
    this.particules.taille(this.moteur.rendu.domElement.height, this.camera.fov);
    if (portrait !== this.portrait) {
      this.portrait = portrait;
      this.cam.interrompre();
      this.cam.azimutBase(portrait ? -Math.PI / 2 : 0);
      this.cam.dresse = portrait ? 0.3 : 0;
      for (const p of this.piles.values()) p.fig?.regarder(p.camp === 0);
    }
    this.horizon?.tourner(portrait);
    this.toile = { l, h };
    this.poserVue(this.ras);
    this.cam.max = this.cadrage() * 1.15;
    this.cam.rendre();
    this.recadrer();
  }

  get mouvement(): boolean {
    return this.taches.size > 0;
  }

  animer(dt0: number, temps: number): void {
    let dt = dt0;
    if (this.ralenti > 0) {
      this.ralenti -= dt0;
      dt = dt0 * 0.12;
    }
    for (const t of [...this.taches]) if (!t(dt)) this.taches.delete(t);
    this.cam.animer(dt0, temps);
    if (this.foyer) this.mettreEnScene(this.foyer);
    if (this.cam.azimut !== this.tournee || ++this.battement % 30 === 0) {
      this.tournee = this.cam.azimut;
      faireFace(this.scene);
    }
    const e = this.moteur.post.etalonnage;
    this.effets.animer(dt0, dt * this.vitesse);
    this.ombre += ((this.effets.nuit ? 0.44 : 0) - this.ombre) * Math.min(1, dt0 * 4);
    e.exposition = this.ambiance.exposition * 0.9 * (1 - this.ombre) * (1 + this.effets.eblouir);
    e.saturation = this.ambiance.sature * 1.06;
    e.nuit = this.antre ? 0.12 : this.ambiance.nuit;
    e.foyer = this.cam.distance;
    this.eclairerContre();
    this.feux?.eclairer(this.antre ? 0.75 : e.nuit);
    if ((this.antre || e.nuit > 0.2) && Math.random() < dt0 * 7) this.etincelle();
    this.ambiance.portee = 10;
    this.ambiance.suivre(this.cam.cible);
    this.terrain.ajuster(this.cam.cible, this.cam.recul);
    this.foret.ajuster(this.cam.cible, this.cam.recul);
    if (this.antre) this.luire(dt0);
    this.grille.animer(dt0);
    PIXEL.value = this.moteur.canevas.clientHeight ? this.moteur.rendu.domElement.height / this.moteur.canevas.clientHeight : 1;
    this.site = Math.asin(-this.camera.getWorldDirection(REGARD).y);
    for (const o of this.ouvrages) {
      const q = o.e.hidden ? null : this.ecran(this.jaugeDe(o));
      if (q) o.e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    this.contacts.debut();
    this.socles.debut();
    for (const f of this.heros) {
      f?.animer(dt * this.vitesse);
      if (f) this.asseoir(f, f.groupe.position, 1, 1);
    }
    for (const m of this.murs.values()) if (m.pied) this.contacts.poser(m.groupe.position.x, m.groupe.position.z, m.pied, 0.8);
    const tour = this.battement % Math.max(1, this.piles.size);
    let n = 0;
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
      const k = this.portrait ? loupe(morphologie(p.creature).hauteur) : 1;
      p.fig?.groupe.scale.setScalar(k);
      if (p.morte) continue;
      p.traces?.animer(dt);
      const c = p.groupe.position;
      const vol = Math.max(0, c.y - this.y0);
      const joue = p.uid === this.activeUid;
      this.socles.poser(c.x, c.z + 0.02, PAS * 0.49, joue ? this.or(p) : this.tons[p.camp]!, joue ? 2 : this.vise?.uid === p.uid ? 1 : 0.85);
      if (p.fig) this.asseoir(p.fig, c, k, 1 / (1 + vol * 2.2));
      /* une troupe par image cherche sa place : l'œil n'y voit rien, le téléphone non plus */
      if (!p.place || n++ === tour) {
        [p.place, p.masquee] = [this.ou(p), this.couverte(p)];
        if (this.combat.siege) p.derriere = this.couvertures(p);
      }
      const q = this.ecran(new THREE.Vector3(...p.place).add(c));
      if (q) p.etiquette.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    if (this.combat.siege) this.devoiler(dt);
    this.manoeuvrer(dt * this.vitesse);
    this.socles.fin();
    this.contacts.fin();
    this.particules.envoyer();
  }

  /** Pendant un plan rapproché : qui est assez près et assez grand pour cacher le coup s'efface à demi, et ce qu'on lit suit le champ. */
  private mettreEnScene({ en, acteurs, incl }: NonNullable<SceneCombat['foyer']>): void {
    const s = this.cam.approchee;
    if (this.vitesse > 1) this.cam.rendre();
    const [si, co] = [Math.sin(vue.azimut), Math.cos(vue.azimut)];
    for (const p of this.piles.values()) {
      const { x, z } = REGARD.subVectors(p.groupe.position, en);
      const pres = x * si + z * co;
      const cache = (p.h * (p.fig?.groupe.scale.x ?? 1)) / Math.tan(incl);
      const devant = !p.morte && !acteurs.has(p) && pres > 0.1 && pres < cache && Math.abs(x * co - z * si) < PAS * 2.2;
      /* sur l'herbe claire, un peu plus de la moitié : en dessous, une figure sombre a l'air de disparaître */
      p.fig?.paraitre(devant ? 1 - 0.4 * s : 1);
    }
    for (const [e, t] of this.ecrits) {
      const q = this.ecran(t.p);
      if (q) this.caler(e, t, q);
    }
    if (!s && !this.cam.enPlan) this.foyer = null;
  }

  /**
   * L'effectif se pose au sol sans cacher ni jambes ni armes : devant les pieds, côté ennemi, ou derrière ; aux pieds
   * quand on regarde le champ en long. Jamais sur le dessin d'une autre troupe, qui passerait pour la sienne : si tout
   * est pris, il monte au-dessus de la tête, puis se porte sur la poitrine de la troupe elle-même, là où on la voit.
   */
  private ou(p: Pile): Ecart {
    const c = p.groupe.position;
    const pres = Math.min(PAS, p.fig?.devant ?? 0.3) + PAS * 0.2;
    const sens = p.camp === 0 ? 1 : -1;
    const [si, co] = [Math.sin(vue.azimut), Math.cos(vue.azimut)];
    /* a : vers la droite de l'écran, b : vers le spectateur */
    const sol = (a: number, b: number): Ecart => [a * co + b * si, 0, b * co - a * si];
    const pieds = [0, 0.55, -0.55].map((a) => sol(a * PAS, PAS * 0.56));
    const l: Ecart[] = this.portrait ? pieds : [sol(sens * pres, PAS * 0.12), sol(-sens * pres, PAS * 0.12), ...pieds];
    l.push([0, p.h * (p.fig?.groupe.scale.x ?? 1) + PAS * 0.1, 0]);
    const gene = (q: Ecart): number => this.chevauche(p, REGARD.set(...q).add(c));
    const franche = l.find((q) => gene(q) === 0 && this.degage(p, REGARD.set(...q).add(c)));
    if (franche) return franche;
    const haut = p.h * (p.fig?.groupe.scale.x ?? 1);
    const large = PAS * 0.22;
    const sur: Ecart[] = [0.3, 0.5, 0.7, 0.15, 0.9].flatMap((y) => [0, 1, -1].map((a): Ecart => [a * large * co, haut * y, -a * large * si]));
    /* la place où l'on se recouvre le moins, et de préférence là où c'est bien lui qu'on voit ; on ne la quitte que pour nettement mieux, sinon deux nombres se chassent sans fin */
    const cout = (q: Ecart): number => gene(q) + (this.surLui(p, REGARD.set(...q).add(c)) ? 0 : 260);
    let [mieux, prix] = [sur[0]!, Infinity];
    for (const q of sur) {
      const k = cout(q) - (p.place && q.every((v, i) => Math.abs(v - p.place![i]!) < 1e-3) ? 120 : 0);
      if (k < prix) [mieux, prix] = [q, k];
    }
    return mieux;
  }

  /** À cet endroit, est-ce bien lui qu'on voit, et pas le voisin qui passe devant ? */
  private surLui(p: Pile, en: THREE.Vector3): boolean {
    const o = this.camera.position;
    const r = new THREE.Ray(o, en.clone().sub(o).normalize());
    const d = p.fig?.touche(r) ?? null;
    return d !== null && [...this.piles.values()].every((q) => q === p || q.morte || (q.fig?.touche(r) ?? Infinity) > d);
  }

  /** Une troupe plus proche passe-t-elle devant le milieu de son corps ? */
  private couverte(p: Pile): boolean {
    const [o, en] = [this.camera.position, p.groupe.position.clone()];
    en.y += p.h * (p.fig?.groupe.scale.x ?? 1) * 0.5;
    const [loin, rayon] = [en.distanceTo(o), new THREE.Ray(o, en.sub(o).normalize())];
    return [...this.piles.values()].some((q) => q !== p && !q.morte && (q.fig?.touche(rayon) ?? Infinity) < loin);
  }

  /** Posée là, de combien la pastille recouvre-t-elle celles des voisins ? En points carrés ; zéro, on lit tout le monde. */
  private chevauche(p: Pile, en: THREE.Vector3): number {
    const e = this.ecran(en);
    if (!e) return 1e6;
    /* ce qui dure se pose au-dessus du nombre : il lui faut sa place aussi */
    const coiffe = (q: Pile): number => (q.signes.childElementCount ? 15 : 0);
    const [large, haut] = this.grand ? [50, 24] : [44, 21];
    let n = 0;
    for (const q of this.piles.values()) {
      if (q === p || q.morte || !q.place) continue;
      const v = this.ecran(new THREE.Vector3(...q.place).add(q.groupe.position));
      if (v) n += Math.max(0, large - Math.abs(v.x - e.x)) * Math.max(0, haut + coiffe(v.y > e.y ? q : p) - Math.abs(v.y - e.y));
    }
    return n;
  }

  /** Et ne couvre-t-elle le dessin de personne d'autre ? */
  private degage(p: Pile, en: THREE.Vector3): boolean {
    const o = this.camera.position;
    /* trois points de sa largeur : le milieu et les deux bords */
    const large = PAS * 0.22;
    const [dx, dz] = [Math.cos(vue.azimut) * large, -Math.sin(vue.azimut) * large];
    const rayons = [-1, 0, 1].map((k) => new THREE.Ray(o, new THREE.Vector3(en.x + dx * k, en.y, en.z + dz * k).sub(o).normalize()));
    return [...this.piles.values()].every((q) => q === p || q.morte || rayons.every((r) => (q.fig?.touche(r) ?? null) === null));
  }

  /** L'ombre de contact : une nappe sous le corps, un noir plus serré sous chaque pied. */
  private asseoir(f: Personnage, en: THREE.Vector3, k: number, force: number): void {
    const [co, si] = [Math.cos(vue.azimut), Math.sin(vue.azimut)];
    this.contacts.poser(en.x, en.z, f.hauteur * 0.44 * k, (this.portrait ? 0.5 : 0.8) * force, vue.azimut);
    for (const [x, z, r, appui] of f.pieds(this.site)) this.contacts.poser(en.x + (x * co + z * si) * k, en.z + (z * co - x * si) * k, r * k, force * appui, vue.azimut);
  }

  /** La lumière de derrière, opposée au soleil ; l'éclair la rend blanche et violente. */
  /** Une braise s'échappe d'un des feux. */
  private etincelle(): void {
    const l = this.feux?.foyers ?? [];
    const f = l[Math.floor(Math.random() * l.length)];
    if (f) this.particules.emettre({ grain: 'magie', en: f.clone().setY(f.y + 0.2), nombre: 1, couleur: 0xff8a2a, couleur2: 0xc22c08, rayon: 0.07, vitesse: 0.12, vers: new THREE.Vector3(0.12, 0.8, 0), gravite: 0.35, duree: 1.3, taille: 0.05 });
  }

  /** Ce que la grotte ajoute au champ : la lumière de ses plantes, et ce qui flotte dans son air. */
  private luire(dt: number): void {
    const l = this.foret.clartes;
    if (l.length !== this.luisent) {
      for (let i = Math.max(0, this.luisent); i < l.length; i++) this.nappe.garder(l[i]!);
      this.luisent = l.length;
      this.nappe.peindre();
    }
    const s = SOUFFLES[this.combat.region];
    for (this.souffle += dt * 5; this.souffle > 1; this.souffle--) {
      const [x, z] = [CX + (Math.random() - 0.5) * 16, CZ + 3 - Math.random() * 12];
      if (s) this.particules.emettre({ ...s, taille: s.taille! * 0.55, en: new THREE.Vector3(x, this.relief.hauteur(x, z) + 0.2 + Math.random() * 1.4, z), nombre: 1 });
    }
  }

  private eclairerContre(): void {
    const c = this.contre;
    const o = this.effets.orage;
    c.position.set(CX - communs.uSoleilDir.value.x * 9, this.y0 + 5.5, CZ - 9);
    c.color.copy(communs.uBrumeAir.value).lerp(communs.uSoleilCol.value.clone().multiplyScalar(1 / 6), 0.5).lerp(BLEU_ORAGE, Math.min(1, o));
    c.intensity = 1.5 + this.ambiance.nuit * 0.5 + o * 7;
  }

  liberer(): void {
    this.libere = true;
    this.debranche();
    for (const p of this.piles.values()) p.fig?.liberer();
    for (const f of this.heros) f?.liberer();
    this.garderobe.liberer();
    this.etiquettes.remove();
    this.terrain.liberer();
    this.foret.liberer();
    this.particules.liberer();
    this.effets.liberer();
    this.machine?.liberer();
    this.ambiance.liberer();
    this.decor?.liberer();
    this.feux?.liberer();
    this.horizon?.liberer();
    this.nappe.liberer();
    for (const groupe of this.volumesDuCombat) this.libererOuvrage(groupe);
    this.pays.liberer();
    this.contacts.liberer();
    this.socles.liberer();
    oublier(this.scene);
    this.taches.clear();
  }
}

export function nomCreature(id: string): string {
  return creatureDef(id).name;
}
