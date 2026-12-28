/**
 * Ce que les maisons de l'ordinateur ont fait depuis hier, et ce qu'on en dit au joueur : une vignette par matin, au
 * plus, plus souvent les deux premières semaines. Rien n'est inventé. Les bannières se lisent en comparant l'état d'hier
 * à celui de ce matin, ce qui marche aussi en ligne, où il arrive sans événement, comme les recrues là-bas ; les
 * batailles et les repaires viennent du récit du moteur, et les recrues aussi quand on joue seul. Une bannière sur une cité ou un Sceau se voit de tous ; le reste se dit sans
 * adresse.
 */
import { gazette, HEROES, manchette, type Acte } from '@auvergne/content';
import { fogAt, HERO_DOWN_DAYS, playerName, SEALS_REQUIRED, type GameEvent, type GameSetup, type GameState, type HeroId, type HeroInstance, type HeroUid, type ObjectUid, type PlayerId, type SealId, type WorldMap } from '@auvergne/engine';

export interface Nouvelle {
  acte: Acte;
  maison: PlayerId;
  jour: number;
  quoi?: string;
  chez?: PlayerId;
  /** la cité, le Sceau, le gisement ou le capitaine dont on parle */
  bien?: string;
}

/** Ce que ce navigateur retient des rivaux, d'un matin à l'autre. */
export interface Memoire {
  jour: number;
  /** qui tient chaque cité et chaque Sceau : une bannière se voit de partout */
  bannieres: Record<string, PlayerId | null>;
  faits: string[];
  /** les gisements du joueur : on lui dira qui les lui prend */
  mines: ObjectUid[];
  /** ce qu'on n'a pas encore raconté */
  attente: Nouvelle[];
  /** phrases dites, et le jour */
  dites: Record<string, number>;
  derniere: { jour: number; maison: PlayerId; acte: Acte } | null;
  /** capitaines rivaux déjà rencontrés */
  vus: HeroUid[];
  presentes: boolean;
}

/** Le nom d'une maison, nu : en ligne, le serveur y colle déjà « (ordinateur) », et chaque écran le dit à sa façon. */
export const nomNu = (g: GameState, p: PlayerId | null): string => playerName(g, p).replace(/ \(ordinateur\)$/, '');

/** Le cousin qui parle au nom d'une maison, si c'est l'ordinateur qui la joue. On ne prête rien à une vraie personne. */
export function chefDe(g: GameState, setup: GameSetup | null, p: PlayerId): HeroId | null {
  const s = setup?.players.find((x) => x.id === p);
  return s?.kind === 'ia' && g.players[p]?.kind === 'ia' ? (s.hero ?? null) : null;
}

/* ── Les faits ───────────────────────────────────────────────────────────── */

const GISEMENTS: Readonly<Record<string, string>> = { granit: 'une carrière', fer: 'une mine de fer' };

/** Tout ce que tiennent les rivaux ce matin, une ligne par fait. En ligne, rien que ce qui est public. */
function releverLesFaits(g: GameState, setup: GameSetup | null, moi: PlayerId, enLigne: boolean): Map<string, Nouvelle> {
  const l = new Map<string, Nouvelle>();
  const noter = (acte: Acte, maison: PlayerId | null | undefined, bien: string, quoi?: string): void => {
    if (maison && maison !== moi && chefDe(g, setup, maison)) l.set(`${acte}:${maison}:${bien}`, { acte, maison, jour: g.turn, bien, ...(quoi ? { quoi } : {}) });
  };
  if (enLigne) {
    for (const p of Object.values(g.players)) if (!p.alive) noter('ruine', p.id, '');
    /* le serveur donne le nom et la bannière de chaque capitaine, jamais l'endroit : qui s'engage se sait donc */
    for (const h of Object.values(g.heroes)) noter('renfort', h.owner, h.uid, HEROES[h.def]?.name);
    return l;
  }
  for (const o of Object.values(g.objects)) {
    const quoi = o.kind === 'mine' ? GISEMENTS[String(o.data['resource'])] : undefined;
    if (quoi) noter('gisement', o.owner, o.uid, quoi);
  }
  return l;
}
export function nomDuSceau(g: GameState, s: string): string {
  const o = Object.values(g.objects).find((x) => x.kind === 'sceau' && x.data['seal'] === s);
  return String(o?.data['name'] ?? 'Sceau des Marches');
}

const minesDe = (g: GameState, moi: PlayerId): ObjectUid[] => Object.values(g.objects).filter((o) => o.kind === 'mine' && o.owner === moi).map((o) => o.uid);
const bannieresDe = (g: GameState): Memoire['bannieres'] => Object.fromEntries([...Object.values(g.towns).map((t) => [t.uid, t.owner] as const), ...Object.entries(g.seals).map(([s, { owner }]) => [s, owner] as const)]);

export function memoireNeuve(g: GameState, setup: GameSetup | null, moi: PlayerId, world: WorldMap, enLigne: boolean): Memoire {
  return { jour: g.turn, bannieres: bannieresDe(g), faits: [...releverLesFaits(g, setup, moi, enLigne).keys()], mines: minesDe(g, moi), attente: [], dites: {}, derniere: null, vus: enVue(g, moi, world).map((h) => h.uid), presentes: g.turn > 1 };
}

/** Compare à la dernière fois, et range ce qui a changé dans ce qu'il reste à raconter. */
export function actualiser(m: Memoire, g: GameState, setup: GameSetup | null, moi: PlayerId, enLigne: boolean): void {
  const faits = releverLesFaits(g, setup, moi, enLigne);
  const bannieres = bannieresDe(g);
  /* une sauvegarde plus ancienne a été rouverte : ce qu'on savait n'est pas encore arrivé */
  if (g.turn < m.jour) Object.assign(m, { attente: [], derniere: null, dites: {} });
  else {
    const connus = new Set(m.faits);
    for (const [k, n] of faits) if (!connus.has(k) && !(n.acte === 'gisement' && m.mines.some((u) => k.endsWith(`:${u}`)))) m.attente.push(n);
    for (const [t, a] of Object.entries(bannieres)) {
      const avant = m.bannieres[t] ?? null;
      if (a === avant) continue;
      const cite = g.towns[t];
      const quoi = cite?.name ?? nomDuSceau(g, t);
      if (!a || a === moi || !chefDe(g, setup, a)) continue;
      m.attente.push({ acte: !cite ? 'sceau' : cite.isCapital ? 'capitale' : 'bourg', maison: a, jour: g.turn, quoi, bien: t, ...(avant ? { chez: avant } : {}) });
    }
    if (!enLigne)
      for (const uid of m.mines) {
        const o = g.objects[uid];
        if (o?.owner && o.owner !== moi && chefDe(g, setup, o.owner)) m.attente.push({ acte: 'rapine', maison: o.owner, jour: g.turn, quoi: String(o.data['name'] ?? 'Filon'), chez: moi, bien: uid });
      }
  }
  Object.assign(m, { jour: g.turn, bannieres, faits: [...faits.keys()], mines: minesDe(g, moi) });
}
/** Votre cité ou votre Sceau perdus se disent sur le moment : le matin n'y reviendra pas, pas même pour raconter à qui il les avait pris avant. */
export function dejaDit(m: Memoire, bien: string, par: PlayerId): void {
  m.bannieres[bien] = par;
  m.attente = m.attente.filter((n) => n.bien !== bien);
}

/**
 * Ce qui était vrai quand c'est arrivé l'est-il encore ? Entre-temps la place a pu être reprise, le capitaine battu, la
 * maison perdre son dernier toit : elle ne se vante alors plus de rien, sauf de ce qu'elle vous a pris.
 */
export function encoreVraie(n: Nouvelle, g: GameState, moi: PlayerId): boolean {
  const p = g.players[n.maison];
  if (!p || g.turn - n.jour > fraicheur(n.acte)) return false;
  if (n.acte === 'ruine') return !p.alive;
  if (!p.alive || (!p.towns.length && n.chez !== moi && n.acte !== 'defaite')) return false;
  const h = g.heroes[n.bien ?? ''];
  switch (n.acte) {
    case 'bourg':
    case 'capitale':
      return g.towns[n.bien ?? '']?.owner === n.maison;
    case 'sceau':
      return g.seals[n.bien as SealId]?.owner === n.maison;
    case 'gisement':
    case 'rapine':
      return g.objects[n.bien ?? '']?.owner === n.maison;
    case 'renfort':
      /* en ligne, un capitaine hors de vue est noté absent pour mille jours : on le croit debout */
      return h?.owner === n.maison && !(h.downUntilTurn > g.turn && h.downUntilTurn <= g.turn + HERO_DOWN_DAYS);
    case 'duel':
      return Boolean(n.chez && g.players[n.chez]?.alive);
    default:
      return true;
  }
}

/** À partir de cette force abattue, une victoire sur des gardiens vaut qu'on en parle. */
const GROSSE = 4000;

/** Ce que seul le récit du moteur sait dire : qui a gagné, contre qui et de combien, qui s'engage, qui vide un repaire. */
export function duRecit(evs: readonly GameEvent[], g: GameState, setup: GameSetup | null, moi: PlayerId): Nouvelle[] {
  const l: Nouvelle[] = [];
  let perdant: PlayerId | null = null;
  let gagnant: PlayerId | null = null;
  let force = 0;
  let ouverte = false;
  /** qui marchait : c'est lui qui attaque */
  let marcheur: PlayerId | undefined;
  let prise = false;
  const clore = (): void => {
    if (!ouverte) return;
    ouverte = false;
    if (perdant === moi || gagnant === moi) {
      /* une escarmouche réglée par les capitaines pendant le tour d'un rival ; une bataille livrée ou une cité prise s'est dite sur le moment */
      const lui = perdant === moi ? gagnant : perdant;
      if (lui && !prise && marcheur === lui && chefDe(g, setup, lui)) l.push({ acte: perdant === moi ? 'duel' : 'defaite', maison: lui, chez: moi, jour: g.turn });
      return;
    }
    if (gagnant && chefDe(g, setup, gagnant)) {
      if (perdant) l.push({ acte: 'duel', maison: gagnant, chez: perdant, jour: g.turn });
      else if (force >= GROSSE) l.push({ acte: 'victoire', maison: gagnant, jour: g.turn });
    } else if (perdant && !gagnant && chefDe(g, setup, perdant)) l.push({ acte: 'defaite', maison: perdant, jour: g.turn });
  };
  const noter = (acte: Acte, maison: PlayerId | undefined, bien: string, quoi?: string): void => {
    if (maison && maison !== moi && chefDe(g, setup, maison)) l.push({ acte, maison, jour: g.turn, bien, ...(quoi ? { quoi } : {}) });
  };
  for (const e of evs) {
    if (e.type === 'TownCaptured') prise = true;
    if (e.type === 'HeroMoved' && !ouverte) marcheur = g.heroes[e.hero]?.owner;
    if (e.type === 'HeroHired') noter('renfort', e.player, e.hero, HEROES[g.heroes[e.hero]?.def ?? '']?.name);
    else if (e.type === 'ObjectVisited' && e.result === 'banque_videe') noter('repaire', g.heroes[e.hero]?.owner, e.object);
    if (e.type === 'CombatStarted') {
      clore();
      [ouverte, prise, perdant, gagnant, force] = [true, false, null, null, 0];
    } else if (!ouverte) continue;
    else if (e.type === 'ResourcesChanged' && e.reason === 'Dépouilles de la bataille') {
      gagnant = e.player;
      force = 8 * (e.delta.ecus ?? 0);
    } else if (e.type === 'Notice' && e.player && e.text.includes(`dans ${HERO_DOWN_DAYS} jours, vexé`)) perdant = e.player;
    else if (e.type === 'HeroMoved' || e.type === 'TurnEnded') {
      clore();
      if (e.type === 'HeroMoved') marcheur = g.heroes[e.hero]?.owner;
    }
  }
  clore();
  return l;
}

/* ── Le choix du matin ───────────────────────────────────────────────────── */

const POIDS: Readonly<Record<Acte, number>> = { ruine: 9, capitale: 8, sceau: 7, duel: 6, rapine: 5, bourg: 5, defaite: 3, repaire: 3, victoire: 2, renfort: 2, gisement: 1 };
/** jours pendant lesquels un fait reste une nouvelle */
const fraicheur = (a: Acte): number => (POIDS[a] >= 7 ? 7 : POIDS[a] >= 5 ? 3 : 1);
/**
 * Jours de silence avant d'en reparler. On fait connaissance deux semaines ; après, les maisons se battent tous les
 * jours ou presque, et l'on ne dit que l'important, deux fois par semaine environ.
 */
const silence = (a: Acte, jour: number): number => (a === 'ruine' ? 1 : jour <= 14 ? (POIDS[a] >= 5 ? 1 : 2) : POIDS[a] >= 7 ? 3 : POIDS[a] >= 5 ? 4 : 8);
/** avant qu'un cousin ne répète une phrase */
const REPETITION = 28;

export interface Gazette extends Nouvelle {
  titre: string;
  texte: string;
  chef: HeroId;
}

/** La nouvelle de ce matin, ou rien. Ce qui est dit, ou trop vieux, sort de la mémoire. */
export function nouvelleDuMatin(m: Memoire, g: GameState, setup: GameSetup | null, moi: PlayerId): Gazette | null {
  const jour = g.turn;
  m.attente = m.attente.filter((n) => encoreVraie(n, g, moi));
  const depuis = m.derniere ? jour - m.derniere.jour : 99;
  const note = (n: Nouvelle): number => POIDS[n.acte] + (n.chez === moi ? 5 : 0) + (n.maison === m.derniere?.maison ? 0 : 0.6) + (n.acte === m.derniere?.acte ? 0 : 0.6);
  /* ce que vos capitaines ont réglé sans vous se dit dès le lendemain, quitte à se répéter */
  const rapport = (n: Nouvelle): boolean => n.chez === moi && (n.acte === 'duel' || n.acte === 'defaite');
  const l = m.attente.filter((n) => depuis >= (rapport(n) ? 1 : silence(n.acte, jour))).sort((a, b) => note(b) - note(a));
  for (const n of l) {
    const chef = chefDe(g, setup, n.maison)!;
    const phrases = gazette(chef, n.acte);
    const neuve = phrases.find((t) => jour - (m.dites[t] ?? -99) >= REPETITION);
    /* il a déjà tout dit là-dessus : une broutille se tait, une vraie nouvelle répète la plus ancienne */
    const texte = neuve ?? (POIDS[n.acte] >= 5 || rapport(n) ? [...phrases].sort((a, b) => m.dites[a]! - m.dites[b]!)[0]! : null);
    if (texte === null) continue;
    m.dites[texte] = jour;
    m.derniere = { jour, maison: n.maison, acte: n.acte };
    /* les broutilles de la veille s'en vont avec elle ; l'important attend demain */
    m.attente = m.attente.filter((x) => x !== n && POIDS[x.acte] >= 5);
    /* trois Sceaux font une Couronne : on compte ceux des autres */
    const compte = n.acte === 'sceau' ? ` (${String(g.players[n.maison]!.seals.length)} sur ${String(SEALS_REQUIRED)})` : '';
    return { ...n, chef, texte: `« ${texte} »`, titre: manchette({ acte: n.acte, qui: nomNu(g, n.maison), quoi: n.quoi, chez: n.chez === moi ? 'vous' : n.chez && nomNu(g, n.chez) }) + compte };
  }
  return null;
}

/** Ce que dit un cousin sur le moment, sans passer par le matin : votre cité prise, sa maison qui s'éteint. */
export function motDuChef(g: GameState, setup: GameSetup | null, p: PlayerId, a: Acte): string | null {
  const chef = chefDe(g, setup, p);
  const l = chef ? gazette(chef, a) : [];
  return l.length ? `« ${l[g.turn % l.length]!} »` : null;
}

/* ── La première rencontre ───────────────────────────────────────────────── */

/** Les capitaines rivaux que le joueur a sous les yeux. */
export function enVue(g: GameState, moi: PlayerId, world: WorldMap): HeroInstance[] {
  return Object.values(g.heroes).filter((h) => h.owner !== moi && h.downUntilTurn <= g.turn && !h.inTown && fogAt(g, moi, world, h.at) === 2);
}

/* ── Le carnet ───────────────────────────────────────────────────────────── */

const CLEF = 'auvergne.rivaux.v1';
type Carnet = [string, Memoire][];
const lire = (): Carnet => {
  try {
    const l = JSON.parse(localStorage.getItem(CLEF) ?? '[]') as Carnet;
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
};
export const memoireDe = (partie: string): Memoire | null => lire().find(([k]) => k === partie)?.[1] ?? null;
/** Six parties au plus : la plus ancienne laisse sa place. */
export function retenir(partie: string, m: Memoire): void {
  try {
    localStorage.setItem(CLEF, JSON.stringify([[partie, m], ...lire().filter(([k]) => k !== partie)].slice(0, 6)));
  } catch {
    /* navigation privée : on racontera sans se souvenir */
  }
}
