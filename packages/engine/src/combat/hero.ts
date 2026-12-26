/**
 * Contribution d'un héros au combat : caractéristiques primaires, compétences
 * secondaires et artefacts, agrégées en un seul objet entier.
 *
 * Le combat ne dépend pas de `world/heroStats` : il lit l'instance de héros
 * telle qu'elle est stockée dans l'état (déjà à jour) et y ajoute les effets
 * de compétences et d'artefacts fournis par le pont de contenu.
 */

import type { CampDeCombat, HeroInstance, HeroSpecialty, SkillEffect, SkillId } from '../types.js';
import { artifactDef, heroDef, skillEffects } from './content.js';

/** Les champs en `Bp` sont des écarts : 600 vaut « six pour cent de plus ». */
export interface HeroCombatBonuses {
  /** ajouté à l'attaque de chaque pile alliée */
  attack: number;
  /** ajouté à la défense de chaque pile alliée */
  defense: number;
  mystique: number;
  savoir: number;
  morale: number;
  fortune: number;
  spellPowerBp: number;
  firstStrikeBp: number;
  defenseBp: number;
  healBp: number;
  siegeDamageBp: number;
  resistBp: number;
  flankBp: number;
  summonBp: number;
  /** rangées de déploiement supplémentaires (compétence Tactique) */
  tacticsRows: number;
  /** troupe favorite du capitaine */
  favori: CampDeCombat['favori'];
}

export function emptyHeroBonuses(): HeroCombatBonuses {
  return {
    attack: 0,
    defense: 0,
    mystique: 0,
    savoir: 0,
    morale: 0,
    fortune: 0,
    spellPowerBp: 0,
    firstStrikeBp: 0,
    defenseBp: 0,
    healBp: 0,
    siegeDamageBp: 0,
    resistBp: 0,
    flankBp: 0,
    summonBp: 0,
    tacticsRows: 0,
    favori: null,
  };
}

function applyEffect(out: HeroCombatBonuses, e: SkillEffect): void {
  switch (e.kind) {
    case 'morale':
      out.morale += e.value;
      break;
    case 'fortune':
      out.fortune += e.value;
      break;
    case 'spell_power_bp':
      out.spellPowerBp += e.bp - 10000;
      break;
    case 'first_strike_bp':
      out.firstStrikeBp += e.bp - 10000;
      break;
    case 'defense_bp':
      out.defenseBp += e.bp - 10000;
      break;
    case 'heal_bp':
      out.healBp += e.bp - 10000;
      break;
    case 'siege_damage_bp':
      out.siegeDamageBp += e.bp - 10000;
      break;
    case 'resist_bp':
      out.resistBp += e.bp;
      break;
    case 'flank_bp':
      out.flankBp += e.bp - 10000;
      break;
    case 'summon_bp':
      out.summonBp += e.bp - 10000;
      break;
    case 'tactics_rows':
      out.tacticsRows += e.value;
      break;
    default:
      break;
  }
}

/** Une spécialité de créature plafonne à moitié en plus : le héros aide, il ne remplace pas l'armée. */
export const FAVORI_MAX_BP = 5000;

/**
 * Une compétence dont le héros a fait sa spécialité porte cinq pour cent de
 * plus par niveau. Les effets entiers (moral, mana) gagnent un point au
 * cinquième niveau : on ne coupe pas un point de moral en vingt.
 */
export function effetsDeSpecialiste(spec: HeroSpecialty | undefined, skill: SkillId, niveau: number, effets: readonly SkillEffect[]): SkillEffect[] {
  if (spec?.kind !== 'skill' || spec.skill !== skill) return effets.slice();
  const pour100 = 100 + 5 * Math.max(0, niveau);
  return effets.map((e): SkillEffect => {
    if (e.kind === 'resist_bp') return { ...e, bp: Math.trunc((e.bp * pour100) / 100) };
    if ('bp' in e) return { ...e, bp: 10000 + Math.trunc(((e.bp - 10000) * pour100) / 100) };
    if (e.kind === 'morale' || e.kind === 'mana_regen') return { ...e, value: e.value + (niveau >= 5 ? 1 : 0) };
    return { ...e };
  });
}

/**
 * Agrège la contribution complète d'un héros. Retourne des bonus nuls si le
 * camp n'a pas de héros (garde neutre, garnison sans capitaine).
 */
export function heroCombatBonuses(hero: HeroInstance | null): HeroCombatBonuses {
  const out = emptyHeroBonuses();
  if (!hero) return out;
  out.attack = hero.vaillance;
  out.defense = hero.garde;
  out.mystique = hero.mystique;
  out.savoir = hero.savoir;

  const spec = heroDef(hero.def)?.specialty;
  for (const s of hero.skills) {
    for (const e of effetsDeSpecialiste(spec, s.skill, hero.level, skillEffects(s.skill, s.rank))) applyEffect(out, e);
  }
  if (spec?.kind === 'creature') out.favori = { creature: spec.creature, bp: Math.min(FAVORI_MAX_BP, spec.perLevelBp * hero.level) };
  if (spec?.kind === 'siege') out.siegeDamageBp += spec.bp - 10000;

  const worn: string[] = [];
  for (const key of Object.keys(hero.artifacts)) {
    const id = hero.artifacts[key as keyof typeof hero.artifacts];
    if (id) worn.push(id);
  }
  for (const id of worn) {
    const def = artifactDef(id);
    if (!def) continue;
    for (const e of def.effects) applyEffect(out, e);
    if (def.primary) {
      out.attack += def.primary.vaillance ?? 0;
      out.defense += def.primary.garde ?? 0;
      out.mystique += def.primary.mystique ?? 0;
      out.savoir += def.primary.savoir ?? 0;
    }
  }

  if (out.morale > 3) out.morale = 3;
  if (out.morale < -3) out.morale = -3;
  if (out.fortune > 3) out.fortune = 3;
  if (out.fortune < -3) out.fortune = -3;
  return out;
}

/**
 * Le relevé d'un camp, figé à l'ouverture du combat. `humeur` : moral et fortune lus sur la fiche du
 * héros ; `effets` : ce que le combat ne sait pas lire seul, parures complètes et semaine en cours.
 */
export function campDeCombat(hero: HeroInstance | null, humeur?: { moral: number; fortune: number }, effets: readonly SkillEffect[] = []): CampDeCombat {
  const b = heroCombatBonuses(hero);
  for (const e of effets) applyEffect(b, e);
  return {
    assautBp: b.firstStrikeBp,
    defenseBp: b.defenseBp,
    flancBp: b.flankBp,
    siegeBp: b.siegeDamageBp,
    soinBp: b.healBp,
    favori: b.favori,
    moral: humeur?.moral ?? b.morale,
    fortune: humeur?.fortune ?? b.fortune,
  };
}

/** Rangées de déploiement : 2 par défaut, 3 avec la Tactique. */
export function deploymentRows(bonuses: HeroCombatBonuses, hero: HeroInstance | null): number {
  let rows = 2 + bonuses.tacticsRows;
  if (bonuses.tacticsRows === 0 && hero) {
    // Repli si le contenu des compétences n'est pas branché : on lit le rang.
    for (const s of hero.skills) {
      if (s.skill === 'tactique') rows = 2 + (s.rank >= 2 ? 1 : 0);
    }
  }
  return Math.max(2, Math.min(4, rows));
}
