/**
 * Le plaisir des premières semaines, mesuré jour par jour.
 *
 *   pnpm --filter @auvergne/worker journees [graines] [jours] [--carte 5]
 *       jour après jour, les cinq départs confondus, un adversaire dans le pays
 *   pnpm --filter @auvergne/worker journees --departs [graines] [jours] [--carte 5]
 *       un tableau par départ, seul au pays : même héros, même clan et même ordinateur partout
 *
 * Pour chaque départ : combien de choses intéressantes sont à portée d'une ou deux
 * journées de marche, combien de gardes l'armée du moment peut battre (et à quel prix),
 * et ce qu'une bannière fait réellement de ses journées.
 */
import { START_KEYS } from '@auvergne/map';
import { FACTION_IDS, heroesOf } from '@auvergne/content';
import { RESOURCE_VALUE, armyPower, createGame, isFootprintBlocked, isPassable, playerIncomeOf, stepCost, type ArmyStack, type FactionId, type GameEvent, type GameSetup, type GameState, type HeroInstance, type PlayerId, type ResourceKey, type StartKey, type WorldMap } from '@auvergne/engine';
import { estimateBattle, finirLeTour, profileArmy, resetBotMemory, runBotTurn } from '@auvergne/bots';

import { brancher, carteDe } from './cartes.js';
import { ecart, entete, hasard, ligne as ligneDeTableau, moyenne, pourcent } from './tableau.js';

const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Coût de marche depuis une case, sans brouillard, gardes ignorées. */
export function champ(g: GameState, monde: WorldMap, de: { col: number; row: number }, max: number): Map<number, number> {
  const cout = new Map<number, number>([[de.row * monde.cols + de.col, 0]]);
  const seaux: number[][] = [[de.row * monde.cols + de.col]];
  for (let s = 0; s < seaux.length; s++) {
    for (const i of seaux[s] ?? []) {
      const c0 = cout.get(i)!;
      if (Math.floor(c0 / 10) !== s) continue;
      const a = { col: i % monde.cols, row: Math.floor(i / monde.cols) };
      for (const [dc, dr] of VOISINS) {
        const b = { col: a.col + dc, row: a.row + dr };
        if (b.col < 0 || b.row < 0 || b.col >= monde.cols || b.row >= monde.rows || !isPassable(monde, b.col, b.row) || isFootprintBlocked(g, monde, b)) continue;
        const c = c0 + stepCost(monde, g, a, b, []);
        const j = b.row * monde.cols + b.col;
        if (c > max || c >= (cout.get(j) ?? Infinity)) continue;
        cout.set(j, c);
        (seaux[Math.floor(c / 10)] ??= []).push(j);
      }
    }
  }
  return cout;
}

interface Portee { libres: number; faciles: number; serres: number; durs: number; }
/** Ce qui s'offre au héros dans un rayon de `max` points de marche. */
export function offre(g: GameState, monde: WorldMap, h: HeroInstance, max: number): Portee {
  const c = champ(g, monde, h.at, max);
  const moi = profileArmy(h.army, h);
  const r: Portee = { libres: 0, faciles: 0, serres: 0, durs: 0 };
  for (const o of Object.values(g.objects)) {
    if (o.spent || o.owner === h.owner || o.kind === 'borne') continue;
    if (!VOISINS.some(([dc, dr]) => c.has((o.at.row + dr) * monde.cols + o.at.col + dc))) continue;
    if ((o as { visitedBy?: string[] }).visitedBy?.includes(h.owner as string)) continue;
    const garde = o.guard as ArmyStack[] | undefined;
    if (!garde?.length) { if (o.kind !== 'ville') r.libres++; continue; }
    const e = estimateBattle(moi, profileArmy(garde, null));
    if (e.win && e.survivalBp >= 7000) r.faciles++;
    else if (e.win) r.serres++;
    else r.durs++;
  }
  return r;
}

const args = process.argv.slice(2);
const carte = carteDe(args);
const seul = args.includes('--departs');
const [nb = seul ? '10' : '2', jours = seul ? '28' : '21'] = args.filter((a) => a !== '--departs');
brancher(carte);

/** Le clan du voisin : le suivant dans la liste. */
const autre = (f: FactionId): FactionId => FACTION_IDS[(FACTION_IDS.indexOf(f) + 1) % FACTION_IDS.length]!;
/** Chaque tour de P1, avant et après. `muet` : le voisin passe son tour, et personne ne le prendra. */
function* tours(graine: number, faction: FactionId, heros: number, departs: readonly [StartKey, StartKey], muet: boolean): Generator<{ avant: GameState; apres: GameState; events: GameEvent[] }, void, void> {
  resetBotMemory();
  const monde = carte.buildWorld(graine);
  const setup: GameSetup = { seed: graine, mapVersion: '', contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: departs.map((start, i) => {
    const f = i ? autre(faction) : faction;
    return { id: `P${i + 1}` as PlayerId, name: `J${i + 1}`, faction: f, kind: 'ia', aiProfile: 'equilibre', start, hero: heroesOf(f)[heros % 7]!.id };
  }) };
  let g = createGame(setup, monde);
  if (muet) {
    const garde = (): ArmyStack[] => Array.from({ length: 7 }, () => ({ creature: 'granit_t7', count: 500 }));
    for (const u of g.players.P2.towns) g.towns[u]!.garrison = garde();
    for (const u of g.players.P2.heroes) g.heroes[u]!.army = garde();
  }
  for (let garde = 0; g.turn <= Number(jours) && !g.winner && garde < 500; garde++) {
    const avant = g;
    const j = g.activePlayer;
    const t = muet && j === 'P2' ? finirLeTour(g, monde) : runBotTurn(g, monde, j);
    g = t.state;
    if (j === 'P1') yield { avant, apres: g, events: t.events };
  }
}
const combien = (events: readonly GameEvent[], type: GameEvent['type']): number => events.filter((e) => e.type === type).length;
const gagnes = (events: readonly GameEvent[]): number => events.filter((e) => e.type === 'CombatEnded' && e.winner === 0).length;

if (seul) parDepart();
else jourApresJour();

function jourApresJour(): void {
  const somme: { j: number; x: number[] }[] = [];
  for (let graine = 1; graine <= Number(nb); graine++) {
    for (let k = 0; k < START_KEYS.length; k++) {
      const monde = carte.buildWorld(graine * 7919);
      for (const { avant: g, events } of tours(graine * 7919, FACTION_IDS[(k + graine) % 3]!, k + graine, [START_KEYS[k]!, START_KEYS[(k + 2) % 5]!], false)) {
        const h = g.players.P1.heroes.map((u) => g.heroes[u]!).filter(Boolean).sort((a, b) => armyPower(b.army) - armyPower(a.army))[0];
        if (!h) continue;
        const un = offre(g, monde, h, h.movementMax);
        const deux = offre(g, monde, h, h.movementMax * 2);
        (somme[g.turn] ??= { j: g.turn, x: [] }).x.push(
          h.level, armyPower(h.army), un.libres, un.faciles, un.serres, un.durs, deux.libres, deux.faciles, deux.serres, deux.durs,
          combien(events, 'ObjectVisited'), combien(events, 'CombatStarted'), gagnes(events), combien(events, 'BuildingBuilt'), combien(events, 'HeroLeveled'),
        );
      }
    }
  }
  const N = 15;
  console.log('jour | niv | armée | 1 jour : libres faciles serrés durs | 2 jours : libres faciles serrés durs | visites combats gagnés ouvrages niveaux');
  for (const s of somme.filter(Boolean)) {
    const n = s.x.length / N;
    const m = Array.from({ length: N }, (_, i) => s.x.filter((_, q) => q % N === i).reduce((a, b) => a + b, 0) / n);
    console.log([String(s.j).padStart(4), m[0]!.toFixed(1), String(Math.round(m[1]!)).padStart(6), m.slice(2, 6).map((v) => v.toFixed(1)).join('  '), m.slice(6, 10).map((v) => v.toFixed(1)).join('  '), m.slice(10).map((v) => v.toFixed(1)).join('  ')].join(' | '));
  }
}

function parDepart(): void {
  const S = carte.START_POSITIONS;
  const loin = (d: StartKey): StartKey => START_KEYS.reduce((a, b) => (distance(d, b) > distance(d, a) ? b : a));
  const distance = (a: StartKey, b: StartKey): number => Math.hypot(S[a].at.col - S[b].at.col, S[a].at.row - S[b].at.row);
  const MESURES = ['revenu par jour (écus)', 'puissance des armées', 'niveau du meilleur héros', 'gisements tenus', 'cités et bourgs', 'ouvrages bâtis', 'lieux visités', 'combats gagnés', 'cases découvertes'] as const;
  /** jour → mesure → départ → graines */
  const releves = new Map<number, number[][][]>();
  for (let n = 1; n <= Number(nb); n++) {
    START_KEYS.forEach((depart, d) => {
      let visites = 0;
      let victoires = 0;
      for (const { avant, apres: g, events } of tours(n * 7919, FACTION_IDS[n % 3]!, n >> 1, [depart, loin(depart)], true)) {
        visites += combien(events, 'ObjectVisited');
        victoires += gagnes(events);
        if (avant.turn % 7 !== 0) continue;
        const moi = g.players.P1;
        const heros = moi.heroes.map((u) => g.heroes[u]!);
        const cites = moi.towns.map((u) => g.towns[u]!);
        const revenu = Object.entries(playerIncomeOf(g, 'P1')).reduce((s, [r, q]) => s + q * RESOURCE_VALUE[r as ResourceKey], 0);
        const tableau = releves.get(avant.turn) ?? MESURES.map(() => START_KEYS.map(() => [] as number[]));
        releves.set(avant.turn, tableau);
        [
          revenu,
          [...heros.map((h) => h.army), ...cites.map((c) => c.garrison)].reduce((s, a) => s + armyPower(a), 0),
          Math.max(1, ...heros.map((h) => h.level)),
          Object.values(g.objects).filter((o) => o.kind === 'mine' && o.owner === 'P1').length,
          cites.length,
          cites.reduce((s, c) => s + c.built.length, 0),
          visites,
          victoires,
          moi.fog.reduce((s, f) => s + (f ? 1 : 0), 0),
        ].forEach((v, m) => tableau[m]![d]!.push(v));
      }
    });
  }
  console.log(`Carte ${carte.MAP_VERSION} — chaque départ seul au pays, ${nb} graines, ordinateur « équilibré » ; moyenne (pire graine)`);
  for (const [jour, tableau] of releves) {
    console.log(`\n${entete(`Au soir du jour ${String(jour)}`, START_KEYS.map((k) => S[k].label))}`);
    MESURES.forEach((nom, m) => console.log(ligneDeTableau(nom, tableau[m]!)));
    console.log(`  écart moyen des ${String(MESURES.length)} mesures : ${moyenne(tableau.map((t) => ecart(t.map(moyenne)))).toFixed(1)} %, dont le hasard ferait ${pourcent(moyenne(tableau.map(hasard)), 1)}`);
  }
}
