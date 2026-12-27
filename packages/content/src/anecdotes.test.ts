import { describe, expect, it } from 'vitest';
import { ANECDOTE_TREVE, ANECDOTES, anecdoteDe } from './anecdotes.js';
import { VILLAGES } from './villages.js';

describe('anecdotes', () => {
  it('ont toutes une source, et une adresse quand elles se disent vraies', () => {
    for (const a of [...ANECDOTES, ANECDOTE_TREVE]) {
      expect(a.source.length, a.titre).toBeGreaterThan(3);
      if (!a.invente) expect(a.url, a.titre).toMatch(/^https:\/\//);
      expect(a.texte.length, a.titre).toBeLessThan(290);
    }
  });
  it('couvrent toutes les cités et le nom le plus précis l’emporte', () => {
    /* Cornillon et le Châtelard n'ont pas d'histoire à eux qu'on ait pu vérifier : ils se taisent plutôt que d'emprunter celle du voisin */
    for (const v of VILLAGES) expect(anecdoteDe(v.name) === null, v.name).toBe(/Cornillon|Châtelard/.test(v.name));
    expect(anecdoteDe('Le Vieux Chêne de Cervières')?.invente).toBe(true);
    expect(anecdoteDe('Doléance de Cervières')?.titre).toContain('grenades');
  });
});
