import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tableau } from './moteur.js';

const rendre = vi.fn();
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {};
    info = { reset: () => undefined };
    getContext = () => ({});
    setPixelRatio = () => undefined;
    setSize = () => undefined;
  },
}));
vi.mock('./post.js', () => ({ PostTraitement: class { etalonnage = { voile: 0 }; taille = () => undefined; liberer = () => undefined; rendre = rendre; } }));
let choix: 'eco' | 'haut' | null = 'eco';
const retenirTropLourd = vi.fn();
vi.mock('./qualite.js', () => {
  const q = (nom: string) => ({ nom, dpr: 1, ombres: 1024 });
  return { QUALITES: { eco: q('eco'), moyen: q('moyen'), haut: q('haut') }, qualiteChoisie: () => choix, qualiteAutomatique: () => 'haut', nomCarteGraphique: () => '', estTactile: () => true, retenirTropLourd };
});

const { Moteur } = await import('./moteur.js');
const tableau = (flanerie: boolean): Tableau => ({ scene: {}, camera: { aspect: 1, updateProjectionMatrix: () => undefined }, flanerie, animer: () => undefined, liberer: () => undefined }) as unknown as Tableau;
const jouer = (m: InstanceType<typeof Moteur>, n: number, s: number): number => {
  rendre.mockClear();
  for (let i = 0; i < n; i++) m.image(Math.min(0.1, s), s);
  return rendre.mock.calls.length;
};
const neuf = (): InstanceType<typeof Moteur> => {
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('addEventListener', () => undefined);
  vi.stubGlobal('document', { addEventListener: () => undefined });
  return new Moteur({ clientWidth: 800, clientHeight: 600, addEventListener: () => undefined } as unknown as HTMLCanvasElement);
};

describe('le décor du menu', () => {
  let m: InstanceType<typeof Moteur>;
  beforeEach(() => {
    choix = 'eco';
    m = neuf();
  });

  it('s’arrête quand la machine peine, et se redessine si la fenêtre change', () => {
    m.montrer(tableau(true));
    expect(jouer(m, 40, 0.5)).toBeLessThan(8);
    expect(jouer(m, 10, 0.5)).toBe(0);
    m.redimensionner();
    expect(jouer(m, 1, 0.5)).toBe(1);
  });

  it('s’arrête aussi quand chaque image prend plus d’une demi-seconde', () => {
    m.montrer(tableau(true));
    expect(jouer(m, 40, 0.9)).toBeLessThan(8);
  });

  it('continue sur une machine à l’aise, même après un à-coup', () => {
    m.montrer(tableau(true));
    jouer(m, 1, 3);
    expect(jouer(m, 300, 1 / 60)).toBe(300);
  });

  it('ne fige jamais une vraie scène de jeu', () => {
    m.montrer(tableau(false));
    expect(jouer(m, 40, 0.5)).toBe(40);
  });
});

describe('le voile', () => {
  it('n’attend jamais une image qui ne viendra pas : le moteur au repos le pose aussitôt', async () => {
    choix = 'eco';
    const m = neuf();
    m.montrer(tableau(false));
    const tombe = m.voiler(1, 0.4);
    m.reposer();
    await tombe;
    expect(m.post.etalonnage.voile).toBe(1);
    await m.voiler(0, 0.3);
    expect(m.post.etalonnage.voile).toBe(0);
  });
});

describe('le téléphone mis d’office au niveau haut', () => {
  const peiner = (choisi: 'haut' | null, ips: number): string => {
    choix = choisi;
    retenirTropLourd.mockClear();
    const m = neuf();
    m.montrer(tableau(false));
    jouer(m, 20 * ips, 1 / ips);
    expect(m.qualite.nom).toBe('haut');
    jouer(m, 40 * ips, 1 / ips);
    return m.qualite.nom;
  };

  it('redescend s’il peine longtemps, et s’en souvient', () => {
    expect(peiner(null, 22)).toBe('moyen');
    expect(retenirTropLourd).toHaveBeenCalledTimes(1);
  });

  it('redescend sans rancune quand c’est la batterie qui bride à 30', () => {
    expect(peiner(null, 30)).toBe('moyen');
    expect(retenirTropLourd).not.toHaveBeenCalled();
  });

  it('ne touche pas à ce que le joueur a choisi', () => {
    expect(peiner('haut', 22)).toBe('haut');
  });
});
