// @ts-expect-error Le client ne charge pas les types de Node. Seul Vitest lit les fichiers locaux.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { DUREES, type Geste } from '../figurine.js';
import { poser } from './gestes.js';

const figures = ['granit_t3', 'ermitage_t3', 'heros_paul'];
const lire = (nom: string) => new Uint8Array(readFileSync(new URL(`../../../public/modeles/refonte/${nom}`, import.meta.url)));
const texte = new TextDecoder();

async function volume(nom: string) {
  const octets = lire(nom + '.glb');
  const entete = new DataView(octets.buffer);
  expect(texte.decode(octets.subarray(0, 4))).toBe('glTF');
  expect(entete.getUint32(4, true)).toBe(2);
  expect(entete.getUint32(8, true)).toBe(octets.byteLength);
  const doc = JSON.parse(texte.decode(octets.subarray(20, 20 + entete.getUint32(12, true))));
  // La politique du serveur exclut les décodeurs WASM et les adresses blob:.
  expect(doc.images ?? []).toHaveLength(0);
  expect(doc.textures ?? []).toHaveLength(0);
  expect(doc.extensionsUsed ?? []).toHaveLength(0);
  expect(doc.extensionsRequired ?? []).toHaveLength(0);
  expect(doc.buffers).toHaveLength(1);
  expect(doc.buffers[0].uri).toBeUndefined();
  expect(doc.meshes).toHaveLength(1);
  expect(doc.meshes[0].primitives).toHaveLength(1);
  expect(doc.meshes[0].primitives[0].mode ?? 4).toBe(4);

  const { scene } = await new GLTFLoader().parseAsync(octets.buffer, '');
  const peau = scene.children.find((e) => e instanceof THREE.SkinnedMesh);
  if (!(peau instanceof THREE.SkinnedMesh)) throw new Error('Squelette absent de ' + nom);
  peau.add(peau.skeleton.bones[0]);
  return peau;
}

function verifierMaillage(nom: string, peau: THREE.SkinnedMesh): void {
  const { geometry: g, skeleton: s } = peau;
  const { position, uv, normal, skinIndex, skinWeight, _fini } = g.attributes;
  expect(position.count).toBeLessThan(65536);
  for (const [cle, taille] of Object.entries({ position: 3, normal: 3, uv: 2, color: 4, _fini: 4, skinIndex: 4, skinWeight: 4 })) {
    expect(g.attributes[cle].itemSize, cle).toBe(taille);
    expect(g.attributes[cle].count, cle).toBe(position.count);
    expect(g.attributes[cle].array.every(Number.isFinite), cle).toBe(true);
  }
  expect(g.index!.count % 3).toBe(0);
  expect(g.index!.count).toBeGreaterThan(0);
  expect(g.index!.array.every((i) => i >= 0 && i < position.count)).toBe(true);
  // Borne sur les figures seules, couleur et ombre. Le total se relève dans mesurer.mjs.
  expect((g.index!.count / 3) * 14 * 2).toBeLessThan(900_000);
  expect(s.bones[0].name).toBe('racine');
  expect(new Set(s.bones.map((b) => b.name)).size).toBe(s.bones.length);
  expect(s.boneInverses).toHaveLength(s.bones.length);
  expect(skinIndex.array.every((i) => i >= 0 && i < s.bones.length)).toBe(true);

  const appuis = new Set<string>(), finis = new Set<number>();
  const n = new THREE.Vector3(), poids = new THREE.Vector4();
  let livree = 0;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(n.fromBufferAttribute(normal, i).length() - 1) > 1e-4) throw new Error('Normale invalide au sommet ' + i);
    if ([uv.getX(i), uv.getY(i)].some((v) => v < 0 || v > 1)) throw new Error('Hors atlas au sommet ' + i);
    poids.set(skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i));
    if (Math.abs(poids.manhattanLength() - 1) > 1e-4) throw new Error('Poids incorrects au sommet ' + i);
    let j = 0;
    for (let k = 1; k < 4; k++) if (poids.getComponent(k) > poids.getComponent(j)) j = k;
    const os = s.bones[skinIndex.getComponent(i, j)];
    if (/^pied[1-4]$/.test(os.name)) appuis.add(os.name);
    finis.add(_fini.getX(i));
    if (_fini.getZ(i) > 0.5) livree++;
  }
  const pattes = nom === 'granit_t3' ? 2 : 4;
  expect(appuis.size).toBe(pattes);
  for (let i = 1; i <= pattes; i++) {
    const pied = s.getBoneByName('pied' + i)!;
    expect(pied.parent?.name).toBe('jambe' + i);
    expect(pied.parent?.parent?.name).toBe('cuisse' + i);
  }
  expect(finis.size).toBeGreaterThan(1);
  if (nom === 'heros_paul') {
    expect(livree).toBeGreaterThan(0);
    expect(livree).toBeLessThan(position.count);
  }
}

describe('les trois volumes livrés', () => {
  it('les figures et leur atlas partagé tiennent dans la marge de téléchargement', () => {
    const atlas = lire('encres.webp');
    expect(texte.decode(atlas.subarray(8, 12))).toBe('WEBP');
    expect(new DataView(atlas.buffer).getUint32(4, true) + 8).toBe(atlas.length);
    expect(figures.reduce((total, nom) => total + lire(nom + '.glb').byteLength, atlas.byteLength)).toBeLessThan(6_000_000);
  });

  it.each(figures)('%s se charge, marche, attaque, tombe au sol et se relève', async (nom) => {
    const peau = await volume(nom);
    verifierMaillage(nom, peau);
    // Une échelle et une altitude non unitaires révèlent un second passage du monde au repère du modèle.
    const parent = new THREE.Group();
    parent.add(peau);
    parent.position.set(8, 1.7, -4);
    parent.rotation.set(0.14, 1.3, 0.11);
    parent.scale.setScalar(1.35);
    parent.updateMatrixWorld(true);
    const jouer = (geste: Geste | null, k: number, phase = 0, marche = 0) => {
      poser(nom, peau, 0.8, phase, marche, geste, k);
      parent.updateMatrixWorld(true);
      const matrices = peau.skeleton.bones.flatMap((os) => os.matrixWorld.elements);
      expect(matrices.every(Number.isFinite), geste ?? 'marche').toBe(true);
      return matrices;
    };

    const repos = jouer(null, 0);
    expect(jouer(null, 0, Math.PI / 2, 1)).not.toEqual(jouer(null, 0, 3 * Math.PI / 2, 1));
    for (const geste of ['assaut', 'coup', 'joie', 'sort', 'tir'] as const) {
      const pose = jouer(geste, geste === 'coup' ? 0.25 : DUREES[geste][1]);
      if (geste === 'assaut' || (geste === 'tir' && nom === 'granit_t3')) expect(pose).not.toEqual(repos);
      jouer(geste, 1);
    }
    for (const k of [0.4, 0.75, 1]) {
      jouer('mort', k);
      peau.computeBoundingBox();
      expect(peau.boundingBox!.min.y).toBeCloseTo(0, 4);
    }
    const gisant = jouer('mort', 1);
    expect(jouer('releve', 0)).toEqual(gisant);
    expect(jouer('releve', 1)).toEqual(repos);
  });
});
