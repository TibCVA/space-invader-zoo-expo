/** Le même moteur joue sur toutes les cartes : les capitales, le brouillard et la marche suivent le monde reçu. */
import { beforeAll, describe, expect, it } from 'vitest';
import { applyCommand, computePath, createGame, type GameSetup, type GameState, type WorldMap } from '@auvergne/engine';
import { MAP_VERSION, START_POSITIONS, departsDe } from '@auvergne/map';
import { CARTES, construireMonde } from '@auvergne/map/versions';
import { bootstrapEngine } from './index.js';

const setup = (mapVersion: string): GameSetup => ({
  seed: 4242,
  mapVersion,
  contentVersion: '',
  duration: 'standard',
  victory: 'derniere_banniere',
  players: [
    { id: 'P1', name: 'Thibaut', faction: 'granit', kind: 'humain', start: 'cervieres', hero: 'thibaut' },
    { id: 'P2', name: 'Agathe', faction: 'ermitage', kind: 'humain', start: departsDe(mapVersion).includes('renaudie') ? 'renaudie' : 'viscomtat', hero: 'agathe' },
  ],
});

beforeAll(() => bootstrapEngine());

describe.each(CARTES.map((c) => c.version))('sur la carte %s', (version) => {
  let monde: WorldMap;
  let partie: GameState;
  beforeAll(async () => {
    monde = await construireMonde(version, 4242);
    partie = createGame(setup(version), monde);
  });

  it('chaque capitale est à sa place, et chaque héros devant la sienne', () => {
    for (const depart of departsDe(version)) {
      const lieu = monde.objects.find((o) => o.kind === 'ville' && o.data.start === depart)!;
      expect(partie.towns[lieu.data.townUid as string]).toMatchObject({ at: lieu.at, name: lieu.data.name, isCapital: true });
    }
    for (const p of Object.values(partie.players)) {
      const [h, t] = [partie.heroes[p.heroes[0]!]!.at, partie.towns[p.towns[0]!]!.at];
      expect(Math.max(Math.abs(h.col - t.col), Math.abs(h.row - t.row))).toBeLessThanOrEqual(2);
      expect(p.fog).toHaveLength(monde.cols * monde.rows);
    }
    expect(partie.mapVersion).toBe(version);
  });

  it('on marche dans son coin sud-est, et nulle part au-delà du bord', () => {
    const heros = partie.heroes[partie.players[partie.activePlayer].heroes[0]!]!;
    /* le premier pas possible en remontant depuis le coin : sur la grande, bien au-delà de la case 112, 183 */
    for (let i = monde.cols * monde.rows - 1; ; i--) {
      if (i < 0) throw new Error('aucun pas possible');
      heros.at = { col: i % monde.cols, row: Math.floor(i / monde.cols) };
      if (heros.at.col < monde.cols * 0.75) continue;
      const but = { col: heros.at.col - 1, row: heros.at.row };
      if (!(monde.flags[i]! & 1) || monde.objectAt[i] || !computePath(monde, partie, heros, but)) continue;
      const r = applyCommand(partie, { type: 'MoveHero', hero: heros.uid, to: but }, monde);
      if (!r.ok) continue;
      expect(r.state.heroes[heros.uid]!.at).toEqual(but);
      expect(r.state.players[partie.activePlayer].fog[i]).toBe(2);
      break;
    }
    expect(heros.at.row).toBeGreaterThan(monde.rows - 30);
    expect(applyCommand(partie, { type: 'MoveHero', hero: heros.uid, to: { col: monde.cols, row: heros.at.row } }, monde).ok).toBe(false);
    expect(applyCommand(partie, { type: 'MoveHero', hero: heros.uid, to: { col: heros.at.col, row: monde.rows } }, monde).ok).toBe(false);
  });

  it('un sort lancé au-delà du bord est refusé, et ne coûte rien', () => {
    const heros = partie.heroes[partie.players[partie.activePlayer].heroes[0]!]!;
    Object.assign(heros, { spells: ['brumes_3'], mana: 50 });
    const lancer = (col: number, row: number) => applyCommand(partie, { type: 'CastAdventureSpell', hero: heros.uid, spell: 'brumes_3', target: { col, row } }, monde);
    for (const r of [lancer(monde.cols, 100), lancer(50, monde.rows)]) expect([r.ok, r.state.heroes[heros.uid]!.mana]).toEqual([false, 50]);
    expect(lancer(monde.cols - 1, monde.rows - 1).ok).toBe(true);
  });
});

it('un monde sans capitales écrites prend celles de la carte branchée', async () => {
  const monde = await construireMonde(MAP_VERSION, 4242);
  const partie = createGame(setup(MAP_VERSION), { ...monde, objects: monde.objects.filter((o) => o.kind !== 'ville') });
  expect(partie.towns.T_cervieres!.at).toEqual(START_POSITIONS.cervieres.at);
});
