// @ts-expect-error Node est réservé aux tests.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { TERRAINS, type WorldMap } from '@auvergne/engine';
import { fondre } from '../../carte/chantier.js';
import type { Pays } from '../../carte/pays.js';
import type { Relief } from '../../carte/relief.js';
import { Signes } from '../../carte/signes.js';
import { geometrieBatie, reglerMatieres, reliefBati } from '../batisse.js';
import { bibliotheque, nouvellePierre } from './pierres.js';
import { signeDuPre } from './vaches.js';

const broute = 'signe-vache', levee = 'signe-vache-levee';
const troupeau = () => Array.from({ length: 16 }, (_, i) => signeDuPre('vache', i % 4, Math.floor(i / 4)));
const fichier = (url: string) => new Response(new Uint8Array(readFileSync(new URL('../../../public' + url.split('?')[0], import.meta.url))));
const planche = async () => new THREE.DataArrayTexture(new Uint8Array(4), 512, 512, 16);
const adresse = (search = '?qualite=moyen&refonte=1') => vi.stubGlobal('location', { search });

afterEach(() => {
  reglerMatieres({ fines: true });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('laisse le troupeau habituel avec refonte=0 et retrouve les mêmes poses à chaque passage', () => {
  for (const search of ['?refonte=0', '?qualite=moyen&refonte=0']) {
    adresse(search);
    expect(troupeau()).toEqual(Array(16).fill(broute));
    expect([broute, levee].some(nouvellePierre)).toBe(false);
  }
  adresse();
  expect(new Set(troupeau())).toEqual(new Set([broute, levee]));
  expect(troupeau()).toEqual(troupeau());
  expect(signeDuPre('moutons', 0, 0)).toBe('signe-moutons');
});

it('garde le même modèle de secours pour les deux poses et prévient une seule fois par fichier manquant', async () => {
  // Isoler le cache des vraies pièces déjà chargées par les autres essais.
  vi.resetModules();
  const bati = await import('../batisse.js');
  const lecteur = await import('./pierres.js');
  adresse();
  bati.reglerMatieres({ fines: false, progressif: true });
  await lecteur.bibliotheque('simple', planche);
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const recevoir = vi.fn(async (url: string) => url.includes('/refonte/') ? new Response(null, { status: 404 }) : fichier(url));
  vi.stubGlobal('fetch', recevoir);
  const ancienne = await bati.geometrieBatie(broute);
  for (const nom of [levee, broute, levee, broute]) {
    expect(await bati.geometrieBatie(nom)).toBe(ancienne);
    expect(await bati.reliefBati(nom)).toBe(ancienne);
  }
  expect(recevoir).toHaveBeenCalledTimes(3);
  expect(avertir).toHaveBeenCalledTimes(2);
});

/** Seize cases d'herbe, toutes occupées pour avoir les deux poses dans la même tuile. */
function prairie(): Signes {
  const terrain = new Uint8Array(16).fill(TERRAINS.indexOf('prairie'));
  const monde = { cols: 4, rows: 4, terrain, objectAt: [] } as unknown as WorldMap;
  const relief = {
    voisinage: new Float32Array(17 * 17), hc: 17, hauteur: () => 0, normale: () => [0, 1, 0],
    peint: (_x: number, _z: number, canal: number) => canal === 2 ? 1 : 0,
  } as unknown as Relief;
  const pays = { en: () => ({ signes: [['vache', 'pre', 1]] }) } as unknown as Pays;
  const pre = new Signes(monde, relief, pays, new Set());
  pre.ajuster(new THREE.Vector3(), 8);
  return pre;
}

it('pose le pré et le bord du combat sans attendre les nouvelles vaches, puis refond les seuls maillages encore présents', async () => {
  adresse();
  reglerMatieres({ fines: false, progressif: true });
  await bibliotheque('simple', planche);
  const avertir = vi.spyOn(console, 'warn');
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  const images: (() => void)[] = [];
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => images.push(f));
  let livrer!: () => void;
  const attente = new Promise<void>(oui => { livrer = oui; });
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/refonte/')) await attente;
    return fichier(url);
  });
  const ancienne = await geometrieBatie(broute);
  const pre = prairie(), abandonne = prairie();
  const bord = await fondre([{ m: broute, t: 1 }]);
  await vi.waitFor(() => expect([pre, abandonne].every(p => p.groupe.children.length === 1)).toBe(true));
  const tuile = pre.groupe.children[0] as THREE.Mesh;
  expect(tuile.geometry.index!.count).toBe(16 * ancienne.index!.count);
  expect(bord.geometry.index!.count).toBe(ancienne.index!.count);
  const libere = vi.spyOn(tuile.geometry, 'dispose');
  const partage = vi.spyOn(ancienne, 'dispose');
  abandonne.liberer();
  livrer();
  const [a, b] = await Promise.all([reliefBati(broute)!, reliefBati(levee)!]);
  expect(avertir).not.toHaveBeenCalled();
  for (const g of [a, b]) {
    expect(g).not.toBe(ancienne);
    const { min, max } = g.boundingBox!;
    expect(Math.abs(min.y)).toBeLessThan(0.05);
    expect(max.x - min.x).toBeGreaterThan(1.2);
    expect(max.x - min.x).toBeLessThan(2.4);
  }
  const museau = (g: THREE.BufferGeometry) => {
    const p = g.attributes.position;
    let bas = Infinity;
    for (let i = 0; i < p.count; i++) if (p.getX(i) >= g.boundingBox!.max.x - 0.12) bas = Math.min(bas, p.getY(i));
    return bas;
  };
  expect(museau(b)).toBeGreaterThan(museau(a) + 0.2);
  expect(images).toHaveLength(2);
  images.forEach(f => f());
  expect(libere).toHaveBeenCalledOnce();
  expect(partage).not.toHaveBeenCalled();
  expect(bord.geometry.index!.count).toBe(a.index!.count);
  expect(tuile.geometry.index!.count).toBe(troupeau().reduce((n, nom) => n + (nom === levee ? b : a).index!.count, 0));
  expect(tuile.geometry.attributes.aTeinte.array.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  pre.liberer();
  bord.geometry.dispose();
});
