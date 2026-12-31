/**
 * Les cartes que le jeu sait encore bâtir.
 *
 * Une partie garde toute sa vie la carte sur laquelle elle a commencé : son `mapVersion` dit laquelle.
 * Une partie neuve prend `CARTE_DU_JOUR`. Changer de carte, c'est changer cette ligne, et rien d'autre ;
 * ne jamais retirer une version d'ici tant que des parties peuvent encore s'y jouer.
 *
 * Ce module n'est pas exporté par `index.ts` : le worker de l'ordinateur importe ce paquet-là et ne
 * supporte pas l'import dynamique.
 */
import type { WorldMap } from '@auvergne/engine';

interface Carte {
  readonly version: string;
  bati(): Promise<{ buildWorld(graine: number): WorldMap }>;
}

export const CARTES: readonly Carte[] = [
  { version: '4.0.0-forez', bati: () => import('./index.js') },
  { version: '5.0.0-forez', bati: () => import('./grande/index.js') },
  { version: '6.0.0-soiree', bati: () => import('./soiree/index.js') },
  { version: '7.0.0-dessous', bati: () => import('./dessous/index.js') },
  { version: '8.0.0-dessous', bati: () => import('./dessous/aeree.js') },
  { version: '9.0.0-soiree', bati: () => import('./soiree/aeree.js') },
];

/** La carte des parties neuves. */
export const CARTE_DU_JOUR = '8.0.0-dessous';

/** Le petit pays des parties d'une soirée : deux ou trois maisons, cinq semaines. */
export const CARTE_DE_SOIREE = '9.0.0-soiree';

const majeur = (version: string): string => version.split('.')[0] ?? '';
const carte = (version: string): Carte | undefined => CARTES.find((c) => majeur(c.version) === majeur(version));

/** Vrai si le monde de cette version peut encore être rebâti depuis sa graine. */
export const carteConnue = (version: string): boolean => carte(version) !== undefined;

/** Le monde d'une partie : celui de SA version, jamais celui du jour. */
export async function construireMonde(version: string, graine: number): Promise<WorldMap> {
  const c = carte(version);
  if (!c) throw new Error(`Carte inconnue : ${version}`);
  return { ...(await c.bati()).buildWorld(graine), version: c.version };
}
