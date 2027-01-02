/**
 * La copie de la base, chiffrée, à garder hors de Railway. Une ligne par mode :
 *   DATABASE_URL=… CLEF_SAUVEGARDE=… node tools/sauver.mjs sauver <dossier>
 *   DATABASE_URL=… CLEF_SAUVEGARDE=… node tools/sauver.mjs restaurer <fichier>
 * Restaurer exige une base VIDE où le serveur a démarré une fois : il y crée les tables.
 * La clef (20 signes au moins) ne s'écrit nulle part : sans elle, la copie est perdue.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createReadStream, createWriteStream, openSync, readSync, closeSync, statSync, mkdirSync, renameSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';

/* `pg` n'est installé que pour le serveur */
const pg = createRequire(new URL('../apps/server/package.json', import.meta.url))('pg');
const [, , ordre, cible] = process.argv;
const clef = process.env.CLEF_SAUVEGARDE ?? '';
if (!['sauver', 'restaurer'].includes(ordre) || clef.length < 20 || !process.env.DATABASE_URL || !cible) { console.error('Usage : DATABASE_URL=… CLEF_SAUVEGARDE=(20 signes) node tools/sauver.mjs sauver <dossier> | restaurer <fichier>'); process.exit(2); }
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === '1' ? { rejectUnauthorized: false } : undefined });
await c.connect();
const nom = (s) => `"${s.replaceAll('"', '""')}"`;
const tables = async () => (await c.query(`SELECT c.relname t, (SELECT array_agg(a.attname::text ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attgenerated='') cols,
  (SELECT array_agg(a.attname::text ORDER BY k.n) FROM pg_index i, unnest(i.indkey) WITH ORDINALITY k(att,n) JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.att WHERE i.indrelid=c.oid AND i.indisprimary) pk
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY 1`)).rows;
const LOT = 50;
async function* lignes(t, cols) {
  await c.query(`DECLARE lot NO SCROLL CURSOR FOR SELECT to_jsonb(x)::text j FROM (SELECT ${cols.map(nom).join(',')} FROM ${nom(t)}) x`);
  for (;;) { const r = await c.query(`FETCH ${LOT} FROM lot`); if (!r.rows.length) break; for (const x of r.rows) yield x.j; }
  await c.query('CLOSE lot');
}
if (ordre === 'sauver') {
  await c.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const sel = randomBytes(16), iv = randomBytes(12);
  const chiffre = createCipheriv('aes-256-gcm', scryptSync(clef, sel, 32), iv);
  mkdirSync(cible, { recursive: true });
  const f = `${cible}/base-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sauvegarde`;
  const compte = {};
  const source = Readable.from((async function* () {
    for (const { t, cols } of await tables()) { compte[t] = 0; yield JSON.stringify({ table: t, cols }) + '\n'; for await (const j of lignes(t, cols)) { compte[t]++; yield j + '\n'; } }
    yield JSON.stringify({ fin: compte }) + '\n';
  })());
  const sortie = createWriteStream(f + '.en-cours'); sortie.write(Buffer.concat([Buffer.from('FOREZ1\0\0'), sel, iv]));
  await pipeline(source, createGzip({ level: 6 }), chiffre, new Transform({ transform: (b, _e, n) => n(null, b), flush(n) { this.push(chiffre.getAuthTag()); n(); } }), sortie);
  await c.query('COMMIT'); renameSync(f + '.en-cours', f);
  console.log(f, statSync(f).size, 'octets', JSON.stringify(compte));
} else if (ordre === 'restaurer') {
  const taille = statSync(cible).size; const d = openSync(cible, 'r'); const tete = Buffer.alloc(36), sceau = Buffer.alloc(16);
  readSync(d, tete, 0, 36, 0); readSync(d, sceau, 0, 16, taille - 16); closeSync(d);
  const plein = (await c.query(`SELECT count(*)::int n FROM pg_stat_user_tables`)).rows[0].n;
  const t0 = await tables();
  for (const { t } of t0) if ((await c.query(`SELECT 1 FROM ${nom(t)} LIMIT 1`)).rows.length) { console.error(`Refus : la table ${t} n’est pas vide.`); process.exit(3); }
  if (!plein) { console.error('Refus : lancer d’abord le serveur une fois sur cette base, il y crée les tables.'); process.exit(3); }
  const dech = createDecipheriv('aes-256-gcm', scryptSync(clef, tete.subarray(8, 24), 32), tete.subarray(24, 36)); dech.setAuthTag(sceau);
  await c.query('BEGIN'); await c.query('SET CONSTRAINTS ALL DEFERRED');
  const fk = (await c.query(`SELECT conrelid::regclass::text t, conname n, pg_get_constraintdef(oid) d FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace`)).rows;
  for (const k of fk) await c.query(`ALTER TABLE ${k.t} DROP CONSTRAINT ${nom(k.n)}`);
  let t = null, lot = [], fin = null; const compte = {};
  const vider = async () => { if (!lot.length) return; await c.query(`INSERT INTO ${nom(t.table)} (${t.cols.map(nom).join(',')}) SELECT ${t.cols.map(nom).join(',')} FROM jsonb_populate_recordset(null::${nom(t.table)}, $1::jsonb)`, [`[${lot.join(',')}]`]); compte[t.table] += lot.length; lot = []; };
  const flux = createReadStream(cible, { start: 36, end: taille - 17 }); const clair = createGunzip();
  const tuyau = pipeline(flux, dech, clair);
  tuyau.catch(() => {});
  for await (const l of createInterface({ input: clair, crlfDelay: Infinity })) {
    if (l.startsWith('{"table":')) { await vider(); t = JSON.parse(l); compte[t.table] = 0; } else if (l.startsWith('{"fin":')) { await vider(); fin = JSON.parse(l).fin; } else { lot.push(l); if (lot.length >= LOT) await vider(); }
  }
  await tuyau;
  for (const k of fk) await c.query(`ALTER TABLE ${k.t} ADD CONSTRAINT ${nom(k.n)} ${k.d}`);
  if (!fin || JSON.stringify(Object.entries(fin).sort()) !== JSON.stringify(Object.entries(compte).sort())) throw new Error('comptes différents');
  const seq = (await c.query(`SELECT count(*)::int n FROM pg_class WHERE relkind='S' AND relnamespace='public'::regnamespace`)).rows[0].n;
  await c.query('COMMIT'); console.log('restauré', JSON.stringify(compte), '| suites à recaler :', seq);
}
await c.end();
