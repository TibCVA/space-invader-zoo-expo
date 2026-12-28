/**
 * Ce que l'ordinateur change à ses habitudes le temps d'une soirée.
 *
 * La partie a un dernier jour, et ce soir-là seul compte ce qu'on tient. Un point ne vaut presque rien au début, où
 * une armée en prendra dix plus tard ; il vaut tout à la fin, où un coffre plein ne sert plus à rien.
 */
import { joursAvantLaFin, soireeDe, type GameState, type MapObject, type TownState } from '@auvergne/engine';

import { bp } from './common.js';
import type { BotProfile } from './profiles.js';

/** La dernière semaine, on ne garde plus rien pour plus tard. */
const RUEE = 7;

export const cEstLaRuee = (state: GameState): boolean => (joursAvantLaFin(state) ?? Infinity) <= RUEE;

/** Le profil tel qu'il joue aujourd'hui ; le même objet, intact, hors d'une soirée. */
export function profilDuJour(state: GameState, profile: BotProfile): BotProfile {
  if (!soireeDe(state)) return profile;
  /* Cinq semaines en tout : épargner la capitale d'un joueur jusqu'à la sixième, ce serait ne jamais jouer contre lui. */
  const { clemence } = profile.strategy;
  const court: BotProfile = { ...profile, strategy: { ...profile.strategy, clemence: { capitale: Math.min(4, clemence.capitale), heros: Math.min(3, clemence.heros) } } };
  if (!cEstLaRuee(state)) return court;
  const m = profile.military;
  return {
    ...court,
    economy: { ...profile.economy, reserveEcus: 0, recruitShareBp: 10000 },
    military: { ...m, duelRatioBp: Math.min(m.duelRatioBp, 10800), siegeRatioBp: Math.min(m.siegeRatioBp, 10800), sealRatioBp: Math.min(m.sealRatioBp, 11500), garrisonShareBp: m.garrisonShareBp >> 1 },
    explore: { ...profile.explore, leash: 0, riskBp: profile.explore.riskBp >> 1 },
  };
}

/** Ce que rapporte en plus une cible qui compte au dernier soir, et ce qu'il reste de la valeur des autres. */
export interface Compte {
  /** jours où l'on peut encore arriver quelque part, aujourd'hui exclu */
  delai: number;
  /** en écus : ce lieu, cette cité, ce rival battu */
  lieu(o: MapObject): number;
  cite(t: TownState): number;
  duel: number;
  /** la part de sa valeur que garde un butin, en points de base */
  butinBp: number;
}

export function compteDuSoir(state: GameState): Compte | null {
  const points = soireeDe(state)?.points;
  const reste = joursAvantLaFin(state);
  if (!points || reste === null) return null;
  const prix = reste > 21 ? 150 : reste > 14 ? 400 : reste > RUEE ? 900 : 2200;
  /* Prendre à un rival compte deux fois : on gagne le point, et il le perd. */
  const de = (valeur: number, rival: boolean): number => valeur * prix * (rival ? 2 : 1);
  return {
    delai: reste - 1,
    lieu: (o) => (o.kind === 'mine' || o.kind === 'demeure' ? de(points.lieu, o.owner !== null) : o.kind === 'maison_tresor' ? de(points.tresor, o.owner !== null) : 0),
    cite: (t) => de(t.isCapital ? points.capitale : points.bourg, t.owner !== null),
    duel: de(points.bataille, false),
    butinBp: reste > RUEE ? 10000 : bp(10000, Math.trunc((reste * 10000) / (RUEE + 1))),
  };
}
