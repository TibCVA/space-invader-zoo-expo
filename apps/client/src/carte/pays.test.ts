import { describe, expect, it } from 'vitest';
import { CELL_PASSABLE, CELL_ROAD, REGIONS } from '@auvergne/engine';
import { CARTES, construireMonde } from '@auvergne/map/versions';
import fiches from '../rendu/batis.json';
import { MONUMENTS, placer } from './monuments.js';
import { CHAMPS } from '../combat/champs.js';
import { PAYS, Pays } from './pays.js';

const connus = new Set(Object.keys(fiches));

describe('les douze pays', () => {
  for (const { version } of CARTES)
    it(`ont chacun leur monument, hors des pas et des lieux (${version})`, async () => {
      const m = await construireMonde(version, 7919);
      const places = placer(m);
      /* la carte d'une soirée n'a que neuf pays */
      const presents = new Set(m.region);
      expect(places.map((p) => p.pays)).toEqual(REGIONS.filter((_, k) => presents.has(k)));
      const pris = new Set(m.objects.flatMap((o) => [o.at, o.entrance, ...o.footprint]).map((c) => c.row * m.cols + c.col));
      for (const p of places)
        for (let z = p.row - 1; z < p.row + p.profond; z++)
          for (let x = p.col; x < p.col + p.large; x++) {
            const i = z * m.cols + x;
            expect(pris.has(i), `${p.pays} cache un lieu`).toBe(false);
            /* sous ses pieds rien ne se marche ; juste derrière, pas de route */
            expect(m.flags[i]! & (z < p.row ? CELL_ROAD : CELL_PASSABLE), `${p.pays} en ${x},${z}`).toBe(0);
          }
    });

  it('ne nomment que des volumes qui existent', () => {
    const noms = [...Object.values(MONUMENTS).map((m) => m.nom), ...Object.values(PAYS).flatMap((p) => p.signes.map(([n]) => `signe-${n}`)), ...Object.values(CHAMPS).flatMap((c) => [...c.bords.map(([n]) => n), ...Object.values(c.obstacles).flat().map((n) => `obstacle-${n}`)])];
    expect(noms.filter((n) => !connus.has(n))).toEqual([]);
  });

  it('se font discrets là où l’on se bat, sans changer de terre', () => {
    const region = new Uint8Array(64).fill(REGIONS.indexOf('lac_sagnes'));
    const [partout, calme] = [new Pays({ cols: 8, rows: 8, region }), new Pays({ cols: 8, rows: 8, region }, (i, mesure) => (i < 32 && mesure === 2 ? 0 : 1))];
    const lire = (p: Pays, i: number, mesure: number): number[] => [...p.sol.image.data!.slice((mesure * 64 + i) * 4, (mesure * 64 + i) * 4 + 4)];
    expect(lire(partout, 3, 2)[3]).toBeGreaterThan(200);
    expect(lire(calme, 3, 2)).toEqual([...lire(partout, 3, 2).slice(0, 3), 0]);
    expect(lire(calme, 40, 2)).toEqual(lire(partout, 40, 2));
  });
});
