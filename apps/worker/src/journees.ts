/**
 * Le plaisir des premières semaines, mesuré jour par jour.
 *
 *   pnpm --filter @auvergne/worker journees [graines] [jours]
 *
 * Pour chaque départ : combien de choses intéressantes sont à portée d'une ou deux
 * journées de marche, combien de gardes l'armée du moment peut battre (et à quel prix),
 * et ce qu'une bannière fait réellement de ses journées.
 */
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld, START_KEYS } from '@auvergne/map';
import { heroesOf } from '@auvergne/content';
import { armyPower, createGame, isFootprintBlocked, isPassable, stepCost, type ArmyStack, type GameSetup, type GameState, type HeroInstance, type PlayerId, type WorldMap } from '@auvergne/engine';
import { estimateBattle, profileArmy, resetBotMemory, runBotTurn } from '@auvergne/bots';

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

const [nb = '2', jours = '21'] = process.argv.slice(2);
bootstrapEngine();
const somme: { j: number; x: number[] }[] = [];
for (let graine = 1; graine <= Number(nb); graine++) {
  for (let k = 0; k < START_KEYS.length; k++) {
    resetBotMemory();
    const monde = buildWorld(graine * 7919);
    const fac = (k + graine) % 2 ? 'granit' : 'ermitage';
    const setup: GameSetup = { seed: graine * 7919, mapVersion: '', contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: ([0, 1] as const).map((i) => {
      const f = i ? (fac === 'granit' ? 'ermitage' : 'granit') : fac;
      return { id: `P${i + 1}` as PlayerId, name: `J${i + 1}`, faction: f, kind: 'ia', aiProfile: 'equilibre', start: START_KEYS[(k + i * 2) % 5]!, hero: heroesOf(f)[(k + graine) % 7]!.id };
    }) } as GameSetup;
    let g = createGame(setup, monde);
    let garde = 0;
    while (g.turn <= Number(jours) && !g.winner && garde++ < 500) {
      const j = g.activePlayer;
      const h = g.players[j]!.heroes.map((u) => g.heroes[u]!).filter(Boolean).sort((a, b) => armyPower(b.army) - armyPower(a.army))[0];
      const avant = g;
      const ligne: number[] = [];
      if (h && j === 'P1') {
        const un = offre(g, monde, h, h.movementMax);
        const deux = offre(g, monde, h, h.movementMax * 2);
        ligne.push(h.level, armyPower(h.army), un.libres, un.faciles, un.serres, un.durs, deux.libres, deux.faciles, deux.serres, deux.durs);
      }
      const t = runBotTurn(g, monde, j);
      g = t.state;
      if (ligne.length) {
        const vis = t.events.filter((e) => e.type === 'ObjectVisited').length;
        const comb = t.events.filter((e) => e.type === 'CombatStarted').length;
        const gagnes = t.events.filter((e) => e.type === 'CombatEnded' && e.winner === 0).length;
        ligne.push(vis, comb, gagnes, t.events.filter((e) => e.type === 'BuildingBuilt').length, t.events.filter((e) => e.type === 'HeroLeveled').length);
        (somme[avant.turn] ??= { j: avant.turn, x: [] }).x.push(...ligne);
      }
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
