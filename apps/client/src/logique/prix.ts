/** Les prix de Mimi, remis au bas de l'affiche. Toujours vrais, toujours gentils : on se moque des bottes, jamais des gens. */
import { hautsFaits, lieuxTenus, type GameState, type PlayerId } from '@auvergne/engine';
import { nombre } from '../screens/format.js';

export interface Prix {
  qui: PlayerId;
  titre: string;
  mot: string;
}

interface Categorie {
  titre: string;
  /** en deçà, il n'y a pas de quoi remettre un prix */
  seuil: number;
  mesure: (g: GameState, p: PlayerId) => number;
  mot: (n: string) => string;
}

const heros = (g: GameState, p: PlayerId): GameState['heroes'][string][] => (g.players[p]?.heroes ?? []).map((u) => g.heroes[u]).filter((h) => h !== undefined);

const CATEGORIES: readonly Categorie[] = [
  { titre: 'Prix des Bottes usées', seuil: 40, mesure: (g, p) => hautsFaits(g)?.pas[p] ?? 0, mot: (n) => `${n} cases de marche. Le cheval réclame un fauteuil.` },
  { titre: 'Prix du Bas de laine', seuil: 3000, mesure: (g, p) => g.players[p]?.resources.ecus ?? 0, mot: (n) => `${n} écus encore sous le matelas. On ne sait jamais.` },
  { titre: 'Prix du Grenier plein', seuil: 3, mesure: (g, p) => heros(g, p).reduce((s, h) => s + Object.values(h.artifacts).filter(Boolean).length + h.backpack.length, 0), mot: (n) => `${n} trésors rapportés à la maison. Où va-t-on les ranger ?` },
  { titre: 'Prix du Beau Village', seuil: 8, mesure: (g, p) => (g.players[p]?.towns ?? []).reduce((s, t) => s + (g.towns[t]?.built.length ?? 0), 0), mot: (n) => `${n} bâtiments debout, et pas un volet de travers.` },
  { titre: 'Prix de la Grande Tablée', seuil: 60, mesure: (g, p) => [...heros(g, p).map((h) => h.army), ...(g.players[p]?.towns ?? []).map((t) => g.towns[t]?.garrison ?? [])].flat().reduce((s, x) => s + (x?.count ?? 0), 0), mot: (n) => `${n} bouches à nourrir. Elles ont toutes eu de la soupe.` },
  { titre: 'Prix du Bon Voisin', seuil: 3, mesure: lieuxTenus, mot: (n) => `${n} mines et demeures à son nom. Les clefs n’ont jamais été rendues.` },
  { titre: 'Prix de la Main leste', seuil: 5, mesure: (g, p) => hautsFaits(g)?.gagnees[p] ?? 0, mot: (n) => `${n} batailles gagnées avant la soupe.` },
];

/**
 * Trois prix au plus, un par maison. Chacun revient à qui a vraiment fait le plus, et l'on sert d'abord ceux qui n'ont
 * pas gagné la partie : le vainqueur a déjà la couronne. Le cousin qui n'a rien battu du tout a son prix quand même.
 */
export function prixDeMimi(g: GameState, vainqueur: PlayerId | null): Prix[] {
  const humain = (p: PlayerId): number => Number(g.players[p]?.kind === 'humain');
  const rang = g.turnOrder.slice().sort((a, b) => Number(a === vainqueur) - Number(b === vainqueur) || humain(b) - humain(a));
  const libres = [...CATEGORIES];
  const out: Prix[] = [];
  for (const p of rang) {
    if (out.length === 3) break;
    /* de toutes celles où il est seul en tête, la plus nette */
    let choix: { c: Categorie; n: number; ecart: number } | null = null;
    for (const c of libres) {
      const n = c.mesure(g, p);
      const second = Math.max(0, ...g.turnOrder.filter((x) => x !== p).map((x) => c.mesure(g, x)));
      const ecart = n / Math.max(1, second);
      if (n >= c.seuil && n > second && ecart > (choix?.ecart ?? 0)) choix = { c, n, ecart };
    }
    if (choix) {
      libres.splice(libres.indexOf(choix.c), 1);
      out.push({ qui: p, titre: choix.c.titre, mot: choix.c.mot(nombre(choix.n)) });
    } else if (p !== vainqueur && humain(p)) out.push({ qui: p, titre: 'Prix du Panache', mot: 'Pas une fois la soupière n’a été renversée. Mimi a vérifié.' });
  }
  return out;
}
