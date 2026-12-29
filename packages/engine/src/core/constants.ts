/**
 * Constantes du noyau déterministe.
 *
 * Toutes les valeurs sont entières. Les ratios sont exprimés en points de base
 * (BP, /10000) conformément au brief.
 */
import type { ResourceKey, Terrain, WeatherKind } from '../types.js';

/** Version du moteur, enregistrée dans chaque partie et dans chaque sauvegarde. */
export const ENGINE_VERSION = '1.0.0-noyau';

/* ── Calendrier ─────────────────────────────────────────────────────────── */

export const DAYS_PER_WEEK = 7;
export const WEEKS_PER_RONDE = 4;
export const DAYS_PER_RONDE = DAYS_PER_WEEK * WEEKS_PER_RONDE;

/** Durée de la proclamation dans la Maison du Trésor (brief §6). */
export const CLAIM_DURATION_TURNS = 21;

/** Semaines de jeu par durée de partie. */
export const DURATION_WEEKS: Record<'eclair' | 'standard' | 'saga', number> = {
  eclair: 8,
  standard: 12,
  saga: 16,
};

/**
 * Trêve de Dieu : tant qu'elle court, aucune capitale tenue par un joueur ne peut être prise.
 * Elle a existé (XIe siècle) ; ici elle laisse à chacun le temps de bâtir avant le premier siège.
 */
export const TREVE_JOURS: Record<'eclair' | 'standard' | 'saga', number> = { eclair: 5, standard: 8, saga: 12 };
/** Sur la grande carte, le premier rival est deux fois plus loin : la trêve attend qu'on se soit vus. */
export const TREVE_JOURS_GRANDE: typeof TREVE_JOURS = { eclair: 8, standard: 14, saga: 18 };

/** Bonus de déplacement du mode éclair, en BP. */
export const ECLAIR_MOVEMENT_BP = 11500;

/* ── Héros ──────────────────────────────────────────────────────────────── */

export const HERO_LIMIT = 4;
export const ARMY_SLOTS = 7;
export const GARRISON_SLOTS = 7;
export const MAX_SKILLS = 8;
export const MAX_LEVEL = 30;

/**
 * Points de marche d'un héros sans armée, et budget de référence de
 * l'outillage de mesure (`pnpm carte`). Avec une armée, le mouvement suit
 * `MOVEMENT_BY_SPEED` — c'est la pile la plus lente qui donne le pas.
 */
export const BASE_MOVEMENT = 1800;
/**
 * Mouvement de base selon la vitesse de la pile LA PLUS LENTE de l'armée —
 * le barème exact de HMM3 (« Movement », wiki thelazy) : 1300 points pour
 * une armée de vitesse 0, 2000 au-delà de 10. C'est un arbitrage
 * stratégique entier : enrôler des lourdauds ralentit toute la colonne.
 */
export const MOVEMENT_BY_SPEED: readonly number[] = [
  1300, 1360, 1430, 1500, 1560, 1630, 1700, 1760, 1830, 1900, 1960, 2000,
];
/** Mouvement de base pour une vitesse de pile donnée ; armée vide : 1800. */
export function baseMovementFor(slowestSpeed: number | null): number {
  if (slowestSpeed === null) return BASE_MOVEMENT;
  const s = Math.max(0, Math.min(MOVEMENT_BY_SPEED.length - 1, Math.trunc(slowestSpeed)));
  return MOVEMENT_BY_SPEED[s];
}
export const MAX_MOVEMENT = 3200;
/** Portée de vue de base, en cases. */
export const BASE_VISION = 7;
/** Portée de vue d'une cité. */
export const TOWN_VISION = 9;
/** Mana régénéré chaque jour hors cité. */
export const MANA_REGEN = 2;
/** Mana régénéré chaque jour dans une cité disposant d'une source de mana. */
export const MANA_REGEN_TOWN = 4;
/** Jours d'indisponibilité après la défaite d'un héros. */
export const HERO_DOWN_DAYS = 2;
/** Une calèche pour ramener tout de suite un vaincu à la cité, sans attendre qu'il rentre à pied. */
export const HERO_RECALL_COST = 1000;
/** Coût de recrutement d'un héros à l'auberge. */
export const HERO_HIRE_COST = 2500;
/** Nombre d'offres présentées à l'auberge. */
export const TAVERN_OFFERS = 2;

/* ── Déplacement ────────────────────────────────────────────────────────── */

/** Multiplicateur de coût en diagonale : ×141/100 (brief §5). */
export const DIAGONAL_NUM = 141;
export const DIAGONAL_DEN = 100;

/** Coût minimal d'une case, utilisé comme heuristique admissible du A*. */
export const MIN_TERRAIN_COST = 70;

/** Bornes armoriées : coût en écus et en points de marche. */
export const BORNE_COST_ECUS = 200;
export const BORNE_COST_MOVEMENT = 400;
/** Nombre d'utilisations quotidiennes d'une borne pour un héros ordinaire. */
export const BORNE_USES_PER_DAY = 1;

/* ── Brouillard de guerre ───────────────────────────────────────────────── */

export const FOG_UNKNOWN = 0;
export const FOG_EXPLORED = 1;
export const FOG_VISIBLE = 2;

/** Hauteur d'œil du héros au-dessus du sol, en mètres. */
export const EYE_HEIGHT = 2;
/** Hauteur occultante d'une futaie dense, en mètres. */
export const CANOPY_FOREST = 14;
/** Hauteur occultante d'un chaos rocheux, en mètres. */
export const CANOPY_ROCK = 7;
/** Bonus de portée maximal apporté par une crête. */
export const RIDGE_VISION_BONUS_MAX = 6;
export const RIDGE_VISION_MALUS_MAX = 3;
/** Mètres de dénivelé relatif nécessaires pour un point de portée. */
export const RIDGE_METERS_PER_POINT = 18;

/* ── Économie ───────────────────────────────────────────────────────────── */

/** Revenu quotidien de base d'une capitale (document maître §7.2). */
export const CAPITAL_INCOME_ECUS = 1000;
/** Revenu quotidien de base d'une cité secondaire. */
export const TOWN_INCOME_ECUS = 500;
/** Revenu quotidien de base d'un village capturé. */
export const VILLAGE_INCOME_ECUS = 150;

/** Agitation maximale d'une cité. */
export const MAX_UNREST = 100;
/** Perte de revenu par point d'agitation, en BP. */
export const UNREST_INCOME_BP = 60;

/** Puissance d'armée exonérée d'entretien, par joueur. */
export const UPKEEP_FREE_POWER = 4000;
/** Puissance nécessitant un écu d'entretien quotidien. */
export const UPKEEP_POWER_PER_ECU = 120;

/** Valeur d'échange de référence de chaque ressource, en écus. */
export const RESOURCE_VALUE: Record<ResourceKey, number> = {
  ecus: 1,
  bois: 100,
  granit: 100,
  fer: 150,
  sel: 150,
  essence: 200,
  filDor: 200,
};

/** Rendement du marché sans bâtiment, en BP. */
export const MARKET_BASE_BP = 4000;
/** Rendement apporté par un marché construit, en BP. */
export const MARKET_BUILDING_BP = 2200;
/** Rendement maximal du marché, en BP (jamais de profit sur un aller-retour). */
/** Le Caravansérail : les marchands de passage paient mieux que ceux d'ici. */
export const CARAVANSERAIL_BP = 1000;
export const MARKET_MAX_BP = 9200;

/** Coût d'amélioration : différence de coût majorée de ce ratio, en BP. */
export const UPGRADE_COST_BP = 11000;
/** Le même, dans une cité qui a sa forge : un quart de moins. */
export const FORGE_COST_BP = 8250;

/* ── Gabelle ────────────────────────────────────────────────────────────── */

export const GABELLE: Record<
  'franchise' | 'mesure' | 'forte',
  { ecus: number; sel: number; unrest: number; reputation: number; label: string }
> = {
  franchise: { ecus: 0, sel: 2, unrest: -3, reputation: 2, label: 'Franchise' },
  mesure: { ecus: 350, sel: 4, unrest: 1, reputation: 0, label: 'Droit mesuré' },
  forte: { ecus: 900, sel: 8, unrest: 5, reputation: -2, label: 'Forte gabelle' },
};

/* ── Météo ──────────────────────────────────────────────────────────────── */

/** Tirage des fronts. Le second beau temps tient la place de la brume, retirée du jeu : les autres gardent leurs chances. */
export const WEATHER_DRAW: { item: WeatherKind; weight: number }[] = [
  { item: 'eclaircie', weight: 40 },
  { item: 'pluie', weight: 20 },
  { item: 'eclaircie', weight: 16 },
  { item: 'givre', weight: 12 },
  { item: 'vent', weight: 12 },
];

export const WEATHER_LABELS: Record<WeatherKind, string> = {
  eclaircie: 'Éclaircie',
  pluie: 'Pluie',
  givre: 'Givre',
  vent: 'Vent des crêtes',
};

/**
 * Modificateurs météorologiques de repli, en BP (10000 = neutre).
 * `moveBp` multiplie le coût de déplacement.
 */
export const WEATHER_FALLBACK: Record<
  WeatherKind,
  { moveBp: number; visionBp: number; rangedBp: number; flyBp: number; flankBp: number }
> = {
  eclaircie: { moveBp: 10000, visionBp: 10000, rangedBp: 10000, flyBp: 10000, flankBp: 10000 },
  pluie: { moveBp: 10700, visionBp: 9200, rangedBp: 9400, flyBp: 9600, flankBp: 10000 },
  givre: { moveBp: 10900, visionBp: 9600, rangedBp: 9800, flyBp: 9400, flankBp: 10000 },
  vent: { moveBp: 10100, visionBp: 10400, rangedBp: 8800, flyBp: 11500, flankBp: 10000 },
};

/** Terrain dont le coût est aggravé par un temps donné, et de combien (BP). */
export const WEATHER_TERRAIN_PENALTY: Partial<
  Record<WeatherKind, { terrain: Terrain; bp: number }>
> = {
  pluie: { terrain: 'humide', bp: 11500 },
  givre: { terrain: 'foret', bp: 11800 },
};

/* ── Victoire ───────────────────────────────────────────────────────────── */

/** Nombre de sceaux nécessaires pour ouvrir la Maison du Trésor. */
export const SEALS_REQUIRED = 3;
/** Centres majeurs à tenir pour la victoire « Maître des Marches ». */
export const MASTER_CENTERS_REQUIRED = 5;
/** Durée de tenue pour « Maître des Marches », en jours (deux rondes). */
export const MASTER_HOLD_TURNS = DAYS_PER_RONDE * 2;

/* ── Divers ─────────────────────────────────────────────────────────────── */

/** Longueur maximale du journal conservé dans l'état. */
export const JOURNAL_MAX = 240;

/** Compensation de départ accordée aux joueurs jouant plus tard (doc §14.4). */
export const TURN_ORDER_COMPENSATION_ECUS = 150;

/** Rayon de révélation initiale autour d'une capitale. */
export const START_REVEAL_RADIUS = 12;
