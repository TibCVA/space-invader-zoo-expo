/**
 * Les règles d'une partie.
 *
 * Une partie garde toute sa vie les règles avec lesquelles elle a commencé : son champ `regles` dit lesquelles.
 * Les parties d'avant la V3 n'ont pas ce champ et suivent les règles 1. Changer une règle, c'est ajouter une ligne
 * à `Regles`, lui donner sa valeur d'avant dans `REGLES[1]` et la nouvelle dans la dernière ; ne jamais modifier une
 * colonne déjà jouée en ligne, ne jamais comparer un numéro ailleurs qu'ici.
 */
import type { CombatState, GameState } from '../types.js';

/** La partie d'une soirée : quand elle s'arrête, comment on compte, et ce que chacun trouve en arrivant. */
export interface Soiree {
  /** au soir de ce jour, le meilleur conquérant l'emporte */
  readonly jours: number;
  /** dernier jour où les capitales des joueurs sont intouchables */
  readonly treve: number;
  /** jours laissés à un clan sans cité pour en reprendre une */
  readonly sursis: number;
  readonly points: { readonly capitale: number; readonly bourg: number; readonly tresor: number; readonly lieu: number; readonly bataille: number };
  /** la capitale est déjà en partie bâtie : demeures jusqu'à ce rang, et ces ouvrages-là */
  readonly demeures: number;
  readonly ouvrages: readonly string[];
  /** troupes de la maison, par rang : ce qui suit le premier héros en plus de son escorte, et ce qui garde les murs */
  readonly armee: readonly (readonly [rang: number, nombre: number])[];
  readonly garnison: readonly (readonly [rang: number, nombre: number])[];
}

export interface Regles {
  readonly numero: number;
  readonly soiree: Soiree | null;
  /** Un héros qui en rejoint un autre de sa maison lui passe troupes et trésors, d'une case à l'autre. */
  readonly echange: boolean;
  /** Les grandes scènes, l’affiche et les hauts faits qu’elle raconte ; une partie d’avant finit comme elle a commencé. */
  readonly grandeFin: boolean;
}

const SOIREE: Soiree = {
  jours: 35,
  treve: 4,
  sursis: 3,
  points: { capitale: 10, bourg: 5, tresor: 5, lieu: 1, bataille: 3 },
  demeures: 3,
  ouvrages: ['taverne', 'hotel_ville_1', 'marche', 'palissade'],
  armee: [[1, 10], [2, 8], [3, 6]],
  garnison: [[1, 14], [2, 6]],
};

const REGLES: Readonly<Record<number, Regles>> = {
  1: { numero: 1, soiree: null, echange: false, grandeFin: false },
  2: { numero: 2, soiree: SOIREE, echange: true, grandeFin: true },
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
