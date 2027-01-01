import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vue } from '../communs.js';
import { DUREES, type Geste, type Morphologie } from '../figurine.js';
import { essayerFigure, pilote } from './figures.js';
import { Interprete } from './interprete.js';

const doublure = vi.hoisted(() => ({ chargerFigure: vi.fn(), poser: vi.fn() }));
vi.mock('./atelier.js', () => doublure);
vi.mock('./gestes.js', () => doublure);
const nom = 'granit_t3';
const morpho: Morphologie = { hauteur: 1, allure: 'bipede' };

/** Un torse et deux pieds. La position des sommets est connue jusque dans les tests de clic. */
async function exemple() {
  const g = new THREE.BufferGeometry();
  const os = ['torse', 'pied1', 'pied2'].map((nom) => Object.assign(new THREE.Bone(), { name: nom }));
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.2, 0.25, -0.1, 0.2, 1, 0.1,
    -0.2, 0, -0.25, -0.1, 0.12, -0.15,
    0.1, 0, 0.15, 0.2, 0.12, 0.25,
  ], 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 1, 1, 2, 2].flatMap((i) => [i, 0, 0, 0]), 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array(6).fill([1, 0, 0, 0]).flat(), 4));
  const mat = new THREE.MeshStandardMaterial();
  mat.userData = { presence: { value: 1 }, eclat: { value: new THREE.Vector4() }, livree: { value: new THREE.Vector4() } };
  const peau = new THREE.SkinnedMesh(g, mat);
  peau.add(...os);
  peau.bind(new THREE.Skeleton(os));
  doublure.chargerFigure.mockResolvedValueOnce(peau);
  return { f: await Interprete.creer(nom, morpho, true), peau, os };
}

afterEach(() => {
  vue.azimut = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('les figures de la refonte', () => {
  it('s’efface avec refonte=0 et ne concerne que les pilotes livrés', () => {
    for (const search of ['?refonte=0', '?qualite=moyen&refonte=0', '?figures=origine', '?refonte=1&figures=origine']) {
      vi.stubGlobal('location', { search });
      expect(pilote(nom)).toBe(false);
    }
    vi.stubGlobal('location', { search: '?qualite=moyen&refonte=1' });
    expect([nom, 'ermitage_t3', 'heros_paul'].every(pilote)).toBe(true);
    expect(pilote('granit_t3_up')).toBe(false);
    expect(doublure.chargerFigure).not.toHaveBeenCalled();
  });

  it('signale un chargement incomplet et rend la main au modèle habituel', async () => {
    const erreur = new Error('Peinture absente');
    const avertir = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    doublure.chargerFigure.mockRejectedValueOnce(erreur);
    expect(await essayerFigure(nom, morpho, true)).toBeNull();
    expect(avertir).toHaveBeenCalledWith('[refonte]', nom, expect.stringContaining('retour'), erreur);
  });

  it('garde le cap du monde en portrait, et projette les appuis dans le repère de l’écran', async () => {
    const { f, os } = await exemple();
    f.regarder(true);
    vue.azimut = -Math.PI / 2;
    f.animer(0.02);
    expect(f.groupe.getWorldDirection(new THREE.Vector3()).x).toBeCloseTo(1);
    expect(Math.cos(f.tournure)).toBeCloseTo(-1);
    expect(f.pieds()[0][1]).toBeCloseTo(0.18);
    os[1].position.y = 0.2;
    expect(f.pieds()[0][3]).toBe(0);
    f.regarder(false);
    expect(Math.cos(f.tournure)).toBeCloseTo(1);
    expect(f.pieds()[0][1]).toBeCloseTo(-0.18);
    f.liberer();
  });

  it('tient compte de la loupe du portrait et des os au clic et à l’impact', async () => {
    const { f, os } = await exemple();
    f.groupe.position.z = 1;
    f.groupe.scale.setScalar(0.75);
    expect(f.cime).toBeCloseTo(0.9);
    expect(f.devant).toBeCloseTo(0.25 * 0.9 * 0.75);
    expect(f.portee()).toBeCloseTo(f.devant);
    const rayon = new THREE.Ray(new THREE.Vector3(0, 0.4, 4), new THREE.Vector3(0, 0, -1));
    expect(f.touche(rayon)).toBeCloseTo(3 - 0.1 * 0.9 * 0.75);
    os[0].position.x = 0.3;
    expect(f.touche(rayon)).toBeNull();
    f.liberer();
  });

  it.each(Object.keys(DUREES) as Geste[])('%s respecte la durée et l’impact à vitesse double', async (geste) => {
    const { f } = await exemple();
    const [duree, impact] = DUREES[geste];
    const frappe = vi.fn();
    const fin = f.jouer(geste, frappe, 2);
    if (impact > 0) {
      f.animer(impact * duree / 2 - 0.001);
      expect(frappe).not.toHaveBeenCalled();
    }
    f.animer(0.0011);
    expect(frappe).toHaveBeenCalledTimes(1);
    f.animer((1 - impact) * duree / 2);
    await fin;
    expect(frappe).toHaveBeenCalledTimes(1);
    f.liberer();
  });

  it('résout aussi les gestes interrompus ou libérés, sans détruire la géométrie partagée', async () => {
    const { f, peau } = await exemple();
    const matiere = vi.spyOn(peau.material, 'dispose');
    const geometrie = vi.spyOn(peau.geometry, 'dispose');
    const squelette = vi.spyOn(peau.skeleton, 'dispose');
    const impact = vi.fn();
    const tir = f.jouer('tir', impact);
    const coup = f.jouer('coup');
    await tir;
    expect(impact).toHaveBeenCalledTimes(1);
    f.liberer();
    await coup;
    expect(matiere).toHaveBeenCalledTimes(1);
    expect(squelette).toHaveBeenCalledTimes(1);
    expect(geometrie).not.toHaveBeenCalled();
  });

  it('reprend une bataille à terre, ne respire plus puis se relève', async () => {
    const { f } = await exemple();
    f.gesir();
    expect(f.gisant).toBe(true);
    expect(doublure.poser.mock.lastCall?.slice(-2)).toEqual(['mort', 1]);
    const n = doublure.poser.mock.calls.length;
    f.animer(20);
    expect(doublure.poser).toHaveBeenCalledTimes(n);
    const releve = f.jouer('releve');
    f.animer(1);
    await releve;
    expect(f.gisant).toBe(false);
    f.liberer();
  });
});
