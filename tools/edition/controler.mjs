/**
 * node tools/edition/controler.mjs <dossier> — ce qui part au public, relu mot à mot (après construire.sh <dossier>).
 * Aucun prénom de la famille, aucune phrase française, jamais « Lords of the Forez », et aucune image de la maison.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { DE_FAMILLE } from './greffons.mjs';
import { IMAGES } from './drapeau.mjs';
import { RACINE } from './traduire.mjs';

const D = resolve(process.argv[2] ?? '.');
const lire = (d, f = '') => readdirSync(join(d, f), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? lire(d, join(f, x.name)) : [join(f, x.name)]));
const PRENOMS = /\b(?:Paul|Thibaut|Lo[iï]c|Matt?hieu|Clotilde|Caroline|Thomas|Anastasia|Mathilde|Agathe|Roxane|Alice|Mimi|Lilette)\b/u;
const MAISON = /\b(?:[Cc]ousine?s?|Comtes du Forez|ordinateur|[Ww]hats[Aa]pp)\b/u;
const MOT = /\b(?:le|la|les|des|du|une|est|sont|dans|pour|avec|vous|votre|vos|nous|qui|que|pas|aux|cette|et|ou|sans|tous|tout|il|elle)\b/giu;
/** Ce que personne ne lit : noms internes, et messages au développeur. */
const ADMIS = [/^ordinateur$/, /^cousins$/, /^whatsapp$/, /img\/teaser\/cousins\.webp$/, /Saint-Thomas/, /\{cousin\}|^cousin:?$/, /^Client compilé introuvable/, / absente?s?(?:\b|$)/, /^\s*[#.@]/, /gl_|uniform |varying |\bvec[234]\b|\bfloat |\bmix\(|^(?:[A-Z]{2} ){20}|SELECT |INSERT |CREATE |DELETE |UPDATE /];
/** Le contenu de secours du moteur, jamais servi quand le vrai est là ; le diagnostic et le démarrage, lus par le seul propriétaire ; les noms internes des morceaux. */
const MUET = ['packages/engine/src/core/fallback-world.ts', 'packages/engine/src/core/fallback-content.ts', 'apps/server/src/health.ts', 'apps/server/src/config.ts', ...readdirSync(join(RACINE, 'apps/client/src/audio')).map((f) => `apps/client/src/audio/${f}`)].map((f) => readFileSync(join(RACINE, f), 'utf8').replace(/\s+/g, ' ')).join('\n');
const muet = (x) => MUET.includes(x.replace(/\s+/g, ' ').trim().slice(0, 42));

const fautes = [];
const dire = (ou, quoi, x) => fautes.push(`${quoi} | ${ou} | ${x.replace(/\s+/g, ' ').slice(0, 150)}`);
const client = lire(join(D, 'client'));
for (const f of [...client.filter((f) => /\.(?:js|html|webmanifest|css|json)$/.test(f)).map((f) => join('client', f)), 'serveur/server.js']) {
  const t = readFileSync(join(D, f), 'utf8');
  const titre = /.{0,30}(?:lords? of the forez|lord of forez|heroes of (?:the forez|might)).{0,30}/i.exec(t);
  if (titre) dire(f, 'titre interdit', titre[0]);
  const morceaux = [];
  if (f.endsWith('.js')) {
    const voir = (n) => {
      if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) morceaux.push(n.text);
      ts.forEachChild(n, voir);
    };
    voir(ts.createSourceFile(f, t, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS));
  } else if (!f.endsWith('.css')) morceaux.push(...t.split('\n'));
  for (const x of morceaux) {
    if (x.length > 4000 || ADMIS.some((a) => a.test(x))) continue;
    if (PRENOMS.test(x)) dire(f, 'prénom de la famille', x);
    else if (f.startsWith('client') && MAISON.test(x)) dire(f, 'mot de la famille', x);
    else if ((/«/.test(x) || (x.match(MOT) ?? []).length >= 3) && !muet(x)) dire(f, 'français', x);
  }
}
/* les images remplacées le sont bien, et celles de la maison sont parties */
const empreinte = (f) => createHash('sha1').update(readFileSync(f)).digest('hex');
for (const f of DE_FAMILLE) if (existsSync(join(D, 'client', f))) dire(f, 'image de la famille', 'encore là');
for (const f of lire(IMAGES)) {
  const ici = join(D, 'client', f), maison = join(RACINE, 'apps/client/public', f);
  if (!existsSync(ici) || (existsSync(maison) && empreinte(ici) === empreinte(maison))) dire(f, 'image de la famille', 'pas remplacée');
}
console.log(fautes.length ? [...new Set(fautes)].sort().join('\n') : `rien de la famille ni de français dans ${client.length} fichiers`);
process.exitCode = fautes.length ? 1 : 0;
