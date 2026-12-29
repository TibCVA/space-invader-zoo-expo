/**
 * Ouverture d'un combat : création des piles, déploiement (2 ou 3 rangées
 * selon la Tactique), obstacles tirés de la région, champ de bataille de siège.
 *
 * Tous les tirages passent par `state.rng` : deux exécutions identiques
 * produisent exactement le même champ de bataille.
 */

import type {
  ArmyStack,
  CombatObstacle,
  CombatState,
  CombatUnit,
  CreatureDef,
  GameEvent,
  GameState,
  HeroInstance,
  HeroUid,
  HexCoord,
  PlayerId,
  RegionId,
  SkillEffect,
  Terrain,
  TownUid,
  WeatherKind,
} from '../types.js';
import type { PlaceForte } from '../core/registry.js';
import { HEX_COLS, HEX_ROWS } from '../types.js';
import { regles } from '../core/regles.js';
import { nextInt, shuffle } from '../rng.js';
import { hexEquals, inBounds } from './hex.js';
import { creatureDef, heroDef } from './content.js';
import { campDeCombat, deploymentRows, heroCombatBonuses } from './hero.js';
import {
  FX,
  addEffect,
  applyForestMemory,
  poserLesReflets,
  baseRetaliations,
  updateOathFormations,
} from './units.js';
import { buildInitiativeOrder, recomputeMoraleAndFortune } from './order.js';
import {
  buildSiegeField,
  fortificationAt,
  fortificationUid,
  SIEGE_MOAT_COL,
  SIEGE_TOWERS,
  SIEGE_WALL_COL,
} from './siege.js';
import { largeurDePlacement } from './placement.js';
import { pushLog } from './log.js';

export interface CombatSideSetup {
  player: PlayerId;
  hero: HeroUid | null;
  army: (ArmyStack | null)[];
  /** moral et fortune de la fiche du héros : temps qu'il fait, bénédictions, humeur du pays */
  humeur?: { moral: number; fortune: number };
  /** effets que le combat ne sait pas lire seul : parures complètes, semaine en cours */
  effets?: readonly SkillEffect[];
}

export interface CombatDefenderSetup {
  player: PlayerId | null;
  hero: HeroUid | null;
  town: TownUid | null;
  army: (ArmyStack | null)[];
  humeur?: { moral: number; fortune: number };
  /** effets que le combat ne sait pas lire seul : parures complètes, semaine en cours */
  effets?: readonly SkillEffect[];
  /** Le combat ne connaît pas les cités : c'est le noyau qui dit la place forte. */
  place?: PlaceForte;
}

export interface StartCombatParams {
  attacker: CombatSideSetup;
  defender: CombatDefenderSetup;
  terrain: Terrain;
  region: RegionId;
  /** le temps qu'il fait là où l'on se bat ; absent : celui du pays */
  ciel?: WeatherKind;
  siege: boolean;
}

/* ─────────────────────────── Rangées de déploiement ─────────────────────── */

/**
 * Lignes occupées selon le nombre de piles : dispositif symétrique, centré,
 * identique pour les deux camps.
 */
const ROW_LAYOUT: readonly (readonly number[])[] = [
  [],
  [5],
  [3, 7],
  [2, 5, 8],
  [1, 4, 6, 9],
  [1, 3, 5, 7, 9],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 7, 8, 10],
];

/** Colonne de base d'un camp : une rangée gagnée avec la Tactique, deux avec sa maîtrise. */
export function deployColumn(side: 0 | 1, rows: number, large: boolean, siege: boolean): number {
  if (siege) {
    if (side === 1) return large ? SIEGE_WALL_COL + 2 : SIEGE_WALL_COL + 3;
    return large ? 1 : 0;
  }
  const advance = rows - 2;
  if (side === 0) return (large ? 1 : 0) + advance;
  return HEX_COLS - 1 - (large ? 1 : 0) - advance;
}

/** Là où chacun se range de lui-même quand on peut placer ses troupes : les tireurs au fond, les autres devant eux. */
function colonneDeDepart(side: 0 | 1, largeur: number, def: CreatureDef): number {
  const avance = def.shooter ? 0 : Math.min(largeur - 1, 2);
  return side === 0 ? avance : HEX_COLS - 1 - avance;
}

/* ──────────────────────────────── Obstacles ─────────────────────────────── */

/*
 * Ce qui encombre le champ, selon la région où l'on se bat.
 *
 * Chaque région tire d'au moins trois natures. Elles n'en avaient parfois que
 * deux, et la Grande Chaussée une seule : un champ de ronces et rien d'autre.
 * La répétition d'une nature est voulue là où elle dit quelque chose — deux
 * `souche` aux Futaies de Viscomtat, parce qu'on s'y bat dans les coupes — mais
 * une région ne doit jamais offrir un seul décor, sans quoi deux batailles au
 * même endroit se ressemblent trait pour trait.
 */
const REGION_OBSTACLES: Record<RegionId, CombatObstacle['kind'][]> = {
  hauts_arconsat: ['souche', 'rocher', 'ronce'],
  vallee_durolle: ['souche', 'ronce', 'mur'],
  lac_sagnes: ['rocher', 'ronce', 'souche'],
  maison_tresor: ['rocher', 'mur', 'ronce'],
  chatellenie_cervieres: ['mur', 'rocher', 'ronce'],
  futaies_viscomtat: ['souche', 'souche', 'ronce', 'rocher'],
  coeur_bois_noirs: ['souche', 'ronce', 'rocher'],
  pays_noiretable: ['ronce', 'rocher', 'souche'],
  hermitage_peyrotine: ['rocher', 'souche', 'mur'],
  vollore_pamole: ['rocher', 'rocher', 'ronce', 'souche'],
  marche_renaudie: ['ronce', 'souche', 'rocher'],
  /* La chaussée des marchands : ce qu'on y trouve est ce qu'on y a laissé
     tomber — un muret de bord de route, une souche, des ronces. */
  grande_chaussee: ['ronce', 'mur', 'souche'],
  gour_des_fades: ['rocher', 'mur', 'souche'],
  cavernes_vaure: ['souche', 'souche', 'rocher', 'ronce'],
  filon_luisant: ['rocher', 'rocher', 'mur'],
  mer_sans_soleil: ['rocher', 'souche', 'mur'],
  cheminees: ['rocher', 'braise', 'rocher'],
};

/*
 * Combien d'obstacles par champ, selon le terrain.
 *
 * Mesuré à l'audit : 3,1 en moyenne sur la prairie et la lande, les deux
 * terrains les plus fréquents de la carte. Un champ à trois obstacles sur cent
 * soixante-cinq hexagones n'est pas un terrain, c'est une table rase — on y
 * marche en ligne droite, la couverture ne veut rien dire et le tireur ne
 * choisit jamais son angle. HMM3 encombre bien davantage ses champs, et c'est
 * de là que vient la moitié de sa tactique.
 *
 * Les terrains ouverts montent donc, sans jamais rejoindre le chaos rocheux :
 * une prairie reste plus dégagée qu'une pierraille, mais elle cesse d'être
 * vide. Le semis garde sa règle d'or — jamais plus de deux obstacles sur une
 * même ligne — de sorte qu'aucune ligne ne peut se fermer.
 */
const TERRAIN_OBSTACLE_COUNT: Record<Terrain, [number, number]> = {
  /* La chaussée est dégagée par usage : c'est le seul terrain qui reste maigre. */
  route: [2, 4],
  chemin: [3, 5],
  prairie: [4, 7],
  foret: [7, 11],
  pente: [5, 8],
  humide: [4, 7],
  rocher: [7, 11],
  /* Lande rase : touffes de callune, murets de pierre sèche, blocs erratiques. */
  lande: [4, 6],
  eau: [3, 5],
  /* On ne se bat jamais SUR une falaise — infranchissable — mais à son pied :
     un champ éboulé, aussi encombré qu'un chaos rocheux. */
  falaise: [7, 11],
};

/**
 * Sème les obstacles au centre du champ (colonnes 3 à 11) sans jamais fermer
 * complètement une ligne ni bloquer une zone de déploiement.
 */
export function scatterObstacles(state: GameState, combat: CombatState): void {
  const kinds = REGION_OBSTACLES[combat.region] ?? ['rocher'];
  const [lo, hi] = TERRAIN_OBSTACLE_COUNT[combat.terrain] ?? [2, 4];
  const count = nextInt(state.rng, lo, hi);

  const candidates: HexCoord[] = [];
  for (let col = 3; col <= HEX_COLS - 4; col++) {
    for (let row = 0; row < HEX_ROWS; row++) candidates.push({ col, row });
  }
  shuffle(state.rng, candidates);

  const perRow = new Map<number, number>();
  const placed: CombatObstacle[] = [];
  for (const at of candidates) {
    if (placed.length >= count) break;
    const used = perRow.get(at.row) ?? 0;
    if (used >= 2) continue; // jamais plus de deux obstacles sur une même ligne
    if (placed.some((o) => hexEquals(o.at, at))) continue;
    const kind = kinds[nextInt(state.rng, 0, kinds.length - 1)];
    placed.push({
      at,
      kind,
      state: 0,
      blocksMove: true,
      blocksSight: kind !== 'ronce',
    });
    perRow.set(at.row, used + 1);
  }
  combat.obstacles = placed;
}

/* ───────────────────────────── Création des piles ───────────────────────── */

function makeUnit(
  side: 0 | 1,
  slot: number,
  stack: ArmyStack,
  def: CreatureDef,
  at: HexCoord,
  attackBonus: number,
  defenseBonus: number,
  numero: number | undefined,
): CombatUnit {
  const unit: CombatUnit = {
    uid: `${side === 0 ? 'A' : 'D'}${slot}`,
    ...(numero !== undefined ? { regles: numero } : {}),
    side,
    slot,
    creature: stack.creature,
    count: stack.count,
    startCount: stack.count,
    topHp: def.hp,
    at,
    facing: side === 0 ? 0 : 3,
    attack: def.attack + attackBonus,
    defense: def.defense + defenseBonus,
    speed: def.speed,
    initiative: def.initiative,
    shots: def.shooter ? (def.shots ?? 10) : 0,
    morale: 0,
    fortune: 0,
    hasMoved: false,
    hasWaited: false,
    retaliationsLeft: 1,
    defending: false,
    effects: [],
    alive: true,
    lastMoveDistance: 0,
  };
  unit.retaliationsLeft = baseRetaliations(unit);
  return unit;
}

function deploySide(
  state: GameState,
  combat: CombatState,
  side: 0 | 1,
  army: (ArmyStack | null)[],
  heroUid: HeroUid | null,
  siege: boolean,
): void {
  const hero = heroUid ? (state.heroes[heroUid] ?? null) : null;
  const bonuses = heroCombatBonuses(hero);
  const rows = deploymentRows(bonuses, hero);
  const largeur = combat.placement?.[side] ?? 0;

  const stacks: { slot: number; stack: ArmyStack; def: CreatureDef }[] = [];
  for (let slot = 0; slot < army.length && slot < 7; slot++) {
    const s = army[slot];
    if (!s || s.count <= 0) continue;
    stacks.push({ slot, stack: s, def: creatureDef(s.creature, combat) });
  }
  if (stacks.length === 0) return;

  const layout = ROW_LAYOUT[Math.min(stacks.length, 7)];
  const taken: HexCoord[] = [];
  for (let i = 0; i < stacks.length; i++) {
    const entry = stacks[i];
    const large = entry.def.size === 2;
    const baseCol = largeur > 0 && !(siege && side === 1) ? colonneDeDepart(side, largeur, entry.def) : deployColumn(side, rows, large, siege);
    const row = layout[i] ?? i;
    let at: HexCoord = { col: baseCol, row };
    const croupe = (h: HexCoord): HexCoord => ({ col: side === 0 ? h.col - 1 : h.col + 1, row: h.row });
    const prise = (h: HexCoord): boolean => taken.some((t) => hexEquals(t, h)) || combat.obstacles.some((o) => o.blocksMove && hexEquals(o.at, h));
    // Recherche d'une case libre en cas de collision (grandes créatures). Les règles 1 ne regardaient pas la croupe.
    for (let attempt = 0; attempt < HEX_ROWS * 3; attempt++) {
      const conflict = prise(at) || !inBounds(at) || (large && (!inBounds(croupe(at)) || (largeur > 0 && prise(croupe(at)))));
      if (!conflict) break;
      const nextRow = (at.row + 1) % HEX_ROWS;
      at = { col: at.col, row: nextRow };
    }
    taken.push(at);
    if (large) taken.push(croupe(at));
    combat.units.push(
      makeUnit(side, entry.slot, entry.stack, entry.def, at, bonuses.attack, bonuses.defense, combat.regles),
    );
  }
}

/* ─────────────────────────────── Ouverture ──────────────────────────────── */

/**
 * Ouvre un combat et l'installe dans l'état (`state.combat`, `phase = combat`).
 * Retourne l'état de combat créé.
 */
export function startCombat(state: GameState, params: StartCombatParams): CombatState {
  const id = `combat_${state.turn}_${params.attacker.player}_${(state.rng.hi ^ state.rng.lo) >>> 0}`;

  const combat: CombatState = {
    id,
    ...(state.regles !== undefined ? { regles: state.regles } : {}),
    attacker: { player: params.attacker.player, hero: params.attacker.hero },
    defender: {
      player: params.defender.player,
      hero: params.defender.hero,
      town: params.defender.town,
    },
    units: [],
    obstacles: [],
    terrain: params.terrain,
    region: params.region,
    weather: params.ciel ?? state.weather.current,
    siege: params.siege,
    round: 0,
    order: [],
    activeIndex: 0,
    spellCastThisRound: {
      P1: false,
      P2: false,
      P3: false,
      P4: false,
      P5: false,
    },
    log: [],
    finished: false,
    winner: null,
  };

  if (params.siege) {
    buildSiegeField(combat, params.defender.place);
  } else {
    scatterObstacles(state, combat);
  }

  const capitaine = (uid: HeroUid | null): HeroInstance | null => (uid ? (state.heroes[uid] ?? null) : null);
  const largeurs: [number, number] = [largeurDePlacement(state, capitaine(params.attacker.hero)), largeurDePlacement(state, capitaine(params.defender.hero))];
  if (largeurs[0] > 0) combat.placement = largeurs;

  deploySide(state, combat, 0, params.attacker.army, params.attacker.hero, params.siege);
  deploySide(state, combat, 1, params.defender.army, params.defender.hero, params.siege);

  combat.camps = [
    campDeCombat(capitaine(params.attacker.hero), params.attacker.humeur, params.attacker.effets),
    campDeCombat(capitaine(params.defender.hero), params.defender.humeur, params.defender.effets),
  ];
  if (params.siege && regles(combat).catapulte) {
    const chef = capitaine(params.attacker.hero);
    combat.catapulte = { vise: chef !== null && (chef.skills.some((s) => s.skill === 'balistique') || heroDef(chef.def)?.specialty.kind === 'siege') };
    /* Un ordinateur qui sait viser fait taire les tours d'abord : sur 480 sièges à forces égales, il en gagne 36 % au lieu de 27. */
    const tour = SIEGE_TOWERS.find((at) => (fortificationAt(combat, at)?.state ?? 2) !== 2);
    if (combat.catapulte.vise && tour && params.attacker.player && state.players[params.attacker.player]?.kind === 'ia') combat.catapulte.cible = fortificationUid(tour);
  }
  updateOathFormations(combat);
  applyForestMemory(combat);
  poserLesReflets(combat);
  recomputeMoraleAndFortune(state, combat);
  buildInitiativeOrder(combat);

  state.combat = combat;
  state.phase = 'combat';

  const opening: GameEvent[] = [];
  pushLog(
    combat,
    opening,
    'info',
    params.siege
      ? `Siège engagé sur ${terrainLabel(params.terrain)}, météo : ${weatherLabel(combat.weather)}.`
      : `Bataille engagée sur ${terrainLabel(params.terrain)}, météo : ${weatherLabel(combat.weather)}.`,
    { terrain: params.terrain, region: params.region },
  );

  // Premier round.
  combat.round = 0;
  combat.activeIndex = 0;
  openFirstRound(state, combat);
  return combat;
}

/** Ouvre le round 1 sans passer par les effets périodiques de fin de round. */
function openFirstRound(state: GameState, combat: CombatState): void {
  combat.round = 1;
  combat.activeIndex = 0;
  for (const unit of combat.units) {
    unit.hasMoved = false;
    unit.hasWaited = false;
    unit.defending = false;
    unit.retaliationsLeft = baseRetaliations(unit);
  }
  // Le fossé de siège freine dès le premier round les piles au contact.
  if (combat.siege) {
    for (const unit of combat.units) {
      if (unit.side === 0 && unit.at.col >= SIEGE_MOAT_COL) {
        addEffect(unit, {
          id: FX.slow,
          kind: 'debuff',
          stat: 'speed',
          value: 0,
          turnsLeft: 1,
          source: 'Fossé',
        });
      }
    }
  }
  buildInitiativeOrder(combat);
}

export function terrainLabel(t: Terrain): string {
  switch (t) {
    case 'route':
      return 'la grande chaussée';
    case 'chemin':
      return 'un chemin creux';
    case 'prairie':
      return 'une prairie';
    case 'foret':
      return 'une futaie';
    case 'pente':
      return 'une forte pente';
    case 'humide':
      return 'une sagne humide';
    case 'rocher':
      return 'un chaos rocheux';
    case 'eau':
      return 'un gué';
    default:
      return 'un terrain inconnu';
  }
}

export function weatherLabel(w: CombatState['weather']): string {
  switch (w) {
    case 'pluie':
      return 'pluie';
    case 'givre':
      return 'givre';
    case 'vent':
      return 'vent des crêtes';
    /* et la « brume » d'une partie commencée avant son retrait, lue partout comme une éclaircie */
    default:
      return 'éclaircie';
  }
}
