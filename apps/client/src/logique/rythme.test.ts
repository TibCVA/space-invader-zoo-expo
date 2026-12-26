import { describe, expect, it } from 'vitest';
import { allure, dureeMarche, dureeTroupe } from './rythme.js';

describe('le rythme', () => {
  it('sur la carte : un pas se voit, une journée entière ne s’attend pas', () => {
    expect(dureeMarche(1)).toBeGreaterThan(0.3);
    expect(dureeMarche(3)).toBeGreaterThan(0.85);
    expect(dureeMarche(3)).toBeLessThan(1.2);
    /* une journée de marche ordinaire : 15 à 24 cases */
    expect(dureeMarche(15)).toBeLessThan(4);
    expect(dureeMarche(24)).toBeLessThan(5.5);
  });
  it('sur la carte : jamais plus vite que Heroes III', () => {
    for (let n = 1; n < 40; n++) expect(dureeMarche(n) / n).toBeGreaterThanOrEqual(0.15);
  });
  it('en bataille : entre l’allure lente (0,5 s) et moyenne (0,25 s) de Heroes III', () => {
    for (let n = 1; n <= 12; n++) {
      expect(dureeTroupe(n) / n).toBeGreaterThan(0.25);
      expect(dureeTroupe(n) / n).toBeLessThan(0.55);
    }
    expect(dureeTroupe(12)).toBeLessThan(3.6);
    expect(dureeTroupe(8, true)).toBeLessThan(dureeTroupe(8));
  });
  it('l’allure est continue, croissante et arrive juste', () => {
    for (const n of [1, 2, 5, 20]) {
      let av = 0;
      for (let k = 0; k <= 200; k++) {
        const v = allure(k / 200, n);
        expect(v).toBeGreaterThanOrEqual(av - 1e-9);
        expect(v - av).toBeLessThan(0.02);
        av = v;
      }
      expect(av).toBe(1);
    }
  });
});
