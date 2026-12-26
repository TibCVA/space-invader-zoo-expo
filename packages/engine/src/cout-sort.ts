/** Le prix d'un sort pour un héros : la même règle sur la carte, au combat et dans le grimoire. */
import type { HeroSpecialty } from './types.js';

export function coutDuSort(spec: HeroSpecialty | undefined, spell: { id: string; school: string; cost: number }): number {
  const bp = (spec?.kind === 'spell' && spec.spell === spell.id) || (spec?.kind === 'school' && spec.school === spell.school) ? spec.costBp : 10000;
  return bp === 10000 ? spell.cost : Math.max(1, Math.trunc((spell.cost * bp) / 10000));
}
