/** Un cousin attaqué défend ses troupes lui-même, depuis son écran, et n'arrête jamais personne. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CELL_PASSABLE, activeUnit, applyCommand, casesPermises, chooseCombatAction, type CombatAction, type GameState, type WorldMap } from '@auvergne/engine';
import { MAP_VERSION, buildWorld } from '@auvergne/map';
import { DEFENSE, PARTIES_API, deserializeState, serializeState, type PartyCommandPayload, type PartyStatePayload } from '@auvergne/protocol';
import { buildServer, type BuiltServer } from '../server.js';
import { TEST_SEED, partieLancee, type Cousin, type PartieLancee } from '../testkit.js';
import type { StoredParty } from '../storage/index.js';

let built: BuiltServer;
let monde: WorldMap;
let p: PartieLancee;

const partie = async (): Promise<StoredParty> => (await built.ctx.storage.getParty(p.code))!;
const vraie = async (): Promise<GameState> => deserializeState((await partie()).etat!);
const lire = (qui: Cousin, depuis?: number): Promise<PartyStatePayload> => qui.lire<PartyStatePayload>(PARTIES_API.etat(p.code) + (depuis === undefined ? '' : `?depuis=${depuis}`));
const repondre = async (qui: Cousin, reponse: string, combat?: string) => qui.appel('POST', PARTIES_API.defendre(p.code), { combat: combat ?? (await vraie()).combat!.id, reponse, depuis: (await partie()).seq });
const herosDe = (s: GameState, j: 'P1' | 'P2') => s.heroes[s.players[j].heroes[0]!]!;
/** Le temps passe : le dernier ordre date d'il y a `ms`. */
async function vieillir(ms: number): Promise<void> {
  const party = await partie();
  party.defense!.depuis = new Date(Date.now() - ms).toISOString();
  await built.ctx.storage.putParty(party);
}

async function attaquer(): Promise<void> {
  const s = await vraie();
  await p.thibaut.jouer({ type: 'MoveHero', hero: herosDe(s, 'P1').uid, to: herosDe(s, 'P2').at });
  expect((await vraie()).phase).toBe('combat');
}

beforeEach(async () => {
  built = await buildServer({ silent: true, production: false, databaseUrl: null, forceMemoryStorage: true, dataDir: '/inutilise', clientDirOverride: null, commit: 'essai0000' });
  built.ctx.versions.carte = MAP_VERSION;
  monde = buildWorld(TEST_SEED);
  p = await partieLancee(built);
  /* le héros d'Agathe devant celui de Thibaut, qui l'attaque */
  const party = await partie();
  const s = deserializeState(party.etat!);
  const [a, b] = [herosDe(s, 'P1'), herosDe(s, 'P2')];
  b.at = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([c, l]) => ({ col: a.at.col + c!, row: a.at.row + l! })).find((c) => {
    const i = c.row * monde.cols + c.col;
    return (monde.flags[i]! & CELL_PASSABLE) !== 0 && monde.objectAt[i] === 0;
  })!;
  b.inTown = null;
  for (const t of Object.values(s.towns)) if (t.visitingHero === b.uid) t.visitingHero = null;
  for (const h of [a, b]) h.army[0]!.count = 40;
  party.etat = serializeState(s);
  await built.ctx.storage.putParty(party);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await built.app.close();
  await built.ctx.storage.close();
});

const agir = (qui: Cousin, action: CombatAction) => qui.jouer({ type: 'CombatAction', action });
const aLui = (s: GameState): CombatAction => chooseCombatAction(s, s.combat!);

describe('un cousin en attaque un autre', () => {
  it('dont la page date d’avant : tout se passe comme avant', async () => {
    p.thibaut.pageAncienne = true;
    await attaquer();
    expect((await lire(p.agathe)).defense?.etat).toBe('cede');
    expect(deserializeState((await lire(p.agathe)).etat).combat).toBeNull();
    expect((await p.thibaut.jouer({ type: 'AutoResolveCombat' })).statusCode).toBe(200);
  });

  it('appelle l’attaqué, et ne montre la bataille à personne d’autre', async () => {
    await attaquer();
    const vue = await lire(p.agathe);
    expect(vue.defense).toMatchObject({ joueur: 'P2', etat: 'appel', present: false });
    expect(deserializeState(vue.etat)).toMatchObject({ phase: 'combat', activePlayer: 'P1' });
    expect((await p.agathe.lire<{ parties: { attaque?: boolean }[]; monTour: number }>(PARTIES_API.mesParties)).parties[0]!.attaque).toBe(true);
    /* elle regarde sa carte : l'attaquant le sait, et lui laisse le temps de répondre */
    await p.agathe.appel('GET', `${PARTIES_API.pouls(p.code)}?ici=1`);
    expect((await lire(p.thibaut)).defense).toMatchObject({ etat: 'appel', present: true });
  });

  it('absente ou lasse, ses capitaines se battent pour elle comme avant', async () => {
    await attaquer();
    expect((await agir(p.agathe, { kind: 'start' })).statusCode).toBe(403);
    expect((await repondre(p.agathe, 'non')).statusCode).toBe(200);
    expect(deserializeState((await lire(p.agathe)).etat)).toMatchObject({ phase: 'aventure', combat: null });
    expect((await p.thibaut.jouer({ type: 'AutoResolveCombat' })).statusCode).toBe(200);
    expect((await vraie()).combat).toBeNull();
    /* la bataille est finie : on ne revient pas la défendre, et l'on n'en apprend pas les ordres */
    expect((await lire(p.agathe)).defense).toBeUndefined();
    expect((await repondre(p.agathe, 'oui', 'combat_1_P1_1')).statusCode).toBe(422);
  });

  it('chacun range et mène ses troupes, et les deux écrans montrent la même bataille', async () => {
    await attaquer();
    expect((await repondre(p.agathe, 'oui')).statusCode).toBe(200);
    const debut = await vraie();
    const [sienne, mienne] = [debut.combat!.units.find((u) => u.side === 1)!, debut.combat!.units.find((u) => u.side === 0)!];
    /* on range en même temps : l'écran de l'autre, en retard d'un ou deux coups, vaut toujours */
    const { seq } = await partie();
    const place = (qui: Cousin, u: typeof sienne, n: number, cle: string) =>
      qui.appel('POST', PARTIES_API.commande(p.code), { commande: { type: 'CombatAction', action: { kind: 'place', unit: u.uid, to: casesPermises(debut.combat!, u)[n]! } }, cleIdempotence: cle, seqAttendu: seq });
    expect((await place(p.agathe, sienne, 0, 'range-agathe-01')).statusCode).toBe(200);
    expect((await place(p.thibaut, mienne, 0, 'range-thibaut-1')).statusCode).toBe(200);
    expect((await place(p.agathe, mienne, 1, 'range-agathe-02')).statusCode).toBe(422);
    /* le signal attend qu'elle soit prête ; et la finir d'un coup n'est plus permis */
    expect((await agir(p.thibaut, { kind: 'start' })).body).toContain('range encore');
    expect((await p.thibaut.jouer({ type: 'AutoResolveCombat' })).body).toContain('défend en personne');
    expect((await agir(p.agathe, { kind: 'start' })).statusCode).toBe(422);
    expect((await repondre(p.agathe, 'pret')).statusCode).toBe(200);
    expect((await place(p.agathe, sienne, 1, 'range-agathe-03')).body).toContain('pris leur place');

    const vues = { P1: await lire(p.thibaut), P2: await lire(p.agathe) };
    const ecrans = { P1: deserializeState(vues.P1.etat), P2: deserializeState(vues.P2.etat) };
    const seqs = { P1: vues.P1.seq, P2: vues.P2.seq };
    const cousins = { P1: p.thibaut, P2: p.agathe };
    const joues = { P1: 0, P2: 0 };
    for (let n = 0; n < 400; n++) {
      const s = await vraie();
      if (!s.combat) break;
      const qui = s.combat.placement || activeUnit(s.combat)!.side === 0 ? 'P1' : 'P2';
      const autre = qui === 'P1' ? 'P2' : 'P1';
      const action = s.combat.placement ? ({ kind: 'start' } as const) : aLui(ecrans[qui]);
      if (!s.combat.placement && n % 5 === 0) {
        /* l'autre ne joue ni à sa place, ni à la mienne */
        expect((await agir(cousins[autre], action)).statusCode).toBe(422);
      }
      const r = await agir(cousins[qui], action);
      expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
      const { etat } = JSON.parse(r.body) as PartyCommandPayload;
      ecrans[qui] = applyCommand(ecrans[qui], { type: 'CombatAction', action }, monde).state;
      seqs[qui] = etat.seq;
      joues[qui]++;
      /* l'autre écran apprend l'ordre, le rejoue, et tombe sur la même bataille */
      const vue = await lire(cousins[autre], seqs[autre]);
      expect(vue.coups?.map((c) => c.joueur)).toEqual([qui]);
      for (const c of vue.coups!) ecrans[autre] = applyCommand(ecrans[autre], { type: 'CombatAction', action: c.action as CombatAction }, monde).state;
      seqs[autre] = vue.seq;
      expect(ecrans[autre].combat).toEqual(deserializeState(vue.etat).combat);
      expect(ecrans[qui].combat).toEqual(deserializeState(etat.etat).combat);
    }
    expect(joues.P1).toBeGreaterThan(2);
    expect(joues.P2).toBeGreaterThan(1);
    const fin = await vraie();
    expect([fin.combat, fin.phase, fin.activePlayer]).toEqual([null, 'aventure', 'P1']);
    expect((await lire(p.agathe)).defense).toBeUndefined();
    expect((await p.thibaut.jouer({ type: 'EndTurn' })).statusCode).toBe(200);
  });

  it('elle s’endort : passé le délai, ses capitaines jouent, et elle leur reprend la main', async () => {
    await attaquer();
    await repondre(p.agathe, 'oui');
    await vieillir(DEFENSE.rangementMs + 1_000);
    expect((await agir(p.thibaut, { kind: 'start' })).statusCode).toBe(200);
    for (let n = 0; n < 60 && activeUnit((await vraie()).combat!)!.side === 0; n++) await agir(p.thibaut, { kind: 'defend', unit: activeUnit((await vraie()).combat!)!.uid });
    const capitaine = aLui(await vraie());
    expect((await agir(p.thibaut, capitaine)).body).toContain('réfléchit');
    await vieillir(DEFENSE.coupMs + 1_000);
    expect((await agir(p.thibaut, capitaine)).statusCode).toBe(200);
    expect((await lire(p.agathe)).defense!.etat).toBe('appel');
    /* elle revient au milieu de la mêlée ; un ordre donné par l'attaquant avant de l'apprendre compte encore */
    const { seq } = await partie();
    expect((await repondre(p.agathe, 'oui')).statusCode).toBe(200);
    expect((await lire(p.agathe)).defense!.etat).toBe('tient');
    const s = await vraie();
    if (activeUnit(s.combat!)!.side === 1) {
      const r = await p.thibaut.appel('POST', PARTIES_API.commande(p.code), { commande: { type: 'CombatAction', action: aLui(s) }, cleIdempotence: 'parti-trop-tot', seqAttendu: seq });
      expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    }
  });

  it('un tour passé avec accord, ou une bannière confiée, ne laisse aucune bataille en plan', async () => {
    await attaquer();
    await repondre(p.agathe, 'oui');
    expect((await p.agathe.appel('POST', PARTIES_API.passer(p.code), { slot: 'P1' })).statusCode).toBe(200);
    const s = await vraie();
    expect([s.combat, s.activePlayer]).toEqual([null, 'P2']);
    expect((await partie()).defense!.fin).toBeDefined();
  });
});
