/** Lecture du combat pour l'écran : rien n'est recalculé, tout vient du moteur. */
import { FX, HEX_COLS, SIEGE_GATE_ROW, SIEGE_WALL_COL, abilityOf, activeUnit, applyCombatAction, attackAngle, createRng, buildInitiativeOrder, canBeShotAt, chooseCombatAction, damageRange, findUnit, hasEffect, heroCombatBonuses, heroOfSide, hexBlocked, hexDistance, hexKey, keyToHex, fortificationAt, hazardAt, hazardDamage, hexPath, killsFor, livingUnits, neighbors, reachableAttackHexes, reachableHexes, reachMap, regles, tireurColle, unitDef, unitHexes, unitLabel, unitsAdjacent } from '@auvergne/engine';
import type { AttackAngle, CombatAction, CombatLogEntry, CombatState, CombatUnit, GameState, HexCoord, PlayerId, MapCoord, SpellDef, WorldMap } from '@auvergne/engine';

export type Camp = 0 | 1;

export function campDuJoueur(c: CombatState, joueur: PlayerId): Camp | null {
  return c.attacker.player === joueur ? 0 : c.defender.player === joueur ? 1 : null;
}

/** L'adversaire, les gardes neutres et les combats observés sont joués par le moteur ; tant que le joueur range ses troupes, tout le monde l'attend. */
export function moteurJoue(c: CombatState, camp: Camp | null): boolean {
  if (c.placement && camp !== null) return false;
  const a = activeUnit(c);
  return !c.finished && a !== null && a.alive && a.side !== camp;
}

/** Qui jouera au round suivant, dans l'ordre que tiendra le moteur : plus personne n'attend, chacun repart de son initiative. */
export function ordreDuRoundSuivant(c: CombatState): CombatUnit[] {
  const demain: CombatState = { ...c, activeIndex: 0, units: c.units.map((u) => ({ ...u, hasWaited: false })) };
  buildInitiativeOrder(demain);
  return demain.order.map((x) => findUnit(c, x)).filter((x): x is CombatUnit => x !== null);
}

export function actionDuMoteur(g: GameState): CombatAction | null {
  return g.combat ? chooseCombatAction(g, g.combat) : null;
}

export interface Approche {
  at: HexCoord;
  cout: number;
  angle: AttackAngle;
  /** au contact par la seconde case d'une grande bête : un coup possible, jamais celui qu'on propose s'il y en a un autre */
  croupe?: true;
}

/** Toutes les cases d'où l'on peut frapper la cible, de la moins chère à la plus lointaine. */
export function approches(c: CombatState, u: CombatUnit, cible: CombatUnit): Approche[] {
  if (hasEffect(u, FX.blind)) return [];
  const l: Approche[] = reachableAttackHexes(c, u, cible).map(({ at, cost }) => ({ at, cout: cost, angle: attackAngle(cible.at, cible.facing, at) }));
  if (unitHexes(u).length < 2) return l;
  const vues = new Set(l.map((a) => hexKey(a.at)));
  for (const [k, { cost }] of reachMap(c, u)) {
    const at = keyToHex(k);
    if (!vues.has(k) && unitsAdjacent({ ...u, at }, cible)) l.push({ at, cout: cost, angle: attackAngle(cible.at, cible.facing, at), croupe: true });
  }
  return l;
}

const RANG: Record<AttackAngle, number> = { face: 0, flanc: 1, dos: 2 };
export function meilleureApproche(l: readonly Approche[]): Approche | null {
  let m: Approche | null = null;
  const francs = l.filter((a) => !a.croupe);
  for (const a of francs.length ? francs : l) if (!m || a.cout < m.cout || (a.cout === m.cout && RANG[a.angle] > RANG[m.angle])) m = a;
  return m;
}

export function peutTirer(c: CombatState, u: CombatUnit, cible: CombatUnit): boolean {
  return unitDef(u).shooter === true && u.shots > 0 && hexDistance(u.at, cible.at) > 1 && !hasEffect(u, FX.blind) && !tireurColle(c, u) && canBeShotAt(c, u, cible);
}

/** Pourquoi cette troupe ne peut pas s'en prendre à celle-ci : la vraie raison, et ce qu'on peut y faire. */
export function refusDAttaque(c: CombatState, u: CombatUnit, cible: CombatUnit): string {
  const nom = unitLabel(u);
  if (hasEffect(u, FX.blind)) return `${nom} : sa vue est brouillée, elle ne peut frapper personne ce tour-ci.`;
  if (tirEmpeche(c, u)) return `${nom} : impossible de tirer, un ennemi est au contact.`;
  if (unitDef(u).shooter && u.shots > 0 && !canBeShotAt(c, u, cible)) return `${unitLabel(cible)} : camouflée. Approchez un tireur à six cases, ou envoyez une troupe au contact.`;
  const d = unitDef(u);
  const separes = c.siege && (u.at.col - SIEGE_WALL_COL) * (cible.at.col - SIEGE_WALL_COL) <= 0;
  const passe = d.flying || d.abilities.some((a) => a.kind === 'burrow') || c.obstacles.some((o) => (o.kind === 'porte' || o.kind === 'mur') && o.state === 2);
  if (separes && u.side === 0 && !passe) return 'Les murs sont encore debout. Abattez d’abord la porte : touchez-la quand une troupe peut l’atteindre.';
  if (separes && u.side === 0) return `Hors d’atteinte ce tour-ci pour ${nom} : trop loin, ou murs et tours tout autour. Un tireur ou un sort la touchera.`;
  /* l'assiégé, dans sa cour : ce qui le retient, c'est sa propre porte */
  if (separes && !passe && u.at.col > SIEGE_WALL_COL) {
    const porte = { col: SIEGE_WALL_COL, row: SIEGE_GATE_ROW };
    if (!regles(c).pontLevis) return `${nom} : enfermée tant que la porte tient. Un tireur ou un sort touchera l’assaillant.`;
    if (hexBlocked(c, porte, 1)) return 'Le pont-levis ne peut pas s’abaisser : un ennemi se tient devant la porte. Délogez-le d’un tir ou d’un sort.';
    return `Trop loin ce tour-ci pour ${nom}. Le pont-levis s’abaissera pour la laisser sortir : avancez-la vers la porte.`;
  }
  return `Hors d’atteinte ce tour-ci pour ${nom}.`;
}

/** Les ouvrages que cette troupe peut frapper à la main ce tour-ci, et d'où. L'assiégé n'abat pas ses propres murs. */
export function mursPrenables(c: CombatState, u: CombatUnit): Map<number, HexCoord> {
  const out = new Map<number, HexCoord>();
  if (!c.siege || u.side !== 0 || hasEffect(u, FX.blind)) return out;
  const la = [u.at, ...reachableHexes(c, u)];
  for (const o of c.obstacles) {
    if (fortificationAt(c, o.at) !== o || o.state === 2) continue;
    let d = Infinity;
    for (const h of la) {
      const e = hexDistance(h, o.at) === 1 ? hexDistance(u.at, h) : Infinity;
      if (e < d) {
        d = e;
        out.set(hexKey(o.at), h);
      }
    }
  }
  return out;
}

/** Elle aurait de quoi tirer, mais un ennemi la serre de trop près : elle ne peut plus que frapper. Aveuglée, elle ne peut ni l'un ni l'autre. */
export function tirEmpeche(c: CombatState, u: CombatUnit): boolean {
  return u.shots > 0 && tireurColle(c, u) && !hasEffect(u, FX.blind);
}

export interface Apercu {
  cible: string;
  attaquant: string;
  tir: boolean;
  depuis: HexCoord;
  angle: AttackAngle;
  min: number;
  max: number;
  pertesMin: number;
  pertesMax: number;
  riposte: [number, number] | null;
  /** ce que cette riposte fera tomber chez nous */
  ripostePertes: [number, number] | null;
  mods: { label: string; bp: number }[];
}

export function apercu(c: CombatState, u: CombatUnit, cible: CombatUnit, a: Approche | null): Apercu {
  const tir = a === null;
  const depuis = a?.at ?? u.at;
  const r = tir ? damageRange(c, u, cible, true) : damageRange(c, u, cible, false, depuis, a.cout > 0 ? a.cout : undefined);
  const rd = r.retaliationDamage;
  return {
    cible: unitLabel(cible),
    attaquant: unitLabel(u),
    tir,
    depuis,
    angle: a?.angle ?? 'face',
    min: r.min,
    max: r.max,
    pertesMin: r.kills[0],
    pertesMax: r.kills[1],
    riposte: !tir && r.retaliation && rd ? [rd.min, rd.max] : null,
    ripostePertes: !tir && r.retaliation && rd ? rd.kills : null,
    /* une ligne à 0 % n'apprend rien, sauf celle qui dit qu'on frappe deux fois */
    mods: r.modifiers.filter((m) => Math.round(m.bp / 100) !== 0 || /deux fois/.test(m.label)),
  };
}

/** Ce qui affaiblit franchement un coup, dit en peu de mots : de quoi comprendre un « aucune perte ». */
export function freins(mods: Apercu['mods']): string[] {
  const l: string[] = [];
  for (const { label, bp } of mods) {
    if (bp > -2000) continue;
    const court = /rempart/i.test(label) ? 'par-dessus le rempart' : /port[ée]e/i.test(label) ? 'de trop loin' : /obstacle/i.test(label) ? 'un obstacle gêne' : /reflet/i.test(label) ? 'ce n’est que son reflet' : /contre défense/i.test(label) ? 'leur défense est trop forte' : /corps à corps/i.test(label) ? 'tir gêné au contact' : label.toLowerCase();
    if (!l.includes(court)) l.push(court);
  }
  return l.includes('par-dessus le rempart') ? l.filter((x) => x !== 'un obstacle gêne') : l;
}

/** Ce qu'une troupe enlèvera à un ouvrage en le frappant : du coup le plus faible au plus fort. */
export function apercuMur(g: GameState, c: CombatState, u: CombatUnit): [number, number] {
  const d = unitDef(u);
  const b = heroCombatBonuses(heroOfSide(g, c, u.side));
  const favori = b.favori && u.creature.startsWith(b.favori.creature) ? b.favori.bp : 0;
  const bp = 10000 + (abilityOf(d, 'siege_bonus')?.bp ?? 0) + b.siegeDamageBp + favori;
  return [Math.floor((u.count * d.dmgMin * bp) / 10000), Math.floor((u.count * d.dmgMax * bp) / 10000)];
}

/** Ce que coûte le chemin jusque-là : fossé, haie vive ou braises prennent leur part au passage. */
export function blessureEnChemin(c: CombatState, u: CombatUnit, vers: HexCoord): { par: string; degats: number; pertes: number } | null {
  let pire: CombatState['obstacles'][number] | null = null;
  for (const pas of (hexPath(c, u, vers) ?? []).slice(1)) {
    const o = hazardAt(c, pas);
    if (o && (o.brulure ?? 0) >= (pire?.brulure ?? 0)) pire = o;
  }
  const degats = pire ? hazardDamage(u, pire.brulure) : 0;
  return pire && degats ? { par: pire.kind === 'braise' ? 'les braises' : pire.kind === 'ronce' ? 'la haie vive' : 'le fossé', degats, pertes: killsFor(u, degats).kills } : null;
}

/** Un sort en ligne part de chez nous et s'arrête où on le dit : on lui fait toujours traverser toute la rangée. */
export function viseeDuSort(s: SpellDef, camp: Camp, h: HexCoord): HexCoord {
  return s.target === 'line' ? { col: camp === 0 ? HEX_COLS - 1 : 0, row: h.row } : h;
}

/** Ce que fera un sort, essayé sur une copie de la partie : qui il touche, ce qu'il lui fait, et les cases qu'il prend. */
export interface Essai {
  refus: string | null;
  touches: { uid: string; degats: number; pertes: number; soin: number }[];
  cases: number[];
}
export function essayer(g: GameState, a: CombatAction, essai = 0): Essai {
  const copie = structuredClone(g);
  /* d'autres dés que ceux de la partie : on dit ce que fait le sort, jamais si la chance sera bonne */
  copie.rng = createRng(0x5eed + essai);
  const avant = copie.combat!;
  const [n, la] = [avant.log.length, new Set([...avant.obstacles.map((o) => hexKey(o.at)), ...avant.units.filter((u) => u.alive).flatMap((u) => unitHexes(u).map(hexKey))])];
  const r = applyCombatAction(copie, a);
  const c = copie.combat;
  if (!r.ok || !c) return { refus: r.error ?? 'Cet ordre ne passe pas.', touches: [], cases: [] };
  const touches = new Map<string, Essai['touches'][number]>();
  const suite = c.log.slice(n);
  if (essai < 24 && suite.some((e) => e.detail?.['resiste'] !== undefined)) return essayer(g, a, essai + 1);
  for (const e of suite) {
    if (e.kind !== 'sort' && e.kind !== 'capacite') continue;
    const uid = e.detail?.['cible'];
    if (typeof uid !== 'string') continue;
    const t = touches.get(uid) ?? { uid, degats: 0, pertes: 0, soin: 0 };
    for (const k of ['degats', 'pertes', 'soin'] as const) t[k] += Number(e.detail?.[k] ?? 0);
    touches.set(uid, t);
  }
  const neuves = [...c.obstacles.map((o) => hexKey(o.at)), ...c.units.filter((u) => u.alive && !avant.units.some((v) => v.uid === u.uid)).flatMap((u) => unitHexes(u).map(hexKey))].filter((k) => !la.has(k));
  return { refus: null, touches: [...touches.values()], cases: neuves };
}

/** Ce qu'une ligne du journal vaut pour qui regarde : les coups et leurs suites, pas les marches ni les attentes. */
export function aRaconter(e: CombatLogEntry): boolean {
  return e.kind !== 'info' || e.detail?.['fuite'] !== undefined || e.detail?.['rancon'] !== undefined;
}
/** La phrase du moteur, allégée pour tenir sur une ligne : les points de dégâts se voient déjà sur le champ. */
export function enBref(e: CombatLogEntry): string {
  return e.text.replace(/ : \d+ points?, 0 perte\.$/, ', sans perte.').replace(/ : \d+ points?, /, ' : ');
}
/** À qui la ligne fait parler : le camp de celui qui agit. */
export function campDeLaLigne(c: CombatState, e: CombatLogEntry): Camp | null {
  const d = e.detail ?? {};
  for (const k of ['attaquant', 'lanceur', 'unite', 'soigneur']) {
    const u = typeof d[k] === 'string' ? findUnit(c, d[k] as string) : null;
    if (u) return u.side;
  }
  if (d['camp'] === 0 || d['camp'] === 1) return d['camp'];
  if (d['catapulte'] !== undefined) return 0;
  return d['tourCol'] !== undefined ? 1 : null;
}

export function actionAttaque(u: CombatUnit, cible: CombatUnit, a: Approche | null): CombatAction {
  if (!a) return { kind: 'shoot', unit: u.uid, target: cible.uid };
  return a.cout === 0 ? { kind: 'attack', unit: u.uid, target: cible.uid } : { kind: 'attack', unit: u.uid, target: cible.uid, from: a.at };
}

/** Cases où l'ennemi peut frapper au prochain tour. */
export function menaces(c: CombatState, camp: Camp): Set<number> {
  const out = new Set<number>();
  for (const e of livingUnits(c, camp === 0 ? 1 : 0))
    for (const h of reachableHexes(c, e)) {
      out.add(hexKey(h));
      for (const v of neighbors(h)) out.add(hexKey(v));
    }
  return out;
}

const NOMS: Record<string, string> = {
  'sys:elan': 'Élan',
  'sys:capacite_bloquee': 'Capacité bloquée',
  'sys:bloc_de_pierre': 'Blocs de pierre',
  'sys:serment_de_pierre': 'Serment de Pierre',
  'sys:serment_immunite': 'Serment : immunité',
  'sys:venin': 'Venin',
  'sys:reflet': 'Reflet : le premier coup reçu fait moitié moins mal',
  'sys:etouffement': 'À bout de souffle : ni riposte, et joue après tout le monde',
  'sys:ralentissement': 'Ralentissement',
  'sys:camouflage': 'Camouflage',
  'sys:aveuglement': 'Aveuglement',
  'sys:entrave': 'Entrave',
  'sys:protection': 'Protection magique',
  'sys:memoire_foret': 'Mémoire : futaie',
  'sys:memoire_hauteur': 'Mémoire : surplomb',
  'sys:memoire_pluie': 'Mémoire : pluie',
  'sys:memoire_rocher': 'Mémoire : rocher',
  'sys:memoire_source': 'Mémoire : source',
};
const TRAITS: Record<string, string> = { attack: 'attaque', defense: 'défense', speed: 'vitesse', initiative: 'initiative', venin: 'venin' };
export function effetsVisibles(u: CombatUnit): { nom: string; tours: number }[] {
  return u.effects
    .filter((e) => NOMS[e.id] ?? !e.id.startsWith('sys:'))
    .map((e) => {
      const trait = e.stat ? TRAITS[e.stat] : undefined;
      const chiffre = trait && e.value ? ` : ${trait} ${e.value > 0 ? '+' : '−'}${Math.abs(e.value)}` : '';
      return { nom: NOMS[e.id] ?? `${e.source}${chiffre}`, tours: e.turnsLeft < 90 ? e.turnsLeft : 0 };
    });
}

/** Ce qu'une troupe porte de durable et qui change le prochain coup : un signe près de son effectif, une trace sur le champ. */
export type Etat = 'entrave' | 'aveugle' | 'etouffe' | 'venin' | 'ralenti' | 'affaibli' | 'protege' | 'renforce' | 'cache' | 'reflet';
export const ETATS: Readonly<Record<Etat, string>> = {
  entrave: 'Entravée',
  aveugle: 'Aveuglée',
  etouffe: 'À bout de souffle',
  venin: 'Empoisonnée',
  ralenti: 'Ralentie',
  affaibli: 'Affaiblie',
  protege: 'Protégée',
  renforce: 'Renforcée',
  cache: 'À couvert',
  reflet: 'Dédoublée',
};
/** Du plus grave au plus anodin. L'élan, les formations et le terrain n'en sont pas : tout le champ clignoterait. */
export function etatsDe(u: CombatUnit): Etat[] {
  const vus = new Set<Etat>();
  for (const e of u.effects) {
    if (e.kind === 'root') vus.add('entrave');
    else if (e.kind === 'blind') vus.add('aveugle');
    else if (e.kind === 'shield') vus.add('protege');
    else if (e.id === 'sys:etouffement') vus.add('etouffe');
    else if (e.id === 'sys:reflet') vus.add('reflet');
    else if (e.id === 'sys:venin') vus.add('venin');
    else if (e.id === 'sys:camouflage') vus.add('cache');
    else if (e.id === 'sys:ralentissement') vus.add('ralenti');
    else if (e.id.startsWith('sort:')) vus.add(e.value >= 0 ? 'renforce' : e.stat === 'speed' ? 'ralenti' : 'affaibli');
  }
  return (Object.keys(ETATS) as Etat[]).filter((x) => vus.has(x));
}

/** Où l'on se bat : là où se tient l'assaillant, sinon le défenseur ou la place qu'il garde. */
export function lieuDuCombat(g: GameState, m: WorldMap): MapCoord {
  const { attacker: a, defender: d } = g.combat!;
  return (a.hero && g.heroes[a.hero]?.at) || (d.hero && g.heroes[d.hero]?.at) || (d.town && g.towns[d.town]?.at) || { col: m.cols >> 1, row: m.rows >> 1 };
}
