/** Chaque créature et chaque héros monté a son dessin, son relief, et des pieds qui tombent juste. */
import { CREATURE_LIST } from '@auvergne/content';
import { describe, expect, it } from 'vitest';
import { ANATOMIES } from './anatomie.js';
import { pleins } from './figurine.js';
import { plat } from './modeles.js';

const IMAGES = Object.keys(import.meta.glob('../../public/img/creatures/**/*.webp')).join();
const NOMS = [...CREATURE_LIST.map((c) => c.id), 'heros_ermitage'];

describe('les figures peintes', () => {
  it.each(NOMS)('%s : dessin, relief et mesures', (nom) => {
    expect(IMAGES).toContain(`/creatures/${nom}.webp`);
    expect(IMAGES).toContain(`/creatures/relief/${nom}.webp`);
    const a = ANATOMIES[nom]!;
    expect(a.haut).toBeGreaterThan(0.5);
    /* l'ombre de contact et la foulée comptent dessus : le pied sous la hanche, dans la toile */
    for (const [, hy, px, py, l] of a.membres) {
      expect(py).toBeLessThan(hy);
      expect(py).toBeGreaterThan(0);
      expect(Math.abs(px)).toBeLessThan(0.5);
      expect(l).toBeGreaterThan(0.01);
    }
  });

  it('sans son relief, une figure perd son contour, elle ne devient pas un carré noir', () => {
    /* bleu : l'étoffe ; alpha : le champ de contour, qui encre toute la toile s'il est plein */
    expect([...(plat().image.data as Uint8Array)].slice(2)).toEqual([0, 0]);
  });

  it('le doigt posé entre les jambes touche la troupe, posé sous l’aile il touche le sol', () => {
    const [aile, corps, vide] = [2, 10, 0];
    const p = new Uint8Array(400);
    p[5 * 20 + aile] = p[5 * 20 + corps] = 1;
    pleins(p, 20);
    expect(p[15 * 20 + corps]).toBe(1);
    expect(p[15 * 20 + aile]).toBe(vide);
    expect(p[2 * 20 + corps]).toBe(vide);
  });
});
