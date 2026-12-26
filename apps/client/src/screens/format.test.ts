import { describe, expect, it } from 'vitest';
import { NBSP, tempsEcoule } from './format.js';

describe('tempsEcoule', () => {
  const dit = (minutes: number): string => tempsEcoule('2026-08-18T09:00:00.000Z', Date.parse('2026-08-18T09:00:00.000Z') + minutes * 60_000).replaceAll(NBSP, ' ');
  it('va de l’instant aux jours, en français', () => {
    expect([0, 1, 59, 60, 47 * 60 + 59, 48 * 60, 72 * 60].map(dit)).toEqual(['un instant', '1 minute', '59 minutes', '1 heure', '47 heures', '2 jours', '3 jours']);
  });
  it('ne montre jamais « NaN »', () => expect(tempsEcoule('')).toBe('un instant'));
});
