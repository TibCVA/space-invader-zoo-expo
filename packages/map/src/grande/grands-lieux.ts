/**
 * Les grands lieux du bout du pays : ce qu'on vient chercher quand on a une armée et plus rien à craindre chez soi.
 * Deux par quart de la carte, à quatre jours de marche au moins de toute capitale, chacun à son vrai lieu-dit. Le
 * lieu est vrai ; ce qu'on y garde est pour rire.
 */
import type { ArmyStack, MapCoord } from '@auvergne/engine';

const c = (col: number, row: number): MapCoord => ({ col, row });

/** Six troupes mêlées, sur le modèle de la garde du Trésor : griffons et vouivres, chevaliers et colosses, hardes. */
const hote = (t7: readonly [number, number], t6: readonly [number, number], t5: readonly [number, number]): ArmyStack[] => [
  { creature: 'granit_t7', count: t7[0] },
  { creature: 'ermitage_t7', count: t7[1] },
  { creature: 'granit_t6', count: t6[0] },
  { creature: 'ermitage_t6', count: t6[1] },
  { creature: 'granit_t5', count: t5[0] },
  { creature: 'ermitage_t5', count: t5[1] },
];

interface GrandRepaire {
  at: MapCoord;
  name: string;
  ecus: number;
  garde: ArmyStack[];
}

/** Quatre grands repaires : quarante, cinquante-cinq, soixante-quinze et quatre-vingt-quinze mille de garde. */
export const GRANDS_REPAIRES: readonly GrandRepaire[] = [
  { at: c(156, 2), name: 'Le Bas de laine de Mont Pétré', ecus: 12000, garde: hote([1, 1], [3, 3], [6, 6]) },
  { at: c(59, 175), name: 'La Cave à fourmes de Lavort', ecus: 14500, garde: hote([1, 2], [4, 4], [7, 8]) },
  { at: c(6, 257), name: 'La Grande Marmite de Malaleuge', ecus: 17000, garde: hote([2, 2], [6, 5], [10, 10]) },
  { at: c(157, 207), name: 'La Caisse noire des Yvernaux', ecus: 20000, garde: hote([3, 3], [6, 7], [11, 11]) },
];

interface GrandeDemeure {
  at: MapCoord;
  creature: string;
  /** Le complément de nom : le vrai lieu-dit. */
  lieu: string;
}

/** Quatre demeures des deux derniers rangs, qu'on ne trouve nulle part ailleurs sur la carte. */
export const GRANDES_DEMEURES: readonly GrandeDemeure[] = [
  { at: c(146, 2), creature: 'granit_t6', lieu: 'de Chabaud' },
  { at: c(69, 174), creature: 'granit_t7', lieu: 'de la Forêt de la Bourletie' },
  { at: c(3, 198), creature: 'ermitage_t7', lieu: 'de Couzon' },
  { at: c(157, 247), creature: 'ermitage_t6', lieu: 'de la Loge Neuve' },
];
/** Leur garde, de tant à tant. */
export const FORCE_GRANDE_DEMEURE = [18000, 28000] as const;
