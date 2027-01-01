import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FactionId } from '@auvergne/engine';
import { Place } from '../../combat/murs.js';
import { RANG } from '../../combat/grille.js';
import { Taille } from './siegeVolumes.js';

const clans = ['granit', 'ermitage', 'fades'] as const;
const feuillage = new THREE.MeshStandardMaterial();

function place(clan: FactionId, rang: number, search = '?qualite=moyen&refonte=1') {
  vi.stubGlobal('location', { search });
  return new Place(clan, rang, feuillage);
}

function cout(o: THREE.Object3D, neuf = true) {
  let appels = 0, triangles = 0;
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const g = m.geometry as THREE.BufferGeometry;
    if (neuf) {
      expect(m.material.map).toBeNull();
      expect(m.castShadow && m.receiveShadow).toBe(true);
      expect(g.attributes.ouvrage.count).toBe(g.attributes.position.count);
      expect(g.attributes.color.count).toBe(g.attributes.position.count);
      expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
    }
    appels++;
    triangles += (g.index?.count ?? g.attributes.position.count) / 3;
  });
  return { appels, triangles };
}

function entier(p: Place, etat: number) {
  const g = new THREE.Group();
  for (let i = 0; i < 11; i++) {
    const m = i === 5 ? p.porte(RANG, etat) : p.mur(RANG * 1.04, etat, i + 5);
    m.position.z = (i - 5) * RANG;
    g.add(m);
  }
  for (let i = 1; i < p.rang; i++) g.add(p.tour());
  return g;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('défenses de siège', () => {
  it('ne construit aucun nouveau volume avec refonte=0', () => {
    const tracer = vi.spyOn(Taille.prototype, 'mesh');
    for (const recherche of ['?refonte=0', '?qualite=moyen&refonte=0']) entier(place('granit', 3, recherche), 0);
    expect(tracer).not.toHaveBeenCalled();
  });

  it('replie une pièce défectueuse sur la pièce habituelle sans bloquer les autres', () => {
    const p = place('granit', 4);
    const ancien = place('granit', 4, '?refonte=0');
    const annoncer = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Taille.prototype, 'mesh').mockImplementationOnce(() => { throw new Error('volume absent'); });
    expect(cout(p.porte(RANG, 0), false)).toEqual(cout(ancien.porte(RANG, 0), false));
    expect(annoncer).toHaveBeenCalledTimes(1);
    expect(cout(p.tour()).appels).toBe(1);
  });

  it('reprend la couleur du drap de chaque château sur ses oriflammes', () => {
    for (const clan of clans) {
      const ancien = place(clan, 5, '?refonte=0').mur(RANG * 1.04, 0, 6);
      const drap = ancien.children.find(m => m instanceof THREE.Mesh && m.material.side === THREE.DoubleSide) as THREE.Mesh;
      const teinte = (drap.material as THREE.MeshStandardMaterial).color;
      const pan = place(clan, 5).mur(RANG * 1.04, 0, 6) as THREE.Mesh;
      const couleurs = pan.geometry.attributes.color;
      const rgb = new THREE.Color();
      const present = Array.from({ length: couleurs.count }, (_, i) => i).some(i =>
        rgb.fromBufferAttribute(couleurs, i).getHex() === teinte.getHex());
      expect(present).toBe(true);
    }
  });

  for (const clan of clans) {
    it(clan + ' conserve les pièces mobiles, les appuis et le passage de la brèche aux cinq rangs', () => {
      for (let rang = 1; rang <= 5; rang++) {
        const p = place(clan, rang);
        for (const etat of [0, 1, 2]) {
          const porte = p.porte(RANG, etat);
          porte.updateMatrixWorld();
          const rayon = new THREE.Raycaster(new THREE.Vector3(-1, .32, 0), new THREE.Vector3(1, 0, 0));
          expect(Boolean(porte.getObjectByName('battant'))).toBe(etat < 2);
          expect(rayon.intersectObject(porte).length > 0).toBe(etat < 2);
          const pan = p.mur(RANG * 1.04, etat, 7);
          const boite = new THREE.Box3().setFromObject(pan);
          expect(boite.min.y).toBeLessThanOrEqual(.001);
          expect(boite.min.x).toBeGreaterThan(-.4);
          expect(boite.max.x).toBeLessThan(.4);
          expect(boite.max.y).toBeLessThan(etat === 2 ? .23 : 1.04);
          expect(boite.max.y).toBeGreaterThan(etat === 2 ? .04 : .52);
        }
      }
      const p = place(clan, 5);
      const hauteurs = Array.from({ length: 4 }, () => new THREE.Box3().setFromObject(p.tour()).max.y);
      expect(new Set(hauteurs).size).toBe(4);
      expect(Math.max(...hauteurs)).toBeLessThan(1.9);
    });

    it(clan + ' tient dans le budget du château, debout ou endommagé', () => {
      for (const etat of [0, 1, 2]) {
        const ancien = cout(entier(place(clan, 5, '?refonte=0'), etat), false);
        const neuf = cout(entier(place(clan, 5), etat));
        expect(neuf.appels).toBeLessThanOrEqual(ancien.appels + 10);
        expect(neuf.triangles).toBeLessThanOrEqual(ancien.triangles + 30_000);
      }
    });
  }
});
