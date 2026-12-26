import { describe, expect, it } from 'vitest';
import { HEROES } from './heroes.js';
import { COUSINS, provocation, replique, voixDe, type Occasion } from './repliques.js';

const OCCASIONS: Occasion[] = ['salut', 'marche', 'victoire', 'defaite', 'tresor', 'niveau', 'fatigue', 'defi'];

describe('la voix des cousins', () => {
  it('les douze cousins existent et ont tous leur propre voix', () => {
    expect(COUSINS).toHaveLength(12);
    for (const c of COUSINS) {
      expect(HEROES[c], c).toBeTruthy();
      expect(HEROES[c]!.devise, c).toBeTruthy();
      expect(voixDe(c), c).not.toBe(voixDe('georges'));
    }
  });
  it('chaque réplique tient dans une bulle et n’appartient qu’à un héros', () => {
    const vues = new Map<string, string>();
    for (const h of [...COUSINS, 'georges']) {
      for (const o of OCCASIONS) {
        for (const t of voixDe(h)[o]) {
          expect(t.length, t).toBeLessThanOrEqual(84);
          expect(vues.get(t) ?? h, t).toBe(h);
          vues.set(t, h);
        }
      }
    }
    expect(vues.size).toBeGreaterThan(200);
  });
  it('on ne provoque que des gens qui existent, et jamais soi-même', () => {
    for (const h of COUSINS) for (const r of Object.keys(voixDe(h).contre ?? {})) {
      expect(COUSINS, `${h} contre ${r}`).toContain(r);
      expect(r).not.toBe(h);
    }
    expect(provocation('paul', 'thibaut')).toContain('Thibaut');
    expect(provocation('paul', null)).toBe(voixDe('paul').defi[0]);
    expect(replique('paul', 'salut', -7)).toBeTruthy();
  });
});
