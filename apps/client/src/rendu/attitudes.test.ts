/** Aucun, quelques-uns ou tous les dessins de la vague 4 : la troupe frappe, tombe et se relève dans tous les cas. */
import { CREATURE_LIST, HERO_LIST } from '@auvergne/content';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANATOMIES, type Anatomie } from './anatomie.js';
import { attitudesDe, cavalier, MONTURES } from './bestiaire.js';
import { Figurine, type Attitude } from './figurine.js';
import * as modeles from './modeles.js';

const IMAGES = Object.keys(import.meta.glob('../../public/img/creatures/**/*.webp')).join();
const MESURES = ANATOMIES as Record<string, Anatomie>;
const ESSAI = 'essai_t1';

const modele = (): modeles.Modele => {
  const geometrie = new THREE.PlaneGeometry(1, 1).translate(0, 0.47, 0);
  return { geometrie, matiere: new THREE.MeshStandardMaterial(), boite: new THREE.Box3().setFromBufferAttribute(geometrie.attributes['position'] as THREE.BufferAttribute), peint: true, relief: null } as unknown as modeles.Modele;
};
async function troupe(...poses: Attitude[]): Promise<{ f: Figurine; vues: () => string[]; passer: (s: number, a?: () => void) => void }> {
  const f = await Figurine.creer(ESSAI, { allure: 'bipede', hauteur: 1 }, true);
  const corps = f.groupe.children[0]!;
  const noms = ['dessin', ...poses];
  for (const q of poses) f.apprendre(q, modele());
  return {
    f,
    vues: () => corps.children.flatMap((m, i) => (m.visible ? [noms[i]!] : [])),
    passer: (s, a) => {
      for (let t = 0; t < s; t += 1 / 60) {
        f.animer(1 / 60);
        a?.();
      }
    },
  };
}

beforeEach(() => {
  MESURES[ESSAI] = { haut: 0.9, membres: [] };
  for (const q of ['garde', 'frappe', 'chute']) MESURES[`${ESSAI}_${q}`] = { haut: 0.8, membres: [], appuis: [], toile: [1.05, 0.02] };
  vi.spyOn(modeles, 'charger').mockImplementation(async () => modele());
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const n of Object.keys(MESURES)) if (n.startsWith(ESSAI)) delete MESURES[n];
});

describe('les attitudes', () => {
  it('sans dessin de plus, une seule toile, et la mort l’efface comme avant', async () => {
    const { f, vues, passer } = await troupe();
    let touche = '';
    void f.jouer('assaut', () => (touche = vues().join()));
    passer(1, () => expect(vues()).toEqual(['dessin']));
    expect(touche).toBe('dessin');
    void f.jouer('mort');
    passer(2);
    expect([f.gisant, f.tombera, f.groupe.visible]).toEqual([false, false, false]);
  });

  it.each([
    [['frappe'], 'dessin', 'frappe'],
    [['garde'], 'garde', 'dessin'],
  ] as [Attitude[], string, string][])('avec %s : la pose de frappe est seule en place au contact, puis le repos revient', async (poses, repos, frappe) => {
    const { f, vues, passer } = await troupe(...poses);
    passer(0.5);
    expect(vues()).toEqual([repos]);
    let touche: string[] = [];
    void f.jouer('assaut', () => (touche = vues()));
    let deux = 0;
    passer(1, () => (deux += vues().length > 1 ? 1 : 0));
    expect(touche).toEqual([frappe]);
    expect(vues()).toEqual([repos]);
    /* deux fondus, et brefs */
    expect(deux).toBeGreaterThan(4);
    expect(deux).toBeLessThan(16);
  });

  it('en marche, le dessin aux membres relevés ; à l’arrêt, la garde', async () => {
    const { f, vues, passer } = await troupe('garde');
    f.marche = true;
    passer(0.5);
    expect(vues()).toEqual(['dessin']);
    f.marche = false;
    passer(1);
    expect(vues()).toEqual(['garde']);
  });

  it('le corps reste à terre, rien ne le dérange, puis il se relève', async () => {
    const { f, vues, passer } = await troupe('frappe', 'chute');
    void f.jouer('mort');
    passer(2);
    expect([f.gisant, f.groupe.visible, vues().join()]).toEqual([true, true, 'chute']);
    let touche = false;
    await f.jouer('coup', () => (touche = true));
    passer(1);
    expect([touche, vues().join()]).toEqual([true, 'chute']);
    void f.jouer('releve');
    passer(1.5);
    expect([f.gisant, vues().join()]).toEqual([false, 'dessin']);
    const debout = f.groupe.children[0]!.children[0]!;
    expect([debout.rotation.z, debout.scale.y]).toEqual([0, 1]);
  });

  it('bataille reprise en route : qui était tombé gît d’emblée, et peut encore se relever', async () => {
    const { f, vues, passer } = await troupe('garde', 'chute');
    f.gesir();
    passer(0.1);
    expect([f.gisant, vues().join()]).toEqual([true, 'chute']);
    void f.jouer('releve');
    passer(1.5);
    expect([f.gisant, vues().join()]).toEqual([false, 'garde']);
  });

  it('un dessin arrivé pendant la chute ne fait pas renaître la troupe', async () => {
    const { f, passer } = await troupe();
    void f.jouer('mort');
    passer(0.6);
    f.apprendre('chute', modele());
    passer(2);
    expect([f.gisant, f.groupe.visible]).toEqual([false, false]);
  });
});

describe('les cavaliers', () => {
  it('un héros sans le sien monte celui de son clan, petit sur la carte et grand en bataille', () => {
    expect(cavalier('personne', 'granit', false)).toEqual({ nom: 'granit_t6_up', morpho: { allure: 'cavalier', hauteur: 1.26 } });
    expect(cavalier('personne', 'ermitage', false)).toEqual({ nom: 'heros_ermitage', morpho: { allure: 'cavalier', hauteur: 1.18 } });
    expect(cavalier('personne', 'ermitage', true).morpho.hauteur).toBe(1.36);
  });

  it('peint, il est à lui, quel que soit le clan qui le mène, et chaque monture a sa taille', () => {
    MESURES['heros_jules'] ??= { haut: 0.9, membres: [] };
    expect(cavalier('jules', 'granit', true).nom).toBe('heros_jules');
    expect(cavalier('jules', 'ermitage', false).nom).toBe('heros_jules');
    if (!IMAGES.includes('/creatures/heros_jules.webp')) delete MESURES['heros_jules'];
    for (const h of HERO_LIST) expect(MONTURES[h.id], h.id).toBeGreaterThan(0.8);
  });
});

it('chaque dessin mesuré est là avec son relief ; une créature n’a qu’une pose debout de plus', () => {
  const peints = Object.keys(ANATOMIES).filter((n) => /_(garde|frappe|chute)$/.test(n) || (n.startsWith('heros_') && n !== 'heros_ermitage'));
  for (const n of peints.filter((x) => !x.startsWith(ESSAI))) {
    expect(IMAGES).toContain(`/creatures/${n}.webp`);
    expect(IMAGES).toContain(`/creatures/relief/${n}.webp`);
    if (n.startsWith('heros_')) expect(HERO_LIST.map((h) => `heros_${h.id}`)).toContain(n);
    else expect(ANATOMIES[n]!.toile, n).toBeDefined();
  }
  for (const c of CREATURE_LIST) expect(attitudesDe(c.id).filter((a) => a !== 'chute').length, c.id).toBeLessThan(2);
});
