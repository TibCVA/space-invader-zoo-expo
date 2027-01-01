// @ts-expect-error Node est réservé aux tests.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { fondre } from '../../carte/chantier.js';
import { batisse, ficheBatie, reglerMatieres, reliefBati } from '../batisse.js';
import { bibliotheque } from './pierres.js';

function retarder<T>() {
  let livrer!: (valeur: T) => void;
  const attente = new Promise<T>(oui => { livrer = oui; });
  return { attente, livrer };
}

const fichier = (url: string) => new Response(new Uint8Array(readFileSync(new URL('../../../public' + url.split('?')[0], import.meta.url))));
async function visiter() {
  vi.stubGlobal('location', { search: '?refonte=1' });
  reglerMatieres({ fines: false, progressif: true });
  await bibliotheque('simple', async () => new THREE.DataArrayTexture(new Uint8Array(4), 512, 512, 16));
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
}

afterEach(() => {
  reglerMatieres({ fines: true });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('attend les textures communes même après deux minutes en qualité haute', async () => {
  vi.useFakeTimers();
  const planche = retarder<THREE.DataArrayTexture>();
  const lire = vi.fn(() => planche.attente);
  const matieres = bibliotheque('fine', lire);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(lire).toHaveBeenCalledTimes(2);
  planche.livrer(new THREE.DataArrayTexture(new Uint8Array(4), 1024, 1024, 16));
  expect((await matieres).secours).toBe(false);
});

it('pose la cité immédiatement et la refond par image sans attendre une pièce bloquée ni ranimer une cité libérée', async () => {
  await visiter();
  const lente = retarder<void>(), rapide = retarder<void>();
  const images = new Set<() => void>();
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => images.add(f).size);
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/refonte/')) await (url.endsWith('/cite-guilde.bin') ? lente : rapide).attente;
    return fichier(url);
  });
  const noms = ['cite-guilde', 'cite-taverne', 'cite-marche'];
  const ville = () => fondre(noms.map(m => ({ m, t: 1 })));
  const [a, b] = await Promise.all([ville(), ville()]);
  const origine = a.geometry;
  const liberer = vi.spyOn(origine, 'dispose');
  const partie = b.geometry;
  partie.dispose();
  const compter = () => noms.reduce((n, m) => n + ficheBatie(m)!.tri, 0);
  expect(a.userData.bati.tri).toBe(compter());
  for (const [lot, nomsLivres] of [[rapide, noms.slice(1)], [lente, noms.slice(0, 1)]] as const) {
    const avant = a.userData.bati.tri;
    lot.livrer();
    await Promise.all(nomsLivres.map(reliefBati));
    expect(images.size).toBe(1);
    images.forEach(f => f());
    images.clear();
    expect(a.userData.bati.tri).toBeGreaterThan(avant);
    expect(a.userData.bati.tri).toBe(compter());
    expect(b.geometry).toBe(partie);
    expect(liberer).toHaveBeenCalledOnce();
  }
  a.geometry.dispose();
});

it('remplace le lieu déjà posé sans changer son échelle ni son matériau', async () => {
  await visiter();
  const retard = retarder<void>();
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.includes('/refonte/')) await retard.attente;
    return fichier(url);
  });
  const a = await batisse('auberge');
  a.scale.setScalar(.2);
  const { geometry, material } = a;
  const partage = vi.spyOn(geometry, 'dispose');
  retard.livrer();
  const neuf = await reliefBati('auberge');
  expect(a.geometry).not.toBe(geometry);
  expect(a.geometry).toBe(neuf);
  expect(a.material).toBe(material);
  expect(a.scale.x).toBe(.2);
  expect(a.userData.bati.tri).toBe(a.geometry.index!.count / 3);
  expect(partage).not.toHaveBeenCalled();
});

it('ne demande et ne signale une pièce en échec qu’une fois par visite', async () => {
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const recevoir = vi.fn(async (url: string) => url.includes('/refonte/') ? new Response(null, { status: 404 }) : fichier(url));
  vi.stubGlobal('fetch', recevoir);
  for (let i = 1; i <= 2; i++) {
    await visiter();
    const [a, b] = await Promise.all([batisse('temple'), batisse('temple')]);
    expect(await reliefBati('temple')).toBe(a.geometry);
    expect((await batisse('temple')).geometry).toBe(b.geometry);
    expect(recevoir.mock.calls.filter(([url]) => url.includes('/refonte/'))).toHaveLength(i);
    expect(avertir).toHaveBeenCalledTimes(i);
  }
});
