/**
 * Les aventures à étapes de la grande carte : une histoire qui commence à un lieu, continue à un
 * autre, et se souvient de ce qu'on a répondu. Les textes sont dans le contenu ; ici, seulement
 * l'ordre des étapes, la mémoire et le prix.
 *
 * Rien à croiser sur la route ni à tirer au sort : l'étape attend au lieu qui porte son nom, et
 * se propose à la fin de la visite. Sans réponse, elle se repropose au passage suivant.
 *
 * La mémoire tient dans la chronique : `aventure.<id>.<joueur>` vaut `<réponses>@<jour>`, et
 * `aventure.<id>.premier` le nom du héros qui a emporté le lot.
 */
import type { AventureDef, AventureEtape, GameEvent, GameState, HeroInstance, MapCoord, MapObject, PlayerId, RencontreDef, WorldMap } from '../types.js';
import { content, estGrandeCarte } from '../core/index.js';
import { LEDGER_UID, nomDuHeros, notice, setLedgerInt, setLedgerString } from './common.js';

const defs = (state: GameState): readonly AventureDef[] => (estGrandeCarte(state) ? (content().AVENTURES ?? []) : []);

/** Lecture seule : l'interface passe aussi par ici, et ne doit pas ouvrir une chronique qui n'existe pas. */
const chronique = (state: GameState, clef: string): unknown => state.objects[LEDGER_UID]?.data[clef];

/** Les réponses déjà données par ce clan, une par étape franchie. */
const reponses = (state: GameState, id: string, p: PlayerId): string => String(chronique(state, `aventure.${id}.${p}`) ?? '').split('@')[0]!;

const lieuNomme = (state: GameState, nom: string): MapObject | undefined => Object.values(state.objects).find((o) => o.data.name === nom);

/** Jour où ce clan a honoré cette doléance : noté sur la grande carte seulement. */
export const clefHonneur = (obj: MapObject, p: PlayerId): string => `doleance.jour.${obj.uid}.${p}`;

function honoree(state: GameState, nom: string, p: PlayerId, jours = 0): boolean {
  const o = lieuNomme(state, nom);
  const liste = (o?.data.quete as { honore?: unknown } | undefined)?.honore;
  if (!o || !Array.isArray(liste) || !liste.includes(p)) return false;
  return state.turn >= Number(chronique(state, clefHonneur(o, p)) ?? 0) + jours;
}

const ouverte = (state: GameState, e: AventureEtape, p: PlayerId): boolean => !e.apres || honoree(state, e.apres.doleance, p, e.apres.jours);

/** À la fin d'une visite : si une histoire attend ici, elle se présente. */
export function accrocherAventure(state: GameState, hero: HeroInstance, obj: MapObject): GameEvent[] {
  const p = hero.owner;
  if (hero.rencontre || state.players[p]?.kind !== 'humain') return [];
  for (const d of defs(state)) {
    const n = reponses(state, d.id, p).length;
    const e = d.etapes[n];
    /* finie, il n'y a plus d'étape ; et bien des tas de bois n'ont pas de nom */
    if (!e || e.lieu !== obj.data.name || !ouverte(state, e, p)) continue;
    hero.rencontre = `aventure:${d.id}:${n}`;
    return [{ type: 'EncounterMet', hero: hero.uid, encounter: hero.rencontre }];
  }
  return [];
}

/** Une histoire attend-elle ce clan à ce lieu ? */
export const aventureIci = (state: GameState, p: PlayerId, obj: MapObject): boolean =>
  defs(state).some((d) => {
    const e = d.etapes[reponses(state, d.id, p).length];
    return e !== undefined && e.lieu === obj.data.name && ouverte(state, e, p);
  });

/** La scène d'une étape, avec les mots que les réponses passées lui donnent. */
export function aventureDef(id: string, state: GameState, hero: HeroInstance): RencontreDef | null {
  const [, nom, rang] = id.split(':');
  const d = defs(state).find((x) => x.id === nom);
  const faites = d ? reponses(state, d.id, hero.owner) : '';
  const e = d?.etapes[Number(rang)];
  if (!d || !e || faites.length !== Number(rang)) return null;
  const scene = { id, titre: d.titre, image: e.image };
  const passe = chronique(state, `aventure.${d.id}.premier`);
  if (typeof passe === 'string' && Number(rang) === d.etapes.length - 1) return { ...scene, texte: d.tropTard.texte.replaceAll('{cousin}', nomDuHeros(passe)), choix: d.tropTard.choix };
  const v = e.variantes?.find((x) => (!x.choix || new RegExp(`^${x.choix}`).test(faites)) && (!x.honore || honoree(state, e.lieu, hero.owner)));
  return { ...scene, texte: v?.texte ?? e.texte, choix: v?.reponses ?? e.choix };
}

/** Le joueur a répondu : l'étape est franchie, et le premier au bout signe. */
export function avancerAventure(state: GameState, hero: HeroInstance, id: string, choix: number): void {
  const [, nom, rang] = id.split(':');
  const d = defs(state).find((x) => x.id === nom);
  if (!d) return;
  setLedgerString(state, `aventure.${d.id}.${hero.owner}`, `${reponses(state, d.id, hero.owner)}${choix}@${state.turn}`);
  if (Number(rang) === d.etapes.length - 1 && chronique(state, `aventure.${d.id}.premier`) === undefined) setLedgerString(state, `aventure.${d.id}.premier`, hero.def);
}

/** Celles qui s'annoncent avant qu'on ne tombe dessus : une rumeur, une seule fois. */
export function rumeurs(state: GameState, p: PlayerId): GameEvent[] {
  const out: GameEvent[] = [];
  for (const d of defs(state)) {
    const clef = `aventure.${d.id}.rumeur.${p}`;
    if (!d.rumeur || chronique(state, clef) !== undefined || reponses(state, d.id, p) || !ouverte(state, d.etapes[0]!, p)) continue;
    setLedgerInt(state, clef, state.turn);
    out.push(notice(p, d.rumeur, 'warn'));
  }
  return out;
}

export interface AventureEnCours {
  id: string;
  titre: string;
  but: string;
  fait: number;
  total: number;
  /** où aller, si ce clan a déjà vu l'endroit */
  at: MapCoord | null;
}

/** Les histoires commencées et pas finies, pour le carnet de quêtes. Ne modifie rien. */
export function aventuresEnCours(state: GameState, world: WorldMap, p: PlayerId): AventureEnCours[] {
  const fog = state.players[p]?.fog;
  const out: AventureEnCours[] = [];
  for (const d of defs(state)) {
    const fait = reponses(state, d.id, p).length;
    const e = d.etapes[fait];
    if (!e || (fait === 0 && !(d.rumeur && ouverte(state, e, p)))) continue;
    const at = lieuNomme(state, e.lieu)?.entrance;
    out.push({ id: d.id, titre: d.titre, but: e.but, fait, total: d.etapes.length, at: at && fog?.[at.row * world.cols + at.col] ? at : null });
  }
  return out;
}
