/**
 * Harnais de simulation — parties complètes IA contre IA.
 *
 * Ce fichier joue des parties entières, du premier jour à la proclamation ou
 * à la fin de la chronique, sans le moindre joueur humain. Il sert deux
 * usages :
 *
 *  - en ligne de commande (`pnpm sim`), il produit un rapport JSON sur une
 *    graine donnée ;
 *  - importé (`simulateGame`, `simulateSeries`), il alimente `balance.ts` et
 *    les tests du paquet `@auvergne/bots`.
 *
 * Deux exigences gouvernent l'écriture :
 *
 *  1. **Vérification.** Par défaut, chaque commande rendue par `planTurn` est
 *     rejouée contre `applyCommand` sur l'état réel — pas sur le clone du
 *     planificateur. Une seule commande refusée est une anomalie, comptée et
 *     rapportée. C'est ce qui donne son sens à la garantie « aucune commande
 *     invalide » du paquet d'IA.
 *  2. **Déterminisme.** Aucun `Math.random`, aucune horloge dans la décision.
 *     Les durées mesurées sont rapportées mais n'influencent rien : deux
 *     exécutions de la même graine produisent le même `hash` final.
 */
import { combinaisonsDeDeparts, type StartKey } from '@auvergne/map';
import { FACTION_IDS, FACTIONS, HEROES } from '@auvergne/content';
import {
  applyCommand,
  armyPower,
  createGame,
  standings,
  weekOf,
  type BuildingId,
  type FactionId,
  type GameEvent,
  type GameSetup,
  type GameState,
  type HeroId,
  type PlayerId,
  type SealId,
  type WorldMap,
} from '@auvergne/engine';
import { BOT_PROFILE_IDS, resetBotMemory, runBotTurn, type BotProfileId } from '@auvergne/bots';

import { DU_JOUR, brancher, carteNumero } from './cartes.js';
import { renderSeries, renderGame } from './report.js';

/* ── Types du rapport ────────────────────────────────────────────────────── */

export type Duration = 'eclair' | 'standard' | 'saga';
export type VictoryKind = GameSetup['victory'];

/** Ce qu'une bannière laisse derrière elle à la fin de la partie. */
export interface BannerOutcome {
  id: PlayerId;
  name: string;
  profile: BotProfileId;
  faction: FactionId;
  start: StartKey;
  hero: HeroId;
  /** rang dans l'ordre du tour, 1 = premier à jouer */
  seat: number;
  alive: boolean;
  towns: number;
  /** gisements tenus à la fin de la partie */
  mines: number;
  /**
   * Le plus grand nombre de gisements tenus à un moment quelconque.
   *
   * `mines` seul ne dit plus ce qu'on veut savoir depuis que les couleurs d'une
   * maison éteinte tombent au moment de son extinction, comme le fait une
   * reddition. Dans un duel à deux bannières, l'extinction du perdant EST la
   * fin de la partie : son inventaire final vaut donc zéro, quoi qu'il ait tenu
   * pendant quatre-vingts jours. Mesurer « a-t-il exploité la carte ? » sur
   * l'état final revient à mesurer « est-il vivant ? », ce qu'on sait déjà.
   * Le pic, lui, répond à la question posée.
   */
  minesMax: number;
  seals: number;
  buildings: number;
  /** puissance cumulée des héros et des garnisons */
  power: number;
  /** niveau du héros le plus avancé */
  heroLevel: number;
  /** cases sorties du brouillard */
  explored: number;
  /** trois premières constructions, dans l'ordre */
  opening: BuildingId[];
  /** combats livrés */
  battles: number;
  /** combats gagnés en attaquant */
  wins: number;
}

/** Chronométrage de la réflexion de l'IA, en millisecondes. */
export interface ThinkTiming {
  turns: number;
  totalMs: number;
  maxMs: number;
  /** pire tour des trois premières semaines */
  earlyMaxMs: number;
  /** pire tour à partir de la huitième semaine */
  lateMaxMs: number;
}

export interface GameOutcome {
  carte: number;
  seed: number;
  players: number;
  duration: Duration;
  victory: VictoryKind;
  winner: PlayerId | null;
  /** profil du vainqueur, `null` si la partie s'achève sans vainqueur */
  winnerProfile: BotProfileId | null;
  reason: string;
  turns: number;
  weeks: number;
  banners: BannerOutcome[];
  /** premier Sceau des Marches levé de la partie */
  firstSeal: { turn: number; player: PlayerId; seal: SealId } | null;
  /** commandes refusées au rejeu : doit valoir zéro */
  invalidCommands: number;
  /** commandes refusées, détaillées, pour le diagnostic */
  invalidDetail: string[];
  /** la partie s'est arrêtée faute de progrès */
  stalled: boolean;
  /** motif de l'enlisement, vide s'il n'y en a pas eu */
  stalledReason: string;
  elapsedMs: number;
  think: ThinkTiming;
  hash: string;
}

export interface SeriesOutcome {
  label: string;
  seeds: number[];
  players: number;
  duration: Duration;
  victory: VictoryKind;
  profiles: BotProfileId[];
  games: GameOutcome[];
  elapsedMs: number;
}

/* ── Composition d'une partie ────────────────────────────────────────────── */

/** Héros disponibles par faction, triés — le choix reste déterministe. */
const HEROES_BY_FACTION: Readonly<Record<FactionId, HeroId[]>> = (() => {
  const out = Object.fromEntries(FACTION_IDS.map((f) => [f, [] as HeroId[]])) as Record<FactionId, HeroId[]>;
  for (const id of Object.keys(HEROES).sort()) {
    const faction = HEROES[id].faction;
    if (faction !== 'neutre') out[faction].push(id);
  }
  return Object.freeze(out);
})();

const PLAYER_IDS: readonly PlayerId[] = ['P1', 'P2', 'P3', 'P4', 'P5'];

export interface GameOptions {
  seed: number;
  players: number;
  /** profils affectés dans l'ordre des sièges, répétés si la liste est courte */
  profiles: readonly BotProfileId[];
  duration: Duration;
  victory: VictoryKind;
  /** décalage des sièges : sert à faire tourner les positions entre parties */
  rotation: number;
  /** ne pas rejouer les commandes sur l'état réel (deux fois plus rapide) */
  fast: boolean;
  /** garde-fou : nombre maximal de tours joués, toutes bannières confondues ; absent, `plafondDeTours` */
  maxTurns?: number;
  /** la carte où l'on joue : 4, 5 ou 6 */
  carte: number;
  /** combinaisons de départs à essayer à la place de celles du jeu */
  ensembles?: readonly StartKey[][];
}

export const DEFAULT_OPTIONS: GameOptions = {
  seed: 1,
  players: 2,
  profiles: ['expert', 'prudent'],
  duration: 'standard',
  victory: 'derniere_banniere',
  rotation: 0,
  fast: false,
  carte: DU_JOUR,
};

/**
 * Trois cent vingt journées par bannière sur 113 × 184 cases, et d'autant plus que la carte est longue :
 * la plus longue partie relevée en a pris 276. Un plafond trop bas laisse le classement désigner les vainqueurs.
 */
export const plafondDeTours = (monde: WorldMap, joueurs: number): number =>
  joueurs * Math.round(320 * Math.sqrt((monde.cols * monde.rows) / (113 * 184)));

/**
 * Compose la mise en place d'une partie.
 *
 * La `rotation` est le numéro de la partie dans la série, et tout en découle comme les chiffres d'un compteur :
 * d'abord chaque départ passe par chaque siège, puis viennent les autres combinaisons de départs, puis les
 * clans s'échangent, puis les profils. Chaque roue attend que la précédente ait fini son tour ; sur
 * `sièges × combinaisons × 3 × profils` parties, chaque départ a vu chaque siège, chaque clan et chaque profil
 * le même nombre de fois (`simulate.test.ts`).
 *
 * Les roues tournaient auparavant ensemble, et restaient soudées : La Renaudie recevait l'expert vingt-cinq
 * parties sur vingt-cinq, et le « taux de victoire par départ » mesurait la force de l'ordinateur.
 */
export function buildSetup(options: GameOptions): GameSetup {
  const count = Math.max(2, Math.min(5, options.players));
  const sets = options.ensembles ?? combinaisonsDeDeparts(String(options.carte))[count as 2 | 3 | 4 | 5];
  const tour = Math.floor(options.rotation / count);
  const set = sets[tour % sets.length];
  const cycle = Math.floor(tour / sets.length);
  const profiles = options.profiles.length > 0 ? options.profiles : DEFAULT_OPTIONS.profiles;

  const players: GameSetup['players'] = [];
  for (let seat = 0; seat < count; seat++) {
    const start = set[(seat + options.rotation) % count];
    const faction: FactionId = FACTION_IDS[(seat + cycle) % FACTION_IDS.length]!;
    const profile = profiles[(seat + Math.floor(cycle / FACTION_IDS.length)) % profiles.length];
    const pool = HEROES_BY_FACTION[faction];
    /* Huit ou dix héros par clan, cinq départs : suivre la rotation les souderait. Le siège et le tour les donnent les mêmes à tous. */
    const hero = pool[(seat * 2 + tour) % pool.length];
    players.push({
      id: PLAYER_IDS[seat],
      name: `${FACTIONS[faction].name} ${seat + 1}`,
      faction,
      kind: 'ia',
      aiProfile: profile,
      start,
      hero,
    });
  }

  return {
    seed: options.seed,
    mapVersion: '',
    contentVersion: '',
    duration: options.duration,
    victory: options.victory,
    players,
  };
}

/* ── Déroulé d'une partie ────────────────────────────────────────────────── */

interface Tally {
  opening: Map<PlayerId, BuildingId[]>;
  battles: Map<PlayerId, number>;
  /**
   * Combats GAGNÉS par le camp qui attaque, par joueur.
   *
   * Le compte des combats livrés ne dit rien tout seul, et c'est ce qui a
   * masqué une partie morte pendant longtemps : une maison qui livre
   * quatre-vingt-quatorze combats en quatre cent cinquante jours et reste au
   * niveau 3 avec zéro gisement ne joue pas, elle se cogne. Sans le compte des
   * VICTOIRES on ne pouvait pas distinguer « il se bat beaucoup » de « il perd
   * tout le temps », et c'est exactement la question que pose le dosage de la
   * difficulté demandé par le propriétaire.
   */
  wins: Map<PlayerId, number>;
  firstSeal: { turn: number; player: PlayerId; seal: SealId } | null;
}

function collect(tally: Tally, state: GameState, events: readonly GameEvent[]): void {
  for (const event of events) {
    switch (event.type) {
      case 'BuildingBuilt': {
        const town = state.towns[event.town];
        const owner = town ? town.owner : null;
        if (!owner) break;
        const list = tally.opening.get(owner) ?? [];
        if (list.length < 3) {
          list.push(event.building);
          tally.opening.set(owner, list);
        }
        break;
      }
      case 'CombatStarted':
        tally.battles.set(state.activePlayer, (tally.battles.get(state.activePlayer) ?? 0) + 1);
        break;
      case 'CombatEnded':
        /* Le camp 0 est celui qui engage : en tour actif, c'est l'attaquant. */
        if (event.winner === 0) {
          tally.wins.set(state.activePlayer, (tally.wins.get(state.activePlayer) ?? 0) + 1);
        }
        break;
      case 'SealTaken':
        if (!tally.firstSeal) {
          tally.firstSeal = { turn: state.turn, player: event.by, seal: event.seal };
        }
        break;
      default:
        break;
    }
  }
}

/** Joue une partie complète et rend son rapport. */
export function simulateGame(partial: Partial<GameOptions> = {}): GameOutcome {
  const options: GameOptions = { ...DEFAULT_OPTIONS, ...partial };
  const carte = carteNumero(options.carte);
  brancher(carte);
  resetBotMemory();

  const world = carte.buildWorld(options.seed);
  const setup = buildSetup(options);
  let state = createGame(setup, world);
  /* L'ordre du tour est tiré au sort à la création : la place dans la liste ne le dit pas. */
  const ordre = state.turnOrder.slice();
  const plafond = options.maxTurns ?? plafondDeTours(world, setup.players.length);

  const tally: Tally = {
    opening: new Map(),
    battles: new Map(),
    wins: new Map(),
    firstSeal: null,
  };
  const think: ThinkTiming = { turns: 0, totalMs: 0, maxMs: 0, earlyMaxMs: 0, lateMaxMs: 0 };
  const invalidDetail: string[] = [];
  let invalidCommands = 0;
  let stalled = false;
  /* Pourquoi l'enlisement, et pas seulement qu'il a eu lieu : un « une
     bannière ne parvenait plus à clore son tour » sans motif a coûté une
     fausse piste entière — on avait supposé un combat non résolu, c'était une
     maison éteinte à qui l'on donnait quand même la main. */
  let stalledReason = '';

  const started = now();

  /* Pic de gisements par bannière : relevé à chaque tour, parce que l'état
     final ne le dit plus (voir `BannerOutcome.minesMax`). */
  const picGisements = new Map<PlayerId, number>();
  const releverGisements = (): void => {
    const compte = new Map<PlayerId, number>();
    for (const uid of Object.keys(state.objects)) {
      const obj = state.objects[uid];
      if (obj.kind !== 'mine' || !obj.owner) continue;
      compte.set(obj.owner, (compte.get(obj.owner) ?? 0) + 1);
    }
    for (const [id, n] of compte) {
      if (n > (picGisements.get(id) ?? 0)) picGisements.set(id, n);
    }
  };

  for (let guard = 0; guard < plafond; guard++) {
    if (state.phase === 'termine') break;
    releverGisements();

    const player = state.activePlayer;
    const turnBefore = state.turn;
    const week = weekOf(state.turn);

    const think0 = now();
    const planned = runBotTurn(state, world, player);
    const thinkMs = now() - think0;

    think.turns++;
    think.totalMs += thinkMs;
    if (thinkMs > think.maxMs) think.maxMs = thinkMs;
    if (week <= 3 && thinkMs > think.earlyMaxMs) think.earlyMaxMs = thinkMs;
    if (week >= 8 && thinkMs > think.lateMaxMs) think.lateMaxMs = thinkMs;

    if (options.fast) {
      collect(tally, state, planned.events);
      state = planned.state;
    } else {
      for (const command of planned.commands) {
        const result = applyCommand(state, command, world);
        if (!result.ok) {
          invalidCommands++;
          if (invalidDetail.length < 20) {
            invalidDetail.push(`${player} T${state.turn} ${command.type} : ${result.error ?? '?'}`);
          }
          continue;
        }
        collect(tally, state, result.events);
        state = result.state;
      }
    }

    if (state.phase === 'termine') break;

    // Garde-fou : une bannière qui n'arrive pas à clore son tour bloquerait la
    // partie pour tout le monde. On tourne la page à sa place et on le note.
    if (state.turn === turnBefore && state.activePlayer === player) {
      const forced = applyCommand(state, { type: 'EndTurn' }, world);
      if (!forced.ok) {
        stalledReason = `T${String(state.turn)} ${player} : ${String(forced.error)}`;
        stalled = true;
        break;
      }
      collect(tally, state, forced.events);
      state = forced.state;
      if (state.turn === turnBefore && state.activePlayer === player) {
        stalledReason = `T${String(state.turn)} ${player} : le tour n'avance pas malgré EndTurn`;
        stalled = true;
        break;
      }
    }
  }

  releverGisements();

  const elapsedMs = now() - started;

  const banners: BannerOutcome[] = setup.players.map((entry) => {
    const p = state.players[entry.id];
    let power = 0;
    let heroLevel = 0;
    for (const uid of p.heroes) {
      const hero = state.heroes[uid];
      if (!hero) continue;
      power += armyPower(hero.army);
      if (hero.level > heroLevel) heroLevel = hero.level;
    }
    let buildings = 0;
    for (const uid of p.towns) {
      const town = state.towns[uid];
      if (town) buildings += town.built.length;
    }
    let mines = 0;
    for (const uid of Object.keys(state.objects)) {
      const obj = state.objects[uid];
      if (obj.kind === 'mine' && obj.owner === entry.id) mines++;
    }
    for (const uid of p.towns) {
      const town = state.towns[uid];
      if (town) power += armyPower(town.garrison);
    }
    let explored = 0;
    for (let i = 0; i < p.fog.length; i++) if (p.fog[i] !== 0) explored++;

    return {
      id: entry.id,
      name: entry.name,
      profile: (entry.aiProfile ?? 'equilibre') as BotProfileId,
      faction: entry.faction,
      start: entry.start as StartKey,
      hero: entry.hero,
      seat: ordre.indexOf(entry.id) + 1,
      alive: p.alive,
      towns: p.towns.length,
      mines,
      minesMax: Math.max(mines, picGisements.get(entry.id) ?? 0),
      seals: p.seals.length,
      buildings,
      power,
      heroLevel,
      explored,
      opening: tally.opening.get(entry.id) ?? [],
      battles: tally.battles.get(entry.id) ?? 0,
      wins: tally.wins.get(entry.id) ?? 0,
    };
  });

  /*
   * Depuis le mode unique, une partie ne s'achève que par la prise du dernier
   * château : au garde-fou de tours, il peut n'y avoir aucun vainqueur de
   * JEU. Le harnais, lui, doit quand même départager les profils — c'est sa
   * raison d'être — donc il classe au score d'observation ce que le jeu n'a
   * pas tranché, et le dit dans la raison plutôt que de le maquiller en
   * victoire.
   */
  let reportedWinner = state.winner;
  let reportedReason = state.endReason ?? 'Partie interrompue.';
  if (state.phase !== 'termine') {
    const table = standings(state).filter((row) => state.players[row.player]?.alive);
    const best = table[0] ?? null;
    reportedWinner = best ? best.player : null;
    reportedReason = best
      ? `Garde-fou du harnais : classement d'observation, ${best.player} en tête sans conquête achevée.`
      : 'Garde-fou du harnais : aucune bannière à classer.';
  }
  const winnerBanner = banners.find((b) => b.id === reportedWinner) ?? null;

  return {
    carte: options.carte,
    seed: options.seed,
    players: setup.players.length,
    duration: options.duration,
    victory: options.victory,
    winner: reportedWinner,
    winnerProfile: winnerBanner ? winnerBanner.profile : null,
    reason: reportedReason,
    turns: state.turn,
    weeks: weekOf(state.turn),
    banners,
    firstSeal: tally.firstSeal,
    invalidCommands,
    invalidDetail,
    stalled,
    stalledReason,
    elapsedMs,
    think,
    hash: state.hash,
  };
}

/** Joue une série de parties sur des graines successives. */
export function simulateSeries(
  partial: Partial<GameOptions> & { games?: number; label?: string } = {},
): SeriesOutcome {
  const games = Math.max(1, partial.games ?? 10);
  const base: GameOptions = { ...DEFAULT_OPTIONS, ...partial };
  const started = now();
  const outcomes: GameOutcome[] = [];
  const seeds: number[] = [];

  for (let i = 0; i < games; i++) {
    const seed = base.seed + i * 7919;
    seeds.push(seed);
    outcomes.push(simulateGame({ ...base, seed, rotation: i }));
  }

  return {
    label: partial.label ?? 'série',
    seeds,
    players: base.players,
    duration: base.duration,
    victory: base.victory,
    profiles: base.profiles.slice(),
    games: outcomes,
    elapsedMs: now() - started,
  };
}

/* ── Utilitaires ─────────────────────────────────────────────────────────── */

function now(): number {
  return Number(process.hrtime.bigint() / 1000n) / 1000;
}

/* ── Ligne de commande ───────────────────────────────────────────────────── */

interface CliOptions extends GameOptions {
  games: number;
  out: string | null;
  json: boolean;
  quiet: boolean;
}

function parseArgs(argv: readonly string[]): CliOptions {
  const cli: CliOptions = {
    ...DEFAULT_OPTIONS,
    profiles: ['expert', 'equilibre', 'agressif', 'prudent'],
    games: 4,
    out: null,
    json: false,
    quiet: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = argv[i + 1];
    switch (arg) {
      case '--parties':
      case '--games':
        cli.games = Math.max(1, Number(value) | 0);
        i++;
        break;
      case '--graine':
      case '--seed':
        cli.seed = Number(value) | 0;
        i++;
        break;
      case '--premiere':
        cli.rotation = Math.max(0, Number(value) | 0);
        i++;
        break;
      case '--joueurs':
      case '--players':
        cli.players = Math.max(2, Math.min(5, Number(value) | 0));
        i++;
        break;
      case '--profils':
      case '--profiles':
        cli.profiles = String(value ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter((s): s is BotProfileId =>
            (BOT_PROFILE_IDS as readonly string[]).includes(s),
          );
        i++;
        break;
      case '--duree':
      case '--duration':
        if (value === 'eclair' || value === 'standard' || value === 'saga') cli.duration = value;
        i++;
        break;
      case '--victoire':
      case '--victory':
        if (
          value === 'couronne' ||
          value === 'derniere_banniere' ||
          value === 'maitre_marches' ||
          value === 'chronique'
        ) {
          cli.victory = value;
        }
        i++;
        break;
      case '--sortie':
      case '--out':
        cli.out = value ?? null;
        i++;
        break;
      case '--carte':
        cli.carte = Number(value);
        i++;
        break;
      case '--departs':
        cli.ensembles = String(value ?? '').split(',').map((l) => l.split('-') as StartKey[]);
        i++;
        break;
      case '--rapide':
      case '--fast':
        cli.fast = true;
        break;
      case '--json':
        cli.json = true;
        break;
      case '--silencieux':
      case '--quiet':
        cli.quiet = true;
        break;
      case '--aide':
      case '--help':
        printUsage();
        process.exit(0);
        break;
      default:
        break;
    }
  }
  if (cli.profiles.length === 0) cli.profiles = ['expert', 'equilibre', 'agressif', 'prudent'];
  return cli;
}

function printUsage(): void {
  process.stdout.write(
    [
      'Usage : pnpm sim [options]',
      '',
      '  --parties N       nombre de parties à jouer (défaut 4)',
      '  --graine N        graine de la première partie (défaut 1)',
      '  --premiere N      numéro de la première partie dans la série (défaut 0), pour partager une série entre plusieurs lancements',
      '  --joueurs N       nombre de bannières, 2 à 5 (défaut 2)',
      '  --profils a,b     profils affectés aux sièges (défaut les quatre)',
      '  --duree D         eclair | standard | saga',
      '  --victoire V      couronne | derniere_banniere | maitre_marches | chronique',
      '  --carte N         4 (113 × 184) ou 5 (160 × 262) ; défaut : celle du jour',
      '  --departs a-b,c-d d’autres ensembles de départs que ceux du jeu (arconsat-viscomtat…)',
      '  --sortie F        écrit le rapport JSON dans le fichier F',
      '  --rapide          ne rejoue pas les commandes (deux fois plus rapide)',
      '  --json            écrit le JSON sur la sortie standard',
      '  --silencieux      n’affiche que le résumé final',
      '',
    ].join('\n'),
  );
}

async function main(): Promise<void> {
  const { writeFile } = await import('node:fs/promises');
  const cli = parseArgs(process.argv.slice(2));

  if (!cli.quiet && !cli.json) {
    process.stdout.write(
      `Simulation : ${cli.games} partie(s), ${cli.players} bannières, graine ${cli.seed}, ` +
        `profils ${cli.profiles.join(', ')}.\n\n`,
    );
  }

  const series: SeriesOutcome = {
    label: `${cli.games} partie(s) à ${cli.players}`,
    seeds: [],
    players: cli.players,
    duration: cli.duration,
    victory: cli.victory,
    profiles: cli.profiles.slice(),
    games: [],
    elapsedMs: 0,
  };

  const started = now();
  for (let i = 0; i < cli.games; i++) {
    const rotation = cli.rotation + i;
    const seed = cli.seed + rotation * 7919;
    series.seeds.push(seed);
    const outcome = simulateGame({ ...cli, seed, rotation });
    series.games.push(outcome);
    /* une longue série se lit en route */
    if (cli.out) await writeFile(cli.out, JSON.stringify(series, null, 2));
    if (!cli.quiet && !cli.json) process.stdout.write(renderGame(outcome, i + 1));
  }
  series.elapsedMs = now() - started;

  if (cli.json) {
    process.stdout.write(`${JSON.stringify(series, null, 2)}\n`);
  } else {
    process.stdout.write(renderSeries(series));
  }

  if (cli.out) {
    await writeFile(cli.out, `${JSON.stringify(series, null, 2)}\n`, 'utf8');
    if (!cli.json) process.stdout.write(`\nRapport JSON écrit dans ${cli.out}\n`);
  }

  const broken = series.games.reduce((n, g) => n + g.invalidCommands, 0);
  process.exitCode = broken > 0 ? 1 : 0;
}

if (isEntryPoint()) {
  void main();
}

/** Vrai si ce module est le point d'entrée du processus. */
function isEntryPoint(): boolean {
  const entry = process.argv[1] ?? '';
  return entry.endsWith('simulate.ts') || entry.endsWith('simulate.js');
}
