/** Réseau viaire du Forez. */
import type { MapCoord } from '@auvergne/engine';
import { anchorCell } from './anchors.js';
import { CELLS, COLS, IntHeap, NDC, NDR, ROWS, idx } from './grid.js';
import { buildHydrography } from './hydrography.js';

/** Valeur de `road` : aucune voie. */
export const ROAD_NONE = 0;
/** Valeur de `road` : chemin (coût 85). */
export const ROAD_PATH = 1;
/** Valeur de `road` : grande chaussée (coût 70). */
export const ROAD_MAJOR = 2;

export interface RoadDef {
  key: string;
  label: string;
  major: boolean;
  /** Points de passage imposés, dans l'ordre. */
  waypoints: readonly MapCoord[];
}

const c = (col: number, row: number): MapCoord => ({ col, row });
const A = anchorCell;

/* ── Itinéraires ────────────────────────────────────────────────────────── */

function roadDefs(): RoadDef[] {
  return [
    {
      key: 'grande_chaussee',
      label: 'la Grande Chaussée des Marchands',
      major: true,
      waypoints: [
        c(61, 0),
        A('chabreloche'),
        c(65, 47),
        A('le_lac'),
        c(79, 66),
        A('maison_tresor'),
        c(105, 87),
        c(118, 104),
        A('noiretable'),
        c(127, 144),
        c(123, 169),
        c(113, 192),
        c(102, 214),
        A('renaudie'),
        c(79, 261),
      ],
    },
    {
      key: 'chaussee_thiers',
      label: 'la branche de Thiers',
      major: true,
      waypoints: [A('chabreloche'), c(37, 26), c(18, 21), c(0, 17)],
    },
    {
      key: 'chaussee_cervieres',
      label: 'la chaussée du Fil d’Or',
      major: true,
      waypoints: [A('maison_tresor'), c(112, 73), A('cervieres'), c(147, 71), c(159, 68)],
    },
    {
      key: 'arconsat_chabreloche',
      label: "le chemin d'Arconsat à Chabreloche",
      major: false,
      waypoints: [A('arconsat'), c(65, 21), A('chabreloche')],
    },
    {
      key: 'arconsat_lac',
      label: 'le chemin des Hauts au Lac',
      major: false,
      waypoints: [A('arconsat'), c(76, 33), c(75, 48), A('le_lac')],
    },
    {
      key: 'arconsat_bois_noirs',
      label: "le chemin de crête d'Arconsat",
      major: false,
      waypoints: [A('arconsat'), c(85, 27), c(91, 48), c(95, 71), A('bois_noirs_est')],
    },
    {
      /* La D 324 / D 1 d'aujourd'hui : le vieux passage Forez-Auvergne à la
         limite des deux pays, par le col Saint-Thomas (930 m). Sur la carte,
         c'est le second lien du nord — d'Arconsat vers Cervières par les
         hauteurs — et son col est un poste gardé (lot 1.7). */
      key: 'route_forez_auvergne',
      label: 'la vieille route Forez-Auvergne',
      major: false,
      waypoints: [A('arconsat'), c(93, 17), A('col_st_thomas'), c(125, 44), A('cervieres')],
    },
    {
      key: 'lac_sagnes',
      label: 'le chemin du Col des Sagnes',
      major: false,
      waypoints: [A('le_lac'), c(65, 66), A('col_sagnes')],
    },
    {
      key: 'sagnes_tresor',
      label: 'le chemin des Sagnes à la Maison du Trésor',
      major: false,
      waypoints: [A('col_sagnes'), c(75, 74), A('maison_tresor')],
    },
    {
      key: 'tresor_chemin',
      label: 'le Chemin du Trésor',
      major: false,
      waypoints: [A('maison_tresor'), A('chemin_tresor'), c(99, 73)],
    },
    {
      key: 'tresor_bois_noirs',
      label: 'le sentier des Bois Noirs',
      major: false,
      waypoints: [A('maison_tresor'), c(93, 83), A('bois_noirs')],
    },
    {
      key: 'bois_noirs_noiretable',
      label: 'le sentier de la Vouivre',
      major: false,
      waypoints: [A('bois_noirs'), c(105, 108), c(116, 114), A('noiretable')],
    },
    {
      key: 'bois_noirs_cervieres',
      label: 'le sentier des Brumes',
      major: false,
      waypoints: [A('bois_noirs'), c(112, 88), c(123, 83), A('cervieres')],
    },
    {
      key: 'cervieres_noiretable',
      label: 'le chemin de Cervières à Noirétable',
      major: false,
      waypoints: [A('cervieres'), c(133, 95), A('noiretable')],
    },
    {
      key: 'cervieres_farges',
      label: 'le chemin des Farges',
      major: false,
      waypoints: [A('porte_farges'), c(139, 84), c(147, 95), c(156, 105)],
    },
    {
      key: 'chabreloche_viscomtat',
      label: 'le chemin de Chabreloche à Viscomtat',
      major: false,
      waypoints: [A('chabreloche'), c(50, 51), c(44, 77), A('viscomtat')],
    },
    {
      key: 'viscomtat_sagnes',
      label: 'le chemin des Hautes-Futaies',
      major: false,
      waypoints: [A('viscomtat'), c(48, 93), c(57, 83), A('col_sagnes')],
    },
    {
      key: 'viscomtat_ouest',
      label: 'le chemin de la Dore',
      major: false,
      waypoints: [A('viscomtat'), c(21, 105), c(0, 103)],
    },
    {
      key: 'viscomtat_vollore',
      label: 'le chemin de Viscomtat à Vollore',
      major: false,
      waypoints: [A('viscomtat'), c(33, 131), A('vollore')],
    },
    {
      key: 'vollore_pamole',
      label: 'le chemin de Pierre Pamole',
      major: false,
      waypoints: [A('vollore'), c(42, 169), A('pamole')],
    },
    {
      key: 'vollore_ouest',
      label: 'le chemin des carrières',
      major: false,
      waypoints: [A('vollore'), c(18, 162), c(0, 158)],
    },
    {
      key: 'pamole_hermitage',
      label: "le chemin de Pamole à l'Hermitage",
      major: false,
      waypoints: [A('pamole'), c(62, 169), A('hermitage')],
    },
    {
      key: 'hermitage_peyrotine',
      label: 'le chemin de dévotion',
      major: false,
      waypoints: [A('hermitage'), c(84, 152), A('peyrotine')],
    },
    {
      key: 'peyrotine_noiretable',
      label: 'le chemin de la Peyrotine',
      major: false,
      waypoints: [A('peyrotine'), c(103, 141), c(116, 131), A('noiretable')],
    },
    {
      key: 'hermitage_viscomtat',
      label: "le chemin de l'Hermitage aux Futaies",
      major: false,
      waypoints: [A('hermitage'), c(59, 148), c(45, 125), A('viscomtat')],
    },
    {
      key: 'hermitage_renaudie',
      label: "le chemin de l'Hermitage à La Renaudie",
      major: false,
      waypoints: [A('hermitage'), c(78, 189), c(79, 214), A('renaudie')],
    },
    {
      key: 'vollore_renaudie',
      label: 'le chemin de Vollore à La Renaudie',
      major: false,
      waypoints: [A('vollore'), c(45, 199), c(62, 224), A('renaudie')],
    },
    {
      key: 'renaudie_ouest',
      label: 'le chemin des moulins',
      major: false,
      waypoints: [A('renaudie'), c(59, 235), c(37, 231), c(0, 225)],
    },
    {
      key: 'renaudie_est',
      label: 'le chemin de la Marche',
      major: false,
      waypoints: [A('renaudie'), c(110, 235), c(133, 239), c(159, 243)],
    },
    {
      key: 'noiretable_sud_est',
      label: 'le chemin du Lignon',
      major: false,
      waypoints: [A('noiretable'), c(142, 135), c(154, 145), c(159, 154)],
    },
    {
      key: 'st_thomas_chausseterre',
      label: "la route de Chausseterre",
      major: false,
      waypoints: [A('col_st_thomas'), c(130, 14), A('chausseterre'), c(159, 9)],
    },
    {
      key: 'chausseterre_salles',
      label: "le chemin de Gouttegente",
      major: false,
      waypoints: [A('chausseterre'), c(149, 28), c(146, 48), A('les_salles')],
    },
    {
      key: 'cervieres_salles',
      label: "le chemin des Salles",
      major: false,
      waypoints: [A('cervieres'), A('les_salles'), c(159, 77)],
    },
    {
      key: 'salles_noiretable',
      label: "le chemin de Guirande",
      major: false,
      waypoints: [A('les_salles'), c(148, 97), c(139, 106), A('noiretable')],
    },
    {
      key: 'viscomtat_celles',
      label: "le chemin de Celles",
      major: false,
      waypoints: [A('viscomtat'), A('cornillon'), c(22, 65), c(14, 45), c(18, 21)],
    },
    {
      key: 'peyrotine_chatelard',
      label: "le chemin du Châtelard",
      major: false,
      waypoints: [A('peyrotine'), A('chatelard'), c(127, 146)],
    },
    {
      key: 'bois_noirs_st_thomas',
      label: "le sentier de la Croix de Prie-Dieu",
      major: false,
      waypoints: [A('bois_noirs_est'), c(105, 58), c(111, 40), A('col_st_thomas')],
    },
    {
      key: 'chamba_loge',
      label: "la route du col de la Loge",
      major: false,
      waypoints: [c(102, 214), A('chambonie'), A('la_chamba'), c(137, 224), c(142, 228), c(159, 232)],
    },
    {
      key: 'chamba_vetre',
      label: "le chemin de la Vêtre",
      major: false,
      waypoints: [A('la_chamba'), c(125, 190), c(143, 166), c(145, 141), A('noiretable')],
    },
    {
      key: 'vollore_mousset',
      label: "le chemin du Pas de Mousset",
      major: false,
      waypoints: [A('vollore'), c(49, 154), c(62, 148), A('peyrotine')],
    },
    {
      key: 'clavelieres',
      label: "le chemin des Clavelières",
      major: false,
      waypoints: [c(45, 199), A('clavelieres'), c(0, 206)],
    },
    {
      key: 'chamba_faye',
      label: "le chemin de la Faye des Estives",
      major: false,
      waypoints: [A('chambonie'), c(98, 232), c(95, 246), c(100, 258)],
    },
    {
      key: 'renaudie_mouton',
      label: "le chemin du Grun du Mouton",
      major: false,
      waypoints: [A('renaudie'), c(61, 244), c(45, 242), c(28, 239), c(0, 243)],
    },
    {
      key: 'faye_perouse',
      label: "le chemin de la Pérouse",
      major: false,
      waypoints: [c(95, 246), c(110, 249), c(127, 247), c(142, 248), c(159, 250)],
    },
  ];
}

/* ── Champ viaire ───────────────────────────────────────────────────────── */

export interface RoadField {
  /** ROAD_NONE | ROAD_PATH | ROAD_MAJOR */
  road: Uint8Array;
  /** 1 si la case d'eau porte un pont (ou un gué emprunté par une voie). */
  bridge: Uint8Array;
  /** Tracé complet de la Grande Chaussée, du nord au sud. */
  chausseeCourse: MapCoord[];
  /** Tracé de chaque itinéraire, par clef. */
  courses: Map<string, MapCoord[]>;
}

/** Coût de base d'un pas, avant pénalités. */
const STEP_BASE = 100;
/** Minorant du coût d'un pas, pour l'heuristique du A*. */
const STEP_MIN = 52;
/** Coût d'un pas sur l'eau, hors franchissement aménagé. */
const WATER_COST = 5200;
/** Coût d'un pas sur un gué ou un pont. */
const CROSSING_COST = 260;
/** Ce que coûte un pas dans un mur de crête. */
const MUR_COST = 20000;
/** Marge du corridor de recherche, en cases. */
const CORRIDOR_MARGIN = 90;

interface Tracer {
  elevation: Int16Array;
  slope: Uint8Array;
  water: Uint8Array;
  crossing: Uint8Array;
  bog: Uint8Array;
  /** Les murs de crête : 1 sur ce qu'un chemin doit contourner. */
  mur: Uint8Array;
  road: Uint8Array;
  gScore: Int32Array;
  cameFrom: Int32Array;
  stamp: Int32Array;
  closed: Int32Array;
  generation: number;
  heap: IntHeap;
}

/** Poids du carré de la pente dans le coût d'un pas de tracé. */
const PENTE_POIDS = 7;

function stepCost(t: Tracer, from: number, to: number, diagonal: boolean): number {
  let cost = STEP_BASE;
  const s = t.slope[to];
  cost += Math.trunc((s * s * PENTE_POIDS) / 4);
  const dh = t.elevation[to] - t.elevation[from];
  cost += (dh < 0 ? -dh : dh) * 15;
  if (t.mur[to] === 1) cost += MUR_COST;
  if (t.water[to] === 1) cost += t.crossing[to] === 1 ? CROSSING_COST : WATER_COST;
  else if (t.bog[to] === 1) cost += 220;
  if (t.road[to] !== ROAD_NONE) cost = Math.trunc((cost * 55) / 100);
  if (diagonal) cost = Math.trunc((cost * 141) / 100);
  return cost < 1 ? 1 : cost;
}

function octile(ac: number, ar: number, bc: number, br: number): number {
  const dc = ac > bc ? ac - bc : bc - ac;
  const dr = ar > br ? ar - br : br - ar;
  const diag = dc < dr ? dc : dr;
  const straight = (dc > dr ? dc : dr) - diag;
  return straight * STEP_MIN + Math.trunc((diag * STEP_MIN * 141) / 100);
}

/**
 * A* entre deux cases, restreint à un corridor rectangulaire autour du segment
 * droit. Retourne le tracé (extrémités comprises) ou `null`.
 */
function trace(t: Tracer, from: MapCoord, to: MapCoord, margin: number): MapCoord[] | null {
  const start = idx(from.col, from.row);
  const goal = idx(to.col, to.row);
  if (start === goal) return [{ col: from.col, row: from.row }];

  const minCol = Math.max(0, Math.min(from.col, to.col) - margin);
  const maxCol = Math.min(COLS - 1, Math.max(from.col, to.col) + margin);
  const minRow = Math.max(0, Math.min(from.row, to.row) - margin);
  const maxRow = Math.min(ROWS - 1, Math.max(from.row, to.row) + margin);

  t.generation++;
  const gen = t.generation;
  t.heap.clear();
  t.gScore[start] = 0;
  t.cameFrom[start] = -1;
  t.stamp[start] = gen;
  t.heap.push(octile(from.col, from.row, to.col, to.row), start);

  let guard = 0;
  const maxExpansions = CELLS * 4;
  while (t.heap.length > 0 && guard++ < maxExpansions) {
    const current = t.heap.pop();
    if (current < 0) break;
    if (t.closed[current] === gen) continue;
    t.closed[current] = gen;
    if (current === goal) break;
    const col = current % COLS;
    const row = (current / COLS) | 0;
    const g = t.gScore[current];

    for (let d = 0; d < 8; d++) {
      const dc = NDC[d];
      const dr = NDR[d];
      const nc = col + dc;
      const nr = row + dr;
      if (nc < minCol || nr < minRow || nc > maxCol || nr > maxRow) continue;

      const next = nr * COLS + nc;
      if (t.closed[next] === gen) continue;
      const cost = g + stepCost(t, current, next, dc !== 0 && dr !== 0);
      if (t.stamp[next] === gen && t.gScore[next] <= cost) continue;
      t.stamp[next] = gen;
      t.gScore[next] = cost;
      t.cameFrom[next] = current;
      t.heap.push(cost + octile(nc, nr, to.col, to.row), next);
    }
  }

  if (t.stamp[goal] !== gen) return null;

  const out: MapCoord[] = [];
  let cursor = goal;
  let safety = 0;
  while (cursor >= 0 && safety++ < CELLS) {
    out.push({ col: cursor % COLS, row: (cursor / COLS) | 0 });
    if (cursor === start) break;
    cursor = t.cameFrom[cursor];
  }
  out.reverse();
  return out;
}

/** Trace le réseau viaire complet. */
export function buildRoads(elevation: Int16Array, slope: Uint8Array, mur?: Uint8Array): RoadField {
  const hydro = buildHydrography();
  const road = new Uint8Array(CELLS);
  const bridge = new Uint8Array(CELLS);

  const t: Tracer = {
    elevation,
    slope,
    water: hydro.water,
    crossing: hydro.crossing,
    bog: hydro.bog,
    mur: mur ?? new Uint8Array(CELLS),
    road,
    gScore: new Int32Array(CELLS),
    cameFrom: new Int32Array(CELLS),
    stamp: new Int32Array(CELLS),
    closed: new Int32Array(CELLS),
    generation: 0,
    heap: new IntHeap(1 << 15),
  };

  const courses = new Map<string, MapCoord[]>();
  let chausseeCourse: MapCoord[] = [];

  for (const def of roadDefs()) {
    const full: MapCoord[] = [];
    for (let k = 0; k + 1 < def.waypoints.length; k++) {
      const a = def.waypoints[k];
      const b = def.waypoints[k + 1];
      let seg = trace(t, a, b, CORRIDOR_MARGIN);
      if (!seg) seg = trace(t, a, b, COLS + ROWS);
      if (!seg) continue;
      for (let i = full.length === 0 ? 0 : 1; i < seg.length; i++) full.push(seg[i]);
    }
    if (full.length === 0) continue;

    const value = def.major ? ROAD_MAJOR : ROAD_PATH;
    for (const p of full) {
      const i = idx(p.col, p.row);
      if (road[i] < value) road[i] = value;
      if (hydro.water[i] === 1) bridge[i] = 1;
    }
    courses.set(def.key, full);
    if (def.key === 'grande_chaussee') chausseeCourse = full;
  }

  return { road, bridge, chausseeCourse, courses };
}
