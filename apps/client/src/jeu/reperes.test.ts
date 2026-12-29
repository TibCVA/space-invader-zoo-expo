/** La mini-carte : ne montrer que ce que l'on a le droit de voir, et le montrer sans en couvrir la carte. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createGame, type GameState, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { construireMonde } from '@auvergne/map/versions';
import { VOISINAGE, arriveesDe, ficheDuRepere, poser, reperesDe, toucher } from './reperes.js';

let monde: WorldMap;
let base: GameState;
beforeAll(async () => {
  bootstrapEngine();
  monde = await construireMonde('5.0.0-forez', 4242);
  base = createGame({ seed: 4242, mapVersion: '', contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: [
    { id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thibaut' },
    { id: 'P2', name: 'B', faction: 'ermitage', kind: 'ia', start: 'renaudie', hero: 'agathe' },
  ] } as never, monde);
});
const neuve = (vue: 0 | 1 | 2 | null): GameState => {
  const g = structuredClone(base);
  if (vue !== null) g.players.P1!.fog.fill(vue);
  return g;
};
const mene = (g: GameState) => g.heroes[g.players.P1!.heroes[0]!]!;

describe('les repères de la mini-carte', () => {
  it('ne disent rien des terres inconnues, ni des héros hors de vue', () => {
    const cache = neuve(0);
    expect(reperesDe(cache, monde, 'P1', mene(cache)).map((r) => r.uid)).toEqual([mene(cache).uid]);
    const connu = neuve(1);
    expect(reperesDe(connu, monde, 'P1', mene(connu)).filter((r) => r.sorte === 'heros' && !r.mien)).toEqual([]);
    const vu = neuve(2);
    expect(reperesDe(vu, monde, 'P1', mene(vu)).some((r) => r.sorte === 'heros' && r.de === 'P2')).toBe(true);
  });

  it('un combat gagné, un lieu pris ou vidé quitte la carte des combats', () => {
    const g = neuve(2);
    const combats = () => reperesDe(g, monde, 'P1', mene(g)).filter((r) => r.sorte === 'combat');
    const tous = combats();
    expect(tous.length).toBeGreaterThan(200);
    const [garde, repaire] = [tous.find((r) => g.objects[r.uid]!.kind === 'garde')!, tous.find((r) => g.objects[r.uid]!.kind === 'banque')!];
    g.objects[garde.uid]!.spent = true;
    delete g.objects[repaire.uid]!.guard;
    const reste = combats().map((r) => r.uid);
    expect(reste).toHaveLength(tous.length - 2);
    expect(reste).not.toContain(garde.uid);
  });

  it('montrent les bornes et les pierres levées, gardées ou non, et où elles mènent une fois l’arrivée vue', () => {
    const g = neuve(2);
    const l = reperesDe(g, monde, 'P1', mene(g));
    const pierres = l.filter((r) => r.sorte === 'pierre');
    expect(l.filter((r) => r.sorte === 'borne')).toHaveLength(17);
    expect(pierres).toHaveLength(12);
    expect(pierres.every((r) => r.garde)).toBe(true);
    const [a] = pierres;
    const jumelle = pierres.find((r) => g.objects[a!.uid]!.data.jumeau === r.uid)!;
    expect(arriveesDe(g, monde, 'P1', a!)).toEqual([{ x: jumelle.x, y: jumelle.y }]);
    g.players.P1!.fog[(jumelle.y - 0.5) * monde.cols + jumelle.x - 0.5] = 0;
    expect(arriveesDe(g, monde, 'P1', a!)).toEqual([]);
    /* une borne ne mène qu'à celles que la maison a déjà touchées */
    const [b, c] = l.filter((r) => r.sorte === 'borne');
    expect(arriveesDe(g, monde, 'P1', b!)).toEqual([]);
    g.objects[c!.uid]!.visitedBy = ['P1'];
    expect(arriveesDe(g, monde, 'P1', b!)).toEqual([{ x: c!.x, y: c!.y }]);
  });

  it('distinguent ce que le héros peut battre de ce qui le dépasse, comme la fiche du lieu', () => {
    const g = neuve(2);
    const l = reperesDe(g, monde, 'P1', mene(g)).filter((r) => r.sorte === 'combat');
    for (const r of l.filter((x) => x.pres)) expect(['sans_peril', 'aise', 'favorable'].includes(ficheDuRepere(g, monde, 'P1', mene(g), r)!.difficulte!)).toBe(r.vif);
    expect(new Set(l.map((r) => r.vif)).size).toBe(2);
    expect(new Set(l.map((r) => r.poids)).size).toBe(3);
    /* un héros aguerri gagnerait presque partout : seuls les combats du voisinage ressortent, le reste du pays s'efface */
    mene(g).army[0] = { creature: 'granit_t7', count: 200 } as never;
    const fort = reperesDe(g, monde, 'P1', mene(g)).filter((r) => r.sorte === 'combat');
    expect(fort.some((r) => r.vif)).toBe(true);
    for (const r of fort) expect(Math.hypot(r.x - 0.5 - mene(g).at.col, r.y - 0.5 - mene(g).at.row) <= VOISINAGE).toBe(r.pres);
    expect(fort.filter((r) => r.pres).length).toBeLessThan(fort.length / 5);
    /* personne sur pied : rien n'est à la portée de personne */
    expect(reperesDe(g, monde, 'P1', null).some((r) => r.vif)).toBe(false);
  });

  it('fondent les combats serrés, sans en perdre un, et gardent le héros par-dessus tout', () => {
    const g = neuve(2);
    const l = reperesDe(g, monde, 'P1', mene(g));
    const poses = poser(l, monde.cols, monde.rows, 202, 331);
    const combats = poses.filter((p) => p.r.sorte === 'combat');
    const tous = l.filter((r) => r.sorte === 'combat').length;
    expect(combats.reduce((n, p) => n + 1 + p.autres.length, 0)).toBe(tous);
    expect(combats.length).toBeLessThan(tous * 0.75);
    const dernier = poses.at(-1)!;
    expect(dernier.r.uid).toBe(mene(g).uid);
    /* l'épingle se tient au-dessus du château, qui reste à toucher ; les deux tiennent dans la carte */
    const cite = poses.find((p) => p.r.sorte === 'cite' && p.r.mien)!;
    expect(dernier.t).toBeGreaterThanOrEqual(cite.t);
    expect(toucher(poses, dernier.cx, dernier.cy)!.uid).toBe(mene(g).uid);
    expect(toucher(poses, cite.cx, cite.cy + cite.t)!.uid).toBe(cite.r.uid);
    for (const p of poses.filter((x) => x.r.sorte !== 'bien' && x.r.sorte !== 'combat')) {
      expect(p.cx - p.t).toBeGreaterThanOrEqual(-1e-6);
      expect(p.cx + p.t).toBeLessThanOrEqual(202 + 1e-6);
      expect(p.cy - p.t).toBeGreaterThanOrEqual(-1e-6);
      expect(p.cy + p.t).toBeLessThanOrEqual(331 + 1e-6);
    }
  });
});
