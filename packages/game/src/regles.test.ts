/** Les règles que l'audit avait trouvées en défaut, chacune rejouée par les ordres d'un joueur. */
import { beforeAll, describe, expect, it } from 'vitest';
import { START_SETS, buildWorld } from '@auvergne/map';
import { BUILDINGS, HEROES, SPELLS, WEEK_EVENTS } from '@auvergne/content';
import {
  HERO_RECALL_COST, activeEffects, applyCommand, armyPower, campDeCombat, computePath, coutDuSort, createGame, effetsDeBataille, effetsDeSemaine, playerIncomeOf, rencontreDef, setLedgerString, startCombat,
  type Command, type CommandResult, type GameState, type HeroInstance, type MapCoord, type MapObject, type TownState, type WorldMap,
} from '@auvergne/engine';
import { bootstrapEngine } from './index.js';

let monde: WorldMap;
let base: GameState;
beforeAll(() => {
  bootstrapEngine();
  monde = buildWorld(7);
  const [a, b] = START_SETS[2][0]!;
  base = createGame({ seed: 7, mapVersion: 'x', contentVersion: 'x', duration: 'standard', victory: 'derniere_banniere', players: [{ id: 'P1', name: 'Thibaut', faction: 'granit', kind: 'humain', start: a!, hero: 'thibaut' }, { id: 'P2', name: 'Agathe', faction: 'ermitage', kind: 'humain', start: b!, hero: 'agathe' }] } as never, monde);
  /* La Trêve de Dieu interdit les capitales les premiers jours : on joue ces scènes plus tard. */
  base.turn = 40;
});

const RICHE = { ecus: 60000, bois: 60, granit: 60, fer: 60, sel: 60, essence: 60, filDor: 60 };
const neuve = (): GameState => {
  const g = structuredClone(base);
  g.players['P1']!.resources = { ...RICHE };
  return g;
};
const heros = (g: GameState, p = 'P1'): HeroInstance => Object.values(g.heroes).find((h) => h.owner === p)!;
const cite = (g: GameState, p: string | null): TownState => Object.values(g.towns).find((t) => t.owner === p && t.isCapital)!;
const joue = (g: GameState, c: Command): CommandResult => {
  const r = applyCommand(g, c, monde);
  expect(r.ok, `${c.type} : ${r.error}`).toBe(true);
  return r;
};
/** Pose le héros à deux pas d'une case, puis l'y fait entrer comme le ferait un joueur. */
function entrer(g: GameState, h: HeroInstance, but: MapCoord): CommandResult {
  for (let r = 1; r <= 3; r++)
    for (let dc = -r; dc <= r; dc++)
      for (let dr = -r; dr <= r; dr++) {
        const at = { col: but.col + dc, row: but.row + dr };
        if (Object.values(g.objects).some((o) => o.footprint.some((f) => f.col === at.col && f.row === at.row) || (o.entrance.col === at.col && o.entrance.row === at.row))) continue;
        if (Object.values(g.towns).some((t) => t.at.col === at.col && t.at.row === at.row)) continue;
        const essai = structuredClone(g);
        const x = essai.heroes[h.uid]!;
        if (x.inTown) essai.towns[x.inTown]!.visitingHero = null;
        Object.assign(x, { at, inTown: null, movement: 9000, movementMax: 9000 });
        const chemin = computePath(monde, essai, x, but);
        if (!chemin || chemin.path.length !== 1) continue;
        return joue(essai, { type: 'MoveHero', hero: h.uid, to: but });
      }
  throw new Error('aucune case voisine libre');
}
const armee = (h: HeroInstance, n: number, creature = 'granit_t7'): void => {
  h.army = [{ creature, count: n }, null, null, null, null, null, null];
};
const effectif = (a: readonly ({ count: number } | null)[]): number => a.reduce((s, p) => s + (p?.count ?? 0), 0);
const lieu = (g: GameState, ok: (o: MapObject) => boolean): MapObject => Object.values(g.objects).find(ok)!;

describe('la porte des cités', () => {
  it('un héros qui sort libère sa chambre : la cité recrute de nouveau pour sa garnison', () => {
    const g = neuve();
    const t = cite(g, 'P1');
    const dedans = entrer(g, heros(g), t.at).state;
    expect(dedans.towns[t.uid]!.visitingHero).toBe(heros(g).uid);
    const h = dedans.heroes[heros(g).uid]!;
    const voisin = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([c, r]) => ({ col: t.at.col + c!, row: t.at.row + r! })).find((c) => (computePath(monde, dedans, h, c)?.path.length ?? 0) === 1)!;
    const dehors = joue(dedans, { type: 'MoveHero', hero: h.uid, to: voisin }).state;
    expect(dehors.towns[t.uid]!.visitingHero).toBeNull();
    dehors.players['P1']!.tavernOffers = ['georges'];
    joue(dehors, { type: 'HireHero', town: t.uid, hero: 'georges' });
  });

  it('un village neutre a sa garde dans ses murs, et se défend', () => {
    const g = neuve();
    const villages = Object.values(g.towns).filter((t) => !t.owner && !t.isCapital);
    expect(villages.length).toBeGreaterThanOrEqual(4);
    for (const v of villages) expect(armyPower(v.garrison), v.name).toBeGreaterThan(0);
    armee(heros(g), 1, 'granit_t1');
    const r = entrer(g, heros(g), villages[0]!.at);
    expect(r.state.combat).toBeTruthy();
    expect(r.state.towns[villages[0]!.uid]!.owner).toBeNull();
  });

  it('un héros défend sa cité derrière ses murs, garnison comprise, et la place change de mains vidée', () => {
    const g = neuve();
    const t = cite(g, 'P2');
    const d = heros(g, 'P2');
    t.built.push('palissade', 'rempart');
    t.garrison[0] = { creature: 'ermitage_t2', count: 5 };
    armee(d, 3, 'ermitage_t1');
    const chezElle = entrer({ ...g, activePlayer: 'P2' }, d, t.at).state;
    chezElle.activePlayer = 'P1';
    armee(chezElle.heroes[heros(g).uid]!, 60);
    const siege = entrer(chezElle, chezElle.heroes[heros(g).uid]!, t.at).state;
    expect(siege.combat!.siege).toBe(true);
    expect(siege.combat!.obstacles.length).toBeGreaterThan(5);
    expect(siege.combat!.units.filter((u) => u.side === 1 && u.count > 0).map((u) => u.creature).sort()).toEqual(['ermitage_t1', 'ermitage_t2']);
    const apres = joue(siege, { type: 'AutoResolveCombat' }).state;
    const prise = apres.towns[t.uid]!;
    expect(prise.owner).toBe('P1');
    expect(effectif(prise.garrison)).toBe(0);
    expect(prise.visitingHero).toBe(heros(g).uid);
    expect(apres.heroes[heros(g).uid]!.inTown).toBe(t.uid);
  });

  it('sans palissade on se bat devant les portes ; avec le château, les murs tiennent mieux', () => {
    const monter = (ouvrages: string[]): { siege: boolean; pv: number } => {
      const g = neuve();
      const t = cite(g, 'P2');
      t.built = t.built.filter((b) => !['palissade', 'rempart', 'citadelle', 'chateau'].includes(b)).concat(ouvrages);
      t.garrison[0] = { creature: 'ermitage_t1', count: 5 };
      heros(g, 'P2').at = { col: 1, row: 1 };
      armee(heros(g), 60);
      const c = entrer(g, heros(g), t.at).state.combat!;
      return { siege: c.siege, pv: c.obstacles.reduce((s, o) => s + (o.hp ?? 0), 0) };
    };
    expect(monter([])).toEqual({ siege: false, pv: expect.any(Number) });
    const bois = monter(['palissade']);
    const pierre = monter(['palissade', 'rempart', 'citadelle', 'chateau']);
    expect(bois.siege).toBe(true);
    expect(pierre.pv).toBeGreaterThan(bois.pv);
  });
});

describe('la guilde enseigne', () => {
  it('bâtir un cercle garnit la guilde, et le visiteur recopie', () => {
    const g = neuve();
    const t = cite(g, 'P1');
    const dedans = entrer(g, heros(g), t.at).state;
    const guilde = Object.values(BUILDINGS).find((b) => b.grants.some((x) => x.kind === 'mage_guild' && x.level === 1))!;
    dedans.towns[t.uid]!.built.push(...guilde.requires);
    const r = joue(dedans, { type: 'BuildInTown', town: t.uid, building: guilde.id }).state;
    expect(r.towns[t.uid]!.spells.length).toBeGreaterThanOrEqual(3);
    for (const s of r.towns[t.uid]!.spells) {
      expect(SPELLS[s]!.level).toBe(1);
      expect(r.heroes[heros(g).uid]!.spells).toContain(s);
    }
  });
});

describe('ce qui est annoncé est tenu', () => {
  it('chaque semaine spéciale change vraiment quelque chose', () => {
    const portes = new Set(['growth_bp', 'neutral_growth_bp', 'unrest', 'resource_gift', 'shrine_bonus']);
    for (const w of Object.values(WEEK_EVENTS)) {
      const attendus = w.effects.filter((e) => !portes.has(e.kind));
      if (!attendus.length) continue;
      const g = neuve();
      setLedgerString(g, 'semaine.cle', w.key);
      expect(effetsDeSemaine(g).length, w.key).toBe(attendus.length);
      expect(activeEffects(g, heros(g))).toEqual(expect.arrayContaining(effetsDeSemaine(g)));
      expect(campDeCombat(heros(g), undefined, effetsDeBataille(g, heros(g)))).toBeTruthy();
    }
  });

  it('un même héros additionne ses bonus de revenu', () => {
    const g = neuve();
    heros(g).skills = [];
    const nu = playerIncomeOf(g, 'P1').ecus!;
    heros(g).skills = [{ skill: 'intendance', rank: 1 }];
    const un = playerIncomeOf(g, 'P1').ecus!;
    setLedgerString(g, 'semaine.cle', Object.values(WEEK_EVENTS).find((w) => w.effects.some((e) => e.kind === 'income_bp' && Number(e.bp) > 10000))!.key);
    expect(un).toBeGreaterThan(nu);
    expect(playerIncomeOf(g, 'P1').ecus!).toBeGreaterThan(un);
  });

  it('Mathilde et Alice paient leurs sorts au prix de leur spécialité, au combat aussi', () => {
    for (const id of ['mathilde', 'alice'] as const) {
      const spec = HEROES[id]!.specialty;
      const s = Object.values(SPELLS).find((x) => (spec.kind === 'school' && x.school === spec.school) || (spec.kind === 'spell' && x.id === spec.spell))!;
      const prix = coutDuSort(spec, s);
      expect(prix, id).toBeLessThan(s.cost);
    }
  });

  it('un sort de tout le champ bénit les siens, pas ceux d’en face', () => {
    const g = neuve();
    const h = heros(g);
    const sort = Object.values(SPELLS).find((s) => s.target === 'battlefield' && s.effects.some((e) => e.kind === 'buff'))!;
    h.spells = [sort.id];
    h.mana = 99;
    const c = startCombat(g, { attacker: { player: 'P1', hero: h.uid, army: [{ creature: 'granit_t3', count: 20 }] }, defender: { player: 'P2', hero: null, army: [{ creature: 'ermitage_t1', count: 200 }], town: null }, terrain: 'plaine', region: 'plaine', siege: false } as never);
    g.combat = c;
    g.phase = 'combat';
    c.activeIndex = c.order.findIndex((u) => c.units.find((x) => x.uid === u)!.side === 0);
    const r = joue(g, { type: 'CombatAction', action: { kind: 'cast', spell: sort.id } }).state;
    const benits = r.combat!.units.filter((u) => u.effects.some((e) => e.source === sort.name));
    expect(benits.length).toBeGreaterThan(0);
    expect(benits.every((u) => u.side === 0)).toBe(true);
  });
});

describe('on demande avant de prendre', () => {
  it('chaque lieu payant annonce son prix, ne prend rien à qui passe son chemin, et tient parole sinon', () => {
    for (const kind of ['ecole', 'cartographe', 'marche_noir', 'demeure'] as const) {
      const g = neuve();
      const o = lieu(g, (x) => x.kind === kind && (kind !== 'ecole' || (x.data.prix as number | undefined) !== 0));
      delete o.guard;
      if (kind === 'demeure') o.data.stock = 6;
      const r = entrer(g, heros(g), o.entrance);
      const h = r.state.heroes[heros(g).uid]!;
      expect(h.rencontre, kind).toBe(`lieu:${o.uid}`);
      expect(r.state.players['P1']!.resources).toEqual(RICHE);
      const scene = rencontreDef(h.rencontre!, r.state, h)!;
      expect(scene.choix[0]!.prix).toBeTruthy();
      const non = joue(r.state, { type: 'AnswerEncounter', hero: h.uid, choice: scene.choix.length - 1 }).state;
      expect(non.players['P1']!.resources).toEqual(RICHE);
      const oui = joue(r.state, { type: 'AnswerEncounter', hero: h.uid, choice: 0 }).state;
      expect(oui.players['P1']!.resources.ecus).toBe(RICHE.ecus - scene.choix[0]!.prix!.ecus!);
      expect(oui.heroes[h.uid]!.rencontre).toBeUndefined();
      if (kind === 'demeure') {
        expect(effectif(oui.heroes[h.uid]!.army)).toBe(effectif(h.army) + 6);
        const moitie = joue(r.state, { type: 'AnswerEncounter', hero: h.uid, choice: 1 }).state;
        expect(effectif(moitie.heroes[h.uid]!.army)).toBe(effectif(h.army) + 3);
      }
      /* Refuser n'est pas fermer : on peut redemander. */
      expect(joue(non, { type: 'HeroInteract', hero: h.uid, object: o.uid }).state.heroes[h.uid]!.rencontre).toBe(`lieu:${o.uid}`);
    }
  });

  it('le cartographe ne vend rien à qui connaît déjà le pays', () => {
    const g = neuve();
    g.players['P1']!.fog.fill(2);
    const r = entrer(g, heros(g), lieu(g, (x) => x.kind === 'cartographe').entrance).state;
    expect(r.heroes[heros(g).uid]!.rencontre).toBeUndefined();
    expect(r.players['P1']!.resources.ecus).toBe(RICHE.ecus);
  });

  it('une compagnie peut se rallier : on l’accueille, ou on la combat, mais on ne passe pas sous son nez', () => {
    let vu = 0;
    for (let i = 0; i < 40 && vu < 2; i++) {
      const g = neuve();
      const h = heros(g);
      h.skills = [{ skill: 'diplomatie', rank: 3 }];
      armee(h, 80);
      const o = Object.values(g.objects).filter((x) => x.kind === 'garde' && x.guard?.length)[i % 12]!;
      g.rng.lo = (g.rng.lo + i * 104729) >>> 0;
      const r = entrer(g, h, o.entrance).state;
      const moi = r.heroes[h.uid]!;
      if (!moi.rencontre) continue;
      vu++;
      expect(r.combat).toBeNull();
      expect(applyCommand(r, { type: 'MoveHero', hero: h.uid, to: { col: moi.at.col + 1, row: moi.at.row } }, monde).ok).toBe(false);
      const oui = joue(r, { type: 'AnswerEncounter', hero: h.uid, choice: 0 }).state;
      expect(effectif(oui.heroes[h.uid]!.army)).toBeGreaterThan(80);
      expect(oui.objects[o.uid]!.guard ?? []).toEqual([]);
      expect(joue(r, { type: 'AnswerEncounter', hero: h.uid, choice: 1 }).state.combat).toBeTruthy();
    }
    expect(vu).toBe(2);
  });
});

describe('le monde reste propre', () => {
  it('une maison qui se rend emporte ses héros et libère leurs chambres', () => {
    const g = neuve();
    const t = cite(g, 'P1');
    const dedans = entrer(g, heros(g), t.at).state;
    const r = joue(dedans, { type: 'Surrender' }).state;
    expect(Object.values(r.heroes).some((h) => h.owner === 'P1')).toBe(false);
    expect(r.towns[t.uid]!.visitingHero).toBeNull();
  });

  it('dans un même pays, deux demeures n’abritent jamais la même créature', () => {
    for (const graine of [7, 20250816, 987654, 31]) {
      const m = graine === 7 ? monde : buildWorld(graine);
      const vus = new Set<string>();
      for (const o of m.objects.filter((x) => x.kind === 'demeure')) {
        const clef = `${m.region[o.at.row * m.cols + o.at.col]}:${o.data.creature}`;
        expect(vus.has(clef), `${graine} ${clef}`).toBe(false);
        vus.add(clef);
        for (const s of o.guard ?? []) expect(s.creature.split('_')[0]).toBe(String(o.data.creature).split('_')[0]);
      }
    }
  });
});

describe('le héros vaincu', () => {
  /** Une défaite telle qu'un joueur la vit : trois gueux lancés contre la cité d'en face. */
  const battu = (): { g: GameState; uid: string } => {
    const g = neuve();
    const d = cite(g, 'P2');
    d.garrison[0] = { creature: 'ermitage_t7', count: 40 };
    armee(heros(g), 1, 'granit_t1');
    const siege = entrer(g, heros(g), d.at).state;
    const apres = siege.combat ? joue(siege, { type: 'AutoResolveCombat' }).state : siege;
    expect(apres.heroes[heros(g).uid]!.downUntilTurn).toBe(g.turn + 2);
    return { g: apres, uid: heros(g).uid };
  };
  const finir = (g: GameState): GameState => {
    let x = g;
    const jour = g.turn;
    while (x.turn === jour) x = joue(x, { type: 'EndTurn' }).state;
    return x;
  };

  it('rentre à la cité deux jours plus tard, avec une escorte et de quoi marcher', () => {
    const { g, uid } = battu();
    expect(applyCommand(g, { type: 'MoveHero', hero: uid, to: cite(g, 'P1').at }, monde).ok).toBe(false);
    const demain = finir(g);
    expect(demain.heroes[uid]!.downUntilTurn).toBeGreaterThan(demain.turn);
    const h = finir(demain).heroes[uid]!;
    expect(h).toMatchObject({ downUntilTurn: 0, at: cite(g, 'P1').at, inTown: cite(g, 'P1').uid });
    expect(effectif(h.army)).toBeGreaterThan(0);
    expect(h.movement).toBeGreaterThan(1000);
  });

  it('une calèche le ramène tout de suite, et il repart dès le lendemain', () => {
    const { g, uid } = battu();
    const r = joue(g, { type: 'RecallHero', hero: uid });
    const h = r.state.heroes[uid]!;
    expect(r.state.players['P1']!.resources.ecus).toBe(g.players['P1']!.resources.ecus - HERO_RECALL_COST);
    expect(h).toMatchObject({ downUntilTurn: 0, inTown: cite(g, 'P1').uid, movement: 0 });
    expect(r.state.towns[cite(g, 'P1').uid]!.visitingHero).toBe(uid);
    expect(finir(r.state).heroes[uid]!.movement).toBeGreaterThan(1000);
    /* envoyée le lendemain, elle lui rend sa journée */
    expect(joue(finir(g), { type: 'RecallHero', hero: uid }).state.heroes[uid]!.movement).toBeGreaterThan(1000);
  });

  it('pas de calèche pour un héros debout, celui d’un autre, ou une bourse vide', () => {
    const { g, uid } = battu();
    const non = (x: GameState, hero: string): void => expect(applyCommand(x, { type: 'RecallHero', hero }, monde).ok).toBe(false);
    non(neuve(), uid);
    non(g, heros(g, 'P2').uid);
    const pauvre = structuredClone(g);
    pauvre.players['P1']!.resources.ecus = HERO_RECALL_COST - 1;
    non(pauvre, uid);
  });
});
