/**
 * Longueurs d'onde du bruit, en cases : celles de la carte d'origine × 1,42, pour que les accidents de
 * terrain gardent leur taille au sol. Les amplitudes ne changent pas.
 */
import type { Octave } from '../noise.js';

export { fractalNoise } from '../noise.js';

/** Relief, en mètres. */
export const RELIEF_OCTAVES: readonly Octave[] = [
  { cell: 55, amp: 74 },
  { cell: 21, amp: 44 },
  { cell: 7, amp: 25 },
  { cell: 3, amp: 10 },
];

/** Humidité, en centièmes. */
export const MOISTURE_OCTAVES: readonly Octave[] = [
  { cell: 37, amp: 60 },
  { cell: 13, amp: 26 },
  { cell: 6, amp: 12 },
  { cell: 3, amp: 5 },
];

/** Couvert forestier, en centièmes. */
export const CANOPY_OCTAVES: readonly Octave[] = [
  { cell: 27, amp: 64 },
  { cell: 11, amp: 28 },
  { cell: 4, amp: 12 },
  { cell: 3, amp: 5 },
];
