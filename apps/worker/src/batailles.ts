/**
 * Le banc des batailles : `pnpm batailles`, quelques minutes.
 *
 * Trois questions auxquelles seul un grand nombre de batailles répond : les trois clans se valent-ils à chaque étape
 * d'une partie, un siège à forces égales finit-il à une heure raisonnable, un mage vaut-il un guerrier ? À relancer
 * dès qu'on touche à une créature, à un sort, aux murs ou à la conduite de l'ordinateur.
 *
 *   pnpm batailles [--n 24] [--regles 2] [--graine 1000] [--seulement clans|sieges|heros]
 *
 * Les réglages des règles 2 ont été cherchés sur la graine 1000 : elle les flatte. Pour juger, en prendre une autre.
 */
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { CREATURES, FACTIONS, HEROES } from '@auvergne/content';
import { REGLES_DU_JOUR, autoResolve, createRng, heroCombatBonuses, nextInt, primaryWeights, skillEffects, sortsDeLaGuilde, type ArmyStack, type FactionId, type HeroInstance, type HeroId, type SkillRank, type Terrain } from '@auvergne/engine';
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

/**
 * Deux armées ne sont jamais jumelles : chaque troupe varie de 15 % en plus ou en moins. Sans cela, une dizaine de
 * batailles presque identiques décident d'un pourcentage entier, et le moindre réglage le fait sauter de 0 à 100.
 */
function varier(a: Armee, graine: number): Armee {
  const des = createRng(graine);
  return a.map((s) => s && { ...s, count: Math.max(1, Math.round((s.count * nextInt(des, 85, 115)) / 100)) });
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
  /** la première armée attaque toujours ; sinon, une fois sur deux */
  assaut?: boolean;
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

let premiereGraine = 1000;

/** Fait battre deux armées `n` fois, chacune à son tour à l'attaque ; dans un siège ou un `assaut`, toujours la première. */
export function duels(a: Armee, b: Armee, n: number, r: Reglage): Bilan {
  const total = { victoires: 0, rounds: 0, enlisees: 0, fuites: 0, mana: 0 };
  let joues = 0;
  for (let i = 0; i < n; i++) {
    for (const inverse of r.assaut ? [false] : [false, true]) {
      const seed = premiereGraine + i * 17 + (inverse ? 7 : 0);
      const chefs = r.capitaines?.(seed);
      const [x, y] = inverse ? [varier(b, seed), varier(a, seed + 1)] : [varier(a, seed), varier(b, seed + 1)];
      const [hx, hy] = chefs ? (inverse ? [chefs[1], chefs[0]] : chefs) : [undefined, undefined];
      const avant = chefs ? chefs[0].mana : 0;
      const { state, combat } = makeBattle({
        seed,
        regles: r.regles,
        terrain: r.terrain ?? 'prairie',
        region: 'pays_noiretable',
        attackerArmy: x,
        defenderArmy: y,
        ...(hx && hy ? { attackerHero: { ...hx, owner: 'P1' }, defenderHero: { ...hy, owner: 'P2' } } : {}),
        ...(r.murs ? { siege: true, place: { walls: r.murs, towers: [0, 1, 2, 4][r.murs - 1]!, faction: 'granit' } } : {}),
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

const CLANS = Object.keys(FACTIONS) as FactionId[];
const moyenne = (l: readonly Bilan[], f: (b: Bilan) => number): number => l.reduce((n, b) => n + f(b), 0) / l.length;
const NOMS: Record<FactionId, string> = { granit: 'la Châtellenie', ermitage: 'l’Ermitage', fades: 'les Fades' };
const CHEFS: Record<FactionId, readonly HeroId[]> = { granit: ['paul', 'loic', 'georges', 'clotilde'], ermitage: ['jean', 'lise', 'gustave', 'ines'], fades: ['liancade', 'vaure', 'brezonne', 'durolle'] };

function clans(n: number, regles: number): void {
  for (const [a, b] of [['ermitage', 'granit'], ['fades', 'granit'], ['fades', 'ermitage']] as const) deuxClans(a, b, n, regles);
}

function deuxClans(a: FactionId, b: FactionId, n: number, regles: number): void {
  const terrains: Terrain[] = ['prairie', 'foret', 'rocher', 'pente', 'humide', 'lande'];
  console.log(`\nDEUX CLANS — batailles gagnées par ${NOMS[a]} contre ${NOMS[b]}, armées de même croissance (visé : 40 à 60 % en prairie, 25 à 75 % ailleurs)`);
  console.log(''.padEnd(28) + [...terrains, 'capitaines', 'rounds', 'enlisées'].map((t) => t.padStart(10)).join(''));
  for (const [k, e] of ETAPES.entries()) {
    const [er, gr] = [armee(a, e), armee(b, e)];
    const parTerrain = terrains.map((terrain) => duels(er, gr, terrain === 'prairie' ? n * 3 : Math.ceil(n / 2), { regles, terrain }));
    const niveau = 4 + 2 * k;
    const menes = duels(er, gr, n, { regles, capitaines: (g) => [capitaine('H1', 'P1', tourner(CHEFS[a], g), niveau, g), capitaine('H2', 'P2', tourner(CHEFS[b], Math.floor(g / 4)), niveau, g)] });
    console.log(e.nom.padEnd(28) + parTerrain.map((b, i) => pc(b.victoires, i === 0 ? entre(40, 60) : entre(25, 75))).join('') + pc(menes.victoires, entre(35, 65)) + nb(parTerrain[0]!.rounds).padStart(10) + pc(parTerrain[0]!.enlisees, entre(0, 5)));
  }
}

function sieges(n: number, regles: number): void {
  console.log('\nLES SIÈGES — part de l’assaillant, armées égales du même clan (visé en moyenne : moins qu’en plaine, 25 % au moins, 12 rounds au plus)');
  console.log(''.padEnd(28) + ['plaine', 'rounds', 'palissade', 'rounds', 'rempart', 'rounds', 'tours', 'rounds', 'château', 'rounds'].map((t) => t.padStart(10)).join(''));
  const ligne = (nom: string, l: readonly { v: number; r: number }[]): string => nom.padEnd(28) + l.map((c, murs) => pc(c.v, (v) => murs === 0 || v >= 25) + nb(c.r).padStart(10)).join('');
  const total = [0, 1, 2, 3, 4].map(() => ({ v: 0, r: 0 }));
  const etapes = ETAPES.slice(1);
  for (const e of etapes) {
    const cases = [0, 1, 2, 3, 4].map((murs) => {
      const l = CLANS.map((c) => duels(armee(c, e), armee(c, e), n, { regles, assaut: true, ...(murs ? { murs } : {}) }));
      return { v: moyenne(l, (b) => b.victoires), r: moyenne(l, (b) => b.rounds) };
    });
    cases.forEach((c, murs) => {
      total[murs]!.v += c.v / etapes.length;
      total[murs]!.r += c.r / etapes.length;
    });
    console.log(ligne(e.nom, cases));
  }
  console.log(ligne('en moyenne', total));
}

function heros(n: number, regles: number): void {
  console.log('\nMAGE CONTRE GUERRIER — armées égales du même clan, même niveau (visé : le mage gagne 45 à 55 %)');
  console.log(''.padEnd(30) + [...CLANS, 'moyenne', 'rounds', 'mana usé'].map((t) => t.padStart(10)).join(''));
  for (const [niveau, k] of [[5, 1], [9, 3], [13, 4], [17, 5]] as const) {
    const l = CLANS.map((c) => {
      const troupe = armee(c, ETAPES[k]!);
      return duels(troupe, troupe, n, { regles, capitaines: (g) => [capitaine('H1', 'P1', tourner(MAGES, g), niveau, g), capitaine('H2', 'P2', tourner(GUERRIERS, Math.floor(g / MAGES.length)), niveau, g)] });
    });
    const m = (f: (b: Bilan) => number): number => moyenne(l, f);
    console.log(`niv. ${niveau}, ${ETAPES[k]!.nom.replace('semaines', 'sem.')}`.padEnd(30) + l.map((b) => pc(b.victoires, entre(35, 65))).join('') + pc(m((b) => b.victoires), entre(45, 55)) + nb(m((b) => b.rounds)).padStart(10) + pc(m((b) => b.mana), () => true));
  }
}

const PARTIES = { clans, sieges, heros } as const;

/** Deux processus, le tableau le plus long d'un côté et les deux autres à la suite : le tout tient sous les deux minutes. */
function enParallele(args: readonly string[]): Promise<string[]> {
  return Promise.all(
    ['clans', 'sieges,heros'].map(
      (p) =>
        new Promise<string>((ok, non) => {
          const fils = spawn(process.execPath, [...process.execArgv, process.argv[1]!, ...args, '--seulement', p], { stdio: ['ignore', 'pipe', 'inherit'] });
          let texte = '';
          fils.stdout.on('data', (d: Buffer) => (texte += d.toString()));
          fils.on('close', (code) => (code === 0 ? ok(texte) : non(new Error(`Le banc « ${p} » s'est arrêté (${String(code)}).`))));
        }),
    ),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (nom: string, defaut: string): string => args[args.indexOf(`--${nom}`) + 1 || args.length] ?? defaut;
  const n = Number(option('n', '24'));
  const regles = Number(option('regles', String(REGLES_DU_JOUR)));
  const quoi = option('seulement', '');
  premiereGraine = Number(option('graine', '1000'));
  if (quoi === '') {
    const depart = Date.now();
    console.log(`Le banc des batailles, règles ${regles}. « ! » : hors de la fourchette visée. Effectifs variés de 15 % en plus ou en moins.`);
    if (n <= 24) console.log('À lire à la louche : ± 8 points en prairie, ± 10 pour les mages, ± 14 pour les sièges, ± 20 ailleurs. Pour trancher, --n 100.');
    for (const texte of await enParallele(args)) process.stdout.write(texte);
    console.log(`\n${((Date.now() - depart) / 1000).toFixed(0)} s`);
  } else {
    for (const p of quoi.split(',')) PARTIES[p as keyof typeof PARTIES](n, regles);
  }
}
