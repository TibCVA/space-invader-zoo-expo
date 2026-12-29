/**
 * Les compagnies aux aguets : à un pas d'une troupe plus forte que la sienne, un héros se fait attaquer.
 * Les plus faibles le regardent passer. La marche contourne ces cases ; s'y arrêter, c'est accepter la bataille.
 */
import { DIRECTIONS } from './util.js';
import { armyPower } from './economy.js';
import { regles } from './regles.js';
import type { GameState, HeroInstance, MapCoord, MapObject, ObjectUid, WorldMap } from '../types.js';

const RIEN: ReadonlyMap<number, MapObject> = new Map();

/** Les compagnies d'une carte, relevées une fois : on les interroge à chaque trajet. */
const COMPAGNIES = new WeakMap<WorldMap, readonly ObjectUid[]>();
function compagnies(world: WorldMap): readonly ObjectUid[] {
  let l = COMPAGNIES.get(world);
  if (!l) COMPAGNIES.set(world, (l = world.objects.filter((o) => o.kind === 'garde').map((o) => o.uid)));
  return l;
}

/** Les cases guettées que ce joueur connaît, et par qui ; la plus forte des voisines répond. */
export function aguets(world: WorldMap, state: GameState, hero: HeroInstance, brouillard = state.players[hero.owner]?.fog): ReadonlyMap<number, MapObject> {
  if (!regles(state).aguets) return RIEN;
  const nous = armyPower(hero.army);
  const cases = new Map<number, MapObject>();
  const forces = new Map<number, number>();
  for (const uid of compagnies(world)) {
    const o = state.objects[uid];
    if (!o || o.spent || !o.guard?.length) continue;
    const { col, row } = o.entrance;
    if (brouillard && !brouillard[row * world.cols + col]) continue;
    const force = armyPower(o.guard);
    if (force <= nous) continue;
    for (const { dc, dr } of DIRECTIONS) {
      const [c, r] = [col + dc, row + dr];
      if (c < 0 || r < 0 || c >= world.cols || r >= world.rows) continue;
      const i = r * world.cols + c;
      if ((forces.get(i) ?? 0) >= force) continue;
      forces.set(i, force);
      cases.set(i, o);
    }
  }
  /* sous les murs d'une cité, on est chez les hommes : personne n'y guette */
  for (const uid of Object.keys(state.towns)) cases.delete(state.towns[uid]!.at.row * world.cols + state.towns[uid]!.at.col);
  return cases;
}

/** Celle qui fondrait sur ce héros s'il s'arrêtait là. */
export function quiGuette(world: WorldMap, state: GameState, hero: HeroInstance, at: MapCoord, brouillard?: Uint8Array): MapObject | null {
  return aguets(world, state, hero, brouillard).get(at.row * world.cols + at.col) ?? null;
}
