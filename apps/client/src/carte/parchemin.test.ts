import { describe, expect, it } from 'vitest';
import type { MapObject, WorldMap } from '@auvergne/engine';
import { construireMonde } from '@auvergne/map/versions';
import { ecritures } from './parchemin.js';

const lieuDit = (townUid: string, name: string, col: number, row: number, kind: MapObject['kind'] = 'village'): MapObject => ({ kind, at: { col, row }, data: { townUid, name } }) as unknown as MapObject;

describe('écritures du parchemin', () => {
  it('ne déplace rien sur la carte des parties en cours', async () => {
    const { lieux, pays, notes } = ecritures(await construireMonde('4.0.0-forez', 12345));
    expect(Object.fromEntries(lieux.map((l) => [l.texte, [l.x, l.y, l.corps, l.signe]]))).toEqual({
      Arconsat: [51, 11, 2.1, 'ville'],
      Chabreloche: [40, 21, 2.4, 'ville'],
      'Le Lac': [49, 42, 2.6, 'lac'],
      Cervières: [94, 52, 2.3, 'ville'],
      Viscomtat: [26, 73, 2.1, 'ville'],
      Noirétable: [89, 84, 2.1, 'ville'],
      'Notre-Dame de l’Hermitage': [55, 111, 1.5, 'croix'],
      'Vollore-Montagne': [24, 117, 1.7, 'hameau'],
      'La Renaudie': [58, 167, 2.1, 'ville'],
    });
    expect([pays.length, notes.length]).toEqual([6, 13]);
    expect(notes.find((n) => n.texte.includes('Anastasia'))).toMatchObject({ x: 90, y: 66 });
  });

  it('sur un pays plus vaste, nomme les lieux de la partie et n’écrit pas dessus', () => {
    const objects = [lieuDit('T_arconsat', 'Arconsat', 93, 97, 'ville'), lieuDit('T_nouveau', "L'Ailleurs", 40, 200)];
    const { lieux, pays, notes } = ecritures({ cols: 160, rows: 262, objects } as unknown as WorldMap);
    expect(lieux.map((l) => [l.texte, l.signe])).toEqual([['Arconsat', 'ville'], ['L’Ailleurs', 'hameau']]);
    expect(pays.length).toBeGreaterThan(6);
    expect(notes.length).toBeGreaterThan(13);
    /* « BOIS NOIRS » tombait sur la ville : il s'est écarté */
    expect(Math.abs(pays.find((p) => p.texte === 'BOIS NOIRS')!.y - 97)).toBeGreaterThan(3);
    for (const n of [...pays, ...notes]) expect(n.x > 0 && n.y > 0 && n.x < 160 && n.y < 262).toBe(true);
  });
});
