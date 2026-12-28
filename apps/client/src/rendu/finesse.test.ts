import { describe, expect, it } from 'vitest';
import { Finesse } from './finesse.js';

/** Joue `n` secondes sur une machine qui rend `ips(echelle)` ; rend les finesses traversées. */
const jouer = (f: Finesse, n: number, ips: (e: number) => number): number[] => {
  const vues = [f.echelle];
  for (let i = 0; i < n; i++) if (f.juger(ips(f.echelle))) vues.push(f.echelle);
  return vues;
};

describe('la finesse de l’image', () => {
  it('ne bouge pas quand tout va bien', () => {
    expect(jouer(new Finesse(), 60, () => 60)).toEqual([1]);
  });

  it('revient à pleine finesse quand le navigateur plafonne à 30, et n’y touche plus', () => {
    const f = new Finesse();
    expect(jouer(f, 120, () => 30)).toHaveLength(3);
    expect(f.echelle).toBe(1);
    /* fin de l'économie d'énergie : on vise de nouveau 60 */
    jouer(f, 5, () => 60);
    expect(f.plafond).toBe(60);
    expect(f.echelle).toBe(1);
  });

  it('baisse juste ce qu’il faut sur une machine lente, sans faire l’accordéon', () => {
    const f = new Finesse();
    const vues = jouer(f, 600, (e) => Math.min(60, 40 / (e * e)));
    expect(f.echelle).toBeLessThan(0.95);
    expect(f.echelle).toBeGreaterThanOrEqual(0.65);
    expect(vues.length).toBeLessThan(16);
  });

  it('reste au plancher, sans descendre plus bas, quand la machine est à bout', () => {
    const f = new Finesse();
    jouer(f, 30, (e) => 12 / (e * e));
    expect(f.echelle).toBe(0.65);
  });

  it('remonte après un passage difficile', () => {
    const f = new Finesse();
    jouer(f, 3, (e) => 35 / (e * e));
    expect(f.echelle).toBeLessThan(1);
    jouer(f, 80, () => 60);
    expect(f.echelle).toBe(1);
  });

  it('ne s’avoue essoufflée qu’après une longue peine, pas pour un mauvais moment', () => {
    const f = new Finesse();
    jouer(f, 5, () => 25);
    jouer(f, 200, () => 60);
    expect(f.essouffle).toBe(false);
    jouer(f, 25, (e) => 20 / (e * e));
    expect(f.essouffle).toBe(false);
    jouer(f, 10, (e) => 20 / (e * e));
    expect(f.essouffle).toBe(true);
  });
});
