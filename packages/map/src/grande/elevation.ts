/**
 * Champ d'altitude de la grande carte. Même chaîne que `../elevation.ts` (le pourquoi de chaque étage y est),
 * cotes et largeurs remises à l'échelle de la case de 76,6 m ; les hauteurs, en mètres, ne changent pas.
 */
import { FOREZ_ANCHORS } from './anchors.js';
import { CELLS, COLS, ROWS, distToSegment2, idx, isqrt, slopeDegrees } from './grid.js';
import { SAGNES, buildHydrography } from './hydrography.js';
import { RELIEF_OCTAVES, fractalNoise } from './noise.js';
import { METRES_PAR_CASE } from './projection.js';

/** Altitude minimale admise sur l'emprise, en mètres. */
export const MIN_ALTITUDE = 460;
/** Altitude maximale admise sur l'emprise, en mètres. */
export const MAX_ALTITUDE = 1265;

/** Graine fixe de la rugosité : le relief ne dépend pas de la graine de partie. */
const RELIEF_SEED = 0x466f7265;

interface Spot {
  col: number;
  row: number;
  alt: number;
}

/** Cotes secondaires. */
const SECONDARY_SPOTS: readonly Spot[] = [
  // Vallée de la Durolle et versant nord-ouest.
  { col: 23, row: 24, alt: 620 },
  { col: 4, row: 17, alt: 560 },
  { col: 0, row: 13, alt: 600 },
  { col: 0, row: 28, alt: 660 },
  { col: 13, row: 38, alt: 720 },
  { col: 33, row: 6, alt: 730 },
  { col: 44, row: 13, alt: 820 },
  { col: 47, row: 38, alt: 800 },
  { col: 37, row: 50, alt: 780 },
  { col: 25, row: 57, alt: 720 },
  { col: 13, row: 70, alt: 680 },
  { col: 0, row: 57, alt: 640 },
  { col: 0, row: 83, alt: 620 },
  // Bordure nord et crête sommitale.
  { col: 74, row: 0, alt: 900 },
  { col: 88, row: 13, alt: 1000 },
  { col: 101, row: 6, alt: 1060 },
  { col: 112, row: 19, alt: 1090 },
  { col: 125, row: 13, alt: 980 },
  { col: 137, row: 6, alt: 900 },
  { col: 159, row: 6, alt: 850 },
  { col: 150, row: 38, alt: 880 },
  { col: 159, row: 50, alt: 820 },
  // Cœur des Bois Noirs.
  { col: 101, row: 50, alt: 1090 },
  { col: 106, row: 70, alt: 1120 },
  { col: 93, row: 75, alt: 1080 },
  { col: 88, row: 94, alt: 1080 },
  { col: 106, row: 107, alt: 1120 },
  { col: 93, row: 114, alt: 1040 },
  { col: 116, row: 94, alt: 1000 },
  // Versant de la Loire, Cervières et Noirétable.
  { col: 144, row: 57, alt: 900 },
  { col: 150, row: 75, alt: 840 },
  { col: 159, row: 83, alt: 800 },
  { col: 144, row: 94, alt: 880 },
  { col: 156, row: 114, alt: 860 },
  { col: 157, row: 140, alt: 720 },
  { col: 159, row: 158, alt: 800 },
  // Dépression de Viscomtat et bordure ouest.
  { col: 18, row: 94, alt: 640 },
  { col: 0, row: 107, alt: 600 },
  { col: 13, row: 125, alt: 660 },
  { col: 25, row: 132, alt: 720 },
  { col: 47, row: 120, alt: 780 },
  { col: 57, row: 107, alt: 860 },
  { col: 62, row: 94, alt: 940 },
  // Centre-sud.
  { col: 69, row: 125, alt: 940 },
  { col: 81, row: 120, alt: 1000 },
  { col: 62, row: 145, alt: 960 },
  { col: 93, row: 132, alt: 1000 },
  { col: 106, row: 145, alt: 1000 },
  { col: 119, row: 151, alt: 900 },
  { col: 132, row: 158, alt: 880 },
  // Sud-est.
  { col: 144, row: 177, alt: 900 },
  { col: 157, row: 178, alt: 900 },
  { col: 159, row: 202, alt: 840 },
  { col: 150, row: 226, alt: 800 },
  { col: 159, row: 252, alt: 780 },
  { col: 135, row: 202, alt: 880 },
  { col: 125, row: 189, alt: 940 },
  // Sud-ouest, hautes terres de Vollore.
  { col: 18, row: 158, alt: 700 },
  { col: 0, row: 151, alt: 660 },
  { col: 13, row: 189, alt: 720 },
  { col: 0, row: 195, alt: 680 },
  { col: 25, row: 202, alt: 760 },
  { col: 37, row: 189, alt: 860 },
  { col: 62, row: 189, alt: 900 },
  { col: 44, row: 208, alt: 800 },
  { col: 0, row: 239, alt: 640 },
  { col: 18, row: 245, alt: 700 },
  { col: 37, row: 252, alt: 740 },
  // Marche de La Renaudie et bordure sud.
  { col: 62, row: 221, alt: 800 },
  { col: 75, row: 208, alt: 880 },
  { col: 93, row: 214, alt: 880 },
  { col: 106, row: 189, alt: 920 },
  { col: 69, row: 252, alt: 760 },
  { col: 82, row: 258, alt: 760 },
  { col: 101, row: 245, alt: 800 },
  { col: 119, row: 252, alt: 820 },
  { col: 159, row: 261, alt: 780 },
  { col: 0, row: 261, alt: 640 },
  // Hautes terres de La Chamba, vers le col de la Loge.
  { col: 119, row: 198, alt: 960 },
  { col: 129, row: 212, alt: 990 },
  { col: 111, row: 212, alt: 1000 },
  { col: 103, row: 226, alt: 930 },
  { col: 122, row: 229, alt: 960 },
  { col: 139, row: 224, alt: 920 },
];

/** Toutes les cotes : ancrages du brief d'abord, cotes secondaires ensuite. */
function allSpots(): Spot[] {
  const out: Spot[] = [];
  for (const a of FOREZ_ANCHORS) out.push({ col: a.col, row: a.row, alt: a.alt });
  for (const s of SECONDARY_SPOTS) out.push(s);
  return out;
}

/* ── Crêtes ─────────────────────────────────────────────────────────────── */

interface RidgeNode {
  col: number;
  row: number;
  /** Rehaussement au faîte, en mètres — une grandeur du terrain, pas de la grille. */
  amp: number;
  /** Demi-largeur d'influence, en cases. */
  width: number;
}

interface RidgeDef {
  key: string;
  label: string;
  nodes: readonly RidgeNode[];
}

/** Les crêtes, pour qui veut leur GÉOMÉTRIE et non leur relief. */
export interface LigneDeCrete {
  key: string;
  label: string;
  nodes: readonly { col: number; row: number }[];
}

const r = (col: number, row: number, amp: number, width: number): RidgeNode => ({
  col,
  row,
  amp,
  width,
});

/** Crêtes du massif. */
const RIDGES: readonly RidgeDef[] = [
  {
    key: 'partage',
    label: 'la ligne de partage des eaux',
    nodes: [
      r(93, 0, 45, 8),
      r(91, 26, 52, 8),
      r(88, 46, 54, 7),
      r(82, 60, 48, 7),
      r(79, 71, 42, 6),
      r(88, 83, 52, 7),
      r(96, 95, 64, 8),
      r(99, 110, 58, 7),
      r(93, 125, 50, 7),
      r(86, 142, 46, 7),
      r(78, 158, 52, 7),
      r(69, 169, 44, 6),
      r(62, 179, 38, 6),
      r(68, 195, 34, 6),
      r(75, 214, 32, 6),
      r(82, 238, 28, 6),
      r(88, 261, 26, 6),
    ],
  },
  {
    key: 'pamole',
    label: 'la crête de Pamole',
    nodes: [r(37, 158, 34, 6), r(44, 167, 44, 6), r(50, 174, 56, 7), r(58, 184, 38, 6)],
  },
  {
    key: 'cervieres',
    label: 'la crête de Cervières',
    nodes: [r(116, 88, 34, 6), r(127, 81, 38, 6), r(139, 75, 30, 6), r(150, 73, 22, 6)],
  },
  {
    key: 'arconsat',
    label: "la crête d'Arconsat",
    nodes: [r(62, 6, 26, 6), r(74, 16, 34, 6), r(79, 28, 30, 6), r(84, 44, 28, 6)],
  },
  {
    key: 'futaies',
    label: 'la crête des Hautes-Futaies',
    nodes: [r(47, 88, 30, 6), r(51, 104, 28, 6), r(48, 122, 24, 6)],
  },
];

/** Les crêtes du massif, telles que les mure `barrieres.ts`. */
export const LIGNES_DE_CRETE: readonly LigneDeCrete[] = RIDGES.map((ridge) => ({
  key: ridge.key,
  label: ridge.label,
  nodes: ridge.nodes.map((node) => ({ col: node.col, row: node.row })),
}));

/* ── Construction ───────────────────────────────────────────────────────── */

export interface ElevationField {
  elevation: Int16Array;
  slope: Uint8Array;
}

/** Numérateur du poids IDW : `w = IDW_NUM / (d² + IDW_SOFT)`, puissance 2. */
const IDW_NUM = 1 << 22;
const IDW_SOFT = 16;

function interpolate(elevation: Int16Array): void {
  const spots = allSpots();
  const n = spots.length;
  const sc = new Int32Array(n);
  const sr = new Int32Array(n);
  const sa = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    sc[k] = spots[k].col;
    sr[k] = spots[k].row;
    sa[k] = spots[k].alt;
  }

  for (let row = 0; row < ROWS; row++) {
    const base = row * COLS;
    for (let col = 0; col < COLS; col++) {
      let wsum = 0;
      let vsum = 0;
      for (let k = 0; k < n; k++) {
        const dc = sc[k] - col;
        const dr = sr[k] - row;
        const w = IDW_NUM / (dc * dc + dr * dr + IDW_SOFT);
        wsum += w;
        vsum += w * sa[k];
      }
      elevation[base + col] = Math.trunc(vsum / wsum);
    }
  }
}

function addRidges(elevation: Int16Array): void {
  for (const ridge of RIDGES) {
    const nodes = ridge.nodes;
    for (let s = 0; s + 1 < nodes.length; s++) {
      const a = nodes[s];
      const b = nodes[s + 1];
      const width = Math.max(a.width, b.width);
      const minCol = Math.max(0, Math.min(a.col, b.col) - width);
      const maxCol = Math.min(COLS - 1, Math.max(a.col, b.col) + width);
      const minRow = Math.max(0, Math.min(a.row, b.row) - width);
      const maxRow = Math.min(ROWS - 1, Math.max(a.row, b.row) + width);
      const seg2 = (b.col - a.col) * (b.col - a.col) + (b.row - a.row) * (b.row - a.row);
      for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
          const d2 = distToSegment2(col, row, a.col, a.row, b.col, b.row);
          const w2 = width * width;
          if (d2 >= w2) continue;
          // Interpolation linéaire de l'amplitude le long du segment.
          let amp = a.amp;
          if (seg2 > 0) {
            const t = (col - a.col) * (b.col - a.col) + (row - a.row) * (b.row - a.row);
            const tc = t < 0 ? 0 : t > seg2 ? seg2 : t;
            amp = a.amp + Math.trunc(((b.amp - a.amp) * tc) / seg2);
          }
          const falloff = w2 - d2;
          const bonus = Math.trunc((amp * falloff * falloff) / (w2 * w2));
          if (bonus <= 0) continue;
          const i = idx(col, row);
          elevation[i] = elevation[i] + bonus;
        }
      }
    }
  }
}

function carveValleys(elevation: Int16Array): void {
  const hydro = buildHydrography();
  const carve = new Int16Array(CELLS);

  for (let i = 0; i < CELLS; i++) {
    if (hydro.water[i] !== 1) continue;
    const depth = hydro.depth[i];
    const rad = hydro.valley[i];
    if (rad <= 0) continue;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    const r2 = rad * rad;
    const minCol = Math.max(0, col - rad);
    const maxCol = Math.min(COLS - 1, col + rad);
    const minRow = Math.max(0, row - rad);
    const maxRow = Math.min(ROWS - 1, row + rad);
    for (let rr = minRow; rr <= maxRow; rr++) {
      const drr = rr - row;
      for (let cc = minCol; cc <= maxCol; cc++) {
        const dcc = cc - col;
        const d2 = dcc * dcc + drr * drr;
        if (d2 > r2) continue;
        const amount = Math.trunc((depth * (r2 - d2)) / r2);
        const j = rr * COLS + cc;
        if (amount > carve[j]) carve[j] = amount;
      }
    }
  }

  for (let i = 0; i < CELLS; i++) {
    if (carve[i] > 0) elevation[i] = elevation[i] - carve[i];
  }
}

function addRoughness(elevation: Int16Array): void {
  const hydro = buildHydrography();
  for (let row = 0; row < ROWS; row++) {
    const base = row * COLS;
    for (let col = 0; col < COLS; col++) {
      const i = base + col;
      if (hydro.bog[i] === 1) {
        // Une tourbière est plate : rugosité fortement atténuée.
        elevation[i] = elevation[i] + Math.trunc(fractalNoise(col, row, RELIEF_SEED, RELIEF_OCTAVES) / 6);
        continue;
      }
      elevation[i] = elevation[i] + fractalNoise(col, row, RELIEF_SEED, RELIEF_OCTAVES);
    }
  }
}

/** Largeur du raccord entre la cuvette d'une sagne et le versant, en cases. */
const BOG_APRON = 3;

/** Cases portant un ancrage, pour que les passes tardives ne les défassent pas. */
let anchorCellsCache: Set<number> | null = null;
function anchorCells(): Set<number> {
  if (!anchorCellsCache) {
    anchorCellsCache = new Set<number>();
    for (const a of FOREZ_ANCHORS) anchorCellsCache.add(idx(a.col, a.row));
  }
  return anchorCellsCache;
}

/** Creuse les sagnes en cuvettes plates. */
function flattenBogs(elevation: Int16Array): void {
  const fixes = anchorCells();
  for (const bog of SAGNES) {
    const radius = bog.radius;
    let level = 0;
    let pinnedLevel = -1;
    for (const a of FOREZ_ANCHORS) {
      const dc = a.col - bog.at.col;
      const dr = a.row - bog.at.row;
      if (dc * dc + dr * dr <= radius * radius) pinnedLevel = a.alt;
    }
    if (pinnedLevel >= 0) {
      level = pinnedLevel;
    } else {
      let sum = 0;
      let count = 0;
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (dc * dc + dr * dr > radius * radius) continue;
          const col = bog.at.col + dc;
          const row = bog.at.row + dr;
          if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
          sum += elevation[row * COLS + col];
          count++;
        }
      }
      level = count === 0 ? 0 : Math.trunc(sum / count);
    }

    const outer = radius + BOG_APRON;
    for (let dr = -outer; dr <= outer; dr++) {
      for (let dc = -outer; dc <= outer; dc++) {
        const d2 = dc * dc + dr * dr;
        if (d2 > outer * outer) continue;
        const col = bog.at.col + dc;
        const row = bog.at.row + dr;
        if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
        const i = row * COLS + col;
        if (fixes.has(i)) continue;
        const d = isqrt(d2);
        if (d <= radius) {
          elevation[i] = level;
        } else {
          const t = d - radius;
          elevation[i] = level + Math.trunc(((elevation[i] - level) * t) / (BOG_APRON + 1));
        }
      }
    }
  }
}

/** Un cours d'eau ne remonte jamais : altitude non croissante de l'amont vers l'aval. */
function enforceDownhill(elevation: Int16Array): void {
  const hydro = buildHydrography();
  const fixes = anchorCells();
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const course of hydro.courses) {
      if (course.length === 0) continue;
      let previous = elevation[idx(course[0].col, course[0].row)];
      for (let k = 1; k < course.length; k++) {
        const i = idx(course[k].col, course[k].row);
        if (fixes.has(i)) {
          previous = elevation[i];
          continue;
        }
        if (elevation[i] > previous) {
          elevation[i] = previous;
          changed = true;
        }
        previous = elevation[i];
      }
    }
    if (!changed) break;
  }
}

/** Rayon de raccord du rétablissement des cotes d'ancrage, en cases. */
const PIN_RADIUS = 2;

function pinAnchors(elevation: Int16Array): void {
  for (const a of FOREZ_ANCHORS) {
    for (let dr = -PIN_RADIUS; dr <= PIN_RADIUS; dr++) {
      for (let dc = -PIN_RADIUS; dc <= PIN_RADIUS; dc++) {
        const col = a.col + dc;
        const row = a.row + dr;
        if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
        const d = Math.max(Math.abs(dc), Math.abs(dr));
        const weight = PIN_RADIUS + 1 - d;
        const i = idx(col, row);
        const delta = a.alt - elevation[i];
        elevation[i] = elevation[i] + Math.trunc((delta * weight) / (PIN_RADIUS + 1));
      }
    }
  }
  // Seconde passe : deux ancrages voisins se raccordent l'un sur l'autre, la
  // cote exacte est donc rétablie en dernier sur la case même de l'ancrage.
  for (const a of FOREZ_ANCHORS) elevation[idx(a.col, a.row)] = a.alt;
}

function clampField(elevation: Int16Array): void {
  for (let i = 0; i < CELLS; i++) {
    const h = elevation[i];
    if (h < MIN_ALTITUDE) elevation[i] = MIN_ALTITUDE;
    else if (h > MAX_ALTITUDE) elevation[i] = MAX_ALTITUDE;
  }
}

/** Longueur au sol séparant les deux cases comparées par le gradient, en mètres. */
const SPAN_M = Math.round(2 * METRES_PAR_CASE);

/** Pente en degrés entiers (0..90), par différences centrées sur deux cases, sans trigonométrie flottante. */
export function computeSlope(elevation: Int16Array): Uint8Array {
  const slope = new Uint8Array(CELLS);
  for (let row = 0; row < ROWS; row++) {
    const base = row * COLS;
    const up = row > 0 ? base - COLS : base;
    const down = row < ROWS - 1 ? base + COLS : base;
    for (let col = 0; col < COLS; col++) {
      const west = col > 0 ? col - 1 : col;
      const east = col < COLS - 1 ? col + 1 : col;
      const gx = elevation[base + east] - elevation[base + west];
      const gy = elevation[down + col] - elevation[up + col];
      const g = isqrt(gx * gx + gy * gy);
      slope[base + col] = slopeDegrees(g, SPAN_M);
    }
  }
  return slope;
}

let cached: ElevationField | null = null;

/** Construit (et met en cache) le champ d'altitude et de pente. */
export function buildElevation(): ElevationField {
  if (cached) return cached;
  const elevation = new Int16Array(CELLS);
  interpolate(elevation);
  addRidges(elevation);
  carveValleys(elevation);
  addRoughness(elevation);
  pinAnchors(elevation);
  clampField(elevation);
  flattenBogs(elevation);
  enforceDownhill(elevation);
  cached = { elevation, slope: computeSlope(elevation) };
  return cached;
}
