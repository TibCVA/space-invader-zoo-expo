import { describe, expect, it } from 'vitest';
import { MAP_COLS, MAP_ROWS, TERRAINS } from '../types.js';
import { champDeMarche, computePath, invalidatePathCache, pathDayCount, pathDays } from './pathfinding.js';
import { stepCost } from './movement.js';
import { areAdjacent } from './util.js';
import { heroOf, newGame } from './test-helpers.js';

describe('A* hiérarchique', () => {
  it('la carte de travail a bien les dimensions du brief', () => {
    const { world } = newGame(11);
    expect(world.cols).toBe(MAP_COLS);
    expect(world.rows).toBe(MAP_ROWS);
    expect(world.terrain.length).toBe(MAP_COLS * MAP_ROWS);
  });

  it('produit un chemin contigu dont les coûts correspondent au terrain', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];
    const target = { col: hero.at.col + 12, row: hero.at.row + 18 };

    const route = computePath(world, state, hero, target);
    expect(route).not.toBeNull();
    if (!route) return;

    expect(route.path.length).toBeGreaterThan(0);
    expect(route.costs.length).toBe(route.path.length);
    expect(route.path[route.path.length - 1]).toEqual(target);

    let previous = hero.at;
    for (let i = 0; i < route.path.length; i++) {
      expect(areAdjacent(previous, route.path[i])).toBe(true);
      expect(route.costs[i]).toBeGreaterThan(0);
      expect(Number.isInteger(route.costs[i])).toBe(true);
      expect(route.costs[i]).toBe(stepCost(world, state, previous, route.path[i], []));
      previous = route.path[i];
    }
  });

  /*
   * « Une place gardée ne se traverse pas » — la règle de HMM3, et l'invariant
   * qui a fait passer les parties de deux conquêtes sur vingt à dix-huit.
   *
   * Tant que l'entrée d'un lieu gardé restait franchissable pour le TRANSIT, un
   * héros qui longeait une voie posait le pied sur un poste de garde en allant
   * ailleurs et se retrouvait en combat. Mesuré sur une partie qui s'endormait :
   * soixante-quatre combats livrés, ZÉRO gagné, héros resté au niveau 2 après
   * quatre cent cinquante jours. L'IA ne jugeait pas mal ses combats : elle ne
   * les choisissait pas.
   *
   * Le test parcourt de vrais trajets longs sur la vraie carte du Forez et exige
   * qu'aucun pas intermédiaire ne tombe sur l'entrée d'un lieu gardé. Le dernier
   * pas, lui, a le droit : c'est ainsi qu'on désigne un col à forcer.
   */
  it('ne traverse jamais une place gardée, sauf pour y aller', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];

    /* Les entrées gardées de la carte, en index de case. */
    const gardees = new Set<number>();
    for (const template of world.objects) {
      const vif = state.objects[template.uid] ?? template;
      if (!vif.guard || vif.guard.length === 0) continue;
      gardees.add(vif.entrance.row * world.cols + vif.entrance.col);
    }
    expect(gardees.size, 'la carte doit bien porter des lieux gardés').toBeGreaterThan(40);

    /* Quatre buts éloignés, dans quatre directions : de quoi traverser la carte
       et croiser beaucoup de postes. */
    const buts = [
      state.towns['T_renaudie'].at,
      state.towns['T_cervieres'].at,
      state.towns['T_viscomtat'].at,
      state.towns['T_noiretable'].at,
    ];
    let pasExamines = 0;
    for (const but of buts) {
      const route = computePath(world, state, hero, but);
      expect(route, `${String(but.col)},${String(but.row)}`).not.toBeNull();
      if (!route) continue;
      for (let i = 0; i < route.path.length - 1; i++) {
        const c = route.path[i];
        const idx = c.row * world.cols + c.col;
        expect(
          gardees.has(idx),
          `pas ${String(i)} du trajet vers ${String(but.col)},${String(but.row)} : ` +
            `case gardée en ${String(c.col)},${String(c.row)}`,
        ).toBe(false);
        pasExamines++;
      }
    }
    /* Sans ce compte, un trajet vide rendrait le test vert sans rien vérifier. */
    expect(pasExamines).toBeGreaterThan(200);
  });

  it('mène tout de même à une place gardée quand c’est le but', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];
    /* Le lieu gardé le plus proche du départ : on doit pouvoir le désigner,
       sinon aucun col ne s'ouvrirait jamais. */
    let cible: { col: number; row: number } | null = null;
    let meilleure = Number.POSITIVE_INFINITY;
    for (const template of world.objects) {
      const vif = state.objects[template.uid] ?? template;
      if (!vif.guard || vif.guard.length === 0) continue;
      const d =
        Math.abs(vif.entrance.col - hero.at.col) + Math.abs(vif.entrance.row - hero.at.row);
      if (d > 0 && d < meilleure) {
        meilleure = d;
        cible = { col: vif.entrance.col, row: vif.entrance.row };
      }
    }
    expect(cible).not.toBeNull();
    if (!cible) return;
    const route = computePath(world, state, hero, cible);
    expect(route, `place gardée en ${String(cible.col)},${String(cible.row)}`).not.toBeNull();
    expect(route?.path[route.path.length - 1]).toEqual(cible);
  });

  it('calcule un trajet long (Arconsat → La Renaudie) en moins de 150 ms', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];
    // Arconsat (117, 25) → La Renaudie (132, 378) : la plus longue diagonale utile.
    const target = state.towns['T_renaudie'].at;

    // Chauffe : construction du graphe de blocs et de la table de coûts.
    computePath(world, state, hero, { col: hero.at.col + 3, row: hero.at.row + 3 });

    const samples: number[] = [];
    for (let i = 0; i < 5; i++) {
      invalidatePathCache();
      const start = performance.now();
      const route = computePath(world, state, hero, target);
      samples.push(performance.now() - start);
      expect(route).not.toBeNull();
      /* Le trajet traverse la carte du nord au sud : sa longueur se compte en
         cases et suit donc la hauteur de la grille, passée de 416 à 184. */
      expect(route?.path.length).toBeGreaterThan(MAP_ROWS - 40);
    }
    const median = samples.slice().sort((a, b) => a - b)[2];
    console.log("[perf] trajet Arconsat→La Renaudie :", samples.map((s) => s.toFixed(1)).join(" / "), "ms");
    // Trace utile si la machine d'intégration est lente.
    expect(median, `médiane mesurée : ${median.toFixed(1)} ms`).toBeLessThan(150);
  });

  it('retourne null pour une destination infranchissable ou hors carte', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];

    expect(computePath(world, state, hero, { col: -1, row: 10 })).toBeNull();
    expect(computePath(world, state, hero, { col: MAP_COLS, row: 10 })).toBeNull();

    // Une case d'eau sans pont n'est jamais atteignable.
    let water = -1;
    for (let i = 0; i < world.terrain.length; i++) {
      if (world.terrain[i] === 7 && (world.flags[i] & 4) === 0) {
        water = i;
        break;
      }
    }
    expect(water).toBeGreaterThanOrEqual(0);
    const at = { col: water % world.cols, row: Math.floor(water / world.cols) };
    expect(computePath(world, state, hero, at)).toBeNull();
  });

  it('un chemin vers soi-même est vide', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];
    expect(computePath(world, state, hero, hero.at)).toEqual({ path: [], costs: [] });
  });

  it('deux cartes dans un même processus ne se prêtent pas leurs trajets', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];
    const but = { col: hero.at.col + 12, row: hero.at.row + 18 };
    /* La même partie dans un pays tout en rochers : même héros, même départ, même but, autre prix. */
    const rocheux = { ...world, terrain: world.terrain.map((t) => (TERRAINS[t] === 'eau' ? t : TERRAINS.indexOf('rocher'))) };
    const seul = (w: typeof world) => {
      invalidatePathCache();
      return computePath(w, state, hero, but);
    };
    const [ici, la] = [seul(world), seul(rocheux)];
    expect(la).not.toEqual(ici);
    for (let i = 0; i < 2; i++) {
      expect(computePath(world, state, hero, but)).toEqual(ici);
      expect(computePath(rocheux, state, hero, but)).toEqual(la);
    }
  });

  it('le champ de marche donne à chaque case le prix de sa meilleure voisine, plus le pas', () => {
    const { state, world } = newGame(11);
    const hero = state.heroes[heroOf(state, 'P1')];
    /* Ni lieu, ni cité, ni autre héros : il ne reste que le terrain, dont on connaît le prix. */
    const nu = { ...world, objects: [] };
    state.heroes = { [hero.uid]: hero };
    state.towns = {};
    const champ = champDeMarche(nu, state, hero);
    const { cols, rows } = nu;
    let atteintes = 0;
    for (let i = 0; i < champ.length; i++) {
      const [col, row] = [i % cols, Math.floor(i / cols)];
      let meilleur = -1;
      for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) {
        for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c++) {
          const voisin = champ[r * cols + c];
          if ((c === col && r === row) || voisin < 0) continue;
          const total = voisin + stepCost(nu, state, { col: c, row: r }, { col, row }, []);
          if (meilleur < 0 || total < meilleur) meilleur = total;
        }
      }
      if (champ[i] >= 0) atteintes++;
      if (col === hero.at.col && row === hero.at.row) expect(champ[i]).toBe(0);
      else expect(champ[i]).toBe(meilleur > 1e9 ? -1 : meilleur);
    }
    expect(atteintes).toBeGreaterThan(champ.length / 2);
  });
});

describe('pathDays', () => {
  it('découpe le chemin en journées de marche', () => {
    const costs = [100, 100, 100, 100, 100];
    expect(pathDays(costs, 250, 300)).toEqual([0, 0, 1, 1, 1]);
    expect(pathDayCount(costs, 250, 300)).toBe(2);
  });

  it('tout tient dans la journée si les points suffisent', () => {
    expect(pathDays([70, 70, 70], 1800, 1800)).toEqual([0, 0, 0]);
  });

  it('un héros sans point de marche part demain', () => {
    expect(pathDays([100, 100], 0, 1800)).toEqual([1, 1]);
  });

  it('un pas plus coûteux qu’une journée entière ne boucle pas', () => {
    expect(pathDays([5000, 100], 100, 1800)).toEqual([1, 2]);
  });

  it('un chemin vide ne consomme aucune journée', () => {
    expect(pathDays([], 1800, 1800)).toEqual([]);
    expect(pathDayCount([], 1800, 1800)).toBe(0);
  });
});
