/** La carte sous la main : elle colle au doigt, suit le pavé tactile, et ne bouge que si on le lui demande. */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraStrategie, brancherGestes, type Gestes } from './camera.js';

let horloge = 1000;
const ecoutes: Record<string, ((e: unknown) => void)[]> = {};
beforeEach(() => {
  for (const k of Object.keys(ecoutes)) delete ecoutes[k];
  vi.spyOn(performance, 'now').mockImplementation(() => horloge);
  vi.stubGlobal('addEventListener', (t: string, f: (e: unknown) => void) => (ecoutes[`w:${t}`] ??= []).push(f));
  vi.stubGlobal('removeEventListener', () => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function banc(l = 1280, h = 720, quitter = (): void => undefined, main: Partial<Gestes> = {}) {
  const el = {
    style: {},
    setPointerCapture: () => undefined,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: l, height: h }),
    addEventListener: (t: string, f: (e: unknown) => void) => (ecoutes[t] ??= []).push(f),
    removeEventListener: () => undefined,
  } as unknown as HTMLElement;
  const cam = new CameraStrategie(32, { x0: 1, x1: 111, z0: 1, z1: 159 }, () => 0);
  cam.camera.aspect = l / h;
  cam.camera.updateProjectionMatrix();
  cam.placer(56, 80, 15);
  cam.poser();
  cam.camera.updateMatrixWorld();
  const clics: number[][] = [];
  brancherGestes(el, cam, () => null, { clic: (x, y, b) => clics.push([x, y, b]), survol: () => undefined, quitter, ...main }, () => true);
  const envoyer = (t: string, e: Record<string, unknown>): void => {
    for (const f of ecoutes[t] ?? []) f({ pointerType: 'touch', button: 0, pointerId: 1, timeStamp: horloge, preventDefault: () => undefined, ...e });
  };
  const images = (n: number): void => {
    for (let i = 0; i < n; i++) {
      horloge += 1000 / 60;
      cam.animer(1 / 60, horloge / 1000);
      cam.camera.updateMatrixWorld();
    }
  };
  const sol = (x: number, y: number): THREE.Vector3 => {
    const v = new THREE.Vector3((x / l) * 2 - 1, -(y / h) * 2 + 1, 0.5).unproject(cam.camera).sub(cam.camera.position).normalize();
    return cam.camera.position.clone().addScaledVector(v, -cam.camera.position.y / v.y);
  };
  return { cam, envoyer, images, sol, clics };
}

describe('au doigt', () => {
  it('le lieu saisi reste sous le doigt, s’arrête avec lui, et garde un peu d’élan s’il est lancé', () => {
    const b = banc();
    b.envoyer('pointerdown', { clientX: 300, clientY: 360 });
    let x = 320;
    b.envoyer('pointermove', { clientX: x, clientY: 360 });
    const saisi = b.sol(x, 360).x;
    for (let i = 0; i < 40; i++) {
      b.envoyer('pointermove', { clientX: (x += 10), clientY: 360 });
      b.images(1);
    }
    expect(Math.abs(b.sol(x, 360).x - saisi)).toBeLessThan(0.05);
    const ici = b.cam.cible.x;
    b.images(60);
    expect(Math.abs(b.cam.cible.x - ici)).toBeLessThan(0.01);
    b.envoyer('pointerup', { clientX: x, clientY: 360 });
    b.images(60);
    expect(Math.abs(b.cam.cible.x - ici), 'doigt arrêté : pas d’élan').toBeLessThan(0.01);
    b.envoyer('pointerdown', { clientX: x, clientY: 360 });
    for (let i = 0; i < 10; i++) {
      b.envoyer('pointermove', { clientX: (x -= 20), clientY: 360 });
      b.images(1);
    }
    const lance = b.cam.cible.x;
    b.envoyer('pointerup', { clientX: x, clientY: 360 });
    b.images(60);
    expect(b.cam.cible.x).toBeGreaterThan(lance + 0.3);
    expect(b.cam.cible.x).toBeLessThan(lance + 8);
  });

  it('un doigt posé là où il n’y a rien à dire reste un clic', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('window', globalThis);
    const clics: unknown[][] = [];
    const b = banc(390, 844, undefined, { appuyer: () => false, clic: (...a) => clics.push(a) });
    b.envoyer('pointerdown', { clientX: 200, clientY: 300 });
    vi.advanceTimersByTime(700);
    b.envoyer('pointerup', { clientX: 200, clientY: 300 });
    expect(clics).toEqual([[200, 300, 0, true]]);
  });

  it('un doigt posé demande ce que c’est, sans rien déclencher en se relevant ; un doigt bref clique', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('window', globalThis);
    const [appuis, clics]: [number[][], unknown[][]] = [[], []];
    const b = banc(390, 844, undefined, { appuyer: (x, y) => appuis.push([x, y]), clic: (...a) => clics.push(a) });
    b.envoyer('pointerdown', { clientX: 200, clientY: 300 });
    vi.advanceTimersByTime(500);
    b.envoyer('pointerup', { clientX: 200, clientY: 300 });
    expect([appuis, clics]).toEqual([[[200, 300]], []]);
    b.envoyer('pointerdown', { clientX: 120, clientY: 300 });
    vi.advanceTimersByTime(90);
    b.envoyer('pointerup', { clientX: 120, clientY: 300 });
    vi.advanceTimersByTime(900);
    expect(appuis).toHaveLength(1);
    expect(clics).toEqual([[120, 300, 0, true]]);
    /* à la souris, on attend autant qu'on veut : c'est un clic, et il n'a rien d'un doigt */
    b.envoyer('pointerdown', { pointerType: 'mouse', clientX: 50, clientY: 60 });
    vi.advanceTimersByTime(900);
    b.envoyer('pointerup', { pointerType: 'mouse', clientX: 50, clientY: 60 });
    expect(appuis).toHaveLength(1);
    expect(clics.at(-1)).toEqual([50, 60, 0, false]);
    vi.useRealTimers();
  });

  it('un vol vers un héros s’arrête sur le héros', () => {
    const b = banc();
    b.envoyer('pointerdown', { clientX: 300, clientY: 360 });
    for (let i = 1; i < 12; i++) {
      b.envoyer('pointermove', { clientX: 300 + i * 25, clientY: 360 });
      b.images(1);
    }
    b.envoyer('pointerup', { clientX: 575, clientY: 360 });
    void b.cam.voler(56, 80, 15, 0.9);
    b.images(130);
    expect(b.cam.cible.x).toBeCloseTo(56, 1);
  });

  it('un pincement zoome sans faire tourner le pays, et le milieu reste entre les doigts', () => {
    const b = banc(390, 844);
    b.envoyer('pointerdown', { pointerId: 1, clientX: 120, clientY: 500 });
    b.envoyer('pointerdown', { pointerId: 2, clientX: 260, clientY: 420 });
    const milieu = b.sol(190, 460);
    for (let i = 1; i <= 20; i++) {
      b.envoyer('pointermove', { pointerId: 1, clientX: 120 - i * 2, clientY: 500 + i });
      b.envoyer('pointermove', { pointerId: 2, clientX: 260 + i * 2, clientY: 420 - i });
      b.images(1);
    }
    b.images(30);
    expect(b.cam.azimut).toBe(0);
    expect(b.cam.recul).toBeLessThan(11);
    expect(b.sol(190, 460).distanceTo(milieu)).toBeLessThan(0.4);
  });

  it('un toucher annulé par le téléphone n’est pas un clic', () => {
    const b = banc();
    b.envoyer('pointerdown', { clientX: 300, clientY: 360 });
    b.envoyer('pointercancel', { clientX: 0, clientY: 0 });
    expect(b.clics).toEqual([]);
    b.envoyer('pointerdown', { clientX: 300, clientY: 360 });
    b.envoyer('pointerup', { clientX: 300, clientY: 360 });
    expect(b.clics).toEqual([[300, 360, 0]]);
  });
});

describe('ce qu’on saisit se laisse traîner', () => {
  const suivi: unknown[][] = [];
  const main = (pris: boolean): Partial<Gestes> => {
    suivi.length = 0;
    return { saisir: (...a) => (suivi.push(['saisir', ...a]), pris), trainer: (...a) => void suivi.push(['trainer', ...a]), lacher: (...a) => void suivi.push(['lacher', ...a]) };
  };

  it('une troupe suit le doigt, le champ ne bouge pas, et ce n’est pas un clic', () => {
    const b = banc(390, 844, undefined, main(true));
    const ici = b.cam.cible.clone();
    b.envoyer('pointerdown', { clientX: 200, clientY: 600 });
    b.envoyer('pointermove', { clientX: 204, clientY: 602 });
    expect(suivi, 'un tremblement ne saisit rien').toEqual([]);
    for (const y of [580, 540, 500]) b.envoyer('pointermove', { clientX: 200, clientY: y });
    b.envoyer('pointerup', { clientX: 200, clientY: 500 });
    b.images(30);
    expect(suivi[0]).toEqual(['saisir', 200, 600, true]);
    expect(suivi.at(-2)).toEqual(['trainer', 200, 500]);
    expect(suivi.at(-1)).toEqual(['lacher', true]);
    expect(b.cam.cible.distanceTo(ici)).toBeLessThan(0.01);
    expect(b.clics).toEqual([]);
  });

  it('un second doigt la rend, et une main vide promène la vue comme avant', () => {
    const b = banc(390, 844, undefined, main(true));
    b.envoyer('pointerdown', { clientX: 200, clientY: 600 });
    b.envoyer('pointermove', { clientX: 200, clientY: 560 });
    b.envoyer('pointerdown', { pointerId: 2, clientX: 100, clientY: 300 });
    expect(suivi.at(-1)).toEqual(['lacher', false]);
    const c = banc(390, 844, undefined, main(false));
    const x = c.cam.cible.x;
    c.envoyer('pointerdown', { clientX: 200, clientY: 600 });
    for (let i = 1; i < 8; i++) {
      c.envoyer('pointermove', { clientX: 200 - i * 20, clientY: 600 });
      c.images(1);
    }
    expect(suivi).toEqual([['saisir', 200, 600, true]]);
    expect(Math.abs(c.cam.cible.x - x)).toBeGreaterThan(0.1);
  });
});

describe('au pavé tactile et à la molette', () => {
  const roue = (e: Record<string, unknown>): Record<string, unknown> => ({ clientX: 640, clientY: 360, deltaMode: 0, deltaX: 0, deltaY: 0, wheelDeltaY: 0, ctrlKey: false, ...e });

  it('deux doigts promènent la carte dans les deux sens, sans zoomer', () => {
    const b = banc();
    for (let i = 0; i < 30; i++) {
      b.envoyer('wheel', roue({ deltaX: 6, deltaY: 9, wheelDeltaY: -27 }));
      b.images(1);
    }
    expect(b.cam.recul).toBeCloseTo(15, 5);
    expect(b.cam.cible.x).toBeGreaterThan(57);
    expect(b.cam.cible.z).toBeGreaterThan(81.5);
  });

  it('pincer du double rapproche du double, ou presque', () => {
    const b = banc();
    for (let i = 0; i < 30; i++) {
      b.envoyer('wheel', roue({ ctrlKey: true, deltaY: (-100 * Math.LN2) / 30 }));
      b.images(1);
    }
    b.images(40);
    expect(b.cam.recul).toBeGreaterThan(6.5);
    expect(b.cam.recul).toBeLessThan(8.5);
  });

  it('une vraie molette zoome, cran par cran', () => {
    const b = banc();
    b.envoyer('wheel', roue({ deltaY: -100, wheelDeltaY: 120 }));
    b.images(40);
    expect(b.cam.recul).toBeLessThan(13);
    expect(b.cam.recul).toBeGreaterThan(11);
  });
});

it('en combat les lettres donnent des ordres, seules les flèches déplacent la vue', () => {
  const b = banc();
  for (const code of ['KeyA', 'KeyD', 'KeyE', 'KeyQ', 'KeyS', 'KeyW']) b.envoyer('w:keydown', { code, target: { closest: () => null } });
  b.images(30);
  expect([b.cam.cible.x, b.cam.cible.z, b.cam.azimut]).toEqual([56, 80, 0]);
  b.envoyer('w:keydown', { code: 'ArrowRight', target: { closest: () => null } });
  b.images(10);
  expect(b.cam.cible.x).toBeGreaterThan(57);
});

it('un doigt qui se lève ne quitte pas l’écran : la visée d’un combat attend le second toucher', () => {
  const quitter = vi.fn();
  const { envoyer } = banc(390, 844, quitter);
  envoyer('pointerleave', { pointerType: 'touch' });
  expect(quitter).not.toHaveBeenCalled();
  envoyer('pointerleave', { pointerType: 'mouse' });
  expect(quitter).toHaveBeenCalledOnce();
});

describe('un grand coup vu de près', () => {
  const pose = (cam: CameraStrategie): number[] => [...cam.camera.position.toArray(), ...cam.camera.quaternion.toArray(), cam.recul];
  for (const [ecran, l, h] of [['ordinateur', 1280, 720], ['téléphone', 390, 700]] as const)
    it(`${ecran} : en moins de 0,8 s la caméra s’approche, puis rend exactement la vue d’avant`, () => {
      const { cam, images } = banc(l, h);
      images(5);
      const avant = pose(cam);
      cam.approcher(58, 78, 4.4, 0.4, 0.8);
      images(24);
      expect(cam.approchee).toBe(1);
      expect(cam.camera.position.distanceTo(new THREE.Vector3(58, 0, 78))).toBeLessThan(5);
      images(25);
      expect(cam.enPlan).toBe(false);
      expect(pose(cam)).toEqual(avant);
    });

  it('le doigt posé la congédie aussitôt', () => {
    const { cam, images, envoyer } = banc();
    cam.approcher(58, 78, 4.4, 0.4, 5);
    images(20);
    envoyer('pointerdown', { clientX: 300, clientY: 360 });
    images(18);
    expect(cam.enPlan).toBe(false);
  });
});
