/**
 * Ancrages de la grande carte : ceux de la carte d'origine, reprojetés, et les bourgs que la finesse
 * de la grille laisse enfin poser. Les cases sont figées en entiers : la génération n'appelle jamais
 * la trigonométrie (`ancrages.test.ts` vérifie l'écart à la projection).
 */
import type { MapAnchor, MapCoord } from '@auvergne/engine';
import { FOREZ_ANCHORS as ORIGINE, type AnchorKey as AncreOrigine } from '../anchors.js';

export type AnchorKey = AncreOrigine | 'les_salles' | 'cornillon' | 'chatelard' | 'chambonie' | 'chausseterre' | 'la_chamba' | 'clavelieres';

/** Ancrage et son altitude dans le modèle, en mètres : le relief du jeu est plus tassé que le vrai. */
export interface ForezAnchor extends MapAnchor {
  key: AnchorKey;
  alt: number;
}

const CASES: Readonly<Record<AncreOrigine, readonly [number, number]>> = {
  arconsat: [73, 16],
  chabreloche: [56, 30],
  bois_noirs_est: [105, 83],
  le_lac: [69, 60],
  col_sagnes: [63, 71],
  col_st_thomas: [114, 21],
  maison_tresor: [91, 71],
  chemin_tresor: [92, 71],
  porte_bise: [134, 74],
  cervieres: [133, 75],
  porte_farges: [133, 76],
  bois_noirs: [97, 95],
  viscomtat: [36, 104],
  noiretable: [126, 119],
  peyrotine: [89, 149],
  hermitage: [78, 158],
  vollore: [34, 166],
  pamole: [50, 174],
  renaudie: [82, 238],
};

const b = (key: AnchorKey, label: string, lat: number, lon: number, col: number, row: number, alt: number): ForezAnchor => ({ key, label, lat, lon, col, row, kind: 'hameau', alt });

export const FOREZ_ANCHORS: readonly ForezAnchor[] = [
  ...ORIGINE.map((a) => ({ key: a.key, label: a.label, lat: a.lat, lon: a.lon, col: CASES[a.key][0], row: CASES[a.key][1], kind: a.kind, alt: a.alt })),
  b('chausseterre', 'Chausseterre', 45.8966, 3.7852, 145, 5, 850),
  b('les_salles', 'Les Salles', 45.8481, 3.7935, 154, 75, 800),
  b('cornillon', 'Cornillon', 45.84478, 3.67585, 35, 81, 750),
  b('chatelard', 'Le Châtelard', 45.79762, 3.7493, 110, 149, 895),
  b('la_chamba', 'La Chamba', 45.7556, 3.7572, 119, 209, 940),
  b('chambonie', 'La Chambonie', 45.7483, 3.7471, 108, 220, 890),
  b('clavelieres', 'Les Clavelières', 45.7618, 3.66205, 22, 201, 770),
];

const INDEX = new Map(FOREZ_ANCHORS.map((a) => [a.key, a]));

export function anchorCell(key: AnchorKey): MapCoord {
  const a = INDEX.get(key);
  if (!a) throw new Error(`Ancrage inconnu : ${key}`);
  return { col: a.col, row: a.row };
}

/** Copie fraîche, sans l'altitude, prête à être posée dans un `WorldMap`. */
export const anchorList = (): MapAnchor[] => FOREZ_ANCHORS.map(({ key, label, lat, lon, col, row, kind }) => ({ key, label, lat, lon, col, row, kind }));
