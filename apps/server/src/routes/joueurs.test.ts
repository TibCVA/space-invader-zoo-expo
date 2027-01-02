/** Le nom, le pays, le code d'un appareil à l'autre, et des points que personne ne déclare soi-même. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGame, type GameState, type PlayerId } from '@auvergne/engine';
import { API, BAREME, JOUEURS_API, PAYS, deserializeState, serializeState, stateHash, type ClassementPayload, type CodePayload, type ComptePayload, type JoueurPayload } from '@auvergne/protocol';
import { Classement, compter } from '../classement.js';
import { Cousin, partieLancee, startTestServer, testGame, testSetup, testUpload, testWorld, type TestServer } from '../testkit.js';
import { estGrossier } from './joueurs.js';

let srv: TestServer;
beforeAll(async () => {
  srv = await startTestServer();
  srv.ctx.limiter.hit = () => ({ allowed: true, limit: 0, remaining: 0, retryAfter: 0 });
});
afterAll(async () => await srv.stop());

/** Un visiteur et son navigateur. */
class Visiteur extends Cousin {
  constructor(s: TestServer) {
    super(s, () => '');
  }
  async demande<T>(method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object): Promise<{ statut: number; corps: T & { erreur?: string; code?: string } }> {
    const r = await this.appel(method as 'GET', url, payload);
    return { statut: r.statusCode, corps: JSON.parse(r.body) as T & { erreur?: string; code?: string } };
  }
  async nommer(nom: string, pays = 'FR') {
    return await this.demande<JoueurPayload>('PUT', JOUEURS_API.joueur, { nom, pays });
  }
  async tableau(pays?: string): Promise<ClassementPayload> {
    return (await this.demande<ClassementPayload>('GET', `${JOUEURS_API.classement}${pays ? `?pays=${pays}` : ''}`)).corps;
  }
}

/** Une partie finie au jour dit, gagnée par `gagnant`. */
function finie(gagnant: PlayerId, jour = 40, seed = 1, etat: GameState = createGame(testSetup(seed), testWorld())): GameState {
  const s = structuredClone(etat);
  Object.assign(s, { phase: 'termine', winner: gagnant, turn: jour, endReason: 'Dernière bannière debout.' });
  for (const p of Object.values(s.players)) p.alive = p.id === gagnant;
  s.hash = stateHash(s);
  return s;
}

/** Garde une partie finie au serveur, commencée il y a `minutes`. */
async function garder(v: Visiteur, etat: GameState, id: string, minutes = 60): Promise<void> {
  await v.demande('PUT', API.save(id), testUpload({ id, state: { ...etat, phase: 'aventure', hash: stateHash({ ...etat, phase: 'aventure' }) } }));
  const identite = (v.cookie ?? '').split('=')[1]!.split('.')[0]!;
  const save = (await srv.ctx.storage.getSave(identite, id))!;
  await srv.ctx.storage.putSave(identite, { ...save, slot: { ...save.slot, createdAt: new Date(Date.now() - minutes * 60_000).toISOString() } });
  expect((await v.demande('PUT', API.save(id), testUpload({ id, state: etat }))).statut).toBe(200);
}

describe('le barème', () => {
  const s = finie('P1');
  it('une maison d’ordinateur battue en grande guerre, et gagnée : 20 × 2 × 2', () => {
    expect(compter(s, 'P1', false)).toEqual({ points: 80, victoire: true, rang: 1, maisons: 2, cousins: 0, ordinateurs: 1, guerre: true });
    expect(compter(s, 'P2', false)).toMatchObject({ points: 0, victoire: false, rang: 2 });
  });
  it('un adversaire plus fort rapporte plus, un cousin encore plus, soi-même rien', () => {
    const expert = structuredClone(s);
    expert.players.P2.aiProfile = 'expert';
    expect(compter(expert, 'P1', false)?.points).toBe(200);
    expert.players.P2.kind = 'humain';
    expect(compter(expert, 'P1', true)?.points).toBe(240);
    expect(compter(expert, 'P1', false)?.points).toBe(0);
    expect(compter(expert, 'P1', true, new Set<PlayerId>(['P2']))?.points).toBe(0);
  });
  it('rien pour une partie en cours, ni pour une partie rendue la première semaine', () => {
    expect(compter(testGame(2), 'P1', false)).toBeNull();
    expect(compter(finie('P1', 7), 'P1', false)?.points).toBe(0);
  });
});

describe('dire son nom', () => {
  it('on est inconnu, sans même recevoir de cookie, puis on est quelqu’un', async () => {
    const v = new Visiteur(srv);
    expect((await v.demande<JoueurPayload>('GET', JOUEURS_API.joueur)).corps.joueur).toBeNull();
    await v.tableau();
    expect(v.cookie).toBeNull();
    expect((await v.nommer('  Élodie   du  Lac ', 'BE')).corps.joueur).toEqual({ nom: 'Élodie du Lac', pays: 'BE' });
    expect((await v.demande<JoueurPayload>('GET', JOUEURS_API.joueur)).corps.joueur).toEqual({ nom: 'Élodie du Lac', pays: 'BE' });
  });
  it('un nom ne se prend qu’une fois, accents et majuscules compris ; on peut changer le sien', async () => {
    const [a, b] = [new Visiteur(srv), new Visiteur(srv)];
    await a.nommer('Loïc');
    expect(await b.nommer('LOIC')).toMatchObject({ statut: 409, corps: { code: 'nom_pris' } });
    expect((await a.nommer('loïc', 'CH')).corps.joueur).toEqual({ nom: 'loïc', pays: 'CH' });
    expect((await b.nommer('Loïc II')).statut).toBe(200);
  });
  it('une inscription dont la réponse s’est perdue se refait, même sous un cookie neuf', async () => {
    const [perdu, revenu, autre] = [new Visiteur(srv), new Visiteur(srv), new Visiteur(srv)];
    const envoi = { nom: 'Mathurine', pays: 'FR', jeton: 'a'.repeat(32) };
    expect((await perdu.demande('PUT', JOUEURS_API.joueur, envoi)).statut).toBe(200);
    expect((await revenu.demande<JoueurPayload>('PUT', JOUEURS_API.joueur, envoi)).corps.joueur).toEqual({ nom: 'Mathurine', pays: 'FR' });
    expect(revenu.cookie).not.toBe(perdu.cookie);
    expect(await autre.demande('PUT', JOUEURS_API.joueur, { ...envoi, jeton: 'b'.repeat(32) })).toMatchObject({ statut: 409, corps: { code: 'nom_pris' } });
    const ensemble = [new Visiteur(srv), new Visiteur(srv)];
    const r = await Promise.all(ensemble.map((v) => v.demande('PUT', JOUEURS_API.joueur, { nom: 'Blaise', pays: 'FR', jeton: 'c'.repeat(32) })));
    expect(r.map((x) => x.statut)).toEqual([200, 200]);
  });
  it('refuse ce qui n’est pas un nom ou pas un pays, en français', async () => {
    const v = new Visiteur(srv);
    for (const nom of ['', ' ', 'A', '123', '<b>Paul</b>', 'Paul\u202Eluap', 'x'.repeat(21), 'gros connard']) {
      const r = await v.nommer(nom);
      expect([nom, r.statut, r.corps.code]).toEqual([nom, 400, 'nom_invalide']);
    }
    for (const pays of ['', 'fr', 'ZZ', 'France']) expect((await v.nommer('Paul', pays)).statut).toBe(400);
    expect(v.cookie === null || (await v.demande<JoueurPayload>('GET', JOUEURS_API.joueur)).corps.joueur === null).toBe(true);
    for (const nom of ['Constance', 'Hercule', 'Peter', 'Анна', 'مريم', 'O’Neil', 'Jean-Luc']) expect(estGrossier(nom)).toBe(false);
    expect((await v.nommer('Анна', 'BG')).statut).toBe(200);
  });
  it('un même code sert d’un appareil à l’autre, une seule fois', async () => {
    const [iphone, pc, voleur] = [new Visiteur(srv), new Visiteur(srv), new Visiteur(srv)];
    expect((await iphone.demande('POST', JOUEURS_API.code)).statut).toBe(403);
    await iphone.nommer('Roxane');
    const { code } = (await iphone.demande<CodePayload>('POST', JOUEURS_API.code)).corps;
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
    expect((await pc.demande<JoueurPayload>('POST', JOUEURS_API.lier, { code: ` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)}` })).corps.joueur).toEqual({ nom: 'Roxane', pays: 'FR' });
    expect(await voleur.demande('POST', JOUEURS_API.lier, { code })).toMatchObject({ statut: 404, corps: { code: 'code_perime' } });
    expect(pc.cookie).not.toBe(iphone.cookie);
  });
  it('on se retire quand on veut', async () => {
    const v = new Visiteur(srv);
    await v.nommer('Passant');
    await garder(v, finie('P1', 40, 77), 'p');
    expect((await v.tableau()).lignes.some((l) => l.nom === 'Passant')).toBe(true);
    await v.demande('DELETE', JOUEURS_API.joueur);
    const t = await v.tableau();
    expect([t.moi, t.lignes.some((l) => l.nom === 'Passant')]).toEqual([null, false]);
  });
});

describe('le classement', () => {
  it('range par points, filtre par pays, et ne montre aucun identifiant', async () => {
    const [a, b, c] = [new Visiteur(srv), new Visiteur(srv), new Visiteur(srv)];
    await a.nommer('Mathilde', 'FR');
    await b.nommer('Auguste', 'BE');
    await c.nommer('Spectateur', 'BE');
    await garder(a, finie('P1', 40, 10), 'a');
    await garder(b, finie('P1', 40, 11), 'b1');
    await garder(b, finie('P1', 40, 12), 'b2');
    const t = await a.tableau();
    const noms = t.lignes.map((l) => l.nom);
    expect(noms.indexOf('Auguste')).toBeLessThan(noms.indexOf('Mathilde'));
    expect(noms).not.toContain('Spectateur'); // inscrit, jamais montré tant qu'il n'a rien fini
    expect(t.moi).toMatchObject({ nom: 'Mathilde', points: 80, victoires: 1, parties: 1, moi: true });
    expect(t.inscrits).toBeGreaterThan(t.classes);
    const belges = await a.tableau('BE');
    expect(belges.lignes.map((l) => [l.rang, l.nom, l.points])).toEqual([[1, 'Auguste', 160]]);
    expect((await c.tableau()).moi).toMatchObject({ nom: 'Spectateur', rang: null, points: 0 });
    expect(Object.keys(t.lignes[0]!).sort()).toEqual(['moi', 'nom', 'parties', 'pays', 'points', 'rang', 'victoires']);
  });
  it('compte une partie solo une seule fois, et seulement si elle a été jouée', async () => {
    const v = new Visiteur(srv);
    await v.nommer('Tristan');
    await garder(v, finie('P1', 40, 20), 'vraie');
    for (let i = 0; i < 2; i++) expect((await v.demande<ComptePayload>('POST', JOUEURS_API.compter, { id: 'vraie' })).corps).toMatchObject({ compte: { points: 80 }, moi: { points: 80, parties: 1 } });
    await garder(v, finie('P1', 40, 20), 'copie'); // la même partie sous un autre emplacement
    await garder(v, finie('P1', 40, 21), 'eclair', 1); // sortie du chapeau en une minute
    expect((await v.demande<ComptePayload>('POST', JOUEURS_API.compter, { id: 'eclair' })).corps).toMatchObject({ compte: null, raison: 'Cette partie a été trop courte pour compter.' });
    expect((await v.demande<ComptePayload>('POST', JOUEURS_API.compter, { id: 'nulle-part' })).corps.compte).toBeNull();
    const salon = finie('P1', 40, 22);
    salon.players.P2.kind = 'humain';
    salon.hash = stateHash(salon);
    await garder(v, salon, 'canape'); // deux sur le même écran : à qui donner les points ?
    expect((await v.demande<ComptePayload>('POST', JOUEURS_API.compter, { id: 'canape' })).corps.compte).toBeNull();
    expect((await v.tableau()).moi).toMatchObject({ points: 80, parties: 1 });
  });
  it('jouée sans réseau et reçue d’un coup, elle compte si son journal le montre', async () => {
    const v = new Visiteur(srv);
    await v.nommer('Dans le train');
    const jouee = testUpload({ id: 'train', state: finie('P1', 40, 50) });
    await v.demande('PUT', API.save('train'), { ...jouee, commands: Array.from({ length: 80 }, () => ({ type: 'EndTurn' })) });
    expect((await v.demande<ComptePayload>('POST', JOUEURS_API.compter, { id: 'train' })).corps).toMatchObject({ compte: { points: 80 }, moi: { parties: 1 } });
  });
  it('sa maison tombée devant deux ordinateurs, la partie est finie : jouée, et perdue', async () => {
    const v = new Visiteur(srv);
    await v.nommer('Vaincue');
    const s = structuredClone(testGame(60));
    Object.assign(s, { turn: 20 });
    s.players.P1.alive = false;
    s.hash = stateHash(s);
    await garder(v, s, 'perdue');
    expect((await v.demande<ComptePayload>('POST', JOUEURS_API.compter, { id: 'perdue' })).corps).toMatchObject({ compte: { points: 0, victoire: false, rang: 2 }, moi: { points: 0, parties: 1 } });
  });
  it('qui dit son nom après coup retrouve ses parties finies', async () => {
    const v = new Visiteur(srv);
    await garder(v, finie('P1', 40, 30), 'avant');
    expect((await v.tableau()).moi).toBeNull();
    await v.nommer('Capucine');
    expect((await v.tableau()).moi).toMatchObject({ points: 80, parties: 1 });
  });
  it('une vraie partie en ligne se compte toute seule, pour chaque cousin encore à sa place', async () => {
    const { code, thibaut, agathe } = await partieLancee(srv);
    const nommer = async (c: Cousin, nom: string): Promise<void> => void (await c.appel('PUT' as 'GET', JOUEURS_API.joueur, { nom, pays: 'FR' }));
    await nommer(thibaut, 'Thibaut en ligne');
    await nommer(agathe, 'Agathe en ligne');
    /* on avance la partie à la veille de sa fin : il ne reste à Agathe qu'à rendre les armes */
    const party = (await srv.ctx.storage.getParty(code))!;
    const s = deserializeState(party.etat!);
    s.turn = 30;
    s.activePlayer = 'P2';
    s.hash = stateHash(s);
    await srv.ctx.storage.putParty({ ...party, etat: serializeState(s), hash: s.hash, activePlayer: 'P2' });
    const r = await agathe.jouer({ type: 'Surrender' } as never);
    const fin = (await srv.ctx.storage.getParty(code))!;
    if (fin.statut !== 'terminee') throw new Error(`la partie devait finir : ${r.body.slice(0, 300)}`);
    const t = JSON.parse((await thibaut.appel('GET', JOUEURS_API.classement)).body) as ClassementPayload;
    expect(t.moi).toMatchObject({ points: 240, victoires: 1, parties: 1 });
    expect(JSON.parse((await agathe.appel('POST', JOUEURS_API.compter, { code })).body)).toMatchObject({ compte: { points: 0, rang: 2, maisons: 2 }, moi: { parties: 1, victoires: 0 } });
    expect(JSON.parse((await new Visiteur(srv).appel('POST', JOUEURS_API.compter, { code })).body)).toMatchObject({ compte: null });

    /* le téléphone de Thibaut, entré par son lien privé, porte un autre nom : on ne lui annonce pas des points qu'il n'a pas */
    const tel = new Visiteur(srv);
    await tel.nommer('Thibaut au téléphone');
    const identite = tel.cookie!.split('=')[1]!.split('.')[0]!;
    await srv.ctx.storage.putParty({ ...fin, appareils: { ...fin.appareils, [identite]: 'P1' } });
    expect((await tel.demande<ComptePayload>('POST', JOUEURS_API.compter, { code })).corps).toMatchObject({ compte: null, raison: 'Ces points vont à Thibaut en ligne, qui a pris cette maison sur un autre appareil.' });

    /* et si Agathe n'était que son second appareil, il ne s'est battu que lui-même */
    const lien = JSON.parse((await thibaut.appel('POST', JOUEURS_API.code)).body) as CodePayload;
    expect((await agathe.appel('POST', JOUEURS_API.lier, { code: lien.code })).statusCode).toBe(200);
    expect((JSON.parse((await thibaut.appel('GET', JOUEURS_API.classement)).body) as ClassementPayload).moi).toMatchObject({ points: 0, parties: 1 });
  });
});

it('entre inconnus, une maison qui n’a fait que finir ses tours ne rapporte rien', async () => {
  for (const [ordres, points] of [[0, 0], [BAREME.jours, 240]] as const) {
    const s = structuredClone(testGame(70 + ordres));
    Object.assign(s, { turn: 30, phase: 'termine', winner: 'P1' });
    s.players.P2.kind = 'humain';
    const coup = (joueur: string, type: string) => ({ joueur, ok: true, commande: { type } });
    const party = {
      code: 'DEUX-SEULS', statut: 'terminee', etat: serializeState(s), termineeLe: null, majLe: '2027-01-02T00:00:00Z',
      joueurs: [{ slot: 'P1', kind: 'humain', identite: 'a' }, { slot: 'P2', kind: 'humain', identite: 'b' }],
      commandes: [...Array.from({ length: 30 }, () => [coup('P1', 'MoveHero'), coup('P2', 'EndTurn')]).flat(), ...Array.from({ length: ordres }, () => coup('P2', 'MoveHero'))],
    };
    const notes: number[] = [];
    const memoire = { getParty: async () => party, getJoueur: async (i: string) => ({ id: i, nom: i }), putResultat: async (r: { joueur: string; points: number }) => void (r.joueur === 'a' && notes.push(r.points)) };
    await new Classement(memoire as never, () => undefined, true).partieEnLigne(party as never);
    await new Classement(memoire as never).partieEnLigne(party as never);
    expect(notes).toEqual([points, 240]);
  }
});

it('chaque pays a son drapeau, et chaque drapeau son pays', async () => {
  const { readdir } = await import('node:fs/promises');
  const la = (await readdir(new URL('../../../client/public/img/drapeaux/', import.meta.url))).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, 2)).sort();
  expect(la).toEqual([...PAYS].sort());
  expect(new Set(PAYS).size).toBe(PAYS.length);
});
