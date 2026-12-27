/**
 * Duel de profils : l'expert doit dominer le prudent, et les parties doivent FINIR.
 *
 * Vingt parties de bout en bout, positions de départ tournantes : sans rotation, on mesurerait la force
 * d'un départ, pas celle d'un profil. Cible des plans : l'expert gagne entre 60 et 85 % des parties.
 *
 * Mesure du 27 décembre 2026 : 13 victoires sur 20 (65 %), **20 conquêtes sur 20**, de 18 à 193 jours,
 * médiane 85. Avant le 26, 8 conquêtes seulement : des ordres refusés au château (« les sept emplacements sont
 * occupés ») épuisaient le quota de refus du tour, et la maison riche ne bougeait plus un héros. On avait
 * longtemps lu cet enlisement comme un défaut de carte, puis de garnison, puis de plafond de tours. C'était
 * une bannière qui ne jouait plus. `plan.test.ts`, « une maison riche aux garnisons pleines », le verrouille.
 */
import { describe, expect, it } from 'vitest';

import { simulateGame, type GameOutcome } from './simulate.js';

/** Nombre de parties du duel, imposé par le brief. */
const GAMES = 20;
/** Plancher du taux de victoire de l'expert. Pas de plafond : ce que tient le prudent, vérifié plus bas, dit s'il joue encore. */
const BANDE_MIN = 60;

interface DuelResult {
  expert: number;
  prudent: number;
  draws: number;
  games: GameOutcome[];
}

function runDuel(): DuelResult {
  const result: DuelResult = { expert: 0, prudent: 0, draws: 0, games: [] };
  for (let i = 0; i < GAMES; i++) {
    const game = simulateGame({
      seed: 1000 + i * 7919,
      players: 2,
      profiles: ['expert', 'prudent'],
      // La rotation échange les sièges, les départs et les factions.
      rotation: i,
      duration: 'eclair',
      victory: 'derniere_banniere',
      /* Garde-fou du harnais, large exprès : à 320 tours, c'est lui qui désignait les vainqueurs, pas le jeu. */
      maxTurns: 640,
      fast: true,
    });
    result.games.push(game);
    if (game.winnerProfile === 'expert') result.expert++;
    else if (game.winnerProfile === 'prudent') result.prudent++;
    else result.draws++;
  }
  return result;
}

describe('duel expert contre prudent', () => {
  it('joue vingt parties complètes et mesure la domination de l’expert', () => {
    const duel = runDuel();
    const percent = Math.round((duel.expert * 100) / GAMES);
    /* Une partie « décidée » l'est par le jeu ; le reste est départagé par le
       garde-fou de tours du harnais, qui le dit dans sa raison. */
    const decidees = duel.games.filter((g) => !g.reason.startsWith('Garde-fou du harnais')).length;

    const lines: string[] = [];
    lines.push(`\n  duel expert / prudent sur ${GAMES} parties complètes\n`);
    for (const game of duel.games) {
      const expert = game.banners.find((b) => b.profile === 'expert');
      const prudent = game.banners.find((b) => b.profile === 'prudent');
      const conquete = !game.reason.startsWith('Garde-fou du harnais');
      lines.push(
        `    graine ${String(game.seed).padStart(6)} · ${String(game.turns).padStart(3)} j · ` +
          `${conquete ? 'CONQUÊTE  ' : 'classement'} · ` +
          `vainqueur ${(game.winnerProfile ?? 'aucun').padEnd(8)} · ` +
          `expert force ${String(expert?.power ?? 0).padStart(7)} ` +
          `(${expert?.battles ?? 0} combats) · ` +
          `prudent force ${String(prudent?.power ?? 0).padStart(7)} ` +
          `(${prudent?.battles ?? 0} combats)\n`,
      );
    }
    lines.push(
      `  RÉSULTAT : expert ${duel.expert}/${GAMES} (${percent} %) · ` +
        `prudent ${duel.prudent}/${GAMES} · sans vainqueur ${duel.draws}\n` +
        `  Plancher : ${BANDE_MIN} %. Parties réglées par conquête : ${decidees}/${GAMES}.\n`,
    );
    process.stdout.write(lines.join(''));

    // Toutes les parties doivent au moins être allées au bout proprement.
    for (const game of duel.games) {
      expect(game.stalled, `partie ${game.seed} enlisée`).toBe(false);
      /*
       * Le plancher était de trente jours, et il est tombé à dix.
       *
       * Il servait à repérer une partie qui s'arrête absurdement tôt — le signe
       * d'une mise en place cassée. Depuis les barrières de crête, une partie
       * s'est réglée en vingt-quatre jours par conquête franche, et ce n'est pas
       * une anomalie : à deux bannières la rotation peut placer les deux
       * capitales dans des zones voisines, et un héros sur voie couvre vingt à
       * trente cases par jour. Une ruée qui aboutit est une manière de gagner,
       * pas un défaut. En dessous de dix jours, en revanche, personne n'a eu le
       * temps de lever une armée : là il y aurait à chercher.
       */
      expect(game.turns, `partie ${game.seed} : ${String(game.turns)} jours`).toBeGreaterThan(10);
    }

    /*
     * La fourchette des plans, sur cet échantillon-ci.
     *
     * Le test est déterministe — graines figées — donc la valeur ne fluctue pas
     * d'une exécution à l'autre ; ce qui fluctue, c'est ce qu'un échantillon de
     * vingt dit du taux réel. D'où la fourchette plutôt qu'un seuil sec :
     * treize sur vingt (65 %) et quarante-trois sur soixante (71,7 %) décrivent
     * le même équilibre, et un test qui exigerait quatorze sur vingt refuserait
     * un jeu correctement réglé.
     */
    expect(
      percent,
      `l’expert gagne ${duel.expert}/${GAMES} (${percent} %) : sous la fourchette des plans`,
    ).toBeGreaterThanOrEqual(BANDE_MIN);
    /* Plus de borne haute : voir le raisonnement de BANDE_MIN — la vitalité
       du prudent est exigée plus bas, par ce qu'il tient, pas par un taux. */

    /* Le plafond de tours ne décide plus rien : deux parties d'aléa tolérées sur vingt. */
    expect(
      decidees,
      `l’ordinateur n’achève plus ses parties : ${decidees}/${GAMES} parties décidées par le jeu`,
    ).toBeGreaterThanOrEqual(18);

    /*
     * Le prudent joue-t-il encore ? La question que la borne haute posait mal.
     *
     * Trois signes qu'un profil est vivant, et ils ne dépendent pas de qui
     * gagne : il tient des places, il exploite des gisements, et ses héros
     * montent. Une maison qui finit à zéro partout sur vingt parties n'est pas
     * une tortue, c'est un bogue — et c'est très exactement ce qu'on a vu
     * pendant des semaines sans le voir, quand les deux camps perdaient leurs
     * armées dans des combats subis : héros restés au niveau 2 après quatre cent
     * cinquante jours.
     */
    let citesPrudent = 0;
    let gisPrudent = 0;
    let niveauMaxPrudent = 0;
    let vivantes = 0;
    for (const game of duel.games) {
      for (const b of game.banners) {
        if (b.profile !== 'prudent') continue;
        citesPrudent += b.towns;
        /*
         * Le PIC de gisements, pas l'inventaire final.
         *
         * Depuis que les couleurs d'une maison éteinte tombent au moment de son
         * extinction — comme le fait déjà une reddition —, l'inventaire final du
         * perdant d'un duel vaut toujours zéro : dans une partie à deux
         * bannières, son extinction EST la fin de la partie. Compter là revenait
         * à mesurer « est-il vivant ? », ce que la ligne du dessus dit déjà.
         * Ce qu'on veut savoir ici est « le profil prudent exploite-t-il la
         * carte, ou reste-t-il assis sur sa capitale ? » : c'est le pic qui y
         * répond, et il est mesuré à chaque tour par `simulate.ts`.
         *
         * Mesure du jour : 6 gisements en inventaire final, **31 au pic** sur
         * vingt parties, pour un plancher de 10. Baisser le plancher aurait été
         * la mauvaise réponse — on aurait gardé moins qu'avant.
         */
        gisPrudent += b.minesMax;
        if (b.heroLevel > niveauMaxPrudent) niveauMaxPrudent = b.heroLevel;
        if (b.towns > 0 || b.minesMax > 0) vivantes++;
      }
    }
    lines.push(
      `\n  le prudent, mesuré autrement : ${String(citesPrudent)} cités et ` +
        `${String(gisPrudent)} gisements tenus au total, meilleur héros niveau ` +
        `${String(niveauMaxPrudent)}, ${String(vivantes)}/${String(GAMES)} parties où il tient quelque chose\n`,
    );
    expect(
      gisPrudent,
      `le prudent n'exploite plus rien : ${String(gisPrudent)} gisements sur ${String(GAMES)} parties`,
    ).toBeGreaterThanOrEqual(GAMES / 2);
    expect(
      niveauMaxPrudent,
      `le prudent ne fait plus monter ses héros : niveau ${String(niveauMaxPrudent)} au mieux`,
    ).toBeGreaterThanOrEqual(4);
    expect(
      vivantes,
      `le prudent ne tient rien nulle part : ${String(vivantes)}/${String(GAMES)}`,
    ).toBeGreaterThanOrEqual(GAMES / 2);
  }, 900_000);
});
