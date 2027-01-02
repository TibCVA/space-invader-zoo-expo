/**
 * LES RAPPELS, PAGE FERMÉE.
 *
 * Quand la main passe à un cousin qui n'est pas là, son téléphone reçoit un signal **vide** : ni nom, ni code de partie,
 * rien que le service de messagerie de son navigateur puisse lire. C'est `sw.js`, réveillé, qui vient demander ici ce
 * qui se passe et compose le message. On n'abonne que qui a touché « Me prévenir ».
 *
 * La clef qui signe les signaux naît au premier besoin et reste dans le stockage : aucun secret à poser à la main.
 */
import { createHash, createPrivateKey, generateKeyPairSync, sign, type JsonWebKey } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { RAPPELS_API, RappelSchema, parseOrMessages, type RappelsPayload } from '@auvergne/protocol';
import type { PlayerId } from '@auvergne/engine';
import type { ServerContext } from './context.js';
import { defenseEnCours, estPresent } from './defense.js';
import { fail } from './errors.js';
import { describe, estConfiee, seatOfIdentity, type StoredParty } from './storage/index.js';

/** Les messageries des navigateurs, et elles seules : une adresse libre ferait du serveur un relais. */
const MESSAGERIES = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
/** Un téléphone, une tablette, un ordinateur : au-delà, le plus ancien cède sa place. */
const MAX_POSTES = 5;
const DELAI_MS = 8_000;
/** Passé une journée, le signal n'a plus d'intérêt. */
const VIE_S = 86_400;

const b64 = (x: Buffer | string): string => Buffer.from(x).toString('base64url');
const noteDe = (identite: string): string => `postes:${identite}`;

/** Une adresse d'abonnement recevable. */
export function adresseRecevable(adresse: string): boolean {
  try {
    const u = new URL(adresse);
    return !/[^!-~]/.test(adresse) && u.protocol === 'https:' && u.port === '' && u.username === '' && MESSAGERIES.test(u.hostname);
  } catch {
    return false;
  }
}

/** La clef du comté, la même pour tous et pour toujours : en changer ferait taire tous les abonnés. */
const clefs = new WeakMap<ServerContext, Promise<JsonWebKey>>();
function clefDe(ctx: ServerContext): Promise<JsonWebKey> {
  /* une seule naissance, même si deux cousins s'abonnent au même instant ; un échec ne se retient pas */
  let c = clefs.get(ctx);
  if (!c) {
    c = lireOuCreer(ctx);
    clefs.set(ctx, c);
    c.catch(() => clefs.delete(ctx));
  }
  return c;
}
async function lireOuCreer(ctx: ServerContext): Promise<JsonWebKey> {
  const gardee = (await ctx.storage.getNote('clef-des-rappels')) as JsonWebKey | null;
  if (gardee?.d) return gardee;
  const neuve = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
  await ctx.storage.putNote('clef-des-rappels', neuve);
  return neuve;
}

/** Sa moitié publique, telle que les navigateurs la veulent. */
const publique = (k: JsonWebKey): string => b64(Buffer.concat([Buffer.from([4]), Buffer.from(k.x!, 'base64url'), Buffer.from(k.y!, 'base64url')]));

/** Le laissez-passer signé que la messagerie exige : pour qui, jusqu'à quand, de la part de qui. */
export function laissezPasser(clef: JsonWebKey, adresse: string, site: string, maintenant = Date.now()): string {
  const corps = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: new URL(adresse).origin, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: site }))}`;
  const signature = sign('sha256', Buffer.from(corps), { key: createPrivateKey({ key: clef, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${corps}.${b64(signature)}, k=${publique(clef)}`;
}

/** Le dernier cousin attendu dans chaque partie : on ne sonne qu'au passage de relais. */
const attendus = new Map<string, string>();

/** Qui l'on attend, et pourquoi. */
function attendu(p: StoredParty): { slot: PlayerId; clef: string } | null {
  if (p.statut !== 'en_cours') return null;
  const d = defenseEnCours(p);
  if (d?.etat === 'appel') return { slot: d.joueur, clef: `${d.joueur} aux remparts` };
  return p.activePlayer ? { slot: p.activePlayer, clef: p.activePlayer } : null;
}

/** La partie vient d'être écrite : si la main a changé, on prévient celui qui l'attend. Ne fait jamais échouer un coup. */
export async function sonner(ctx: ServerContext, p: StoredParty, request: FastifyRequest): Promise<void> {
  const a = attendu(p);
  const avant = attendus.get(p.code);
  if (!a) return void attendus.delete(p.code);
  if (attendus.size > 5_000) attendus.clear();
  attendus.set(p.code, a.clef);
  const siege = p.joueurs.find((s) => s.slot === a.slot);
  if (avant === a.clef || siege?.kind !== 'humain' || estConfiee(siege)) return;
  /* il est devant son écran, ou c'est lui qui vient d'agir */
  if (seatOfIdentity(p, request.identity)?.slot === a.slot || estPresent(p, a.slot)) return;
  const appareils = [siege.identite, ...Object.entries(p.appareils ?? {}).flatMap(([i, s]) => (s === a.slot ? [i] : []))];
  try {
    const site = `https://${request.host}`;
    await Promise.all([...new Set(appareils)].map((i) => (i ? prevenir(ctx, i, p.code, site) : undefined)));
  } catch (err) {
    request.log.warn({ raison: describe(err) }, 'rappel impossible');
  }
}

async function prevenir(ctx: ServerContext, identite: string, code: string, site: string): Promise<void> {
  const postes = await postesDe(ctx, identite);
  if (!postes.length) return;
  const clef = await clefDe(ctx);
  /* deux signaux de la même partie n'en font qu'un ; son nom est brouillé */
  const topic = createHash('sha256').update(`forez ${code}`).digest('base64url').slice(0, 24);
  const vivants = await Promise.all(
    postes.map(async (adresse) => {
      try {
        const r = await (ctx.poster ?? fetch)(adresse, {
          method: 'POST',
          headers: { authorization: laissezPasser(clef, adresse, site), ttl: String(VIE_S), urgency: 'high', topic },
          signal: AbortSignal.timeout(DELAI_MS),
        });
        /* abonnement retiré par le joueur ou par son téléphone */
        return r.status !== 404 && r.status !== 410;
      } catch {
        return true;
      }
    }),
  );
  if (vivants.includes(false)) await ctx.storage.putNote(noteDe(identite), postes.filter((_, i) => vivants[i]));
}

async function postesDe(ctx: ServerContext, identite: string): Promise<string[]> {
  const l = await ctx.storage.getNote(noteDe(identite));
  return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [];
}

export function registerRappels(app: FastifyInstance, ctx: ServerContext): void {
  app.get(RAPPELS_API, async (_request, reply) => {
    const corps: RappelsPayload = { clef: publique(await clefDe(ctx)) };
    return reply.header('cache-control', 'no-store').send(corps);
  });

  app.post(RAPPELS_API, async (request, reply) => {
    const body = parseOrMessages(RappelSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const { adresse } = body.value;
    if (!adresseRecevable(adresse)) fail('requete_invalide', 'Cette adresse de rappel ne vient pas d’un navigateur.');
    const autres = (await postesDe(ctx, request.identity)).filter((x) => x !== adresse);
    await ctx.storage.putNote(noteDe(request.identity), [...autres, adresse].slice(-MAX_POSTES));
    return reply.code(204).send();
  });
}
