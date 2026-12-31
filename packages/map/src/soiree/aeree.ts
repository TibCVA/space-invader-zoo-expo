/** La carte d'une soirée, où les lieux ne se serrent plus. La carte 6 reste telle quelle pour les parties qui s'y jouent. */
import type { WorldMap } from '@auvergne/engine';
import { bati } from './index.js';
import type { Maison } from './starts.js';

export { START_KEYS, START_POSITIONS } from './index.js';

export const MAP_VERSION = '9.0.0-soiree';

export const buildWorld = (graine: number): WorldMap => ({ ...bati(graine, true).monde, version: MAP_VERSION });
export const startEconomy = (graine: number): Record<Maison, number> => bati(graine, true).richesse;
