/**
 * Les laissez-passer, comme les tentes à clef de HMM3 : trois bureaux des passes, trois dépôts des saisies. On
 * voit le dépôt près de chez soi dès les premiers jours ; le bureau qui l'ouvre est à trois ou quatre jours de là,
 * dans un autre pays. Les lieux-dits sont vrais, l'administration est pour rire.
 */
import type { MapCoord } from '@auvergne/engine';

const c = (col: number, row: number): MapCoord => ({ col, row });

interface LaissezPasser {
  couleur: 'grenat' | 'azur' | 'sinople';
  bureau: { at: MapCoord; name: string };
  depot: { at: MapCoord; name: string };
}

export const LAISSEZ_PASSER: readonly LaissezPasser[] = [
  {
    couleur: 'grenat',
    bureau: { at: c(115, 35), name: 'Bureau des passes des Roussis' },
    depot: { at: c(63, 84), name: 'Dépôt des saisies de Bourdier' },
  },
  {
    couleur: 'azur',
    bureau: { at: c(92, 84), name: 'Bureau des passes du Bois de la Faye' },
    depot: { at: c(62, 19), name: 'Dépôt des saisies de Rossignol' },
  },
  {
    couleur: 'sinople',
    bureau: { at: c(79, 175), name: 'Bureau des passes du Lit de la Vierge' },
    depot: { at: c(105, 230), name: 'Dépôt des saisies de la Roche' },
  },
];

/** La garde d'un bureau, de tant à tant ; et ce que l'octroi a mis de côté dans chaque dépôt, avec un artefact majeur. */
export const FORCE_BUREAU = [5000, 10000] as const;
export const ECUS_SAISIS = 5000;
