/** Règles 1 : la place est déjà prise par un héros de la même maison, celui qui arrive s'arrête devant et on dit à qui parler. */
import { expect, it } from 'vitest';
import type { GameEvent } from '../types.js';
import { applyCommand, computePath } from './index.js';
import { heroOf, newGame } from './test-helpers.js';

it('le héros arrêté par un des siens le nomme, qu’il ait fait des pas ou non', () => {
  const { state, world } = newGame(11);
  delete state.regles;
  const marcheur = state.heroes[heroOf(state, 'P1')]!;
  marcheur.movement = marcheur.movementMax = 9000;
  state.players.P1!.fog.fill(2);
  const but = { col: marcheur.at.col + 6, row: marcheur.at.row + 6 };
  state.heroes.gene = { ...structuredClone(marcheur), uid: 'gene', at: but };
  state.players.P1!.heroes.push('gene');
  const seuil = computePath(world, state, marcheur, but)!.path.at(-2)!;

  const barrage = (l: readonly GameEvent[]): string | undefined => l.find((e) => e.type === 'HeroBlocked')?.reason;
  const ordre = { type: 'MoveHero', hero: marcheur.uid, to: but } as const;
  const r = applyCommand(state, ordre, world);
  expect(r.ok).toBe(true);
  expect(r.state.heroes[marcheur.uid]!.at).toEqual(seuil);
  expect(barrage(r.events)).toMatch(/occupe le passage/);
  expect(barrage(r.events)).not.toContain('gene');
  expect(applyCommand(r.state, ordre, world)).toMatchObject({ ok: false, error: barrage(r.events) });

  /* la fatigue n'est pas un obstacle : elle ne mérite pas de vignette */
  marcheur.movement = 150;
  expect(barrage(applyCommand(state, ordre, world).events)).toBeUndefined();
});
