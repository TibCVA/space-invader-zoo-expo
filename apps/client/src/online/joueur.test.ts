/** Le nom gardé sur l'appareil : jamais bloquant, jamais perdu, jamais imposé. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Joueur } from '@auvergne/protocol';

const CLEF = 'auvergne.joueur.v1';
const ici = (): unknown => JSON.parse(localStorage.getItem(CLEF) ?? 'null');
const json = (corps: unknown, status = 200): Response => new Response(JSON.stringify(corps), { status, headers: { 'content-type': 'application/json' } });
type Serveur = (methode: string, corps: Joueur | null) => Response | Promise<Response>;

/** Le module relu comme au chargement de la page, devant ce serveur. */
async function page(serveur: Serveur) {
  vi.resetModules();
  const api = await import('./api.js');
  const appels: string[] = [];
  api.installerTransport(async (url, init) => {
    appels.push(`${init.method ?? 'GET'} ${url}`);
    return await serveur(init.method ?? 'GET', init.body ? (JSON.parse(String(init.body)) as Joueur) : null);
  });
  return { ...(await import('./joueur.js')), appels };
}
const muet: Serveur = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

describe('se présenter', () => {
  it('un inconnu est questionné ; un habitué dont la mémoire s’est vidée est reconnu', async () => {
    const a = await page(() => json({ joueur: null }));
    expect(a.joueurs.lire()).toMatchObject({ joueur: null, cherche: true });
    const suite = vi.fn();
    a.exiger(suite);
    await vi.waitFor(() => expect(a.joueurs.lire().demande).not.toBeNull());
    expect(suite).not.toHaveBeenCalled();

    const b = await page(() => json({ joueur: { nom: 'Loïc', pays: 'BE' } }));
    b.exiger(suite);
    await vi.waitFor(() => expect(suite).toHaveBeenCalledOnce());
    expect(ici()).toEqual({ nom: 'Loïc', pays: 'BE', envoye: true });
  });

  it('sans réseau, on joue quand même, et le nom part plus tard', async () => {
    const a = await page(muet);
    await a.reconnaitre();
    await a.sePresenter({ nom: 'Agathe', pays: 'FR' });
    expect(a.joueurs.lire().joueur).toEqual({ nom: 'Agathe', pays: 'FR' });
    expect(ici()).toMatchObject({ envoye: false });

    const b = await page((_, corps) => json({ joueur: corps }));
    expect(b.joueurs.lire()).toMatchObject({ joueur: { nom: 'Agathe' }, cherche: false });
    await b.reconnaitre();
    await vi.waitFor(() => expect(ici()).toMatchObject({ envoye: true }));
    expect(b.appels).toEqual(['PUT /api/joueur']);
  });

  it('un nom pris entre-temps se redemande, avec la raison et la proposition', async () => {
    localStorage.setItem(CLEF, JSON.stringify({ nom: 'Paul', pays: 'FR', envoye: false }));
    const a = await page(() => json({ erreur: 'Paul, il y en a déjà un.', code: 'nom_pris' }, 409));
    await a.renvoyer();
    expect(a.joueurs.lire()).toMatchObject({ joueur: null, aRevoir: { nom: 'Paul', avis: 'Paul, il y en a déjà un.' } });
    expect(a.proposition()).toEqual({ nom: 'Paul', pays: 'FR' });
    await expect(a.sePresenter({ nom: 'Paul', pays: 'FR' })).rejects.toThrow('déjà un');
  });

  it('deux écrans renvoient le nom en même temps : un seul envoi part', async () => {
    localStorage.setItem(CLEF, JSON.stringify({ nom: 'Paul', pays: 'FR', envoye: false }));
    const a = await page(async (_, corps) => { await new Promise((r) => setTimeout(r, 5)); return json({ joueur: corps }); });
    void a.reconnaitre();
    await Promise.all([a.renvoyer(), a.renvoyer()]);
    expect(a.appels).toEqual(['PUT /api/joueur']);
    expect(ici()).toMatchObject({ nom: 'Paul', envoye: true });
  });

  it('la réponse s’est perdue : le même jeton repart, page rechargée comprise, puis s’oublie', async () => {
    const vus: unknown[] = [];
    const a = await page((_, corps) => { vus.push((corps as { jeton?: string } | null)?.jeton); return Promise.reject(new TypeError('coupé')); });
    await a.sePresenter({ nom: 'Mathilde', pays: 'FR' });
    const b = await page((_, corps) => { vus.push((corps as { jeton?: string } | null)?.jeton); return json({ joueur: corps }); });
    await b.renvoyer();
    expect(vus[0]).toMatch(/^[\w-]{16,64}$/);
    expect(vus[1]).toBe(vus[0]);
    expect(localStorage.getItem('auvergne.jeton.v1')).toBeNull();
  });

  it('deux boutons touchés en attendant : seul le dernier agit, une fois', async () => {
    const a = await page(async () => { await new Promise((r) => setTimeout(r, 5)); return json({ joueur: { nom: 'Loïc', pays: 'FR' } }); });
    const [un, deux] = [vi.fn(), vi.fn()];
    a.exiger(un);
    a.exiger(deux);
    await vi.waitFor(() => expect(deux).toHaveBeenCalledOnce());
    expect(un).not.toHaveBeenCalled();
    expect(a.joueurs.lire().demande).toBeNull();
  });

  it('les parties finies sans réseau attendent toutes leur tour, et ne partent qu’une fois reçues', async () => {
    localStorage.setItem(CLEF, JSON.stringify({ nom: 'Loïc', pays: 'FR', envoye: true }));
    localStorage.setItem('auvergne.a-compter.v1', JSON.stringify([{ slot: { id: 'une' } }, { slot: { id: 'deux' } }]));
    const a = await page(() => json({ compte: null, raison: null, moi: null }));
    for (const statut of [502, 503, 429]) {
      vi.stubGlobal('fetch', async () => new Response('<html>', { status: statut }));
      await a.compterLaPartieGardee();
      expect(JSON.parse(localStorage.getItem('auvergne.a-compter.v1')!)).toHaveLength(2);
    }
    expect(a.appels).toEqual([]);
    vi.stubGlobal('fetch', async () => json({}));
    await a.compterLaPartieGardee();
    expect(a.appels).toEqual(['POST /api/classement/partie', 'POST /api/classement/partie']);
    expect(localStorage.getItem('auvergne.a-compter.v1')).toBeNull();
  });

  it('un serveur en panne ne fait oublier personne', async () => {
    localStorage.setItem(CLEF, JSON.stringify({ nom: 'Mathilde', pays: 'CH', envoye: true }));
    for (const s of [muet, () => new Response('<html>502</html>', { status: 502 }), () => json({ erreur: 'La base se réveille.', code: 'stockage_indisponible' }, 503)] as Serveur[]) {
      const a = await page(s);
      await a.reconnaitre();
      expect(a.joueurs.lire()).toMatchObject({ joueur: { nom: 'Mathilde' }, cherche: false });
    }
  });

  it('retiré du classement ailleurs, on le redemande ici', async () => {
    localStorage.setItem(CLEF, JSON.stringify({ nom: 'Mathilde', pays: 'CH', envoye: true }));
    const a = await page(() => json({ joueur: null }));
    await a.reconnaitre();
    expect(a.joueurs.lire().joueur).toBeNull();
    expect(a.proposition()).toEqual({ nom: 'Mathilde', pays: 'CH' });
  });
});

it('le pays proposé vient de l’horloge, puis de la langue, puis du Forez', async () => {
  const { paysProbable, nomDuPays, LISTE_DES_PAYS } = await page(muet);
  expect(paysProbable('Europe/Brussels', 'fr-FR')).toBe('BE');
  expect(paysProbable('Pacific/Noumea', 'fr-NC')).toBe('NC');
  expect(paysProbable('Etc/UTC', 'fr')).toBe('FR');
  expect(nomDuPays('CH')).toBe('Suisse');
  const tous = LISTE_DES_PAYS.flatMap((g) => g.pays);
  expect(new Set(tous).size).toBe(tous.length);
});

it('le détail des points se lit comme une phrase', async () => {
  const { detail, place } = await import('../jeu/classement.js');
  const c = { points: 320, victoire: true, rang: 1, maisons: 4, cousins: 1, ordinateurs: 2, guerre: true };
  expect(detail(c).replace(/\u00a0/g, ' ')).toBe('1 joueur et 2 ordinateurs derrière vous · victoire ×2 · grande guerre ×2');
  expect(detail({ ...c, points: 0 })).toContain('à partir du jour 8');
  expect(detail({ ...c, points: 0, cousins: 0, ordinateurs: 0 })).toContain('finir debout');
  expect([place(1), place(2), place(12)]).toEqual(['1er', '2e', '12e']);
});
