/** Règles 5 : un tireur collé par l'ennemi ne tire plus, il frappe de son arme secondaire. */
import { describe, expect, it } from 'vitest';
import { REGLES_DU_JOUR } from '../core/index.js';
import type { CombatState, CombatUnit, CreatureId, GameState } from '../types.js';
import { applyCombatAction } from './actions.js';
import { averageDamage, chooseCombatAction } from './ai.js';
import { damageRange } from './damage.js';
import { army, makeBattle } from './testkit.js';
import { FX, tireurColle } from './units.js';

const TIREURS: readonly CreatureId[] = ['granit_t3', 'granit_t3_up', 'ermitage_t4', 'ermitage_t4_up'];

interface Scene { state: GameState; combat: CombatState; tireur: CombatUnit; proche: CombatUnit; loin: CombatUnit }

/** Un tireur, un ennemi à côté de lui (ou non), un autre au loin ; c'est au tireur de jouer. */
function scene(regles: number | undefined, colle: boolean, qui: CreatureId = 'granit_t3', voisin: [CreatureId, number] = ['granit_t1', 30]): Scene {
  const { state, combat } = makeBattle({ attackerArmy: army([qui, 20]), defenderArmy: army(voisin, ['granit_t1', 30]), ...(regles ? { regles } : {}) });
  delete combat.placement;
  combat.obstacles = [];
  const [tireur, proche, loin] = combat.units as [CombatUnit, CombatUnit, CombatUnit];
  tireur.at = { col: 3, row: 5 };
  proche.at = { col: colle ? 4 : 11, row: 5 };
  loin.at = { col: 9, row: 2 };
  combat.order = [tireur.uid, proche.uid, loin.uid];
  combat.activeIndex = 0;
  return { state, combat, tireur, proche, loin };
}
const tirer = (s: Scene, sur: CombatUnit) => applyCombatAction(s.state, { kind: 'shoot', unit: s.tireur.uid, target: sur.uid });

describe('un tireur collé par l’ennemi', () => {
  it('ne tire plus, ni sur le voisin ni au loin, et n’y perd ni flèche ni tour', () => {
    for (const sur of ['proche', 'loin'] as const) {
      const s = scene(REGLES_DU_JOUR, true);
      const fleches = s.tireur.shots;
      const r = tirer(s, s[sur]);
      expect(r.ok).toBe(false);
      expect(r.error).toMatch(/au contact/);
      expect(s.tireur.shots).toBe(fleches);
      expect(s[sur].count).toBe(30);
      expect(s.combat.order[s.combat.activeIndex]).toBe(s.tireur.uid);
    }
  });

  it('frappe de près, sans dépenser de flèche', () => {
    const s = scene(REGLES_DU_JOUR, true);
    const fleches = s.tireur.shots;
    expect(applyCombatAction(s.state, { kind: 'attack', unit: s.tireur.uid, target: s.proche.uid }).ok).toBe(true);
    expect(s.proche.count).toBeLessThan(30);
    expect(s.tireur.shots).toBe(fleches);
  });

  it('retire dès que plus personne ne le touche', () => {
    const libre = scene(REGLES_DU_JOUR, false);
    expect(tireurColle(libre.combat, libre.tireur)).toBe(false);
    expect(tirer(libre, libre.loin).ok).toBe(true);
    const s = scene(REGLES_DU_JOUR, true);
    expect(tireurColle(s.combat, s.tireur)).toBe(true);
    s.proche.alive = false;
    s.proche.count = 0;
    expect(tirer(s, s.loin).ok).toBe(true);
  });

  it('un allié à côté ne gêne personne, et une troupe de mêlée n’est pas un tireur', () => {
    const s = scene(REGLES_DU_JOUR, true);
    expect(tireurColle(s.combat, s.proche)).toBe(false);
    s.proche.side = s.tireur.side;
    expect(tireurColle(s.combat, s.tireur)).toBe(false);
  });

  it('frappe moitié moins fort de son arme secondaire, riposte comprise ; les autres frappent comme avant', () => {
    const coup = (regles: number, qui: CreatureId, retaliation: boolean): number => {
      const s = scene(regles, true, qui);
      return averageDamage(s.combat, s.tireur, s.proche, { ranged: false, retaliation }).damage;
    };
    for (const riposte of [false, true]) {
      for (const qui of TIREURS) {
        const avant = coup(4, qui, riposte);
        expect(avant).toBeGreaterThan(0);
        expect(coup(5, qui, riposte) / avant, qui).toBeCloseTo(0.5, 1);
      }
      expect(coup(5, 'granit_t1', riposte)).toBe(coup(4, 'granit_t1', riposte));
    }
    const s = scene(5, true);
    expect(damageRange(s.combat, s.tireur, s.proche, false).modifiers).toContainEqual(expect.objectContaining({ label: 'Arme secondaire' }));
  });
});

it('une partie déjà commencée garde ses règles : le tireur collé y tire encore, à moitié', () => {
  for (const regles of [undefined, 2, 3, 4]) {
    const s = scene(regles, true);
    expect(tireurColle(s.combat, s.tireur)).toBe(false);
    expect(damageRange(s.combat, s.tireur, s.loin, true).modifiers).toContainEqual({ label: 'Tir gêné au corps à corps', bp: -5000 });
    expect(tirer(s, s.loin).ok).toBe(true);
  }
});

it('l’ordinateur, collé, frappe au lieu de tirer', () => {
  for (const profil of ['prudent', 'equilibre'] as const) {
    const s = scene(REGLES_DU_JOUR, true);
    for (const p of Object.values(s.state.players)) { p.kind = 'ia'; p.aiProfile = profil; }
    expect(chooseCombatAction(s.state, s.combat)).toMatchObject({ kind: 'attack', target: s.proche.uid });
  }
});

it('l’ordinateur, collé par plus fort que lui, se dégage s’il le peut, et cogne sinon : il ne se fige pas', () => {
  const face = (entrave: boolean): Scene => {
    const s = scene(REGLES_DU_JOUR, true, 'granit_t3', ['granit_t6', 12]);
    for (const p of Object.values(s.state.players)) { p.kind = 'ia'; p.aiProfile = 'equilibre'; }
    s.combat.round = 5;
    if (entrave) s.proche.effects.push({ id: FX.root, source: 'essai', kind: 'root', value: 0, turnsLeft: 3 });
    return s;
  };
  /* son voisin ne peut pas le suivre : un pas en arrière, et il tire au tour d'après */
  const libre = face(true);
  const pas = chooseCombatAction(libre.state, libre.combat);
  expect(pas.kind).toBe('move');
  expect(applyCombatAction(libre.state, pas).ok).toBe(true);
  expect(tireurColle(libre.combat, libre.tireur)).toBe(false);
  /* rattrapé quoi qu'il fasse, il frappe */
  const pris = face(false);
  expect(chooseCombatAction(pris.state, pris.combat)).toMatchObject({ kind: 'attack', target: pris.proche.uid });
});
