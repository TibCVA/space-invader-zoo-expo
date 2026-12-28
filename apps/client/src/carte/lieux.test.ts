import { describe, expect, it } from 'vitest';
import { buildWorld } from '@auvergne/map';
import type { MapObject } from '@auvergne/engine';
import { dessin } from '../rendu/modeles.js';
import fiches from '../rendu/batis.json';
import { lieu } from './lieux.js';

const dessins = new Set(Object.keys(import.meta.glob('../../public/img/**/*.webp')).map((c) => c.replace('../../public', '')));

/** Les morceaux de cité n'existent qu'en volume : aucune peinture ne montre une enceinte vue d'en haut. */
const EN_VOLUME = /^cite-|-enceinte-|-repaire$/;

describe('les lieux de la carte', () => {
  it('ont tous leur dessin et leur relief', () => {
    const perdus = new Set<string>();
    for (const graine of [1, 7, 20250816])
      for (const o of buildWorld(graine).objects as unknown as MapObject[])
        for (const f of ['granit', 'ermitage'] as const)
          for (const { m } of lieu(o, f).pieces.filter((p) => !EN_VOLUME.test(p.m)))
            for (const url of [dessin(m), dessin(m).replace(/([^/]+)$/, 'relief/$1')]) if (!dessins.has(url)) perdus.add(`${o.kind} : ${url}`);
    expect([...perdus]).toEqual([]);
  });

  it('ne se confondent pas : deux genres de lieux n’ont jamais la même allure', () => {
    const genres = new Map<string, string>();
    const confondus = new Set<string>();
    for (const o of buildWorld(7).objects as unknown as MapObject[]) {
      if (o.kind === 'garde') continue;
      const allure = lieu(o, 'granit').pieces.map((p) => p.m).sort().join();
      const autre = genres.get(allure);
      if (autre && autre !== o.kind) confondus.add(`${autre} = ${o.kind}`);
      genres.set(allure, o.kind);
    }
    expect([...confondus]).toEqual([]);
  });

  it('existent en volume, pièces articulées comprises', () => {
    const fichiers = new Set(Object.keys(import.meta.glob('../../public/modeles/*.bin')).map((c) => c.replace(/^.*\/|\.bin$/g, '')));
    const connus = fiches as unknown as Record<string, { mobiles?: [string, ...unknown[]][] }>;
    const perdus = new Set<string>();
    for (const [nom, f] of Object.entries(connus)) for (const n of [nom, ...(f.mobiles ?? []).map((m) => m[0])]) if (!connus[n] || !fichiers.has(n)) perdus.add(n);
    for (const o of buildWorld(7).objects as unknown as MapObject[]) for (const f of ['granit', 'ermitage'] as const) for (const { m } of lieu(o, f).pieces) if (!connus[m] && !/^fougere/.test(m)) perdus.add(m);
    expect([...perdus]).toEqual([]);
  });
});
