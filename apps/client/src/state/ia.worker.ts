/** L'ordinateur réfléchit ici, à côté : la carte continue de vivre pendant ce temps. */
import { bootstrapEngine } from '@auvergne/game';
import type { GameState, PlayerId, WorldMap } from '@auvergne/engine';
import { jouerTour, type OptionsDeTour } from '@auvergne/bots';

export interface Demande {
  id: number;
  game: GameState;
  /** la carte, envoyée une fois par partie : elle ne change pas */
  world?: WorldMap;
  joueur: PlayerId;
  options?: OptionsDeTour;
}

bootstrapEngine();
let monde: WorldMap | null = null;
addEventListener('message', (e: MessageEvent<Demande>) => {
  const { id, game, world, joueur, options } = e.data;
  if (world) monde = world;
  if (monde) postMessage({ id, tour: jouerTour(game, monde, joueur, options) });
});
