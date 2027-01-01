/** Le lien privé : la clef est rangée, l'adresse nettoyée, et rien n'est écrasé sans accord. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jetonDe, lienDePartage, lienPrive, retenirJeton } from './online/api.js';
import { formatRoute, lireAdresse, navigate, parseRoute, route, subscribeRoute, type Route } from './router.js';

const CODE = 'FOREZ-7K2P';
const [A, B] = ['a'.repeat(32), 'b'.repeat(32)];

function ouvrir(hash: string, accord = false): { hash: string } {
  const boite = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => boite.get(k) ?? null, setItem: (k: string, v: string) => void boite.set(k, v), removeItem: (k: string) => void boite.delete(k) });
  const l = { origin: 'https://jeu.test', pathname: '/', search: '?qualite=eco', hash };
  vi.stubGlobal('location', l);
  vi.stubGlobal('history', { replaceState: (_a: unknown, _b: string, url: string) => void (l.hash = url.slice(url.indexOf('#'))) });
  vi.stubGlobal('window', { confirm: () => accord, location: l });
  return l;
}
afterEach(() => vi.unstubAllGlobals());

describe('le lien privé', () => {
  it('range la clef et l’efface de l’adresse', () => {
    const l = ouvrir(`#/en-ligne/${CODE}/${A}`);
    expect(parseRoute(lireAdresse())).toEqual({ name: 'en-ligne-partie', code: CODE });
    expect(jetonDe(CODE)).toBe(A);
    expect(l.hash).toBe(`#/en-ligne/${CODE}`);
  });

  it('ne remplace une autre bannière qu’avec l’accord du joueur', () => {
    ouvrir(`#/en-ligne/${CODE}/${B}`);
    retenirJeton(CODE, A);
    lireAdresse();
    expect(jetonDe(CODE)).toBe(A);
    ouvrir(`#/en-ligne/${CODE}/${B}`, true);
    retenirJeton(CODE, A);
    lireAdresse();
    expect(jetonDe(CODE)).toBe(B);
  });

  it('fait l’aller-retour, et le lien public ne contient jamais la clef', () => {
    const l = ouvrir('#/');
    retenirJeton(CODE, A);
    expect(lienDePartage(CODE)).not.toContain(A);
    l.hash = new URL(lienPrive(CODE)!).hash;
    expect(l.hash).toBe(`#/en-ligne/${CODE}/${A}`);
    expect(parseRoute(lireAdresse())).toEqual({ name: 'en-ligne-partie', code: CODE });
  });
});

it('chaque écran a son adresse, et une adresse inconnue ramène à l’accueil', () => {
  const routes: Route[] = [...(['accueil', 'nouvelle-partie', 'charger', 'codex', 'options', 'en-ligne', 'siege', 'classement', 'partie'] as const).map((name) => ({ name })), { name: 'partie-cite', uid: 'T_01' }, { name: 'en-ligne-partie', code: CODE }];
  for (const r of routes) expect(parseRoute(formatRoute(r))).toEqual(r);
  expect(parseRoute(`#/en-ligne/${CODE.toLowerCase()}`)).toEqual({ name: 'en-ligne-partie', code: CODE });
  for (const f of ['#/demo/carte', '#/partie/combat', '#/%E0%A4%A']) expect(parseRoute(f).name).toBe('introuvable');
});

describe('changer d’écran', () => {
  it('est su dès le retour de navigate, sans attendre l’événement du navigateur', () => {
    ouvrir('#/');
    navigate({ name: 'partie' });
    const vues: string[] = [];
    const fin = subscribeRoute(() => vues.push(route().name));
    /* « Sauver et quitter » vide la partie à la ligne suivante : l'écran doit déjà être l'accueil */
    navigate({ name: 'accueil' });
    fin();
    expect(route().name).toBe('accueil');
    expect(vues).toEqual(['accueil']);
  });
});
