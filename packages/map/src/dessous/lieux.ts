/**
 * Ce qu'on vient chercher en bas : deux fois mieux qu'en haut, et deux fois mieux gardé.
 *
 * La règle tient en une ligne : plus la salle est loin de l'entrée, plus elle vaut et plus elle se défend. On peut donc
 * descendre à la quatrième semaine et remonter riche, ou s'entêter jusqu'au fond et y laisser son armée.
 */
import { CELL_PASSABLE, CELL_ROAD, createRng, nextInt, type ArmyStack, type MapCoord, type MapObject, type MapObjectKind, type ResourceKey, type RngState } from '@auvergne/engine';
import { CELLS, COLS, NDC, NDR, T, idx } from '../grande/grid.js';
import { ARTIFACT_POOL, costFieldFrom, gardeEntre } from '../grande/objects.js';
import { bande, cour } from './betes.js';
import { CONTREES, DESCENTES, type Contree } from './contrees.js';
import type { Fosse } from './creuser.js';
import { FOND } from './grille.js';
import { MAJEURS_D_EN_BAS, RECITS } from './recits.js';

/** La garde d'une descente, côté pays : on la bat vers la quatrième semaine. */
export const FORCE_DESCENTE = [15000, 19000] as const;
const FORCE_PASSAGE = [20000, 27000] as const;

/** Les huit voisines d'une case, dans l'ordre où l'on en fait le tour. */
const TOUR = [-COLS, -COLS + 1, 1, COLS + 1, COLS, COLS - 1, -1, -COLS - 1] as const;

interface Voulu {
  readonly kind: MapObjectKind;
  readonly data: Record<string, unknown>;
  /** de quelle profondeur à quelle profondeur, en centièmes du chemin jusqu'au fond */
  readonly de: number;
  readonly a: number;
  /** poids de la garde, en pour cent de ce que vaut la profondeur ; absent : rien ne garde */
  readonly garde?: number;
  /** des gens du pays d'en haut (vrai) ou des bêtes (faux) ; absent : une fois sur trois des gens */
  readonly gens?: boolean;
}

/** Ce que tient une garde selon la profondeur : douze mille au premier tournant, trente-huit mille au fond. */
const forceA = (profondeur: number, poids: number): number => Math.trunc(((12000 + profondeur * 260) * poids) / 100);

export interface Peuplement {
  readonly objects: MapObject[];
  readonly manques: string[];
}

export function peupler(f: Fosse, graine: number): Peuplement {
  const rng = createRng(graine >>> 0, 0x44657373);
  const { ctx } = f;
  const occupe = new Uint8Array(CELLS);
  const objects: MapObject[] = [];
  const manques: string[] = [];
  const pris = new Set<string>();

  const passe = (i: number): boolean => (ctx.flags[i]! & CELL_PASSABLE) !== 0;
  const poser = (kind: MapObjectKind, at: MapCoord, data: Record<string, unknown>, guard?: ArmyStack[], flancs: readonly MapCoord[] = []): MapObject => {
    const o: MapObject = { uid: `D_${String(objects.length + 1).padStart(4, '0')}`, kind, at: { ...at }, footprint: [{ ...at }, ...flancs], entrance: { ...at }, owner: null, data };
    if (guard?.length) o.guard = guard;
    for (const p of o.footprint) occupe[idx(p.col, p.row)] = 1;
    objects.push(o);
    return o;
  };
  const compagnie = (min: number, max: number): ArmyStack[] => gardeEntre(rng, min, max, nextInt(rng, 0, 1) ? 'granit' : 'ermitage', 7000);
  const artefact = (rarete: 'rare' | 'majeur'): string => {
    /* d'abord ce qui n'existe qu'en bas ; ensuite seulement, des pièces qu'on peut aussi trouver en haut */
    const reserves = rarete === 'majeur' ? [MAJEURS_D_EN_BAS, ARTIFACT_POOL.majeur] : [ARTIFACT_POOL.rare];
    const l = reserves.map((p) => p.filter((a) => !pris.has(a))).find((p) => p.length > 0) ?? ARTIFACT_POOL[rarete];
    const a = l[nextInt(rng, 0, l.length - 1)]!;
    pris.add(a);
    return a;
  };

  /* — Ce qui ne bouge jamais : les remontées, les fonds, les passages — */
  DESCENTES.forEach((d, k) => poser('monolithe', f.arrivees[k]!, { jumeau: '', name: d.dessous, portail: true, descente: d.de, fixe: true }));
  CONTREES.forEach((p, k) => {
    const { nom, relique, ecus, force } = RECITS[p.id].tresor;
    const garde = cour(rng, force, p.id);
    poser('banque', f.fonds[k]!, { ecus, artifact: relique, repop: 12, garde0: garde.map((s) => ({ ...s })), name: nom, grand: true, fixe: true }, garde);
  });
  for (const p of f.passages) poser('garde', p.at, { name: p.nom, ring: 3, poste: true, col: `dessous_${p.entre.join('_')}`, fixe: true }, bande(rng, nextInt(rng, FORCE_PASSAGE[0], FORCE_PASSAGE[1]), p.entre[nextInt(rng, 0, 1)]!), mursDuPassage(ctx.flags, p.at));
  /* la chaussée de l'île est large de deux cases : le poste tient les deux */
  const chaussee = [0, 1, -1, 2].map((d) => ({ col: 91, row: 65 + d })).filter((c) => passe(idx(c.col, c.row)));
  if (chaussee[0]) poser('garde', chaussee[0], { name: 'Le Péage du Passeur', ring: 3, poste: true, col: 'dessous_ile', fixe: true }, bande(rng, nextInt(rng, 30000, 38000), 'mer_sans_soleil'), chaussee.slice(1));

  /* — Le reste, contrée par contrée — */
  CONTREES.forEach((p, k) => {
    const entrees = DESCENTES.map((d, n) => (d.vers === p.id ? f.arrivees[n]! : null)).filter((c): c is MapCoord => c !== null);
    const loin = costFieldFrom(ctx, entrees.map((c) => idx(c.col, c.row)), 0x3fffffff);
    const rang = ctx.region[idx(f.fonds[k]!.col, f.fonds[k]!.row)]!;
    const cases: number[] = [];
    for (let i = 0; i < FOND * COLS; i++) if (ctx.region[i] === rang && passe(i) && loin[i]! < 0x3fffffff) cases.push(i);
    const triees = cases.map((i) => loin[i]!).sort((a, b) => a - b);
    const long = triees[Math.trunc((triees.length * 96) / 100)]!;
    const profondeur = (i: number): number => Math.min(100, Math.trunc((loin[i]! * 100) / long));
    battre(cases, rng);

    for (const v of voulus(p.id, rng, artefact)) {
      let choix = -1;
      for (const ecart of [6, 4, 3, 2]) {
        choix = cases.findIndex((i) => {
          const d = profondeur(i);
          return d >= v.de && d <= v.a && (ctx.flags[i]! & CELL_ROAD) === 0 && ctx.terrain[i] !== T.humide && degage(i, ecart) && !bouche(i);
        });
        if (choix >= 0) break;
      }
      if (choix < 0) {
        manques.push(`${p.id}:${v.kind}`);
        continue;
      }
      const i = cases.splice(choix, 1)[0]!;
      const at = { col: i % COLS, row: (i / COLS) | 0 };
      const force = v.garde ? forceA(profondeur(i), v.garde) : 0;
      const gens = v.gens ?? nextInt(rng, 0, 2) === 0;
      const [min, max] = [Math.trunc((force * 92) / 100), Math.trunc((force * 108) / 100)];
      const garde = force ? (gens ? compagnie(min, max) : bande(rng, nextInt(rng, min, max), p.id)) : undefined;
      if (v.kind === 'banque') v.data.garde0 = garde!.map((s) => ({ ...s }));
      poser(v.kind, at, v.data, garde);
    }
  });

  /** Rien à moins de `ecart` cases : ni un autre lieu, ni l'embarras d'une porte. */
  function degage(i: number, ecart: number): boolean {
    const [col, row] = [i % COLS, (i / COLS) | 0];
    for (let r = Math.max(0, row - ecart + 1); r < Math.min(FOND, row + ecart); r++) for (let c = Math.max(0, col - ecart + 1); c < Math.min(COLS, col + ecart); c++) if (occupe[idx(c, r)]) return false;
    return true;
  }
  /** Un lieu posé là fermerait-il le boyau ? Ses voisines libres doivent se toucher encore sans lui. */
  function bouche(i: number): boolean {
    const libre = TOUR.map((d) => {
      const j = i + d;
      return passe(j) && !occupe[j];
    });
    let coupures = 0;
    for (let k = 0; k < 8; k++) if (libre[k] && !libre[(k + 1) % 8]) coupures++;
    return coupures > 1 || !libre.some(Boolean);
  }
  return { objects, manques };
}

function battre(l: number[], rng: RngState): void {
  for (let i = l.length - 1; i > 0; i--) {
    const j = nextInt(rng, 0, i);
    [l[i], l[j]] = [l[j]!, l[i]!];
  }
}

/** Les flancs d'un poste : les cases ouvertes par où l'on passerait à côté de lui. */
function mursDuPassage(flags: Uint16Array, at: MapCoord): MapCoord[] {
  const out: MapCoord[] = [];
  const libre = (c: number, r: number): boolean => (flags[idx(c, r)]! & CELL_PASSABLE) !== 0;
  /* un boyau d'une case a deux voisines ouvertes ; au-delà, il est plus large, et l'on ferme ce qui reste sur la ligne */
  const ouvertes = [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => libre(at.col + NDC[k]!, at.row + NDR[k]!));
  if (ouvertes.length <= 2) return out;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const [avant, arriere] = [libre(at.col + dr, at.row + dc), libre(at.col - dr, at.row - dc)];
    if (avant && arriere && libre(at.col + dc, at.row + dr)) out.push({ col: at.col + dc, row: at.row + dr });
  }
  return out;
}

const VALEURS: readonly ResourceKey[] = ['bois', 'granit', 'sel', 'fer', 'essence', 'filDor'];

/** Tout ce que porte une contrée, du plus gros au plus petit : les gros choisissent leur salle les premiers. */
function voulus(id: Contree, rng: RngState, artefact: (r: 'rare' | 'majeur') => string): Voulu[] {
  const r = RECITS[id];
  const n = (min: number, max: number): number => nextInt(rng, min, max);
  const bien = (): ResourceKey => VALEURS[n(0, 5)]!;
  const out: Voulu[] = [];
  r.demeures.forEach(([creature, name], k) => out.push({ kind: 'demeure', data: { creature, stock: 0, name }, de: 45 + k * 15, a: 100, garde: 105 }));
  r.repaires.forEach((name, k) => {
    const de = 10 + k * 18;
    out.push({ kind: 'banque', data: { ecus: 4500 + k * 1500 + n(0, 4) * 250, resource: bien(), amount: 12 + k * 3, ...(k > 3 ? { artifact: artefact('majeur') } : {}), repop: 6, name }, de, a: de + 28, garde: 100 });
  });
  r.filons.forEach(([resource, name], k) => out.push({ kind: 'mine', data: { resource, amount: resource === 'ecus' ? 1000 : 4, name }, de: 8 + k * 18, a: 45 + k * 18, garde: 75 }));
  r.troupes.forEach((name, k) => out.push({ kind: 'garde', data: { name, ring: 3, ecus: 2000 + n(0, 6) * 250, resource: bien(), amount: 10 + n(0, 4) }, de: 12 + k * 20, a: 45 + k * 18, garde: 70, gens: k < 2 }));
  for (const [rarete, de, nb] of [['majeur', 45, 2], ['rare', 15, 3]] as const)
    for (let k = 0; k < nb; k++) out.push({ kind: 'artefact', data: { artifact: artefact(rarete), rarity: rarete }, de, a: rarete === 'rare' ? 60 : 100, garde: rarete === 'rare' ? 55 : 85 });
  for (const d of r.doleances) out.push({ kind: 'quete', data: { name: d.nom, texte: d.texte, merci: d.merci, doleance: d.terme, reward: d.reward, amount: d.amount, fixe: true }, de: 10, a: 80 });
  out.push({ kind: 'cartographe', data: { prix: 1500, name: 'Le Cartographe à tâtons', regionIdx: -1 }, de: 5, a: 40 });
  out.push({ kind: 'source', data: { name: 'Source chaude' }, de: 25, a: 60 });
  out.push({ kind: 'fontaine', data: { name: 'Fontaine qui goutte' }, de: 40, a: 90 });
  out.push({ kind: 'temple', data: { name: 'Autel du fond' }, de: 55, a: 95 });
  out.push({ kind: 'auberge', data: { name: 'L’Auberge du Dessous' }, de: 5, a: 45 });
  out.push({ kind: 'marche_noir', data: { artifact: artefact('majeur'), prix: 5000, name: 'Colporteurs du dessous' }, de: 15, a: 70 });
  for (const matiere of ['vaillance', 'mystique', 'garde', 'savoir'].slice(n(0, 2)).slice(0, 2)) out.push({ kind: 'ecole', data: { matiere }, de: 20, a: 95 });
  for (let k = 0; k < 8; k++) out.push({ kind: 'coffre', data: { ecus: 3000 + n(0, 4) * 500 }, de: k * 9, a: 40 + k * 9, ...(k > 4 ? { garde: 35 } : {}) });
  for (let k = 0; k < 2; k++) out.push({ kind: 'caravane', data: { name: 'Wagonnet renversé', resource: bien(), amount: 9 + n(0, 5), ecus: 1500 }, de: 10, a: 90 });
  for (let k = 0; k < 16; k++) {
    const or = n(0, 3) === 0;
    out.push({ kind: 'ressource', data: or ? { resource: 'ecus', amount: 2000 + n(0, 6) * 250 } : { resource: bien(), amount: 8 + n(0, 8) }, de: 0, a: 100 });
  }
  return out;
}
