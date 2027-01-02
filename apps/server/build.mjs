import { build } from 'esbuild';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PUBLIQUE } from '../../tools/edition/drapeau.mjs';

/* SORTIE : construire à côté, sans toucher à `dist` (tools/edition/construire.sh) */
const sortie = process.env.SORTIE ?? fileURLToPath(new URL('./dist', import.meta.url));
rmSync(sortie, { recursive: true, force: true });

await build({
  entryPoints: ['src/server.ts'],
  outfile: `${sortie}/server.js`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: true,
  minify: false,
  logLevel: 'info',
  // pg charge pg-native de façon optionnelle ; il n'est pas installé.
  external: ['pg-native'],
  // EDITION=publique : « Lords of Forez », en anglais. L'édition est gravée ici, pour ne jamais différer de celle de l'écran.
  plugins: PUBLIQUE ? [(await import('../../tools/edition/greffons.mjs')).editionEsbuild()] : [],
  define: { 'process.env.EDITION': JSON.stringify(PUBLIQUE ? 'publique' : 'famille') },
  banner: {
    js: [
      "import { createRequire as __createRequire } from 'node:module';",
      "import { fileURLToPath as __fileURLToPath } from 'node:url';",
      "import { dirname as __dirname_ } from 'node:path';",
      'const require = __createRequire(import.meta.url);',
      'const __filename = __fileURLToPath(import.meta.url);',
      'const __dirname = __dirname_(__filename);',
    ].join('\n'),
  },
});

console.log(`[build] ${sortie}/server.js`);
