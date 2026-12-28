/**
 * Aux remparts : quelles batailles méritent qu'on dérange un joueur présent pendant le tour de l'ordinateur ?
 *
 * Une cité ou le premier de ses capitaines, toujours. Une escarmouche au fond des bois, non : ses capitaines s'en
 * chargent et le lui racontent au matin.
 */
import { armyPower, regles, type GameState, type PlayerId } from '@auvergne/engine';

import { armyPowerOf, strongestHero } from './army.js';

/** Ce que le joueur a choisi dans ses réglages. */
export type Defense = 'toujours' | 'compte' | 'jamais';

export interface Veille {
  defense: Defense;
  /** les joueurs devant l'écran, et combien de fois chacun a déjà été appelé aujourd'hui */
  appels: Readonly<Partial<Record<PlayerId, number>>>;
}

/** On ne dérange pas quelqu'un plus de trois fois dans la même journée de jeu. */
export const APPELS_PAR_JOUR = 3;

export function veutLivrer(state: GameState, { defense, appels }: Veille): boolean {
  const c = state.combat;
  const moi = c?.defender.player;
  const deja = moi ? appels[moi] : undefined;
  if (!c || !moi || deja === undefined || defense === 'jamais' || !regles(state).defenseJouee) return false;
  if (defense === 'toujours') return true;
  if (deja >= APPELS_PAR_JOUR) return false;
  const premier = strongestHero((state.players[moi]?.heroes ?? []).flatMap((u) => state.heroes[u] ?? []));
  if (c.defender.town || c.defender.hero === premier?.uid) return true;
  /* Le dernier appel de la journée est gardé pour une cité ou le premier capitaine. */
  if (deja >= APPELS_PAR_JOUR - 1) return false;
  /* Un second capitaine : seulement s'il mène une vraie troupe, et si l'affaire n'est pas jouée d'avance. */
  const force = (camp: 0 | 1): number => armyPower(c.units.filter((u) => u.side === camp).map((u) => ({ creature: u.creature, count: u.count })));
  const [eux, nous] = [force(0), force(1)];
  return nous * 3 >= (premier ? armyPowerOf(premier.army) : 0) && nous * 3 >= eux && eux * 3 >= nous;
}
