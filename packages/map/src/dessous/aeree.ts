/**
 * La carte du jour : le même pays à deux étages, où les lieux ne se serrent plus.
 *
 * La carte 7 reste telle quelle pour les parties qui s'y jouent ; ici, avant l'équilibrage, les lieux trop proches
 * s'écartent de quelques cases (`aerer.ts`). Un château garde quatre cases libres autour de ses murs.
 */
import type { WorldMap } from '@auvergne/engine';
import { startEconomy as economie } from '../grande/build.js';
import { RESERVES, monde } from './index.js';

export { COLS, DESSOUS, ROWS, START_KEYS, START_POSITIONS, START_SETS } from './index.js';

export const MAP_VERSION = '8.0.0-dessous';

export const buildWorld = (graine: number): WorldMap => ({ ...monde(graine, true), version: MAP_VERSION });
export const startEconomy = (graine: number): ReturnType<typeof economie> => economie(graine, true, RESERVES);
