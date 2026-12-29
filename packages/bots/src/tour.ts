/** Un tour d'ordinateur, du début à la fin : le même au serveur, à côté de l'écran ou, faute de mieux, dedans. */
import { applyCommand } from '@auvergne/engine';
import type { GameEvent, GameState, PlayerId, WorldMap } from '@auvergne/engine';
import { runBotTurn, type OptionsDeTour } from './index.js';

export interface TourJoue {
  state: GameState;
  events: GameEvent[];
  /** l'ordinateur s'est emmêlé : on lui a fait passer la main pour que la partie continue */
  secours: boolean;
  /** ce joueur est appelé aux remparts : le tour reprendra, avec `reprise`, une fois sa bataille finie */
  attend: PlayerId | null;
}

/** Sans options, le tour va au bout quoi qu'il arrive : c'est ce qu'il faut au serveur, qui n'attend personne. */
export function jouerTour(game: GameState, world: WorldMap, joueur: PlayerId, options?: OptionsDeTour): TourJoue {
  let { state, events } = { state: game, events: [] as GameEvent[] };
  let secours = false;
  try {
    const tour = runBotTurn(game, world, joueur, options);
    if (tour.attend) return { state: tour.state, events: tour.events, secours, attend: tour.attend };
    ({ state, events } = tour);
  } catch {
    secours = true;
  }
  /* Quoi qu'il arrive, la main tourne : une bannière qui la garde fige la partie de tout le monde. */
  if (state.phase !== 'termine' && state.turn === game.turn && state.activePlayer === joueur) {
    const fin = finirLeTour(state, world);
    ({ state, events } = { state: fin.state, events: [...events, ...fin.events] });
  }
  return { state, events, secours, attend: null };
}

/** Rend la main sans rien jouer. Une bataille en cours est d'abord réglée par les capitaines. */
export function finirLeTour(depart: GameState, world: WorldMap): { state: GameState; events: GameEvent[]; ok: boolean } {
  let state = depart;
  const events: GameEvent[] = [];
  let ok = false;
  /* deux fois : rendre la main peut faire sonner l'assaut du soir, qui se règle avant que le jour ne passe */
  for (const type of ['AutoResolveCombat', 'EndTurn', 'AutoResolveCombat', 'EndTurn'] as const) {
    if (state.phase === 'termine' || state.turn !== depart.turn || state.activePlayer !== depart.activePlayer) return { state, events, ok: true };
    if (type === 'AutoResolveCombat' && state.phase !== 'combat') continue;
    const r = applyCommand(state, { type }, world);
    if (r.ok) state = r.state;
    events.push(...(r.ok ? r.events : []));
    ok = r.ok;
  }
  return { state, events, ok };
}
