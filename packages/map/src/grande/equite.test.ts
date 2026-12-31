/**
 * Quel que soit le village de départ : mêmes dotations aux portes, chaque ressource rare à moins de trois jours, et
 * de quoi faire dans les mêmes ordres de grandeur à deux jours et demi, quatre et sept jours de marche.
 */
import { describe, expect, it } from 'vitest';
import { RESOURCE_KEYS, type MapObject } from '@auvergne/engine';
import { buildTerrain, buildWorldAere as buildWorld, startEconomy } from './build.js';
import { idx } from './grid.js';
import { TIER_POWER, accessibleValue, costFieldFrom } from './objects.js';
import { START_KEYS, START_POSITIONS } from './starts.js';

const JOUR = 1800;
/* 1885122 et 2256915 donnaient à La Renaudie et à Noirétable un second filon rare aux portes. */
const GRAINES = [1, 7, 55, 31337, 20250816, 1885122, 2256915];
const mondes = GRAINES.map((g) => buildWorld(g));
/** Coût de marche depuis chaque capitale, sur le terrain fixe : les chemins de la graine ne font que l'alléger. */
const champs = START_KEYS.map((k) => costFieldFrom(buildTerrain(), START_POSITIONS[k].at, 7 * JOUR));
/** Le même, portes gardées closes : ce qu'on peut vraiment atteindre les premiers jours, sans forcer un poste. */
const closes = START_KEYS.map((k) => {
  /* Une copie : le terrain est gardé en mémoire et sert à tous. */
  const pays = { ...buildTerrain(), flags: buildTerrain().flags.slice() };
  for (const o of mondes[0].objects) {
    if (o.data['poste'] !== true) continue;
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) pays.flags[idx(o.at.col + c, o.at.row + r)] &= ~1;
  }
  return costFieldFrom(pays, START_POSITIONS[k].at, 7 * JOUR);
});
const cout = (o: MapObject, s: number): number => champs[s][idx(o.entrance.col, o.entrance.row)];
const gisement = (r?: string) => (o: MapObject): boolean => o.kind === 'mine' && (r === undefined || o.data['resource'] === r);
/** Le moins bien loti sur le mieux loti, en moyenne sur les graines. */
const rapport = (mesure: (objets: readonly MapObject[], s: number) => number): number => {
  const v = START_KEYS.map((_, s) => mondes.reduce((t, w) => t + mesure(w.objects, s), 0));
  return Math.min(...v) / Math.max(...v);
};
const compte = (jours: number, garde: (o: MapObject) => boolean, sur = champs): number =>
  rapport((objets, s) => objets.filter((o) => garde(o) && sur[s][idx(o.entrance.col, o.entrance.row)] <= jours * JOUR).length);

describe('grande carte : équité des départs', () => {
  it('donne à chaque capitale, à sept cases au plus, bois, granit, péage, une ressource rare, une auberge et une doléance', () => {
    for (const w of mondes) {
      for (const k of START_KEYS) {
        const { col, row } = START_POSITIONS[k].at;
        const pres = w.objects.filter((o) => Math.max(Math.abs(o.entrance.col - col), Math.abs(o.entrance.row - row)) <= 7);
        for (const r of ['bois', 'granit', 'ecus']) expect(pres.some(gisement(r)), `${k} : ${r}`).toBe(true);
        expect(['fer', 'essence', 'sel', 'filDor'].filter((r) => pres.some(gisement(r))), k).toHaveLength(1);
        for (const n of ['auberge', 'quete']) expect(pres.some((o) => o.kind === n), `${k} : ${n}`).toBe(true);
      }
    }
  });

  it('dose la garde au gain : la mine rare de la capitale à portée, jamais un rang modeste sous grosse garde', () => {
    const force = (o: MapObject): number => (o.guard ?? []).reduce((t, p) => t + p.count * TIER_POWER[Number(p.creature.slice(-1))], 0);
    mondes.forEach((w, g) => {
      for (const k of START_KEYS) {
        const { col, row } = START_POSITIONS[k].at;
        for (const o of w.objects) {
          if (o.kind !== 'mine' || !['fer', 'essence', 'sel', 'filDor'].includes(String(o.data['resource']))) continue;
          if (Math.max(Math.abs(o.entrance.col - col), Math.abs(o.entrance.row - row)) > 7) continue;
          expect(force(o), `${String(o.data['name'])}, graine ${GRAINES[g]}`).toBeLessThanOrEqual(2000);
        }
      }
      for (const o of w.objects) {
        if (o.kind !== 'demeure' || Number(String(o.data['creature']).slice(-1)) > 2) continue;
        expect(force(o), `${String(o.data['name'])}, graine ${GRAINES[g]}`).toBeLessThanOrEqual(6000);
      }
    });
  });

  it('met chaque ressource à trois jours de marche au plus de chaque capitale', () => {
    mondes.forEach((w, g) => {
      for (const r of RESOURCE_KEYS) {
        START_KEYS.forEach((k, s) => {
          const jours = Math.min(...w.objects.filter(gisement(r)).map((o) => cout(o, s))) / JOUR;
          expect(jours, `${k}, ${r}, graine ${GRAINES[g]}`).toBeLessThanOrEqual(3);
        });
      }
    });
  });

  it('tient l’écart économique à 3 % sur chaque graine, même quand l’arrière-pays d’Arconsat est plein', () => {
    for (const g of [...GRAINES, 3143843, 4783076, 4347531]) {
      const v = Object.values(startEconomy(g, true));
      expect(v).toHaveLength(5);
      expect(1 - Math.min(...v) / Math.max(...v), `graine ${g}`).toBeLessThanOrEqual(0.031);
    }
  }, 120_000);

  it('garde les mêmes ordres de grandeur à chaque distance', () => {
    const battable = (o: MapObject): boolean => {
      const f = (o.guard ?? []).reduce((s, p) => s + p.count * TIER_POWER[Number(p.creature.slice(-1))], 0);
      return f > 0 && f <= 2400;
    };
    const valeur = (jours: number, sur = champs): number => rapport((objets, s) => accessibleValue(objets, sur[s], jours * JOUR));
    const tout = (): boolean => true;
    const de = (kind: string) => (o: MapObject): boolean => o.kind === kind;
    /* À quatre jours, on compte portes closes : personne ne force un poste la première semaine. Portes ouvertes, Arconsat
       et La Renaudie, dans un coin du pays, voient bien moins de lieux, mais les partagent avec moins de voisins.
       Ces planchers empêchent une régression ; l'équité, elle, se mesure en parties entières (docs/22). La Renaudie a
       nettement moins de coffres que Noirétable (13 contre 22) : c'est le plus gros écart qui reste, et il tourne autour
       de 0,55 d'une série de graines à l'autre, carte aérée ou non. */
    const plancher: Record<string, [number, number]> = {
      'valeur, 1 jour': [valeur(1), 0.7],
      'valeur, 2,5 jours': [valeur(2.5), 0.9],
      'valeur, 4 jours, portes closes': [valeur(4, closes), 0.75],
      'valeur, 7 jours': [valeur(7), 0.5],
      'lieux, 2,5 jours': [compte(2.5, tout), 0.7],
      'lieux, 4 jours, portes closes': [compte(4, tout, closes), 0.75],
      'lieux, 7 jours': [compte(7, tout), 0.5],
      /* Aérée, la carte rapproche d'une demi-heure deux ou trois mines de Noirétable ; La Renaudie garde les siennes, et
         l'écart de valeur reste sous 3 %. */
      'mines, 2,5 jours': [compte(2.5, gisement()), 0.65],
      'mines, 4 jours, portes closes': [compte(4, gisement(), closes), 0.7],
      'coffres, 4 jours, portes closes': [compte(4, de('coffre'), closes), 0.5],
      'demeures, 4 jours, portes closes': [compte(4, de('demeure'), closes), 0.7],
      'gardes battables, 4 jours, portes closes': [compte(4, battable, closes), 0.6],
    };
    for (const [quoi, [mesure, seuil]] of Object.entries(plancher)) expect(mesure, quoi).toBeGreaterThanOrEqual(seuil);
  });

  it('laisse un bourg neutre à deux jours et demi de chaque capitale, deux à quatre jours', () => {
    const bourgs = mondes[0].objects.filter((o) => o.kind === 'village');
    START_KEYS.forEach((k, s) => {
      expect(bourgs.filter((o) => cout(o, s) <= 2.5 * JOUR).length, k).toBeGreaterThanOrEqual(1);
      expect(bourgs.filter((o) => cout(o, s) <= 4 * JOUR).length, k).toBeGreaterThanOrEqual(2);
    });
  });
});
