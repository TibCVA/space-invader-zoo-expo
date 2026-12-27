/**
 * La grande carte du Forez : 160 × 262 cases, le double de surface.
 *
 * PROVISOIRE : l'ancienne carte étirée au plus proche voisin, le temps que le vrai générateur prenne sa
 * place. Elle a la bonne taille et la bonne forme, pas le bon contenu.
 */
import type { MapCoord, StartKey, StartPosition, WorldMap } from '@auvergne/engine';
import { buildWorld as petite } from '../build.js';
import { START_KEYS, START_POSITIONS as PETITES } from '../starts.js';

export const MAP_VERSION = '5.0.0-forez';
export const COLS = 160;
export const ROWS = 262;
const etirer = (c: MapCoord): MapCoord => ({ col: Math.min(COLS - 1, Math.floor(((c.col + 0.5) * COLS) / 113)), row: Math.min(ROWS - 1, Math.floor(((c.row + 0.5) * ROWS) / 184)) });

export { START_KEYS };
export const START_POSITIONS = Object.fromEntries(START_KEYS.map((k) => [k, { ...PETITES[k], at: etirer(PETITES[k].at) }])) as unknown as Readonly<Record<StartKey, StartPosition>>;

export function buildWorld(graine: number): WorldMap {
  const p = petite(graine);
  const n = COLS * ROWS;
  const lire = <T extends Uint8Array | Int16Array | Uint16Array>(de: T, vers: T): T => {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) vers[r * COLS + c] = de[Math.floor((r * p.rows) / ROWS) * p.cols + Math.floor((c * p.cols) / COLS)]!;
    return vers;
  };
  const objectAt = new Uint32Array(n);
  const objects = p.objects.map((o, k) => {
    const at = etirer(o.at);
    const footprint = o.footprint.map((f) => ({ col: at.col + f.col - o.at.col, row: at.row + f.row - o.at.row }));
    for (const f of footprint) if (f.col >= 0 && f.row >= 0 && f.col < COLS && f.row < ROWS) objectAt[f.row * COLS + f.col] = k + 1;
    return { ...o, at, footprint, entrance: { col: at.col + o.entrance.col - o.at.col, row: at.row + o.entrance.row - o.at.row } };
  });
  return {
    metresParCase: 76.6,
    cols: COLS,
    rows: ROWS,
    terrain: lire(p.terrain, new Uint8Array(n)),
    region: lire(p.region, new Uint8Array(n)),
    elevation: lire(p.elevation, new Int16Array(n)),
    slope: lire(p.slope, new Uint8Array(n)),
    flags: lire(p.flags, new Uint16Array(n)),
    objectAt,
    objects,
    anchors: p.anchors.map((a) => ({ ...a, ...etirer(a) })),
  };
}
