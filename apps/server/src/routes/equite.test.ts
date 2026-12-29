/**
 * L'équité entre cousins : ce que le serveur accepte, et ce qu'il montre.
 *
 * Le client joue chaque ordre chez lui avant la réponse. Masquer un renseignement
 * change donc aussi ce que l'écran croit : ces essais font jouer de vraies
 * parties sur l'état MASQUÉ, comme un navigateur, et le comparent au serveur.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CELL_PASSABLE,
  activeUnit,
  applyCommand,
  casesPermises,
  chooseCombatAction,
  clefLieuxTenus,
  conquete,
  scoreOf,
  type Command,
  type GameState,
  type PlayerId,
  type WorldMap,
} from '@auvergne/engine';
import { runBotTurn } from '@auvergne/bots';
import { MAP_VERSION, buildWorld } from '@auvergne/map';
import {
  PARTIES_API,
  deserializeState,
  serializeState,
  type PartyCommandPayload,
  type PartyStatePayload,
} from '@auvergne/protocol';
import { buildServer, type BuiltServer } from '../server.js';
import { TEST_SEED, partieLancee, testSetup, type Cousin, type PartieLancee } from '../testkit.js';
import type { StoredParty } from '../storage/index.js';

let built: BuiltServer;

beforeEach(async () => {
  built = await buildServer({
    silent: true,
    production: false,
    databaseUrl: null,
    forceMemoryStorage: true,
    dataDir: '/inutilise',
    clientDirOverride: null,
    commit: 'essai0000',
  });
  built.ctx.versions.carte = MAP_VERSION; // celle de `buildWorld`, dont ces épreuves relisent les cases
});

afterEach(async () => {
  await built.app.close();
  await built.ctx.storage.close();
});

const vraie = async (code: string): Promise<GameState> =>
  deserializeState((await built.ctx.storage.getParty(code))?.etat ?? '');

const vuePar = async (qui: Cousin, code: string): Promise<GameState> =>
  deserializeState((await qui.lire<PartyStatePayload>(PARTIES_API.etat(code))).etat);

async function truquer(code: string, geste: (s: GameState) => void): Promise<void> {
  const p = (await built.ctx.storage.getParty(code)) as StoredParty;
  const s = deserializeState(p.etat ?? '');
  geste(s);
  p.etat = serializeState(s);
  await built.ctx.storage.putParty(p);
}

const herosDe = (s: GameState, j: PlayerId) => s.heroes[s.players[j].heroes[0]];

/** Place le héros d'Agathe devant celui de Thibaut, puis fait donner l'assaut. */
async function bataille(p: PartieLancee, monde: WorldMap): Promise<void> {
  await truquer(p.code, (s) => {
    const a = herosDe(s, 'P1');
    const b = herosDe(s, 'P2');
    const libre = [
      [0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1],
    ].map(([c, l]) => ({ col: a.at.col + c, row: a.at.row + l })).find((c) => {
      const i = c.row * monde.cols + c.col;
      return (monde.flags[i] & CELL_PASSABLE) !== 0 && monde.objectAt[i] === 0;
    });
    if (libre === undefined) throw new Error('aucune place devant le héros');
    b.at = libre;
    b.inTown = null;
    for (const t of Object.values(s.towns)) {
      if (t.visitingHero === b.uid) t.visitingHero = null;
      if (t.garrisonHero === b.uid) t.garrisonHero = null;
    }
  });
  const s = await vraie(p.code);
  const r = await p.thibaut.jouer({ type: 'MoveHero', hero: herosDe(s, 'P1').uid, to: herosDe(s, 'P2').at });
  if ((await vraie(p.code)).phase !== 'combat') throw new Error(`pas de bataille : ${r.body.slice(0, 300)}`);
}

/* ── Ce que le serveur accepte ──────────────────────────────────────────── */

describe('la triche au clavier', () => {
  it('ne remet pas la partie à zéro par StartGame', async () => {
    const { thibaut, code } = await partieLancee(built);
    const avant = await vraie(code);
    const r = await thibaut.jouer({ type: 'StartGame', setup: testSetup(1) });
    expect(r.statusCode).toBe(422);
    expect((JSON.parse(r.body) as { code: string }).code).toBe('commande_refusee');
    expect((await vraie(code)).hash).toBe(avant.hash);
  });

  it('ne joue pas les troupes d’en face à sa guise, et mène la bataille à son terme', async () => {
    const p = await partieLancee(built);
    const monde = buildWorld(TEST_SEED);
    await bataille(p, monde);

    /* On range ses troupes, jamais celles d'en face. */
    const debut = (await vuePar(p.thibaut, p.code)).combat!;
    const ranger = (side: 0 | 1): Promise<{ statusCode: number }> => {
      const unit = debut.units.find((u) => u.side === side)!;
      return p.thibaut.jouer({ type: 'CombatAction', action: { kind: 'place', unit: unit.uid, to: casesPermises(debut, unit)[0]! } });
    };
    expect((await ranger(1)).statusCode).toBe(422);
    expect((await ranger(0)).statusCode).toBe(200);

    let triches = 0;
    let coups = 0;
    for (; coups < 400; coups++) {
      // Le navigateur ne connaît que l'état masqué : son choix doit être le bon.
      const vue = await vuePar(p.thibaut, p.code);
      if (vue.combat === null) break;
      const pile = activeUnit(vue.combat);
      if (pile === null) break;
      const action = chooseCombatAction(vue, vue.combat);
      if (pile.side === 1) {
        for (const a of [{ kind: 'surrender' }, { kind: 'defend', unit: pile.uid }] as const) {
          if (JSON.stringify(a) === JSON.stringify(action)) continue;
          const r = await p.thibaut.jouer({ type: 'CombatAction', action: a });
          expect(r.statusCode).toBe(422);
          triches++;
        }
      }
      const local = applyCommand(vue, { type: 'CombatAction', action }, monde);
      const r = await p.thibaut.jouer({ type: 'CombatAction', action });
      expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
      const servi = deserializeState((JSON.parse(r.body) as PartyCommandPayload).etat.etat);
      // Coup par coup, l'écran montre exactement ce que le serveur a jugé.
      expect(local.ok).toBe(true);
      expect(local.state.combat).toEqual(servi.combat);
    }
    expect(triches).toBeGreaterThan(3);
    expect((await vraie(p.code)).combat).toBeNull();
  });

  it('l’assaut du soir sonne quand on rend la main : celui qu’il vise le livre, l’autre n’en sait rien', async () => {
    const p = await partieLancee(built);
    let cite = '';
    await truquer(p.code, (s) => {
      cite = s.players.P1.towns[0]!;
      const { garrison, faction } = s.towns[cite]!;
      garrison[0] = { creature: `${faction}_t1`, count: 40 };
      s.assauts = [{ joueur: 'P1', cite, jour: s.turn, solde: 'P2', armee: [{ creature: 'granit_t1', count: 6 }] }];
    });
    expect((await vuePar(p.agathe, p.code)).assauts).toEqual([]);
    expect((await p.thibaut.jouer({ type: 'EndTurn' })).statusCode).toBe(200);
    expect(await vuePar(p.thibaut, p.code)).toMatchObject({ phase: 'combat', activePlayer: 'P1', combat: { assaut: true } });
    expect(await vuePar(p.agathe, p.code)).toMatchObject({ phase: 'aventure', combat: null });
    for (let coups = 0; coups < 400; coups++) {
      const vue = await vuePar(p.thibaut, p.code);
      if (vue.combat === null) break;
      const r = await p.thibaut.jouer({ type: 'CombatAction', action: chooseCombatAction(vue, vue.combat) });
      expect(r.statusCode, r.body.slice(0, 200)).toBe(200);
    }
    const apres = await vraie(p.code);
    expect([apres.phase, apres.activePlayer, apres.towns[cite]!.owner]).toEqual(['aventure', 'P1', 'P1']);
    expect((await p.thibaut.jouer({ type: 'EndTurn' })).statusCode).toBe(200);
    expect((await vraie(p.code)).activePlayer).toBe('P2');
  });

  it('laisse passer l’invocation du héros d’en face, un sort sans cible', async () => {
    const p = await partieLancee(built);
    const monde = buildWorld(TEST_SEED);
    await truquer(p.code, (s) => {
      Object.assign(herosDe(s, 'P2'), { mystique: 5, mana: 60, manaMax: 60, spells: ['racines_4'] });
      for (const j of ['P1', 'P2'] as const) herosDe(s, j).army[0]!.count = 60;
    });
    await bataille(p, monde);
    let sorts = 0;
    for (let coups = 0; coups < 400; coups++) {
      const vue = await vuePar(p.thibaut, p.code);
      if (vue.combat === null) break;
      const action = chooseCombatAction(vue, vue.combat);
      if (action.kind === 'cast' && activeUnit(vue.combat)?.side === 1) sorts++;
      const r = await p.thibaut.jouer({ type: 'CombatAction', action });
      expect(r.statusCode, `${JSON.stringify(action)} ${r.body.slice(0, 200)}`).toBe(200);
    }
    expect(sorts).toBeGreaterThan(0);
    expect((await vraie(p.code)).combat).toBeNull();
  });

  it('laisse régler la bataille d’un trait, même au tour des autres troupes', async () => {
    const p = await partieLancee(built);
    await bataille(p, buildWorld(TEST_SEED));
    for (let i = 0; i < 40; i++) {
      const s = await vraie(p.code);
      if (s.combat === null || activeUnit(s.combat)?.side === 1) break;
      await p.thibaut.jouer({ type: 'CombatAction', action: chooseCombatAction(s, s.combat) });
    }
    expect((await p.thibaut.jouer({ type: 'AutoResolveCombat' })).statusCode).toBe(200);
  });
});

/* ── Ce que le serveur montre ───────────────────────────────────────────── */

describe('ce que chacun sait des autres', () => {
  it('ne dit ni trésor, ni héros, ni garnison hors de vue, ni hasard à venir', async () => {
    const { thibaut, agathe, code } = await partieLancee(built);
    await truquer(code, (s) => {
      const h = herosDe(s, 'P1');
      h.skills = [{ skill: 'reconnaissance', rank: 2 }];
      const t = s.towns[s.players.P1.towns[0]];
      t.garrison[0] = { creature: 'granit_t1', count: 137 };
      t.available = { granit_t1: 12 };
    });
    const vrai = await vraie(code);
    const vue = await vuePar(agathe, code);
    const cols = buildWorld(TEST_SEED).cols;

    // Le renom affiché reste exact ; de quoi il est fait ne se lit plus.
    expect(vue.players.P1.resources).not.toEqual(vrai.players.P1.resources);
    expect(vue.players.P1.resources.bois).toBe(0);
    expect(scoreOf(vue, 'P1')).toBe(scoreOf(vrai, 'P1'));

    const vraiHeros = herosDe(vrai, 'P1');
    const heros = vue.heroes[vraiHeros.uid];
    expect([heros.def, heros.owner]).toEqual([vraiHeros.def, 'P1']);
    expect(heros.at).not.toEqual(vraiHeros.at);
    expect(vue.players.P2.fog[heros.at.row * cols + heros.at.col]).not.toBe(2);
    expect(heros.army.every((p) => p === null)).toBe(true);
    expect([heros.skills, heros.spells, heros.backpack, heros.inTown]).toEqual([[], [], [], null]);

    const cite = vue.towns[vrai.players.P1.towns[0]];
    expect(cite.owner).toBe('P1');
    expect([cite.visitingHero, cite.garrisonHero, cite.available]).toEqual([null, null, {}]);
    expect(JSON.stringify(cite)).not.toContain('137');

    // Pas son tour : le hasard à venir ne se lit pas. Au joueur actif, si.
    expect(vue.rng).not.toEqual(vrai.rng);
    expect((await vuePar(thibaut, code)).rng).toEqual(vrai.rng);

    // Le sien, en revanche, est entier.
    const sien = herosDe(vrai, 'P2');
    expect(vue.heroes[sien.uid]).toEqual(sien);
    expect(vue.players.P2.resources).toEqual(vrai.players.P2.resources);
    expect(vue.towns[vrai.players.P2.towns[0]]).toEqual(vrai.towns[vrai.players.P2.towns[0]]);
  });

  it('sert un lieu jamais vu comme au premier jour, même pillé par un rival', async () => {
    const { thibaut, agathe, code } = await partieLancee(built);
    const monde = buildWorld(TEST_SEED);
    for (let i = 0; i < 28; i++) await (i % 2 === 0 ? thibaut : agathe).finir();
    const lieux = (s: GameState) => ({ ...s.objects });
    const avant = await vuePar(agathe, code);
    // Personne n'a bougé : rien à masquer, les demeures ont leurs deux semaines de recrues.
    expect(avant.turn).toBe(15);
    expect(lieux(avant)).toEqual(lieux(await vraie(code)));

    const cachee = (s: GameState, o: { at: { col: number; row: number } }): boolean => s.players.P2.fog[o.at.row * monde.cols + o.at.col] === 0;
    let pilles = 0;
    await truquer(code, (s) => {
      const registre = s.objects.O_chronique.data;
      registre[`borne.usage.${herosDe(s, 'P1').uid}.week`] = 3;
      registre['laissezpasser.grenat.P1'] = 1;
      for (const o of Object.values(s.objects)) {
        if (['O_chronique', 'ville', 'village', 'sceau', 'maison_tresor'].some((x) => x === o.uid || x === o.kind) || !cachee(s, o)) continue;
        Object.assign(o, { owner: 'P1', visitedBy: ['P1'], spent: true, guard: [] });
        s.players.P1.fog[o.at.row * monde.cols + o.at.col] = 1;
        o.data.stock = 0;
        o.data.reposeA = 7;
        registre[`moulin.usage.${o.uid}.roue.count`] = 1;
        pilles++;
      }
    });
    expect(pilles).toBeGreaterThan(300);
    const [vrai, apres] = [await vraie(code), await vuePar(agathe, code)];
    expect(lieux(apres)).toEqual(lieux(avant));
    // Ses mines cachées ne se lisent plus, mais son renom reste celui de tout le monde.
    expect(scoreOf(apres, 'P1')).toBe(scoreOf(vrai, 'P1'));
    // À Thibaut, tout est dit.
    expect(lieux(await vuePar(thibaut, code))).toEqual(lieux(vrai));
  });

  it('laisse à une soirée son compte exact, sans dire quels lieux tient un rival', async () => {
    const { agathe, code } = await partieLancee(built, { victoire: 'conquerant', ia: 1 });
    await truquer(code, (s) => {
      const mines = Object.values(s.objects).filter((o) => o.kind === 'mine').slice(0, 5);
      for (const o of mines) o.owner = 'P1';
    });
    const [vrai, vue] = [await vraie(code), await vuePar(agathe, code)];
    expect(vrai.mapVersion).toBe('6.0.0-soiree');
    expect(conquete(vrai, 'P1').lignes.find((l) => l.nature === 'lieux')!.nombre).toBe(5);
    expect(conquete(vue, 'P1')).toEqual(conquete(vrai, 'P1'));
    expect(vue.objects.O_chronique!.data[clefLieuxTenus('P1')]).toBe(5);
    expect(Object.values(vue.objects).filter((o) => o.kind === 'mine' && o.owner === 'P1').length).toBeLessThan(5);
    expect(vue.players.P1.resources.ecus).toBe(0);
  });

  it('dit à qui est un lieu déjà vu, sans la liste de ses visiteurs', async () => {
    const { agathe, code } = await partieLancee(built);
    const monde = buildWorld(TEST_SEED);
    const mine = monde.objects.find((o) => o.kind === 'mine')!;
    const rocher = monde.objects.find((o) => typeof o.data.rocher === 'number')!;
    await truquer(code, (s) => {
      for (const o of [mine, rocher]) s.players.P2.fog[o.at.row * monde.cols + o.at.col] = 1;
      Object.assign(s.objects[mine.uid], { owner: 'P1', visitedBy: ['P1', 'P2'] });
      Object.assign(s.objects[rocher.uid], { visitedBy: ['P1'] });
      s.objects[rocher.uid].data.lecteurs = { P1: true, P2: true };
    });
    const { objects } = await vuePar(agathe, code);
    expect([objects[mine.uid].owner, objects[mine.uid].visitedBy]).toEqual(['P1', ['P2']]);
    expect([objects[rocher.uid].visitedBy, objects[rocher.uid].data.lecteurs]).toEqual([undefined, { P2: true }]);
  });

  it('montre tel quel ce qui est sous les yeux, et de loin seulement un ordre de grandeur', async () => {
    const { agathe, code } = await partieLancee(built);
    const cols = buildWorld(TEST_SEED).cols;
    const voile = async (v: number): Promise<GameState> => {
      await truquer(code, (s) => {
        const t = s.towns[s.players.P1.towns[0]];
        t.garrison[0] = { creature: 'granit_t1', count: 137 };
        s.players.P2.fog[t.at.row * cols + t.at.col] = v;
      });
      return await vuePar(agathe, code);
    };
    const cite = (s: GameState) => s.towns[s.players.P1.towns[0]];
    expect(cite(await voile(2))).toEqual(cite(await vraie(code)));
    // Les paliers de la fiche d'inspection : « une foule de », de 100 à 249.
    const deLoin = cite(await voile(1)).garrison.filter((x) => x !== null);
    expect(deLoin.find((x) => x.creature === 'granit_t1')?.count).toBe(100);
  });

  it('ne compte pas deux fois un héros reparti de sa cité, et garde le renom juste', async () => {
    const { agathe, code } = await partieLancee(built);
    const cols = buildWorld(TEST_SEED).cols;
    await truquer(code, (s) => {
      const t = s.towns[s.players.P1.towns[0]];
      const h = herosDe(s, 'P1');
      h.army[0] = { creature: 'granit_t1', count: 1200 };
      h.at = { col: t.at.col + 1, row: t.at.row };
      h.inTown = null;
      t.visitingHero = h.uid; // le moteur oublie parfois de l'effacer
      s.players.P2.fog[t.at.row * cols + t.at.col] = 1;
      s.players.P2.fog[h.at.row * cols + h.at.col] = 2;
    });
    const [vrai, vue] = [await vraie(code), await vuePar(agathe, code)];
    expect(vue.towns[vue.players.P1.towns[0]].garrison.every((x) => (x?.count ?? 0) < 1000)).toBe(true);
    expect(scoreOf(vue, 'P1')).toBe(scoreOf(vrai, 'P1'));
  });

  it('ne sert la bataille qu’à ceux qui la mènent', async () => {
    const p = await partieLancee(built);
    await bataille(p, buildWorld(TEST_SEED));
    expect((await vuePar(p.thibaut, p.code)).combat).not.toBeNull();
    expect((await vuePar(p.agathe, p.code)).combat).not.toBeNull();
    /* sa page date d'avant la défense jouée, ou elle laisse faire ses capitaines : elle n'en voit rien */
    p.agathe.pageAncienne = true;
    let vue = await vuePar(p.agathe, p.code);
    expect([vue.phase, vue.combat, vue.rng.hi]).toEqual(['aventure', null, 0]);
    p.agathe.pageAncienne = false;
    const { seq, defense } = (await built.ctx.storage.getParty(p.code))!;
    expect((await p.agathe.appel('POST', PARTIES_API.defendre(p.code), { combat: defense!.combat, reponse: 'non', depuis: seq })).statusCode).toBe(200);
    vue = await vuePar(p.agathe, p.code);
    expect([vue.phase, vue.combat, vue.rng.hi]).toEqual(['aventure', null, 0]);
  });

  it.each(['confier', 'passer'] as const)('règle la bataille d’un cousin parti au milieu (%s)', async (geste) => {
    const p = await partieLancee(built);
    await bataille(p, buildWorld(TEST_SEED));
    const r = await p.agathe.appel('POST', PARTIES_API[geste](p.code), { slot: 'P1' });
    expect(r.statusCode, r.body).toBe(200);
    const s = await vraie(p.code);
    expect(s.combat).toBeNull();
    expect(s.phase === 'termine' || s.activePlayer === 'P2').toBe(true);
  });

  it('ne raconte pas à l’un les tours joués par l’ordinateur', async () => {
    const { thibaut, agathe, code } = await partieLancee(built, { ia: 1 });
    await thibaut.finir();
    for (let j = 0; j < 4; j++) {
      const r = await (j % 2 === 0 ? agathe : thibaut).finir();
      const moi = j % 2 === 0 ? 'P2' : 'P1';
      const s = await vraie(code);
      const secrets = s.journal
        .filter((l) => l.player !== null && l.player !== moi && l.portee !== 'publique')
        .map((l) => l.text);
      const permis = new Set(s.journal.filter((l) => l.player === null || l.player === moi || l.portee === 'publique').map((l) => l.text));
      expect(r.journal.filter((t) => secrets.includes(t) && !permis.has(t))).toEqual([]);
    }
  });

  it('rend les comptes entiers une fois la partie finie', async () => {
    const { thibaut, agathe, code } = await partieLancee(built);
    await thibaut.jouer({ type: 'Surrender' });
    const vrai = await vraie(code);
    expect(vrai.phase).toBe('termine');
    expect((await vuePar(agathe, code)).players.P1.resources).toEqual(vrai.players.P1.resources);
  });
});

/* ── L'écran d'un navigateur ────────────────────────────────────────────── */

describe('l’écran qui joue avant la réponse', () => {
  it('ne plante jamais, et retombe presque toujours juste', async () => {
    const { thibaut, agathe, code } = await partieLancee(built, { ia: 1 });
    const monde = buildWorld(TEST_SEED);
    const bilan = { ordres: 0, memeVerdict: 0, memeVue: 0 };
    const ecarts: string[] = [];

    for (let tour = 0; tour < 24; tour++) {
      const s = await vraie(code);
      if (s.phase === 'termine') break;
      const moi = s.activePlayer;
      const qui = moi === 'P1' ? thibaut : agathe;
      let vue = await vuePar(qui, code);

      const ordres: Command[] = runBotTurn(structuredClone(s), monde, moi).commands;
      if (ordres.at(-1)?.type !== 'EndTurn') ordres.push({ type: 'EndTurn' });
      for (const ordre of ordres) {
        const local = applyCommand(structuredClone(vue), ordre, monde);
        const r = await qui.jouer(ordre);
        if (r.statusCode !== 200) break;
        const servi = deserializeState((JSON.parse(r.body) as PartyCommandPayload).etat.etat);
        bilan.ordres++;
        if (local.ok) bilan.memeVerdict++;

        // Jamais de fausse fin : l'écran de victoire ne se rattrape pas.
        const finLocale = local.events.some((e) => e.type === 'GameEnded');
        if (servi.phase !== 'termine') expect(finLocale, JSON.stringify(ordre)).toBe(false);

        if (ordre.type !== 'EndTurn') {
          const mien = (g: GameState): string =>
            JSON.stringify([
              g.players[moi].resources,
              g.players[moi].heroes.map((u) => g.heroes[u]),
              g.players[moi].towns.map((u) => g.towns[u]),
              g.phase,
              g.combat,
            ]);
          if (local.ok && mien(local.state) === mien(servi)) bilan.memeVue++;
          else ecarts.push(`${ordre.type} ${local.error ?? ''}`);
        } else bilan.memeVue++;
        vue = servi;
      }
    }
    expect(bilan.ordres).toBeGreaterThan(100);
    expect(bilan.memeVerdict / bilan.ordres, ecarts.join(' | ')).toBeGreaterThan(0.98);
    expect(bilan.memeVue / bilan.ordres, ecarts.join(' | ')).toBeGreaterThan(0.95);
  }, 120_000);
});
