/** Ce qu'on entend du Forez : chaque pays sonne, l'eau s'entend au bord de l'eau, et la nuit n'est pas le jour. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('../landing/audio-bridge.js', () => ({ reglerAmbiance: () => undefined, reglerTension: () => undefined }));
import { createGame, regionAt, startCombat, terrainAt, type GameState, type HeroInstance, type MapCoord, type PlayerId, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import { setupDePapier } from '../online/serveur-de-papier.js';
import { ardeur, decorDe, menace } from './oreille.js';

let world: WorldMap;
let depart: GameState;
const moi = 'P1' as PlayerId;
beforeAll(() => {
  bootstrapEngine();
  const setup = setupDePapier();
  world = buildWorld(setup.seed);
  depart = createGame(setup, world);
});
const entendre = (at: MapCoord, nuit = false, meteo: 'eclaircie' | 'pluie' = 'eclaircie') => decorDe(world, { at, nuit, matin: false, meteo });

describe('l’oreille', () => {
  it('donne à chaque endroit des nappes douces et peu nombreuses, de jour, de nuit et sous la pluie', () => {
    const pays = new Set<string>();
    for (let row = 0; row < world.rows; row += 5)
      for (let col = 0; col < world.cols; col += 5)
        for (const nuit of [false, true])
          for (const meteo of ['eclaircie', 'pluie'] as const) {
            const { region, decor } = entendre({ col, row }, nuit, meteo);
            pays.add(region);
            const doses = Object.values(decor.nappes);
            expect(doses.length).toBeGreaterThan(0);
            expect(doses.length).toBeLessThanOrEqual(4);
            for (const d of doses) expect(d > 0 && d <= 1).toBe(true);
            if (nuit) expect(decor.nappes).not.toHaveProperty('bourg');
          }
    expect(pays.size).toBe(12);
  });

  it('entend l’eau au bord de l’eau, les cloches et la forge près d’une cité', () => {
    for (let i = 0; i < world.cols * world.rows; i += 37) {
      const at = { col: i % world.cols, row: Math.floor(i / world.cols) };
      if (terrainAt(world, at.col, at.row) !== 'eau') continue;
      const { nappes } = entendre(at).decor;
      expect((nappes.ruisseau ?? 0) + (nappes.etang ?? 0), `${regionAt(world, at.col, at.row)} ${at.col},${at.row}`).toBeGreaterThan(0);
    }
    const ville = world.objects.find((o) => o.kind === 'ville')!;
    expect(entendre(ville.at).decor.passages).toEqual(expect.arrayContaining(['cloches', 'forge']));
    expect(entendre(ville.at, true).decor.passages).not.toContain('forge');
    /* la caméra peut déborder de la carte */
    expect(() => entendre({ col: -3.4, row: world.rows + 6 })).not.toThrow();
  });

  it('sent venir un rival visible, et la couronne réclamée', () => {
    const g = structuredClone(depart);
    expect(menace(g, moi, world)).toBe(false);
    const mien = Object.values(g.heroes).find((h) => h.owner === moi)!;
    const rival = Object.values(g.heroes).find((h) => h.owner !== moi) as HeroInstance;
    rival.at = { col: mien.at.col + 3, row: mien.at.row };
    rival.inTown = null;
    const fog = g.players[moi]!.fog;
    const la = rival.at.row * world.cols + rival.at.col;
    fog[la] = 0;
    expect(menace(g, moi, world)).toBe(false);
    fog[la] = 2;
    expect(menace(g, moi, world)).toBe(true);
    rival.inTown = mien.inTown;
    g.claim = { by: rival.owner, startedTurn: 1, endsAtTurn: 8 };
    expect(menace(g, moi, world)).toBe(true);
  });

  it('monte avec les pertes et les tours', () => {
    const g = structuredClone(depart);
    const mien = Object.values(g.heroes).find((h) => h.owner === moi)!;
    const c = startCombat(g, { attacker: { player: moi, hero: mien.uid, army: mien.army }, defender: { player: null, hero: null, town: null, army: [{ creature: 'granit_t4', count: 9 }] }, terrain: 'plaine', region: 'centre', siege: false } as never);
    const debut = ardeur(c);
    expect(debut).toBeCloseTo(0.3);
    c.round = 4;
    for (const u of c.units) u.count = Math.ceil(u.startCount / 2);
    expect(ardeur(c)).toBeGreaterThan(debut + 0.3);
    for (const u of c.units) u.alive = false;
    expect(ardeur(c)).toBe(1);
  });
});
