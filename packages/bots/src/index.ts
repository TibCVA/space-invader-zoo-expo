/**
 * `@auvergne/bots` — intelligence artificielle d'aventure.
 *
 * Contrat imposé par `docs/02-API.md` :
 *
 * ```ts
 * export interface BotProfile { id: 'prudent'|'equilibre'|'agressif'|'expert'; name: string }
 * export function planTurn(state, world, player): Command[];
 * export function nextBotCommand(state, world, player): Command | null;
 * ```
 *
 * Trois garanties tiennent tout le paquet :
 *
 *  1. **Aucun `Math.random`.** Les rares départages passent par `botRng`, qui
 *     dérive une graine d'une *copie* de `state.rng` et ne fait jamais avancer
 *     le générateur de la partie.
 *  2. **Aucune commande invalide.** Le tour entier est joué d'abord sur un
 *     clone : une commande n'est retournée que si `applyCommand` l'a acceptée
 *     sur ce clone, dans l'ordre exact où elle sera rejouée.
 *  3. **Aucune triche.** Tout ce que l'IA sait du camp d'en face passe par
 *     `perceive()` (`common.ts`), qui n'expose que ce que le brouillard du
 *     joueur montre.
 *
 * Comme le plan est construit en simulant le tour, `runBotTurn` retourne aussi
 * l'état final et les événements : le harnais de simulation s'en sert pour
 * éviter de rejouer deux fois chaque commande.
 */
import {
  cloneState,
  dayOf,
  gameConfig,
  type Command,
  type GameEvent,
  type GameState,
  type HeroInstance,
  type MapCoord,
  type PlayerId,
  type TownState,
  type WorldMap,
} from '@auvergne/engine';

import { armyPowerOf, guardPowerOf } from './army.js';
import { botRng, cells, perceive, sameCell, type Perception } from './common.js';
import {
  chooseBuilding,
  planCharter,
  planRecruits,
  planTrade,
  planUpgrade,
  type BlockedBuild,
} from './economy.js';
import { evaluatePosition } from './evaluate.js';
import { fallbackHome, rankTargets, type Target } from './explore.js';
import type { Ailleurs } from './passages.js';
import { hasTroops, meneLaCampagne, planEquip, planGarrisonTransfers, planHire, planLevelUp, planRegroup } from './hero.js';
import { botProfile, type BotProfile } from './profiles.js';
import { veutLivrer, type Veille } from './remparts.js';
import { cEstLaRuee, profilDuJour } from './soiree.js';
import { objectiveForRole, planStrategy, shouldRetreat, type HeroRole, type StrategyPlan } from './strategy.js';

/* ── Réexports publics ───────────────────────────────────────────────────── */

export { BOT_PROFILES, BOT_PROFILE_IDS, botProfile } from './profiles.js';
export { finirLeTour, jouerTour, type TourJoue } from './tour.js';
export { APPELS_PAR_JOUR, veutLivrer, type Defense, type Veille } from './remparts.js';
export type {
  BotProfile,
  BotProfileId,
  BuildLine,
  EconomyWeights,
  EvalWeights,
  ExploreWeights,
  MilitaryWeights,
  ObjectiveKind,
  StrategyWeights,
} from './profiles.js';
export { evaluatePosition, perceivedLead, threatOnTown } from './evaluate.js';
export type { Evaluation } from './evaluate.js';
export {
  armyPowerOf,
  attackMultBp,
  considerEngagement,
  estimateBattle,
  guardPowerOf,
  profileArmy,
  strongestHero,
  topTier,
} from './army.js';
export type { ArmyProfile, BattleEstimate, Engagement } from './army.js';
export { perceive, travelEstimate } from './common.js';
export type { KnownPlace, KnownTown, Perception } from './common.js';
export { rankTargets } from './explore.js';
export type { Target, TargetKind } from './explore.js';
export { planStrategy, assignRoles, objectiveForRole } from './strategy.js';
export type { HeroRole, StrategyPlan } from './strategy.js';
export { chooseBuilding, planRecruits, linesFor } from './economy.js';
export { planLevelUp, planEquip, skillOfferValue } from './hero.js';

/* ── Budgets déterministes ───────────────────────────────────────────────── */

/**
 * Les budgets sont exprimés en **nombre d'opérations**, jamais en
 * millisecondes : une limite chronométrée rendrait le plan dépendant de la
 * machine et casserait la rejouabilité.
 *
 * Ils sont serrés pour une raison mesurée : `applyCommand` coûtait
 * environ 27 ms en partie à cinq, dont la quasi-totalité en `hashState`, qui
 * repasse sur l'état entier à chaque commande. Comme la validation du plan
 * passe *par* `applyCommand`, chaque commande refusée coûte aussi cher qu'une
 * commande retenue. Tolérer quatre-vingt-dix refus, c'était s'autoriser deux
 * secondes et demie de calcul pur perdu, pour un budget de tour de 400 ms.
 * Une commande coûte aujourd'hui 2 à 4 ms ; les plafonds restent, car les
 * desserrer changerait les coups joués.
 */
const BUDGET = {
  /** classements de cibles autorisés pour un tour entier (un champ de marche chacun) */
  paths: 44,
  /** commandes émises au maximum dans un tour (hors fin de tour) */
  commands: 120,
  /** commandes refusées tolérées, par phase, avant d'abandonner une piste */
  refusals: 10,
  /** arrêts d'un même héros dans la journée */
  arrets: 12,
  /** combats enchaînés résolus automatiquement dans un même tour */
  battles: 12,
} as const;

/* ── Contexte de planification ───────────────────────────────────────────── */

interface Planner {
  world: WorldMap;
  player: PlayerId;
  profile: BotProfile;
  state: GameState;
  commands: Command[];
  /** hash de l'état avant chaque commande, pour `nextBotCommand` */
  steps: { hash: string; command: Command }[];
  events: GameEvent[];
  view: Perception;
  plan: StrategyPlan;
  paths: number;
  refusals: number;
  /** refus depuis le début de la phase : les châteaux ne mangent pas la patience des héros */
  refusDePhase: number;
  battles: number;
  claimed: Set<string>;
  /** l'autre côté des pierres levées, mesuré une fois par tour */
  ailleurs: Ailleurs;
  /** buts manqués une fois en chemin, auxquels on a déjà redonné une chance */
  repris: Set<string>;
  /** motifs des refus, pour le diagnostic (voir `BotTurn.refused`) */
  refused: { command: Command; error: string }[];
  veille: Veille | undefined;
  /** le joueur qu'on attend aux remparts : jusqu'à la fin de sa bataille, cette maison ne fait plus rien */
  attend: PlayerId | null;
}

function cellKey(at: MapCoord): string {
  return `${at.col},${at.row}`;
}

function refreshView(planner: Planner): void {
  planner.view = perceive(planner.state, planner.world, planner.player);
}

/**
 * La partie est-elle terminée sur le clone ?
 *
 * Passer par une fonction n'est pas une coquetterie : `planner.state` est
 * réaffecté par `emit()`, et une lecture directe de `planner.state.phase`
 * laisserait TypeScript conserver un affinage de type devenu faux.
 */
function isOver(planner: Planner): boolean {
  return planner.state.phase === 'termine';
}

/**
 * Applique une commande au clone. Elle n'est retenue que si le moteur
 * l'accepte : c'est la garantie « aucune commande invalide » du brief.
 */
function emit(planner: Planner, command: Command): boolean {
  /* Finir son tour n'est jamais hors budget : sans cela, dix refus au château gelaient toute la maison. */
  const fin = command.type === 'EndTurn';
  if (!fin && (planner.commands.length >= BUDGET.commands || planner.refusDePhase >= BUDGET.refusals)) return false;
  const before = planner.state.hash;
  const result = isOver(planner) ? null : applySafely(planner, command);
  if (!result || !result.ok) {
    planner.refusals++;
    planner.refusDePhase++;
    if (planner.refused.length < 24) {
      const error =
        result && 'error' in result && typeof result.error === 'string'
          ? result.error
          : result
            ? 'refus sans motif'
            : 'exception du moteur';
      planner.refused.push({ command, error });
    }
    return false;
  }
  planner.state = result.state;
  planner.commands.push(command);
  planner.steps.push({ hash: before, command });
  for (const event of result.events) planner.events.push(event);
  refreshView(planner);
  return true;
}

function applySafely(
  planner: Planner,
  command: Command,
): { state: GameState; events: GameEvent[]; ok: boolean; error?: string } | null {
  try {
    return applyCommandRef(planner.state, command, planner.world);
  } catch {
    // Une exception du moteur ne doit jamais faire tomber le tour de l'IA :
    // la commande est simplement écartée et signalée dans le rapport.
    return null;
  }
}

// Import indirect : garde la trace unique du point d'entrée de mutation.
import { applyCommand as applyCommandRef } from '@auvergne/engine';

/* ── Combats ─────────────────────────────────────────────────────────────── */

/** Résout automatiquement tout combat en cours, dans la limite du budget, sauf si quelqu'un vient le livrer lui-même. */
function resolveBattles(planner: Planner): void {
  let guard = 0;
  while (planner.state.phase === 'combat' && guard < BUDGET.battles) {
    if (planner.veille && veutLivrer(planner.state, planner.veille)) {
      planner.attend = planner.state.combat?.defender.player ?? null;
      return;
    }
    guard++;
    planner.battles++;
    if (!emit(planner, { type: 'AutoResolveCombat' })) break;
  }
}

/* ── Phase 1 : intendance des héros ──────────────────────────────────────── */

function phaseHeroes(planner: Planner): void {
  for (const hero of planner.view.allHeroes) {
    const levelUp = planLevelUp(planner.state, planner.profile, hero);
    if (levelUp) emit(planner, levelUp);
  }
  for (const hero of planner.view.allHeroes) {
    // Un héros peut porter plusieurs pièces le même jour.
    for (let i = 0; i < 4; i++) {
      const fresh = planner.state.heroes[hero.uid];
      if (!fresh) break;
      const equip = planEquip(fresh);
      if (!equip || !emit(planner, equip)) break;
    }
  }
}

/* ── Phase 2 : cités ─────────────────────────────────────────────────────── */

function phaseTowns(planner: Planner): void {
  const towns = planner.view.towns.slice();
  /* Les premiers jours de la semaine, les casernes sont pleines : on lève d'abord, on bâtit avec le reste. */
  const jour = dayOf(planner.state.turn);
  if (planner.state.turn > 7 && (jour <= 3 || cEstLaRuee(planner.state))) for (const town of towns) escale(planner, town.uid, true);
  for (const town of towns) {
    const current = planner.state.towns[town.uid];
    if (!current || current.owner !== planner.player) continue;

    const charter = planCharter(planner.view, planner.profile, current);
    if (charter) emit(planner, charter);

    // Construction du jour, avec un passage par le marché si elle est bloquée
    // par une seule ressource.
    let blocked: BlockedBuild | null = null;
    const choice = chooseBuilding(planner.state, planner.view, planner.profile, current);
    if (choice.building) {
      emit(planner, { type: 'BuildInTown', town: current.uid, building: choice.building });
    } else {
      blocked = choice.blocked;
    }
    if (blocked) {
      const achats = planTrade(planner.state, planner.view, planner.profile, current, blocked);
      if (achats.length > 0 && achats.every((c) => emit(planner, c))) {
        emit(planner, { type: 'BuildInTown', town: current.uid, building: blocked.building });
      }
    }
  }

  const hire = planHire(planner.state, planner.view, planner.profile);
  if (hire) emit(planner, hire);

  for (const town of planner.view.towns.slice()) {
    const current = planner.state.towns[town.uid];
    if (!current) continue;
    const upgrade = planUpgrade(planner.state, planner.view, planner.profile, current);
    if (upgrade) emit(planner, upgrade);
  }

  for (const town of planner.view.towns.slice()) escale(planner, town.uid);

  for (const move of planRegroup(planner.view, planner.profile, planner.view.heroes)) {
    emit(planner, move);
  }
}

/** Lever les recrues d'une cité et les répartir entre ses murs et le héros présent. */
function escale(planner: Planner, uid: string, toutPourLaTroupe = false): void {
  const cite = planner.state.towns[uid];
  if (!cite || cite.owner !== planner.player) return;
  const destination = recruitDestination(planner, cite);
  for (const recruit of planRecruits(planner.state, planner.view, planner.profile, cite, destination, toutPourLaTroupe)) {
    const command: Command = { type: 'RecruitCreatures', town: uid, creature: recruit.creature, count: recruit.count };
    if (recruit.toHero) command.toHero = recruit.toHero;
    emit(planner, command);
  }
  const apres = planner.state.towns[uid];
  if (!apres) return;
  for (const move of planGarrisonTransfers(planner.state, planner.view, planner.profile, apres)) emit(planner, move);
}

/**
 * Où verser les recrues : chez le héros qui visite la cité s'il est bien celui
 * qui va se battre, sinon en garnison — d'où elles remonteront plus tard.
 *
 * On ne se fie **pas** à `town.visitingHero` seul : le moteur ne le remet pas
 * à `null` quand le héros quitte la place (cf. rapport, bogue moteur nº 1), si
 * bien que le champ désigne encore un héros parti depuis vingt jours. Le
 * moteur refuserait alors le recrutement (« Ce héros n'est pas dans la
 * cité »), et la bannière thésauriserait sans jamais lever de troupes. On
 * vérifie donc la présence réelle.
 */
function recruitDestination(planner: Planner, town: TownState): string | null {
  const hero = presentHero(planner, town);
  if (!hero) return null;
  /* Les recrues vont à la tête ; un second héros ne les prend que si la tête est trop loin pour passer. */
  if (planner.plan.roles[hero.uid] === 'tete') return hero.uid;
  return meneLaCampagne(planner.view, hero, town) ? hero.uid : null;
}

/** Héros de la bannière réellement présent dans la cité, ou `null`. */
function presentHero(planner: Planner, town: TownState): HeroInstance | null {
  const uid = town.visitingHero;
  if (!uid) return null;
  const hero = planner.state.heroes[uid];
  if (!hero || hero.owner !== planner.player) return null;
  if (hero.downUntilTurn > planner.state.turn) return null;
  if (hero.inTown !== town.uid && !sameCell(hero.at, town.at)) return null;
  return hero;
}

/* ── Phase 3 : déplacements ──────────────────────────────────────────────── */

function phaseMovement(planner: Planner): void {
  const maxWeeks = gameConfig(planner.state).maxWeeks;
  for (const uid of movementOrder(planner)) {
    for (let k = 0; k < BUDGET.arrets; k++) {
      const hero = planner.state.heroes[uid];
      if (!hero || hero.owner !== planner.player || hero.downUntilTurn > planner.state.turn) break;
      if (hero.movement < 70 || planner.paths >= BUDGET.paths) break;
      if (!moveOneHero(planner, hero, maxWeeks)) break;
      resolveBattles(planner);
      if (isOver(planner) || planner.attend) return;
      const apres = planner.state.heroes[uid];
      const cite = apres?.inTown ? planner.state.towns[apres.inTown] : null;
      if (cite && cite.owner === planner.player) escale(planner, cite.uid);
    }
  }
}

/** Ordre de jeu des héros : la tête d'abord, puis les autres par identifiant. */
function movementOrder(planner: Planner): string[] {
  const roles = planner.plan.roles;
  const rank = (uid: string): number => {
    switch (roles[uid]) {
      case 'tete':
        return 0;
      case 'garde':
        return 1;
      case 'ramasseur':
        return 2;
      default:
        return 3;
    }
  };
  return planner.view.allHeroes
    .map((hero) => hero.uid)
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a < b ? -1 : 1;
    });
}

/** Un arrêt de plus pour ce héros. Rend faux quand il n'a plus rien à faire aujourd'hui. */
function moveOneHero(planner: Planner, hero: HeroInstance, maxWeeks: number): boolean {
  const role = planner.plan.roles[hero.uid] ?? 'ramasseur';
  const { view, profile } = planner;
  planner.paths++;

  /* Un héros sans troupe, ou qu'une force supérieure serre de près, rentre se refaire. */
  if (!hasTroops(hero) || role === 'garde' || shouldRetreat(view, profile, hero, role === 'pillard')) {
    if (hero.inTown) return false;
    const home = fallbackHome(planner.state, planner.world, view, hero, planner.ailleurs);
    return home !== null && !sameCell(home, hero.at) && emit(planner, { type: 'MoveHero', hero: hero.uid, to: home });
  }

  const viser = (r: HeroRole): Target[] =>
    rankTargets(planner.state, planner.world, view, profile, hero, { objective: objectiveForRole(planner.plan, r), role: r, maxWeeks, claimed: planner.claimed, proie: planner.plan.proie, ailleurs: planner.ailleurs });
  let cibles = viser(role);
  /* Un pillard qui a tout pris et tout vu redevient un éclaireur comme un autre. */
  if (role === 'pillard' && cibles.length === 0) cibles = viser('eclaireur');
  let essais = 0;
  for (const cible of cibles) {
    if (essais++ >= 3) break;
    planner.claimed.add(cellKey(cible.at));
    if (!emit(planner, { type: 'MoveHero', hero: hero.uid, to: cible.via ?? cible.at })) {
      if (hero.movement < 300) return false;
      continue;
    }
    /* Une étape hors programme (rencontre, halte) n'efface pas le but : on pourra y revenir. */
    const apres = planner.state.heroes[hero.uid];
    if (apres && !sameCell(apres.at, cible.at) && planner.state.phase !== 'combat' && apres.movement >= 70 && !planner.repris.has(cellKey(cible.at))) {
      planner.repris.add(cellKey(cible.at));
      planner.claimed.delete(cellKey(cible.at));
    }
    return true;
  }
  return false;
}

/* ── Point d'entrée ──────────────────────────────────────────────────────── */

export interface BotTurn {
  /** commandes validées, à rejouer dans cet ordre */
  commands: Command[];
  /** état obtenu après les avoir toutes appliquées */
  state: GameState;
  /** événements produits pendant la simulation */
  events: GameEvent[];
  /** plan stratégique retenu */
  plan: StrategyPlan;
  /** hash de l'état avant chaque commande */
  steps: { hash: string; command: Command }[];
  /** combats résolus automatiquement */
  battles: number;
  /**
   * Commandes que le moteur a refusées sur le clone.
   *
   * Aucune n'est retournée à l'appelant — la garantie « aucune commande
   * invalide » tient. Mais le compte est exposé parce qu'il diagnostique une
   * panne réelle : à `BUDGET.refusals` refus, `emit` cesse d'accepter quoi que
   * ce soit et le reste du tour est perdu. Une bannière qui plafonne tour
   * après tour est une bannière paralysée, et rien d'autre ne le dit.
   */
  refusals: number;
  /** motifs des refus, dans l'ordre, pour le diagnostic */
  refused: { command: Command; error: string }[];
  /** le tour s'est arrêté sur une bataille que ce joueur veut livrer lui-même */
  attend: PlayerId | null;
}

export interface OptionsDeTour {
  /** qui est là pour se défendre ; absent, toutes les batailles vont aux capitaines */
  veille?: Veille;
  /** ce tour s'était arrêté sur une bataille : les cités ont déjà eu leur journée, on se remet en route */
  reprise?: boolean;
}

/**
 * Joue le tour complet d'une bannière sur un **clone** de l'état, et retourne
 * à la fois la suite de commandes validées et l'état final.
 *
 * L'appelant ordinaire (`planTurn`) n'utilise que les commandes ; le harnais
 * de simulation réutilise l'état pour ne pas payer deux fois chaque
 * `applyCommand`.
 */
export function runBotTurn(state: GameState, world: WorldMap, player: PlayerId, { veille, reprise = false }: OptionsDeTour = {}): BotTurn {
  const profile = profilDuJour(state, botProfile(state.players[player]?.aiProfile));
  const sim = cloneState(state);
  const view = perceive(sim, world, player);

  const planner: Planner = {
    world,
    player,
    profile,
    state: sim,
    commands: [],
    steps: [],
    events: [],
    view,
    plan: planStrategy(sim, world, view, profile),
    paths: 0,
    refusals: 0,
    refusDePhase: 0,
    battles: 0,
    claimed: new Set<string>(),
    ailleurs: new Map(),
    repris: new Set<string>(),
    refused: [],
    veille,
    attend: null,
  };

  const alive = sim.players[player]?.alive === true;
  if (!alive || isOver(planner)) {
    return {
      commands: planner.commands,
      state: planner.state,
      events: planner.events,
      plan: planner.plan,
      steps: planner.steps,
      battles: 0,
      refusals: planner.refusals,
      refused: planner.refused,
      attend: null,
    };
  }

  // Un combat laissé en suspens passe avant tout le reste.
  resolveBattles(planner);

  if (sim.activePlayer === player && !isOver(planner) && !planner.attend) {
    phaseHeroes(planner);
    if (!reprise) phaseTowns(planner);
    // Les rôles sont recalculés une fois les recrues versées : le héros de
    // tête n'est pas forcément celui du matin.
    planner.plan = planStrategy(planner.state, world, planner.view, profile);
    planner.refusDePhase = 0;
    phaseMovement(planner);
    if (!planner.attend) {
      planner.refusDePhase = 0;
      // Dernier passage d'intendance : les combats ont pu donner des niveaux.
      phaseHeroes(planner);
      if (!isOver(planner)) emit(planner, { type: 'EndTurn' });
    }
  }

  return {
    commands: planner.commands,
    state: planner.state,
    events: planner.events,
    plan: planner.plan,
    steps: planner.steps,
    battles: planner.battles,
    refusals: planner.refusals,
    refused: planner.refused,
    attend: planner.attend,
  };
}

/**
 * Séquence de commandes du tour, à appliquer une par une.
 * Signature imposée par `docs/02-API.md`.
 */
export function planTurn(state: GameState, world: WorldMap, player: PlayerId): Command[] {
  return cachedTurn(state, world, player).commands;
}

/**
 * Un seul coup, pour un déroulé animé côté client.
 *
 * Le plan complet est mémorisé avec le hash de l'état qui précède chaque
 * commande : appelée en boucle après chaque application, la fonction retrouve
 * sa place dans le plan au lieu de tout recalculer.
 */
export function nextBotCommand(
  state: GameState,
  world: WorldMap,
  player: PlayerId,
): Command | null {
  for (const entry of memo) {
    if (entry.player !== player || entry.gameId !== state.id) continue;
    for (const step of entry.turn.steps) {
      if (step.hash === state.hash) return step.command;
    }
  }
  const turn = cachedTurn(state, world, player);
  for (const step of turn.steps) {
    if (step.hash === state.hash) return step.command;
  }
  return turn.commands.length > 0 ? turn.commands[0] : null;
}

/* ── Mémoire de plan ─────────────────────────────────────────────────────── */

interface MemoEntry {
  gameId: string;
  player: PlayerId;
  hash: string;
  turn: BotTurn;
}

const MEMO_MAX = 4;
const memo: MemoEntry[] = [];

function cachedTurn(state: GameState, world: WorldMap, player: PlayerId): BotTurn {
  for (let i = 0; i < memo.length; i++) {
    const entry = memo[i];
    if (entry.gameId === state.id && entry.player === player && entry.hash === state.hash) {
      return entry.turn;
    }
  }
  const turn = runBotTurn(state, world, player);
  memo.unshift({ gameId: state.id, player, hash: state.hash, turn });
  if (memo.length > MEMO_MAX) memo.length = MEMO_MAX;
  return turn;
}

/** Purge la mémoire des plans. Réservé aux tests et au changement de partie. */
export function resetBotMemory(): void {
  memo.length = 0;
}

/* ── Diagnostic ──────────────────────────────────────────────────────────── */

/**
 * Lecture complète de la décision d'une bannière : objectif retenu, notes des
 * six objectifs, évaluation de la position, rôles des héros. Sert au rapport
 * d'équilibrage et aux tests.
 */
export function explainTurn(
  state: GameState,
  world: WorldMap,
  player: PlayerId,
): {
  profile: BotProfile;
  plan: StrategyPlan;
  evaluation: ReturnType<typeof evaluatePosition>;
  targets: Target[];
} {
  const profile = profilDuJour(state, botProfile(state.players[player]?.aiProfile));
  const view = perceive(state, world, player);
  const plan = planStrategy(state, world, view, profile);
  const evaluation = evaluatePosition(state, world, player, profile, view);
  const hero = view.heroes[0];
  const targets = hero
    ? rankTargets(state, world, view, profile, hero, {
        objective: plan.objective,
        maxWeeks: gameConfig(state).maxWeeks,
        claimed: new Set<string>(),
      }).slice(0, 10)
    : [];
  return { profile, plan, evaluation, targets };
}

/* ── Utilitaires exposés pour les tests ──────────────────────────────────── */

/** Distance en cases entre deux points, exposée pour les tests. */
export { cells as cellDistance, botRng, sameCell };
export type { MapCoord, GameEvent };
export { guardPowerOf as guardPower };
export { armyPowerOf as armyPower };
