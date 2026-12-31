/**
 * La régie face au serveur et aux pannes. Les scènes 3D sont de carton ; le
 * magasin et le moteur de règles sont les vrais.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HERO_DOWN_DAYS, applyCommand, chooseCombatAction, createGame, startCombat, type GameEvent, type GameSetup, type GameState, type PlayerId, type WorldMap } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import { installerTransport } from '../online/api.js';
import { brancherRelais, couperRelais, transmettre } from '../online/relais.js';
import { setupDePapier } from '../online/serveur-de-papier.js';
import type { Moteur } from '../rendu/moteur.js';
import { adopterEtatDuServeur, brancherRelaisDeCommandes, chargerPartie, consommerEvenements, dispatch, empilerEvenements, getState, passerLAppareil, poserNotice, previsualiserChemin, quitterPartie, reinitialiser, selectionner } from '../state/store.js';
import { navigate } from '../router.js';
import { memoireDe } from './nouvelles.js';
import { Regie } from './regie.js';
import { tableDeRevanche } from './revanche.js';
import { visageDe } from './tableaux.js';

const scenes = vi.hoisted(() => {
  const rien = (): void => undefined;
  const tard = (): Promise<void> => Promise.resolve();
  const carton = (): object => ({
    evenements: {}, cam: { placer: rien, voler: vi.fn(tard), cible: { x: 0, z: 0 } }, point: () => ({ x: 0, y: 0, z: 0 }), ecran: () => null, incanter: rien, deplacer: rien, ambiance: { heure: 0.3 }, etiquettes: { remove: rien },
    acheverLesMarches: rien, synchroniser: rien, reglerHeure: rien, choisir: rien, montrerChemin: rien, montrerPortee: rien, montrerGuets: rien, montrerEtats: rien, marcher: tard, nuit: tard, aube: tard, liberer: rien, ouverture: tard, jouer: tard, victoire: tard,
  });
  return { carte: vi.fn(async () => carton()), combat: vi.fn(async () => carton()), cite: vi.fn(async () => carton()) };
});
vi.mock('../carte/aventure.js', () => ({ SceneAventure: { creer: scenes.carte } }));
vi.mock('../combat/scene.js', () => ({ SceneCombat: { creer: scenes.combat } }));
vi.mock('../cite/scene.js', () => ({ SceneCite: { creer: scenes.cite }, vitrine: () => ({}) }));
vi.mock('../landing/audio-bridge.js', () => ({ demarrerTheme: () => undefined, jouerEffet: () => undefined, reglerAmbiance: () => undefined, reglerTension: () => undefined, taireTheme: () => undefined }));

let world: WorldMap;
let setup: GameSetup;
let depart: GameState;
let moi: PlayerId;
let autre: PlayerId;
let regie: Regie;
const perdu = new TypeError('Failed to fetch dynamically imported module');

beforeAll(() => {
  bootstrapEngine();
  setup = setupDePapier();
  world = buildWorld(setup.seed);
  depart = createGame(setup, world);
  moi = depart.activePlayer;
  autre = depart.turnOrder.find((p) => p !== moi)!;
});
beforeEach(() => {
  const l = { origin: '', pathname: '/', search: '', hash: '#/partie' };
  vi.stubGlobal('location', l);
  vi.stubGlobal('history', { replaceState: (_a: unknown, _b: string, u: string) => void (l.hash = u.slice(u.indexOf('#'))) });
  vi.stubGlobal('document', { body: { append: () => undefined } });
  regie = new Regie({ montrer: () => undefined, reposer: () => undefined, appreter: () => Promise.resolve(), voiler: () => Promise.resolve() } as unknown as Moteur);
});
afterEach(() => {
  /* abonnée au magasin, elle prendrait les événements des essais suivants */
  regie['suivre'] = async () => undefined;
  reinitialiser();
  vi.unstubAllGlobals();
  for (const s of Object.values(scenes)) s.mockClear();
});

const etat = (): ReturnType<Regie['etat']['lire']> => regie.etat.lire();
const modifie = (f: (g: GameState) => void): GameState => {
  const g = structuredClone(getState().game ?? depart);
  f(g);
  return g;
};
const ouvrir = async (f: (g: GameState) => void = () => undefined): Promise<void> => {
  chargerPartie({ state: modifie(f), world, setup, localPlayer: moi, enLigne: 'FOREZ-7K2P' });
  await regie.entrer();
};
const recevoir = (f: (g: GameState) => void): void => adopterEtatDuServeur(modifie(f), setup);
const bataille = (g: GameState, count = 30): void => {
  const [a, d] = [moi, autre].map((p) => Object.values(g.heroes).find((h) => h.owner === p)!);
  a!.army = [{ creature: 'granit_t1', count }, { creature: 'granit_t2', count: 20 }, null, null, null, null, null];
  d!.army = [{ creature: 'granit_t1', count: 30 }, null, null, null, null, null, null];
  g.combat = startCombat(g, { attacker: { player: moi, hero: a!.uid, army: a!.army }, defender: { player: autre, hero: d!.uid, town: null, army: d!.army }, terrain: 'plaine', region: 'centre', siege: false } as never);
  g.phase = 'combat';
};

/** La même partie sur cet appareil, l'autre maison menée par l'ordinateur. */
const enSolo = async (f: (g: GameState) => void = () => undefined): Promise<void> => {
  const kind = 'ia' as const;
  chargerPartie({ state: modifie((g) => { g.players[autre]!.kind = kind; f(g); }), world, setup: { ...setup, players: setup.players.map((p) => (p.id === autre ? { ...p, kind } : p)) }, localPlayer: moi });
  regie.hate = 0.01;
  await regie.entrer();
};
/** Pose un capitaine rival au pied de la capitale du joueur. */
const paraitre = (g: GameState): void => {
  const lui = Object.values(g.heroes).find((h) => h.owner === autre)!;
  lui.inTown = null;
  lui.at = { ...g.towns[g.players[moi]!.towns[0]!]!.at };
};

describe('les rivaux', () => {
  it('on n’annonce personne avant que son pion soit là', async () => {
    await enSolo();
    regie['souffler'] = async () => undefined;
    regie['deroule'] = true;
    paraitre(getState().game!);
    const vus = (): number => etat().annonces.filter((a) => a.titre.endsWith('est en vue !')).length;
    /* le moteur a de l'avance : la marche qui l'amène reste à raconter */
    empilerEvenements([{ type: 'TurnEnded', player: autre } as GameEvent]);
    await regie['derouler']([]);
    expect(vus()).toBe(0);
    consommerEvenements();
    await regie['derouler']([]);
    expect(vus()).toBe(1);
  });

  it('un capitaine inconnu paraît : la caméra y va, il se présente, et l’on n’en parle plus', async () => {
    await enSolo();
    const g = getState().game!;
    paraitre(g);
    dispatch({ type: 'BuildInTown', town: g.players[moi]!.towns[0]!, building: 'palissade' });
    await vi.waitFor(() => expect(etat().annonces.some((a) => a.titre.endsWith('est en vue !'))).toBe(true), 4000);
    expect(regie.carte!.cam.voler).toHaveBeenCalled();
    dispatch({ type: 'EndTurn' });
    await new Promise((r) => setTimeout(r, 60));
    expect(etat().annonces.filter((a) => a.titre.includes('en vue'))).toHaveLength(1);
  });

  it('un rival qui passe ne se montre que tant qu’on le voit, et la vue revient', async () => {
    await enSolo();
    const g = structuredClone(getState().game!);
    const lui = Object.values(g.heroes).find((h) => h.owner === autre)!;
    const { row } = g.towns[g.players[moi]!.towns[0]!]!.at;
    const chemin = Array.from({ length: 12 }, (_, i) => ({ col: 20 + i, row }));
    const { fog } = g.players[moi]!;
    fog.fill(1);
    for (const i of [3, 4, 5, 6, 7]) fog[row * world.cols + 20 + i] = 2;
    const carte = regie.carte!;
    const { cible } = carte.cam;
    const marches = vi.spyOn(carte, 'marcher').mockImplementation(async (_, p, o) => void (o!.suivre && Object.assign(cible, { x: p.at(-1)!.col, z: p.at(-1)!.row })));
    const sauts = vi.spyOn(carte, 'deplacer');
    chargerPartie({ state: g, world, setup: getState().setup!, localPlayer: moi });
    regie['souffler'] = async () => undefined;
    await regie['derouler']([{ type: 'HeroMoved', hero: lui.uid, path: chemin, cost: 0 } as unknown as GameEvent]);
    const vues = marches.mock.calls.map(([, p, o]) => [p[0]!.col - 20, p.at(-1)!.col - 20, o!.suivre]);
    /* il paraît, s'arrête pour se présenter, repart, et s'enfonce sans la caméra */
    expect(vues).toEqual([[3, 5, true], [6, 7, true], [8, 9, false]]);
    expect(sauts.mock.calls.map(([, p]) => p.col - 20)).toEqual([2, 11]);
    expect(vi.mocked(carte.cam.voler).mock.lastCall!.slice(0, 2)).toEqual([0, 0]);
    expect(etat().annonces.filter((a) => a.titre.endsWith('est en vue !'))).toHaveLength(1);
  });

  it('le premier matin, on se présente, et une seule fois', async () => {
    await enSolo();
    await vi.waitFor(() => expect(etat().presentation).toBe(true));
    regie.seRetirer();
    await regie.entrer();
    await new Promise((r) => setTimeout(r, 60));
    expect(etat().presentation).toBe(false);
  });

  it('qui finit son tour sans attendre retrouve la nouvelle un matin plus calme', async () => {
    await enSolo((g) => { g.turn = 2; });
    const prendre = (f: (g: GameState) => void): void => { const g = structuredClone(getState().game!); f(g); chargerPartie({ state: g, world, setup: getState().setup!, localPlayer: moi }); };
    const dites = (): number => etat().annonces.filter((a) => a.titre.includes('s’installe')).length;
    prendre((g) => { g.turn = 3; Object.values(g.towns).find((t) => !t.owner && !t.isCapital)!.owner = autre; });
    prendre((g) => { g.turn = 4; });
    await vi.waitFor(() => expect(regie['tue']).not.toBeNull());
    expect(dites()).toBe(0);
    prendre((g) => { g.turn = 5; });
    await vi.waitFor(() => expect(dites()).toBe(1));
  });

  it('une partie déjà commencée se rouvre sans présentations ni vieilles nouvelles', async () => {
    await enSolo((g) => {
      g.turn = 9;
      Object.values(g.towns).find((t) => !t.owner)!.owner = autre;
      paraitre(g);
    });
    await new Promise((r) => setTimeout(r, 60));
    expect([etat().presentation, etat().annonces]).toEqual([false, []]);
  });

  /* en ligne, le serveur l'écrit déjà dans le nom */
  it.each(['Agathe', 'Agathe (ordinateur)'])('pendant son tour, l’attente dit une fois que c’est l’ordinateur : %s', async (name) => {
    /* l'ordinateur a vite fini : on retient ce qui s'est affiché */
    const poses = vi.spyOn(regie as unknown as { poser(e: { attente?: string | null }): void }, 'poser');
    await enSolo((g) => {
      g.activePlayer = autre;
      g.players[autre]!.name = name;
    });
    expect(poses.mock.calls.map(([e]) => e.attente).filter(Boolean)).toContain('Agathe (ordinateur)');
  });
});

describe('ce qui arrive du serveur', () => {
  it('la main revient : l’attente se lève et le jour s’annonce, une seule fois', async () => {
    await ouvrir((g) => void (g.activePlayer = autre));
    expect(etat().attente).toBe(depart.players[autre]!.name);
    recevoir((g) => {
      g.activePlayer = moi;
      g.turn = 2;
    });
    await vi.waitFor(() => expect(etat().jour?.titre).toBe('Jour 2'));
    expect(etat().attente).toBeNull();
    const { clef } = etat().jour!;
    recevoir(() => undefined);
    await vi.waitFor(() => expect(etat().occupe).toBe(false));
    expect(etat().jour!.clef).toBe(clef);
  });

  it('la partie s’est finie pendant le tour d’un autre : l’écran de fin s’ouvre', async () => {
    await ouvrir((g) => void (g.activePlayer = autre));
    recevoir((g) => {
      g.phase = 'termine';
      g.winner = autre;
      g.endReason = 'Toutes les autres bannières sont tombées.';
    });
    await vi.waitFor(() => expect(etat().fin).toEqual({ gagne: false, raison: 'Toutes les autres bannières sont tombées.' }));
  });

  it('ma maison est tombée et les autres continuent : on me le dit', async () => {
    await ouvrir((g) => void (g.activePlayer = autre));
    recevoir((g) => void (g.players[moi]!.alive = false));
    await vi.waitFor(() => expect(etat().fin?.gagne).toBe(false));
  });

  it('la bataille d’un cousin ne m’est pas confiée', async () => {
    await ouvrir((g) => {
      bataille(g);
      g.activePlayer = autre;
    });
    expect(etat().prelude).toBeNull();
  });

  it('un assaut attend la vraie garnison : le serveur la dit, l’écran ne la devine pas', async () => {
    let repondre: (r: Response) => void = () => undefined;
    installerTransport(() => new Promise((r) => (repondre = r)));
    await ouvrir();
    brancherRelais({ code: 'FOREZ-7K2P', seq: 4, monSlot: moi }, () => recevoir((g) => bataille(g, 12)));
    transmettre({ type: 'EndTurn' });
    recevoir((g) => bataille(g, 300)); // ce que l'écran croit, garnison vue de loin
    await new Promise((r) => setTimeout(r, 50));
    expect(etat().prelude).toBeNull();

    repondre(new Response(JSON.stringify({ seq: 5, journal: [], toursIa: [], etat: null })));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    expect(etat().prelude!.units[0]!.count).toBe(12);
    couperRelais();
    installerTransport(null);
  });

  /** les champs montés par la régie de cet essai : celles des essais précédents écoutent encore le magasin */
  const champs = (): Promise<{ liberer: () => void }>[] =>
    (scenes.combat.mock.calls as unknown[][]).flatMap(([m], i) => (m === regie.moteur ? [scenes.combat.mock.results[i]!.value as Promise<{ liberer: () => void }>] : []));

  it('le champ de bataille se prépare pendant l’annonce, une seule fois', async () => {
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(champs()).toHaveLength(1), { timeout: 2000 });
    expect(etat().lieu).toBe('carte');
    await regie.livrer();
    expect(etat().lieu).toBe('combat');
    expect(champs()).toHaveLength(1);
  });

  it('une nouvelle pendant que la bataille s’ouvre ne la repropose pas, et on n’y entre qu’une fois', async () => {
    let lever: () => void = () => undefined;
    regie.moteur.voiler = () => new Promise((r) => (lever = r));
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    const entree = regie.livrer();
    poserNotice('Partie gardée.'); // la sauvegarde automatique, le plus souvent
    void regie.livrer(); // un doigt impatient
    expect(etat().prelude).toBeNull();
    lever();
    await vi.waitFor(() => expect(etat().lieu).toBe('combat'));
    poserNotice('Partie gardée.');
    expect(etat().prelude).toBeNull();
    lever();
    await entree;
    expect(etat()).toMatchObject({ lieu: 'combat', prelude: null, occupe: false, arene: 1 });
    expect(champs()).toHaveLength(1);
  });

  it('réglé sans être mené, le champ préparé est rendu', async () => {
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(champs()).toHaveLength(1), { timeout: 2000 });
    const rendue = vi.spyOn(await champs()[0]!, 'liberer');
    const g = getState().game!;
    regie.deleguer();
    expect(etat()).toMatchObject({ prelude: null, bilan: { propose: true } });
    expect(getState().game).toBe(g); // un aperçu : la partie n'a pas bougé
    expect(rendue).not.toHaveBeenCalled();

    const { survivorsA, survivorsB } = applyCommand(g, { type: 'AutoResolveCombat' }, getState().world!).events.find((e) => e.type === 'CombatEnded')!;
    const annonces = (camp: 0 | 1): [string, number][] => etat().bilan!.apres.units.filter((u) => u.side === camp && u.alive).map((u) => [u.creature, u.count]);
    expect(annonces(0)).toEqual(survivorsA.map((s) => [s.creature, s.count]));
    expect(annonces(1)).toEqual(survivorsB.map((s) => [s.creature, s.count]));
    regie.accepter();
    expect(getState().game!.combat).toBeNull();
    await vi.waitFor(() => expect(rendue).toHaveBeenCalledTimes(1));
    expect(etat().bilan).toBeNull();
  });

  it('résultat refusé : la même bataille se mène à la main, et rien n’est parti au serveur', async () => {
    const envoye = vi.fn();
    brancherRelaisDeCommandes(envoye);
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    const g = getState().game!;
    regie.deleguer();
    regie.refuser();
    await vi.waitFor(() => expect(etat()).toMatchObject({ lieu: 'combat', occupe: false, bilan: null, prelude: null }));
    expect(getState().game).toBe(g);
    expect(etat().combat).toBe(g.combat);
    /* au milieu de la mêlée aussi : on regarde, et on reprend la main */
    regie.deleguer();
    regie.refuser();
    expect(etat()).toMatchObject({ lieu: 'combat', bilan: null, combat: g.combat });
    expect(envoye).not.toHaveBeenCalled();
    regie.deleguer();
    regie.accepter();
    expect(envoye.mock.calls).toEqual([[{ type: 'AutoResolveCombat' }]]);
    brancherRelaisDeCommandes(() => undefined);
  });

  it('quitter pendant un geste de la scène ne fige pas la partie suivante', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const jamais = (): Promise<void> => new Promise(() => undefined);
    const partir = (): void => {
      regie.quitter();
      quitterPartie();
    };
    /* la bataille s'ouvrait */
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(champs()).toHaveLength(1), { timeout: 2000 });
    Object.assign(await champs()[0]!, { ouverture: jamais });
    void regie.livrer();
    await vi.waitFor(() => expect(etat().lieu).toBe('combat'));
    partir();
    expect(etat().lieu).toBe('menu');
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    partir();
    /* la nuit tombait sur la carte ; une autre partie, un autre pays */
    await ouvrir();
    Object.assign(regie.carte!, { nuit: jamais });
    empilerEvenements([{ type: 'TurnEnded', player: moi } as GameEvent]);
    await vi.waitFor(() => expect(regie['deroule']).toBe(true));
    partir();
    chargerPartie({ state: modifie((g) => bataille(g)), world: { ...world }, setup, localPlayer: moi, enLigne: 'FOREZ-7K2P' });
    await regie.entrer();
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
  });

  it('sorti du siège d’ouverture puis revenu aussitôt : il s’ouvre ; sorti pour de bon, rien ne recouvre l’accueil', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    void regie.ouvrirLeSiege();
    regie.quitterLeSiege();
    await regie.ouvrirLeSiege();
    expect(etat()).toMatchObject({ lieu: 'combat', chargement: null });
    expect(scenes.combat).toHaveBeenCalledTimes(1);
    regie.quitterLeSiege();
    /* le voile tombait déjà */
    let tombe = (): void => undefined;
    Object.assign(regie.moteur, { voiler: () => new Promise<void>((r) => (tombe = r)) });
    const ouverture = regie.ouvrirLeSiege();
    await vi.waitFor(() => expect(etat().lieu).toBe('combat'), { timeout: 20000 });
    regie.quitterLeSiege();
    Object.assign(regie.moteur, { voiler: () => Promise.resolve() });
    tombe();
    await ouverture;
    await new Promise((r) => setTimeout(r, 250));
    expect(etat()).toMatchObject({ lieu: 'menu', chargement: null });
    expect(getState().game).toBeNull();
  });

  it('en pleine bataille, l’écran suit celle du serveur', async () => {
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    await regie.livrer();
    const g = getState().game!;
    expect(await regie.agir(chooseCombatAction(g, g.combat!)!)).toBe(true);
    expect(champs()).toHaveLength(1);

    recevoir((x) => bataille(x, 12));
    await vi.waitFor(() => expect(etat().combat).toEqual(getState().game!.combat));
    expect(champs()).toHaveLength(2);

    recevoir((x) => {
      x.combat = null;
      x.phase = 'aventure';
    });
    await vi.waitFor(() => expect(etat().lieu).toBe('carte'));
  });

  it('rouvrir la partie déjà chargée lève l’écran d’attente', async () => {
    await ouvrir();
    regie.patienter('On déplie la carte du Forez…');
    await regie.entrer();
    expect(etat().chargement).toBeNull();
  });
});

describe('une scène qui ne se charge pas ne bloque jamais l’écran', () => {
  it('la carte : retour au menu, et on peut réessayer', async () => {
    scenes.carte.mockRejectedValueOnce(perdu);
    await ouvrir();
    expect(etat()).toMatchObject({ lieu: 'menu', chargement: null });
    expect(location.hash).toBe('#/');
    expect(getState().notice).not.toBeNull();
    await regie.entrer();
    expect(etat()).toMatchObject({ lieu: 'carte', chargement: null });
  });

  it('la bataille : le choix est reproposé', async () => {
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    scenes.combat.mockRejectedValueOnce(perdu);
    await regie.livrer();
    expect(etat()).toMatchObject({ lieu: 'carte', chargement: null, occupe: false });
    expect(etat().prelude).not.toBeNull();
  });

  it('la cité : retour à la carte', async () => {
    await ouvrir();
    scenes.cite.mockRejectedValueOnce(perdu);
    await regie.entrerEnCite(getState().game!.players[moi]!.towns[0]!);
    expect(etat()).toMatchObject({ lieu: 'carte', cite: null, occupe: false });
    expect(location.hash).toBe('#/partie');
  });
});

describe('les portes de la cité', () => {
  const cite = (): string => depart.players[moi]!.towns[0]!;
  it('« retour » pendant qu’elles s’ouvrent : on revient à la carte, sans rester entre deux', async () => {
    await ouvrir();
    location.hash = `#/partie/cite/${cite()}`;
    let ouvrirLesPortes = (): void => undefined;
    const libere = vi.fn();
    /* la cité derrière le menu se charge par la même porte : on ne retient que celle-ci */
    const carton = scenes.cite.getMockImplementation()!;
    scenes.cite.mockImplementation(((_m: unknown, t: { uid?: string }) => (t.uid === cite() ? new Promise<object>((r) => (ouvrirLesPortes = () => r({ liberer: libere }))) : carton())) as never);
    const entree = regie.entrerEnCite(cite() as never);
    await vi.waitFor(() => expect(scenes.cite).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ uid: cite() }), expect.anything(), expect.anything()));
    scenes.cite.mockImplementation(carton);
    location.hash = '#/partie';
    ouvrirLesPortes();
    await entree;
    expect(etat()).toMatchObject({ lieu: 'carte', cite: null, occupe: false });
    expect(libere).toHaveBeenCalled();
    expect(regie.cite).toBeNull();
  });

  it('une bataille attend : la cité ne s’ouvre pas dessous, et sa porte reste bonne à toucher', async () => {
    await ouvrir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    scenes.cite.mockClear();
    location.hash = `#/partie/cite/${cite()}`;
    await regie.entrerEnCite(cite() as never);
    expect(scenes.cite).not.toHaveBeenCalled();
    expect(etat()).toMatchObject({ lieu: 'carte', cite: null });
    expect(location.hash).toBe('#/partie');
  });

  it('une bataille s’annonce pendant qu’elles s’ouvrent : elle passe d’abord', async () => {
    await ouvrir();
    location.hash = `#/partie/cite/${cite()}`;
    let ouvrirLesPortes: (() => void) | null = null;
    const libere = vi.fn();
    const carton = scenes.cite.getMockImplementation()!;
    scenes.cite.mockImplementation(((_m: unknown, t: { uid?: string }) => (t.uid === cite() ? new Promise<object>((r) => (ouvrirLesPortes = () => r({ liberer: libere }))) : carton())) as never);
    const entree = regie.entrerEnCite(cite() as never);
    await vi.waitFor(() => expect(ouvrirLesPortes).not.toBeNull());
    scenes.cite.mockImplementation(carton);
    recevoir((g) => bataille(g));
    await vi.waitFor(() => expect(etat().prelude).not.toBeNull());
    ouvrirLesPortes!();
    await entree;
    expect(libere).toHaveBeenCalled();
    expect(etat()).toMatchObject({ lieu: 'carte', cite: null, occupe: false });
    expect(location.hash).toBe('#/partie');
    await regie.livrer();
    expect(etat().lieu).toBe('combat');
  });

  it('touchée deux fois de suite : une seule cité reste, la dernière', async () => {
    await ouvrir();
    navigate(`#/partie/cite/${cite()}`);
    const portes: (() => void)[] = [];
    const faites: { liberer: ReturnType<typeof vi.fn>; evenements: object }[] = [];
    const carton = scenes.cite.getMockImplementation()!;
    scenes.cite.mockImplementation(((_m: unknown, t: { uid?: string }) => {
      if (t.uid !== cite()) return carton();
      const c = { liberer: vi.fn(), evenements: {} };
      faites.push(c);
      return new Promise((r) => portes.push(() => r(c)));
    }) as never);
    const premiere = regie.entrerEnCite(cite() as never);
    await vi.waitFor(() => expect(faites).toHaveLength(1));
    const seconde = regie.entrerEnCite(cite() as never);
    await vi.waitFor(() => expect(faites).toHaveLength(2));
    portes.forEach((f) => f());
    await Promise.all([premiere, seconde]);
    /* la première finit de se monter pour rien, et s'en va */
    await vi.waitFor(() => expect(faites.map((c) => c.liberer.mock.calls.length).sort()).toEqual([0, 1]));
    scenes.cite.mockImplementation(carton);
    expect(regie.cite).toBe(faites.find((c) => !c.liberer.mock.calls.length));
    expect(etat()).toMatchObject({ lieu: 'cite', cite: cite(), occupe: false });
  });
});

describe('aux remparts', () => {
  /** L'ordinateur a la main et vient d'attaquer `cible` ; l'écran est chez `ecran`. */
  const attaque = async (cible: PlayerId, ecran: PlayerId, humains: readonly PlayerId[]): Promise<void> => {
    const lui = depart.turnOrder.find((p) => !humains.includes(p))!;
    const state = modifie((g) => {
      bataille(g);
      const c = g.combat!;
      const h = (p: PlayerId): string => Object.values(g.heroes).find((x) => x.owner === p)!.uid;
      c.attacker = { player: lui, hero: h(lui) };
      c.defender = { player: cible, hero: h(cible), town: null };
      g.players[lui]!.kind = 'ia';
      g.activePlayer = lui;
    });
    const joueurs = setup.players.map((p) => ({ ...p, kind: humains.includes(p.id) ? ('humain' as const) : ('ia' as const) }));
    chargerPartie({ state, world, setup: { ...setup, players: joueurs }, localPlayer: ecran });
    regie.hate = 0.01;
    await regie.entrer();
  };

  it('la bataille se propose au défenseur pendant le tour de l’ordinateur, et son ordre passe', async () => {
    await attaque(moi, moi, [moi]);
    await vi.waitFor(() => expect(etat().prelude?.defender.player).toBe(moi));
    expect(etat().passation).toBeNull();
    regie.deleguer();
    expect(etat().bilan).toMatchObject({ propose: true, camp: 1 });
    regie.accepter();
    expect(getState().notice).toBeNull();
    expect(getState().game!.combat).toBeNull();
    await vi.waitFor(() => expect(etat()).toMatchObject({ bilan: null, occupe: false }), 4000);
  });

  it('à plusieurs sur le même écran, on passe d’abord l’appareil à celui qu’on attaque', async () => {
    const tiers = 'P3' as PlayerId;
    await attaque(moi, moi, [moi]);
    /* l'écran était chez un autre joueur quand la cloche a sonné */
    passerLAppareil(tiers);
    regie.etat.poser({ prelude: null });
    await regie['suivre']();
    expect(etat()).toMatchObject({ passation: moi, prelude: null });
    regie.accepterPassation();
    expect(getState().localPlayer).toBe(moi);
    await vi.waitFor(() => expect(etat()).toMatchObject({ passation: null, prelude: { defender: { player: moi } } }));
  });

  it('l’escarmouche d’un joueur qui n’a pas l’appareil l’attend dans son carnet, pour son matin', async () => {
    const carnet = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => carnet.get(k) ?? null, setItem: (k: string, v: string) => void carnet.set(k, v) });
    const tiers = 'P3' as PlayerId;
    await enSolo((g) => void (g.players[tiers] = { ...structuredClone(g.players[moi]!), id: tiers, heroes: [], towns: [] }));
    passerLAppareil(tiers);
    const g = getState().game!;
    const lui = Object.values(g.heroes).find((h) => h.owner === autre)!;
    await regie['derouler']([
      { type: 'HeroMoved', hero: lui.uid, path: [], costSpent: 0 },
      { type: 'CombatStarted', combat: 'C' },
      { type: 'ResourcesChanged', player: autre, delta: { ecus: 50 }, reason: 'Dépouilles de la bataille' },
      { type: 'Notice', player: moi, level: 'info', text: `On l’attend dans ${HERO_DOWN_DAYS} jours, vexé mais entier.` },
    ] as GameEvent[]);
    expect(memoireDe(`${g.id}:${moi}`)?.attente).toMatchObject([{ acte: 'duel', maison: autre, chez: moi }]);
  });
});

describe('la fin d’une partie solo', () => {
  const solo = (): GameSetup => ({ ...setup, players: setup.players.map((p) => ({ ...p, kind: p.id === moi ? 'humain' : 'ia' })) });
  it('ma maison tombe : l’écran de fin s’ouvre, l’ordinateur ne continue pas tout seul', async () => {
    chargerPartie({ state: modifie((g) => {
      g.players[moi]!.alive = false;
      g.activePlayer = autre;
    }), world, setup: solo(), localPlayer: moi });
    await regie.entrer();
    await vi.waitFor(() => expect(etat().fin?.gagne).toBe(false));
  });
  it('un vaincu disparaît vraiment : ni cercle, ni chemin, et il reparaît à la cité le jour dit', async () => {
    const carte = { choisir: vi.fn(), montrerPortee: vi.fn(), montrerGuets: vi.fn(), montrerEtats: vi.fn(), montrerChemin: vi.fn() };
    const [u] = depart.players[moi]!.heroes;
    chargerPartie({ state: modifie(() => undefined), world, setup: solo(), localPlayer: moi });
    await regie.entrer();
    Object.assign(regie.carte!, carte);
    selectionner({ kind: 'heros', uid: u! });
    regie.caler();
    expect(carte.choisir).toHaveBeenLastCalledWith(u);
    const ou = { ...getState().game!.heroes[u!]!.at };
    adopterEtatDuServeur(modifie((g) => {
      Object.assign(g.heroes[u!]!, { downUntilTurn: g.turn + 2, movement: 0, inTown: null });
    }), solo());
    regie.caler();
    expect(carte.choisir).toHaveBeenLastCalledWith(null);
    expect(carte.montrerPortee).toHaveBeenLastCalledWith(null);
    expect(previsualiserChemin(u!, { col: ou.col + 1, row: ou.row })).toBe(false);
    expect(getState().pathPreview).toBeNull();
    adopterEtatDuServeur(modifie((g) => {
      g.turn += 2;
      Object.assign(g.heroes[u!]!, { downUntilTurn: 0, movement: 1500 });
    }), solo());
    regie.caler();
    expect(carte.choisir).toHaveBeenLastCalledWith(u);
  });
  it('un héros vaincu qui rentre à pied n’est jamais choisi d’office', () => {
    const g = modifie((x) => {
      const [u] = x.players[moi]!.heroes;
      x.heroes[u!]!.downUntilTurn = x.turn + 5;
    });
    expect(regie.premierHeros(g, moi)).toBeNull();
    expect(regie.premierHeros(depart, moi)).toBe(depart.players[moi]!.heroes[0]);
  });
});

describe('les grandes scènes, et ce qui suit', () => {
  const joue = (evs: object[]): Promise<void> => {
    regie.hate = 1;
    return regie['derouler'](evs as GameEvent[]);
  };
  const prise = (g: GameState): GameEvent => {
    const t = Object.values(g.towns).find((x) => x.owner === autre)!;
    t.owner = moi;
    return { type: 'TownCaptured', town: t.uid, by: moi };
  };

  it('une cité prise remplit l’écran ; ce qui arrive pendant ce temps attend que le rideau retombe', async () => {
    let e!: GameEvent;
    await enSolo((g) => void (e = prise(g)));
    const fini = joue([e]);
    await vi.waitFor(() => expect(etat().scene).toMatchObject({ quoi: 'cite', de: moi, levee: true }));
    regie.annoncer({ clef: 1, titre: 'Trois écus', texte: 'Par terre.', image: null });
    expect(etat().annonces).toEqual([]);
    regie.passerLaScene();
    await fini;
    expect(etat().scene).toBeNull();
    expect(etat().annonces.map((a) => a.titre)).toEqual(['Trois écus']);
  });

  it('une partie des règles d’avant garde sa vignette', async () => {
    let e!: GameEvent;
    await enSolo((g) => {
      delete g.regles;
      e = prise(g);
    });
    await joue([e]);
    expect(etat().scene).toBeNull();
    expect(etat().annonces.some((a) => a.titre.includes('est à vous'))).toBe(true);
  });

  it('une maison éteinte n’a plus de héros, mais le tableau montre encore son visage', async () => {
    let g!: GameState;
    await enSolo((x) => {
      g = x;
      for (const u of x.players[autre]!.heroes) delete x.heroes[u];
      Object.assign(x.players[autre]!, { alive: false, heroes: [], towns: [] });
    });
    expect(visageDe(g, null, autre)).toBeNull();
    const fini = joue([{ type: 'PlayerDefeated', player: autre }]);
    await vi.waitFor(() => expect(etat().scene).toMatchObject({ quoi: 'eteinte', de: autre, heros: setup.players.find((p) => p.id === autre)!.hero, levee: true }));
    regie.passerLaScene();
    await fini;
  });

  it('la dernière cité ne joue que le sacre, et l’on fête le vainqueur même s’il a déjà rendu l’appareil', async () => {
    chargerPartie({ state: modifie((g) => {
      g.phase = 'termine';
      g.winner = autre;
      g.endReason = 'Le comté a un maître.';
    }), world, setup, localPlayer: moi });
    await regie.entrer();
    await vi.waitFor(() => expect(etat().scene).toMatchObject({ quoi: 'sacre', de: autre }));
    expect(etat().fin).toEqual({ gagne: false, raison: 'Le comté a un maître.' });
    /* quitter au milieu du tableau : rien n'en reste pour la partie suivante */
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    regie.quitter();
    expect([etat().scene, etat().fin]).toEqual([null, null]);
  });

  it('deux héros se rejoignent : la fenêtre d’échange s’ouvre', async () => {
    await enSolo();
    const [u] = depart.players[moi]!.heroes;
    await joue([{ type: 'HeroesMet', hero: u!, autre: 'H_cousin' }]);
    expect(etat().echange).toEqual({ de: u, a: 'H_cousin' });
    regie.separer();
    expect(etat().echange).toBeNull();
  });

  it('la revanche garde les joueurs, les clans et les réglages ; un départ disparu en trouve un autre', () => {
    const r = tableDeRevanche(setup, 7, setup.mapVersion);
    expect({ ...r, seed: setup.seed, contentVersion: setup.contentVersion }).toEqual(setup);
    expect(r.seed).toBe(7);
    const perdue = tableDeRevanche({ ...setup, players: setup.players.map((p, i) => (i ? p : { ...p, start: 'atlantide' as never })) }, 7, setup.mapVersion);
    expect(new Set(perdue.players.map((p) => p.start)).size).toBe(setup.players.length);
    expect(perdue.players.map((p) => [p.name, p.hero])).toEqual(setup.players.map((p) => [p.name, p.hero]));
  });
});
