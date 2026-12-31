/** Ce que la graine sème sur la grande carte : assez de lieux, bien espacés, bien gardés, et rejouables. */
import { describe, expect, it } from 'vitest';
import { CELL_PASSABLE, CELL_ROAD, RESOURCE_KEYS, TERRAINS, type MapObject } from '@auvergne/engine';
import { anchorCell } from './anchors.js';
import { buildTerrain, buildWorld, buildWorldAere } from './build.js';
import { CELLS, COLS, ROWS, idx } from './grid.js';
import { GRANDS_REPAIRES } from './grands-lieux.js';
import { ARTIFACT_POOL, ECART_MINIMAL, TIER_POWER, buildObjects, cleEspacement, costFieldFrom } from './objects.js';
import { METRES_PAR_CASE } from './projection.js';
import { NEUTRAL_CENTERS, START_KEYS, START_POSITIONS } from './starts.js';
import { distanceToWater } from './terrain.js';

const GRAINES = [20250816, 7, 1234, 987654];
const ecart = (a: MapObject, z: MapObject): number => Math.max(Math.abs(a.at.col - z.at.col), Math.abs(a.at.row - z.at.row));
const ecrit = (o: MapObject): boolean => o.data['fixe'] === true || o.kind === 'ville' || o.kind === 'village';
const nom = (o: MapObject): string => `${o.kind} ${String(o.data['name'] ?? '')} en ${o.at.col},${o.at.row}`;
const force = (o: MapObject): number => (o.guard ?? []).reduce((s, p) => s + p.count * TIER_POWER[Number(p.creature.slice(-1))], 0);

/** Coût de marche depuis chaque capitale, sur le terrain fixe. */
const champs = START_KEYS.map((k) => costFieldFrom(buildTerrain(), START_POSITIONS[k].at, 0x3fffffff));

describe.each(GRAINES.flatMap((g) => [[g, 'd’origine', false], [g, 'aérée', true]] as const))('grande carte : les lieux, graine %d, %s', (graine, _, aere) => {
  const w = (aere ? buildWorldAere : buildWorld)(graine);
  const lieux = w.objects;
  const de = (kind: string): MapObject[] => lieux.filter((o) => o.kind === kind);

  it('remplit le contrat du monde', () => {
    expect([w.cols, w.rows, w.metresParCase]).toEqual([COLS, ROWS, METRES_PAR_CASE]);
    for (const champ of [w.terrain, w.region, w.elevation, w.slope, w.flags, w.objectAt]) expect(champ).toHaveLength(CELLS);
    expect(new Set(lieux.map((o) => o.uid)).size).toBe(lieux.length);
    expect(JSON.parse(JSON.stringify(lieux))).toEqual(lieux);
  });

  it('sème un lieu pour 34 à 44 cases praticables, sans laisser de désert', () => {
    const ouvertes = w.flags.reduce((n, f) => n + (f & CELL_PASSABLE), 0);
    expect(ouvertes / lieux.length).toBeGreaterThan(34);
    expect(ouvertes / lieux.length).toBeLessThan(44);
    for (let r = 0; r + 22 <= ROWS; r++) {
      for (let c = 0; c + 22 <= COLS; c++) {
        const dedans = lieux.some((o) => o.at.col >= c && o.at.col < c + 22 && o.at.row >= r && o.at.row < r + 22);
        if (!dedans) expect.fail(`rien entre ${c},${r} et ${c + 21},${r + 21}`);
      }
    }
  });

  it('trouve une place à tout ce qui était prévu', () => {
    const t = buildTerrain();
    const ctx = { ...t, terrain: Uint8Array.from(t.terrain), flags: Uint16Array.from(t.flags) };
    expect(buildObjects(ctx, graine, aere).manques).toEqual({});
  });

  it('pose chaque empreinte au sec, loin du bord de la carte, sans chevauchement, l’entrée praticable', () => {
    const pris = new Uint8Array(CELLS);
    lieux.forEach((o, k) => {
      expect(o.footprint, nom(o)).toContainEqual(o.entrance);
      expect(Math.min(o.at.col, o.at.row, COLS - 1 - o.at.col, ROWS - 1 - o.at.row), nom(o)).toBeGreaterThanOrEqual(2);
      expect(w.flags[idx(o.entrance.col, o.entrance.row)] & CELL_PASSABLE, nom(o)).not.toBe(0);
      for (const f of o.footprint) {
        const i = idx(f.col, f.row);
        expect(pris[i], nom(o)).toBe(0);
        expect(TERRAINS[w.terrain[i]], nom(o)).not.toBe('eau');
        expect(w.objectAt[i]).toBe(k + 1);
        pris[i] = 1;
      }
    });
  });

  it('garde les distances entre deux lieux de même nature, et deux cases entre tous', () => {
    const fautes: string[] = [];
    for (let i = 0; i < lieux.length; i++) {
      for (let j = i + 1; j < lieux.length; j++) {
        const [a, z] = [lieux[i], lieux[j]];
        const d = ecart(a, z);
        if (d >= 16 || (ecrit(a) && ecrit(z))) continue;
        const cle = cleEspacement(a.kind, a.data);
        const voulu = cle === cleEspacement(z.kind, z.data) ? ECART_MINIMAL[cle] : a.kind === 'mine' && z.kind === 'mine' ? 3 : 2;
        if (d < voulu) fautes.push(`${nom(a)} et ${nom(z)} : ${d} pour ${voulu}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it('nomme toutes les mines d’un nom à elles', () => {
    const noms = de('mine').map((o) => String(o.data['name']));
    expect(noms.filter((n, i) => noms.indexOf(n) !== i)).toEqual([]);
    for (const r of RESOURCE_KEYS) expect(de('mine').some((o) => o.data['resource'] === r), r).toBe(true);
  });

  it('dose les gardes : personne aux portes, plus fort au loin, le Trésor par-dessus tout, sauf les grands repaires', () => {
    const [maison] = de('maison_tresor');
    const grands = GRANDS_REPAIRES.map((g) => g.name);
    for (const o of lieux) {
      if (!o.guard?.length) continue;
      if (o !== maison && !grands.includes(String(o.data['name']))) expect(force(o), nom(o)).toBeLessThan(force(maison));
      for (const k of START_KEYS) {
        const { col, row } = START_POSITIONS[k].at;
        expect(Math.max(Math.abs(o.at.col - col), Math.abs(o.at.row - row)), nom(o)).toBeGreaterThan(5);
      }
    }
    const moyenne = (ring: number): number => {
      const l = de('garde').filter((o) => o.data['ring'] === ring);
      return l.reduce((s, o) => s + force(o), 0) / l.length;
    };
    expect(moyenne(1)).toBeLessThan(moyenne(2));
    expect(moyenne(2)).toBeLessThan(moyenne(3));
  });

  it('met chaque lieu où il a du sens : l’eau aux moulins, la vue aux montjoies, la voie aux péages', () => {
    const eau = distanceToWater();
    const i = (o: MapObject): number => idx(o.at.col, o.at.row);
    const moulins = de('moulin');
    expect(moulins.filter((o) => eau[i(o)] <= 3).length).toBeGreaterThanOrEqual(moulins.length * 0.8);
    const voie = (o: MapObject): boolean => {
      for (let r = -2; r <= 2; r++) for (let k = -2; k <= 2; k++) if ((buildTerrain().flags[idx(o.at.col + k, o.at.row + r)] ?? 0) & CELL_ROAD) return true;
      return false;
    };
    for (const p of ['de la Noviche', 'de Pys', 'des Mazioux']) {
      const peage = de('mine').find((o) => o.data['name'] === `Péage ${p}`);
      expect(peage && voie(peage), p).toBe(true);
    }
    /* Le point haut à six cases du lieu-dit, et non plus le lieu-dit au creux de sa vallée. */
    for (const [nom, col, row] of [['Belvédère de Cervières', 135, 73], ['Belvédère du Grun du Mouton', 25, 240]] as const) {
      const [o] = de('belvedere').filter((x) => x.data['name'] === nom);
      expect(Math.max(Math.abs(o.at.col - col), Math.abs(o.at.row - row)), nom).toBeLessThanOrEqual(6);
      expect(w.elevation[i(o)], nom).toBeGreaterThan(w.elevation[idx(col, row)] + 40);
    }
  });

  it('ne donne jamais deux fois le même nom à une compagnie, ni un nom de pays hors de son pays', () => {
    const noms = de('garde').map((o) => String(o.data['name']));
    expect(noms.filter((n, i) => noms.indexOf(n) !== i)).toEqual([]);
    for (const [nom, ancre] of [['Arbalétriers des Farges', 'porte_farges'], ['Meute des Bois Noirs', 'bois_noirs'], ['Vouivre de la Durolle', 'chabreloche']] as const) {
      const o = de('garde').find((x) => x.data['name'] === nom);
      const a = anchorCell(ancre);
      if (o) expect(Math.max(Math.abs(o.at.col - a.col), Math.abs(o.at.row - a.row)), nom).toBeLessThanOrEqual(25);
    }
  });

  it('ouvre huit grands lieux à quatre jours des capitales : quatre reliques et quatre demeures des hauts rangs', () => {
    const repaires = de('banque').filter((o) => o.data['fixe'] === true);
    const demeures = de('demeure').filter((o) => o.data['fixe'] === true);
    expect(repaires).toHaveLength(4);
    expect(demeures.map((o) => String(o.data['creature']).slice(-1)).sort()).toEqual(['6', '6', '7', '7']);
    for (const o of [...repaires, ...demeures]) {
      for (const f of champs) expect(f[idx(o.at.col, o.at.row)], nom(o)).toBeGreaterThanOrEqual(4 * 1800);
    }
    for (const o of repaires) {
      expect(force(o), nom(o)).toBeGreaterThan(40000);
      expect(ARTIFACT_POOL.relique, nom(o)).toContain(o.data['artifact']);
      expect(Number(o.data['ecus'])).toBeGreaterThanOrEqual(12000);
    }
    for (const o of demeures) {
      expect(force(o), nom(o)).toBeGreaterThanOrEqual(18000);
      expect(force(o), nom(o)).toBeLessThanOrEqual(28000);
    }
    expect(new Set(repaires.map((o) => o.data['artifact'])).size).toBe(4);
    expect(de('banque').filter((o) => o.data['fixe'] !== true && o.data['artifact'])).toHaveLength(6);
  });

  it('ne pose jamais un artefact réservé aux aventures', () => {
    const poses = lieux.map((o) => o.data['artifact']);
    for (const a of ['veste_de_mimi', 'sabots_de_montperoux', 'carnet_du_voyageur', 'gaston', 'caillou_de_la_chomette', 'collier_des_serments']) {
      expect(poses).not.toContain(a);
    }
  });

  it('garde les capitales, les bourgs, les Sceaux et le Trésor', () => {
    expect(de('ville').map((o) => o.data['townUid']).sort()).toEqual(START_KEYS.map((k) => START_POSITIONS[k].townUid).sort());
    expect(de('village').map((o) => o.data['townUid']).sort()).toEqual(NEUTRAL_CENTERS.map((n) => n.townUid).sort());
    for (const o of [...de('village'), ...de('sceau')]) expect(o.guard?.length, nom(o)).toBeGreaterThan(0);
    expect(new Set(de('sceau').map((o) => o.data['seal'])).size).toBe(5);
    expect(de('maison_tresor')).toHaveLength(1);
    expect(lieux.filter((o) => o.data['fixe'] === true).length).toBeLessThan(lieux.length / 3);
  });
});

describe('grande carte : d’une partie à l’autre', () => {
  const fixes = (graine: number): string[] =>
    buildWorld(graine).objects.filter(ecrit).map(nom).sort();

  it('le pays et ses lieux nommés ne bougent pas, le reste se tire au sort', () => {
    expect(fixes(101)).toEqual(fixes(202));
    expect(JSON.stringify(buildWorld(101).objects)).not.toBe(JSON.stringify(buildWorld(202).objects));
  });
});
