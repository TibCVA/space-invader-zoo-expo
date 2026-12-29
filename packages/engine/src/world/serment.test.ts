/** Le serment du comté : une grande guerre se gagne aussi en tenant le pays, et les autres ont le temps de l'empêcher. */
import { describe, expect, it } from 'vitest';
import { createGame } from '../core/index.js';
import { testSetup, testWorld } from '../core/test-helpers.js';
import type { GameSetup, GameState, PlayerId } from '../types.js';
import { sermentEnCours, seuilDuSerment } from './serment.js';
import { checkVictory, objectiveSentence } from './victory.js';

const partie = (regles = 4, victory: GameSetup['victory'] = 'derniere_banniere'): GameState => createGame({ ...testSetup(7, 3), victory, regles }, testWorld(7));

/** Ce clan tient exactement `n` cités ; sa capitale d'abord, puis celles qui ne sont à personne. */
function tenir(s: GameState, p: PlayerId, n: number): void {
  const siennes = [...Object.values(s.towns).filter((t) => t.owner === p), ...Object.values(s.towns).filter((t) => t.owner === null)].slice(0, n);
  for (const t of Object.values(s.towns)) if (t.owner === p) t.owner = null;
  for (const t of siennes) t.owner = p;
  s.players[p]!.towns = siennes.map((t) => t.uid);
}
const textes = (s: GameState): string[] => checkVictory(s).flatMap((e) => (e.type === 'Notice' ? [e.text] : []));

describe('le serment du comté', () => {
  it('annonce la domination, la rappelle, puis donne la partie au bout des jours promis', () => {
    const s = partie();
    const seuil = seuilDuSerment(s)!;
    expect(seuil.cites).toBeGreaterThan(seuil.avecTresor);
    tenir(s, 'P1', seuil.cites - 1);
    expect(textes(s)).toEqual([]);
    tenir(s, 'P1', seuil.cites);
    expect(textes(s).join()).toContain('prêtera serment');
    expect(textes(s)).toEqual([]);
    expect(sermentEnCours(s)).toMatchObject({ player: 'P1', reste: 14 });
    expect(objectiveSentence(s)).toContain('Dans 14 jours');
    const annonces: number[] = [];
    for (let j = 0; j < 14; j++) {
      s.turn++;
      if (textes(s).length) annonces.push(sermentEnCours(s)!.reste);
      expect(checkVictory(s)).toEqual([]);
      if (s.phase === 'termine') break;
    }
    expect(annonces).toEqual([7, 3, 2, 1, 0]);
    expect(s).toMatchObject({ phase: 'termine', winner: 'P1' });
  });

  it('se rompt le matin où une cité manque, et tout le compte repart', () => {
    const s = partie();
    const { cites } = seuilDuSerment(s)!;
    tenir(s, 'P1', cites);
    checkVictory(s);
    s.turn += 13;
    checkVictory(s);
    /* perdue puis reprise dans la journée : rien n'est rompu */
    tenir(s, 'P1', cites - 1);
    expect(textes(s).join()).toContain('perd pied');
    expect(textes(s)).toEqual([]);
    expect(sermentEnCours(s)).toMatchObject({ reste: 1, perdPied: true });
    tenir(s, 'P1', cites);
    expect(textes(s)).toEqual([]);
    tenir(s, 'P1', cites - 1);
    s.turn += 1;
    expect(textes(s).join()).toContain('rompu');
    expect(sermentEnCours(s)).toBeNull();
    tenir(s, 'P1', cites);
    checkVictory(s);
    s.turn += 13;
    checkVictory(s);
    expect(s.phase).not.toBe('termine');
  });

  it('continue pour qui reprend sa cité avant la nuit', () => {
    const s = partie();
    const { cites } = seuilDuSerment(s)!;
    tenir(s, 'P1', cites);
    checkVictory(s);
    tenir(s, 'P1', cites - 1);
    checkVictory(s);
    tenir(s, 'P1', cites);
    s.turn += 1;
    expect(textes(s).join()).toContain('repris pied');
    expect(sermentEnCours(s)).toMatchObject({ player: 'P1', reste: 13, perdPied: false });
  });

  it('demande moins de cités à qui tient la Maison du Trésor', () => {
    const s = partie();
    const tresor = Object.values(s.objects).find((o) => o.kind === 'maison_tresor')!;
    tenir(s, 'P1', seuilDuSerment(s)!.avecTresor);
    checkVictory(s);
    expect(sermentEnCours(s)).toBeNull();
    tresor.owner = 'P1';
    expect(textes(s).join()).toContain('la Maison du Trésor');
    expect(sermentEnCours(s)?.player).toBe('P1');
  });

  it('moitié contre moitié, le pays n’est à personne', () => {
    const s = partie();
    const { cites, total } = seuilDuSerment(s)!;
    expect(cites).toBe(Math.ceil(total / 2));
    tenir(s, 'P1', cites);
    s.players.P2!.towns = [...s.players.P1!.towns];
    checkVictory(s);
    expect(sermentEnCours(s)).toBeNull();
  });

  it('ne change ni les parties déjà commencées, ni la partie d’une soirée', () => {
    for (const s of [partie(3), partie(1), partie(4, 'conquerant')]) {
      tenir(s, 'P1', Object.keys(s.towns).length - 2);
      s.turn += 20;
      checkVictory(s);
      s.turn += 20;
      if (s.phase !== 'termine') checkVictory(s);
      expect(sermentEnCours(s)).toBeNull();
      expect(s.endReason ?? '').not.toContain('serment');
    }
  });
});
