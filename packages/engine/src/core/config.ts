/**
 * Configuration de partie.
 *
 * `packages/engine/src/types.ts` (verrouillé) définit `GameConfig` mais
 * `GameState` ne comporte aucun champ pour la stocker. Pour que la durée et le
 * mode de victoire survivent à une sauvegarde, à un rechargement et au hash,
 * ils sont encodés dans l'identifiant de partie, qui est sérialisé et haché
 * comme le reste de l'état :
 *
 *     G-<graine>-<durée>-<victoire>
 *
 * C'est un contournement volontaire et documenté ; il disparaîtra le jour où
 * `GameState` gagnera un champ `config`.
 */
import type { GameConfig, GameSetup, GameState } from '../types.js';
import { DAYS_PER_WEEK, DURATION_WEEKS, HERO_LIMIT, TREVE_JOURS, TREVE_JOURS_GRANDE } from './constants.js';
import { regles, type Soiree } from './regles.js';

const DURATIONS: GameConfig['duration'][] = ['eclair', 'standard', 'saga'];

const TIMERS: Record<GameConfig['duration'], number | null> = {
  eclair: 90,
  standard: 180,
  saga: null,
};

export function encodeGameId(setup: GameSetup): string {
  return `G-${setup.seed >>> 0}-${setup.duration}-${setup.victory}`;
}

export function gameConfig(state: GameState): GameConfig {
  const parts = state.id.split('-');
  const duration = DURATIONS.includes(parts[2] as GameConfig['duration'])
    ? (parts[2] as GameConfig['duration'])
    : 'standard';
  /*
   * Hors de la partie d'une soirée, un seul mode de victoire : prendre tous
   * les châteaux adverses — la dernière bannière debout. La demande est explicite (« pas besoin d'autre
   * mode »), et la mesure lui donnait raison : sur vingt parties, toutes se
   * réglaient au score de fin de chronique et le profil d'IA le plus immobile
   * l'emportait quinze fois — la lecture correcte d'un monde où gagner ne
   * demandait pas de conquérir.
   *
   * Le jeton de mode reste dans l'identifiant de partie pour que les
   * sauvegardes anciennes se chargent telles quelles ; seul `conquerant` est
   * encore lu, par `soireeDe`.
   */
  const soiree = soireeDe(state);
  return {
    duration,
    victory: soiree ? 'conquerant' : 'derniere_banniere',
    maxWeeks: soiree ? Math.ceil(soiree.jours / DAYS_PER_WEEK) : DURATION_WEEKS[duration],
    heroLimit: HERO_LIMIT,
    turnTimerSeconds: TIMERS[duration],
  };
}

/** Les règles de la partie d'une soirée, ou `null` si celle-ci en est une grande. */
export function soireeDe(state: Pick<GameState, 'id' | 'regles'>): Soiree | null {
  return state.id.endsWith('-conquerant') ? regles(state).soiree : null;
}

/**
 * La partie se joue-t-elle sur la grande carte ? Le numéro du monde est écrit dans l'état : tout ce
 * qui n'existe que là-bas passe par cette question, et les parties plus anciennes ne changent en rien.
 * Les cartes 6 et 9 sont plus récentes, mais c'est le petit pays d'une soirée.
 */
export function estGrandeCarte(state: Pick<GameState, 'mapVersion'>): boolean {
  const carte = Number.parseInt(state.mapVersion, 10);
  return carte >= 5 && carte !== 6 && carte !== 9;
}

/** Dernier jour de la Trêve de Dieu, pendant laquelle les capitales sont intouchables. */
export function treveJusquau(state: GameState): number {
  const soiree = soireeDe(state);
  if (soiree) return soiree.treve;
  return (estGrandeCarte(state) ? TREVE_JOURS_GRANDE : TREVE_JOURS)[gameConfig(state).duration];
}
