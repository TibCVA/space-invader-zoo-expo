/**
 * La carte d'une soirée : le pays entre Arconsat, Viscomtat et Cervières, 97 × 83 cases, pour deux ou trois maisons.
 *
 * C'est un morceau de la première carte, à son échelle : sur la grande, les mêmes trois capitales sont à une semaine
 * l'une de l'autre et ne tiennent pas dans quatre-vingts cases. Le pays est vrai, le bord est refermé, et les
 * trois maisons y trouvent la même chose à la même distance.
 */
import { CELL_CACHE, CELL_BUILDABLE, CELL_ROAD, type MapObject, type WorldMap } from '@auvergne/engine';
import { jeterLesPonts, rendreLesCours } from '../aerer.js';
import { anchorList } from '../anchors.js';
import { buildTerrain } from '../build.js';
import { tracerEmbranchements } from '../embranchements.js';
import { CELLS, COLS, ROWS, T, idx } from '../grid.js';
import type { ObjectContext } from '../objects.js';
import { START_POSITIONS as PAYS } from '../starts.js';
import { FENETRE, atteintes, dansLaFenetre, fermerLeBord, scellerLesPoches } from './fenetre.js';
import { lieuxDeLaSoiree } from './lieux.js';
import { decouper, type Maison } from './starts.js';

export { START_KEYS, START_POSITIONS } from './starts.js';

export const MAP_VERSION = '6.0.0-soiree';

/** Une route qui ne menait que hors de la fenêtre s'arrêterait net contre un rocher : on la rend à l'herbe, jusqu'au premier carrefour ou à la première porte. */
function rentrerLesRoutes(ctx: ObjectContext, lieux: readonly MapObject[], bord: Uint8Array): void {
  const garder = new Uint8Array(CELLS);
  for (const o of lieux)
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) garder[idx(o.entrance.col + dc, o.entrance.row + dr)] = 1;
  const voie = (i: number): boolean => ctx.terrain[i] === T.route || ctx.terrain[i] === T.chemin;
  const TOUR = [-COLS, -COLS + 1, 1, COLS + 1, COLS, COLS - 1, -1, -COLS - 1];
  /** Combien de bouts de route partent de cette case : à un seul, c'est une impasse. */
  const branches = (i: number): number => TOUR.filter((d, k) => voie(i + d) && !voie(i + TOUR[(k + 7) % 8]!)).length;
  const file: number[] = [];
  for (let i = COLS; i < CELLS - COLS; i++) if (voie(i) && TOUR.some((d) => bord[i + d] === 1)) file.push(i);
  for (const i of file) {
    if (!voie(i) || garder[i] === 1 || branches(i) > 1) continue;
    ctx.terrain[i] = T.foret;
    ctx.flags[i] = (ctx.flags[i]! | CELL_CACHE) & ~(CELL_ROAD | CELL_BUILDABLE);
    for (const d of TOUR) if (voie(i + d) && dansLaFenetre((i + d) % COLS, Math.trunc((i + d) / COLS))) file.push(i + d);
  }
}

function decoupe<T extends Uint8Array | Uint16Array | Int16Array>(champ: T): T {
  const out = new (champ.constructor as new (n: number) => T)(FENETRE.cols * FENETRE.rows);
  for (let row = 0; row < FENETRE.rows; row++) {
    const debut = idx(FENETRE.col, FENETRE.row + row);
    out.set(champ.subarray(debut, debut + FENETRE.cols), row * FENETRE.cols);
  }
  return out;
}

interface Bati {
  monde: WorldMap;
  richesse: Record<Maison, number>;
}

/** `aere` : la carte 9, où les lieux s'écartent ; sans lui, la carte 6 au bit près. */
function batir(graine: number, aere: boolean): Bati {
  const base = buildTerrain();
  const ctx: ObjectContext = {
    terrain: base.terrain.slice(),
    flags: base.flags.slice(),
    elevation: base.elevation.slice(),
    slope: base.slope.slice(),
    region: base.region.slice(),
  };
  if (aere) jeterLesPonts({ cols: COLS, rows: ROWS, ...ctx });
  const bord = fermerLeBord(ctx);
  const vu = atteintes(ctx, PAYS.arconsat.at);
  scellerLesPoches(ctx, vu);
  const { lieux, richesse } = lieuxDeLaSoiree(ctx, vu, graine, aere);

  for (let i = 0; i < CELLS; i++) {
    if (dansLaFenetre(i % COLS, Math.trunc(i / COLS))) continue;
    ctx.terrain[i] = T.falaise;
    ctx.flags[i] = 0;
  }
  rentrerLesRoutes(ctx, lieux, bord);
  if (aere) rendreLesCours({ cols: COLS, rows: ROWS, ...ctx }, lieux);
  tracerEmbranchements(ctx.terrain, ctx.flags, lieux);

  const objects = lieux.map((o) => ({ ...o, at: decouper(o.at), entrance: decouper(o.entrance), footprint: o.footprint.map(decouper) }));
  const { cols, rows } = FENETRE;
  const objectAt = new Uint32Array(cols * rows);
  objects.forEach((o, k) => {
    for (const f of o.footprint) objectAt[f.row * cols + f.col] = k + 1;
  });
  const monde: WorldMap = {
    version: MAP_VERSION,
    cols,
    rows,
    terrain: decoupe(ctx.terrain),
    region: decoupe(ctx.region),
    elevation: decoupe(ctx.elevation),
    slope: decoupe(ctx.slope),
    flags: decoupe(ctx.flags),
    objectAt,
    objects,
    anchors: anchorList().filter((a) => dansLaFenetre(a.col, a.row)).map((a) => ({ ...a, ...decouper(a) })),
  };
  return { monde, richesse };
}

const cache = new Map<string, Bati>();
/** Mondes gardés : la partie en cours et quelques rejeux. */
const CACHE_MAX = 4;

export function bati(graine: number, aere = false): Bati {
  const clef = `${graine >>> 0}${aere ? ' aérée' : ''}`;
  let b = cache.get(clef);
  if (!b) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    b = batir(graine >>> 0, aere);
    cache.set(clef, b);
  }
  return b;
}

export const buildWorld = (graine: number): WorldMap => bati(graine).monde;

/** Ce que chaque maison peut prendre en une semaine de marche, en écus. */
export const startEconomy = (graine: number): Record<Maison, number> => bati(graine).richesse;
