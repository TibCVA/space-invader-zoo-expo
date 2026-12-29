/**
 * Qui garde quoi, En-Bas. Quatre bêtes vont en bande, chacune chez elle ; cinq monstres n'existent qu'à un exemplaire,
 * et dorment sur le plus beau trésor de leur contrée. Leurs chiffres de combat sont dans `content/creatures.ts`.
 */
import { nextInt, type ArmyStack, type RngState } from '@auvergne/engine';
import type { Contree } from './contrees.js';

/** Ce que vaut chacune, au barème des gardes de la carte. */
export const FORCE_DES_BETES: Readonly<Record<string, number>> = {
  bete_souffle: 373,
  bete_chien: 679,
  bete_mouton: 1387,
  bete_serpent: 2856,
  bete_ecrevisse: 40188,
  bete_cepe: 44778,
  bete_contremaitre: 41806,
  bete_silure: 53690,
  bete_belier: 46437,
};

/** Le monstre de chaque contrée, et les bêtes qu'on y croise, la plus fréquente d'abord. */
export const FAUNE: Readonly<Record<Contree, { readonly monstre: string; readonly bandes: readonly string[] }>> = {
  gour_des_fades: { monstre: 'bete_ecrevisse', bandes: ['bete_souffle', 'bete_mouton', 'bete_serpent'] },
  cavernes_vaure: { monstre: 'bete_cepe', bandes: ['bete_chien', 'bete_souffle', 'bete_mouton'] },
  filon_luisant: { monstre: 'bete_contremaitre', bandes: ['bete_serpent', 'bete_souffle', 'bete_chien'] },
  mer_sans_soleil: { monstre: 'bete_silure', bandes: ['bete_serpent', 'bete_chien', 'bete_souffle'] },
  cheminees: { monstre: 'bete_belier', bandes: ['bete_chien', 'bete_serpent', 'bete_mouton'] },
};

const tas = (creature: string, force: number): ArmyStack => ({ creature, count: Math.max(1, Math.round(force / FORCE_DES_BETES[creature]!)) });

/** Une bande : un chef de file, deux ou trois compagnies derrière, pour une force donnée. */
export function bande(rng: RngState, vise: number, chez: Contree): ArmyStack[] {
  const { bandes } = FAUNE[chez];
  const chef = nextInt(rng, 0, bandes.length - 1);
  const parts = nextInt(rng, 0, 1) ? [46, 32, 22] : [38, 24, 20, 18];
  return parts.map((p, k) => tas(bandes[(chef + k) % bandes.length]!, (vise * p) / 100));
}

/** La garde d'un grand trésor : le monstre du lieu devant, et sa cour, qui grossit avec ce que vaut l'endroit. */
export function cour(rng: RngState, force: readonly [number, number], chez: Contree): ArmyStack[] {
  const { monstre, bandes } = FAUNE[chez];
  const reste = Math.max(9000, nextInt(rng, force[0], force[1]) - FORCE_DES_BETES[monstre]!);
  return [{ creature: monstre, count: 1 }, tas(bandes[0]!, reste * 0.4), tas(bandes[1]!, reste * 0.26), tas(bandes[2]!, reste * 0.18), tas(bandes[0]!, reste * 0.16)];
}
