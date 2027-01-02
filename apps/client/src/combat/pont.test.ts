import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { REGLES_DU_JOUR, type CombatObstacle, type CombatState } from '@auvergne/engine';
import { Place, rangAssiege } from './murs.js';
import { SceneCombat } from './scene.js';

/** Seul le pont tourne. Aucun moteur WebGL. */
function siege(search: string, numero = REGLES_DU_JOUR) {
  vi.stubGlobal('location', { search });
  const porte: CombatObstacle = { kind: 'porte', at: { col: 11, row: 5 }, state: 0, blocksMove: true, blocksSight: true };
  const scene: SceneCombat = Object.assign(Object.create(SceneCombat.prototype), {
    scene: new THREE.Scene(), place: new Place('granit', 5, new THREE.MeshStandardMaterial()), assiege: true,
    effets: { fracasser: vi.fn() }, cam: { secouer: vi.fn() }, particules: { emettre: vi.fn() }, bruit: vi.fn(),
    ouvrages: [], promis: new Set(), murs: new Map(), volumesDuCombat: new Set(), taches: new Set(), piles: new Map(),
    combat: { regles: numero }, y0: 3, vitesse: 1, pont: null, baisse: 0, abaisse: false, passages: 0,
  });
  scene['dresserMur'](porte);
  const passer = (s: number): void => { for (let t = 0; t < s; t += 0.05) scene['manoeuvrer'](0.05); };
  const battant = (): THREE.Object3D => scene.scene.children[0]!.getObjectByName('battant')!;
  return { scene, porte, passer, battant };
}
const pile = (camp: 0 | 1, col: number, row = 5, grande = false) => ({ camp, grande, morte: false, hex: { col, row } });

afterEach(() => vi.unstubAllGlobals());

describe.each(['?refonte=0', ''])('le pont-levis %s', (search) => {
  it('se couche au-dehors sous une troupe de la place, et se relève quand elle est partie', () => {
    const { scene, passer, battant } = siege(search);
    const s = scene as unknown as { piles: Map<string, ReturnType<typeof pile>>; baisse: number };
    passer(1);
    expect(s.baisse).toBe(0);
    s.piles.set('D0', pile(1, 10));
    passer(1);
    expect(s.baisse).toBe(1);
    /* le haut du battant est passé du côté de l'assaillant, au ras du sol */
    const bout = new THREE.Vector3(0, 0.55, 0).applyEuler(battant().rotation);
    expect(bout.x).toBeLessThan(-0.5);
    expect(Math.abs(bout.y)).toBeLessThan(0.02);
    s.piles.get('D0')!.hex = { col: 7, row: 5 };
    passer(1);
    expect(s.baisse).toBe(0);
  });

  it('ne bouge ni pour l’assaillant, ni pour un mort', () => {
    const { scene, passer } = siege(search);
    const s = scene as unknown as { piles: Map<string, ReturnType<typeof pile>>; baisse: number };
    s.piles.set('A0', pile(0, 10));
    s.piles.set('D0', { ...pile(1, 11), morte: true });
    s.piles.set('D1', pile(1, 11, 4));
    passer(1);
    expect(s.baisse).toBe(0);
  });

  it('une partie commencée avant garde sa porte close', () => {
    const { scene, passer } = siege(search, 5);
    const s = scene as unknown as { piles: Map<string, ReturnType<typeof pile>>; baisse: number };
    s.piles.set('D0', pile(1, 10));
    passer(1);
    expect(s.baisse).toBe(0);
  });

  it('porte abattue, il n’y a plus de pont', () => {
    const { scene, porte, passer } = siege(search);
    const s = scene as unknown as { piles: Map<string, ReturnType<typeof pile>>; baisse: number; pont: unknown };
    s.piles.set('D0', pile(1, 11));
    passer(1);
    scene['majMurs']({ obstacles: [{ ...porte, state: 2 }] } as unknown as CombatState);
    expect(s.pont).toBeNull();
    passer(1);
    expect(s.baisse).toBe(0);
  });
});

it('deux tours fortifiées disent le rang de la place, comme les quatre d’avant', () => {
  const fosse = { kind: 'fosse' as const };
  const tours = (...forces: (number | undefined)[]) => forces.map((force) => ({ kind: 'tour' as const, ...(force ? { force } : {}) }));
  expect(rangAssiege([])).toBe(1);
  expect(rangAssiege([fosse])).toBe(2);
  expect(rangAssiege([fosse, ...tours(10000)])).toBe(2);
  expect(rangAssiege([fosse, ...tours(10000, 10000)])).toBe(3);
  expect(rangAssiege([fosse, ...tours(15000, 15000)])).toBe(4);
  expect(rangAssiege([fosse, ...tours(20000, 20000)])).toBe(5);
  expect(rangAssiege([fosse, ...tours(undefined, undefined, undefined, undefined)])).toBe(5);
});
