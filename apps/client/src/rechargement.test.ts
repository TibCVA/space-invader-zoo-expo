/** Une mise en ligne pendant qu'on joue : la page se recharge une fois, jamais en boucle, jamais sans serveur. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enRechargement, rechargerUneFois } from './rechargement.js';

const recharge = vi.fn();
beforeEach(() => {
  recharge.mockClear();
  const b = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => b.get(k) ?? null, setItem: (k: string, v: string) => void b.set(k, v) });
  vi.stubGlobal('location', { reload: recharge });
});
afterEach(() => vi.unstubAllGlobals());

describe('rechargerUneFois', () => {
  it('recharge, puis s’en tient là', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}')));
    const premier = rechargerUneFois();
    expect(await enRechargement()).toBe(true);
    expect(await premier).toBe(true);
    expect(await rechargerUneFois()).toBe(false);
    expect(recharge).toHaveBeenCalledTimes(1);
  });
  it('ne recharge pas quand le serveur est injoignable', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await rechargerUneFois()).toBe(false);
    expect(recharge).not.toHaveBeenCalled();
  });
});
