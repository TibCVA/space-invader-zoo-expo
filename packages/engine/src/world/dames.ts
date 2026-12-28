/**
 * Repasser chez Mimi ou chez Lilette, sur la grande carte. Une scène par semaine et par clan, et
 * toujours sur du vrai : Mimi a remarqué quelque chose, Lilette lit le ciel des deux prochains
 * jours. Rien n'est tiré au sort, et rien n'est dit d'un rival qu'on ne sache déjà.
 *
 * La scène tient dans `hero.rencontre` : `dame:mimi:<remarque>[:<qui ou quoi>]`,
 * `dame:lilette:<demain>:<après-demain>:<suite>`.
 */
import { weekOf, type GameEvent, type GameState, type HeroInstance, type MapObject, type PlayerId, type RemarqueDeMimi, type RencontreDef } from '../types.js';
import { armyPower, content, estGrandeCarte } from '../core/index.js';
import { LEDGER_UID, dataBag, ledgerString, nomDuHeros, setLedgerString } from './common.js';
import { cielLisible } from './weather.js';

/** Au-dessus, Mimi demande ce qu'on compte en faire ; en dessous, où sont passés les autres. */
const BOURSE_PLEINE = 20000;
/** L'escorte du premier jour pèse 1 900 : en dessous de ceci, il manque vraiment du monde. */
const PETITE_TROUPE = 1300;

/** Ce qui est vrai de ce clan aujourd'hui, le plus grave d'abord. */
function remarques(state: GameState, hero: HeroInstance, obj: MapObject): string[] {
  const p = state.players[hero.owner]!;
  const out: string[] = [];
  const perdue = ((dataBag(obj, 'cites')[hero.owner] ?? []) as string[]).find((u) => state.towns[u] && state.towns[u].owner !== hero.owner);
  if (perdue) out.push(`cite:${perdue}`);
  if (armyPower(hero.army) < PETITE_TROUPE) out.push('armee');
  if (p.resources.ecus > BOURSE_PLEINE) out.push('ecus');
  const passes = ((obj.data.quete as { passes?: string[] } | undefined)?.passes ?? []).filter((d) => !p.heroes.some((u) => state.heroes[u]?.def === d));
  if (passes.length) out.push(`cousin:${passes[passes.length - 1]}`);
  return out;
}

/** Mimi retient ce qu'on tenait en sortant de chez elle : au retour, elle fait la différence. */
export function retenirLesCites(state: GameState, player: PlayerId, obj: MapObject): void {
  dataBag(obj, 'cites')[player] = [...state.players[player]!.towns].sort();
}

/** La scène de la semaine, ou `null` si l'on est déjà venu. */
export function sceneDeLaSemaine(state: GameState, hero: HeroInstance, obj: MapObject): GameEvent[] | null {
  const dame = obj.data.dame;
  const scenes = content().SCENES_DES_DAMES;
  if (!estGrandeCarte(state) || !scenes || hero.rencontre || state.players[hero.owner]?.kind !== 'humain') return null;
  if (dame !== 'mimi' && dame !== 'lilette') return null;
  const clef = `dame.${dame}.${hero.owner}`;
  const [semaine, dites = ''] = (ledgerString(state, clef) ?? '').split('@');
  if (semaine === String(weekOf(state.turn))) return null;
  let scene = `lilette:${state.weather.forecast.map(cielLisible).join(':')}:${weekOf(state.turn) % scenes.lilette.suites.length}`;
  let memoire = '';
  if (dame === 'mimi') {
    /* une remarque ne se fait qu'une fois ; le reste du temps, elle a d'autres sujets */
    const deja = dites.split(',').filter(Boolean);
    const fades = scenes.mimi.semaines.map((_, i) => `s${i}`);
    const choix = [...remarques(state, hero, obj), ...fades].find((x) => !deja.includes(x));
    scene = `mimi:${choix ?? fades[weekOf(state.turn) % fades.length]}`;
    memoire = [...(choix ? deja : []), choix ?? ''].filter(Boolean).join(',');
  }
  retenirLesCites(state, hero.owner, obj);
  setLedgerString(state, clef, `${weekOf(state.turn)}@${memoire}`);
  hero.rencontre = `dame:${scene}`;
  return [{ type: 'EncounterMet', hero: hero.uid, encounter: hero.rencontre }];
}

/** A-t-elle encore quelque chose à dire à ce clan cette semaine ? Lecture seule, pour le carnet de quêtes. */
export function dameAttend(state: GameState, player: string, obj: MapObject): boolean {
  const honore = (obj.data.quete as { honore?: string[] } | undefined)?.honore;
  if (!estGrandeCarte(state) || !honore?.includes(player)) return false;
  return String(state.objects[LEDGER_UID]?.data[`dame.${String(obj.data.dame)}.${player}`] ?? '').split('@')[0] !== String(weekOf(state.turn));
}

export function dameDef(id: string, state: GameState): RencontreDef | null {
  const scenes = content().SCENES_DES_DAMES;
  const [, dame, quoi = '', arg = '', suite = '0'] = id.split(':');
  if (!scenes) return null;
  if (dame === 'lilette') {
    const l = scenes.lilette;
    const demain = l.demain[cielLisible(quoi)];
    const apres = l.apres[cielLisible(arg)];
    const choix = l.suites[Number(suite)];
    return demain && apres && choix ? { id, titre: 'Lilette a regardé dans le chaudron', image: '/img/portraits/lilette.webp', texte: `${demain} ${apres}`, choix } : null;
  }
  const fade = /^s(\d+)$/.exec(quoi);
  const s = fade ? scenes.mimi.semaines[Number(fade[1])] : scenes.mimi.remarques[quoi as RemarqueDeMimi];
  if (!s) return null;
  const nom = quoi === 'cite' ? (state.towns[arg]?.name ?? 'Votre cité') : quoi === 'cousin' ? nomDuHeros(arg) : '';
  return { id, titre: fade ? 'Chez Mimi' : 'Mimi a remarqué quelque chose', image: '/img/portraits/mimi.webp', texte: s.texte.replaceAll('{cite}', nom).replaceAll('{cousin}', nom), choix: s.choix };
}
