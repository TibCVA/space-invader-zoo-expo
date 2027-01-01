// @ts-expect-error Node est réservé au banc d'essai.
import { readFileSync, readdirSync } from 'node:fs';
// @ts-expect-error Calcul de contrôle réservé aux fichiers sur disque.
import { crc32 } from 'node:zlib';
import plans from './coulisses.json';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { batisse, ficheBatie, geometrieBatie, NOMS_BATIS, reglerMatieres } from '../batisse.js';
import { fondre } from '../../carte/chantier.js';
import { bourg, cite } from '../../carte/cites.js';
import { DEFENSES } from '../../cite/plan.js';
import { bibliotheque } from './pierres.js';
import { figuresEnJeu } from './figures.js';
import { restaurer, restaurerBati } from './batiments.js';

const dossier = new URL('../../../public/modeles/refonte/bati/', import.meta.url);
const fichiers: string[] = readdirSync(dossier);
const adresse = (search = '?refonte=1') => vi.stubGlobal('location', { search });
const web = async (url: string) => new Response(new Uint8Array(readFileSync(new URL('../../../public' + url.split('?')[0], import.meta.url))));
const simple = async () => new THREE.DataArrayTexture(new Uint8Array(4), 512, 512, 16);
afterEach(() => {
  reglerMatieres({ fines: true });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('réserve la variante aux bâtiments et laisse les troupes et le cavalier dans le jeu d’origine', () => {
  expect(figuresEnJeu).toBe(false);
  for (const search of ['', '?refonte=0', '?refonte=10', '?refonte=true', '?figures=origine']) {
    adresse(search);
    expect(NOMS_BATIS.some(restaurer)).toBe(false);
  }
  for (const search of ['?refonte=1', '?qualite=moyen&refonte=1&figures=origine']) {
    adresse(search);
    const attendus = NOMS_BATIS.filter(restaurer);
    expect(attendus).toHaveLength(85);
    expect(attendus.map(n => n + '.bin').sort()).toEqual([...fichiers].sort());
    expect(attendus.filter(n => /^(signe-|obstacle-|ressource|rocher|catapulte|coffre|artefact|caravane)/.test(n))).toEqual([]);
  }
});

it('ne cache des faces que sur les fichiers analysés par le lancer de rayons', () => {
  const somme = (chemin: string) => crc32(readFileSync(new URL(chemin, dossier))).toString(16).padStart(8, '0');
  for (const [nom, plan] of Object.entries(plans)) {
    if (plan.relief) {
      expect(somme(nom + '.bin')).toBe(plan.relief);
      expect(somme('../../' + nom + '.bin')).toBe(plan.v);
    } else {
      expect(nom).toBe('granit-enceinte-2');
      expect(somme('../' + nom + '.bin')).toBe(plan.v);
    }
  }
});

it('revient au volume intact en cas de fichier manquant, tronqué ou de textures de secours et autorise un nouvel essai', async () => {
  adresse();
  const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  const habituel = new THREE.BufferGeometry(), f = ficheBatie('mine')!;
  const recevoir = vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response('<html>')).mockImplementation(web);
  vi.stubGlobal('fetch', recevoir);
  const g = () => {
    const volume = new THREE.BoxGeometry();
    volume.computeBoundingSphere();
    volume.setAttribute('aSorte', new THREE.Uint8BufferAttribute([0, 0, 0, 0], 4));
    return volume;
  };
  for (const secours of [false, false, true]) {
    expect(await restaurerBati('mine', f, g, async () => habituel, Promise.resolve({ secours }))).toBe(habituel);
  }
  expect(avertir).toHaveBeenCalledTimes(3);
  expect(recevoir).toHaveBeenCalledTimes(3);
  expect(ficheBatie('mine')).toBe(f);
});

it('lit les vrais volumes, respecte les attaches, les limites de pose et les trois roues sans altérer les anciens modèles', async () => {
  adresse();
  vi.stubGlobal('fetch', web);
  reglerMatieres({ fines: false });
  await bibliotheque('simple', simple);
  const avertir = vi.spyOn(console, 'warn');
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  const noms = NOMS_BATIS.filter(restaurer);
  let octets = 0, roues = 0;
  for (const nom of noms) {
    adresse('');
    const f = ficheBatie(nom)!;
    const avant = await geometrieBatie(nom);
    const teinte = avant.attributes.aTeinte.array.slice();
    adresse();
    const m = await batisse(nom);
    const g = m.geometry;
    expect(g, nom).not.toBe(avant);
    expect(g, nom).toBe(await geometrieBatie(nom));
    expect(avant.attributes.aTeinte.array.every((v, i) => v === teinte[i]), nom).toBe(true);
    expect(g.index!.count % 3, nom).toBe(0);
    expect(g.index!.array.every(v => v < g.attributes.position.count), nom).toBe(true);
    expect(m.userData.bati).toEqual({ ...f, tri: g.index!.count / 3 });
    const b = g.boundingBox!;
    for (const [i, v] of [...b.min.toArray(), ...b.max.toArray()].entries()) {
      expect((v - f.boite[i]!) * (i < 3 ? -1 : 1), nom).toBeLessThan(.003);
    }
    for (const [piece, x, y, z, axe, vitesse] of f.mobiles ?? []) {
      const roue = m.getObjectByName(piece)!;
      expect(roue.position.toArray()).toEqual([x, y, z]);
      expect(roue.userData.tourne).toEqual({ axe, vitesse: vitesse * Math.PI * 2 });
      roues++;
    }
    adresse('');
    expect(ficheBatie(nom)).toBe(f);
    expect(await geometrieBatie(nom)).toBe(avant);
    octets += readFileSync(new URL(nom + '.bin', dossier)).length;
  }
  expect(roues).toBe(3);
  expect(octets).toBeLessThan(1_000_000);
  expect(avertir).not.toHaveBeenCalled();
}, 30000);

it('fond chaque cité et chaque bourg en un dessin en conservant le seuil de la porte', async () => {
  vi.stubGlobal('fetch', web);
  reglerMatieres({ fines: false });
  await bibliotheque('simple', simple);
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  const avertir = vi.spyOn(console, 'warn');
  for (const clan of ['granit', 'ermitage', 'fades'] as const) {
    for (const faire of [cite, bourg]) {
      for (let rang = 0; rang <= 5; rang++) {
        const etapes = [...DEFENSES.slice(0, rang), 'marche', 'taverne', 'guilde_5', clan + '_demeure_7',
          rang === 5 ? clan + '_capitole' : 'hotel_ville_' + Math.min(3, rang)];
        adresse('');
        const origine = faire(clan, etapes);
        const ancien = await fondre(origine.pieces);
        adresse();
        const variante = faire(clan, etapes);
        expect(variante).toEqual(origine);
        const m = await fondre(variante.pieces);
        if (faire === cite && rang === 5) {
          expect(m.userData.bati.tri, clan).toBeLessThan(30222 * (4 / 3));
          expect(m.userData.bati.tri).toBeGreaterThan(30_000);
        }
        expect(m.children).toHaveLength(0);
        expect(m.geometry.groups).toHaveLength(0);
        expect(m.userData.bati.portes).toEqual(ancien.userData.bati.portes);
        expect(m.userData.bati.fumees).toEqual(ancien.userData.bati.fumees);
        expect(m.geometry.boundingBox!.isEmpty()).toBe(false);
        ancien.geometry.dispose();
        m.geometry.dispose();
      }
    }
  }
  expect(avertir).not.toHaveBeenCalled();
}, 30000);
