/** Hydrographie du Forez. */
import type { MapCoord } from '@auvergne/engine';
import { CELLS, COLS, ROWS, idx, inGrid, polyline } from './grid.js';

export interface RiverDef {
  key: string;
  label: string;
  kind: 'riviere' | 'ruisseau';
  /** Profondeur d'entaille de la vallée, en mètres. */
  depth: number;
  /** Demi-largeur de la vallée creusée, en cases. */
  valley: number;
  /** Polyligne amont → aval, en cases. */
  points: readonly MapCoord[];
}

const c = (col: number, row: number): MapCoord => ({ col, row });

/* ── Réseau ─────────────────────────────────────────────────────────────── */

export const RIVERS: readonly RiverDef[] = [
  {
    key: 'durolle',
    label: 'la Durolle',
    kind: 'riviere',
    depth: 78,
    valley: 6,
    points: [
      c(72, 64),
      c(71, 60),
      c(69, 54),
      c(67, 48),
      c(64, 44),
      c(62, 38),
      c(59, 34),
      c(57, 31),
      c(52, 30),
      c(48, 28),
      c(41, 27),
      c(35, 27),
      c(28, 26),
      c(23, 24),
      c(17, 23),
      c(11, 21),
      c(6, 19),
      c(1, 17),
      c(0, 17),
    ],
  },
  {
    key: 'sagnes',
    label: 'le ruisseau des Sagnes',
    kind: 'ruisseau',
    depth: 34,
    valley: 3,
    points: [c(64, 71), c(65, 67), c(67, 63), c(68, 58), c(69, 54)],
  },
  {
    key: 'arconsat',
    label: "le ruisseau d'Arconsat",
    kind: 'ruisseau',
    depth: 40,
    valley: 4,
    points: [c(74, 17), c(71, 21), c(69, 26), c(65, 30), c(62, 33), c(59, 34)],
  },
  {
    key: 'palladuc',
    label: 'le ruisseau de Palladuc',
    kind: 'ruisseau',
    depth: 36,
    valley: 3,
    points: [c(37, 7), c(35, 13), c(35, 19), c(35, 23), c(35, 27)],
  },
  {
    key: 'combe_noire',
    label: 'le ruisseau de la Combe Noire',
    kind: 'ruisseau',
    depth: 38,
    valley: 3,
    points: [c(88, 58), c(82, 57), c(78, 57), c(75, 58), c(71, 60)],
  },
  {
    key: 'futaies',
    label: 'le ruisseau des Futaies',
    kind: 'ruisseau',
    depth: 44,
    valley: 4,
    points: [
      c(47, 93),
      c(42, 97),
      c(40, 101),
      c(37, 107),
      c(30, 108),
      c(21, 111),
      c(14, 114),
      c(6, 117),
      c(0, 120),
    ],
  },
  {
    key: 'faye',
    label: 'le ruisseau de la Faye',
    kind: 'ruisseau',
    depth: 30,
    valley: 3,
    points: [c(50, 114), c(44, 114), c(37, 111), c(33, 110), c(30, 108)],
  },
  {
    key: 'vollore',
    label: 'le ruisseau de Vollore',
    kind: 'ruisseau',
    depth: 42,
    valley: 4,
    points: [c(38, 168), c(31, 169), c(24, 174), c(16, 177), c(8, 179), c(0, 184)],
  },
  {
    key: 'pamole',
    label: 'le ruisseau de Pamole',
    kind: 'ruisseau',
    depth: 40,
    valley: 4,
    points: [c(52, 178), c(47, 182), c(38, 187), c(30, 189), c(21, 192), c(13, 197), c(0, 199)],
  },
  {
    key: 'credogne',
    label: 'la Credogne',
    kind: 'riviere',
    depth: 62,
    valley: 6,
    points: [
      c(79, 235),
      c(74, 231),
      c(67, 228),
      c(58, 225),
      c(48, 222),
      c(40, 219),
      c(31, 218),
      c(23, 215),
      c(14, 212),
      c(6, 209),
      c(0, 208),
    ],
  },
  {
    key: 'marche',
    label: 'le ruisseau de la Marche',
    kind: 'ruisseau',
    depth: 34,
    valley: 3,
    points: [c(85, 242), c(79, 248), c(75, 253), c(69, 259), c(68, 261)],
  },
  {
    key: 'anzon',
    label: "l'Anzon",
    kind: 'riviere',
    depth: 66,
    valley: 6,
    points: [
      c(122, 111),
      c(123, 118),
      c(127, 127),
      c(130, 137),
      c(133, 147),
      c(136, 158),
      c(139, 169),
      c(142, 184),
      c(144, 199),
      c(147, 215),
      c(150, 234),
      c(153, 251),
      c(154, 261),
    ],
  },
  {
    key: 'peyrotine',
    label: 'le ruisseau de la Peyrotine',
    kind: 'ruisseau',
    depth: 46,
    valley: 4,
    points: [
      c(82, 155),
      c(89, 161),
      c(96, 168),
      c(105, 177),
      c(113, 185),
      c(123, 191),
      c(132, 197),
      c(139, 198),
      c(144, 199),
    ],
  },
  {
    key: 'farges',
    label: 'le ruisseau des Farges',
    kind: 'ruisseau',
    depth: 44,
    valley: 4,
    points: [c(130, 70), c(135, 73), c(140, 77), c(147, 81), c(153, 87), c(157, 94), c(159, 98)],
  },
  {
    key: 'sagnes_hautes',
    label: 'le ruisseau des Hautes Sagnes',
    kind: 'ruisseau',
    depth: 36,
    valley: 3,
    points: [c(103, 38), c(110, 33), c(118, 27), c(125, 21), c(133, 17), c(140, 11), c(147, 6), c(153, 0)],
  },
  {
    key: 'semaine',
    label: "la Semaine",
    kind: 'ruisseau',
    depth: 44,
    valley: 4,
    points: [c(83, 131), c(80, 124), c(77, 117), c(70, 114), c(64, 107), c(57, 105), c(51, 98), c(47, 93)],
  },
  {
    key: 'couzon',
    label: "le Couzon",
    kind: 'riviere',
    depth: 50,
    valley: 4,
    points: [c(92, 200), c(86, 206), c(78, 206), c(71, 200), c(62, 197), c(52, 196), c(42, 195), c(32, 196), c(22, 196), c(13, 197)],
  },
  {
    key: 'salles',
    label: "le ruisseau des Salles",
    kind: 'ruisseau',
    depth: 34,
    valley: 3,
    points: [c(146, 108), c(145, 101), c(145, 94), c(149, 88), c(153, 87)],
  },
  {
    key: 'vetre',
    label: "la Vêtre",
    kind: 'ruisseau',
    depth: 38,
    valley: 3,
    points: [c(145, 181), c(148, 173), c(153, 167), c(159, 163)],
  },
  {
    key: 'rajasset',
    label: "le ruisseau de Rajasset",
    kind: 'ruisseau',
    depth: 36,
    valley: 3,
    points: [c(112, 158), c(117, 163), c(123, 170), c(131, 176), c(141, 179)],
  },
  {
    key: 'lignon',
    label: "le Lignon naissant",
    kind: 'ruisseau',
    depth: 40,
    valley: 3,
    points: [c(126, 226), c(131, 235), c(137, 243), c(144, 249), c(153, 250)],
  },
  {
    key: 'faye_haute',
    label: "la Faye des Estives",
    kind: 'ruisseau',
    depth: 42,
    valley: 4,
    points: [c(112, 225), c(107, 231), c(101, 238), c(96, 245), c(93, 252), c(90, 261)],
  },
];

/* ── Sagnes d'altitude ──────────────────────────────────────────────────── */

export interface BogDef {
  key: string;
  label: string;
  at: MapCoord;
  radius: number;
}

export const SAGNES: readonly BogDef[] = [
  { key: 'sagne_col', label: 'la Grande Sagne du col', at: c(62, 71), radius: 3 },
  { key: 'sagne_lac', label: 'la Sagne du Lac', at: c(72, 63), radius: 3 },
  { key: 'sagne_bois_noirs', label: 'la Sagne des Bois Noirs', at: c(93, 90), radius: 3 },
  { key: 'sagne_vouivre', label: 'la Sagne de la Vouivre', at: c(102, 104), radius: 3 },
  { key: 'sagne_tresor', label: 'la Sagne du Trésor', at: c(85, 80), radius: 3 },
  { key: 'sagne_peyrotine', label: 'la Sagne de la Peyrotine', at: c(84, 152), radius: 3 },
  { key: 'sagne_pamole', label: 'la Sagne de Pamole', at: c(55, 169), radius: 3 },
  { key: 'sagne_arconsat', label: "la Sagne haute d'Arconsat", at: c(81, 11), radius: 3 },
  { key: 'sagne_hermitage', label: "la Sagne de l'Hermitage", at: c(74, 150), radius: 3 },
  { key: 'sagne_grandes', label: "les Grandes Sagnes de l'Hermitage", at: c(67, 164), radius: 3 },
  { key: 'sagne_drayes', label: "les Sagnes des Drayes", at: c(116, 169), radius: 3 },
  { key: 'sagne_sagnette', label: "la Sagnette", at: c(133, 219), radius: 3 },
  { key: 'sagne_moussue', label: "la Sagne Moussue", at: c(135, 239), radius: 3 },
];

/* ── Franchissements ────────────────────────────────────────────────────── */

export interface CrossingDef {
  key: string;
  label: string;
  /** Point indicatif : le franchissement est posé sur la case d'eau la plus proche. */
  near: MapCoord;
  kind: 'gue' | 'pont';
}

export const CROSSINGS: readonly CrossingDef[] = [
  { key: 'pont_chabreloche', label: 'le Pont de Chabreloche', near: c(57, 31), kind: 'pont' },
  { key: 'gue_du_lac', label: 'le Gué du Lac', near: c(69, 58), kind: 'gue' },
  { key: 'gue_sagnes', label: 'le Gué des Sagnes', near: c(65, 66), kind: 'gue' },
  { key: 'pont_arconsat', label: "le Pont d'Arconsat", near: c(69, 23), kind: 'pont' },
  { key: 'gue_palladuc', label: 'le Gué de Palladuc', near: c(35, 21), kind: 'gue' },
  { key: 'pont_celles', label: 'le Pont de Celles', near: c(23, 24), kind: 'pont' },
  { key: 'gue_combe_noire', label: 'le Gué de la Combe Noire', near: c(78, 57), kind: 'gue' },
  { key: 'gue_futaies', label: 'le Gué des Futaies', near: c(37, 105), kind: 'gue' },
  { key: 'pont_viscomtat', label: 'le Pont de Viscomtat', near: c(30, 108), kind: 'pont' },
  { key: 'gue_faye', label: 'le Gué de la Faye', near: c(37, 111), kind: 'gue' },
  { key: 'gue_vollore', label: 'le Gué de Vollore', near: c(31, 169), kind: 'gue' },
  { key: 'gue_pamole', label: 'le Gué de Pamole', near: c(47, 182), kind: 'gue' },
  { key: 'pont_credogne', label: 'le Pont de la Credogne', near: c(67, 228), kind: 'pont' },
  { key: 'gue_marche', label: 'le Gué de la Marche', near: c(79, 248), kind: 'gue' },
  { key: 'pont_noiretable', label: "le Pont de l'Anzon", near: c(123, 118), kind: 'pont' },
  { key: 'gue_anzon', label: "le Gué de l'Anzon", near: c(133, 147), kind: 'gue' },
  { key: 'gue_peyrotine', label: 'le Gué de la Peyrotine', near: c(96, 168), kind: 'gue' },
  { key: 'pont_farges', label: 'le Pont des Farges', near: c(135, 73), kind: 'pont' },
  { key: 'gue_hautes_sagnes', label: 'le Gué des Hautes Sagnes', near: c(118, 27), kind: 'gue' },
  { key: 'gue_semaine', label: "le Gué de la Semaine", near: c(70, 114), kind: 'gue' },
  { key: 'pont_couzon', label: "le Pont de Rossias", near: c(52, 196), kind: 'pont' },
  { key: 'gue_couzon', label: "le Gué des Clavelières", near: c(32, 196), kind: 'gue' },
  { key: 'pont_salles', label: "le Pont des Salles", near: c(145, 98), kind: 'pont' },
  { key: 'gue_vetre', label: "le Gué de la Vêtre", near: c(148, 173), kind: 'gue' },
  { key: 'gue_rajasset', label: "le Gué de Rajasset", near: c(123, 170), kind: 'gue' },
  { key: 'gue_lignon', label: "le Gué du Lignon", near: c(131, 235), kind: 'gue' },
  { key: 'pont_faye', label: "le Pont de la Faye", near: c(101, 238), kind: 'pont' },
];

/** Un franchissement automatique toutes les douze cases de cours d'eau. */
const AUTO_FORD_SPACING = 12;

/* ── Champ hydrographique ───────────────────────────────────────────────── */

export interface Hydrography {
  /** 1 si la case porte de l'eau courante. */
  water: Uint8Array;
  /** Profondeur d'entaille de la vallée associée à la case d'eau, en mètres. */
  depth: Uint8Array;
  /** Demi-largeur de la vallée associée, en cases. */
  valley: Uint8Array;
  /** 1 si la case est une sagne (tourbière d'altitude). */
  bog: Uint8Array;
  /** 1 si la case d'eau est franchissable (gué ou pont). */
  crossing: Uint8Array;
  /** Tracés densifiés, amont → aval, dans l'ordre de `RIVERS`. */
  courses: MapCoord[][];
  /** Franchissements nommés effectivement posés. */
  placed: { key: string; label: string; at: MapCoord; kind: 'gue' | 'pont' }[];
}

let cached: Hydrography | null = null;

/** Construit (et met en cache) le champ hydrographique. Purement géométrique. */
export function buildHydrography(): Hydrography {
  if (cached) return cached;

  const water = new Uint8Array(CELLS);
  const depth = new Uint8Array(CELLS);
  const valley = new Uint8Array(CELLS);
  const bog = new Uint8Array(CELLS);
  const crossing = new Uint8Array(CELLS);
  const courses: MapCoord[][] = [];

  for (const river of RIVERS) {
    const cells = polyline(river.points).filter((p) => inGrid(p.col, p.row));
    courses.push(cells);
    for (const p of cells) {
      const i = idx(p.col, p.row);
      water[i] = 1;
      if (river.depth > depth[i]) depth[i] = river.depth;
      if (river.valley > valley[i]) valley[i] = river.valley;
    }
  }

  for (const s of SAGNES) {
    const r = s.radius;
    for (let dr = -r; dr <= r; dr++) {
      for (let dc = -r; dc <= r; dc++) {
        if (dc * dc + dr * dr > r * r) continue;
        const col = s.at.col + dc;
        const row = s.at.row + dr;
        if (!inGrid(col, row)) continue;
        bog[idx(col, row)] = 1;
      }
    }
  }

  // Franchissements automatiques : le long de chaque cours, tous les
  // AUTO_FORD_SPACING pas, en évitant les deux extrémités.
  for (const cells of courses) {
    for (let k = 4; k < cells.length - 3; k += AUTO_FORD_SPACING) {
      const p = cells[k];
      crossing[idx(p.col, p.row)] = 1;
    }
  }

  // Franchissements nommés : posés sur la case d'eau la plus proche du point
  // indicatif, dans un rayon de six cases.
  const placed: Hydrography['placed'] = [];
  for (const def of CROSSINGS) {
    const at = nearestWater(water, def.near, 8);
    if (!at) continue;
    crossing[idx(at.col, at.row)] = 1;
    // Un pont est plus large qu'un gué : les cases d'eau adjacentes le long du
    // cours sont ouvertes elles aussi, pour ne jamais laisser un pont borgne.
    if (def.kind === 'pont') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const col = at.col + dc;
          const row = at.row + dr;
          if (!inGrid(col, row)) continue;
          const j = idx(col, row);
          if (water[j] === 1) crossing[j] = 1;
        }
      }
    }
    placed.push({ key: def.key, label: def.label, at, kind: def.kind });
  }

  cached = { water, depth, valley, bog, crossing, courses, placed };
  return cached;
}

function nearestWater(water: Uint8Array, from: MapCoord, radius: number): MapCoord | null {
  let best: MapCoord | null = null;
  let bestD = Number.MAX_SAFE_INTEGER;
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const col = from.col + dc;
      const row = from.row + dr;
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      if (water[idx(col, row)] !== 1) continue;
      const d = dc * dc + dr * dr;
      if (d < bestD) {
        bestD = d;
        best = { col, row };
      }
    }
  }
  return best;
}
