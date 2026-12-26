/** Un chemin contourne ce qui arrêterait la marche : on ne traverse pas sa cité pour aller boire à la source. */
import { expect, it } from 'vitest';
import { computePath } from './pathfinding.js';
import { heroOf, newGame } from './test-helpers.js';

it('contourne sa propre cité et les lieux encore neufs dès qu’un autre passage existe', () => {
  const { state, world } = newGame(11);
  const hero = state.heroes[heroOf(state, 'P1')]!;
  state.players.P1!.fog.fill(2);
  const clef = (c: { col: number; row: number }): number => c.row * world.cols + c.col;
  const cites = new Set(Object.values(state.towns).map((t) => clef(t.at)));
  /* départs et arrivées de part et d'autre de chaque lieu à visiter sans garde, là où l'ancien chemin passait dessus */
  const lieux = Object.values(state.objects).filter((o) => !o.guard?.length && !o.spent && !['ressource', 'borne', 'source', 'obstacle'].includes(o.kind));
  let essais = 0;
  let detours = 0;
  for (const o of lieux) {
    for (const [dc, dr] of [[3, 0], [0, 3], [3, 3]] as const) {
      hero.at = { col: o.entrance.col - dc, row: o.entrance.row - dr };
      const but = { col: o.entrance.col + dc, row: o.entrance.row + dr };
      const p = computePath(world, state, hero, but);
      if (!p || p.path.length > 40) continue;
      essais += 1;
      const dedans = p.path.slice(0, -1).filter((c) => cites.has(clef(c)) || clef(c) === clef(o.entrance));
      if (!dedans.length) detours += 1;
    }
  }
  expect(essais).toBeGreaterThan(30);
  /* les rares passages obligés (un lieu posé dans un goulet) se traversent, faute de mieux */
  expect(detours / essais).toBeGreaterThan(0.9);
});
