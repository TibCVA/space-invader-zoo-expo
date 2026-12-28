/** Fait jouer une bannière de l'ordinateur sans bloquer l'écran, ou dans l'écran si l'appareil ne sait pas faire autrement. */
import type { GameState, PlayerId, WorldMap } from '@auvergne/engine';
import type { OptionsDeTour, TourJoue } from '@auvergne/bots';

/** Passé ce délai, on n'attend plus l'ouvrier : le tour se joue ici, un peu saccadé, mais il se joue. */
const PATIENCE = 20_000;

let ouvrier: Worker | null | undefined;
let monde: WorldMap | null = null;
let numero = 0;

function embaucher(): Worker | null {
  if (ouvrier !== undefined) return ouvrier;
  try {
    ouvrier = typeof Worker === 'undefined' ? null : new Worker(new URL('./ia.worker.ts', import.meta.url), { type: 'module', name: 'ordinateur' });
  } catch {
    ouvrier = null;
  }
  return ouvrier;
}

function renvoyer(): void {
  ouvrier?.terminate();
  ouvrier = null;
  monde = null;
}

export async function jouerTourIa(game: GameState, world: WorldMap, joueur: PlayerId, options?: OptionsDeTour): Promise<TourJoue> {
  const w = embaucher();
  const tour = w ? await demander(w, game, world, joueur, options) : null;
  if (tour) return tour;
  return (await import('@auvergne/bots')).jouerTour(game, world, joueur, options);
}

function demander(w: Worker, game: GameState, world: WorldMap, joueur: PlayerId, options?: OptionsDeTour): Promise<TourJoue | null> {
  const id = ++numero;
  return new Promise((rendre) => {
    const finir = (tour: TourJoue | null): void => {
      clearTimeout(delai);
      w.removeEventListener('message', recu);
      w.removeEventListener('error', rate);
      if (!tour) renvoyer();
      rendre(tour);
    };
    const recu = (e: MessageEvent<{ id: number; tour: TourJoue }>): void => {
      if (e.data.id === id) finir(e.data.tour);
    };
    const rate = (): void => finir(null);
    const delai = setTimeout(rate, PATIENCE);
    w.addEventListener('message', recu);
    w.addEventListener('error', rate);
    try {
      w.postMessage({ id, game, joueur, options, ...(monde === world ? {} : { world }) });
      monde = world;
    } catch {
      rate();
    }
  });
}
