/**
 * Aux remparts : combien de fois un joueur est-il appelé, ses rivaux viennent-ils assez tôt, et rien ne se bloque-t-il ?
 *
 *   npx tsx src/remparts.ts                         → 10 soirées à trois maisons, la première défendue coup par coup
 *   npx tsx src/remparts.ts 6 --carte 5 --jours 56  → huit semaines sur la grande carte
 *   npx tsx src/remparts.ts 10 --defense toujours   → toutes les batailles subies ; « jamais » : aucune, comme en ligne
 *   npx tsx src/remparts.ts 10 --profil equilibre  → un seul niveau partout, comme une vraie partie contre l'ordinateur
 *   npx tsx src/remparts.ts 10 --de 10 --journal a.jsonl, puis : npx tsx src/remparts.ts lire a.jsonl
 *
 * La première maison est un joueur : l'ordinateur la mène, la partie la croit humaine, et ses batailles subies se jouent
 * une action à la fois. Au milieu de chaque siège, la partie est fermée puis rouverte, tantôt avant le placement, tantôt après.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { applyCommand, chooseCombatAction, createGame, hashState, type Command, type GameEvent, type GameState, type MapCoord, type PlayerId } from '@auvergne/engine';
import { BOT_PROFILE_IDS, jouerTour, resetBotMemory, type BotProfileId, type Defense } from '@auvergne/bots';
import { deserializeState, serializeState } from '@auvergne/protocol';

import { estCarteDeSoiree } from '@auvergne/map';
import { DE_SOIREE, DU_JOUR, brancher, carteNumero, option } from './cartes.js';
import { DEFAULT_OPTIONS, buildSetup } from './simulate.js';
import { moyenne } from './tableau.js';

interface Releve {
  graine: number;
  jours: number;
  finie: boolean;
  /** la partie n'avançait plus */
  bloquee: boolean;
  vainqueur: BotProfileId | 'joueur' | null;
  profils: BotProfileId[];
  /** premier jour où un capitaine rival paraît sous les yeux du joueur */
  vu: number | null;
  /** premier jour où un rival lui prend quelque chose ou l'attaque */
  touche: number | null;
  appels: number;
  /** le plus d'appels en une journée */
  pire: number;
  appelsParSemaine: number[];
  subies: number;
  /** jours où l'une de ses cités est attaquée, garnie ou non */
  assauts: number[];
  /** les bandes de routiers : repoussées, et celles qui ont pillé */
  bandes: [number, number];
  tenues: number;
  /** sièges fermés et rouverts, puis ceux où la partie rouverte n'était plus la même */
  rouverts: number;
  alteres: number;
  /** prises de gisements à un autre joueur, et semaines × gisements tenus */
  reprises: number;
  gisementsSemaines: number;
  /** ceux qui ont changé de main plus d'une fois dans la même semaine, et plus de deux */
  navettes: number;
  folles: number;
}

function jouer(o: { carte: number; graine: number; rotation: number; maisons: number; jours: number; defense: Defense; profils: readonly BotProfileId[] }): Releve {
  const carte = carteNumero(o.carte);
  brancher(carte);
  resetBotMemory();
  const world = carte.buildWorld(o.graine);
  const setup = buildSetup({ ...DEFAULT_OPTIONS, seed: o.graine, players: o.maisons, profiles: o.profils, rotation: o.rotation, carte: o.carte, ...(estCarteDeSoiree(carte.MAP_VERSION) ? { duration: 'eclair' as const, victory: 'conquerant' as const } : {}) });
  const lui = setup.players[0]!;
  const moi: PlayerId = lui.id;
  lui.kind = 'humain';
  let state: GameState = createGame(setup, world);
  const r: Releve = { graine: o.graine, jours: 0, finie: false, bloquee: false, vainqueur: null, profils: setup.players.map((p) => p.aiProfile!), vu: null, touche: null, appels: 0, pire: 0, appelsParSemaine: [], subies: 0, assauts: [], bandes: [0, 0], tenues: 0, rouverts: 0, alteres: 0, reprises: 0, gisementsSemaines: 0, navettes: 0, folles: 0 };
  const prises = new Map<string, number>();

  const enVue = (at: MapCoord): boolean => state.players[moi]!.fog[at.row * world.cols + at.col] === 2;
  const suivre = (evs: readonly GameEvent[], avant: GameState): void => {
    const jour = avant.turn;
    /* enrôlé ce matin, ou perdu ce soir : l'un des deux états le connaît */
    const maison = (h: string): PlayerId => (avant.heroes[h] ?? state.heroes[h])?.owner ?? moi;
    const proprietaires = new Map(Object.values(avant.objects).filter((x) => x.kind === 'mine').map((x) => [x.uid, x.owner]));
    for (const e of evs) {
      if (e.type === 'ResourcesChanged' && e.player === moi && e.reason === 'La caisse des routiers') r.bandes[0]++;
      if (e.type === 'ResourcesChanged' && e.player === moi && e.reason.startsWith('Pillage')) r.bandes[1]++;
      if (e.type === 'TownCaptured' && avant.towns[e.town]?.owner === moi && e.by !== moi && !r.assauts.includes(jour)) r.assauts.push(jour);
      if (e.type === 'HeroMoved' && maison(e.hero) !== moi && e.path.some(enVue)) r.vu ??= jour;
      if (e.type !== 'ObjectVisited' || e.result !== 'mine_prise') continue;
      const [vole, voleur] = [proprietaires.get(e.object), maison(e.hero)];
      proprietaires.set(e.object, voleur);
      if (!vole || vole === voleur) continue;
      r.reprises++;
      const clef = `${e.object} ${String(Math.floor((jour - 1) / 7))}`;
      const fois = (prises.get(clef) ?? 0) + 1;
      prises.set(clef, fois);
      if (fois === 2) r.navettes++;
      if (fois === 3) r.folles++;
      if (vole === moi) r.touche ??= jour;
    }
  };
  const ordonner = (c: Command): boolean => {
    const x = applyCommand(state, c, world);
    if (x.ok) state = x.state;
    return x.ok;
  };
  /** Le joueur se bat, et ferme sa partie en plein siège une fois sur deux avant d'avoir rangé ses troupes. */
  const seBattre = (): boolean => {
    const quand = r.appels % 2 ? 0 : 5;
    for (let i = 0; state.phase === 'combat' && i < 3000; i++) {
      if (i === quand) {
        const { hash } = state;
        state = deserializeState(serializeState(state));
        r.rouverts++;
        if (state.hash !== hash || hashState(state as unknown as Record<string, unknown>) !== hash) r.alteres++;
      }
      if (!ordonner({ type: 'CombatAction', action: chooseCombatAction(state, state.combat!)! })) return false;
    }
    return state.phase !== 'combat';
  };

  let [jour, appels] = [0, 0];
  while (state.phase !== 'termine' && state.turn <= o.jours && state.players[moi]!.alive && !r.bloquee) {
    const { turn, activePlayer: qui } = state;
    if (jour !== turn) {
      [jour, appels] = [turn, 0];
      if (turn % 7 === 0) r.gisementsSemaines += Object.values(state.objects).filter((x) => x.kind === 'mine' && x.owner).length;
    }
    for (let reprise = false; state.phase !== 'termine' && state.turn === turn && state.activePlayer === qui; reprise = true) {
      const avant = state;
      const tour = jouerTour(state, world, qui, { reprise, ...(qui === moi ? {} : { veille: { defense: o.defense, appels: { [moi]: appels } } }) });
      state = tour.state;
      suivre(tour.events, avant);
      if (r.vu === null && Object.values(state.heroes).some((h) => h.owner !== moi && h.downUntilTurn <= turn && !h.inTown && enVue(h.at))) r.vu = turn;
      if (!tour.attend) break;
      r.touche ??= turn;
      r.appels++;
      r.pire = Math.max(r.pire, ++appels);
      const s = Math.floor((turn - 1) / 7);
      while (r.appelsParSemaine.length <= s) r.appelsParSemaine.push(0);
      r.appelsParSemaine[s]!++;
      const { hero, town } = state.combat!.defender;
      if (town) r.assauts.push(turn);
      if (!seBattre()) {
        r.bloquee = true;
        break;
      }
      r.subies++;
      if (town ? state.towns[town]!.owner === moi : state.heroes[hero!]!.downUntilTurn <= turn) r.tenues++;
    }
    if (state.phase !== 'termine' && state.turn === turn && state.activePlayer === qui) r.bloquee = true;
  }
  r.jours = Math.min(state.turn, o.jours);
  r.finie = state.phase === 'termine';
  r.vainqueur = state.winner === moi ? 'joueur' : (setup.players.find((p) => p.id === state.winner)?.aiProfile ?? null);
  return r;
}

/* ── Le bilan ────────────────────────────────────────────────────────────── */

const mediane = (xs: readonly (number | null)[]): string => {
  const l = xs.map((x) => x ?? Infinity).sort((a, b) => a - b);
  const m = l.length % 2 ? l[l.length >> 1]! : (l[l.length / 2 - 1]! + l[l.length / 2]!) / 2;
  return Number.isFinite(m) ? String(m) : 'jamais';
};

function bilan(l: readonly Releve[]): void {
  const somme = (f: (r: Releve) => number): number => l.reduce((a, r) => a + f(r), 0);
  console.log(`\n╔═ ${String(l.length)} parties, ${moyenne(l.map((r) => r.jours)).toFixed(0)} jours en moyenne`);
  console.log(`  bloquées                  ${String(somme((r) => Number(r.bloquee)))}   sièges rouverts : ${String(somme((r) => r.rouverts))}, dont abîmés : ${String(somme((r) => r.alteres))}`);
  console.log(`  premier rival en vue      jour ${mediane(l.map((r) => r.vu))} en médiane   (${l.map((r) => r.vu ?? '—').join(' ')})`);
  console.log(`  première perte ou attaque jour ${mediane(l.map((r) => r.touche))} en médiane   (${l.map((r) => r.touche ?? '—').join(' ')})`);
  console.log(`  appels aux remparts       ${moyenne(l.map((r) => r.appels)).toFixed(1)} par partie (${l.map((r) => r.appels).join(' ')}), au pire ${String(Math.max(...l.map((r) => r.pire)))} dans la journée ; défenses réussies ${String(somme((r) => r.tenues))} sur ${String(somme((r) => r.subies))}`);
  const semaines = Math.max(...l.map((r) => r.appelsParSemaine.length));
  console.log(`  … semaine par semaine     ${Array.from({ length: semaines }, (_, i) => moyenne(l.filter((r) => r.jours > i * 7).map((r) => r.appelsParSemaine[i] ?? 0)).toFixed(1)).join('  ')}`);
  console.log(`  cités attaquées           ${moyenne(l.map((r) => r.assauts.length)).toFixed(1)} fois par partie, la première au jour ${mediane(l.map((r) => r.assauts[0] ?? null))} en médiane   (${l.map((r) => r.assauts.join('+') || '—').join(' | ')})`);
  console.log(`  bandes de routiers        ${somme((r) => r.bandes[0])} repoussées, ${somme((r) => r.bandes[1])} pillages`);
  const tenus = Math.max(1, somme((r) => r.gisementsSemaines));
  const part = (n: number): string => `${((100 * n) / tenus).toFixed(1)} %`;
  console.log(`  une mine change de main   ${(somme((r) => r.reprises) / tenus).toFixed(2)} fois par semaine ; deux fois ou plus dans ${part(somme((r) => r.navettes))} des cas, trois fois ou plus dans ${part(somme((r) => r.folles))}`);
}

/* ── Ligne de commande ───────────────────────────────────────────────────── */

const args = process.argv.slice(2);
if (args[0] === 'lire') {
  bilan(args.slice(1).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((x) => JSON.parse(x) as Releve)));
} else {
  const carte = Number(option(args, 'carte') ?? DE_SOIREE);
  const maisons = Number(option(args, 'maisons') ?? 3);
  const jours = Number(option(args, 'jours') ?? (carte === DU_JOUR ? 56 : 36));
  const de = Number(option(args, 'de') ?? 0);
  const graine = Number(option(args, 'graine') ?? 20250816);
  const defense = (option(args, 'defense') ?? 'compte') as Defense;
  const profil = option(args, 'profil') as BotProfileId | undefined;
  if (profil && !BOT_PROFILE_IDS.includes(profil)) throw new Error(`Profil inconnu : ${profil}`);
  const journal = option(args, 'journal');
  const l: Releve[] = [];
  for (let i = de; i < de + Math.max(1, Number(args[0] ?? 10)); i++) {
    const t = Date.now();
    const r = jouer({ carte, graine: graine + i * 7919, rotation: i, maisons, jours, defense, profils: profil ? [profil] : BOT_PROFILE_IDS });
    l.push(r);
    if (journal) appendFileSync(journal, `${JSON.stringify(r)}\n`);
    console.log(`${String(i + 1).padStart(3)}  ${r.profils.join(', ').padEnd(34)} ${String(r.jours).padStart(3)} j${r.bloquee ? ' BLOQUÉE' : ''}  en vue ${String(r.vu ?? '—').padStart(3)}  touché ${String(r.touche ?? '—').padStart(3)}  appels ${String(r.appels).padStart(2)}  mines reprises ${String(r.reprises).padStart(2)}  ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  bilan(l);
}
