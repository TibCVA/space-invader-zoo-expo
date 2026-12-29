/** Chaque créature et chaque héros monté a son dessin, son relief, et des pieds qui tombent juste. */
import { CREATURE_LIST } from '@auvergne/content';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ANATOMIES } from './anatomie.js';
import { Assise } from './assise.js';
import { pleins, type Figurine } from './figurine.js';
import { plat } from './modeles.js';

const IMAGES = Object.keys(import.meta.glob('../../public/img/creatures/**/*.webp')).join();
const NOMS = [...CREATURE_LIST.map((c) => c.id), 'heros_ermitage'];

describe('les figures peintes', () => {
  it.each(NOMS)('%s : dessin, relief et mesures', (nom) => {
    expect(IMAGES).toContain(`/creatures/${nom}.webp`);
    expect(IMAGES).toContain(`/creatures/relief/${nom}.webp`);
    const a = ANATOMIES[nom]!;
    expect(a.haut).toBeGreaterThan(0.45);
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

  it('à flanc de colline, la monture se couche sur la pente ; le fantassin reste d’aplomb', () => {
    const pose = (pattes: number): number => {
      const f = { groupe: new THREE.Group(), sens: 1, hauteur: 1, pente: 0, pieds: () => [-0.4, 0.4, -0.2, 0.2].slice(0, pattes).map((x) => [x, 0, 0.1]) };
      new Assise((x) => x * 0.1).poser(f as unknown as Figurine, new THREE.Group(), 0, 0.7);
      return f.pente;
    };
    expect(pose(4)).toBeCloseTo(Math.atan(0.1), 3);
    expect(pose(2)).toBe(0);
  });
});
