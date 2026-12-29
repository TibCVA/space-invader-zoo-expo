/** Règles 2 : un héros qui marche sur un des siens le rejoint, et ils se passent troupes et trésors. */
import { describe, expect, it } from 'vitest';
import type { GameState, HeroInstance, WorldMap } from '../types.js';
import { applyCommand, cloneState, computePath, peuventSEchanger } from './index.js';
import { heroOf, newGame } from './test-helpers.js';

function deuxCousins(): { state: GameState; world: WorldMap; a: HeroInstance; b: HeroInstance } {
  const { state, world } = newGame(11);
  const a = state.heroes[heroOf(state, 'P1')]!;
  a.movement = a.movementMax = 9000;
  state.players.P1!.fog.fill(2);
  const b: HeroInstance = { ...structuredClone(a), uid: 'cousin', at: { col: a.at.col + 6, row: a.at.row + 6 }, inTown: null, army: [null, null, null, null, null, null, null], artifacts: {}, backpack: [] };
  state.heroes.cousin = b;
  state.players.P1!.heroes.push('cousin');
  return { state, world, a, b };
}

describe('deux héros de la même maison', () => {
  it('se rejoignent : le dernier pas ne se paie pas, et l’écran sait qui a rejoint qui', () => {
    const { state, world, a, b } = deuxCousins();
    const seuil = computePath(world, state, a, b.at)!;
    const ordre = { type: 'MoveHero', hero: a.uid, to: b.at } as const;
    const r = applyCommand(state, ordre, world);
    expect(r.events.filter((e) => e.type === 'HeroesMet' || e.type === 'HeroBlocked')).toEqual([{ type: 'HeroesMet', hero: a.uid, autre: 'cousin' }]);
    expect(r.state.heroes[a.uid]).toMatchObject({ at: seuil.path.at(-2)!, path: null, movement: 9000 - seuil.costs.slice(0, -1).reduce((x, y) => x + y, 0) });
    /* déjà voisins : rien à marcher, donc rien à accepter ; l'ordinateur ne tourne pas en rond */
    expect(applyCommand(r.state, ordre, world).ok).toBe(false);
  });

  it('se passent des troupes et des trésors, côte à côte et pas de plus loin', () => {
    const { state, world, a, b } = deuxCousins();
    const troupes = { type: 'SwapArmy', a: { kind: 'hero', uid: a.uid }, b: { kind: 'hero', uid: b.uid }, slotA: 0, slotB: 3, count: 1 } as const;
    expect(applyCommand(state, troupes, world)).toMatchObject({ ok: false, error: 'Les deux armées doivent se trouver au même endroit.' });

    a.at = { col: b.at.col + 1, row: b.at.row };
    const r = applyCommand(state, troupes, world);
    expect(r.ok).toBe(true);
    expect(r.state.heroes.cousin!.army[3]).toMatchObject({ count: 1 });

    /* une partie commencée avant la V3 aussi */
    const g = cloneState(state);
    delete g.regles;
    expect(applyCommand(g, troupes, world).ok).toBe(true);
  });

  it('un trésor donné se porte tout de suite si la place est libre, sinon il va dans la besace', () => {
    const { state, world, a, b } = deuxCousins();
    a.at = { col: b.at.col + 1, row: b.at.row };
    a.artifacts = { pieds: 'chausses_du_colporteur' };
    a.backpack = ['chausses_du_colporteur'];
    const don = { type: 'GiveArtifact', from: a.uid, to: b.uid, artifact: 'chausses_du_colporteur' } as const;
    const un = applyCommand(state, { ...don, slot: 'pieds' }, world).state;
    expect([un.heroes[a.uid]!.artifacts, un.heroes.cousin!.artifacts]).toEqual([{}, { pieds: 'chausses_du_colporteur' }]);
    const deux = applyCommand(un, don, world).state;
    expect([deux.heroes[a.uid]!.backpack, deux.heroes.cousin!.backpack]).toEqual([[], ['chausses_du_colporteur']]);
    expect(applyCommand(deux, don, world)).toMatchObject({ ok: false, error: 'Chausses du colporteur n’est plus là.' });
  });

  it('ne se passent rien si l’un d’eux est à terre', () => {
    const { state, a, b } = deuxCousins();
    a.at = { col: b.at.col + 1, row: b.at.row };
    expect(peuventSEchanger(state, a, b)).toBe(true);
    b.downUntilTurn = state.turn + 2;
    expect(peuventSEchanger(state, a, b)).toBe(false);
  });
});
