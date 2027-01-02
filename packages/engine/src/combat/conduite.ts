/**
 * La conduite avisée de l'ordinateur (règles 2 et suivantes).
 *
 * L'ancienne ne regardait que le coup à donner : la meilleure bête chargeait seule au premier round et mourait entourée.
 * Celle-ci pose trois questions de plus : que me coûtera la case d'arrivée, ne vaut-il pas mieux attendre, et ce sort
 * vaut-il son mana dans cette bataille-là ? Plus sensée, pas plus savante : elle ne lit rien de caché, ne prévoit pas
 * deux coups d'avance, et n'use aucun dé.
 *
 * Tout se compte en puissance de créatures : ce que l'on détruit chez l'autre, ce que l'on perd chez soi.
 */
import type { CombatAction, CombatState, CombatUnit, GameState, HeroInstance, HexCoord, SpellDef } from '../types.js';
import { activeAbilityOf, canUseAbility, creatureSpellPower, creatureSpellTargets, sweepTargets } from './abilities.js';
import { vaFlotter } from './actions.js';
import { averageDamage, damageValue, evaluateAbility, evaluateShots, unitPriority, type AttackPlan } from './ai.js';
import { creatureDef, spellDef } from './content.js';
import { degatsMoyens, killsFor, planDamage } from './damage.js';
import { allHexes, areAdjacent, hexDistance, hexEquals, hexKey, keyToHex, neighbors } from './hex.js';
import { reachMap } from './move.js';
import { prixDeLaRancon, refusDeFuir, refusDeRancon } from './placement.js';
import { SIEGE_GATE_ROW, SIEGE_WALL_COL, fortificationAt, fortificationUid, isFortification } from './siege.js';
import { canCastSpell, degatsDuSort, resistanceDe, selonLArt, spellPowerOf, spellTargets, type SpellSuggestion, type SpellTarget } from './spells.js';
import { FX, abilityOf, effectiveInitiative, effectiveSpeed, findEffect, franchit, hasEffect, heroOfSide, hexBlocked, isEngaged, livingUnits, muraillePercee, playerOfSide, sidePower, unitDef, tireurColle, unitHexes, unitMaxHp, unitValue, unitsAdjacent } from './units.js';

/** Réglages de la conduite, en pour cent sauf mention contraire. */
const CONDUITE = {
  /** Poids du danger à chaque round : on se tâte au début, puis il faut bien y aller. */
  prudence: [100, 60, 25, 0],
  /** Une charge sous les flèches ne se tâte pas : ce que l'avantage des tireurs d'en face retire de prudence. */
  presse: 70,
  /** Ce que vaut, pour un capitaine, d'aller déranger un tireur : part de ses tirs à venir. */
  deranger: 50,
  /** L'assiégé sort quand les tireurs d'en face pèsent plus que tant de fois les siens. */
  sortie: 2,
  /** Points de mana qu'un capitaine dépenserait pour détruire l'équivalent de son armée. */
  manaPourUneArmee: 600,
  /** Il fuit quand l'ennemi pèse plus que tant de fois ce qui lui reste. */
  perdu: 8,
} as const;

const PORTE: HexCoord = { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW };
const autre = (side: 0 | 1): 0 | 1 => (side === 0 ? 1 : 0);
const tireur = (combat: CombatState, u: CombatUnit): boolean => unitDef(u).shooter === true && u.shots > 0 && !hasEffect(u, FX.blind) && !isEngaged(combat, u);

/** Ce que `a` détruit chez `b` d'un coup moyen, de loin s'il le peut. */
function coup(combat: CombatState, a: CombatUnit, b: CombatUnit): number {
  return damageValue(combat, b, averageDamage(combat, a, b, { ranged: tireur(combat, a) }).damage);
}

/** Ce qu'une troupe peut espérer détruire en un round, contre la cible qui lui va le mieux. */
function rendement(combat: CombatState, u: CombatUnit): number {
  let max = 0;
  for (const e of livingUnits(combat, autre(u.side))) max = Math.max(max, coup(combat, u, e));
  return max;
}

/* ──────────────────────────────── Le danger ─────────────────────────────── */

interface Menace {
  de: CombatUnit;
  /** distance à laquelle il frappe au prochain passage */
  portee: number;
  /** ce qu'il nous prend, partagé entre ceux des nôtres qu'il peut aussi atteindre */
  prix: number;
  /** un rempart encore entier le tient de son côté */
  enferme: boolean;
  /** mais le pont-levis s'abaisse pour lui */
  sort: boolean;
}

/** Les ennemis de mêlée qui joueront avant que cette troupe ne rejoue. Les tireurs frappent partout : ils n'aident pas à choisir une case. */
function menaces(combat: CombatState, unit: CombatUnit): Menace[] {
  const aVenir = new Set(combat.order.slice(combat.activeIndex + 1));
  const initiative = effectiveInitiative(combat, unit);
  const allies = livingUnits(combat, unit.side).filter((a) => a.uid !== unit.uid);
  const clos = combat.siege && !muraillePercee(combat);
  const out: Menace[] = [];
  for (const e of livingUnits(combat, autre(unit.side))) {
    if (tireur(combat, e) || hasEffect(e, FX.blind)) continue;
    const passages = (aVenir.has(e.uid) ? 1 : 0) + (effectiveInitiative(combat, e) > initiative ? 1 : 0);
    if (passages === 0) continue;
    const portee = effectiveSpeed(combat, e) + 1;
    const autres = allies.filter((a) => distance(e, a.at) <= portee).length;
    out.push({ de: e, portee, prix: Math.floor((passages * coup(combat, e, unit)) / (1 + autres)), enferme: clos && !franchit(unitDef(e)), sort: !hexBlocked(combat, PORTE, e.side) });
  }
  return out;
}

function distance(u: CombatUnit, h: HexCoord): number {
  return Math.min(...unitHexes(u).map((x) => hexDistance(x, h)));
}

/** Ce que l'on risque de perdre à finir son tour ici ; jamais plus que la troupe elle-même. */
function danger(combat: CombatState, unit: CombatUnit, menacesIci: readonly Menace[], h: HexCoord, frappe?: { cible: CombatUnit; debout: number }): number {
  let total = 0;
  for (const m of menacesIci) {
    const derriere = m.enferme && h.col < SIEGE_WALL_COL !== m.de.at.col < SIEGE_WALL_COL && !(h.col === PORTE.col && m.de.at.col < SIEGE_WALL_COL);
    const loin = derriere ? (m.sort ? distance(m.de, PORTE) + hexDistance(PORTE, h) : Infinity) : distance(m.de, h);
    if (loin > m.portee) continue;
    total += frappe && frappe.cible.uid === m.de.uid ? Math.floor((m.prix * frappe.debout) / Math.max(1, m.de.count)) : m.prix;
  }
  return Math.min(total, unitValue(unit));
}

/** Ce que pèsent les tireurs d'un camp. */
const tirs = (combat: CombatState, side: 0 | 1): number => livingUnits(combat, side).filter((u) => tireur(combat, u)).reduce((n, u) => n + unitValue(u), 0);

/** Combien pèse le danger ce round-ci, en pour cent. */
function prudence(combat: CombatState, side: 0 | 1): number {
  const eux = tirs(combat, autre(side));
  const presse = eux === 0 ? 0 : Math.floor((CONDUITE.presse * eux) / (eux + tirs(combat, side)));
  const p = CONDUITE.prudence[Math.min(combat.round, CONDUITE.prudence.length) - 1] ?? 0;
  return Math.floor((p * (100 - presse)) / 100);
}

/* ──────────────────────────────── La mêlée ──────────────────────────────── */

function meilleurAssaut(combat: CombatState, unit: CombatUnit, menacesIci: readonly Menace[], poids: number): AttackPlan | null {
  if (hasEffect(unit, FX.blind)) return null;
  const portee = reachMap(combat, unit);
  let best: AttackPlan | null = null;
  for (const e of livingUnits(combat, autre(unit.side))) {
    const cases = new Map<number, HexCoord>();
    if (unitsAdjacent(unit, e)) cases.set(hexKey(unit.at), unit.at);
    for (const th of unitHexes(e)) for (const n of neighbors(th)) if (portee.has(hexKey(n))) cases.set(hexKey(n), n);
    /* Au contact, un tireur ne tire plus, ou plus qu'à moitié : le déranger vaut une part de ses flèches. */
    const derange = tireur(combat, e) ? Math.floor((rendement(combat, e) * CONDUITE.deranger) / 100) : 0;
    const riposte = averageDamage(combat, e, unit, { ranged: false, retaliation: true }).damage;
    for (const from of cases.values()) {
      const pas = portee.get(hexKey(from))?.cost ?? 0;
      const plan = planDamage(combat, unit, e, { ranged: false, fromHex: from, chargeHexes: pas });
      const inflige = degatsMoyens(plan);
      const debout = e.count - killsFor(e, inflige).kills;
      let score = damageValue(combat, e, inflige) + Math.floor(unitPriority(combat, e) / 25);
      const revers = abilityOf(unitDef(unit), 'sweep')?.bp ?? 0;
      if (revers > 0) for (const v of sweepTargets(combat, { ...unit, at: from }, e)) score += damageValue(combat, v, Math.floor((averageDamage(combat, unit, v, { ranged: false, fromHex: from }).damage * revers) / 10000));
      if (debout > 0) {
        score += derange;
        if (plan.retaliation) score -= damageValue(combat, unit, Math.floor((riposte * debout) / Math.max(1, e.count)));
      }
      score -= Math.floor((danger(combat, unit, menacesIci, from, { cible: e, debout }) * poids) / 100);
      /* À valeur égale, on ne court pas pour rien. */
      score -= pas;
      if (!best || score > best.score) {
        best = { score, action: hexEquals(from, unit.at) ? { kind: 'attack', unit: unit.uid, target: e.uid } : { kind: 'attack', unit: unit.uid, target: e.uid, from } };
      }
    }
  }
  return best;
}

/** Un pas de côté rend ses flèches à un tireur collé : la case d'où il tirera le mieux, parmi celles où nul ne le rattrape avant. */
function seDegager(combat: CombatState, unit: CombatUnit, menacesIci: readonly Menace[]): CombatAction | null {
  if (unit.shots <= 0) return null;
  const ennemis = livingUnits(combat, autre(unit.side));
  let choix: HexCoord | null = null;
  let mieux = 0;
  for (const clef of reachMap(combat, unit).keys()) {
    const la = { ...unit, at: keyToHex(clef) };
    if (ennemis.some((e) => unitsAdjacent(la, e)) || danger(combat, unit, menacesIci, la.at) > 0) continue;
    const gain = rendement(combat, la);
    if (gain > mieux) [choix, mieux] = [la.at, gain];
  }
  return choix && { kind: 'move', unit: unit.uid, to: choix };
}

/* ─────────────────────────────── La marche ──────────────────────────────── */

/** Pas à faire jusqu'à une case, obstacles compris, troupes oubliées : elles bougent, les murs non. */
function champDePas(combat: CombatState, vers: HexCoord, vol: boolean, side: 0 | 1): Map<number, number> {
  const pas = new Map<number, number>([[hexKey(vers), 0]]);
  if (vol) {
    for (const h of allHexes()) pas.set(hexKey(h), hexDistance(h, vers));
    return pas;
  }
  let front = [vers];
  for (let n = 1; front.length > 0; n++) {
    const suite: HexCoord[] = [];
    for (const h of front) {
      for (const v of neighbors(h)) {
        if (pas.has(hexKey(v)) || hexBlocked(combat, v, side)) continue;
        pas.set(hexKey(v), n);
        suite.push(v);
      }
    }
    front = suite;
  }
  return pas;
}

/** Sans rien à frapper : s'approcher tant que cela rapporte plus que cela n'expose, ou tenir sa place. */
function marcher(combat: CombatState, unit: CombatUnit, menacesIci: readonly Menace[], poids: number): CombatAction {
  const tenir: CombatAction = { kind: 'defend', unit: unit.uid };
  const vol = franchit(unitDef(unit));
  const vitesse = Math.max(1, effectiveSpeed(combat, unit));
  const d0 = champDePas(combat, unit.at, vol, unit.side);

  let but: { at: HexCoord; gain: number } | null = null;
  let mieux = 0;
  for (const e of livingUnits(combat, autre(unit.side))) {
    const loin = d0.get(hexKey(e.at));
    if (loin === undefined) continue;
    const gain = coup(combat, unit, e) + Math.floor(unitPriority(combat, e) / 25);
    const note = gain / Math.max(1, Math.ceil((loin - 1) / vitesse));
    if (note > mieux) [but, mieux] = [{ at: e.at, gain }, note];
  }
  if (!but) {
    /* Les murs tiennent encore : l'assaillant se masse devant la porte, l'assiégé ne bouge pas. */
    if (!combat.siege || unit.side === 1) return tenir;
    if (areAdjacent(unit.at, PORTE)) return { kind: 'attack', unit: unit.uid, target: fortificationUid(PORTE) };
    but = { at: PORTE, gain: rendement(combat, unit) };
  }
  /* L'assiégé attend dans sa cour, la tour tire. Mais il ne s'y laisse pas cribler : mieux vaut une sortie qu'une cible. */
  const dedans = combat.siege && unit.side === 1 && tirs(combat, 0) <= CONDUITE.sortie * tirs(combat, 1);

  const pas = champDePas(combat, but.at, vol, unit.side);
  /* Une cible déjà à portée du prochain bond ne gagne rien à être serrée de plus près. */
  const manque = (d: number): number => Math.max(0, d - 1 - vitesse);
  const ici = pas.get(hexKey(unit.at)) ?? 99;
  let choix: HexCoord | null = null;
  let score = -Math.floor((danger(combat, unit, menacesIci, unit.at) * poids) / 100);
  for (const clef of reachMap(combat, unit).keys()) {
    const h = keyToHex(clef);
    if (hexEquals(h, unit.at) || (dedans && h.col <= SIEGE_WALL_COL)) continue;
    const reste = pas.get(clef);
    if (reste === undefined) continue;
    const note = Math.floor(((manque(ici) - manque(reste)) * but.gain) / vitesse) - Math.floor((danger(combat, unit, menacesIci, h) * poids) / 100);
    if (note > score) [score, choix] = [note, h];
  }
  return choix ? { kind: 'move', unit: unit.uid, to: choix } : tenir;
}

/* ───────────────────────────────── Le sort ──────────────────────────────── */

/** Ce qu'un sort rapporte, en puissance détruite ou sauvée, sur la cible donnée. */
function valeurDuSort(state: GameState, combat: CombatState, side: 0 | 1, spell: SpellDef, target: SpellTarget, power: number, hero: HeroInstance | null): number {
  const touchees = spellTargets(combat, spell, side, target);
  const amis = touchees.filter((u) => u.side === side);
  const ennemis = touchees.filter((u) => u.side !== side);
  /* Une bataille se joue surtout sur les trois rounds à venir, et un charme encore actif ne se cumule pas : seuls comptent les rounds gagnés. */
  const rounds = (u: CombatUnit, effet: string, turns: number): number => Math.max(0, Math.min(3, turns) - (findEffect(u, effet)?.turnsLeft ?? 0));
  const pris = (u: CombatUnit): number => Math.max(...livingUnits(combat, autre(u.side)).map((e) => coup(combat, e, u)), 0);
  /* Une troupe qui résiste à la magie ne prend, en moyenne, que sa part. */
  const somme = (l: readonly CombatUnit[], f: (u: CombatUnit) => number): number =>
    l.reduce((n, u) => n + (u.side === side ? f(u) : Math.floor((f(u) * (10000 - resistanceDe(u))) / 10000)), 0);
  let total = 0;
  for (const e of spell.effects) {
    switch (e.kind) {
      case 'damage':
        total += somme(ennemis, (u) => damageValue(combat, u, degatsDuSort(state, combat, u, e.base + e.perMystique * power)));
        break;
      case 'heal': {
        const soin = selonLArt(hero, 'healBp', e.base + e.perMystique * power);
        total += somme(amis, (u) => {
          const pv = unitMaxHp(u);
          const manque = pv - u.topHp + (e.resurrect ? (u.startCount - u.count) * pv : 0);
          return Math.floor((Math.min(manque, soin) * unitDef(u).power) / pv);
        });
        break;
      }
      case 'buff':
      case 'debuff': {
        /* Un point d'attaque ou de défense déplace les coups de 4,5 % ; vitesse et initiative n'aident qu'à arriver. */
        const poids = e.stat === 'attack' || e.stat === 'defense' ? 45 : 20;
        const enJeu = e.stat === 'defense' ? pris : (u: CombatUnit): number => rendement(combat, u);
        total += Math.floor((somme(e.kind === 'buff' ? amis : ennemis, (u) => enJeu(u) * rounds(u, `sort:${spell.id}:${e.stat}`, e.turns)) * Math.abs(e.value) * poids) / 1000);
        break;
      }
      case 'shield':
        total += Math.floor((somme(amis, (u) => pris(u) * rounds(u, FX.shield, e.turns)) * e.bp) / 20000);
        break;
      case 'root':
        total += Math.floor(somme(ennemis, (u) => (tireur(combat, u) || isEngaged(combat, u) ? 0 : rendement(combat, u) * rounds(u, FX.root, e.turns))) / 2);
        break;
      case 'blind':
        /* Le premier coup reçu rend la vue : on n'y gagne guère qu'un passage. */
        total += Math.floor(somme(ennemis, (u) => (hasEffect(u, FX.blind) ? 0 : rendement(combat, u))) / 2);
        break;
      case 'summon':
        total += Math.floor((selonLArt(hero, 'summonBp', e.base + e.perMystique * power) * creatureDef(e.creature, combat).power * 7) / 10);
        break;
      default:
        break;
    }
  }
  return total;
}

/** Le sort qui vaut son mana, ou `null` : mieux vaut souvent garder le grimoire fermé et ses forces pour demain. */
export function sortUtile(state: GameState, combat: CombatState, side: 0 | 1): SpellSuggestion | null {
  const hero = heroOfSide(state, combat, side);
  if (!hero || hero.spells.length === 0) return null;
  const nous = sidePower(combat, side);
  const eux = sidePower(combat, autre(side));
  if (eux === 0) return null;
  /* À deux contre un, un point de mana coûte le double : la bataille se gagne sans lui. */
  const aisance = Math.max(100, Math.floor((nous * 100) / eux));
  let best: SpellSuggestion | null = null;
  let mieux = 0;
  for (const id of hero.spells) {
    const k = canCastSpell(state, combat, side, id);
    if (!k.ok || !k.spell) continue;
    const prix = Math.floor(((k.cout ?? k.spell.cost) * nous * aisance) / (CONDUITE.manaPourUneArmee * 100));
    for (const target of ciblesDuSort(combat, side, k.spell)) {
      const score = valeurDuSort(state, combat, side, k.spell, target, spellPowerOf(hero), hero);
      if (score - prix > mieux) [best, mieux] = [{ spell: id, target, score }, score - prix];
    }
  }
  return best;
}

/** Le sort d'une troupe : il ne coûte pas de mana, mais il prend la place de son coup. */
function sortDeTroupe(state: GameState, combat: CombatState, unit: CombatUnit): AttackPlan | null {
  const pouvoir = activeAbilityOf(unit);
  if (pouvoir?.kind !== 'caster' || !canUseAbility(combat, unit).ok) return null;
  const spell = spellDef(pouvoir.spell, combat)!;
  let best: AttackPlan | null = null;
  for (const u of creatureSpellTargets(combat, unit)) {
    const score = valeurDuSort(state, combat, unit.side, spell, u.uid, creatureSpellPower(unit, pouvoir.powerBp), null);
    if (score > (best?.score ?? 0)) best = { score, action: { kind: 'ability', unit: unit.uid, target: u.uid } };
  }
  return best;
}

function ciblesDuSort(combat: CombatState, side: 0 | 1, spell: SpellDef): SpellTarget[] {
  switch (spell.target) {
    case 'ally_stack':
      return livingUnits(combat, side).map((u) => u.uid);
    case 'enemy_stack':
    case 'any_stack':
      return livingUnits(combat, autre(side)).map((u) => u.uid);
    case 'line':
    case 'hex':
      return livingUnits(combat, autre(side)).map((u) => u.at);
    default:
      return [undefined];
  }
}

/* ──────────────────────────────── La fuite ──────────────────────────────── */

/**
 * Sauver ses trésors quand tout est perdu. Pour un joueur dont on joue la bataille, toujours ; chez l'ordinateur, seuls
 * les capitaines plus savants que vaillants : les autres tombent avec leurs hommes, et le vainqueur garde du butin.
 */
function doitFuir(state: GameState, combat: CombatState, side: 0 | 1): boolean {
  if (combat.round < 2 || refusDeFuir(state, combat, side) !== null) return false;
  if (sidePower(combat, side) * CONDUITE.perdu >= sidePower(combat, autre(side))) return false;
  const joueur = playerOfSide(combat, side);
  if (joueur && state.players[joueur]?.kind === 'humain') return true;
  const h = heroOfSide(state, combat, side)!;
  return h.mystique + h.savoir > h.vaillance + h.garde;
}

/** Racheter son armée, tant que le coffre s'en remet : au plus le tiers. */
function vautRancon(state: GameState, combat: CombatState, side: 0 | 1): boolean {
  if (refusDeRancon(state, combat, side) !== null) return false;
  const joueur = state.players[playerOfSide(combat, side)!]!;
  return joueur.kind !== 'humain' && prixDeLaRancon(combat, side) * 3 <= joueur.resources.ecus;
}

/* ─────────────────────────────── Le choix ───────────────────────────────── */

export function choisirAvise(state: GameState, combat: CombatState, unit: CombatUnit): CombatAction {
  if (doitFuir(state, combat, unit.side)) return vautRancon(state, combat, unit.side) ? { kind: 'ransom' } : { kind: 'flee' };
  const sort = sortUtile(state, combat, unit.side);
  if (sort) return { kind: 'cast', spell: sort.spell, target: sort.target };
  if (hasEffect(unit, FX.blind)) return { kind: 'defend', unit: unit.uid };

  const poids = prudence(combat, unit.side);
  const dangers = menaces(combat, unit);
  const assaut = meilleurAssaut(combat, unit, dangers, poids);
  // Une pile qui va flotter perd sa capacité au moment d'agir : la proposer serait refusé.
  const capacite = vaFlotter(state, unit) ? null : (sortDeTroupe(state, combat, unit) ?? evaluateAbility(combat, unit));
  let best: AttackPlan | null = null;
  for (const c of [evaluateShots(combat, unit), assaut, capacite]) if (c && c.score > 0 && (!best || c.score > best.score)) best = c;
  if (best) return best.action;
  /* Collé par plus fort que lui, un tireur recule s'il le peut, et cogne sinon : se couvrir en attendant ne lui rend pas ses flèches. */
  if (tireurColle(combat, unit)) {
    const issue = seDegager(combat, unit, dangers) ?? assaut?.action;
    if (issue) return issue;
  }

  /* Rien de bon à prendre : laisser venir, et frapper après tout le monde. */
  if (!unit.hasWaited && poids > 0 && (assaut || dangers.length > 0)) return { kind: 'wait', unit: unit.uid };
  const enBreche = combat.siege && unit.side === 0 ? ouvrageAuContact(combat, unit) : null;
  if (enBreche) return { kind: 'attack', unit: unit.uid, target: enBreche };
  return marcher(combat, unit, dangers, poids);
}

/** Un ouvrage encore debout à portée de bras, la porte d'abord. */
function ouvrageAuContact(combat: CombatState, unit: CombatUnit): string | null {
  const porte = fortificationAt(combat, PORTE);
  if (porte && porte.state !== 2 && areAdjacent(unit.at, PORTE)) return fortificationUid(PORTE);
  if (!porte || porte.state === 2) return null;
  const mur = combat.obstacles.find((o) => isFortification(o) && o.state !== 2 && areAdjacent(unit.at, o.at));
  return mur ? fortificationUid(mur.at) : null;
}

