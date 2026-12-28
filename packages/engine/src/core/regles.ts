/**
 * Les règles d'une partie.
 *
 * Une partie garde toute sa vie les règles avec lesquelles elle a commencé : son champ `regles` dit lesquelles.
 * Les parties d'avant la V3 n'ont pas ce champ et suivent les règles 1. Changer une règle, c'est ajouter une ligne
 * à `Regles`, lui donner sa valeur d'avant dans `REGLES[1]` et la nouvelle dans la dernière ; ne jamais modifier une
 * colonne déjà jouée en ligne, ne jamais comparer un numéro ailleurs qu'ici.
 */
import type { CombatState, GameState } from '../types.js';

export interface Regles {
  readonly numero: number;
}

const REGLES: Readonly<Record<number, Regles>> = {
  1: { numero: 1 },
  2: { numero: 2 },
};

/** Les règles des parties neuves. */
export const REGLES_DU_JOUR = 2;

/** Vrai si ce jeu sait encore jouer ces règles-là. */
export const reglesConnues = (numero: number): boolean => REGLES[numero] !== undefined;

/** Les règles d'une partie ou d'une bataille en cours. */
export function regles(de: Pick<GameState | CombatState, 'regles'>): Regles {
  const n = de.regles ?? 1;
  const r = REGLES[n];
  if (!r) throw new Error(`Règles inconnues : ${n}. Cette partie demande une version plus récente du jeu.`);
  return r;
}
