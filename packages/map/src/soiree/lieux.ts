/**
 * Les lieux d'une soirée : ceux du vrai pays, puis le même menu servi à chaque maison.
 *
 * La première carte équilibre cinq départs sur une semaine de marche ; il n'en reste que trois, sur un morceau
 * coupé, et Viscomtat y perdait sa carrière et la moitié de ses coffres. Les lieux restés dehors servent donc de
 * réserve : on y prend ce qui manque à chacun, jusqu'à ce que les trois tables soient mises pareil.
 */
import {
  CELL_BRIDGE,
  CELL_PASSABLE,
  CELL_ROAD,
  RESOURCE_VALUE,
  createRng,
  shuffle,
  type ArmyStack,
  type MapCoord,
  type MapObject,
  type ResourceKey,
  type RngState,
} from '@auvergne/engine';
import { aerer, empriseDeCite } from '../aerer.js';
import { CELLS, COLS, ROWS, T, idx } from '../grid.js';
import { accessibleValue, buildObjects, cleEspacement, costFieldFrom, ecartVoulu, guardFor, poidsDeGarde, townFootprint, unParPays, type ObjectContext } from '../objects.js';
import { START_POSITIONS } from '../starts.js';
import { dansLaFenetre } from './fenetre.js';
import { BOURGS, START_KEYS, type Maison } from './starts.js';

/** Ce que chaque maison trouve chez elle : au moins, au plus, et entre quels coûts de marche on ajoute ce qui manque. */
const MENU: Readonly<Record<string, { mini: number; maxi: number; de: number; a: number }>> = {
  'mine|bois': { mini: 1, maxi: 2, de: 700, a: 2000 },
  'mine|granit': { mini: 1, maxi: 2, de: 700, a: 2000 },
  'mine|ecus': { mini: 1, maxi: 2, de: 1000, a: 2600 },
  'mine|fer': { mini: 1, maxi: 1, de: 2000, a: 3800 },
  'mine|essence': { mini: 1, maxi: 1, de: 2000, a: 3800 },
  'mine|sel': { mini: 1, maxi: 1, de: 2000, a: 3800 },
  'mine|filDor': { mini: 1, maxi: 1, de: 2000, a: 3800 },
  coffre: { mini: 7, maxi: 9, de: 900, a: 4000 },
  ressource: { mini: 18, maxi: 20, de: 500, a: 4000 },
  demeure: { mini: 3, maxi: 4, de: 900, a: 3600 },
  banque: { mini: 1, maxi: 1, de: 2200, a: 4000 },
  artefact: { mini: 2, maxi: 3, de: 1400, a: 4000 },
  obelisque: { mini: 2, maxi: 2, de: 1400, a: 4000 },
  ecole: { mini: 1, maxi: 1, de: 1400, a: 4000 },
  temple: { mini: 1, maxi: 1, de: 1400, a: 4000 },
  fontaine: { mini: 1, maxi: 1, de: 1400, a: 4000 },
  moulin: { mini: 1, maxi: 1, de: 1000, a: 4000 },
};

const NOMS_DES_MINES: Readonly<Record<ResourceKey, string>> = {
  ecus: 'Orpaillage',
  bois: 'Scierie',
  granit: 'Carrière',
  fer: 'Minière',
  sel: 'Grenier à sel',
  essence: 'Brûlerie',
  filDor: 'Filature',
};

/** Au-delà de ce coût, une maison n'est plus chez elle ; le partage se compte jusque-là. */
const HORIZON = 9000;
/**
 * Cervières est au milieu : les deux autres passent chez elle avant de passer l'une chez l'autre. À richesse égale, elle
 * ne gagnait presque jamais ; une table un peu mieux garnie et quelques hommes de plus sur ses murs la remettent en jeu.
 */
const PART_BP: Readonly<Record<Maison, number>> = { arconsat: 10400, viscomtat: 10000, cervieres: 10600 };
const RENFORT = { maison: 'cervieres', troupes: [[2, 6], [3, 6]] } as const;

/** La semaine de marche sur laquelle on compare les trois maisons, et l'écart qu'on accepte, en points de base. */
const SEMAINE = 4500;
const TOLERANCE_BP = 200;

/** Ce que la première carte place ici et qui n'a pas de sens en cinq semaines. */
const SANS_OBJET = (o: MapObject): boolean =>
  o.kind === 'sceau' || typeof o.data.marche === 'string' || o.data.artifact === 'clef_de_la_maison_du_tresor' || o.data.name === 'Le Grand Livre'; // celui-là demande des Sceaux

/** Une mine se compte par ressource, tout le reste par genre. */
const nature = (o: MapObject): string => (o.kind === 'mine' ? cleEspacement(o.kind, o.data) : o.kind);

/** La garde de la Maison du Trésor : la bataille de la troisième semaine. */
const GARDE_DU_TRESOR: readonly ArmyStack[] = [
  { creature: 'granit_t7', count: 1 },
  { creature: 'ermitage_t6', count: 2 },
  { creature: 'granit_t5', count: 2 },
];

/**
 * Le goulet d'une case dans la crête du nord, seul raccourci d'Arconsat à Cervières. Sans personne dessus, tout le
 * monde fondait sur Cervières ; gardé, les trois maisons sont à la même distance, et le forcer épargne une journée.
 */
const PASSAGE = {
  at: { col: 62, row: 20 },
  nom: 'Les douaniers du col',
  garde: [
    { creature: 'ermitage_t6', count: 2 },
    { creature: 'ermitage_t5', count: 3 },
  ],
} as const;

/**
 * Le poids des gardes de chaque bourg. Viscomtat est la maison la plus à l'écart, Arconsat et Cervières se gênent :
 * sans ce coup de pouce, la première gagnait près d'une soirée sur deux.
 */
const GARDE_DES_BOURGS: Readonly<Record<string, { poids: number; anneau: 2 | 3 }>> = {
  T_le_lac: { poids: 400, anneau: 3 },
  T_cornillon: { poids: 2100, anneau: 2 },
  T_chabreloche: { poids: 1600, anneau: 2 },
  T_les_salles: { poids: 1600, anneau: 2 },
};

/** `aere` : la carte 9, où les lieux s'écartent ; sans lui, la carte 6 au bit près. */
export function lieuxDeLaSoiree(ctx: ObjectContext, vu: Uint8Array, graine: number, aere = false): { lieux: MapObject[]; richesse: Record<Maison, number> } {
  const rng = createRng(graine, 0x501e);
  const tous = buildObjects(ctx, graine).objects;
  const dedans = (o: MapObject): boolean =>
    vu[idx(o.entrance.col, o.entrance.row)] === 1 && o.footprint.every((f) => dansLaFenetre(f.col, f.row));
  let lieux = tous.filter((o) => dedans(o) && !SANS_OBJET(o));
  const reserve = tous.filter((o) => !dedans(o) && !o.data.fixe && !SANS_OBJET(o));
  if (aere) lieux = ecritsDAbord(ctx, vu, lieux);
  const occupe = new Uint8Array(CELLS);
  for (const o of lieux) for (const f of o.footprint) occupe[idx(f.col, f.row)] = 1;
  const retirer = (o: MapObject): void => {
    lieux.splice(lieux.indexOf(o), 1);
    for (const f of o.footprint) occupe[idx(f.col, f.row)] = 0;
  };
  for (const o of lieux.filter((x) => x.kind === 'monolithe' && !lieux.some((y) => y.uid === x.data.jumeau))) retirer(o);

  let suivant = 1 + Math.max(...tous.map((o) => Number(o.uid.slice(2))));
  const uid = (): string => `O_${String(suivant++).padStart(4, '0')}`;

  for (const o of lieux.filter((x) => x.footprint.some((f) => f.col === PASSAGE.at.col && f.row === PASSAGE.at.row))) retirer(o);
  lieux.push({ uid: uid(), kind: 'garde', at: { ...PASSAGE.at }, footprint: [{ ...PASSAGE.at }], entrance: { ...PASSAGE.at }, owner: null, guard: PASSAGE.garde.map((s) => ({ ...s })), data: { name: PASSAGE.nom, ring: 3, poste: true, fixe: true } });
  occupe[idx(PASSAGE.at.col, PASSAGE.at.row)] = 1;

  bourgs(ctx, rng, lieux, occupe, uid);

  const champs = START_KEYS.map((k) => costFieldFrom(ctx, START_POSITIONS[k].at, HORIZON));
  const cout = (m: number, at: MapCoord): number => champs[m]![idx(at.col, at.row)]!;
  const maisonDe = (at: MapCoord): number => {
    const c = START_KEYS.map((_, m) => cout(m, at));
    return c.indexOf(Math.min(...c));
  };
  const chez = (cle: string, m: number): MapObject[] =>
    lieux.filter((o) => nature(o) === cle && maisonDe(o.entrance) === m).sort((a, b) => cout(m, a.entrance) - cout(m, b.entrance));

  const cases: number[] = [];
  for (let i = 0; i < CELLS; i++) if (vu[i] === 1 && ctx.terrain[i] !== T.eau) cases.push(i);
  shuffle(rng, cases);
  const degage = (i: number): boolean => {
    if ((ctx.flags[i]! & (CELL_ROAD | CELL_BRIDGE)) !== 0 || (ctx.flags[i]! & CELL_PASSABLE) === 0) return false;
    for (const d of [-COLS - 1, -COLS, -COLS + 1, -1, 0, 1, COLS - 1, COLS, COLS + 1]) if (occupe[i + d] === 1) return false;
    return true;
  };
  /** Une case bien à cette maison, dans la bonne couronne, et loin de ce qui ressemble à ce qu'on y pose. */
  const chercher = (m: number, o: MapObject, de: number, a: number): MapCoord | null => {
    const cle = cleEspacement(o.kind, o.data);
    const semblables = lieux.filter((x) => cleEspacement(x.kind, x.data) === cle).map((x) => x.at);
    for (const part of [1, 0.6, 0.3])
      for (const i of cases) {
        const at = { col: i % COLS, row: (i / COLS) | 0 };
        const c = cout(m, at);
        if (c < de || c > a || !degage(i)) continue;
        if (START_KEYS.some((_, r) => r !== m && cout(r, at) * 4 < c * 5)) continue;
        const ecart = ecartVoulu(o.kind, o.data) * part;
        if (semblables.some((s) => Math.max(Math.abs(s.col - at.col), Math.abs(s.row - at.row)) < ecart)) continue;
        return at;
      }
    return null;
  };

  for (const [cle, { mini, maxi, de, a }] of Object.entries(MENU)) {
    const compte = START_KEYS.map((_, m) => chez(cle, m).length);
    const voulu = Math.min(maxi, Math.max(mini, ...compte));
    START_KEYS.forEach((_, m) => {
      /* ce qui est en trop s'en va par le plus loin ; ce qui est écrit à la main reste */
      const surplus = chez(cle, m).filter((o) => !o.data.fixe).reverse();
      for (const o of surplus.slice(0, Math.max(0, compte[m]! - voulu))) retirer(o);
      for (let n = compte[m]!; n < voulu; n++) {
        const r = reserve.findIndex((o) => nature(o) === cle);
        const modele = r < 0 ? chez(cle, 0)[0] ?? lieux.find((o) => nature(o) === cle) : reserve.splice(r, 1)[0];
        if (!modele) return;
        const at = chercher(m, modele, de, a);
        if (!at) return;
        const data = structuredClone(modele.data);
        delete data.fixe;
        const neuf: MapObject = { uid: uid(), kind: modele.kind, at, footprint: [at], entrance: at, owner: null, data };
        if (modele.guard) neuf.guard = modele.guard.map((s) => ({ ...s }));
        if (neuf.kind === 'mine') {
          const base = de < 1500;
          data.name = NOMS_DES_MINES[data.resource as ResourceKey];
          neuf.guard = guardFor(rng, base ? 1 : 2, base ? 2 : 3, poidsDeGarde('mine', data));
        }
        lieux.push(neuf);
        occupe[idx(at.col, at.row)] = 1;
      }
    });
  }

  for (const o of lieux) if (o.kind === 'ville' && o.data.start === RENFORT.maison) o.data.renfort = RENFORT.troupes.map((t) => [...t]);
  if (aere) lieux = donnerDeLAir(ctx, vu, lieux, (o) => o.data.fixe === true);
  const richesse = egaliser(lieux, champs);
  unParPays({ ctx, objects: lieux });
  return { lieux, richesse };
}

/** Les lieux écrits s'écartent entre eux avant le reste : ils sont ainsi à la même place dans toutes les parties. Un lieu semé qui se trouvait là va à la première case libre. */
function ecritsDAbord(ctx: ObjectContext, vu: Uint8Array, lieux: readonly MapObject[]): MapObject[] {
  const passage: MapObject = { uid: 'R_0', kind: 'obstacle', at: PASSAGE.at, footprint: [PASSAGE.at], entrance: PASSAGE.at, owner: null, data: { portail: true } };
  const ecrits = donnerDeLAir(ctx, vu, [...lieux.filter((o) => o.data.fixe === true || o.kind === 'ville'), passage]).filter((o) => o !== passage && o.uid !== passage.uid);
  const place = new Map(ecrits.map((o) => [o.uid, o]));
  const dessus = new Set(ecrits.flatMap((o) => o.footprint.map((f) => idx(f.col, f.row))));
  const pris = new Set(dessus);
  for (const o of lieux) if (!place.has(o.uid)) for (const f of o.footprint) pris.add(idx(f.col, f.row));
  return lieux.map((o) => {
    const e = place.get(o.uid);
    if (e) return e;
    if (!dessus.has(idx(o.at.col, o.at.row))) return o;
    for (let n = 1; n <= 8; n++) for (let r = -n; r <= n; r++) for (let c = -n; c <= n; c++) {
      if (Math.max(Math.abs(r), Math.abs(c)) !== n) continue;
      const at = { col: o.at.col + c, row: o.at.row + r };
      const i = idx(at.col, at.row);
      if (pris.has(i) || vu[i] !== 1 || !dansLaFenetre(at.col, at.row) || ctx.region[i] !== ctx.region[idx(o.at.col, o.at.row)] || (ctx.flags[i]! & (CELL_ROAD | CELL_BRIDGE)) !== 0 || ctx.terrain[i] === T.eau) continue;
      pris.add(i);
      return { ...o, at, footprint: [at], entrance: at };
    }
    throw new Error(`Pas de place pour ${o.uid}`);
  });
}

/** Les lieux s'écartent sans changer de main : une mine des portes y reste, et rien de gardé ne s'approche d'une capitale. */
function donnerDeLAir(ctx: ObjectContext, vu: Uint8Array, lieux: readonly MapObject[], reste?: (o: MapObject) => boolean): MapObject[] {
  const capitale = (at: MapCoord): number => Math.min(...START_KEYS.map((k) => Math.max(Math.abs(at.col - START_POSITIONS[k].at.col), Math.abs(at.row - START_POSITIONS[k].at.row))));
  const terre = { cols: COLS, rows: ROWS, ...ctx };
  const batis = lieux.map((o) => (o.kind === 'ville' || o.kind === 'village' ? { ...o, footprint: empriseDeCite(o.kind, o.entrance, terre).filter((c) => dansLaFenetre(c.col, c.row)) } : o));
  return aerer(terre, batis, {
    ...(reste ? { reste } : {}),
    cle: (o) => cleEspacement(o.kind, o.data),
    ecart: (o) => ecartVoulu(o.kind, o.data),
    permis: (o, at) => vu[idx(at.col, at.row)] === 1 && dansLaFenetre(at.col, at.row) && (capitale(o.at) <= 7) === (capitale(at) <= 7) && (!o.guard?.length || capitale(at) >= Math.min(6, capitale(o.at))),
  }).objects;
}

/** Un bourg neutre à une journée de chaque capitale, et de quoi le défendre : la première conquête de chacun. */
function bourgs(ctx: ObjectContext, rng: RngState, lieux: MapObject[], occupe: Uint8Array, uid: () => string): void {
  for (const b of BOURGS) {
    const at = placeDeBourg(ctx, occupe, b.at);
    lieux.push({
      uid: uid(),
      kind: 'village',
      at,
      footprint: townFootprint(at),
      entrance: { ...at },
      owner: null,
      data: { townUid: b.townUid, name: b.name, capital: false, region: b.region, vocation: b.vocation, fixe: true },
    });
    for (const f of townFootprint(at)) {
      occupe[idx(f.col, f.row)] = 1;
      if (ctx.terrain[idx(f.col, f.row)] !== T.route && ctx.terrain[idx(f.col, f.row)] !== T.chemin) ctx.terrain[idx(f.col, f.row)] = T.prairie;
    }
  }
  for (const o of lieux) {
    if (o.kind === 'village') {
      const { poids, anneau } = GARDE_DES_BOURGS[String(o.data.townUid)]!;
      o.guard = guardFor(rng, anneau, 3, poids);
    }
    if (o.kind === 'maison_tresor') o.guard = GARDE_DU_TRESOR.map((s) => ({ ...s }));
  }
}

function placeDeBourg(ctx: ObjectContext, occupe: Uint8Array, voulu: MapCoord): MapCoord {
  const libre = (at: MapCoord): boolean => {
    for (let dr = -2; dr <= 1; dr++)
      for (let dc = -1; dc <= 2; dc++) {
        const i = idx(at.col + dc, at.row + dr);
        if (occupe[i] === 1 || (ctx.flags[i]! & CELL_PASSABLE) === 0 || ctx.terrain[i] === T.eau) return false;
      }
    return true;
  };
  for (let r = 0; r <= 9; r++)
    for (let dr = -r; dr <= r; dr++)
      for (let dc = -r; dc <= r; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue;
        const at = { col: voulu.col + dc, row: voulu.row + dr };
        if (libre(at)) return at;
      }
  throw new Error('Pas de place pour un bourg');
}

/** Le reste de l'écart se règle en écus : les coffres et les tas libres se remplissent ici et se vident là, vers la moyenne. */
function egaliser(lieux: readonly MapObject[], champs: readonly Int32Array[]): Record<Maison, number> {
  const valeurs = (): number[] => START_KEYS.map((k, m) => Math.trunc((accessibleValue(lieux, champs[m]!, SEMAINE) * 10000) / PART_BP[k]));
  for (let passe = 0; passe < 12; passe++) {
    const v = valeurs();
    if ((Math.max(...v) - Math.min(...v)) * 10000 <= Math.max(...v) * TOLERANCE_BP) break;
    const cible = Math.trunc(v.reduce((a, b) => a + b, 0) / v.length);
    START_KEYS.forEach((_, m) => {
      const loin = (o: MapObject): number => champs[m]![idx(o.entrance.col, o.entrance.row)]!;
      const butins = lieux
        .filter((o) => (o.kind === 'coffre' || o.kind === 'ressource') && !o.guard && loin(o) < SEMAINE && champs.every((c, r) => r === m || c[idx(o.entrance.col, o.entrance.row)]! >= SEMAINE))
        .sort((x, y) => loin(x) - loin(y) || (x.uid < y.uid ? -1 : 1));
      let manque = Math.trunc(((cible - v[m]!) * PART_BP[START_KEYS[m]!]) / 10000);
      const sens = Math.sign(manque);
      for (const o of butins) {
        if (manque * sens < 60) break;
        const part = (SEMAINE - loin(o)) / SEMAINE;
        const unite = o.kind === 'coffre' ? 1 : (RESOURCE_VALUE[o.data.resource as ResourceKey] ?? 1);
        const cle = o.kind === 'coffre' ? 'ecus' : 'amount';
        const pas = unite === 1 ? 100 : 1;
        const [plancher, plafond] = o.kind === 'coffre' ? [500, 3000] : unite === 1 ? [300, 1500] : [2, 10];
        const avant = Number(o.data[cle]);
        const marge = sens > 0 ? plafond - avant : avant - plancher;
        const ajout = sens * Math.min(marge, unite === 1 ? 500 : 3, Math.ceil((manque * sens) / part / unite / pas) * pas);
        if (ajout * sens <= 0) continue;
        o.data[cle] = avant + ajout;
        manque -= ajout * unite * part;
      }
    });
  }
  return Object.fromEntries(START_KEYS.map((k, m) => [k, accessibleValue(lieux, champs[m]!, SEMAINE)])) as Record<Maison, number>;
}
