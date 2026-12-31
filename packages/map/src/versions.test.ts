/** Six cartes cohabitent : chacune se bâtit à sa taille, et une partie retrouve toujours la sienne. */
import { describe, expect, it } from 'vitest';
import { MAP_VERSION, buildWorld } from './build.js';
import { CARTES, CARTE_DE_SOIREE, CARTE_DU_JOUR, carteConnue, construireMonde } from './versions.js';

describe('les cartes connues', () => {
  it('la carte du jour en fait partie, comme celle des parties en cours', () => {
    expect(carteConnue(CARTE_DU_JOUR)).toBe(true);
    expect(carteConnue(MAP_VERSION)).toBe(true);
    expect(carteConnue(CARTE_DE_SOIREE)).toBe(true);
    expect(carteConnue('1.0.0-forez')).toBe(false);
  });

  it('l’ancienne reste au bit près ce qu’elle était', async () => {
    const { version, ...monde } = await construireMonde(MAP_VERSION, 7);
    expect(version).toBe(MAP_VERSION);
    expect(monde).toEqual(buildWorld(7));
  });

  it('chacune annonce sa version, la grande a deux fois la surface de la première, la soirée moins de la moitié, et le dessous en ajoute la moitié à la grande', async () => {
    const [petite, grande, soiree, profonde, ...aerees] = await Promise.all(CARTES.map((c) => construireMonde(c.version, 7)));
    expect([petite, grande, soiree, profonde, ...aerees].map((m) => m!.version)).toEqual(CARTES.map((c) => c.version));
    expect((grande!.cols * grande!.rows) / (petite!.cols * petite!.rows)).toBeCloseTo(2, 1);
    expect((soiree!.cols * soiree!.rows) / (petite!.cols * petite!.rows)).toBeLessThan(0.5);
    expect((profonde!.rows - profonde!.dessous!) / grande!.rows).toBeCloseTo(0.5, 2);
    expect(aerees.map((m) => [m.cols, m.rows])).toEqual([profonde, soiree].map((m) => [m!.cols, m!.rows]));
    for (const m of [petite, grande, soiree, profonde, ...aerees]) expect(m!.terrain).toHaveLength(m!.cols * m!.rows);
  });

  it('une carte oubliée le dit', async () => {
    await expect(construireMonde('1.0.0-forez', 7)).rejects.toThrow('Carte inconnue');
  });
});
