/** Le pays d'une soirée : fermé, d'un seul tenant, et le même repas servi aux trois maisons. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CELL_PASSABLE, butsProches, champDeMarche, createGame, linkEngineModules, resetEngineModules, type GameSetup, type PlayerId } from '@auvergne/engine';
import * as soiree from './aeree.js';
import * as six from './index.js';
import { combinaisonsDeDeparts, departsDe, placer } from '../starts.js';

const GRAINES = [20250816, 7, 42];

/** FNV-1a sur 32 bits, comme pour les deux autres cartes. */
function empreinte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
const signature = (graine: number): string => {
  const w = six.buildWorld(graine);
  return empreinte([w.cols, w.rows, JSON.stringify(w.objects), w.terrain, w.region, w.elevation, w.slope, w.flags].join(';'));
};

const partie = (seed: number): GameSetup => ({
  seed,
  mapVersion: soiree.MAP_VERSION,
  contentVersion: 'test',
  duration: 'eclair',
  victory: 'conquerant',
  players: soiree.START_KEYS.map((start, i) => ({ id: `P${i + 1}` as PlayerId, name: start, faction: i % 2 ? 'ermitage' : 'granit', kind: 'ia', start, hero: ['thibaut', 'agathe', 'georges'][i]! })),
});

beforeAll(() => linkEngineModules({ map: soiree }));
afterAll(() => resetEngineModules());

describe('la carte d’une soirée', () => {
  /* Verrou : une partie ne garde que sa graine. Si ceci rougit alors que des soirées se jouent, une nouvelle carte est
     née : on monte le majeur, et on garde celle-ci dans `versions.ts`. */
  it('garde la même empreinte tant que la version ne change pas', () => {
    expect(six.MAP_VERSION).toBe('6.0.0-soiree');
    expect(GRAINES.map(signature)).toEqual(['34558d84', 'a4801db0', '2427b404']);
  });

  it('se ferme de partout, et tout ce qu’elle promet se rejoint à pied', () => {
    const w = soiree.buildWorld(42);
    const passe = (col: number, row: number): boolean => (w.flags[row * w.cols + col]! & CELL_PASSABLE) !== 0;
    for (let c = 0; c < w.cols; c++) expect(passe(c, 0) || passe(c, w.rows - 1), `colonne ${c}`).toBe(false);
    for (let r = 0; r < w.rows; r++) expect(passe(0, r) || passe(w.cols - 1, r), `ligne ${r}`).toBe(false);
    const vu = new Set([soiree.START_POSITIONS.arconsat.at.row * w.cols + soiree.START_POSITIONS.arconsat.at.col]);
    for (const i of vu)
      for (const d of [-w.cols - 1, -w.cols, -w.cols + 1, -1, 1, w.cols - 1, w.cols, w.cols + 1]) if ((w.flags[i + d]! & CELL_PASSABLE) !== 0) vu.add(i + d);
    for (const o of w.objects) expect(vu.has(o.entrance.row * w.cols + o.entrance.col), `${o.kind} ${o.uid}`).toBe(true);
    expect(w.flags.filter((f, i) => (f & CELL_PASSABLE) !== 0 && !vu.has(i))).toHaveLength(0);
  });

  it('installe trois capitales, quatre bourgs neutres et la Maison du Trésor, sans aucun Sceau', () => {
    const w = soiree.buildWorld(7);
    const n = (kind: string): number => w.objects.filter((o) => o.kind === kind).length;
    expect([n('ville'), n('village'), n('maison_tresor'), n('sceau')]).toEqual([3, 4, 1, 0]);
    expect(new Set(w.objects.map((o) => o.uid)).size).toBe(w.objects.length);
    const etat = createGame(partie(7), w);
    for (const p of partie(7).players) expect(etat.towns[soiree.START_POSITIONS[p.start].townUid]!.owner).toBe(p.id);
  });

  it('ne demande jamais un Sceau : aucune doléance n’en veut, et la Maison du Trésor se propose tout de suite', () => {
    for (const graine of GRAINES) {
      const w = soiree.buildWorld(graine);
      for (const o of w.objects.filter((x) => x.kind === 'quete')) expect(o.data.doleance ?? o.data.rocher ?? o.data.tresor, String(o.data.name)).toBeTruthy();
      expect(butsProches(createGame(partie(graine), w), w, 'P1', []).map((b) => b.genre)).toContain('maison');
    }
  });

  it('met les trois maisons à la même distance, leur richesse à un dixième près, et leur bourg à deux jours au plus', () => {
    for (const graine of GRAINES) {
      const w = soiree.buildWorld(graine);
      const etat = createGame(partie(graine), w);
      const partout = new Uint8Array(w.cols * w.rows).fill(2);
      const cout = Object.fromEntries(
        Object.values(etat.heroes).map((h) => {
          const c = champDeMarche(w, etat, { ...h, skills: [] }, partout);
          return [etat.players[h.owner]!.name, (at: { col: number; row: number }): number => c[at.row * w.cols + at.col]!];
        }),
      );
      const de = (a: string, b: 'arconsat' | 'viscomtat' | 'cervieres'): number => cout[a]!(soiree.START_POSITIONS[b].at);
      const ecarts = [de('arconsat', 'viscomtat'), de('viscomtat', 'cervieres'), de('cervieres', 'arconsat')];
      expect(Math.max(...ecarts) / Math.min(...ecarts), `graine ${graine}`).toBeLessThan(1.15);
      const bourgs = w.objects.filter((o) => o.kind === 'village');
      for (const k of soiree.START_KEYS) expect(Math.min(...bourgs.map((o) => cout[k]!(o.entrance))), k).toBeLessThan(2 * 1560);
      const v = Object.values(soiree.startEconomy(graine));
      expect((Math.max(...v) - Math.min(...v)) / Math.max(...v), `graine ${graine}`).toBeLessThan(0.1);
    }
  });

  it('ne reçoit que deux ou trois maisons, et chaque capitale sert autant que les autres', () => {
    const sets = combinaisonsDeDeparts(soiree.MAP_VERSION);
    expect([sets[2].length, sets[3].length, sets[4].length, sets[5].length]).toEqual([3, 1, 0, 0]);
    expect(departsDe(soiree.MAP_VERSION)).toEqual([...soiree.START_KEYS]);
    expect(departsDe('5.0.0-forez')).toHaveLength(5);
    for (const n of [2, 3] as const) expect(new Set(Array.from({ length: 6 }, (_, de) => placer(sets[n], de)[0])).size).toBe(3);
  });
});
