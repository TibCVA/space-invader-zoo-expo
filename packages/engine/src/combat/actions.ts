/**
 * `applyCombatAction` — porte d'entrée unique des actions de combat :
 * placement, déplacement, attaque, tir, attente, défense, capacité, sort,
 * catapulte, reddition, fuite.
 *
 * La fonction mute `state.combat` et retourne les événements produits.
 * Toute erreur est renvoyée en français, sans modifier l'état.
 */

import type {
  CombatAction,
  CombatObstacle,
  CombatState,
  CombatUnit,
  GameEvent,
  GameState,
  HexCoord,
} from '../types.js';
import { regles } from '../core/regles.js';
import { cloneRng, nextInt } from '../rng.js';
import { directionTo, hexDistance, hexEquals } from './hex.js';
import {
  COMBAT_TUNING,
  FX,
  abilityOf,
  addEffect,
  effectiveSpeed,
  findUnit,
  hasEffect,
  heroOfSide,
  livingUnits,
  removeEffect,
  unitDef,
  unitLabel,
  unitVerb,
  unitEst,
  tireurColle,
  unitsAdjacent,
  updateOathFormations,
} from './units.js';
import { hexPath } from './move.js';
import {
  applyDamage,
  damageForRoll,
  planDamage,
  rollDamageDie,
  rollFortune,
  rollMorale,
} from './damage.js';
import {
  activeUnit,
  checkCombatEnd,
  endActivation,
  finishCombat,
  unitWaits,
} from './order.js';
import { applyBreath, applyOnHitEffects, applySweep, canBeShotAt, dissiperLeReflet, useAbility } from './abilities.js';
import { castCombatSpell } from './spells.js';
import {
  damageFortification,
  fortificationAt,
  hazardAt,
  hazardDamage,
  parseFortificationUid,
  viser,
} from './siege.js';
import { lancerLaBataille, placer, prixDeLaRancon, refusDeFuir, refusDeRancon, sonnerLaRetraite } from './placement.js';
import { heroCombatBonuses } from './hero.js';
import { pushLog } from './log.js';

export interface CombatActionResult {
  events: GameEvent[];
  ok: boolean;
  error?: string;
}

const MORALE_CHECKED = 'sys:moral_teste';

/* ─────────────────────────────── Entrée ─────────────────────────────────── */

export function applyCombatAction(state: GameState, action: CombatAction): CombatActionResult {
  const events: GameEvent[] = [];
  const combat = state.combat;
  if (!combat) return { events, ok: false, error: 'Aucun combat en cours.' };
  if (combat.finished) return { events, ok: false, error: 'Le combat est déjà terminé.' };

  if (action.kind === 'place') {
    const refus = placer(combat, action.unit, action.to);
    return refus ? { events, ok: false, error: refus } : { events, ok: true };
  }
  if (action.kind === 'start' && !combat.placement) return { events, ok: false, error: 'La bataille est déjà lancée.' };
  if (action.kind === 'aim') {
    const refus = viser(combat, action.target);
    return refus ? { events, ok: false, error: refus } : { events, ok: true };
  }
  if (combat.placement) lancerLaBataille(state, combat, events);
  if (action.kind === 'start') return { events, ok: true };

  const active = activeUnit(combat);
  if (!active) return { events, ok: false, error: 'Aucune pile ne peut agir.' };

  if (action.kind === 'flee') {
    const refus = refusDeFuir(state, combat, active.side);
    if (refus) return { events, ok: false, error: refus };
    sonnerLaRetraite(combat, active, events);
    finishCombat(state, combat, events, active.side === 0 ? 1 : 0, 'Le champ de bataille reste au vainqueur.');
    return { events, ok: true };
  }

  if (action.kind === 'ransom') {
    const refus = refusDeRancon(state, combat, active.side);
    if (refus) return { events, ok: false, error: refus };
    combat.rancon = prixDeLaRancon(combat, active.side);
    pushLog(combat, events, 'info', `On compte ${combat.rancon} écus sur un tambour, et l’armée repart, enseignes basses.`, { rancon: active.side });
    finishCombat(state, combat, events, active.side === 0 ? 1 : 0, 'Rançon payée.');
    return { events, ok: true };
  }

  if (action.kind === 'surrender') {
    return surrender(state, combat, active, events);
  }

  if (action.kind === 'cast') {
    return cast(state, combat, active, action.spell, action.target, events);
  }

  if (action.unit !== active.uid) {
    return { events, ok: false, error: "Ce n'est pas le tour de cette pile." };
  }

  checkNegativeMorale(state, combat, active, events);

  switch (action.kind) {
    case 'move':
      return doMove(state, combat, active, action.to, events);
    case 'attack':
      return doAttack(state, combat, active, action.target, action.from, events);
    case 'shoot':
      return doShoot(state, combat, active, action.target, events);
    case 'wait':
      return doWait(state, combat, active, events);
    case 'defend':
      return doDefend(state, combat, active, events);
    case 'ability':
      return doAbility(state, combat, active, action.target, events);
    default:
      return { events, ok: false, error: 'Action de combat inconnue.' };
  }
}

/* ────────────────────────────── Moral négatif ───────────────────────────── */

/**
 * Moral négatif : jamais de tour perdu. La pile flotte — elle perd de
 * l'initiative pour le round suivant et sa capacité active est bloquée.
 */
function checkNegativeMorale(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  events: GameEvent[],
): void {
  if (hasEffect(unit, MORALE_CHECKED)) return;
  addEffect(unit, {
    id: MORALE_CHECKED,
    kind: 'buff',
    value: 1,
    turnsLeft: 1,
    source: 'systeme',
  });
  if (unit.morale >= 0) return;
  if (rollMorale(state.rng, unit) !== 'flottement') return;
  addEffect(unit, {
    id: 'sys:flottement',
    kind: 'debuff',
    stat: 'initiative',
    value: -COMBAT_TUNING.moralePenaltyInitiative,
    turnsLeft: 2,
    source: 'Moral',
  });
  addEffect(unit, {
    id: FX.noAbility,
    kind: 'debuff',
    value: 1,
    turnsLeft: 1,
    source: 'Moral',
  });
  pushLog(
    combat,
    events,
    'moral',
    `${unitLabel(unit)} ${unitVerb(unit, 'flotte', 'flottent')} : moins d'initiative, et pas de capacité ce tour-ci.`,
    { unite: unit.uid, moral: unit.morale },
  );
}

/** Le prochain coup de cette pile la fera-t-il flotter ? Le dé est lu sur une copie, sans l'user. */
export function vaFlotter(state: GameState, unit: CombatUnit): boolean {
  if (hasEffect(unit, MORALE_CHECKED) || unit.morale >= 0) return false;
  return rollMorale(cloneRng(state.rng), unit) === 'flottement';
}

/* ───────────────────────── Fin d'activation et Élan ─────────────────────── */

/**
 * Termine l'activation. Moral positif : Élan — demi-mouvement supplémentaire
 * et attaque de base, une seule fois par pile et par round.
 */
function finishActivation(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  events: GameEvent[],
): void {
  if (combat.finished) return;
  if (unit.alive && unit.count > 0 && unit.morale > 0 && !hasEffect(unit, FX.elanUsed)) {
    if (rollMorale(state.rng, unit) === 'elan') {
      addEffect(unit, {
        id: FX.elanUsed,
        kind: 'buff',
        value: 1,
        turnsLeft: 0,
        source: 'Élan',
      });
      const half = Math.max(1, Math.ceil(effectiveSpeed(combat, unit) / 2));
      addEffect(unit, {
        id: FX.elan,
        kind: 'buff',
        value: half,
        turnsLeft: 0,
        source: 'Élan',
      });
      unit.hasMoved = false;
      unit.lastMoveDistance = 0;
      pushLog(
        combat,
        events,
        'moral',
        `Élan ! ${unitLabel(unit)} ${unitVerb(unit, 'repart', 'repartent')} : ${half} ${half > 1 ? 'hexagones' : 'hexagone'} et une attaque.`,
        { unite: unit.uid, moral: unit.morale, mouvement: half },
      );
      return;
    }
  }
  endActivation(state, combat, events);
}

/* ──────────────────────────────── Déplacement ───────────────────────────── */

function doMove(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  to: HexCoord,
  events: GameEvent[],
): CombatActionResult {
  if (hexEquals(unit.at, to)) {
    return { events, ok: false, error: 'La pile est déjà sur cet hexagone.' };
  }
  const path = hexPath(combat, unit, to);
  if (!path || path.length < 2) {
    return { events, ok: false, error: 'Cet hexagone est hors de portée.' };
  }
  moveAlong(state, combat, unit, path, events);
  updateOathFormations(combat);
  if (checkCombatEnd(state, combat, events)) return { events, ok: true };
  finishActivation(state, combat, unit, events);
  return { events, ok: true };
}

/** Déplace réellement la pile le long d'un chemin déjà validé. */
function moveAlong(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  path: HexCoord[],
  events: GameEvent[],
): void {
  const dest = path[path.length - 1];
  const prev = path.length >= 2 ? path[path.length - 2] : unit.at;
  const distance = path.length - 1;
  unit.at = { col: dest.col, row: dest.row };
  unit.facing = directionTo(prev, dest);
  unit.lastMoveDistance = distance;
  unit.hasMoved = true;
  removeEffect(unit, FX.elan);

  pushLog(combat, events, 'info', `${unitLabel(unit)} ${unitVerb(unit, 'se déplace', 'se déplacent')}.`, {
    unite: unit.uid,
    colonne: dest.col,
    ligne: dest.row,
    hexagones: distance,
  });

  // Fossé / haie vive : dégâts à la traversée (siège).
  let hazardHit: CombatObstacle | null = null;
  for (const step of path) {
    if (hexEquals(step, path[0])) continue;
    const h = hazardAt(combat, step);
    if (h && (h.brulure ?? 0) >= (hazardHit?.brulure ?? 0)) hazardHit = h;
  }
  if (hazardHit) {
    const dmg = hazardDamage(unit, hazardHit.brulure);
    if (dmg > 0) {
      const res = applyDamage(unit, dmg);
      pushLog(
        combat,
        events,
        'capacite',
        `${unitLabel(unit)} ${unitVerb(unit, 'franchit', 'franchissent')} ${hazardHit.kind === 'braise' ? 'les braises' : hazardHit.kind === 'ronce' ? 'la haie vive' : 'le fossé'} et y ${unitVerb(unit, 'laisse', 'laissent')} ${res.kills} ${res.kills > 1 ? 'créatures' : 'créature'}.`,
        { unite: unit.uid, degats: dmg, pertes: res.kills },
      );
    }
  }
}

/* ─────────────────────────────── Attaque ────────────────────────────────── */

function doAttack(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  targetUid: string,
  from: HexCoord | undefined,
  events: GameEvent[],
): CombatActionResult {
  if (hasEffect(unit, FX.blind)) {
    return { events, ok: false, error: 'La pile est aveuglée : elle ne peut pas attaquer.' };
  }

  // Cible = fortification ?
  const fortHex = parseFortificationUid(targetUid);
  if (fortHex) {
    return attackFortification(state, combat, unit, fortHex, from, events);
  }

  const target = findUnit(combat, targetUid);
  if (!target || !target.alive) return { events, ok: false, error: 'Cible introuvable.' };
  if (target.side === unit.side) {
    return { events, ok: false, error: 'On ne frappe pas ses propres bannières.' };
  }

  if (from && !hexEquals(from, unit.at)) {
    const path = hexPath(combat, unit, from);
    if (!path || path.length < 2) {
      return { events, ok: false, error: "Impossible d'atteindre cette position d'attaque." };
    }
    moveAlong(state, combat, unit, path, events);
    updateOathFormations(combat);
    if (!unit.alive) {
      if (!checkCombatEnd(state, combat, events)) endActivation(state, combat, events);
      return { events, ok: true };
    }
  }

  if (!unitsAdjacent(unit, target)) {
    return { events, ok: false, error: "La cible n'est pas au contact." };
  }

  porterLesCoups(state, combat, unit, target, events, false);
  updateOathFormations(combat);
  if (checkCombatEnd(state, combat, events)) return { events, ok: true };
  finishActivation(state, combat, unit, events);
  return { events, ok: true };
}

function attackFortification(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  hex: HexCoord,
  from: HexCoord | undefined,
  events: GameEvent[],
): CombatActionResult {
  const fort = fortificationAt(combat, hex);
  if (!fort || fort.state === 2) {
    return { events, ok: false, error: 'Cet ouvrage est déjà à terre.' };
  }
  if (from && !hexEquals(from, unit.at)) {
    const path = hexPath(combat, unit, from);
    if (!path || path.length < 2) {
      return { events, ok: false, error: "Impossible d'atteindre cette position d'attaque." };
    }
    moveAlong(state, combat, unit, path, events);
  }
  if (hexDistance(unit.at, hex) > 1) {
    return { events, ok: false, error: "L'ouvrage n'est pas à portée de bras." };
  }

  const def = unitDef(unit);
  const roll = nextInt(state.rng, def.dmgMin, def.dmgMax);
  const hero = heroOfSide(state, combat, unit.side);
  const bonuses = heroCombatBonuses(hero);
  const siege = abilityOf(def, 'siege_bonus');
  const favori = bonuses.favori && unit.creature.startsWith(bonuses.favori.creature) ? bonuses.favori.bp : 0;
  const bp = 10000 + (siege ? siege.bp : 0) + bonuses.siegeDamageBp + favori;
  const damage = Math.floor((unit.count * roll * bp) / 10000);

  pushLog(combat, events, 'attaque', `${unitLabel(unit)} ${unitVerb(unit, 'frappe', 'frappent')} l'ouvrage.`, {
    unite: unit.uid,
    degats: damage,
  });
  damageFortification(state, combat, hex, damage, events);
  finishActivation(state, combat, unit, events);
  return { events, ok: true };
}

/* ─────────────────────────────────── Tir ────────────────────────────────── */

function doShoot(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  targetUid: string,
  events: GameEvent[],
): CombatActionResult {
  const def = unitDef(unit);
  if (!def.shooter) return { events, ok: false, error: "Cette pile n'est pas une pile de tir." };
  if (unit.shots <= 0) return { events, ok: false, error: 'Plus aucune munition.' };
  if (hasEffect(unit, FX.blind)) {
    return { events, ok: false, error: 'La pile est aveuglée : elle ne peut pas tirer.' };
  }
  if (tireurColle(combat, unit)) {
    return { events, ok: false, error: 'Un ennemi est au contact : cette troupe ne peut plus tirer, seulement frapper de près.' };
  }
  const target = findUnit(combat, targetUid);
  if (!target || !target.alive) return { events, ok: false, error: 'Cible introuvable.' };
  if (target.side === unit.side) {
    return { events, ok: false, error: 'On ne tire pas sur ses propres bannières.' };
  }
  if (!canBeShotAt(combat, unit, target)) {
    return { events, ok: false, error: 'La cible est trop bien camouflée pour être visée.' };
  }

  unit.shots--;
  unit.facing = directionTo(unit.at, target.at);
  porterLesCoups(state, combat, unit, target, events, true);
  if (checkCombatEnd(state, combat, events)) return { events, ok: true };
  finishActivation(state, combat, unit, events);
  return { events, ok: true };
}

/* ──────────────────────── Attente, défense, capacité ────────────────────── */

function doWait(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  events: GameEvent[],
): CombatActionResult {
  if (unit.hasWaited) {
    return { events, ok: false, error: 'Cette pile a déjà attendu ce round.' };
  }
  unitWaits(combat, unit);
  pushLog(combat, events, 'info', `${unitLabel(unit)} ${unitVerb(unit, 'patiente', 'patientent')}.`, { unite: unit.uid });
  if (activeUnit(combat) === null) endActivation(state, combat, events);
  return { events, ok: true };
}

function doDefend(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  events: GameEvent[],
): CombatActionResult {
  unit.defending = true;
  pushLog(combat, events, 'info', `${unitLabel(unit)} ${unitVerb(unit, 'se met', 'se mettent')} en défense.`, { unite: unit.uid });
  endActivation(state, combat, events);
  return { events, ok: true };
}

function doAbility(
  state: GameState,
  combat: CombatState,
  unit: CombatUnit,
  target: HexCoord | string | undefined,
  events: GameEvent[],
): CombatActionResult {
  const res = useAbility(state, combat, unit, target, events);
  if (!res.ok) return { events, ok: false, error: res.error };
  updateOathFormations(combat);
  if (checkCombatEnd(state, combat, events)) return { events, ok: true };
  finishActivation(state, combat, unit, events);
  return { events, ok: true };
}

/* ─────────────────────────────────── Sort ───────────────────────────────── */

function cast(
  state: GameState,
  combat: CombatState,
  active: CombatUnit,
  spell: string,
  target: HexCoord | string | undefined,
  events: GameEvent[],
): CombatActionResult {
  const res = castCombatSpell(state, combat, active.side, spell, target, events);
  if (!res.ok) return { events, ok: false, error: res.error };
  updateOathFormations(combat);
  if (checkCombatEnd(state, combat, events)) return { events, ok: true };
  // Règles 1 : lancer un sort consomme l'activation de la pile en cours.
  if (!regles(combat).sortGratuit) endActivation(state, combat, events);
  return { events, ok: true };
}

/* ─────────────────────────────── Reddition ──────────────────────────────── */

function surrender(
  state: GameState,
  combat: CombatState,
  active: CombatUnit,
  events: GameEvent[],
): CombatActionResult {
  const loser = active.side;
  const winner: 0 | 1 = loser === 0 ? 1 : 0;
  pushLog(combat, events, 'info', 'Le camp demande grâce et se rend.', { camp: loser });
  finishCombat(state, combat, events, winner, 'Reddition acceptée.');
  return { events, ok: true };
}

/* ───────────────────────── Résolution d'une attaque ─────────────────────── */

export interface AttackOptions {
  ranged: boolean;
  retaliation?: boolean;
}

/** Un assaut, ou deux de suite pour qui sait frapper deux fois ; le second attend la riposte, et ne court pas après la cible. */
function porterLesCoups(state: GameState, combat: CombatState, attacker: CombatUnit, target: CombatUnit, events: GameEvent[], ranged: boolean): void {
  const { coups } = planDamage(combat, attacker, target, { ranged });
  for (let i = 0; i < coups && attacker.alive && target.alive && (ranged || unitsAdjacent(attacker, target)); i++) {
    resolveAttack(state, combat, attacker, target, events, { ranged });
  }
}

/**
 * Résout une attaque complète : fortune, jet de dégâts, pertes, souffle,
 * effets au contact, puis riposte éventuelle.
 */
export function resolveAttack(
  state: GameState,
  combat: CombatState,
  attacker: CombatUnit,
  target: CombatUnit,
  events: GameEvent[],
  opts: AttackOptions,
): number {
  const retaliation = opts.retaliation === true;
  if (!opts.ranged) attacker.facing = directionTo(attacker.at, target.at);

  const fortuneBp = rollFortune(state.rng, attacker);
  const plan = planDamage(combat, attacker, target, {
    ranged: opts.ranged,
    retaliation,
    fromHex: attacker.at,
    fortuneBp,
  });
  const roll = rollDamageDie(state.rng, plan);
  const damage = damageForRoll(plan, roll);

  if (fortuneBp !== 0) {
    pushLog(
      combat,
      events,
      'fortune',
      fortuneBp > 0
        ? `Fortune ! Le coup de ${unitLabel(attacker)} porte mieux que prévu.`
        : `Fortune contraire : le coup de ${unitLabel(attacker)} manque de force.`,
      { unite: attacker.uid, bp: fortuneBp },
    );
  }

  const before = target.count;
  const res = applyDamage(target, damage);
  const verb = opts.ranged
    ? unitVerb(attacker, 'tire sur', 'tirent sur')
    : retaliation
      ? unitVerb(attacker, 'riposte contre', 'ripostent contre')
      : unitVerb(attacker, 'frappe', 'frappent');
  pushLog(
    combat,
    events,
    'attaque',
    `${unitLabel(attacker)} ${verb} ${labelBefore(target, before)} : ${damage} points, ${res.kills} ${res.kills > 1 ? 'pertes' : 'perte'}.`,
    {
      attaquant: attacker.uid,
      cible: target.uid,
      degats: damage,
      pertes: res.kills,
      angle: plan.angle,
    },
  );
  if (!target.alive) {
    pushLog(combat, events, 'mort', `${labelBefore(target, before)} ${unitEst(target, 'anéanti', before)}.`, {
      cible: target.uid,
    });
  }

  dissiperLeReflet(combat, target, events);

  // Aveuglement dissipé par le coup reçu.
  if (hasEffect(target, FX.blind)) removeEffect(target, FX.blind);

  // Souffle en ligne (Vouivre Couronnée).
  if (!opts.ranged && !retaliation) {
    applyBreath(combat, attacker, target, roll, events);
    applySweep(combat, attacker, target, roll, events);
  }

  // Venin, entrave, refoulement.
  applyOnHitEffects(state, combat, attacker, target, events, {
    charged: attacker.lastMoveDistance,
    retaliation,
  });

  // Riposte.
  if (!retaliation && plan.retaliation && target.alive && target.count > 0) {
    target.retaliationsLeft--;
    target.facing = directionTo(target.at, attacker.at);
    resolveAttack(state, combat, target, attacker, events, { ranged: false, retaliation: true });
  }

  attacker.lastMoveDistance = 0;
  return damage;
}

function labelBefore(unit: CombatUnit, count: number): string {
  const def = unitDef(unit);
  return `${count} ${count > 1 ? def.namePlural : def.name}`;
}

/* ───────────────────────────── Aide à l'affichage ───────────────────────── */

/** Piles ennemies encore vivantes, triées par emplacement (pour l'interface). */
export function targetsFor(combat: CombatState, unit: CombatUnit): CombatUnit[] {
  return livingUnits(combat, unit.side === 0 ? 1 : 0).sort((a, b) => a.slot - b.slot);
}
