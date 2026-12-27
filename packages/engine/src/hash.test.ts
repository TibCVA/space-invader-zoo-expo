/**
 * L'empreinte ne change pas, au bit près : le serveur refuse tout état dont l'empreinte diffère, et des
 * parties commencées avec l'ancien calcul vivent encore. La formule d'origine, octet par octet et en
 * grands entiers, sert ici de juge.
 */
import { describe, expect, it } from 'vitest';
import { hashState, hashValue } from './hash.js';
import { applyCommand } from './core/apply.js';
import { createGame } from './core/create-game.js';
import { heroOf, testSetup, testWorld } from './core/test-helpers.js';

const PREMIER = (1n << 40n) + 435n;

function ancienne(value: unknown): string {
  let h = 0xcbf29ce484222325n;
  const octet = (b: number): void => {
    h = ((h ^ BigInt(b & 0xff)) * PREMIER) & 0xffffffffffffffffn;
  };
  const str = (s: string): void => {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      octet(c);
      if (c > 0xff) octet(c >>> 8);
    }
  };
  const marcher = (v: unknown): void => {
    if (v === null) return str('\u0000n');
    if (v === undefined) return str('\u0000u');
    if (typeof v === 'boolean') return str(v ? '\u0001T' : '\u0001F');
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return str('\u0002X');
      return str(Number.isInteger(v) ? '\u0002' + v.toString(36) : '\u0002f' + v.toFixed(6));
    }
    if (typeof v === 'string') return str('\u0003' + v);
    if (typeof v === 'bigint') return str('\u0004' + v.toString(36));
    if (ArrayBuffer.isView(v)) {
      const t = v as unknown as ArrayLike<number>;
      str('\u0005[' + t.length.toString(36));
      for (let i = 0; i < t.length; i++) for (let d = 0; d < 32; d += 8) octet((t[i] | 0) >>> d);
      return str(']');
    }
    if (Array.isArray(v)) {
      str('\u0006[');
      v.forEach(marcher);
      return str(']');
    }
    const obj = v as Record<string, unknown>;
    str('\u0007{');
    for (const k of Object.keys(obj).sort()) {
      if (obj[k] === undefined) continue;
      str(k + ':');
      marcher(obj[k]);
    }
    str('}');
  };
  marcher(value);
  return h.toString(16).padStart(16, '0');
}

/** Hasard rejouable, propre au test. */
function des(graine: number): (n: number) => number {
  let x = graine;
  return (n) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 8) % n;
  };
}

/** Un brouillard de partie : l'inconnu partout, et des disques explorés ou vus. */
function brouillard(cols: number, rows: number, disques: number, d: (n: number) => number): Uint8Array {
  const fog = new Uint8Array(cols * rows);
  for (let k = 0; k < disques; k++) {
    const [c, r, rayon, valeur] = [d(cols), d(rows), 2 + d(9), 1 + d(2)];
    for (let row = Math.max(0, r - rayon); row < Math.min(rows, r + rayon); row++)
      for (let col = Math.max(0, c - rayon); col < Math.min(cols, c + rayon); col++) fog[row * cols + col] = valeur;
  }
  return fog;
}

describe('empreinte d’état', () => {
  it('rend l’empreinte relevée avant l’accélération', () => {
    expect(hashValue({ a: 1, b: [true, null, 'é'], c: new Uint8Array([0, 0, 2]) })).toBe('b1b4ad7293c4c8aa');
  });

  it('égale l’ancienne formule sur toute longueur de zéros et tout genre de tableau', () => {
    const d = des(7);
    for (let n = 0; n < 70; n++) {
      const v = new Uint8Array(n + 2);
      v[n] = 1 + d(255);
      expect(hashValue(v)).toBe(ancienne(v));
      expect(hashValue(new Uint8Array(n * 613))).toBe(ancienne(new Uint8Array(n * 613)));
    }
    for (const Genre of [Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Int32Array]) {
      for (let essai = 0; essai < 20; essai++) {
        const v = new Genre(90);
        for (let i = 0; i < 90; i++) v[i] = d(3) === 0 ? 0 : (d(65536) * 65536 + d(65536)) >> (8 * d(4));
        expect(hashValue(v)).toBe(ancienne(v));
      }
    }
  });

  it('égale l’ancienne formule sur des valeurs de tout genre', () => {
    const d = des(99);
    const feuilles = [null, undefined, true, false, 0, -0, 1, -17, 2 ** 40, 0.1, -3.25, NaN, Infinity, 12n, '', 'Cervières', '« Ère » — 𝔊 ✠ ﷺ', '\u0100\u00ff'];
    const pousser = (fond: number): unknown => {
      const sorte = fond === 0 ? 0 : d(4);
      if (sorte < 2) return feuilles[d(feuilles.length)];
      if (sorte === 2) return Array.from({ length: d(6) }, () => pousser(fond - 1));
      return Object.fromEntries(Array.from({ length: d(7) }, () => [`k${d(50)}é`.slice(0, 1 + d(4)), pousser(fond - 1)]));
    };
    for (let i = 0; i < 400; i++) {
      const v = pousser(5);
      expect(hashValue(v)).toBe(ancienne(v));
    }
  });

  it('égale l’ancienne formule sur des parties, aux deux tailles de carte et à toute étape du brouillard', () => {
    const d = des(2026);
    for (const [cols, rows] of [[113, 184], [160, 262]]) {
      for (const disques of [0, 3, 40, 400]) {
        const v = { P1: brouillard(cols, rows, disques, d), P2: brouillard(cols, rows, disques >> 1, d) };
        expect(hashValue(v)).toBe(ancienne(v));
      }
    }
    const world = testWorld(4242);
    let state = createGame(testSetup(4242, 3), world);
    for (let i = 0; i < 9; i++) {
      const at = state.heroes[heroOf(state, state.activePlayer)].at;
      const pas = applyCommand(state, { type: 'MoveHero', hero: heroOf(state, state.activePlayer), to: { col: at.col + d(9) - 4, row: at.row + d(9) - 4 } }, world);
      state = applyCommand(pas.ok ? pas.state : state, { type: 'EndTurn' }, world).state;
      const { hash, journal: _journal, ...reste } = state;
      expect(hash).toBe(ancienne(reste));
      expect(hashState(state as unknown as Record<string, unknown>)).toBe(hash);
    }
  });
});
