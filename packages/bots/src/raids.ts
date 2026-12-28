/**
 * Les raids : dès la deuxième semaine, une maison envoie un capitaine léger prendre les mines du voisin.
 *
 * Il apporte de la présence, pas de la dureté : il ne vise que des gisements, évite tout ce qui est plus fort que lui et
 * ne touche jamais une cité. Une maison n'en subit qu'un à la fois, et personne n'en envoie en « Promenade ».
 */
import { regles, type GameState, type HeroInstance, type MapCoord, type PlayerId } from '@auvergne/engine';

import { armyPowerOf } from './army.js';
import { cells, type Perception } from './common.js';
import { botProfile } from './profiles.js';

/** Où habite une maison : sa capitale est un lieu public, visible de tous dès le premier jour. */
function foyer(state: GameState, p: PlayerId): MapCoord | null {
  const villes = (state.players[p]?.towns ?? []).flatMap((u) => state.towns[u] ?? []);
  return (villes.find((t) => t.isCapital) ?? null)?.at ?? null;
}

/**
 * Le voisin que cette maison va piller, ou `null`. Le partage est le même vu de partout : les joueurs d'abord, puis les
 * plus proches voisins ; chacun n'a qu'une proie, et chaque proie qu'un pillard.
 */
export function proieDe(state: GameState, moi: PlayerId): PlayerId | null {
  const des = regles(state).raidsDes;
  if (des === 0 || state.turn < des) return null;
  const debout = state.turnOrder.flatMap((id) => {
    const at = state.players[id]?.alive ? foyer(state, id) : null;
    return at ? [{ id, at, joueur: state.players[id]!.kind === 'humain' }] : [];
  });
  const paires = debout
    .filter((a) => !a.joueur && botProfile(state.players[a.id]!.aiProfile).id !== 'prudent')
    .flatMap((a) => debout.filter((b) => b.id !== a.id).map((b) => ({ de: a.id, vers: b.id, joueur: b.joueur, loin: cells(a.at, b.at) })))
    .sort((a, b) => Number(b.joueur) - Number(a.joueur) || a.loin - b.loin || (a.de + a.vers < b.de + b.vers ? -1 : 1));
  const pris = new Set<string>();
  for (const { de, vers } of paires) {
    if (pris.has(`de ${de}`) || pris.has(`vers ${vers}`)) continue;
    if (de === moi) return vers;
    pris.add(`de ${de}`).add(`vers ${vers}`);
  }
  return null;
}

/** Celui qu'on envoie : le plus léger des capitaines debout, s'il a de quoi faire peur à un contremaître. */
export function pillardDe(view: Perception, roles: Readonly<Record<string, string>>): HeroInstance | null {
  const l = view.heroes.filter((h) => roles[h.uid] !== 'tete' && armyPowerOf(h.army) > 0);
  return l.sort((a, b) => armyPowerOf(a.army) - armyPowerOf(b.army) || (a.uid < b.uid ? -1 : 1))[0] ?? null;
}
