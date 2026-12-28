import { describe, expect, it } from 'vitest';
import { CELL_PASSABLE, CELL_ROAD, REGIONS } from '@auvergne/engine';
import { CARTES, construireMonde } from '@auvergne/map/versions';
import fiches from '../rendu/batis.json';
import { MONUMENTS, placer } from './monuments.js';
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
    const noms = [...Object.values(MONUMENTS).map((m) => m.nom), ...Object.values(PAYS).flatMap((p) => p.signes.map(([n]) => `signe-${n}`))];
    expect(noms.filter((n) => !connus.has(n))).toEqual([]);
  });

  it('s’effacent quand il n’y a pas de carte : un champ de bataille garde sa terre', () => {
    const p = new Pays();
    expect(p.en(3, 4)).toBe(p.en(200, 90));
    expect(p.en(3, 4).signes).toEqual([]);
    expect(p.lumiere(3, 4)).toMatchObject({ soleil: [1, 1, 1], expo: 1, sature: 1 });
    p.liberer();
  });
});
