/** Les gardiens de la carte : la bonne force au bon endroit, et un butin à la hauteur. */
import { beforeAll, describe, expect, it } from 'vitest';
import { START_KEYS, START_POSITIONS, TIER_POWER, buildWorld } from '@auvergne/map';
import { CREATURE_LIST, heroesOf } from '@auvergne/content';
import type { MapObject } from '@auvergne/engine';
import { bootstrapEngine } from './index.js';

const force = (o: MapObject): number => (o.guard ?? []).reduce((t, s) => t + TIER_POWER[Number(s.creature.slice(-1))]! * s.count, 0);

describe('gardiens', () => {
  beforeAll(() => void bootstrapEngine());

  it('le barème du semeur parle la même unité que les armées', () => {
    for (let rang = 1; rang <= 7; rang++) {
      const p = CREATURE_LIST.filter((c) => c.tier === rang && c.faction !== 'neutre' && !c.id.endsWith('_up')).map((c) => c.power);
      const moyenne = p.reduce((a, b) => a + b, 0) / p.length;
      expect(Math.abs(TIER_POWER[rang]! - moyenne) / moyenne, `rang ${rang}`).toBeLessThan(0.08);
    }
  });

  it('chaque départ trouve de quoi se battre sans se faire tuer', () => {
    const depart = Math.min(...['granit', 'ermitage'].map((f) => {
      const h = heroesOf(f as 'granit')[0]!;
      return h.start.army.reduce((t, s) => t + (CREATURE_LIST.find((c) => c.id === s.creature)?.power ?? 0) * s.count, 0);
    }));
    for (const graine of [7, 20250816, 987654]) {
      const w = buildWorld(graine);
      for (const k of START_KEYS) {
        const at = START_POSITIONS[k].at;
        const proches = w.objects.filter((o) => o.guard?.length && Math.max(Math.abs(o.at.col - at.col), Math.abs(o.at.row - at.row)) <= 16);
        const prenables = proches.filter((o) => force(o) <= depart * 0.8);
        expect(prenables.length, `${k}, graine ${graine} : ${proches.map(force).join(' ')}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('une créature de haut rang garde toujours un lieu qui compte', () => {
    for (const o of buildWorld(20250816).objects) {
      const rang = Math.max(0, ...(o.guard ?? []).map((s) => Number(s.creature.slice(-1))));
      if (rang < 6) continue;
      expect(['sceau', 'artefact', 'maison_tresor', 'garde', 'mine', 'banque', 'village', 'demeure', 'quete'], o.uid).toContain(o.kind);
    }
  });
});
