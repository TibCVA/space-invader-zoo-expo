/** La porte des cités : y entrer, en sortir, les défendre, les prendre — et ce que leur guilde enseigne. */
import type { ArmyStack, GameEvent, GameState, HeroInstance, PlayerId, SpellId, SpellSchool, TownState } from '../types.js';
import { createRng, nextInt } from '../rng.js';
import { aLePouvoir, armyPower, mageGuildLevel } from './economy.js';
import { HERO_DOWN_DAYS } from './constants.js';
import { content } from './registry.js';

/* ── Le visiteur ────────────────────────────────────────────────────────── */

/** Le héros quitte la cité où il logeait : sa chambre se libère. */
export function quitterCite(state: GameState, hero: HeroInstance): void {
  const town = hero.inTown ? state.towns[hero.inTown] : null;
  if (town?.visitingHero === hero.uid) town.visitingHero = null;
  hero.inTown = null;
}

/** Le héros s'installe en cité, et recopie ce que la guilde veut bien lui montrer. */
export function entrerEnCite(state: GameState, hero: HeroInstance, town: TownState): GameEvent[] {
  quitterCite(state, hero);
  hero.inTown = town.uid;
  town.visitingHero = hero.uid;
  return apprendreALaGuilde(hero, town);
}

/** Une chambre au nom d'un héros parti (parties d'avant ce correctif) est rendue. */
export function rendreLesChambres(state: GameState): void {
  for (const uid of Object.keys(state.towns)) {
    const town = state.towns[uid];
    if (town.visitingHero && state.heroes[town.visitingHero]?.inTown !== town.uid) town.visitingHero = null;
  }
}

/* ── La défense ─────────────────────────────────────────────────────────── */

/**
 * Le visiteur commande la place : les sept meilleures piles de sa troupe et de la garnison
 * montent au rempart avec lui, le reste garde les caves.
 */
export function rangerLaGarnison(hero: HeroInstance, town: TownState): void {
  const troupe: ArmyStack[] = [];
  for (const s of [...hero.army, ...town.garrison]) {
    if (!s || s.count <= 0) continue;
    const meme = troupe.find((x) => x.creature === s.creature);
    if (meme) meme.count += s.count;
    else troupe.push({ ...s });
  }
  const garde = new Set(troupe.slice().sort((a, b) => armyPower([b]) - armyPower([a]) || (a.creature < b.creature ? -1 : 1)).slice(0, hero.army.length));
  const front = troupe.filter((s) => garde.has(s));
  const caves = troupe.filter((s) => !garde.has(s));
  hero.army = hero.army.map((_, i) => front[i] ?? null);
  town.garrison = town.garrison.map((_, i) => caves[i] ?? null);
}

/** Moral des remparts : ce que les ouvrages donnent à qui défend sans capitaine. */
export function moralDeLaPlace(town: TownState): number {
  let moral = 0;
  for (const id of town.built) for (const g of content().BUILDINGS[id]?.grants ?? []) if (g.kind === 'morale') moral += g.value;
  return Math.min(3, moral);
}

/* ── La prise ───────────────────────────────────────────────────────────── */

/** Passe une cité sous une nouvelle bannière. Ce qui restait de garnison dépose les armes, un capitaine sans troupe est chassé. */
export function captureTown(state: GameState, town: TownState, by: PlayerId): GameEvent[] {
  const previous = town.owner;
  const avant = previous ? state.players[previous] : null;
  if (avant) avant.towns = avant.towns.filter((t) => t !== town.uid);
  town.owner = by;
  town.builtThisTurn = true;
  town.garrison = town.garrison.map(() => null);
  town.garrisonHero = null;
  town.visitingHero = null;
  if (previous !== by) town.charter = null;
  for (const uid of Object.keys(state.heroes)) {
    const h = state.heroes[uid];
    if (h.inTown !== town.uid || h.owner === by) continue;
    h.inTown = null;
    h.path = null;
    h.movement = 0;
    h.downUntilTurn = Math.max(h.downUntilTurn, state.turn + HERO_DOWN_DAYS);
  }
  const p = state.players[by];
  if (p && !p.towns.includes(town.uid)) {
    p.towns.push(town.uid);
    p.towns.sort();
  }
  return [
    { type: 'TownCaptured', town: town.uid, by },
    /* La manchette de la chronique : une place qui change de bannière est un
       fait PUBLIC — le drapeau se voit sur la carte de quiconque a exploré la
       région, et le joueur par correspondance doit l'apprendre en revenant. */
    { type: 'Notice', player: by, text: `${town.name} passe sous la bannière de ${p?.name ?? by}.`, severity: 'warn', portee: 'publique' },
  ];
}

/* ── La guilde ──────────────────────────────────────────────────────────── */

const ECOLES: readonly SpellSchool[] = ['braises', 'sources', 'brumes', 'racines'];

/**
 * Ce que chaque cercle enseigne : trois écoles sur quatre par degré jusqu'au quatrième, puis la
 * bibliothèque haute, un sort de chacun des quatre derniers degrés. Le tirage ne dépend que de la
 * graine, de la cité et du degré : chaque guilde a ses manques, et l'on a une raison d'en visiter
 * une autre. `complete` : le Scriptorium a retrouvé les pages manquantes.
 */
export function sortsDeLaGuilde(seed: number, town: Pick<TownState, 'uid'>, cercle: number, complete = false): SpellId[] {
  const out: SpellId[] = [];
  let h = 2166136261;
  for (const c of town.uid) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  for (let degre = 1; degre <= (cercle >= 5 ? 8 : cercle); degre++) {
    const r = createRng((seed ^ h) >>> 0, 0x6d5 + degre);
    const ecoles = ECOLES.slice();
    const combien = complete ? 4 : degre <= 4 ? 3 : 1;
    while (ecoles.length > combien) ecoles.splice(nextInt(r, 0, ecoles.length - 1), 1);
    for (const e of ecoles) {
      const s = Object.values(content().SPELLS).filter((x) => x.level === degre && x.school === e).map((x) => x.id).sort()[0];
      if (s) out.push(s);
    }
  }
  return out;
}

/** Met les pupitres à jour ; sans effet si rien n'a changé, ce qui complète aussi les vieilles parties. */
function garnirLaGuilde(state: GameState, town: TownState): void {
  const niveau = mageGuildLevel(town);
  if (niveau > 0) town.spells = sortsDeLaGuilde(state.seed, town, niveau, aLePouvoir(state, town, 'scriptorium'));
}

/** Au matin, ou quand un cercle vient d'ouvrir : les pupitres se garnissent et le visiteur recopie. */
export function ouvrirLaGuilde(state: GameState, town: TownState): GameEvent[] {
  garnirLaGuilde(state, town);
  const hote = town.visitingHero ? state.heroes[town.visitingHero] : undefined;
  return hote ? apprendreALaGuilde(hote, town) : [];
}

/** Le visiteur recopie les pages qui lui manquent. */
function apprendreALaGuilde(hero: HeroInstance, town: TownState): GameEvent[] {
  if (town.owner !== hero.owner) return [];
  const neufs = town.spells.filter((s) => !hero.spells.includes(s));
  if (!neufs.length) return [];
  hero.spells.push(...neufs);
  const noms = neufs.map((s) => content().SPELLS[s]?.name ?? s);
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0];
  return [
    {
      type: 'Notice',
      player: hero.owner,
      text: `${content().HEROES[hero.def]?.name ?? hero.uid} recopie à la guilde de ${town.name} : ${liste}.`,
      severity: 'info',
    },
  ];
}
