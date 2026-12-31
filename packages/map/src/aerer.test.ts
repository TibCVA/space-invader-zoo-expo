/** Les lieux respirent : c'est ce qui rend la carte lisible, et rien ne doit se perdre en route. */
import { describe, expect, it, vi } from 'vitest';
import { CELL_BRIDGE, CELL_PASSABLE, CELL_ROAD, TERRAINS, type MapCoord, type MapObject, type WorldMap } from '@auvergne/engine';
import { ecartVu, empriseDeCite, jeterLesPonts, respire, type Terre } from './aerer.js';
import * as grande from './dessous/aeree.js';
import * as sept from './dessous/index.js';
import { DESCENTES } from './dessous/contrees.js';
import { DESSOUS } from './dessous/index.js';
import * as neuf from './soiree/aeree.js';
import * as six from './soiree/index.js';

const nom = (o: MapObject): string => `${o.kind} ${String(o.data['name'] ?? '')} en ${o.at.col},${o.at.row}`;
const HUIT = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;

/** Les couples qui se touchent ou presque : ce qu'on ne sait plus lire à l'écran. */
function serres(w: WorldMap): string[] {
  const l = w.objects.filter((o) => !w.dessous || o.at.row < w.dessous);
  const out: string[] = [];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (Math.abs(l[i]!.at.row - l[j]!.at.row) < 6 && ecartVu(l[i]!, l[j]!) <= 2) out.push(`${nom(l[i]!)} ~ ${nom(l[j]!)}`);
  return out;
}

/** FNV-1a sur 32 bits, comme pour les autres cartes. */
function empreinte(w: WorldMap): string {
  let h = 0x811c9dc5;
  for (const c of [w.cols, w.rows, JSON.stringify(w.objects), w.terrain, w.region, w.elevation, w.slope, w.flags].join(';')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/* Verrou : une partie ne garde que sa graine. Si ceci rougit alors que des parties s'y jouent, une nouvelle carte est née :
   on monte le majeur, et on garde celle-ci dans `versions.ts`. */
it('les cartes 7, 8 et 9 gardent la même empreinte tant que leur version ne change pas', () => {
  expect([sept.MAP_VERSION, grande.MAP_VERSION, neuf.MAP_VERSION]).toEqual(['7.0.0-dessous', '8.0.0-dessous', '9.0.0-soiree']);
  const de = (c: typeof sept | typeof grande | typeof neuf): string[] => [20250816, 7, 42].map((g) => empreinte(c.buildWorld(g)));
  expect(de(sept)).toEqual(['e44bd38a', '65d787e0', '52d3a47a']);
  expect(de(grande)).toEqual(['d3d81bb6', '3518ac34', 'a8c427c6']);
  expect(de(neuf)).toEqual(['d84065fe', '35b4af4b', '968541a2']);
}, 60_000);

describe.each([['la grande carte', grande, sept, 16, [20250816, 7, 31337]], ['la carte d’une soirée', neuf, six, 16, [20250816, 7, 42, 1234, 31337]]] as const)('%s, aérée', (_, carte, avant, plafond, graines) => {
  const mondes = graines.map((g) => [g, carte.buildWorld(g)] as const);

  it('ne laisse presque plus rien de collé, là où l’ancienne en serrait des dizaines', () => {
    for (const [g, w] of mondes) expect(serres(w).length, `graine ${g} : ${serres(w).join(' ; ')}`).toBeLessThanOrEqual(plafond);
    expect(serres(avant.buildWorld(graines[0])).length).toBeGreaterThan(2 * plafond);
  });

  it('dégage les châteaux : rien contre les murs, et le seuil toujours libre', () => {
    for (const [g, w] of mondes) for (const v of w.objects.filter((o) => o.kind === 'ville')) {
      expect(v.footprint.length, nom(v)).toBeGreaterThanOrEqual(6);
      expect(v.footprint).toContainEqual(v.entrance);
      for (const o of w.objects) if (o !== v) expect(ecartVu(v, o), `${nom(v)} et ${nom(o)}, graine ${g}`).toBeGreaterThan(1);
      const seuil = (v.entrance.row + 1) * w.cols + v.entrance.col;
      expect(HUIT.filter(([c, r]) => {
        const i = (v.entrance.row + r) * w.cols + v.entrance.col + c;
        return r >= 0 && w.objectAt[i] === 0 && (w.flags[i]! & CELL_PASSABLE) !== 0;
      }).length, `${nom(v)}, graine ${g}`).toBeGreaterThanOrEqual(2);
      expect(w.objectAt[seuil], nom(v)).toBe(0);
    }
  });

  it('ne pose rien l’un sur l’autre, et mène à chaque porte', () => {
    for (const [g, w] of mondes) {
      const pris = new Map<number, MapObject>();
      for (const o of w.objects) for (const f of o.footprint) {
        const i = f.row * w.cols + f.col;
        expect(pris.has(i), `${nom(o)} sur ${pris.has(i) ? nom(pris.get(i)!) : ''}, graine ${g}`).toBe(false);
        pris.set(i, o);
      }
      const mur = (i: number): boolean => {
        const o = pris.get(i);
        return o !== undefined && (o.kind === 'ville' || o.kind === 'village') && (o.entrance.row * w.cols + o.entrance.col) !== i;
      };
      const depart = w.objects.find((o) => o.kind === 'ville')!.entrance;
      const vu = new Set([depart.row * w.cols + depart.col]);
      for (const i of vu) for (const [c, r] of HUIT) {
        const j = i + r * w.cols + c;
        if ((w.flags[j]! & CELL_PASSABLE) !== 0 && !mur(j)) vu.add(j);
      }
      for (const o of w.objects) if (!w.dessous || o.at.row < w.dessous) expect(vu.has(o.entrance.row * w.cols + o.entrance.col), `${nom(o)}, graine ${g}`).toBe(true);
    }
  });

  it('donne la même valeur aux départs, qu’on ait bâti le monde avant ou non', () => {
    const valeurs = carte.startEconomy(424242);
    carte.buildWorld(424242);
    expect(carte.startEconomy(424242)).toEqual(valeurs);
    const v = Object.values(valeurs);
    expect((Math.max(...v) - Math.min(...v)) / Math.max(...v)).toBeLessThan(0.1);
  });
});

it('le même monde, quel que soit l’ordre où un appareil bâtit ses cartes', async () => {
  const seuls: string[] = [];
  for (const nom of ['./dessous/index.js', './dessous/aeree.js']) {
    vi.resetModules();
    const { buildWorld } = (await import(nom)) as typeof sept;
    seuls.push(JSON.stringify(buildWorld(987654).objects));
  }
  /* le dernier module chargé a déjà bâti l'aérée : l'ancienne passe après, et l'inverse dans un module neuf */
  const apres = (await import('./dessous/index.js')).buildWorld(987654);
  expect(JSON.stringify(apres.objects)).toBe(seuls[0]);
  vi.resetModules();
  (await import('./dessous/index.js')).buildWorld(987654);
  expect(JSON.stringify((await import('./dessous/aeree.js')).buildWorld(987654).objects)).toBe(seuls[1]);
}, 60_000);

it('les lieux écrits de la grande carte ne bougent pas d’une partie à l’autre, et les descentes sont où le récit les met', () => {
  const fixes = (g: number): string[] => grande.buildWorld(g).objects.filter((o) => o.at.row < DESSOUS && (o.data['fixe'] === true || o.kind === 'ville' || o.kind === 'village') && o.kind !== 'monolithe').map(nom).sort();
  expect(fixes(7)).toEqual(fixes(20250816));
  for (const g of [7, 20250816]) {
    const portes = grande.buildWorld(g).objects.filter((o) => o.data['portail'] && o.at.row < DESSOUS);
    expect(portes).toHaveLength(DESCENTES.length);
    portes.forEach((o, k) => expect(Math.max(Math.abs(o.at.col - DESCENTES[k]!.la[0]), Math.abs(o.at.row - DESCENTES[k]!.la[1])), nom(o)).toBeLessThanOrEqual(3));
  }
});

/** Un petit pays dessiné : `.` se marche, `#` non, `~` est de l'eau, `=` une route. */
function pays(lignes: readonly string[]): Terre {
  const s = lignes.join('');
  const de = (f: (c: string) => number): number[] => [...s].map(f);
  return {
    cols: lignes[0]!.length,
    rows: lignes.length,
    terrain: Uint8Array.from(de((c) => TERRAINS.indexOf(c === '~' ? 'eau' : c === '#' ? 'falaise' : c === '=' ? 'route' : 'prairie'))),
    flags: Uint16Array.from(de((c) => (c === '~' || c === '#' ? 0 : c === '=' ? CELL_PASSABLE | CELL_ROAD : CELL_PASSABLE))),
    region: new Uint8Array(s.length),
  } as Terre;
}

describe('les règles de placement', () => {
  const plat = Array.from({ length: 17 }, () => '.'.repeat(17));
  const porte: MapCoord = { col: 8, row: 8 };

  it('un château tient trois cases sur trois, un bourg trois sur deux', () => {
    expect(empriseDeCite('ville', porte, pays(plat))).toHaveLength(9);
    expect(empriseDeCite('village', porte, pays(plat))).toHaveLength(6);
  });

  it('au fond d’un défilé, la cité se serre pour qu’on passe à côté', () => {
    const defile = pays(plat.map(() => '#######...#######'));
    const murs = empriseDeCite('village', porte, defile);
    expect(murs).toContainEqual(porte);
    expect(new Set(murs.map((m) => m.col)).size).toBeLessThan(3);
  });

  it('une route qui passe l’eau de biais reçoit son pont', () => {
    const t = pays(['.........', '..=......', '..=~.....', '~~=~~....', '..~=~~~~~', '...=.....', '...=.....', '.........', '.........']);
    jeterLesPonts(t);
    expect([...t.flags].filter((f) => (f & CELL_BRIDGE) !== 0)).toHaveLength(1);
  });

  it('rien ne se pose plus au pied d’une cité', () => {
    const ville = { kind: 'ville', at: porte, entrance: porte, footprint: empriseDeCite('ville', porte, pays(plat)), data: {} } as unknown as MapObject;
    expect(respire([ville], 'ressource', { col: 8, row: 10 })).toBe(false);
    expect(respire([ville], 'ressource', { col: 8, row: 14 })).toBe(true);
  });
});
