/** Les deux étages : chacun se lit comme une carte à lui, et rien ne se perd entre les deux. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createGame, regionAt, type GameState, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { construireMonde } from '@auvergne/map/versions';
import { ligneDe, mondeDeLEtage, partieDeLEtage } from './etages.js';
import { decorDe } from '../jeu/oreille.js';
import { arriveesDe, reperesDe } from '../jeu/reperes.js';

let monde: WorldMap;
let partie: GameState;
beforeAll(async () => {
  bootstrapEngine();
  monde = await construireMonde('7.0.0-dessous', 4242);
  partie = createGame({ seed: 4242, mapVersion: '', contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: [
    { id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thibaut' },
    { id: 'P2', name: 'B', faction: 'ermitage', kind: 'ia', start: 'renaudie', hero: 'agathe' },
  ] } as never, monde);
  partie.players.P1!.fog.fill(1);
}, 60_000);

describe('les étages de la carte', () => {
  it('se partagent tous les lieux, sans en oublier ni en montrer deux fois', () => {
    const [haut, bas] = [mondeDeLEtage(monde, 0), mondeDeLEtage(monde, 1)];
    expect([haut.rows, bas.rows]).toEqual([262, 131]);
    expect([...haut.objects, ...bas.objects].map((o) => o.uid).sort()).toEqual(monde.objects.map((o) => o.uid).sort());
    for (const m of [haut, bas]) for (const o of m.objects) expect(m.objects[m.objectAt[o.at.row * m.cols + o.at.col]! - 1]?.uid).toBe(o.uid);
    expect(mondeDeLEtage(monde, 1)).toBe(bas);
  });

  it('gardent à chaque case sa contrée, une fois ramenée à son étage', () => {
    const bas = mondeDeLEtage(monde, 1);
    const z = ligneDe(monde, 1);
    for (const o of bas.objects.slice(0, 80)) expect(regionAt(bas, o.at.col, o.at.row)).toBe(regionAt(monde, o.at.col, o.at.row + z));
  });

  it('montrent la partie de leur étage : les héros du pays ne sont pas dans la grotte', () => {
    expect(Object.keys(partieDeLEtage(partie, monde, 0).heroes).length).toBe(Object.keys(partie.heroes).length);
    const bas = partieDeLEtage(partie, monde, 1);
    expect(bas.heroes).toEqual({});
    expect(bas.players.P1!.fog.length).toBe(160 * 131);
    const heros = Object.values(partie.heroes)[0]!;
    const descendu = { ...partie, heroes: { [heros.uid]: { ...heros, at: { col: 40, row: ligneDe(monde, 1) + 14 } } } };
    expect(partieDeLEtage(descendu, monde, 1).heroes[heros.uid]!.at).toEqual({ col: 40, row: 14 });
  });

  it('la mini-carte dit par où l’on descend, et par où l’on remonte', () => {
    const passages = (e: 0 | 1): string[] => reperesDe(partieDeLEtage(partie, monde, e), mondeDeLEtage(monde, e), 'P1', null).filter((r) => r.sorte === 'descente' || r.sorte === 'remontee').map((r) => r.sorte);
    expect(passages(0)).toEqual(Array(6).fill('descente'));
    expect(passages(1)).toEqual(Array(6).fill('remontee'));
    /* l'arrivée est à l'autre étage : on n'y trace pas de trait */
    const g = partieDeLEtage(partie, monde, 0);
    const m = mondeDeLEtage(monde, 0);
    for (const r of reperesDe(g, m, 'P1', null).filter((x) => x.sorte === 'descente')) expect(arriveesDe(g, m, 'P1', r)).toEqual([]);
  });

  it('on n’entend ni la nuit ni la pluie au fond d’une grotte', () => {
    const at = { col: 126, row: ligneDe(monde, 1) + 26 };
    const { decor } = decorDe(monde, { at, nuit: true, matin: true, meteo: 'pluie' });
    expect(decor.nappes.pluie).toBeUndefined();
    expect(decor.nappes.nuit).toBeUndefined();
    expect(decor.passages).not.toContain('coq');
  });
});
