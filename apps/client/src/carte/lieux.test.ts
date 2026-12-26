import { describe, expect, it } from 'vitest';
import { buildWorld } from '@auvergne/map';
import type { MapObject } from '@auvergne/engine';
import { dessin } from '../rendu/modeles.js';
import { lieu } from './lieux.js';

const dessins = new Set(Object.keys(import.meta.glob('../../public/img/**/*.webp')).map((c) => c.replace('../../public', '')));

describe('les lieux de la carte', () => {
  it('ont tous leur dessin et leur relief', () => {
    const perdus = new Set<string>();
    for (const graine of [1, 7, 20250816])
      for (const o of buildWorld(graine).objects as unknown as MapObject[])
        for (const f of ['granit', 'ermitage'] as const)
          for (const { m } of lieu(o, f).pieces)
            for (const url of [dessin(m), dessin(m).replace(/([^/]+)$/, 'relief/$1')]) if (!dessins.has(url)) perdus.add(`${o.kind} : ${url}`);
    expect([...perdus]).toEqual([]);
  });
});
