/**
 * Les grandes quêtes du pays, ouvertes à tous les clans dès le premier jour.
 *
 * — **Les Trois Rochers**, au sud du Lac. Trois blocs gardés, trois caractères. Chacun paie
 *   celui qui le touche ; le premier clan à toucher les trois emporte la Couronne.
 * — **Le Trésor de Cervières**. La carte de Guy II est déchirée, et chaque montjoie en garde un
 *   morceau. Cinq morceaux, et l'on sait où creuser. Le premier arrivé vide le trou.
 * — **Les Sceaux des Marches**, sur la grande carte. Trois Sceaux ouvrent la Maison du Trésor ;
 *   qui la tient vingt et un jours signe le Grand Livre. Cela ne fait pas gagner la partie,
 *   mais cela paie (`victory.ts`).
 *
 * Ni l'une ni l'autre n'est une légende attestée : les lieux sont vrais, l'histoire est à nous.
 */
import { CLAIM_DURATION_TURNS, SEALS_REQUIRED, estGrandeCarte } from '../core/index.js';
import type { GameEvent, GameState, HeroInstance, MapCoord, MapObject, PlayerId, WorldMap } from '../types.js';
import { revealFog } from '../core/fog.js';
import { acquireArtifact } from './artifacts.js';
import { LEDGER_UID, allObjects, dataBag, giveResources, heroName, markVisited, notice, numberWord, objectName, playerName, visited } from './common.js';
import { grantXp } from './leveling.js';

export const MORCEAUX_REQUIS = 5;
export const COURONNE_DES_ROCHERS = 'couronne_des_trois_rochers';
export const CASSETTE_DE_CERVIERES = 'cassette_de_cervieres';

const estRocher = (o: MapObject): boolean => o.kind === 'quete' && typeof o.data.rocher === 'number';
const estTresor = (o: MapObject): boolean => o.kind === 'quete' && o.data.tresor === true;
const aLu = (o: MapObject, p: PlayerId): boolean => dataBag(o, 'lecteurs')[p] === true;

/** La même question, sans rien écrire : un écran qui regarde ne doit pas ouvrir de registre dans la partie. */
const dejaLu = (o: MapObject, p: PlayerId): boolean => (o.data.lecteurs as Record<string, unknown> | undefined)?.[p] === true;

/** Les Trois Rochers sont des quêtes d'un genre à part : `visitQuest` leur passe la main. */
export const estGrandeQuete = (o: MapObject): boolean => estRocher(o) || estTresor(o);

/* ── Les Trois Rochers ───────────────────────────────────────────────────── */

interface Rocher {
  texte: string;
  gain: (state: GameState, hero: HeroInstance) => GameEvent[];
}

const ROCHERS: Readonly<Record<number, Rocher>> = {
  1: {
    texte:
      "Le Rocher qui Penche penche depuis mille ans et n'est jamais tombé, ce qui le place au-dessus de la plupart des prétendants. Vous vous adossez : il vous rend votre force. +1 en vaillance et +1 en garde.",
    gain: (_s, hero) => {
      hero.vaillance += 1;
      hero.garde += 1;
      return [];
    },
  },
  2: {
    texte:
      "Le Rocher qui Parle a beaucoup d'avis et très peu d'interlocuteurs. Vous l'écoutez jusqu'au bout, exploit que personne n'avait encore accompli. Deux mille points d'expérience.",
    gain: (state, hero) => grantXp(state, hero, 2000),
  },
  3: {
    texte:
      "Le Rocher qui Brille brille surtout parce qu'on a caché de l'or dessous. Il fait semblant de ne pas s'en apercevoir quand vous vous servez.",
    gain: (state, hero) => giveResources(state, hero.owner, { ecus: 3000, filDor: 6 }, 'le Rocher qui Brille'),
  },
};

function visiterRocher(state: GameState, hero: HeroInstance, obj: MapObject): GameEvent[] {
  if (aLu(obj, hero.owner)) {
    return [
      notice(hero.owner, `${objectName(obj)} vous reconnaît. Il n'a rien de neuf à dire, et il le dit longuement.`, 'info'),
      visited(hero, obj, 'rocher_deja'),
    ];
  }
  const r = ROCHERS[obj.data.rocher as number];
  if (!r) return [];
  dataBag(obj, 'lecteurs')[hero.owner] = true;
  markVisited(obj, hero.owner);
  const events: GameEvent[] = [notice(hero.owner, r.texte, 'info'), ...r.gain(state, hero)];
  const tous = allObjects(state).filter(estRocher);
  const touches = tous.filter((o) => aLu(o, hero.owner)).length;
  if (touches < tous.length) {
    events.push(notice(hero.owner, `Les Trois Rochers : ${numberWord(touches)} sur ${numberWord(tous.length)}. Les autres ne sont pas loin, et ils s'impatientent.`, 'info'));
    events.push(visited(hero, obj, 'rocher'));
    return events;
  }
  const premier = !tous.some((o) => typeof o.data.couronne === 'string');
  if (premier) {
    for (const o of tous) o.data.couronne = hero.owner;
    events.push(...acquireArtifact(state, hero, COURONNE_DES_ROCHERS));
    events.push({
      ...notice(null, `${playerName(state, hero.owner)} a parlé aux Trois Rochers, et les Trois Rochers ont répondu. ${heroName(hero)} repart avec leur Couronne.`, 'danger'),
      portee: 'publique',
    } as GameEvent);
  } else {
    events.push(...giveResources(state, hero.owner, { ecus: 5000 }, 'les Trois Rochers'));
    events.push(notice(hero.owner, 'Les Trois Rochers ont déjà donné leur Couronne à un autre clan. Un peu gênés, ils se cotisent : cinq mille écus.', 'warn'));
  }
  events.push(visited(hero, obj, 'rocher_couronne'));
  return events;
}

/* ── Le Trésor de Cervières ──────────────────────────────────────────────── */

/** Combien de morceaux de la carte de Guy II ce clan possède. */
export const morceauxLus = (state: GameState, p: PlayerId): number => allObjects(state).filter((o) => o.kind === 'obelisque' && aLu(o, p)).length;

/** Un montjoie vient d'être lu : le clan y gagne un morceau de la carte de Guy II. */
export function lireMorceau(state: GameState, world: WorldMap, hero: HeroInstance): GameEvent[] {
  const n = morceauxLus(state, hero.owner);
  const trou = allObjects(state).find(estTresor);
  const pris = typeof trou?.data.vide === 'string';
  if (n < MORCEAUX_REQUIS || !trou || pris) {
    const suite = pris
      ? "Le trésor est déjà parti, mais le dessin fera joli dans l'entrée."
      : `Encore ${numberWord(MORCEAUX_REQUIS - n)}, et l'on saura où creuser.`;
    return [notice(hero.owner, `Sous le montjoie, un morceau de parchemin : ${numberWord(n)} sur ${numberWord(MORCEAUX_REQUIS)} de la carte du Trésor de Cervières. ${suite}`, 'info')];
  }
  if (n === MORCEAUX_REQUIS) {
    revealFog(state, world, hero.owner, trou.at, 6);
    return [
      notice(
        hero.owner,
        `Les ${numberWord(MORCEAUX_REQUIS)} morceaux se rejoignent ! Une croix, un chêne, et ces mots de la main de Guy II : « Creusez là, et que mon frère n'en sache rien. » Le Vieux Chêne est sur la route de Cervières.`,
        'danger',
      ),
    ];
  }
  return [notice(hero.owner, 'Un morceau de carte en double. Le parchemin est encore bon : on écrira au dos.', 'info')];
}

const PELLES = [
  "Vous creusez au hasard. Après deux heures : un sabot gauche. Il manque des morceaux de carte, et le sabot droit.",
  'Vous creusez au hasard et vous tombez sur une racine, puis sur une autre, puis sur un voisin qui demande ce que vous faites.',
  "Vous creusez au hasard. Le chêne vous regarde. Vous rebouchez, un peu honteux. Relevez d'abord les montjoies.",
] as const;

function visiterTresor(state: GameState, hero: HeroInstance, obj: MapObject): GameEvent[] {
  if (typeof obj.data.vide === 'string') {
    const par = obj.data.vide === hero.owner ? "C'est le vôtre. Beau travail." : 'Au fond, une pelle cassée et un mot : « Trop tard, cousin. »';
    return [notice(hero.owner, `Un trou, soigneusement carré. ${par}`, 'info'), visited(hero, obj, 'tresor_vide')];
  }
  const n = morceauxLus(state, hero.owner);
  if (n < MORCEAUX_REQUIS) {
    return [
      notice(hero.owner, `${PELLES[state.turn % PELLES.length]} (${numberWord(n)} morceau${n > 1 ? 'x' : ''} de carte sur ${numberWord(MORCEAUX_REQUIS)}.)`, 'info'),
      visited(hero, obj, 'tresor_sabot'),
    ];
  }
  obj.data.vide = hero.owner;
  markVisited(obj, hero.owner);
  return [
    notice(hero.owner, "La pelle sonne. Sous le chêne, une cassette de fer aux armes du Forez, et dedans : tout. L'or, le sel, les bijoux, et la liste des gens à qui Guy II devait de l'argent.", 'danger'),
    ...giveResources(state, hero.owner, { ecus: 15000, bois: 10, granit: 10, fer: 10, sel: 10, essence: 10, filDor: 10 }, 'le Trésor de Cervières'),
    ...acquireArtifact(state, hero, CASSETTE_DE_CERVIERES),
    ...grantXp(state, hero, 3000),
    {
      ...notice(null, `Le Trésor de Cervières est trouvé ! ${heroName(hero)} l'a déterré pour ${playerName(state, hero.owner)}. Dans tout le comté, on entend des pelles tomber.`, 'danger'),
      portee: 'publique',
    } as GameEvent,
    visited(hero, obj, 'tresor_trouve'),
  ];
}

export function visiterGrandeQuete(state: GameState, hero: HeroInstance, obj: MapObject): GameEvent[] {
  return estRocher(obj) ? visiterRocher(state, hero, obj) : visiterTresor(state, hero, obj);
}

/* ── Pour l'interface et l'IA ────────────────────────────────────────────── */

export interface GrandeQuete {
  id: 'rochers' | 'tresor' | 'sceaux';
  titre: string;
  resume: string;
  fait: number;
  total: number;
  /** clan qui a emporté le gros lot, s'il est parti */
  gagnant: PlayerId | null;
  /** ce que comptent `fait` et `total`, quand ce ne sont plus des étapes */
  unite?: 'jours';
  /** où aller maintenant, d'après ce que ce joueur a le droit de savoir */
  buts: MapCoord[];
}

/** Le titre inscrit au Grand Livre : le premier clan à tenir la Maison du Trésor jusqu'au bout. */
export const CLEF_DU_GRAND_LIVRE = 'victoire.grandlivre';

/** Trois Sceaux, puis vingt et un jours de tenue : le compte passe de l'un à l'autre tout seul. */
function queteDesSceaux(state: GameState, objets: readonly MapObject[], player: PlayerId, connu: (o: MapObject) => boolean): GrandeQuete | null {
  const maison = objets.find((o) => o.kind === 'maison_tresor');
  const sceaux = objets.filter((o) => o.kind === 'sceau');
  if (!maison || sceaux.length === 0) return null;
  const gagnant = (state.objects[LEDGER_UID]?.data[CLEF_DU_GRAND_LIVRE] as PlayerId | undefined) ?? null;
  const tenue = state.claim?.by === player ? state.claim : null;
  const n = Math.min(SEALS_REQUIRED, state.players[player]?.seals.length ?? 0);
  const suite =
    tenue && !gagnant
      ? { resume: 'La Maison du Trésor est à vous. Tenez-la jusqu’au bout du compte : le Grand Livre portera votre nom, et il paie bien.', fait: Math.min(CLAIM_DURATION_TURNS, CLAIM_DURATION_TURNS - (tenue.endsAtTurn - state.turn)), total: CLAIM_DURATION_TURNS, buts: [maison.at], unite: 'jours' as const }
      : n >= SEALS_REQUIRED
        ? { resume: `Vous avez les trois Sceaux. Ouvrez la Maison du Trésor, puis tenez-la ${CLAIM_DURATION_TURNS} jours.`, fait: n, total: SEALS_REQUIRED, buts: [maison.at] }
        : { resume: `Trois Sceaux ouvrent la Maison du Trésor. Tenez-la ensuite ${CLAIM_DURATION_TURNS} jours, et le Grand Livre portera votre nom.`, fait: n, total: SEALS_REQUIRED, buts: sceaux.filter((o) => o.owner !== player && connu(o)).map((o) => o.at) };
  return { id: 'sceaux', titre: 'Les Sceaux des Marches', gagnant, ...suite };
}

/** Les quêtes vues par un joueur ; les lieux que son brouillard cache n'y figurent pas. */
export function grandesQuetes(state: GameState, world: WorldMap, player: PlayerId): GrandeQuete[] {
  const fog = state.players[player]?.fog;
  const connu = (o: MapObject): boolean => fog !== undefined && (fog[o.at.row * world.cols + o.at.col] ?? 0) !== 0;
  const objets = allObjects(state);
  const rochers = objets.filter(estRocher);
  const trou = objets.find(estTresor);
  const out: GrandeQuete[] = [];
  if (rochers.length > 0) {
    out.push({
      id: 'rochers',
      titre: 'Les Trois Rochers',
      resume: 'Au sud du Lac, trois rochers gardés. Touchez les trois : le premier clan emporte leur Couronne.',
      fait: rochers.filter((o) => dejaLu(o, player)).length,
      total: rochers.length,
      gagnant: (rochers[0].data.couronne as PlayerId | undefined) ?? null,
      buts: rochers.filter((o) => !dejaLu(o, player) && connu(o)).map((o) => o.at),
    });
  }
  if (trou) {
    const fait = Math.min(MORCEAUX_REQUIS, objets.filter((o) => o.kind === 'obelisque' && dejaLu(o, player)).length);
    out.push({
      id: 'tresor',
      titre: 'Le Trésor de Cervières',
      resume: `La carte est déchirée : chaque montjoie en cache un morceau. Réunissez-en ${numberWord(MORCEAUX_REQUIS)}, puis creusez au pied du Vieux Chêne.`,
      fait,
      total: MORCEAUX_REQUIS,
      gagnant: (trou.data.vide as PlayerId | undefined) ?? null,
      buts: fait >= MORCEAUX_REQUIS ? [trou.at] : objets.filter((o) => o.kind === 'obelisque' && !dejaLu(o, player) && connu(o)).map((o) => o.at),
    });
  }
  const livre = estGrandeCarte(state) ? queteDesSceaux(state, objets, player, connu) : null;
  if (livre) out.push(livre);
  return out;
}
