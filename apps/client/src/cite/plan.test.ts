import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '@auvergne/content';
import type { FactionId } from '@auvergne/engine';
import emprises from './emprises.json';
import { carrure, modeleDe, placeDe, planDe, type Place } from './plan.js';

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

describe.each([
  ['granit', false],
  ['granit', true],
  ['ermitage', false],
  ['ermitage', true],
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
});
