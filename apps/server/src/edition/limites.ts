/**
 * Un site ouvert à tous reçoit aussi des robots. Le jeu de la famille compte par cookie, et un cookie neuf ne coûte rien :
 * ici, on compte d'abord par adresse. Large à la minute, car une école entière partage la sienne ; serré sur ce qui écrit.
 */
import { PARTIES_API } from '@auvergne/protocol';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ServerContext } from '../context.js';
import { sendError } from '../errors.js';
import { RateLimiter, type RateVerdict } from '../rate-limit.js';
import { PostgresStorage } from '../storage/postgres.js';
import { clearIdentityCookie, demandeSeulement } from '../identity.js';
import { adresseDe } from './adresse.js';
import { limitesDe } from './index.js';

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
/* les téléphones d'un même opérateur sortent souvent par la même adresse : on y compte large */
export const SEUILS = { requetes: 1200, tables: 20, inconnus: 300, octets: 200 * 1024 * 1024, codesRates: 60 } as const;
/** Au-delà, on refuse d'écrire plutôt que de remplir le disque : les parties en cours continuent sur l'appareil. */
const BASE_MAX_MO = Number(process.env['BASE_MAX_MO']) || 4000;
/** Ce que pèsent vraiment les parties gardées : la taille de la base, elle, ne redescend pas quand on efface. */
export const POIDS = `SELECT
  (SELECT coalesce(sum(pg_column_size(state) + pg_column_size(commands)), 0) FROM save_blobs) + (SELECT coalesce(sum(pg_column_size(thumbnail)), 0) FROM saves)
  + (SELECT coalesce(sum(pg_column_size(etat)), 0) FROM parties) + (SELECT coalesce(sum(pg_column_size(etat)), 0) FROM partie_etats) AS n`;

const refuser = async (reply: FastifyReply, v: RateVerdict): Promise<void> => {
  reply.header('retry-after', v.retryAfter);
  await sendError(reply, 'trop_de_requetes', 'Too many requests from here at once. Breathe, then try again.', { secondes: v.retryAfter });
};

/** À poser avant que l'identité ne se donne : une requête refusée n'en reçoit pas. */
export function limiterParAdresse(app: FastifyInstance, ctx: ServerContext): void {
  const requetes = new RateLimiter(SEUILS.requetes, MINUTE);
  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return;
    const v = requetes.hit(adresseDe(request, ctx.config.trustProxy));
    if (!v.allowed) await refuser(reply, v);
  });
}

/** À poser après : il faut savoir si l'on connaît le visiteur. */
export function limiterCeQuiEcrit(app: FastifyInstance, ctx: ServerContext): void {
  const tables = new RateLimiter(SEUILS.tables, HEURE);
  const inconnus = new RateLimiter(SEUILS.inconnus, HEURE);
  const octets = new RateLimiter(SEUILS.octets, HEURE);
  let plein = false;
  const { storage } = ctx;
  if (storage instanceof PostgresStorage) {
    const peser = (): void => void storage.bassin.query<{ n: string }>(POIDS).then((r) => { plein = Number(r.rows[0]?.n ?? 0) > BASE_MAX_MO * 1024 * 1024; }).catch(() => undefined);
    const battement = setInterval(peser, MINUTE);
    battement.unref();
    app.addHook('onReady', async () => peser());
    app.addHook('onClose', async () => clearInterval(battement));
  }
  app.addHook('onRequest', async (request, reply) => {
    if (reply.sent || !request.url.startsWith('/api/')) return;
    const a = adresseDe(request, ctx.config.trustProxy);
    /* chaque identité donnée compte, même par une simple lecture : sinon il suffirait d'en demander une avant d'écrire */
    if (request.identityIsNew && !demandeSeulement(request)) {
      const v = inconnus.hit(a);
      if (!v.allowed) {
        clearIdentityCookie(reply);
        return refuser(reply, v);
      }
    }
    if (request.method === 'GET' || request.method === 'DELETE') return;
    const chemin = request.url.split('?')[0]!;
    const ouvre = chemin === PARTIES_API.racine || chemin.endsWith('/revanche');
    if (plein && (ouvre || chemin.startsWith('/api/saves/'))) {
      await sendError(reply, 'stockage_indisponible', 'Our shelves are full for now. Your game stays safe on this device.');
      return;
    }
    /* un envoi qui tait sa taille compte pour le plus gros possible */
    const poids = Number(request.headers['content-length'] ?? limitesDe(true).octets);
    const v = ouvre ? tables.hit(a) : request.method === 'PUT' && chemin.startsWith('/api/saves/') ? octets.hit(a, poids) : null;
    if (v && !v.allowed) await refuser(reply, v);
  });
}

/** Les codes de table se lisent à voix haute, donc se devinent : passé quelques dizaines d'essais ratés, on répond pareil à tous. */
export interface Devinettes {
  ratee(request: FastifyRequest): void;
  trop(request: FastifyRequest): boolean;
}
export function devinettes(derriereRailway: boolean): Devinettes {
  const rates = new RateLimiter(SEUILS.codesRates, HEURE);
  return { ratee: (r) => void rates.hit(adresseDe(r, derriereRailway)), trop: (r) => rates.plein(adresseDe(r, derriereRailway)) };
}
