/** L'ordinateur prend les pierres levées qu'il connaît, et laisse aux autres leur secret. */
import { bootstrapEngine } from '@auvergne/game';
import { START_SETS, buildWorld } from '@auvergne/map';
import { applyCommand, champDeMarche, createGame, type GameSetup, type GameState, type HeroInstance, type MapObject, type StartKey } from '@auvergne/engine';
import { describe, expect, it } from 'vitest';

import { champDuPays } from './passages.js';

bootstrapEngine();
const monde = buildWorld(7);
const departs = (START_SETS as unknown as Record<string, StartKey[][]>)['2']![0]!;
const i = (o: { col: number; row: number }): number => o.row * monde.cols + o.col;

/** Un héros posé à deux pas d'une pierre, pays dévoilé, plus personne pour la garder. */
function pres(): { s: GameState; h: HeroInstance; a: MapObject; z: MapObject } {
  const s = createGame({
    seed: 7, mapSeed: 7, duration: 'standard', victory: 'derniere_banniere', regles: 4,
    players: departs.map((start, k) => ({ id: k ? 'P2' : 'P1', name: `Maison ${k}`, faction: k ? 'ermitage' : 'granit', hero: k ? 'agathe' : 'thibaut', kind: 'ia', start, difficulty: 'normal', aiProfile: 'expert' })),
  } as unknown as GameSetup, monde);
  const a = Object.values(s.objects).filter((o) => o.kind === 'monolithe').sort((x, y) => (x.uid < y.uid ? -1 : 1))[0]!;
  const z = s.objects[String(a.data.jumeau)]!;
  delete a.guard;
  delete z.guard;
  const h = s.heroes[s.players[s.activePlayer]!.heroes[0]!]!;
  h.inTown = null;
  s.players[h.owner]!.fog.fill(2);
  h.at = { ...a.entrance };
  const autour = champDeMarche(monde, s, h);
  const k = autour.findIndex((c) => c >= 200 && c <= 400);
  h.at = { col: k % monde.cols, row: Math.floor(k / monde.cols) };
  return { s, h, a, z };
}

describe('les pierres levées', () => {
  it('raccourcissent le pays dès qu’on en connaît la jumelle, pas avant', () => {
    const { s, h, a, z } = pres();
    const la = z.entrance.row * monde.cols + z.entrance.col;
    expect(champDuPays(s, monde, h).par(la)).toBeNull();
    a.visitedBy = [h.owner];
    const pays = champDuPays(s, monde, h);
    expect(pays.par(la)).toEqual(a.entrance);
    expect(pays.cout[la]).toBeLessThan(500);
    expect(pays.cout[la]!).toBeLessThan(champDeMarche(monde, s, h)[la]!);
    expect(pays.par(i(a.entrance)), 'on va à la pierre à pied').toBeNull();
    a.visitedBy = [h.owner === 'P1' ? 'P2' : 'P1'];
    expect(champDuPays(s, monde, h).par(la)).toBeNull();
  });

  it('un héros qui suit ce conseil arrive bien de l’autre côté', () => {
    const { s, h, a, z } = pres();
    a.visitedBy = [h.owner];
    const but = champDuPays(s, monde, h).par(i(z.entrance))!;
    h.movement = 2000;
    const r = applyCommand(s, { type: 'MoveHero', hero: h.uid, to: but }, monde);
    expect(r.ok, r.error).toBe(true);
    expect(r.state.heroes[h.uid]!.at).toEqual(z.entrance);
  });
});
