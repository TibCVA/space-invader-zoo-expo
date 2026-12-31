/** Le didacticiel de bout en bout : une vraie partie, deux semaines, un élève appliqué, et un autre qui n'en fait qu'à sa tête. */
import { bootstrapEngine } from '@auvergne/game';
import { jouerTour } from '@auvergne/bots';
import { RESOURCE_KEYS, applyCommand, armyPower, createGame, peuventSEchanger, sameCoord, tradeOutcome } from '@auvergne/engine';
import type { Command, GameState, HeroUid, MapCoord, TownUid, WorldMap } from '@auvergne/engine';
import { construireMonde } from '@auvergne/map/versions';
import { beforeAll, describe, expect, it } from 'vitest';
import { offresAmelioration, panierRecrues, taverneDe } from '../screens/cite-offres.js';
import { commandeDeNiveau, commandeDeSort, rangeesDArmee, sortsDAventure, toutConfier, type RangeeDArmee } from '../screens/heros-actions.js';
import { actionDuMoteur, campDuJoueur, moteurJoue } from './combat.js';
import { auDoigt, bilan, carnetNeuf, DERNIER_JOUR, estLaPartie, gestesDeBataille, GRAINE, LECONS, leconDeBataille, lire, noter, page, PARTIE, passer, type Carnet, type Geste, type Moment, type Page } from './didacticiel.js';

/** vrai : le récit de la partie d'essai s'écrit, jour par jour */
const CHRONIQUE = 'CHRONIQUE' in import.meta.env;

let monde: WorldMap;
let debut: GameState;
beforeAll(async () => {
  bootstrapEngine();
  monde = await construireMonde(PARTIE.mapVersion, PARTIE.seed);
  debut = createGame(PARTIE, monde);
});

class Eleve {
  g = debut;
  ordres: Command[] = [];
  carnet: Carnet = carnetNeuf(debut.id);
  sel: HeroUid = debut.players.P1!.heroes[0]!;
  cite: TownUid | null = null;
  but: MapCoord | null = null;
  refus = '';
  bataille = new Set<string>();
  /** tout ce que les flèches ont montré */
  vises = new Set<string>();

  moment(): Moment {
    const choisi = this.g.heroes[this.sel];
    const debouts = this.g.players.P1!.heroes.map((u) => this.g.heroes[u]!).filter((h) => h.downUntilTurn <= this.g.turn);
    const h = choisi && debouts.includes(choisi) ? choisi : (debouts[0] ?? null);
    const lieu = this.g.phase === 'combat' ? 'combat' : this.cite ? 'cite' : 'carte';
    const m = { g: this.g, monde, moi: 'P1' as const, h, but: this.but, lieu: lieu as Moment['lieu'], cite: this.cite, combat: this.g.combat, ordres: this.ordres };
    this.carnet = noter(this.carnet, m);
    return { ...m, carnet: this.carnet };
  }
  ordonner(c: Command): boolean {
    const r = applyCommand(this.g, c, monde);
    if (!r.ok) {
      this.refus = r.error ?? '';
      return false;
    }
    this.g = r.state;
    this.ordres.push(c);
    this.but = null;
    if (this.g.phase === 'combat') this.seBattre();
    /* une rencontre de route a sa propre fenêtre : on y répond, et on reprend */
    const r2 = Object.values(this.g.heroes).find((h) => h.owner === 'P1' && h.rencontre);
    if (r2 && c.type !== 'AnswerEncounter') this.ordonner({ type: 'AnswerEncounter', hero: r2.uid, choice: 0 });
    return true;
  }
  /** La bataille se mène comme la leçon le dit, puis le capitaine finit. */
  seBattre(): void {
    for (let i = 0; i < 400 && this.g.phase === 'combat' && this.g.combat; i++) {
      const c = this.g.combat;
      const camp = campDuJoueur(c, 'P1');
      const m = { ...this.moment(), lieu: 'combat' as const };
      const l = moteurJoue(c, camp) ? null : leconDeBataille(m);
      if (l) this.bataille.add(l.id);
      const u = c.order[c.activeIndex]!;
      const moteur = actionDuMoteur(this.g);
      const a = c.placement ? { kind: 'start' as const } : l?.id === 'attendre' ? { kind: 'wait' as const, unit: u } : l?.id === 'defendre' ? { kind: 'defend' as const, unit: u } : moteur;
      if (l?.lu) this.carnet = lire(this.carnet, l.lu);
      if (l?.id === 'sort') this.carnet = passer(this.carnet, 'bataille:sort', this.g.turn);
      if (l?.id === 'siege') this.carnet = passer(this.carnet, 'bataille:siege', this.g.turn);
      const r = a ? applyCommand(this.g, { type: 'CombatAction', action: a }, monde) : null;
      if (!r?.ok) break;
      this.ordres.push({ type: 'CombatAction', action: a! });
      this.g = r.state;
    }
    if (this.g.phase === 'combat') {
      this.g = applyCommand(this.g, { type: 'AutoResolveCombat' }, monde).state;
      this.ordres.push({ type: 'AutoResolveCombat' });
    }
  }
  /** Ce que ferait un joueur qui suit la flèche jusqu'au bout. */
  suivre(p: Page): boolean {
    const m = this.moment();
    const l = p.gestes;
    const vers = (s: string): Geste | undefined => l.find((x) => x.cible.quoi === 'bouton' && x.cible.sel.includes(s));
    const case_ = l.find((x) => x.cible.quoi === 'case')?.cible;
    const t = this.g.towns[this.cite ?? this.g.players.P1!.towns[0]!]!;
    const la = t.visitingHero ? this.g.heroes[t.visitingHero]! : null;
    if (l[0]?.suite) return (this.carnet = lire(this.carnet, l[0].suite)), true;
    if (vers('#quitter-cite')) return (this.cite = null), true;
    if (vers('Vos cités')) return (this.cite = this.g.players.P1!.towns.find((u) => (l[0]!.cible as { sel: string }).sel.includes(this.g.towns[u]!.name))!), true;
    const main = vers('Vos héros');
    if (main && !case_) return (this.sel = this.g.players.P1!.heroes.find((u) => u !== this.sel)!), true;
    const lu = l.find((x) => x.lu)?.lu;
    if (lu) return (this.carnet = lire(this.carnet, lu)), true;
    if (vers('.lecons')) { const h = Object.values(this.g.heroes).find((x) => x.owner === 'P1' && x.pendingLevelUp)!; return this.ordonner(commandeDeNiveau(h, h.pendingLevelUp!.choices[0].skill)); }
    const chantier = l.map((x) => (x.cible.quoi === 'bouton' ? /data-batiment="([^"]+)"/.exec(x.cible.sel)?.[1] : null)).find(Boolean);
    if (chantier) return this.ordonner({ type: 'BuildInTown', town: t.uid, building: chantier });
    if (vers('#faire-entrer')) return this.ordonner({ type: 'MoveHero', hero: m.h!.uid, to: t.at });
    if (vers('.promouvoir')) { const o = offresAmelioration(this.g, t).filter((x) => x.abordables > 0).at(-1)!; return this.ordonner({ type: 'UpgradeCreatures', town: t.uid, from: o.de, count: o.abordables }); }
    if (vers('#tout-recruter')) {
      let n = 0;
      for (const x of panierRecrues(this.g, t).leves) if (this.ordonner({ type: 'RecruitCreatures', town: t.uid, creature: x.id, count: x.compte, ...(la ? { toHero: la.uid } : {}) })) n++;
      return n > 0;
    }
    if (vers('.garnisons .aide-troupes')) return this.passer([...rangeesDArmee(this.g, la!)].sort((a) => (a.ref.kind === 'garrison' ? -1 : 1)), 0);
    if (vers('.garnisons .ligne')) return this.ordonner(toutConfier([...rangeesDArmee(this.g, la!)].sort((a) => (a.ref.kind === 'garrison' ? -1 : 1)), 1, 0)[0]!);
    if (vers('Taverne')) return this.ordonner({ type: 'HireHero', town: t.uid, hero: taverneDe(this.g, t).offres.find((o) => !o.engage)!.id });
    if (vers('Marché')) {
      const cle = (x: Geste): (typeof RESOURCE_KEYS)[number] => RESOURCE_KEYS[Number(/button:nth-child\((\d)\)$/.exec((x.cible as { sel: string }).sel)![1]) - 1]!;
      const [take, give] = [cle(l.find((x) => x.mot === 'Je reçois')!), cle(l.find((x) => x.mot === 'Je donne')!)];
      const veut = Number(/recevoir (\d+)/.exec(l[0]!.texte)?.[1] ?? 1);
      let n = 1;
      while (n < this.g.players.P1!.resources[give] && (tradeOutcome(this.g, 'P1', give, n, take).taken ?? 0) < veut) n++;
      return this.ordonner({ type: 'TradeResources', give, giveAmount: n, take });
    }
    if (vers('Grimoire')) { const h = m.h!; return this.ordonner(commandeDeSort(h, sortsDAventure(h).find((s) => s.payable && s.cible !== 'requise')!, null)); }
    if (vers('#rejoindre')) {
      const autre = Object.values(this.g.heroes).find((h) => h.owner === 'P1' && h.uid !== m.h!.uid)!;
      if (!peuventSEchanger(this.g, m.h!, autre) && !this.ordonner({ type: 'MoveHero', hero: m.h!.uid, to: autre.at })) return false;
      if (!peuventSEchanger(this.g, this.g.heroes[m.h!.uid]!, autre)) return true;
      return this.passer([m.h!.uid, autre.uid].map((u): RangeeDArmee => rangeesDArmee(this.g, this.g.heroes[u]!).find((r) => r.ref.kind === 'hero' && r.ref.uid === u)!), 0);
    }
    if (case_?.quoi === 'case') {
      if (this.but && sameCoord(this.but, case_.at)) return this.ordonner({ type: 'MoveHero', hero: m.h!.uid, to: case_.at });
      return (this.but = case_.at), true;
    }
    return false;
  }
  passer(r: readonly RangeeDArmee[], de: number): boolean {
    let n = 0;
    for (const c of toutConfier(r, de, 1 - de)) if (this.ordonner(c)) n++;
    return n > 0;
  }
  /** Rend la main, et laisse jouer l'autre. */
  dormir(): void {
    const jour = this.g.turn;
    this.cite = null;
    for (let i = 0; i < 4 && this.g.turn === jour && this.g.phase !== 'termine'; i++) {
      if (this.g.activePlayer === 'P1') this.ordonner({ type: 'EndTurn' });
      while (this.g.activePlayer !== 'P1' && this.g.phase !== 'termine') this.g = jouerTour(this.g, monde, this.g.activePlayer).state;
    }
    this.but = null;
  }
}

/** Joue jusqu'au matin du jour 15 en suivant chaque page ; `sage` : faux, l'élève passe tout. */
function deuxSemaines(sage: boolean): { e: Eleve; vues: Map<number, string[]>; blocages: string[] } {
  const e = new Eleve();
  const vues = new Map<number, string[]>();
  const blocages: string[] = [];
  while (e.g.turn <= DERNIER_JOUR && e.g.phase !== 'termine') {
    const jour = e.g.turn;
    const dites: string[] = [];
    vues.set(jour, dites);
    for (let k = 0; ; k++) {
      const p = page(e.moment());
      if (!p) { blocages.push(`jour ${jour} : plus rien à dire`); break; }
      if (p.genre === 'fin') break;
      if (p.gestes.length === 0) blocages.push(`jour ${jour} : ${p.id} sans geste`);
      if (dites.at(-1) !== p.id) dites.push(p.id);
      for (const x of p.gestes) if (x.cible.quoi === 'bouton') e.vises.add(x.cible.sel);
      if (!sage) { e.carnet = passer(e.carnet, p.id, jour); if (k > 40) { blocages.push(`jour ${jour} : ${p.id} ne se passe pas`); break; } continue; }
      if (k > 160 || !e.suivre(p)) { blocages.push(`jour ${jour} : ${p.id} ne mène à rien (${p.gestes[0]?.texte} ${e.refus})`); e.carnet = passer(e.carnet, p.id, jour); if (k > 200) break; }
    }
    if (CHRONIQUE) {
      const j = e.g.players.P1!;
      console.log(`J${jour} ${dites.join(' ')} | écus ${j.resources.ecus} bois ${j.resources.bois} | ${j.heroes.map((u) => { const h = e.g.heroes[u]!; return `${h.def} n${h.level} ${armyPower(h.army)} [${h.spells}] ${Object.keys(h.artifacts)}${h.backpack}`; }).join(' ; ')} | cités ${j.towns.length}, garnison ${armyPower(e.g.towns[j.towns[0]!]!.garrison)} | ${e.g.assauts?.map((a) => `assaut j${a.jour} ${armyPower(a.armee)}`) ?? ''} | ${e.g.towns[j.towns[0]!]!.built.slice(-3)}`);
    }
    e.dormir();
  }
  return { e, vues, blocages };
}

describe('le didacticiel', () => {
  let sage: ReturnType<typeof deuxSemaines>;
  beforeAll(() => { sage = deuxSemaines(true); }, 120_000);

  it('mène un élève appliqué jusqu’au matin du quinzième jour, sans jamais le bloquer', () => {
    expect(sage.blocages).toEqual([]);
    expect(sage.e.g.turn).toBe(DERNIER_JOUR + 1);
    expect(sage.e.g.players.P1!.alive).toBe(true);
  });

  it('passe tout le programme : chaque leçon paraît, et s’accomplit', () => {
    const vues = new Set([...sage.vues.values()].flat());
    const faites = Object.keys(sage.e.carnet.faites);
    const manquent = LECONS.map((l) => l.id).filter((id) => !faites.includes(id));
    if (CHRONIQUE) console.log('jamais vues', LECONS.map((l) => l.id).filter((id) => !vues.has(id)), 'pas faites', manquent, 'bataille', [...sage.e.bataille], sage.e.carnet.faites);
    /* le second sort et la défense dépendent de ce que tirent la guilde et le voisin */
    expect(manquent.filter((id) => !['sortcarte', 'defendre'].includes(id))).toEqual([]);
  });

  it('tient dans la journée : cinq leçons au plus', () => {
    for (const [jour, l] of sage.vues) expect(l.filter((id) => LECONS.some((x) => x.id === id && x.id !== 'niveau')).length, `jour ${jour} : ${l.join(', ')}`).toBeLessThanOrEqual(5);
  });

  it('a quelque chose à apprendre chaque jour', () => {
    for (let j = 1; j <= DERNIER_JOUR; j++) expect(sage.vues.get(j)!.some((id) => LECONS.some((l) => l.id === id)), `jour ${j}`).toBe(true);
  });

  it('ne laisse personne seul devant un héros battu', () => {
    const e = new Eleve();
    const g = structuredClone(e.g);
    const h = g.heroes[g.players.P1!.heroes[0]!]!;
    h.downUntilTurn = g.turn + 2;
    e.g = g;
    const p = page(e.moment())!;
    expect(p.id).toBe(`vaincu:${h.def}:3`);
    expect(p.gestes[0]!.cible).toMatchObject({ sel: expect.stringContaining('#caleche') });
    g.players.P1!.resources.ecus = 0;
    const suite = page(e.moment())!.gestes[0]!.suite;
    e.carnet = lire(e.carnet, suite!);
    expect(page(e.moment())?.id).not.toBe(p.id);
  });

  it('dit tout haut qu’il n’y a plus de château', () => {
    const e = new Eleve();
    const g = structuredClone(e.g);
    for (const u of g.players.P1!.towns) g.towns[u]!.owner = null;
    g.players.P1!.towns = [];
    g.players.P1!.sansCiteDepuis = g.turn;
    e.g = g;
    const p = page(e.moment())!;
    expect(p.id).toBe('sanstoit:1');
    expect(p.pourquoi).toContain('3 jours');
    expect(p.gestes.length).toBeGreaterThan(0);
  });

  it('apprend la bataille en se battant', () => {
    for (const id of ['placer', 'tirer', 'frapper', 'bouger', 'sort']) expect(sage.e.bataille.has(id), id).toBe(true);
    expect(gestesDeBataille(sage.e.ordres, []).size).toBeGreaterThanOrEqual(5);
    expect(bilan(sage.e.carnet, sage.e.ordres).carte.length).toBeGreaterThanOrEqual(LECONS.length - 3);
  });

  it('ne montre que des boutons qui existent', () => {
    const ecrans = Object.values(import.meta.glob<string>(['../jeu/*.tsx', '!../jeu/didacticiel.tsx'], { query: '?raw', import: 'default', eager: true })).join('\n');
    const noms = [...sage.e.vises].flatMap((x) => [...x.matchAll(/#([\w-]+)/g)].map((y) => y[1]!));
    expect(noms.length).toBeGreaterThan(12);
    /* un identifiant s'écrit entier, ou se compose : `bouton-${de}` */
    const manquent = [...new Set(noms)].filter((n) => !ecrans.includes(`"${n}"`) && !ecrans.includes(`'${n}'`) && !(n.startsWith('bouton-') && ecrans.includes(`de="${n.slice(7)}"`)));
    expect(manquent).toEqual([]);
    const titres = [...sage.e.vises].flatMap((x) => [...x.matchAll(/(?<!\] )\[aria-label="([^"]+)"\]/g)].map((y) => y[1]!));
    expect([...new Set(titres)].filter((n) => !ecrans.includes(`titre="${n}"`) && !ecrans.includes(`aria-label="${n}"`))).toEqual([]);
  });

  it('laisse tranquille celui qui passe tout', () => {
    const { e, blocages } = deuxSemaines(false);
    expect(blocages).toEqual([]);
    expect(e.g.turn).toBe(DERNIER_JOUR + 1);
  }, 120_000);

  it('parle à la souris comme au doigt', () => {
    expect(auDoigt('Touchez cette mine : touchez encore, et il part.', true)).toBe('Touchez cette mine : touchez encore, et il part.');
    expect(auDoigt('Touchez cette mine : touchez encore, et il part.', false)).toBe('Cliquez sur cette mine : cliquez encore, et il part.');
    expect(auDoigt('Pour une seule troupe, touchez-la : elle change de camp.', false)).toBe('Pour une seule troupe, cliquez dessus : elle change de camp.');
    expect(auDoigt('Touchez-le sur la carte.', false)).toBe('Cliquez dessus sur la carte.');
  });

  it('ne se mêle que de sa partie', () => {
    expect(estLaPartie(PARTIE)).toBe(true);
    expect(estLaPartie({ ...PARTIE, seed: GRAINE + 1 })).toBe(false);
    expect(estLaPartie({ ...PARTIE, mapVersion: '7.0.0' })).toBe(false);
    expect(estLaPartie(null)).toBe(false);
    const m = new Eleve().moment();
    const autre = noter({ ...carnetNeuf('G-1-eclair-conquerant'), faites: { batir: 1 }, quitte: true }, m);
    expect(autre).toMatchObject({ partie: debut.id, faites: {} });
    expect(autre.quitte).toBeUndefined();
  });
});
