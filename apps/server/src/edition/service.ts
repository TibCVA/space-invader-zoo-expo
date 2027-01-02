/** Tout ce que le service public ajoute à celui de la famille, posé en deux temps par `buildServer`. */
import type { FastifyInstance } from 'fastify';
import type { ServerContext } from '../context.js';
import { describe } from '../storage/index.js';
import { PostgresStorage } from '../storage/postgres.js';
import { limiterCeQuiEcrit, limiterParAdresse } from './limites.js';
import { faireLeMenage } from './menage.js';
import { registerMesures, registreMemoire, registrePostgres, TABLE_DES_MESURES } from './mesures.js';
import { casesVides, editeurDuService, registerPages } from './pages.js';

const JOUR = 86_400_000;

/** Un site ouvert à tous ne démarre pas à moitié réglé : sans clef, chaque mise en ligne perdrait les joueurs. */
export function exigerLesReglages(ctx: Pick<ServerContext, 'config' | 'secretDerived'>): void {
  const { config } = ctx;
  if (!config.publique || !config.production) return;
  const manque = [...(ctx.secretDerived ? ['SESSION_SECRET'] : []), ...(config.databaseUrl === null ? ['DATABASE_URL'] : [])];
  if (manque.length) throw new Error(`Édition publique : il manque ${manque.join(' et ')}.`);
}

export function avantLIdentite(app: FastifyInstance, ctx: ServerContext): void {
  if (!ctx.config.publique) return;
  limiterParAdresse(app, ctx);
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('strict-transport-security', 'max-age=15552000').header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    return payload;
  });
}

export function apresLIdentite(app: FastifyInstance, ctx: ServerContext): void {
  if (!ctx.config.publique) return;
  limiterCeQuiEcrit(app, ctx);
  const bassin = ctx.storage instanceof PostgresStorage ? ctx.storage.bassin : null;
  registerMesures(app, { registre: bassin ? registrePostgres(bassin) : registreMemoire(), clef: process.env['MESURES_CLEF'], derriereRailway: ctx.config.trustProxy });
  const editeur = editeurDuService();
  registerPages(app, editeur);
  const vides = casesVides(editeur);
  if (vides.length && ctx.config.production) app.log.warn({ vides }, 'mentions légales incomplètes : à remplir avant d’annoncer le site');
  if (!bassin) return;
  /* dès le départ : une copie de la base se restaure dans des tables qui existent */
  app.addHook('onReady', async () => void (await bassin.query(TABLE_DES_MESURES).catch((e: unknown) => app.log.warn({ raison: describe(e) }, 'compteurs : table remise à plus tard'))));
  const menage = (): void => void faireLeMenage(bassin).then((n) => n && app.log.info({ effacees: n }, 'ménage fait')).catch((e: unknown) => app.log.warn({ raison: describe(e) }, 'ménage remis à demain'));
  const battement = setInterval(menage, JOUR);
  battement.unref();
  /* on laisse la base s'installer */
  const premier = setTimeout(menage, 60_000);
  premier.unref();
  app.addHook('onClose', async () => { clearInterval(battement); clearTimeout(premier); });
}
