import { beforeAll, describe, expect, it } from 'vitest';
import { REGIONS, type GameState, type WorldMap } from '@auvergne/engine';
import { construireMonde } from '@auvergne/map/versions';
import { MONUMENTS, placesDe } from '../carte/monuments.js';
import { relever, reperesDe } from './horizon.js';

let monde: WorldMap;
beforeAll(async () => {
  monde = await construireMonde('5.0.0-forez', 7919);
});
const g = { towns: {} } as unknown as GameState;

describe('ce qu’on voit au loin', () => {
  it('montre le monument du pays où l’on se bat, même si celui du voisin est plus près', () => {
    const places = placesDe(monde);
    for (const { at } of monde.objects.filter((o) => o.kind === 'garde')) {
      const pays = REGIONS[monde.region[at.row * monde.cols + at.col]!]!;
      const chez = places.find((p) => p.pays === pays)!;
      if (Math.hypot(chez.col - at.col, chez.row - at.row) >= 46) continue;
      expect(reperesDe(monde, g, at, pays, 5, () => false).map((r) => r.pieces[0]!.m)).toEqual([MONUMENTS[pays].nom]);
    }
  });

  it('tait la cité que le joueur n’a jamais vue, et montre l’autre de son côté', () => {
    const ville = monde.objects.find((o) => o.kind === 'ville')!;
    const ici = { col: ville.at.col, row: ville.at.row + 20 };
    const voir = (visible: boolean): number => reperesDe(monde, g, ici, 'hauts_arconsat', 5, (o) => visible && o === ville).filter((r) => r.dx === 0 && r.dz === -20).length;
    expect([voir(false), voir(true)]).toEqual([0, 1]);
  });

  it('garde chaque repère dans l’écran, du bon côté', () => {
    for (const [vue, cap] of [[0, -Math.PI / 2], [1, 0]] as const)
      for (let a = 0; a < 6.28; a += 0.4) expect(Math.abs(relever(Math.cos(a), Math.sin(a), vue) - cap)).toBeLessThan(0.31);
    expect(relever(1, -5, 0)).toBeGreaterThan(-Math.PI / 2);
    expect(relever(-1, -5, 0)).toBeLessThan(-Math.PI / 2);
  });
});
