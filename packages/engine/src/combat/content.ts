/**
 * Pont vers les données de contenu.
 *
 * `packages/engine` est une bibliothèque pure : elle ne peut pas importer
 * `@auvergne/content` (c'est le contenu qui dépend du moteur). L'intégrateur
 * branche donc les données une fois pour toutes au démarrage :
 *
 * ```ts
 * import { CREATURES, SPELLS, SKILLS, ARTIFACTS } from '@auvergne/content';
 * setCombatContent({
 *   creature: (id) => CREATURES[id],
 *   spell:    (id) => SPELLS[id],
 *   skill:    (id) => SKILLS[id],
 *   artifact: (id) => ARTIFACTS[id],
 * });
 * ```
 *
 * Tant que rien n'est branché, le combat utilise la table de repli
 * `creatures.ts` (statistiques de prototype du document maître) : le moteur
 * reste testable et simulable seul, sans jamais dépendre du contenu.
 */

import type {
  ArtifactDef,
  ArtifactId,
  CreatureDef,
  CreatureId,
  HeroDef,
  HeroId,
  SkillDef,
  SkillEffect,
  SkillId,
  SkillRank,
  SpellDef,
  SpellId,
} from '../types.js';
import { regles } from '../core/regles.js';
import { FALLBACK_CREATURES } from './creatures.js';

export interface CombatContentProvider {
  creature(id: CreatureId): CreatureDef | undefined;
  spell?(id: SpellId): SpellDef | undefined;
  skill?(id: SkillId): SkillDef | undefined;
  artifact?(id: ArtifactId): ArtifactDef | undefined;
  hero?(id: HeroId): HeroDef | undefined;
}

let provider: CombatContentProvider | null = null;

/** Branche les données de contenu. Appelé une fois au démarrage. */
export function setCombatContent(p: CombatContentProvider | null): void {
  provider = p;
}

/** Vrai si un fournisseur de contenu est branché. */
export function hasCombatContent(): boolean {
  return provider !== null;
}

/** À qui l'on demande ses règles : une partie, une bataille, une troupe ; rien, et ce sont les règles 1. */
export interface SelonRegles {
  regles?: number;
}

/** Fiches retouchées, gardées par fiche d'origine : `creatureDef` est appelée des milliers de fois par bataille. */
const retouchees = new WeakMap<object, Map<number, unknown>>();
function retouche<T extends object>(fiche: T, numero: number, faire: () => T): T {
  let l = retouchees.get(fiche);
  if (!l) retouchees.set(fiche, (l = new Map()));
  let r = l.get(numero) as T | undefined;
  if (!r) l.set(numero, (r = faire()));
  return r;
}

/**
 * Définition d'une créature. Lève une erreur en français si l'identifiant est
 * inconnu du contenu **et** de la table de repli : un combat ne doit jamais
 * démarrer sur une pile fantôme.
 */
export function creatureDef(id: CreatureId, de: SelonRegles = {}): CreatureDef {
  const def = tryCreatureDef(id, de);
  if (def) return def;
  throw new Error(`Créature inconnue dans le combat : « ${id} ».`);
}

/** Définition d'une créature selon les règles de la partie, ou `null` si elle est inconnue. */
export function tryCreatureDef(id: CreatureId, de: SelonRegles = {}): CreatureDef | null {
  const def = provider?.creature(id) ?? FALLBACK_CREATURES[id];
  if (!def) return null;
  const r = regles(de);
  const change = r.creatures[id];
  if (!change) return def;
  return retouche(def, r.numero, () => {
    const neuves = change.abilities ?? [];
    return { ...def, ...change, abilities: [...def.abilities.map((a) => neuves.find((n) => n.kind === a.kind) ?? a), ...neuves.filter((n) => !def.abilities.some((a) => a.kind === n.kind))] };
  });
}

/** Définition d'un sort selon les règles de la partie, ou `null` si le contenu n'est pas branché. */
export function spellDef(id: SpellId, de: SelonRegles = {}): SpellDef | null {
  const def = provider?.spell?.(id);
  if (!def) return null;
  const r = regles(de);
  const force = r.sorts[id];
  if (!force) return def;
  const [base, perMystique] = force;
  return retouche(def, r.numero, () => ({ ...def, effects: def.effects.map((e) => (e.kind === 'damage' || e.kind === 'heal' ? { ...e, base, perMystique } : e)) }));
}

/** Définition d'un artefact, ou `null`. */
export function artifactDef(id: ArtifactId): ArtifactDef | null {
  return provider?.artifact?.(id) ?? null;
}

/**
 * Effets d'une compétence au rang atteint. Convention : chaque rang décrit la
 * **totalité** de ses effets (ils ne se cumulent pas entre rangs).
 * Retourne un tableau vide si le contenu n'est pas branché.
 */
export function skillEffects(id: SkillId, rank: SkillRank): SkillEffect[] {
  const def = provider?.skill?.(id);
  if (!def) return [];
  return def.effects[rank - 1] ?? [];
}

/** Définition d'un héros, ou `null` si le contenu n'est pas branché. */
export function heroDef(id: HeroId): HeroDef | null {
  return provider?.hero?.(id) ?? null;
}
