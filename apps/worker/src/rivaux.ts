/**
 * Quand un joueur voit-il enfin ses rivaux ? Le jour de la première rencontre, du premier affrontement et de la
 * première perte, et ce que les maisons rivales font pendant ce temps.
 *
 *   npx tsx src/rivaux.ts                              → 12 parties à trois maisons sur la carte du jour
 *   npx tsx src/rivaux.ts 12 --carte 4 --jours 70      → douze semaines au plus tôt, sur la première carte
 *   npx tsx src/rivaux.ts 4 --de 8 --journal b.jsonl   → les parties 8 à 11, notées à mesure
 *   npx tsx src/rivaux.ts 12 --casanier                → le joueur bâtit et recrute, mais ne sort jamais de chez lui
 *   npx tsx src/rivaux.ts lire a.jsonl b.jsonl         → le bilan de séries déjà jouées
 *   npx tsx src/rivaux.ts 6 --departs arconsat-viscomtat-cervieres,viscomtat-noiretable-renaudie
 *                                                      → d'autres ensembles de départs que ceux du jeu
 *   (aussi : --maisons 2 à 5, --profil prudent | equilibre | agressif | expert, --graine N)
 *
 * La première maison tient le rôle du joueur : c'est un ordinateur qui la mène, mais la partie la croit humaine, et
 * la clémence des autres s'applique. Un multiple de `maisons × ensembles de départs` parties fait passer le joueur
 * par chaque départ de chaque ensemble : douze parties à trois maisons.
 *
 * Un ordinateur marche plus loin et plus droit qu'un débutant : les jours relevés sont un plancher, pas une promesse.
 * Ils servent à comparer deux cartes ou deux jeux de départs, à joueur égal.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { applyCommand, createGame, weekOf, type GameState, type PlayerId, type StartKey } from '@auvergne/engine';
import { BOT_PROFILE_IDS, resetBotMemory, runBotTurn, type BotProfileId } from '@auvergne/bots';

import { DU_JOUR, brancher, carteNumero, option } from './cartes.js';
import { DEFAULT_OPTIONS, buildSetup } from './simulate.js';
import { moyenne } from './tableau.js';

/** Ce qu'une maison rivale peut faire de remarquable. */
const ACTES = ['bourg', 'capitale', 'sceau', 'repaire', 'duel', 'ruine', 'mine', 'renfort'] as const;
type Acte = (typeof ACTES)[number];

interface Releve {
  carte: number;
  graine: number;
  joueur: StartKey;
  departs: StartKey[];
  /** premier jour où un capitaine rival paraît sous les yeux du joueur ; `null` : jamais avant la fin du relevé */
  vu: number | null;
  /** premier affrontement entre deux maisons, puis premier où le joueur est mêlé */
  choc: number | null;
  chocDuJoueur: number | null;
  /** premier jour où un rival prend au joueur une cité ou un gisement, ou bat l'un de ses capitaines */
  perte: number | null;
  /** jour où le joueur perd sa première cité, et jour où sa maison s'éteint */
  cite: number | null;
  ruine: number | null;
  /** actes des rivaux, semaine par semaine */
  actes: Partial<Record<Acte, number>>[];
  jours: number;
  finie: boolean;
}

interface Reglages {
  carte: number;
  graine: number;
  rotation: number;
  maisons: number;
  profil: BotProfileId;
  jours: number;
  casanier: boolean;
  ensembles?: readonly StartKey[][] | undefined;
}

export function relever(o: Reglages): Releve {
  const carte = carteNumero(o.carte);
  brancher(carte);
  resetBotMemory();
  const world = carte.buildWorld(o.graine);
  const setup = buildSetup({ ...DEFAULT_OPTIONS, seed: o.graine, players: o.maisons, profiles: [o.profil], rotation: o.rotation, carte: o.carte, ...(o.ensembles ? { ensembles: o.ensembles } : {}) });
  setup.players[0]!.kind = 'humain';
  const moi: PlayerId = setup.players[0]!.id;
  let state: GameState = createGame(setup, world);

  const r: Releve = { carte: o.carte, graine: o.graine, joueur: setup.players[0]!.start, departs: setup.players.map((p) => p.start), vu: null, choc: null, chocDuJoueur: null, perte: null, cite: null, ruine: null, actes: [], jours: 0, finie: false };
  const noter = (a: Acte): void => {
    const s = (r.actes[weekOf(state.turn) - 1] ??= {});
    s[a] = (s[a] ?? 0) + 1;
  };
  const enVue = (at: { col: number; row: number }): boolean => state.players[moi]!.fog[at.row * world.cols + at.col] === 2;

  const appliquer = (commande: Parameters<typeof applyCommand>[1]): boolean => {
    const avant = state;
    const res = applyCommand(state, commande, world);
    if (!res.ok) return false;
    state = res.state;
    const jour = avant.turn;
    const c = state.combat;
    if (c && !avant.combat && c.defender.player) {
      r.choc ??= jour;
      if (c.attacker.player === moi || c.defender.player === moi) r.chocDuJoueur ??= jour;
      if (c.attacker.player !== moi) noter('duel');
    }
    /* un combat vient de se régler : le capitaine du joueur est-il tombé devant un rival ? */
    const k = avant.combat;
    if (k && !state.combat && k.attacker.player !== moi && k.defender.player === moi && k.defender.hero && state.heroes[k.defender.hero]!.downUntilTurn > jour) r.perte ??= jour;
    for (const e of res.events) {
      if (e.type === 'HeroMoved' && state.heroes[e.hero]!.owner !== moi && e.path.some(enVue)) r.vu ??= jour;
      else if (e.type === 'TownCaptured') {
        const t = state.towns[e.town]!;
        if (e.by !== moi) noter(t.isCapital ? 'capitale' : 'bourg');
        if (avant.towns[e.town]!.owner === moi && e.by !== moi) {
          r.perte ??= jour;
          r.cite ??= jour;
        }
      } else if (e.type === 'SealTaken' && e.by !== moi) noter('sceau');
      else if (e.type === 'PlayerDefeated') {
        if (e.player === moi) r.ruine ??= jour;
        else noter('ruine');
      } else if (e.type === 'HeroHired' && e.player !== moi) noter('renfort');
      else if (e.type === 'ObjectVisited') {
        const h = state.heroes[e.hero]!;
        if (h.owner === moi) continue;
        if (e.result === 'banque_videe') noter('repaire');
        else if (e.result === 'mine_prise') {
          noter('mine');
          if (avant.objects[e.object]!.owner === moi) r.perte ??= jour;
        }
      }
    }
    if (r.vu === null) for (const h of Object.values(state.heroes)) if (h.owner !== moi && h.downUntilTurn <= state.turn && !h.inTown && enVue(h.at)) r.vu = state.turn;
    return true;
  };

  const finie = (): boolean => state.phase === 'termine';
  for (let garde = 0; garde < o.jours * o.maisons * 2 && !finie() && state.turn <= o.jours && state.players[moi]!.alive; garde++) {
    const { turn, activePlayer: qui } = state;
    for (const commande of runBotTurn(state, world, qui).commands) if (!(o.casanier && qui === moi && commande.type === 'MoveHero')) appliquer(commande);
    if (!finie() && state.turn === turn && state.activePlayer === qui && !appliquer({ type: 'EndTurn' })) break;
  }
  r.jours = Math.min(state.turn, o.jours);
  r.finie = finie();
  return r;
}

/* ── Le bilan ────────────────────────────────────────────────────────────── */

/** Médiane qui sait compter les « jamais » : au-delà de la moitié, elle vaut jamais. */
const mediane = (xs: readonly (number | null)[]): string => {
  const l = xs.map((x) => x ?? Infinity).sort((a, b) => a - b);
  const m = l.length % 2 ? l[l.length >> 1]! : (l[l.length / 2 - 1]! + l[l.length / 2]!) / 2;
  return Number.isFinite(m) ? String(m) : 'jamais';
};
const jour = (x: number | null): string => (x === null ? '—' : String(x));

function bilan(l: readonly Releve[]): void {
  console.log(`\n╔═ ${String(l.length)} parties, carte ${[...new Set(l.map((r) => r.carte))].join(' et ')}, ${[...new Set(l.map((r) => r.departs.length))].join(' et ')} maisons`);
  const colonnes = [
    ['un rival en vue', (r: Releve) => r.vu],
    ['premier affrontement', (r: Releve) => r.choc],
    ['… où le joueur est mêlé', (r: Releve) => r.chocDuJoueur],
    ['un rival lui prend quelque chose', (r: Releve) => r.perte],
    ['il perd une cité', (r: Releve) => r.cite],
    ['sa maison s’éteint', (r: Releve) => r.ruine],
  ] as const;
  for (const [nom, f] of colonnes) {
    const xs = l.map(f);
    const connus = xs.filter((x): x is number => x !== null).sort((a, b) => a - b);
    console.log(`  ${nom.padEnd(34)} médiane ${mediane(xs).padStart(6)}   (de ${jour(connus[0] ?? null)} à ${jour(connus.at(-1) ?? null)}, jamais ${String(xs.length - connus.length)} fois)   ${xs.map(jour).join(' ')}`);
  }
  const parDepart = new Map<string, Releve[]>();
  for (const r of l) for (const cle of [`joueur à ${r.joueur}`, `départs ${r.departs.slice().sort().join('-')}`]) parDepart.set(cle, [...(parDepart.get(cle) ?? []), r]);
  console.log('\n                                                        en vue     choc    perte');
  for (const [nom, x] of [...parDepart].sort((a, b) => (a[0] < b[0] ? -1 : 1))) console.log(`  ${nom.padEnd(52)}${[(r: Releve) => r.vu, (r: Releve) => r.choc, (r: Releve) => r.perte].map((f) => mediane(x.map(f)).padStart(8)).join(' ')}   (${String(x.length)})`);

  const semaines = Math.max(...l.map((r) => Math.ceil(r.jours / 7)));
  console.log('\n  actes des rivaux, par partie et par semaine');
  console.log(`  ${'semaine'.padEnd(10)}${Array.from({ length: semaines }, (_, i) => String(i + 1).padStart(6)).join('')}`);
  for (const a of ACTES) {
    const vals = Array.from({ length: semaines }, (_, i) => moyenne(l.filter((r) => r.jours > i * 7).map((r) => r.actes[i]?.[a] ?? 0)));
    console.log(`  ${a.padEnd(10)}${vals.map((v) => v.toFixed(1).padStart(6)).join('')}`);
  }
}

/* ── Ligne de commande ───────────────────────────────────────────────────── */

const args = process.argv.slice(2);
const pris = args.indexOf('--casanier');
const casanier = pris >= 0 && args.splice(pris, 1).length > 0;
const carte = Number(option(args, 'carte') ?? DU_JOUR);
const de = Number(option(args, 'de') ?? 0);
const graine = Number(option(args, 'graine') ?? 20250816);
const maisons = Number(option(args, 'maisons') ?? 3);
const jours = Number(option(args, 'jours') ?? 84);
const journal = option(args, 'journal');
const departs = option(args, 'departs');
const ensembles = departs?.split(',').map((x) => x.split('-') as StartKey[]);
const profil = (option(args, 'profil') ?? 'equilibre') as BotProfileId;
if (!BOT_PROFILE_IDS.includes(profil)) throw new Error(`Profil inconnu : ${profil}`);

if (args[0] === 'lire') {
  bilan(args.slice(1).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((x) => JSON.parse(x) as Releve)));
} else {
  const l: Releve[] = [];
  for (let i = de; i < de + Math.max(1, Number(args[0] ?? 12)); i++) {
    const t = Date.now();
    const r = relever({ carte, graine: graine + i * 7919, rotation: i, maisons, profil, jours, casanier, ensembles });
    l.push(r);
    if (journal) appendFileSync(journal, `${JSON.stringify(r)}\n`);
    console.log(`${String(i + 1).padStart(3)}  ${r.departs.join(', ').padEnd(36)} en vue ${jour(r.vu).padStart(3)}  choc ${jour(r.choc).padStart(3)}  perte ${jour(r.perte).padStart(3)}  ${String(r.jours).padStart(3)} j  ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  bilan(l);
}
