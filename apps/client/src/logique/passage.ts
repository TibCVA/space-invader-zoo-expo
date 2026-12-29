/** Aucun chemin ne passe : est-ce la faute de quelqu'un qui se tient dans le goulet ? */
import { aguets, computePath, regles, fogAt, sameCoord, type GameState, type HeroInstance, type MapCoord, type MapObject, type WorldMap } from '@auvergne/engine';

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

/** Le passage serait libre sans une compagnie plus forte que lui, qui le guette : laquelle ? */
export function quiGuetteLePassage(g: GameState, monde: WorldMap, h: HeroInstance, vers: MapCoord): MapObject | null {
  if (!regles(g).aguets) return null;
  const guettees = aguets(monde, g, h);
  const sans = computePath(monde, { ...g, regles: 3 }, { ...h, uid: `${h.uid}, sans crainte` }, vers);
  for (const c of sans?.path ?? []) {
    const o = guettees.get(c.row * monde.cols + c.col);
    if (o) return o;
  }
  return null;
}
