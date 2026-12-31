/** Quand plus rien ne passe, on sait dire qui bouche le chemin. */
import { bootstrapEngine } from '@auvergne/game';
import { buildWorld, MAP_VERSION, START_SETS } from '@auvergne/map';
import { computePath, createGame, isPassable } from '@auvergne/engine';
import { beforeAll, expect, it } from 'vitest';
import { batailleAuBout, quiBarre } from './passage.js';

beforeAll(() => bootstrapEngine());

it('un des nôtres se voit toujours, un rival seulement s’il est en vue', () => {
  const monde = buildWorld(77);
  const g = createGame(
    { seed: 77, mapVersion: MAP_VERSION, contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: (['P1', 'P2'] as const).map((id, i) => ({ id, name: id, faction: i ? 'ermitage' : 'granit', kind: 'humain', start: START_SETS[2][0]![i]!, hero: i ? 'agathe' : 'paul' })) },
    monde,
  );
  const h = g.heroes[g.players.P1!.heroes[0]!]!;
  g.players.P1!.fog.fill(2);
  const but = { col: h.at.col + 5, row: h.at.row + 5 };
  expect(isPassable(monde, but.col, but.row)).toBe(true);
  /* une ronde complète autour du but : la case n'est libre que sans eux */
  for (let i = 0; i < 9; i++) if (i !== 4) g.heroes[`garde${i}`] = { ...structuredClone(h), uid: `garde${i}`, at: { col: but.col - 1 + (i % 3), row: but.row - 1 + Math.floor(i / 3) } };
  expect(computePath(monde, g, { ...h, uid: 'essai' }, but)).toBeNull();
  expect(quiBarre(g, monde, h, but)?.uid).toMatch(/^garde/);
  for (const x of Object.values(g.heroes)) if (x.uid.startsWith('garde')) x.owner = 'P2';
  expect(quiBarre(g, monde, h, but)?.owner).toBe('P2');
  g.players.P1!.fog.fill(1);
  expect(quiBarre(g, monde, h, but)).toBeNull();
});

it('au bout du chemin, on annonce la bataille, et jamais ce que le joueur ne sait pas', () => {
  const monde = buildWorld(77);
  const g = createGame(
    { seed: 77, mapVersion: MAP_VERSION, contentVersion: '', duration: 'standard', victory: 'derniere_banniere', players: (['P1', 'P2'] as const).map((id, i) => ({ id, name: id, faction: i ? 'ermitage' : 'granit', kind: 'humain', start: START_SETS[2][0]![i]!, hero: i ? 'agathe' : 'paul' })) },
    monde,
  );
  const h = g.heroes[g.players.P1!.heroes[0]!]!;
  g.players.P1!.fog.fill(2);
  const de = (f: (o: (typeof g.objects)[string]) => boolean) => Object.values(g.objects).find(f)!;
  const [garde, bourse, mine] = [de((o) => o.kind === 'garde'), de((o) => o.kind === 'ressource' && !o.guard?.length && Object.values(g.objects).every((x) => x.kind !== 'garde' || Math.max(Math.abs(x.at.col - o.at.col), Math.abs(x.at.row - o.at.row)) > 2)), de((o) => o.kind === 'mine' && (o.guard?.length ?? 0) > 0)];
  expect(batailleAuBout(g, monde, h, garde.entrance)).toBe(true);
  expect(batailleAuBout(g, monde, h, mine.entrance)).toBe(true);
  expect(batailleAuBout(g, monde, h, bourse.entrance)).toBe(false);
  /* un rival posté sur la bourse : on ne l'annonce que si on le voit */
  const rival = g.heroes[g.players.P2!.heroes[0]!]!;
  rival.at = { ...bourse.entrance };
  expect(batailleAuBout(g, monde, h, bourse.entrance)).toBe(true);
  g.players.P1!.fog.fill(1);
  expect(batailleAuBout(g, monde, h, bourse.entrance)).toBe(false);
});
