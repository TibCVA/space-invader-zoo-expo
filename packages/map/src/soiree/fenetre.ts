/**
 * Le morceau de pays d'une soirée : une fenêtre de la première carte, refermée comme un vrai pays.
 *
 * Tout se calcule dans la grille de la première carte (`../grid.js`) ; la découpe ne vient qu'à la fin, quand les
 * lieux et leurs chemins sont posés. Le bord n'est pas un trait : une lisière de bois monte vers une barre de
 * rochers d'épaisseur irrégulière, que seules les rivières traversent.
 */
import { CELL_BRIDGE, CELL_BUILDABLE, CELL_CACHE, CELL_PASSABLE, CELL_ROAD, type MapCoord } from '@auvergne/engine';
import { distanceToWater, franchissable } from '../terrain.js';
import { CELLS, COLS, T, idx } from '../grid.js';
import { valueNoise } from '../noise.js';
import type { ObjectContext } from '../objects.js';

/** Colonnes et lignes gardées, bornes comprises : Arconsat, Viscomtat et Cervières, avec de la marge derrière chacune. */
export const FENETRE = { col: 16, row: 0, cols: 97, rows: 83 } as const;

export const dansLaFenetre = (col: number, row: number): boolean =>
  col >= FENETRE.col && row >= FENETRE.row && col < FENETRE.col + FENETRE.cols && row < FENETRE.row + FENETRE.rows;

/** Cases qui séparent un point du bord ; les coins sont arrondis. */
function recul(col: number, row: number): number {
  const x = Math.min(col - FENETRE.col, FENETRE.col + FENETRE.cols - 1 - col);
  const y = Math.min(row - FENETRE.row, FENETRE.row + FENETRE.rows - 1 - row);
  return Math.min(x, y, Math.trunc(((x + y - 9) * 7) / 10));
}

/** Épaisseur de la barre et de sa lisière, en cases ; hauteur gagnée par case en allant vers le bord, en mètres. */
const BARRE = { mini: 1, maxi: 4, lisiere: 3, montee: 16 } as const;

const epaisseur = (col: number, row: number): number => {
  const milieu = (BARRE.mini + BARRE.maxi) / 2;
  return milieu + valueNoise(col, row, 6, 0x50132, 100) / 100 * (BARRE.maxi - milieu);
};

/** Ferme le bord de la fenêtre, en place, et rend la liste des cases fermées. */
export function fermerLeBord(ctx: ObjectContext): Uint8Array {
  const { terrain, flags, elevation, slope } = ctx;
  const eau = distanceToWater();
  const ferme = new Uint8Array(CELLS);
  for (let row = FENETRE.row; row < FENETRE.row + FENETRE.rows; row++) {
    for (let col = FENETRE.col; col < FENETRE.col + FENETRE.cols; col++) {
      const i = idx(col, row);
      const r = recul(col, row);
      const e = epaisseur(col, row);
      if (r > e + BARRE.lisiere) continue;
      /* La rivière garde sa vallée : le relief ne monte qu'en s'écartant d'elle. */
      const monte = Math.min(BARRE.montee * (e + BARRE.lisiere - r), 12 * eau[i]);
      elevation[i] += Math.trunc(monte);
      if (r > e) {
        if (terrain[i] === T.prairie || terrain[i] === T.lande || terrain[i] === T.pente) {
          terrain[i] = T.foret;
          flags[i] = (flags[i] | CELL_CACHE) & ~CELL_BUILDABLE;
        }
        continue;
      }
      ferme[i] = 1;
      flags[i] &= ~(CELL_PASSABLE | CELL_ROAD | CELL_BRIDGE | CELL_BUILDABLE | CELL_CACHE);
      if (terrain[i] === T.eau) continue;
      terrain[i] = r <= e - 2 ? T.falaise : T.rocher;
      slope[i] = Math.max(slope[i], 38);
    }
  }
  return ferme;
}

/** Les cases qu'un héros parti de `depart` peut atteindre sans sortir de la fenêtre. */
export function atteintes(ctx: ObjectContext, depart: MapCoord): Uint8Array {
  const vu = new Uint8Array(CELLS);
  const file = [idx(depart.col, depart.row)];
  vu[file[0]!] = 1;
  for (const i of file) {
    const col = i % COLS;
    const row = (i / COLS) | 0;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (!dansLaFenetre(col + dc, row + dr)) continue;
        const j = idx(col + dc, row + dr);
        if (vu[j] === 1 || (ctx.flags[j]! & CELL_PASSABLE) === 0) continue;
        vu[j] = 1;
        file.push(j);
      }
  }
  return vu;
}

/** Ce qu'on ne peut pas atteindre devient de la roche : ni trésor promis, ni pré où personne n'ira. */
export function scellerLesPoches(ctx: ObjectContext, vu: Uint8Array): void {
  for (let row = FENETRE.row; row < FENETRE.row + FENETRE.rows; row++)
    for (let col = FENETRE.col; col < FENETRE.col + FENETRE.cols; col++) {
      const i = idx(col, row);
      if (vu[i] === 1 || (ctx.flags[i]! & CELL_PASSABLE) === 0) continue;
      ctx.flags[i] &= ~(CELL_PASSABLE | CELL_ROAD | CELL_BRIDGE | CELL_BUILDABLE | CELL_CACHE);
      if (franchissable(ctx.terrain[i]!)) ctx.terrain[i] = T.rocher;
    }
}
