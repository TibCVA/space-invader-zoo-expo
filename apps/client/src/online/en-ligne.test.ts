/**
 * Une partie en ligne vue du navigateur : le vrai magasin, le vrai relais, la
 * vraie session, contre un serveur de papier. Chaque bloc rejoue un défaut
 * constaté en jeu.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { activeUnit, chooseCombatAction, computePath, createGame, startCombat, type GameSetup, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { CARTES, CARTE_DU_JOUR, construireMonde } from '@auvergne/map/versions';
import { POLL_INTERVALS } from '@auvergne/protocol';
import { ecrireLocal, lireLocal } from '../state/persistence.js';
import { chargerPartie, dispatch, getState, quitterPartie, reinitialiser, selectionner } from '../state/store.js';
import { installerTransport } from './api.js';
import { installerPartieEnLigne, rupture, signalerRupture, suivrePartie } from './partie.js';
import { reinitialiserRappels } from './rappels.js';
import { couperRelais, toutExpedier } from './relais.js';
import { CODE, serveurDePapier, setupDePapier } from './serveur-de-papier.js';
import { reinitialiserSessions, retenirSession } from './session.js';

let world: WorldMap;
let setup: GameSetup;
let s: ReturnType<typeof serveurDePapier>;
const autres: string[] = [];

beforeAll(async () => {
  bootstrapEngine();
  setup = setupDePapier();
  world = await construireMonde(setup.mapVersion, setup.seed);
});

beforeEach(() => {
  vi.useFakeTimers();
  const boite = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => boite.get(k) ?? null, setItem: (k: string, v: string) => void boite.set(k, v), removeItem: (k: string) => void boite.delete(k) });
  vi.stubGlobal('fetch', (u: string, i?: RequestInit) => (autres.push(`${i?.method ?? 'GET'} ${u}`), Promise.resolve(new Response('{}'))));
  autres.length = 0;
  s = serveurDePapier(setup, world);
  installerTransport(s.transport);
});

afterEach(() => {
  couperRelais();
  reinitialiserSessions();
  reinitialiserRappels();
  reinitialiser();
  installerTransport(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const passer = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const jeu = (): NonNullable<ReturnType<typeof getState>['game']> => getState().game!;
const entrer = (): Promise<void> => installerPartieEnLigne(s.etat(s.moi));

describe('la main revient toute seule', () => {
  it('après ma fin de tour, la page ouverte voit la main revenir', async () => {
    const session = retenirSession(CODE);
    await passer(500);
    await entrer();
    expect(session.getSnapshot().monTour).toBe(true);
    expect(dispatch({ type: 'EndTurn' }).ok).toBe(true);
    await passer(500);
    expect(session.getSnapshot().monTour).toBe(false);
    /* la fenêtre « La table » lit le salon : c'est elle qui propose de passer le tour de l'absent */
    expect(session.getSnapshot().salon?.activePlayer).toBe(session.getSnapshot().activePlayer);
    s.jouer({ type: 'EndTurn' });
    await passer(6_000);
    expect(session.getSnapshot().monTour).toBe(true);
    expect(session.getSnapshot().seq).toBe(s.seq());
  });

  it('qui arrive en cours de route choisit sa place sans se faire gronder', async () => {
    const session = retenirSession(CODE);
    await passer(500);
    const { salon } = session.getSnapshot();
    session.adopterSalon({ ...salon!, monSlot: null });
    const vu = vi.fn(s.transport);
    installerTransport(async (u, i) => {
      const r = await vu(u, i);
      return /\/pouls/.test(String(u)) ? new Response(JSON.stringify({ ...((await r.clone().json()) as object), seq: 99 })) : /\/etat/.test(String(u)) ? new Response('{}', { status: 403 }) : /parties\/[^/]+$/.test(String(u)) ? new Response(JSON.stringify({ ...((await r.clone().json()) as object), monSlot: null })) : r;
    });
    void session.rafraichir();
    await passer(500);
    expect(session.getSnapshot().erreur).toBeNull();
    expect(vu.mock.calls.some(([u]) => String(u).includes('/etat'))).toBe(false);
  });

  it('qui reprend sa maison retrouve la partie, même si personne n’a joué entre-temps', async () => {
    let assis = false;
    installerTransport(async (u, i) => {
      const r = await s.transport(u, i);
      return /parties\/[^/]+$/.test(String(u)) && !assis ? new Response(JSON.stringify({ ...((await r.clone().json()) as object), monSlot: null })) : r;
    });
    const session = retenirSession(CODE);
    await passer(500);
    expect(session.getSnapshot().etat).toBeNull();
    expect(session.getSnapshot().seq).toBe(s.seq());
    assis = true;
    session.adopterSalon({ ...session.getSnapshot().salon!, monSlot: s.moi });
    void session.rafraichir();
    await passer(500);
    expect(session.getSnapshot().etat).not.toBeNull();
    expect(session.getSnapshot().monTour).toBe(true);
  });

  it('explorer sa carte n’empêche pas de prendre des nouvelles', async () => {
    s.jouer({ type: 'EndTurn' });
    const session = retenirSession(CODE);
    await passer(500);
    s.requetes.length = 0;
    for (let i = 0; i < 12; i++) {
      await passer(1_500);
      session.signalerGeste();
    }
    expect(s.requetes.filter((r) => r.includes('/pouls')).length).toBeGreaterThanOrEqual(3);
  });

  it('une page oubliée ralentit sans s’éteindre, et un geste la réveille', async () => {
    s.jouer({ type: 'EndTurn' });
    const session = retenirSession(CODE);
    await passer(POLL_INTERVALS.inactiviteMs + POLL_INTERVALS.actif);
    s.jouer({ type: 'EndTurn' });
    await passer(60_000);
    expect(session.getSnapshot().monTour).toBe(false);
    await passer(POLL_INTERVALS.assoupi);
    expect(session.getSnapshot().monTour).toBe(true);

    await entrer();
    expect(dispatch({ type: 'EndTurn' }).ok).toBe(true);
    await passer(POLL_INTERVALS.inactiviteMs + POLL_INTERVALS.actif);
    s.jouer({ type: 'EndTurn' });
    session.signalerGeste();
    await passer(500);
    expect(session.getSnapshot().monTour).toBe(true);
  });
});

describe('la partie solo ne craint rien', () => {
  it('jouer en ligne ne touche ni la sauvegarde de l’appareil, ni celle du serveur', async () => {
    const solo = createGame(setup, world);
    chargerPartie({ state: solo, world, setup, localPlayer: solo.activePlayer });
    ecrireLocal({ slot: { ...lireLocal()?.slot, id: 'auto-1', name: 'Ma partie solo' } as never, setup, state: '{}', commands: [] });
    await entrer();
    dispatch({ type: 'EndTurn' });
    await passer(3_000);
    expect(lireLocal()?.slot.name).toBe('Ma partie solo');
    expect(autres.filter((r) => r.includes('/api/saves'))).toEqual([]);
  });

  it('une partie ouverte après coup est locale, et le reste', async () => {
    await entrer();
    expect(getState().enLigne).toBe(CODE);
    quitterPartie();
    expect(getState().enLigne).toBeNull();
    const solo = createGame(setup, world);
    chargerPartie({ state: solo, world, setup, localPlayer: solo.activePlayer });
    expect(getState().enLigne).toBeNull();
    s.requetes.length = 0;
    dispatch({ type: 'EndTurn' });
    await passer(1_000);
    expect(s.requetes).toEqual([]);
  });
});

describe('des ordres rapprochés', () => {
  it('« Tout recruter » engage toutes les troupes', async () => {
    await entrer();
    const ville = Object.values(jeu().towns).find((t) => t.owner === s.moi)!;
    const leves = Object.entries(ville.available).filter(([, n]) => n > 0).slice(0, 2);
    expect(leves).toHaveLength(2);
    for (const [creature] of leves) expect(dispatch({ type: 'RecruitCreatures', town: ville.uid, creature, count: 1 }).ok).toBe(true);
    const voulu = jeu().towns[ville.uid]!.garrison;
    await passer(2_000);
    expect(s.jeu().towns[ville.uid]!.garrison).toEqual(voulu);
    expect(jeu().towns[ville.uid]!.garrison).toEqual(voulu);
    expect(getState().notice).toBeNull();
  });

  it('en bataille, le moteur ne recule jamais derrière l’écran', async () => {
    s.changer((g) => {
      const [a, d] = [s.moi, s.autre].map((p) => Object.values(g.heroes).find((h) => h.owner === p)!);
      a!.army = [{ creature: 'granit_t1', count: 40 }, { creature: 'granit_t2', count: 20 }, null, null, null, null, null];
      d!.army = [{ creature: 'granit_t1', count: 40 }, { creature: 'granit_t2', count: 20 }, null, null, null, null, null];
      g.combat = startCombat(g, { attacker: { player: s.moi, hero: a!.uid, army: a!.army }, defender: { player: s.autre, hero: d!.uid, town: null, army: d!.army }, terrain: 'plaine', region: 'centre', siege: false } as never);
      g.phase = 'combat';
    });
    await entrer();
    s.latence = 250;
    const suite: string[] = [];
    for (let i = 0; i < 6; i++) {
      const c = jeu().combat!;
      suite.push(activeUnit(c)!.uid);
      const r = dispatch({ type: 'CombatAction', action: chooseCombatAction(jeu(), c) });
      expect(r.ok, r.error).toBe(true);
      const vue = JSON.stringify(jeu().combat!.order) + jeu().combat!.activeIndex;
      await passer(300);
      expect(JSON.stringify(jeu().combat!.order) + jeu().combat!.activeIndex).toBe(vue);
    }
    await passer(5_000);
    expect(jeu().combat).toEqual(s.jeu().combat);
    expect(getState().notice).toBeNull();
  });
});

describe('la coupure de réseau', () => {
  it('l’ordre attend, puis part tout seul au retour du réseau', async () => {
    await entrer();
    s.coupe = true;
    dispatch({ type: 'EndTurn' });
    await passer(30_000);
    expect(s.jeu().activePlayer).toBe(s.moi);
    s.coupe = false;
    await passer(6_000);
    expect(s.jeu().activePlayer).toBe(s.autre);
    expect(jeu().activePlayer).toBe(s.autre);
  });

  it('un refus définitif ramène l’état du serveur', async () => {
    await entrer();
    s.refus = { code: 'commande_refusee', statut: 422 };
    dispatch({ type: 'EndTurn' });
    expect(jeu().activePlayer).toBe(s.autre);
    await passer(1_000);
    expect(jeu().activePlayer).toBe(s.moi);
    expect(getState().notice).toContain('Le serveur dit non.');
  });
});

describe('la page fermée avec des ordres en poche', () => {
  it('les redonne au retour si la partie n’a pas bougé, les oublie sinon', async () => {
    await entrer();
    s.coupe = true;
    dispatch({ type: 'EndTurn' });
    await passer(500);
    const notes = localStorage.getItem(`forez.ordres.${CODE}`)!;
    /* le réseau revient et l'ordre part : il ne reste rien à redonner */
    s.coupe = false;
    await passer(6_000);
    expect(localStorage.getItem(`forez.ordres.${CODE}`)).toBeNull();
    expect(s.jeu().activePlayer).toBe(s.autre);

    s = serveurDePapier(setup, world);
    installerTransport(s.transport);
    quitterPartie();
    localStorage.setItem(`forez.ordres.${CODE}`, notes);
    await entrer();
    await passer(1_000);
    expect(s.jeu().activePlayer).toBe(s.autre);

    s = serveurDePapier(setup, world);
    s.changer((g) => void (g.turn += 1));
    installerTransport(s.transport);
    quitterPartie();
    localStorage.setItem(`forez.ordres.${CODE}`, notes);
    await entrer();
    await passer(1_000);
    expect(s.jeu().activePlayer).toBe(s.moi);
  });

  /** Deux recrues puis la fin du tour, données coup sur coup. */
  const finirVite = (): string => {
    const ville = Object.values(jeu().towns).find((t) => t.owner === s.moi)!;
    const leves = Object.entries(ville.available).filter(([, n]) => n > 1).slice(0, 2);
    for (const [creature] of leves) expect(dispatch({ type: 'RecruitCreatures', town: ville.uid, creature, count: 1 }).ok).toBe(true);
    const voulu = JSON.stringify(jeu().towns[ville.uid]!.garrison);
    expect(dispatch({ type: 'EndTurn' }).ok).toBe(true);
    return voulu;
  };
  const garnison = (): string => JSON.stringify(Object.values(s.jeu().towns).find((t) => t.owner === s.moi)!.garrison);
  /** La page meurt : plus rien ne part, plus rien n'est lu, seules ses notes restent sur l'appareil. */
  const tuerLaPage = async (): Promise<void> => {
    const notes = localStorage.getItem(`forez.ordres.${CODE}`);
    installerTransport(() => Promise.resolve(new Response('{"erreur":"","code":"partie_introuvable"}', { status: 404 })));
    quitterPartie();
    couperRelais();
    await passer(10_000);
    if (notes !== null) localStorage.setItem(`forez.ordres.${CODE}`, notes);
    installerTransport(s.transport);
  };

  it('fermée après le premier ordre arrivé, elle fait partir la suite à la réouverture', async () => {
    await entrer();
    const voulu = finirVite();
    await passer(60); // le premier ordre est appliqué, sa réponse encore en chemin
    await tuerLaPage();
    expect(s.seq()).toBe(5);
    expect(s.jeu().activePlayer).toBe(s.moi);

    await entrer();
    expect(jeu().activePlayer).toBe(s.autre); // l'écran montre tout de suite le tour fini
    await passer(2_000);
    expect(s.jeu().activePlayer).toBe(s.autre);
    expect(garnison()).toBe(voulu);
    expect(s.seq()).toBe(7);
    expect(getState().notice).toBeNull();
  });

  it('en se cachant, elle fait tout partir d’un coup : la fin du tour arrive sans réouverture', async () => {
    await entrer();
    const voulu = finirVite();
    toutExpedier();
    await tuerLaPage();
    expect(s.jeu().activePlayer).toBe(s.autre);
    expect(garnison()).toBe(voulu);
    expect(s.seq()).toBe(7);

    /* le cousin a joué entre-temps : rien n'est rejoué, et personne ne crie au loup */
    s.jouer({ type: 'EndTurn' });
    await entrer();
    await passer(2_000);
    expect(s.seq()).toBe(8);
    expect(jeu().activePlayer).toBe(s.moi);
    expect(getState().notice).toBeNull();
  });

  it('dit ce qui est resté en plan quand la partie a avancé d’un autre appareil', async () => {
    await entrer();
    s.coupe = true;
    dispatch({ type: 'EndTurn' });
    await passer(100);
    await tuerLaPage();
    s.coupe = false;
    for (let i = 0; i < 3; i++) s.changer(() => undefined);
    await entrer();
    await passer(2_000);
    expect(s.jeu().activePlayer).toBe(s.moi);
    expect(jeu().activePlayer).toBe(s.moi);
    expect(getState().notice).toContain('avait avancé ailleurs');
    expect(localStorage.getItem(`forez.ordres.${CODE}`)).toBeNull();
  });

  it('un cousin s’assoit pendant mon tour : mes gestes passent, sans rien à refaire', async () => {
    await entrer();
    s.asseoir('Agathe s’assoit à la table.');
    const voulu = finirVite();
    await passer(3_000);
    expect(s.jeu().activePlayer).toBe(s.autre);
    expect(garnison()).toBe(voulu);
    expect(getState().notice ?? '').not.toContain('avait avancé ailleurs');
  });

  it('quitter l’écran ne perd pas l’ordre en route', async () => {
    await entrer();
    s.coupe = true;
    dispatch({ type: 'EndTurn' });
    quitterPartie();
    await passer(10_000);
    s.coupe = false;
    await passer(6_000);
    expect(s.jeu().activePlayer).toBe(s.autre);
    expect(getState().game).toBeNull();
  });
});

describe('le jeu a changé de version', () => {
  const ancien = '1.0.0-ancienne';
  const ouvrir = async (): Promise<unknown> => {
    installerTransport(s.transport);
    const essai = entrer().catch((e: unknown) => e);
    await passer(200);
    return essai;
  };

  it('joue sur la carte gardée par le serveur', async () => {
    s = serveurDePapier({ ...setup, mapVersion: ancien }, world);
    s.monde = { ...world, version: ancien } as WorldMap;
    expect(await ouvrir()).toBeUndefined();
    expect((getState().world as WorldMap & { version: string }).version).toBe(ancien);
    expect(getState().world!.terrain).toEqual(world.terrain);
  });

  it('sans carte gardée, l’explique au lieu de poser l’état sur un autre relief', async () => {
    s = serveurDePapier({ ...setup, mapVersion: ancien }, world);
    expect(signalerRupture(await ouvrir())).toBe(true);
    expect(rupture.lire().message).toContain('carte');
    expect(getState().game).toBeNull();
    rupture.poser({ message: null });
  });

  it('sur l’autre carte connue : celle du serveur, sinon la même refaite ici, mais jamais une d’une autre taille', async () => {
    const mapVersion = CARTES.find((c) => c.version !== CARTE_DU_JOUR)!.version;
    const autre = await construireMonde(mapVersion, setup.seed);
    s = serveurDePapier({ ...setup, mapVersion }, autre);
    expect(await ouvrir()).toBeUndefined();
    expect(getState().world).toEqual(autre);

    reinitialiser();
    s.monde = world;
    expect(signalerRupture(await ouvrir())).toBe(true);
    expect(getState().game).toBeNull();
    rupture.poser({ message: null });
  });

  it('un ordre refusé pour cette raison ouvre la même explication', async () => {
    await entrer();
    s.refus = { code: 'versions_incompatibles', statut: 409 };
    dispatch({ type: 'EndTurn' });
    await passer(1_000);
    expect(rupture.lire().message).toBe('Le serveur dit non.');
    rupture.poser({ message: null });
  });
});

describe('la chronique de l’absence', () => {
  it('raconte à mon retour tout ce que les autres ont fait, sans la météo', async () => {
    const session = retenirSession(CODE);
    await passer(200);
    await entrer();
    const cesser = suivrePartie(CODE);
    dispatch({ type: 'EndTurn' });
    await passer(500);
    s.changer((g) => void g.journal.push({ turn: g.turn, player: s.autre, text: 'Agathe prend la scierie.', kind: 'info', portee: 'publique' }));
    await passer(6_000);
    expect(session.getSnapshot().seq).toBe(s.seq());
    expect(getState().notice).toBeNull();
    s.jouer({ type: 'EndTurn' });
    await passer(6_000);
    expect(jeu().activePlayer).toBe(s.moi);
    expect(getState().notice).toBe('Pendant votre absence : Agathe prend la scierie.');
    cesser();
  });
});

describe('ce que le joueur regardait', () => {
  it('la sélection et la carte survivent à la réponse du serveur', async () => {
    await entrer();
    const h = Object.values(jeu().heroes).find((x) => x.owner === s.moi)!;
    selectionner({ kind: 'heros', uid: h.uid });
    const monde = getState().world;
    const but = [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [0, 3]].map(([c, r]) => ({ col: h.at.col + c!, row: h.at.row + r! })).find((q) => computePath(world, jeu(), h, q)?.path.length)!;
    expect(dispatch({ type: 'MoveHero', hero: h.uid, to: but }).ok).toBe(true);
    await passer(1_000);
    expect(getState().selection).toEqual({ kind: 'heros', uid: h.uid });
    expect(getState().world).toBe(monde);
  });

  it('les chemins tiennent compte de ce que les autres ont joué', async () => {
    await entrer();
    const h = Object.values(jeu().heroes).find((x) => x.owner === s.moi)!;
    const chemin = (): readonly { col: number; row: number }[] => computePath(world, jeu(), jeu().heroes[h.uid]!, but)?.path ?? [];
    const but = [[4, 0], [-4, 0], [0, 4], [0, -4], [4, 4], [-4, -4]].map(([c, r]) => ({ col: h.at.col + c!, row: h.at.row + r! })).find((q) => (computePath(world, jeu(), h, q)?.path.length ?? 0) >= 3)!;
    const passage = chemin()[1]!;
    s.changer((g) => void (Object.values(g.heroes).find((x) => x.owner === s.autre)!.at = { ...passage }));
    await entrer();
    expect(chemin().slice(0, -1)).not.toContainEqual(passage);
  });
});
