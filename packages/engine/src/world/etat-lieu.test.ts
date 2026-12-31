/** Ce que la carte dit d'un lieu doit être ce que la visite y fait : à faire, puis fait, puis de nouveau bon au jour dit. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameState, HeroInstance, MapObject, WorldMap } from '../types.js';
import { hashState } from '../hash.js';
import { registerWorldModule, resetEngineModules } from '../core/registry.js';
import { newGame } from '../core/test-helpers.js';
import { etatDuLieu, type StatutDuLieu } from './etat-lieu.js';
import { worldModulePack } from './index.js';
import { visitObject } from './objects.js';

let g: GameState;
let monde: WorldMap;
let h: HeroInstance;

const poser = (kind: MapObject['kind'], data: Record<string, unknown> = {}, plus: Partial<MapObject> = {}): MapObject => {
  const at = { ...h.at };
  return (g.objects['O_essai'] = { uid: 'O_essai', kind, at, footprint: [at], entrance: at, owner: null, data, ...plus });
};
const lire = (o: MapObject, qui: HeroInstance | null = h) => etatDuLieu(g, monde, o, 'P1', qui);

describe('ce qu’un lieu vaut encore', () => {
  beforeEach(() => {
    registerWorldModule(worldModulePack());
    ({ state: g, world: monde } = newGame(424242, 2));
    h = g.heroes[g.players.P1!.heroes[0]!]!;
    g.players.P1!.fog.fill(2);
    g.players.P1!.resources.ecus = 50_000;
  });
  afterEach(() => resetEngineModules());

  it.each<[MapObject['kind'], Record<string, unknown>, StatutDuLieu, number | null]>([
    ['auberge', {}, 'revient', 8],
    ['moulin', {}, 'revient', 8],
    ['source', {}, 'revient', 2],
    ['temple', {}, 'revient', null],
    ['ecole', { prix: 1000 }, 'fait', null],
    ['sanctuaire', { spell: 'eclair' }, 'fait', null],
    ['belvedere', {}, 'fait', null],
    ['tente_clef', { couleur: 'azur' }, 'fait', null],
    ['mine', { resource: 'bois' }, 'a_moi', null],
  ])('%s : à faire, puis %s', (kind, data, apres, retour) => {
    const o = poser(kind, data);
    expect(lire(o)?.statut).toBe('a_faire');
    visitObject(g, monde, h, o, 'tout');
    delete h.rencontre;
    expect(lire(o)?.statut).toBe(apres);
    if (retour) {
      expect(lire(o)?.retour).toBe(retour);
      g.turn = retour;
      expect(lire(o)?.statut).toBe('a_faire');
    }
  });

  it('distingue ce que chaque héros a encore à gagner', () => {
    const o = poser('ecole', { prix: 1000 });
    const second = (g.heroes['H_second'] = { ...structuredClone(h), uid: 'H_second' });
    g.players.P1!.heroes.push('H_second');
    visitObject(g, monde, h, o, 'tout');
    expect(lire(o)).toMatchObject({ statut: 'fait', pour: 'heros', autre: 'H_second' });
    expect(lire(o, second)?.statut).toBe('a_faire');
  });

  it('dit ce qui manque, et combien', () => {
    g.players.P1!.resources.ecus = 200;
    expect(lire(poser('ecole', { prix: 1000 }))).toMatchObject({ statut: 'empeche', motif: { quoi: 'ecus', il_faut: 1000, on_a: 200 } });
    expect(lire(poser('garde_frontiere', { couleur: 'azur' }))).toMatchObject({ statut: 'empeche', motif: { quoi: 'laissez_passer', nom: 'azur' } });
  });

  it('annonce la garde, la bannière du rival, et se tait sur ce qu’on n’a jamais vu', () => {
    const o = poser('mine', { resource: 'fer' }, { guard: [{ creature: 'granit_t1', count: 9 }] });
    expect(lire(o)?.statut).toBe('garde');
    expect(lire(poser('mine', { resource: 'fer' }, { owner: 'P2' }))).toMatchObject({ statut: 'a_rival', de: 'P2' });
    g.players.P1!.fog.fill(0);
    expect(lire(o)).toBeNull();
  });

  it('regarde sans rien toucher', () => {
    const avant = hashState(g as unknown as Record<string, unknown>);
    for (const o of Object.values(g.objects)) lire(o);
    expect(hashState(g as unknown as Record<string, unknown>)).toBe(avant);
  });
});
