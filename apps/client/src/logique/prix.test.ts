import { beforeAll, describe, expect, it } from 'vitest';
import { createGame, type GameState, type PlayerId } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import { setupDePapier } from '../online/serveur-de-papier.js';
import { prixDeMimi } from './prix.js';

let g: GameState;
let a: PlayerId;
let b: PlayerId;
beforeAll(() => {
  bootstrapEngine();
  const setup = setupDePapier();
  g = createGame(setup, buildWorld(setup.seed));
  [a, b] = g.turnOrder as [PlayerId, PlayerId];
  for (const p of g.turnOrder) g.players[p]!.resources.ecus = 100;
});

describe('les prix de Mimi', () => {
  it('vont à qui a fait le plus, un seul par maison, et le perdant d’abord', () => {
    g.players[a]!.resources.ecus = 9000;
    g.players[b]!.resources.ecus = 5000;
    const l = prixDeMimi(g, b);
    expect(l.find((x) => x.titre === 'Prix du Bas de laine')).toMatchObject({ qui: a, mot: expect.stringContaining('000') as string });
    expect(new Set(l.map((x) => x.qui)).size).toBe(l.length);
    expect(l.length).toBeLessThanOrEqual(3);
    expect(l[0]!.qui).not.toBe(b);
  });

  it('n’oublient pas le cousin qui n’a rien battu', () => {
    for (const p of g.turnOrder) g.players[p]!.kind = p === a ? 'humain' : 'ia';
    g.players[a]!.resources.ecus = 0;
    g.players[a]!.towns = [];
    for (const u of g.players[a]!.heroes) delete g.heroes[u];
    expect(prixDeMimi(g, b)[0]).toMatchObject({ qui: a, titre: 'Prix du Panache' });
  });
});
