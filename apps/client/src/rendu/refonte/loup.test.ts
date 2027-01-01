// @ts-expect-error La lecture du disque est réservée au banc d'essai.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { morphologie } from '../bestiaire.js';
import { DUREES } from '../figurine.js';
import { loupEnJeu } from './loup.js';

const nom = 'ermitage_t3';
const volume = '/modeles/refonte/bois-noirs.glb';
const leger = '/modeles/refonte/bois-noirs-leger.bin';
const gouache = '/img/creatures/ermitage_t3.webp';
const toileFactice = () => new THREE.Texture({ width: 640, height: 640, decode: () => Promise.resolve() } as HTMLImageElement);
const adresse = (search = '?qualite=moyen&refonte=1&loup=1') => vi.stubGlobal('location', { search });
const lire = (url: string) => new Uint8Array(readFileSync(new URL('../../../public' + url.split('?')[0], import.meta.url)));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('montre le nouveau loup à tous, sauf demande contraire, et garde toutes les autres troupes', () => {
  for (const search of ['?loup=0', '?refonte=0', '?refonte=0&loup=1', '?refonte=1&loup=0', '?figures=origine']) {
    adresse(search);
    expect(loupEnJeu(nom)).toBe(false);
  }
  for (const search of ['', '?loup=1', '?refonte=1', '?qualite=moyen&refonte=1&loup=1']) {
    adresse(search);
    expect(loupEnJeu(nom)).toBe(true);
  }
  expect(['granit_t3', 'heros_paul', 'ermitage_t3_up'].some(loupEnJeu)).toBe(false);
});

it.each([volume, gouache])('repose le loup habituel si %s manque', async (absent) => {
  adresse();
  const { Creature } = await import('../creature.js');
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const recevoir = vi.fn(async (url: string) => url === absent ? new Response(null, { status: 404 }) : new Response(lire(url)));
  vi.stubGlobal('fetch', recevoir);
  // Une panne de la peinture commune doit laisser le modèle initial retenter sa lecture.
  let panne = absent === gouache;
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
    if (panne && url === gouache) {
      panne = false;
      throw new Error('Dessin indisponible');
    }
    return toileFactice();
  });
  const loup = await Creature.creer(nom, morphologie(nom), true);
  expect(loup).toBeInstanceOf(Creature);
  expect(recevoir.mock.calls.some(([url]) => url.startsWith('/modeles/ermitage_t3.bin'))).toBe(true);
  expect(avertir).toHaveBeenCalledWith('[refonte]', nom, expect.stringContaining('retour'), expect.any(Error));
  loup.liberer();
});

it('prend le loup d’avance : la première meute ne redemande rien', async () => {
  adresse('');
  const { devancerLoup } = await import('./figures.js');
  const { Creature } = await import('../creature.js');
  const recevoir = vi.fn(async (url: string) => new Response(lire(url)));
  vi.stubGlobal('fetch', recevoir);
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockResolvedValue(toileFactice());
  await devancerLoup();
  expect(recevoir.mock.calls.map(([url]) => url)).toEqual([volume, leger]);
  const loup = await Creature.creer(nom, morphologie(nom), true);
  expect(loup.groupe.getObjectByProperty('isSkinnedMesh', true)).toBeDefined();
  expect(recevoir).toHaveBeenCalledTimes(2);
  loup.liberer();
});

it('charge le vrai volume sans image embarquée, court à quatre pattes et referme les crocs sur le coup', async () => {
  adresse();
  const { Creature } = await import('../creature.js');
  const octets = lire(volume);
  const taille = new DataView(octets.buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(octets.subarray(20, 20 + taille)));
  expect(doc.images ?? []).toHaveLength(0);
  expect(doc.extensionsUsed ?? []).toHaveLength(0);
  expect(doc.buffers).toHaveLength(1);
  expect(doc.buffers[0].uri).toBeUndefined();
  const recevoir = vi.fn(async (url: string) => new Response(lire(url)));
  vi.stubGlobal('fetch', recevoir);
  const charger = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockResolvedValue(toileFactice());
  const { toile } = await import('../communs.js');
  const portrait = await toile(gouache);
  const loup = await Creature.creer(nom, morphologie(nom), true);
  expect(recevoir.mock.calls.map(([url]) => url)).toEqual([volume, leger]);
  expect(charger).toHaveBeenCalledOnce();
  const peau = loup.groupe.getObjectByProperty('isSkinnedMesh', true);
  if (!(peau instanceof THREE.SkinnedMesh)) throw new Error('Loup non articulé');
  expect(peau.material.map).toBe(portrait);
  const os = (n: string) => peau.skeleton.getBoneByName(n)!;
  expect(peau.geometry.index!.count / 3 * 14 * 2).toBeLessThan(900_000);
  expect(loup.pieds(0)).toHaveLength(4);
  for (let i = 1; i <= 4; i++) expect(os('pied' + i).parent).toBe(os('jambe' + i));
  loup.orienter(-Math.PI / 2);
  loup.marche = true;
  loup.galoper(1);
  const repos = os('jambe1').rotation.x;
  loup.animer(0.15);
  expect(os('jambe1').rotation.x).not.toBeCloseTo(repos);
  expect(loup.groupe.getWorldDirection(new THREE.Vector3()).x).toBeCloseTo(-1);
  loup.marche = false;
  const [duree, contact] = DUREES.assaut;
  const mordre = vi.fn();
  const fin = loup.jouer('assaut', mordre);
  loup.animer(duree * 0.33);
  const ouverture = os('machoire').rotation.x;
  expect(mordre).not.toHaveBeenCalled();
  loup.animer(duree * (contact - 0.33) + 0.001);
  expect(os('machoire').rotation.x).toBeLessThan(ouverture - 0.4);
  expect(mordre).toHaveBeenCalledOnce();
  loup.animer(duree);
  await fin;
  loup.liberer();
});
