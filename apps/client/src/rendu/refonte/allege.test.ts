import * as THREE from 'three';
import { expect, it } from 'vitest';
import { alleger, joindre } from './allege.js';

const forme = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 1, 2, 3]), 1));
  return g;
};
const rendu = { domElement: { height: 2000 } } as THREE.WebGLRenderer;

it('dessine la version légère de loin et dans l’ombre, la complète de près', () => {
  const matiere = new THREE.MeshStandardMaterial();
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(forme(), matiere);
  joindre(mesh.geometry, new Uint16Array([0, 1, 3]));
  alleger(mesh, 1);
  const camera = new THREE.PerspectiveCamera(45, 0.5);
  const voir = (recul: number) => {
    camera.position.set(0, 0, recul);
    camera.updateMatrixWorld();
    mesh.onBeforeRender(rendu, scene, camera, mesh.geometry, matiere, null as never);
    return { ...mesh.geometry.drawRange };
  };
  expect(mesh.geometry.drawRange).toEqual({ start: 0, count: 6 });
  expect(voir(40)).toEqual({ start: 6, count: 3 });
  expect(voir(3)).toEqual({ start: 0, count: 6 });
  mesh.onBeforeShadow(rendu, scene, camera, camera, mesh.geometry, matiere, null as never);
  expect(mesh.geometry.drawRange).toEqual({ start: 6, count: 3 });
});

it('refuse une liste abîmée et laisse la forme entière', () => {
  for (const leger of [[], [0, 1], [0, 1, 4]]) {
    const g = forme();
    expect(() => joindre(g, new Uint16Array(leger))).toThrow();
    expect(g.index!.count).toBe(6);
    expect(g.drawRange.count).toBe(Infinity);
  }
});
