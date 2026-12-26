/** Une notification n'est promise que si elle peut partir, et ne part que si elle sert. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { autorisationNotifications, demanderNotifications, marquerMonTour, reinitialiserRappels, verifierNotifications } from './rappels.js';

const montrer = vi.fn(() => Promise.resolve());
let enregistrer = vi.fn(() => Promise.resolve({}));

function navigateur(permission: string, page: { visible: boolean; focus: boolean }): void {
  const api = vi.fn(() => {
    throw new TypeError('Illegal constructor'); // Android
  });
  vi.stubGlobal('Notification', Object.assign(api, { permission, requestPermission: () => Promise.resolve(permission) }));
  vi.stubGlobal('navigator', { serviceWorker: { register: enregistrer, ready: Promise.resolve({ showNotification: montrer }) } });
  vi.stubGlobal('document', { visibilityState: page.visible ? 'visible' : 'hidden', hasFocus: () => page.focus });
}
const souffler = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  montrer.mockClear();
  enregistrer = vi.fn(() => Promise.resolve({}));
});
afterEach(() => {
  reinitialiserRappels();
  vi.unstubAllGlobals();
});

describe('les rappels', () => {
  it('sonnent par le service worker, une seule fois, quand la page est cachée', async () => {
    navigateur('granted', { visible: false, focus: false });
    marquerMonTour('FOREZ-7K2P', true);
    marquerMonTour('FOREZ-7K2P', true);
    await souffler();
    expect(montrer).toHaveBeenCalledTimes(1);
  });

  it('se taisent quand on regarde déjà la page', async () => {
    navigateur('granted', { visible: true, focus: true });
    marquerMonTour('FOREZ-7K2P', true);
    await souffler();
    expect(montrer).not.toHaveBeenCalled();
  });

  it('ne promettent rien quand rien ne peut partir', async () => {
    navigateur('granted', { visible: true, focus: true });
    enregistrer.mockRejectedValue(new Error('refusé'));
    expect(await verifierNotifications()).toBe('indisponible');
    expect(await demanderNotifications()).toBe('indisponible');
    vi.stubGlobal('Notification', undefined); // iPhone, dans Safari
    expect(autorisationNotifications()).toBe('indisponible');
  });
});
