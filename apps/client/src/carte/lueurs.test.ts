import { describe, expect, it } from 'vitest';
import type { MapObject } from '@auvergne/engine';
import { promesse } from './lueurs.js';

const o = (kind: MapObject['kind'], plus: Partial<MapObject> = {}): MapObject => ({ uid: 'o1', kind, at: { col: 1, row: 1 }, entrance: { col: 1, row: 1 }, footprint: [], owner: null, guard: null, spent: false, data: {}, ...plus }) as unknown as MapObject;

describe('ce qui scintille sur la carte', () => {
  it('dit par sa couleur ce qu’on peut en attendre', () => {
    expect(promesse(o('ressource'), 'P1', null)?.rang).toBe('ramasser');
    expect(promesse(o('auberge'), 'P1', null)?.rang).toBe('visiter');
    expect(promesse(o('garde'), 'P1', null)?.rang).toBe('combattre');
    expect(promesse(o('artefact'), 'P1', null)?.rang).toBe('merveille');
    expect(promesse(o('sceau'), 'P1', 'P2')?.rang).toBe('merveille');
  });

  it('s’éteint quand un lieu est vidé, et baisse d’un ton quand il est à nous', () => {
    expect(promesse(o('coffre', { spent: true }), 'P1', null)).toBeNull();
    expect(promesse(o('sceau'), 'P1', 'P1')).toEqual({ rang: 'visiter', force: 0.5 });
    expect(promesse(o('mine'), 'P1', 'P2')).toEqual({ rang: 'visiter', force: 1 });
  });
});
