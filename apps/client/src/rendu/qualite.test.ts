import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choisirQualite, qualiteAutomatique, qualiteChoisie, retenirTropLourd } from './qualite.js';

const gl = { getExtension: () => null, getParameter: () => 'Apple GPU', RENDERER: 0 } as unknown as WebGL2RenderingContext;
const telephone = (width: number, height: number, userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'): void => {
  vi.stubGlobal('screen', { width, height });
  vi.stubGlobal('navigator', { userAgent });
};

describe('le niveau d’image d’un téléphone', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('location', { search: '' });
  });

  it('est haut sur un iPhone récent, tenu droit ou couché, et moyen sur les autres', () => {
    for (const [l, h] of [[393, 852], [874, 402], [430, 932], [440, 956]] as const) {
      telephone(l, h);
      expect(qualiteAutomatique(gl)).toBe('haut');
    }
    telephone(390, 844);
    expect(qualiteAutomatique(gl)).toBe('moyen');
    telephone(393, 852, 'Mozilla/5.0 (Linux; Android 15; Pixel 8)');
    expect(qualiteAutomatique(gl)).toBe('moyen');
  });

  it('reste moyen une fois le niveau haut jugé trop lourd, jusqu’à ce que le joueur redemande « Automatique »', () => {
    telephone(393, 852);
    retenirTropLourd();
    expect(qualiteAutomatique(gl)).toBe('moyen');
    choisirQualite('haut');
    expect(qualiteChoisie()).toBe('haut');
    choisirQualite(null);
    expect(qualiteChoisie()).toBe(null);
    expect(qualiteAutomatique(gl)).toBe('haut');
  });
});
