/** Cases que le héros peut atteindre aujourd'hui, au coût exact du moteur : une garde ou un héros arrêtent la marche. */
import { champDeMarche } from '@auvergne/engine';
import type { GameState, HeroInstance, WorldMap } from '@auvergne/engine';

export function casesAtteignables(g: GameState, monde: WorldMap, h: HeroInstance): Set<number> {
  const vu = g.players[h.owner]!.fog;
  const cases = new Set<number>();
  champDeMarche(monde, g, h, vu).forEach((c, i) => {
    if (c >= 0 && c <= h.movement && vu[i]) cases.add(i);
  });
  return cases;
}
