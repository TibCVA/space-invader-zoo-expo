/**
 * Un site ouvert à tous reçoit aussi des robots. Le jeu de la famille compte par cookie, et un cookie neuf ne coûte rien :
 * ici, on compte d'abord par adresse. Large à la minute, car une école entière partage la sienne ; serré sur ce qui écrit.
 */
import { PARTIES_API } from '@auvergne/protocol';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ServerContext } from '../context.js';
import { sendError } from '../errors.js';
import { RateLimiter, type RateVerdict } from '../rate-limit.js';
import { PostgresStorage } from '../storage/postgres.js';
import { adresseDe } from './adresse.js';

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
export const SEUILS = { requetes: 1200, tables: 20, inconnusQuiEcrivent: 40 } as const;
/** Au-delà, on refuse d'écrire plutôt que de remplir le disque : les parties en cours continuent sur l'appareil. */
const BASE_MAX_MO = Number(process.env['BASE_MAX_MO'] ?? 4000);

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
  const inconnus = new RateLimiter(SEUILS.inconnusQuiEcrivent, HEURE);
  let plein = false;
  const { storage } = ctx;
  if (storage instanceof PostgresStorage) {
    const peser = (): void => void storage.bassin.query<{ n: string }>('SELECT pg_database_size(current_database()) n').then((r) => { plein = Number(r.rows[0]?.n ?? 0) > BASE_MAX_MO * 1024 * 1024; }).catch(() => undefined);
    const battement = setInterval(peser, 5 * MINUTE);
    battement.unref();
    app.addHook('onReady', async () => peser());
    app.addHook('onClose', async () => clearInterval(battement));
  }
  app.addHook('onRequest', async (request, reply) => {
    if (reply.sent || request.method === 'GET' || request.method === 'DELETE' || !request.url.startsWith('/api/')) return;
    const chemin = request.url.split('?')[0]!;
    const ouvre = chemin === PARTIES_API.racine || chemin.endsWith('/revanche');
    if (plein && (ouvre || chemin.startsWith('/api/saves/'))) {
      await sendError(reply, 'stockage_indisponible', 'Our shelves are full for now. Your game stays safe on this device.');
      return;
    }
    const a = adresseDe(request, ctx.config.trustProxy);
    const v = ouvre ? tables.hit(a) : request.identityIsNew ? inconnus.hit(a) : null;
    if (v && !v.allowed) await refuser(reply, v);
  });
}
