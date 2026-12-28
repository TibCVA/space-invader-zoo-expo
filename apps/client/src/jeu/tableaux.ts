/** Les grandes scènes : un tableau peint, une bannière, un nom, une phrase. Qui paraît, combien de temps, et sous quels mots. */
import type { HeroId } from '@auvergne/content';
import { playerName, regles, soireeDe, standings, type GameSetup, type GameState, type PlayerId } from '@auvergne/engine';
import type { CleEffet } from '../landing/audio-bridge.js';
import { nombre } from '../screens/format.js';

export type Tableau = 'cite' | 'eteinte' | 'sacre' | 'defaite';

export interface Scene {
  clef: number;
  quoi: Tableau;
  /** la maison dont les couleurs flottent sur le tableau */
  de: PlayerId | null;
  heros: HeroId | null;
  titre: string;
  texte: string;
  /** déjà vue : on ne la raconte pas deux fois aussi longuement */
  breve: boolean;
  /** la peinture est là : le rideau se lève */
  levee: boolean;
}

interface Mise {
  image: string;
  /** où se pose l'étoffe : le masque qui la découpe */
  drap?: string;
  surtitre: string;
  son: CleEffet;
  /** la première fois, puis les suivantes, en millisecondes */
  duree: readonly [number, number];
}

export const MISES: Readonly<Record<Tableau, Mise>> = {
  cite: { image: '/img/tableaux/cite-prise.webp', drap: '/img/tableaux/cite-prise-drap.webp', surtitre: 'Cité prise', son: 'ville_prise', duree: [7000, 2600] },
  eteinte: { image: '/img/tableaux/defaite.webp', surtitre: 'Une maison s’éteint', son: 'cor', duree: [7000, 3000] },
  sacre: { image: '/img/tableaux/sacre.webp', drap: '/img/tableaux/sacre-drap.webp', surtitre: 'Le sacre', son: 'sacre', duree: [9000, 5000] },
  defaite: { image: '/img/tableaux/defaite.webp', surtitre: 'La route du retour', son: 'cor', duree: [8000, 4500] },
};

/** Où le meuble se brode, dans la peinture de 1536 × 1024 : centre, taille, et la pente de l'étoffe. */
export const BRODERIES: Partial<Record<Tableau, readonly (readonly [number, number, number, number])[]>> = {
  cite: [[946, 62, 46, 18]],
  sacre: [[100, 178, 92, 20], [265, 186, 66, 14], [1277, 192, 66, -14], [1441, 190, 88, -20]],
};

const CLEF = 'forez.scenes.v1';
/** Vrai si cet appareil a déjà vu ce tableau ; il l'aura vu ensuite. */
export function dejaVu(quoi: Tableau): boolean {
  try {
    const vus = JSON.parse(localStorage.getItem(CLEF) ?? '[]') as string[];
    if (vus.includes(quoi)) return true;
    localStorage.setItem(CLEF, JSON.stringify([...vus, quoi]));
  } catch {
    /* rien ne se garde ici : la scène reste longue */
  }
  return false;
}

/** Une image prête à peindre, ou rien : un réseau qui flanche n'arrête pas la fête. */
export async function charger(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return null;
  const im = Object.assign(new Image(), { src });
  return im.decode().then(() => im, () => null);
}
/** Va chercher la peinture d'une scène. */
export const apporter = (quoi: Tableau): Promise<unknown> => Promise.all([MISES[quoi].image, MISES[quoi].drap].map((src) => src && charger(src)));

/** Le visage d'une maison : son premier héros, debout ou non. */
export const visageDe = (g: GameState, p: PlayerId | null): HeroId | null => (p && g.players[p]?.heroes.map((u) => g.heroes[u]?.def).find(Boolean)) || null;

/** Qui l'emporte : la maison dite par le moteur, sinon la première au classement d'une partie finie. */
export const vainqueurDe = (g: GameState): PlayerId | null => g.winner ?? (g.phase === 'termine' ? (standings(g)[0]?.player ?? null) : null);

/** Autour d'un seul écran, c'est la victoire de l'un des joueurs qu'on fête, pas la défaite de qui tenait l'appareil en dernier. */
export const estAuxNotres = (g: GameState, setup: GameSetup | null, p: PlayerId | null, moi: PlayerId, enLigne: boolean): boolean =>
  p !== null && (p === moi || (!enLigne && setup?.players.find((x) => x.id === p)?.kind === 'humain'));

type Dite = Pick<Scene, 'quoi' | 'de' | 'heros' | 'titre' | 'texte'>;

/** La dernière scène de la partie, ou `null` si elle se joue sous les règles d'avant. */
export function sceneDeFin(g: GameState, setup: GameSetup | null, moi: PlayerId, enLigne: boolean, raison: string): Dite | null {
  if (!regles(g).grandeFin) return null;
  const v = vainqueurDe(g);
  if (v && estAuxNotres(g, setup, v, moi, enLigne)) {
    const s = soireeDe(g);
    const points = s ? nombre(standings(g).find((x) => x.player === v)?.total ?? 0) : null;
    return { quoi: 'sacre', de: v, heros: visageDe(g, v), titre: `${playerName(g, v)} règne sur le Forez`, texte: points ? `${points} points en ${s!.jours} jours. La couronne est un peu grande : on fera un pli.` : 'Tous les châteaux ont la même bannière. La couronne est un peu grande : on fera un pli.' };
  }
  const suite = 'Vous gardez le coffre, le casque, et une oie qui n’a rien demandé mais qui vient quand même.';
  return { quoi: 'defaite', de: moi, heros: visageDe(g, moi), titre: v ? `${playerName(g, v)} l’emporte` : 'La bannière est tombée', texte: v ? suite : `${raison} ${suite}`.trim() };
}
