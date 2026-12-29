import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '@auvergne/content';
import type { FactionId } from '@auvergne/engine';
import emprises from './emprises.json';
import { carrure, DEFENSES, devantLeMur, modeleDe, panDe, placeDe, planDe, type Place } from './plan.js';

const EMPRISES = emprises as unknown as Record<string, [number, number][]>;

/** Bord avant d'un terrain à l'abscisse `x`, à cinq pixels près sur les côtés ; -Infinity au-delà. */
function bord(sol: [number, number][], voulu: number): number {
  const xs = sol.map((p) => p[0]);
  const x = Math.min(Math.max(...xs), Math.max(Math.min(...xs), voulu));
  if (Math.abs(x - voulu) > 5) return -Infinity;
  let b = -Infinity;
  sol.forEach(([x1, y1], i) => {
    const [x2, y2] = sol[(i + 1) % sol.length]!;
    if (x1 !== x2 && (x - x1) * (x - x2) <= 0) b = Math.max(b, y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
  });
  return b;
}
const debord = (sol: [number, number][], p: Place, w: number, dessin: string): number => Math.max(...EMPRISES[dessin]!.map(([dx, dy]) => Math.min(60, p.y + dy * w - bord(sol, p.x + dx * w))));

const ouvrages = (f: FactionId) => Object.values(BUILDINGS).filter((b) => b.faction === 'commun' || b.faction === f);

it('donne à chaque ouvrage son propre dessin : une amélioration se voit', () => {
  const vus = new Map<string, string>();
  for (const b of Object.values(BUILDINGS)) {
    const m = modeleDe(b.id);
    expect(emprises, `${b.id} n'a pas de dessin`).toHaveProperty(m);
    expect(vus.get(m), `${b.id} a le dessin d'un autre`).toBeUndefined();
    vus.set(m, b.id);
  }
});

it('garde le mur du fond derrière la guilde, et rien devant le mur de devant', () => {
  const plan = planDe('ermitage', true);
  expect(devantLeMur(plan, 710, 222, 400)).toContain(plan.places['guilde']);
  expect(devantLeMur(plan, 1440, 0, plan.l)).toEqual([]);
});

describe.each([
  ['granit', false],
  ['granit', true],
  ['ermitage', false],
  ['ermitage', true],
  ['fades', false],
  ['fades', true],
] as [FactionId, boolean][])('la cité de %s (en hauteur : %s)', (f, portrait) => {
  const plan = planDe(f, portrait);

  it('a une place pour chaque ouvrage', () => {
    for (const b of ouvrages(f)) {
      const clef = placeDe(b.id);
      if (clef) expect(plan.places[clef], b.id).toBeDefined();
    }
  });

  it('tient chaque ouvrage, à chaque niveau, dans son terrain', () => {
    const trop: string[] = [];
    for (const b of ouvrages(f)) {
      const clef = placeDe(b.id);
      if (!clef) continue;
      const p = plan.places[clef]!;
      const d = Math.min(...plan.sols.map((s) => debord(s, p, p.w * carrure(b.id), modeleDe(b.id))));
      /* quatre pixels de peinture : l'épaisseur du trait d'un muret */
      if (d > 4) trop.push(`${b.id} dépasse de ${d.toFixed(0)} px`);
    }
    expect(trop.join(', ')).toBe('');
  });

  it('ne cache aucun ouvrage derrière un autre', () => {
    const l = Object.entries(plan.places).map(([clef, p]) => ({ clef, ...p }));
    for (const a of l)
      for (const b of l) {
        if (a === b || b.y <= a.y) continue;
        const large = Math.min(a.x + a.w * 0.36, b.x + b.w * 0.36) - Math.max(a.x - a.w * 0.36, b.x - b.w * 0.36);
        const haut = a.y - (b.y - b.w * 0.55);
        if (large > 0 && haut > 0) expect((large * Math.min(haut, a.w * 0.6)) / (a.w * 0.72 * a.w * 0.6), `${b.clef} devant ${a.clef}`).toBeLessThan(0.34);
      }
  });

  /** ce qui se dresse à un niveau de défense */
  const enceinte = (n: number) => ({ murs: plan.murs.filter((m) => n >= m.des && n <= (m.jusque ?? 9)), courtines: plan.courtines.filter((c) => n >= c.des && n <= (c.jusque ?? 9)) });

  it('change toute l’enceinte à chaque niveau de défense', () => {
    const image = (n: number): string[] => [...enceinte(n).murs.map((m) => `${m.dessin} ${m.p.x}`), ...enceinte(n).courtines.map((c) => `${panDe(f, n)} ${c.pts.join()}`)];
    for (let n = 0; n < DEFENSES.length; n++) {
      const avant = n ? image(n - 1) : [];
      expect(image(n).filter((x) => !avant.includes(x)).length, DEFENSES[n]).toBeGreaterThanOrEqual(2);
    }
  });

  it('couronne le château d’un donjon bien plus grand que celui de la citadelle', () => {
    const large = (d: string): number => plan.murs.find((m) => m.dessin === d)!.p.w;
    expect(large('donjon-chateau')).toBeGreaterThan(large('donjon-citadelle') * 1.4);
  });

  it('referme la ligne avant : chaque bout de mur rejoint une tour, la porte, un autre mur ou le bord', () => {
    const { murs, courtines } = enceinte(2);
    const bouts = courtines.filter((c) => !c.des || c.jusque || c.des === 2).flatMap((c) => [c.pts[0]!, c.pts[c.pts.length - 1]!]);
    for (const [x, y] of bouts) {
      const appuis = [...murs.map((m) => Math.hypot(m.p.x - x, m.p.y - y) / (m.p.w * 0.62)), ...bouts.map((b) => (b[0] === x ? 9 : Math.hypot(b[0] - x, b[1] - y) / 40)), Math.min(x, plan.l - x) / 10];
      expect(Math.min(...appuis), `le mur s'arrête en ${x}, ${y}`).toBeLessThanOrEqual(1);
    }
  });

  it('ne cache aucun ouvrage derrière ses murs', () => {
    for (let n = 0; n < DEFENSES.length; n++) {
      const { murs, courtines } = enceinte(n);
      const cache = (x: number, y: number, pied: number): boolean =>
        courtines.some((c) => c.pts.reduce((a, q) => a + q[1], 0) / c.pts.length > pied && c.pts.slice(1).some((b, i) => {
          const a = c.pts[i]!;
          const k = (x - a[0]) / (b[0] - a[0]);
          const bas = a[1] + k * (b[1] - a[1]);
          return k >= 0 && k <= 1 && y <= bas && y >= bas - (a[2] + k * (b[2] - a[2]));
        })) ||
        murs.some((m) => {
          const [demi, haut] = m.dessin === 'tours' || m.dessin === 'palissade' ? [0.42, 0.6] : [0.26, 0.92];
          return (m.rang ?? m.p.y) > pied && Math.abs(x - m.p.x) < demi * m.p.w && y <= m.p.y && y >= m.p.y - haut * m.p.w;
        });
      for (const [clef, p] of Object.entries(plan.places)) {
        if (/porte_farges|mur_racines|porte_eau/.test(clef)) continue; // la porte fait partie du mur
        let vus = 0;
        for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if (cache(p.x + ((i + 0.5) / 12 - 0.5) * 0.72 * p.w, p.y - ((j + 0.5) / 12) * 0.6 * p.w, p.y)) vus++;
        expect(vus / 144, `${DEFENSES[n]} devant ${clef}`).toBeLessThan(0.34);
      }
    }
  });
});
