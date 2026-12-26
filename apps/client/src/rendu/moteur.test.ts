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
vi.mock('./post.js', () => ({ PostTraitement: class { etalonnage = { voile: 0 }; taille = () => undefined; rendre = rendre; } }));
vi.mock('./qualite.js', () => ({ QUALITES: { eco: { nom: 'eco', dpr: 1, ombres: 1024 } }, qualiteChoisie: () => 'eco', qualiteAutomatique: () => 'eco', nomCarteGraphique: () => '' }));

const { Moteur } = await import('./moteur.js');
const tableau = (flanerie: boolean): Tableau => ({ scene: {}, camera: { aspect: 1, updateProjectionMatrix: () => undefined }, flanerie, animer: () => undefined, liberer: () => undefined }) as unknown as Tableau;
const jouer = (m: InstanceType<typeof Moteur>, n: number, s: number): number => {
  rendre.mockClear();
  for (let i = 0; i < n; i++) m.image(Math.min(0.1, s), s);
  return rendre.mock.calls.length;
};

describe('le décor du menu', () => {
  let m: InstanceType<typeof Moteur>;
  beforeEach(() => {
    vi.stubGlobal('devicePixelRatio', 1);
    vi.stubGlobal('addEventListener', () => undefined);
    vi.stubGlobal('document', { addEventListener: () => undefined });
    m = new Moteur({ clientWidth: 800, clientHeight: 600, addEventListener: () => undefined } as unknown as HTMLCanvasElement);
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
