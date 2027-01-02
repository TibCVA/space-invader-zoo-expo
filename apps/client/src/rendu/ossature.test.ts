// @ts-expect-error `node:fs` n'est pas dans les types du client : ce test tourne sous Node.
import { readFileSync } from 'node:fs';
// @ts-expect-error `node:zlib` non plus.
import { gunzipSync } from 'node:zlib';
import { HERO_LIST } from '@auvergne/content';
import { describe, expect, it } from 'vitest';
import { colonnes } from './batisse.js';
import { MONTE, RELEVES } from './cavalier.js';
import { OS_MAX } from './creature.js';
import { mouvoir, relever } from './mouvements.js';
import { dresser, tenir } from './ossature.js';
import { Squelette } from './squelette.js';

const PUBLIC = new URL('../../public/', import.meta.url);

/** Les points de la forme d'un héros, et la part d'étoffe de chacun. */
function forme(nom: string): { pos: Float32Array; etoffe: Uint8Array } {
  const b = gunzipSync(readFileSync(new URL(`modeles/${nom}.bin`, PUBLIC)));
  const c = colonnes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  const pos = new Float32Array(c.ns * 3);
  for (let k = 0; k < 3; k++) c.colonne(c.ns, (i, v) => (pos[i * 3 + k] = (v / 32767) * c.q));
  return { pos, etoffe: new Uint8Array(c.ns) };
}

describe('les cavaliers articulés', () => {
  it('chaque héros a ses articulations', () => {
    for (const h of HERO_LIST) expect(RELEVES[`heros_${h.id}`], h.id).toBeDefined();
  });

  it.each(Object.entries(RELEVES))('%s : quatre pattes qui portent, un corps qui bouge sans se disloquer', (nom, r) => {
    const o = dresser(r!);
    expect(o.os.length).toBeLessThanOrEqual(OS_MAX);
    const s = new Squelette(o.os, 0, () => null);
    const c = relever(s, MONTE, o.sol);
    expect(c.pieds.map((p) => p.nom).sort()).toHaveLength(4);

    const { pos, etoffe } = forme(nom);
    const t = tenir(pos, (i) => etoffe[i]!, [], o);
    for (let i = 0; i < t.parts.length; i += 4) {
      expect(t.parts[i]! + t.parts[i + 1]! + t.parts[i + 2]! + t.parts[i + 3]!).toBe(255);
      expect(Math.max(t.os[i]!, t.os[i + 1]!, t.os[i + 2]!, t.os[i + 3]!)).toBeLessThan(o.os.length);
    }

    /* au repos puis au galop : chaque point reste près de là où le dessin l'a mis, et le galop se voit */
    const ecarts = [0, 1].map((marche) => {
      let pire = 0;
      for (let k = 0; k < 8; k++) {
        mouvoir(c, MONTE, { t: 3, marche, phase: k * 0.8, loisir: 0, geste: null, k: 0 });
        s.poser(1 / 60);
        for (const v of s.sortie.subarray(0, s.n * 12)) expect(Number.isFinite(v)).toBe(true);
        for (let i = 0; i < pos.length / 3; i += 37) {
          const q = [0, 0, 0];
          for (let b = 0; b < 4; b++) {
            const [m, p] = [t.os[i * 4 + b]! * 12, t.parts[i * 4 + b]! / 255];
            for (let l = 0; l < 3; l++) q[l]! += p * (s.sortie[m + l * 4]! * pos[i * 3]! + s.sortie[m + l * 4 + 1]! * pos[i * 3 + 1]! + s.sortie[m + l * 4 + 2]! * pos[i * 3 + 2]! + s.sortie[m + l * 4 + 3]!);
          }
          pire = Math.max(pire, Math.hypot(q[0]! - pos[i * 3]!, q[1]! - pos[i * 3 + 1]!, q[2]! - pos[i * 3 + 2]!));
        }
      }
      return pire;
    });
    expect(ecarts[0]).toBeLessThan(0.5);
    expect(ecarts[1]).toBeGreaterThan(0.08);
    expect(ecarts[1]).toBeLessThan(0.75);
  });
});
