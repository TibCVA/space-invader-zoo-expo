/**
 * Le banc des batailles : `pnpm batailles`, moins de deux minutes.
 *
 * Trois questions auxquelles seul un grand nombre de batailles répond : les deux clans se valent-ils à chaque étape
 * d'une partie, un siège à forces égales finit-il à une heure raisonnable, un mage vaut-il un guerrier ? À relancer
 * dès qu'on touche à une créature, à un sort, aux murs ou à la conduite de l'ordinateur.
 *
 *   pnpm batailles [--n 40] [--regles 2] [--seulement clans|sieges|heros]
 */
import { pathToFileURL } from 'node:url';
import { CREATURES, HEROES } from '@auvergne/content';
import { REGLES_DU_JOUR, autoResolve, heroCombatBonuses, primaryWeights, skillEffects, sortsDeLaGuilde, type ArmyStack, type FactionId, type HeroInstance, type HeroId, type SkillRank, type Terrain } from '@auvergne/engine';
import { makeBattle, makeHero } from '@auvergne/engine/combat/testkit';
import { bootstrapEngine } from '@auvergne/game';

bootstrapEngine();

export type Armee = (ArmyStack | null)[];

/** Une étape d'une partie : tant de semaines de recrues, jusqu'à tel rang, améliorées ou non. */
export interface Etape {
  nom: string;
  semaines: number;
  rangs: number;
  ameliores: boolean;
}
export const ETAPES: readonly Etape[] = [
  { nom: '2 semaines, rangs 1 à 3', semaines: 2, rangs: 3, ameliores: false },
  { nom: '2 semaines, rangs 1 à 4', semaines: 2, rangs: 4, ameliores: false },
  { nom: '3 semaines, rangs 1 à 5', semaines: 3, rangs: 5, ameliores: false },
  { nom: '4 semaines, rangs 1 à 6', semaines: 4, rangs: 6, ameliores: false },
  { nom: '5 semaines, rangs 1 à 7', semaines: 5, rangs: 7, ameliores: false },
  { nom: '6 semaines, tout amélioré', semaines: 6, rangs: 7, ameliores: true },
];

export function armee(clan: FactionId, e: Etape): Armee {
  return Array.from({ length: 7 }, (_, i) => {
    const creature = `${clan}_t${String(i + 1)}${e.ameliores ? '_up' : ''}`;
    return i < e.rangs ? { creature, count: CREATURES[creature]!.growth * e.semaines } : null;
  });
}

const GUERRIERS: readonly HeroId[] = ['paul', 'jean', 'matthieu', 'roxane', 'georges', 'gustave'];
const MAGES: readonly HeroId[] = ['anastasia', 'mathilde', 'alice', 'ines', 'come', 'lise'];

/**
 * Le capitaine moyen d'un niveau : ses points vont où ses poids les envoient, ses rangs à ses compétences préférées,
 * et il a copié les sorts de la guilde que l'on a d'ordinaire à ce niveau.
 */
export function capitaine(uid: string, owner: 'P1' | 'P2', def: HeroId, niveau: number, graine: number): HeroInstance {
  const d = HEROES[def]!;
  const h = makeHero(uid, owner, { def, level: niveau, vaillance: d.start.vaillance, garde: d.start.garde, mystique: d.start.mystique, savoir: d.start.savoir });
  const part = { vaillance: 0, garde: 0, mystique: 0, savoir: 0 };
  for (let n = 2; n <= niveau; n++) {
    const poids = primaryWeights(h, n);
    const total = poids.reduce((s, p) => s + p.weight, 0);
    for (const p of poids) part[p.stat] += p.weight / total;
    const gagne = poids.map((p) => p.stat).sort((x, y) => part[y] - part[x])[0]!;
    part[gagne] -= 1;
    h[gagne] += 1;
  }
  const rangs = new Map(d.start.skills.map((s) => [s.skill, s.rank as number]));
  const preferees = Object.entries(d.skillWeights).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0) || (a[0] < b[0] ? -1 : 1)).map(([s]) => s).slice(0, 6);
  for (let n = 2; n <= niveau; n++) {
    const s = preferees.filter((x) => (rangs.get(x) ?? 0) < 3).sort((a, b) => (rangs.get(a) ?? 0) - (rangs.get(b) ?? 0) || preferees.indexOf(a) - preferees.indexOf(b))[0];
    if (s) rangs.set(s, (rangs.get(s) ?? 0) + 1);
  }
  h.skills = [...rangs].map(([skill, rank]) => ({ skill, rank: rank as SkillRank }));
  h.spells = [...new Set([...d.start.spells, ...sortsDeLaGuilde(graine, { uid: 'T1' }, Math.min(5, 1 + Math.floor(niveau / 3)))])];
  const reserve = h.skills.flatMap((s) => skillEffects(s.skill, s.rank)).reduce((n, e) => (e.kind === 'mana_max_bp' ? n + e.bp - 10000 : n), 10000);
  h.mana = h.manaMax = Math.floor((heroCombatBonuses(h).savoir * 10 * reserve) / 10000);
  return h;
}

export interface Reglage {
  regles: number;
  terrain?: Terrain;
  /** palier de muraille d'un siège, 1 à 4 */
  murs?: number;
  capitaines?: (graine: number) => [HeroInstance, HeroInstance];
}
export interface Bilan {
  /** part des batailles gagnées par la première armée, en % */
  victoires: number;
  rounds: number;
  /** batailles closes sans vainqueur sur le terrain, en % */
  enlisees: number;
  fuites: number;
  mana: number;
}

/** Fait battre deux armées `n` fois ; hors siège, chacune attaque une fois sur deux. */
export function duels(a: Armee, b: Armee, n: number, r: Reglage): Bilan {
  const total = { victoires: 0, rounds: 0, enlisees: 0, fuites: 0, mana: 0 };
  let joues = 0;
  for (let i = 0; i < n; i++) {
    for (const inverse of r.murs ? [false] : [false, true]) {
      const seed = 1000 + i * 17 + (inverse ? 7 : 0);
      const chefs = r.capitaines?.(seed);
      const [x, y] = inverse ? [b, a] : [a, b];
      const [hx, hy] = chefs ? (inverse ? [chefs[1], chefs[0]] : chefs) : [undefined, undefined];
      const avant = chefs ? chefs[0].mana : 0;
      const { state, combat } = makeBattle({
        seed,
        regles: r.regles,
        terrain: r.terrain ?? 'prairie',
        region: 'pays_noiretable',
        attackerArmy: structuredClone(x),
        defenderArmy: structuredClone(y),
        ...(hx && hy ? { attackerHero: { ...hx, owner: 'P1' }, defenderHero: { ...hy, owner: 'P2' } } : {}),
        ...(r.murs ? { siege: true, place: { walls: r.murs, towers: [0, 0, 2, 4][r.murs - 1]!, faction: 'granit' } } : {}),
      });
      state.players.P1.kind = state.players.P2.kind = 'ia';
      autoResolve(state);
      joues++;
      total.rounds += combat.round;
      if ((combat.winner === 0) !== inverse) total.victoires++;
      if (combat.fuite) total.fuites++;
      else if (combat.units.some((u) => u.alive && u.side === 0) && combat.units.some((u) => u.alive && u.side === 1)) total.enlisees++;
      if (chefs) total.mana += avant === 0 ? 0 : (avant - state.heroes[chefs[0].uid]!.mana) / avant;
    }
  }
  return { victoires: (100 * total.victoires) / joues, rounds: total.rounds / joues, enlisees: (100 * total.enlisees) / joues, fuites: (100 * total.fuites) / joues, mana: (100 * total.mana) / joues };
}

/* ───────────────────────────────── Le tableau ───────────────────────────── */

const pc = (x: number, bon: (x: number) => boolean): string => `${Math.round(x)} %${bon(x) ? '  ' : ' !'}`.padStart(10);
const nb = (x: number): string => x.toFixed(1).padStart(8);
const entre = (a: number, b: number) => (x: number): boolean => x >= a && x <= b;
const tourner = <T>(l: readonly T[], i: number): T => l[i % l.length]!;

function clans(n: number, regles: number): void {
  const terrains: Terrain[] = ['prairie', 'foret', 'rocher', 'pente', 'humide', 'lande'];
  console.log('\nLES DEUX CLANS — batailles gagnées par l’Ermitage, armées de même croissance (visé : 40 à 60 % en prairie)');
  console.log(''.padEnd(28) + [...terrains, 'capitaines', 'rounds', 'enlisées'].map((t) => t.padStart(10)).join(''));
  for (const [k, e] of ETAPES.entries()) {
    const [er, gr] = [armee('ermitage', e), armee('granit', e)];
    const parTerrain = terrains.map((terrain) => duels(er, gr, terrain === 'prairie' ? n * 2 : Math.ceil(n / 2), { regles, terrain }));
    const niveau = 4 + 2 * k;
    const menes = duels(er, gr, n, { regles, capitaines: (g) => [capitaine('H1', 'P1', tourner(['jean', 'lise', 'gustave', 'ines'], g), niveau, g), capitaine('H2', 'P2', tourner(['paul', 'loic', 'georges', 'clotilde'], g), niveau, g)] });
    console.log(e.nom.padEnd(28) + parTerrain.map((b, i) => pc(b.victoires, i === 0 ? entre(40, 60) : entre(25, 75))).join('') + pc(menes.victoires, entre(35, 65)) + nb(parTerrain[0]!.rounds).padStart(10) + pc(parTerrain[0]!.enlisees, entre(0, 5)));
  }
}

function sieges(n: number, regles: number): void {
  console.log('\nLES SIÈGES — armées égales du même clan (visé : 12 rounds au plus, assaillant de 25 % à moins qu’en plaine)');
  console.log(''.padEnd(28) + ['plaine', 'rounds', 'palissade', 'rounds', 'rempart', 'rounds', 'tours', 'rounds', 'château', 'rounds'].map((t) => t.padStart(10)).join(''));
  for (const e of ETAPES.filter((_, i) => i > 0)) {
    const cases = [0, 1, 2, 3, 4].map((murs) => {
      const l = (['granit', 'ermitage'] as const).map((c) => {
        const troupe = armee(c, e);
        /* En plaine, l'assaillant est la première armée : on ne retourne pas, on compare ce qui est comparable. */
        return duels(troupe, troupe, Math.ceil(n / 2), { regles, ...(murs ? { murs } : {}) });
      });
      return { v: (l[0]!.victoires + l[1]!.victoires) / 2, r: (l[0]!.rounds + l[1]!.rounds) / 2 };
    });
    console.log(e.nom.padEnd(28) + cases.map((c, i) => pc(c.v, i ? entre(25, 50) : () => true) + nb(c.r).padStart(10)).join(''));
  }
}

function heros(n: number, regles: number): void {
  console.log('\nMAGE CONTRE GUERRIER — armées égales du même clan, même niveau (visé : le mage gagne 45 à 55 %)');
  console.log(''.padEnd(28) + ['granit', 'ermitage', 'moyenne', 'rounds', 'mana usé'].map((t) => t.padStart(10)).join(''));
  for (const [niveau, k] of [[5, 1], [9, 3], [13, 4], [17, 5]] as const) {
    const l = (['granit', 'ermitage'] as const).map((c) => {
      const troupe = armee(c, ETAPES[k]!);
      return duels(troupe, troupe, n, { regles, capitaines: (g) => [capitaine('H1', 'P1', tourner(MAGES, g), niveau, g), capitaine('H2', 'P2', tourner(GUERRIERS, g * 5), niveau, g)] });
    });
    const m = (f: (b: Bilan) => number): number => (f(l[0]!) + f(l[1]!)) / 2;
    console.log(`niveau ${niveau}, ${ETAPES[k]!.nom}`.padEnd(38).slice(0, 38) + '\n' + ''.padEnd(28) + l.map((b) => pc(b.victoires, entre(35, 65))).join('') + pc(m((b) => b.victoires), entre(45, 55)) + nb(m((b) => b.rounds)).padStart(10) + pc(m((b) => b.mana), () => true));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (nom: string, defaut: string): string => {
    const i = process.argv.indexOf(`--${nom}`);
    return i > 0 ? (process.argv[i + 1] ?? defaut) : defaut;
  };
  const n = Number(option('n', '40'));
  const regles = Number(option('regles', String(REGLES_DU_JOUR)));
  const quoi = option('seulement', 'tout');
  const depart = Date.now();
  console.log(`Le banc des batailles, règles ${regles}. « ! » : hors de la fourchette visée.`);
  if (quoi === 'tout' || quoi === 'clans') clans(n, regles);
  if (quoi === 'tout' || quoi === 'sieges') sieges(n, regles);
  if (quoi === 'tout' || quoi === 'heros') heros(n, regles);
  console.log(`\n${((Date.now() - depart) / 1000).toFixed(0)} s`);
}
