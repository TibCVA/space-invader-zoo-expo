/** Classification des biomes du Forez. */
import {
  CELL_BRIDGE,
  CELL_BUILDABLE,
  CELL_CACHE,
  CELL_EDGE,
  CELL_PASSABLE,
  CELL_ROAD,
} from '@auvergne/engine';
import { CELLS, COLS, NDC, NDR, ROWS, T } from './grid.js';
import { buildHydrography } from './hydrography.js';
import type { Octave } from '../noise.js';
import { CANOPY_OCTAVES, MOISTURE_OCTAVES, fractalNoise } from './noise.js';
import { ROAD_MAJOR } from './roads.js';

/** Graine fixe des champs d'humidité et de couvert. */
const MOISTURE_SEED = 0x48756d69;
const CANOPY_SEED = 0x466f7265 ^ 0x5a5a5a5a;

/** Distance à l'eau au-delà de laquelle l'influence hydrique est nulle. */
const WATER_INFLUENCE = 8;

/** Distance de Tchebychev à l'eau courante, plafonnée. */
export function distanceToWater(): Uint8Array {
  const hydro = buildHydrography();
  const dist = new Uint8Array(CELLS).fill(63);
  const queue = new Int32Array(CELLS);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < CELLS; i++) {
    if (hydro.water[i] === 1) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur];
    if (d >= 62) continue;
    const col = cur % COLS;
    const row = (cur / COLS) | 0;
    for (let k = 0; k < 8; k++) {
      const nc = col + NDC[k];
      const nr = row + NDR[k];
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const j = nr * COLS + nc;
      if (dist[j] <= d + 1) continue;
      dist[j] = d + 1;
      queue[tail++] = j;
    }
  }
  return dist;
}

/* ── Seuils ─────────────────────────────────────────────────────────────── */

/** Pente qui devient rocher (barre rocheuse). */
const CLIFF_SLOPE = 14;
/** Pente au-delà de laquelle la barre devient falaise, infranchissable. */
const FALAISE_SLOPE = 25;
/** Altitude où l'arbre renonce : au-dessus, les hautes-chaumes. */
const MOOR_ALTITUDE = 1000;
/** Pente à partir de laquelle une case est classée « forte pente ». */
const STEEP_SLOPE = 10;
/** Pente maximale d'un fond marécageux. */
const MARSH_SLOPE = 4;
/** Humidité au-delà de laquelle un fond plat devient zone humide. */
const MARSH_MOISTURE = 152;
/** Pente maximale d'une case constructible. */
const BUILDABLE_SLOPE = 8;

/** Altitude à partir de laquelle l'eau ne s'en va plus : les tourbières. */
const BOG_ALTITUDE = 900;
/** Pente au-delà de laquelle l'eau s'écoule, même en altitude. */
const BOG_MAX_SLOPE = 5;
/** Humidité exigée d'un replat d'altitude pour devenir tourbière. */
const BOG_MOISTURE = 132;

/** Seuil d'humidité au-delà duquel un fond plat devient zone humide. */
function seuilTourbiere(alt: number, slope: number): number {
  if (alt >= BOG_ALTITUDE && slope <= BOG_MAX_SLOPE) return BOG_MOISTURE;
  return MARSH_MOISTURE;
}

/**
 * Les bois écrits : le pays de Viscomtat est un pays de sapins, et la carte en faisait un pré. La futaie s'éclaircit
 * vers ses bords, et un bruit court y découpe clairières et avancées : un bois n'a pas de coins.
 */
const FUTAIES: readonly { col: number; row: number; rayon: number; plus: number }[] = [
  { col: 31, row: 101, rayon: 14, plus: 92 },
];
const CLAIRIERES: readonly Octave[] = [
  { cell: 7, amp: 62 },
  { cell: 3, amp: 26 },
];

function futaieEcrite(col: number, row: number): number {
  let total = 0;
  for (const f of FUTAIES) {
    const d2 = (col - f.col) ** 2 + (row - f.row) ** 2;
    /* Un tiers de plus que le rayon, pour que la lisière déborde un peu. */
    const large = Math.trunc((f.rayon * f.rayon * 16) / 9);
    if (d2 >= large) continue;
    total += Math.trunc((f.plus * (large - d2)) / large) + Math.trunc(fractalNoise(col, row, CANOPY_SEED + 1, CLAIRIERES) / 2);
  }
  return total;
}

/** Ce qui se franchit, et ce qui ferme. */
export function franchissable(code: number): boolean {
  return code !== T.eau && code !== T.falaise && code !== T.rocher;
}

/**
 * Ce qui peut abriter quelque chose : le couvert des bois, les gouilles d'une tourbière, et la lande — qui n'a pas
 * d'arbre mais ses blocs erratiques, ses murets de pierre sèche et ses cairns de berger.
 */
export function couvre(code: number): boolean {
  return code === T.foret || code === T.humide || code === T.lande;
}

/** Classe les biomes et lève les drapeaux de case. */
export function classifyTerrain(
  elevation: Int16Array,
  slope: Uint8Array,
  road: Uint8Array,
  bridge: Uint8Array,
): { terrain: Uint8Array; flags: Uint16Array } {
  const hydro = buildHydrography();
  const distWater = distanceToWater();
  const terrain = new Uint8Array(CELLS);
  const flags = new Uint16Array(CELLS);

  for (let row = 0; row < ROWS; row++) {
    const base = row * COLS;
    for (let col = 0; col < COLS; col++) {
      const i = base + col;
      const alt = elevation[i];
      const s = slope[i];

      /* Humidité : bruit lent, proximité de l'eau, platitude, altitude. */
      let wet = 100 + Math.trunc(fractalNoise(col, row, MOISTURE_SEED, MOISTURE_OCTAVES) / 2);
      const dw = distWater[i];
      if (dw < WATER_INFLUENCE) wet += (WATER_INFLUENCE - dw) * 3;
      if (s <= 4) wet += 14;
      else wet -= Math.min(40, s);
      if (alt > 1000) wet += 12;

      /* Biome. */
      let code: number;
      if (hydro.water[i] === 1) {
        code = T.eau;
      } else if (hydro.bog[i] === 1) {
        code = T.humide;
      } else if (s >= FALAISE_SLOPE) {
        code = T.falaise;
      } else if (s >= CLIFF_SLOPE) {
        code = T.rocher;
      } else if (alt >= MOOR_ALTITUDE) {
        /* Les hautes-chaumes : au-dessus de la limite de l'arbre, ce qui
           n'est ni roche ni tourbière est de la lande rase. Elle passe AVANT
           la forte pente parce qu'une croupe de crête à quinze degrés est une
           chaume, pas un versant boisé. */
        code = T.lande;
      } else if (s >= STEEP_SLOPE) {
        code = T.pente;
      } else if (s <= MARSH_SLOPE && wet >= seuilTourbiere(alt, s)) {
        code = T.humide;
      } else {
        let wood = Math.trunc(fractalNoise(col, row, CANOPY_SEED, CANOPY_OCTAVES) / 2);
        wood += Math.trunc((alt - 740) / 7);
        if (dw < 7) wood -= (7 - dw) * 9;
        if (wet >= 140) wood -= 18;
        wood += futaieEcrite(col, row);
        code = wood > 11 ? T.foret : T.prairie;
      }

      /* Voies : la chaussée et les chemins passent par-dessus le biome. */
      const r = road[i];
      if (r !== 0 && code !== T.eau) code = r === ROAD_MAJOR ? T.route : T.chemin;

      terrain[i] = code;

      /* Drapeaux. */
      let f = 0;
      const bridged = bridge[i] === 1 || (code === T.eau && hydro.crossing[i] === 1);
      if (franchissable(code)) f |= CELL_PASSABLE;
      if (bridged) f |= CELL_BRIDGE | CELL_PASSABLE;
      if (r !== 0) f |= CELL_ROAD;
      /* Ce qui peut abriter quelque chose : le couvert des bois, le chaos rocheux, les gouilles d'une tourbière —
         et la lande, qui n'a pas d'arbre mais ses blocs erratiques, ses murets de pierre sèche et ses cairns de
         berger. */
      if (couvre(code)) f |= CELL_CACHE;
      /* On bâtit sur l'herbe, sous le couvert — et sur la chaume : les hautes-chaumes du Forez portent les
         jasseries, ces burons d'estive où l'on montait faire la fourme tout l'été. */
      if (
        s <= BUILDABLE_SLOPE &&
        (code === T.prairie || code === T.foret || code === T.lande) &&
        r === 0 &&
        dw >= 2
      ) {
        f |= CELL_BUILDABLE;
      }
      flags[i] = f;
    }
  }

  return { terrain, flags };
}

/** Marque les lisières : toute case dont un voisin orthogonal change de terrain. */
export function markEdges(terrain: Uint8Array, flags: Uint16Array): void {
  for (let row = 0; row < ROWS; row++) {
    const base = row * COLS;
    for (let col = 0; col < COLS; col++) {
      const i = base + col;
      const t = terrain[i];
      let edge = false;
      if (col > 0 && terrain[i - 1] !== t) edge = true;
      else if (col < COLS - 1 && terrain[i + 1] !== t) edge = true;
      else if (row > 0 && terrain[i - COLS] !== t) edge = true;
      else if (row < ROWS - 1 && terrain[i + COLS] !== t) edge = true;
      if (edge) flags[i] |= CELL_EDGE;
      else flags[i] &= ~CELL_EDGE;
    }
  }
}
