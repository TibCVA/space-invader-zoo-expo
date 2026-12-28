import type { CombatLogEntry, CombatState, CombatUnit } from '@auvergne/engine';
import { describe, expect, it } from 'vitest';
import { coupDeGrace, Realisateur } from './realisateur.js';

const unite = (uid: string, side: 0 | 1, creature: string, count: number): CombatUnit => ({ uid, side, creature, count, alive: true }) as CombatUnit;
const ETAT = { finished: false, units: [unite('a', 0, 'granit_t1', 40), unite('g', 0, 'granit_t7', 2), unite('b', 1, 'ermitage_t1', 60), unite('c', 1, 'ermitage_t2', 40), unite('d', 1, 'ermitage_t3', 30)] } as CombatState;
const coup = (attaquant: string, cible: string, degats: number): CombatLogEntry => ({ round: 1, kind: 'attaque', text: '', detail: { attaquant, cible, degats } });

describe('le réalisateur', () => {
  it('ne se déplace que pour ce qui compte', () => {
    const r = new Realisateur();
    expect(r.juger(coup('a', 'b', 5), ETAT, false).coup).toBeNull();
    expect(r.juger(coup('a', 'b', 5000), ETAT, false).coup).toBe('enorme');
    expect(r.juger(coup('a', 'b', 5), ETAT, true).coup).toBe('final');
    const { coup: c, qui } = r.juger(coup('g', 'b', 5), ETAT, false);
    expect(c).toBe('legende');
    r.accorder(c, qui);
    expect(r.juger(coup('g', 'b', 5), ETAT, false).coup).toBeNull();
    expect(r.juger({ round: 1, kind: 'sort', text: '', detail: { sort: 'braises_7', cout: 20 } }, ETAT, false).coup).toBe('sort');
    expect(r.juger({ round: 1, kind: 'sort', text: '', detail: { sort: 'braises_1', cout: 4 } }, ETAT, false).coup).toBeNull();
  });

  it('cinq plans par bataille au plus, jamais coup sur coup, et toujours un pour la fin', () => {
    const r = new Realisateur();
    const pris: number[] = [];
    for (let i = 0; i < 200; i++) {
      r.tourner();
      if (r.accorder('enorme')) pris.push(i);
    }
    expect(pris.length).toBe(4);
    expect(Math.min(...pris.slice(1).map((x, i) => x - pris[i]!))).toBeGreaterThan(4);
    expect(r.accorder('final')).toBe(true);
  });

  it('le coup de grâce est la dernière blessure, et n’existe pas si l’on s’enfuit', () => {
    const l = [coup('a', 'b', 9), coup('a', 'c', 12), { round: 1, kind: 'mort', text: '' } as CombatLogEntry];
    expect(coupDeGrace(l, ETAT)).toBeNull();
    expect(coupDeGrace(l, { ...ETAT, finished: true })).toBe(l[1]);
    expect(coupDeGrace([{ round: 1, kind: 'info', text: 'fuite' }], { ...ETAT, finished: true })).toBeNull();
  });
});
