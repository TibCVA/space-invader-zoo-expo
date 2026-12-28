/**
 * Les raids : dès la deuxième semaine, une maison envoie un capitaine léger prendre les mines d'un joueur voisin.
 *
 * Il apporte de la présence, pas de la dureté : il ne vise que des gisements, évite tout ce qui est plus fort que lui et
 * ne touche jamais une cité. Un joueur n'en subit qu'un à la fois, et personne n'en envoie en « Promenade ». Entre
 * ordinateurs, personne ne regarde : s'y piller ne ferait que raboter le meilleur (mesuré : quinze victoires de moins sur cent).
 */
import { computePath, regles, type GameState, type HeroInstance, type MapCoord, type PlayerId, type WorldMap } from '@auvergne/engine';

import { armyPowerOf } from './army.js';
import { cells, type Perception } from './common.js';
import { botProfile } from './profiles.js';

/** Au plus tôt, un pillard se met en route tant de jours avant l'heure. */
const AVANCE = 3;

/** Où habite une maison : sa capitale est un lieu public, visible de tous dès le premier jour. */
function foyer(state: GameState, p: PlayerId): MapCoord | null {
  const villes = (state.players[p]?.towns ?? []).flatMap((u) => state.towns[u] ?? []);
  return (villes.find((t) => t.isCapital) ?? null)?.at ?? null;
}

/** Le joueur que cette maison va piller, ou `null`. Le partage est le même vu de partout : les plus proches voisins d'abord. */
export function proieDe(state: GameState, moi: PlayerId): PlayerId | null {
  const des = regles(state).raidsDes;
  if (des === 0) return null;
  const debout = state.turnOrder.flatMap((id) => {
    const at = state.players[id]?.alive ? foyer(state, id) : null;
    return at ? [{ id, at, joueur: state.players[id]!.kind === 'humain' }] : [];
  });
  const paires = debout
    .filter((a) => !a.joueur && botProfile(state.players[a.id]!.aiProfile).id !== 'prudent')
    .flatMap((a) => debout.filter((b) => b.joueur).map((b) => ({ de: a.id, vers: b.id, loin: cells(a.at, b.at) })))
    .sort((a, b) => a.loin - b.loin || (a.de + a.vers < b.de + b.vers ? -1 : 1));
  const pris = new Set<string>();
  for (const { de, vers, loin } of paires) {
    if (pris.has(`de ${de}`) || pris.has(`vers ${vers}`)) continue;
    /* Qui vient de loin part plus tôt : c'est dans la deuxième semaine qu'on doit le voir arriver. */
    if (de === moi) return state.turn >= des - Math.min(AVANCE, Math.trunc(loin / 20)) ? vers : null;
    pris.add(`de ${de}`).add(`vers ${vers}`);
  }
  return null;
}

/**
 * Celui qu'on envoie : jamais un chef, et le plus avancé des autres par la route, pour que ce soit le même demain.
 * Il faut être trois debout : quelqu'un doit rester s'occuper de la maison.
 */
export function pillardDe(state: GameState, world: WorldMap, view: Perception, roles: Readonly<Record<string, string>>, proie: PlayerId): HeroInstance | null {
  const la = foyer(state, proie);
  if (!la || view.heroes.length < 3) return null;
  const route = (h: HeroInstance): number => computePath(world, state, h, la)?.costs.reduce((a, c) => a + c, 0) ?? Infinity;
  const l = view.heroes.filter((h) => roles[h.uid] !== 'tete' && armyPowerOf(h.army) > 0).map((h) => ({ h, loin: route(h) }));
  return l.filter((x) => x.loin < Infinity).sort((a, b) => a.loin - b.loin || (a.h.uid < b.h.uid ? -1 : 1))[0]?.h ?? null;
}
