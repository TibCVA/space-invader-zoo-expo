/**
 * Les vingt-neuf héros du Forez (document maître §6, et docs/27-PLAN-V4.md pour les Fades).
 *
 * Identifiants imposés par docs/02-API.md :
 * `paul thibaut loic matthieu clotilde caroline thomas georges auguste
 *  josephine anastasia mathilde agathe roxane jean alice ines gustave come
 *  lise jules`.
 *
 * Dix pour la Châtellenie, dix pour l'Ermitage, un neutre (Jules), débloqué
 * par la quête du Grand Livre et qui choisit son allégeance au recrutement.
 *
 * Cohérence des caractéristiques de départ, par classe :
 *  - Castellan / Castellane : homme de guerre — Vaillance et Garde dominantes ;
 *  - Sénéchal / Sénéchale : administrateur — Garde et Savoir dominants ;
 *  - Veneur / Veneuse : batteur de bois — Vaillance et Savoir ;
 *  - Prieur / Prieure : magicien — Mystique et Savoir dominantes ;
 *  - Taillandier / Taillandière : homme de métier et de guerre chez les Fades, comme un castellan ;
 *  - Meneur / Meneuse de loups : comme un veneur ;
 *  - Fé / Fade : comme un prieur ;
 *  - Gardien : Jules, équilibré sur les quatre.
 *
 * `skillWeights` : poids de tirage à la montée de niveau, de 0 à 100. Chaque
 * héros reçoit un socle par classe, puis ses affinités propres.
 */
import type { FactionId, HeroDef, HeroId, SkillId } from '@auvergne/engine';
import { indexById } from './util.js';
import { SKILL_IDS } from './skills.js';

type HeroClass =
  | 'Castellan'
  | 'Castellane'
  | 'Sénéchal'
  | 'Sénéchale'
  | 'Veneur'
  | 'Veneuse'
  | 'Prieur'
  | 'Prieure'
  | 'Taillandier'
  | 'Taillandière'
  | 'Meneur'
  | 'Meneuse'
  | 'Fé'
  | 'Fade'
  | 'Gardien';

/** Socle de poids par classe : ce vers quoi la classe penche naturellement. */
const CLASS_WEIGHTS: Record<HeroClass, Partial<Record<SkillId, number>>> = {
  Castellan: {
    commandement: 62,
    tactique: 58,
    forges: 52,
    seigneurie: 50,
    balistique: 44,
    resistance: 42,
    logistique: 38,
    fortune: 34,
  },
  Castellane: {
    commandement: 62,
    tactique: 58,
    forges: 52,
    seigneurie: 50,
    balistique: 44,
    resistance: 42,
    logistique: 38,
    fortune: 34,
  },
  Sénéchal: {
    intendance: 62,
    commerce: 56,
    diplomatie: 54,
    logistique: 50,
    cartographie: 44,
    seigneurie: 42,
    erudition: 38,
    forges: 30,
  },
  Sénéchale: {
    intendance: 62,
    commerce: 56,
    diplomatie: 54,
    logistique: 50,
    cartographie: 44,
    seigneurie: 42,
    erudition: 38,
    forges: 30,
  },
  Veneur: {
    sylviculture: 62,
    embuscade: 58,
    reconnaissance: 56,
    cartographie: 48,
    fortune: 42,
    tactique: 40,
    logistique: 38,
    guerison: 30,
  },
  Veneuse: {
    sylviculture: 62,
    embuscade: 58,
    reconnaissance: 56,
    cartographie: 48,
    fortune: 42,
    tactique: 40,
    logistique: 38,
    guerison: 30,
  },
  Prieur: {
    occultisme: 62,
    erudition: 60,
    pelerinage: 54,
    guerison: 50,
    invocation: 48,
    resistance: 42,
    diplomatie: 32,
    seigneurie: 28,
  },
  Prieure: {
    occultisme: 62,
    erudition: 60,
    pelerinage: 54,
    guerison: 50,
    invocation: 48,
    resistance: 42,
    diplomatie: 32,
    seigneurie: 28,
  },
  Taillandier: {
    commandement: 62,
    tactique: 58,
    forges: 52,
    seigneurie: 50,
    balistique: 44,
    resistance: 42,
    logistique: 38,
    fortune: 34,
  },
  Taillandière: {
    commandement: 62,
    tactique: 58,
    forges: 52,
    seigneurie: 50,
    balistique: 44,
    resistance: 42,
    logistique: 38,
    fortune: 34,
  },
  Meneur: {
    sylviculture: 62,
    embuscade: 58,
    reconnaissance: 56,
    cartographie: 48,
    fortune: 42,
    tactique: 40,
    logistique: 38,
    guerison: 30,
  },
  Meneuse: {
    sylviculture: 62,
    embuscade: 58,
    reconnaissance: 56,
    cartographie: 48,
    fortune: 42,
    tactique: 40,
    logistique: 38,
    guerison: 30,
  },
  Fé: {
    occultisme: 62,
    erudition: 60,
    pelerinage: 54,
    guerison: 50,
    invocation: 48,
    resistance: 42,
    diplomatie: 32,
    seigneurie: 28,
  },
  Fade: {
    occultisme: 62,
    erudition: 60,
    pelerinage: 54,
    guerison: 50,
    invocation: 48,
    resistance: 42,
    diplomatie: 32,
    seigneurie: 28,
  },
  Gardien: {
    cartographie: 64,
    logistique: 60,
    reconnaissance: 54,
    diplomatie: 46,
    commerce: 42,
    sylviculture: 40,
    fortune: 38,
    erudition: 34,
  },
};

/** Poids de base attribué à une compétence hors socle et hors affinité. */
const BASE_WEIGHT = 22;

interface HeroRow {
  id: HeroId;
  name: string;
  faction: HeroDef['faction'];
  cls: HeroClass;
  title: string;
  specialty: HeroDef['specialty'];
  /** Vaillance, Garde, Mystique, Savoir. */
  stats: [number, number, number, number];
  skills: { skill: SkillId; rank: 1 | 2 | 3 }[];
  army: { creature: string; count: number }[];
  spells: string[];
  /** Affinités propres au héros, ajoutées par-dessus le socle de classe. */
  affinities: Partial<Record<SkillId, number>>;
  /** Devise affichée sous le nom — sans effet de jeu. Voir `HeroDef.devise`. */
  devise?: string;
  bio: string;
}

/* ── Châtellenie de Granit ───────────────────────────────────────────────── */

const GRANIT_HEROES: readonly HeroRow[] = [
  {
    id: 'paul',
    name: 'Paul',
    faction: 'granit',
    cls: 'Castellan',
    title: "Chef, évidemment",
    specialty: { kind: 'skill', skill: 'commandement', bonusBp: 12000 },
    stats: [3, 2, 1, 1],
    skills: [
      { skill: 'commandement', rank: 1 },
      { skill: 'tactique', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 22 },
      { creature: 'granit_t2', count: 7 },
    ],
    spells: [],
    affinities: { commandement: 92, tactique: 84, seigneurie: 66, logistique: 54 },
    devise: "J’ai un onguent pour chaque mal et une raison pour chaque débat. Suivez-moi, on discutera après.",
    bio: "Paul a fondé trois convois de sel, un marché et une compagnie de cavaliers, et il préside les quatre. Il sait tout sur tout, et quand il ne sait pas, il explique. Ses bannerets le suivent parce qu'il part toujours le premier, parfois avant d'avoir dit où.",
  },
  {
    id: 'thibaut',
    name: 'Thibaut',
    faction: 'granit',
    cls: 'Sénéchal',
    title: "Critique des chemins",
    specialty: { kind: 'movement', bonus: 350 },
    stats: [2, 2, 1, 2],
    skills: [
      { skill: 'logistique', rank: 1 },
      { skill: 'cartographie', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 24 },
      { creature: 'granit_t2', count: 8 },
    ],
    spells: [],
    affinities: { logistique: 94, cartographie: 88, reconnaissance: 62, commerce: 52 },
    devise: "Je ne mène pas la charge : je rédige le plan qui expliquera pourquoi elle a réussi.",
    bio: "Thibaut connaît chaque ornière du comté, et pourquoi elle est mal placée. Il note les ponts sur dix dans un carnet relié de peau. Aucun n'a eu la moyenne. Avec lui, une armée marche plus loin que les autres, en prenant des notes.",
  },
  {
    id: 'loic',
    name: 'Loïc',
    faction: 'granit',
    cls: 'Sénéchal',
    title: "Crypto-gabelou",
    specialty: { kind: 'resource', resource: 'sel', perDay: 2 },
    stats: [1, 2, 2, 2],
    skills: [
      { skill: 'intendance', rank: 1 },
      { skill: 'diplomatie', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 20 },
      { creature: 'granit_t2', count: 9 },
    ],
    spells: [],
    affinities: { intendance: 90, diplomatie: 80, commerce: 74, seigneurie: 50 },
    devise: "J’ai inventé une monnaie que personne n’a jamais vue. Elle vaut déjà trois mules.",
    bio: "Loïc a inventé une monnaie invisible, garantie par un tas de sel qu'il a rangé quelque part. Il a oublié où, mais il en retrouve deux mesures chaque matin. Il serait l'homme le plus riche du Forez s'il n'avait pas toujours la fièvre, et s'il remettait la main sur sa bourse, son cheval et son deuxième gant.",
  },
  {
    id: 'matthieu',
    name: 'Matthieu',
    faction: 'granit',
    cls: 'Castellan',
    title: "Quarante et un couteaux",
    specialty: { kind: 'siege', bp: 15000 },
    stats: [3, 2, 1, 1],
    skills: [
      { skill: 'balistique', rank: 1 },
      { skill: 'forges', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 20 },
      { creature: 'granit_t3', count: 4 },
    ],
    spells: [],
    affinities: { balistique: 94, forges: 82, tactique: 60, resistance: 54 },
    devise: "J’en ai quarante et un. Le quarante-deuxième est commandé chez le forgeron de Thiers.",
    bio: "Matthieu possède quarante et un couteaux et connaît le prénom de chacun. Un mur, dit-il, c'est comme un jambon : il suffit de trouver le bon endroit pour trancher. Il ouvre une place forte en trois jours, et une bouteille en trois secondes.",
  },
  {
    id: 'clotilde',
    name: 'Clotilde',
    faction: 'granit',
    cls: 'Sénéchale',
    title: "Médecin au pas de course",
    specialty: { kind: 'skill', skill: 'guerison', bonusBp: 12500 },
    stats: [2, 2, 2, 1],
    skills: [
      { skill: 'logistique', rank: 1 },
      { skill: 'guerison', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 18 },
      { creature: 'granit_t2', count: 8 },
    ],
    spells: [],
    affinities: { guerison: 94, logistique: 84, resistance: 66, reconnaissance: 58 },
    devise: "J’ai fait naître la moitié du comté. L’autre moitié me doit encore des excuses.",
    bio: "Clotilde soigne le Forez en courant, parce qu'en marchant elle s'ennuie. Un dimanche de repos, elle a fait le tour des Bois Noirs, un accouchement, puis de nouveau le tour. Ses blessés guérissent très vite : ils ont peur qu'elle leur propose de l'accompagner.",
  },
  {
    id: 'caroline',
    name: 'Caroline',
    faction: 'granit',
    cls: 'Sénéchale',
    title: "Sagesse des Marches",
    specialty: { kind: 'build_discount', bp: 9000 },
    stats: [1, 2, 2, 2],
    skills: [
      { skill: 'intendance', rank: 1 },
      { skill: 'commerce', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 22 },
      { creature: 'granit_t2', count: 6 },
    ],
    spells: [],
    affinities: { intendance: 92, commerce: 82, logistique: 62, diplomatie: 56 },
    devise: "Une coupe, un semis. Et on ne coupe jamais la branche où le voisin est assis, sauf s’il ronfle.",
    bio: "Caroline attend que tout le monde ait fini de crier, puis elle place un mot, et la salle rit jusqu'au dessert. Elle vit comme un moine, compte comme une banque et bâtit moins cher que n'importe qui. Les architectes la craignent. Les poules, elles, la suivent partout.",
  },
  {
    id: 'thomas',
    name: 'Thomas',
    faction: 'granit',
    cls: 'Castellan',
    title: "Franchement, ça passe",
    specialty: { kind: 'creature', creature: 'granit_t3', perLevelBp: 400 },
    stats: [3, 1, 1, 2],
    skills: [
      { skill: 'reconnaissance', rank: 1 },
      { skill: 'balistique', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 18 },
      { creature: 'granit_t3', count: 4 },
    ],
    spells: [],
    affinities: { reconnaissance: 88, balistique: 84, tactique: 62, embuscade: 54 },
    devise: "Franchement, ce col-là, il est propre. On y va tranquille, ça passe.",
    bio: "Là où les autres voient un précipice, Thomas voit un raccourci. Ses arbalétriers ont appris à viser en marchant, en grimpant et en priant. Il n'a jamais perdu personne. Il a seulement retrouvé certains un peu plus bas.",
  },
  {
    id: 'georges',
    name: 'Georges',
    faction: 'granit',
    cls: 'Castellan',
    title: 'Mur de granit',
    specialty: { kind: 'skill', skill: 'forges', bonusBp: 11000 },
    stats: [2, 4, 1, 1],
    skills: [
      { skill: 'forges', rank: 1 },
      { skill: 'resistance', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 26 },
      { creature: 'granit_t2', count: 8 },
    ],
    spells: [],
    affinities: { forges: 92, resistance: 86, seigneurie: 60, commandement: 56 },
    bio: "Georges a tenu la porte de Bise pendant le siège du grand hiver, avec soixante hommes, deux tonneaux de salaison et aucune illusion. Au onzième jour, il a fait démonter les charpentes des greniers pour étayer la courtine ; au vingt-troisième, les assiégeants sont partis. Il en a gardé une lenteur de parole, une claudication et la conviction que la meilleure bataille est celle qu'on ne livre pas dehors. Les jeunes castellans le trouvent démodé jusqu'au jour où ils ont besoin d'un gouverneur pour une place qu'ils ne veulent surtout pas perdre.",
  },
  {
    id: 'auguste',
    name: 'Auguste',
    faction: 'granit',
    cls: 'Sénéchal',
    title: 'Voix du Comte',
    specialty: { kind: 'skill', skill: 'seigneurie', bonusBp: 11500 },
    stats: [2, 2, 2, 1],
    skills: [
      { skill: 'seigneurie', rank: 1 },
      { skill: 'diplomatie', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 22 },
      { creature: 'granit_t2', count: 8 },
    ],
    spells: [],
    affinities: { seigneurie: 94, diplomatie: 84, commandement: 66, intendance: 52 },
    bio: "Auguste a porté la parole du dernier comte pendant vingt ans, dans les assemblées de villages comme devant les évêques, et il a la voix qu'il faut pour cela : basse, lente, jamais pressée. Il connaît par cœur les serments, les préséances et le nom du grand-père de chaque prévôt du comté. Il est aussi le seul à savoir précisément ce que le vieux comte avait promis à qui, ce qui fait de lui l'homme le plus recherché et le plus surveillé des Marches. Il n'a pas de prétention à la couronne, dit-il ; il a une prétention à ce qu'elle soit portée correctement.",
  },
  {
    id: 'josephine',
    name: 'Joséphine',
    faction: 'granit',
    cls: 'Sénéchale',
    title: 'Pactes de village',
    specialty: { kind: 'diplomacy', bp: 12000 },
    stats: [1, 2, 2, 2],
    skills: [
      { skill: 'diplomatie', rank: 1 },
      { skill: 'commerce', rank: 1 },
    ],
    army: [
      { creature: 'granit_t1', count: 20 },
      { creature: 'granit_t2', count: 7 },
    ],
    spells: [],
    affinities: { diplomatie: 94, commerce: 80, intendance: 68, seigneurie: 54 },
    bio: "Joséphine est née dans un hameau de six feux au-dessus de Viscomtat et n'a jamais tout à fait cessé d'y appartenir, ce qui explique une bonne part de ses succès. Elle arrive dans un village avant la troupe, s'assoit à la table commune, écoute deux heures et ne propose rien le premier jour. Ses chartes tiennent parce qu'elles sont écrites avec les intéressés et non contre eux : droit de pacage, entretien du four, exemption de guet pour les veuves. Les capitaines la trouvent lente ; ils remarquent moins que les villages qu'elle a ralliés ne se sont jamais repris.",
  },
];

/* ── Ermitage des Bois Noirs ─────────────────────────────────────────────── */

const ERMITAGE_HEROES: readonly HeroRow[] = [
  {
    id: 'anastasia',
    name: 'Anastasia',
    faction: 'ermitage',
    cls: 'Prieure',
    title: "Femme d’affaires des Brumes",
    specialty: { kind: 'resource', resource: 'ecus', perDay: 350 },
    stats: [1, 1, 3, 3],
    skills: [
      { skill: 'occultisme', rank: 1 },
      { skill: 'commerce', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 18 },
      { creature: 'ermitage_t2', count: 6 },
    ],
    spells: ['brumes_1'],
    affinities: { commerce: 92, occultisme: 84, intendance: 72, erudition: 60 },
    devise: "Montée de la capitale pour trois jours, restée trois ans : on m’avait servi un très bon vin le premier soir.",
    bio: "Anastasia est venue au col des Sagnes pour un rendez-vous de trois jours. Trois ans plus tard, elle possède l'auberge, la source et la brume, dont elle facture la traversée. Elle ne travaille pour personne. Beaucoup de gens travaillent pour elle, et certains l'ont remarqué.",
  },
  {
    id: 'mathilde',
    name: 'Mathilde',
    faction: 'ermitage',
    cls: 'Prieure',
    title: "Eaux réparatrices",
    specialty: { kind: 'school', school: 'sources', costBp: 8500 },
    stats: [1, 2, 3, 2],
    skills: [
      { skill: 'guerison', rank: 1 },
      { skill: 'erudition', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 20 },
      { creature: 'ermitage_t2', count: 5 },
    ],
    spells: ['sources_3'],
    affinities: { guerison: 94, erudition: 82, pelerinage: 72, occultisme: 60 },
    devise: "Je monte au col avant l’aube et je redescends avec de quoi nourrir la garnison.",
    bio: "Mathilde se lève avant les coqs, qui l'ont mal pris. À l'heure où la garnison ouvre un œil, elle est redescendue du col avec des champignons, trois truites et un berger déjà recousu. Sa soupe a gagné plus de batailles que sa magie, et sa magie est pourtant excellente.",
  },
  {
    id: 'agathe',
    name: 'Agathe',
    faction: 'ermitage',
    cls: 'Veneuse',
    title: "Deux vallées d’avance",
    specialty: { kind: 'movement', bonus: 350 },
    stats: [2, 2, 2, 1],
    skills: [
      { skill: 'reconnaissance', rank: 1 },
      { skill: 'logistique', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 16 },
      { creature: 'ermitage_t2', count: 9 },
    ],
    spells: [],
    affinities: { logistique: 94, reconnaissance: 86, cartographie: 72, sylviculture: 60 },
    devise: "Deux vallées avant le déjeuner. Le messager, lui, arrive après moi.",
    bio: "Agathe court. On ne sait pas toujours après quoi, mais elle le rattrape. Le comté a cessé de lui confier des lettres le jour où elle a rapporté la réponse avant le départ du courrier. Elle voit loin, parce qu'elle y est déjà.",
  },
  {
    id: 'roxane',
    name: 'Roxane',
    faction: 'ermitage',
    cls: 'Veneuse',
    title: "Entre deux diligences",
    specialty: { kind: 'skill', skill: 'embuscade', bonusBp: 11500 },
    stats: [3, 1, 1, 2],
    skills: [
      { skill: 'embuscade', rank: 1 },
      { skill: 'sylviculture', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 18 },
      { creature: 'ermitage_t3', count: 4 },
    ],
    spells: [],
    affinities: { embuscade: 94, sylviculture: 86, reconnaissance: 68, fortune: 56 },
    devise: "Six mois à la capitale, six mois au Lac, et le reste de l’année sur la route entre les deux.",
    bio: "Roxane vit six mois à la capitale et six mois au Lac, et personne ne l'a jamais vue arriver. À la ville, elle passe pour une braconnière. Dans les bois, elle passe pour une dame. Ses embuscades profitent beaucoup de la confusion.",
  },
  {
    id: 'jean',
    name: 'Jean',
    faction: 'ermitage',
    cls: 'Veneur',
    title: 'Chef de meute',
    specialty: { kind: 'creature', creature: 'ermitage_t3', perLevelBp: 400 },
    stats: [3, 2, 1, 1],
    skills: [
      { skill: 'sylviculture', rank: 1 },
      { skill: 'tactique', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 16 },
      { creature: 'ermitage_t3', count: 6 },
    ],
    spells: [],
    affinities: { sylviculture: 90, tactique: 78, embuscade: 74, commandement: 58 },
    bio: "Jean est le quatrième de sa famille à tenir le chenil des Brumes, et le premier à avoir renoncé à dresser les loups. Sa méthode consiste à vivre avec eux jusqu'à ce qu'ils l'admettent dans l'ordre de la meute, ce qui lui a coûté deux hivers, un doigt et la moitié de son oreille gauche. Il ne donne pas d'ordres : il se place, et la meute déduit. En bataille, ses loups se dispersent puis se retrouvent sur le flanc adverse avec une coordination que les capitaines de la Châtellenie qualifient poliment de troublante.",
  },
  {
    id: 'alice',
    name: 'Alice',
    faction: 'ermitage',
    cls: 'Prieure',
    title: "Oui, bien sûr",
    specialty: { kind: 'school', school: 'racines', costBp: 8500 },
    stats: [1, 2, 3, 2],
    skills: [
      { skill: 'invocation', rank: 1 },
      { skill: 'occultisme', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 18 },
      { creature: 'ermitage_t2', count: 6 },
    ],
    spells: ['racines_2'],
    affinities: { invocation: 94, occultisme: 84, sylviculture: 70, resistance: 58 },
    devise: "Je n’ai jamais refusé un service à personne. C’est bien mon seul défaut.",
    bio: "Alice dit oui. Elle a dit oui aux voisins, au prieuré, à la fanfare de Chabreloche et à un sanglier. Les ronces des Bois Noirs lui doivent tellement de services qu'elles se lèvent quand elle les appelle. Ne lui demandez pas la lune : elle irait.",
  },
  {
    id: 'ines',
    name: 'Inès',
    faction: 'ermitage',
    cls: 'Prieure',
    title: 'Chemins de dévotion',
    specialty: { kind: 'skill', skill: 'pelerinage', bonusBp: 12000 },
    stats: [1, 2, 2, 3],
    skills: [
      { skill: 'pelerinage', rank: 1 },
      { skill: 'erudition', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 20 },
      { creature: 'ermitage_t2', count: 6 },
    ],
    spells: ['sources_1'],
    affinities: { pelerinage: 96, erudition: 82, guerison: 68, diplomatie: 56 },
    bio: "Inès a relevé les chemins de dévotion du massif, un par un, en marchant : soixante-dix-huit croix, quarante et une sources, onze chapelles dont trois qu'on croyait effondrées. Elle en a tiré un itinéraire que les pèlerins suivent désormais et un principe qu'elle applique à la guerre : ce qu'on visite avec respect vous rend quelque chose. Sa troupe s'arrête à chaque borne, chaque fontaine, chaque oratoire, et gagne à chaque halte une force que ses adversaires n'arrivent pas à comptabiliser. Elle a l'air d'aller lentement ; elle arrive rarement en retard.",
  },
  {
    id: 'gustave',
    name: 'Gustave',
    faction: 'ermitage',
    cls: 'Veneur',
    title: 'Poing de Pamole',
    specialty: { kind: 'creature', creature: 'ermitage_t6', perLevelBp: 300 },
    stats: [3, 2, 1, 1],
    skills: [
      { skill: 'balistique', rank: 1 },
      { skill: 'forges', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 18 },
      { creature: 'ermitage_t2', count: 7 },
    ],
    spells: [],
    affinities: { balistique: 88, forges: 78, sylviculture: 66, resistance: 62 },
    bio: "Gustave a été carrier à Vollore avant de comprendre, un matin de gel, que le bloc qu'il attaquait depuis trois jours le regardait. Il a posé ses outils, il est redescendu, et il est remonté le lendemain avec une prieure. Depuis, il éveille les colosses au lieu de les débiter, et il est le seul à savoir comment les faire lancer sans qu'ils se disloquent. Massif, taciturne, la main droite définitivement blanche de poussière, il tient les murs adverses pour un désordre passager dans la géologie locale.",
  },
  {
    id: 'come',
    name: 'Côme',
    faction: 'ermitage',
    cls: 'Prieur',
    title: 'Lecture du ciel',
    specialty: { kind: 'weather' },
    stats: [1, 2, 2, 3],
    skills: [
      { skill: 'erudition', rank: 1 },
      { skill: 'reconnaissance', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 18 },
      { creature: 'ermitage_t2', count: 7 },
    ],
    spells: ['brumes_3'],
    affinities: { erudition: 92, reconnaissance: 76, occultisme: 70, pelerinage: 60 },
    bio: "Côme tient depuis trente et un ans un journal du ciel au-dessus des Bois Noirs : direction du vent au lever, forme des nuages sur Pamole, heure exacte de la première brume. Le cahier compte onze volumes et il en tire des prévisions à deux jours qu'aucun almanach n'égale. Il a découvert par accident qu'un front peut être retenu vingt-quatre heures si l'on sait où poser les cierges et quand ; il ne le fait qu'une fois par semaine et jamais deux semaines de suite. Il prétend n'avoir aucun pouvoir, seulement de l'attention, et il n'est pas certain qu'il se trompe.",
  },
  {
    id: 'lise',
    name: 'Lise',
    faction: 'ermitage',
    cls: 'Prieure',
    title: 'Sang de la Durolle',
    specialty: { kind: 'creature', creature: 'ermitage_t7', perLevelBp: 250 },
    stats: [2, 1, 3, 2],
    skills: [
      { skill: 'occultisme', rank: 1 },
      { skill: 'invocation', rank: 1 },
    ],
    army: [
      { creature: 'ermitage_t1', count: 18 },
      { creature: 'ermitage_t2', count: 6 },
    ],
    spells: ['racines_1'],
    affinities: { occultisme: 90, invocation: 86, guerison: 62, resistance: 58 },
    bio: "Lise a grandi au bord de la fosse noire, en aval des moulins, dans une maison où l'on jetait une pièce à la rivière avant chaque repas sans que personne ne sache plus pourquoi. À dix-neuf ans, elle est descendue voir. Elle est remontée trois jours plus tard, muette pendant une saison, et depuis les vouivres de la Durolle acceptent sa présence et parfois ses demandes. Elle ne prétend pas les commander : elle dit qu'elles ont un intérêt provisoirement commun avec le sien, ce qui est déjà davantage que ce que la plupart des seigneurs obtiennent de leurs vassaux.",
  },
];

/* ── Cour des Fades ──────────────────────────────────────────────────────── */

const FADES_HEROES: readonly HeroRow[] = [
  {
    id: 'vaure', name: 'La Dame de la Vaure', faction: 'fades', cls: 'Fade', title: 'Reine en exil',
    specialty: { kind: 'school', school: 'brumes', costBp: 8500 },
    stats: [1, 2, 3, 2],
    skills: [{ skill: 'occultisme', rank: 1 }, { skill: 'erudition', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 18 }, { creature: 'fades_t2', count: 6 }],
    spells: ['brumes_2'],
    affinities: { occultisme: 94, erudition: 84, invocation: 70, diplomatie: 58 },
    devise: 'Je ne suis pas partie. J’ai pris du recul.',
    bio: 'Reine des fades depuis si longtemps qu’on a arrêté de compter, par politesse. Le jour où les hommes ont cessé d’y croire, elle est descendue vivre sous la Vaure avec sa cour, sa couronne et ses champignons. Elle remonte. Elle a une liste.',
  },
  {
    id: 'liancade', name: 'Liancade', faction: 'fades', cls: 'Meneuse', title: 'La voisine du Livradois',
    specialty: { kind: 'creature', creature: 'fades_t4', perLevelBp: 350 },
    stats: [3, 1, 2, 2],
    skills: [{ skill: 'embuscade', rank: 1 }, { skill: 'sylviculture', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 16 }, { creature: 'fades_t3', count: 5 }],
    spells: [],
    affinities: { embuscade: 92, sylviculture: 86, occultisme: 66, reconnaissance: 58 },
    devise: 'Mes loups ? Non, ce sont les voisins.',
    bio: 'La plus célèbre sorcière du Livradois n’a jamais jeté qu’un seul sort, mais elle l’a jeté à tout le village. Depuis, elle ne manque ni de loups ni de sabots dépareillés. Elle siffle dans un os. Tout le monde vient, même ceux qui avaient autre chose.',
  },
  {
    id: 'morel', name: 'Morel des Rochers', faction: 'fades', cls: 'Taillandier', title: 'Tailleur de pierre',
    specialty: { kind: 'resource', resource: 'granit', perDay: 2 },
    stats: [2, 3, 1, 2],
    skills: [{ skill: 'balistique', rank: 1 }, { skill: 'resistance', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 20 }, { creature: 'fades_t2', count: 5 }],
    spells: [],
    affinities: { balistique: 92, resistance: 82, seigneurie: 68, forges: 60 },
    devise: 'Donnez-moi trois jours. Ou trois siècles, si c’est pour être joli.',
    bio: 'Il a taillé la moitié des rochers du Forez, et il a dit à tout le monde que c’était l’érosion. Des fougères poussent dans sa barbe. Il les arrose. Il parle peu, sauf aux murs, qui l’écoutent et s’écartent.',
  },
  {
    id: 'fadou', name: 'Fadou', faction: 'fades', cls: 'Fé', title: 'L’enfant rendu',
    specialty: { kind: 'vision', bonus: 3 },
    stats: [2, 2, 2, 2],
    skills: [{ skill: 'reconnaissance', rank: 1 }, { skill: 'guerison', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 18 }, { creature: 'fades_t2', count: 6 }],
    spells: ['sources_1'],
    affinities: { reconnaissance: 92, guerison: 84, cartographie: 68, pelerinage: 58 },
    devise: 'J’ai deux familles. Les repas de fête sont compliqués.',
    bio: 'Volé aux fades au berceau, élevé par des mineurs qui n’avaient rien de mieux à la maison qu’une lampe et beaucoup d’affection. On l’a rendu à dix-huit ans. Il y voit dans le noir, il siffle faux, et il est le seul à trouver les deux mondes normaux.',
  },
  {
    id: 'grelotin', name: 'Grelotin', faction: 'fades', cls: 'Meneur', title: 'Du chemin creux',
    specialty: { kind: 'skill', skill: 'fortune', bonusBp: 12000 },
    stats: [2, 1, 2, 3],
    skills: [{ skill: 'fortune', rank: 1 }, { skill: 'logistique', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 18 }, { creature: 'fades_t2', count: 7 }],
    spells: [],
    affinities: { fortune: 94, logistique: 84, embuscade: 66, commerce: 56 },
    devise: 'Vous entendez des grelots ? Alors il est déjà trop tard. Bonsoir !',
    bio: 'Soixante centimètres, dont vingt de bonnet. Il suit les voyageurs la nuit sur les chemins creux du Puy-de-Dôme, en faisant tinter ses grelots, juste pour voir la tête qu’ils font. Il a une chance insolente. Il l’a trouvée dans une poche.',
  },
  {
    id: 'brezonne', name: 'Brézonne', faction: 'fades', cls: 'Meneuse', title: 'Qui a quitté la chasse',
    specialty: { kind: 'creature', creature: 'fades_t6', perLevelBp: 300 },
    stats: [3, 2, 1, 2],
    skills: [{ skill: 'tactique', rank: 1 }, { skill: 'commandement', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 16 }, { creature: 'fades_t3', count: 5 }],
    spells: [],
    affinities: { tactique: 92, commandement: 84, embuscade: 72, logistique: 56 },
    devise: 'Quatre cents ans de chasse. Prises : zéro. J’ai démissionné.',
    bio: 'La seule à avoir déserté la chasse maudite. Elle a rendu le cheval, puis elle est revenue le chercher, parce que c’était un bon cheval. Ses anciens collègues la suivent encore de temps en temps. Elle fait semblant de ne pas les voir.',
  },
  {
    id: 'darbonne', name: 'Capitaine Darbonne', faction: 'fades', cls: 'Taillandière', title: 'Cheffe des taupes',
    specialty: { kind: 'creature', creature: 'fades_t1', perLevelBp: 500 },
    stats: [2, 3, 1, 1],
    skills: [{ skill: 'intendance', rank: 1 }, { skill: 'logistique', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 26 }, { creature: 'fades_t2', count: 4 }],
    spells: [],
    affinities: { intendance: 90, logistique: 84, commandement: 72, resistance: 58 },
    devise: 'Tout droit. Le reste, on verra en arrivant.',
    bio: 'Elle commande six cents taupes et n’en a jamais perdu une, sauf Marcel, qui l’avait cherché. Elle ne voit pas à deux mètres. Elle affirme que c’est très surfait, et que de toute façon, à deux mètres, il y a un mur.',
  },
  {
    id: 'durolle', name: 'Durolle', faction: 'fades', cls: 'Taillandière', title: 'Coutelière de la cascade',
    specialty: { kind: 'skill', skill: 'forges', bonusBp: 11500 },
    stats: [3, 2, 2, 1],
    skills: [{ skill: 'forges', rank: 1 }, { skill: 'embuscade', rank: 1 }],
    army: [{ creature: 'fades_t1', count: 18 }, { creature: 'fades_t2', count: 6 }],
    spells: [],
    affinities: { forges: 94, embuscade: 80, tactique: 68, fortune: 56 },
    devise: 'Si ça ne coupe pas, c’est que ça vient d’ailleurs.',
    bio: 'Fille de la cascade, coutelière à Thiers. Elle trempe ses lames dans sa mère, ce qui surprend toujours un peu les apprentis. Ses cheveux gouttent depuis trente ans et elle n’a jamais eu un rhume. Ses couteaux, eux, ont une réputation.',
  },
];

/* ── Héros neutre ────────────────────────────────────────────────────────── */

const JULES: HeroRow = {
  id: 'jules',
  name: 'Jules',
  faction: 'neutre',
  cls: 'Gardien',
  title: 'Gardien des Bornes',
  specialty: { kind: 'movement', bonus: 500 },
  stats: [2, 2, 2, 2],
  skills: [
    { skill: 'cartographie', rank: 1 },
    { skill: 'logistique', rank: 1 },
  ],
  army: [
    { creature: 'granit_t1', count: 20 },
    { creature: 'ermitage_t1', count: 20 },
  ],
  spells: [],
  affinities: { cartographie: 96, logistique: 84, reconnaissance: 74, diplomatie: 64 },
  bio: "Jules n'appartient à aucune bannière et prétend n'avoir jamais eu à choisir, ce qui n'est vrai que jusqu'au jour où le Grand Livre est ouvert. Sa charge est ancienne et sans maître : entretenir les bornes armoriées, refaire les écussons effacés, vérifier que les limites du comté disent encore la vérité. Il connaît le réseau entier et l'ordre dans lequel les bornes se répondent, savoir qui ne figure nulle part et que personne d'autre ne possède. Son escorte est mêlée, prise aux deux traditions, et elle marche sans se poser de question parce que lui-même n'en pose jamais. Sa force n'est pas de frapper plus fort : c'est d'être déjà là où l'on ne l'attendait pas avant midi.",
};

/* ── Assemblage ──────────────────────────────────────────────────────────── */

const ROWS: readonly HeroRow[] = [...GRANIT_HEROES, ...ERMITAGE_HEROES, ...FADES_HEROES, JULES];

function weightsFor(row: HeroRow): Partial<Record<SkillId, number>> {
  const out: Partial<Record<SkillId, number>> = {};
  for (const id of SKILL_IDS) out[id] = BASE_WEIGHT;
  const base = CLASS_WEIGHTS[row.cls];
  for (const id of Object.keys(base) as SkillId[]) {
    const value = base[id];
    if (value !== undefined) out[id] = value;
  }
  for (const id of Object.keys(row.affinities) as SkillId[]) {
    const value = row.affinities[id];
    if (value !== undefined) out[id] = value;
  }
  // Une compétence déjà connue reste attirante : le héros progresse dans sa voie.
  for (const s of row.skills) {
    const current = out[s.skill] ?? BASE_WEIGHT;
    out[s.skill] = Math.min(100, current + 6);
  }
  return out;
}

function build(): HeroDef[] {
  return ROWS.map((row) => ({
    id: row.id,
    name: row.name,
    faction: row.faction,
    class: row.cls,
    title: row.title,
    specialty: row.specialty,
    portrait: `portrait_${row.id}`,
    ...(row.devise ? { devise: row.devise } : {}),
    bio: row.bio,
    start: {
      vaillance: row.stats[0],
      garde: row.stats[1],
      mystique: row.stats[2],
      savoir: row.stats[3],
      skills: row.skills.map((s) => ({ skill: s.skill, rank: s.rank })),
      army: row.army.map((s) => ({ creature: s.creature, count: s.count })),
      spells: row.spells.slice(),
    },
    skillWeights: weightsFor(row),
  }));
}

export const HERO_LIST: readonly HeroDef[] = build();

export const HEROES: Readonly<Record<HeroId, HeroDef>> = indexById(HERO_LIST);

/** Tous les identifiants de héros. */
export const HERO_IDS: readonly HeroId[] = HERO_LIST.map((h) => h.id);

/** Héros recrutables par une faction (le neutre est ouvert à toutes). */
export function heroesOf(faction: FactionId): HeroDef[] {
  return HERO_LIST.filter((h) => h.faction === faction || h.faction === 'neutre');
}
