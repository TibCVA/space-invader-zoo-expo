/** L'ordinateur sait qu'une soirée a un dernier jour ; dans une grande partie, il n'en sait rien et ne change rien. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createGame, joursAvantLaFin, linkEngineModules, soireeDe, treveJusquau, type GameSetup, type GameState, type MapObject, type WorldMap } from '@auvergne/engine';
import * as content from '@auvergne/content';
import * as soiree from '@auvergne/map/soiree/index';

import { perceive } from './common.js';
import { rankTargets } from './explore.js';
import { BOT_PROFILES, BOT_PROFILE_IDS } from './profiles.js';
import { compteDuSoir, profilDuJour } from './soiree.js';
import { planStrategy } from './strategy.js';

let monde: WorldMap;
const partie = (victory: GameSetup['victory'], jour: number): GameState => {
  const s = createGame(
    {
      seed: 7,
      mapVersion: soiree.MAP_VERSION,
      contentVersion: content.CONTENT_VERSION,
      duration: 'eclair',
      victory,
      players: [
        { id: 'P1', name: 'Un', faction: 'granit', kind: 'ia', aiProfile: 'equilibre', start: 'arconsat', hero: 'thibaut' },
        { id: 'P2', name: 'Deux', faction: 'ermitage', kind: 'ia', aiProfile: 'equilibre', start: 'viscomtat', hero: 'agathe' },
        { id: 'P3', name: 'Trois', faction: 'granit', kind: 'ia', aiProfile: 'equilibre', start: 'cervieres', hero: 'georges' },
      ],
    },
    monde,
  );
  s.turn = jour;
  return s;
};

beforeAll(() => {
  linkEngineModules({ content, map: soiree });
  monde = soiree.buildWorld(7);
});

describe('la dernière semaine d’une soirée', () => {
  it('ne touche à aucun profil d’une grande partie', () => {
    for (const id of BOT_PROFILE_IDS) expect(profilDuJour(partie('derniere_banniere', 30), BOT_PROFILES[id])).toBe(BOT_PROFILES[id]);
    expect(compteDuSoir(partie('derniere_banniere', 30))).toBeNull();
  });

  it('dépense tout, sort de ses terres et ose davantage ; pas avant', () => {
    for (const id of BOT_PROFILE_IDS) {
      const p = BOT_PROFILES[id];
      const [avant, pendant] = [profilDuJour(partie('conquerant', 28), p), profilDuJour(partie('conquerant', 29), p)];
      expect(avant.military).toBe(p.military);
      expect([pendant.economy.reserveEcus, pendant.explore.leash]).toEqual([0, 0]);
      expect(pendant.military.siegeRatioBp).toBeLessThan(11000);
      expect(avant.strategy.clemence.capitale).toBeLessThanOrEqual(3);
    }
  });

  it('passe à la conquête, même le prudent', () => {
    const objectif = (jour: number): string => {
      const s = partie('conquerant', jour);
      return planStrategy(s, monde, perceive(s, monde, 'P1'), profilDuJour(s, BOT_PROFILES.prudent)).objective;
    };
    expect(objectif(2)).not.toBe('conquete');
    expect(objectif(30)).toBe('conquete');
  });

  it('préfère à un coffre la mine qui compte au dernier soir, et ne part pas vers ce qu’il n’atteindra plus', () => {
    const s = partie('conquerant', soireeDe(partie('conquerant', 1))!.jours);
    expect(joursAvantLaFin(s)).toBe(1);
    s.players.P1.fog.fill(2);
    const compte = compteDuSoir(s)!;
    const lieu = (kind: string, owner: MapObject['owner']): MapObject => ({ kind, owner }) as MapObject;
    expect(compte.lieu(lieu('mine', null))).toBeGreaterThan(1500);
    expect(compte.lieu(lieu('mine', 'P2'))).toBe(2 * compte.lieu(lieu('mine', null)));
    expect(compte.butinBp).toBeLessThan(2000);
    const vue = perceive(s, monde, 'P1');
    const cibles = rankTargets(s, monde, vue, profilDuJour(s, BOT_PROFILES.expert), vue.heroes[0]!, { objective: 'conquete', maxWeeks: 5, claimed: new Set() });
    expect(cibles.length).toBeGreaterThan(0);
    expect(Math.max(...cibles.map((c) => c.days))).toBe(0);
  });
});

describe('la première semaine d’une soirée', () => {
  it('se met en route avant la fin de la Trêve, pour n’arriver qu’après', () => {
    const cites = (jour: number): number[] => {
      const s = partie('conquerant', jour);
      const vue = perceive(s, monde, 'P1');
      const tete = vue.heroes[0]!;
      tete.army[0]!.count = 900;
      const cibles = rankTargets(s, monde, vue, profilDuJour(s, BOT_PROFILES.expert), tete, { objective: 'conquete', maxWeeks: 5, claimed: new Set() });
      return cibles.filter((c) => c.kind === 'cite').map((c) => jour + c.days);
    };
    const fin = treveJusquau(partie('conquerant', 1));
    expect(cites(fin).length).toBeGreaterThan(0);
    for (let jour = 1; jour <= fin; jour++) for (const arrivee of cites(jour)) expect(arrivee).toBeGreaterThan(fin);
  });
});
