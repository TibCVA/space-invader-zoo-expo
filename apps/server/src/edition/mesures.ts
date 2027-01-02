/**
 * Combien viennent, jouent, reviennent ? Des nombres par jour, et rien d'autre : ni cookie, ni identifiant, ni adresse.
 * Hors de `/api/`, où chaque requête reçoit une identité.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { adresseDe } from './adresse.js';

export const EVENEMENTS = ['arrivee', 'siege-lance', 'premier-ordre', 'siege-gagne', 'siege-perdu', 'partie-lancee', 'partie-finie', 'retour', 'version-complete'] as const;
export type Evenement = (typeof EVENEMENTS)[number];
/** Ce qui peut préciser un événement : listes fermées, jamais un texte libre. */
export const DETAILS: Partial<Record<Evenement, readonly string[]>> = {
  'premier-ordre': ['<15s', '<30s', '<60s', '<2min', '<5min', '>5min'],
  'partie-lancee': ['didacticiel', 'soiree', 'en-ligne'],
  retour: ['j1', 'j2-7', 'j8+'],
  'version-complete': ['vue', 'oui'],
};
export interface Ligne { jour: string; quoi: Evenement; provenance: string; detail: string; nombre: number }
export interface Registre { ajouter(l: readonly Ligne[]): Promise<void>; lire(depuis: string): Promise<Ligne[]>; purger(avant: string): Promise<number> }

export function registreMemoire(): Registre {
  const m = new Map<string, Ligne>();
  return {
    ajouter: async (l) => { for (const x of l) { const c = `${x.jour}|${x.quoi}|${x.provenance}|${x.detail}`; const v = m.get(c); m.set(c, { ...x, nombre: x.nombre + (v?.nombre ?? 0) }); } },
    lire: async (depuis) => [...m.values()].filter((x) => x.jour >= depuis),
    purger: async (avant) => { let n = 0; for (const [c, x] of m) if (x.jour < avant) { m.delete(c); n++; } return n; },
  };
}
export const TABLE_DES_MESURES = `CREATE TABLE IF NOT EXISTS mesures (
    jour date NOT NULL, quoi text NOT NULL, provenance text NOT NULL DEFAULT '', detail text NOT NULL DEFAULT '',
    nombre integer NOT NULL DEFAULT 0, PRIMARY KEY (jour, quoi, provenance, detail))`;
export function registrePostgres(pool: pg.Pool): Registre {
  let prete: Promise<unknown> | null = null;
  const table = () => (prete ??= pool.query(TABLE_DES_MESURES).catch((e: unknown) => { prete = null; throw e; }));
  return {
    ajouter: async (l) => {
      if (!l.length) return;
      await table();
      await pool.query(`INSERT INTO mesures (jour, quoi, provenance, detail, nombre)
        SELECT * FROM unnest($1::date[], $2::text[], $3::text[], $4::text[], $5::int[])
        ON CONFLICT (jour, quoi, provenance, detail) DO UPDATE SET nombre = mesures.nombre + EXCLUDED.nombre`,
      [l.map((x) => x.jour), l.map((x) => x.quoi), l.map((x) => x.provenance), l.map((x) => x.detail), l.map((x) => x.nombre)]);
    },
    lire: async (depuis) => { await table(); return (await pool.query<Ligne>(`SELECT to_char(jour,'YYYY-MM-DD') jour, quoi, provenance, detail, nombre FROM mesures WHERE jour >= $1 ORDER BY jour DESC`, [depuis])).rows; },
    purger: async (avant) => { await table(); return (await pool.query('DELETE FROM mesures WHERE jour < $1', [avant])).rowCount ?? 0; },
  };
}

/** « https://www.reddit.com/r/… » et « www.reddit.com » donnent « reddit.com » ; le reste disparaît. */
export function provenanceDe(brut: unknown, ici: string): string {
  if (typeof brut !== 'string') return '';
  const h = brut.toLowerCase().replace(/^[a-z-]+:\/\//, '').replace(/[/?#:].*$/, '').replace(/^(?:www|m|l|old|out)\./, '');
  return /^[a-z0-9][a-z0-9.-]{0,39}$/.test(h) && !isIP(h) && h !== ici.toLowerCase().replace(/:\d+$/, '') ? h : '';
}

export interface OptionsMesures { registre: Registre; clef: string | undefined; derriereRailway: boolean; heure?: () => number; provenancesParJour?: number; versement?: number }
export function registerMesures(app: FastifyInstance, o: OptionsMesures): { verser(): Promise<void> } {
  const heure = o.heure ?? Date.now;
  const jour = (t = heure()) => new Date(t).toISOString().slice(0, 10);
  const sel = randomBytes(16);
  const attente = new Map<string, Ligne>();
  const connues = new Map<string, Set<string>>();
  const coups = new Map<string, number>();
  let fenetre = 0;
  /** Par adresse et par heure. L'adresse est hachée avec un sel que le processus oublie en s'arrêtant. */
  const trop = (request: FastifyRequest, plafond: number, sorte: string): boolean => {
    const f = Math.floor(heure() / 3_600_000);
    if (f !== fenetre) { coups.clear(); fenetre = f; }
    const k = createHash('sha256').update(sel).update(sorte).update(adresseDe(request, o.derriereRailway)).digest('base64url').slice(0, 16);
    const n = (coups.get(k) ?? 0) + 1;
    if (coups.size < 50_000 || coups.has(k)) coups.set(k, n);
    return n > plafond;
  };
  const verser = async (): Promise<void> => {
    if (!attente.size) return;
    const l = [...attente.values()];
    attente.clear();
    try { await o.registre.ajouter(l); } catch (e) {
      app.log.warn({ err: (e as Error).message }, 'mesures non versées, nouvel essai plus tard');
      for (const x of l) noter(x);
    }
  };
  const noter = (x: Ligne): void => {
    const c = `${x.jour}|${x.quoi}|${x.provenance}|${x.detail}`;
    const v = attente.get(c);
    if (v) v.nombre += x.nombre; else if (attente.size < 5_000) attente.set(c, { ...x });
  };
  const battement = setInterval(() => void verser(), o.versement ?? 10_000);
  battement.unref();
  app.addHook('onClose', async () => { clearInterval(battement); await verser(); });

  app.post('/m', { bodyLimit: 512 }, async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const site = request.headers['sec-fetch-site'];
    const b = request.body as { quoi?: unknown; detail?: unknown; de?: unknown } | null;
    const quoi = EVENEMENTS.find((e) => e === b?.quoi);
    if (!quoi || (site !== undefined && site !== 'same-origin')) return reply.code(400).send();
    const detail = DETAILS[quoi]?.find((d) => d === b?.detail) ?? '';
    if (trop(request, 120, 'm')) return reply.code(204).send();
    const j = jour();
    let provenance = provenanceDe(b?.de, request.host);
    for (const k of connues.keys()) if (k < j) connues.delete(k);
    const vues = connues.get(j) ?? connues.set(j, new Set()).get(j)!;
    if (provenance && !vues.has(provenance)) { if (vues.size >= (o.provenancesParJour ?? 60)) provenance = 'autres'; else vues.add(provenance); }
    noter({ jour: j, quoi, provenance, detail, nombre: 1 });
    return reply.code(204).send();
  });

  app.get('/mesures', async (request, reply) => {
    reply.header('cache-control', 'no-store').header('x-robots-tag', 'noindex');
    if (!o.clef || o.clef.length < 20) return reply.code(404).send();
    if (!clefJuste(request, o.clef)) {
      if (trop(request, 20, 'clef')) return reply.code(429).send();
      return reply.code(401).header('www-authenticate', 'Basic realm="mesures", charset="UTF-8"').send();
    }
    await verser();
    return reply.type('text/html; charset=utf-8').send(tableau(await o.registre.lire(jour(heure() - 29 * 86_400_000))));
  });
  return { verser };
}
export function clefJuste(request: FastifyRequest, clef: string | undefined): boolean {
  if (!clef || clef.length < 20) return false;
  const m = /^Basic ([A-Za-z0-9+/=]{1,400})$/.exec(request.headers.authorization ?? '');
  const donnee = m ? Buffer.from(m[1], 'base64').toString('utf8').replace(/^[^:]*:/, '') : '';
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(donnee), h(clef));
}
function tableau(l: readonly Ligne[]): string {
  const jours = [...new Set(l.map((x) => x.jour))].sort().reverse();
  const n = (f: (x: Ligne) => boolean) => l.filter(f).reduce((s, x) => s + x.nombre, 0);
  const pc = (a: number, b: number) => (b ? `${String(Math.round((100 * a) / b))} %` : '–');
  const lignes = ['30 jours', ...jours].map((j) => { const f = (q: Evenement, d?: string) => n((x) => (j === '30 jours' || x.jour === j) && x.quoi === q && (d === undefined || x.detail === d)); const a = f('arrivee'), s = f('siege-lance'), g = f('siege-gagne'), p = f('siege-perdu');
    return `<tr><th>${j}</th>${[a, s, pc(s, a), g + p, pc(g + p, s), pc(g, g + p), f('partie-lancee'), f('retour', 'j1'), f('version-complete', 'oui')].map((v) => `<td>${String(v)}</td>`).join('')}</tr>`; });
  const sources = [...new Set(l.filter((x) => x.quoi === 'arrivee').map((x) => x.provenance))].map((p) => [p || '(direct)', n((x) => x.quoi === 'arrivee' && x.provenance === p), n((x) => x.quoi === 'siege-lance' && x.provenance === p)] as const).sort((a, b) => b[1] - a[1]);
  const delais = DETAILS['premier-ordre']!.map((d) => [d, n((x) => x.quoi === 'premier-ordre' && x.detail === d)] as const);
  const t = (tete: string[], corps: string) => `<table><tr>${tete.map((x) => `<th>${x}</th>`).join('')}</tr>${corps}</table>`;
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Mesures</title><style>body{font:16px system-ui;margin:16px;background:#1b1512;color:#f0e6d2}div{overflow:auto}table{border-collapse:collapse;margin:0 0 24px}td,th{padding:6px 10px;border-bottom:1px solid #5a4636;text-align:right}th:first-child{text-align:left}</style><h1>Lords of Forez</h1><div>${t(['Jour', 'Arrivées', 'Sièges lancés', 'part', 'terminés', 'part', 'gagnés', 'Parties', 'Retours j+1', 'L’achèteraient'], lignes.join(''))}</div><h2>D'où ils viennent</h2>${t(['Site', 'Arrivées', 'Sièges', 'part'], sources.map(([p, a, s]) => `<tr><th>${p}</th><td>${String(a)}</td><td>${String(s)}</td><td>${pc(s, a)}</td></tr>`).join(''))}<h2>Temps jusqu'au premier ordre</h2>${t(['Délai', 'Sièges'], delais.map(([d, v]) => `<tr><th>${d.replace('<', '&lt;').replace('>', '&gt;')}</th><td>${String(v)}</td></tr>`).join(''))}</html>`;
}
