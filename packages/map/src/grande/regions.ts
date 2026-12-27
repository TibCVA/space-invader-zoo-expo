/** Les douze régions de jeu (document maître §3.5), découpées géographiquement. */
import { REGIONS, type MapCoord, type RegionId } from '@auvergne/engine';
import { FOREZ_ANCHORS, type AnchorKey } from './anchors.js';
import { CELLS, COLS, ROWS } from './grid.js';
import { ROAD_MAJOR } from './roads.js';

const R = (id: RegionId): number => REGIONS.indexOf(id);

interface Seed {
  col: number;
  row: number;
  region: RegionId;
}

const s = (col: number, row: number, region: RegionId): Seed => ({ col, row, region });

/** Germes des régions. */
const SEEDS: readonly Seed[] = [
  // 1 — Les Hauts d'Arconsat
  s(74, 16, 'hauts_arconsat'),
  s(82, 6, 'hauts_arconsat'),
  s(64, 10, 'hauts_arconsat'),
  s(79, 27, 'hauts_arconsat'),
  s(69, 37, 'hauts_arconsat'),
  s(59, 17, 'hauts_arconsat'),
  s(75, 7, 'hauts_arconsat'),
  s(84, 38, 'hauts_arconsat'),
  // 2 — La Vallée de la Durolle
  s(57, 30, 'vallee_durolle'),
  s(41, 27, 'vallee_durolle'),
  s(25, 26, 'vallee_durolle'),
  s(8, 20, 'vallee_durolle'),
  s(37, 7, 'vallee_durolle'),
  s(47, 47, 'vallee_durolle'),
  s(18, 48, 'vallee_durolle'),
  // 3 — Le Lac et les Sagnes
  s(69, 60, 'lac_sagnes'),
  s(62, 71, 'lac_sagnes'),
  s(75, 48, 'lac_sagnes'),
  s(59, 83, 'lac_sagnes'),
  s(72, 81, 'lac_sagnes'),
  // 4 — La Maison du Trésor
  s(91, 71, 'maison_tresor'),
  // 5 — La Châtellenie de Cervières
  s(133, 75, 'chatellenie_cervieres'),
  s(146, 58, 'chatellenie_cervieres'),
  s(150, 88, 'chatellenie_cervieres'),
  s(125, 56, 'chatellenie_cervieres'),
  s(139, 28, 'chatellenie_cervieres'),
  s(156, 10, 'chatellenie_cervieres'),
  s(154, 110, 'chatellenie_cervieres'),
  // 6 — Les Futaies de Viscomtat
  s(37, 104, 'futaies_viscomtat'),
  s(21, 93, 'futaies_viscomtat'),
  s(48, 117, 'futaies_viscomtat'),
  s(13, 120, 'futaies_viscomtat'),
  s(28, 135, 'futaies_viscomtat'),
  s(6, 93, 'futaies_viscomtat'),
  // 7 — Le Cœur des Bois Noirs
  s(96, 95, 'coeur_bois_noirs'),
  s(105, 83, 'coeur_bois_noirs'),
  s(108, 60, 'coeur_bois_noirs'),
  s(101, 38, 'coeur_bois_noirs'),
  s(112, 14, 'coeur_bois_noirs'),
  s(91, 111, 'coeur_bois_noirs'),
  s(108, 120, 'coeur_bois_noirs'),
  s(82, 93, 'coeur_bois_noirs'),
  // 8 — Le Pays de Noirétable
  s(126, 120, 'pays_noiretable'),
  s(143, 125, 'pays_noiretable'),
  s(132, 147, 'pays_noiretable'),
  s(152, 148, 'pays_noiretable'),
  s(118, 137, 'pays_noiretable'),
  s(147, 184, 'pays_noiretable'),
  s(129, 178, 'pays_noiretable'),
  s(144, 212, 'pays_noiretable'),
  s(154, 243, 'pays_noiretable'),
  // 9 — L'Hermitage et Peyrotine
  s(78, 158, 'hermitage_peyrotine'),
  s(89, 150, 'hermitage_peyrotine'),
  s(95, 169, 'hermitage_peyrotine'),
  s(69, 147, 'hermitage_peyrotine'),
  s(105, 155, 'hermitage_peyrotine'),
  s(81, 181, 'hermitage_peyrotine'),
  s(65, 187, 'hermitage_peyrotine'),
  s(101, 187, 'hermitage_peyrotine'),
  // 10 — Vollore et Pamole
  s(34, 167, 'vollore_pamole'),
  s(50, 174, 'vollore_pamole'),
  s(41, 147, 'vollore_pamole'),
  s(18, 169, 'vollore_pamole'),
  s(57, 192, 'vollore_pamole'),
  s(28, 195, 'vollore_pamole'),
  s(8, 189, 'vollore_pamole'),
  s(38, 212, 'vollore_pamole'),
  s(17, 216, 'vollore_pamole'),
  // 11 — La Marche de La Renaudie
  s(82, 238, 'marche_renaudie'),
  s(59, 224, 'marche_renaudie'),
  s(108, 219, 'marche_renaudie'),
  s(102, 253, 'marche_renaudie'),
  s(58, 253, 'marche_renaudie'),
  s(123, 231, 'marche_renaudie'),
  s(37, 249, 'marche_renaudie'),
  s(79, 212, 'marche_renaudie'),
];

/** Région propre de chaque ancrage, imposée dans un disque autour de lui. */
const ANCHOR_REGION: Readonly<Record<AnchorKey, RegionId>> = {
  arconsat: 'hauts_arconsat',
  col_st_thomas: 'hauts_arconsat',
  chabreloche: 'vallee_durolle',
  le_lac: 'lac_sagnes',
  col_sagnes: 'lac_sagnes',
  maison_tresor: 'maison_tresor',
  chemin_tresor: 'maison_tresor',
  cervieres: 'chatellenie_cervieres',
  porte_farges: 'chatellenie_cervieres',
  porte_bise: 'chatellenie_cervieres',
  viscomtat: 'futaies_viscomtat',
  noiretable: 'pays_noiretable',
  hermitage: 'hermitage_peyrotine',
  peyrotine: 'hermitage_peyrotine',
  vollore: 'vollore_pamole',
  pamole: 'vollore_pamole',
  renaudie: 'marche_renaudie',
  bois_noirs: 'coeur_bois_noirs',
  bois_noirs_est: 'coeur_bois_noirs',
  chausseterre: 'chatellenie_cervieres',
  les_salles: 'chatellenie_cervieres',
  cornillon: 'futaies_viscomtat',
  chatelard: 'pays_noiretable',
  la_chamba: 'marche_renaudie',
  chambonie: 'marche_renaudie',
  clavelieres: 'vollore_pamole',
};

/** Rayon de la clairière fortifiée de la Maison du Trésor, en cases. */
const TREASURE_RADIUS = 10;
/** Rayon du noyau conservé autour d'un bourg ou d'un monument. */
const CORE_RADIUS = 4;
/** Demi-largeur du corridor marchand, en cases. */
const CORRIDOR_RADIUS = 3;

function stampDisc(region: Uint8Array, at: MapCoord, radius: number, value: number): void {
  const r2 = radius * radius;
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      if (dc * dc + dr * dr > r2) continue;
      const col = at.col + dc;
      const row = at.row + dr;
      if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
      region[row * COLS + col] = value;
    }
  }
}

/** Découpe les douze régions. `road` sert à tracer le corridor marchand. */
export function assignRegions(road: Uint8Array): Uint8Array {
  const region = new Uint8Array(CELLS);

  const n = SEEDS.length;
  const sc = new Int32Array(n);
  const sr = new Int32Array(n);
  const sv = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    sc[k] = SEEDS[k].col;
    sr[k] = SEEDS[k].row;
    sv[k] = R(SEEDS[k].region);
  }

  for (let row = 0; row < ROWS; row++) {
    const base = row * COLS;
    for (let col = 0; col < COLS; col++) {
      let best = 0;
      let bestD = Number.MAX_SAFE_INTEGER;
      for (let k = 0; k < n; k++) {
        const dc = sc[k] - col;
        const dr = sr[k] - row;
        const d = dc * dc + dr * dr;
        if (d < bestD) {
          bestD = d;
          best = sv[k];
        }
      }
      region[base + col] = best;
    }
  }

  // 2 — Corridor de la Grande Chaussée des Marchands.
  const corridor = R('grande_chaussee');
  const r2 = CORRIDOR_RADIUS * CORRIDOR_RADIUS;
  const majors: number[] = [];
  for (let i = 0; i < CELLS; i++) if (road[i] === ROAD_MAJOR) majors.push(i);
  for (const i of majors) {
    const col = i % COLS;
    const row = (i / COLS) | 0;
    for (let dr = -CORRIDOR_RADIUS; dr <= CORRIDOR_RADIUS; dr++) {
      for (let dc = -CORRIDOR_RADIUS; dc <= CORRIDOR_RADIUS; dc++) {
        if (dc * dc + dr * dr > r2) continue;
        const nc = col + dc;
        const nr = row + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        region[nr * COLS + nc] = corridor;
      }
    }
  }

  // 3 — Noyaux : la clairière du Trésor, puis les bourgs et monuments.
  for (const a of FOREZ_ANCHORS) {
    if (a.key !== 'maison_tresor') continue;
    stampDisc(region, { col: a.col, row: a.row }, TREASURE_RADIUS, R('maison_tresor'));
  }
  for (const a of FOREZ_ANCHORS) {
    if (a.key === 'maison_tresor' || a.key === 'chemin_tresor') continue;
    stampDisc(region, { col: a.col, row: a.row }, CORE_RADIUS, R(ANCHOR_REGION[a.key]));
  }

  return region;
}
