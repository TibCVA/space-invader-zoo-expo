// @ts-expect-error `node:fs` n'est pas dans les types du client : ce test tourne sous Node.
import { existsSync, readFileSync } from 'node:fs';
// @ts-expect-error `node:zlib` non plus.
import { crc32, gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { caractere } from './bestiaire.js';
import fiches from './creatures.json';
import { DUREES } from './figurine.js';
import { cadence, mouvoir, relever, type Instant } from './mouvements.js';
import { Squelette, type Os } from './squelette.js';

/** Un petit bonhomme debout, tourné vers la droite, une hampe dans les mains. */
const BONHOMME: Os[] = [
  ['bassin', -1, 0, 0.5, 0, 0, 0.6, 0, 0.06],
  ['torse', 0, 0, 0.6, 0, 0, 0.78, 0, 0.07],
  ['cou', 1, 0, 0.78, 0, 0, 0.84, 0, 0.03],
  ['tete', 2, 0, 0.84, 0, 0.02, 0.95, 0, 0.05],
  ['cuisse_d', 0, 0, 0.5, 0.06, 0.03, 0.27, 0.06, 0.05],
  ['jambe_d', 4, 0.03, 0.27, 0.06, 0, 0.05, 0.06, 0.04],
  ['pied_d', 5, 0, 0.05, 0.06, 0.08, 0.02, 0.06, 0.02],
  ['cuisse_g', 0, 0, 0.5, -0.06, 0.04, 0.27, -0.06, 0.05],
  ['jambe_g', 7, 0.04, 0.27, -0.06, 0.02, 0.05, -0.06, 0.04],
  ['pied_g', 8, 0.02, 0.05, -0.06, 0.1, 0.02, -0.06, 0.02],
  ['bras_d', 1, 0, 0.75, 0.1, -0.05, 0.6, 0.12, 0.03],
  ['avant_d', 10, -0.05, 0.6, 0.12, 0.08, 0.55, 0.08, 0.03],
  ['main_d', 11, 0.08, 0.55, 0.08, 0.12, 0.55, 0.08, 0.02],
  ['arme', 1, -0.2, 0.5, 0.08, 0.5, 0.65, 0.08, 0.01],
  ['cape', 1, -0.05, 0.75, 0, -0.15, 0.5, 0, 0.04],
];
const corps = (os: readonly Os[], nom: string, sol: Record<string, number>, cap = 0) => {
  const s = new Squelette(os, cap, (n) => (n.startsWith('cape') ? [7, 0.5] : null));
  const car = caractere(nom);
  return { s, car, c: relever(s, car, sol) };
};
const jouer = ({ s, car, c }: ReturnType<typeof corps>, e: Partial<Instant>, dt = 1 / 60): void => {
  mouvoir(c, car, { t: 3, marche: 0, phase: 0, geste: null, k: 0, ...e });
  s.poser(dt);
};
const long = (s: Squelette, i: number): number => {
  const b = s.bout(i);
  return Math.hypot(b[0] - s.p[i * 3]!, b[1] - s.p[i * 3 + 1]!, b[2] - s.p[i * 3 + 2]!);
};
const GESTES = ['assaut', 'tir', 'sort', 'coup', 'joie', 'mort'] as const;

describe('le squelette des créatures', () => {
  it('au repos, ne bouge pas un cheveu du dessin', () => {
    const { s } = corps(BONHOMME, 'granit_t1', { pied_d: 0, pied_g: 0 });
    s.zero();
    s.poser(0);
    for (let i = 0; i < s.n; i++) {
      const o = i * 12;
      expect([s.sortie[o]!, s.sortie[o + 5]!, s.sortie[o + 10]!].every((x) => Math.abs(x - 1) < 1e-4)).toBe(true);
      for (const r of [3, 7, 11]) expect(Math.abs(s.sortie[o + r]!)).toBeLessThan(1e-4);
    }
  });

  it('en marche, le pied qui porte reste au sol et recule d’autant qu’on avance', () => {
    const b = corps(BONHOMME, 'granit_t1', { pied_d: 0, pied_g: 0 });
    const i = b.s.rang.get('pied_d')!;
    const v = 0.9;
    const w = cadence(b.c, 'marche', v);
    const pas: number[] = [];
    let avant: number | null = null;
    for (let n = 0; n < 240; n++) {
      jouer(b, { marche: 1, phase: (n / 60) * w });
      const p = b.s.bout(i);
      expect(p[1]).toBeGreaterThan(-0.012);
      const u = ((n / 60) * w) / (2 * Math.PI);
      const porte = u - Math.floor(u) < 0.55 && u - Math.floor(u) > 0.03;
      if (porte && avant !== null) pas.push((p[0] - avant) * 60);
      avant = porte ? p[0] : null;
    }
    const moyen = pas.reduce((a, x) => a + x, 0) / pas.length;
    expect(moyen).toBeCloseTo(-v, 1);
  });

  it('le corps se penche, la cape garde presque sa pente ; à terre, elle suit le corps', () => {
    const [cape, torse] = [BONHOMME.findIndex((o) => o[0] === 'cape'), 1];
    const s = new Squelette(BONHOMME, 0, (n) => (n === 'cape' ? [7, 0.5, 0.75] : null));
    const pente = (i: number): number => 2 * Math.asin(Math.min(1, Math.hypot(s.q[i * 4]!, s.q[i * 4 + 1]!, s.q[i * 4 + 2]!)));
    const pencher = (droit: number): [number, number] => {
      s.zero();
      s.droit = droit;
      s.plier('torse', 0.5);
      s.poser(0);
      return [pente(torse), pente(cape)];
    };
    const [corpsPenche, tissu] = pencher(1);
    expect(corpsPenche).toBeCloseTo(0.5, 2);
    expect(tissu).toBeLessThan(0.2);
    expect(pencher(0)[1]).toBeCloseTo(0.5, 2);
  });

  it('la main ne lâche pas sa hampe pendant le coup', () => {
    const b = corps(BONHOMME, 'granit_t1', { pied_d: 0, pied_g: 0 });
    const [m, a] = [b.s.rang.get('main_d')!, b.s.rang.get('arme')!];
    const loin = (): number => {
      const [q, r] = [[0, 1, 2].map((k) => b.s.p[a * 3 + k]!), b.s.bout(a)];
      const d = r.map((x, k) => x - q[k]!);
      const v = [0, 1, 2].map((k) => b.s.p[m * 3 + k]! - q[k]!);
      const t = v.reduce((x, y, k) => x + y * d[k]!, 0) / d.reduce((x, y) => x + y * y, 0);
      return Math.hypot(...v.map((x, k) => x - t * d[k]!));
    };
    jouer(b, {});
    const calme = loin();
    for (let k = 0; k <= 1; k += 0.1) {
      jouer(b, { geste: 'assaut', k });
      expect(Math.abs(loin() - calme)).toBeLessThan(0.06);
    }
  });
});

const TOUTES = Object.entries(fiches as unknown as Record<string, { v: string; tri: number; haut: number; cap: number; sol: Record<string, number>; os: Os[] }>);
describe.runIf(TOUTES.length > 0)('chaque créature en volume', () => {
  it.each(TOUTES)('%s : son modèle est là, ses os tiennent, chaque geste la ramène à sa place', (nom, f) => {
    const chemin = new URL(`../../public/modeles/${nom}.bin`, import.meta.url);
    expect(existsSync(chemin)).toBe(true);
    const b = readFileSync(chemin) as Uint8Array;
    expect(crc32(b).toString(16).padStart(8, '0')).toBe(f.v);
    expect(gunzipSync(b).readUInt32LE(0) as number).toBeLessThan(65536);
    expect(f.os.length).toBeLessThanOrEqual(46);
    f.os.forEach((o, i) => expect(o[1]).toBeLessThan(i));

    const x = corps(f.os, nom, f.sol, f.cap);
    const repos = f.os.map((_, i) => long(x.s, i));
    for (const geste of GESTES)
      for (let k = 0; k <= 1.0001; k += 0.125) {
        jouer(x, { geste, k: Math.min(1, k) });
        expect(x.s.sortie.every(Number.isFinite)).toBe(true);
      }
    for (let p = 0; p < 6.3; p += 0.7) jouer(x, { marche: 1, phase: p });
    expect(x.s.sortie.every(Number.isFinite)).toBe(true);
    f.os.forEach((_, i) => expect(long(x.s, i)).toBeCloseTo(repos[i]!, 3));
    /* ni un bras ni une arme ne bascule d'une image à l'autre */
    const armes = [...x.s.rang].filter(([n]) => /^(bras|avant|main|arme|fleche|haut|poing|serre)/.test(n));
    for (const geste of ['assaut', 'tir', 'sort', 'coup', 'joie'] as const) {
      const n = Math.round(DUREES[geste][0] * 60);
      let avant: Float32Array | null = null;
      for (let k = 0; k <= n; k++) {
        jouer(x, { t: 3 + k / 60, geste, k: k / n });
        for (const [os, i] of avant ? armes : []) {
          const pareil = [0, 1, 2, 3].reduce((m, j) => m + avant![i * 4 + j]! * x.s.q[i * 4 + j]!, 0);
          expect((2 * Math.acos(Math.min(1, Math.abs(pareil))) * 180) / Math.PI, `${geste} : ${os} bascule`).toBeLessThan(75);
        }
        avant = Float32Array.from(x.s.q);
      }
    }
    for (const geste of ['assaut', 'tir', 'sort', 'coup', 'joie'] as const) {
      const [debut, fin] = [0, 1].map((k) => {
        jouer(x, { geste, k }, 0);
        return Float32Array.from(x.s.sortie);
      });
      const pire = debut!.reduce((m, v, i) => Math.max(m, Math.abs(v - fin![i]!)), 0);
      expect(pire, `${geste} ne revient pas à sa place`).toBeLessThan(0.02);
    }
  });
});
