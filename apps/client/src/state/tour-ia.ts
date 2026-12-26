/** Un tour d'ordinateur, du début à la fin. Le même code tourne à côté de l'écran ou, faute de mieux, dedans. */
import { runBotTurn } from '@auvergne/bots';
import { applyCommand } from '@auvergne/engine';
import type { GameEvent, GameState, PlayerId, WorldMap } from '@auvergne/engine';

export interface TourJoue {
  state: GameState;
  events: GameEvent[];
  /** l'ordinateur s'est emmêlé : on lui a fait passer la main pour que la partie continue */
  secours: boolean;
}

export function jouerTour(game: GameState, world: WorldMap, joueur: PlayerId): TourJoue {
  let { state, events } = { state: game, events: [] as GameEvent[] };
  let secours = false;
  try {
    ({ state, events } = runBotTurn(game, world, joueur));
  } catch {
    secours = true;
  }
  /* Quoi qu'il arrive, la main tourne : une bannière qui la garde fige la partie de tout le monde. */
  if (state.phase !== 'termine' && state.turn === game.turn && state.activePlayer === joueur) {
    for (const type of ['AutoResolveCombat', 'EndTurn'] as const) {
      if (type === 'AutoResolveCombat' && state.phase !== 'combat') continue;
      const r = applyCommand(state, { type }, world);
      if (r.ok) [state, events] = [r.state, [...events, ...r.events]];
    }
  }
  return { state, events, secours };
}
