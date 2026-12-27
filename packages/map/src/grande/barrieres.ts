/** Les barrières de crête : ce qui donne un front à la carte. */
import { CELL_BRIDGE, CELL_BUILDABLE, CELL_CACHE, CELL_PASSABLE, CELL_ROAD } from '@auvergne/engine';

import { LIGNES_DE_CRETE } from './elevation.js';
import { CELLS, COLS, IntHeap, ROWS, T } from './grid.js';

/** Demi-largeur du mur, en cases. */
const RAYON_MUR = 1;

/** Nombre de cols par crête. */
const COLS_PAR_CRETE = 2;

/** Écart minimal entre deux cols, en pas le long de la polyligne. */
const ECART_COLS = 34;

/** Les chaînes qui partagent le pays en zones. */
interface ChaineDef {
  key: string;
  label: string;
  de: { col: number; row: number };
  a: { col: number; row: number };
}

const CHAINES: readonly ChaineDef[] = [
  {
    /* Ferme les Hauts d'Arconsat au sud : entre Chabreloche et les futaies,
       jusqu'à rejoindre la ligne de partage des eaux. */
    key: 'barre_nord',
    label: 'la barre du Nord',
    de: { col: 0, row: 46 },
    a: { col: 86, row: 48 },
  },
  {
    /* Ferme les Futaies de Viscomtat au nord ; la crête des Hautes-Futaies les
       ferme déjà à l'est. */
    key: 'barre_futaies_nord',
    label: 'la barre des Futaies',
    de: { col: 0, row: 81 },
    a: { col: 47, row: 88 },
  },
  {
    /* Et au sud, vers les hautes terres de Vollore. */
    key: 'barre_futaies_sud',
    label: 'la barre de Vollore',
    de: { col: 0, row: 134 },
    a: { col: 47, row: 125 },
  },
  {
    /* Sépare la Châtellenie de Cervières du pays de Noirétable. */
    key: 'barre_cervieres_sud',
    label: 'la barre des Farges',
    de: { col: 101, row: 97 },
    a: { col: 159, row: 94 },
  },
  {
    /* Sépare la Marche de La Renaudie de tout le reste. */
    key: 'barre_marche',
    label: 'la barre de la Marche',
    de: { col: 0, row: 194 },
    a: { col: 159, row: 182 },
  },
];

/** Trace le faîte entre deux points : un plus-court-chemin qui paie le manque d'altitude. */
function marcheDeCrete(
  elevation: Int16Array,
  de: { col: number; row: number },
  a: { col: number; row: number },
): number[] {
  const depart = de.row * COLS + de.col;
  const arrivee = a.row * COLS + a.col;
  const cout = new Int32Array(CELLS).fill(0x7fffffff);
  const venuDe = new Int32Array(CELLS).fill(-1);
  const fait = new Uint8Array(CELLS);
  const tas = new IntHeap(1 << 14);
  cout[depart] = 0;
  tas.push(0, depart);

  while (tas.length > 0) {
    const i = tas.pop();
    if (i < 0) break;
    if (fait[i] === 1) continue;
    fait[i] = 1;
    if (i === arrivee) break;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const c = col + dc;
        const r2 = row + dr;
        if (c < 0 || r2 < 0 || c >= COLS || r2 >= ROWS) continue;
        const j = r2 * COLS + c;
        if (fait[j] === 1) continue;
        /* Le plancher garde le tracé court ; l'écart à l'altitude maximale le
           tient sur le faîte. La diagonale ne coûte pas plus : un mur en
           diagonale est aussi étanche qu'un mur droit, dès lors qu'on l'épaissit
           d'une case. */
        const pas = PAS_CRETE + (ALTITUDE_REFERENCE - elevation[j]);
        const total = cout[i] + (pas < 1 ? 1 : pas);
        if (total >= cout[j]) continue;
        cout[j] = total;
        venuDe[j] = i;
        tas.push(total, j);
      }
    }
  }

  if (venuDe[arrivee] < 0 && arrivee !== depart) return [];
  const chemin: number[] = [];
  let cursor = arrivee;
  let garde = 0;
  while (cursor >= 0 && garde++ < CELLS) {
    chemin.push(cursor);
    if (cursor === depart) break;
    cursor = venuDe[cursor];
  }
  chemin.reverse();
  return chemin;
}

/** Plancher du coût d'un pas de marche de crête. */
const PAS_CRETE = 40;
/** Altitude de référence : l'écart à ce plafond est ce qu'on paie. */
const ALTITUDE_REFERENCE = 1265;

/** Un col : le point bas d'une crête, par lequel on passe. */
export interface ColDeCrete {
  crete: string;
  label: string;
  col: number;
  row: number;
  altitude: number;
}

/** Le masque des murs et la liste des cols. */
export interface MasqueBarrieres {
  /** 1 sur les cases murées, cols exclus. */
  mur: Uint8Array;
  cols: ColDeCrete[];
}

/** Les cases de l'axe d'une crête, dans l'ordre du parcours de la polyligne. */
function axeDe(nodes: readonly { col: number; row: number }[]): number[] {
  const vus = new Set<number>();
  const axe: number[] = [];
  for (let s = 0; s + 1 < nodes.length; s++) {
    const a = nodes[s];
    const b = nodes[s + 1];
    const pas = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row));
    for (let k = 0; k <= pas; k++) {
      /* Interpolation entière : la case du milieu du segment à l'étape k. Les
         divisions se font en arrondi au plus proche pour que la ligne ne dérive
         pas d'un côté. */
      const col = a.col + Math.round(((b.col - a.col) * k) / Math.max(1, pas));
      const row = a.row + Math.round(((b.row - a.row) * k) / Math.max(1, pas));
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      const i = row * COLS + col;
      if (vus.has(i)) continue;
      vus.add(i);
      axe.push(i);
    }
  }
  return axe;
}

/** Choisit les cols d'une crête : les points les plus bas de son axe, espacés. */
function colsDe(axe: number[], elevation: Int16Array): number[] {
  const rang = new Map<number, number>();
  axe.forEach((i, k) => rang.set(i, k));
  const tries = axe
    .slice()
    .sort((x, y) => elevation[x] - elevation[y] || x - y);
  const retenus: number[] = [];
  for (const i of tries) {
    if (retenus.length >= COLS_PAR_CRETE) break;
    const k = rang.get(i) ?? 0;
    let tropPres = false;
    for (const j of retenus) {
      if (Math.abs((rang.get(j) ?? 0) - k) < ECART_COLS) {
        tropPres = true;
        break;
      }
    }
    if (!tropPres) retenus.push(i);
  }
  return retenus;
}

/** Le masque des murs de crête, calculé sur la seule élévation. */
export function masqueBarrieres(elevation: Int16Array, protege: Uint8Array): MasqueBarrieres {
  const mur = new Uint8Array(CELLS);
  const cols: ColDeCrete[] = [];
  const breches: { col: number; row: number; dc: number; dr: number }[] = [];

  for (const { key, label, axe } of axesDesBarrieres(elevation)) {
    for (const i of colsDe(axe, elevation)) {
      cols.push({
        crete: key,
        label,
        col: i % COLS,
        row: (i / COLS) | 0,
        altitude: elevation[i],
      });
      /* La brèche se taille en travers de l'axe, large d'une case : à trois de large comme sur la petite carte,
         les murs deux fois plus nombreux laissaient neuf à onze passages entre deux capitales. */
      const k = axe.indexOf(i);
      const avant = axe[Math.max(0, k - 2)];
      const apres = axe[Math.min(axe.length - 1, k + 2)];
      breches.push({
        col: i % COLS,
        row: (i / COLS) | 0,
        dc: -Math.sign(((apres / COLS) | 0) - ((avant / COLS) | 0)),
        dr: Math.sign((apres % COLS) - (avant % COLS)),
      });
    }
    /* Le mur est l'axe dilaté d'une case : trois de large, connexe par les
       côtés, donc étanche au déplacement diagonal. */
    for (const i of axe) {
      const col = i % COLS;
      const row = (i / COLS) | 0;
      for (let dr = -RAYON_MUR; dr <= RAYON_MUR; dr++) {
        for (let dc = -RAYON_MUR; dc <= RAYON_MUR; dc++) {
          const c = col + dc;
          const r2 = row + dr;
          if (c < 0 || r2 < 0 || c >= COLS || r2 >= ROWS) continue;
          mur[r2 * COLS + c] = 1;
        }
      }
    }
  }

  /* Les cols se percent APRÈS que tous les murs sont posés : deux crêtes qui se
     croisent ne doivent pas refermer le col de l'autre. */
  for (const p of breches) {
    for (let k = -RAYON_MUR; k <= RAYON_MUR; k++) {
      const col = p.col + k * p.dc;
      const row = p.row + k * p.dr;
      if (col >= 0 && row >= 0 && col < COLS && row < ROWS) mur[row * COLS + col] = 0;
    }
  }
  for (let i = 0; i < CELLS; i++) if (protege[i] === 1) mur[i] = 0;

  return { mur, cols };
}

/** Un axe de barrière : la ligne de faîte à murer, case par case. */
interface AxeBarriere {
  key: string;
  label: string;
  axe: number[];
}

/** Tous les axes à murer : les crêtes du relief, puis les chaînes de partage. */
let axesCache: AxeBarriere[] | null = null;

function axesDesBarrieres(elevation: Int16Array): AxeBarriere[] {
  if (axesCache) return axesCache;
  const out: AxeBarriere[] = LIGNES_DE_CRETE.map((ligne) => ({
    key: ligne.key,
    label: ligne.label,
    axe: axeDe(ligne.nodes),
  }));
  for (const chaine of CHAINES) {
    out.push({
      key: chaine.key,
      label: chaine.label,
      axe: marcheDeCrete(elevation, chaine.de, chaine.a),
    });
  }
  axesCache = out;
  return out;
}

/** L'état d'un mur, une fois le terrain définitif. */
export interface MurMesure {
  crete: string;
  label: string;
  /** Cases de l'axe de la crête. */
  axe: number;
  /** Cases de l'axe effectivement infranchissables. */
  mur: number;
  /** Trous portés par une voie ou un pont. */
  trousVoie: number;
  /** Trous dans le lit d'un cours d'eau. */
  trousEau: number;
  /** Trous d'une autre cause : emprise protégée, col percé, désenclavement. */
  trousAutres: number;
}

/** Mesure l'intégrité des murs sur le terrain FINAL — après les cols, après le désenclavement, après tout. */
export function integriteDesMurs(
  terrain: Uint8Array,
  flags: Uint16Array,
  elevation: Int16Array,
): MurMesure[] {
  const franchissable = (c: number): boolean => c !== T.eau && c !== T.falaise && c !== T.rocher;
  return axesDesBarrieres(elevation).map(({ key, label, axe }) => {
    const m: MurMesure = {
      crete: key,
      label,
      axe: 0,
      mur: 0,
      trousVoie: 0,
      trousEau: 0,
      trousAutres: 0,
    };
    for (const i of axe) {
      m.axe++;
      if (!franchissable(terrain[i])) {
        m.mur++;
        continue;
      }
      if ((flags[i] & (CELL_ROAD | CELL_BRIDGE)) !== 0) m.trousVoie++;
      else if (terrain[i] === T.eau) m.trousEau++;
      else m.trousAutres++;
    }
    return m;
  });
}

/** Ce qu'a fait la pose, pour le tableau de bord et les tests. */
export interface Barrieres {
  /** Cases effectivement murées. */
  total: number;
  /** Cases du masque épargnées parce qu'une voie ou un pont les occupait. */
  epargnees: number;
  cols: ColDeCrete[];
}

/** Applique le masque au terrain classé. */
export function poserBarrieres(
  terrain: Uint8Array,
  flags: Uint16Array,
  masque: MasqueBarrieres,
): Barrieres {
  let total = 0;
  let epargnees = 0;
  for (let i = 0; i < CELLS; i++) {
    if (masque.mur[i] !== 1) continue;
    /* L'eau et la tourbière restent ce qu'elles sont. */
    if (terrain[i] === T.eau || terrain[i] === T.humide) continue;
    if (terrain[i] === T.rocher || terrain[i] === T.falaise) continue;
    if ((flags[i] & (CELL_ROAD | CELL_BRIDGE)) !== 0) {
      epargnees++;
      continue;
    }
    terrain[i] = T.rocher;
    flags[i] &= ~(CELL_PASSABLE | CELL_BUILDABLE | CELL_CACHE);
    total++;
  }
  return { total, epargnees, cols: masque.cols };
}
