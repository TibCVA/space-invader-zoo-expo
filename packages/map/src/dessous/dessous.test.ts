/** Le monde d'En-Bas : on y descend, on s'y promène partout, on en remonte ; et rien n'y manque. */
import { CELL_PASSABLE, REGIONS, type MapObject, type WorldMap } from '@auvergne/engine';
import { beforeAll, describe, expect, it } from 'vitest';
import { FORCE_DES_BETES } from './betes.js';
import { CONTREES, DESCENTES } from './contrees.js';
import { COLS, DESSOUS, ROWS, SURFACE } from './grille.js';
import { buildWorld } from './aeree.js';
import { buildWorld as carteSept, laFosse } from './index.js';
import { peupler } from './lieux.js';
import { buildWorld as grandeCarte } from '../grande/index.js';

const BAREME = [0, 40, 135, 283, 552, 1113, 2362, 6641];
const force = (o: MapObject): number => (o.guard ?? []).reduce((s, x) => s + (FORCE_DES_BETES[x.creature] ?? BAREME[Number(x.creature.slice(-1))]!) * x.count, 0);
const HUIT = [1, -1, COLS, -COLS, COLS + 1, COLS - 1, -COLS + 1, -COLS - 1];

describe('la carte à deux étages', () => {
  let m: WorldMap;
  let bas: MapObject[];
  beforeAll(() => {
    m = buildWorld(77);
    bas = m.objects.filter((o) => o.at.row >= DESSOUS);
  });
  const i = (o: MapObject): number => o.entrance.row * COLS + o.entrance.col;

  /** Les cases qu'on atteint depuis une case sans passer sur un poste ; tous les postes s'ouvrent si `ouverts`. */
  const depuis = (d: number, ouverts: boolean): Uint8Array => {
    const mur = new Uint8Array(COLS * ROWS);
    for (const o of m.objects) for (const c of o.footprint) if ((o.data['poste'] && !ouverts) || (!o.data['poste'] && (c.col !== o.entrance.col || c.row !== o.entrance.row))) mur[c.row * COLS + c.col] = 1;
    const vu = new Uint8Array(COLS * ROWS);
    const file = [d];
    vu[d] = 1;
    for (const c of file) for (const h of HUIT) {
      const j = c + h;
      if (vu[j] || mur[j] || !(m.flags[j]! & CELL_PASSABLE)) continue;
      vu[j] = 1;
      file.push(j);
    }
    return vu;
  };

  it('garde le pays du dessus tel quel, et laisse du vide entre les deux', () => {
    expect([m.cols, m.rows, m.dessous]).toEqual([COLS, ROWS, DESSOUS]);
    const [haut, origine] = [grandeCarte(77), carteSept(77)];
    expect(m.elevation.subarray(0, SURFACE * COLS)).toEqual(haut.elevation);
    expect(origine.objects.slice(0, haut.objects.length)).toEqual(haut.objects);
    for (let k = SURFACE * COLS; k < DESSOUS * COLS; k++) if (m.flags[k]! & CELL_PASSABLE) throw new Error(`on marche dans le vide en ${k}`);
  });

  it('six descentes, chacune avec sa remontée, et une garde qui se mérite', () => {
    const portes = m.objects.filter((o) => o.data['portail'] && o.at.row < SURFACE);
    expect(portes.map((o) => o.data['descente'])).toEqual(DESCENTES.map((d) => d.de));
    for (const p of portes) {
      const jumeau = bas.find((o) => o.uid === p.data['jumeau'])!;
      expect(jumeau.data['jumeau']).toBe(p.uid);
      expect(force(p)).toBeGreaterThan(13500);
      expect(force(p)).toBeLessThan(20500);
    }
  });

  it('on va partout depuis la première descente, une fois les postes ouverts', () => {
    const vu = depuis(i(bas.find((o) => o.data['portail'])!), true);
    expect(bas.filter((o) => !vu[i(o)]).map((o) => o.data['name'] ?? o.uid)).toEqual([]);
  });

  it('postes fermés, chaque contrée reste chez elle', () => {
    for (const d of bas.filter((o) => o.data['portail'])) {
      const vu = depuis(i(d), false);
      const chez = new Set<string>();
      for (let k = DESSOUS * COLS; k < vu.length; k++) if (vu[k]) chez.add(REGIONS[m.region[k]!]!);
      /* on déborde d'une ou deux cases dans le boyau, jamais jusqu'au trésor des voisins */
      const tresors = bas.filter((o) => o.data['grand'] && vu[i(o)]).map((o) => REGIONS[m.region[i(o)]!]);
      expect(tresors.length, `${String(d.data['name'])} : ${[...chez].join(', ')}`).toBeLessThanOrEqual(1);
    }
  });

  it('au fond de chaque contrée, un monstre qu’on ne voit nulle part ailleurs', () => {
    const grands = bas.filter((o) => o.data['grand']);
    expect(grands.map((o) => REGIONS[m.region[i(o)]!])).toEqual(CONTREES.map((c) => c.id));
    expect(new Set(grands.map((o) => o.guard![0]!.creature)).size).toBe(5);
    for (const o of grands) {
      expect(o.guard![0]!.count).toBe(1);
      expect(force(o)).toBeGreaterThan(55000);
      expect(force(o)).toBeLessThan(112000);
    }
  });

  it('ne laisse aucun lieu sans place, quelle que soit la graine', () => {
    const f = laFosse();
    for (let g = 1; g <= 4; g++) expect(peupler({ ...f, ctx: { ...f.ctx } }, g * 1009).manques).toEqual([]);
  });

  it('deux fois la même graine, deux fois le même monde', () => {
    expect(buildWorld(77)).toEqual(m);
  });
});
