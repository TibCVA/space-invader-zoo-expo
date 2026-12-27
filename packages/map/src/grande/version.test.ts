/**
 * Verrou, pas mesure : une partie sauvegardée ne garde que sa graine et rebâtit son monde. Si ce test rougit, le
 * semeur a changé le sol sous des parties en cours : dès que des parties se jouent sur cette carte, on monte le
 * MAJEUR de `MAP_VERSION` et on garde l'ancienne dans `versions.ts` avant de relever l'empreinte.
 */
import { describe, expect, it } from 'vitest';
import { MAP_VERSION, buildWorld } from './index.js';

/** FNV-1a sur 32 bits. */
function empreinte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** Ce qui casserait une partie : nature, place et identifiant de chaque lieu, et le terrain entier. */
function signature(graine: number): string {
  const w = buildWorld(graine);
  return empreinte([`${w.cols}x${w.rows}`, ...w.objects.map((o) => `${o.uid}|${o.kind}|${o.at.col},${o.at.row}`), w.terrain.join('')].join(';'));
}

describe('grande carte : la version verrouille le monde semé', () => {
  it('garde la même empreinte tant que la version ne change pas', () => {
    expect(MAP_VERSION).toBe('5.0.0-forez');
    expect([20250816, 7, 42].map(signature)).toEqual(['db5a79dd', 'b5129203', 'eda767d4']);
  });
});
