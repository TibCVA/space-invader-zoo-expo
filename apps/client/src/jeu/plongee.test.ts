import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SceneAventure } from '../carte/aventure.js';
import type { Moteur } from '../rendu/moteur.js';
import { plonger } from './plongee.js';

const ICI = { col: 20, row: 30 };

function monter(animations: string) {
  const calques: { retire: boolean }[] = [];
  const page = new EventTarget();
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(0), 0));
  vi.stubGlobal('document', {
    documentElement: { dataset: { animations } },
    createElement: () => {
      const c = { retire: false, setAttribute: () => undefined, getContext: () => ({ drawImage: () => undefined }), animate: () => ({ finished: Promise.resolve() }), remove: () => (c.retire = true) };
      calques.push(c);
      return c;
    },
  });
  let arriver: (() => void) | null = null;
  const cam = {
    min: 7,
    recul: 15,
    cible: { x: 22, z: 30 },
    placer: vi.fn(),
    voler: vi.fn(() => new Promise<void>((f) => (arriver = f))),
    interrompre: vi.fn(() => arriver?.()),
  };
  const carte = { cam } as unknown as SceneAventure;
  const moteur = { tableau: carte, canevas: { width: 1170, height: 2532, after: () => undefined }, voiler: vi.fn(async () => undefined), reposer: vi.fn(), image: vi.fn() };
  return { cam, carte, moteur, calques, toucher: () => page.dispatchEvent(new Event('pointerdown')) };
}

describe('la plongée vers le champ de bataille', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('se passe d’un toucher, rend sa hauteur à la carte et retire son image', async () => {
    const { cam, carte, moteur, calques, toucher } = monter('completes');
    const vol = plonger(moteur as unknown as Moteur, carte, ICI);
    expect(cam.voler).toHaveBeenCalledOnce();
    toucher();
    const lever = await vol;
    expect(cam.placer).toHaveBeenLastCalledWith(20.5, 30.5, 15);
    expect(moteur.voiler).not.toHaveBeenCalled();
    await lever(0.6);
    expect(calques).toMatchObject([{ retire: true }]);
  });

  it('laisse la place au voile sans carte sous les yeux, ou pour qui veut moins de mouvement', async () => {
    for (const [animations, vue] of [['completes', false], ['reduites', true]] as const) {
      const { cam, carte, moteur, calques } = monter(animations);
      const lever = await plonger(moteur as unknown as Moteur, vue ? carte : null, ICI);
      await lever(0.6);
      expect(cam.voler).not.toHaveBeenCalled();
      expect(calques).toEqual([]);
      expect(moteur.voiler.mock.calls).toEqual([[1, 0.4], [0, 0.6]]);
    }
  });

  it('parti pendant que le voile tombait : le décor de l’accueil reste allumé', async () => {
    const { moteur } = monter('completes');
    moteur.voiler.mockImplementationOnce(async () => void Object.assign(moteur, { tableau: {} }));
    await plonger(moteur as unknown as Moteur, null, ICI);
    expect(moteur.reposer).not.toHaveBeenCalled();
  });
});
