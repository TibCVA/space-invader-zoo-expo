/** La portée peinte au sol dit vrai : chaque case dorée s'atteint aujourd'hui, et aucune ne manque. */
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld, MAP_VERSION, START_SETS } from '@auvergne/map';
import { computePath, createGame, fogAt, isPassable } from '@auvergne/engine';
import { beforeAll, expect, it } from 'vitest';
import { casesAtteignables } from './portee.js';

beforeAll(() => bootstrapEngine());

it('la portée dorée est celle du chemin que le héros suivra', () => {
  const monde = buildWorld(77);
  const g = createGame(
    { seed: 77, mapVersion: MAP_VERSION, contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: (['P1', 'P2'] as const).map((id, i) => ({ id, name: id, faction: i ? 'ermitage' : 'granit', kind: 'humain', start: START_SETS[2][0]![i]!, hero: i ? 'agathe' : 'paul' })) },
    monde,
  );
  const h = g.heroes[g.players.P1!.heroes[0]!]!;
  const portee = casesAtteignables(g, monde, h);
  expect(portee.size).toBeGreaterThan(80);
  for (let row = h.at.row - 14; row <= h.at.row + 14; row += 1)
    for (let col = h.at.col - 14; col <= h.at.col + 14; col += 1) {
      if (col < 0 || row < 0 || col >= monde.cols || row >= monde.rows || !isPassable(monde, col, row) || !fogAt(g, 'P1', monde, { col, row })) continue;
      if (col === h.at.col && row === h.at.row) continue;
      const p = computePath(monde, g, h, { col, row });
      const cout = p?.costs.reduce((a, b) => a + b, 0) ?? Infinity;
      const dedans = cout <= h.movement;
      expect(portee.has(row * monde.cols + col), `${col},${row} : ${cout} pour ${h.movement}`).toBe(dedans);
    }
});
