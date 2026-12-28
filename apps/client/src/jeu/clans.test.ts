/** « Comment gagner » : l'état des clans, sans rien dire de ce que le brouillard cache. */
import { beforeAll, describe, expect, it } from 'vitest';
import { JOURS_SANS_CITE, checkVictory, createGame, victoryProgress, type GameState, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { construireMonde } from '@auvergne/map/versions';
import { clansDe, rivauxDebout } from './clans.js';

let monde: WorldMap;
let base: GameState;
beforeAll(async () => {
  bootstrapEngine();
  monde = await construireMonde('5.0.0-forez', 4242);
  base = createGame({ seed: 4242, mapVersion: '', contentVersion: '', duration: 'standard', victory: 'couronne', players: [
    { id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thibaut' },
    { id: 'P2', name: 'B', faction: 'ermitage', kind: 'ia', start: 'renaudie', hero: 'agathe' },
    { id: 'P3', name: 'C', faction: 'granit', kind: 'humain', start: 'arconsat', hero: 'thibaut' },
  ] } as never, monde);
});
const de = (g: GameState, id: string) => clansDe(g, monde, 'P1').find((c) => c.id === id)!;

describe('comment gagner', () => {
  it('une seule façon : la dernière bannière debout, quel que soit le mode demandé', () => {
    expect(victoryProgress(base).mode).toBe('derniere_banniere');
  });

  it('ne compte d’un rival que les cités repérées, et toutes les siennes', () => {
    const g = structuredClone(base);
    g.players.P1!.fog.fill(0);
    expect(de(g, 'P1').cites).toHaveLength(1);
    expect(de(g, 'P2').cites).toEqual([]);
    const at = g.towns[g.players.P2!.towns[0]!]!.at;
    g.players.P1!.fog[at.row * monde.cols + at.col] = 1;
    expect(de(g, 'P2').cites).toEqual([at]);
  });

  it('montre le héros du premier jour, jamais la dernière recrue d’un rival', () => {
    const g = structuredClone(base);
    const p2 = g.players.P2!;
    /* relue d'une sauvegarde, la liste des héros est triée par nom : la recrue H10 passe devant H2 */
    g.heroes.H10 = { ...g.heroes[p2.heroes[0]!]!, uid: 'H10', def: 'jean' };
    p2.heroes = ['H10', ...p2.heroes];
    const setup = { players: [{ id: 'P1', hero: 'thibaut' }, { id: 'P2', hero: 'agathe' }] } as never;
    expect(clansDe(g, monde, 'P1', setup).find((c) => c.id === 'P2')!.heros).toBe('agathe');
    p2.heroes = [];
    expect(clansDe(g, monde, 'P1', setup).find((c) => c.id === 'P2')!.heros).toBe('agathe');
  });

  it('dit le sursis d’un clan sans cité, juste jusqu’au matin où il tombe', () => {
    const g = structuredClone(base);
    for (const u of g.players.P2!.towns) g.towns[u]!.owner = 'P1';
    g.players.P2!.towns = [];
    checkVictory(g);
    for (let reste = JOURS_SANS_CITE; reste > 0; reste--, g.turn++) {
      checkVictory(g);
      expect(de(g, 'P2')).toMatchObject({ debout: true, sursis: reste });
      expect(rivauxDebout(g, 'P1')).toBe(2);
    }
    checkVictory(g);
    expect(de(g, 'P2')).toMatchObject({ debout: false, sursis: null, tombeLe: g.turn });
    expect(rivauxDebout(g, 'P1')).toBe(1);
  });
});
