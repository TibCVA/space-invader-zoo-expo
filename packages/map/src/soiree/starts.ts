/** Les trois maisons d'une soirée, et le bourg qui pousse à côté de chacune. */
import type { MapCoord, RegionId, StartKey, StartPosition, TownUid } from '@auvergne/engine';
import { START_POSITIONS as PAYS } from '../starts.js';
import { FENETRE } from './fenetre.js';

/** De la grille de la première carte à celle de la soirée. */
export const decouper = (at: MapCoord): MapCoord => ({ col: at.col - FENETRE.col, row: at.row - FENETRE.row });

export const START_KEYS = ['arconsat', 'viscomtat', 'cervieres'] as const satisfies readonly StartKey[];
export type Maison = (typeof START_KEYS)[number];

export const START_POSITIONS = Object.fromEntries(START_KEYS.map((k) => [k, { ...PAYS[k], at: decouper(PAYS[k].at) }])) as Record<StartKey, StartPosition>;

/** Les deux bourgs que la première carte n'a pas ; Chabreloche sert déjà Arconsat. */
export const BOURGS: readonly { townUid: TownUid; name: string; at: MapCoord; region: RegionId; vocation: string }[] = [
  { townUid: 'T_cornillon', name: 'Cornillon', at: { col: 38, row: 61 }, region: 'futaies_viscomtat', vocation: 'bois de charpente et charbon' },
  { townUid: 'T_les_salles', name: 'Les Salles', at: { col: 106, row: 50 }, region: 'chatellenie_cervieres', vocation: 'halles et octroi du fil d’or' },
];
