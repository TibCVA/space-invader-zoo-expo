/**
 * Les règles d'une partie.
 *
 * Une partie garde toute sa vie les règles avec lesquelles elle a commencé : son champ `regles` dit lesquelles.
 * Les parties d'avant la V3 n'ont pas ce champ et suivent les règles 1. Changer une règle, c'est ajouter une ligne
 * à `Regles`, lui donner sa valeur d'avant dans `REGLES[1]` et la nouvelle dans la dernière ; ne jamais modifier une
 * colonne déjà jouée en ligne, ne jamais comparer un numéro ailleurs qu'ici.
 *
 * Une commodité qui n'enlève rien à personne n'est pas une règle : livrer soi-même sa défense, se passer des troupes
 * entre héros, recruter des troupes déjà montées en grade valent pour toutes les parties, même commencées avant.
 */
import type { BuildingId, CombatState, CreatureAbility, CreatureDef, CreatureId, GameState, Resources, SkillId, SpellId } from '../types.js';

/** Ce qu'une créature a de changé ; une capacité citée remplace celle du même genre, les autres restent. */
export type RetoucheDeCreature = Partial<Pick<CreatureDef, 'hp' | 'attack' | 'defense' | 'dmgMin' | 'dmgMax' | 'speed' | 'initiative' | 'shots' | 'abilities'>>;

/** La partie d'une soirée : quand elle s'arrête, comment on compte, et ce que chacun trouve en arrivant. */
export interface Soiree {
  /** au soir de ce jour, le meilleur conquérant l'emporte */
  readonly jours: number;
  /** dernier jour où les capitales des joueurs sont intouchables */
  readonly treve: number;
  /** jours laissés à un clan sans cité pour en reprendre une */
  readonly sursis: number;
  readonly points: { readonly capitale: number; readonly bourg: number; readonly tresor: number; readonly lieu: number; readonly bataille: number };
  /** la capitale est déjà en partie bâtie : demeures jusqu'à ce rang, et ces ouvrages-là */
  readonly demeures: number;
  readonly ouvrages: readonly string[];
  /** troupes de la maison, par rang : ce qui suit le premier héros en plus de son escorte, et ce qui garde les murs */
  readonly armee: readonly (readonly [rang: number, nombre: number])[];
  readonly garnison: readonly (readonly [rang: number, nombre: number])[];
}

/** Le comté prête serment à qui le tient : ce qu'il faut de cités, avec ou sans la Maison du Trésor, et combien de jours les autres ont pour l'empêcher. */
export interface Serment {
  /** part des cités du pays, 10000 = toutes */
  readonly partBp: number;
  /** la même, quand on tient aussi la Maison du Trésor */
  readonly avecTresorBp: number;
  readonly jours: number;
}

export interface Regles {
  readonly numero: number;
  readonly soiree: Soiree | null;
  /** Une grande guerre se gagne aussi en tenant le pays ; absent, il faut abattre toutes les autres maisons. */
  readonly serment: Serment | null;
  /** Un sort laisse la troupe active jouer son tour. */
  readonly sortGratuit: boolean;
  /** Une grande bête invoquée cherche ses deux cases, au lieu de poser sa croupe sur le voisin. */
  readonly grandesInvocations: boolean;
  /** Colonnes où ranger ses troupes avant la bataille, selon le rang en Tactique (aucun, 1, 2, 3). */
  readonly colonnesDeDepart: readonly [number, number, number, number] | null;
  /** L'assaillant d'un siège reçoit une catapulte : chance de toucher, et dégâts à l'ouvrage. */
  readonly catapulte: { readonly precisionBp: number; readonly degats: number } | null;
  /** Solidité des murs, des portes et des tours, 10000 = celle d'avant. */
  readonly ouvragesBp: number;
  /**
   * Deux tours au plus, une à chaque bout du rempart ; la Citadelle et le Château les fortifient au lieu d'en ajouter.
   * Même tir et même pierre au total qu'avec les quatre d'avant : c'est le champ qui se dégage, pas l'équilibre qui bouge.
   */
  readonly deuxTours: boolean;
  /** Le pont-levis s'abaisse devant les troupes de la place et reste levé devant celles d'en face. */
  readonly pontLevis: boolean;
  /** Ce que chaque tour inflige à chaque round : un socle, et une part des points de vie de l'armée qui assiège. */
  readonly traitDesTours: { readonly socle: number; readonly partBp: number };
  /** Un capitaine peut fuir : il perd son armée, pas ses trésors. */
  readonly fuite: boolean;
  /** Un capitaine peut racheter son armée à celui qui la bat : cette part du prix de ses troupes encore debout ; zéro, jamais. */
  readonly ranconBp: number;
  /** Ce que gagnent chaque lundi les troupes qui gardent mines, trésors et passages, de la première semaine à la dernière. */
  readonly gardes: { readonly deLaSemaine: number; readonly aLaSemaine: number; readonly bp: number } | null;
  /** À un pas d'une compagnie plus forte que la sienne, un héros se fait attaquer. */
  readonly aguets: boolean;
  /**
   * Un ennemi au contact empêche un tireur de tirer : il lui reste son arme secondaire, dont les coups et les ripostes
   * ne valent que cette part (5000 : la moitié). Absent, il tire encore à moitié, et cogne aussi fort qu'il tire.
   */
  readonly armeSecondaire: { readonly partBp: number } | null;
  /** À partir de ce jour, les maisons de l'ordinateur envoient un capitaine léger prendre les mines du voisin ; zéro, jamais. */
  readonly raidsDes: number;
  /** À partir de cette semaine, des routiers payés par l'ordinateur assiègent chaque semaine une cité de chaque joueur ; zéro, jamais. */
  readonly assautsDesLaSemaine: number;
  /** Les sept ouvrages d'exception ont chacun leur pouvoir ; avant, le contenu les nommait et rien ne les lisait. */
  readonly pouvoirs: boolean;
  /** L'ordinateur pèse le danger, attend son heure et compte son mana. */
  readonly ordinateurAvise: boolean;
  /** Chance d'élan ou de flottement par point de moral. */
  readonly moralBp: number;
  /** Mémoire de la Forêt : attaque, vitesse et dégâts en plus sous la futaie, défense des plus gros dans les rochers. */
  readonly memoire: { readonly attaque: number; readonly vitesse: number; readonly degatsBp: number; readonly rocher: number };
  /** Talents qui savent parler aux compagnies sans maître : le meilleur des rangs compte. */
  readonly paroles: readonly SkillId[];
  /** « Chez soi » protège aussi, au lieu de n'aider qu'à frapper. */
  readonly chezSoiProtege: boolean;
  /** Lus par `creatureDef` et `spellDef` : moteur, ordinateur et fiches de l'écran voient les mêmes chiffres. */
  readonly creatures: Readonly<Record<CreatureId, RetoucheDeCreature>>;
  /** Prix d'un ouvrage de cité, quand il n'est plus celui du contenu. */
  readonly chantiers: Readonly<Record<BuildingId, Partial<Resources>>>;
  /** Dégâts ou soins d'un sort : le socle, et ce qu'y ajoute chaque point de Mystique. */
  readonly sorts: Readonly<Record<SpellId, readonly [number, number]>>;
  /** Les grandes scènes, l’affiche et les hauts faits qu’elle raconte ; une partie d’avant finit comme elle a commencé. */
  readonly grandeFin: boolean;
}

const chezSoi = (terrain: 'foret' | 'rocher', attackBp: number, defenseBp: number): CreatureAbility => ({ kind: 'terrain_bonus', terrain, attackBp, defenseBp });

/** Un élan de huit cases donne tout ce qu'une charge peut donner. */
const charge = (perHex: number): CreatureAbility => ({ kind: 'charge_bonus', perHex, max: 8 * perHex });

/**
 * L'Ermitage payait ses demeures en bois et en essence, que la guilde et la source lui prenaient déjà : il ouvrait
 * sa septième demeure deux semaines après le Granit, et perdait la partie là. Le plan d'une amélioration vaut un
 * cinquième de plus que la demeure, comme dans le contenu.
 */
const DEMEURES_DE_L_ERMITAGE: readonly Partial<Resources>[] = [
  { ecus: 450, bois: 5 },
  { ecus: 950, bois: 8 },
  { ecus: 1700, bois: 10, essence: 1 },
  { ecus: 2900, bois: 10, granit: 4, essence: 2 },
  { ecus: 4800, bois: 8, granit: 10, essence: 4 },
  { ecus: 8000, granit: 22, essence: 7 },
  { ecus: 13500, granit: 26, bois: 12, essence: 12 },
];
const plusUnCinquieme = (prix: Partial<Resources>): Partial<Resources> =>
  Object.fromEntries(Object.entries(prix).map(([k, n]) => [k, Math.ceil((n * 6) / 5)]));

const CHANTIERS: Readonly<Record<BuildingId, Partial<Resources>>> = {
  ...Object.fromEntries(DEMEURES_DE_L_ERMITAGE.map((prix, i) => [`ermitage_demeure_${i + 1}`, prix])),
  ...Object.fromEntries(DEMEURES_DE_L_ERMITAGE.map((prix, i) => [`ermitage_amelioration_${i + 1}`, plusUnCinquieme(prix)])),
  ermitage_capitole: { ecus: 20000, granit: 26, bois: 26, essence: 16, sel: 8 },
};

const SOIREE: Soiree = {
  jours: 35,
  treve: 4,
  sursis: 3,
  points: { capitale: 10, bourg: 5, tresor: 5, lieu: 1, bataille: 3 },
  demeures: 3,
  ouvrages: ['taverne', 'hotel_ville_1', 'marche', 'palissade'],
  armee: [[1, 10], [2, 8], [3, 6]],
  garnison: [[1, 14], [2, 6]],
};

const REGLES_2: Regles = {
  numero: 2,
  soiree: SOIREE,
  serment: null,
  sortGratuit: true,
  grandesInvocations: true,
  colonnesDeDepart: [2, 3, 5, 7],
  catapulte: { precisionBp: 8000, degats: 400 },
  ouvragesBp: 5000,
  deuxTours: true,
  pontLevis: false,
  traitDesTours: { socle: 0, partBp: 40 },
  fuite: true,
  ranconBp: 0,
  gardes: null,
  aguets: false,
  armeSecondaire: null,
  raidsDes: 8,
  assautsDesLaSemaine: 0,
  pouvoirs: false,
  ordinateurAvise: true,
  moralBp: 600,
  memoire: { attaque: 0, vitesse: 0, degatsBp: 0, rocher: 1 },
  paroles: ['diplomatie', 'sylviculture', 'pelerinage'],
  chezSoiProtege: true,
  grandeFin: true,
  creatures: {
    granit_t5: { abilities: [charge(300)] },
    granit_t5_up: { abilities: [charge(400)] },
    granit_t6: { abilities: [charge(300)] },
    granit_t6_up: { abilities: [charge(300)] },
    ermitage_t3: { abilities: [chezSoi('foret', 1500, 500)] },
    ermitage_t3_up: { abilities: [chezSoi('foret', 2000, 1000)] },
    ermitage_t4: { hp: 32, dmgMin: 5, dmgMax: 8 },
    ermitage_t4_up: { hp: 38, dmgMin: 7, dmgMax: 10 },
    ermitage_t5: { dmgMin: 12, dmgMax: 19 },
    ermitage_t6: { hp: 135, abilities: [chezSoi('rocher', 0, 1000)] },
    ermitage_t6_up: { abilities: [chezSoi('rocher', 500, 1000), { kind: 'boulder', uses: 2, damage: 18 }, { kind: 'siege_bonus', bp: 2500 }] },
  },
  chantiers: CHANTIERS,
  sorts: {
    braises_1: [12, 6],
    braises_4: [35, 38],
    braises_6: [60, 55],
    braises_7: [45, 30],
    braises_8: [60, 28],
    sources_3: [30, 30],
    sources_5: [50, 50],
    sources_7: [45, 30],
    sources_8: [60, 38],
    racines_2: [10, 6],
  },
};

/**
 * Dix troupes gagnent un tour à elles. Qui frappe deux fois frappe moins fort : ses deux coups valent un septième de
 * plus que l'ancien, et une riposte vient entre les deux.
 */
const DEUX_COUPS: RetoucheDeCreature = { dmgMin: 3, dmgMax: 5, abilities: [{ kind: 'double_strike' }] };
const aussi = (id: CreatureId, ...abilities: CreatureAbility[]): RetoucheDeCreature => ({ ...REGLES_2.creatures[id], abilities: [...(REGLES_2.creatures[id]?.abilities ?? []), ...abilities] });

const CREATURES_4: Readonly<Record<CreatureId, RetoucheDeCreature>> = {
  /* le sel éloigne les maléfices : on en jetait sur le seuil */
  granit_t2: { abilities: [{ kind: 'magic_resist', bp: 1500 }] },
  granit_t2_up: { abilities: [{ kind: 'magic_resist', bp: 3000 }] },
  granit_t3_up: DEUX_COUPS,
  granit_t4_up: { abilities: [{ kind: 'caster', spell: 'braises_2', uses: 2, powerBp: 0 }] },
  granit_t7_up: { abilities: [{ kind: 'sweep', bp: 5000 }] },
  ermitage_t2_up: { abilities: [{ kind: 'no_retaliation' }] },
  ermitage_t3_up: { ...DEUX_COUPS, abilities: [...REGLES_2.creatures.ermitage_t3_up!.abilities!, ...DEUX_COUPS.abilities!] },
  ermitage_t4_up: aussi('ermitage_t4_up', { kind: 'range_penalty_immune' }),
  ermitage_t5_up: { abilities: [{ kind: 'caster', spell: 'sources_3', uses: 2, powerBp: 1500 }] },
  ermitage_t6: aussi('ermitage_t6', { kind: 'magic_resist', bp: 2500 }),
  ermitage_t6_up: aussi('ermitage_t6_up', { kind: 'magic_resist', bp: 4000 }),
};

const REGLES_3: Regles = { ...REGLES_2, numero: 3, assautsDesLaSemaine: 2 };

/* La V4, première étape. */
const REGLES_4: Regles = {
  ...REGLES_3,
  numero: 4,
  serment: { partBp: 5000, avecTresorBp: 4000, jours: 14 },
  ranconBp: 5000,
  gardes: { deLaSemaine: 3, aLaSemaine: 14, bp: 500 },
  aguets: true,
  pouvoirs: true,
  creatures: { ...REGLES_2.creatures, ...CREATURES_4 },
};

/* Comme dans Heroes : coller un tireur, c'est le faire taire. */
const REGLES_5: Regles = { ...REGLES_4, numero: 5, armeSecondaire: { partBp: 5000 } };

/* Comme dans Heroes : on sort de sa place par le pont-levis, l'assiégeant doit abattre la porte ou le mur. */
const REGLES_6: Regles = { ...REGLES_5, numero: 6, pontLevis: true };

const REGLES: Readonly<Record<number, Regles>> = {
  1: {
    numero: 1,
    soiree: null,
    serment: null,
    sortGratuit: false,
    grandesInvocations: false,
    colonnesDeDepart: null,
    catapulte: null,
    ouvragesBp: 10000,
    deuxTours: false,
    pontLevis: false,
    traitDesTours: { socle: 42, partBp: 0 },
    fuite: false,
    ranconBp: 0,
    gardes: null,
    aguets: false,
    armeSecondaire: null,
    raidsDes: 0,
    assautsDesLaSemaine: 0,
    pouvoirs: false,
    ordinateurAvise: false,
    moralBp: 1500,
    memoire: { attaque: 1, vitesse: 1, degatsBp: 1000, rocher: 2 },
    paroles: ['diplomatie'],
    chezSoiProtege: false,
    grandeFin: false,
    creatures: {},
    chantiers: {},
    sorts: {},
  },
  2: REGLES_2,
  3: REGLES_3,
  4: REGLES_4,
  5: REGLES_5,
  6: REGLES_6,
};

/** Les règles des parties neuves. */
export const REGLES_DU_JOUR = 6;

/** Vrai si ce jeu sait encore jouer ces règles-là. */
export const reglesConnues = (numero: number): boolean => REGLES[numero] !== undefined;

/** Les règles d'une partie, d'une bataille ou d'une troupe au combat. */
export function regles(de: Pick<GameState | CombatState, 'regles'>): Regles {
  const n = de.regles ?? 1;
  const r = REGLES[n];
  if (!r) throw new Error(`Règles inconnues : ${n}. Cette partie demande une version plus récente du jeu.`);
  return r;
}
