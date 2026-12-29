/**
 * Avant la bataille : ranger ses troupes. Et après, s'il le faut, se sauver.
 *
 * Le placement est facultatif. Les deux camps sont déjà rangés à l'ouverture ; tant que `combat.placement` existe on
 * peut déplacer les siens, et la première vraie action lance la bataille. Un ordinateur, un joueur absent ou une
 * résolution rapide n'ont donc rien à faire de spécial.
 */
import type { CombatState, CombatUnit, GameEvent, GameState, HeroInstance, HexCoord } from '../types.js';
import { HEX_COLS, HEX_ROWS } from '../types.js';
import { regles } from '../core/regles.js';
import { creatureDef } from './content.js';
import { hexEquals, inBounds } from './hex.js';
import { SIEGE_WALL_COL, tirDeCatapulte } from './siege.js';
import { findUnit, heroOfSide, hexBlocked, hexesFor, unitHexes, unitLabel, unitVerb, updateOathFormations } from './units.js';
import { pushLog } from './log.js';

/* ───────────────────────────── Zones et cases ───────────────────────────── */

/** Colonnes ouvertes à un capitaine : deux pour tous, davantage avec la Tactique. Zéro si ces règles n'ont pas de placement. */
export function largeurDePlacement(de: Pick<GameState, 'regles'>, hero: HeroInstance | null): number {
  return regles(de).colonnesDeDepart?.[hero?.skills.find((s) => s.skill === 'tactique')?.rank ?? 0] ?? 0;
}

function dansLaZone(combat: CombatState, side: 0 | 1, h: HexCoord): boolean {
  if (!combat.placement || !inBounds(h)) return false;
  /* L'assiégé range derrière ses murs, Tactique ou pas : toute la cour est à lui. */
  if (side === 1) return h.col >= (combat.siege ? SIEGE_WALL_COL + 1 : HEX_COLS - combat.placement[1]);
  return h.col < combat.placement[0];
}

/** Les cases où un camp peut ranger ses troupes, obstacles exclus. Vide une fois la bataille lancée. */
export function zoneDePlacement(combat: CombatState, side: 0 | 1): HexCoord[] {
  const out: HexCoord[] = [];
  for (let row = 0; row < HEX_ROWS; row++) {
    for (let col = 0; col < HEX_COLS; col++) {
      if (dansLaZone(combat, side, { col, row }) && !hexBlocked(combat, { col, row })) out.push({ col, row });
    }
  }
  return out;
}

/** Où irait chacun si `unit` se rangeait en `to` : elle seule, ou un échange avec l'alliée qui s'y trouve. `null` si c'est impossible. */
function rangement(combat: CombatState, unit: CombatUnit, to: HexCoord): { alliee: CombatUnit; at: HexCoord } | 'libre' | null {
  const libre = (h: HexCoord): boolean => dansLaZone(combat, unit.side, h) && !hexBlocked(combat, h);
  const cases = hexesFor(unit, to);
  if (!cases.every(libre)) return null;
  const genees = combat.units.filter((u) => u.alive && u.uid !== unit.uid && unitHexes(u).some((h) => cases.some((c) => hexEquals(c, h))));
  if (genees.length === 0) return 'libre';
  const alliee = genees[0];
  if (genees.length > 1) return null;
  const autres = combat.units.filter((u) => u.alive && u.uid !== unit.uid && u.uid !== alliee.uid).flatMap((u) => unitHexes(u));
  const occupees = [...cases, ...autres];
  /* Une grande bête et une petite n'ont pas la même emprise : on essaie la tête, puis la croupe. */
  for (const at of unitHexes(unit)) {
    if (hexesFor(alliee, at).every((h) => libre(h) && !occupees.some((o) => hexEquals(o, h)))) return { alliee, at };
  }
  return null;
}

/** Les cases où cette troupe peut être rangée, échanges compris. Vide une fois la bataille lancée. */
export function casesPermises(combat: CombatState, unit: CombatUnit): HexCoord[] {
  return zoneDePlacement(combat, unit.side).filter((h) => !hexEquals(h, unit.at) && rangement(combat, unit, h) !== null);
}

/** Range une troupe. Retourne le refus, s'il y en a un. */
export function placer(combat: CombatState, uid: string, to: HexCoord): string | null {
  if (!combat.placement) return 'La bataille est lancée : on ne range plus, on se bat.';
  const unit = findUnit(combat, uid);
  if (!unit || !unit.alive) return 'Troupe introuvable.';
  const r = rangement(combat, unit, to);
  if (!r) return 'On ne peut pas ranger cette troupe ici.';
  if (r !== 'libre') r.alliee.at = { ...r.at };
  unit.at = { col: to.col, row: to.row };
  updateOathFormations(combat);
  return null;
}

/** Ferme le placement : la catapulte ouvre le bal, puis chacun son tour. */
export function lancerLaBataille(state: GameState, combat: CombatState, events: GameEvent[]): void {
  delete combat.placement;
  tirDeCatapulte(state, combat, events);
}

/* ──────────────────────────────── La fuite ──────────────────────────────── */

/** Ce qui empêche ce camp de fuir, ou `null` si la route est libre. */
export function refusDeFuir(state: GameState, combat: CombatState, side: 0 | 1): string | null {
  if (!regles(combat).fuite) return 'On ne fuit pas dans cette partie.';
  if (!heroOfSide(state, combat, side)) return 'Sans capitaine, personne ne sonne la retraite.';
  if (side === 1 && (combat.siege || combat.defender.town !== null)) return 'La cité est assiégée : il n’y a nulle part où courir.';
  return null;
}

/** Ce que coûte le rachat de l'armée : une part du prix de ce qui tient encore debout. */
export function prixDeLaRancon(combat: CombatState, side: 0 | 1): number {
  const valeur = combat.units.reduce((n, u) => (u.side === side && u.alive && u.slot >= 0 ? n + u.count * (creatureDef(u.creature, combat)?.cost.ecus ?? 0) : n), 0);
  return Math.max(100, Math.ceil((valeur * regles(combat).ranconBp) / 1000000) * 100);
}

/** Ce qui empêche ce camp de se racheter, ou `null`. On ne négocie qu'avec un capitaine : une bande ne sait pas compter. */
export function refusDeRancon(state: GameState, combat: CombatState, side: 0 | 1): string | null {
  if (!regles(combat).ranconBp) return 'On ne rachète pas son armée dans cette partie.';
  if (!heroOfSide(state, combat, side)) return 'Sans capitaine, personne ne négocie.';
  if (side === 1 && (combat.siege || combat.defender.town !== null)) return 'La cité est assiégée : on ne rachète pas des murs.';
  const eux = side === 0 ? combat.defender : combat.attacker;
  if (!eux.player || !heroOfSide(state, combat, side === 0 ? 1 : 0)) return 'Personne en face ne sait compter jusqu’à une rançon.';
  const moi = (side === 0 ? combat.attacker : combat.defender).player;
  const bourse = moi ? (state.players[moi]?.resources.ecus ?? 0) : 0;
  return bourse < prixDeLaRancon(combat, side) ? 'Il n’y a pas assez d’écus au coffre.' : null;
}

/** Dit la fuite au journal et la note pour le butin ; clore la bataille revient à l'appelant. */
export function sonnerLaRetraite(combat: CombatState, unit: CombatUnit, events: GameEvent[]): void {
  combat.fuite = true;
  pushLog(combat, events, 'info', `Le capitaine tourne bride, ses trésors sous le bras. ${unitLabel(unit)} ${unitVerb(unit, 'reste', 'restent')} sans ordres.`, { fuite: unit.side });
}
