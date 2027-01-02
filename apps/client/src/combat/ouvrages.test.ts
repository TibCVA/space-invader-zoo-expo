import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { CombatObstacle, CombatState } from '@auvergne/engine';
import { Place } from './murs.js';
import { SceneCombat } from './scene.js';

/** Seules la construction et la chute des murs tournent. Aucun moteur WebGL. */
function siege(search: string) {
  vi.stubGlobal('location', { search });
  const scene: SceneCombat = Object.assign(Object.create(SceneCombat.prototype), {
    scene: new THREE.Scene(), place: new Place('ermitage', 5, new THREE.MeshStandardMaterial()),
    assiege: true, effets: { fracasser: vi.fn() }, ouvrages: [], promis: new Set(),
    murs: new Map(), volumesDuCombat: new Set(), taches: new Set(), y0: 3, vitesse: 1, combat: {},
  });
  return scene;
}

function surveiller(volume: THREE.Object3D) {
  const sorties = new Map<THREE.BufferGeometry, number>();
  volume.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = o.geometry as THREE.BufferGeometry;
    sorties.set(geo, 0);
    geo.addEventListener('dispose', () => sorties.set(geo, sorties.get(geo)! + 1));
  });
  expect(sorties.size).toBeGreaterThan(0);
  return (n: number) => {
    for (const appels of sorties.values()) expect(appels).toBe(n);
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each(['?refonte=0', ''])('géométries du siège %s', (search) => {
  const obstacle = (kind: CombatObstacle['kind'], state: 0 | 1 | 2): CombatObstacle =>
    ({ kind, at: { col: 11, row: 5 }, state, blocksMove: true, blocksSight: true });
  const etat = (...obstacles: CombatObstacle[]) => ({ obstacles } as CombatState);

  it('libère le mur fissuré après sa chute, puis les décombres au retrait', async () => {
    const s = siege(search);
    s['dresserMur'](obstacle('mur', 0));
    const mur = surveiller(s.scene.children[0]);
    const matiere = vi.spyOn(THREE.Material.prototype, 'dispose');
    s['majMurs'](etat(obstacle('mur', 1)));
    mur(1);
    const fissure = surveiller(s.scene.children[0]);
    s['majMurs'](etat(obstacle('mur', 2)));
    const ruine = surveiller(s.scene.children[0]);
    fissure(0);
    for (const t of s['taches']) t(1);
    await Promise.resolve();
    fissure(1);
    ruine(0);
    s['majMurs'](etat());
    ruine(1);
    expect(s['volumesDuCombat'].size).toBe(0);
    expect(matiere).not.toHaveBeenCalled();
  });

  it('conserve le battant au sol avec sa ruine, sans garder le vieux châtelet', async () => {
    const s = siege(search);
    s['dresserMur'](obstacle('porte', 0));
    const porte = s.scene.children[0];
    const battant = surveiller(porte.getObjectByName('battant')!);
    const tour = surveiller(porte.children.find(m => m.name !== 'battant')!);
    s['majMurs'](etat(obstacle('porte', 2)));
    for (const t of s['taches']) t(1);
    await Promise.resolve();
    tour(1);
    battant(0);
    s['majMurs'](etat());
    battant(1);
    tour(1);
  });

  it('libère la tour détruite et ses gravats, sans toucher au décor partagé', () => {
    const s = siege(search);
    const t = s['place'].tour();
    const tour = surveiller(t);
    s['poserOuvrage']('11,5', t, 0);
    s['majMurs'](etat(obstacle('tour', 2)));
    tour(1);
    const ruine = surveiller(s.scene.children[0]);
    const decor = new THREE.Mesh(new THREE.BoxGeometry());
    const emprunt = surveiller(decor);
    s['murs'].set('0,1', { groupe: decor, etat: 0, pied: .34 });
    s['majMurs'](etat());
    ruine(1);
    emprunt(0);
  });

  it('une tour abattue reste abattue quand on rouvre la bataille', () => {
    const chute = siege(search);
    chute['poserOuvrage']('11,0', chute['place'].tour(), 0);
    const tour = (state: 0 | 2): CombatObstacle => ({ ...obstacle('tour', state), at: { col: 11, row: 0 } });
    chute['majMurs'](etat(tour(2)));
    const reprise = siege(search);
    reprise['ruinerTour'](tour(2));
    const haut = (s: SceneCombat): number => new THREE.Box3().setFromObject(s['murs'].get('11,0')!.groupe).getSize(new THREE.Vector3()).y;
    expect(haut(reprise)).toBeCloseTo(haut(chute), 5);
    const debout = siege(search);
    debout['poserOuvrage']('11,0', debout['place'].tour(), 0);
    expect(haut(reprise)).toBeLessThan(haut(debout) * 0.6);
  });
});
