/**
 * La grille de la carte à deux étages : le pays, un vide, puis le Pays d'En-Bas.
 *
 * Le dessous est posé dans des lignes ajoutées sous la grande carte : les cases du pays gardent leur place et leur
 * numéro. Le vide ne se marche pas et arrête le regard ; il est assez large pour que rien ne passe d'un étage à l'autre,
 * ni un sort, ni l'adoucissement du relief.
 *
 * On creuse sur une grille de la taille du pays, dont on ne garde que les premières lignes : tous les outils de la
 * grande carte (coût de marche, embranchements, lisières) servent alors tels quels.
 */
import { COLS, ROWS as SURFACE } from '../grande/grid.js';

export { COLS, SURFACE };
/** Lignes du Pays d'En-Bas : avec 160 colonnes, la moitié de la grande carte. */
export const FOND = 131;
const VIDE = 24;
/** Première ligne du dessous dans la carte finie. */
export const DESSOUS = SURFACE + VIDE;
export const ROWS = DESSOUS + FOND;
