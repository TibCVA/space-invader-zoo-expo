// @ts-expect-error Node est réservé aux tests.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { bibliotheque } from './pierres.js';
import { commencerVisite, habillerCite, livraison } from './pose.js';

const attendre = () => new Promise((f) => setTimeout(f, 0));
const images: ((heure?: number) => void)[] = [];
/** Une image du navigateur : tous les appels en attente, à la même heure. */
const passer = (heure: number) => images.splice(0).forEach((f) => f(heure));

function cite(noms: string[], portes: Record<string, () => void>) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry());
  const assembler = vi.fn(() => new THREE.Mesh(new THREE.BufferGeometry()));
  const recevoir = (nom: string) => livraison(nom, () => new Promise((f) => { portes[nom] = () => f(new THREE.BufferGeometry()); }));
  habillerCite(mesh, noms.map((m) => ({ p: { m }, g: new THREE.BufferGeometry() })), recevoir, assembler);
  return { mesh, assembler };
}

afterEach(() => {
  commencerVisite(false);
  images.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('ne refond qu’une cité par image quand une pièce commune arrive', async () => {
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => images.push(f));
  commencerVisite(true);
  const portes: Record<string, () => void> = {};
  const cites = [1, 2, 3].map(() => cite(['maison'], portes));
  portes['maison']!();
  await attendre();
  const faites = () => cites.reduce((n, c) => n + c.assembler.mock.calls.length, 0);
  for (const n of [1, 2, 3]) {
    passer(n * 16);
    expect(faites()).toBe(n);
  }
  expect(images).toHaveLength(0);
});

it('attend toutes les pièces d’une cité cachée, et la refond une seule fois', async () => {
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => images.push(f));
  commencerVisite(true);
  const portes: Record<string, () => void> = {};
  const scene = new THREE.Scene();
  const vue = cite(['tour', 'porche'], portes), cachee = cite(['tour', 'porche'], portes), revenue = cite(['tour', 'porche'], portes);
  scene.add(new THREE.Group().add(vue.mesh));
  const sousLaBrume = new THREE.Group().add(cachee.mesh), bientot = new THREE.Group().add(revenue.mesh);
  expect(sousLaBrume.parent).toBeNull();
  portes['tour']!();
  await attendre();
  for (const h of [16, 32, 48]) passer(h);
  expect([vue, cachee, revenue].map((c) => c.assembler.mock.calls.length)).toEqual([1, 0, 0]);
  /* elle sort de la brume avant que tout soit là : elle montre ce qui est arrivé */
  scene.add(bientot);
  for (const h of [64, 80]) passer(h);
  expect([vue, cachee, revenue].map((c) => c.assembler.mock.calls.length)).toEqual([1, 0, 1]);
  portes['porche']!();
  await attendre();
  for (const h of [96, 112, 128, 144]) passer(h);
  expect([vue, cachee, revenue].map((c) => c.assembler.mock.calls.length)).toEqual([2, 1, 2]);
  expect(images).toHaveLength(0);
});

it('garde la refonte quand les planches simples arrivent au second essai', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const lire = vi.fn(async () => {
    if (lire.mock.calls.length <= 2) throw new Error('réseau coupé');
    return new THREE.DataArrayTexture(new Uint8Array(4), 512, 512, 16);
  });
  expect((await bibliotheque('simple', lire)).secours).toBe(false);
});

it('borne la couleur du Loup avant toute puissance', () => {
  const source: string = readFileSync(new URL('./pelage.ts', import.meta.url), 'utf8');
  expect(source.match(/vColor/g)).toHaveLength(1);
  expect(source).toContain('clamp(vColor.rgb,0.,1.)');
});
