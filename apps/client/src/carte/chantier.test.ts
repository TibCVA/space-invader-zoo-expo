import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { descente, oublier } from './chantier.js';

it('pose les pieds d’une cité au bas du talus, sans tordre ses murs ni l’enterrer dans une butte', () => {
  expect([descente(0, -0.9), descente(1, -0.9), descente(0, 0.3)]).toEqual([-0.9, -0, 0]);
});

it('rend la mémoire des cités fondues, sans toucher aux modèles partagés', () => {
  const racine = new THREE.Group();
  const [fondue, partagee] = [new THREE.Mesh(), new THREE.Mesh()];
  fondue.name = 'cite';
  racine.add(new THREE.Group().add(fondue), partagee);
  const [a, b] = [vi.spyOn(fondue.geometry, 'dispose'), vi.spyOn(partagee.geometry, 'dispose')];
  oublier(racine);
  expect([a.mock.calls.length, b.mock.calls.length]).toEqual([1, 0]);
});
