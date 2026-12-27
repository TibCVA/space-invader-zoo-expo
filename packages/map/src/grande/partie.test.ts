/** Une partie se crée sur la grande carte : chaque maison chez elle, et le Trésor au bout du chemin. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { computePath, createGame, linkEngineModules, resetEngineModules, type GameSetup } from '@auvergne/engine';
import { anchorCell } from './anchors.js';
import * as grande from './index.js';

const partie: GameSetup = {
  seed: 4242,
  mapVersion: grande.MAP_VERSION,
  contentVersion: 'test',
  duration: 'standard',
  victory: 'couronne',
  players: grande.START_KEYS.map((start, i) => ({
    id: `P${i + 1}` as GameSetup['players'][number]['id'],
    name: start,
    faction: i % 2 ? 'ermitage' : 'granit',
    kind: 'ia',
    start,
    hero: ['thibaut', 'agathe', 'thibaut', 'agathe', 'thibaut'][i],
  })),
};

describe('grande carte : une partie à cinq', () => {
  beforeAll(() => linkEngineModules({ map: grande }));
  afterAll(() => resetEngineModules());

  it('installe les cinq capitales et les neuf bourgs, et tout le monde peut aller au Trésor', () => {
    const monde = grande.buildWorld(partie.seed);
    const etat = createGame(partie, monde);
    expect(Object.keys(etat.towns)).toHaveLength(14);
    for (const p of partie.players) {
      const heros = etat.heroes[etat.players[p.id].heroes[0]];
      expect(computePath(monde, etat, heros, anchorCell('maison_tresor')), p.start).not.toBeNull();
      const { at, townUid } = grande.START_POSITIONS[p.start as keyof typeof grande.START_POSITIONS];
      expect(etat.towns[townUid].at).toEqual(at);
      expect(etat.towns[townUid].owner).toBe(p.id);
    }
  });
});
