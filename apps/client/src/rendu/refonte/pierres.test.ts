// @ts-expect-error Node n'est disponible que pendant les tests.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { batisse, ficheBatie, geometrieBatie, reglerMatieres } from '../batisse.js';
import { fondre } from '../../carte/chantier.js';
import { bourg, cite } from '../../carte/cites.js';
import { bibliotheque, nouvellePierre, pierre } from './pierres.js';

const enceinte = 'granit-enceinte-2';
const plans = async () => new THREE.DataArrayTexture(new Uint8Array(4), 512, 512, 16);
const couches = () => bibliotheque('simple', plans);

afterEach(() => {
  reglerMatieres({ fines: true });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('les monuments changent pour tous, sauf avec refonte=0, et le mur de siège reste hors du registre', () => {
  vi.stubGlobal('location', { search: '?refonte=0' });
  expect(nouvellePierre(enceinte)).toBe(false);
  vi.stubGlobal('location', { search: '' });
  expect(nouvellePierre(enceinte)).toBe(true);
  expect(nouvellePierre('temple')).toBe(true);
  expect(nouvellePierre('granit-enceinte-3')).toBe(false);
  expect(nouvellePierre('mur')).toBe(false);
  vi.stubGlobal('location', { search: '?refonte=1&figures=origine' });
  expect(nouvellePierre('temple')).toBe(true);
  expect(nouvellePierre(enceinte)).toBe(true);
});

it('prévient, revient à la forme habituelle et oublie les échecs', async () => {
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const origine = new THREE.BufferGeometry();
  const repli = vi.fn(async () => origine);
  const requete = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response('<html>'));
  vi.stubGlobal('fetch', requete);
  for (let i = 0; i < 2; i++) expect(await pierre('temple', vi.fn(), repli, couches())).toBe(origine);
  expect(avertir).toHaveBeenCalledTimes(2);
  expect(requete).toHaveBeenCalledTimes(2);
  expect(repli).toHaveBeenCalledTimes(2);
});

it('revient au mur habituel et annule une lecture qui ne répond jamais', async () => {
  vi.useFakeTimers();
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const origine = new THREE.BufferGeometry();
  const requete = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>(() => undefined));
  vi.stubGlobal('fetch', requete);
  const attente = pierre(enceinte, vi.fn(), async () => origine, couches());
  await vi.advanceTimersByTimeAsync(31_000);
  expect(await attente).toBe(origine);
  expect(requete.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  expect(avertir).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it('une planche absente fait reprendre les matières simples et les anciens volumes', async () => {
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const sansRelief = async (url: string) => {
    if (url.includes('fine')) throw new Error('planche absente');
    return plans();
  };
  const origine = new THREE.BufferGeometry();
  expect(await pierre(enceinte, vi.fn(), async () => origine, bibliotheque('fine', sansRelief))).toBe(origine);
  expect(avertir).toHaveBeenCalledOnce();
});

it('charge les deux vrais volumes, fond la porte seule ou sous ses tours et vérifie leur emprise', async () => {
  vi.stubGlobal('location', { search: '?refonte=1' });
  vi.stubGlobal('fetch', async (url: string) => {
    const chemin = url.split('?')[0];
    const fichier = new URL('../../../public' + chemin, import.meta.url);
    return new Response(new Uint8Array(readFileSync(fichier)));
  });
  const avertir = vi.spyOn(console, 'warn');
  reglerMatieres({ fines: false });
  await couches();
  const temple = await batisse('temple');
  expect(temple.userData.bati.foyers).toEqual(ficheBatie('temple')!.foyers);
  expect(temple.geometry.boundingBox!.max.y).toBeGreaterThan(0);
  const g = await geometrieBatie(enceinte);
  const b = g.boundingBox!;
  const f = ficheBatie(enceinte)!;
  const [x0, , z0, x1, , z1] = f.boite;
  const capacite = Math.max(x1 - x0, z1 - z0);
  const tours = 'granit-enceinte-3';
  for (const [ville, largeur, devant] of [[cite, 1.95, 1.75], [bourg, 1.35, 1.25]] as const) {
    const pieces = ville('granit', ['palissade', 'rempart', 'tours']).pieces;
    const mur = pieces.find(({ m }) => m === enceinte)!;
    const k = mur.t / capacite;
    expect(Math.max(-b.min.x, b.max.x) * k + Math.abs(mur.x ?? 0)).toBeLessThan(largeur);
    expect(b.max.z * k + (mur.z ?? 0)).toBeLessThan(devant);
    for (const avecTours of [false, true]) {
      const cite = await fondre(pieces.filter(({ m }) => m === enceinte || (avecTours && m === tours)));
      expect(cite.name).toBe('cite');
      expect(cite.geometry.boundingBox!.isEmpty()).toBe(false);
      expect(cite.userData.bati.tri).toBe(g.index!.count / 3 + (avecTours ? ficheBatie(tours)!.tri : 0));
      expect(cite.userData.bati.portes[0][2]).toBeCloseTo(f.portes![0][2] * k, 4);
      cite.geometry.dispose();
    }
  }
  expect(avertir).not.toHaveBeenCalled();
});
