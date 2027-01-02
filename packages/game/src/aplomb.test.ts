/** « Des héros coincés que l'on ne peut pas attaquer » : un héros debout se tient toujours là où l'on marche, seul sur sa case, hors des murs. */
import { beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, bumpPathRevision, computePath, createGame, isFootprintBlocked, type GameState, type HeroInstance, type MapCoord, type WorldMap } from '@auvergne/engine';
import { START_SETS, buildWorld } from '@auvergne/map';
import { bootstrapEngine } from './index.js';

let monde: WorldMap;
let base: GameState;
beforeAll(() => {
  bootstrapEngine();
  monde = buildWorld(7);
  const [a, b] = START_SETS[2][0]!;
  base = createGame({ seed: 7, mapVersion: 'x', contentVersion: 'x', duration: 'standard', victory: 'derniere_banniere', players: [{ id: 'P1', name: 'A', faction: 'granit', kind: 'humain', start: a!, hero: 'thibaut' }, { id: 'P2', name: 'B', faction: 'ermitage', kind: 'humain', start: b!, hero: 'agathe' }] } as never, monde);
  for (const o of Object.values(base.objects)) delete o.guard;
  for (const p of Object.values(base.players)) p!.fog.fill(2);
});
const de = (g: GameState, p: string): HeroInstance => Object.values(g.heroes).find((h) => h.owner === p)!;
const ajouter = (g: GameState, h: HeroInstance, uid: string, at: MapCoord): HeroInstance => {
  const n = { ...structuredClone(h), uid, at: { ...at }, inTown: null };
  g.heroes[uid] = n;
  g.players[h.owner]!.heroes.push(uid);
  return n;
};
/** Passe les tours jusqu'au prochain matin de P1. */
const auMatin = (g: GameState): GameState => {
  let x = g;
  const jour = g.turn;
  for (let k = 0; k < 6 && !(x.turn > jour && x.activePlayer === 'P1'); k++) x = applyCommand(x, { type: 'EndTurn' }, monde).state;
  return x;
};
const attaquables = (g: GameState): void => {
  bumpPathRevision();
  const debout = Object.values(g.heroes).filter((h) => h.downUntilTurn <= g.turn);
  for (const h of debout) {
    expect(isFootprintBlocked(g, monde, h.at), `${h.uid} dans un mur`).toBe(false);
    expect(debout.filter((x) => x.at.col === h.at.col && x.at.row === h.at.row), `${h.uid} à deux sur sa case`).toHaveLength(1);
    const ennemi = debout.find((x) => x.owner !== h.owner)!;
    expect(computePath(monde, g, ennemi, h.at), `aucun chemin jusqu'à ${h.uid}`).not.toBeNull();
  }
};

describe('un héros debout peut toujours être attaqué', () => {
  it.each([2, 3, 4])('%i héros battus et une seule chambre : les autres attendent dehors, pas dans les murs', (combien) => {
    const g = structuredClone(base);
    const h = de(g, 'P2');
    const loin = { ...h.at };
    const tous = [h, ...Array.from({ length: combien - 1 }, (_, k) => ajouter(g, h, `Z${k}`, loin))];
    for (const x of tous) {
      x.inTown = null;
      x.downUntilTurn = g.turn + 1;
      x.army = x.army.map(() => null);
    }
    for (const t of Object.values(g.towns)) if (t.visitingHero === h.uid) t.visitingHero = null;
    attaquables(auMatin(g));
  });

  it('une partie commencée où l’un d’eux est déjà muré se répare au matin', () => {
    const g = structuredClone(base);
    const h = de(g, 'P2');
    const t = Object.values(g.towns).find((x) => x.owner === 'P2')!;
    const mur = monde.objects.find((o) => o.entrance.col === t.at.col && o.entrance.row === t.at.row)!.footprint.find((c) => isFootprintBlocked(g, monde, c))!;
    const coince = ajouter(g, h, 'MURE', mur);
    bumpPathRevision();
    expect(computePath(monde, g, de(g, 'P1'), coince.at)).toBeNull();
    const x = auMatin(g);
    expect(x.heroes.MURE!.at).not.toEqual(mur);
    attaquables(x);
  });

  it.each(['AVANT', 'ZAPRES'])('le vainqueur qui campe sur place ne bouge pas quand le vaincu (%s) rentre chez lui', (nom) => {
    const g = structuredClone(base);
    const v = de(g, 'P1');
    const chemin = computePath(monde, g, v, { col: v.at.col, row: v.at.row + 2 }) ?? computePath(monde, g, v, { col: v.at.col + 2, row: v.at.row + 1 });
    for (const t of Object.values(g.towns)) if (t.visitingHero === v.uid) t.visitingHero = null;
    v.inTown = null;
    /* en rase campagne, à deux pas de chez lui */
    v.at = { ...chemin!.path[chemin!.path.length - 1]! };
    const battu = ajouter(g, de(g, 'P2'), nom, v.at);
    battu.downUntilTurn = g.turn + 1;
    battu.army = battu.army.map(() => null);
    const x = auMatin(g);
    expect(x.heroes[v.uid]!.at).toEqual(v.at);
    expect(x.heroes[nom]!.at).not.toEqual(v.at);
    attaquables(x);
  });

  it('une formule ne pose personne dans un mur, sur une porte ni sur quelqu’un, et ne coûte alors rien', () => {
    const g = structuredClone(base);
    const h = de(g, 'P1');
    Object.assign(h, { spells: ['racines_7'], mana: 200, manaMax: 200, level: 20 });
    const t = Object.values(g.towns).find((x) => x.owner === 'P2')!;
    h.at = { col: t.at.col, row: t.at.row + 2 };
    h.inTown = null;
    const mur = monde.objects.find((o) => o.entrance.col === t.at.col && o.entrance.row === t.at.row)!.footprint.find((c) => isFootprintBlocked(g, monde, c))!;
    for (const la of [mur, t.at, ajouter(g, de(g, 'P2'), 'DEHORS', { col: h.at.col + 1, row: h.at.row }).at]) {
      const r = applyCommand(g, { type: 'CastAdventureSpell', hero: h.uid, spell: 'racines_7', target: la }, monde);
      expect(r.state.heroes[h.uid]).toMatchObject({ at: h.at, mana: 200 });
    }
  });

  it('le maître des lieux posté devant sa propre porte ne la bouche pas : le battre, c’est prendre la cité', () => {
    const g = structuredClone(base);
    const [a, b] = [de(g, 'P1'), de(g, 'P2')];
    const t = Object.values(g.towns).find((x) => x.owner === 'P2')!;
    g.turn = 60;
    t.visitingHero = null;
    Object.assign(b, { inTown: null, at: { ...t.at }, army: b.army.map((_, i) => (i ? null : { creature: 'granit_t1', count: 1 })) });
    Object.assign(a, { inTown: null, at: { col: t.at.col, row: t.at.row + 2 }, movement: 9000 });
    const r = applyCommand(g, { type: 'MoveHero', hero: a.uid, to: t.at }, monde);
    expect(r.state.combat?.defender).toMatchObject({ town: t.uid, hero: b.uid });
  });

  it('deux héros sur la même case : l’un fait un pas de côté', () => {
    const g = structuredClone(base);
    const a = de(g, 'P1');
    a.inTown = null;
    for (const t of Object.values(g.towns)) if (t.visitingHero === a.uid) t.visitingHero = null;
    a.at = { col: a.at.col, row: a.at.row + 2 };
    de(g, 'P2').inTown = null;
    for (const t of Object.values(g.towns)) if (t.visitingHero === de(g, 'P2').uid) t.visitingHero = null;
    de(g, 'P2').at = { ...a.at };
    attaquables(auMatin(g));
  });
});
