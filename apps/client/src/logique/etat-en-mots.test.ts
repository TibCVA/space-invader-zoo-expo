/** Une ligne par état, la même partout : elle dit quoi faire, ou pourquoi c'est déjà fait. */
import { describe, expect, it } from 'vitest';
import type { EtatDuLieu, GameState, MapObject } from '@auvergne/engine';
import { etatEnMots } from './etat-en-mots.js';

const g = { turn: 3, heroes: { H1: { def: 'thibaut' }, H2: { def: 'agathe' } }, players: { P1: { name: 'Moi' }, P2: { name: 'Loïc' } } } as unknown as GameState;
const lieu = (kind: MapObject['kind'], plus: Partial<MapObject> = {}): MapObject => ({ uid: 'O', kind, at: { col: 0, row: 0 }, footprint: [], entrance: { col: 0, row: 0 }, owner: null, data: {}, ...plus });
const etat = (statut: EtatDuLieu['statut'], plus: Partial<EtatDuLieu> = {}): EtatDuLieu => ({ statut, de: null, garde: false, retour: null, motif: null, pour: 'tous', autre: null, ...plus }) as EtatDuLieu;
const dire = (o: MapObject, e: EtatDuLieu | null): string | null => {
  const m = etatEnMots(g, o, e, 'H1');
  return m && [m.mot, m.suite].filter(Boolean).join(' · ').replace(/[\u00a0\u202f]/g, ' ');
};

describe('ce qu’un lieu vaut encore', () => {
  it('se tait quand on n’en sait rien', () => expect(dire(lieu('mine'), null)).toBeNull());

  it('dit quoi faire, avec le bon verbe', () => {
    expect(dire(lieu('mine'), etat('a_faire'))).toBe('À prendre');
    expect(dire(lieu('coffre'), etat('a_faire'))).toBe('À ramasser');
    expect(dire(lieu('temple'), etat('a_faire'))).toBe('À visiter');
    expect(dire(lieu('demeure'), etat('a_faire', { de: 'P1' }))).toBe('Des recrues vous attendent');
  });

  it('dit à qui c’est, et si l’on peut y entrer sans se battre', () => {
    expect(dire(lieu('mine'), etat('a_moi', { de: 'P1' }))).toBe('À vous');
    expect(dire(lieu('mine'), etat('a_rival', { de: 'P2' }))).toBe('À Loïc · Personne ne le défend : il suffit d’y entrer.');
    expect(dire(lieu('mine'), etat('garde', { garde: true }))).toBe('Gardé · Il faudra se battre pour entrer.');
  });

  it('dit quand cela revient', () => {
    expect(dire(lieu('moulin'), etat('revient', { retour: 8 }))).toBe('Déjà fait · De nouveau lundi.');
    expect(dire(lieu('source'), etat('revient', { retour: 4 }))).toBe('Déjà fait · De nouveau demain.');
    expect(dire(lieu('banque', { spent: true }), etat('revient', { retour: 31 }))).toBe('Déjà vidé · Regarni le jour 31.');
    expect(dire(lieu('demeure'), etat('revient', { de: 'P1' }))).toBe('À vous · Plus de recrues avant lundi.');
  });

  it('dit qui y est passé, et qui peut encore y aller', () => {
    const l = dire(lieu('ecole'), etat('fait', { pour: 'heros', autre: 'H2' }));
    expect(l).toMatch(/^Déjà fait · Thibaut y est déjà passé\. Agathe peut encore y aller\.$/);
  });

  it('dit ce qui manque, chiffre à l’appui', () => {
    expect(dire(lieu('ecole'), etat('empeche', { motif: { quoi: 'ecus', il_faut: 1000, on_a: 400 } }))).toBe('Pas encore · Il manque 600 écus.');
    expect(dire(lieu('maison_tresor'), etat('empeche', { motif: { quoi: 'sceaux', il_faut: 3, on_a: 1 } }))).toBe('Pas encore · Il faut 3 Sceaux. Vous en avez 1.');
  });
});
