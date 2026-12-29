/**
 * Les deux étages de la carte, montrés un par un.
 *
 * Le moteur ne connaît qu'une grande grille : le pays en haut, du vide, le pays d'En-Bas dessous. L'écran, lui, n'en
 * montre qu'un étage, découpé comme une carte ordinaire dont la première ligne serait la sienne. Tout ce qui dessine
 * (relief, forêts, parchemin, mini-carte) travaille sur cette découpe sans savoir qu'il y en a une autre ; on ne change
 * de coordonnées qu'ici. Une carte d'un seul étage se rend telle quelle.
 */
import { etageDe, type GameState, type HeroInstance, type MapCoord, type MapObject, type WorldMap } from '@auvergne/engine';

export type Etage = 0 | 1;

/** Combien de lignes compte le pays du dessus : tout, sauf le vide qui le sépare du dessous. */
function lignesDuHaut(m: WorldMap): number {
  let r = m.dessous!;
  /* le vide est plat et fermé d'un bord à l'autre ; aucune ligne du pays ne l'est */
  const vide = (l: number): boolean => {
    const i = l * m.cols;
    for (let c = 0; c < m.cols; c++) if (m.flags[i + c] || m.elevation[i + c] !== m.elevation[i]) return false;
    return true;
  };
  while (r > 1 && vide(r - 1)) r--;
  return r;
}

/** La première ligne de cet étage dans la grande grille. */
export const ligneDe = (m: WorldMap, etage: Etage): number => (etage ? m.dessous! : 0);

export const decaler = <C extends MapCoord>(c: C, d: number): C => (d ? { ...c, row: c.row + d } : c);

const decoupes = new WeakMap<WorldMap, [WorldMap?, WorldMap?]>();

/** Cet étage, comme une carte à lui tout seul. La même découpe est rendue à chaque fois : on s'en sert de clef. */
export function mondeDeLEtage(m: WorldMap, etage: Etage): WorldMap {
  if (m.dessous === undefined) return m;
  const deja = decoupes.get(m) ?? [];
  if (deja[etage]) return deja[etage];
  const z = ligneDe(m, etage);
  const rows = etage ? m.rows - z : lignesDuHaut(m);
  const couche = <A extends { subarray(a: number, b: number): A }>(a: A): A => a.subarray(z * m.cols, (z + rows) * m.cols);
  const ici = (c: MapCoord): boolean => c.row >= z && c.row < z + rows;
  const objects = m.objects.filter((o) => ici(o.at)).map((o) => objetIci(o, z));
  const numero = new Map(objects.map((o, i) => [o.uid, i + 1]));
  const objectAt = couche(m.objectAt).slice();
  for (let i = 0; i < objectAt.length; i++) if (objectAt[i]) objectAt[i] = numero.get(m.objects[objectAt[i]! - 1]?.uid ?? '') ?? 0;
  const { dessous: _, ...reste } = m;
  const vue: WorldMap = {
    ...reste,
    ...(etage ? { dessous: 0 } : {}),
    rows,
    terrain: couche(m.terrain),
    region: couche(m.region),
    elevation: couche(m.elevation),
    slope: couche(m.slope),
    flags: couche(m.flags),
    objects,
    objectAt,
    anchors: m.anchors.filter(ici).map((a) => decaler(a, -z)),
  };
  deja[etage] = vue;
  decoupes.set(m, deja);
  return vue;
}

const objetIci = (o: MapObject, z: number): MapObject => (z ? { ...o, at: decaler(o.at, -z), entrance: decaler(o.entrance, -z), footprint: o.footprint.map((f) => decaler(f, -z)) } : o);
const herosIci = (h: HeroInstance, z: number): HeroInstance => (z ? { ...h, at: decaler(h.at, -z), path: h.path && h.path.map((c) => decaler(c, -z)) } : h);

/** La partie telle qu'elle se lit sur la découpe de cet étage : ses lieux, ses héros, son brouillard. */
export function partieDeLEtage(g: GameState, m: WorldMap, etage: Etage): GameState {
  if (m.dessous === undefined) return g;
  const z = ligneDe(m, etage);
  const { rows, cols } = mondeDeLEtage(m, etage);
  const garder = <K extends string, V extends { at: MapCoord }>(l: Readonly<Record<K, V>>, f: (v: V, z: number) => V): Record<K, V> =>
    Object.fromEntries(Object.entries<V>(l).flatMap(([k, v]) => (etageDe(m, v.at) === etage ? [[k, f(v, z)]] : []))) as Record<K, V>;
  return {
    ...g,
    /* là-dessous, le temps qu'il fait est celui qu'il a toujours fait */
    ...(etage ? { weather: { ...g.weather, current: 'eclaircie' as const } } : {}),
    objects: garder(g.objects, objetIci),
    heroes: garder(g.heroes, herosIci),
    players: Object.fromEntries(Object.entries(g.players).map(([k, p]) => [k, { ...p, fog: p.fog.subarray(z * cols, (z + rows) * cols) }])) as GameState['players'],
  };
}
