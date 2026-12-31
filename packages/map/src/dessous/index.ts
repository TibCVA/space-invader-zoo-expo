/**
 * La carte à deux étages : la grande carte, intacte, et le Pays d'En-Bas, sous elle.
 *
 * Le pays est celui de la grande carte, case pour case ; on n'y ajoute que six descentes. Le dessous a sa forme fixe, et
 * ses trésors suivent la graine. Les deux étages vivent dans une même grille (`grille.ts`) : aucun chemin ne les relie,
 * on passe par une descente ou l'on ne passe pas.
 */
import { createRng, nextInt, type MapCoord, type MapObject, type WorldMap } from '@auvergne/engine';
import { aerer } from '../aerer.js';
import { buildTerrain, buildWorld as leHaut, buildWorldAere, startEconomy } from '../grande/build.js';
import { tracerEmbranchements } from '../grande/embranchements.js';
import { CELLS, T, idx } from '../grande/grid.js';
import { cleEspacement, type ObjectContext } from '../grande/objects.js';
import { bande } from './betes.js';
import { DESCENTES } from './contrees.js';
import { creuser, type Fosse } from './creuser.js';
import { COLS, DESSOUS, FOND, ROWS, SURFACE } from './grille.js';
import { FORCE_DESCENTE, peupler } from './lieux.js';

export { START_KEYS, START_POSITIONS, START_SETS } from '../grande/starts.js';
export { COLS, DESSOUS, ROWS, startEconomy };

export const MAP_VERSION = '7.0.0-dessous';

let fosse: Fosse | null = null;
/** La forme du dessous ne dépend pas de la graine : on ne creuse qu'une fois. */
export const laFosse = (): Fosse => (fosse ??= creuser());

const enBas = (c: MapCoord): MapCoord => ({ col: c.col, row: c.row + DESSOUS });

/** La place d'une descente, tenue avant le semis pour que les autres lieux s'en écartent. */
const reserve = (at: MapCoord, k: number): MapObject => ({ uid: `R_${k}`, kind: 'obstacle', at, footprint: [at], entrance: at, owner: null, data: { portail: true } });
/** La place des descentes, retenue avant que rien ne se sème. */
export const RESERVES: readonly MapObject[] = DESCENTES.map((d, k) => reserve({ col: d.la[0], row: d.la[1] }, k));

/** Les descentes, côté pays : là où elles sont écrites, ou à la première case libre autour. */
function descentes(haut: WorldMap, graine: number, air: number): MapObject[] {
  const rng = createRng(graine >>> 0, 0x54726f75);
  /** Ce qui est à moins de `large` cases d'un lieu. */
  const abords = (large: number): Uint8Array => {
    const occupe = new Uint8Array(CELLS);
    for (const o of haut.objects) for (const f of o.footprint) for (let r = -large; r <= large; r++) for (let c = -large; c <= large; c++) if (f.col + c >= 0 && f.row + r >= 0 && f.col + c < COLS && f.row + r < SURFACE) occupe[idx(f.col + c, f.row + r)] = 1;
    return occupe;
  };
  /* on cherche au large d'abord ; faute de place, on se serre un peu */
  const cercles = Array.from({ length: air }, (_, k) => abords(air - k));
  const terrain = buildTerrain();
  return DESCENTES.map((d, k) => {
    let at: MapCoord | null = null;
    for (const occupe of cercles) for (let n = 0; n <= 8 && !at; n++) for (let r = -n; r <= n && !at; r++) for (let c = -n; c <= n && !at; c++) {
      if (Math.max(Math.abs(c), Math.abs(r)) !== n) continue;
      const i = idx(d.la[0] + c, d.la[1] + r);
      if (!occupe[i] && (terrain.flags[i]! & 3) === 1) at = { col: d.la[0] + c, row: d.la[1] + r };
    }
    if (!at) throw new Error(`Pas de place pour ${d.haut}`);
    return { uid: `P_${k + 1}`, kind: 'monolithe', at, footprint: [{ ...at }], entrance: { ...at }, owner: null, data: { jumeau: '', name: d.haut, portail: true, descente: d.de, fixe: true }, guard: bande(rng, nextInt(rng, FORCE_DESCENTE[0], FORCE_DESCENTE[1]), d.vers) } satisfies MapObject;
  });
}

function etages<A extends Uint8Array | Uint16Array | Int16Array | Uint32Array>(haut: A, vide: number, bas: A): A {
  const out = new (haut.constructor as new (n: number) => A)(COLS * ROWS);
  out.set(haut, 0);
  out.fill(vide, SURFACE * COLS, DESSOUS * COLS);
  out.set(bas.subarray(0, FOND * COLS), DESSOUS * COLS);
  return out;
}

/** `aere` : la carte 8, où les lieux des deux étages s'écartent ; sans lui, la carte 7 au bit près. */
function batir(graine: number, aere: boolean): WorldMap {
  const haut = aere ? buildWorldAere(graine, RESERVES) : leHaut(graine);
  const f = laFosse();
  const portes = descentes(haut, graine, aere ? 2 : 1);
  const terrain = haut.terrain.slice();
  const flags = haut.flags.slice();
  tracerEmbranchements(terrain, flags, [...haut.objects, ...portes]);

  const ctx: ObjectContext = { ...f.ctx, terrain: f.ctx.terrain.slice(), flags: f.ctx.flags.slice() };
  const { objects: seme } = peupler({ ...f, ctx }, graine);
  const fond = aere
    ? aerer({ cols: COLS, rows: SURFACE, ...ctx }, seme, { cle: (o) => cleEspacement(o.kind, o.data), ecart: () => 4, permis: () => true }).objects
    : seme;
  tracerEmbranchements(ctx.terrain, ctx.flags, fond);
  const descendus = fond.map((o): MapObject => ({ ...o, at: enBas(o.at), entrance: enBas(o.entrance), footprint: o.footprint.map(enBas) }));
  portes.forEach((p, k) => {
    p.data.jumeau = descendus[k]!.uid;
    descendus[k]!.data.jumeau = p.uid;
  });

  /* Les lieux du monde partagent leurs objets avec la grande carte en mémoire : on ne les modifie pas, on les range. */
  const objects = [...haut.objects, ...portes, ...descendus];
  const objectAt = new Uint32Array(COLS * ROWS);
  objects.forEach((o, k) => {
    for (const c of o.footprint) objectAt[c.row * COLS + c.col] = k + 1;
  });
  return {
    version: MAP_VERSION,
    metresParCase: haut.metresParCase!,
    dessous: DESSOUS,
    cols: COLS,
    rows: ROWS,
    terrain: etages(terrain, T.falaise, ctx.terrain),
    region: etages(haut.region, 0, ctx.region),
    elevation: etages(haut.elevation, 560, ctx.elevation),
    slope: etages(haut.slope, 0, ctx.slope),
    flags: etages(flags, 0, ctx.flags),
    objectAt,
    objects,
    anchors: haut.anchors,
  };
}

const cache = new Map<string, WorldMap>();
/** Mondes gardés : la partie en cours et quelques rejeux. */
const CACHE_MAX = 4;

export function monde(graine: number, aere: boolean): WorldMap {
  const clef = `${graine >>> 0}${aere ? ' aérée' : ''}`;
  let m = cache.get(clef);
  if (!m) {
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
    m = batir(graine >>> 0, aere);
    cache.set(clef, m);
  }
  return m;
}

export const buildWorld = (graine: number): WorldMap => monde(graine, false);
