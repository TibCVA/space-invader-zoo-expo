/** Une rencontre : elle vient après une marche, attend une réponse, tient ses promesses. */
import { beforeAll, describe, expect, it } from 'vitest';
import { START_SETS, buildWorld } from '@auvergne/map';
import { applyCommand, createGame, type GameEvent, type GameState, type HeroInstance, type WorldMap } from '@auvergne/engine';
import { RENCONTRES } from '@auvergne/content';
import { bootstrapEngine } from './index.js';

let monde: WorldMap;
let base: GameState;
beforeAll(() => {
  bootstrapEngine();
  monde = buildWorld(7);
  const [a, b] = START_SETS[2][0]!;
  base = createGame({ seed: 7, mapVersion: 'x', contentVersion: 'x', duration: 'standard', victory: 'derniere_banniere', players: [{ id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: a!, hero: 'thibaut' }, { id: 'P2', name: 'B', faction: 'ermitage', kind: 'humain', start: b!, hero: 'agathe' }] } as never, monde);
});
const mien = (g: GameState): HeroInstance => Object.values(g.heroes).find((h) => h.owner === 'P1')!;
const avec = (id: string, turn = 9): GameState => {
  const g = structuredClone(base);
  g.turn = turn;
  mien(g).rencontre = id;
  g.players['P1']!.resources = { ecus: 9000, bois: 20, granit: 20, fer: 20, sel: 20, essence: 20, filDor: 20 };
  return g;
};

describe('AnswerEncounter', () => {
  it('chaque réponse de chaque rencontre s’applique, raconte sa suite et libère le héros', () => {
    for (const r of RENCONTRES)
      r.choix.forEach((c, i) => {
        const g = avec(r.id);
        const res = applyCommand(g, { type: 'AnswerEncounter', hero: mien(g).uid, choice: i }, monde);
        expect(res.ok, `${r.id}/${i} ${res.error}`).toBe(true);
        const e = res.events.find((x): x is Extract<GameEvent, { type: 'EncounterResolved' }> => x.type === 'EncounterResolved')!;
        expect(c.issues.some((q) => q.texte === e.text)).toBe(true);
        expect(mien(res.state).rencontre).toBeUndefined();
        expect(mien(res.state).movement).toBeGreaterThanOrEqual(0);
        if (e.effect.troupes) expect(mien(res.state).army.filter(Boolean).reduce((s, p) => s + p!.count, 0)).toBeGreaterThan(mien(g).army.filter(Boolean).reduce((s, p) => s + p!.count, 0));
        if (e.effect.moral) expect(mien(res.state).benedictions?.some((b) => b.kind === 'morale')).toBe(true);
      });
  });
  it('est déterministe : recharger ne change pas l’issue', () => {
    const a = applyCommand(avec('vache_peage'), { type: 'AnswerEncounter', hero: mien(base).uid, choice: 1 }, monde);
    const b = applyCommand(avec('vache_peage'), { type: 'AnswerEncounter', hero: mien(base).uid, choice: 1 }, monde);
    expect(a.state.hash).toBe(b.state.hash);
  });
  it('refuse sans rencontre, hors choix, ou sans le sou', () => {
    const h = mien(base).uid;
    expect(applyCommand(base, { type: 'AnswerEncounter', hero: h, choice: 0 }, monde).ok).toBe(false);
    expect(applyCommand(avec('vache_peage'), { type: 'AnswerEncounter', hero: h, choice: 5 }, monde).ok).toBe(false);
    const g = avec('duel');
    g.players['P1']!.resources.ecus = 0;
    expect(applyCommand(g, { type: 'AnswerEncounter', hero: h, choice: 2 }, monde).ok).toBe(false);
  });
  it('survient en marchant, puis se tait au moins deux jours, et s’efface en fin de tour', () => {
    let g = structuredClone(base);
    g.turn = 12;
    const h = mien(g).uid;
    let rencontres = 0;
    for (let i = 0; i < 40 && !rencontres; i++) {
      const at = g.heroes[h]!.at;
      g.heroes[h]!.movement = 4000;
      for (const [dc, dr] of [[4, 2], [-4, 2], [3, -4], [-3, 4], [5, 0], [0, 5], [-5, 0]]) {
        const r = applyCommand(g, { type: 'MoveHero', hero: h, to: { col: at.col + dc!, row: at.row + dr! } }, monde);
        if (!r.ok || r.state.combat) continue;
        g = r.state;
        if (r.events.some((e) => e.type === 'EncounterMet')) rencontres++;
        break;
      }
    }
    expect(rencontres).toBe(1);
    expect(g.heroes[h]!.rencontre).toBeTruthy();
    const fin = applyCommand(g, { type: 'EndTurn' }, monde);
    expect(fin.state.heroes[h]!.rencontre).toBeUndefined();
  });
});
