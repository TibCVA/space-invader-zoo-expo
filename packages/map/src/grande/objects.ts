/** Contenu de la carte : ce que la graine change, et ce qu'elle ne change jamais. */
import {
  CELL_BRIDGE,
  CELL_CACHE,
  CELL_PASSABLE,
  CELL_EDGE,
  CELL_ROAD,
  RESOURCE_VALUE,
  TERRAINS,
  TERRAIN_COST,
  createRng,
  nextInt,
  pickWeighted,
  shuffle,
  type ArmyStack,
  type MapCoord,
  type MapObject,
  type MapObjectKind,
  type ResourceKey,
  type RngState,
  type SealId,
  type StartKey,
} from '@auvergne/engine';
import { aerer, empriseDeCite, respire } from '../aerer.js';
import { anchorCell } from './anchors.js';
import { CELLS, COLS, IntHeap, NDC, NDR, ROWS, T, idx } from './grid.js';
import { FORCE_GRANDE_DEMEURE, GRANDES_DEMEURES, GRANDS_REPAIRES } from './grands-lieux.js';
import { ECUS_SAISIS, FORCE_BUREAU, LAISSEZ_PASSER } from './laissez-passer.js';
import { tracerEmbranchements } from './embranchements.js';
import { passagesDuPays, toutSeRejoint } from './passages.js';
import { LIEUX_DITS } from './lieux-dits.js';
import { NEUTRAL_CENTERS, START_KEYS, START_POSITIONS } from './starts.js';
import { distanceToWater } from './terrain.js';

/* ── Contexte ───────────────────────────────────────────────────────────── */

export interface ObjectContext {
  terrain: Uint8Array;
  flags: Uint16Array;
  elevation: Int16Array;
  slope: Uint8Array;
  region: Uint8Array;
}

const c = (col: number, row: number): MapCoord => ({ col, row });

/* ── Sites fixes ────────────────────────────────────────────────────────── */

export interface Plot {
  at: MapCoord;
  radius: number;
}

/** L'emprise carrée d'une place forte, deux cases sur deux, appuyée sur son ancrage. */
function townFootprint(at: MapCoord, ctx?: ObjectContext): MapCoord[] {
  const quadrants: readonly (readonly [number, number])[] = [
    [0, -1],
    [-1, -1],
    [0, 0],
    [-1, 0],
  ];
  const cases = (dc: number, dr: number): MapCoord[] => [
    { col: at.col + dc, row: at.row + dr },
    { col: at.col + dc + 1, row: at.row + dr },
    { col: at.col + dc, row: at.row + dr + 1 },
    { col: at.col + dc + 1, row: at.row + dr + 1 },
  ];
  if (ctx) {
    for (const [dc, dr] of quadrants) {
      const bloc = cases(dc, dr);
      const bon = bloc.every(
        (f) =>
          f.col >= 0 &&
          f.row >= 0 &&
          f.col < COLS &&
          f.row < ROWS &&
          TERRAINS[ctx.terrain[idx(f.col, f.row)]] !== 'eau',
      );
      if (bon) return bloc;
    }
  }
  return cases(0, -1);
}

interface SealSite {
  seal: SealId;
  at: MapCoord;
  label: string;
  lore: string;
}

const SEAL_SITES: readonly SealSite[] = [
  {
    seal: 'hautes_futaies',
    at: c(51, 93),
    label: 'Sceau des Hautes-Futaies',
    lore: "Une pierre levée sous les plus vieux sapins des futaies de Viscomtat. On dit qu'elle marque la limite que les bûcherons ne franchissaient jamais.",
  },
  {
    seal: 'farges',
    at: c(137, 81),
    label: 'Sceau des Farges',
    lore: "Scellé dans le linteau d'une forge abandonnée, en contrebas de la porte des Farges. Le fer y garde encore la chaleur des comtes.",
  },
  {
    seal: 'pamole',
    at: c(50, 174),
    label: 'Sceau de Pamole',
    lore: "Gravé à même la Pierre Pamole, face au levant. Par temps clair, on voit d'ici la moitié du Forez.",
  },
  {
    seal: 'hermitage',
    at: c(81, 154),
    label: "Sceau de l'Hermitage",
    lore: "Déposé dans la niche du vallon de l'Hermitage, entre la source et les cellules de pèlerins.",
  },
  {
    seal: 'brumes',
    at: c(98, 103),
    label: 'Sceau des Brumes',
    lore: 'Au cœur des Bois Noirs, là où la brume ne se lève pas avant midi. Les veneurs prétendent que la pierre change de place.',
  },
];

interface SiteSpec {
  key: string;
  kind: MapObjectKind;
  at: MapCoord;
  label: string;
  clear: number;
  data?: Record<string, unknown>;
}

/** Bornes armoriées : le réseau de déplacement tardif (document maître §8.3). */
const BORNE_SITES: readonly SiteSpec[] = [
  { key: 'borne_arconsat', kind: 'borne', at: c(69, 37), label: "Borne des Hauts d'Arconsat", clear: 1 },
  { key: 'borne_tresor', kind: 'borne', at: c(86, 70), label: 'Borne du Trésor', clear: 1 },
  { key: 'borne_cervieres', kind: 'borne', at: c(131, 81), label: 'Borne de Cervières', clear: 1 },
  { key: 'borne_viscomtat', kind: 'borne', at: c(42, 101), label: 'Borne des Futaies', clear: 1 },
  { key: 'borne_noiretable', kind: 'borne', at: c(112, 124), label: 'Borne de Noirétable', clear: 1 },
  { key: 'borne_bois_noirs', kind: 'borne', at: c(93, 94), label: 'Borne des Bois Noirs', clear: 1 },
  { key: 'borne_hermitage', kind: 'borne', at: c(64, 165), label: "Borne de l'Hermitage", clear: 1 },
  { key: 'borne_vollore', kind: 'borne', at: c(39, 171), label: 'Borne de Vollore', clear: 1 },
  { key: 'borne_renaudie', kind: 'borne', at: c(80, 231), label: 'Borne de la Marche', clear: 1 },
  { key: 'borne_saint_thomas', kind: 'borne', at: c(112, 25), label: 'Borne de Saint-Thomas', clear: 1 },
  { key: 'borne_cornillon', kind: 'borne', at: c(39, 78), label: 'Borne de Cornillon', clear: 1 },
  { key: 'borne_salles', kind: 'borne', at: c(151, 78), label: 'Borne des Salles', clear: 1 },
  { key: 'borne_mousset', kind: 'borne', at: c(59, 146), label: 'Borne de Mousset', clear: 1 },
  { key: 'borne_chatelard', kind: 'borne', at: c(113, 152), label: 'Borne du Châtelard', clear: 1 },
  { key: 'borne_chamba', kind: 'borne', at: c(122, 206), label: 'Borne de la Chamba', clear: 1 },
  { key: 'borne_loge', kind: 'borne', at: c(140, 230), label: 'Borne de la Loge', clear: 1 },
  { key: 'borne_mouton', kind: 'borne', at: c(28, 238), label: 'Borne du Grun du Mouton', clear: 1 },
];

const VIEWPOINT_SITES: readonly SiteSpec[] = [
  { key: 'belvedere_pamole', kind: 'belvedere', at: c(52, 173), label: 'Belvédère de Pamole', clear: 1 },
  { key: 'belvedere_cervieres', kind: 'belvedere', at: c(129, 79), label: 'Belvédère de Cervières', clear: 1 },
  { key: 'belvedere_bois_noirs', kind: 'belvedere', at: c(105, 83), label: 'Belvédère des Bois Noirs', clear: 1 },
  { key: 'belvedere_arconsat', kind: 'belvedere', at: c(77, 13), label: "Belvédère d'Arconsat", clear: 1 },
  { key: 'belvedere_montperoux', kind: 'belvedere', at: c(66, 126), label: 'Belvédère de Montperoux', clear: 1 },
  { key: 'belvedere_vimont', kind: 'belvedere', at: c(116, 194), label: 'Belvédère du Pic Pelé', clear: 1 },
  { key: 'belvedere_caire', kind: 'belvedere', at: c(154, 219), label: 'Belvédère du Grand Caire', clear: 1 },
  { key: 'belvedere_mouton', kind: 'belvedere', at: c(31, 235), label: 'Belvédère du Grun du Mouton', clear: 1 },
];

const SHRINE_SITES: readonly SiteSpec[] = [
  { key: 'sanctuaire_hermitage', kind: 'sanctuaire', at: c(77, 159), label: "Chapelle de l'Hermitage", clear: 1 },
  { key: 'sanctuaire_peyrotine', kind: 'sanctuaire', at: c(89, 148), label: 'Croix de la Peyrotine', clear: 1 },
  { key: 'sanctuaire_vollore', kind: 'sanctuaire', at: c(36, 163), label: 'Chapelle des Carriers', clear: 1 },
  { key: 'sanctuaire_farges', kind: 'sanctuaire', at: c(132, 78), label: 'Oratoire des Farges', clear: 1 },
  { key: 'source_durolle', kind: 'source', at: c(72, 64), label: 'Source de la Durolle', clear: 1 },
  { key: 'source_sagnes', kind: 'source', at: c(62, 68), label: 'Fontaine des Sagnes', clear: 1 },
  { key: 'source_anzon', kind: 'source', at: c(124, 112), label: "Source de l'Anzon", clear: 1 },
  { key: 'source_credogne', kind: 'source', at: c(81, 235), label: 'Source de la Credogne', clear: 1 },
  { key: 'sanctuaire_prie_dieu', kind: 'sanctuaire', at: c(118, 46), label: 'Croix de Prie-Dieu', clear: 1 },
  { key: 'sanctuaire_croix_blanche', kind: 'sanctuaire', at: c(17, 40), label: 'Croix Blanche', clear: 1 },
  { key: 'sanctuaire_quatre_chemins', kind: 'sanctuaire', at: c(135, 130), label: 'Croix des Quatre Chemins', clear: 1 },
  { key: 'sanctuaire_croix_de_fer', kind: 'sanctuaire', at: c(91, 219), label: 'Croix de Fer', clear: 1 },
  { key: 'source_vin', kind: 'source', at: c(60, 170), label: 'Fontaine du Vin', clear: 1 },
  { key: 'source_chambougnats', kind: 'source', at: c(96, 172), label: 'Fontaine des Chambougnats', clear: 1 },
  { key: 'source_dulac', kind: 'source', at: c(120, 194), label: 'Fontaine Dulac', clear: 1 },
  { key: 'source_plomb', kind: 'source', at: c(112, 224), label: 'Source du Plomb', clear: 1 },
];

const INN_SITES: readonly SiteSpec[] = [
  { key: 'auberge_chabreloche', kind: 'auberge', at: c(57, 32), label: 'Relais de Chabreloche', clear: 1 },
  { key: 'auberge_arconsat', kind: 'auberge', at: c(72, 17), label: "Auberge d'Arconsat", clear: 1 },
  { key: 'auberge_cervieres', kind: 'auberge', at: c(132, 77), label: 'Auberge des Bannières', clear: 1 },
  { key: 'auberge_noiretable', kind: 'auberge', at: c(124, 120), label: 'Auberge du Carrefour', clear: 1 },
  { key: 'auberge_viscomtat', kind: 'auberge', at: c(37, 105), label: 'Auberge des Futaies', clear: 1 },
  { key: 'auberge_renaudie', kind: 'auberge', at: c(84, 237), label: 'Auberge de la Marche', clear: 1 },
  { key: 'auberge_tresor', kind: 'auberge', at: c(92, 73), label: 'Hostellerie du Trésor', clear: 1 },
  { key: 'auberge_vollore', kind: 'auberge', at: c(36, 167), label: 'Auberge de Vollore', clear: 1 },
  { key: 'auberge_chausseterre', kind: 'auberge', at: c(143, 7), label: 'Auberge de Chausseterre', clear: 1 },
  { key: 'auberge_salles', kind: 'auberge', at: c(152, 76), label: 'Auberge des Salles', clear: 1 },
  { key: 'auberge_cornillon', kind: 'auberge', at: c(36, 79), label: 'Auberge de Cornillon', clear: 1 },
  { key: 'auberge_chatelard', kind: 'auberge', at: c(112, 148), label: 'Auberge du Châtelard', clear: 1 },
  { key: 'auberge_pont_rouge', kind: 'auberge', at: c(97, 185), label: 'Auberge du Pont Rouge', clear: 1 },
  { key: 'auberge_clavelieres', kind: 'auberge', at: c(18, 202), label: 'Auberge des Clavelières', clear: 1 },
  { key: 'auberge_chambonie', kind: 'auberge', at: c(110, 221), label: 'Auberge de la Chambonie', clear: 1 },
  { key: 'auberge_loge', kind: 'auberge', at: c(143, 226), label: 'Auberge de la Loge', clear: 1 },
  /* Les relais, à mi-chemin des longues routes : on y arrive le soir, et l'on repart avec toutes ses jambes. */
  { key: 'relais_gouterle', kind: 'auberge', at: c(84, 79), label: 'Relais de la Gouterle', clear: 1 },
  { key: 'relais_brissay', kind: 'auberge', at: c(76, 41), label: 'Relais de Brissay', clear: 1 },
  { key: 'relais_loge_dubost', kind: 'auberge', at: c(124, 174), label: 'Relais de la Loge Dubost', clear: 1 },
  { key: 'relais_chamousset', kind: 'auberge', at: c(112, 191), label: 'Relais de Chamousset', clear: 1 },
  { key: 'relais_jalerie', kind: 'auberge', at: c(77, 187), label: 'Relais de la Jalerie', clear: 1 },
];

/** Passé la Porte du Pic Haut, la Grande Chaussée s'enfonce dans une gorge : à la sortie, quelqu'un a versé. Jamais
 *  dans la gorge elle-même, large d'une case : une charrette ne se combat pas, et la route serait fermée. */
const CHARRETTE = { at: c(79, 74), name: 'Charrette renversée de la Grande Chaussée', resource: 'filDor', amount: 4, ecus: 600 } as const;

interface MineSpec {
  key: string;
  at: MapCoord;
  resource: ResourceKey;
  amount: number;
  label: string;
  /** Anneau de difficulté de la garde. */
  ring: 1 | 2 | 3;
}

/** Gisements majeurs. */
const MINE_SITES: readonly MineSpec[] = [
  // Hauts d'Arconsat
  { key: 'scierie_arconsat', at: c(77, 19), resource: 'bois', amount: 2, label: "Scierie d'Arconsat", ring: 1 },
  { key: 'carriere_arconsat', at: c(70, 13), resource: 'granit', amount: 2, label: 'Carrière des Hauts', ring: 1 },
  { key: 'peage_arconsat', at: c(78, 23), resource: 'ecus', amount: 350, label: 'Péage des Hauts', ring: 1 },
  { key: 'sel_arconsat', at: c(68, 20), resource: 'sel', amount: 2, label: 'Grenier à sel des Hauts', ring: 2 },
  // Futaies de Viscomtat
  { key: 'scierie_viscomtat', at: c(31, 101), resource: 'bois', amount: 2, label: 'Scierie des Futaies', ring: 1 },
  { key: 'carriere_viscomtat', at: c(29, 110), resource: 'granit', amount: 2, label: 'Carrière de la Faye', ring: 1 },
  { key: 'peage_viscomtat', at: c(33, 97), resource: 'ecus', amount: 350, label: 'Péage des Futaies', ring: 1 },
  { key: 'essence_viscomtat', at: c(40, 109), resource: 'essence', amount: 2, label: 'Brûlerie des Futaies', ring: 2 },
  // Châtellenie de Cervières
  { key: 'scierie_cervieres', at: c(137, 71), resource: 'bois', amount: 2, label: 'Scierie de Bise', ring: 1 },
  { key: 'carriere_cervieres', at: c(139, 80), resource: 'granit', amount: 2, label: 'Carrière des Farges', ring: 1 },
  { key: 'peage_cervieres', at: c(127, 74), resource: 'ecus', amount: 350, label: 'Péage de Cervières', ring: 1 },
  { key: 'fildor_cervieres', at: c(131, 79), resource: 'filDor', amount: 2, label: 'Atelier des Grenadières', ring: 2 },
  // Pays de Noirétable
  { key: 'scierie_noiretable', at: c(122, 123), resource: 'bois', amount: 2, label: 'Scierie du Carrefour', ring: 1 },
  { key: 'carriere_noiretable', at: c(131, 115), resource: 'granit', amount: 2, label: 'Carrière du Lignon', ring: 1 },
  { key: 'peage_noiretable', at: c(124, 126), resource: 'ecus', amount: 350, label: 'Péage de Noirétable', ring: 1 },
  { key: 'fer_noiretable', at: c(129, 125), resource: 'fer', amount: 2, label: 'Minière de Noirétable', ring: 1 },
  // Marche de La Renaudie
  { key: 'scierie_renaudie', at: c(79, 232), resource: 'bois', amount: 2, label: 'Scierie de la Marche', ring: 1 },
  { key: 'carriere_renaudie', at: c(88, 242), resource: 'granit', amount: 2, label: 'Carrière de la Renaudie', ring: 1 },
  { key: 'peage_renaudie', at: c(77, 243), resource: 'ecus', amount: 350, label: 'Péage de la Marche', ring: 1 },
  { key: 'fer_renaudie', at: c(88, 234), resource: 'fer', amount: 2, label: 'Minière de la Credogne', ring: 1 },
  { key: 'bois_renaudie', at: c(59, 214), resource: 'bois', amount: 2, label: 'Coupe des moulins', ring: 2 },
  // Le reste du pays
  { key: 'bois_durolle', at: c(44, 31), resource: 'bois', amount: 2, label: 'Coupe de la Durolle', ring: 2 },
  { key: 'essence_celles', at: c(67, 43), resource: 'essence', amount: 2, label: 'Brûlerie de Celles', ring: 2 },
  { key: 'essence_baronnie', at: c(127, 94), resource: 'essence', amount: 2, label: 'Brûlerie de la Baronnie', ring: 2 },
  { key: 'fer_saint_remy', at: c(82, 38), resource: 'fer', amount: 2, label: 'Minière de Saint-Rémy', ring: 2 },
  { key: 'essence_marche', at: c(79, 204), resource: 'essence', amount: 2, label: 'Brûlerie de la Marche', ring: 2 },
  { key: 'sel_augerolles', at: c(93, 214), resource: 'sel', amount: 2, label: "Grenier à sel d'Augerolles", ring: 2 },
  { key: 'fer_bazard', at: c(42, 128), resource: 'fer', amount: 2, label: 'Minière de Bazard', ring: 2 },
  { key: 'fildor_viscomtat', at: c(34, 132), resource: 'filDor', amount: 2, label: 'Filature des Futaies', ring: 2 },
  { key: 'fildor_celles', at: c(89, 30), resource: 'filDor', amount: 2, label: 'Filature de Celles', ring: 2 },
  { key: 'peage_chabreloche', at: c(54, 28), resource: 'ecus', amount: 350, label: 'Péage de Chabreloche', ring: 2 },
  { key: 'sel_lac', at: c(72, 61), resource: 'sel', amount: 2, label: 'Saline du Lac', ring: 2 },
  { key: 'sel_tresor', at: c(94, 76), resource: 'sel', amount: 3, label: 'Grenier à sel du Trésor', ring: 3 },
  { key: 'fer_bois_noirs', at: c(102, 91), resource: 'fer', amount: 3, label: 'Minière des Bois Noirs', ring: 3 },
  { key: 'essence_bois_noirs', at: c(91, 104), resource: 'essence', amount: 3, label: 'Brûlerie des Bois Noirs', ring: 3 },
  { key: 'fildor_augerolles', at: c(71, 215), resource: 'filDor', amount: 2, label: "Filature d'Augerolles", ring: 2 },
  { key: 'granit_pamole', at: c(50, 179), resource: 'granit', amount: 2, label: 'Carrière de Pamole', ring: 2 },
  { key: 'essence_hermitage', at: c(75, 155), resource: 'essence', amount: 2, label: "Brûlerie de l'Hermitage", ring: 2 },
  { key: 'fer_peyrotine', at: c(92, 147), resource: 'fer', amount: 2, label: 'Minière de la Peyrotine', ring: 2 },
  { key: 'granit_vollore', at: c(32, 163), resource: 'granit', amount: 2, label: 'Carrière de Vollore', ring: 1 },
  { key: 'bois_vollore', at: c(40, 158), resource: 'bois', amount: 2, label: 'Coupe de Vollore', ring: 1 },
  /* Le double de pays demande le double de gisements : chaque capitale a dans son arrière-pays, entre un et
     quatre jours, une seconde mine de chaque ressource, posée près du lieu-dit dont elle porte le nom. */
  // Hauts d'Arconsat
  { key: 'bois_peurelles', at: c(116, 6), resource: 'bois', amount: 2, label: 'Coupe des Peurelles', ring: 2 },
  { key: 'granit_boursillade', at: c(107, 18), resource: 'granit', amount: 2, label: 'Carrière de la Boursillade', ring: 2 },
  { key: 'granit_chanier', at: c(17, 29), resource: 'granit', amount: 2, label: 'Carrière de Chanier', ring: 2 },
  { key: 'peage_brissay', at: c(77, 46), resource: 'ecus', amount: 350, label: 'Péage de Brissay', ring: 2 },
  { key: 'sel_bonjean', at: c(47, 4), resource: 'sel', amount: 2, label: 'Grenier à sel de Bonjean', ring: 2 },
  { key: 'sel_bergere', at: c(5, 35), resource: 'sel', amount: 2, label: 'Grenier à sel de la Bergère', ring: 2 },
  { key: 'fer_puridet', at: c(44, 48), resource: 'fer', amount: 2, label: 'Minière de Puridet', ring: 2 },
  { key: 'essence_moere', at: c(99, 4), resource: 'essence', amount: 2, label: 'Brûlerie de Moere', ring: 2 },
  /* À deux jours d'Arconsat, du bon côté de la porte du Bois Roubi : son seul fil d'or tant que la porte tient. */
  { key: 'fildor_goutte', at: c(39, 13), resource: 'filDor', amount: 2, label: 'Filature de la Goutte', ring: 2 },
  // Futaies de Viscomtat
  { key: 'bois_cheix_blanc', at: c(62, 131), resource: 'bois', amount: 2, label: 'Coupe du Cheix Blanc', ring: 2 },
  { key: 'granit_olmes', at: c(13, 86), resource: 'granit', amount: 2, label: 'Carrière des Olmes', ring: 2 },
  { key: 'peage_pys', at: c(50, 87), resource: 'ecus', amount: 350, label: 'Péage de Pys', ring: 2 },
  { key: 'fildor_boulard', at: c(54, 112), resource: 'filDor', amount: 2, label: 'Filature de Boulard', ring: 2 },
  { key: 'granit_chabany', at: c(10, 124), resource: 'granit', amount: 2, label: 'Carrière de Chabany', ring: 2 },
  { key: 'peage_railleres', at: c(20, 138), resource: 'ecus', amount: 350, label: 'Péage des Raillères', ring: 2 },
  { key: 'sel_pouzet', at: c(34, 76), resource: 'sel', amount: 2, label: 'Grenier à sel de Pouzet', ring: 2 },
  { key: 'fer_oule', at: c(67, 98), resource: 'fer', amount: 2, label: "Minière de l'Oule", ring: 2 },
  { key: 'fer_prades', at: c(18, 48), resource: 'fer', amount: 2, label: 'Minière des Prades', ring: 2 },
  { key: 'essence_guet', at: c(56, 62), resource: 'essence', amount: 2, label: 'Brûlerie du Roc du Guet', ring: 2 },
  { key: 'fildor_lignieres', at: c(19, 71), resource: 'filDor', amount: 2, label: 'Filature des Lignières', ring: 2 },
  // Châtellenie de Cervières
  { key: 'bois_bachasson', at: c(122, 39), resource: 'bois', amount: 2, label: 'Coupe du Bachasson', ring: 2 },
  { key: 'granit_guet', at: c(108, 51), resource: 'granit', amount: 2, label: 'Carrière des Gouttes de Guet', ring: 2 },
  { key: 'peage_arioux', at: c(150, 99), resource: 'ecus', amount: 350, label: 'Péage des Arioux', ring: 2 },
  { key: 'sel_dole', at: c(129, 25), resource: 'sel', amount: 2, label: 'Grenier à sel du Bois de Dole', ring: 2 },
  { key: 'fer_gouttenoire', at: c(138, 46), resource: 'fer', amount: 2, label: 'Minière de Gouttenoire', ring: 2 },
  { key: 'essence_muron', at: c(154, 46), resource: 'essence', amount: 2, label: 'Brûlerie du Bois Muron', ring: 2 },
  { key: 'fildor_villeneuve', at: c(151, 31), resource: 'filDor', amount: 2, label: 'Filature de Villeneuve', ring: 2 },
  // Pays de Noirétable
  { key: 'bois_souches', at: c(117, 142), resource: 'bois', amount: 2, label: 'Coupe des Trois Souches', ring: 2 },
  { key: 'granit_coin', at: c(98, 122), resource: 'granit', amount: 2, label: 'Carrière du Puy du Coin', ring: 2 },
  { key: 'peage_mazioux', at: c(146, 162), resource: 'ecus', amount: 350, label: 'Péage des Mazioux', ring: 2 },
  { key: 'sel_bruchet', at: c(144, 142), resource: 'sel', amount: 2, label: 'Grenier à sel du Bruchet', ring: 2 },
  { key: 'fer_clos', at: c(102, 161), resource: 'fer', amount: 2, label: 'Minière des Clos', ring: 2 },
  { key: 'essence_rambe', at: c(110, 130), resource: 'essence', amount: 2, label: 'Brûlerie du Puy de Rambe', ring: 2 },
  { key: 'sel_os', at: c(107, 107), resource: 'sel', amount: 2, label: 'Grenier à sel des Os', ring: 2 },
  { key: 'essence_grand_bois', at: c(145, 115), resource: 'essence', amount: 2, label: 'Brûlerie du Grand Bois', ring: 2 },
  { key: 'fildor_pra', at: c(155, 128), resource: 'filDor', amount: 2, label: 'Filature de la Pra', ring: 2 },
  // Marche de La Renaudie
  { key: 'bois_cher', at: c(123, 251), resource: 'bois', amount: 2, label: 'Coupe du Cher du Loup', ring: 2 },
  { key: 'granit_favier', at: c(54, 230), resource: 'granit', amount: 2, label: 'Carrière de Favier', ring: 2 },
  { key: 'peage_noviche', at: c(52, 245), resource: 'ecus', amount: 350, label: 'Péage de la Noviche', ring: 2 },
  { key: 'sel_vialette', at: c(30, 229), resource: 'sel', amount: 2, label: 'Grenier à sel de la Vialette', ring: 2 },
  { key: 'fer_plat', at: c(121, 216), resource: 'fer', amount: 2, label: 'Minière du Plat', ring: 2 },
  { key: 'essence_reculon', at: c(101, 200), resource: 'essence', amount: 2, label: 'Brûlerie du Reculon', ring: 2 },
  { key: 'fildor_catherines', at: c(108, 243), resource: 'filDor', amount: 2, label: 'Filature des Catherines', ring: 2 },
];

/** Artefacts posés à demeure, indépendants de la graine. */
const FIXED_ARTIFACTS: readonly {
  key: string;
  at: MapCoord;
  artifact: string;
  rarity: Rarity;
  label: string;
}[] = [
  {
    key: 'clef_tresor',
    at: c(94, 72),
    artifact: 'clef_de_la_maison_du_tresor',
    rarity: 'relique',
    label: 'la Clef de la Maison du Trésor',
  },
];

/** Sites du Chemin du Trésor et bornes-témoins, purement narratifs. */
interface Doleance {
  /** Ce que la porte demande, avec ses mots. */
  texte: string;
  merci: string;
  /** `peage` : une denrée ; `renom` : un niveau de héros ; `escorte` : des écus ; `sceaux` : des sceaux. */
  terme: { kind: 'peage' | 'renom' | 'escorte' | 'sceaux'; resource?: ResourceKey; need?: number; level?: number; seals?: number };
  reward: ResourceKey;
  amount: number;
  /** La dame du pays qui parle, si c'en est une : son portrait remplace le panneau. */
  dame?: 'mimi' | 'lilette';
}

/** Les doléances sont écrites, pas tirées au sort : chaque pays demande ce qui lui manque vraiment. */
const QUEST_SITES: readonly (SiteSpec & { doleance?: Doleance })[] = [
  { key: 'quete_chabreloche', kind: 'quete', at: c(55, 33), label: 'La chaumière de Lilette', clear: 1, doleance: { dame: 'lilette',
    texte: "Lilette, l'enchanteresse de Chabreloche, remue un chaudron qui n'a plus de sel. Huit mesures, et elle vous dira ce qu'elle a vu dedans.",
    merci: "« Tu vas gagner », dit Lilette. Elle l'a dit à tout le monde, mais à vous, elle a souri. Dans le chaudron, on voit les Trois Rochers et le Vieux Chêne : les voilà sur votre carte.",
    terme: { kind: 'peage', resource: 'sel', need: 8 }, reward: 'essence', amount: 14 } },
  { key: 'quete_lac', kind: 'quete', at: c(70, 59), label: 'Le manoir de Mimi', clear: 1, doleance: { dame: 'mimi',
    texte: "Mimi, comtesse du Forez, reçoit à sa table du Lac les capitaines de niveau 4. « En dessous, on mange avec les enfants. »",
    merci: "« Tu as maigri », dit Mimi. Vous repartez avec du sel pour l'hiver, un gâteau pour la route et un avis complet sur votre coiffure.",
    terme: { kind: 'renom', level: 4 }, reward: 'sel', amount: 16 } },
  { key: 'quete_vollore', kind: 'quete', at: c(33, 168), label: 'Doléance de Vollore', clear: 1, doleance: {
    texte: "Le clocher de Vollore penche. Le curé dit que c'est de l'humilité, le maçon dit dix blocs de granit.",
    merci: "Le clocher est droit. Du coup, c'est l'église qui a l'air de pencher.",
    terme: { kind: 'peage', resource: 'granit', need: 10 }, reward: 'filDor', amount: 14 } },
  { key: 'quete_hermitage', kind: 'quete', at: c(79, 159), label: "Doléance de l'Hermitage", clear: 1, doleance: {
    texte: "Les pèlerins du 15 août montent à l'Hermitage. Ils demandent une escorte, de la soupe, et mille cinq cents écus d'avance pour la soupe.",
    merci: "Tout le monde est arrivé, y compris un pèlerin de trop dont personne ne sait rien.",
    terme: { kind: 'escorte', need: 1500 }, reward: 'essence', amount: 16 } },
  { key: 'quete_cervieres', kind: 'quete', at: c(134, 78), label: 'Doléance de Cervières', clear: 1, doleance: {
    texte: "Les brodeuses de Cervières n'ont plus de fil d'or : la bannière du curé s'arrête au genou. Six bobines, et le saint retrouvera ses pieds.",
    merci: "Le saint a des pieds. Il a même des chaussures, elles se sont laissé emporter.",
    terme: { kind: 'peage', resource: 'filDor', need: 6 }, reward: 'ecus', amount: 4000 } },
  { key: 'quete_noiretable', kind: 'quete', at: c(127, 121), label: 'Doléance de Noirétable', clear: 1, doleance: {
    texte: "Il faut annoncer au maître de poste de Noirétable que son meilleur cheval est mort. Personne n'ose en dessous du niveau 6.",
    merci: "Il l'a bien pris. Il a seulement demandé lequel, puis il vous a payé pour ne plus en parler.",
    terme: { kind: 'renom', level: 6 }, reward: 'ecus', amount: 4000 } },
  { key: 'quete_viscomtat', kind: 'quete', at: c(34, 106), label: 'Doléance de Viscomtat', clear: 1, doleance: {
    texte: "Viscomtat tire à l'arc vingt-quatre heures durant, et à la vingtième il ne reste plus une cible. Douze stères de bois, vite, ils commencent à regarder les vaches.",
    merci: "Les vaches vous remercient. Les archers aussi, mais avec moins de sincérité.",
    terme: { kind: 'peage', resource: 'bois', need: 12 }, reward: 'essence', amount: 14 } },
  { key: 'quete_renaudie', kind: 'quete', at: c(81, 240), label: 'Doléance de la Marche', clear: 1, doleance: {
    texte: "Les vieilles pierres de La Chomette ont encore changé de place cette nuit. On paie le héros de niveau 3 qui osera dormir à côté.",
    merci: "Vous avez dormi comme une pierre. Au matin, elles aussi. On vous paie, soulagé.",
    terme: { kind: 'renom', level: 3 }, reward: 'granit', amount: 25 } },
  { key: 'quete_arconsat', kind: 'quete', at: c(75, 18), label: "Doléance d'Arconsat", clear: 1, doleance: {
    texte: "Le coutelier d'Arconsat a promis un couteau à chaque habitant, bébés compris. Il lui manque huit barres de fer et un peu de recul.",
    merci: "Chacun a son couteau. Le vôtre est offert, avec votre nom dessus, presque sans faute.",
    terme: { kind: 'peage', resource: 'fer', need: 8 }, reward: 'ecus', amount: 3500 } },
  { key: 'quete_chausseterre', kind: 'quete', at: c(147, 7), label: 'Doléance de Chausseterre', clear: 1, doleance: {
    texte: "La route de Chausseterre a un trou. Il est assez grand pour qu'on lui ait donné un nom : Gaston. Dix blocs de granit, et on n'en parle plus.",
    merci: "Gaston est comblé. C'est ce qu'on a écrit sur la plaque.",
    terme: { kind: 'peage', resource: 'granit', need: 10 }, reward: 'ecus', amount: 3500 } },
  { key: 'quete_salles', kind: 'quete', at: c(155, 73), label: 'Doléance des Salles', clear: 1, doleance: {
    texte: 'La balance de la foire des Salles ment depuis vingt ans, et le marchand la défend comme sa fille. Six barres de fer, et on en forge une honnête.',
    merci: 'La balance est juste. Trois marchands ont quitté la foire le jour même, sans dire pourquoi.',
    terme: { kind: 'peage', resource: 'fer', need: 6 }, reward: 'sel', amount: 14 } },
  { key: 'quete_cornillon', kind: 'quete', at: c(33, 83), label: 'Doléance de Cornillon', clear: 1, doleance: {
    texte: 'Un corbeau de Cornillon rend la monnaie, mais jamais le compte. On cherche un héros de niveau 3 pour lui en toucher deux mots.',
    merci: "Il a tout rendu, plus un bouton qui n'est à personne. On vous laisse le bouton.",
    terme: { kind: 'renom', level: 3 }, reward: 'bois', amount: 25 } },
  { key: 'quete_mousset', kind: 'quete', at: c(61, 144), label: 'Doléance de Mousset', clear: 1, doleance: {
    texte: "Deux bergers se disputent un muret au pas de Mousset depuis trente ans. Six mesures de sel, pour qu'ils mangent au moins une fois à la même table.",
    merci: 'Ils ont fait la paix au fromage. Ils se disputent maintenant la recette, mais assis.',
    terme: { kind: 'peage', resource: 'sel', need: 6 }, reward: 'granit', amount: 22 } },
  { key: 'quete_chatelard', kind: 'quete', at: c(108, 151), label: 'Doléance du Châtelard', clear: 1, doleance: {
    texte: 'Les moutons du Châtelard ont pris les ruines pour une bergerie et ne veulent plus en sortir. Douze stères de bois pour leur bâtir mieux.',
    merci: 'Ils ont visité la bergerie neuve, poliment, puis ils sont retournés aux ruines. Les chiens, eux, sont ravis.',
    terme: { kind: 'peage', resource: 'bois', need: 12 }, reward: 'filDor', amount: 12 } },
  { key: 'quete_clavelieres', kind: 'quete', at: c(20, 203), label: 'Doléance des Clavelières', clear: 1, doleance: {
    texte: 'Aux Clavelières, on cloue tout : les portes, les volets, et le colporteur une fois, par mégarde. Il ne reste plus un clou. Six barres de fer.',
    merci: "On vous remercie. Reculez doucement, ils ont l'air inspirés.",
    terme: { kind: 'peage', resource: 'fer', need: 6 }, reward: 'essence', amount: 12 } },
  { key: 'quete_chamba', kind: 'quete', at: c(121, 211), label: 'Doléance de La Chamba', clear: 1, doleance: {
    texte: "Les cloches de La Chamba sonnent l'heure qu'elles veulent. Le sonneur demande un héros de niveau 5 pour leur en faire la remarque.",
    merci: 'Elles sonnent juste. Tout le village se sait en retard, et on vous en veut un peu.',
    terme: { kind: 'renom', level: 5 }, reward: 'essence', amount: 14 } },
  { key: 'quete_chambonie', kind: 'quete', at: c(106, 222), label: 'Doléance de La Chambonie', clear: 1, doleance: {
    texte: "La neige a fermé La Chambonie, et le boulanger est du mauvais côté. Mille cinq cents écus pour ouvrir le chemin avant que chacun n'apprenne à faire son pain.",
    merci: "Le chemin est ouvert. Le pain des voisins était meilleur, mais personne n'osera le lui dire.",
    terme: { kind: 'escorte', need: 1500 }, reward: 'fer', amount: 16 } },
  { key: 'quete_loge', kind: 'quete', at: c(144, 230), label: 'Doléance de la Loge', clear: 1, doleance: {
    texte: "Au col de la Loge, un voyageur attend depuis huit jours que le brouillard se lève pour trouver l'auberge. Six fioles d'essence dans la lanterne, et il verra la porte.",
    merci: 'Il a vu la porte. Il était appuyé dessus.',
    terme: { kind: 'peage', resource: 'essence', need: 6 }, reward: 'filDor', amount: 12 } },
  { key: 'quete_tresor', kind: 'quete', at: c(89, 69), label: 'Le Grand Livre', clear: 1 },
];

/** Les Trois Rochers, au sud du Lac, et le chêne du Trésor, au bout du chemin de Cervières. */
const GRANDES_QUETES: readonly { key: string; at: MapCoord; label: string; data: Record<string, unknown>; poids: number }[] = [
  { key: 'rocher_1', at: c(69, 81), label: 'Le Rocher qui Penche', data: { rocher: 1 }, poids: 1200 },
  { key: 'rocher_2', at: c(76, 88), label: 'Le Rocher qui Parle', data: { rocher: 2 }, poids: 2000 },
  { key: 'rocher_3', at: c(67, 91), label: 'Le Rocher qui Brille', data: { rocher: 3 }, poids: 2800 },
  { key: 'tresor_cervieres', at: c(109, 87), label: 'Le Vieux Chêne de Cervières', data: { tresor: true }, poids: 0 },
];

/**
 * Toutes les emprises à aplanir avant la classification des biomes : sites
 * fixes, capitales et centres neutres. Consommé par `build.ts`.
 */
export function fixedPlots(): Plot[] {
  const plots: Plot[] = [];
  for (const key of START_KEYS) plots.push({ at: START_POSITIONS[key].at, radius: 4 });
  for (const n of NEUTRAL_CENTERS) plots.push({ at: anchorCell(n.anchor), radius: 3 });
  plots.push({ at: anchorCell('maison_tresor'), radius: 4 });
  for (const s of SEAL_SITES) plots.push({ at: s.at, radius: 2 });
  for (const list of [BORNE_SITES, VIEWPOINT_SITES, SHRINE_SITES, INN_SITES, QUEST_SITES]) {
    for (const s of list) plots.push({ at: s.at, radius: s.clear });
  }
  for (const m of MINE_SITES) plots.push({ at: m.at, radius: 1 });
  for (const a of FIXED_ARTIFACTS) plots.push({ at: a.at, radius: 1 });
  for (const q of GRANDES_QUETES) plots.push({ at: q.at, radius: 2 });
  for (const g of [...GRANDS_REPAIRES, ...GRANDES_DEMEURES]) plots.push({ at: g.at, radius: 1 });
  for (const l of LAISSEZ_PASSER) plots.push({ at: l.bureau.at, radius: 1 }, { at: l.depot.at, radius: 1 });
  return plots;
}

/** Une porte du pays : un passage d'une case que l'on ne contourne qu'au prix d'un long détour, et sa force écrite. */
interface PorteDef {
  porte: 'baronnie' | 'courtade' | 'bazard' | 'pic_haut' | 'brosse' | 'bois_roubi';
  at: MapCoord;
  name: string;
  /** Puissance de la garde, de tant à tant. */
  force: readonly [number, number];
}

/**
 * Les portes gardées qui commandent le pays. Entre deux capitales voisines, on se bat une fois ou l'on fait le tour :
 * c'est ce qui recule la première guerre et donne un but aux deux premières semaines.
 */
export const PORTES: readonly PorteDef[] = [
  /* Cervières et Noirétable sont à trois jours l'une de l'autre, deux fois moins que toute autre paire : une porte légère
     les jetait l'une sur l'autre dès la deuxième semaine, et les trois autres ramassaient. Celle-ci tient un bon mois. */
  { porte: 'baronnie', at: c(125, 97), name: 'Poste de la Baronnie', force: [20000, 24000] },
  { porte: 'courtade', at: c(48, 93), name: 'Poste de la Courtade', force: [5000, 6500] },
  { porte: 'bazard', at: c(44, 126), name: 'Poste de Bazard', force: [5000, 6500] },
  { porte: 'pic_haut', at: c(76, 66), name: 'Porte du Pic Haut', force: [9000, 11000] },
  { porte: 'brosse', at: c(107, 152), name: 'Poste de la Brosse', force: [9000, 11000] },
  { porte: 'bois_roubi', at: c(92, 17), name: 'Poste du Bois Roubi', force: [3500, 4500] },
];

/** Rien ne se ramasse sur le pas d'une porte : ni coffre, ni tas, ni gisement semé à moins de deux cases. */
const DEGAGEMENT_PORTE = 2;
const SANS_RIEN_A_LA_PORTE: ReadonlySet<string> = new Set(['coffre', 'ressource', 'mine']);
const devantUnePorte = (col: number, row: number): boolean =>
  PORTES.some((p) => Math.max(Math.abs(p.at.col - col), Math.abs(p.at.row - row)) < DEGAGEMENT_PORTE + 1);

/* ── Gardes neutres ─────────────────────────────────────────────────────── */

/**
 * Puissance d'une créature par rang : la moyenne des deux maisons, telle que la calcule `@auvergne/content`
 * (`power`). C'est l'unité de tout le jeu, et surtout celle des armées des joueurs.
 */
export const TIER_POWER: readonly number[] = [0, 40, 135, 283, 552, 1113, 2362, 6641];

/**
 * Fourchette de puissance par anneau, dans l'unité des armées. Une armée de départ pèse environ 1 900, une bonne
 * armée 4 000 à la fin de la première semaine, 8 000 à la deuxième, 15 000 à la troisième.
 */
const RING_TABLE: Readonly<Record<1 | 2 | 3 | 4, { powerMin: number; powerMax: number }>> = {
  1: { powerMin: 320, powerMax: 1500 },
  2: { powerMin: 1700, powerMax: 5600 },
  3: { powerMin: 6200, powerMax: 15000 },
  4: { powerMin: 19000, powerMax: 30000 },
};

type Faction = 'granit' | 'ermitage';

/** Poids de garde : ce que le lieu VAUT à qui devra le prendre. */
const JOURS_DE_GARDE = 9;

/** Poids à partir duquel une garde occupe le haut de sa fourchette d'anneau. */
const POIDS_PLEIN = 3000;

function poidsDeGarde(kind: string, data: Record<string, unknown>): number {
  switch (kind) {
    case 'mine': {
      const resource = data.resource as ResourceKey | undefined;
      const amount = (data.amount as number | undefined) ?? 0;
      if (!resource) return 400;
      return amount * (RESOURCE_VALUE[resource] ?? 1) * JOURS_DE_GARDE;
    }
    case 'ville':
    case 'village':
      /* Une ville capturable paie tous les jours et bâtit des troupes : c'est
         le plus gros lot de la carte après les objectifs de victoire. */
      return 5000;
    case 'maison_tresor':
      return 6000;
    case 'sceau':
      return 3000;
    case 'banque': {
      const ecus = (data.ecus as number | undefined) ?? 0;
      const resource = data.resource as ResourceKey | undefined;
      const amount = (data.amount as number | undefined) ?? 0;
      /* Un repaire se repeuple : on le pillera plus d'une fois. */
      const pillage = ecus + (resource ? amount * (RESOURCE_VALUE[resource] ?? 1) : 0);
      return Math.trunc((pillage * 15) / 10);
    }
    case 'artefact': {
      const rarity = (data.rarity as string | undefined) ?? 'rare';
      return VALEUR_ARTEFACT[rarity] ?? 900;
    }
    case 'demeure': {
      const creature = (data.creature as string | undefined) ?? '';
      const tier = Number(creature.slice(-1));
      /* Une demeure recrute chaque semaine, mais on paie les troupes : le lot
         est moindre qu'un gisement de même rang. Quatre cent cinquante par rang
         place un rang 3 au milieu de sa fourchette et un rang 5 aux trois
         quarts, là où sept cents les collait tous au sommet. */
      return Number.isFinite(tier) && tier > 0 ? tier * 450 : 700;
    }
    case 'ressource': {
      const resource = data.resource as ResourceKey | undefined;
      const amount = (data.amount as number | undefined) ?? 0;
      return resource ? amount * (RESOURCE_VALUE[resource] ?? 1) : 0;
    }
    case 'coffre': {
      const ecus = (data.ecus as number | undefined) ?? 0;
      return ecus;
    }
    /* Un poste de garde ne garde rien d'autre que le passage : l'anneau seul le dose, donc le MILIEU de sa
       fourchette — et c'est une correction mesurée. */
    case 'garde':
      return Math.trunc(POIDS_PLEIN / 2);
    default:
      return 600;
  }
}

/** Effectif minimal et maximal de la troupe principale, par rang : ni trois manants, ni quarante griffons. */
const EFFECTIF: readonly (readonly [number, number])[] = [
  [0, 0], [6, 60], [4, 34], [3, 26], [2, 20], [2, 16], [2, 14], [2, 9],
];

/** Terrains où l'on croise les bêtes et les pèlerins de l'Ermitage plutôt que les gens du Granit. */
const TERRES_SAUVAGES: ReadonlySet<string> = new Set(['foret', 'humide', 'lande']);
/** Ce qu'on garde désigne qui le garde : les gabelous tiennent le sel, les loups tiennent l'essence. */
const MAISON_DU_BUTIN: Readonly<Record<string, Faction>> = {
  sel: 'granit', fer: 'granit', filDor: 'granit', ecus: 'granit', essence: 'ermitage', bois: 'ermitage',
};

function maisonDe(b: Builder, at: MapCoord, data: Record<string, unknown>): Faction {
  const r = data.resource as string | undefined;
  if (r && MAISON_DU_BUTIN[r]) return MAISON_DU_BUTIN[r];
  const c = data.creature as string | undefined;
  if (c) return c.startsWith('ermitage') ? 'ermitage' : 'granit';
  return TERRES_SAUVAGES.has(TERRAINS[b.ctx.terrain[idx(at.col, at.row)]] ?? '') ? 'ermitage' : 'granit';
}

/**
 * La garde d'un lieu : l'anneau donne la fourchette de force, le poids du butin donne la place dans la fourchette,
 * et le poids donne aussi le RANG de la bête.
 */
function guardFor(
  rng: RngState,
  ring: 1 | 2 | 3 | 4,
  stacks: number,
  poids: number = POIDS_PLEIN,
  maison?: Faction,
): ArmyStack[] {
  const table = RING_TABLE[ring];
  const etendue = table.powerMax - table.powerMin;
  const part = Math.min(10000, Math.max(0, Math.trunc((poids * 10000) / POIDS_PLEIN)));
  const jeu = Math.trunc(etendue / 10);
  const target = Math.min(
    table.powerMax,
    Math.max(table.powerMin, table.powerMin + Math.trunc((etendue * part) / 10000) + nextInt(rng, -jeu, jeu)),
  );
  return troupeDe(rng, target, stacks, part, ring, maison ?? (nextInt(rng, 0, 1) === 0 ? 'granit' : 'ermitage'));
}

/** Compose une troupe d'une force voulue ; `part` (sur 10 000) choisit entre le nombre et le rang. */
function troupeDe(rng: RngState, target: number, stacks: number, part: number, ring: 1 | 2 | 3 | 4, faction: Faction): ArmyStack[] {
  /* L'escorte ne vient qu'à partir d'une vraie troupe : six manants n'ont pas de suite. */
  const suite = target >= 900 && stacks > 1;
  const chef = suite ? Math.trunc((target * 65) / 100) : target;
  const rangs: number[] = [];
  for (let t = 1; t <= 7; t++) {
    const n = Math.round(chef / TIER_POWER[t]);
    if (n >= EFFECTIF[t][0] && n <= EFFECTIF[t][1]) rangs.push(t);
  }
  const rang = rangs.length ? rangs[Math.min(rangs.length - 1, Math.trunc((part * rangs.length) / 10001))] : ring === 1 ? 1 : 7;
  const total = Math.max(2, Math.round(chef / TIER_POWER[rang]));
  const out: ArmyStack[] = [];
  const poser = (tier: number, n: number): void => {
    if (n > 0) out.push({ creature: `${faction}_t${tier}`, count: Math.min(999, n) });
  };
  /* Une grosse troupe se présente en deux piles, comme dans HMM3 : la bataille y gagne des choix. */
  if (stacks >= 3 && total >= 8 && ring >= 2) {
    poser(rang, Math.ceil(total / 2));
    poser(rang, Math.floor(total / 2));
  } else poser(rang, total);
  if (suite) {
    const second = Math.max(1, rang - 1 - nextInt(rng, 0, 1));
    poser(second, Math.max(2, Math.round((target - chef) / TIER_POWER[second])));
  }
  return out;
}

/** Une garde dont la force est écrite, de `min` à `max` : on compose, on pèse, on garde la première qui tombe dedans. */
export function gardeEntre(rng: RngState, min: number, max: number, maison: Faction, part = 6000): ArmyStack[] {
  let mieux: ArmyStack[] = [];
  let ecart = 0x7fffffff;
  for (let essai = 0; essai < 24 && ecart > 0; essai++) {
    const troupe = troupeDe(rng, nextInt(rng, min, max), 3, Math.max(0, part - essai * 250), 3, maison);
    const force = guardPower(troupe);
    const hors = Math.max(0, min - force, force - max);
    if (hors >= ecart) continue;
    ecart = hors;
    mieux = troupe;
  }
  return mieux;
}

/** Nom d'une compagnie croisée sur la carte : elle dit qui est là, et un peu dans quel état. */
const NOMS_COMPAGNIES: Readonly<Record<string, readonly string[]>> = {
  granit_t1: ['Manants en colère', 'Corvée en grève', 'Pique-nique hostile', 'Jacquerie de la semaine'],
  granit_t2: ['Contrôle des gabelous', 'Gabelous en embuscade', 'Péage improvisé', 'Fouille approfondie'],
  granit_t3: [
    'Arbalétriers des Farges',
    'Concours de tir (vous êtes la cible)',
    'Affût mal dissimulé',
    'Carreaux perdus',
    'Embuscade bien visible',
    'Tireurs à la solde de personne',
    'Relève qui ne vient pas',
  ],
  granit_t4: [
    'Grenadières en bivouac',
    'Atelier de broderie armé',
    "Fil d'or et main de fer",
    'Ouvroir en campagne',
    'Point de croix, point de mire',
    'Veillée des brodeuses',
    'Aiguilles tirées',
  ],
  granit_t5: ['Harde cuirassée', 'Sangliers mal réveillés', 'Boutoirs du comte'],
  granit_t6: ['Chevaliers sans emploi', 'Chevauchée du Forez', 'Tournoi sans invitation'],
  granit_t7: ['Nid de griffons', 'Les griffons de Pamole'],
  ermitage_t1: ['Pèlerins égarés', 'Procession peu commode', 'Chapelets et gourdins'],
  ermitage_t2: ['Assemblée de hulottes', 'Chouettes insomniaques', 'Conseil de nuit'],
  ermitage_t3: ['Meute des Bois Noirs', 'Loups à jeun', 'Hurleurs de la mi-nuit', 'Loups qui comptent les moutons'],
  ermitage_t4: ['Veneurs en maraude', 'Chasse gardée', 'Battue du dimanche', 'Gibier retourné'],
  ermitage_t5: ['Harde sacrée', 'Cerfs très susceptibles', 'Brame de mauvais augure'],
  ermitage_t6: ['Colosses assoupis', 'Des rochers qui respirent', 'Éboulis de mauvaise humeur'],
  ermitage_t7: ['Vouivre de la Durolle', 'Bain de vouivres'],
};

/** Les noms de pays ne servent que dans leur pays : personne ne croit aux loups des Bois Noirs à La Renaudie. */
const NOMS_DE_PAYS: Readonly<Record<string, Parameters<typeof anchorCell>[0]>> = {
  'Arbalétriers des Farges': 'porte_farges',
  'Meute des Bois Noirs': 'bois_noirs',
  'Les griffons de Pamole': 'pamole',
  'Vouivre de la Durolle': 'chabreloche',
};
const RAYON_DE_PAYS = 25;
/** Ceux-là font une phrase entière : on n'y accroche pas un lieu-dit. */
const NOMS_ENTIERS: ReadonlySet<string> = new Set([
  'Concours de tir (vous êtes la cible)',
  'Relève qui ne vient pas',
  'Tireurs à la solde de personne',
  'Point de croix, point de mire',
  "Fil d'or et main de fer",
  'Loups qui comptent les moutons',
  'Des rochers qui respirent',
  'Chevauchée du Forez',
]);

/** Chaque nom sert une fois ; ensuite, il dit d'où il est : « Loups à jeun de Magnol ». */
function nomDeCompagnie(b: Builder, rng: RngState, garde: readonly ArmyStack[], at: MapCoord): string {
  const noms = (NOMS_COMPAGNIES[garde[0]?.creature ?? ''] ?? ['Compagnie errante']).filter((n) => {
    if (!NOMS_DE_PAYS[n]) return true;
    const pays = anchorCell(NOMS_DE_PAYS[n]);
    return Math.max(Math.abs(pays.col - at.col), Math.abs(pays.row - at.row)) <= RAYON_DE_PAYS;
  });
  const neufs = noms.filter((n) => !b.noms.has(n));
  if (neufs.length > 0) {
    const nom = neufs[nextInt(rng, 0, neufs.length - 1)];
    b.noms.add(nom);
    return nom;
  }
  const repris = noms.filter((n) => !NOMS_ENTIERS.has(n) && !NOMS_DE_PAYS[n]);
  return nommer(b, repris[nextInt(rng, 0, repris.length - 1)], at);
}

/** Le bagage d'une compagnie errante : elle vit de ce qu'elle a pris, on lui reprend. */
function bagageDe(rng: RngState, ring: 1 | 2 | 3): { ecus: number; resource: ResourceKey; amount: number } {
  let resource = pickWeighted(rng, PILE_TABLE);
  if (resource === 'ecus') resource = 'sel';
  return { ecus: (ring * 4 + nextInt(rng, 0, 4)) * 100, resource, amount: 2 + ring * 2 + nextInt(rng, 0, 2) };
}

/** Ce qu'on vous remet pour un service rendu : deux à trois mille écus, en argent ou en nature. */
function recompenseDeDoleance(rng: RngState): { reward: ResourceKey; amount: number } {
  const reward = pickWeighted(rng, PILE_TABLE);
  const valeur = 2000 + nextInt(rng, 0, 4) * 250;
  return { reward, amount: Math.max(1, Math.trunc(valeur / (RESOURCE_VALUE[reward] ?? 1))) };
}

/** Garde unique et mixte de la Maison du Trésor (document maître §20.2). */
function treasureGuard(rng: RngState): ArmyStack[] {
  return [
    { creature: 'granit_t7', count: 1 + nextInt(rng, 0, 1) },
    { creature: 'ermitage_t7', count: 2 },
    { creature: 'granit_t6', count: 4 + nextInt(rng, 0, 2) },
    { creature: 'ermitage_t6', count: 4 + nextInt(rng, 0, 2) },
    { creature: 'granit_t5', count: 7 + nextInt(rng, 0, 3) },
    { creature: 'ermitage_t5', count: 7 + nextInt(rng, 0, 3) },
  ];
}

function guardPower(stacks: readonly ArmyStack[] | undefined): number {
  if (!stacks) return 0;
  let total = 0;
  for (const s of stacks) {
    const tier = Number(s.creature.slice(-1));
    total += (TIER_POWER[tier] ?? 100) * s.count;
  }
  return total;
}

/* ── Artefacts ──────────────────────────────────────────────────────────── */

type Rarity = 'commun' | 'rare' | 'majeur' | 'relique';

/** Réserve d'artefacts posés sur la carte, par rareté. Le collier des serments n'y est pas : une aventure le donne. */
export const ARTIFACT_POOL: Readonly<Record<Rarity, readonly string[]>> = {
  commun: [
    'chausses_du_colporteur',
    'lorgnette_de_belvedere',
    'ceinture_de_peage',
    'bourdon_de_pelerin',
    'mitaines_de_brodeuse',
    'capuche_de_bure',
    'besace_du_muletier',
    'medaille_du_bon_chemin',
    'brodequins_ferres',
    'jaque_de_toile',
    'fanion_de_corvee',
    'anneau_de_cuivre',
    'couteau_de_veneur',
    'baton_de_cantonnier',
    'bonnet_de_clerc',
    'gourde_des_sagnes',
  ],
  rare: [
    'gantelets_des_farges',
    'anneau_des_sources',
    'anneau_de_fortune',
    'banniere_grenat',
    'cor_de_veneur',
    'ceinture_du_gabelou',
    'chapeau_cire_du_gabelou',
    'bottes_du_chemin_de_sel',
    'sifflet_de_la_halle',
    'des_a_coudre_dacier',
    'corsage_brode_de_grenades',
    'banniere_aux_grenades_dor',
    'plastron_dardoise',
    'lanterne_des_sagnes',
    'anneau_du_carrier',
    'echarpe_de_brume',
    'collier_de_brume',
  ],
  majeur: [
    'haubert_dardoise',
    'carte_du_senechal',
    'heaume_du_banneret',
    'gantelet_du_forgeron',
    'anneau_de_la_futaie',
    'ceinture_aux_douze_bourses',
    'bottes_de_sept_layons',
    'etendard_du_serment',
    'calice_de_lhermitage',
    'couronne_comtale_de_forez',
    'anneau_du_grand_livre',
  ],
  relique: [
    'escarboucle_de_vouivre',
    'sceptre_des_comtes',
    'ramure_du_cerf_miraculeux',
    'pierre_de_pamole',
    'serre_du_griffon_couronne',
    'manteau_de_la_dame_des_brumes',
    'bourdon_du_premier_pelerin',
  ],
};

/** Tire un artefact encore absent de la carte ; la réserve épuisée, on accepte un double. */
function tirerArtefact(b: Builder, rng: RngState, rarity: Rarity): string {
  const libres = ARTIFACT_POOL[rarity].filter((a) => !b.noms.has(a));
  const pool = libres.length > 0 ? libres : ARTIFACT_POOL[rarity];
  const artifact = pool[nextInt(rng, 0, pool.length - 1)];
  b.noms.add(artifact);
  return artifact;
}

const RARITY_BY_RING: Readonly<Record<1 | 2 | 3, { item: Rarity; weight: number }[]>> = {
  1: [
    { item: 'commun', weight: 80 },
    { item: 'rare', weight: 20 },
  ],
  2: [
    { item: 'commun', weight: 30 },
    { item: 'rare', weight: 55 },
    { item: 'majeur', weight: 15 },
  ],
  3: [
    { item: 'rare', weight: 30 },
    { item: 'majeur', weight: 55 },
    { item: 'relique', weight: 15 },
  ],
};

/* ── Ressources semées ──────────────────────────────────────────────────── */

const PILE_TABLE: { item: ResourceKey; weight: number }[] = [
  { item: 'ecus', weight: 26 },
  { item: 'bois', weight: 20 },
  { item: 'granit', weight: 18 },
  { item: 'fer', weight: 14 },
  { item: 'sel', weight: 10 },
  { item: 'essence', weight: 6 },
  { item: 'filDor', weight: 6 },
];

/** Ce que rend un FILON tiré au sort, et pourquoi ce n'est pas la table des tas. */
const FILON_TABLE: { item: ResourceKey; weight: number }[] = [
  { item: 'essence', weight: 22 },
  { item: 'filDor', weight: 22 },
  { item: 'fer', weight: 18 },
  { item: 'sel', weight: 14 },
  { item: 'bois', weight: 12 },
  { item: 'granit', weight: 12 },
];

/** Ce qu'on lit sur un gisement tiré au sort ; les gisements écrits portent leur propre nom. */
const NOMS_FILONS: Readonly<Record<ResourceKey, string>> = {
  ecus: 'Orpaillage', bois: 'Coupe franche', granit: 'Affleurement', fer: 'Filon', sel: 'Dépôt de sel', essence: 'Cueillette', filDor: 'Rouet',
};

function pileAmount(rng: RngState, resource: ResourceKey, ring: number): number {
  if (resource === 'ecus') return (4 + nextInt(rng, 0, 4) + ring * 2) * 100;
  return 2 + nextInt(rng, 0, 3) + ring;
}

/* ── Construction ───────────────────────────────────────────────────────── */

/** Écart minimal entre deux lieux qui se ressemblent, par clef d'espacement. */
export const ECART_MINIMAL: Readonly<Record<string, number>> = {
  /* Les gisements : douze cases entre deux mines de la MÊME ressource — on ne
     veut pas deux scieries voisines —, cinq entre deux gisements différents,
     ce qui laisse le trio de départ de HMM3 en place. */
  'mine|bois': 12,
  'mine|granit': 12,
  'mine|fer': 12,
  'mine|essence': 14,
  'mine|sel': 14,
  /* `filDor` et non `fil_or` : c'est la clef canonique de `RESOURCE_KEYS`, et
     l'orthographe fautive faisait tomber le fil d'or sur le repli générique —
     cinq cases entre deux filatures au lieu de quatorze, sans que rien ne le
     dise. Un test exige désormais la clef exacte pour chaque ressource. */
  'mine|filDor': 14,
  'mine|ecus': 12,
  mine: 5,
  /* Les tas : cinq cases entre deux tas de la même ressource, deux entre deux
     tas différents. Un tas est un consommable, on veut en croiser souvent. */
  'ressource|bois': 5,
  'ressource|granit': 5,
  'ressource|fer': 5,
  'ressource|essence': 6,
  'ressource|sel': 6,
  'ressource|filDor': 6,
  'ressource|ecus': 5,
  ressource: 2,
  ville: 20,
  village: 16,
  sceau: 24,
  maison_tresor: 30,
  artefact: 10,
  demeure: 8,
  banque: 12,
  monolithe: 10,
  ecole: 12,
  temple: 12,
  obelisque: 10,
  moulin: 12,
  fontaine: 12,
  belvedere: 14,
  sanctuaire: 12,
  source: 12,
  marche_noir: 16,
  cartographe: 16,
  auberge: 10,
  caravane: 12,
  quete: 12,
  borne: 10,
  coffre: 5,
  garde: 4,
  tente_clef: 30,
  garde_frontiere: 30,
};

/**
 * Les lieux s'écartent sans quitter leur sens : la mine d'une capitale reste à ses portes, un moulin près de l'eau, une
 * vue sur sa hauteur, un péage au bord de sa route, et rien de gardé ne s'approche d'une capitale.
 */
function donnerDeLAir(b: Builder, reste?: (o: MapObject) => boolean): void {
  const eau = distanceToWater();
  const capitale = (at: MapCoord): number => Math.min(...START_KEYS.map((k) => Math.max(Math.abs(at.col - START_POSITIONS[k].at.col), Math.abs(at.row - START_POSITIONS[k].at.row))));
  const presDeLaVoie = (at: MapCoord): boolean => {
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) if ((b.ctx.flags[idx(at.col + c, at.row + r)]! & CELL_ROAD) !== 0) return true;
    return false;
  };
  const { objects } = aerer({ cols: COLS, rows: ROWS, ...b.ctx }, b.objects, {
    cle: (o) => cleEspacement(o.kind, o.data),
    ecart: (o) => ecartVoulu(o.kind, o.data),
    ...(reste ? { reste } : {}),
    permis: (o, at) =>
      (capitale(o.at) <= PORTES_CAPITALE) === (capitale(at) <= PORTES_CAPITALE) &&
      (!o.guard?.length || capitale(at) > DEGAGEMENT_CAPITALE) &&
      /* une vue écrite tient à son sommet : ce sont ses voisins qui s'écartent */
      (o.kind !== 'belvedere' || (o.data.fixe !== true && b.ctx.elevation[idx(at.col, at.row)]! >= b.ctx.elevation[idx(o.at.col, o.at.row)]!)) &&
      (o.kind !== 'moulin' || eau[idx(at.col, at.row)]! <= Math.max(3, eau[idx(o.at.col, o.at.row)]!)) &&
      (o.kind !== 'mine' || o.data.resource !== 'ecus' || !presDeLaVoie(o.at) || presDeLaVoie(at)) &&
      (!SANS_RIEN_A_LA_PORTE.has(o.kind) || !devantUnePorte(at.col, at.row)),
  });
  b.objects = objects;
  b.repartiteur.attribue.fill(0);
  b.repartiteur.familles.clear();
  /* la suite pose encore des bourses : elle doit voir les places telles qu'elles sont maintenant */
  b.occupied.fill(0);
  b.ancres.fill(0);
  b.parCle.clear();
  const noter = (cle: string, at: MapCoord): void => void (b.parCle.get(cle)?.push({ ...at }) ?? b.parCle.set(cle, [{ ...at }]));
  for (const o of objects) {
    crediter(b, o);
    for (const f of o.footprint) b.occupied[idx(f.col, f.row)] = 1;
    b.ancres[idx(o.at.col, o.at.row)] = 1;
    const cle = cleEspacement(o.kind, o.data);
    noter(cle, o.at);
    if (cle !== o.kind) noter(o.kind, o.at);
  }
}

/** La clef d'espacement d'un lieu : ce qui décide s'il « ressemble » à un autre. */
export function cleEspacement(kind: string, data: Record<string, unknown>): string {
  if (kind === 'mine' || kind === 'ressource') {
    const r = data.resource;
    if (typeof r === 'string') return `${kind}|${r}`;
  }
  return kind;
}

/** L'écart voulu pour une clef, avec le repli sur la nature seule. */
function ecartVoulu(kind: string, data: Record<string, unknown>): number {
  const cle = cleEspacement(kind, data);
  return ECART_MINIMAL[cle] ?? ECART_MINIMAL[kind] ?? 6;
}

interface Builder {
  /** les lieux respirent : rien ne se pose plus au pied d'un autre */
  aere?: boolean;
  ctx: ObjectContext;
  objects: MapObject[];
  occupied: Uint8Array;
  next: number;
  /** Où se trouve déjà chaque clef d'espacement. */
  parCle: Map<string, MapCoord[]>;
  /** L'ancre de CHAQUE lieu posé, fixes compris, une case par lieu : c'est la mémoire du plancher toutes-natures. */
  ancres: Uint8Array;
  /** Le répartiteur de richesse : le départ le plus proche de chaque case, et le butin déjà à portée de chacun. */
  repartiteur: {
    proprio: Int8Array;
    attribue: number[];
    /** Le même compte en nombre de lieux, par clef d'espacement. */
    familles: Map<string, number[]>;
    /** Coût de marche depuis chaque départ, dans l'ordre de `START_KEYS`. */
    champs: Int32Array[];
    /** Le même, tant que les portes et les cols sont tenus. Avant leur pose, c'est `champs`. */
    fermes: Int32Array[];
  };
  /** Ce qu'on a voulu poser et qui n'a pas trouvé sa place, par famille : un manque ne se tait plus. */
  manques: Record<string, number>;
  /** Les noms déjà donnés : « famille|lieu-dit ». */
  noms: Set<string>;
}

const manquer = (b: Builder, kind: string, n = 1): void => {
  b.manques[kind] = (b.manques[kind] ?? 0) + n;
};

/** La case appartient-elle à l'arrière-pays du départ visé ? */
function chez(b: Builder, cible: number, col: number, row: number): boolean {
  return b.repartiteur.proprio[row * COLS + col] === cible;
}

/**
 * Ce qui reste d'un butin à `cout` points de marche, en points de base : la moyenne de l'escompte à deux jours et
 * demi, quatre et sept jours. Un seul horizon rendrait les départs égaux ce jour-là et inégaux tous les autres.
 */
const HORIZONS = [4500, 7200, 12600] as const;
function portee(cout: number): number {
  let total = 0;
  for (const h of HORIZONS) if (cout < h) total += Math.trunc(((h - cout) * 10000) / h);
  return Math.trunc(total / HORIZONS.length);
}

/** « Moulin de la Bourletie » : la nature du lieu, et le vrai lieu-dit le plus proche qu'elle n'a pas encore pris. */
function nommer(b: Builder, famille: string, at: MapCoord): string {
  let mieux = 0;
  let pres = 0x7fffffff;
  LIEUX_DITS.forEach(([col, row], k) => {
    const d = Math.max(Math.abs(col - at.col), Math.abs(row - at.row));
    if (d >= pres || b.noms.has(`${famille}|${k}`)) return;
    pres = d;
    mieux = k;
  });
  b.noms.add(`${famille}|${mieux}`);
  return `${famille} ${LIEUX_DITS[mieux][2]}`;
}

/** Un butin bien tenu vaut moins tant qu'on ne peut pas le prendre : l'escompte de risque, en points de base. */
const risque = (garde: readonly ArmyStack[] | undefined): number => Math.max(2000, 10000 - Math.trunc(guardPower(garde) / 3));

/**
 * Ce qu'un même bien vaut, en vingtièmes, selon les voisins qu'on a. À partage égal, sur 43 parties entières, Viscomtat,
 * où tout le monde passe, en gagnait 9 %, Noirétable, coincé entre deux voisins, 12 %, et La Renaudie, seule au sud, 33 %.
 */
const VOISINAGE: Readonly<Record<StartKey, number>> = { arconsat: 20, viscomtat: 16, cervieres: 20, noiretable: 16, renaudie: 22 };

/** Crédite TOUS les départs qui peuvent atteindre ce lieu, chacun selon ses chances de le garder : en valeur, et en nombre. */
function crediter(b: Builder, obj: MapObject): void {
  const { attribue, champs, fermes, familles } = b.repartiteur;
  const i = obj.at.row * COLS + obj.at.col;
  const net = Math.trunc((objectValue(obj) * risque(obj.guard)) / 10000);
  const cle = cleEspacement(obj.kind, obj.data);
  let compte = familles.get(cle);
  if (!compte) familles.set(cle, (compte = START_KEYS.map(() => 0)));
  /* La partie se joue moitié portes closes, moitié portes forcées : ce qui dort derrière une porte compte à demi. */
  const acces = START_KEYS.map((_, k) => Math.trunc((portee(champs[k][i]) + portee(fermes[k][i])) / 2));
  const tous = Math.max(1, acces.reduce((t, a) => t + a, 0));
  for (let k = 0; k < START_KEYS.length; k++) {
    /* Ce que d'autres convoitent, on ne le garde pas toujours : les trois quarts du compte vont aux chances de le garder.
       À moitié, le coin perdu que nul ne dispute gagne trop souvent ; en entier, c'est le carrefour du pays. */
    const part = Math.trunc((acces[k] * (tous + 3 * acces[k]) * VOISINAGE[START_KEYS[k]]) / (80 * tous));
    attribue[k] += Math.trunc((net * part) / 10000);
    compte[k] += part;
  }
}

/**
 * Le départ à servir ensuite : le moins pourvu en lieux de cette famille, ou le moins riche s'il s'agit d'un tas.
 * Les familles se partagent donc en nombre, et l'argent des tas rattrape la valeur à la fin. Le premier anneau, lui,
 * se sert à tour de rôle : la première journée doit être la même partout.
 */
function aServir(b: Builder, kind: string, data: Record<string, unknown> = {}): number {
  const { attribue, familles } = b.repartiteur;
  const compte = (kind === 'ressource' ? undefined : familles.get(cleEspacement(kind, data))) ?? attribue;
  let qui = 0;
  for (let k = 1; k < attribue.length; k++) {
    if (compte[k] < compte[qui] || (compte[k] === compte[qui] && attribue[k] < attribue[qui])) qui = k;
  }
  return qui;
}

/** L'écart en dessous duquel on ne descend JAMAIS, quel que soit le relâchement. */
const PLANCHER_ECART = 3;

/** L'écart minimal entre DEUX LIEUX QUELS QU'ILS SOIENT — toutes natures confondues. */
const ECART_TOUTES_NATURES = 3;

/** L'écart exigé après relâchement — la règle, isolée pour être éprouvée. */
function ecartRelache(
  kind: string,
  data: Record<string, unknown>,
  facteurBp: number,
): number {
  const brut = ecartVoulu(kind, data);
  return Math.max(Math.min(brut, PLANCHER_ECART), Math.trunc((brut * facteurBp) / 10000));
}

/** Dégagement exigé autour d'une capitale, en cases. */
const DEGAGEMENT_CAPITALE = 5;
/** Aux portes d'une capitale, les gisements sont écrits, les mêmes pour toutes : le sort n'y ajoute rien. */
const PORTES_CAPITALE = 7;

function tropPresDUneCapitale(at: MapCoord, rayon = DEGAGEMENT_CAPITALE): boolean {
  for (const key of START_KEYS) {
    const sp = START_POSITIONS[key].at;
    const d = Math.max(Math.abs(at.col - sp.col), Math.abs(at.row - sp.row));
    if (d <= rayon) return true;
  }
  return false;
}

/** Les familles qui viennent toujours avec une garde : `place` les refuse au pied d'une capitale. */
const TOUJOURS_GARDES: ReadonlySet<string> = new Set(['artefact', 'mine', 'banque', 'garde']);

/** Ce qui se ramasse ou se combat libère la place ; tout le reste y est pour la partie. */
const S_EN_VA: ReadonlySet<string> = new Set(['coffre', 'ressource', 'artefact', 'garde']);
/** Demi-côté de la fenêtre où l'on cherche le contournement. */
const FENETRE = 4;

/**
 * Un lieu posé ici fermerait-il pour de bon un passage d'une case ? On regarde si ses voisines libres se rejoignent
 * encore sans lui, à quatre cases à la ronde. Une caravane dans un défilé ne se combat pas : la route serait perdue.
 */
function boucheLePassage(b: Builder, col: number, row: number): boolean {
  const libre = (c2: number, r2: number): boolean =>
    c2 >= 0 && r2 >= 0 && c2 < COLS && r2 < ROWS && (c2 !== col || r2 !== row) &&
    b.occupied[r2 * COLS + c2] === 0 && passable(b.ctx, r2 * COLS + c2);
  const autour: number[] = [];
  for (let k = 0; k < 8; k++) if (libre(col + NDC[k], row + NDR[k])) autour.push((row + NDR[k]) * COLS + col + NDC[k]);
  if (autour.length < 2) return false;
  const vues = new Set<number>([autour[0]]);
  const file = [autour[0]];
  let reste = autour.length - 1;
  while (file.length > 0 && reste > 0) {
    const i = file.pop() as number;
    for (let k = 0; k < 8; k++) {
      const [c2, r2] = [(i % COLS) + NDC[k], ((i / COLS) | 0) + NDR[k]];
      const j = r2 * COLS + c2;
      if (Math.max(Math.abs(c2 - col), Math.abs(r2 - row)) > FENETRE || !libre(c2, r2) || vues.has(j)) continue;
      vues.add(j);
      file.push(j);
      if (autour.includes(j)) reste--;
    }
  }
  return reste > 0;
}

/** Y a-t-il déjà, trop près, un lieu qui ressemble à celui qu'on veut poser ? Et ne bouche-t-il rien ? */
function assezLoin(
  b: Builder,
  kind: string,
  data: Record<string, unknown>,
  col: number,
  row: number,
  facteurBp = 10000,
): boolean {
  if (SANS_RIEN_A_LA_PORTE.has(kind) && devantUnePorte(col, row)) return false;
  if (TOUJOURS_GARDES.has(kind) && tropPresDUneCapitale({ col, row }, kind === 'mine' ? PORTES_CAPITALE : undefined)) return false;
  /* 1 — le plancher TOUTES NATURES : un lieu semé n'est jamais collé à un
     autre lieu, quel qu'il soit. Trois cases au palier plein, deux au pire
     relâchement — la fenêtre balayée fait au plus 5 × 5, coût négligeable. */
  const toutes = Math.max(2, Math.trunc((ECART_TOUTES_NATURES * facteurBp) / 10000));
  const r = toutes - 1;
  for (let dr = -r; dr <= r; dr++) {
    const row2 = row + dr;
    if (row2 < 0 || row2 >= ROWS) continue;
    for (let dc = -r; dc <= r; dc++) {
      const col2 = col + dc;
      if (col2 < 0 || col2 >= COLS) continue;
      if (b.ancres[row2 * COLS + col2] === 1) return false;
    }
  }
  /* 2 — l'écart GÉNÉRIQUE des natures qualifiées : cinq cases entre deux
     gisements de ressources différentes, comme la table le déclarait sans
     qu'aucun chemin ne la lise. */
  if (kind === 'mine' || kind === 'ressource') {
    const generiques = b.parCle.get(kind);
    if (generiques) {
      const vouluGenerique = ecartRelache(kind, {}, facteurBp);
      for (const t of generiques) {
        if (Math.max(Math.abs(t.col - col), Math.abs(t.row - row)) < vouluGenerique) return false;
      }
    }
  }
  /* 3 — l'écart de la clef pleine : même nature, même ressource. */
  const voulu = ecartRelache(kind, data, facteurBp);
  for (const t of b.parCle.get(cleEspacement(kind, data)) ?? []) {
    if (Math.max(Math.abs(t.col - col), Math.abs(t.row - row)) < voulu) return false;
  }
  return S_EN_VA.has(kind) || !boucheLePassage(b, col, row);
}

function passable(ctx: ObjectContext, i: number): boolean {
  /* Le drapeau fait foi, pas le terrain : il connaît les ponts sur l'eau et
     les falaises infranchissables. L'ancien test `!== 'eau'` datait du temps
     où toute terre se traversait — le semeur aurait posé des trésors sur les
     falaises. */
  return (ctx.flags[i] & CELL_PASSABLE) !== 0;
}

/** Les deux dernières rangées avant le bord de la carte : un lieu y tiendrait à moitié dans le vide. */
const auBordDuMonde = (col: number, row: number): boolean => Math.min(col, row, COLS - 1 - col, ROWS - 1 - row) < 2;

function isFree(b: Builder, col: number, row: number): boolean {
  if (auBordDuMonde(col, row)) return false;
  const i = idx(col, row);
  if (b.occupied[i] === 1) return false;
  /* Jamais sur un pont. */
  if ((b.ctx.flags[i] & CELL_BRIDGE) !== 0) return false;
  return passable(b.ctx, i);
}

/** Cherche en spirale la première case libre et franchissable autour de `at`. */
function snap(b: Builder, at: MapCoord, maxRadius = 6): MapCoord | null {
  if (isFree(b, at.col, at.row)) return { col: at.col, row: at.row };
  for (let r = 1; r <= maxRadius; r++) {
    for (let dr = -r; dr <= r; dr++) {
      for (let dc = -r; dc <= r; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue;
        const col = at.col + dc;
        const row = at.row + dr;
        if (isFree(b, col, row)) return { col, row };
      }
    }
  }
  return null;
}

function place(
  b: Builder,
  kind: MapObjectKind,
  at: MapCoord,
  data: Record<string, unknown>,
  options: { footprint?: MapCoord[]; guard?: ArmyStack[]; fixe?: boolean } = {},
): MapObject | null {
  const refus = (): null => {
    manquer(b, kind);
    return null;
  };
  const brut = options.footprint ?? [{ col: at.col, row: at.row }];
  for (const f of brut) {
    if (f.col < 0 || f.row < 0 || f.col >= COLS || f.row >= ROWS) return refus();
    if (b.occupied[idx(f.col, f.row)] === 1) return refus();
  }
  /* Une emprise s'arrête à la berge. */
  const entree = idx(at.col, at.row);
  const footprint = brut.filter((f) => {
    const i = idx(f.col, f.row);
    return i === entree || TERRAINS[b.ctx.terrain[i]] !== 'eau';
  });
  if (footprint.length === 0) return refus();
  if (!options.fixe && options.guard && options.guard.length > 0 && tropPresDUneCapitale(at)) return refus();
  const obj: MapObject = {
    uid: `O_${String(b.next++).padStart(4, '0')}`,
    kind,
    at: { col: at.col, row: at.row },
    footprint: footprint.map((f) => ({ col: f.col, row: f.row })),
    entrance: { col: at.col, row: at.row },
    owner: null,
    /* `fixe` reste inscrit dans la donnée du lieu, et ce n'est pas un détail de confort : la mesure de répartition
       doit pouvoir séparer ce que le semeur a le pouvoir de déplacer de ce que la géographie impose. */
    data: options.fixe ? { ...data, fixe: true } : data,
  };
  if (options.guard && options.guard.length > 0) obj.guard = options.guard;
  /* L'entrée d'un lieu se visite, donc se rejoint. */
  const ei = idx(obj.entrance.col, obj.entrance.row);
  if (TERRAINS[b.ctx.terrain[ei]] === 'falaise') {
    b.ctx.terrain[ei] = TERRAINS.indexOf('rocher');
    b.ctx.flags[ei] |= CELL_PASSABLE;
  }
  for (const f of obj.footprint) b.occupied[idx(f.col, f.row)] = 1;
  b.objects.push(obj);
  crediter(b, obj);
  /* La mémoire d'espacement : c'est elle qui empêche le semeur suivant de poser
     le même lieu à côté de celui-ci. */
  const cle = cleEspacement(kind, data);
  const deja = b.parCle.get(cle);
  if (deja) deja.push({ col: at.col, row: at.row });
  else b.parCle.set(cle, [{ col: at.col, row: at.row }]);
  /* La mémoire du plancher toutes-natures : chaque ancre, fixes comprises. */
  b.ancres[idx(at.col, at.row)] = 1;
  /* Et la mémoire GÉNÉRIQUE des natures qualifiées : les écarts `mine: 5` et
     `ressource: 2` de la table étaient lettre morte, la ressource étant
     toujours tirée avant la case — la clef pleine masquait la générique. */
  if (cle !== kind) {
    const generiques = b.parCle.get(kind);
    if (generiques) generiques.push({ col: at.col, row: at.row });
    else b.parCle.set(kind, [{ col: at.col, row: at.row }]);
  }
  return obj;
}

/**
 * Deux flancs bloquants pour un poste de garde : des cases libres et praticables voisines de l'entrée, hors voie —
 * on ne mure pas la route elle-même, on l'encadre — et hors eau. Déterministe : balayage d'ordre fixe.
 */
function flancsDe(b: Builder, ctx: ObjectContext, col: number, row: number): MapCoord[] {
  const flancs: MapCoord[] = [];
  const AUTOUR = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ] as const;
  for (const [dc, dr] of AUTOUR) {
    if (flancs.length >= 2) break;
    const c = col + dc;
    const r = row + dr;
    if (c < 1 || r < 1 || c >= COLS - 1 || r >= ROWS - 1) continue;
    const j = r * COLS + c;
    if (b.occupied[j] === 1) continue;
    if (!passable(ctx, j)) continue;
    if ((ctx.flags[j] & CELL_ROAD) !== 0) continue;
    if (TERRAINS[ctx.terrain[j]] === 'eau') continue;
    flancs.push({ col: c, row: r });
  }
  return flancs;
}

/* ── Anneaux de difficulté ──────────────────────────────────────────────── */

/** Distance de Tchebychev à la position de départ la plus proche. */
function startDistanceField(): Uint16Array {
  const field = new Uint16Array(CELLS).fill(0xffff);
  const starts = START_KEYS.map((k) => START_POSITIONS[k].at);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      let best = 0xffff;
      for (const s of starts) {
        const d = Math.max(Math.abs(s.col - col), Math.abs(s.row - row));
        if (d < best) best = d;
      }
      field[row * COLS + col] = best;
    }
  }
  return field;
}

/** À quel départ chaque case appartient : celui qui y arrive le premier, à pied. */
function startOwnerField(champs: readonly Int32Array[]): Int8Array {
  const field = new Int8Array(CELLS).fill(-1);
  for (let i = 0; i < CELLS; i++) {
    let best = 0x7fffffff;
    for (let k = 0; k < champs.length; k++) {
      if (champs[k][i] < best) {
        best = champs[k][i];
        field[i] = k;
      }
    }
  }
  return field;
}

/**
 * Les portes et les cols sont posés : le répartiteur apprend ce que chaque départ atteint sans en forcer aucun, et
 * refait ses comptes. Sans cela il croit tout le pays ouvert, et sert les départs derrière des portes closes.
 */
function compterLesPortes(b: Builder): void {
  const { repartiteur: r, ctx } = b;
  const flags = ctx.flags.slice();
  for (const o of b.objects) {
    if (o.kind !== 'garde' || o.data.poste !== true) continue;
    for (const f of o.footprint) {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const [col, row] = [f.col + dc, f.row + dr];
        if (col >= 0 && row >= 0 && col < COLS && row < ROWS) flags[idx(col, row)] &= ~CELL_PASSABLE;
      }
    }
  }
  r.fermes = START_KEYS.map((k) => costFieldFrom({ ...ctx, flags }, START_POSITIONS[k].at, HORIZONS[2]));
  const loin = HORIZONS[2] * 2;
  r.proprio = startOwnerField(r.champs.map((champ, k) => champ.map((v, i) => (v > loin ? v : v + Math.min(r.fermes[k][i], loin)))));
  r.attribue.fill(0);
  r.familles.clear();
  for (const o of b.objects) crediter(b, o);
}

function ringAt(startDist: Uint16Array, col: number, row: number): 1 | 2 | 3 {
  const mt = anchorCell('maison_tresor');
  const dTresor = Math.max(Math.abs(mt.col - col), Math.abs(mt.row - row));
  const d = startDist[row * COLS + col];
  if (d <= 16) return 1;
  if (dTresor <= 21) return 3;
  return d <= 37 ? 2 : 3;
}

/* ── Champ de coût (équilibrage des départs) ────────────────────────────── */

/** Ce qu'un héros marche en un jour. */
const JOUR_DE_MARCHE = 1800;
/** Horizon d'équilibrage des départs, en points de marche. */
const BALANCE_BUDGET = 4500;

const PAR_CODE: readonly number[] = TERRAINS.map((t) => TERRAIN_COST[t]);
function terrainCostOf(code: number): number {
  return PAR_CODE[code] ?? TERRAIN_COST.prairie;
}

/** Ce que coûte d'entrer dans une case : zéro si l'on n'y entre pas. Le drapeau fait foi : une barre rocheuse ne se
 *  marche pas, un pont se marche comme un chemin. */
function coutDEntree(ctx: ObjectContext, i: number): number {
  if ((ctx.flags[i] & CELL_PASSABLE) === 0) return 0;
  return ctx.terrain[i] === T.eau ? TERRAIN_COST.chemin : terrainCostOf(ctx.terrain[i]);
}

/** Dijkstra en huit directions, plafonné au budget. Coûts de terrain du brief. */
export function costFieldFrom(ctx: ObjectContext, from: MapCoord | readonly number[], budget: number): Int32Array {
  /* La boucle la plus parcourue du semeur : ses constantes et ses prix sont sous la main. */
  const [cols, rows, cells, dcs, drs] = [COLS, ROWS, CELLS, NDC, NDR];
  const pas = new Int32Array(cells);
  for (let i = 0; i < cells; i++) pas[i] = coutDEntree(ctx, i);
  const dist = new Int32Array(cells).fill(0x7fffffff);
  const heap = new IntHeap(1 << 14);
  for (const start of 'col' in from ? [idx(from.col, from.row)] : from) {
    dist[start] = 0;
    heap.push(0, start);
  }
  const closed = new Uint8Array(cells);

  while (heap.length > 0) {
    const cur = heap.pop();
    if (cur < 0) break;
    if (closed[cur] === 1) continue;
    closed[cur] = 1;
    const g = dist[cur];
    if (g >= budget) continue;
    const col = cur % cols;
    const row = (cur / cols) | 0;
    for (let k = 0; k < 8; k++) {
      const dc = dcs[k];
      const dr = drs[k];
      const nc = col + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const j = nr * cols + nc;
      const prix = pas[j];
      if (prix === 0 || closed[j] === 1) continue;
      const g2 = g + (dc !== 0 && dr !== 0 ? Math.trunc((prix * 141) / 100) : prix);
      if (g2 >= dist[j] || g2 > budget) continue;
      dist[j] = g2;
      heap.push(g2, j);
    }
  }
  return dist;
}

/** Horizon d'un gisement : combien de jours de production on met dans sa valeur. */
const JOURS_DE_GISEMENT = 8;

/** Valeur d'un artefact selon sa rareté, en écus. */
const VALEUR_ARTEFACT: Readonly<Record<string, number>> = {
  commun: 500,
  rare: 900,
  majeur: 1600,
  relique: 2600,
};

/** Valeur économique brute d'un objet, en écus. */
function objectValue(obj: MapObject): number {
  return valeurBrute(obj.kind, obj.data);
}

/** La même valeur, mais AVANT que l'objet existe. */
function valeurBrute(kind: string, data: Record<string, unknown>): number {
  switch (kind) {
    case 'mine': {
      const resource = data.resource as ResourceKey | undefined;
      const amount = (data.amount as number | undefined) ?? 0;
      if (!resource) return 0;
      return amount * (RESOURCE_VALUE[resource] ?? 1) * JOURS_DE_GISEMENT;
    }
    case 'ressource': {
      const resource = data.resource as ResourceKey | undefined;
      const amount = (data.amount as number | undefined) ?? 0;
      if (!resource) return 0;
      return amount * (RESOURCE_VALUE[resource] ?? 1);
    }
    case 'coffre': {
      const ecus = (data.ecus as number | undefined) ?? 0;
      return ecus;
    }
    case 'banque': {
      /* Un repaire rend des écus ET une ressource, et il se repeuple : la
         valeur retenue est celle d'un pillage, pas celle du repaire à vie. */
      const ecus = (data.ecus as number | undefined) ?? 0;
      const resource = data.resource as ResourceKey | undefined;
      const amount = (data.amount as number | undefined) ?? 0;
      return ecus + (resource ? amount * (RESOURCE_VALUE[resource] ?? 1) : 0);
    }
    case 'demeure': {
      /* Une demeure franche vaut ce qu'elle recrute : le rang décide. La
         créature est nommée `<faction>_t<rang>`. */
      const creature = (data.creature as string | undefined) ?? '';
      const tier = Number(creature.slice(-1));
      return Number.isFinite(tier) && tier > 0 ? 250 + tier * 250 : 400;
    }
    case 'artefact': {
      const rarity = (data.rarity as string | undefined) ?? 'rare';
      return VALEUR_ARTEFACT[rarity] ?? 900;
    }
    /* Les objectifs de victoire : leur valeur n'est pas économique, mais elle
       doit primer sur tout le reste quand on décide d'une garde. */
    case 'maison_tresor':
      return 6000;
    case 'sceau':
      return 3000;
    case 'ville':
      return 5000;
    case 'village':
      return 1400;
    /* Les lieux de service. Ils ne se gardent pas dans HMM3 — on n'assiège pas
       un moulin — mais ils valent quelque chose pour l'équilibre des départs,
       et c'est ce qui manquait. */
    case 'ecole':
      return 800;
    case 'cartographe':
      return 500;
    case 'caravane':
      return 550;
    case 'marche_noir':
      return 400;
    case 'monolithe':
      return 400;
    case 'moulin':
      return 350;
    case 'temple':
      return 300;
    case 'obelisque':
      return 300;
    case 'auberge':
      return 250;
    case 'fontaine':
      return 250;
    case 'sanctuaire':
    case 'source':
      return 200;
    case 'quete':
      return 200;
    case 'belvedere':
      return 180;
    case 'borne':
      return 150;
    /* Un poste de garde et un obstacle ne valent rien : l'un EST la garde,
       l'autre est du décor infranchissable. */
    case 'garde':
    case 'obstacle':
      return 0;
    default:
      return 0;
  }
}

/**
 * Valeur accessible depuis un départ : somme des valeurs, escomptées par la distance restante dans le budget et
 * par la puissance de la garde.
 */
export function accessibleValue(
  objects: readonly MapObject[],
  field: Int32Array,
  budget: number,
): number {
  let total = 0;
  for (const obj of objects) {
    const raw = objectValue(obj);
    if (raw <= 0) continue;
    const cost = field[idx(obj.entrance.col, obj.entrance.row)];
    if (cost >= budget) continue;
    const reach = Math.trunc(((budget - cost) * 10000) / budget);
    total += Math.trunc((raw * reach * risque(obj.guard)) / 100000000);
  }
  return total;
}

/* ── Assemblage ─────────────────────────────────────────────────────────── */

interface ObjectBuild {
  objects: MapObject[];
  /** Valeur accessible en sept jours, par position de départ. */
  startValues: Record<StartKey, number>;
  /** Lieux voulus et non posés, par famille. */
  manques: Record<string, number>;
}

/**
 * `aere` : les lieux qui se serrent s'écartent (cartes 8 et suivantes) ; sans lui, la carte 5 au bit près.
 * `reserves` : des places promises à d'autres (les descentes du dessous), que rien ne vient prendre.
 */
export function buildObjects(ctx: ObjectContext, seed: number, aere = false, reserves: readonly MapObject[] = []): ObjectBuild {
  const rng = createRng(seed >>> 0, 0x466f7265);
  const champs = START_KEYS.map((k) => costFieldFrom(ctx, START_POSITIONS[k].at, HORIZONS[2]));
  const b: Builder = {
    aere,
    ctx,
    objects: [],
    occupied: new Uint8Array(CELLS),
    next: 1,
    parCle: new Map(),
    ancres: new Uint8Array(CELLS),
    repartiteur: {
      proprio: startOwnerField(champs),
      attribue: START_KEYS.map(() => 0),
      familles: new Map(),
      champs,
      fermes: champs,
    },
    manques: {},
    noms: new Set(),
  };
  const startDist = startDistanceField();

  /* 1 — Capitales. */
  for (const key of START_KEYS) {
    const sp = START_POSITIONS[key];
    place(b, 'ville', sp.at, {
      townUid: sp.townUid,
      name: sp.label,
      capital: true,
      start: key,
      region: sp.region,
    }, { footprint: aere ? empriseDeCite('ville', sp.at, { cols: COLS, rows: ROWS, ...ctx }) : townFootprint(sp.at, ctx) });
  }

  /* 2 — Centres neutres capturables. */
  for (const n of NEUTRAL_CENTERS) {
    const at = anchorCell(n.anchor);
    place(
      b,
      'village',
      at,
      { townUid: n.townUid, name: n.name, capital: false, region: n.region, vocation: n.vocation },
      {
        footprint: aere ? empriseDeCite('village', at, { cols: COLS, rows: ROWS, ...ctx }) : townFootprint(at, ctx),
        /* Le Châtelard est le premier bourg de Noirétable, et le plus loin des cinq premiers bourgs : sa garde est légère. */
        guard: guardFor(rng, 2, 3, n.anchor === 'chatelard' ? 1000 : poidsDeGarde('village', {}), maisonDe(b, at, {})),
        fixe: true,
      },
    );
  }

  /* 3 — La Maison du Trésor. */
  const mt = anchorCell('maison_tresor');
  place(
    b,
    'maison_tresor',
    mt,
    {
      name: 'Maison du Trésor',
      lore: "Ancien poste de contrôle du sel, à la limite des pays de gabelle. Le Grand Livre y est scellé depuis la mort du dernier comte.",
    },
    { footprint: townFootprint(mt, ctx), guard: treasureGuard(rng), fixe: true },
  );

  /* 4 — Les cinq Sceaux des Marches. */
  for (const s of SEAL_SITES) {
    const at = snap(b, s.at, 4) ?? s.at;
    place(b, 'sceau', at, { seal: s.seal, name: s.label, lore: s.lore }, {
      guard: guardFor(rng, 3, 4, poidsDeGarde('sceau', {}), maisonDe(b, at, {})),
      fixe: true,
    });
  }

  /* 5 — Bornes, belvédères, sanctuaires, sources, auberges, doléances. */
  /* Tous ces lieux sont ÉCRITS : la marque `fixe` ne change rien à leur pose —
     ils n'ont pas de garde, donc la règle de dégagement des capitales ne les
     concerne pas — mais elle dit à la mesure qu'ils ne sont pas déplaçables. */
  for (const s of BORNE_SITES) {
    const at = snap(b, s.at, 4) ?? s.at;
    place(b, 'borne', at, { name: s.label, network: 'marches' }, { fixe: true });
  }
  for (const s of VIEWPOINT_SITES) {
    const at = snap(b, s.at, 4) ?? s.at;
    place(b, 'belvedere', at, { name: s.label, radius: 22 }, { fixe: true });
  }
  for (const s of SHRINE_SITES) {
    const at = snap(b, s.at, 4) ?? s.at;
    place(b, s.kind, at, { name: s.label }, { fixe: true });
  }
  for (const s of INN_SITES) {
    const at = snap(b, s.at, 4) ?? s.at;
    place(b, 'auberge', at, { name: s.label }, { fixe: true });
  }
  place(b, 'caravane', CHARRETTE.at, { name: CHARRETTE.name, resource: CHARRETTE.resource, amount: CHARRETTE.amount, ecus: CHARRETTE.ecus }, { fixe: true });
  for (const s of QUEST_SITES) {
    const at = snap(b, s.at, 4) ?? s.at;
    const d = s.doleance;
    place(b, 'quete', at, d
      ? { name: s.label, texte: d.texte, merci: d.merci, doleance: d.terme, reward: d.reward, amount: d.amount, ...(d.dame ? { dame: d.dame } : {}) }
      : { name: s.label, ...recompenseDeDoleance(rng) }, { fixe: true });
  }
  for (const q of GRANDES_QUETES) {
    const at = snap(b, q.at, 4) ?? q.at;
    const troupe = q.poids > 0 ? guardFor(rng, 2, 3, q.poids, maisonDe(b, at, {})) : undefined;
    place(b, 'quete', at, { name: q.label, ...q.data }, { fixe: true, ...(troupe ? { guard: troupe } : {}) });
  }

  /* 5 bis — Les lieux nommés demandés par le propriétaire (plan AAA, lot 1.7). */
  const COL_SITES = [
    { key: 'col_sagnes', at: anchorCell('col_sagnes'), label: 'Col des Sagnes' },
    { key: 'col_st_thomas', at: anchorCell('col_st_thomas'), label: 'Col Saint-Thomas' },
    { key: 'col_pertuis', at: c(22, 140), label: 'Col du Pertuis' },
    { key: 'pas_mousset', at: c(62, 150), label: 'Pas de Mousset' },
    { key: 'col_reculon', at: c(100, 210), label: 'Col du Reculon' },
    { key: 'col_loge', at: c(142, 232), label: 'Col de la Loge' },
  ] as const;
  for (const s of COL_SITES) {
    const at = snap(b, s.at, 3) ?? s.at;
    const ring = ringAt(startDist, at.col, at.row);
    place(
      b,
      'garde',
      at,
      { name: s.label, ring, poste: true, col: s.key },
      {
        guard: guardFor(rng, ring, 3),
        footprint: [{ col: at.col, row: at.row }, ...flancsDe(b, ctx, at.col, at.row)],
        fixe: true,
      },
    );
  }
  /* — Les portes du pays — */
  for (const p of PORTES) {
    const at = snap(b, p.at, 2) ?? p.at;
    place(
      b,
      'garde',
      at,
      { name: p.name, ring: ringAt(startDist, at.col, at.row), poste: true, porte: p.porte },
      {
        guard: gardeEntre(rng, p.force[0], p.force[1], maisonDe(b, at, {})),
        footprint: [{ col: at.col, row: at.row }, ...flancsDe(b, ctx, at.col, at.row)],
        fixe: true,
      },
    );
  }

  compterLesPortes(b);

  /* La pierre et le Sceau de Pamole font un site : ce voisinage est un choix d'auteur, d'où la marque `fixe`. */
  const pamole = anchorCell('pamole');
  place(b, 'ecole', snap(b, pamole, 3) ?? pamole, { name: 'Pierre de Pamole', matiere: 'vaillance', prix: 0, rite: 'pierre' }, { fixe: true });

  /* 6 — Artefacts posés à demeure. */
  for (const a of FIXED_ARTIFACTS) {
    const at = snap(b, a.at, 4) ?? a.at;
    place(
      b,
      'artefact',
      at,
      { artifact: a.artifact, rarity: a.rarity, name: a.label, fixed: true },
      {
        guard: guardFor(rng, 3, 4, poidsDeGarde('artefact', { rarity: a.rarity }), maisonDe(b, at, {})),
        fixe: true,
      },
    );
  }

  /* 6 bis — Les grands lieux du bout du pays. Leurs reliques se tirent avant tout le reste : quatre lieux, quatre
     reliques différentes. */
  for (const g of GRANDS_REPAIRES) {
    const at = snap(b, g.at, 3) ?? g.at;
    place(
      b,
      'banque',
      at,
      { ecus: g.ecus, artifact: tirerArtefact(b, rng, 'relique'), repop: 8, garde0: g.garde.map((t) => ({ ...t })), name: g.name },
      { guard: g.garde.map((t) => ({ ...t })), fixe: true },
    );
  }
  for (const g of GRANDES_DEMEURES) {
    const at = snap(b, g.at, 3) ?? g.at;
    const clan: Faction = g.creature.startsWith('granit') ? 'granit' : 'ermitage';
    place(
      b,
      'demeure',
      at,
      { creature: g.creature, stock: 0, name: `${NOMS_DEMEURES[g.creature]} ${g.lieu}` },
      { guard: gardeEntre(rng, FORCE_GRANDE_DEMEURE[0], FORCE_GRANDE_DEMEURE[1], clan, 9000), fixe: true },
    );
  }

  /* 6 ter — Les laissez-passer : trois bureaux gardés, trois dépôts des saisies fermés à double tour. */
  for (const { couleur, bureau, depot } of LAISSEZ_PASSER) {
    place(
      b,
      'tente_clef',
      bureau.at,
      { couleur, name: bureau.name },
      { guard: gardeEntre(rng, FORCE_BUREAU[0], FORCE_BUREAU[1], maisonDe(b, bureau.at, {})), fixe: true },
    );
    place(
      b,
      'garde_frontiere',
      depot.at,
      { couleur, name: depot.name, bureau: bureau.name, ecus: ECUS_SAISIS, artifact: tirerArtefact(b, rng, 'majeur') },
      { fixe: true },
    );
  }

  /* 7 — Gisements majeurs. */
  for (const m of MINE_SITES) {
    const at = snap(b, m.at, 5) ?? m.at;
    /* Un gisement posé sur le pas de la porte d'une capitale se prend sans combattre. */
    const auPasDeLaPorte = tropPresDUneCapitale(at);
    place(
      b,
      'mine',
      at,
      { resource: m.resource, amount: m.amount, name: m.label },
      auPasDeLaPorte
        ? { fixe: true }
        : {
            guard: guardFor(
              rng,
              m.ring,
              m.ring === 1 ? 2 : 3,
              poidsDeGarde('mine', { resource: m.resource, amount: m.amount }),
              maisonDe(b, at, { resource: m.resource }),
            ),
            fixe: true,
          },
    );
  }

  /* Les lieux écrits s'écartent entre eux avant le tirage : ils sont ainsi à la même place dans toutes les parties. */
  if (aere) {
    b.objects.push(...reserves);
    donnerDeLAir(b);
  }

  /* 8 — Caches, artefacts, gardes errantes et caravanes, tirés de la graine. */
  const routeDist = roadDistanceField(ctx);
  const caches = collectCaches(ctx, b, startDist, routeDist);
  /* Relevées rangée par rangée, les cachettes donneraient des semis au cordeau. */
  for (const ring of [1, 2, 3] as const) shuffle(rng, caches[ring]);
  seedArtifacts(b, rng, caches);
  seedGuards(b, rng, ctx, startDist);
  seedCaravans(b, rng, ctx, startDist);

  /* 8 bis — La densification (docs/08-PLAN-AAA.md, lot 1.1). */
  seedDensification(b, rng, ctx, startDist, caches, routeDist);
  seedPiles(b, rng, caches);
  seedBoutsDuMonde(b, rng, ctx);
  seedLongDesRoutes(b, rng, ctx, startDist);
  seedCouverture(b, rng, ctx);

  /* Les demeures d'abord prennent leur rang définitif : on n'équilibre que ce qui ne bougera plus. */
  unParPays(b, rng, startDist);
  if (aere) donnerDeLAir(b, (o) => o.data.fixe === true);

  /* 9 — Équilibrage économique des départs. */
  const startValues = balanceStarts(b, rng, ctx, caches);

  return { objects: reserves.length ? b.objects.filter((o) => !reserves.includes(o)) : b.objects, startValues, manques: b.manques };
}

/** Distance de Tchebychev à la voie la plus proche, plafonnée à 15. */
function roadDistanceField(ctx: ObjectContext): Uint8Array {
  const dist = new Uint8Array(CELLS).fill(15);
  const file = new Int32Array(CELLS);
  let queue = 0;
  for (let i = 0; i < CELLS; i++) {
    if ((ctx.flags[i] & CELL_ROAD) !== 0) {
      dist[i] = 0;
      file[queue++] = i;
    }
  }
  let tete = 0;
  while (tete < queue) {
    const i = file[tete++];
    const d = dist[i];
    if (d >= 15) continue;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        const j = r * COLS + c;
        if (dist[j] <= d + 1) continue;
        dist[j] = d + 1;
        file[queue++] = j;
      }
    }
  }
  return dist;
}

/** Cases autorisées pour une cache, groupées par anneau. */
function collectCaches(
  ctx: ObjectContext,
  b: Builder,
  startDist: Uint16Array,
  routeDist: Uint8Array,
): Record<1 | 2 | 3, number[]> {
  const out: Record<1 | 2 | 3, number[]> = { 1: [], 2: [], 3: [] };

  /* Le couvert d'abord — puis un plancher par canton, parce qu'un pays sans arbre n'est pas un pays sans trésor. */
  const BLOC_CACHE = 14;
  const PLANCHER = 10;
  for (let br = 3; br < ROWS - 3; br += BLOC_CACHE) {
    for (let bc = 3; bc < COLS - 3; bc += BLOC_CACHE) {
      const couvert: number[] = [];
      const ouvert: number[] = [];
      const rMax = Math.min(br + BLOC_CACHE, ROWS - 3);
      const cMax = Math.min(bc + BLOC_CACHE, COLS - 3);
      for (let row = br; row < rMax; row++) {
        for (let col = bc; col < cMax; col++) {
          const i = row * COLS + col;
          if (!passable(ctx, i)) continue;
          if (b.occupied[i] === 1) continue;
          if ((ctx.flags[i] & CELL_ROAD) !== 0) continue;
          /* Un gué est de l'eau praticable SANS route : le filtre de voie ne
             l'écarte pas, et le complément en terrain ouvert y déposait des
             tas au milieu de la rivière. */
          if (TERRAINS[ctx.terrain[i]] === 'eau') continue;
          if ((ctx.flags[i] & CELL_CACHE) !== 0) couvert.push(i);
          else ouvert.push(i);
        }
      }
      const retenues = couvert;
      // Complément en terrain ouvert, pris à pas régulier pour ne pas
      // agglutiner le rattrapage dans un coin du canton.
      if (retenues.length < PLANCHER && ouvert.length > 0) {
        const manque = Math.min(PLANCHER - retenues.length, ouvert.length);
        const pas = Math.max(1, Math.floor(ouvert.length / manque));
        for (let k = 0, pris = 0; k < ouvert.length && pris < manque; k += pas, pris++) {
          retenues.push(ouvert[k]);
        }
      }
      for (const i of retenues) {
        const col = i % COLS;
        const row = (i / COLS) | 0;
        const ring = ringAt(startDist, col, row);
        out[ring].push(i);
        if (routeDist[i] <= 6) out[ring].push(i);
      }
    }
  }
  return out;
}

/** Tire une cachette qui respecte l'écart voulu pour la nature qu'on va y poser. */
function prendreEspace(
  b: Builder,
  rng: RngState,
  caches: Record<1 | 2 | 3, number[]>,
  ring: 1 | 2 | 3,
  kind: string,
  data: Record<string, unknown>,
  /**
   * Arrière-pays visé, ou -1 pour n'importe lequel. C'est une PRÉFÉRENCE : on l'essaie d'abord partout, puis on
   * l'abandonne plutôt que de renoncer au lieu.
   */
  cible = -1,
): number {
  for (const chezQui of cible >= 0 ? [cible, -1] : [-1]) {
  for (const facteur of [10000, 6600, 3300, 0]) {
    for (const r of [ring, 2, 1, 3] as (1 | 2 | 3)[]) {
      const list = caches[r];
      if (list.length === 0) continue;
      const debut = nextInt(rng, 0, list.length - 1);
      for (let n = 0; n < list.length; n++) {
        if (list.length === 0) break;
        const k = (debut + n) % list.length;
        const i = list[k];
        const col = i % COLS;
        const row = (i / COLS) | 0;
        /* Une cachette prise entre-temps est du bois mort, et c'était une perte SÈCHE : le tirage d'avant rendait
           la case, `place` la refusait, et le lieu disparaissait sans que rien ne le dise. */
        if (!isFree(b, col, row)) {
          list[k] = list[list.length - 1];
          list.pop();
          n--;
          continue;
        }
        if (chezQui >= 0 && !chez(b, chezQui, col, row)) continue;
        if (!assezLoin(b, kind, data, col, row, facteur)) continue;
        list[k] = list[list.length - 1];
        list.pop();
        return i;
      }
    }
  }
  }
  return -1;
}

function seedArtifacts(b: Builder, rng: RngState, caches: Record<1 | 2 | 3, number[]>): void {
  const plan: { ring: 1 | 2 | 3; count: number }[] = [
    { ring: 1, count: 5 },
    { ring: 2, count: 11 },
    { ring: 3, count: 6 },
  ];
  for (const entry of plan) {
    for (let k = 0; k < entry.count; k++) {
      /* La rareté se tire d'abord : c'est elle qui dit le poids, et le poids
         désigne l'arrière-pays qui en a le plus besoin. */
      const rarity = pickWeighted(rng, RARITY_BY_RING[entry.ring]);
      const i = prendreEspace(b, rng, caches, entry.ring, 'artefact', {}, entry.ring === 1 ? k % START_KEYS.length : aServir(b, 'artefact'));
      if (i < 0) {
        manquer(b, 'artefact');
        continue;
      }
      const artifact = tirerArtefact(b, rng, rarity);
      const at = { col: i % COLS, row: (i / COLS) | 0 };
      /* Un artefact SANS garde, c'est un artefact qui ne se mérite pas. */
      const garde = guardFor(rng, entry.ring, 2, poidsDeGarde('artefact', { rarity }), maisonDe(b, at, {}));
      place(b, 'artefact', at, { artifact, rarity }, { guard: garde });
    }
  }
}

function seedPiles(b: Builder, rng: RngState, caches: Record<1 | 2 | 3, number[]>): void {
  const plan: { ring: 1 | 2 | 3; count: number }[] = [
    { ring: 1, count: 78 },
    { ring: 2, count: 56 },
    { ring: 3, count: 34 },
  ];
  for (const entry of plan) {
    for (let k = 0; k < entry.count; k++) {
      /* La ressource se tire AVANT la case : c'est elle qui donne la clef
         d'espacement — on ne veut pas deux tas de sel côte à côte, deux tas
         de natures différentes ne gênent personne. */
      const resource = pickWeighted(rng, PILE_TABLE);
      const amount = pileAmount(rng, resource, entry.ring);
      /* Les tas sont la famille la plus nombreuse : ils ne pèsent pas lourd un par un, mais ensemble ils font le
         tiers du butin de la carte. */
      const i = prendreEspace(b, rng, caches, entry.ring, 'ressource', { resource }, entry.ring === 1 ? k % START_KEYS.length : aServir(b, 'ressource'));
      if (i < 0) {
        manquer(b, 'ressource');
        continue;
      }
      const at = { col: i % COLS, row: (i / COLS) | 0 };
      place(b, 'ressource', at, { resource, amount });
    }
  }
}

/** Trente postes semés, à six cases au moins l’un de l’autre. */
const POSTES_SEMES = 30;
const ECART_POSTES = 6;
/** Un passage nommé se tient une fois : pas de second verrou dans le même couloir. */
const ECART_PASSAGE_NOMME = 16;

function seedGuards(
  b: Builder,
  rng: RngState,
  ctx: ObjectContext,
  startDist: Uint16Array,
): void {
  /* Deux compagnies, deux métiers : le poste tient un passage, l'errante garde son butin. */
  const lisieres: number[] = [];
  for (let row = 6; row < ROWS - 6; row++) {
    for (let col = 6; col < COLS - 6; col++) {
      const i = row * COLS + col;
      if (b.occupied[i] === 1 || !passable(ctx, i) || startDist[i] < 6) continue;
      /* Jamais sur l'eau : un tablier de pont et un gué sont praticables et portent la voie. */
      if (TERRAINS[ctx.terrain[i]] === 'eau' || (ctx.flags[i] & CELL_ROAD) !== 0) continue;
      if ((ctx.flags[i] & CELL_EDGE) !== 0) lisieres.push(i);
    }
  }
  shuffle(rng, lisieres);

  /* — Les postes : trente, là où les éviter coûte le plus cher. À passage égal, le sort choisit, et l'on ne ferme
       jamais le dernier chemin entre deux capitales. — */
  const passages = passagesDuPays(ctx).filter((p) => startDist[p.i] >= 6);
  shuffle(rng, passages);
  passages.sort((x, y) => y.classe - x.classe);
  const tenues = new Set<number>();
  for (const o of b.objects) {
    const e = idx(o.entrance.col, o.entrance.row);
    if (o.kind === 'garde') tenues.add(e);
    for (const f of o.footprint) if (idx(f.col, f.row) !== e) tenues.add(idx(f.col, f.row));
  }
  const nommes = b.objects.filter((o) => o.data.poste === true).map((o) => o.at);
  const postesPris: MapCoord[] = [];
  const pres = (l: readonly MapCoord[], col: number, row: number, ecart: number): boolean =>
    l.some((t) => Math.max(Math.abs(t.col - col), Math.abs(t.row - row)) < ecart);
  let posts = 0;
  for (const { i } of passages) {
    if (posts >= POSTES_SEMES) break;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    if (b.occupied[i] === 1) continue;
    if (pres(nommes, col, row, ECART_PASSAGE_NOMME) || pres(postesPris, col, row, ECART_POSTES)) continue;
    if (!assezLoin(b, 'garde', {}, col, row)) continue;
    const flancs = flancsDe(b, ctx, col, row);
    if (flancs.length < 2) continue;
    const emprise = [i, ...flancs.map((f) => idx(f.col, f.row))];
    for (const e of emprise) tenues.add(e);
    if (!toutSeRejoint(ctx, START_KEYS.map((k) => idx(START_POSITIONS[k].at.col, START_POSITIONS[k].at.row)), tenues)) {
      for (const e of emprise) tenues.delete(e);
      continue;
    }
    /* Le poste est fort comme le PLUS RUDE de ses deux côtés : on paie la
       zone où l'on entre, pas celle d'où l'on vient. */
    let ring = ringAt(startDist, col, row);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r2 = ringAt(startDist, col + dc, row + dr);
        if (r2 > ring) ring = r2;
      }
    }
    const troupe = guardFor(rng, ring, 3, poidsDeGarde('garde', {}), maisonDe(b, { col, row }, {}));
    const obj = place(
      b,
      'garde',
      { col, row },
      { ring, poste: true, name: nomDeCompagnie(b, rng, troupe, { col, row }) },
      { guard: troupe, footprint: [{ col, row }, ...flancs] },
    );
    if (obj) {
      postesPris.push({ col, row });
      posts++;
    }
  }

  /* — Trois petites compagnies à une journée de chaque capitale : de quoi se battre dès le premier jour sans y
       laisser son armée. Et jusqu'à trois de plus, un peu plus loin, pour les capitales de bout du monde : les
       autres profitent aussi de celles de leurs voisines. — */
  let placed = 0;
  const petites: number[] = [];
  const semerPetite = (champ: Int32Array, de: number, a: number, rang: number): boolean => {
    const proches: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      if (champ[i] >= de && champ[i] <= a && !auBordDuMonde(i % COLS, (i / COLS) | 0) && passable(ctx, i) && TERRAINS[ctx.terrain[i]] !== 'eau' && (ctx.flags[i] & CELL_ROAD) === 0) proches.push(i);
    }
    for (let essais = 0; essais < 200 && proches.length > 0; essais++) {
      const i = proches[nextInt(rng, 0, proches.length - 1)];
      const at = { col: i % COLS, row: (i / COLS) | 0 };
      if (b.occupied[i] === 1 || !assezLoin(b, 'garde', {}, at.col, at.row, essais < 120 ? 10000 : 6000)) continue;
      const troupe = guardFor(rng, 1, 2, rang * 800, maisonDe(b, at, {}));
      if (!place(b, 'garde', at, { ring: 1, butin: bagageDe(rng, 1), name: nomDeCompagnie(b, rng, troupe, at) }, { guard: troupe })) continue;
      petites.push(i);
      placed++;
      return true;
    }
    return false;
  };
  const { champs } = b.repartiteur;
  for (const champ of champs) for (let k = 0; k < 3; k++) semerPetite(champ, 350, 1100, k);
  for (let k = 0; k < 3; k++) {
    for (const champ of champs) {
      if (petites.filter((i) => champ[i] <= 4 * JOUR_DE_MARCHE).length < 6) semerPetite(champ, 1300, 3000, k);
    }
  }

  /* — Les errantes : le complément à 108, sur les lisières — */
  for (let n = posts + placed; n < 108; n++) {
    const at = chercherPlace(b, lisieres, 'garde', {}, undefined, aServir(b, 'garde'));
    if (!at) break;
    const ring = ringAt(startDist, at.col, at.row);
    /* Une errante ne garde pas un passage : elle garde son butin. */
    const butin = bagageDe(rng, ring);
    const troupe = guardFor(rng, ring, 3, poidsDeGarde('garde', {}), maisonDe(b, at, {}));
    place(b, 'garde', at, { ring, butin, name: nomDeCompagnie(b, rng, troupe, at) }, { guard: troupe });
  }
}

function seedCaravans(b: Builder, rng: RngState, ctx: ObjectContext, startDist: Uint16Array): void {
  const spots: number[] = [];
  for (let row = 4; row < ROWS - 4; row++) {
    for (let col = 4; col < COLS - 4; col++) {
      const i = row * COLS + col;
      /* Une caravane fait halte sur la route, jamais sur un pont. */
      if ((ctx.flags[i] & CELL_ROAD) === 0 || !isFree(b, col, row)) continue;
      spots.push(i);
    }
  }
  shuffle(rng, spots);
  const goods: ResourceKey[] = ['sel', 'fer', 'bois', 'granit', 'essence', 'filDor'];
  poserEspaces(b, spots, 16, 24, (at) => {
    place(b, 'caravane', at, {
      name: nommer(b, 'Caravane', at),
      resource: goods[nextInt(rng, 0, goods.length - 1)],
      amount: 3 + nextInt(rng, 0, 4),
      ecus: 300 + nextInt(rng, 0, 4) * 100,
    });
  }, startDist, { kind: 'caravane', data: {} });
}

/* ═══════════ La densification (lot 1.1) ═══════════════════════════════════ Douze familles nouvelles, tirées de
   la graine, placées par anneau de difficulté. */

/** Cases ouvertes — praticables, libres, hors voie — pour poser des bâtis. */
function openSpots(b: Builder, ctx: ObjectContext, routeDist: Uint8Array, margin = 4): number[] {
  const spots: number[] = [];
  for (let row = margin; row < ROWS - margin; row++) {
    for (let col = margin; col < COLS - margin; col++) {
      const i = row * COLS + col;
      if (b.occupied[i] === 1) continue;
      if (!passable(ctx, i)) continue;
      if ((ctx.flags[i] & CELL_ROAD) !== 0) continue;
      /* L'eau pontee est praticable — c'est un pont — mais on ne batit pas
         dessus, pas plus qu'on n'y pose un coffre. */
      if (TERRAINS[ctx.terrain[i]] === 'eau') continue;
      spots.push(i);
      /* Les bâtis aussi se tiennent près des voies — on ne bâtit pas un
         moulin au fond d'une combe — sans y être tous : poids double sous
         six cases, pas une exclusivité. */
      if (routeDist[i] <= 6) spots.push(i);
    }
  }
  return spots;
}

/** Cherche une case ouverte qui respecte l'écart voulu pour ce qu'on va y poser. */
function chercherPlace(
  b: Builder,
  spots: readonly number[],
  kind: string,
  data: Record<string, unknown>,
  convient?: (col: number, row: number) => boolean,
  cible = -1,
): MapCoord | null {
  for (const chezQui of cible >= 0 ? [cible, -1] : [-1]) {
    for (const facteur of [10000, 6600, 3300, 0]) {
      for (const i of spots) {
        if (b.occupied[i] === 1) continue;
        const col = i % COLS;
        const row = (i / COLS) | 0;
        if (chezQui >= 0 && !chez(b, chezQui, col, row)) continue;
        if (convient && !convient(col, row)) continue;
        if (!assezLoin(b, kind, data, col, row, facteur)) continue;
        return { col, row };
      }
    }
  }
  manquer(b, kind);
  return null;
}

/** Une petite hauteur : on y domine de quelques mètres presque tout ce qui l'entoure à quatre cases. */
function surUneHauteur(ctx: ObjectContext, i: number): boolean {
  const col = i % COLS;
  const row = (i / COLS) | 0;
  let domine = 0;
  let total = 0;
  for (let k = 0; k < 8; k++) {
    const cc = col + 4 * NDC[k];
    const rr = row + 4 * NDR[k];
    if (cc < 0 || rr < 0 || cc >= COLS || rr >= ROWS) continue;
    total++;
    if (ctx.elevation[i] > ctx.elevation[rr * COLS + cc] + 3) domine++;
  }
  return total >= 5 && domine * 4 >= total * 3;
}

/** Un carrefour, ou les dernières maisons d'un hameau : c'est là qu'on élève un oratoire. */
function lieuDePassage(b: Builder, ctx: ObjectContext): (i: number) => boolean {
  const pres = new Uint8Array(CELLS);
  const marquer = (col: number, row: number, rayon: number): void => {
    for (let r = Math.max(0, row - rayon); r <= Math.min(ROWS - 1, row + rayon); r++) {
      for (let k = Math.max(0, col - rayon); k <= Math.min(COLS - 1, col + rayon); k++) pres[r * COLS + k] = 1;
    }
  };
  const TOUR = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
  for (let row = 1; row < ROWS - 1; row++) {
    for (let col = 1; col < COLS - 1; col++) {
      if ((ctx.flags[row * COLS + col] & CELL_ROAD) === 0) continue;
      let branches = 0;
      TOUR.forEach(([dc, dr], k) => {
        const [ec, er] = TOUR[(k + 7) % 8];
        const ici = (ctx.flags[(row + dr) * COLS + col + dc] & CELL_ROAD) !== 0;
        if (ici && (ctx.flags[(row + er) * COLS + col + ec] & CELL_ROAD) === 0) branches++;
      });
      if (branches >= 3) marquer(col, row, 2);
    }
  }
  for (const o of b.objects) if (o.kind === 'village' || o.kind === 'auberge') marquer(o.at.col, o.at.row, 5);
  return (i) => pres[i] === 1;
}

/** Pose `count` objets d'une nature sur des cases ouvertes, espacés d'au moins `spacing`. */
function poserEspaces(
  b: Builder,
  spots: number[],
  count: number,
  spacing: number,
  fabrique: (at: MapCoord, ring: 1 | 2 | 3) => void,
  startDist: Uint16Array,
  /**
   * Ce que la fabrique va poser, pour que l'espacement consulte la mémoire GLOBALE et non le seul historique de
   * cet appel.
   */
  nature?: { kind: string; data: Record<string, unknown> },
  /** Où ce lieu a du sens. C'est une préférence : si rien ne convient, on le pose quand même. */
  prefere?: (i: number) => boolean,
): void {
  const pris: MapCoord[] = [];
  const loinDesPris = (col: number, row: number): boolean => {
    for (const t of pris) {
      if (Math.max(Math.abs(t.col - col), Math.abs(t.row - row)) < spacing) return false;
    }
    return true;
  };
  const preferes = prefere ? spots.filter(prefere) : null;
  /* Un lieu à la fois, et chacun va au voisinage le plus pauvre. */
  for (let n = 0; n < count; n++) {
    const cible = nature ? aServir(b, nature.kind, nature.data) : -1;
    let choisi: MapCoord | null = null;
    /* Le bon terrain d'abord, chez le plus démuni puis partout ; ensuite seulement, n'importe où. */
    const listes = preferes ? [preferes, spots] : [spots];
    recherche: for (const liste of listes) {
      for (const chezQui of cible >= 0 ? [cible, -1] : [-1]) {
        for (const facteur of liste === preferes ? [10000, 6600] : [10000, 6600, 3300, 0]) {
          for (const i of liste) {
            if (b.occupied[i] === 1) continue;
            const col = i % COLS;
            const row = (i / COLS) | 0;
            if (chezQui >= 0 && !chez(b, chezQui, col, row)) continue;
            if (!loinDesPris(col, row)) continue;
            if (nature && !assezLoin(b, nature.kind, nature.data, col, row, facteur)) continue;
            choisi = { col, row };
            break recherche;
          }
        }
      }
    }
    if (!choisi) {
      manquer(b, nature?.kind ?? '', count - n);
      return;
    }
    fabrique(choisi, ringAt(startDist, choisi.col, choisi.row));
    pris.push(choisi);
  }
}

/** Ce que rend un gisement semé : au loin, il paie le voyage et le combat. */
const rendementSeme = (ring: 1 | 2 | 3, resource: ResourceKey): number =>
  resource === 'ecus' ? [0, 360, 420, 700][ring] : resource === 'bois' || resource === 'granit' ? Math.min(2, ring) : ring;

/** Palier de créature d'une demeure franche, selon l'anneau de difficulté. */
const DEMEURE_TIERS: Readonly<Record<1 | 2 | 3, number[]>> = {
  1: [1, 1, 2],
  2: [2, 3, 3, 4],
  3: [3, 4, 5],
};

function seedDensification(
  b: Builder,
  rng: RngState,
  ctx: ObjectContext,
  startDist: Uint16Array,
  caches: Record<1 | 2 | 3, number[]>,
  routeDist: Uint8Array,
): void {
  /* — Coffres : 90, cachés sous les couverts, valeur montant avec l'anneau — */
  const coffres: { ring: 1 | 2 | 3; count: number }[] = [
    { ring: 1, count: 40 },
    { ring: 2, count: 32 },
    { ring: 3, count: 18 },
  ];
  for (const entry of coffres) {
    for (let k = 0; k < entry.count; k++) {
      const ecus = (10 + entry.ring * 5 + nextInt(rng, 0, 5)) * 100;
      const i = prendreEspace(b, rng, caches, entry.ring, 'coffre', {}, entry.ring === 1 ? k % START_KEYS.length : aServir(b, 'coffre'));
      if (i < 0) {
        manquer(b, 'coffre');
        continue;
      }
      const at = { col: i % COLS, row: (i / COLS) | 0 };
      place(b, 'coffre', at, { ecus });
    }
  }

  const spots = openSpots(b, ctx, routeDist);
  shuffle(rng, spots);

  /* — Demeures franches : 64 ; un recruteur extérieur donne à l'exploration une conséquence militaire. — */
  for (let n = 0; n < 64; n++) {
    const at = chercherPlace(b, spots, 'demeure', {}, undefined, aServir(b, 'demeure'));
    if (!at) continue;
    const ring = ringAt(startDist, at.col, at.row);
    const tiers = DEMEURE_TIERS[ring];
    const tier = tiers[nextInt(rng, 0, tiers.length - 1)];
    const faction: Faction = nextInt(rng, 0, 1) === 0 ? 'granit' : 'ermitage';
    const creature = `${faction}_t${tier}`;
    const gardeDemeure =
      ring >= 2 ? guardFor(rng, ring, 2, poidsDeGarde('demeure', { creature }), maisonDe(b, at, { creature })) : undefined;
    place(
      b,
      'demeure',
      at,
      { creature, stock: 0 },
      gardeDemeure ? { guard: gardeDemeure } : {},
    );
  }

  /* — Gisements supplémentaires : 28, dont les orpaillages qui rendent des
       écus — l'équivalent des mines d'or, gardés à la mesure du gain. — */
  /* La ressource se tire AVANT la case, et l'orpaillage avec elle. */
  for (let n = 0; n < 28; n++) {
    const orpaillage = nextInt(rng, 0, 2) === 0;
    const filon = pickWeighted(rng, FILON_TABLE);
    const resource: ResourceKey = orpaillage ? 'ecus' : filon;
    const at = chercherPlace(
      b,
      spots,
      'mine',
      { resource },
      (col, row) => (orpaillage ? ringAt(startDist, col, row) >= 2 : true),
      aServir(b, 'mine', { resource }),
    );
    if (!at) continue;
    const ring = ringAt(startDist, at.col, at.row);
    const quantite = rendementSeme(ring, resource);
    const gardeMine = guardFor(
      rng,
      orpaillage ? (ring === 3 ? 4 : 3) : ring,
      3,
      poidsDeGarde('mine', { resource, amount: quantite }),
      maisonDe(b, at, { resource }),
    );
    if (orpaillage) {
      place(
        b,
        'mine',
        at,
        { resource: 'ecus', amount: quantite, name: nommer(b, NOMS_FILONS.ecus, at) },
        { guard: gardeMine },
      );
    } else {
      place(
        b,
        'mine',
        at,
        { resource, amount: quantite, name: nommer(b, NOMS_FILONS[resource], at) },
        { guard: gardeMine },
      );
    }
  }

  /* — Parité essence/fer, MESURÉE puis rétablie. */
  const rendementParJour = (resource: ResourceKey): number => {
    let total = 0;
    for (const o of b.objects) {
      if (o.kind !== 'mine') continue;
      const d = o.data as Record<string, unknown>;
      if (d.resource !== resource) continue;
      total += Number(d.amount ?? 0) | 0;
    }
    return total;
  };
  for (let garde = 0; garde < 12; garde++) {
    const essence = rendementParJour('essence');
    const fer = rendementParJour('fer');
    if (Math.max(essence, fer) * 5 <= Math.min(essence, fer) * 6) break;
    const pauvre: ResourceKey = essence < fer ? 'essence' : 'fer';
    const at = chercherPlace(b, spots, 'mine', { resource: pauvre }, undefined, aServir(b, 'mine', { resource: pauvre }));
    if (!at) break;
    const ring = ringAt(startDist, at.col, at.row);
    const quantite = rendementSeme(ring, pauvre);
    const gardeMine = guardFor(rng, ring, 3, poidsDeGarde('mine', { resource: pauvre, amount: quantite }), maisonDe(b, at, { resource: pauvre }));
    place(b, 'mine', at, { resource: pauvre, amount: quantite, name: nommer(b, NOMS_FILONS[pauvre], at) }, { guard: gardeMine });
  }

  /* — Repaires gardés : 24 banques, gros gardien, gros butin, repeuplées. Six des plus lointaines cachent en plus un
       artefact rare. — */
  let caches3 = 6;
  for (let n = 0; n < 24; n++) {
    const at = chercherPlace(b, spots, 'banque', {}, undefined, aServir(b, 'banque'));
    if (!at) continue;
    const ring = ringAt(startDist, at.col, at.row);
    /* Le butin se tire d'abord : c'est lui qui dose le gardien. Un repaire de
       cinq mille écus et un de deux mille recevaient la même garde. */
    const butin = {
      ecus: (20 + ring * 15 + nextInt(rng, 0, 10)) * 100,
      resource: pickWeighted(rng, PILE_TABLE),
      amount: 4 + ring * 3,
    };
    const garde = guardFor(
      rng,
      ring === 1 ? 2 : ring === 2 ? 3 : 4,
      3,
      poidsDeGarde('banque', butin),
      maisonDe(b, at, {}),
    );
    place(
      b,
      'banque',
      at,
      {
        ...butin,
        ...(ring === 3 && caches3-- > 0 ? { artifact: tirerArtefact(b, rng, 'rare') } : {}),
        repop: 4,
        garde0: garde.map((g) => ({ ...g })),
        name: nomDeRepaire(b, NOMS_REPAIRES[nextInt(rng, 0, NOMS_REPAIRES.length - 1)], at),
      },
      { guard: garde },
    );
  }
  /* Un tirage qui sème peu de repaires au loin en perdait les trésors : les mieux gardés des autres les reçoivent. */
  if (b.aere && caches3 > 0) {
    const poids = (o: MapObject): number => (o.guard ?? []).reduce((n, p) => n + p.count * TIER_POWER[Number(p.creature.slice(-1))], 0);
    const autres = b.objects.filter((o) => o.kind === 'banque' && o.data.fixe !== true && !o.data.artifact).sort((x, y) => poids(y) - poids(x) || (x.uid < y.uid ? -1 : 1));
    for (const o of autres.slice(0, caches3)) o.data.artifact = tirerArtefact(b, rng, 'rare');
  }

  const eau = distanceToWater();
  /* — Écoles : 20, temples : 16, fontaines : 14, moulins : 16 — */
  const matieres = ['vaillance', 'garde', 'mystique', 'savoir'] as const;
  let ecole = 0;
  poserEspaces(b, spots, 20, 16, (at) => {
    place(b, 'ecole', at, { matiere: matieres[ecole++ % matieres.length] });
  }, startDist, { kind: 'ecole', data: {} });
  poserEspaces(b, spots, 16, 20, (at) => {
    place(b, 'temple', at, { name: nommer(b, 'Oratoire', at) });
  }, startDist, { kind: 'temple', data: {} }, lieuDePassage(b, ctx));
  poserEspaces(b, spots, 14, 20, (at) => {
    place(b, 'fontaine', at, { name: nommer(b, 'Fontaine aux fées', at) });
  }, startDist, { kind: 'fontaine', data: {} });
  poserEspaces(b, spots, 16, 22, (at) => {
    const resource = pickWeighted(rng, PILE_TABLE);
    place(b, 'moulin', at, {
      resource,
      amount: resource === 'ecus' ? 250 : 4,
      name: nommer(b, 'Moulin', at),
    });
  }, startDist, { kind: 'moulin', data: {} }, (i) => eau[i] <= 2);

  seedPierresLevees(b, rng, ctx, startDist, spots);

  /* — Montjoies : 20, cartographes : 6, colporteurs : 8 — */
  poserEspaces(b, spots, 20, 30, (at) => {
    place(b, 'obelisque', at, { name: nommer(b, 'Montjoie', at) });
  }, startDist, { kind: 'obelisque', data: {} }, (i) => surUneHauteur(ctx, i));
  poserEspaces(b, spots, 6, 60, (at) => {
    const i = at.row * COLS + at.col;
    place(b, 'cartographe', at, { prix: 1000, region: undefined, name: nommer(b, 'Cartographe', at), regionIdx: b.ctx.region[i] });
  }, startDist, { kind: 'cartographe', data: {} });
  poserEspaces(b, spots, 8, 40, (at, ring) => {
    const rarity: Rarity = ring === 3 ? 'majeur' : 'rare';
    place(b, 'marche_noir', at, {
      artifact: tirerArtefact(b, rng, rarity),
      prix: rarity === 'majeur' ? 4000 : 2500,
      name: nommer(b, 'Colporteurs', at),
    });
  }, startDist, { kind: 'marche_noir', data: {} });
}

/** Six paires de pierres levées : assez pour qu'un raccourci se cherche, trop peu pour que la carte rapetisse. */
const PAIRES_DE_PIERRES = 6;
/** Quatre à huit jours de marche entre deux jumelles, à quelques chemins près : en deçà le raccourci n'en est pas un,
 *  au-delà il casse le pays. */
const JUMELLES = [8200, 14000] as const;
/** Loin des portes : douze cases et un jour au moins de toute capitale. */
const PIERRE_LOIN_CASES = 12;
const PIERRE_LOIN_MARCHE = JOUR_DE_MARCHE + 500;
/** Ce qui doit rester de la route entre deux capitales, en points de base. Les chemins semés après coup rognent
 *  encore un peu : on vise 68 % pour en tenir 60. */
const ROUTE_GARDEE_BP = 6800;
const ECART_PIERRES = 20;

function seedPierresLevees(b: Builder, rng: RngState, ctx: ObjectContext, startDist: Uint16Array, spots: readonly number[]): void {
  const SANS_FIN = 0x3fffffff;
  /* On marche autour des lieux déjà posés, comme le héros : seule leur entrée se franchit. */
  const pays: ObjectContext = { ...ctx, flags: Uint16Array.from(ctx.flags) };
  for (const o of b.objects) {
    for (const f of o.footprint) if (f.col !== o.entrance.col || f.row !== o.entrance.row) pays.flags[idx(f.col, f.row)] &= ~CELL_PASSABLE;
  }
  const capitales = START_KEYS.map((k) => START_POSITIONS[k].at);
  const cases = capitales.map((at) => idx(at.col, at.row));
  /* Les distances de chaque capitale, raccourcis déjà posés compris : c'est l'enchaînement qui casse un pays. */
  const depuis = capitales.map((at) => costFieldFrom(pays, at, SANS_FIN));
  const avant = depuis.map((f) => cases.map((i) => f[i]));
  const possibles = [...new Set(spots)].filter((i) => startDist[i] >= PIERRE_LOIN_CASES && depuis.every((f) => f[i] >= PIERRE_LOIN_MARCHE && f[i] < SANS_FIN));
  const hauteurs = possibles.filter((i) => surUneHauteur(ctx, i));
  const convient = (i: number): boolean => {
    const col = i % COLS;
    const row = (i / COLS) | 0;
    if (b.occupied[i] === 1 || !assezLoin(b, 'monolithe', {}, col, row)) return false;
    return !(b.parCle.get('monolithe') ?? []).some((t) => Math.max(Math.abs(t.col - col), Math.abs(t.row - row)) < ECART_PIERRES);
  };
  const tientLePays = (x: number, y: number): boolean => {
    for (let i = 0; i < cases.length; i++) {
      for (let j = i + 1; j < cases.length; j++) {
        const parLaPierre = Math.min(depuis[i][x] + depuis[j][y], depuis[i][y] + depuis[j][x]);
        if (parLaPierre * 10000 < avant[i][j] * ROUTE_GARDEE_BP) return false;
      }
    }
    return true;
  };
  const dresser = (i: number): MapObject | null => {
    const at = { col: i % COLS, row: (i / COLS) | 0 };
    const [min, max] = ringAt(startDist, at.col, at.row) === 3 ? [7000, 12000] : [4000, 7000];
    return place(b, 'monolithe', at, { jumeau: '', name: nommer(b, 'Pierre levée', at) }, { guard: gardeEntre(rng, min, max, maisonDe(b, at, {})) });
  };
  for (let paire = 0; paire < PAIRES_DE_PIERRES; paire++) {
    const cible = aServir(b, 'monolithe');
    let essais = 0;
    recherche: for (const chezQui of [cible, -1]) {
      for (const x of hauteurs) {
        if (essais >= 10) break recherche;
        if (chezQui >= 0 && b.repartiteur.proprio[x] !== chezQui) continue;
        if (!convient(x)) continue;
        essais++;
        const deX = costFieldFrom(pays, { col: x % COLS, row: (x / COLS) | 0 }, SANS_FIN);
        const y = hauteurs.find((i) => deX[i] >= JUMELLES[0] && deX[i] <= JUMELLES[1] && convient(i) && tientLePays(x, i));
        if (y === undefined) continue;
        const [une, deux] = [dresser(x), dresser(y)];
        if (une && deux) {
          une.data.jumeau = deux.uid;
          deux.data.jumeau = une.uid;
        }
        const deY = costFieldFrom(pays, { col: y % COLS, row: (y / COLS) | 0 }, SANS_FIN);
        for (const f of depuis) {
          const [parX, parY] = [f[x], f[y]];
          for (let i = 0; i < CELLS; i++) f[i] = Math.min(f[i], parX + deY[i], parY + deX[i]);
        }
        break recherche;
      }
    }
  }
}

/** Une demeure porte le nom de ce qu'elle abrite : on sait qui l'on recrute avant d'entrer. */
const NOMS_DEMEURES: Readonly<Record<string, string>> = {
  granit_t1: 'Hameau des journaliers',
  granit_t2: 'Bureau de la gabelle',
  granit_t3: 'Butte des arbalétriers',
  granit_t4: 'Atelier des grenadières',
  granit_t5: 'Soue fortifiée',
  granit_t6: 'Commanderie de campagne',
  granit_t7: 'Aire des griffons',
  ermitage_t1: 'Halte des pèlerins',
  ermitage_t2: 'Chêne aux hulottes',
  ermitage_t3: 'Tanière des loups',
  ermitage_t4: 'Loge des veneurs',
  ermitage_t5: 'Clairière aux cerfs',
  ermitage_t6: 'Cercle des colosses',
  ermitage_t7: 'Gour de la vouivre',
};

/**
 * Deux demeures jumelles dans un même pays ne disent rien au joueur : même silhouette, mêmes recrues. On en change donc
 * une, et sa garde avec : c'est le rang qu'on trouvera derrière la porte qui dit combien d'hommes la tiennent.
 */
function unParPays(b: Builder, rng: RngState, startDist: Uint16Array): void {
  const prises = new Set<string>();
  for (const o of b.objects) {
    /* Les grandes demeures sont écrites : on n'y touche pas. */
    if (o.kind !== 'demeure' || o.data.fixe === true) continue;
    const pays = b.ctx.region[o.at.row * COLS + o.at.col];
    const [clan, t] = String(o.data.creature).split('_t') as [Faction, string];
    const rang = Number(t);
    const autre: Faction = clan === 'granit' ? 'ermitage' : 'granit';
    const choix = [1, 2, 3, 4, 5]
      .flatMap((r) => [[clan, r], [autre, r]] as const)
      .sort((x, y) => Math.abs(x[1] - rang) - Math.abs(y[1] - rang) || Number(x[0] !== clan) - Number(y[0] !== clan));
    const libre = choix.find(([f, r]) => !prises.has(`${pays}:${f}_t${r}`)) ?? ([clan, rang] as const);
    const creature = `${libre[0]}_t${libre[1]}`;
    prises.add(`${pays}:${creature}`);
    if (o.guard) {
      /* Un rang modeste se garde comme au pays, même au fond des bois : au plus l'anneau du milieu. */
      const ring = ringAt(startDist, o.at.col, o.at.row);
      o.guard = guardFor(rng, libre[1] <= 2 && ring === 3 ? 2 : ring, 2, poidsDeGarde('demeure', { creature }), libre[0]);
    }
    o.data.creature = creature;
    o.data.name = NOMS_DEMEURES[creature] ?? 'Demeure franche';
  }
}

const NOMS_REPAIRES = [
  'Repaire des brigands',
  'Crypte du vieux prieuré',
  'Terrier des loups',
  'Grange aux écorcheurs',
  'Cave des faux-sauniers',
  'Tour sans toit',
  'Souterrain des moines',
  'Moulin brûlé',
  'Loge du braconnier',
  'Auberge sans clients',
  'Cabane du rebouteux',
  'Four à charbon éteint',
] as const;

/** Le premier de son nom le porte seul ; les suivants disent d'où ils sont. */
function nomDeRepaire(b: Builder, nom: string, at: MapCoord): string {
  if (b.noms.has(nom)) return nommer(b, nom, at);
  b.noms.add(nom);
  return nom;
}

/** Un petit lieu au bord de la route tous les 900 points de marche, une demi-journée : nulle étape sans rien. */
const PAS_DE_ROUTE = 900;
/** Un budget de marche que nul trajet n'atteint. */
const SANS_BORNE = 0x3fffffff;
/** Sur les autres routes écrites : jamais plus de 0,7 jour entre deux lieux. */
const CREUX_DE_ROUTE = 630;
const BIENS_DE_ROUTE: readonly ResourceKey[] = ['sel', 'fer', 'bois', 'granit', 'essence', 'filDor'];

/** Pose un petit lieu à une ou deux cases de la voie : une caravane, une compagnie, à défaut un tas. */
function poserAuBord(b: Builder, rng: RngState, startDist: Uint16Array, i: number): MapCoord | null {
  const autour: MapCoord[] = [];
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const at = { col: (i % COLS) + dc, row: ((i / COLS) | 0) + dr };
      if (!isFree(b, at.col, at.row)) continue;
      const j = idx(at.col, at.row);
      if ((b.ctx.flags[j] & CELL_ROAD) !== 0 || TERRAINS[b.ctx.terrain[j]] === 'eau') continue;
      /* Du même côté du rocher que la voie : un pas suffit pour y aller. */
      if (Math.max(Math.abs(dr), Math.abs(dc)) === 2 && !isFree(b, (i % COLS) + Math.trunc(dc / 2), ((i / COLS) | 0) + Math.trunc(dr / 2))) continue;
      autour.push(at);
    }
  }
  shuffle(rng, autour);
  for (const facteur of [10000, 5000]) {
    for (const kind of ['caravane', 'garde', 'ressource'] as const) {
      const resource = BIENS_DE_ROUTE[nextInt(rng, 0, BIENS_DE_ROUTE.length - 1)];
      const at = autour.find((q) => assezLoin(b, kind, kind === 'ressource' ? { resource } : {}, q.col, q.row, facteur));
      if (!at) continue;
      const ring = ringAt(startDist, at.col, at.row);
      if (kind === 'caravane') {
        return place(b, kind, at, { name: nommer(b, 'Caravane', at), resource, amount: 3 + nextInt(rng, 0, 4), ecus: 300 + nextInt(rng, 0, 4) * 100 }) && at;
      }
      if (kind === 'ressource') return place(b, kind, at, { resource, amount: pileAmount(rng, resource, ring) }) && at;
      const troupe = guardFor(rng, ring, 3, poidsDeGarde('garde', {}), maisonDe(b, at, {}));
      return place(b, kind, at, { ring, butin: bagageDe(rng, ring), name: nomDeCompagnie(b, rng, troupe, at) }, { guard: troupe }) && at;
    }
  }
  return null;
}

/** Marque les cases d'où l'on voit un lieu : son entrée est à deux cases au plus. */
function servir(servi: Uint8Array, at: MapCoord): void {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const [col, row] = [at.col + dc, at.row + dr];
      if (col >= 0 && row >= 0 && col < COLS && row < ROWS) servi[idx(col, row)] = 1;
    }
  }
}

/** Les routes écrites, jusqu'aux bords de la carte : on garnit l'endroit le plus loin de tout, tant qu'il y en a un. */
function garnirLesRoutes(b: Builder, rng: RngState, ctx: ObjectContext, startDist: Uint16Array, servi: Uint8Array): void {
  const voies: ObjectContext = { ...ctx, flags: ctx.flags.map((f) => ((f & CELL_ROAD) !== 0 ? f : f & ~CELL_PASSABLE)) };
  const toutes: number[] = [];
  for (let i = 0; i < CELLS; i++) if (passable(voies, i)) toutes.push(i);
  const sourds = new Set<number>();
  for (let n = 0; n < 24; n++) {
    const loin = costFieldFrom(voies, toutes.filter((i) => servi[i] === 1), SANS_BORNE);
    let pire = -1;
    for (const i of toutes) {
      if (loin[i] < CREUX_DE_ROUTE || loin[i] > SANS_BORNE || sourds.has(i)) continue;
      if (pire < 0 || loin[i] > loin[pire]) pire = i;
    }
    if (pire < 0) return;
    const at = poserAuBord(b, rng, startDist, pire);
    if (at) servir(servi, at);
    else sourds.add(pire);
  }
}

/** Les dix trajets de capitale à capitale, refaits à pied sur les chemins tels qu'ils seront peints : là où l'on
 *  marcherait plus d'une demi-journée sans rien voir, on pose quelque chose. Rend vrai s'il a posé une
 *  caravane : elle a son bout de chemin, qui peut détourner la route. */
function garnirLesTrajets(b: Builder, rng: RngState, ctx: ObjectContext, startDist: Uint16Array, servi: Uint8Array): boolean {
  const peint: ObjectContext = { ...ctx, terrain: Uint8Array.from(ctx.terrain), flags: Uint16Array.from(ctx.flags) };
  tracerEmbranchements(peint.terrain, peint.flags, b.objects);
  for (const o of b.objects) {
    for (const f of o.footprint) if (f.col !== o.entrance.col || f.row !== o.entrance.row) peint.flags[idx(f.col, f.row)] &= ~CELL_PASSABLE;
  }
  const caravanes = b.parCle.get('caravane')?.length ?? 0;
  for (const de of START_KEYS) {
    const champ = costFieldFrom(peint, START_POSITIONS[de].at, SANS_BORNE);
    /* Dans les deux sens, et par l'une ou l'autre main : en rase campagne, plusieurs routes se valent. */
    for (const [a, main] of START_KEYS.filter((k) => k !== de).flatMap((k) => [[k, 0], [k, 7]] as const)) {
      /* On redescend le champ de l'arrivée au départ : la case d'où l'on est venu est celle qui coûte le moins, une
         fois payé le pas de biais. */
      const voie: number[] = [];
      for (let i = idx(START_POSITIONS[a].at.col, START_POSITIONS[a].at.row); ; ) {
        voie.push(i);
        if (champ[i] === 0) break;
        const pas = coutDEntree(peint, i);
        let mieux = -1;
        let cout = Number.POSITIVE_INFINITY;
        for (let n = 0; n < 8; n++) {
          const k = n ^ main;
          const col = (i % COLS) + NDC[k];
          const row = ((i / COLS) | 0) + NDR[k];
          if (col < 0 || row < 0 || col >= COLS || row >= ROWS) continue;
          const j = row * COLS + col;
          const total = champ[j] + (NDC[k] !== 0 && NDR[k] !== 0 ? Math.trunc((pas * 141) / 100) : pas);
          if (champ[j] < champ[i] && total < cout) [mieux, cout] = [j, total];
        }
        if (mieux < 0) break;
        i = mieux;
      }
      let dernier = 0;
      for (let k = 0; k < voie.length; k++) {
        if (servi[voie[k]] === 1) {
          dernier = k;
          continue;
        }
        if (champ[voie[dernier]] - champ[voie[k]] < PAS_DE_ROUTE) continue;
        /* Le dernier endroit, en reculant, où quelque chose tient. */
        for (let q = k; q > dernier; q--) {
          const at = poserAuBord(b, rng, startDist, voie[q]);
          if (!at) continue;
          servir(servi, at);
          dernier = q;
          break;
        }
      }
    }
  }
  return (b.parCle.get('caravane')?.length ?? 0) > caravanes;
}

/** Nulle étape sans rien. */
function seedLongDesRoutes(b: Builder, rng: RngState, ctx: ObjectContext, startDist: Uint16Array): void {
  const servi = new Uint8Array(CELLS);
  for (const o of b.objects) servir(servi, o.entrance);
  garnirLesRoutes(b, rng, ctx, startDist, servi);
  for (let tour = 0; tour < 3; tour++) if (!garnirLesTrajets(b, rng, ctx, startDist, servi)) return;
}

/** Au bout des chemins, à plus de 0,7 jour du réseau écrit, quelque chose récompense la curiosité : un coffre ou un
 *  artefact commun, dix par graine au plus, les plus lointains d'abord. */
const BOUTS_DU_MONDE = 10;
const LOIN_DU_RESEAU = 1260;

function seedBoutsDuMonde(b: Builder, rng: RngState, ctx: ObjectContext): void {
  const loin = distanceAuReseau(ctx);
  const bouts = b.objects
    .filter((o) => o.kind !== 'ressource' && o.kind !== 'coffre' && o.kind !== 'garde')
    .map((o) => ({ at: o.entrance, d: loin[idx(o.entrance.col, o.entrance.row)] }))
    .filter((o) => o.d >= LOIN_DU_RESEAU && o.d < SANS_BORNE)
    .sort((x, y) => y.d - x.d);
  const pris: MapCoord[] = [];
  for (const { at } of bouts) {
    if (pris.length >= BOUTS_DU_MONDE) break;
    if (pris.some((q) => Math.max(Math.abs(q.col - at.col), Math.abs(q.row - at.row)) < 12)) continue;
    const kind = pris.length % 3 === 2 ? 'artefact' : 'coffre';
    const autour: MapCoord[] = [];
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const q = { col: at.col + dc, row: at.row + dr };
        const j = idx(q.col, q.row);
        if (!isFree(b, q.col, q.row) || TERRAINS[ctx.terrain[j]] === 'eau' || loin[j] >= SANS_BORNE) continue;
        if (Math.abs(loin[j] - loin[idx(at.col, at.row)]) < 700 && assezLoin(b, kind, {}, q.col, q.row)) autour.push(q);
      }
    }
    if (autour.length === 0) continue;
    const q = autour[nextInt(rng, 0, autour.length - 1)];
    const pose =
      kind === 'coffre'
        ? place(b, kind, q, { ecus: (25 + nextInt(rng, 0, 5)) * 100 })
        : place(b, kind, q, { artifact: tirerArtefact(b, rng, 'commun'), rarity: 'commun' }, { guard: guardFor(rng, 2, 2, poidsDeGarde('artefact', { rarity: 'commun' }), maisonDe(b, q, {})) });
    if (pose) pris.push(q);
  }
}

/** Marche depuis la voie écrite la plus proche. */
function distanceAuReseau(ctx: ObjectContext): Int32Array {
  const voies: number[] = [];
  for (let i = 0; i < CELLS; i++) if ((ctx.flags[i] & CELL_ROAD) !== 0 && passable(ctx, i)) voies.push(i);
  return costFieldFrom(ctx, voies, SANS_BORNE);
}

/** La passe de couverture : aucun bloc de 14 × 14 praticable ne reste vide, et le damier se relit décalé d'un
 *  demi-carreau — sans quoi un vide à cheval sur quatre blocs passait entre les mailles. */
function seedCouverture(b: Builder, rng: RngState, ctx: ObjectContext): void {
  const BLOC = 14;
  const PAS = 7;
  for (let br = 0; br < ROWS; br += PAS) {
    for (let bc = 0; bc < COLS; bc += PAS) {
      let vide = true;
      const libres: number[] = [];
      for (let row = br; row < Math.min(br + BLOC, ROWS); row++) {
        for (let col = bc; col < Math.min(bc + BLOC, COLS); col++) {
          const i = row * COLS + col;
          if (b.occupied[i] === 1) {
            vide = false;
            break;
          }
          if (
            !auBordDuMonde(col, row) &&
            passable(ctx, i) &&
            (ctx.flags[i] & CELL_ROAD) === 0 &&
            TERRAINS[ctx.terrain[i]] !== 'eau'
          ) {
            libres.push(i);
          }
        }
        if (!vide) break;
      }
      if (!vide || libres.length < 40) continue;
      const resource = pickWeighted(rng, PILE_TABLE);
      /* Un carré vide se remplit sans y remettre deux fois la même chose :
         on cherche une case qui respecte l'écart, et l'on se contente de
         n'importe laquelle seulement si le carré n'en offre aucune. */
      let idx2 = -1;
      const debut = nextInt(rng, 0, libres.length - 1);
      for (const facteur of [10000, 0]) {
        for (let t = 0; t < libres.length; t++) {
          const p = (debut + t) % libres.length;
          const j = libres[p];
          if (!assezLoin(b, 'ressource', { resource }, j % COLS, (j / COLS) | 0, facteur)) continue;
          idx2 = p;
          break;
        }
        if (idx2 >= 0) break;
      }
      if (idx2 < 0) continue;
      const i = libres[idx2];
      place(b, 'ressource', { col: i % COLS, row: (i / COLS) | 0 }, {
        resource,
        amount: pileAmount(rng, resource, 2),
      });
    }
  }
}

/** Écart relatif maximal toléré entre positions de départ, en points de base. */
const BALANCE_TOLERANCE_BP = 300;
/** Nombre maximal de passes de compensation. */
const BALANCE_PASSES = 24;

function balanceStarts(
  b: Builder,
  rng: RngState,
  ctx: ObjectContext,
  caches: Record<1 | 2 | 3, number[]>,
): Record<StartKey, number> {
  const fields = new Map<StartKey, Int32Array>();
  for (const key of START_KEYS) {
    fields.set(key, costFieldFrom(ctx, START_POSITIONS[key].at, BALANCE_BUDGET));
  }

  /* Cases de compensation candidates : l'arrière-pays propre de chaque départ, trié par proximité. */
  const candidates = new Map<StartKey, number[]>();
  for (const key of START_KEYS) {
    const field = fields.get(key) as Int32Array;
    const rivaux = START_KEYS.filter((k) => k !== key).map((k) => fields.get(k) as Int32Array);
    const list: number[] = [];
    for (const ring of [1, 2, 3] as (1 | 2 | 3)[]) {
      for (const i of caches[ring]) {
        if (field[i] >= Math.trunc((BALANCE_BUDGET * 3) / 5)) continue;
        let plusProcheRival = BALANCE_BUDGET;
        for (const autre of rivaux) if (autre[i] < plusProcheRival) plusProcheRival = autre[i];
        if (plusProcheRival < Math.trunc((field[i] * 4) / 3)) continue;
        list.push(i);
      }
    }
    /* À mi-chemin plutôt que sur le pas de la porte : la compensation ne doit pas faire la première journée. */
    list.sort((x, y) => Math.abs(field[x] - 2000) - Math.abs(field[y] - 2000) || x - y);
    candidates.set(key, list);
  }

  const values = {} as Record<StartKey, number>;
  /* Le budget de tas de chaque départ, dépensé une fois pour toutes. */
  const reste = {} as Record<StartKey, number>;
  for (const key of START_KEYS) reste[key] = COMPENSATION_PILES;
  for (let pass = 0; pass < BALANCE_PASSES; pass++) {
    let max = 0;
    for (const key of START_KEYS) {
      const v = accessibleValue(b.objects, fields.get(key) as Int32Array, BALANCE_BUDGET);
      values[key] = v;
      if (v > max) max = v;
    }
    let worstGap = 0;
    for (const key of START_KEYS) {
      const gap = Math.trunc(((max - values[key]) * 10000) / Math.max(1, max));
      if (gap > worstGap) worstGap = gap;
    }
    if (worstGap <= BALANCE_TOLERANCE_BP) break;

    for (const key of START_KEYS) {
      const gap = max - values[key];
      if (Math.trunc((gap * 10000) / Math.max(1, max)) <= BALANCE_TOLERANCE_BP / 2) continue;
      const list = candidates.get(key) as number[];
      // Une cache proche vaut presque sa valeur faciale : on vise la moitié du
      // manque à chaque passe, ce qui converge sans jamais dépasser.
      const wanted = Math.max(120, Math.trunc(gap / 2));
      reste[key] -= addCompensation(
        b,
        rng,
        list,
        wanted,
        fields.get(key) as Int32Array,
        reste[key],
      );
    }
  }

  for (const key of START_KEYS) {
    values[key] = accessibleValue(b.objects, fields.get(key) as Int32Array, BALANCE_BUDGET);
  }
  return values;
}

/** Valeur faciale maximale d'une cache de compensation, en écus. */
const COMPENSATION_CAP = 2500;
/** Nombre maximal de caches posées pour un même départ, TOUTES PASSES CONFONDUES. */
const COMPENSATION_PILES = 15;

/**
 * Pose des caches de compensation jusqu'à apporter `wantedValue` à la position concernée. Chaque cache reste d'une
 * taille crédible : on en sème plusieurs plutôt qu'un magot unique.
 */
function addCompensation(
  b: Builder,
  rng: RngState,
  list: number[],
  wantedValue: number,
  field: Int32Array,
  budget: number,
): number {
  let delivered = 0;
  let piles = 0;
  /* Pas de grappe sur le pas de porte. La liste est triée par coût de marche : sans écart, les cases les moins
     chères étant voisines, une passe de rééquilibrage posait huit tas côte à côte. */
  const recales: number[] = [];
  while (delivered < wantedValue && piles < budget && list.length > 0) {
    const i = list.shift() as number;
    if (b.occupied[i] === 1) continue;
    const col = i % COLS;
    const row = (i / COLS) | 0;
    const cost = field[i];
    if (cost >= BALANCE_BUDGET) continue;
    if (b.aere && !respire(b.objects, 'ressource', { col, row })) continue;
    const reach = Math.trunc(((BALANCE_BUDGET - cost) * 10000) / BALANCE_BUDGET);
    if (reach <= 0) continue;

    // Valeur faciale nécessaire pour apporter le reste après escompte.
    const remaining = wantedValue - delivered;
    const raw = Math.min(COMPENSATION_CAP, Math.trunc((remaining * 10000) / reach));
    if (raw < 40) break;

    /* Une bourse d'écus ferme un gros écart mieux qu'un tas de bois ; elle passe donc d'abord. */
    const premier: ResourceKey = remaining > 600 ? 'ecus' : pickWeighted(rng, PILE_TABLE);
    const essais: ResourceKey[] = [premier, pickWeighted(rng, PILE_TABLE), pickWeighted(rng, PILE_TABLE)];
    const resource = essais.find((r) => assezLoin(b, 'ressource', { resource: r }, col, row));
    if (!resource) {
      recales.push(i);
      continue;
    }
    const unit = RESOURCE_VALUE[resource] ?? 1;
    const amount = resource === 'ecus' ? Math.max(100, Math.trunc(raw / 50) * 50) : Math.max(2, Math.min(12, Math.trunc(raw / unit)));
    const placed = place(b, 'ressource', { col, row }, { resource, amount, compensation: true });
    if (!placed) continue;
    delivered += Math.trunc((amount * unit * reach) / 10000);
    piles++;
  }
  /* Ce qui n'a pas servi retourne dans la file : la passe suivante y revient. */
  for (const r of recales) list.push(r);
  /* Plus de place ou plus de budget : on garnit les coffres et les bourses déjà posés chez lui, compensation ou non. */
  if (delivered < wantedValue) {
    const garnis = b.objects
      .filter((o) => !o.guard && (o.kind === 'coffre' || (o.kind === 'ressource' && o.data.resource === 'ecus')))
      .map((o) => ({ o, cout: field[idx(o.at.col, o.at.row)] }))
      .filter((x) => x.cout < Math.trunc((BALANCE_BUDGET * 3) / 5))
      .sort((x, y) => x.cout - y.cout || (x.o.uid < y.o.uid ? -1 : 1));
    for (const { o, cout } of garnis) {
      if (delivered >= wantedValue) break;
      const cle = o.kind === 'coffre' ? 'ecus' : 'amount';
      const avant = o.data[cle] as number;
      const reach = Math.trunc(((BALANCE_BUDGET - cout) * 10000) / BALANCE_BUDGET);
      const ajout = Math.min(3000 - avant, 750, Math.ceil(((wantedValue - delivered) * 10000) / reach / 50) * 50);
      if (ajout < 50) continue;
      o.data[cle] = avant + ajout;
      delivered += Math.trunc((ajout * reach) / 10000);
    }
  }
  return piles;
}
