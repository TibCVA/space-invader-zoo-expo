/**
 * Mon nom, mon pays, et le classement mondial.
 *
 *  - `GET    /api/joueur`            — qui suis-je, d'après mon cookie ;
 *  - `PUT    /api/joueur`            — je dis mon nom et mon pays, ou j'en change ;
 *  - `DELETE /api/joueur`            — je me retire du classement ;
 *  - `POST   /api/joueur/code`       — un code pour mon autre appareil ;
 *  - `POST   /api/joueur/lier`       — je suis celui de ce code ;
 *  - `GET    /api/classement`        — le tableau ;
 *  - `POST   /api/classement/partie` — compter une partie finie.
 *
 * Le nom et le pays sont publics dès la première partie finie, et l'écran qui
 * les demande le dit. Un nom sans partie finie n'apparaît nulle part : inscrire
 * mille noms d'un coup ne salit pas le tableau.
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ALPHABET_DU_CODE, CODE_MINUTES, ClassementQuerySchema, CompterSchema, InscriptionSchema, JOUEURS_API, LierSchema, parseOrMessages, type ClassementPayload, type CodePayload, type ComptePayload, type JoueurPayload } from '@auvergne/protocol';
import type { ServerContext } from '../context.js';
import { exigerNomCorrect } from '../edition/noms.js';
import { HttpError, MESSAGES, fail } from '../errors.js';
import { RateLimiter } from '../rate-limit.js';
import { describe, type StoredJoueur } from '../storage/index.js';

/** Combien de lignes le tableau montre. */
const LIGNES = 100;
const HEURE = 3_600_000;

/** Ce qu'aucun enfant ne devrait lire en tête du classement. Mots entiers seulement : « Constance » et « Hercule » passent. */
const GROS_MOTS = new Set(
  'connard connasse salope salaud pute putain encule enculee enculer nique niquer ntm fdp batard couille couilles merde merdeux pede negre negro bougnoule youpin hitler nazi fuck fucker fucking shit bitch cunt nigger nigga asshole whore slut puta mierda scheisse'.split(' '),
);
export const estGrossier = (nom: string): boolean =>
  nom.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z]+/).some((mot) => GROS_MOTS.has(mot));

export function registerJoueurRoutes(app: FastifyInstance, ctx: ServerContext): void {
  /* l'adresse réseau, et non le cookie : un cookie neuf ne coûte rien. Une maison de vacances entière tient dedans */
  const inscriptions = new RateLimiter(60, HEURE);
  const essais = new RateLimiter(30, HEURE);
  /* et tous ensemble : six signes ne se devinent pas à ce rythme, d'où que viennent les essais */
  const tousLesEssais = new RateLimiter(600, HEURE);
  const codes = new Map<string, { joueur: string; fin: number }>();
  /** L'adresse que le relais de Railway a vue : la première de `X-Forwarded-For` peut être inventée par le visiteur. */
  const adresse = (request: FastifyRequest): string => {
    const vue = ctx.config.trustProxy ? request.headers['x-real-ip'] : undefined;
    return typeof vue === 'string' && vue !== '' ? vue : request.ip;
  };

  /** Le stockage muet se dit : pris pour « inconnu », il ferait redonner un nom déjà pris. */
  const ouFaillir = async <T>(travail: Promise<T>, log: { error(o: object, m: string): void }): Promise<T> => {
    try {
      return await travail;
    } catch (err) {
      if (err instanceof HttpError) throw err;
      log.error({ raison: describe(err) }, 'registre des joueurs injoignable');
      throw new HttpError('stockage_indisponible', MESSAGES.stockageIndisponible);
    }
  };
  const public_ = (j: StoredJoueur | null): JoueurPayload => ({ joueur: j === null ? null : { nom: j.nom, pays: j.pays } });

  app.get(JOUEURS_API.joueur, async (request, reply) => reply.header('cache-control', 'no-store').send(public_(await ouFaillir(ctx.storage.getJoueur(request.identity), request.log))));

  app.put(JOUEURS_API.joueur, async (request, reply) => {
    const body = parseOrMessages(InscriptionSchema, request.body);
    if (!body.ok) fail('nom_invalide', body.messages[0] ?? MESSAGES.requeteInvalide, { champs: body.champs });
    const { nom, pays, jeton } = body.value;
    exigerNomCorrect(ctx.config.publique, nom);
    if (estGrossier(nom)) fail('nom_invalide', 'Mimi a lu ce nom par-dessus votre épaule. Elle en voudrait un autre.');
    const avant = await ouFaillir(ctx.storage.getJoueur(request.identity), request.log);
    if (avant === null && !inscriptions.hit(adresse(request)).allowed) fail('trop_de_requetes', 'Trop de nouveaux joueurs d’un coup depuis ici. Réessayez dans une heure.');
    const joueur: StoredJoueur = { id: avant?.id ?? (jeton === undefined ? randomBytes(12).toString('hex') : createHash('sha256').update(jeton).digest('hex').slice(0, 24)), nom, pays, creeLe: avant?.creeLe ?? new Date().toISOString() };
    const inscrire = (): Promise<boolean> => ouFaillir(ctx.storage.putJoueur(request.identity, joueur), request.log);
    /* deux fois : le même envoi, parti en double, a pu prendre ce nom une seconde plus tôt */
    if (!(await inscrire()) && !(await inscrire())) fail('nom_pris', `${nom}, il y en a déjà un au classement. Ajoutez un mot qui vous distingue. Si c’est vous, sur un autre appareil, touchez « J’ai déjà un nom ».`);
    if (avant === null) await ctx.classement.rattraper(request.identity);
    ctx.classement.oublier();
    return reply.header('cache-control', 'no-store').send(public_(joueur));
  });

  app.delete(JOUEURS_API.joueur, async (request, reply) => {
    const joueur = await ouFaillir(ctx.storage.getJoueur(request.identity), request.log);
    if (joueur !== null) await ouFaillir(ctx.storage.deleteJoueur(joueur.id), request.log);
    ctx.classement.oublier();
    return reply.header('cache-control', 'no-store').send(public_(null));
  });

  app.post(JOUEURS_API.code, async (request, reply) => {
    const joueur = await ouFaillir(ctx.storage.getJoueur(request.identity), request.log);
    if (joueur === null) fail('joueur_inconnu', 'Dites-nous d’abord votre nom.');
    const maintenant = Date.now();
    for (const [c, v] of codes) if (v.fin < maintenant || v.joueur === joueur.id) codes.delete(c);
    const code = Array.from({ length: 6 }, () => ALPHABET_DU_CODE[randomInt(ALPHABET_DU_CODE.length)]).join('');
    codes.set(code, { joueur: joueur.id, fin: maintenant + CODE_MINUTES * 60_000 });
    const payload: CodePayload = { code, minutes: CODE_MINUTES };
    return reply.header('cache-control', 'no-store').send(payload);
  });

  app.post(JOUEURS_API.lier, async (request, reply) => {
    const body = parseOrMessages(LierSchema, request.body);
    if (!body.ok) fail('code_invalide', body.messages[0] ?? MESSAGES.requeteInvalide);
    if (!essais.hit(adresse(request)).allowed || !tousLesEssais.hit('tous').allowed) fail('trop_de_requetes', 'Trop de codes essayés. Réessayez dans une heure.');
    const trouve = codes.get(body.value.code);
    const lien = trouve === undefined || trouve.fin < Date.now() ? null : await ouFaillir(ctx.storage.lierAppareil(request.identity, trouve.joueur), request.log);
    if (lien === null) fail('code_perime', `Ce code n’existe pas, ou plus. Il ne vit que ${CODE_MINUTES} minutes : redemandez-en un sur l’autre appareil.`);
    codes.delete(body.value.code);
    /* l'ancien nom vit encore ailleurs : les parties d'ici sont déjà à lui */
    if (lien === 'reuni') await ctx.classement.rattraper(request.identity);
    ctx.classement.oublier();
    return reply.header('cache-control', 'no-store').send(public_(await ouFaillir(ctx.storage.getJoueur(request.identity), request.log)));
  });

  app.get(JOUEURS_API.classement, async (request, reply) => {
    const query = parseOrMessages(ClassementQuerySchema, request.query ?? {});
    if (!query.ok) fail('requete_invalide', query.messages[0] ?? MESSAGES.requeteInvalide);
    const payload = await ouFaillir(
      (async (): Promise<ClassementPayload> => {
        const { lignes, moi } = await ctx.classement.lire(await ctx.storage.getJoueur(request.identity), query.value.pays);
        return { lignes: lignes.slice(0, LIGNES), moi, classes: lignes.length, inscrits: await ctx.storage.countJoueurs() };
      })(),
      request.log,
    );
    return reply.header('cache-control', 'no-store').send(payload);
  });

  app.post(JOUEURS_API.compter, async (request, reply) => {
    const body = parseOrMessages(CompterSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0] ?? MESSAGES.requeteInvalide);
    const payload = await ouFaillir(
      (async (): Promise<ComptePayload> => {
        const verdict = 'code' in body.value ? await ctx.classement.enLigne(request.identity, body.value.code) : await ctx.classement.solo(request.identity, body.value.id);
        return { ...verdict, moi: (await ctx.classement.lire(await ctx.storage.getJoueur(request.identity))).moi };
      })(),
      request.log,
    );
    return reply.header('cache-control', 'no-store').send(payload);
  });
}
