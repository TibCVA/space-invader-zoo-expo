/** Qui est encore debout ? L'état de chaque clan, d'après ce que le joueur a le droit d'en savoir. */
import { JOURS_SANS_CITE, type GameState, type HeroId, type MapCoord, type PlayerId, type WorldMap } from '@auvergne/engine';

export interface Clan {
  id: PlayerId;
  nom: string;
  mien: boolean;
  /** mené par l'ordinateur, ou par un vrai cousin */
  ordinateur: boolean;
  /** le visage du clan : celui de son premier héros */
  heros: HeroId | null;
  debout: boolean;
  tombeLe: number | null;
  /** ses cités déjà repérées, la plus proche de chez nous d'abord */
  cites: MapCoord[];
  /** clan sans cité : les jours qu'il lui reste pour en reprendre une */
  sursis: number | null;
}

export function clansDe(g: GameState, monde: WorldMap, moi: PlayerId): Clan[] {
  const fog = g.players[moi]?.fog;
  const ici = g.heroes[g.players[moi]?.heroes[0] ?? '']?.at;
  const loin = (c: MapCoord): number => (ici ? Math.max(Math.abs(c.col - ici.col), Math.abs(c.row - ici.row)) : 0);
  return g.turnOrder.flatMap((id) => {
    const p = g.players[id];
    if (!p) return [];
    const mien = id === moi;
    return [
      {
        id,
        nom: p.name,
        mien,
        ordinateur: p.kind === 'ia',
        heros: g.heroes[p.heroes[0] ?? '']?.def ?? null,
        debout: p.alive,
        tombeLe: p.defeatedAtTurn ?? null,
        cites: p.towns
          .flatMap((u) => g.towns[u]?.at ?? [])
          .filter((at) => mien || (fog?.[at.row * monde.cols + at.col] ?? 0) > 0)
          .sort((a, b) => loin(a) - loin(b)),
        sursis: p.alive && p.sansCiteDepuis !== undefined && p.towns.length === 0 ? Math.max(1, JOURS_SANS_CITE - (g.turn - p.sansCiteDepuis)) : null,
      },
    ];
  });
}

/** Les bannières qu'il reste à abattre : à zéro, la partie est gagnée. */
export const rivauxDebout = (g: GameState, moi: PlayerId): number => g.turnOrder.filter((id) => id !== moi && g.players[id]?.alive).length;
