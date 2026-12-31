/**
 * Où un poste tient-il vraiment la voie ? Là où l'éviter coûte cher. Ce fichier mesure, sur place, le détour qu'une
 * garde impose à qui refuse de la combattre : c'est ce qui sépare un col d'un bivouac au milieu d'un pré.
 */
import { CELL_PASSABLE, CELL_ROAD, TERRAINS, TERRAIN_COST } from '@auvergne/engine';
import { CELLS, COLS, IntHeap, NDC, NDR, ROWS, T } from './grid.js';

/** Rayon regardé autour du poste, en cases. */
const RAYON = 12;
const COTE = 2 * RAYON + 1;
/** Où l'on se place de part et d'autre du poste pour comparer, en pas le long de la voie. */
const PAS = 6;
/** Détour retenu quand aucun chemin ne contourne le poste dans le rayon regardé. */
const SANS_DETOUR = 4000;

export interface Pays {
  terrain: Uint8Array;
  flags: Uint16Array;
}

const COUT: readonly number[] = TERRAINS.map((t) => (t === 'eau' ? TERRAIN_COST.chemin : TERRAIN_COST[t]));
const estVoie = (w: Pays, i: number): boolean => (w.flags[i] & CELL_ROAD) !== 0 && (w.flags[i] & CELL_PASSABLE) !== 0;

const tas = new IntHeap(4096);
const dist = new Int32Array(COTE * COTE);

/** Coût de marche de `de` à `vers` sans sortir de la fenêtre centrée sur `centre` ; `ferme` interdit des cases. */
function marcheLocale(w: Pays, centre: number, de: number, vers: number, ferme: (i: number) => boolean): number {
  const c0 = (centre % COLS) - RAYON;
  const r0 = ((centre / COLS) | 0) - RAYON;
  const loc = (i: number): number => (((i / COLS) | 0) - r0) * COTE + (i % COLS) - c0;
  dist.fill(0x7fffffff);
  tas.clear();
  dist[loc(de)] = 0;
  tas.push(0, de);
  while (tas.length > 0) {
    const i = tas.pop();
    const g = dist[loc(i)];
    if (i === vers) return g;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    for (let k = 0; k < 8; k++) {
      const c = col + NDC[k];
      const r = row + NDR[k];
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || c < c0 || r < r0 || c >= c0 + COTE || r >= r0 + COTE) continue;
      const j = r * COLS + c;
      if ((w.flags[j] & CELL_PASSABLE) === 0 || ferme(j)) continue;
      const pas = COUT[w.terrain[j]];
      const g2 = g + (NDC[k] !== 0 && NDR[k] !== 0 ? Math.trunc((pas * 141) / 100) : pas);
      if (g2 >= SANS_DETOUR || g2 >= dist[loc(j)]) continue;
      dist[loc(j)] = g2;
      tas.push(g2, j);
    }
  }
  return SANS_DETOUR;
}

/** Les bouts de voie à `PAS` cases du poste, un par direction ou presque. */
function boutsDe(w: Pays, i: number): number[] {
  const vus = new Map<number, number>([[i, 0]]);
  const file = [i];
  const bouts: number[] = [];
  for (let t = 0; t < file.length; t++) {
    const k = file[t];
    const pas = vus.get(k) as number;
    if (pas === PAS) {
      bouts.push(k);
      continue;
    }
    for (let v = 0; v < 8; v++) {
      const c = (k % COLS) + NDC[v];
      const r = ((k / COLS) | 0) + NDR[v];
      const j = r * COLS + c;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || vus.has(j) || !estVoie(w, j)) continue;
      vus.set(j, pas + 1);
      file.push(j);
    }
  }
  return bouts;
}

/** Le pire détour, en points de marche, entre deux bouts de la voie que le poste coupe, `emprise` fermée. */
export function detourImpose(w: Pays, i: number, emprise: readonly number[]): number {
  const bouts = boutsDe(w, i).slice(0, 6);
  let pire = 0;
  for (let a = 0; a < bouts.length; a++) {
    for (let z = a + 1; z < bouts.length; z++) {
      const libre = marcheLocale(w, i, bouts[a], bouts[z], () => false);
      if (libre >= SANS_DETOUR) continue;
      const ferme = marcheLocale(w, i, bouts[a], bouts[z], (j) => j === i || emprise.includes(j));
      pire = Math.max(pire, ferme - libre);
    }
  }
  return pire;
}

/** Une troupe de la voie rejoint-elle l'autre bord sans s'éloigner de plus de trois cases ? Alors le poste ne tient rien. */
function seContourne(w: Pays, i: number, emprise: readonly number[]): boolean {
  const col = i % COLS;
  const row = (i / COLS) | 0;
  const libre = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS || Math.max(Math.abs(c - col), Math.abs(r - row)) > 3) return false;
    const j = r * COLS + c;
    return j !== i && (w.flags[j] & CELL_PASSABLE) !== 0 && !emprise.includes(j);
  };
  const voisins: number[] = [];
  for (let k = 0; k < 8; k++) if (libre(col + NDC[k], row + NDR[k]) && estVoie(w, i + NDR[k] * COLS + NDC[k])) voisins.push(i + NDR[k] * COLS + NDC[k]);
  if (voisins.length < 2) return true;
  const vus = new Set<number>([voisins[0]]);
  const file = [voisins[0]];
  for (let t = 0; t < file.length; t++) {
    for (let k = 0; k < 8; k++) {
      const c = (file[t] % COLS) + NDC[k];
      const r = ((file[t] / COLS) | 0) + NDR[k];
      const j = r * COLS + c;
      if (vus.has(j) || !libre(c, r)) continue;
      vus.add(j);
      file.push(j);
    }
  }
  return voisins.every((v) => vus.has(v));
}

/** Les deux flancs qu'aurait un poste ici, comme les pose le semeur : hors voie, hors eau, praticables. */
const AUTOUR = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]] as const;
export function flancsNus(w: Pays, i: number): number[] {
  const l: number[] = [];
  for (const [dc, dr] of AUTOUR) {
    const c = (i % COLS) + dc;
    const r = ((i / COLS) | 0) + dr;
    if (l.length >= 2 || c < 1 || r < 1 || c >= COLS - 1 || r >= ROWS - 1) continue;
    const j = r * COLS + c;
    if ((w.flags[j] & CELL_PASSABLE) !== 0 && (w.flags[j] & CELL_ROAD) === 0 && w.terrain[j] !== T.eau) l.push(j);
  }
  return l;
}

export interface Passage {
  i: number;
  detour: number;
  /** Trois : un vrai verrou ; deux : plus d'un cinquième de journée ; un : on le sent ; zéro : on en fait le tour. */
  classe: number;
}

/** Une mémoire par terrain : la carte aérée a quelques ponts de plus, et ses passages ne sont pas ceux de l'autre. */
const memoires = new Map<number, Passage[]>();

function empreinte(w: Pays): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < CELLS; i++) h = Math.imul(h ^ (w.terrain[i] | (w.flags[i] << 8)), 0x01000193);
  return h;
}

/** Toutes les cases de voie qui peuvent tenir un passage. Le terrain est fixe : on ne les cherche qu'une fois. */
export function passagesDuPays(w: Pays): Passage[] {
  const clef = empreinte(w);
  let memoire = memoires.get(clef);
  if (memoire === undefined) {
    memoire = [];
    if (memoires.size >= 4) memoires.clear();
    memoires.set(clef, memoire);
    for (let row = 6; row < ROWS - 6; row++) {
      for (let col = 6; col < COLS - 6; col++) {
        const i = row * COLS + col;
        if (!estVoie(w, i) || w.terrain[i] === T.eau) continue;
        const flancs = flancsNus(w, i);
        const detour = seContourne(w, i, flancs) ? 0 : detourImpose(w, i, flancs);
        memoire.push({ i, detour, classe: detour >= 1200 ? 3 : detour >= 400 ? 2 : detour >= 200 ? 1 : 0 });
      }
    }
  }
  return memoire.slice();
}

/** Peut-on encore aller du premier de ces lieux à tous les autres sans passer par une case tenue ? */
export function toutSeRejoint(w: Pays, lieux: readonly number[], tenues: ReadonlySet<number>): boolean {
  const vu = new Uint8Array(CELLS);
  const file = new Int32Array(CELLS);
  let queue = 0;
  vu[lieux[0]] = 1;
  file[queue++] = lieux[0];
  for (let t = 0; t < queue; t++) {
    const col = file[t] % COLS;
    const row = (file[t] / COLS) | 0;
    for (let k = 0; k < 8; k++) {
      const c = col + NDC[k];
      const r = row + NDR[k];
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const j = r * COLS + c;
      if (vu[j] === 1 || (w.flags[j] & CELL_PASSABLE) === 0 || tenues.has(j)) continue;
      vu[j] = 1;
      file[queue++] = j;
    }
  }
  return lieux.every((i) => vu[i] === 1);
}
