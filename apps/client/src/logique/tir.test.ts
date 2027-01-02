/** Ce que l'écran propose à un tireur collé par l'ennemi : frapper, pas tirer. */
import { FX, REGLES_DU_JOUR, applyCombatAction, type CombatState, type CombatUnit, type GameState } from '@auvergne/engine';
import { army, makeBattle } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from '@auvergne/game';
import { describe, expect, it } from 'vitest';
import { actionAttaque, apercu, approches, meilleureApproche, peutTirer, tirEmpeche } from './combat.js';

bootstrapEngine();

function scene(regles: number, colle: boolean): { g: GameState; c: CombatState; tireur: CombatUnit; proche: CombatUnit; loin: CombatUnit } {
  const { state: g, combat: c } = makeBattle({ attackerArmy: army(['granit_t3', 20]), defenderArmy: army(['granit_t1', 30], ['granit_t1', 30]), regles });
  delete c.placement;
  c.obstacles = [];
  const [tireur, proche, loin] = c.units as [CombatUnit, CombatUnit, CombatUnit];
  tireur.at = { col: 3, row: 5 };
  proche.at = { col: colle ? 4 : 12, row: 5 };
  loin.at = { col: 13, row: 1 };
  c.order = [tireur.uid, proche.uid, loin.uid];
  c.activeIndex = 0;
  return { g, c, tireur, proche, loin };
}

describe('un tireur au contact', () => {
  it('se voit proposer de frapper son voisin, et plus de tirer au loin', () => {
    const { g, c, tireur, proche, loin } = scene(REGLES_DU_JOUR, true);
    expect(tirEmpeche(c, tireur)).toBe(true);
    expect(peutTirer(c, tireur, loin)).toBe(false);
    expect(approches(c, tireur, loin)).toEqual([]);
    const a = meilleureApproche(approches(c, tireur, proche));
    expect(a).not.toBeNull();
    const vu = apercu(c, tireur, proche, a);
    expect(vu.tir).toBe(false);
    expect(vu.mods).toContainEqual(expect.objectContaining({ label: 'Arme secondaire' }));
    expect(applyCombatAction(g, actionAttaque(tireur, proche, a)).ok).toBe(true);
  });

  it('tire tant que personne ne le touche, et se tait sans rien dire quand il n’a plus de flèche', () => {
    const libre = scene(REGLES_DU_JOUR, false);
    expect(tirEmpeche(libre.c, libre.tireur)).toBe(false);
    expect(peutTirer(libre.c, libre.tireur, libre.loin)).toBe(true);
    const vide = scene(REGLES_DU_JOUR, true);
    vide.tireur.shots = 0;
    expect(tirEmpeche(vide.c, vide.tireur)).toBe(false);
    /* aveuglée, elle ne peut pas frapper non plus : on ne le lui conseille pas */
    const aveugle = scene(REGLES_DU_JOUR, true);
    aveugle.tireur.effects.push({ id: FX.blind, source: 'essai', kind: 'blind', value: 0, turnsLeft: 1 });
    expect(tirEmpeche(aveugle.c, aveugle.tireur)).toBe(false);
  });

  it('tire encore dans une partie commencée sous les règles 4', () => {
    const { c, tireur, loin } = scene(4, true);
    expect(tirEmpeche(c, tireur)).toBe(false);
    expect(peutTirer(c, tireur, loin)).toBe(true);
  });
});
