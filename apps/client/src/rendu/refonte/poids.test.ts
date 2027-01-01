// @ts-expect-error Node est réservé aux tests.
import { existsSync, readFileSync } from 'node:fs';
// @ts-expect-error Node est réservé aux tests.
import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import fiches from '../batis.json';
import reprises from './coulisses-reprises.json';
import { cheminPierre } from './reprises.js';

const lire = (chemin: string) => readFileSync(new URL(`../../../public/modeles/refonte/${chemin}.bin`, import.meta.url));
const la = (chemin: string): boolean => existsSync(new URL(`../../../public/modeles/refonte/${chemin}.bin`, import.meta.url));

it('pèse les fichiers vraiment demandés par la variante', () => {
  const chemins = new Set(Object.keys(fiches).flatMap((nom) => [cheminPierre(nom), cheminPierre('bati/' + nom)]).filter((c) => la(c)));
  const octets = [...chemins].reduce((n, c) => n + lire(c).length, 0);
  expect(chemins.size).toBeGreaterThan(80);
  expect(octets).toBeLessThan(2_700_000);
});

it('ne masque des faces que sur les tirages repris qui ont été relevés', () => {
  const noms = Object.keys(reprises) as (keyof typeof reprises)[];
  expect(noms.length).toBeGreaterThan(0);
  for (const nom of noms) {
    const chemin = cheminPierre(nom === 'granit-enceinte-2' ? nom : 'bati/' + nom);
    expect(chemin).toBe('reprises/' + nom);
    const { v, relief } = reprises[nom];
    /* un volume complet n'a pas de relief à part : c'est lui que date le relevé */
    expect((crc32(lire(chemin)) as number).toString(16).padStart(8, '0')).toBe(relief || v);
  }
});

it('allège le Loup sans toucher à ses points', () => {
  const glb = readFileSync(new URL('../../../public/modeles/refonte/bois-noirs.glb', import.meta.url)) as Uint8Array;
  const vue = new DataView(glb.buffer, glb.byteOffset);
  const doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + vue.getUint32(12, true))));
  const { attributes, indices } = doc.meshes[0].primitives[0];
  const octets = lire('bois-noirs-leger') as Uint8Array;
  const leger = new Uint16Array(octets.slice().buffer);
  expect(leger.length % 3).toBe(0);
  expect(leger.length).toBeLessThan(doc.accessors[indices].count * 0.3);
  expect(leger.every((i) => i < doc.accessors[attributes.POSITION].count)).toBe(true);
});
