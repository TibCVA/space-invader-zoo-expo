/**
 * node tools/edition/extraire.mjs [--manque] [--sortie fichier.json]
 * Tout ce qu'un joueur peut lire, avec sa place et son contexte ; `--manque` : seulement ce que le dictionnaire n'a pas.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { RETOUCHES } from './en/retouches.mjs';
import { RACINE, chercher, lireDictionnaire, parcourir, retoucher, vu } from './traduire.mjs';

export const SOURCES = ['apps/client/src', 'apps/server/src', 'packages/engine/src', 'packages/content/src', 'packages/map/src', 'packages/game/src', 'packages/bots/src', 'packages/protocol/src', 'packages/ui/src'];
/** jamais dans le jeu livré : essais, bancs, vitrines, secours */
export const HORS = /\.test\.tsx?$|testkit|test-helpers|\/demo\.ts$|atelier|gallery\.tsx$|\/fallback-|\.d\.ts$|client\/src\/(?:audio|rendu|edition)\/|combat\/murs\.ts$|ui\/src\/(?:textures|tokens|fonts|heraldry)\.ts|ui\/src\/portraits\/|serveur-de-papier|server\/src\/(?:(?:health|config)\.ts$|edition\/)/;

export function fichiers() {
  const o = [];
  for (const s of SOURCES) for (const x of readdirSync(join(RACINE, s), { recursive: true, withFileTypes: true })) if (x.isFile() && /\.tsx?$/.test(x.name)) {
    const f = relative(RACINE, join(x.parentPath, x.name));
    if (!HORS.test(f)) o.push(f);
  }
  const oubli = Object.keys(RETOUCHES).find((f) => /\.tsx?$/.test(f) && !/\/fallback-|\/portraits\//.test(f) && !o.includes(f));
  if (oubli) throw new Error(`[edition] ${oubli} : une retouche vise un fichier que la traduction ne lit pas`);
  return o.sort();
}
export function tout() {
  const o = [];
  for (const f of fichiers()) {
    const { code, anglais } = retoucher(readFileSync(join(RACINE, f), 'utf8'), f);
    parcourir(code, f, (m) => void (m.sorte === 'accord' || anglais.has(m.cle) || o.push({ fichier: f, ligne: m.src.getLineAndCharacterOfPosition(m.n.getStart(m.src)).line + 1, cle: m.cle, sorte: m.sorte, vu: vu(m), ctx: m.ctx, trous: m.trous.map((t) => t.getText(m.src).replace(/\s+/g, ' ').slice(0, 90)) })));
  }
  return o;
}
if (process.argv[1]?.endsWith('extraire.mjs')) {
  const d = lireDictionnaire();
  let l = tout();
  if (process.argv.includes('--manque')) l = l.filter((m) => vu(m) && chercher(d, m, m.fichier) === undefined);
  const i = process.argv.indexOf('--sortie');
  if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(l, null, 1));
  const n = {};
  for (const m of l) n[m.sorte] = (n[m.sorte] ?? 0) + 1;
  console.log(l.length, 'messages', JSON.stringify(n), 'uniques', new Set(l.map((m) => m.cle)).size);
}
