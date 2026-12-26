/** Cases que le héros peut atteindre aujourd'hui, au coût exact du moteur. */
import { activeEffects, areAdjacent, DIRECTIONS, fogAt, isFootprintBlocked, isPassable, stepCost } from '@auvergne/engine';
import type { GameState, HeroInstance, WorldMap } from '@auvergne/engine';

export function casesAtteignables(g: GameState, monde: WorldMap, h: HeroInstance): Set<number> {
  const cout = new Map<number, number>();
  const mods = activeEffects(g, h);
  const depart = h.at.row * monde.cols + h.at.col;
  /* seaux par tranche de 10 points : pas besoin d'un vrai tas pour quelques centaines de cases */
  const seaux: number[][] = [[depart]];
  cout.set(depart, 0);
  for (let s = 0; s < seaux.length; s++) {
    const l = seaux[s];
    if (!l) continue;
    for (const i of l) {
      const c0 = cout.get(i)!;
      if (Math.floor(c0 / 10) !== s) continue;
      const de = { col: i % monde.cols, row: Math.floor(i / monde.cols) };
      for (const d of DIRECTIONS) {
        const a = { col: de.col + d.dc, row: de.row + d.dr };
        if (a.col < 0 || a.row < 0 || a.col >= monde.cols || a.row >= monde.rows || !isPassable(monde, a.col, a.row)) continue;
        if (!areAdjacent(de, a) || fogAt(g, h.owner, monde, a) === 0 || isFootprintBlocked(g, monde, a)) continue;
        const c = c0 + stepCost(monde, g, de, a, mods);
        const j = a.row * monde.cols + a.col;
        if (c > h.movement || c >= (cout.get(j) ?? Infinity)) continue;
        cout.set(j, c);
        (seaux[Math.floor(c / 10)] ??= []).push(j);
      }
    }
  }
  return new Set(cout.keys());
}
