/**
 * Le taux de victoire par CAPITALE, en partie à cinq, le même ordinateur partout.
 *
 *   npx tsx src/capitales.ts                         → 25 parties sur la carte du jour
 *   npx tsx src/capitales.ts 50 --carte 5            → 50 parties sur la grande
 *   npx tsx src/capitales.ts 20 --de 20 --journal b.jsonl   → les parties 20 à 39, notées à mesure
 *   npx tsx src/capitales.ts lire a.jsonl b.jsonl    → le bilan de séries déjà jouées
 *   (aussi : --profil prudent | equilibre | agressif | expert, --graine N)
 *
 * **Pourquoi cet outil existe.** Le document maître §20.3 fixe une exigence
 * qu'aucun outil ne mesurait : « taux de victoire de chaque position en partie à
 * cinq : 18 à 22 % ». Si Cervières gagne une fois sur deux et La Renaudie jamais,
 * le choix de la capitale décide la partie avant qu'elle commence.
 *
 * Un seul profil pour tous : avec deux niveaux d'ordinateur autour de la table, on
 * mesurerait lequel est assis où. Jouer un multiple de dix parties : c'est ce qu'il
 * faut pour que chaque départ ait vu les mêmes sièges, clans et héros.
 *
 * **Sur la taille de l'échantillon, et sans se raconter d'histoires.** Pour une
 * cible de 20 %, l'écart-type binomial vaut huit points sur vingt-cinq parties et
 * quatre sur cent : l'outil ne distingue pas 18 % de 22 %, il repère un départ
 * grossièrement favorisé ou condamné. La marge est imprimée à côté de chaque taux.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { BOT_PROFILE_IDS, type BotProfileId } from '@auvergne/bots';

import { DU_JOUR, option } from './cartes.js';
import { simulateGame, type BannerOutcome, type GameOutcome } from './simulate.js';

const moyenne = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

function bilan(parties: readonly GameOutcome[]): void {
  const n = parties.length;
  const groupes = (cle: (b: BannerOutcome) => string): [string, { b: BannerOutcome; gagne: boolean }[]][] => {
    const m = new Map<string, { b: BannerOutcome; gagne: boolean }[]>();
    for (const g of parties) for (const b of g.banners) m.set(cle(b), [...(m.get(cle(b)) ?? []), { b, gagne: b.id === g.winner }]);
    return [...m].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  };
  const taux = (nom: string, l: { gagne: boolean }[]): string => {
    const gagnees = l.filter((x) => x.gagne).length;
    const p = gagnees / l.length;
    return `  ${nom.padEnd(14)} ${String(gagnees).padStart(3)} / ${String(l.length).padStart(3)} = ${(100 * p).toFixed(1).padStart(5)} %  ± ${(100 * Math.sqrt((p * (1 - p)) / l.length)).toFixed(1).padStart(4)}`;
  };

  console.log(`\n╔═ Taux de victoire par capitale — ${String(n)} parties à cinq, carte ${String(parties[0]?.carte)}, profil ${[...new Set(parties.flatMap((g) => g.banners.map((b) => b.profile)))].join(', ')}`);
  console.log('                  victoires            ce que la position laisse en fin de partie');
  for (const [nom, l] of groupes((b) => b.start)) {
    const m = (f: (b: BannerOutcome) => number): string => moyenne(l.map((x) => f(x.b))).toFixed(1);
    console.log(`${taux(nom, l)}   ${m((b) => b.towns)} cités · ${m((b) => b.minesMax)} gisements au plus fort · niveau ${m((b) => b.heroLevel)} · debout ${String(l.filter((x) => x.b.alive).length)}`);
  }
  console.log('\n  ce qui ne devrait rien décider, et qu’on vérifie :');
  for (const [nom, l] of groupes((b) => b.faction)) console.log(taux(nom, l));
  for (const [nom, l] of groupes((b) => `joue en ${String(b.seat)}`)) console.log(taux(nom, l));

  const jours = parties.map((g) => g.turns).sort((a, b) => a - b);
  console.log(`\n  durée : médiane ${String(jours[n >> 1])} jours, moyenne ${moyenne(jours).toFixed(0)}, de ${String(jours[0])} à ${String(jours[n - 1])}`);
  console.log(`  réglées par conquête : ${String(parties.filter((g) => !g.reason.startsWith('Garde-fou')).length)} / ${String(n)} · cible par position : 18 à 22 %`);
}

const args = process.argv.slice(2);
const carte = Number(option(args, 'carte') ?? DU_JOUR);
const de = Number(option(args, 'de') ?? 0);
const graine = Number(option(args, 'graine') ?? 20250816);
const journal = option(args, 'journal');
const profil = (option(args, 'profil') ?? 'equilibre') as BotProfileId;
if (!BOT_PROFILE_IDS.includes(profil)) throw new Error(`Profil inconnu : ${profil}`);

if (args[0] === 'lire') {
  bilan(args.slice(1).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as GameOutcome)));
} else {
  const parties: GameOutcome[] = [];
  const combien = Math.max(1, Number(args[0] ?? 25));
  for (let i = de; i < de + combien; i++) {
    const g = simulateGame({ seed: graine + i * 7919, players: 5, profiles: [profil], rotation: i, fast: true, carte });
    parties.push(g);
    if (journal) appendFileSync(journal, `${JSON.stringify(g)}\n`);
    console.log(
      `${String(i + 1).padStart(3)} graine ${String(g.seed)} ${String(g.turns).padStart(4)} j ` +
        `${(g.banners.find((b) => b.id === g.winner)?.start ?? 'aucun').padEnd(11)} ${g.reason.startsWith('Garde-fou') ? 'classement' : 'CONQUÊTE'} ${(g.elapsedMs / 1000).toFixed(0)} s`,
    );
  }
  bilan(parties);
}
