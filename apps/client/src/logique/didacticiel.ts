/**
 * Le didacticiel : une vraie partie d'une soirée, menée pas à pas pendant deux semaines.
 *
 * Rien n'est écrit d'avance sur la carte : chaque leçon regarde la partie du moment et dit quoi faire, où, et si c'est
 * fait. Une leçon sans objet se tait ; une leçon faite avant l'heure est comptée. Du calcul seulement : aucun écran ici.
 */
import { BUILDINGS, CONTENT_VERSION, CREATURES, HEROES, SPELLS } from '@auvergne/content';
import { HERO_HIRE_COST, HERO_RECALL_COST, RESOURCE_KEYS, armyPower, champDeMarche, dayOf, etatDuLieu, joursAvantLaFin, joursDeSursis, quiGuette, sameCoord, tradeOutcome, upgradesOf, vueDesLieux, weekOf } from '@auvergne/engine';
import type { CombatState, Command, EtatDuLieu, GameSetup, GameState, HeroInstance, HeroUid, MapCoord, MapObject, PlayerId, ResourceKey, Resources, TownState, TownUid, WorldMap } from '@auvergne/engine';
import { CARTE_DE_SOIREE } from '@auvergne/map/versions';
import { conseilDeChantier, lignees, marcheOuvert, minimumUtile, offresAmelioration, offresBatiments, offresRecrues, panierRecrues, taverneDe, type OffreBatiment } from '../screens/cite-offres.js';
import { nombre } from '../screens/format.js';
import { sortsDAventure } from '../screens/heros-actions.js';
import { approches, campDuJoueur, peutTirer } from './combat.js';

/* ───────────────── La partie ───────────────── */

/** Une mine, un coffre, une garde peureuse, une école et un bourg à portée de cheval : choisie pour cela, et vérifiée par les essais. */
export const GRAINE = 251;
export const DERNIER_JOUR = 14;

export const PARTIE: GameSetup = {
  seed: GRAINE,
  mapVersion: CARTE_DE_SOIREE,
  contentVersion: CONTENT_VERSION,
  duration: 'eclair',
  victory: 'conquerant',
  players: [
    { id: 'P1', name: HEROES['thibaut']!.name, faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thibaut' },
    { id: 'P2', name: HEROES['alice']!.name, faction: 'ermitage', kind: 'ia', aiProfile: 'prudent', start: 'arconsat', hero: 'alice' },
  ],
};

/** Est-ce bien cette partie-là ? Ni une partie en ligne, ni une revanche : elles tirent leur propre graine. */
export const estLaPartie = (s: GameSetup | null): boolean => s !== null && s.seed === GRAINE && s.mapVersion === PARTIE.mapVersion && s.victory === 'conquerant' && s.players.length === 2 && s.players[0]?.hero === PARTIE.players[0]!.hero;

/* ───────────────── Ce qu'on regarde ───────────────── */

export interface Moment {
  readonly g: GameState;
  readonly monde: WorldMap;
  readonly moi: PlayerId;
  /** celui que l'on mène ; à défaut, le premier debout */
  readonly h: HeroInstance | null;
  /** où mène la route déjà tracée */
  readonly but: MapCoord | null;
  readonly lieu: 'carte' | 'cite' | 'combat' | 'menu';
  readonly cite: TownUid | null;
  readonly combat: CombatState | null;
  /** tous les ordres donnés depuis le premier matin */
  readonly ordres: readonly Command[];
  readonly carnet: Carnet;
}

/** Les cibles : une case de la carte, ou un bouton de l'écran, le premier visible de la liste. */
export type Cible = { readonly quoi: 'case'; readonly at: MapCoord; readonly uid?: string } | { readonly quoi: 'bouton'; readonly sel: string };

export interface Geste {
  readonly texte: string;
  /** deux à cinq mots, au bout de la flèche */
  readonly mot: string;
  readonly cible: Cible;
  /** ne vaut que si ceci est aussi à l'écran */
  readonly si?: string;
  /** la cible est une réglette, et le geste ne vaut que tant qu'elle reste sous ce nombre */
  readonly sous?: number;
  /** rien à faire ici que lire : un bouton passe à la suite */
  readonly suite?: string;
  /** cette fenêtre-là, une fois refermée, prouve la leçon ; inutile d'y ajouter un halo */
  readonly lu?: string;
}

export interface Lecon {
  readonly id: string;
  readonly titre: string;
  /** pourquoi, en une phrase */
  readonly pourquoi: string | ((m: Moment) => string);
  readonly du: number;
  readonly au: number;
  /** dès ce jour-là, elle comble une journée qui n'aurait pas d'autre leçon */
  readonly tot?: number;
  /** ce qu'on en retient, au bilan */
  readonly appris: string;
  fait(m: Moment): boolean;
  /** du plus avancé au premier : l'écran retient le premier qu'il sait montrer. Vide : sans objet pour l'instant. */
  gestes(m: Moment): readonly Geste[];
}

/** Ce que l'appareil retient, pour cette partie et pour elle seule. */
export interface Carnet {
  readonly partie: string;
  /** leçon apprise, et le jour où elle l'a été */
  readonly faites: Readonly<Record<string, number>>;
  /** leçon passée, et le jour où elle l'a été */
  readonly passees: Readonly<Record<string, number>>;
  readonly lus: readonly string[];
  /** combien d'ordres étaient donnés au matin de chaque jour */
  readonly matins: Readonly<Record<number, number>>;
  readonly quitte?: boolean;
  readonly fini?: boolean;
}
export const carnetNeuf = (partie: string): Carnet => ({ partie, faites: {}, passees: {}, lus: [], matins: {} });

/* ───────────────── Outils ───────────────── */

const nomDe = (h: HeroInstance): string => HEROES[h.def]?.name ?? 'Votre héros';
const bouton = (sel: string): Cible => ({ quoi: 'bouton', sel });
const debout = (m: Moment): HeroInstance[] => m.g.players[m.moi]!.heroes.flatMap((u) => { const h = m.g.heroes[u]; return h && h.downUntilTurn <= m.g.turn ? [h] : []; });
const maCite = (m: Moment): TownState | null => { const l = m.g.players[m.moi]!.towns.map((u) => m.g.towns[u]!); return l.find((t) => t.uid === m.cite) ?? l[0] ?? null; };
/** celui qui mène la guerre : la plus forte armée */
export const premier = (m: Moment): HeroInstance | null => debout(m).sort((a, b) => armyPower(b.army) - armyPower(a.army))[0] ?? null;

type Ordre<T extends Command['type']> = Extract<Command, { type: T }>;
/** Les ordres d'un genre donnés depuis le matin de ce jour. */
function ordres<T extends Command['type']>(m: Moment, type: T, depuis = 1): Ordre<T>[] {
  const de = depuis <= 1 ? 0 : Math.min(m.ordres.length, ...Object.entries(m.carnet.matins).filter(([j]) => Number(j) >= depuis).map(([, n]) => n));
  return m.ordres.slice(de).filter((c): c is Ordre<T> => c.type === type);
}

interface Proche {
  o: MapObject;
  e: EtatDuLieu;
  cout: number;
  jours: number;
  /** force de ce qui l'occupe, rapportée à celle du héros : au-dessous de 0,45, « Sans péril » */
  risque: number;
}
const journees = (h: HeroInstance, cout: number): number => (cout <= h.movement ? 1 : 1 + Math.ceil((cout - h.movement) / Math.max(1, h.movementMax)));

const vus = new WeakMap<GameState, Map<HeroUid, Proche[]>>();
/** Tous les lieux connus où ce héros peut se rendre, du plus proche au plus lointain. */
export function alentours(m: Pick<Moment, 'g' | 'monde' | 'moi'>, h: HeroInstance): readonly Proche[] {
  const par = vus.get(m.g) ?? new Map<HeroUid, Proche[]>();
  vus.set(m.g, par);
  const deja = par.get(h.uid);
  if (deja) return deja;
  const { g, monde, moi } = m;
  const fog = g.players[moi]!.fog;
  const champ = champDeMarche(monde, g, h, fog);
  const vue = vueDesLieux(g, monde, moi);
  const force = Math.max(1, armyPower(h.army));
  const l: Proche[] = [];
  /* un des nôtres se tient déjà sur le pas de la porte : on ne lui marche pas dessus */
  const places = new Set(Object.values(g.heroes).filter((x) => x.owner === moi && x.uid !== h.uid && !x.inTown && x.downUntilTurn <= g.turn).map((x) => x.at.row * monde.cols + x.at.col));
  for (const o of Object.values(g.objects)) {
    const i = o.entrance.row * monde.cols + o.entrance.col;
    const cout = champ[i] ?? -1;
    if (cout <= 0 || !fog[i] || o.kind === 'obstacle' || places.has(i)) continue;
    const e = etatDuLieu(g, monde, o, moi, h, vue);
    if (!e) continue;
    const cite = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : undefined;
    const tient = cite ? armyPower(cite.garrison) + (cite.visitingHero ? armyPower(g.heroes[cite.visitingHero]!.army) : 0) : armyPower(o.guard ?? []);
    const guet = e.garde ? null : quiGuette(monde, g, h, o.entrance);
    l.push({ o, e, cout, jours: journees(h, cout), risque: ((e.de === moi ? 0 : tient) + (guet ? armyPower(guet.guard ?? []) : 0)) / force });
  }
  l.sort((a, b) => a.cout - b.cout);
  par.set(h.uid, l);
  return l;
}
const SANS_PERIL = 0.42;
const aPrendre = (p: Proche): boolean => p.e.statut === 'a_faire' || p.e.statut === 'garde' || p.e.statut === 'a_rival';
function chercher(m: Moment, h: HeroInstance | null, quoi: (p: Proche) => boolean, jours = 2, risque = SANS_PERIL): Proche | null {
  return h ? (alentours(m, h).find((p) => p.jours <= jours && p.risque <= risque && aPrendre(p) && quoi(p)) ?? null) : null;
}

const TAS: Record<ResourceKey, string> = { ecus: 'ce sac d’écus', bois: 'ce tas de bois', granit: 'ces blocs de granit', fer: 'ce fer', sel: 'ces sacs de sel', essence: 'ces fioles d’essence', filDor: 'ce fil d’or' };
function nommer(o: MapObject): string {
  switch (o.kind) {
    case 'ressource': return TAS[o.data['resource'] as ResourceKey] ?? 'ce butin';
    case 'coffre': return 'ce coffre';
    case 'caravane': return 'cette caravane';
    case 'artefact': return 'ce trésor';
    case 'garde': return 'cette compagnie';
    case 'mine': return 'cette mine';
    case 'ecole': return 'cette école';
    case 'moulin': return 'ce moulin';
    case 'fontaine': return 'cette fontaine';
    case 'demeure': return 'cette demeure';
    default: return typeof o.data['name'] === 'string' ? `« ${o.data['name']} »` : 'ce lieu';
  }
}

/** Le héros à mener n'est pas celui qu'on tient : on le prend d'abord en main. */
const prendre = (m: Moment, h: HeroInstance): Geste | null => (m.h?.uid === h.uid ? null : { texte: `Prenez ${nomDe(h)} en main : son portrait est à droite.`, mot: nomDe(h), cible: bouton(`.rang[aria-label="Vos héros"] [aria-label="${nomDe(h)}"]`) });
const DEHORS: Geste = { texte: 'Retournez sur la carte : c’est dehors que ça se passe.', mot: 'Vers la carte', cible: bouton('#quitter-cite') };
const trace = (m: Moment, at: MapCoord): boolean => m.but !== null && sameCoord(m.but, at);

/** Y aller : prendre son héros, tracer la route, partir. Un voyage de plusieurs jours attend le lendemain sans insister. */
function aller(m: Moment, h: HeroInstance, p: Proche | null, dit: { ici?: string; mot?: string; partir?: string; motPartir?: string } = {}): Geste[] {
  if (!p) return [];
  if (p.jours > 1 && h.movement < 260) return [];
  if (m.lieu === 'cite') return [DEHORS];
  const main = prendre(m, h);
  if (main) return [main];
  const at = p.o.entrance;
  if (!trace(m, at)) return [{ texte: dit.ici ?? `Touchez ${nommer(p.o)} : la route se dessine.`, mot: dit.mot ?? 'C’est ici', cible: { quoi: 'case', at, uid: p.o.uid } }];
  const loin = p.jours > 1 ? ` C’est à ${p.jours} jours : ${nomDe(h)} s’arrêtera en route et repartira demain.` : '';
  const texte = `${dit.partir ?? 'La route est tracée. Touchez encore, et il part.'}${loin}`;
  const mot = dit.motPartir ?? 'En route !';
  /* le bouton de la fiche ne dit pas la même chose devant une compagnie */
  const dore = p.e.garde ? 'À l’attaque' : 'Y\u00a0aller';
  return [{ texte: `${dit.partir ?? `La route est tracée. Touchez « ${dore} », et il part.`}${loin}`, mot: dore, cible: bouton('#y-aller') }, { texte, mot, cible: bouton('#bouton-partir') }, { texte, mot, cible: { quoi: 'case', at, uid: p.o.uid } }];
}

/** Au château : y entrer si l'on est dehors, puis ces gestes-là. */
function auChateau(m: Moment, dedans: readonly Geste[], t = maCite(m)): Geste[] {
  if (!t || !dedans.length) return [];
  return m.lieu === 'cite' ? [...dedans] : [{ texte: `Entrez au château : ${t.name}, c’est chez vous.`, mot: 'Votre château', cible: bouton(`.rang[aria-label="Vos cités"] [aria-label="${t.name}"]`) }];
}
const entrer = (h: HeroInstance, texte: string): Geste => ({ texte, mot: `Faites entrer ${nomDe(h)}`, cible: bouton('#faire-entrer') });

const confier = (h: HeroInstance): Geste => ({ texte: `Donnez tout à ${nomDe(h)}. Pour une seule troupe, touchez-la : elle change de camp.`, mot: `Tout à ${nomDe(h)}`, cible: bouton('.garnisons .aide-troupes .btn:first-child') });
/** Ramener ce héros dans ses murs, s'il peut y être demain au plus tard. */
function rentrer(m: Moment, h: HeroInstance, t: TownState, dit: string): Geste[] {
  const o = Object.values(m.g.objects).find((x) => x.data['townUid'] === t.uid);
  const cout = o ? (champDeMarche(m.monde, m.g, h, m.g.players[m.moi]!.fog)[o.entrance.row * m.monde.cols + o.entrance.col] ?? -1) : -1;
  if (!o || cout < 0 || t.visitingHero || h.movement < 200 || journees(h, cout) > 2) return [];
  if (m.lieu === 'cite') return m.cite === t.uid && cout <= h.movement ? [entrer(h, dit)] : [DEHORS];
  const main = prendre(m, h);
  if (main) return [main];
  return [
    { texte: dit, mot: 'Il y va', cible: bouton('#y-entrer') },
    ...(trace(m, o.entrance) || trace(m, t.at) ? [{ texte: 'La route est tracée. Touchez encore, et il rentre.', mot: 'En route !', cible: bouton('#bouton-partir') }] : []),
    { texte: `${dit} Touchez la porte.`, mot: 'À la maison', cible: { quoi: 'case', at: o.entrance, uid: o.uid } },
  ];
}

/** Les gestes du maçon, pour cet ouvrage-là. */
function batir(m: Moment, id: string | null | undefined, t = maCite(m)): Geste[] {
  if (!id || !t || t.builtThisTurn) return [];
  const nom = BUILDINGS[id]?.name ?? 'cet ouvrage';
  const oui: Omit<Geste, 'cible'> = { texte: 'On confirme, et les maçons s’y mettent.', mot: 'Bâtissez' };
  return auChateau(m, [
    { ...oui, cible: bouton('#confirmer-batir'), si: `[data-batiment="${id}"][aria-pressed="true"]` },
    { texte: `Choisissez « ${nom} ».`, mot: nom, cible: bouton(`[data-batiment="${id}"]`) },
    { ...oui, cible: bouton('#confirmer-batir') },
    { texte: `Le marteau montre tout ce qui peut sortir de terre. Visez « ${nom} ».`, mot: 'Bâtir', cible: bouton('#cite-batir') },
  ], t);
}
const payable = (m: Moment, id: string): boolean => { const t = maCite(m); return Boolean(t && offresBatiments(m.g, t).find((o) => o.id === id)?.possible); };
const conseil = (m: Moment): OffreBatiment | null => { const t = maCite(m); return t && !t.builtThisTurn ? conseilDeChantier(lignees(m.g, t)) : null; };
const batis = (m: Moment, quoi: (id: string) => boolean, depuis = 1): boolean => ordres(m, 'BuildInTown', depuis).some((c) => quoi(c.building));
const DEFENSE = /^(rempart|tours|citadelle|chateau)$/;

/** L'ouvrage qu'on bâtirait demain s'il n'y manquait qu'une ressource, et que les écus peuvent l'acheter au marché. */
function manque(m: Moment): { id: string; quoi: ResourceKey; combien: number } | null {
  const t = maCite(m);
  const r = m.g.players[m.moi]!.resources;
  if (!t || t.builtThisTurn || !marcheOuvert(t)) return null;
  const quoi = (o: OffreBatiment): { k: ResourceKey; n: number } | null => {
    if (o.possible || BUILDINGS[o.id]?.requires.some((x) => !t.built.includes(x))) return null;
    const l = (Object.keys(o.cout) as ResourceKey[]).filter((k) => r[k] < (o.cout[k] ?? 0));
    const k = l[0];
    if (l.length !== 1 || !k || k === 'ecus') return null;
    const n = o.cout[k]! - r[k];
    return r.ecus >= (o.cout.ecus ?? 0) + n * (minimumUtile(m.g, m.moi, 'ecus', k) ?? Infinity) ? { k, n } : null;
  };
  const o = conseilDeChantier(lignees(m.g, t).map((l) => ({ ...l, suite: l.suite && quoi(l.suite) ? { ...l.suite, possible: true } : null })));
  const q = o ? quoi({ ...o, possible: false }) : null;
  return o && q ? { id: o.id, quoi: q.k, combien: q.n } : null;
}
const MARCHANDISE: Record<ResourceKey, string> = { ecus: 'des écus', bois: 'du bois', granit: 'du granit', fer: 'du fer', sel: 'du sel', essence: 'de l’essence', filDor: 'du fil d’or' };
/** Au comptoir : ce qu'on donne, ce qu'on reçoit, et tope là. */
function troquer(m: Moment, donne: ResourceKey, prend: ResourceKey, combien: number): Geste[] {
  const cote = (n: 1 | 2, k: ResourceKey): string => `.fenetre [style*="auto-fit"]>div:nth-child(${n}) button:nth-child(${RESOURCE_KEYS.indexOf(k) + 1})`;
  const pris = (n: 1 | 2, k: ResourceKey): string => `${cote(n, k)}[aria-pressed=true]`;
  const si = `.fenetre:has(${pris(1, donne).slice(9)}):has(${pris(2, prend).slice(9)})`;
  let prix = minimumUtile(m.g, m.moi, donne, prend) ?? 0;
  while (combien > 1 && prix < m.g.players[m.moi]!.resources[donne] && (tradeOutcome(m.g, m.moi, donne, prix, prend).taken ?? 0) < combien) prix++;
  return auChateau(m, [
    ...(combien > 1 ? [{ texte: `Glissez jusqu’à en recevoir ${combien}.`, mot: 'Glissez', cible: bouton('.fenetre input[type=range]'), si, sous: prix }] : []),
    { texte: combien > 1 ? 'Le compte y est. Tope là !' : 'La réglette dit combien. Et tope là.', mot: 'Tope là', cible: bouton('.fenetre .btn.or:not(:disabled)'), si },
    { texte: 'Ensuite, ce que vous recevez.', mot: 'Je reçois', cible: bouton(cote(2, prend)), si: pris(1, donne) },
    { texte: 'D’abord, ce que vous donnez.', mot: 'Je donne', cible: bouton(cote(1, donne)) },
    { texte: 'Le marché est ouvert tous les jours, même le dimanche.', mot: 'Le marché', cible: bouton('.hud.cite [aria-label="Marché"]') },
  ]);
}

const recruter = (texte: string): Geste[] => [
  { texte, mot: 'Tout recruter', cible: bouton('#tout-recruter') },
  { texte: 'L’épée ouvre le recrutement.', mot: 'Recruter', cible: bouton('#cite-recruter') },
];
const aLever = (m: Moment): number => { const t = maCite(m); return t ? offresRecrues(m.g, t).reduce((n, o) => n + Math.min(o.disponibles, o.abordables), 0) : 0; };
/** un héros au pied des murs, que l'on peut faire entrer d'un geste */
const aLaPorte = (m: Moment): HeroInstance | null => {
  const t = maCite(m);
  if (!t || t.visitingHero) return null;
  return debout(m).find((h) => h.inTown === null && Math.abs(h.at.col - t.at.col) <= 2 && Math.abs(h.at.row - t.at.row) <= 2 && h.movement > 200) ?? null;
};
/** Un lieu de ce genre où l'on est vraiment passé. */
const visites = (m: Moment, genres: readonly MapObject['kind'][], depuis = 1): boolean => {
  const buts = new Set(ordres(m, 'MoveHero', depuis).map((c) => c.to.row * m.monde.cols + c.to.col));
  return Object.values(m.g.objects).some((o) => genres.includes(o.kind) && buts.has(o.entrance.row * m.monde.cols + o.entrance.col) && debout(m).some((h) => { const s = etatDuLieu(m.g, m.monde, o, m.moi, h)?.statut; return s === 'fait' || s === 'revient' || s === 'a_moi'; }));
};
const RAMASSE: readonly MapObject['kind'][] = ['ressource', 'coffre', 'caravane'];
const UNE_FOIS: readonly MapObject['kind'][] = ['sanctuaire', 'ecole', 'obelisque', 'belvedere', 'monolithe', 'temple'];
const REVIENT: readonly MapObject['kind'][] = ['moulin', 'fontaine', 'demeure', 'auberge', 'source', 'temple'];
const DEFAUT_REVIENT = 'Quand un petit sablier paraît dessus, il faut attendre qu’il se remplisse.';
const assaut = (m: Moment) => m.g.assauts?.find((a) => a.joueur === m.moi) ?? null;
const nomDuJour = (g: GameState, jour: number): string => (jour <= g.turn ? 'ce soir' : jour === g.turn + 1 ? 'demain soir' : `au soir du jour ${dayOf(jour)}`);

/** À quoi sert ce lieu, dit simplement. */
function bienfait(o: MapObject): string {
  switch (o.kind) {
    case 'ecole': return 'On y paie une leçon, et on en sort meilleur.';
    case 'sanctuaire': return 'On y gagne un peu de force, pour toujours.';
    case 'obelisque': return 'On y lit un morceau de la carte au trésor.';
    case 'belvedere': return 'De là-haut, on découvre tout le pays autour.';
    case 'monolithe': return 'On y passe d’un bout du pays à l’autre.';
    case 'temple': return 'On y prend du courage pour quelques jours.';
    case 'borne': return 'Une borne connue, et l’on voyage de l’une à l’autre pour quelques écus.';
    case 'sceau': return 'Un Sceau compte pour la victoire. On ne passe pas devant sans s’arrêter.';
    case 'maison_tresor': case 'banque': return 'De l’or, et des gens assis dessus.';
    case 'source': return 'On y boit : la magie revient, et les jambes aussi.';
    case 'moulin': return 'Le meunier donne sa part, une fois par semaine.';
    case 'fontaine': return 'Elle porte chance, les jours où elle est de bonne humeur.';
    case 'demeure': return 'Des recrues y attendent, et il en revient chaque lundi.';
    case 'auberge': return 'On y entend les nouvelles, une fois par semaine.';
    default: return 'On y gagne toujours quelque chose.';
  }
}

/* ───────────────── Les leçons ───────────────── */

const suite = (id: string, rang: number): string => `${id}:${rang}`;

export const LECONS: readonly Lecon[] = [
  {
    id: 'niveau', du: 1, au: 14, titre: 'Il a grandi',
    pourquoi: 'Se battre donne de l’expérience. À chaque niveau, un talent de plus.',
    appris: 'Faire grandir un héros',
    fait: (m) => ordres(m, 'ChooseLevelUp').length > 0,
    gestes: (m) => (debout(m).some((h) => h.pendingLevelUp) ? [{ texte: 'Choisissez l’un des deux : il le garde toute la partie.', mot: 'Au choix, et pour de bon', cible: bouton('.fenetre .lecons') }] : []),
  },
  {
    id: 'ecran', du: 1, au: 1, titre: 'Bienvenue chez vous',
    pourquoi: (m) => { const r = Object.values(m.g.players).find((p) => p.id !== m.moi)?.name; return `Quatre choses à connaître, et on y va. Plus au nord, ${r ?? 'votre rival'} commence en même temps que vous. C’est l’ordinateur : inutile de lui téléphoner.`; },
    appris: 'Lire l’écran',
    fait: (m) => m.carnet.lus.includes(suite('ecran', 4)) || ordres(m, 'BuildInTown').length > 0,
    gestes: (m) => {
      const h = m.h;
      if (!h || m.lieu !== 'carte') return [];
      const l: Omit<Geste, 'suite'>[] = [
        { texte: `Voici ${nomDe(h)}, votre héros. Ses troupes et ses pas du jour sont dans cette barre.`, mot: 'Votre héros', cible: bouton('#barre-heros') },
        { texte: 'Votre trésor. Les écus paient tout ; le bois et la pierre bâtissent.', mot: 'Votre trésor', cible: bouton('#bouton-tresor,.tete .res[data-res=ecus]') },
        { texte: 'Le calendrier. Sept jours par semaine, et tout se remplit le lundi.', mot: 'Le calendrier', cible: bouton('.date,.entete button:not(#bouton-tresor):not(#bouton-troupe)') },
        { texte: 'Le sablier finit la journée. Pas maintenant : on vient d’arriver.', mot: 'La fin du tour', cible: bouton('#fin-du-tour') },
      ];
      const i = l.findIndex((_, k) => !m.carnet.lus.includes(suite('ecran', k + 1)));
      return i < 0 ? [] : [{ ...l[i]!, suite: suite('ecran', i + 1) }];
    },
  },
  {
    id: 'batir', du: 1, au: 3, titre: 'On bâtit d’abord',
    pourquoi: 'Un ouvrage par jour, pas deux. Une demeure en premier : c’est elle qui donne des soldats, et il en faut tôt.',
    appris: 'Bâtir, un ouvrage par jour',
    fait: (m) => ordres(m, 'BuildInTown').length > 0,
    gestes: (m) => {
      const t = maCite(m);
      const demeure = t ? offresBatiments(m.g, t).filter((o) => o.possible && /_demeure_\d$/.test(o.id)).sort((a, b) => b.id.localeCompare(a.id))[0] : null;
      return batir(m, (demeure ?? conseil(m))?.id);
    },
  },
  {
    id: 'recruter', du: 1, au: 3, titre: 'Des bras, vite',
    pourquoi: 'Les volontaires attendent dans vos demeures. Il en revient chaque lundi.',
    appris: 'Recruter des troupes',
    fait: (m) => ordres(m, 'RecruitCreatures').length > 0,
    gestes: (m) => {
      if (!aLever(m)) return [];
      const h = aLaPorte(m);
      return auChateau(m, h ? [entrer(h, `Faites d’abord entrer ${nomDe(h)} : les recrues iront droit dans son armée.`)] : recruter('Prenez tout le monde. On triera plus tard.'));
    },
  },
  {
    id: 'armee', du: 1, au: 4, titre: 'Qui part, qui garde',
    pourquoi: 'Dehors, un héros ne compte que sur ce qu’il emmène. Une troupe laissée ici garde les murs.',
    appris: 'Confier des troupes à un héros',
    fait: (m) => ordres(m, 'SwapArmy').some((c) => c.a.kind !== c.b.kind),
    gestes: (m) => {
      const t = maCite(m);
      if (!t || armyPower(t.garrison) <= 0) return [];
      const h = aLaPorte(m);
      if (h) return auChateau(m, [entrer(h, `Faites entrer ${nomDe(h)} pour lui confier la garnison.`)]);
      const la = t.visitingHero ? m.g.heroes[t.visitingHero] : null;
      if (!la || la.owner !== m.moi) return [];
      return auChateau(m, [confier(la)]);
    },
  },
  {
    id: 'chemin', du: 1, au: 3, titre: 'En route !',
    pourquoi: 'La zone claire, c’est ce qu’il peut faire aujourd’hui. Au-delà, la route porte le numéro du jour.',
    appris: 'Tracer une route et ramasser',
    fait: (m) => {
      const buts = new Set(ordres(m, 'MoveHero').map((c) => c.to.row * m.monde.cols + c.to.col));
      return Object.values(m.g.objects).some((o) => o.spent && RAMASSE.includes(o.kind) && buts.has(o.entrance.row * m.monde.cols + o.entrance.col));
    },
    gestes: (m) => aller(m, (m.h ?? premier(m))!, chercher(m, m.h, (p) => RAMASSE.includes(p.o.kind), 1, 0) ?? chercher(m, m.h, (p) => RAMASSE.includes(p.o.kind), 2, 0)),
  },
  {
    id: 'mine', du: 2, au: 6, titre: 'La richesse est sous terre',
    pourquoi: 'Une mine à vos couleurs rapporte chaque matin, même quand vous dormez.',
    appris: 'Prendre une mine',
    fait: (m) => Object.values(m.g.objects).some((o) => o.kind === 'mine' && o.owner === m.moi),
    gestes: (m) => {
      const p = chercher(m, m.h, (x) => x.o.kind === 'mine', 2, 0) ?? chercher(m, m.h, (x) => x.o.kind === 'mine');
      return aller(m, m.h!, p, p?.e.garde ? { ici: 'Celle-ci est gardée, mais mollement. Touchez-la.', partir: '« Sans péril », dit la fiche. On y va.', motPartir: 'À l’attaque !' } : {});
    },
  },
  {
    id: 'garde', du: 2, au: 7, titre: 'Regarder avant de cogner',
    pourquoi: 'Une compagnie barre la route ? La fiche dit le risque. « Sans péril » : on y va. « Défaite probable » : on salue de loin.',
    appris: 'Juger une garde, et la battre',
    fait: (m) => ordres(m, 'CombatAction').length > 0 || ordres(m, 'AutoResolveCombat').length > 0,
    gestes: (m) => aller(m, m.h!, chercher(m, m.h, (p) => p.o.kind === 'garde') ?? chercher(m, m.h, (p) => p.e.garde && p.o.kind !== 'village' && p.o.kind !== 'ville'), {
      ici: 'Touchez-la : sa fiche s’ouvre, avec ses troupes et le risque.',
      mot: 'Qui va là ?',
      partir: '« Sans péril » : c’est écrit dessus. À l’attaque !',
      motPartir: 'À l’attaque !',
    }),
  },
  {
    id: 'guilde', du: 3, au: 7, titre: 'Un peu de magie',
    pourquoi: 'La guilde enseigne des sorts. Le héros qui y passe les recopie, et s’en sert en bataille.',
    appris: 'Ouvrir une guilde',
    fait: (m) => batis(m, (id) => id.startsWith('guilde_')),
    gestes: (m) => (payable(m, 'guilde_1') ? batir(m, 'guilde_1') : []),
  },
  {
    id: 'visiter', du: 3, au: 8, titre: 'Faire du tourisme',
    pourquoi: 'Certains lieux ne servent qu’une fois : une coche, et c’est fini.',
    appris: 'Visiter les lieux du pays',
    fait: (m) => visites(m, UNE_FOIS),
    gestes: (m) => {
      const p = chercher(m, m.h, (x) => UNE_FOIS.includes(x.o.kind), 2, 0);
      return aller(m, m.h!, p, p ? { ici: `Touchez ${nommer(p.o)}. ${bienfait(p.o)}`, mot: 'À visiter' } : {});
    },
  },
  {
    id: 'nommer', du: 3, au: 9, titre: 'C’est quoi, ça ?',
    pourquoi: 'Un doute sur un lieu ? Ce bouton écrit le nom de tout ce que vous voyez, et ce qu’il y reste à faire.',
    appris: 'Retrouver le nom de chaque lieu',
    fait: (m) => m.carnet.lus.includes('nommer'),
    gestes: (m) => (m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Voilà, chacun porte son nom. Touchez encore, et tout se range.', mot: 'On range', cible: bouton('#bouton-nommer[aria-pressed=true]'), lu: 'nommer' },
      { texte: 'Touchez ce bouton.', mot: 'Tout nommer', cible: bouton('#bouton-nommer') },
    ]),
  },
  {
    id: 'taverne', du: 4, au: 9, titre: 'Un second héros',
    pourquoi: 'Le premier se bat, le second ramasse. À la fin, ils se disputent le mérite.',
    appris: 'Engager un second héros',
    fait: (m) => ordres(m, 'HireHero').length > 0,
    gestes: (m) => {
      const t = maCite(m);
      if (!t || m.g.players[m.moi]!.heroes.length > 1) return [];
      const v = taverneDe(m.g, t);
      const la = t.visitingHero ? m.g.heroes[t.visitingHero] : null;
      if (!v.ouverte || !v.offres.some((o) => !o.engage) || (v.refus && !la)) return [];
      /* une seule chambre au château : il faut la libérer */
      if (la) return la.movement > 200 && m.g.players[m.moi]!.resources.ecus >= v.cout ? aller(m, la, chercher(m, la, () => true, 1), { ici: `Une seule chambre au château : sortez d’abord ${nomDe(la)}.` }) : [];
      return auChateau(m, [
        { texte: 'Choisissez celui qui vous plaît. Tous disent qu’ils sont les meilleurs.', mot: 'Engagez-le', cible: bouton('.fenetre .choix .btn.or:not(:disabled):not([aria-disabled=true])') },
        { texte: `La taverne loue des héros, ${nombre(v.cout)} écus pièce.`, mot: 'La taverne', cible: bouton('.hud.cite [aria-label="Taverne"]') },
      ]);
    },
  },
  {
    id: 'artefact', du: 4, au: 10, titre: 'Un trésor à porter',
    pourquoi: 'Un artefact rend son porteur meilleur tous les jours. Voilà pourquoi quelqu’un dort dessus.',
    appris: 'Trouver un artefact',
    fait: (m) => debout(m).some((h) => h.backpack.length > 0 || Object.keys(h.artifacts).length > 0),
    gestes: (m) => { const h = premier(m); return h ? aller(m, h, chercher(m, h, (p) => p.o.kind === 'artefact'), { mot: 'Un trésor', partir: 'La route est tracée. On réveille le gardien, et on se sert.' }) : []; },
  },
  {
    id: 'fiche', du: 4, au: 11, titre: 'Sous son manteau',
    pourquoi: 'La fiche d’un héros dit tout : ses forces, ses talents, et les trésors qu’il porte.',
    appris: 'Ouvrir la fiche d’un héros',
    fait: (m) => m.carnet.lus.includes('fiche') || ordres(m, 'EquipArtifact').length > 0,
    gestes: (m) => {
      const h = premier(m);
      if (!h) return [];
      if (m.lieu === 'cite') return [DEHORS];
      const main = prendre(m, h);
      if (main) return [main];
      return [
        { texte: 'Tout est rangé par onglets. Refermez quand vous avez vu.', mot: 'Ses trésors', cible: bouton('.fenetre [role=tab]:nth-child(2)'), lu: 'fiche' },
        { texte: `Ouvrez la fiche de ${nomDe(h)} : c’est le bouclier.`, mot: 'Sa fiche', cible: bouton('#barre-heros [aria-label="Fiche du héros"]') },
        { texte: 'Touchez son portrait : la carte revient sur lui. Touchez encore : voilà sa fiche.', mot: 'Son portrait', cible: bouton('#barre-heros .portrait') },
      ];
    },
  },
  {
    id: 'echange', du: 5, au: 11, titre: 'Tout au même',
    pourquoi: 'Deux petites armées perdent deux fois. Côte à côte, deux héros s’échangent troupes et trésors.',
    appris: 'Échanger des troupes entre héros',
    fait: (m) => ordres(m, 'GiveArtifact').length > 0 || ordres(m, 'SwapArmy').some((c) => c.a.kind === 'hero' && c.b.kind === 'hero' && c.a.uid !== c.b.uid),
    gestes: (m) => {
      const [grand, petit] = debout(m).sort((a, b) => armyPower(b.army) - armyPower(a.army));
      if (!grand || !petit) return [];
      const [va, la] = grand.inTown ? [grand, petit] : [petit, grand];
      if (la.inTown || va.movement < 260) return [];
      const cout = champDeMarche(m.monde, m.g, va, m.g.players[m.moi]!.fog)[la.at.row * m.monde.cols + la.at.col] ?? -1;
      if (cout < 0 || journees(va, cout) > 2) return [];
      if (m.lieu === 'cite') return [DEHORS];
      const main = prendre(m, va);
      const dans: Geste = { texte: `Confiez les troupes de ${nomDe(petit)} à ${nomDe(grand)}. Gardez-en une : un héros ne marche pas seul.`, mot: 'Faites passer', cible: bouton('.fenetre .aide-troupes .btn:first-child') };
      return [
        dans,
        ...(main ? [main] : [
          { texte: `Rejoignez ${nomDe(la)}.`, mot: 'Rejoindre', cible: bouton('#rejoindre') },
          { texte: `Touchez ${nomDe(la)} sur la carte : ${nomDe(va)} ira le rejoindre.`, mot: nomDe(la), cible: { quoi: 'case' as const, at: la.at, uid: la.uid } },
        ]),
      ];
    },
  },
  {
    id: 'sorts', du: 5, au: 11, titre: 'L’heure de la dictée',
    pourquoi: 'Votre guilde est ouverte, encore faut-il y passer : un héros recopie les sorts en entrant.',
    appris: 'Apprendre des sorts',
    fait: (m) => m.g.players[m.moi]!.towns.some((u) => { const t = m.g.towns[u]!; return t.spells.length > 0 && debout(m).some((h) => h.uid === premier(m)?.uid && t.spells.some((s) => h.spells.includes(s))); }),
    gestes: (m) => {
      const h = premier(m);
      const t = m.g.players[m.moi]!.towns.map((u) => m.g.towns[u]!).find((x) => x.spells.length > 0);
      if (!h || !t) return [];
      return rentrer(m, h, t, `Ramenez ${nomDe(h)} au château : il prend sa plume.`);
    },
  },
  {
    id: 'marche', du: 6, au: 12, titre: 'Marchander',
    pourquoi: (m) => { const x = manque(m); return x ? `Il manque ${MARCHANDISE[x.quoi]} pour « ${BUILDINGS[x.id]?.name} ». Le marché en vend, à un prix vexant.` : 'Il manque toujours la ressource qu’on n’a pas. Le marché en fait avec les autres, à un prix vexant.'; },
    appris: 'Échanger au marché',
    fait: (m) => ordres(m, 'TradeResources').length > 0,
    gestes: (m) => {
      const t = maCite(m);
      const x = manque(m);
      if (x) return troquer(m, 'ecus', x.quoi, x.combien);
      const r = m.g.players[m.moi]!.resources;
      const riche = (Object.keys(r) as ResourceKey[]).filter((k) => k !== 'ecus').sort((a, b) => r[b] - r[a])[0]!;
      return t && marcheOuvert(t) && r[riche] >= 8 && (minimumUtile(m.g, m.moi, riche, 'ecus') ?? 0) > 0 ? troquer(m, riche, 'ecus', 1) : [];
    },
  },
  {
    id: 'journal', du: 7, au: 13, titre: 'Le carnet de route',
    pourquoi: 'Vos quêtes en cours, et tout ce qui s’est passé pendant que vous regardiez ailleurs.',
    appris: 'Suivre ses quêtes',
    fait: (m) => m.carnet.lus.includes('journal'),
    gestes: (m) => (m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Lisez, puis refermez.', mot: '', cible: bouton('.fenetre [data-quete],.fenetre [data-maintenant],.fenetre [data-en-route]'), lu: 'journal' },
      { texte: 'Ouvrez le parchemin.', mot: 'Quêtes et journal', cible: bouton('[aria-label="Quêtes et journal"]') },
    ]),
  },
  {
    id: 'gagner', du: 7, au: 14, titre: 'Au fait, comment gagne-t-on ?',
    pourquoi: (m) => `Il reste ${joursAvantLaFin(m.g) ?? 'quelques'} jours. Châteaux, bourgs et batailles donnent des points : au dernier soir, le meilleur conquérant l’emporte.`,
    appris: 'Savoir comment on gagne',
    fait: (m) => m.carnet.lus.includes('gagner'),
    gestes: (m) => (m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Lisez, puis refermez.', mot: '', cible: bouton('.fenetre [data-clan]'), lu: 'gagner' },
      { texte: 'Où en êtes-vous, et où en est le voisin ? C’est ici.', mot: 'Comment gagner', cible: bouton('#comment-gagner') },
    ]),
  },
  {
    id: 'lundi', du: 8, au: 10, titre: 'C’est lundi !',
    pourquoi: 'Vos demeures se sont remplies cette nuit. Les plus grands d’abord : ce sont eux qui font la guerre.',
    appris: 'Recruter chaque lundi',
    fait: (m) => ordres(m, 'RecruitCreatures', 8).length > 0,
    gestes: (m) => (aLever(m) ? auChateau(m, recruter('Tout le monde, ou les plus grands seulement si la bourse est maigre.')) : []),
  },
  {
    id: 'defendre', du: 8, au: 12, titre: 'On vient frapper à la porte',
    pourquoi: (m) => { const a = assaut(m); return a ? `Des routiers attaqueront ${m.g.towns[a.cite]?.name ?? 'votre château'} ${nomDuJour(m.g, a.jour)}. Derrière un mur, un soldat en vaut deux, encore faut-il un soldat.` : ''; },
    appris: 'Défendre son château',
    fait: (m) => m.carnet.lus.includes('assaut'),
    gestes: (m) => {
      const a = assaut(m);
      const t = a ? m.g.towns[a.cite] : null;
      if (!a || !t) return [];
      if (armyPower(t.garrison) >= armyPower(a.armee)) return auChateau(m, [{ texte: 'Vos murs ont ce qu’il faut de monde : vous pouvez repartir tranquille. Le soir venu, c’est vous qui commanderez.', mot: 'La garnison', cible: bouton('.garnisons'), suite: 'assaut' }], t);
      const la = t.visitingHero ? m.g.heroes[t.visitingHero] : null;
      const dedans: Geste[] = aLever(m) && !la ? recruter('Ces recrues-là resteront derrière les murs.') : la && la.owner === m.moi ? [{ texte: `Touchez une troupe de ${nomDe(la)} : elle descend garder les murs.`, mot: 'Laissez du monde', cible: bouton('.garnisons .ligne:nth-child(2) .crea') }] : [];
      return auChateau(m, dedans, t);
    },
  },
  {
    id: 'hebdo', du: 8, au: 13, titre: 'Ce qui revient',
    pourquoi: DEFAUT_REVIENT,
    appris: 'Repasser là où ça repousse',
    fait: (m) => visites(m, REVIENT, 8),
    gestes: (m) => {
      const h = m.h;
      const p = chercher(m, h, (x) => REVIENT.includes(x.o.kind), 1) ?? chercher(m, h, (x) => REVIENT.includes(x.o.kind));
      return h ? aller(m, h, p, p ? { ici: `Touchez ${nommer(p.o)}. ${bienfait(p.o)}`, mot: 'On y revient' } : {}) : [];
    },
  },
  {
    id: 'ameliorer', du: 9, au: 14, titre: 'Mieux que bien',
    pourquoi: 'Une demeure améliorée forme des troupes plus fortes : même nom de famille, meilleur caractère.',
    appris: 'Améliorer une demeure',
    fait: (m) => batis(m, (id) => id.includes('_amelioration_')),
    gestes: (m) => {
      const t = maCite(m);
      const l = t ? offresBatiments(m.g, t).filter((o) => o.possible && o.id.includes('_amelioration_')) : [];
      return batir(m, l.sort((a, b) => b.id.localeCompare(a.id))[0]?.id);
    },
  },
  {
    id: 'grade', du: 10, au: 14, titre: 'Du galon pour les anciens',
    pourquoi: 'Vos vieilles troupes peuvent rattraper les jeunes. Quelques écus, un nouveau chapeau, et elles frappent plus fort.',
    appris: 'Faire monter ses troupes en grade',
    fait: (m) => ordres(m, 'UpgradeCreatures').length > 0,
    gestes: (m) => {
      const t = maCite(m);
      if (!t) return [];
      const o = offresAmelioration(m.g, t).filter((x) => x.abordables > 0).at(-1);
      if (o) return auChateau(m, [
        { texte: 'Ces troupes-là montent en grade tout de suite.', mot: 'Promouvoir', cible: bouton('.fenetre .promouvoir:not([aria-disabled=true])') },
        { texte: `Vos ${o.nomDe} peuvent devenir ${o.nomVers} : ouvrez leur ligne.`, mot: o.nomDe, cible: bouton(`.fenetre [data-rang="${CREATURES[o.de]!.tier}"] .arbre-tige[aria-expanded=false]`) },
        { texte: 'Cela se passe là où l’on recrute.', mot: 'Recruter', cible: bouton('#cite-recruter') },
      ], t);
      const h = premier(m);
      const vieux = new Set(upgradesOf(t).keys());
      return h && h.army.some((p) => p && vieux.has(p.creature)) ? rentrer(m, h, t, `Ramenez ${nomDe(h)} au château : c’est là qu’on donne les galons.`) : [];
    },
  },
  {
    id: 'murs', du: 10, au: 14, titre: 'De bonnes pierres',
    pourquoi: 'Un rempart arrête l’ennemi, et ses tours tirent pour vous. Le voisin compte les vôtres avant de venir.',
    appris: 'Fortifier son château',
    fait: (m) => batis(m, (id) => DEFENSE.test(id)),
    gestes: (m) => { const t = maCite(m); return batir(m, t ? offresBatiments(m.g, t).find((o) => o.possible && DEFENSE.test(o.id))?.id : null); },
  },
  {
    id: 'rival', du: 12, au: 14, titre: 'Et le voisin ?',
    pourquoi: (m) => { const r = Object.values(m.g.players).find((p) => p.id !== m.moi); return `${r?.name ?? 'Votre rival'} joue la même partie que vous, avec le sourire. Le Royaume dit ce qu’on en sait.`; },
    appris: 'Surveiller son rival',
    fait: (m) => m.carnet.lus.includes('rival'),
    gestes: (m) => (m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Regardez, puis refermez.', mot: '', cible: bouton('.fenetre [role=tab][aria-selected=true]:nth-child(2)'), lu: 'rival' },
      { texte: 'Vos terres d’abord. Les voisins sont à côté.', mot: 'Les maisons', cible: bouton('.fenetre [role=tab]:nth-child(2)') },
      { texte: 'La bannière ouvre votre Royaume : vos biens, et ceux d’en face.', mot: 'Le Royaume', cible: bouton('[aria-label="Royaume"]') },
    ]),
  },
  {
    id: 'sortcarte', du: 6, au: 14, titre: 'Un sort pour la route',
    pourquoi: 'Certains sorts se lancent sur la carte : ils font marcher plus loin, ou voir plus clair.',
    appris: 'Lancer un sort sur la carte',
    fait: (m) => ordres(m, 'CastAdventureSpell').length > 0,
    gestes: (m) => {
      const h = debout(m).find((x) => sortsDAventure(x).some((s) => s.payable && s.cible !== 'requise'));
      if (!h) return [];
      if (m.lieu === 'cite') return [DEHORS];
      const main = prendre(m, h);
      return main ? [main] : [
        { texte: 'Choisissez un sort.', mot: 'Celui-ci', cible: bouton('.fenetre .tuile.sort:not(:disabled)') },
        { texte: `Ouvrez le grimoire de ${nomDe(h)}.`, mot: 'Son grimoire', cible: bouton('#barre-heros [aria-label="Grimoire"]') },
      ];
    },
  },
  {
    id: 'assieger', du: 11, au: 14, titre: 'Toc, toc',
    pourquoi: 'Un bourg paie chaque jour, et compte pour la victoire. Votre catapulte s’occupe de la porte.',
    appris: 'Prendre une cité',
    fait: (m) => m.g.players[m.moi]!.towns.length > 1,
    gestes: (m) => {
      const h = premier(m);
      return h ? aller(m, h, chercher(m, h, CITE, 2, 0.62) ?? chercher(m, h, CITE, 4, 0.62), { ici: 'Touchez ce bourg : la fiche dit combien ils sont derrière.', mot: 'À prendre', partir: 'La fiche est bonne. On y va, et on frappe fort.', motPartir: 'À l’assaut !' }) : [];
    },
  },
  {
    id: 'carte', du: 13, au: 14, tot: 5, titre: 'Vu de très haut',
    pourquoi: 'Tout ce que vous connaissez du pays tient sur une feuille : vos châteaux, vos mines, et ce qu’il reste à prendre.',
    appris: 'Lire la grande carte',
    fait: (m) => m.carnet.lus.includes('carte'),
    gestes: (m) => (m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Touchez un endroit, et la vue y va.', mot: '', cible: bouton('.fenetre .grande-c'), lu: 'carte' },
      { texte: 'Dépliez la grande carte.', mot: 'La grande carte', cible: bouton('.agrandir,#bouton-carte') },
    ]),
  },
  {
    id: 'garder', du: 14, au: 14, tot: 5, titre: 'Et si la soupe est prête ?',
    pourquoi: 'La partie se garde toute seule, à chaque geste. Fermez quand vous voulez : à l’accueil, « Reprendre » vous ramène ici même.',
    appris: 'S’arrêter sans rien perdre',
    fait: (m) => m.carnet.lus.includes('garder'),
    gestes: (m) => (m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Regardez, puis refermez.', mot: '', cible: bouton('.fenetre .btn.or.large'), lu: 'garder' },
      { texte: 'Le menu : les réglages, et la sortie.', mot: 'Le menu', cible: bouton('[aria-label="Menu"]') },
    ]),
  },
];

/* ───────────────── La bataille ───────────────── */

export interface LeconDeBataille {
  readonly id: string;
  readonly texte: string;
  readonly sel: string | null;
  readonly rang: number;
  readonly total: number;
  /** dite par l'écran, pas prouvée par un ordre */
  readonly lu?: string;
}
type Coup = Extract<Command, { type: 'CombatAction' }>['action'];
const APPRIS_AU_COMBAT: Readonly<Record<string, string>> = { placer: 'Ranger ses troupes', bouger: 'Avancer', frapper: 'Frapper', tirer: 'Tirer de loin', attendre: 'Attendre son heure', defendre: 'Tenir sa place', sort: 'Lancer un sort', auto: 'Confier la bataille à son capitaine' };
const RANG_AU_COMBAT = Object.keys(APPRIS_AU_COMBAT);

/** Les gestes de bataille déjà faits de sa main. Une troupe d'assaillant s'appelle A, une troupe de la défense D. */
export function gestesDeBataille(l: readonly Command[], lus: readonly string[], enDefense = false): ReadonlySet<string> {
  const faits = new Set<string>(['auto', 'siege'].filter((x) => lus.includes(x)));
  const mien = (u: string): boolean => u.startsWith('A') || (enDefense && u.startsWith('D'));
  const note = (a: Coup): void => {
    if (a.kind === 'cast') faits.add('sort');
    if (a.kind === 'start') faits.add('placer');
    if (!('unit' in a) || !mien(a.unit)) return;
    if (a.kind === 'place') faits.add('placer');
    if (a.kind === 'move') faits.add('bouger');
    if (a.kind === 'attack') { faits.add('bouger'); faits.add('frapper'); }
    if (a.kind === 'shoot') faits.add('tirer');
    if (a.kind === 'wait') faits.add('attendre');
    if (a.kind === 'defend') faits.add('defendre');
  };
  for (const c of l) if (c.type === 'CombatAction') note(c.action);
  return faits;
}

/** Une chose à la fois, et seulement ce que la troupe qui joue peut faire tout de suite. */
export function leconDeBataille(m: Moment): LeconDeBataille | null {
  const c = m.combat;
  if (!c || c.finished) return null;
  const camp = campDuJoueur(c, m.moi);
  if (camp === null) return null;
  const faits = gestesDeBataille(m.ordres, m.carnet.lus, camp === 1);
  const passe = (id: string): boolean => faits.has(id) || m.carnet.passees[`bataille:${id}`] !== undefined;
  const dire = (id: string, texte: string, sel: string | null = null, lu?: string): LeconDeBataille => ({ id, texte, sel, rang: RANG_AU_COMBAT.filter((x) => faits.has(x)).length + 1, total: RANG_AU_COMBAT.length, ...(lu ? { lu } : {}) });
  if (c.placement) return passe('placer') ? null : dire('placer', 'Rangez vos troupes sur les cases claires : les tireurs derrière, les costauds devant. Puis, au combat !', '#au-combat,#en-place');
  const u = c.units.find((x) => x.uid === c.order[c.activeIndex]);
  if (!u || !u.alive || u.side !== camp) return null;
  const nom = CREATURES[u.creature]?.namePlural ?? 'Vos troupes';
  const ennemis = c.units.filter((x) => x.alive && x.side !== camp && x.slot >= 0);
  const tire = ennemis.some((x) => peutTirer(c, u, x));
  const touche = ennemis.some((x) => approches(c, u, x).length > 0);
  if (c.siege && camp === 0 && !passe('siege') && c.round <= 2) return dire('siege', 'Votre catapulte tire toute seule, une pierre par round. Restez à l’abri des tours, puis tous ensemble par la brèche.', null, 'siege');
  if (!passe('tirer') && tire) return dire('tirer', `${nom} : cette troupe tire de loin. Touchez un ennemi, n’importe où sur le champ.`);
  if (!passe('frapper') && touche && !tire) return dire('frapper', `${nom} : un ennemi est à portée. Touchez-le pour frapper. De dos, ça fait plus mal.`);
  if (!passe('bouger') && !tire) return dire('bouger', `${nom} : c’est à leur tour. Touchez une case claire, et la troupe avance.`);
  const h = m.g.heroes[(camp === 0 ? c.attacker.hero : c.defender.hero) ?? ''];
  if (!passe('sort') && h && h.spells.some((s) => { const d = SPELLS[s]; return d && d.scope !== 'aventure' && h.mana >= d.cost; }) && !c.spellCastThisRound[m.moi]) return dire('sort', 'Votre livre : un sort par round, en plus du reste. Lancez-en un, votre troupe jouera après.', '#sort:not(:disabled):not([aria-pressed=true])');
  if (!passe('attendre') && !u.hasWaited && !touche && !tire) return dire('attendre', 'Trop loin pour frapper ? Attendez : l’ennemi s’avance, et vous cognez le premier.', '[aria-label="Attendre"]:not(:disabled)');
  if (!passe('defendre') && !touche && !tire) return dire('defendre', 'Rien à faire d’utile ? Défendez : la troupe se couvre jusqu’à son prochain tour.', '[aria-label="Se défendre"]:not(:disabled)');
  if (!passe('auto') && faits.has('frapper')) return dire('auto', 'Vous savez vous battre. Pressé ? Votre capitaine finit à votre place, et vous rend la main quand vous voulez.', '[aria-label="Combat automatique"]', 'auto');
  return null;
}

/* ───────────────── Le fil des jours ───────────────── */

export interface Page {
  readonly genre: 'lecon' | 'libre' | 'fin';
  readonly id: string;
  readonly titre: string;
  readonly pourquoi: string;
  readonly gestes: readonly Geste[];
  /** la leçon en cours, et combien aujourd'hui ; absent hors leçon */
  readonly rang?: number;
  readonly total?: number;
}

/** Pas plus de leçons que cela dans une journée : le reste attend demain, s'il le peut. */
const PAR_JOUR = 5;
const cherche = (m: Moment, id: string): boolean => m.carnet.faites[id] === undefined && m.carnet.passees[id] === undefined && m.g.turn <= (LECONS.find((l) => l.id === id)?.au ?? 0);
/** Ce qu'il faut garder pour les prochaines leçons qui coûtent : la guilde, le second héros, puis le rempart. */
function reste(m: Moment, cout: Partial<Resources>): boolean {
  const j = m.g.turn;
  const garder: Partial<Resources> = {};
  const mettre = (r: Partial<Resources>): void => { for (const k of Object.keys(r) as ResourceKey[]) garder[k] = (garder[k] ?? 0) + (r[k] ?? 0); };
  if (j < 6 && cherche(m, 'guilde')) mettre(BUILDINGS['guilde_1']!.cost);
  if (j < 7 && cherche(m, 'taverne')) mettre({ ecus: HERO_HIRE_COST });
  if (j >= 8 && cherche(m, 'murs')) mettre(BUILDINGS['rempart']!.cost);
  const r = m.g.players[m.moi]!.resources;
  return (Object.keys(cout) as ResourceKey[]).every((k) => r[k] - (cout[k] ?? 0) >= (garder[k] ?? 0));
}

/** Retient ce qui vient d'être appris ; rend le même carnet quand rien n'a changé. */
export function noter(c: Carnet, m: Omit<Moment, 'carnet'>): Carnet {
  let n = c.partie === m.g.id ? c : carnetNeuf(m.g.id);
  if (n.matins[m.g.turn] === undefined) n = { ...n, matins: { ...n.matins, [m.g.turn]: m.ordres.length } };
  const faites = LECONS.filter((l) => n.faites[l.id] === undefined && l.fait({ ...m, carnet: n }));
  return faites.length ? { ...n, faites: { ...n.faites, ...Object.fromEntries(faites.map((l) => [l.id, m.g.turn])) } } : n;
}
export const lire = (c: Carnet, quoi: string): Carnet => (c.lus.includes(quoi) ? c : { ...c, lus: [...c.lus, quoi] });
export const passer = (c: Carnet, id: string, jour: number): Carnet => ({ ...c, passees: { ...c.passees, [id]: jour } });

/** La page du moment : une leçon du jour, puis de quoi finir la journée. */
export function page(m: Moment): Page | null {
  const { g, carnet: c } = m;
  /* une rencontre de route attend sa réponse : elle a la parole */
  if (m.lieu === 'combat' || m.lieu === 'menu' || debout(m).some((h) => h.rencontre)) return null;
  const jour = g.turn;
  const malheur = sansToit(m) ?? vaincu(m);
  if (malheur) return malheur;
  const vues = LECONS.filter((l) => c.faites[l.id] === jour || c.passees[l.id] === jour).length;
  const pretes = (du: (l: Lecon) => number): { l: Lecon; gestes: readonly Geste[] }[] =>
    LECONS.filter((l) => du(l) <= jour && jour <= l.au && c.faites[l.id] === undefined && c.passees[l.id] === undefined)
      .map((l) => ({ l, gestes: l.gestes(m) }))
      .filter((x) => x.gestes.length > 0);
  const prevues = pretes((l) => l.du);
  /* une journée creuse, faute d'écus par exemple : on avance une petite leçon qui ne coûte rien */
  const restent = prevues.length || vues ? prevues : pretes((l) => l.tot ?? l.du).slice(0, 1);
  const aujourdhui = vues >= PAR_JOUR ? restent.filter((x) => x.l.au <= jour || x.l.id === 'niveau') : restent.slice(0, Math.max(1, PAR_JOUR - vues));
  const x = aujourdhui[0];
  if (x) return { genre: 'lecon', id: x.l.id, titre: x.l.titre, pourquoi: typeof x.l.pourquoi === 'string' ? x.l.pourquoi : x.l.pourquoi(m), gestes: x.gestes, rang: vues + 1, total: vues + aujourdhui.length };
  return auFilDuJour(m) ?? finir(m);
}

const CITE = (p: Proche): boolean => p.o.kind === 'village' || p.o.kind === 'ville';
/** Plus un seul château : les jours sont comptés, et rien d'autre ne presse. */
function sansToit(m: Moment): Page | null {
  const { g, carnet: c } = m;
  const p = g.players[m.moi]!;
  if (p.towns.length > 0) return null;
  const id = `sanstoit:${g.turn}`;
  const h = premier(m);
  if (!h || c.passees[id] !== undefined || c.lus.includes(id)) return null;
  const n = Math.max(1, joursDeSursis(g) - (g.turn - (p.sansCiteDepuis ?? g.turn)));
  const but = chercher(m, h, CITE, 3, 0.9);
  const route = aller(m, h, but, { ici: 'Celui-là est à votre portée : reprenez-le.', mot: 'À prendre', partir: 'La fiche dit le risque. On y va.', motPartir: 'À l’assaut !' });
  /* il est en chemin, et n'a plus de jambes pour aujourd'hui */
  if (but && !route.length) return null;
  return {
    genre: 'libre',
    id,
    titre: 'On vous a pris le château',
    pourquoi: `Il vous reste ${n > 1 ? `${n} jours` : 'un jour'} pour en tenir un, le vôtre ou un autre. Passé ce délai, la partie s’arrête pour vous.`,
    gestes: route.length ? route : m.lieu === 'cite' ? [DEHORS] : [{ texte: 'Aucun n’est à prendre d’ici sans y laisser sa chemise. Rassemblez vos troupes, et cherchez le moins gardé.', mot: 'Votre armée', cible: bouton('#barre-heros,#barre-vaincu'), suite: id }],
  };
}

/** Le meilleur des nôtres vient de perdre une bataille : ce n'est pas grave, et il faut le dire. */
function vaincu(m: Moment): Page | null {
  const { g, carnet: c } = m;
  const h = g.players[m.moi]!.heroes.flatMap((u) => g.heroes[u] ?? []).filter((x) => x.downUntilTurn > g.turn).sort((a, b) => b.level - a.level)[0];
  if (!h) return null;
  const id = `vaincu:${h.def}:${h.downUntilTurn}`;
  if (c.passees[id] !== undefined || c.lus.includes(id)) return null;
  const nom = nomDe(h);
  const n = h.downUntilTurn - g.turn;
  const quand = n > 1 ? `dans ${n} jours` : 'demain';
  const chez = g.players[m.moi]!.towns.length > 0;
  const riche = chez && g.players[m.moi]!.resources.ecus >= HERO_RECALL_COST;
  const voir: Geste = { texte: `Touchez le portrait de ${nom}.`, mot: nom, cible: bouton(`.rang[aria-label="Vos héros"] [aria-label="${nom}"]`) };
  return {
    genre: 'libre',
    id,
    titre: 'Ça arrive aux meilleurs',
    pourquoi: `${nom} a perdu ses troupes, pas ses talents. Il rentre à pied, et sera au château ${quand}.`,
    gestes: m.lieu === 'cite' ? [DEHORS] : riche
      ? [{ texte: `Pressé ? Une calèche le ramène tout de suite, pour ${nombre(HERO_RECALL_COST)} écus.`, mot: 'Le ramener', cible: bouton('#caleche:not([aria-disabled=true])') }, voir]
      : [{ texte: 'En attendant, levez des troupes : il en aura besoin.', mot: 'Il rentre à pied', cible: bouton('#barre-vaincu'), suite: id }, voir],
  };
}

/** Les leçons sont finies, la journée non : le chantier du jour, les recrues, puis ce qui reste de jambes à chacun. */
function auFilDuJour(m: Moment): Page | null {
  const { g, carnet: c } = m;
  const plusTard = (id: string): boolean => (id.includes('_amelioration_') && cherche(m, 'ameliorer')) || (DEFENSE.test(id) && cherche(m, 'murs'));
  const libre = (id: string, titre: string, pourquoi: string, gestes: readonly Geste[]): Page | null => (gestes.length ? { genre: 'libre', id, titre, pourquoi, gestes } : null);
  const t = maCite(m);
  if (t && g.turn >= 2) {
    if (c.passees['chantier'] !== g.turn) {
      const o = t.builtThisTurn ? null : conseilDeChantier(lignees(g, t).filter((l) => l.suite && !plusTard(l.suite.id) && reste(m, l.suite.cout)));
      const p = o ? libre('chantier', 'Le chantier du jour', 'Un jour sans ouvrage est un jour perdu. Celui-ci est payable tout de suite.', batir(m, o.id)) : null;
      if (p) return p;
    }
    const x = g.turn > 6 && !cherche(m, 'marche') && c.passees['troc'] !== g.turn ? manque(m) : null;
    if (x && reste(m, { ecus: (BUILDINGS[x.id]?.cost.ecus ?? 0) + 300 * x.combien })) {
      const p = libre('troc', 'Un saut au marché', `Il manque ${MARCHANDISE[x.quoi]} pour « ${BUILDINGS[x.id]?.name} ». Vos écus dorment : le marché en vend.`, troquer(m, 'ecus', x.quoi, x.combien));
      if (p) return p;
    }
    if (c.passees['embauche'] !== g.turn && !ordres(m, 'RecruitCreatures', g.turn).length && aLever(m) > 0 && reste(m, panierRecrues(g, t).cout)) {
      const p = libre('embauche', 'On embauche', 'Des recrues attendent, et la bourse suit. Ne les laissez pas au voisin.', auChateau(m, recruter('Tout le monde en rang.')));
      if (p) return p;
    }
    const h = premier(m);
    if (h && c.passees['releve'] !== g.turn && !assaut(m) && armyPower(t.garrison) > 0.35 * armyPower(h.army)) {
      const la = t.visitingHero === h.uid;
      const p = libre('releve', 'La relève', `Du monde s’ennuie à la garnison. ${nomDe(h)} saura quoi en faire.`, la ? auChateau(m, [confier(h)], t) : rentrer(m, h, t, `Ramenez ${nomDe(h)} au château : ses renforts l’attendent.`));
      if (p) return p;
    }
  }
  return balade(m);
}
/** Ce qu'une leçon à venir doit encore montrer ne se fait pas au passage. */
function promis(m: Moment, p: Proche): boolean {
  if (p.e.garde && cherche(m, 'garde')) return true;
  if (p.o.kind === 'mine') return cherche(m, 'mine');
  if (p.o.kind === 'artefact') return cherche(m, 'artefact');
  return (UNE_FOIS.includes(p.o.kind) && cherche(m, 'visiter')) || (REVIENT.includes(p.o.kind) && cherche(m, 'hebdo'));
}
/** Des lieux qui demandent des écus, une clef ou une armée entière : on n'y pousse pas au passage. */
const SANS_CONSEIL: readonly MapObject['kind'][] = ['village', 'ville', 'quete', 'ecole', 'cartographe', 'marche_noir', 'garde_frontiere', 'tente_clef'];
function balade(m: Moment): Page | null {
  const { g, carnet: c } = m;
  if (c.passees['balade'] === g.turn) return null;
  const l = debout(m).sort((a, b) => Number(b.uid === m.h?.uid) - Number(a.uid === m.h?.uid));
  for (const h of l) {
    if (h.movement < 200) continue;
    const p = chercher(m, h, (x) => !SANS_CONSEIL.includes(x.o.kind) && !promis(m, x), 1);
    if (p) return { genre: 'libre', id: 'balade', titre: `${nomDe(h)} a encore des jambes`, pourquoi: p.e.garde ? 'Une petite bataille facile, et ce qu’il y a derrière est à vous.' : RAMASSE.includes(p.o.kind) ? 'Tout ce qui traîne est à vous. Ce n’est écrit nulle part, mais c’est vrai.' : p.o.kind === 'mine' ? 'Encore une qui travaillera pour vous.' : bienfait(p.o), gestes: aller(m, h, p, p.e.garde ? { motPartir: 'À l’attaque !' } : {}) };
  }
  return null;
}
function finir(m: Moment): Page {
  const premierSoir = m.g.turn === 1;
  return {
    genre: 'fin',
    id: 'finir',
    titre: 'La journée est faite',
    pourquoi: premierSoir ? 'Quand tout le monde a marché et que les maçons sont au lit, on tourne le sablier. Les autres jouent, et demain chacun repart frais.' : m.g.turn >= DERNIER_JOUR ? 'Dernier soir de leçon. Vous n’avez plus besoin de moi, mais ne le dites pas trop fort.' : 'Tout est en ordre. Promenez-vous encore si le cœur vous en dit.',
    gestes: m.lieu === 'cite' ? [DEHORS] : [
      { texte: 'Oui, on finit : demain, il aura des jambes neuves.', mot: 'Finir le tour', cible: bouton('.fin .tuile .btn.or') },
      { texte: 'Finissez le tour.', mot: 'Finir le tour', cible: bouton('#fin-du-tour') },
    ],
  };
}

/** « Semaine 1, jour 2 · leçon 3 sur 4 » */
export const enTete = (g: GameState, p: Page): string => `Semaine ${weekOf(g.turn)}, jour ${dayOf(g.turn)}${p.rang ? ` · leçon ${p.rang} sur ${p.total}` : ''}`;

/** Au soir du dernier jour : ce qu'on sait faire, sur la carte puis en bataille. */
export function bilan(c: Carnet, l: readonly Command[]): { carte: string[]; bataille: string[] } {
  const g = gestesDeBataille(l, c.lus);
  return { carte: LECONS.filter((x) => c.faites[x.id] !== undefined).sort((a, b) => c.faites[a.id]! - c.faites[b.id]!).map((x) => x.appris), bataille: RANG_AU_COMBAT.filter((x) => g.has(x)).map((x) => APPRIS_AU_COMBAT[x]!) };
}

/** Le doigt touche, la souris clique. */
export const auDoigt = (t: string, doigt: boolean): string =>
  doigt ? t : t.replace(/([Tt])ouchez(-l[ae]s?)?( encore)?( )?/g, (_, T: string, le?: string, encore?: string, blanc?: string) => `${T === 'T' ? 'C' : 'c'}liquez${encore ?? ''}${le ? ' dessus' : blanc && !encore ? ' sur' : ''}${blanc ?? ''}`);
