import { buildSiegeField, townFortification, type CombatState } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it } from 'vitest';
import { DEFENSES } from '../cite/plan.js';
import { rangAssiege } from '../combat/murs.js';
import fiches from '../rendu/batis.json';
import { difference } from './chantier.js';
import { aspectDe, bourg, cite, defenseDe } from './cites.js';

const F = ['granit', 'ermitage', 'fades'] as const;
const PORTES = { granit: 'granit_porte_farges', ermitage: 'ermitage_mur_racines', fades: 'fades_porte_eau' } as const;
const fiche = fiches as unknown as Record<string, { tri: number; boite: number[] }>;
const depart = (f: string): string[] => ['taverne', `${f}_demeure_1`, `${f}_demeure_2`];
const tout = (f: string): string[] => [...depart(f), ...DEFENSES, 'hotel_ville_1', 'hotel_ville_2', 'hotel_ville_3', `${f}_capitole`, `${f}_demeure_7`, 'guilde_1', 'guilde_5', 'marche'];
const triangles = (l: { pieces: { m: string }[] }): number => l.pieces.reduce((n, p) => n + fiche[p.m]!.tri, 0);

describe('les cités de la carte', () => {
  it('changent d’aspect à chaque niveau de défense et de logis, en ville comme au bourg', () => {
    for (const f of F)
      for (const faire of [cite, bourg]) {
        const vus = [0, 1, 2, 3, 4, 5].map((n) => aspectDe(faire(f, [...depart(f), ...DEFENSES.slice(0, n)])));
        vus.push(...[1, 2, 3].map((n) => aspectDe(faire(f, [...depart(f), `hotel_ville_${n}`]))));
        expect(new Set(vus).size).toBe(vus.length);
      }
    expect(aspectDe(cite('granit', tout('granit')))).not.toBe(aspectDe(cite('granit', tout('granit').filter((b) => !b.endsWith('capitole')))));
    expect(defenseDe(['palissade', 'rempart', 'tours'])).toBe(3);
  });

  it('ont en bataille le mur qu’elles montrent sur la carte', () => {
    bootstrapEngine();
    for (const f of F)
      for (const bati of [...DEFENSES.map((_, i) => DEFENSES.slice(0, i + 1)), ['palissade', 'rempart', PORTES[f]]]) {
        const c = { obstacles: [] } as unknown as CombatState;
        buildSiegeField(c, { ...townFortification({ built: bati } as unknown as Parameters<typeof townFortification>[0]), faction: f });
        expect(rangAssiege(c.obstacles), bati.join()).toBe(defenseDe(bati));
      }
  });

  it('au plus haut rang, ne coûtent pas un tiers de plus que l’ancien château unique (30 222 triangles)', () => {
    for (const f of F) expect(triangles(cite(f, tout(f)))).toBeLessThan(30222 * (4 / 3));
  });

  it('restent dans leur place : le héros s’arrête devant les murs, pas dedans', () => {
    for (const f of F)
      for (const [l, large, devant] of [[cite(f, tout(f)), 1.95, 1.75], [bourg(f, tout(f)), 1.35, 1.25]] as const)
        for (const p of l.pieces) {
          const [x0, , z0, x1, , z1] = fiche[p.m]!.boite as [number, number, number, number, number, number];
          const k = p.t / Math.max(x1 - x0, z1 - z0);
          /* les maisons tournent sur elles-mêmes ; l'enceinte et le logis regardent toujours devant (sur les côtés, les flammes des tours flottent un peu au-delà) */
          if (p.r) continue;
          expect(Math.max(-x0, x1) * k + Math.abs(p.x ?? 0), p.m).toBeLessThan(large);
          expect(z1 * k + (p.z ?? 0), p.m).toBeLessThan(devant);
        }
    /* au premier jour, il attend juste devant la porte, à 1,5 du centre : la barbacane ne doit pas lui passer devant */
    const barbacane = cite('granit', DEFENSES).pieces.find((p) => p.m === 'granit-enceinte-5')!;
    const b = fiche[barbacane.m]!.boite as [number, number, number, number, number, number];
    expect((b[5] * barbacane.t) / Math.max(b[3] - b[0], b[5] - b[2])).toBeLessThan(1.6);
  });

  it('ne lèvent que ce qui est nouveau : les tours montent, le rempart ne bouge pas', () => {
    const [avant, apres] = [cite('granit', DEFENSES.slice(0, 2)), cite('granit', DEFENSES.slice(0, 3))].map((l) => l.pieces) as [ReturnType<typeof cite>['pieces'], ReturnType<typeof cite>['pieces']];
    const d = difference(avant, apres);
    expect(d.neuf.map((p) => p.m)).toEqual(['granit-enceinte-3']);
    expect(d.vieux).toEqual([]);
    expect(difference(cite('granit', DEFENSES.slice(0, 1)).pieces, avant).vieux.map((p) => p.m)).toEqual(['granit-enceinte-1']);
  });
});
