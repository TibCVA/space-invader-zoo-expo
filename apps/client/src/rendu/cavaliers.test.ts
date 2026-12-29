// @ts-expect-error `node:fs` n'est pas dans les types du client : ce test tourne sous Node.
import { readFileSync } from 'node:fs';
// @ts-expect-error `node:zlib` non plus.
import { crc32, gunzipSync } from 'node:zlib';
import { HERO_LIST } from '@auvergne/content';
import { describe, expect, it } from 'vitest';
import { ANATOMIES } from './anatomie.js';
import { colonnes } from './batisse.js';
import { FICHES } from './cavalier.js';

const PUBLIC = new URL('../../public/', import.meta.url);

describe('les cavaliers en volume', () => {
  it('chaque héros des deux clans du dessus a le sien', () => {
    const heros = HERO_LIST.filter((h) => h.faction !== 'fades');
    expect(heros.length).toBe(21);
    for (const h of heros) expect(FICHES[`heros_${h.id}`], h.id).toBeDefined();
  });

  it.each(Object.entries(FICHES))('%s : le fichier est le bon, léger, et ses pattes sont repérées', (nom, f) => {
    const o = readFileSync(new URL(`modeles/${nom}.bin`, PUBLIC));
    expect(crc32(o).toString(16).padStart(8, '0')).toBe(f!.v);
    expect(o.length).toBeLessThan(220 * 1024);
    expect(f!.tri).toBeLessThan(13000);
    expect(f!.membres.length).toBe(ANATOMIES[nom]!.membres.length);
    /* les sabots sont près du sol, sous la hanche, et la monture tourne autour du milieu de ses appuis */
    for (const [, hy, , , py] of f!.membres) {
      expect(py).toBeLessThan(hy);
      expect(py).toBeLessThan(0.32);
    }
    const b = gunzipSync(o);
    const c = colonnes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    let [bas, haut] = [9, -9];
    c.colonne(c.ns, () => undefined);
    c.colonne(c.ns, (_, v) => ([bas, haut] = [Math.min(bas, (v / 32767) * c.q), Math.max(haut, (v / 32767) * c.q)]));
    expect(bas).toBeGreaterThan(-0.12);
    expect(bas).toBeLessThan(0.03);
    expect(haut).toBeGreaterThan(0.6);
    expect(haut).toBeLessThan(1.1);
  });
});
