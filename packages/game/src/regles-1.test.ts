/**
 * Les parties commencées avant la V3 gardent leurs batailles, coup pour coup.
 *
 * Ces empreintes ont été relevées sur le commit e35faa5, avant la première règle nouvelle. Si l'une d'elles bouge, c'est
 * qu'une règle a fui dans les parties en cours des cousins : on corrige le moteur, jamais l'empreinte.
 */
import { expect, it } from 'vitest';
import { ARTIFACTS, CREATURES, PIECES_D_EN_BAS, SKILLS, SPELLS } from '@auvergne/content';
import { autoResolve, createRng, hashState, nextInt, resolveCombatOutcome, startCombat, type ArmyStack, type HeroInstance, type SkillRank, type Terrain, type WeatherKind } from '@auvergne/engine';
import { makeHero, makeState } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from './index.js';

bootstrapEngine();

const EMPREINTES = [
  'd377020c5c0ef834',
  'eda535cb2e99bd92',
  'e9d84c5d65bb0624',
  '5fd119e57a90ad13',
  '8fafe7467cbb35e2',
  '9dbad6fb3f072ca6',
  'f6590914231eeb53',
  'c611f0f9c6edabe0',
];

const EN_BAS = new Set(PIECES_D_EN_BAS.map((a) => a.id));
const TERRAINS: Terrain[] = ['prairie', 'foret', 'pente', 'humide', 'rocher', 'lande', 'route', 'falaise'];
const CIELS: WeatherKind[] = ['eclaircie', 'pluie', 'givre', 'vent'];
const HEROS = ['thibaut', 'agathe', 'paul', 'mathilde', 'roxane', 'loic', 'alice', 'gustave'];

/** Six batailles tirées de la même graine : armées, capitaines, ciel, terrain, et un siège sur trois. */
function serie(n: number): string {
  const des = createRng(4200 + n);
  const tirer = (k: number): number => nextInt(des, 0, k - 1);
  const parmi = <T>(l: readonly T[]): T => l[tirer(l.length)]!;
  /* le vivier est celui du jour où l'empreinte fut prise : ni les gens d'En-Bas ni la Cour des Fades n'y entrent */
  const betes = Object.keys(CREATURES).filter((id) => ['granit', 'ermitage'].includes(CREATURES[id]!.faction)).sort();
  const sorts = Object.values(SPELLS).filter((s) => s.scope !== 'aventure').map((s) => s.id).sort();
  const armee = (clan: string): (ArmyStack | null)[] =>
    Array.from({ length: 7 }, (_, i) => (tirer(5) === 0 ? null : { creature: tirer(9) === 0 ? parmi(betes) : `${clan}_t${String(i + 1)}${tirer(2) ? '_up' : ''}`, count: 1 + tirer(60 >> i) }));
  const chef = (uid: string, owner: 'P1' | 'P2'): HeroInstance =>
    makeHero(uid, owner, {
      def: parmi(HEROS), level: 1 + tirer(12), vaillance: tirer(9), garde: tirer(9), mystique: tirer(9), savoir: tirer(9), mana: tirer(120), manaMax: 120,
      skills: Object.keys(SKILLS).sort().filter(() => tirer(4) === 0).map((skill) => ({ skill, rank: (1 + tirer(3)) as SkillRank })),
      spells: sorts.filter(() => tirer(4) === 0),
      artifacts: { talisman: parmi(Object.keys(ARTIFACTS).filter((id) => !EN_BAS.has(id)).sort()) },
    } as Partial<HeroInstance>);
  const vu: unknown[] = [];
  for (let b = 0; b < 6; b++) {
    const state = makeState(tirer(1_000_000), parmi(CIELS));
    const [a, d] = [tirer(4) ? chef('H1', 'P1') : null, tirer(4) ? chef('H2', 'P2') : null];
    if (a) state.heroes.H1 = a;
    if (d) state.heroes.H2 = d;
    const clans = parmi([['granit', 'ermitage'], ['ermitage', 'granit'], ['granit', 'granit']]);
    const siege = b % 3 === 2;
    startCombat(state, {
      attacker: { player: 'P1', hero: a ? 'H1' : null, army: [...armee(clans[0]!)] },
      defender: { player: d ? 'P2' : null, hero: d ? 'H2' : null, town: null, army: armee(clans[1]!), ...(siege ? { place: { walls: 1 + tirer(4), towers: tirer(5), faction: parmi(['granit', 'ermitage'] as const) } } : {}) },
      terrain: parmi(TERRAINS),
      region: parmi(['coeur_bois_noirs', 'vallee_durolle', 'grande_chaussee'] as const),
      siege,
    });
    const evenements = autoResolve(state);
    const fin = structuredClone(state.combat);
    vu.push(fin, evenements, resolveCombatOutcome(state), state.heroes, { ...state.rng });
  }
  return hashState({ vu });
}

it.each(EMPREINTES.map((e, i) => [i, e] as const))('règles 1, série %i : la même bataille, le même résultat', (i, empreinte) => {
  expect(serie(i)).toBe(empreinte);
});
