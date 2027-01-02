/**
 * CONTRAT DE DONNÉES DU MOTEUR — Les Comtes du Forez
 *
 * Ce fichier est le contrat partagé par TOUS les paquets. Il ne dépend d'aucun
 * runtime (ni DOM, ni Node, ni React, ni PixiJS).
 *
 * Règles non négociables :
 *  - Toute valeur simulée est un ENTIER (points de base = /10000 quand ratio).
 *  - Aucun Math.random : le PRNG est injecté et sérialisé dans l'état.
 *  - L'état est muté uniquement par `applyCommand` qui retourne (état, events, hash).
 */

/* ────────────────────────────── Identifiants ────────────────────────────── */

export type PlayerId = 'P1' | 'P2' | 'P3' | 'P4' | 'P5';
export type FactionId = 'granit' | 'ermitage' | 'fades';
export type HeroId = string; // clef de contenu, ex. 'thibaut'
export type HeroUid = string; // instance en partie, ex. 'H3'
export type TownUid = string; // ex. 'T_cervieres'
export type ObjectUid = string; // ex. 'O_1042'
export type CreatureId = string; // ex. 'granit_r3' | 'granit_r3_up'
export type SpellId = string;
export type ArtifactId = string;
export type BuildingId = string;
export type SkillId = string;
export type SealId =
  | 'hautes_futaies'
  | 'farges'
  | 'pamole'
  | 'hermitage'
  | 'brumes';

/* ────────────────────────────── Ressources ──────────────────────────────── */

export const RESOURCE_KEYS = [
  'ecus',
  'bois',
  'granit',
  'fer',
  'sel',
  'essence',
  'filDor',
] as const;
export type ResourceKey = (typeof RESOURCE_KEYS)[number];
export type Resources = Record<ResourceKey, number>;

/* ──────────────────────────────── Carte ─────────────────────────────────── */

export const TERRAINS = [
  'route', // grande chaussée des marchands
  'chemin',
  'prairie',
  'foret',
  'pente',
  'humide',
  'rocher',
  'eau',
  /*
   * Ajouté APRÈS l'eau, jamais avant : les huit premiers indices sont gravés
   * dans les mondes déjà construits et sauvegardés. La falaise est le relief
   * qui ferme les zones (docs/08-PLAN-AAA.md, lots 1.8-1.9) — le seul terrain
   * infranchissable avec l'eau, et sans pont possible. Notre carte n'avait
   * aucun point d'articulation sur 105 349 cases praticables ; HMM3 relie ses
   * zones par des cols étroits, et un col n'existe que si quelque chose de
   * dur le borde.
   */
  'falaise',
  /*
   * Les hautes-chaumes du Forez : au-dessus de onze cent cinquante mètres,
   * l'arbre renonce et il ne reste que la lande rase, la callune et le vent.
   * Ajoutée pour la même raison que la falaise, et à la fin pour la même
   * raison : les indices sont gravés dans les mondes sauvegardés.
   *
   * Son office est de casser un duopole mesuré : prairie et forêt couvraient
   * à elles deux 82 % de la carte, si bien qu'un versant ressemblait à tous
   * les autres et qu'aucune région ne se reconnaissait à sa matière. La
   * lande se marche — plus lentement qu'une prairie, plus vite qu'une
   * pente — et elle est vraie : c'est le paysage de Pierre-sur-Haute et des
   * Bois Noirs.
   */
  'lande',
] as const;
export type Terrain = (typeof TERRAINS)[number];

/** Coût de marche par case, en points (cf. §8.1 du document maître). */
export const TERRAIN_COST: Record<Terrain, number> = {
  route: 70,
  chemin: 85,
  prairie: 100,
  foret: 125,
  pente: 145,
  humide: 160,
  rocher: 200,
  /* La lande se marche : herbe rase et tourbe, entre la prairie et la pente. */
  lande: 135,
  eau: Number.MAX_SAFE_INTEGER,
  falaise: Number.MAX_SAFE_INTEGER,
};

export const REGIONS = [
  'hauts_arconsat',
  'vallee_durolle',
  'lac_sagnes',
  'maison_tresor',
  'chatellenie_cervieres',
  'futaies_viscomtat',
  'coeur_bois_noirs',
  'pays_noiretable',
  'hermitage_peyrotine',
  'vollore_pamole',
  'marche_renaudie',
  'grande_chaussee',
  /* Le Pays d'En-Bas : les cinq contrées sous la carte à deux étages. */
  'gour_des_fades',
  'cavernes_vaure',
  'filon_luisant',
  'mer_sans_soleil',
  'cheminees',
] as const;
export type RegionId = (typeof REGIONS)[number];

export interface MapCoord {
  col: number;
  row: number;
}

/**
 * Grille logique : 113 colonnes × 184 lignes, ~108 m par case.
 *
 * **La carte fait exactement l'aire d'une « très grande » de HMM3.** Elle
 * mesurait auparavant 256 × 416 = 106 496 cases, soit 5,1 fois une XL
 * (144 × 144 = 20 736) : le propriétaire l'a jouée et l'a trouvée trop
 * grande, et la mesure lui donnait raison. Un héros parcourt une vingtaine
 * de cases par jour ; sur 416 lignes il lui fallait une vingtaine de
 * journées pour descendre la carte, là où l'on en traverse une de HMM3 en
 * une dizaine. Chaque journée de marche ne décidait de rien.
 *
 * 113 × 184 = 20 792 cases — l'aire d'une XL à trois cents cases près — en
 * gardant la FORME du Forez : l'emprise réelle (12 243 m × 20 102 m) est
 * une fois et demie plus haute que large, et la plaquer sur un carré de
 * 144 × 144 aurait écrasé le pays. La case passe de 48 à 108 mètres.
 *
 * Tout ce qui dépend de ces deux nombres s'y adapte seul : la projection
 * Lambert-93 (`projection.ts`) calcule la taille de case à partir d'eux, et
 * les ancrages géographiques sont posés depuis leur latitude et leur
 * longitude, jamais depuis une colonne écrite à la main.
 */
export const MAP_COLS = 113;
export const MAP_ROWS = 184;
export const BLOCK_SIZE = 32;

/**
 * Carte statique, stockée en tableaux typés parallèles (index = row*COLS+col).
 * Elle est produite par @auvergne/map et ne change jamais pendant la partie,
 * à l'exception de `objectAt` (ponts détruits, objets consommés…).
 */
export interface WorldMap {
  /** la carte dont ce monde est tiré (`packages/map/src/versions.ts`) ; absente des mondes d'avant */
  version?: string;
  /** côté d'une case sur le terrain, en mètres ; absent : 108,5 (carte de 113 × 184) */
  metresParCase?: number;
  /** première ligne du Pays d'En-Bas, sous le vide qui le sépare du pays ; absent : une carte d'un seul étage */
  dessous?: number;
  cols: number;
  rows: number;
  /** index dans TERRAINS */
  terrain: Uint8Array;
  /** index dans REGIONS */
  region: Uint8Array;
  /** altitude en mètres */
  elevation: Int16Array;
  /** pente en degrés (0-90) */
  slope: Uint8Array;
  /** bitfield: 1=passable, 2=route, 4=pont, 8=constructible, 16=cache autorisée, 32=lisiere */
  flags: Uint16Array;
  /** 0 = vide, sinon index+1 dans `objects` */
  objectAt: Uint32Array;
  objects: MapObject[];
  anchors: MapAnchor[];
}

export const CELL_PASSABLE = 1;
export const CELL_ROAD = 2;
export const CELL_BRIDGE = 4;
export const CELL_BUILDABLE = 8;
export const CELL_CACHE = 16;
export const CELL_EDGE = 32;

export interface MapAnchor {
  key: string;
  label: string;
  lat: number;
  lon: number;
  col: number;
  row: number;
  kind: 'ville' | 'hameau' | 'col' | 'sanctuaire' | 'monument' | 'sommet';
}

/**
 * Les genres de lieu, en liste parcourable.
 *
 * `MapObjectKind` est une union de types : elle disparaît à la compilation, et
 * rien ne peut donc la parcourir à l'exécution. Faute de cette liste, le test
 * de couverture des icônes de carte énumérait ses genres à la main — exactement
 * les seize qui étaient couverts — et ne pouvait pas rougir sur les treize qui
 * ne l'étaient pas, treize genres pour un tiers des lieux de la carte.
 *
 * L'assertion de type qui suit lie les deux : ajouter un genre à l'union sans
 * l'ajouter ici ne compile plus.
 */
export const MAP_OBJECT_KINDS = [
  'ville',
  'village',
  'mine',
  'ressource',
  'artefact',
  'garde',
  'borne',
  'sanctuaire',
  'auberge',
  'caravane',
  'sceau',
  'maison_tresor',
  'belvedere',
  'source',
  'obstacle',
  'quete',
  'demeure',
  'moulin',
  'banque',
  'monolithe',
  'obelisque',
  'ecole',
  'temple',
  'fontaine',
  'coffre',
  'garde_frontiere',
  'tente_clef',
  'cartographe',
  'marche_noir',
] as const;

export type MapObjectKind =
  | 'ville'
  | 'village'
  | 'mine'
  | 'ressource'
  | 'artefact'
  | 'garde'
  | 'borne'
  | 'sanctuaire'
  | 'auberge'
  | 'caravane'
  | 'sceau'
  | 'maison_tresor'
  | 'belvedere'
  | 'source'
  | 'obstacle'
  | 'quete'
  /*
   * Le catalogue de la densification (docs/08-PLAN-AAA.md, lot 0.1). Chaque
   * nature ci-dessous est la transposition d'une famille de HMM3 dont
   * l'absence était mesurée : zéro recruteur extérieur, zéro objet
   * d'expérience, zéro moral/chance, une seule banque gardée, zéro
   * générateur hebdomadaire, zéro monolithe. Les effets sont branchés dans
   * `world/objects.ts` (lot 1.2) ; un ajout ici sans effet là-bas est un
   * objet de décor, ce que l'audit interdit.
   */
  | 'demeure' // recruteur extérieur : croissance hebdomadaire au propriétaire
  | 'moulin' // générateur : une ressource au premier visiteur de la semaine
  | 'banque' // trésor gardé rejouable (crypte, repaire), repeuplé par période
  | 'monolithe' // téléporteur vers son jumeau, par paire
  | 'obelisque' // révèle une part du secret de la carte, une fois par bannière
  | 'ecole' // +1 caractéristique contre écus, une fois par héros
  | 'temple' // +1 moral pour quelques jours
  | 'fontaine' // fortune tirée au sort, en bien ou en mal
  | 'coffre' // écus ou expérience, au choix du visiteur
  | 'garde_frontiere' // barre un col tant qu'on ne porte pas le laissez-passer
  | 'tente_clef' // délivre le laissez-passer du garde-frontière assorti
  | 'cartographe' // vend la révélation d'une région entière
  | 'marche_noir'; // négoce itinérant à taux défavorable

/* Les deux faces du même contrat : la liste parcourable et l'union de types
   doivent nommer exactement les mêmes genres, dans un sens comme dans l'autre.
   Ces deux lignes ne produisent aucun code — elles ne font qu'interdire au
   compilateur de laisser l'une prendre de l'avance sur l'autre. */
const _kindsCouvrentUnion: MapObjectKind = null as unknown as (typeof MAP_OBJECT_KINDS)[number];
const _unionCouvreKinds: (typeof MAP_OBJECT_KINDS)[number] = null as unknown as MapObjectKind;
void _kindsCouvrentUnion;
void _unionCouvreKinds;

export interface MapObject {
  uid: ObjectUid;
  kind: MapObjectKind;
  at: MapCoord;
  /** cases occupées (empreinte), incluant `at` */
  footprint: MapCoord[];
  /** case sur laquelle le héros doit arriver pour interagir */
  entrance: MapCoord;
  owner: PlayerId | null;
  /** données spécifiques, validées par le contenu */
  data: Record<string, unknown>;
  /** garde neutre éventuelle */
  guard?: ArmyStack[];
  visitedBy?: PlayerId[];
  spent?: boolean;
}

/* ─────────────────────────────── Créatures ──────────────────────────────── */

export interface CreatureDef {
  id: CreatureId;
  /** `neutre` : une bête sauvage, qui n'obéit à aucun clan */
  faction: FactionId | 'neutre';
  /** il n'y en a qu'un au monde : son nom, article compris ; il ne se rallie pas et ne se multiplie pas */
  unique?: string;
  tier: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  upgraded: boolean;
  upgradeOf?: CreatureId;
  name: string;
  namePlural: string;
  hp: number;
  attack: number;
  defense: number;
  dmgMin: number;
  dmgMax: number;
  speed: number;
  initiative: number;
  growth: number;
  cost: Partial<Resources>;
  /** valeur d'IA / de garde neutre */
  power: number;
  size: 1 | 2;
  flying?: boolean;
  shooter?: boolean;
  shots?: number;
  abilities: CreatureAbility[];
  lore: string;
}

export type CreatureAbility =
  | { kind: 'no_retaliation' }
  | { kind: 'no_retaliation_flank' }
  | { kind: 'retaliations'; count: number }
  | { kind: 'charge_bonus'; perHex: number; max: number }
  | { kind: 'knockback'; minHexes: number }
  | { kind: 'slow_on_hit'; bp: number }
  | { kind: 'zone_of_control' }
  | { kind: 'pierce_defense'; bp: number }
  | { kind: 'morale_aura'; value: number }
  | { kind: 'heal_aura'; amount: number }
  | { kind: 'cleanse' }
  | { kind: 'resurrect_after_win'; bp: number }
  | { kind: 'reveal_fortune' }
  | { kind: 'boulder'; uses: number; damage: number }
  | { kind: 'breath_line'; length: number }
  | { kind: 'poison'; bp: number; turns: number }
  | { kind: 'stealth' }
  | { kind: 'range_penalty_immune' }
  /** passe sous les obstacles, les troupes et les murs, comme un vol qui irait par-dessous */
  | { kind: 'burrow' }
  /** sa victime ne riposte plus de tout le round, et passe la dernière */
  | { kind: 'smother' }
  /** frappe deux fois, ou tire deux fois si c'est un tireur ; jamais en ripostant */
  | { kind: 'double_strike' }
  /** le coup balaie aussi les autres ennemis au contact, à cette part des dégâts */
  | { kind: 'sweep'; bp: number }
  /** la créature de tête est remise sur pied au début de chaque round */
  | { kind: 'regenerate' }
  /** chance qu'un sort ennemi glisse sans effet */
  | { kind: 'magic_resist'; bp: number }
  /** lance un sort à la place de son coup ; sa puissance suit le nombre de créatures (10000 = un point de Mystique par tête) */
  | { kind: 'caster'; spell: SpellId; uses: number; powerBp: number }
  | { kind: 'siege_bonus'; bp: number }
  | { kind: 'terrain_bonus'; terrain: Terrain; attackBp: number; defenseBp: number };

export interface ArmyStack {
  creature: CreatureId;
  count: number;
}

/* ───────────────────────────────── Héros ────────────────────────────────── */

export interface HeroDef {
  id: HeroId;
  name: string;
  faction: FactionId | 'neutre';
  class: string; // Castellan, Sénéchal, Prieure, Veneuse…
  title: string; // spécialité affichée
  specialty: HeroSpecialty;
  portrait: string; // clef d'atlas
  /**
   * Devise du héros : une phrase qu'il dit lui-même, posée sous son nom.
   *
   * Elle n'a aucun effet de jeu — c'est le clin d'œil de la maison. Les
   * héros du Forez portent les noms des cousins du Lac, et leur devise
   * reprend un trait qu'on leur connaît, transposé au comté. Facultative :
   * un héros sans devise s'affiche exactement comme avant.
   */
  devise?: string;
  bio: string;
  start: {
    vaillance: number;
    garde: number;
    mystique: number;
    savoir: number;
    skills: { skill: SkillId; rank: SkillRank }[];
    army: ArmyStack[];
    spells: SpellId[];
  };
  /** poids de tirage des compétences à la montée de niveau (0-100) */
  skillWeights: Partial<Record<SkillId, number>>;
}

export type HeroSpecialty =
  | { kind: 'creature'; creature: CreatureId; perLevelBp: number }
  | { kind: 'spell'; spell: SpellId; costBp: number; durationBonus: number }
  | { kind: 'school'; school: SpellSchool; costBp: number }
  | { kind: 'skill'; skill: SkillId; bonusBp: number }
  | { kind: 'resource'; resource: ResourceKey; perDay: number }
  | { kind: 'movement'; bonus: number }
  | { kind: 'siege'; bp: number }
  | { kind: 'vision'; bonus: number }
  | { kind: 'weather' }
  | { kind: 'diplomacy'; bp: number }
  | { kind: 'build_discount'; bp: number };

export type SkillRank = 1 | 2 | 3; // Novice, Expert, Maître

export interface SkillDef {
  id: SkillId;
  name: string;
  icon: string;
  description: string;
  ranks: [string, string, string];
  effects: [SkillEffect[], SkillEffect[], SkillEffect[]];
}

export type SkillEffect =
  | { kind: 'movement'; value: number }
  | { kind: 'movement_bp'; bp: number }
  | { kind: 'vision'; value: number }
  | { kind: 'morale'; value: number }
  | { kind: 'fortune'; value: number }
  | { kind: 'mana_max_bp'; bp: number }
  | { kind: 'mana_regen'; value: number }
  | { kind: 'spell_power_bp'; bp: number }
  | { kind: 'trade_bp'; bp: number }
  | { kind: 'income_bp'; bp: number }
  | { kind: 'build_cost_bp'; bp: number }
  | { kind: 'tactics_rows'; value: number }
  | { kind: 'first_strike_bp'; bp: number }
  | { kind: 'defense_bp'; bp: number }
  | { kind: 'siege_damage_bp'; bp: number }
  | { kind: 'heal_bp'; bp: number }
  | { kind: 'terrain_cost_bp'; terrain: Terrain; bp: number }
  | { kind: 'flank_bp'; bp: number }
  | { kind: 'resist_bp'; bp: number }
  | { kind: 'summon_bp'; bp: number }
  | { kind: 'xp_bp'; bp: number };

export interface HeroInstance {
  uid: HeroUid;
  def: HeroId;
  owner: PlayerId;
  level: number;
  xp: number;
  vaillance: number;
  garde: number;
  mystique: number;
  savoir: number;
  mana: number;
  manaMax: number;
  movement: number;
  movementMax: number;
  at: MapCoord;
  /** direction 0..7 pour l'animation, 0 = nord, sens horaire */
  facing: number;
  army: (ArmyStack | null)[]; // 7 emplacements
  artifacts: Partial<Record<ArtifactSlot, ArtifactId>>;
  backpack: ArtifactId[];
  skills: { skill: SkillId; rank: SkillRank }[];
  spells: SpellId[];
  inTown: TownUid | null;
  /** jours d'indisponibilité après défaite */
  downUntilTurn: number;
  pendingLevelUp: { choices: [SkillOffer, SkillOffer]; primary: PrimaryStat } | null;
  path: MapCoord[] | null;
  /**
   * Bénédictions temporaires gagnées en visitant la carte — l'oratoire donne
   * du moral, la fontaine aux fées de la fortune, en bien ou en mal. Chacune
   * expire à un jour donné et disparaît d'elle-même. Optionnel pour que les
   * sauvegardes antérieures se chargent telles quelles.
   */
  benedictions?: BenedictionDeVisite[];
  /** Rencontre de route qui attend une réponse (identifiant du contenu). */
  rencontre?: string;
}

/* ── Rencontres de la route ── */

export interface RencontreEffet {
  ressources?: Partial<Resources>;
  xp?: number;
  /** points de marche, en plus ou en moins, pour aujourd'hui */
  marche?: number;
  mana?: number;
  /** recrues de la maison : rang et nombre */
  troupes?: { rang: number; nombre: number };
  artefact?: 'commun' | 'rare';
  /** un artefact précis, le prix d'une aventure */
  objet?: ArtifactId;
  /** moral et fortune, pour une semaine */
  moral?: number;
  fortune?: number;
  /** rayon de carte révélé */
  vision?: number;
}
export interface RencontreChoix {
  texte: string;
  prix?: Partial<Resources>;
  issues: readonly { poids: number; texte: string; effet?: RencontreEffet }[];
}
export interface RencontreDef {
  id: string;
  titre: string;
  texte: string;
  image: string;
  /** premier jour possible */
  des?: number;
  terrains?: readonly Terrain[];
  /** le cousin qui passe : la scène se tait s'il est déjà de la partie */
  cousin?: HeroId;
  /** jamais tirée au sort : un lieu ou un titre l'appelle par son nom */
  surCommande?: boolean;
  /** scène à demeure : elle n'arrive qu'à quelques pas de ce lieu-dit, et à coup sûr */
  pres?: MapCoord;
  choix: readonly RencontreChoix[];
}

/* ── Mimi et Lilette, quand on repasse les voir ── */

export interface SceneDeDame {
  texte: string;
  choix: readonly RencontreChoix[];
}
/** Ce que Mimi peut remarquer de vrai chez celui qui entre. */
export type RemarqueDeMimi = 'cite' | 'cousin' | 'armee' | 'ecus';
export interface ScenesDesDames {
  mimi: {
    /** `{cite}` et `{cousin}` y sont remplacés */
    remarques: Readonly<Record<RemarqueDeMimi, SceneDeDame>>;
    /** les semaines où il n'y a rien à redire */
    semaines: readonly SceneDeDame[];
  };
  lilette: {
    demain: Readonly<Record<WeatherKind, string>>;
    apres: Readonly<Record<WeatherKind, string>>;
    /** les réponses changent d'une semaine à l'autre */
    suites: readonly (readonly RencontreChoix[])[];
  };
}

/* ── Aventures à étapes ── */

/** Une autre façon de jouer l'étape, selon ce qui s'est passé avant. */
export interface AventureVariante {
  /** réponses données aux étapes précédentes, dans l'ordre ; un point accepte n'importe laquelle */
  choix?: string;
  /** la doléance de ce lieu est honorée par ce clan */
  honore?: boolean;
  texte?: string;
  reponses?: readonly RencontreChoix[];
}
export interface AventureEtape {
  /** nom exact du lieu où elle se joue */
  lieu: string;
  image: string;
  /** où aller, tel que le carnet de quêtes le dit */
  but: string;
  texte: string;
  choix: readonly RencontreChoix[];
  variantes?: readonly AventureVariante[];
  /** il faut que la doléance de ce lieu soit honorée, depuis tant de jours */
  apres?: { doleance: string; jours: number };
}
export interface AventureDef {
  id: string;
  titre: string;
  /** le prix, unique : le premier clan au bout l'emporte */
  lot: ArtifactId;
  /** la rumeur qui l'annonce, quand elle ne commence pas au premier passage */
  rumeur?: string;
  etapes: readonly AventureEtape[];
  /** la dernière étape, quand un autre est passé avant : `{cousin}` dit qui */
  tropTard: { texte: string; choix: readonly RencontreChoix[] };
}

export interface BenedictionDeVisite {
  kind: 'morale' | 'fortune';
  value: number;
  /** Dernier jour où la bénédiction agit (state.turn inclus). */
  jusquau: number;
  /** Lieu d'origine, pour interdire le cumul du même oratoire. */
  source: ObjectUid;
}

export interface SkillOffer {
  skill: SkillId;
  rank: SkillRank;
}
export type PrimaryStat = 'vaillance' | 'garde' | 'mystique' | 'savoir';

export type ArtifactSlot =
  | 'tete'
  | 'cou'
  | 'torse'
  | 'mains'
  | 'anneau1'
  | 'anneau2'
  | 'ceinture'
  | 'pieds'
  | 'banniere'
  | 'relique';

export interface ArtifactDef {
  id: ArtifactId;
  name: string;
  slot: ArtifactSlot;
  rarity: 'commun' | 'rare' | 'majeur' | 'relique';
  effects: SkillEffect[];
  primary?: Partial<Record<PrimaryStat, number>>;
  setId?: string;
  lore: string;
  icon: string;
}

/* ───────────────────────────────── Magie ────────────────────────────────── */

export type SpellSchool = 'braises' | 'sources' | 'brumes' | 'racines';

export interface SpellDef {
  id: SpellId;
  school: SpellSchool;
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  name: string;
  cost: number;
  target:
    | 'ally_stack'
    | 'enemy_stack'
    | 'any_stack'
    | 'hex'
    | 'line'
    | 'all_allies'
    | 'all_enemies'
    | 'battlefield'
    | 'adventure';
  scope: 'combat' | 'aventure' | 'les_deux';
  /** effets encodés en données, jamais en code d'interface */
  effects: SpellEffect[];
  description: string;
  icon: string;
}

export type SpellEffect =
  | { kind: 'damage'; base: number; perMystique: number; element: SpellSchool }
  | { kind: 'heal'; base: number; perMystique: number; resurrect: boolean }
  | { kind: 'buff'; stat: 'attack' | 'defense' | 'speed' | 'initiative'; value: number; turns: number }
  | { kind: 'debuff'; stat: 'attack' | 'defense' | 'speed' | 'initiative'; value: number; turns: number }
  | { kind: 'shield'; bp: number; turns: number }
  | { kind: 'root'; turns: number }
  | { kind: 'blind'; turns: number }
  | { kind: 'summon'; creature: CreatureId; base: number; perMystique: number }
  | { kind: 'teleport' }
  | { kind: 'swap' }
  | { kind: 'wall'; hexes: number; turns: number; damage: number }
  | { kind: 'dispel' }
  | { kind: 'vision'; radius: number }
  | { kind: 'movement'; value: number }
  | { kind: 'weather_shift' }
  | { kind: 'reveal_map'; radius: number };

/* ──────────────────────────────── Cités ─────────────────────────────────── */

export interface BuildingDef {
  id: BuildingId;
  faction: FactionId | 'commun';
  name: string;
  description: string;
  cost: Partial<Resources>;
  requires: BuildingId[];
  /** niveau dans une chaîne (fort → rempart → tours) */
  chain?: string;
  chainLevel?: number;
  grants: BuildingGrant[];
  /** position sur le tableau de cité, en pourcentage de la largeur/hauteur */
  scene: { x: number; y: number; z: number; scale: number };
}

export type BuildingGrant =
  | { kind: 'dwelling'; creature: CreatureId; growth: number }
  | { kind: 'upgrade'; from: CreatureId; to: CreatureId }
  | { kind: 'income'; resource: ResourceKey; amount: number }
  | { kind: 'mage_guild'; level: number }
  | { kind: 'defense'; walls: number; towers: number; gate: boolean }
  | { kind: 'tavern' }
  | { kind: 'market' }
  | { kind: 'blacksmith' }
  | { kind: 'stables'; movement: number }
  | { kind: 'mana'; amount: number }
  | { kind: 'growth_bp'; bp: number }
  | { kind: 'morale'; value: number }
  | { kind: 'special'; key: string };

export type Charter = 'marchande' | 'militaire' | 'spirituelle';

export interface TownState {
  uid: TownUid;
  name: string;
  faction: FactionId;
  owner: PlayerId | null;
  at: MapCoord;
  built: BuildingId[];
  builtThisTurn: boolean;
  /** créatures disponibles au recrutement, par CreatureId */
  available: Record<CreatureId, number>;
  garrison: (ArmyStack | null)[];
  visitingHero: HeroUid | null;
  garrisonHero: HeroUid | null;
  spells: SpellId[];
  charter: Charter | null;
  isCapital: boolean;
  /** agitation liée à la gabelle, 0..100 */
  unrest: number;
}

/* ─────────────────────────────── Joueurs ────────────────────────────────── */

export interface PlayerState {
  id: PlayerId;
  name: string;
  faction: FactionId;
  color: string;
  pattern: number; // motif d'accessibilité 0..4
  kind: 'humain' | 'ia';
  aiProfile?: 'prudent' | 'equilibre' | 'agressif' | 'expert';
  resources: Resources;
  heroes: HeroUid[];
  towns: TownUid[];
  /** 0=inconnu, 1=exploré, 2=visible ; longueur cols*rows */
  fog: Uint8Array;
  seals: SealId[];
  alive: boolean;
  reputation: number;
  /** file d'attente de constructions prévisionnelles (multijoueur) */
  buildQueue: { town: TownUid; building: BuildingId }[];
  tavernOffers: HeroId[];
  defeatedAtTurn?: number;
  /**
   * Jour où la bannière a perdu sa dernière cité, effacé dès qu'elle en
   * reprend une. Règle des sept jours de HMM3 : sans cité, il reste sept
   * jours pour en reprendre une, héros ou pas — sinon la maison s'éteint.
   * Optionnel pour que les sauvegardes antérieures se chargent telles quelles.
   */
  sansCiteDepuis?: number;
}

/* ─────────────────────────────── Météo ──────────────────────────────────── */

/** Une partie commencée avant son retrait porte parfois « brume » : elle se lit partout comme une éclaircie (`cielLisible`). */
export type WeatherKind = 'eclaircie' | 'pluie' | 'givre' | 'vent';

export interface WeatherState {
  current: WeatherKind;
  /** prévisions pour J+1 et J+2 (annoncées deux jours à l'avance) */
  forecast: [WeatherKind, WeatherKind];
  delayedBy: PlayerId | null;
}

export type GabellePolicy = 'franchise' | 'mesure' | 'forte';

/* ─────────────────────────────── Combat ─────────────────────────────────── */

export const HEX_COLS = 15;
export const HEX_ROWS = 11;

export interface HexCoord {
  col: number;
  row: number;
}

export interface CombatUnit {
  uid: string;
  /** numéro de règles de la bataille, qui dit quelle fiche lire ; absent = règles 1 */
  regles?: number;
  side: 0 | 1;
  slot: number;
  creature: CreatureId;
  count: number;
  startCount: number;
  /** PV de la créature de tête */
  topHp: number;
  at: HexCoord;
  facing: number;
  attack: number;
  defense: number;
  speed: number;
  initiative: number;
  shots: number;
  morale: number;
  fortune: number;
  hasMoved: boolean;
  hasWaited: boolean;
  retaliationsLeft: number;
  defending: boolean;
  effects: CombatEffect[];
  alive: boolean;
  /** hexes parcourus lors du dernier déplacement (charge) */
  lastMoveDistance: number;
}

export interface CombatEffect {
  id: string;
  kind: SpellEffect['kind'] | 'formation' | 'terrain';
  stat?: string;
  value: number;
  turnsLeft: number;
  source: string;
}

export interface CombatObstacle {
  at: HexCoord;
  kind: 'rocher' | 'souche' | 'ronce' | 'mur' | 'porte' | 'tour' | 'fosse' | 'braise';
  /** braises : part de la troupe (en %) laissée à la traversée */
  brulure?: number;
  /** pour les sièges : 0=intact, 1=fissuré, 2=effondré */
  state?: 0 | 1 | 2;
  hp?: number;
  /** solidité à neuf, dont dépend l'état fissuré ; absente des combats anciens */
  hpMax?: number;
  blocksMove: boolean;
  blocksSight: boolean;
  /** tours : ce que valent son tir et sa pierre, en points de base d'une tour simple ; absent, 10000 */
  force?: number;
  /** ses décombres barrent encore le passage : une tour prise dans le rempart n'ouvre pas de brèche */
  barre?: true;
}

/** Ce qu'un capitaine apporte à son camp, relevé à l'ouverture : des écarts, en points de base. */
export interface CampDeCombat {
  /** dégâts de chaque assaut (Commandement, Tactique…), jamais des ripostes */
  assautBp: number;
  /** dégâts reçus en moins (Forges, armures) */
  defenseBp: number;
  /** en plus sur le flanc et dans le dos (Embuscade) */
  flancBp: number;
  /** contre les ouvrages (Balistique) */
  siegeBp: number;
  /** soins, et part des pertes relevée après la victoire (Guérison) */
  soinBp: number;
  /** la troupe favorite du capitaine, sa version améliorée comprise */
  favori: { creature: CreatureId; bp: number } | null;
  moral: number;
  fortune: number;
}

export interface CombatState {
  id: string;
  /** numéro de règles de la partie, recopié à l'ouverture de la bataille ; absent = règles 1 */
  regles?: number;
  /** absent des sauvegardes anciennes : les capitaines n'y pèsent alors que par leurs caractéristiques */
  camps?: [CampDeCombat, CampDeCombat];
  attacker: { player: PlayerId; hero: HeroUid | null };
  defender: { player: PlayerId | null; hero: HeroUid | null; town: TownUid | null };
  units: CombatUnit[];
  obstacles: CombatObstacle[];
  terrain: Terrain;
  region: RegionId;
  weather: WeatherKind;
  siege: boolean;
  round: number;
  /** file d'initiative : uids dans l'ordre d'activation du round */
  order: string[];
  activeIndex: number;
  spellCastThisRound: Record<PlayerId, boolean>;
  log: CombatLogEntry[];
  finished: boolean;
  winner: 0 | 1 | null;
  /** colonnes ouvertes à chaque camp tant qu'on range ses troupes ; absent, la bataille est lancée */
  placement?: [number, number];
  /** la catapulte de l'assaillant d'un siège : peut-il choisir sa cible, et laquelle a-t-il choisie */
  catapulte?: { vise: boolean; cible?: string };
  /** des routiers assiègent la cité : vainqueurs, ils la pillent sans la prendre */
  assaut?: true;
  /** la compagnie aux aguets qui a fondu sur le héros : elle se tient à côté, et non sous ses pieds */
  garde?: ObjectUid;
  /** le camp battu a pris la fuite : son capitaine sauve ses trésors */
  fuite?: boolean;
  /** le camp battu a payé pour garder son armée : ce que cela lui a coûté, en écus */
  rancon?: number;
  /** butin déterminé à la résolution */
  loot?: { resources: Partial<Resources>; artifacts: ArtifactId[]; xp: number };
}

export interface CombatLogEntry {
  round: number;
  text: string;
  kind: 'attaque' | 'sort' | 'mort' | 'moral' | 'fortune' | 'capacite' | 'info';
  detail?: Record<string, number | string>;
}

/* ──────────────────────────── Commandes / Events ────────────────────────── */

export type Command =
  | { type: 'StartGame'; setup: GameSetup }
  | { type: 'MoveHero'; hero: HeroUid; to: MapCoord }
  | { type: 'HeroInteract'; hero: HeroUid; object: ObjectUid }
  | { type: 'BuildInTown'; town: TownUid; building: BuildingId }
  | { type: 'RecruitCreatures'; town: TownUid; creature: CreatureId; count: number; toHero?: HeroUid }
  | { type: 'UpgradeCreatures'; town: TownUid; from: CreatureId; count: number }
  | { type: 'HireHero'; town: TownUid; hero: HeroId }
  | { type: 'RecallHero'; hero: HeroUid }
  | { type: 'SwapArmy'; a: ArmyHolderRef; b: ArmyHolderRef; slotA: number; slotB: number; count?: number }
  | { type: 'EquipArtifact'; hero: HeroUid; artifact: ArtifactId; slot: ArtifactSlot }
  | { type: 'UnequipArtifact'; hero: HeroUid; slot: ArtifactSlot }
  /** un héros donne un trésor à son voisin ; `slot` quand il le porte, rien quand il sort de sa besace */
  | { type: 'GiveArtifact'; from: HeroUid; to: HeroUid; artifact: ArtifactId; slot?: ArtifactSlot }
  | { type: 'CastAdventureSpell'; hero: HeroUid; spell: SpellId; target?: MapCoord }
  | { type: 'ChooseLevelUp'; hero: HeroUid; skill: SkillId }
  | { type: 'AnswerEncounter'; hero: HeroUid; choice: number }
  | { type: 'SetCharter'; town: TownUid; charter: Charter }
  | { type: 'SetGabelle'; policy: GabellePolicy }
  | { type: 'TradeResources'; give: ResourceKey; giveAmount: number; take: ResourceKey }
  | { type: 'UseBorne'; hero: HeroUid; to: ObjectUid }
  | { type: 'CombatAction'; action: CombatAction }
  | { type: 'AutoResolveCombat' }
  | { type: 'EndTurn' }
  | { type: 'Surrender' };

export type ArmyHolderRef =
  | { kind: 'hero'; uid: HeroUid }
  | { kind: 'garrison'; uid: TownUid };

export type CombatAction =
  | { kind: 'move'; unit: string; to: HexCoord }
  | { kind: 'attack'; unit: string; target: string; from?: HexCoord }
  | { kind: 'shoot'; unit: string; target: string }
  | { kind: 'wait'; unit: string }
  | { kind: 'defend'; unit: string }
  | { kind: 'ability'; unit: string; target?: HexCoord | string }
  | { kind: 'cast'; spell: SpellId; target?: HexCoord | string }
  | { kind: 'surrender' }
  /** ranger une troupe avant la bataille ; sur une alliée, les deux échangent */
  | { kind: 'place'; unit: string; to: HexCoord }
  /** fin du placement ; toute autre action le referme aussi */
  | { kind: 'start' }
  /** ouvrage que la catapulte battra désormais, pour qui sait la Balistique */
  | { kind: 'aim'; target: string }
  /** le capitaine se sauve avec ses trésors, sans son armée */
  | { kind: 'flee' }
  /** le capitaine paie le vainqueur et repart avec ses trésors et ses troupes encore debout */
  | { kind: 'ransom' };

export interface GameSetup {
  seed: number;
  mapVersion: string;
  contentVersion: string;
  /** numéro de règles demandé ; absent, la partie prend `REGLES_DU_JOUR` */
  regles?: number;
  duration: 'eclair' | 'standard' | 'saga';
  /** `conquerant` : la partie d'une soirée, cinq semaines et le meilleur conquérant ; toute autre valeur : prendre toutes les cités */
  victory: 'couronne' | 'derniere_banniere' | 'maitre_marches' | 'chronique' | 'conquerant';
  players: {
    id: PlayerId;
    name: string;
    faction: FactionId;
    kind: 'humain' | 'ia';
    aiProfile?: 'prudent' | 'equilibre' | 'agressif' | 'expert';
    start: 'arconsat' | 'viscomtat' | 'cervieres' | 'noiretable' | 'renaudie';
    hero: HeroId;
  }[];
}

export type GameEvent =
  | { type: 'GameStarted'; turn: number }
  | { type: 'TurnStarted'; player: PlayerId; turn: number; day: number; week: number }
  | { type: 'TurnEnded'; player: PlayerId }
  | { type: 'WeekPassed'; week: number; eventKey: string | null }
  | { type: 'HeroMoved'; hero: HeroUid; path: MapCoord[]; costSpent: number }
  | { type: 'HeroBlocked'; hero: HeroUid; reason: string }
  /** `hero` a rejoint `autre`, de la même maison : ils peuvent s'échanger troupes et trésors */
  | { type: 'HeroesMet'; hero: HeroUid; autre: HeroUid }
  | { type: 'FogRevealed'; player: PlayerId; cells: number[] }
  | { type: 'ObjectVisited'; hero: HeroUid; object: ObjectUid; result: string }
  | { type: 'ResourcesChanged'; player: PlayerId; delta: Partial<Resources>; reason: string }
  | { type: 'BuildingBuilt'; town: TownUid; building: BuildingId }
  | { type: 'CreaturesRecruited'; town: TownUid; creature: CreatureId; count: number }
  | { type: 'HeroHired'; player: PlayerId; hero: HeroUid }
  | { type: 'HeroLeveled'; hero: HeroUid; level: number; primary: PrimaryStat }
  | { type: 'EncounterMet'; hero: HeroUid; encounter: string }
  | { type: 'EncounterResolved'; hero: HeroUid; encounter: string; text: string; effect: RencontreEffet }
  | { type: 'CombatStarted'; combat: string }
  | { type: 'CombatAction'; entry: CombatLogEntry }
  | { type: 'CombatEnded'; winner: 0 | 1; survivorsA: ArmyStack[]; survivorsB: ArmyStack[] }
  | { type: 'TownCaptured'; town: TownUid; by: PlayerId }
  | { type: 'SealTaken'; seal: SealId; by: PlayerId }
  | { type: 'ClaimStarted'; by: PlayerId; endsAtTurn: number }
  | { type: 'ClaimBroken'; by: PlayerId }
  | { type: 'WeatherChanged'; current: WeatherKind; forecast: [WeatherKind, WeatherKind] }
  | { type: 'PlayerDefeated'; player: PlayerId }
  | { type: 'GameEnded'; winner: PlayerId | null; reason: string }
  | {
      type: 'Notice';
      player: PlayerId | null;
      text: string;
      severity: 'info' | 'warn' | 'danger';
      /**
       * `publique` : la ligne appartient à l'histoire COMMUNE de la partie —
       * une cité qui change de bannière, une reddition, la gabelle — et le
       * serveur la sert à toutes les bannières. Sans la marque, une notice
       * est PRIVÉE : elle ne quitte jamais le journal de son auteur (les
       * constructions et recrutements sous brouillard ne se racontent pas).
       */
      portee?: 'publique';
    };

/* ────────────────────────────── État global ─────────────────────────────── */

export interface RngState {
  hi: number;
  lo: number;
  inchi: number;
  inclo: number;
}

export interface ClaimState {
  by: PlayerId;
  startedTurn: number;
  endsAtTurn: number;
}

export interface GameConfig {
  duration: 'eclair' | 'standard' | 'saga';
  victory: 'couronne' | 'derniere_banniere' | 'maitre_marches' | 'chronique' | 'conquerant';
  maxWeeks: number;
  heroLimit: number;
  turnTimerSeconds: number | null;
}

/** Une bande de routiers en marche vers la cité d'un joueur (`core/assauts.ts`). */
export interface Assaut {
  joueur: PlayerId;
  cite: TownUid;
  /** le jour où elle frappe, quand ce joueur rend la main */
  jour: number;
  /** la maison qui la paie, et dont elle porte les couleurs au combat */
  solde: PlayerId;
  armee: ArmyStack[];
}

export interface GameState {
  engineVersion: string;
  contentVersion: string;
  mapVersion: string;
  /** numéro de règles de cette partie, fixé à sa création ; absent des parties d'avant la V3, qui suivent les règles 1 */
  regles?: number;
  id: string;
  seed: number;
  rng: RngState;
  /** jour absolu, 1-based */
  turn: number;
  activePlayer: PlayerId;
  turnOrder: PlayerId[];
  players: Record<PlayerId, PlayerState>;
  heroes: Record<HeroUid, HeroInstance>;
  towns: Record<TownUid, TownState>;
  objects: Record<ObjectUid, MapObject>;
  weather: WeatherState;
  gabelle: GabellePolicy;
  seals: Record<SealId, { owner: PlayerId | null; at: MapCoord }>;
  claim: ClaimState | null;
  /** les assauts annoncés pour cette semaine ; absent quand il n'y en a pas */
  assauts?: Assaut[];
  phase: 'setup' | 'aventure' | 'combat' | 'termine';
  combat: CombatState | null;
  winner: PlayerId | null;
  endReason: string | null;
  nextUid: number;
  /** journal court affiché au joueur */
  journal: { turn: number; player: PlayerId | null; text: string; kind: string; portee?: 'publique' }[];
  hash: string;
}

export interface CommandResult {
  state: GameState;
  events: GameEvent[];
  ok: boolean;
  error?: string;
}

/* ────────────────────────────── Utilitaires ─────────────────────────────── */

export const BP = 10000;

export function emptyResources(): Resources {
  return { ecus: 0, bois: 0, granit: 0, fer: 0, sel: 0, essence: 0, filDor: 0 };
}

export function dayOf(turn: number): number {
  return ((turn - 1) % 7) + 1;
}
export function weekOf(turn: number): number {
  return Math.floor((turn - 1) / 7) + 1;
}
/** une « ronde » = 4 semaines */
export function rondeOf(turn: number): number {
  return Math.floor((turn - 1) / 28) + 1;
}

export function cellIndex(col: number, row: number, cols = MAP_COLS): number {
  return row * cols + col;
}
