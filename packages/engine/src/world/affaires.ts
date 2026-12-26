/**
 * Les affaires de la route : tout ce qui coûte se demande avant de se payer. Un joueur qui entre
 * chez un cartographe, dans une école ou une demeure voit d'abord le prix, puis tranche ; de même
 * quand une compagnie neutre propose de le suivre. L'ordinateur, lui, décide sur-le-champ.
 *
 * L'affaire en cours tient dans `hero.rencontre` : `lieu:<uid>` ou `solde:<uid>:<écus>`.
 */
import type { GameEvent, GameState, HeroInstance, MapObject, RencontreChoix, RencontreDef, ResourceKey, Resources } from '../types.js';
import { REGIONS } from '../types.js';
import { armySlotsFree, content, recruitCost } from '../core/index.js';
import { canPay, dataInt, dataString, describeDelta, milliers, notice, objectName } from './common.js';
import { DIPLOMACY_TUNING, applyParley, guardPower, joiningStacks, parleyChance, resolveParley, stackNames } from './diplomacy.js';
import { estGrandeQuete } from './grandes-quetes.js';
import { skillRank } from './hero-stats.js';
import { OBJECT_TUNING, questSentence, questTerms } from './objects.js';

const PASSER: RencontreChoix = { texte: 'Passer votre chemin.', issues: [{ poids: 1, texte: '' }] };
/** Lecture seule : l'interface aussi interroge ces lieux, et ne doit rien écrire dans l'état. */
const registre = (obj: MapObject, clef: string): Record<string, unknown> => (obj.data[clef] ?? {}) as Record<string, unknown>;
const accepter = (texte: string, prix: Partial<Resources>): RencontreChoix => ({ texte, prix, issues: [{ poids: 1, texte: '' }] });

/** Combien de recrues ce héros peut réellement prendre ici, tout de suite. */
export function recruesPossibles(state: GameState, hero: HeroInstance, obj: MapObject): number {
  const creature = dataString(obj, 'creature');
  if (!creature || !content().CREATURES[creature] || !armySlotsFree(hero.army, creature)) return 0;
  let n = dataInt(obj, 'stock', 0);
  while (n > 0 && !canPay(state, hero.owner, recruitCost(creature, n))) n--;
  return n;
}

/** Cases que ce cartographe ferait vraiment découvrir. */
export function lieuesAVendre(state: GameState, regions: ArrayLike<number>, hero: HeroInstance, obj: MapObject, cols: number): number {
  const nom = dataString(obj, 'region');
  const region = nom ? (REGIONS as readonly string[]).indexOf(nom) : regions[obj.at.row * cols + obj.at.col];
  const fog = state.players[hero.owner]?.fog;
  let n = 0;
  if (fog) for (let i = 0; i < regions.length; i++) if (regions[i] === region && (fog[i] ?? 0) < 1) n++;
  return n;
}

/** L'affaire qu'un lieu propose à ce héros, ou `null` s'il n'y a rien à payer aujourd'hui. */
export function affaireDuLieu(state: GameState, hero: HeroInstance, obj: MapObject): RencontreDef | null {
  const p = state.players[hero.owner];
  if (!p) return null;
  const image = `/img/carte/${obj.kind.replace(/_/g, '-')}.webp`;
  const offre = (titre: string, texte: string, choix: RencontreChoix[], img = image): RencontreDef => ({ id: `lieu:${obj.uid}`, titre, texte, image: img, choix: [...choix, PASSER] });

  switch (obj.kind) {
    case 'demeure': {
      const creature = dataString(obj, 'creature');
      const def = creature ? content().CREATURES[creature] : undefined;
      const n = recruesPossibles(state, hero, obj);
      if (!creature || !def || n <= 0) return null;
      const stock = dataInt(obj, 'stock', 0);
      const nom = (k: number): string => `${k} ${k > 1 ? def.namePlural : def.name}`;
      const moitie = Math.trunc(n / 2);
      return offre(
        objectName(obj, 'La demeure'),
        `${nom(stock)} ${stock > 1 ? 'attendent' : 'attend'} l’embauche, à ${describeDelta(recruitCost(creature, 1))} par tête.${n < stock ? ' Votre trésor ne suffira pas pour tout le monde.' : ''}`,
        [accepter(`Enrôler ${nom(n)}.`, recruitCost(creature, n)), ...(moitie > 0 ? [accepter(`N’en prendre que ${nom(moitie)}.`, recruitCost(creature, moitie))] : [])],
        `/img/creatures/${creature}.webp`,
      );
    }
    case 'ecole': {
      const prix = dataInt(obj, 'prix', OBJECT_TUNING.ecolePrix);
      if (prix <= 0 || registre(obj, 'eleves')[hero.uid] === true || p.resources.ecus < prix) return null;
      return offre(objectName(obj, 'L’école'), 'Le maître retrousse ses manches. « Une leçon, une seule. Mais elle reste. »', [
        accepter(`Suivre la leçon : +1 en ${dataString(obj, 'matiere') ?? 'vaillance'}, pour toujours.`, { ecus: prix }),
      ]);
    }
    case 'cartographe': {
      const prix = dataInt(obj, 'prix', OBJECT_TUNING.cartographePrix);
      if (registre(obj, 'clients')[hero.owner] === true || p.resources.ecus < prix) return null;
      return offre(objectName(obj, 'Le cartographe'), 'Il déroule une planche, puis la réenroule aussitôt. « La suite est payante. »', [
        accepter('Acheter les cartes de toute la région.', { ecus: prix }),
      ]);
    }
    case 'marche_noir': {
      const artifact = dataString(obj, 'artifact');
      const def = artifact ? content().ARTIFACTS[artifact] : undefined;
      const prix = dataInt(obj, 'prix', 2500);
      if (obj.spent || !def || p.resources.ecus < prix) return null;
      return offre(objectName(obj, 'Les colporteurs'), `Sous la toile du bât, un objet qu’on ne montre pas au marché : ${def.name}. ${def.lore}`, [
        accepter(`Acheter : ${def.name}.`, { ecus: prix }),
      ]);
    }
    case 'quete': {
      if (estGrandeQuete(obj)) return null;
      const honore = registre(obj, 'quete').honore;
      if (Array.isArray(honore) && (honore as string[]).includes(hero.owner)) return null;
      const t = questTerms(state, obj);
      const k: ResourceKey | null = t.kind === 'peage' ? t.resource : t.kind === 'escorte' ? 'ecus' : null;
      if (!k || t.need <= 0 || p.resources[k] < t.need) return null;
      return offre(objectName(obj, 'Une doléance'), questSentence(t), [
        accepter(`Rendre ce service, contre ${describeDelta({ [t.rewardResource]: t.rewardAmount })} et la gratitude du pays.`, { [k]: t.need }),
      ]);
    }
    default:
      return null;
  }
}

/** Les lieux dont la garde n'écoute personne : trésors, repaires, sceaux et péages se méritent. */
const SOURDS: ReadonlySet<MapObject['kind']> = new Set(['banque', 'sceau', 'maison_tresor', 'garde_frontiere', 'village', 'ville']);

export type IssueDeParole = 'combat' | 'attente' | 'passe';

/** Avant de tirer l'épée : la garde écoute-t-elle ? */
export function parlementer(state: GameState, hero: HeroInstance, obj: MapObject): { events: GameEvent[]; issue: IssueDeParole } {
  if (SOURDS.has(obj.kind) || parleyChance(state, hero, obj.guard).totalBp <= 0) return { events: [], issue: 'combat' };
  const o = resolveParley(state, hero, obj.guard);
  const humain = state.players[hero.owner]?.kind === 'humain';
  const solvable = canPay(state, hero.owner, { ecus: o.wage });
  if (o.kind === 'combat' || (o.kind === 'engagement' && !solvable)) {
    const texte = o.kind === 'combat' ? o.text : `${stackNames(obj.guard)} voulaient bien vous suivre, pour ${milliers(o.wage)} écus. Votre bourse les a vexés.`;
    return { events: [notice(hero.owner, texte, 'warn')], issue: 'combat' };
  }
  if (humain && o.kind !== 'retrait') {
    hero.rencontre = `solde:${obj.uid}:${o.wage}`;
    return { events: [{ type: 'EncounterMet', hero: hero.uid, encounter: hero.rencontre }], issue: 'attente' };
  }
  return { events: applyParley(state, hero, obj, o), issue: 'passe' };
}

/** La proposition d'une compagnie qui veut bien vous suivre. */
export function offreDeLaCompagnie(state: GameState, hero: HeroInstance, obj: MapObject, solde: number): RencontreDef {
  const troupe = joiningStacks(obj.guard, skillRank(hero, DIPLOMACY_TUNING.skillId));
  const place = troupe.some((s) => armySlotsFree(hero.army, s.creature));
  const chef = [...(obj.guard ?? [])].sort((a, b) => guardPower([b]) - guardPower([a]))[0];
  const qui = stackNames(troupe);
  return {
    id: `solde:${obj.uid}:${solde}`,
    titre: solde > 0 ? 'Ils veulent bien vous suivre' : 'Ils vous attendaient',
    texte:
      (solde > 0
        ? `Le capitaine baisse sa pique et tend la main, paume vers le ciel. « ${milliers(solde)} écus, et nous sommes à vous. »`
        : 'Le capitaine plante sa bannière derrière la vôtre. « On ne demande rien. Enfin, à manger, quand même. »') +
      (place ? '' : ' Mais votre colonne n’a plus un rang de libre : personne ne pourra la rejoindre.'),
    image: chef ? `/img/creatures/${chef.creature}.webp` : '/img/carte/garde.webp',
    choix: [
      { texte: `Les accueillir : ${qui}.`, ...(solde > 0 ? { prix: { ecus: solde } } : {}), issues: [{ poids: 1, texte: '' }] },
      { texte: 'Les combattre.', issues: [{ poids: 1, texte: '' }] },
    ],
  };
}

/** La compagnie passe sous la bannière du héros ; le lieu qu'elle gardait est libre. */
export function enrolerLaCompagnie(state: GameState, hero: HeroInstance, obj: MapObject, solde: number): GameEvent[] {
  const joining = joiningStacks(obj.guard, skillRank(hero, DIPLOMACY_TUNING.skillId));
  return applyParley(state, hero, obj, { kind: solde > 0 ? 'engagement' : 'ralliement', joining, wage: solde, text: `${stackNames(joining)} vous suivent.` });
}

