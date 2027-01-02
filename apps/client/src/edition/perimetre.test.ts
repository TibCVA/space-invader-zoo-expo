import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ARTIFACTS, BUILDINGS, CREATURES, HEROES } from '@auvergne/content';
import type { FactionId } from '@auvergne/engine';

/* l'édition se lit au chargement du module : on la pose, puis on charge */
let e: typeof import('./index.js');
let m: typeof import('../jeu/maison.js');
beforeAll(async () => {
  vi.stubEnv('VITE_EDITION', 'publique');
  vi.resetModules();
  [e, m] = [await import('./index.js'), await import('../jeu/maison.js')];
});

describe('ce que la démo retient', () => {
  it('mille tirages de rivaux, et jamais un clan gardé pour plus tard', () => {
    expect(e.PUBLIQUE).toBe(true);
    for (let de = 0; de < 1000; de++) {
      const pris: { f: FactionId; h: string }[] = [{ f: 'granit', h: 'thomas' }];
      for (let i = 0; i < 2; i++) {
        const f = m.clanLibre(pris.map((p) => p.f), de + i);
        const h = m.herosLibre(f, pris.map((p) => p.h), de + 5 * i);
        expect(e.clanOuvert(f), f).toBe(true);
        expect(e.herosOuvert(HEROES[h]!), h).toBe(true);
        pris.push({ f, h });
      }
    }
  });

  it('le codex montre ce qu’on rencontre, et rien de la grande guerre', () => {
    const creatures = Object.values(CREATURES).filter(e.creatureOuverte);
    expect(creatures).toHaveLength(28);
    expect(creatures.some((c) => c.faction === 'fades')).toBe(false);
    expect(Object.values(HEROES).filter(e.herosOuvert).some((h) => h.faction === 'fades')).toBe(false);
    expect(Object.values(BUILDINGS).filter(e.batimentOuvert)).toHaveLength(56);
    expect(Object.values(ARTIFACTS).filter(e.objetOuvert).length).toBeLessThan(Object.values(ARTIFACTS).length);
  });

  it('une partie de la version complète ne s’ouvre pas, même trafiquée', () => {
    const base = { seed: 1, mapVersion: '9.0.0-soiree', contentVersion: 'x', duration: 'eclair', victory: 'conquerant', players: [{ id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thomas' }, { id: 'P2', name: 'B', faction: 'ermitage', kind: 'ia', aiProfile: 'prudent', start: 'arconsat', hero: 'alice' }] } as unknown as Parameters<typeof e.partieOuverte>[0];
    expect(e.partieOuverte(base)).toBe(true);
    expect(e.partieOuverte({ ...base, mapVersion: '8.0.0-dessous' })).toBe(false);
    expect(e.partieOuverte({ ...base, victory: 'couronne' })).toBe(false);
    expect(e.partieOuverte({ ...base, players: base.players.map((p) => ({ ...p, faction: 'fades' as const })) })).toBe(false);
    expect(e.partieOuverte({ ...base, players: base.players.map((p) => ({ ...p, aiProfile: 'expert' as const })) })).toBe(false);
  });
});
