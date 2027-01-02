/**
 * Champ de bataille de siège : porte, trois segments de mur, deux tours,
 * cour intérieure et obstacles de faction.
 *
 * Conformément au document maître (§12.6), aucune balistique : les projectiles
 * des tours visent une pile et appliquent des **dégâts déterministes**.
 * Les murs ont trois états visuels : 0 intact, 1 fissuré, 2 effondré.
 */

import type {
  CombatObstacle,
  CombatState,
  CombatUnit,
  GameEvent,
  GameState,
  HexCoord,
} from '../types.js';
import type { PlaceForte } from '../core/registry.js';
import { regles } from '../core/regles.js';
import { nextChance } from '../rng.js';
import { HEX_ROWS } from '../types.js';
import { hexDistance, hexEquals, inBounds } from './hex.js';
import { COMBAT_TUNING, franchit, livingUnits, unitLabel, unitDef } from './units.js';
import { applyDamage } from './damage.js';
import { pushLog } from './log.js';

/** Colonne des remparts. Cour intérieure : colonnes 12 à 14. */
export const SIEGE_WALL_COL = 11;
/** Ligne de la porte. */
export const SIEGE_GATE_ROW = 5;
/** Colonne du fossé (Châtellenie), de la haie vive (Ermitage) ou du bassin (Fades). */
export const SIEGE_MOAT_COL = 10;
/**
 * Positions des tours, dans la cour, **par ordre de construction**.
 *
 * La chaîne défensive en arme de plus en plus : deux tours d'angle avec les
 * Tours de guet, une troisième au-dessus de la porte avec la Citadelle, une
 * quatrième de flanquement avec le Château. C'est la progression de HMM3 —
 * le donjon de la Citadelle puis les deux tours du Château tirent à chaque
 * tour de jeu — et c'est ce qui fait qu'un Château se défend réellement
 * mieux qu'un simple rempart, au lieu d'être un libellé plus flatteur.
 */
export const SIEGE_TOWERS: readonly HexCoord[] = [
  { col: 12, row: 1 },
  { col: 12, row: 9 },
  { col: 13, row: 5 },
  { col: 13, row: 3 },
];

/** Depuis les règles 2, deux tours et pas plus, prises dans le rempart : une à chaque bout, la cour et la porte restent dégagées. */
export const TOURS_DU_REMPART: readonly HexCoord[] = [
  { col: SIEGE_WALL_COL, row: 0 },
  { col: SIEGE_WALL_COL, row: HEX_ROWS - 1 },
];

/** Le rempart d'une bataille ouverte sans cité connue (bancs d'essai). */
const PLACE_PAR_DEFAUT: PlaceForte = { walls: 3, towers: 2, faction: 'granit' };

/** Lignes couvertes par chacun des trois segments de mur. */
export const SIEGE_SEGMENT_ROWS: readonly (readonly number[])[] = [
  [0, 1, 2, 3],
  [4, 6],
  [7, 8, 9, 10],
];

export const SIEGE_SEGMENT_NAMES: readonly string[] = [
  'segment nord',
  'jouées de la porte',
  'segment sud',
];

/* ───────────────────────────── Identification ───────────────────────────── */

/** Pseudo-identifiant de cible pour une fortification (`attack`, `boulder`). */
export function fortificationUid(at: HexCoord): string {
  return `F${at.col}_${at.row}`;
}

export function parseFortificationUid(uid: string): HexCoord | null {
  if (uid.length < 4 || uid[0] !== 'F') return null;
  const rest = uid.slice(1);
  const sep = rest.indexOf('_');
  if (sep <= 0) return null;
  const col = Number.parseInt(rest.slice(0, sep), 10);
  const row = Number.parseInt(rest.slice(sep + 1), 10);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  const h = { col, row };
  return inBounds(h) ? h : null;
}

/** Index du segment de mur contenant cette case, ou `null`. */
export function segmentOf(at: HexCoord): number | null {
  if (at.col !== SIEGE_WALL_COL) return null;
  for (let i = 0; i < SIEGE_SEGMENT_ROWS.length; i++) {
    if (SIEGE_SEGMENT_ROWS[i].includes(at.row)) return i;
  }
  return null;
}

export function segmentHexes(index: number): HexCoord[] {
  const rows = SIEGE_SEGMENT_ROWS[index] ?? [];
  return rows.map((row) => ({ col: SIEGE_WALL_COL, row }));
}

export function fortificationAt(combat: CombatState, at: HexCoord): CombatObstacle | null {
  for (const o of combat.obstacles) {
    if (!hexEquals(o.at, at)) continue;
    if (o.kind === 'mur' || o.kind === 'porte' || o.kind === 'tour') return o;
  }
  return null;
}

export function isFortification(o: CombatObstacle): boolean {
  return o.kind === 'mur' || o.kind === 'porte' || o.kind === 'tour';
}

/** Les tours de la place, debout ou non, dans l'ordre où on les a bâties. */
export function toursDe(combat: CombatState): CombatObstacle[] {
  return combat.obstacles.filter((o) => o.kind === 'tour');
}

/** La porte est-elle à terre ? */
export function isGateOpen(combat: CombatState): boolean {
  const gate = fortificationAt(combat, { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW });
  if (!gate) return true;
  return gate.state === 2;
}

/* ─────────────────────────── Construction du champ ──────────────────────── */

/**
 * Installe la place forte. `faction` détermine l'habillage : fossé et pierre de
 * taille pour la Châtellenie, haie vive et mur de racines pour l'Ermitage,
 * bassins d'eau pour les Fades.
 */
export function buildSiegeField(combat: CombatState, place: PlaceForte = PLACE_PAR_DEFAUT): void {
  const obstacles: CombatObstacle[] = [];
  const { faction, walls, towers } = place;
  /* Une palissade n'est pas un rempart : la solidité suit le palier bâti. */
  const palier = Math.floor((COMBAT_TUNING.wallTierBp[Math.max(0, Math.min(3, walls - 1))] * regles(combat).ouvragesBp) / 10000);
  const solide = (hp: number): number => Math.floor((hp * palier) / 10000);
  const wallHp = solide(faction === 'granit' ? COMBAT_TUNING.wallSegmentHp : Math.floor((COMBAT_TUNING.wallSegmentHp * 8500) / 10000));
  const gateHp = solide(COMBAT_TUNING.gateHp) * (place.herse ? 2 : 1);
  const tourHp = Math.floor((COMBAT_TUNING.towerHp * regles(combat).ouvragesBp) / 10000);

  /* Ce que la cité a bâti de tours se partage entre celles qu'on dresse : même tir, même pierre, moins de toits. */
  const baties = Math.max(0, Math.min(SIEGE_TOWERS.length, Math.trunc(towers)));
  const tours = (regles(combat).deuxTours ? TOURS_DU_REMPART : SIEGE_TOWERS).slice(0, baties);
  const force = tours.length > 0 ? Math.floor((baties * 10000) / tours.length) : 0;

  for (let s = 0; s < SIEGE_SEGMENT_ROWS.length; s++) {
    for (const at of segmentHexes(s)) {
      if (tours.some((t) => hexEquals(t, at))) continue;
      obstacles.push({
        at,
        kind: 'mur',
        state: 0,
        hp: wallHp,
        hpMax: wallHp,
        blocksMove: true,
        blocksSight: true,
      });
    }
  }

  obstacles.push({
    at: { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW },
    kind: 'porte',
    state: 0,
    hp: gateHp,
    hpMax: gateHp,
    blocksMove: true,
    blocksSight: true,
  });

  for (const at of tours) {
    const hp = Math.floor((tourHp * force) / 10000);
    obstacles.push({
      at: { col: at.col, row: at.row },
      kind: 'tour',
      state: 0,
      hp,
      hpMax: hp,
      blocksMove: true,
      blocksSight: false,
      ...(regles(combat).deuxTours ? { force, barre: true } : {}),
    });
  }

  // Fossé / haie vive devant le rempart, interrompu devant la porte ; une palissade n'en a pas.
  for (const col of place.racines ? [SIEGE_MOAT_COL, SIEGE_MOAT_COL - 1] : [SIEGE_MOAT_COL]) {
    for (let row = 0; walls >= 2 && row < HEX_ROWS; row++) {
      if (row === SIEGE_GATE_ROW) continue;
      obstacles.push({
        at: { col, row },
        kind: faction === 'ermitage' ? 'ronce' : 'fosse',
        state: 0,
        blocksMove: false,
        blocksSight: false,
      });
    }
  }

  combat.obstacles = obstacles;
}

/** La case porte-t-elle un fossé ou une haie vive (dégâts à la traversée) ? */
export function hazardAt(combat: CombatState, at: HexCoord): CombatObstacle | null {
  for (const o of combat.obstacles) {
    if (!hexEquals(o.at, at)) continue;
    if (o.kind === 'fosse' || o.kind === 'ronce' || o.kind === 'braise') return o;
  }
  return null;
}

/** Dégâts subis en traversant le fossé ou la haie vive. */
export function hazardDamage(unit: CombatUnit, brulure?: number): number {
  const def = unitDef(unit);
  if (franchit(def)) return 0;
  return Math.max(1, Math.floor((unit.count * def.hp * (brulure ? brulure * 100 : 400)) / 10000));
}

/* ──────────────────────────── Dégâts aux ouvrages ───────────────────────── */

function refreshState(o: CombatObstacle, maxHp: number): void {
  const hp = o.hp ?? 0;
  if (hp <= 0) {
    o.hp = 0;
    o.state = 2;
    o.blocksSight = false;
  } else if (hp * 3 <= maxHp * 2) {
    o.state = 1;
  } else {
    o.state = 0;
  }
}

export interface FortificationHit {
  /** ouvrage touché */
  kind: 'mur' | 'porte' | 'tour';
  label: string;
  /** dégâts réellement appliqués */
  damage: number;
  /** état après le coup */
  state: 0 | 1 | 2;
  destroyed: boolean;
}

/** Entame un ouvrage, sans rien écrire au journal. Les cases d'un même segment partagent leurs points de structure. */
function entamer(combat: CombatState, at: HexCoord, damage: number): (FortificationHit & { structure: number }) | null {
  const target = fortificationAt(combat, at);
  if (!target || target.state === 2) return null;

  const seg = target.kind === 'mur' ? segmentOf(at) : null;
  const group: CombatObstacle[] = [];
  if (seg !== null) {
    for (const h of segmentHexes(seg)) {
      const o = fortificationAt(combat, h);
      if (o && o.kind === 'mur') group.push(o);
    }
  } else {
    group.push(target);
  }

  const maxHp =
    target.hpMax ??
    (target.kind === 'porte' ? COMBAT_TUNING.gateHp : target.kind === 'tour' ? COMBAT_TUNING.towerHp : COMBAT_TUNING.wallSegmentHp);

  const before = target.hp ?? 0;
  const after = Math.max(0, before - damage);
  for (const o of group) {
    o.hp = after;
    refreshState(o, maxHp);
  }

  return {
    kind: target.kind as 'mur' | 'porte' | 'tour',
    label: target.kind === 'porte' ? 'la porte' : target.kind === 'tour' ? 'la tour' : `le ${SIEGE_SEGMENT_NAMES[seg ?? 0]}`,
    damage: before - after,
    state: (target.state ?? 0) as 0 | 1 | 2,
    destroyed: after <= 0,
    structure: after,
  };
}

/** Applique des dégâts à une fortification et le dit au journal. */
export function damageFortification(
  state: GameState,
  combat: CombatState,
  at: HexCoord,
  damage: number,
  events: GameEvent[],
): FortificationHit | null {
  const hit = entamer(combat, at, damage);
  if (!hit) return null;
  pushLog(
    combat,
    events,
    'capacite',
    hit.destroyed
      ? `${capitalize(hit.label)} s'effondre !`
      : hit.state === 1
        ? `${capitalize(hit.label)} se fissure (${hit.structure} points de structure).`
        : `${capitalize(hit.label)} encaisse le choc (${hit.structure} points de structure).`,
    { degats: hit.damage, structure: hit.structure },
  );
  return hit;
}

function capitalize(s: string): string {
  return s.length === 0 ? s : s[0].toUpperCase() + s.slice(1);
}

/* ─────────────────────────────── Tours ──────────────────────────────────── */

/**
 * Volée des tours en début de round. Dégâts déterministes, cible la pile
 * assaillante la plus proche (puis le plus petit emplacement) : aucune
 * balistique, aucun aléa.
 */
export function siegeTowerVolley(state: GameState, combat: CombatState, events: GameEvent[]): void {
  if (!combat.siege) return;
  if (combat.round <= 1) return; // la première volée part au round 2
  const targets = livingUnits(combat, 0);
  if (targets.length === 0) return;

  /* Une part de l'armée qui monte : un trait fixe écrasait les petites armées et chatouillait les grandes. */
  const { traitDesTours } = regles(combat);
  const assaut = combat.units.reduce((n, u) => (u.side === 0 && u.slot >= 0 ? n + u.startCount * unitDef(u).hp : n), 0);
  const trait = traitDesTours.socle + Math.floor((assaut * traitDesTours.partBp) / 10000);
  for (const tower of toursDe(combat)) {
    if (tower.state === 2) continue;
    const at = tower.at;
    let best: CombatUnit | null = null;
    let bestDist = 0x7fffffff;
    for (const u of targets) {
      if (!u.alive) continue;
      const d = hexDistance(at, u.at);
      if (d < bestDist || (d === bestDist && best !== null && u.slot < best.slot)) {
        bestDist = d;
        best = u;
      }
    }
    if (!best) continue;
    const degats = Math.floor((trait * (tower.force ?? 10000)) / 10000);
    const res = applyDamage(best, degats);
    pushLog(
      combat,
      events,
      'attaque',
      res.kills > 0
        ? `Un trait de la tour frappe ${unitLabel(best)} : ${res.kills} ${res.kills > 1 ? 'pertes' : 'perte'}.`
        : `Un trait de la tour frappe ${unitLabel(best)}.`,
      /*
       * `tourCol` / `tourRow` disent D'OÙ part le trait.
       *
       * L'entrée ne portait que la cible, et la vue s'arrête net quand elle ne
       * sait pas qui attaque (`anim.ts`, « if (!uidA) return »). La volée
       * infligeait donc ses dégâts sans qu'on voie rien : la pile perdait des
       * hommes sans cause visible à l'écran. Un siège où les tours frappent
       * l'invisible n'apprend rien au joueur sur l'intérêt d'un Château.
       */
      {
        cible: best.uid,
        degats,
        pertes: res.kills,
        tourCol: at.col,
        tourRow: at.row,
      },
    );
  }
}

/* ────────────────────────────── La catapulte ────────────────────────────── */

/** Sans consigne : la porte et ce qui la borde, puis les tours qui tirent, puis les pans du nord et du sud. */
const ordreDeTir = (combat: CombatState): HexCoord[] => [
  { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW },
  { col: SIEGE_WALL_COL, row: 4 },
  ...toursDe(combat).map((t) => t.at),
  { col: SIEGE_WALL_COL, row: 2 },
  { col: SIEGE_WALL_COL, row: 8 },
];

/** Le nom d'un ouvrage pour les joueurs : « la porte », « le mur nord », « la tour ». */
export function nomDOuvrage(combat: CombatState, at: HexCoord): string {
  if (at.col !== SIEGE_WALL_COL || fortificationAt(combat, at)?.kind === 'tour') return 'la tour';
  if (at.row === SIEGE_GATE_ROW) return 'la porte';
  return ['le mur nord', 'le mur de la porte', 'le mur sud'][segmentOf(at) ?? 0];
}

/** L'ouvrage que la catapulte battra au prochain tir, ou `null` si tout est à terre. */
export function cibleDeCatapulte(combat: CombatState): HexCoord | null {
  const choisie = combat.catapulte?.cible ? parseFortificationUid(combat.catapulte.cible) : null;
  for (const at of [...(choisie ? [choisie] : []), ...ordreDeTir(combat)]) {
    const o = fortificationAt(combat, at);
    if (o && o.state !== 2) return at;
  }
  return null;
}

/**
 * Le tir de la catapulte, une fois par round, sans prendre le tour de personne. Le journal en dit tout :
 * `cible`, `degats`, `structure` restante, `breche` (l'ouvrage vient de tomber) ou `rate`.
 */
export function tirDeCatapulte(state: GameState, combat: CombatState, events: GameEvent[]): void {
  const { catapulte } = regles(combat);
  if (!catapulte || !combat.catapulte) return;
  const at = cibleDeCatapulte(combat);
  if (!at) return;
  /* La Balistique vaut autant pour l'œil que pour le bras : la moitié de son bonus en précision, tout en dégâts. */
  const art = combat.camps?.[0].siegeBp ?? 0;
  const cible = fortificationUid(at);
  if (!nextChance(state.rng, Math.min(10000, catapulte.precisionBp + Math.floor(art / 2)))) {
    pushLog(combat, events, 'capacite', 'La catapulte tire… et laboure le pré.', { catapulte: 1, cible, degats: 0, breche: 0, rate: 1 });
    return;
  }
  const hit = entamer(combat, at, Math.floor((catapulte.degats * (10000 + art)) / 10000));
  if (!hit) return;
  pushLog(
    combat,
    events,
    'capacite',
    hit.destroyed ? `La catapulte fait mouche : ${nomDOuvrage(combat, at)} s'effondre !` : `La catapulte touche ${nomDOuvrage(combat, at)} (${hit.structure} points de structure).`,
    { catapulte: 1, cible, degats: hit.damage, structure: hit.structure, breche: hit.destroyed ? 1 : 0, rate: 0 },
  );
}

/** Montre un ouvrage à la catapulte ; la consigne tient jusqu'à ce qu'il tombe. Retourne le refus, s'il y en a un. */
export function viser(combat: CombatState, cible: string): string | null {
  if (!combat.catapulte) return "Il n'y a pas de catapulte dans cette bataille.";
  if (!combat.catapulte.vise) return 'Sans Balistique, les servants tirent où ils peuvent.';
  const at = parseFortificationUid(cible);
  const o = at ? fortificationAt(combat, at) : null;
  if (!o || o.state === 2) return 'Cet ouvrage est déjà à terre.';
  combat.catapulte.cible = cible;
  return null;
}
