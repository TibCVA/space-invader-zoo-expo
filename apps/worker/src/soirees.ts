/**
 * La partie d'une soirée, jouée jusqu'au bout par l'ordinateur : quand elle finit, comment, et qui gagne.
 *
 *   npx tsx src/soirees.ts                             → 60 parties à trois maisons, tous les niveaux d'ordinateur
 *   npx tsx src/soirees.ts 30 --maisons 2              → des duels ; la troisième capitale est neutre
 *   npx tsx src/soirees.ts 30 --immobile               → la première maison bâtit et recrute sans jamais sortir de chez elle
 *   npx tsx src/soirees.ts 30 --joueur                 → la première maison passe pour un joueur : trêves, clémence et raids la concernent
 *   npx tsx src/soirees.ts 30 --profil expert          → un seul niveau partout, pour comparer départs et clans
 *   npx tsx src/soirees.ts 30 --de 30 --journal a.jsonl → les parties 30 à 59, notées à mesure
 *   npx tsx src/soirees.ts lire a.jsonl b.jsonl        → le bilan de séries déjà jouées
 *
 * Vingt-quatre parties à trois maisons font passer chaque départ par chaque siège, chaque clan et chaque niveau.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { applyCommand, classementDesConquerants, conquete, createGame, soireeDe, type FactionId, type GameState, type NatureDeConquete, type PlayerId, type StartKey } from '@auvergne/engine';
import { BOT_PROFILE_IDS, resetBotMemory, runBotTurn, type BotProfileId } from '@auvergne/bots';

import { DE_SOIREE, brancher, carteNumero, option } from './cartes.js';
import { DEFAULT_OPTIONS, buildSetup } from './simulate.js';
import { moyenne, pourcent } from './tableau.js';

interface Clan {
  id: PlayerId;
  depart: StartKey;
  clan: FactionId;
  profil: BotProfileId;
  immobile: boolean;
  debout: boolean;
  points: number;
  lignes: Record<NatureDeConquete, number>;
}

interface Soiree {
  graine: number;
  /** dernier jour joué */
  jours: number;
  fin: 'conquete' | 'compte';
  vainqueur: PlayerId | null;
  /** premier affrontement entre deux maisons */
  choc: number | null;
  /** premier jour où une cité change de main entre deux joueurs */
  prise: number | null;
  clans: Clan[];
  /** tours joués, et ordres donnés hors fin de tour */
  tours: number;
  ordres: number;
  refus: number;
  ms: number;
}

/** Une capitale d'écart : à ce compte, la fin ne se discute pas. */
const ECART_NET = 10;

function jouer(o: { graine: number; rotation: number; maisons: number; profils: readonly BotProfileId[]; immobile: boolean; joueur: boolean }): Soiree {
  const carte = carteNumero(DE_SOIREE);
  brancher(carte);
  resetBotMemory();
  const t0 = Date.now();
  const world = carte.buildWorld(o.graine);
  const setup = buildSetup({ ...DEFAULT_OPTIONS, seed: o.graine, players: o.maisons, profiles: o.profils, rotation: o.rotation, carte: DE_SOIREE, duration: 'eclair', victory: 'conquerant' });
  if (o.joueur) setup.players[0]!.kind = 'humain';
  let state: GameState = createGame(setup, world);
  const fige = o.immobile ? setup.players[0]!.id : null;
  const r = { choc: null as number | null, prise: null as number | null, tours: 0, ordres: 0, refus: 0 };

  const appliquer = (commande: Parameters<typeof applyCommand>[1]): void => {
    const avant = state;
    const res = applyCommand(state, commande, world);
    if (!res.ok) {
      r.refus++;
      return;
    }
    state = res.state;
    if (commande.type !== 'EndTurn') r.ordres++;
    if (state.combat && !avant.combat && state.combat.defender.player) r.choc ??= avant.turn;
    for (const e of res.events) if (e.type === 'TownCaptured' && avant.towns[e.town]!.owner) r.prise ??= avant.turn;
  };
  /* La fin est annoncée : passé ce jour, quelque chose est cassé, et la boucle s'arrête quand même. */
  const terme = soireeDe(state)!.jours + 2;
  const finie = (): boolean => state.phase === 'termine';
  while (!finie() && state.turn <= terme) {
    const { turn, activePlayer: qui } = state;
    r.tours++;
    for (const c of runBotTurn(state, world, qui).commands) if (!(qui === fige && c.type === 'MoveHero')) appliquer(c);
    if (!finie() && state.turn === turn && state.activePlayer === qui) appliquer({ type: 'EndTurn' });
  }
  return {
    graine: o.graine,
    jours: Math.min(state.turn, soireeDe(state)!.jours),
    fin: Object.values(state.players).filter((p) => p.alive).length > 1 ? 'compte' : 'conquete',
    vainqueur: state.winner,
    ...r,
    clans: classementDesConquerants(state).map((c) => {
      const s = setup.players.find((p) => p.id === c.player)!;
      const lignes = Object.fromEntries(conquete(state, c.player).lignes.map((l) => [l.nature, l.nombre])) as Clan['lignes'];
      return { id: s.id, depart: s.start, clan: s.faction, profil: s.aiProfile!, immobile: s.id === fige, debout: state.players[s.id]!.alive, points: c.total, lignes };
    }),
    ms: Date.now() - t0,
  };
}

/* ── Le bilan ────────────────────────────────────────────────────────────── */

const mediane = (xs: readonly (number | null)[]): string => {
  const l = xs.map((x) => x ?? Infinity).sort((a, b) => a - b);
  const m = l[l.length >> 1]!;
  return Number.isFinite(m) ? String(m) : 'jamais';
};
const part = (n: number, total: number): string => pourcent((100 * n) / Math.max(1, total)).padStart(6);
const avance = (s: Soiree): number => (s.clans[0]?.points ?? 0) - (s.clans[1]?.points ?? 0);

function bilan(l: readonly Soiree[]): void {
  const n = l.length;
  const conquises = l.filter((s) => s.fin === 'conquete').length;
  const nettes = l.filter((s) => s.fin === 'compte' && avance(s) >= ECART_NET).length;
  console.log(`\n╔═ ${String(n)} soirées à ${[...new Set(l.map((s) => s.clans.length))].join(' et ')} maisons`);
  console.log(`  finies                    ${part(l.filter((s) => s.vainqueur !== null).length, n)}   dernier debout ${part(conquises, n)}   au compte ${part(n - conquises, n)}, dont ${part(nettes, n)} à ${String(ECART_NET)} points d'avance ou plus`);
  console.log(`  dernier jour              médiane ${mediane(l.map((s) => s.jours))}, le plus tôt ${String(Math.min(...l.map((s) => s.jours)))}`);
  console.log(`  premier choc              médiane ${mediane(l.map((s) => s.choc))}   première cité prise à un rival : ${mediane(l.map((s) => s.prise))}`);
  console.log(`  points                    premier ${moyenne(l.map((s) => s.clans[0]!.points)).toFixed(1)}, dernier ${moyenne(l.map((s) => s.clans.at(-1)!.points)).toFixed(1)}, avance ${moyenne(l.map(avance)).toFixed(1)}`);
  console.log(`  par tour                  ${(l.reduce((a, s) => a + s.ordres, 0) / l.reduce((a, s) => a + s.tours, 0)).toFixed(1)} ordres ; ${moyenne(l.map((s) => s.tours)).toFixed(0)} tours par soirée, ${(moyenne(l.map((s) => s.ms)) / 1000).toFixed(0)} s de calcul ; ordres refusés : ${String(l.reduce((a, s) => a + s.refus, 0))}`);
  const natures = ['capitales', 'bourgs', 'tresor', 'lieux', 'batailles'] as const;
  console.log(`\n  ${''.padEnd(24)}${'soirées'.padStart(8)}${'gagnées'.padStart(9)}${'debout'.padStart(8)}${'points'.padStart(8)}   ${natures.map((x) => x.padStart(9)).join('')}`);
  const familles: [string, (c: Clan) => string][] = [
    ['depuis', (c) => c.depart],
    ['clan', (c) => c.clan],
    ['niveau', (c) => c.profil],
    ['conduite', (c) => (c.immobile ? 'immobile' : 'normale')],
  ];
  for (const [famille, cle] of familles) {
    const cles = [...new Set(l.flatMap((s) => s.clans.map(cle)))].sort();
    if (cles.length < 2) continue;
    for (const k of cles) {
      const x = l.flatMap((s) => s.clans.filter((c) => cle(c) === k).map((c) => ({ c, gagne: s.vainqueur === c.id })));
      console.log(`  ${`${famille} ${k}`.padEnd(24)}${String(x.length).padStart(8)}${part(x.filter((y) => y.gagne).length, x.length).padStart(9)}${part(x.filter((y) => y.c.debout).length, x.length).padStart(8)}${moyenne(x.map((y) => y.c.points)).toFixed(1).padStart(8)}   ${natures.map((q) => moyenne(x.map((y) => y.c.lignes[q])).toFixed(1).padStart(9)).join('')}`);
    }
  }
}

/* ── Ligne de commande ───────────────────────────────────────────────────── */

const args = process.argv.slice(2);
if (args[0] === 'lire') {
  bilan(args.slice(1).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((x) => JSON.parse(x) as Soiree)));
} else {
  const pris = args.indexOf('--immobile');
  const immobile = pris >= 0 && args.splice(pris, 1).length > 0;
  const assis = args.indexOf('--joueur');
  const joueur = assis >= 0 && args.splice(assis, 1).length > 0;
  const maisons = Number(option(args, 'maisons') ?? 3);
  const de = Number(option(args, 'de') ?? 0);
  const graine = Number(option(args, 'graine') ?? 20250816);
  const journal = option(args, 'journal');
  const profil = option(args, 'profil') as BotProfileId | undefined;
  if (profil && !BOT_PROFILE_IDS.includes(profil)) throw new Error(`Profil inconnu : ${profil}`);
  const l: Soiree[] = [];
  for (let i = de; i < de + Math.max(1, Number(args[0] ?? 60)); i++) {
    const s = jouer({ graine: graine + i * 7919, rotation: i, maisons, profils: profil ? [profil] : BOT_PROFILE_IDS, immobile, joueur });
    l.push(s);
    if (journal) appendFileSync(journal, `${JSON.stringify(s)}\n`);
    console.log(`${String(i + 1).padStart(3)}  jour ${String(s.jours).padStart(2)} ${s.fin.padEnd(8)} choc ${String(s.choc ?? '—').padStart(2)}  ${s.clans.map((c) => `${c.depart}/${c.clan}/${c.profil}${c.immobile ? '*' : ''} ${String(c.points)}${c.debout ? '' : '†'}`).join('  ')}  ${(s.ms / 1000).toFixed(0)} s`);
  }
  bilan(l);
}
