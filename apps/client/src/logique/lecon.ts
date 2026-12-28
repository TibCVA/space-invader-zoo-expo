/** Ce que Mimi dit pendant le siège d'ouverture : une chose à la fois, au moment où elle sert. */
import { SPELLS } from '@auvergne/content';
import { unitDef, type CombatState } from '@auvergne/engine';

export type Lecon = 'ranger' | 'sort' | 'catapulte' | 'breche' | 'charge';

/** Le sort que Mimi conseille : celui qui fait le plus de bruit. */
export const SORT_CONSEILLE = 'braises_4';

export const MOTS: Readonly<Record<Lecon, string>> = {
  ranger: 'Agathe a fermé à clef. Glissez vos troupes sur les cases claires : les arbalétriers derrière, les costauds devant. Et tout le monde met une veste.',
  sort: `Un sort par round, en plus du reste. Ouvrez le livre, et lancez « ${SPELLS[SORT_CONSEILLE]!.name} » sur ses tireurs. Ensuite, votre troupe joue quand même.`,
  catapulte: 'La catapulte tire toute seule. Avec « Viser », vous choisissez son mur. La porte, c’est plus poli : c’est par là qu’on entre.',
  breche: 'Une brèche ! Tout le monde dedans, les sangliers d’abord. Ils adorent les portes ouvertes.',
  charge: 'Ils ne sont plus qu’une poignée. Finissez, mes grands : on passe à table à midi.',
};

const vie = (c: CombatState, compte: (u: CombatState['units'][number]) => number): number => c.units.reduce((n, u) => n + (u.side === 1 && u.slot >= 0 ? compte(u) * unitDef(u).hp : 0), 0);

export function leconDuMoment(c: CombatState): Lecon | null {
  if (c.finished) return null;
  if (c.placement) return 'ranger';
  if (vie(c, (u) => (u.alive ? u.count : 0)) < 0.35 * vie(c, (u) => u.startCount)) return 'charge';
  if (c.round <= 1 && !c.log.some((l) => l.kind === 'sort')) return 'sort';
  return c.obstacles.some((o) => (o.kind === 'mur' || o.kind === 'porte') && o.state === 2) ? 'breche' : 'catapulte';
}
