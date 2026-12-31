/**
 * Ce qu'un lieu connu vaut encore pour ce joueur et ce héros. Lecture seule : ni registre ouvert, ni tirage consommé,
 * ni rien que sa carte ne lui dise déjà.
 */
import { REGIONS, weekOf, type GameState, type HeroInstance, type HeroUid, type MapObject, type PlayerId, type SealId, type WorldMap } from '../types.js';
import { SEALS_REQUIRED, armySlotsFree, content, estGrandeCarte, soireeDe, treveJusquau } from '../core/index.js';
import { LEDGER_UID, canPay, dataInt, dataString, hasVisited } from './common.js';
import { ARTIFACT_TUNING } from './artifacts.js';
import { aventuresEnCours } from './aventures.js';
import { dameAttend } from './dames.js';
import { recruesPossibles } from './affaires.js';
import { MORCEAUX_REQUIS } from './grandes-quetes.js';
import { OBJECT_TUNING, questSatisfied, questTermsIfKnown } from './objects.js';

export type StatutDuLieu =
  | 'a_faire' // il y a quelque chose à y prendre, aujourd'hui, par ce héros
  | 'garde' // la même chose, après une bataille
  | 'empeche' // ça vaudrait la peine, mais il manque quelque chose : `motif`
  | 'a_rival' // la bannière d'un autre y flotte, et elle peut tomber
  | 'a_moi' // à nous, et rien de plus à y faire aujourd'hui
  | 'passage' // rien à prendre, mais on s'en sert pour voyager
  | 'revient' // déjà fait ; de nouveau bon au matin du jour `retour`
  | 'fait'; // déjà fait, et pour de bon

export type Motif = 'ecus' | 'ressource' | 'niveau' | 'sceaux' | 'laissez_passer' | 'carte' | 'treve' | 'rang' | 'besace';

export interface EtatDuLieu {
  readonly statut: StatutDuLieu;
  /** la bannière qui y flotte, telle que la carte la montre */
  readonly de: PlayerId | null;
  /** quelqu'un s'y bat avant de laisser entrer */
  readonly garde: boolean;
  /** pour qui vaut « déjà fait » : ce héros, la maison, ou tout le monde */
  readonly pour: 'heros' | 'maison' | 'tous';
  readonly retour: number | null;
  readonly motif: { readonly quoi: Motif; readonly il_faut: number; readonly on_a: number; readonly nom?: string } | null;
  /** ce héros y est passé, mais un autre des nôtres a encore à y gagner */
  readonly autre: HeroUid | null;
}

type Reste = Partial<EtatDuLieu> & { statut: StatutDuLieu };

/** Ce qui se calcule une fois pour tous les lieux d'une même image. Paresseux : on ne paie que ce qu'on demande. */
export interface VueDesLieux {
  readonly fog: Uint8Array | null;
  morceaux(): number;
  tresorPris(): boolean;
  regionsNeuves(): ReadonlySet<number>;
  histoires(): ReadonlySet<number>;
}
const unefois = <T>(f: () => T): (() => T) => {
  let v: { x: T } | null = null;
  return () => (v ??= { x: f() }).x;
};
const sac = (o: MapObject, clef: string): Record<string, unknown> => (o.data[clef] ?? {}) as Record<string, unknown>;
const note = (g: GameState, clef: string): unknown => g.objects[LEDGER_UID]?.data[clef];

export function vueDesLieux(g: GameState, monde: WorldMap, moi: PlayerId): VueDesLieux {
  const fog = g.players[moi]?.fog ?? null;
  return {
    fog,
    morceaux: unefois(() => { let n = 0; for (const u in g.objects) if (g.objects[u]!.kind === 'obelisque' && sac(g.objects[u]!, 'lecteurs')[moi] === true) n++; return n; }),
    tresorPris: unefois(() => { for (const u in g.objects) if (g.objects[u]!.data['tresor'] === true) return typeof g.objects[u]!.data['vide'] === 'string'; return true; }),
    regionsNeuves: unefois(() => { const s = new Set<number>(); if (fog) for (let i = 0; i < fog.length; i++) if (!fog[i]) s.add(monde.region[i]!); return s; }),
    histoires: unefois(() => new Set(aventuresEnCours(g, monde, moi).flatMap((a) => (a.at ? [a.at.row * monde.cols + a.at.col] : [])))),
  };
}

const RAMASSE: ReadonlySet<MapObject['kind']> = new Set(['ressource', 'coffre', 'artefact', 'caravane', 'garde']);

/** `null` : ce joueur n'en sait rien, ou il n'y a rien à en dire. */
export function etatDuLieu(g: GameState, monde: WorldMap, objet: MapObject, moi: PlayerId, heros: HeroInstance | null, vue: VueDesLieux = vueDesLieux(g, monde, moi)): EtatDuLieu | null {
  const o = g.objects[objet.uid] ?? objet;
  const p = g.players[moi];
  if (!p || o.kind === 'obstacle' || o.uid === LEDGER_UID) return null;
  const ici = o.entrance.row * monde.cols + o.entrance.col;
  const voile = vue.fog ? (vue.fog[ici] ?? 0) : 0;
  if (!voile) return null;
  if (o.spent && RAMASSE.has(o.kind)) return null;

  const cite = o.kind === 'ville' || o.kind === 'village' ? g.towns[String(o.data['townUid'])] : undefined;
  const de = proprietaire(g, o);
  const garde = cite ? de !== moi && (cite.garrison.some((s) => s && s.count > 0) || Boolean(cite.visitingHero ?? cite.garrisonHero)) : Boolean(o.guard?.some((s) => s.count > 0));
  /* une soirée finit à jour dit : ce qui reviendrait après ne revient pas */
  const terme = soireeDe(g)?.jours ?? Infinity;
  const rendre = (r: Reste): EtatDuLieu => {
    const e: EtatDuLieu = { pour: 'maison', retour: null, motif: null, autre: null, de, garde, ...r };
    return e.retour !== null && e.retour > terme ? { ...e, statut: e.de === moi ? 'a_moi' : 'fait', retour: null } : e;
  };

  const r = reste(g, monde, o, moi, heros, vue, voile, de);
  /* une histoire commencée se poursuit ici : c'est à faire, même au fond d'une auberge déjà vue */
  if (vue.histoires().has(ici) && r.statut !== 'garde') return rendre({ ...r, statut: garde && de !== moi ? 'garde' : 'a_faire', retour: null, motif: null });
  if (r.statut !== 'a_faire') return rendre(r);
  if (de && de !== moi && BANNIERES.has(o.kind)) return rendre({ ...r, statut: 'a_rival' });
  return rendre(garde ? { ...r, statut: 'garde' } : r);
}

/** Là où une bannière adverse peut être arrachée ; le belvédère en porte une, mais elle n'empêche rien. */
const BANNIERES: ReadonlySet<MapObject['kind']> = new Set(['ville', 'village', 'mine', 'demeure', 'sceau', 'maison_tresor']);

function proprietaire(g: GameState, o: MapObject): PlayerId | null {
  if (!BANNIERES.has(o.kind)) return null;
  const cite = g.towns[String(o.data['townUid'])];
  if (cite) return cite.owner;
  return o.owner ?? (o.kind === 'sceau' ? (g.seals[o.data['seal'] as SealId]?.owner ?? null) : null);
}

function reste(g: GameState, monde: WorldMap, o: MapObject, moi: PlayerId, h: HeroInstance | null, vue: VueDesLieux, voile: number, de: PlayerId | null): Reste {
  const p = g.players[moi]!;
  const lundi = weekOf(g.turn) * 7 + 1;
  const vu = hasVisited(o, moi);
  const a_faire: Reste = { statut: 'a_faire' };
  const fait: Reste = { statut: 'fait' };
  const manque = (quoi: Motif, il_faut: number, on_a: number, nom?: string): Reste => ({ statut: 'empeche', motif: { quoi, il_faut, on_a, ...(nom ? { nom } : {}) } });
  const paye = (prix: number): Reste => (prix > 0 && !canPay(g, moi, { ecus: prix }) ? manque('ecus', prix, p.resources.ecus) : a_faire);
  /** déjà vu par ce héros ? sinon, lequel des nôtres y gagnerait encore ? */
  const parHeros = (deja: (x: HeroInstance) => boolean, sinon: Reste = a_faire): Reste => {
    const autre = p.heroes.map((u) => g.heroes[u]).find((x) => x && x.uid !== h?.uid && x.downUntilTurn <= g.turn && !deja(x))?.uid ?? null;
    if (h ? !deja(h) : autre !== null) return { ...sinon, pour: 'heros' };
    return { statut: 'fait', pour: 'heros', autre };
  };
  /** le compte du jour ne se lit que pour ce héros */
  const duJour = (clef: string): boolean => h !== null && note(g, `${clef}.${o.uid}.${h.uid}.jour`) === g.turn;

  switch (o.kind) {
    case 'ressource':
    case 'coffre':
    case 'caravane':
    case 'garde':
      return { statut: 'a_faire', pour: 'tous' };
    case 'artefact':
      /* besace pleine, la pièce serait perdue (`visitArtifact` vide le lieu avant de la ranger) */
      return h && h.backpack.length >= ARTIFACT_TUNING.backpackMax ? { ...manque('besace', 1, 0), pour: 'heros' } : { statut: 'a_faire', pour: 'tous' };
    case 'mine':
      return de === moi ? { statut: 'a_moi' } : a_faire;
    case 'ville':
    case 'village': {
      if (de === moi) return { statut: 'a_moi' };
      const cite = g.towns[String(o.data['townUid'])];
      return cite?.isCapital && de && g.turn <= treveJusquau(g) ? manque('treve', treveJusquau(g) + 1, g.turn) : a_faire;
    }
    case 'demeure': {
      if (de !== moi) return a_faire;
      const stock = dataInt(o, 'stock', 0);
      if (stock <= 0) return { statut: 'revient', retour: lundi };
      if (!h || recruesPossibles(g, h, o) > 0) return a_faire;
      return armySlotsFree(h.army, String(o.data['creature'])) ? manque('ecus', content().CREATURES[String(o.data['creature'])]?.cost.ecus ?? 0, p.resources.ecus) : { ...manque('rang', 1, 0), pour: 'heros' };
    }
    case 'sceau':
      return de === moi ? { statut: 'a_moi' } : a_faire;
    case 'maison_tresor':
      if (soireeDe(g)) return de === moi ? { statut: 'a_moi' } : a_faire;
      if (de === moi && g.claim?.by === moi) return { statut: 'a_moi' };
      return p.seals.length < SEALS_REQUIRED ? manque('sceaux', SEALS_REQUIRED, p.seals.length) : a_faire;
    case 'belvedere':
      return vu ? fait : a_faire;
    case 'borne':
      return vu ? { statut: 'passage' } : a_faire;
    case 'monolithe':
      return vu ? { statut: 'passage' } : a_faire;
    case 'sanctuaire':
      return parHeros((x) => sac(o, 'pelerins')[x.uid] === true);
    case 'ecole':
      return parHeros((x) => sac(o, 'eleves')[x.uid] === true, paye(dataInt(o, 'prix', OBJECT_TUNING.ecolePrix)));
    case 'source':
      return duJour(OBJECT_TUNING.springLedgerKey) ? { statut: 'revient', retour: g.turn + 1, pour: 'heros' } : { statut: 'a_faire', pour: 'heros' };
    case 'fontaine':
    case 'temple': {
      const b = h?.benedictions?.find((x) => x.source === o.uid && x.jusquau >= g.turn);
      if (o.kind === 'fontaine' && duJour('fontaine.usage')) return { statut: 'revient', retour: b && b.value > 0 ? b.jusquau + 1 : g.turn + 1, pour: 'heros' };
      return b && b.value > 0 ? { statut: 'revient', retour: b.jusquau + 1, pour: 'heros' } : { statut: 'a_faire', pour: 'heros' };
    }
    case 'auberge':
      return note(g, `${OBJECT_TUNING.innLedgerKey}.${o.uid}.${moi}.week`) === weekOf(g.turn) ? { statut: 'revient', retour: lundi } : a_faire;
    case 'moulin':
      /* de loin, on ne sait pas qu'un rival est passé : on ne le dit que de ce qu'on voit, ou d'un moulin qu'on a déjà fait tourner */
      return note(g, `${OBJECT_TUNING.moulinLedgerKey}.${o.uid}.roue.week`) === weekOf(g.turn) && (voile > 1 || vu) ? { statut: 'revient', retour: lundi, pour: 'tous' } : { statut: 'a_faire', pour: 'tous' };
    case 'banque': {
      if (!o.spent) return { statut: 'a_faire', pour: 'tous' };
      const semaine = o.data['reposeA'];
      /* la date dirait quand le rival est passé : on ne la donne qu'à qui l'a vidé, ou l'a sous les yeux */
      return { statut: 'revient', retour: typeof semaine === 'number' && (vu || voile > 1) ? (semaine - 1) * 7 + 1 : null, pour: 'tous' };
    }
    case 'obelisque':
      /* un morceau de plus ne sert à rien quand on les a tous, ou que le trou est vide */
      return sac(o, 'lecteurs')[moi] === true || vue.tresorPris() || vue.morceaux() >= MORCEAUX_REQUIS ? fait : a_faire;
    case 'tente_clef':
      return note(g, `${OBJECT_TUNING.laissezPasserLedgerKey}.${dataString(o, 'couleur') ?? 'grenat'}.${moi}`) === 1 ? fait : a_faire;
    case 'garde_frontiere': {
      if (o.spent) return { ...fait, pour: 'tous' };
      const couleur = dataString(o, 'couleur') ?? 'grenat';
      return note(g, `${OBJECT_TUNING.laissezPasserLedgerKey}.${couleur}.${moi}`) === 1 ? a_faire : manque('laissez_passer', 1, 0, couleur);
    }
    case 'cartographe': {
      if (sac(o, 'clients')[moi] === true) return fait;
      const nom = dataString(o, 'region');
      const region = nom ? (REGIONS as readonly string[]).indexOf(nom) : monde.region[o.at.row * monde.cols + o.at.col]!;
      return vue.regionsNeuves().has(region) ? paye(dataInt(o, 'prix', OBJECT_TUNING.cartographePrix)) : fait;
    }
    case 'marche_noir':
      if (o.spent) return estGrandeCarte(g) ? { statut: 'revient', retour: Math.max(lundi, 15), pour: 'tous' } : { ...fait, pour: 'tous' };
      if (h && h.backpack.length >= ARTIFACT_TUNING.backpackMax) return { ...manque('besace', 1, 0), pour: 'heros' };
      return { ...paye(dataInt(o, 'prix', 2500)), pour: 'tous' };
    case 'quete':
      return quete(g, o, moi, h, vue, manque, a_faire, fait, lundi, vu);
    default:
      return fait;
  }
}

function quete(g: GameState, o: MapObject, moi: PlayerId, h: HeroInstance | null, vue: VueDesLieux, manque: (q: Motif, f: number, a: number, nom?: string) => Reste, a_faire: Reste, fait: Reste, lundi: number, vu: boolean): Reste {
  if (typeof o.data['rocher'] === 'number') return sac(o, 'lecteurs')[moi] === true ? fait : a_faire;
  if (o.data['tresor'] === true) return typeof o.data['vide'] === 'string' ? { ...fait, pour: 'tous' } : vue.morceaux() >= MORCEAUX_REQUIS ? a_faire : manque('carte', MORCEAUX_REQUIS, vue.morceaux());
  const honore = sac(o, 'quete')['honore'];
  if (Array.isArray(honore) && honore.includes(moi)) {
    if (!estGrandeCarte(g) || !o.data['dame']) return fait;
    return dameAttend(g, moi, o) ? a_faire : { statut: 'revient', retour: lundi };
  }
  /* un rival a pu faire ouvrir la doléance : ses termes ne se disent qu'à qui les a entendus */
  const t = vu ? questTermsIfKnown(o) : null;
  if (!t) return a_faire;
  const p = g.players[moi]!;
  switch (t.kind) {
    case 'peage': { const a = t.resource ? p.resources[t.resource] : 0; return a >= t.need ? a_faire : manque('ressource', t.need, a, t.resource ?? undefined); }
    case 'escorte': return p.resources.ecus >= t.need ? a_faire : manque('ecus', t.need, p.resources.ecus);
    case 'sceaux': return p.seals.length >= t.seals ? a_faire : manque('sceaux', t.seals, p.seals.length);
    case 'renom': return !h || questSatisfied(g, h, t) ? { ...a_faire, pour: 'heros' } : { ...manque('niveau', t.level, h.level), pour: 'heros' };
  }
}
