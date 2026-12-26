/** Le champ de bataille est un morceau du pays : on découpe la carte autour du combat et on dégage l'arène. */
import { TERRAINS, type MapCoord, type Terrain, type WorldMap } from '@auvergne/engine';

export const COLS = 46;
export const ROWS = 42;
/** centre de l'arène dans la découpe */
export const CX = COLS / 2;
export const CZ = 25;
/** largeur d'un hexagone, en unités du monde */
export const PAS = 0.46;
export const RAYON_ARENE = 4.7;

export function decouper(m: WorldMap, ici: MapCoord, nature: Terrain): WorldMap {
  const n = COLS * ROWS;
  const terrain = new Uint8Array(n);
  const elevation = new Int16Array(n);
  const flags = new Uint16Array(n);
  const x0 = Math.floor(ici.col + 0.5 - CX);
  const z0 = Math.floor(ici.row + 0.5 - CZ);
  const src = (c: number, r: number): number => Math.min(m.rows - 1, Math.max(0, r + z0)) * m.cols + Math.min(m.cols - 1, Math.max(0, c + x0));
  const T = (t: Terrain): number => TERRAINS.indexOf(t);
  const sol: Terrain = nature === 'eau' || nature === 'falaise' || nature === 'rocher' ? 'pente' : nature === 'route' || nature === 'chemin' ? 'prairie' : nature;
  const centre = m.elevation[Math.min(m.rows - 1, Math.max(0, ici.row)) * m.cols + Math.min(m.cols - 1, Math.max(0, ici.col))]!;
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const j = src(c, r);
      const d = Math.hypot(c + 0.5 - CX, (r + 0.5 - CZ) * 1.15);
      let t = m.terrain[j]!;
      const nom = TERRAINS[t]!;
      if (d < RAYON_ARENE + 0.6) {
        if (nom !== 'route' && nom !== 'chemin') t = T(sol);
      } else if (d < RAYON_ARENE + 2.5 && (nom === 'eau' || nom === 'falaise')) t = T(sol);
      terrain[i] = t;
      const k = Math.min(1, Math.max(0, (d - RAYON_ARENE) / 9));
      const lisse = k * k * (3 - 2 * k);
      /* le fond du décor se relève un peu : on voit des versants, pas une nappe */
      const fond = Math.max(0, CZ - RAYON_ARENE - 3 - r) * 7;
      elevation[i] = Math.round(centre + (m.elevation[j]! - centre) * lisse + fond * lisse);
      flags[i] = d < RAYON_ARENE + 2.5 ? 0 : m.flags[j]!;
    }
  return { cols: COLS, rows: ROWS, terrain, elevation, flags, region: new Uint8Array(n), slope: new Uint8Array(n), objectAt: new Uint32Array(n), objects: [], anchors: [] };
}
