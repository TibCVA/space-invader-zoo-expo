/**
 * Le blason de chaque maison : une couleur et un meuble, tracés dans un carré de 24.
 * Les mêmes traits servent aux listes, aux drapeaux de la carte et aux étendards de bataille.
 */
import { banners } from '@auvergne/ui';

export interface Blason {
  readonly champ: string;
  readonly fil: string;
  readonly meuble: string;
}

export const ECU = 'M3 1.8h18v10.6c0 5.2-3.9 8.5-9 10.2-5.1-1.7-9-5-9-10.2z';

const CREME = '#f7e6b8';
const TOUR = 'M7.3 18.6v-9H6V4.8h2.6v1.8h2V4.8h2.8v1.8h2V4.8H18v4.8h-1.3v9h-2.8v-3.2a1.9 1.9 0 0 0-3.8 0v3.2z';
const CHEVRONS = 'M12 4.4l6.3 5.4v3.4L12 7.9l-6.3 5.3V9.8zM12 11.2l5.6 4.8-1.9 2.2-3.7-3.2-3.7 3.2L6.4 16z';
const GONFANON = 'M5.6 4.4h12.8v11.4l-1.5 1.5-1.5-1.5v-3.3h-1.7v5.3L12 19.6l-1.7-1.8v-5.3H8.6v3.3l-1.5 1.5-1.5-1.5z';
const SAPIN = 'M12 3l4 4.9h-2l3.5 4.4h-2.2l3.4 4.6h-5.3v3h-2.8v-3H5.3l3.4-4.6H6.5L10 7.9H8z';
const ETOILE = 'M12 3.6l2.2 5.1 5.5.5-4.2 3.6 1.3 5.4-4.8-2.9-4.8 2.9 1.3-5.4-4.2-3.6 5.5-.5z';

/** dans l'ordre des bannières : tour de grenat, chevrons d'azur, gonfanon d'Auvergne, sapin de sinople, étoile de pourpre */
const MEUBLES: readonly (readonly [string, string])[] = [[TOUR, CREME], [CHEVRONS, CREME], [GONFANON, '#7a1a20'], [SAPIN, CREME], [ETOILE, CREME]];

/** Sur la carte, un drap de lin flotte sur ce qui n'est encore à personne : il se voit de loin, et n'est la couleur d'aucune maison. */
export const LIN = '#e6dcc2';
const SANS_MAITRE: Blason = { champ: '#77736a', fil: CREME, meuble: '' };
export const BLASONS: readonly Blason[] = [...MEUBLES.map(([meuble, fil], i) => ({ champ: banners[i]!.color, fil, meuble })), SANS_MAITRE];

/** Rang de l'étoffe d'un joueur (« P1 » est la première) ; la dernière, grise, est à ceux qui n'ont pas de maître. */
export function rangDuBlason(joueur: string | null | undefined): number {
  const n = Number(String(joueur ?? '').replace(/\D/g, ''));
  return n >= 1 && n <= MEUBLES.length ? n - 1 : MEUBLES.length;
}

export const blasonDe = (joueur: string | null | undefined): Blason => BLASONS[rangDuBlason(joueur)]!;

/* l'écu, prêt à servir d'image de fond */
const ecus = BLASONS.map(({ champ, fil, meuble }) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 1 20 22.6"><path d="${ECU}" fill="${champ}"/><path d="${meuble}" fill="${fil}"/><path d="${ECU}" fill="none" stroke="#e9cb80" stroke-width="1.4"/></svg>`)}")`);
/** Les deux variables CSS d'une maison : sa couleur et son écu. */
export const livreeDe = (joueur: string | null | undefined): Record<'--c' | '--ecu', string> => ({ '--c': blasonDe(joueur).champ, '--ecu': ecus[rangDuBlason(joueur)]! });
