/**
 * Les règles d'une partie.
 *
 * Une partie garde toute sa vie les règles avec lesquelles elle a commencé : son champ `regles` dit lesquelles.
 * Les parties d'avant la V3 n'ont pas ce champ et suivent les règles 1. Changer une règle, c'est ajouter une ligne
 * à `Regles`, lui donner sa valeur d'avant dans `REGLES[1]` et la nouvelle dans la dernière ; ne jamais modifier une
 * colonne déjà jouée en ligne, ne jamais comparer un numéro ailleurs qu'ici.
 */
import type { CombatState, CreatureAbility, CreatureDef, CreatureId, GameState, SpellEffect, SpellId } from '../types.js';

/** Ce qu'une créature a de changé ; une capacité citée remplace celle du même genre, les autres restent. */
export type RetoucheDeCreature = Partial<Pick<CreatureDef, 'hp' | 'attack' | 'defense' | 'dmgMin' | 'dmgMax' | 'speed' | 'initiative' | 'shots' | 'abilities'>>;

export interface Regles {
  readonly numero: number;
  /** Un sort laisse la troupe active jouer son tour. */
  readonly sortGratuit: boolean;
  /** Colonnes où ranger ses troupes avant la bataille, selon le rang en Tactique (aucun, 1, 2, 3). */
  readonly colonnesDeDepart: readonly [number, number, number, number] | null;
  /** L'assaillant d'un siège reçoit une catapulte : chance de toucher, et dégâts à l'ouvrage. */
  readonly catapulte: { readonly precisionBp: number; readonly degats: number } | null;
  /** Solidité des murs, des portes et des tours, 10000 = celle d'avant. */
  readonly ouvragesBp: number;
  /** Ce que chaque tour inflige à chaque round. */
  readonly degatsDesTours: number;
  /** Un capitaine peut fuir : il perd son armée, pas ses trésors. */
  readonly fuite: boolean;
  /** L'ordinateur pèse le danger, attend son heure et compte son mana. */
  readonly ordinateurAvise: boolean;
  /** Chance d'élan ou de flottement par point de moral. */
  readonly moralBp: number;
  /** « Chez soi » protège aussi, au lieu de n'aider qu'à frapper. */
  readonly chezSoiProtege: boolean;
  /** Lus par `creatureDef` et `spellDef` : moteur, ordinateur et fiches de l'écran voient les mêmes chiffres. */
  readonly creatures: Readonly<Record<CreatureId, RetoucheDeCreature>>;
  readonly sorts: Readonly<Record<SpellId, readonly SpellEffect[]>>;
}

const chezSoi = (terrain: 'foret' | 'rocher', attackBp: number, defenseBp: number): CreatureAbility => ({ kind: 'terrain_bonus', terrain, attackBp, defenseBp });

const REGLES: Readonly<Record<number, Regles>> = {
  1: {
    numero: 1,
    sortGratuit: false,
    colonnesDeDepart: null,
    catapulte: null,
    ouvragesBp: 10000,
    degatsDesTours: 42,
    fuite: false,
    ordinateurAvise: false,
    moralBp: 1500,
    chezSoiProtege: false,
    creatures: {},
    sorts: {},
  },
  2: {
    numero: 2,
    sortGratuit: true,
    colonnesDeDepart: [2, 3, 5, 7],
    catapulte: { precisionBp: 8000, degats: 400 },
    ouvragesBp: 5000,
    degatsDesTours: 25,
    fuite: true,
    ordinateurAvise: true,
    moralBp: 600,
    chezSoiProtege: true,
    creatures: {
      ermitage_t3: { abilities: [chezSoi('foret', 1500, 500)] },
      ermitage_t3_up: { abilities: [chezSoi('foret', 2000, 1000)] },
      ermitage_t6: { abilities: [chezSoi('rocher', 500, 2000)] },
      ermitage_t6_up: { abilities: [chezSoi('rocher', 500, 2500), { kind: 'siege_bonus', bp: 2500 }] },
    },
    sorts: {},
  },
};

/** Les règles des parties neuves. */
export const REGLES_DU_JOUR = 2;

/** Vrai si ce jeu sait encore jouer ces règles-là. */
export const reglesConnues = (numero: number): boolean => REGLES[numero] !== undefined;

/** Les règles d'une partie, d'une bataille ou d'une troupe au combat. */
export function regles(de: Pick<GameState | CombatState, 'regles'>): Regles {
  const n = de.regles ?? 1;
  const r = REGLES[n];
  if (!r) throw new Error(`Règles inconnues : ${n}. Cette partie demande une version plus récente du jeu.`);
  return r;
}
