/** Le plan des deux cités : un petit pays dessiné à la main, et la place de chaque bâtiment. */
import { TERRAINS, type BuildingId, type FactionId, type Terrain, type WorldMap } from '@auvergne/engine';
import { bruit2 } from '../carte/relief.js';

export const COLS = 44;
export const ROWS = 38;
export const CX = 22;

export interface Place {
  x: number;
  z: number;
  /** largeur du bâtiment */
  t: number;
  r?: number;
  fumee?: boolean;
}

const COMMUN: Record<string, Place> = {
  hotel: { x: 22.2, z: 11.8, t: 4.9 },
  marche: { x: 23.6, z: 16.6, t: 2.81 },
  taverne: { x: 20.4, z: 20, t: 2.68, r: 0.2, fumee: true },
  forge: { x: 16.9, z: 19.9, t: 2.56, r: 0.3, fumee: true },
  ecuries: { x: 24.8, z: 20.1, t: 2.81, r: -0.15 },
  halle_sel: { x: 15.4, z: 25.2, t: 2.93, r: 0.3 },
  caravanserail: { x: 28.4, z: 25.3, t: 3.05, r: -0.3, fumee: true },
};
const PLANS: Record<FactionId, Record<string, Place>> = {
  granit: {
    ...COMMUN,
    guilde: { x: 17.9, z: 12.2, t: 2.81, r: 0.15 },
    capitaine: { x: 27.2, z: 16.2, t: 2.68, r: -0.2 },
    granit_atelier_fildor: { x: 16.5, z: 16, t: 2.81, r: 0.25 },
    granit_porte_farges: { x: 22, z: 23.3, t: 3.05 },
    demeure_1: { x: 28.4, z: 20.4, t: 2.68, r: -0.3 },
    demeure_2: { x: 13.2, z: 20.4, t: 2.68, r: 0.4 },
    demeure_3: { x: 20, z: 16.2, t: 2.44, r: 0.2 },
    demeure_4: { x: 30.9, z: 16.4, t: 2.93, r: -0.4 },
    demeure_5: { x: 12.8, z: 15.8, t: 3.05, r: 0.45 },
    demeure_6: { x: 26.9, z: 11.9, t: 3.42, r: -0.2 },
    demeure_7: { x: 13.6, z: 11.6, t: 3.66, r: 0.35 },
  },
  ermitage: {
    ...COMMUN,
    guilde: { x: 17.8, z: 12.2, t: 2.81, r: 0.15 },
    ermitage_scriptorium: { x: 26.7, z: 12, t: 2.93, r: -0.2 },
    ermitage_source: { x: 27.4, z: 16.4, t: 2.81, r: -0.2 },
    ermitage_clairiere: { x: 19.6, z: 16.1, t: 2.68, r: 0.1 },
    ermitage_mur_racines: { x: 22, z: 23.3, t: 3.17 },
    capitaine: { x: 31.2, z: 16.6, t: 2.56, r: -0.3 },
    demeure_1: { x: 28.4, z: 20.4, t: 2.68, r: -0.3 },
    demeure_2: { x: 13.2, z: 20.4, t: 2.68, r: 0.4 },
    demeure_3: { x: 16.1, z: 16, t: 2.68, r: 0.25 },
    demeure_4: { x: 31.5, z: 12.8, t: 2.93, r: -0.4 },
    demeure_5: { x: 12.4, z: 15.8, t: 2.93, r: 0.45 },
    demeure_6: { x: 13.6, z: 11.6, t: 3.42, r: 0.3 },
    demeure_7: { x: 31.6, z: 20.9, t: 3.42, r: -0.4 },
  },
};

/** Emplacement d'un bâtiment ; `null` pour les ouvrages de défense, qui font le tour. */
export function placeDe(id: BuildingId, f: FactionId): Place | null {
  const p = PLANS[f];
  if (/^hotel_ville|_capitole$/.test(id)) return p['hotel']!;
  if (id.startsWith('guilde')) return p['guilde']!;
  const d = id.match(/_(?:demeure|amelioration)_(\d)$/);
  if (d) return p[`demeure_${d[1]}`] ?? null;
  return p[id] ?? null;
}

/** Modèle (ou dessin) d'un bâtiment. */
export function modeleDe(id: BuildingId): string {
  return id.replace(/_amelioration_/, '_demeure_').replace(/^(citadelle|chateau)$/, 'tours').replace(/_/g, '-');
}

export const REMPART: readonly [number, number][] = [[10.4, 12.6], [9.9, 17], [11.2, 21.4], [15.6, 23.1], [20.6, 23.4], [23.4, 23.4], [28.6, 23.1], [33.2, 21.8], [34.4, 17], [34, 12.6]];

const S = (a: number, b: number, v: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function hauteurPlan(f: FactionId, x: number, z: number): number {
  const cote = S(12.5, 19, Math.abs(x - CX));
  const fond = S(9, 1, z);
  const ondule = (bruit2(x * 0.22, z * 0.22) - 0.5) * 1.2;
  if (f === 'granit') {
    const terrasses = 0.5 * S(23.2, 22, z) + 0.75 * S(18.8, 17.6, z) + 1.15 * S(14.8, 13.4, z);
    return terrasses * (1 - cote * 0.75) + fond * 5.2 + cote * (0.6 + fond * 2) + ondule * (0.2 + cote + fond) - S(24.4, 27, z) * 0.5;
  }
  const terrasses = 0.25 * S(23.2, 22, z) + 0.35 * S(18.6, 17.4, z) + 0.6 * S(14.6, 13.4, z);
  return terrasses + fond * 3.4 + cote * 1.7 + ondule * (0.25 + cote + fond) - S(24.4, 27, z) * 0.4;
}

export function pays(f: FactionId): WorldMap {
  const n = COLS * ROWS;
  const terrain = new Uint8Array(n);
  const elevation = new Int16Array(n);
  const flags = new Uint16Array(n);
  const T = (t: Terrain): number => TERRAINS.indexOf(t);
  const eau = (c: number, r: number): boolean => {
    const z = 28 + Math.round(Math.sin(c * 0.33 + (f === 'granit' ? 0 : 2)) * 1.1);
    if (r === z || (r > Math.min(z, 28 + Math.round(Math.sin((c - 1) * 0.33 + (f === 'granit' ? 0 : 2)) * 1.1)) && r < z)) return true;
    return f === 'ermitage' && ((c - 27.6) ** 2 / 3 + (r - 18.2) ** 2 < 1.1);
  };
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const x = c + 0.5;
      const z = r + 0.5;
      elevation[i] = Math.round(500 + 38 * hauteurPlan(f, x, z));
      const dehors = Math.abs(x - CX) > 12.8 || z < 9.2 || z > 30;
      const b = bruit2(x * 0.5 + 9, z * 0.5);
      let t: Terrain = 'prairie';
      if (dehors) t = z > 30 ? (b > 0.62 ? 'foret' : 'prairie') : z < 3.5 && f === 'granit' ? (b > 0.5 ? 'rocher' : 'lande') : b > (f === 'granit' ? 0.34 : 0.12) ? 'foret' : f === 'granit' ? 'lande' : 'foret';
      /* rue de la porte à la place, puis la montée au donjon */
      const rue = (c === 21 || c === 22) && r >= 18 && r < 36;
      const place = r >= 17 && r <= 18 && c >= 19 && c <= 25;
      const montee = c === 22 && r >= 13 && r < 18;
      const ruelle = (r === 22 && c >= 13 && c <= 30) || (r === 14 && c >= 14 && c <= 30) || (r === 18 && c >= 13 && c <= 31);
      if (rue || montee) t = f === 'granit' ? 'route' : 'chemin';
      else if (place || ruelle) t = 'chemin';
      if (eau(c, r)) {
        t = rue ? 'route' : 'eau';
        if (rue) flags[i] = 4;
      }
      terrain[i] = T(t);
    }
  return { cols: COLS, rows: ROWS, terrain, elevation, flags, region: new Uint8Array(n), slope: new Uint8Array(n), objectAt: new Uint32Array(n), objects: [], anchors: [] };
}
