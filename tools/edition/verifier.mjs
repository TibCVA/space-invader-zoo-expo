/**
 * node tools/edition/verifier.mjs — la machine à traduire ne change rien d'autre que les mots.
 * On réécrit chaque fichier avec ses propres phrases françaises : une fois compilé, il doit rester identique.
 */
import { transformSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { RACINE, parcourir } from './traduire.mjs';
import { fichiers } from './extraire.mjs';

let faux = 0;
for (const f of fichiers()) {
  const code = readFileSync(RACINE + f, 'utf8');
  const loader = f.endsWith('x') ? 'tsx' : 'ts';
  const plat = (c) => transformSync(c, { loader, jsx: 'automatic', minifySyntax: true, minifyWhitespace: true, legalComments: 'none' }).code.replaceAll('","', '');
  try {
    const a = plat(code), b = plat(parcourir(code, f, (m) => (m.sorte === 'accord' ? undefined : m.cle)).code);
    if (a === b) continue;
    let i = 0;
    while (a[i] === b[i]) i++;
    console.log(`✗ ${f}\n   avant ${a.slice(Math.max(0, i - 60), i + 80)}\n   après ${b.slice(Math.max(0, i - 60), i + 80)}`);
  } catch (e) {
    console.log(`✗ ${f} : ${String(e.message).slice(0, 300)}`);
  }
  faux++;
}
console.log(faux ? `${faux} fichiers changés` : 'rien ne change que les mots');
process.exitCode = faux ? 1 : 0;
