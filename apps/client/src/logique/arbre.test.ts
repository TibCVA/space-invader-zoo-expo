/** L'arbre des créatures dit-il vrai ? Rien n'est recopié : tout se compare au moteur, sur les trois factions. */
import { describe, expect, it } from 'vitest';
import { BUILDINGS, CREATURES, FACTIONS } from '@auvergne/content';
import { applyCommand, canBuild, createGame, creatureDef, upgradesOf, weeklyGrowth, type FactionId, type GameState, type TownState } from '@auvergne/engine';
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld } from '@auvergne/map';
import { offresRecrues } from '../screens/cite-offres.js';
import { setupDemo } from '../state/demo.js';
import { arbreDe, ecarts, environ, gainEnBref, manquants, valeurs } from './arbre.js';

bootstrapEngine();
const setup = setupDemo();
const monde = buildWorld(setup.seed);
const partie = createGame(setup, monde);
const FACTIONS_JOUEES = Object.keys(FACTIONS) as FactionId[];

/** La cité de P1, rebâtie pour la faction voulue. */
function cite(faction: FactionId, built: string[] = [`${faction}_demeure_1`, `${faction}_demeure_2`, 'taverne']): { g: GameState; t: TownState } {
  const g = structuredClone(partie);
  const t = Object.values(g.towns).find((x) => x.owner === 'P1')!;
  Object.assign(t, { faction, built, builtThisTurn: false, available: Object.fromEntries(built.flatMap((b) => BUILDINGS[b]!.grants.flatMap((x) => (x.kind === 'dwelling' ? [[x.creature, x.growth]] : [])))) });
  Object.assign(g.players.P1!.resources, { ecus: 99999, bois: 99, granit: 99, fer: 99, sel: 99, essence: 99, filDor: 99 });
  return { g, t };
}

describe.each(FACTIONS_JOUEES)('l’arbre des créatures, %s', (faction) => {
  it('compte sept rangs, du plus faible au plus fort, base puis améliorée', () => {
    const { g, t } = cite(faction);
    const l = arbreDe(g, t);
    expect(l.map((b) => b.rang)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const v = valeurs(l, g);
    const forces = l.map((b) => v.get(b.base)!.autant);
    expect([...forces].sort((a, b) => a - b)).toEqual(forces);
    expect(forces[0]).toBe(1);
    for (const b of l) {
      expect(CREATURES[b.evoluee]!.upgradeOf).toBe(b.base);
      expect(v.get(b.evoluee)!.part, b.evoluee).toBeGreaterThan(v.get(b.base)!.part);
      expect(v.get(b.evoluee)!.part).toBeLessThanOrEqual(1);
    }
    /* tout ce que la cité peut recruter a sa branche */
    for (const o of offresRecrues(g, t)) expect(l.some((b) => b.base === o.id || b.evoluee === o.id), o.id).toBe(true);
  });

  it('dit l’état de chaque ouvrage comme le moteur, et le chemin annoncé mène au bout', () => {
    const { g, t } = cite(faction);
    for (const b of arbreDe(g, t)) for (const x of [b.demeure, b.amelioration]) {
      expect(x.etat === 'debout', x.id).toBe(t.built.includes(x.id));
      expect(x.etat === 'pret', x.id).toBe(canBuild(g, t, x.id).ok);
    }
    /* du premier rang au dernier, un ouvrage par jour, dans l'ordre annoncé */
    const dernier = arbreDe(g, t)[6]!;
    for (const id of [...manquants(dernier.amelioration.id, t.built), dernier.amelioration.id]) {
      expect(canBuild(g, t, id), id).toEqual({ ok: true });
      t.built.push(id);
    }
    expect(upgradesOf(t).get(dernier.base)).toBe(dernier.evoluee);
  });

  it('annonce les recrues du lundi, demeure debout ou non', () => {
    const { g, t } = cite(faction);
    const [un, , , quatre] = arbreDe(g, t);
    expect(un!.semaine).toBe(weeklyGrowth(t, 10000)[un!.base]);
    expect(quatre!.semaine).toBe(weeklyGrowth({ ...t, built: [...t.built, quatre!.demeure.id] }, 10000)[quatre!.base]);
  });

  it('sait pourquoi on ne bâtit pas : la bourse, la journée, un autre ouvrage', () => {
    const { g, t } = cite(faction);
    const etat = (rang: number): string => arbreDe(g, t)[rang - 1]!.demeure.etat;
    expect([etat(1), etat(3), etat(7)]).toEqual(['debout', 'pret', 'apres']);
    g.players.P1!.resources.ecus = 0;
    expect(etat(3)).toBe('cher');
    t.builtThisTurn = true;
    expect(etat(3)).toBe('demain');
  });

  it('chiffre l’évolution d’après les fiches', () => {
    const { g, t } = cite(faction);
    for (const b of arbreDe(g, t)) {
      const [x, y] = [creatureDef(b.base, g), creatureDef(b.evoluee, g)];
      const l = ecarts(b.base, b.evoluee, g);
      expect(l.some((e) => e.pouvoir), `${y.name} a un tour de plus`).toBe(true);
      expect(l.map((e) => e.texte)).toContain(`+${y.hp - x.hp} vie`);
      expect(gainEnBref(l)).toContain(`+${y.hp - x.hp} vie`);
      expect(gainEnBref(l).split(', ').length).toBeLessThanOrEqual(4);
    }
  });
});

it('le double tir se dit d’un tireur, le double coup des autres', () => {
  const { g } = cite('granit');
  expect(gainEnBref(ecarts('granit_t3', 'granit_t3_up', g))).toMatch(/^tire deux fois/);
  expect(gainEnBref(ecarts('ermitage_t3', 'ermitage_t3_up', g))).toMatch(/^frappe deux fois/);
});

it('un tour déjà connu se compte en plus, et un coup plus léger s’avoue', () => {
  const { g } = cite('granit');
  expect(ecarts('granit_t4', 'granit_t4_up', g).map((e) => e.texte)).toContain('+1 de moral pour tous');
  expect(ecarts('granit_t3', 'granit_t3_up', g).at(-1)!.texte).toMatch(/plus légers/);
});

it('arrondit comme on parle', () => {
  expect([1.64, 12.6, 176.2].map(environ)).toEqual(['1,6', '13', '180']);
});

it('bâtir la demeure proposée livre aussitôt ses recrues', () => {
  const { g, t } = cite('granit');
  g.activePlayer = 'P1';
  const b = arbreDe(g, t)[2]!;
  const r = applyCommand(g, { type: 'BuildInTown', town: t.uid, building: b.demeure.id }, monde);
  expect(r.ok).toBe(true);
  if (r.ok) expect(offresRecrues(r.state, r.state.towns[t.uid]!).find((o) => o.id === b.base)?.disponibles).toBe(CREATURES[b.base]!.growth);
});
