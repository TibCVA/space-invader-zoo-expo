/** Aucun chemin ne passe : est-ce la faute de quelqu'un qui se tient dans le goulet ? */
import { computePath, fogAt, sameCoord, type GameState, type HeroInstance, type MapCoord, type WorldMap } from '@auvergne/engine';

/** Le premier héros connu de ce joueur sans qui le passage serait libre. */
export function quiBarre(g: GameState, monde: WorldMap, h: HeroInstance, vers: MapCoord): HeroInstance | null {
  /* sous un autre nom : le moteur retient ses trajets par héros, et celui-ci n'existe pas */
  const seul = computePath(monde, { ...g, heroes: {} }, { ...h, uid: `${h.uid}, seul au monde` }, vers);
  for (const c of seul?.path ?? []) {
    const la = Object.values(g.heroes).find((x) => x.uid !== h.uid && x.downUntilTurn <= g.turn && sameCoord(x.at, c));
    if (la && (la.owner === h.owner || fogAt(g, h.owner, monde, c) === 2)) return la;
  }
  return null;
}
