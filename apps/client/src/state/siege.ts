/**
 * Le siège d'ouverture : dix minutes sous les murs d'Agathe, pour apprendre à se battre avant d'apprendre à marcher.
 * C'est une vraie partie, prise au jour où Thomas arrive devant la porte : le moteur fait tout le reste.
 */
import { applyCommand, createGame, createRng, treveJusquau, type ArmyStack, type GameSetup, type GameState, type WorldMap } from '@auvergne/engine';
import { CONTENT_VERSION } from '@auvergne/content';
import { CARTE_DE_SOIREE, construireMonde } from '@auvergne/map/versions';

const SETUP: GameSetup = {
  seed: 20260704,
  mapVersion: CARTE_DE_SOIREE,
  contentVersion: CONTENT_VERSION,
  duration: 'standard',
  victory: 'conquerant',
  players: [
    { id: 'P1', name: 'Vous', faction: 'granit', kind: 'humain', start: 'arconsat', hero: 'thomas' },
    { id: 'P2', name: 'Agathe', faction: 'ermitage', kind: 'ia', aiProfile: 'equilibre', start: 'viscomtat', hero: 'agathe' },
  ],
};

const troupe = (l: readonly (readonly [string, number])[]): (ArmyStack | null)[] => Array.from({ length: 7 }, (_, i) => (l[i] ? { creature: l[i][0], count: l[i][1] } : null));

/** Les deux armées, telles qu'elles se trouvent au matin du siège. */
export const ARMEES = {
  thomas: [['granit_t1_up', 40], ['granit_t2', 24], ['granit_t3', 20], ['granit_t5', 9], ['granit_t6', 5], ['granit_t7', 1]],
  agathe: [['ermitage_t1', 46], ['ermitage_t2', 22], ['ermitage_t3', 15], ['ermitage_t4', 13], ['ermitage_t5', 6], ['ermitage_t6', 3]],
} as const satisfies Record<string, readonly (readonly [string, number])[]>;

/** Des murs qui tiennent deux pierres, pour que la brèche se fasse attendre un peu. */
const SOLIDITE = 800;

/** Thomas sous les murs, Agathe derrière. `graine` ne décide que des dés : le champ, lui, est toujours le même. */
export function monterLeSiege(world: WorldMap, graine: number): GameState {
  const g = createGame(SETUP, world);
  g.rng = createRng(graine);
  g.turn = treveJusquau(g) + 4;
  const chef = (j: 'P1' | 'P2') => g.heroes[g.players[j]!.heroes[0]!]!;
  const [thomas, agathe] = [chef('P1'), chef('P2')];
  const cite = g.towns[g.players['P2']!.towns[0]!]!;
  Object.assign(thomas, {
    level: 6, vaillance: 5, garde: 4, mystique: 5, savoir: 4, mana: 40, manaMax: 40,
    skills: [{ skill: 'balistique', rank: 1 }, { skill: 'tactique', rank: 1 }, { skill: 'reconnaissance', rank: 1 }],
    spells: ['braises_1', 'braises_2', 'braises_4', 'sources_1'],
    army: troupe(ARMEES.thomas),
  });
  Object.assign(agathe, {
    level: 5, at: { ...cite.at }, inTown: cite.uid,
    army: troupe(ARMEES.agathe),
  });
  cite.garrison = troupe([]);
  cite.built = [...new Set([...cite.built, 'palissade', 'rempart', 'tours'])];

  /* un dernier pas vers la porte : le siège s'ouvre comme dans n'importe quelle partie */
  Object.assign(g, { turnOrder: ['P1', 'P2'], activePlayer: 'P1' });
  thomas.at = { col: cite.at.col, row: cite.at.row + 1 };
  const r = applyCommand(g, { type: 'MoveHero', hero: thomas.uid, to: cite.at }, world);
  if (!r.ok || !r.state.combat?.siege) throw new Error(r.error ?? 'Le siège ne s’est pas ouvert.');
  for (const o of r.state.combat.obstacles) if (o.hpMax && o.kind !== 'tour') o.hp = o.hpMax = SOLIDITE;
  return r.state;
}

/** Toujours le même pays : on ne le relève qu'une fois, même si l'on recommence dix sièges. */
let pays: Promise<WorldMap> | null = null;
export async function siegeDOuverture(): Promise<{ state: GameState; world: WorldMap; setup: GameSetup }> {
  const world = await (pays ??= construireMonde(SETUP.mapVersion, SETUP.seed).catch((e: unknown) => {
    pays = null;
    throw e;
  }));
  return { state: monterLeSiege(world, Math.floor(Math.random() * 1e9)), world, setup: SETUP };
}
