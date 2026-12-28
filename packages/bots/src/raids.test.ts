/** Les raids : un seul par joueur visé, jamais en « Promenade », jamais dans les premiers jours, jamais contre plus fort que soi. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createGame, linkEngineModules, type GameSetup, type GameState, type HeroInstance, type PlayerId, type WorldMap } from '@auvergne/engine';
import { CONTENT_VERSION } from '@auvergne/content';
import { bootstrapEngine } from '@auvergne/game';
import * as soiree from '@auvergne/map/soiree/index';

import { perceive } from './common.js';
import { rankTargets } from './explore.js';
import { botProfile, type BotProfileId } from './profiles.js';
import { proieDe } from './raids.js';
import { planStrategy, shouldRetreat } from './strategy.js';

let monde: WorldMap;
beforeAll(() => {
  bootstrapEngine();
  linkEngineModules({ map: soiree });
  monde = soiree.buildWorld(7);
});

function partie(loic: BotProfileId, alice: BotProfileId, jour = 9, regles?: number): GameState {
  const s = createGame(
    {
      seed: 7,
      mapVersion: soiree.MAP_VERSION,
      contentVersion: CONTENT_VERSION,
      duration: 'eclair',
      victory: 'derniere_banniere',
      ...(regles ? { regles } : {}),
      players: [
        { id: 'P1', name: 'Loïc', faction: 'granit', kind: 'ia', aiProfile: loic, start: 'arconsat', hero: 'thibaut' },
        { id: 'P2', name: 'Paul', faction: 'ermitage', kind: 'humain', start: 'viscomtat', hero: 'agathe' },
        { id: 'P3', name: 'Alice', faction: 'ermitage', kind: 'ia', aiProfile: alice, start: 'cervieres', hero: 'lise' },
      ],
    } satisfies GameSetup,
    monde,
  );
  s.turn = jour;
  s.activePlayer = 'P1';
  return s;
}
const proies = (s: GameState): (PlayerId | null)[] => s.turnOrder.map((p) => proieDe(s, p)).filter((p) => p !== null);

describe('les raids', () => {
  it('se montrent dans la deuxième semaine, les plus lointains partis un peu avant, et jamais dans une partie d’avant', () => {
    expect(proies(partie('agressif', 'equilibre', 4))).toEqual([]);
    expect(proies(partie('agressif', 'equilibre', 8))).toContain('P2');
    expect(proies(partie('agressif', 'equilibre', 20, 1))).toEqual([]);
  });

  it('un seul à la fois, chez un joueur, et personne n’en envoie en « Promenade »', () => {
    expect(proies(partie('agressif', 'expert'))).toEqual(['P2']);
    const s = partie('prudent', 'expert');
    expect(proieDe(s, 'P1')).toBeNull();
    expect(proieDe(s, 'P3')).toBe('P2');
    expect(proieDe(s, 'P2')).toBeNull();
  });

  describe('le pillard', () => {
    const enRaid = (): { s: GameState; leger: HeroInstance } => {
      const s = partie('agressif', 'prudent');
      const chef = s.heroes[s.players.P1!.heroes[0]!]!;
      chef.army = [{ creature: 'granit_t3', count: 80 }, null, null, null, null, null, null];
      const leger: HeroInstance = { ...structuredClone(chef), uid: 'H9', inTown: null, army: [{ creature: 'granit_t1', count: 12 }, null, null, null, null, null, null] };
      /* un troisième reste à la maison : à deux, on ne part pas */
      for (const h of [leger, { ...structuredClone(leger), uid: 'Z1' }]) {
        s.heroes[h.uid] = h;
        s.players.P1!.heroes.push(h.uid);
      }
      s.players.P1!.fog.fill(2);
      return { s, leger };
    };

    it('c’est le capitaine léger, et il ne vise ni cité ni sceau', () => {
      const { s, leger } = enRaid();
      const profil = botProfile('agressif');
      const vue = perceive(s, monde, 'P1');
      const plan = planStrategy(s, monde, vue, profil);
      expect([plan.proie, plan.roles.H9, plan.roles.Z1]).toEqual(['P2', 'pillard', 'eclaireur']);
      const cibles = rankTargets(s, monde, vue, profil, leger, { objective: 'harcelement', role: 'pillard', maxWeeks: 5, claimed: new Set(), proie: 'P2' });
      expect(cibles.length).toBeGreaterThan(0);
      expect(cibles.filter((c) => !['gisement', 'butin', 'lisiere', 'heros'].includes(c.kind))).toEqual([]);
    });

    it('attend d’être trois à la maison', () => {
      const { s } = enRaid();
      s.heroes.Z1!.downUntilTurn = s.turn + 5;
      expect(planStrategy(s, monde, perceive(s, monde, 'P1'), botProfile('agressif')).proie).toBeNull();
    });

    it('se sauve devant plus fort que lui, là où un chef resterait', () => {
      const { s, leger } = enRaid();
      const lui = s.heroes[s.players.P2!.heroes[0]!]!;
      if (lui.inTown) s.towns[lui.inTown]!.visitingHero = null;
      Object.assign(lui, { inTown: null, at: { col: leger.at.col + 5, row: leger.at.row }, army: [{ creature: 'granit_t1', count: 13 }, null, null, null, null, null, null] });
      const vue = perceive(s, monde, 'P1');
      expect(shouldRetreat(vue, botProfile('agressif'), leger, true)).toBe(true);
      expect(shouldRetreat(vue, botProfile('agressif'), leger)).toBe(false);
    });
  });
});
