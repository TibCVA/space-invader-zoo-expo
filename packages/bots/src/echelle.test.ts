/** Une carte plus grande ne rend l'ordinateur ni plus casanier, ni plus myope ; celle de réglage ne bouge pas. */
import { describe, expect, it } from 'vitest';

import { bootstrapEngine } from '@auvergne/game';
import { construireMonde } from '@auvergne/map/versions';
import { START_SETS } from '@auvergne/map';
import { createGame, type GameState, type WorldMap } from '@auvergne/engine';

import { botProfile, perceive } from './index.js';
import { laisseSur } from './explore.js';

bootstrapEngine();

function partie(world: WorldMap): GameState {
  return createGame(
    {
      seed: 7,
      mapVersion: '',
      contentVersion: '',
      duration: 'eclair',
      victory: 'couronne',
      players: [
        { id: 'P1', name: 'Un', faction: 'granit', kind: 'ia', aiProfile: 'expert', hero: 'paul', start: START_SETS[2][0][0] },
        { id: 'P2', name: 'Deux', faction: 'ermitage', kind: 'ia', aiProfile: 'prudent', hero: 'agathe', start: START_SETS[2][0][1] },
      ],
    },
    world,
  );
}

describe('réglages à l’échelle du pays', () => {
  it('la laisse garde sa part de la carte, et « sans borne » reste sans borne', () => {
    const laisses = (rows: number): number[] => (['prudent', 'equilibre', 'agressif', 'expert'] as const).map((p) => laisseSur({ rows }, botProfile(p)));
    expect(laisses(184)).toEqual([31, 57, 0, 0]);
    expect(laisses(262)).toEqual([44, 81, 0, 0]);
  });

  it('la lisière est échantillonnée aussi serré sur une carte double', async () => {
    const points: number[] = [];
    for (const version of ['4.0.0-forez', '5.0.0-forez']) {
      const world = await construireMonde(version, 7);
      const state = partie(world);
      /* Un pays rayé, dont chaque point du maillage touche à l'inconnu : il y a toujours trop de lisière. */
      state.players.P1.fog.forEach((_, i, fog) => {
        fog[i] = Math.floor((i % world.cols) / 4) % 2;
      });
      points.push(perceive(state, world, 'P1').frontier.length);
    }
    const [petite, grande] = points;
    expect(petite).toBeGreaterThan(48);
    expect(petite).toBeLessThanOrEqual(96);
    expect(grande).toBeGreaterThan(96);
    expect(grande).toBeLessThanOrEqual(194);
  });
});

describe('sur la grande carte, une cité prise ne disparaît pas', () => {
  it('le vaincu réfugié hors de vue reste une cible, sa garnison reste cachée ; l’ancienne carte ne change pas', async () => {
    const vues: boolean[] = [];
    for (const version of ['4.0.0-forez', '5.0.0-forez']) {
      const world = await construireMonde(version, 7);
      const state = partie(world);
      const bourg = Object.values(state.towns).find((t) => t.owner === null && !t.isCapital)!;
      const connue = (): ReturnType<typeof perceive>['enemyTowns'][number] | undefined => perceive(state, world, 'P1').enemyTowns.find((t) => t.town.uid === bourg.uid);
      expect(state.players.P1.fog[bourg.at.row * world.cols + bourg.at.col]).toBe(0);
      expect(perceive(state, world, 'P1').neutralTowns.some((t) => t.town.uid === bourg.uid)).toBe(false);
      bourg.owner = 'P2';
      vues.push(connue() !== undefined);
      expect(connue()?.fresh ?? false).toBe(false);
    }
    expect(vues).toEqual([false, true]);
  });
});
