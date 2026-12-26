import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RENCONTRES } from './rencontres.js';

const racine = ['apps/client/public', 'apps/jeu/public'].map((d) => fileURLToPath(new URL(`../../../${d}`, import.meta.url))).find((d) => existsSync(d) && readdirSync(d).length)!;

describe('les rencontres de la route', () => {
  it('sont nombreuses, distinctes, et leurs images existent', () => {
    expect(RENCONTRES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(RENCONTRES.map((r) => r.id)).size).toBe(RENCONTRES.length);
    for (const r of RENCONTRES) expect(existsSync(racine + r.image), r.image).toBe(true);
  });
  it('laissent toujours une réponse gratuite, et chaque issue raconte quelque chose', () => {
    for (const r of RENCONTRES) {
      expect(r.choix.length).toBeGreaterThanOrEqual(2);
      expect(r.choix.some((c) => !c.prix), r.id).toBe(true);
      for (const c of r.choix) for (const i of c.issues) {
        expect(i.poids).toBeGreaterThan(0);
        expect(i.texte.length).toBeGreaterThan(15);
        expect(Object.keys(i.effet ?? {}).length, `${r.id} : ${c.texte}`).toBeGreaterThan(0);
      }
    }
  });
});
