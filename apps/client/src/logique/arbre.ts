/** L'arbre des créatures d'une cité : ses sept rangs, ce qui manque à chacun, ce que vaut et ce que devient chaque créature. */
import { BUILDINGS, CREATURES, SPELLS, abilityBonusBp, computePower } from '@auvergne/content';
import { buildCost, canBuild, creatureDef, weeklyGrowth } from '@auvergne/engine';
import type { BuildingId, CreatureAbility, CreatureDef, CreatureId, GameState, Resources, TownState } from '@auvergne/engine';

type Regles = Parameters<typeof creatureDef>[1];

/** `pret` : on peut le lever tout de suite. `cher`, `demain`, `apres` : il manque des sous, un jour, ou un autre ouvrage. */
export type Etat = 'debout' | 'pret' | 'cher' | 'demain' | 'apres';
export interface Ouvrage {
  readonly id: BuildingId;
  readonly nom: string;
  readonly etat: Etat;
  readonly cout: Partial<Resources>;
  /** ce qu'il faut lever avant lui, dans l'ordre où cela se bâtit */
  readonly avant: readonly BuildingId[];
}
export interface Branche {
  readonly rang: number;
  readonly base: CreatureId;
  readonly evoluee: CreatureId;
  readonly demeure: Ouvrage;
  readonly amelioration: Ouvrage;
  /** recrues de chaque lundi ; demeure à venir, celles qu'elle donnera */
  readonly semaine: number;
}

/** Tout ce qui manque avant `id`, le premier à bâtir en tête. */
export function manquants(id: BuildingId, debout: readonly BuildingId[]): BuildingId[] {
  const l: BuildingId[] = [];
  const suivre = (x: BuildingId): void => {
    for (const r of BUILDINGS[x]?.requires ?? []) {
      if (debout.includes(r) || l.includes(r)) continue;
      suivre(r);
      l.push(r);
    }
  };
  suivre(id);
  return l;
}

function ouvrage(g: GameState, t: TownState, id: BuildingId): Ouvrage {
  const avant = manquants(id, t.built);
  const etat: Etat = t.built.includes(id) ? 'debout' : avant.length ? 'apres' : t.builtThisTurn ? 'demain' : canBuild(g, t, id).ok ? 'pret' : 'cher';
  return { id, nom: BUILDINGS[id]!.name, etat, cout: buildCost(g, t, id), avant };
}

/** Les rangs de la cité, du plus faible au plus fort, d'après les octrois de ses propres ouvrages. */
export function arbreDe(g: GameState, t: TownState): Branche[] {
  const siens = Object.values(BUILDINGS).filter((b) => b.faction === t.faction);
  const l: Branche[] = [];
  for (const b of siens) {
    for (const x of b.grants) {
      if (x.kind !== 'dwelling') continue;
      const mieux = siens.flatMap((a) => a.grants.flatMap((y) => (y.kind === 'upgrade' && y.from === x.creature ? [{ id: a.id, vers: y.to }] : [])))[0];
      if (!mieux) continue;
      const levee = t.built.includes(b.id) ? t : { ...t, built: [...t.built, b.id] };
      l.push({ rang: CREATURES[x.creature]!.tier, base: x.creature, evoluee: mieux.vers, demeure: ouvrage(g, t, b.id), amelioration: ouvrage(g, t, mieux.id), semaine: weeklyGrowth(levee, 10000)[x.creature] ?? x.growth });
    }
  }
  return l.sort((a, b) => a.rang - b.rang);
}

/* ── Ce que vaut une créature ── */

/** La puissance du moteur, avec les fiches de cette partie-ci. */
export const puissance = (id: CreatureId, de: Regles): number => computePower(creatureDef(id, de));

export interface Valeur {
  /** combien de recrues du premier rang il faudrait pour la valoir */
  readonly autant: number;
  /** longueur de sa barre, de 0 à 1 ; la racine garde les petits visibles à côté des géants */
  readonly part: number;
}
export function valeurs(l: readonly Branche[], de: Regles): Map<CreatureId, Valeur> {
  const p = new Map(l.flatMap((b) => [b.base, b.evoluee]).map((id) => [id, puissance(id, de)]));
  const etalon = p.get(l[0]?.base ?? '') ?? 1;
  const max = Math.max(1, ...p.values());
  return new Map([...p].map(([id, v]) => [id, { autant: v / etalon, part: Math.sqrt(v / max) }]));
}
/** « 1,6 », « 13 », « 180 » : on arrondit comme on parle. */
export const environ = (n: number): string => (n < 9.5 ? (Math.round(n * 10) / 10).toString().replace('.', ',') : String(n < 95 ? Math.round(n) : Math.round(n / 10) * 10));

/* ── Ce que change l'évolution ── */

const pc = (bp: number): string => `${Math.round(bp / 100)} %`;
const OU: Record<string, string> = { foret: 'en forêt', rocher: 'dans les rochers', humide: 'dans les sagnes', pente: 'dans les pentes', prairie: 'en prairie' };

/** Un pouvoir en quatre mots, pour qui n'a jamais joué ; `avant`, le même chez la créature de base. */
function enBref(a: CreatureAbility, tire: boolean, avant?: CreatureAbility): string {
  switch (a.kind) {
    case 'no_retaliation':
      return 'frappe sans riposte';
    case 'no_retaliation_flank':
      return 'sans riposte de flanc';
    case 'retaliations':
      return `riposte ${a.count} fois`;
    case 'charge_bonus':
      return 'charge';
    case 'knockback':
      return 'bouscule en chargeant';
    case 'slow_on_hit':
      return 'ralentit sa cible';
    case 'zone_of_control':
      return 'barre le passage';
    case 'pierce_defense':
      return 'perce les armures';
    case 'morale_aura':
      return `+${a.value - (avant?.kind === 'morale_aura' ? avant.value : 0)} de moral pour tous`;
    case 'heal_aura':
      return `soigne ses voisins de ${a.amount}`;
    case 'cleanse':
      return 'lève les maléfices';
    case 'resurrect_after_win':
      return `${pc(a.bp)} de ses morts se relèvent`;
    case 'reveal_fortune':
      return 'lit la chance';
    case 'boulder':
      return `lance ${a.uses} rochers`;
    case 'breath_line':
      return `crache sur ${a.length} cases`;
    case 'poison':
      return `empoisonne ${a.turns} rounds`;
    case 'stealth':
      return 'dur à viser de loin';
    case 'double_strike':
      return tire ? 'tire deux fois' : 'frappe deux fois';
    case 'sweep':
      return 'frappe tout autour';
    case 'regenerate':
      return 'se soigne toute seule';
    case 'magic_resist':
      return `évite ${pc(a.bp)} des sorts`;
    case 'caster':
      return `lance « ${SPELLS[a.spell]?.name ?? 'un sort'} »`;
    case 'range_penalty_immune':
      return 'vise juste de loin';
    case 'siege_bonus':
      return 'casse les remparts';
    case 'terrain_bonus':
      return `plus fort ${OU[a.terrain] ?? 'chez soi'}`;
    case 'burrow':
      return 'passe sous les murs';
    case 'smother':
      return 'endort sa cible';
    default:
      return '';
  }
}

/** Le même tour qu'avant, sans chiffre qui le montre plus fort : on le dit autrement. */
const EN_MIEUX: Partial<Record<CreatureAbility['kind'], string>> = {
  slow_on_hit: 'ralentit davantage',
  charge_bonus: 'charge plus fort',
  sweep: 'frappe plus fort autour',
  pierce_defense: 'perce mieux les armures',
};

export interface Ecart {
  readonly texte: string;
  /** un tour neuf, ou renforcé ; sinon, des chiffres en plus */
  readonly pouvoir: boolean;
}

/** Ce que gagne une créature en évoluant : ses nouveaux tours d'abord, puis ses chiffres. */
export function ecarts(base: CreatureId, evoluee: CreatureId, de: Regles): Ecart[] {
  const a = creatureDef(base, de);
  const b = creatureDef(evoluee, de);
  const tours = b.abilities
    .map((x) => ({ x, avant: a.abilities.find((y) => y.kind === x.kind) }))
    .filter(({ x, avant }) => !avant || abilityBonusBp(x) > abilityBonusBp(avant))
    .sort((u, v) => Number(Boolean(u.avant)) - Number(Boolean(v.avant)) || abilityBonusBp(v.x) - abilityBonusBp(u.x))
    .map(({ x, avant }) => {
      const pareil = avant && enBref(avant, Boolean(a.shooter)) === enBref(x, Boolean(b.shooter));
      return pareil ? (EN_MIEUX[x.kind] ?? '') : enBref(x, Boolean(b.shooter), avant);
    })
    .filter(Boolean);
  const moyenne = (d: CreatureDef): number => (d.dmgMin + d.dmgMax) / 2;
  const chiffres: [number, string][] = [
    [b.hp - a.hp, 'vie'],
    [Math.round(moyenne(b) - moyenne(a)), 'dégâts'],
    [b.speed - a.speed, 'vitesse'],
    [b.attack - a.attack, 'attaque'],
    [b.defense - a.defense, 'défense'],
    [(b.shots ?? 0) - (a.shots ?? 0), 'tirs'],
  ];
  /* deux coups au lieu d'un : chacun est plus léger, autant le dire */
  const legers = moyenne(b) < moyenne(a) ? [{ texte: `mais des coups plus légers : ${b.dmgMin}–${b.dmgMax}`, pouvoir: false }] : [];
  return [...tours.map((texte) => ({ texte, pouvoir: true })), ...chiffres.filter(([n]) => n > 0).map(([n, mot]) => ({ texte: `+${n} ${n === 1 ? mot.replace(/s$/, '') : mot}`, pouvoir: false })), ...legers];
}

/** Deux tours et deux chiffres au plus : le reste est sur la fiche. */
export function gainEnBref(l: readonly Ecart[]): string {
  const tours = l.filter((x) => x.pouvoir).slice(0, 2);
  return [...tours, ...l.filter((x) => !x.pouvoir).slice(0, 4 - tours.length)].map((x) => x.texte).join(', ');
}
