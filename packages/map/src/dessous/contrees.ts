/**
 * Les cinq contrées d'En-Bas, en cases du dessous (la ligne 0 est la première sous le vide).
 *
 * Chacune a sa roche, son eau et ses bêtes. On y entre par une salle, on s'y enfonce de salle en salle, et tout au
 * fond dort ce qu'elle a de plus précieux. Les noms viennent du pays : le Gour des Fades est l'ancien nom du Creux de
 * l'Enfer à Thiers, la Vaure est la gorge où les Fades se cachaient, le Filon est la mine d'uranium de
 * Saint-Priest-la-Prugne, la Mer a son geyser à Montrond, les Cheminées leurs pitons dans la plaine.
 */
import type { RegionId, StartKey } from '@auvergne/engine';

export type Contree = Extract<RegionId, 'gour_des_fades' | 'cavernes_vaure' | 'filon_luisant' | 'mer_sans_soleil' | 'cheminees'>;

export interface Pays {
  readonly id: Contree;
  /** son cœur, et combien il pousse ses voisins */
  readonly coeur: readonly [number, number];
  readonly poids: number;
  /** la salle où l'on arrive, et celle où dort le grand gardien */
  readonly entree: readonly [number, number];
  readonly fond: readonly [number, number];
  /** altitude du sol, en mètres */
  readonly sol: number;
  /** pour cent de bois (les champignons géants), d'eau (ou de lave), d'éboulis, de sol nu, de sol mouillé */
  readonly bois: number;
  readonly eau: number;
  readonly rocher: number;
  readonly lande: number;
  readonly humide: number;
}

export const CONTREES: readonly Pays[] = [
  { id: 'gour_des_fades', coeur: [27, 28], poids: 100, entree: [40, 14], fond: [12, 46], sol: 560, bois: 14, eau: 13, rocher: 4, lande: 6, humide: 22 },
  { id: 'cavernes_vaure', coeur: [131, 28], poids: 100, entree: [116, 12], fond: [148, 47], sol: 600, bois: 40, eau: 4, rocher: 4, lande: 8, humide: 10 },
  { id: 'filon_luisant', coeur: [28, 102], poids: 100, entree: [42, 118], fond: [11, 84], sol: 540, bois: 8, eau: 3, rocher: 12, lande: 34, humide: 4 },
  { id: 'mer_sans_soleil', coeur: [79, 64], poids: 122, entree: [54, 62], fond: [79, 65], sol: 500, bois: 10, eau: 6, rocher: 5, lande: 12, humide: 20 },
  { id: 'cheminees', coeur: [131, 102], poids: 100, entree: [117, 118], fond: [149, 84], sol: 580, bois: 4, eau: 10, rocher: 11, lande: 44, humide: 0 },
];

/** Les passages gardés d'une contrée à l'autre : on se bat, ou l'on remonte faire le tour par le pays. */
export const PASSAGES: readonly (readonly [Contree, Contree, string])[] = [
  ['gour_des_fades', 'cavernes_vaure', 'La Galerie des Lavandières'],
  ['gour_des_fades', 'filon_luisant', 'Le Boyau des Mineurs'],
  ['cavernes_vaure', 'cheminees', 'Le Conduit qui souffle'],
  ['filon_luisant', 'cheminees', 'Le Tunnel inachevé'],
  ['gour_des_fades', 'mer_sans_soleil', 'La Bonde du Gour'],
  ['cavernes_vaure', 'mer_sans_soleil', 'La Descente aux Cèpes'],
  ['filon_luisant', 'mer_sans_soleil', 'La Rampe aux Wagonnets'],
  ['cheminees', 'mer_sans_soleil', 'La Marche brûlante'],
];

/** Les six descentes : près de quelle capitale on les trouve, et dans quelle salle elles débouchent. */
export interface Descente {
  readonly de: StartKey | 'centre';
  readonly vers: Contree;
  /** où s'ouvre le trou dans le pays : au pied d'un rocher, à deux jours de marche de sa capitale */
  readonly la: readonly [number, number];
  /** la case d'arrivée, dans le dessous */
  readonly bas: readonly [number, number];
  readonly haut: string;
  readonly dessous: string;
}

export const DESCENTES: readonly Descente[] = [
  { de: 'arconsat', vers: 'gour_des_fades', la: [85, 43], bas: [40, 14], haut: 'Le Trou de la Fadette', dessous: 'La Remontée du Gour' },
  { de: 'cervieres', vers: 'cavernes_vaure', la: [86, 76], bas: [116, 12], haut: 'Le Puits aux Rubans', dessous: 'L’Échelle de la Vaure' },
  { de: 'viscomtat', vers: 'mer_sans_soleil', la: [37, 128], bas: [54, 62], haut: 'La Cave sans fond', dessous: 'L’Escalier de la Cave' },
  { de: 'noiretable', vers: 'cheminees', la: [100, 113], bas: [117, 118], haut: 'La Bouche qui fume', dessous: 'La Cheminée du jour' },
  { de: 'renaudie', vers: 'filon_luisant', la: [76, 210], bas: [42, 118], haut: 'La Mine qu’on a rouverte', dessous: 'L’Ascenseur des Mineurs' },
  { de: 'centre', vers: 'mer_sans_soleil', la: [85, 133], bas: [105, 68], haut: 'Le Gouffre des Bois Noirs', dessous: 'La Corde du Gouffre' },
];
