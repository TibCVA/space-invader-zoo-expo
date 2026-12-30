/**
 * Le squelette d'une créature : des os posés à plat dans leur dessin, qu'on tourne, qu'on tend vers un but (un pied au sol,
 * une main sur sa hampe) ou qu'on laisse suivre comme une queue ou un pan d'étoffe. Rien ne dépend ici de l'image : tout se calcule et se vérifie seul.
 *
 * Repère du modèle : x vers la droite du dessin, y en haut, z vers le spectateur. Au repos, chaque os a sa rotation nulle.
 * Repère du corps : `avant` là où il va, `droite` son flanc droit. Se pencher, c'est piquer du nez vers l'avant.
 */

/** nom, parent, tête x y z, bout x y z, grosseur */
export type Os = readonly [string, number, number, number, number, number, number, number, number];

type V3 = [number, number, number];
type Quat = [number, number, number, number];

const { cos, sin, hypot, sqrt, max, min, exp } = Math;

export function multiplier(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, o: Float32Array, k: number): void {
  const [ax, ay, az, aw] = [a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!];
  const [bx, by, bz, bw] = [b[j]!, b[j + 1]!, b[j + 2]!, b[j + 3]!];
  o[k] = aw * bx + ax * bw + ay * bz - az * by;
  o[k + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[k + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[k + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

function tourner(q: ArrayLike<number>, i: number, x: number, y: number, z: number, o: V3): V3 {
  const [a, b, c, w] = [q[i]!, q[i + 1]!, q[i + 2]!, q[i + 3]!];
  const [tx, ty, tz] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)];
  o[0] = x + w * tx + b * tz - c * ty;
  o[1] = y + w * ty + c * tx - a * tz;
  o[2] = z + w * tz + a * ty - b * tx;
  return o;
}

/** La plus courte rotation qui mène une direction (unitaire) à une autre. */
function vers(a: V3, b: V3, o: Quat): Quat {
  const w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (w < 1e-4) return Object.assign(o, [0, 0, 1, 0]);
  const [x, y, z] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = 1 / hypot(x, y, z, w);
  o[0] = x * l;
  o[1] = y * l;
  o[2] = z * l;
  o[3] = w * l;
  return o;
}

/** La rotation d'un repère (deux directions, la troisième s'en déduit) à un autre. */
function repere(a: V3, n: V3, a2: V3, n2: V3, o: Quat): Quat {
  const c: V3 = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
  const d: V3 = [a2[1] * n2[2] - a2[2] * n2[1], a2[2] * n2[0] - a2[0] * n2[2], a2[0] * n2[1] - a2[1] * n2[0]];
  const m = (i: 0 | 1 | 2, j: 0 | 1 | 2): number => a2[i] * a[j] + n2[i] * n[j] + d[i] * c[j];
  const [xx, yy, zz] = [m(0, 0), m(1, 1), m(2, 2)];
  const t = xx + yy + zz;
  if (t > 0) {
    const s = 2 * sqrt(1 + t);
    return Object.assign(o, [(m(2, 1) - m(1, 2)) / s, (m(0, 2) - m(2, 0)) / s, (m(1, 0) - m(0, 1)) / s, s / 4]);
  }
  if (xx > yy && xx > zz) {
    const s = 2 * sqrt(1 + xx - yy - zz);
    return Object.assign(o, [s / 4, (m(0, 1) + m(1, 0)) / s, (m(0, 2) + m(2, 0)) / s, (m(2, 1) - m(1, 2)) / s]);
  }
  if (yy > zz) {
    const s = 2 * sqrt(1 + yy - xx - zz);
    return Object.assign(o, [(m(0, 1) + m(1, 0)) / s, s / 4, (m(1, 2) + m(2, 1)) / s, (m(0, 2) - m(2, 0)) / s]);
  }
  const s = 2 * sqrt(1 + zz - xx - yy);
  return Object.assign(o, [(m(0, 2) + m(2, 0)) / s, (m(1, 2) + m(2, 1)) / s, s / 4, (m(1, 0) - m(0, 1)) / s]);
}

const norme = (v: V3): V3 => {
  const l = 1 / max(1e-9, hypot(v[0], v[1], v[2]));
  v[0] *= l;
  v[1] *= l;
  v[2] *= l;
  return v;
};
const croix = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Un membre de deux os tendu vers un but. */
export interface Membre {
  readonly haut: number;
  readonly bas: number;
  /** l'os qui suit : le pied ou la main ; à l'arrière d'une bête, le canon, entre le jarret et le pied */
  readonly bout: number;
  /** le pied, qui garde son aplomb au sol ; −1 pour une main */
  readonly pied: number;
  /** ce qui le porte : une hampe, sinon rien */
  readonly tient: number;
  /** sa place au repos, et là où on le veut, dans le modèle : le bout du pied, ou la main */
  readonly repos: V3;
  readonly but: V3;
  /** 1 : il atteint son but ; 0 : il suit son corps */
  force: number;
  /** de combien le pied pique autour de sa pointe, et de combien le canon se couche */
  pique: number;
  canon: number;
  readonly la: number;
  readonly lb: number;
  /** au repos : vers le bout, et du côté du coude */
  readonly a: V3;
  readonly b: V3;
  readonly n: V3;
  readonly pli: V3;
  /** au repos, du haut au bout */
  readonly ligne: V3;
  /** une main sur sa corde garde l'aplomb du torse */
  readonly fige: boolean;
}

/** Un os qui traîne : son bout a du poids et du retard. */
interface Souple {
  readonly os: number;
  readonly axe: V3;
  readonly long: number;
  readonly ici: V3;
  readonly avant: V3;
  readonly raideur: number;
  readonly poids: number;
  /** la part de sa pente qu'il garde quand le corps se penche */
  readonly pend: number;
}

const [T1, T2, T3]: [V3, V3, V3] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
const Q1: Quat = [0, 0, 0, 1];
const [QT, QU, QP] = [new Float32Array(4), new Float32Array(4), new Float32Array(4)];

/** Ce qu'une main peut tenir. */
const OUTILS = /^(arme|battoir|sceptre|roc|aiguille|arc)$/;
/** Ce qui ne se couche pas de lui-même quand le corps tombe : c'est rivé à autre chose. */
const RIVES = /^(machoire|crete|cornes|bois|chandelle|enclume|bourg|bolets|hotte|carquois|ecu|etrier|benne|doigt|nageoire|bec)/;

export class Squelette {
  readonly n: number;
  readonly rang = new Map<string, number>();
  readonly parent: Int8Array;
  /** au repos : la tête et le bout de chaque os */
  readonly tete: Float32Array;
  readonly fin: Float32Array;
  readonly gros: Float32Array;
  /** en pose : la rotation de chaque os et la place de sa tête */
  readonly q: Float32Array;
  readonly p: Float32Array;
  private readonly local: Float32Array;
  private readonly glisse: Float32Array;
  private readonly fixe: Uint8Array;
  /** ce que lit la carte graphique : trois lignes de matrice par os */
  readonly sortie: Float32Array;
  readonly membres = new Map<string, Membre>();
  private readonly souples: (Souple | null)[];
  /** les pans d'une robe, et la jambe que chacun accompagne */
  private readonly pans: (readonly [pan: number, jambe: number])[];
  /** les armes : leur pointe ne s'enfonce pas dans le sol */
  private readonly armes: Uint8Array;
  readonly avant: V3;
  readonly droite: V3;
  /** de combien le corps s'est déplacé depuis la dernière image, dans le repère du modèle */
  readonly elan: V3 = [0, 0, 0];
  vent = 0;
  /** 1 debout, 0 à terre : une étoffe ne pend plus d'un corps couché */
  droit = 1;
  private temps = 0;

  constructor(os: readonly Os[], cap: number, souple: (nom: string) => readonly [raideur: number, poids: number, pend?: number] | null) {
    const n = (this.n = os.length);
    const c = (cap * Math.PI) / 180;
    this.avant = [cos(c), 0, sin(c)];
    this.droite = [-sin(c), 0, cos(c)];
    this.parent = Int8Array.from(os, (o) => o[1]);
    this.tete = Float32Array.from(os.flatMap((o) => [o[2], o[3], o[4]]));
    this.fin = Float32Array.from(os.flatMap((o) => [o[5], o[6], o[7]]));
    this.gros = Float32Array.from(os, (o) => o[8]);
    this.q = new Float32Array(n * 4);
    this.local = new Float32Array(n * 4);
    this.p = new Float32Array(n * 3);
    this.glisse = new Float32Array(n * 3);
    this.fixe = new Uint8Array(n);
    this.sortie = new Float32Array(n * 12);
    os.forEach((o, i) => this.rang.set(o[0], i));
    this.armes = Uint8Array.from(os, (o) => (OUTILS.test(o[0]) ? 1 : 0));
    this.souples = os.map((o, i) => {
      const s = souple(o[0]);
      if (!s) return null;
      const axe: V3 = [o[5] - o[2], o[6] - o[3], o[7] - o[4]];
      const long = max(0.01, hypot(...axe));
      return { os: i, axe: norme(axe), long, ici: [o[5], o[6], o[7]], avant: [o[5], o[6], o[7]], raideur: s[0], poids: s[1], pend: s[2] ?? 0 };
    });
    this.pans = (['jupe_ar', 'jupe_av'] as const).flatMap((nom, k) => {
      const [pan, jambe] = [this.rang.get(nom), this.rang.get(k ? 'cuisse_g' : 'cuisse_d')];
      return pan === undefined || jambe === undefined || this.parent[pan] !== this.parent[jambe] ? [] : [[pan, jambe] as const];
    });
    this.zero();
  }

  a(nom: string): boolean {
    return this.rang.has(nom);
  }

  /** Déclare un membre : du haut au bout, plié du côté où il l'est déjà, sinon du côté dit (1 vers l'avant, −1 vers l'arrière). */
  membre(nom: string, haut: string, bas: string, bout: string, coude: 1 | -1, o: { tient?: string; pied?: string; fige?: boolean } = {}): void {
    const [h, b, e] = [haut, bas, bout].map((x) => this.rang.get(x) ?? -1) as [number, number, number];
    if (min(h, b, e) < 0) return;
    const pied = o.pied ? (this.rang.get(o.pied) ?? -1) : -1;
    const pt = (i: number): V3 => [this.tete[i * 3]!, this.tete[i * 3 + 1]!, this.tete[i * 3 + 2]!];
    const [H, G, P] = [pt(h), pt(b), pt(e)];
    const a: V3 = [G[0] - H[0], G[1] - H[1], G[2] - H[2]];
    const l: V3 = norme([P[0] - H[0], P[1] - H[1], P[2] - H[2]]);
    const la = hypot(...a);
    const lb = hypot(P[0] - G[0], P[1] - G[1], P[2] - G[2]);
    const s = a[0] * l[0] + a[1] * l[1] + a[2] * l[2];
    let pli: V3 = [a[0] - s * l[0], a[1] - s * l[1], a[2] - s * l[2]];
    if (hypot(...pli) < 0.12 * la) pli = [this.avant[0] * coude, 0, this.avant[2] * coude];
    const n = norme(croix(l, pli));
    /* le pli, remis d'équerre avec la ligne du membre */
    pli = norme(croix(n, l));
    this.membres.set(nom, { haut: h, bas: b, bout: e, pied, tient: o.tient ? (this.rang.get(o.tient) ?? -1) : -1, repos: pied >= 0 ? [this.fin[pied * 3]!, this.fin[pied * 3 + 1]!, this.fin[pied * 3 + 2]!] : P, but: [0, 0, 0], force: 1, pique: 0, canon: 0, la, lb, a: norme(a), b: norme([P[0] - G[0], P[1] - G[1], P[2] - G[2]]), n, pli, ligne: l, fige: o.fige ?? false });
    this.reposer(this.membres.get(nom)!);
  }

  zero(): void {
    this.local.fill(0);
    this.glisse.fill(0);
    for (let i = 0; i < this.n; i++) this.local[i * 4 + 3] = 1;
    for (const m of this.membres.values()) this.reposer(m);
  }
  private reposer(m: Membre): void {
    for (let k = 0; k < 3; k++) m.but[k] = m.repos[k]!;
    m.force = 1;
    m.pique = m.canon = 0;
  }

  /** Ajoute une rotation à un os : pencher vers l'avant, tourner vers sa gauche, rouler sur son flanc droit. */
  plier(nom: string, penche: number, tourne = 0, roule = 0): void {
    const i = this.rang.get(nom);
    if (i === undefined || !(penche || tourne || roule)) return;
    const [d, a] = [this.droite, this.avant];
    if (tourne) this.ajouter(i, 0, 1, 0, tourne);
    if (penche) this.ajouter(i, d[0], d[1], d[2], -penche);
    if (roule) this.ajouter(i, a[0], a[1], a[2], roule);
  }

  /** Tourne un os sur lui-même, de sa tête à son bout. */
  vriller(nom: string, angle: number): void {
    const i = this.rang.get(nom);
    if (i === undefined || !angle) return;
    const v = norme([this.fin[i * 3]! - this.tete[i * 3]!, this.fin[i * 3 + 1]! - this.tete[i * 3 + 1]!, this.fin[i * 3 + 2]! - this.tete[i * 3 + 2]!]);
    this.ajouter(i, v[0], v[1], v[2], angle);
  }

  /**
   * Pointe un os dans une direction, quelle que soit la pose de départ : 0 droit devant, un quart de tour vers le sol,
   * moins un quart vers le ciel. Une main pointe ce qu'elle tient. `force` : quelle part du chemin.
   */
  pointer(nom: string, angle: number, force: number): void {
    const i = this.rang.get(nom);
    if (i === undefined || force <= 0) return;
    const { local, parent, tete, fin, avant: a, droite: d } = this;
    let j = i;
    for (let n = i + 1; n < this.n; n++) if (this.armes[n] && parent[n] === i) j = n;
    QP.set([0, 0, 0, 1]);
    for (let o = parent[i]!; o >= 0; o = parent[o]!) {
      multiplier(local, o * 4, QP, 0, QT, 0);
      QP.set(QT);
    }
    multiplier(QP, 0, local, i * 4, QU, 0);
    norme(tourner(QU, 0, fin[j * 3]! - tete[j * 3]!, fin[j * 3 + 1]! - tete[j * 3 + 1]!, fin[j * 3 + 2]! - tete[j * 3 + 2]!, T1));
    const cote = (T1[0] * d[0] + T1[2] * d[2]) * 0.55;
    const plat = sqrt(1 - cote * cote);
    T2[0] = plat * cos(angle) * a[0] + cote * d[0];
    T2[1] = -plat * sin(angle);
    T2[2] = plat * cos(angle) * a[2] + cote * d[2];
    vers(T1, T2, Q1);
    const f = min(1, force);
    const l = 1 / hypot(Q1[0] * f, Q1[1] * f, Q1[2] * f, 1 - f + Q1[3] * f);
    for (let k = 0; k < 4; k++) Q1[k] = (k === 3 ? 1 - f + Q1[3] * f : Q1[k]! * f) * l;
    /* la même rotation, vue du parent */
    multiplier(Q1, 0, QU, 0, QT, 0);
    for (let k = 0; k < 3; k++) QP[k]! *= -1;
    multiplier(QP, 0, QT, 0, QU, 0);
    local.set(QU, i * 4);
  }

  private ajouter(i: number, x: number, y: number, z: number, angle: number): void {
    const s = sin(angle / 2);
    Q1[0] = x * s;
    Q1[1] = y * s;
    Q1[2] = z * s;
    Q1[3] = cos(angle / 2);
    multiplier(this.local, i * 4, Q1, 0, QT, 0);
    this.local.set(QT, i * 4);
  }

  /** Déplace un os, dans le repère du corps : devant, en haut, à droite. */
  glisser(nom: string, devant: number, haut: number, droite = 0): void {
    const i = this.rang.get(nom);
    if (i === undefined) return;
    this.glisse[i * 3]! += this.avant[0] * devant + this.droite[0] * droite;
    this.glisse[i * 3 + 1]! += haut;
    this.glisse[i * 3 + 2]! += this.avant[2] * devant + this.droite[2] * droite;
  }

  /** Vise ailleurs avec un membre, dans le repère du corps. */
  viser(nom: string, devant: number, haut: number, droite = 0): void {
    const m = this.membres.get(nom);
    if (!m) return;
    m.but[0] += this.avant[0] * devant + this.droite[0] * droite;
    m.but[1] += haut;
    m.but[2] += this.avant[2] * devant + this.droite[2] * droite;
  }

  private descendre(dt: number): void {
    const { q, p, tete, local, glisse, parent, fixe } = this;
    for (let i = 0; i < this.n; i++) {
      const o = parent[i]!;
      const [i3, i4] = [i * 3, i * 4];
      if (o < 0) {
        for (let k = 0; k < 3; k++) p[i3 + k] = tete[i3 + k]! + glisse[i3 + k]!;
        if (!fixe[i]) for (let k = 0; k < 4; k++) q[i4 + k] = local[i4 + k]!;
      } else {
        const [o3, o4] = [o * 3, o * 4];
        tourner(q, o4, tete[i3]! - tete[o3]! + glisse[i3]!, tete[i3 + 1]! - tete[o3 + 1]! + glisse[i3 + 1]!, tete[i3 + 2]! - tete[o3 + 2]! + glisse[i3 + 2]!, T1);
        if (fixe[i] !== 2) for (let k = 0; k < 3; k++) p[i3 + k] = p[o3 + k]! + T1[k]!;
        if (!fixe[i]) multiplier(q, o4, local, i4, q, i4);
      }
      if (this.armes[i]) this.retenir(i);
      const s = dt >= 0 ? this.souples[i] : null;
      if (s) this.trainer(s, dt);
    }
  }

  /** Une arme qui viserait sous terre se relève jusqu'au ras du sol. */
  private retenir(i: number): void {
    const { q, p, fin, tete, gros } = this;
    tourner(q, i * 4, fin[i * 3]! - tete[i * 3]!, fin[i * 3 + 1]! - tete[i * 3 + 1]!, fin[i * 3 + 2]! - tete[i * 3 + 2]!, T1);
    if (p[i * 3 + 1]! + T1[1] >= gros[i]!) return;
    this.incliner(i, (gros[i]! - p[i * 3 + 1]!) / max(1e-6, hypot(...T1)), 1);
  }

  /** Tourne un os (sa direction est dans T1) pour que sa montée devienne `but`, d'une part `k` du chemin. La rotation reste dans Q1. */
  private incliner(i: number, but: number, k: number): void {
    norme(T1);
    const y = T1[1] + (min(0.95, max(-0.95, but)) - T1[1]) * k;
    const h = hypot(T1[0], T1[2]);
    const m = sqrt(1 - y * y);
    T2[0] = h > 0.02 ? (T1[0] / h) * m : this.avant[0] * m;
    T2[1] = y;
    T2[2] = h > 0.02 ? (T1[2] / h) * m : this.avant[2] * m;
    vers(T1, T2, Q1);
    multiplier(Q1, 0, this.q, i * 4, QT, 0);
    this.q.set(QT, i * 4);
  }

  /** Le corps lâche : chaque os, du bassin jusqu'au bout des doigts, se couche sur le sol. `k` : quelle part du chemin. */
  coucher(k: number, rampe = false): void {
    if (k <= 0) return;
    const { q, p, parent, tete, fin, gros } = this;
    const avant = Float32Array.from(p);
    const D = new Float32Array(this.n * 4);
    const b = this.rang.get('bassin') ?? 0;
    for (const [nom, i] of this.rang) {
      const [i3, i4, o] = [i * 3, i * 4, parent[i]!];
      if (o < 0) {
        D[i4 + 3] = 1;
        if (!rampe) p[i3 + 1]! += (gros[b]! - avant[b * 3 + 1]!) * k;
      } else {
        D.copyWithin(i4, o * 4, o * 4 + 4);
        tourner(D, o * 4, avant[i3]! - avant[o * 3]!, avant[i3 + 1]! - avant[o * 3 + 1]!, avant[i3 + 2]! - avant[o * 3 + 2]!, T1);
        for (let c = 0; c < 3; c++) p[i3 + c] = p[o * 3 + c]! + T1[c]!;
        /* ce qu'il tenait roule à terre ; une épaule, une hanche ne restent pas en l'air */
        const haut = this.armes[i] ? gros[i]! : gros[b]! * 1.3;
        if (!RIVES.test(nom) && !rampe) p[i3 + 1]! += (min(haut, max(gros[i]! * 0.8, p[i3 + 1]!)) - p[i3 + 1]!) * k;
      }
      multiplier(D, i4, q, i4, QT, 0);
      q.set(QT, i4);
      if (RIVES.test(nom) || (rampe && o < 0)) continue;
      tourner(q, i4, fin[i3]! - tete[i3]!, fin[i3 + 1]! - tete[i3 + 1]!, fin[i3 + 2]! - tete[i3 + 2]!, T1);
      this.incliner(i, (gros[i]! - p[i3 + 1]!) / max(1e-6, hypot(...T1)), k);
      multiplier(Q1, 0, D, i4, QT, 0);
      D.set(QT, i4);
    }
    this.ecrire();
  }

  /** Le bout d'un os souple : son élan, ce qui le rappelle à sa place, son poids, le vent. */
  private trainer(s: Souple, dt: number): void {
    const { q, p, elan } = this;
    const [i3, i4] = [s.os * 3, s.os * 4];
    tourner(q, i4, s.axe[0], s.axe[1], s.axe[2], T1);
    for (let k = 0; k < 3; k++) T3[k] = T1[k]!;
    /* une étoffe pend : le corps se penche, elle garde sa pente */
    const pend = s.pend * this.droit;
    if (pend > 0) {
      for (let k = 0; k < 3; k++) T1[k] = T1[k]! + (s.axe[k]! - T1[k]!) * pend;
      norme(T1);
    }
    const d = min(dt, 1 / 24);
    if (d > 0) {
      const garde = exp(-5.5 * d);
      const rappel = 1 - exp(-s.raideur * d);
      const souffle = this.vent * (0.6 * sin(this.temps * 2.3 + s.os * 1.7) + 0.4 * sin(this.temps * 5.1 + s.os * 2.9));
      for (let k = 0; k < 3; k++) {
        /* le corps avance : dans son repère, ce qui traîne recule */
        const [ici, av] = [s.ici[k]! - elan[k]!, s.avant[k]! - elan[k]!];
        const v = (ici - av) * garde;
        const but = p[i3 + k]! + T1[k]! * s.long;
        s.avant[k] = ici;
        s.ici[k] = ici + v + (but - ici) * rappel + (k === 1 ? -s.poids * d * d * 9 : k === 0 ? souffle * d * 0.12 : souffle * d * 0.08);
      }
    } else for (let k = 0; k < 3; k++) s.ici[k] = s.avant[k] = p[i3 + k]! + T1[k]! * s.long;
    T2[0] = s.ici[0] - p[i3]!;
    T2[1] = s.ici[1] - p[i3 + 1]!;
    T2[2] = s.ici[2] - p[i3 + 2]!;
    norme(T2);
    /* jamais trop loin de sa place : une étoffe se retrousserait, un pompon passerait par-dessus la tête */
    const angle = T2[0] * T1[0] + T2[1] * T1[1] + T2[2] * T1[2];
    const borne = s.pend > 0.6 ? 0.88 : 0.72;
    if (angle < borne) {
      const cote = sqrt(max(1e-6, 1 - angle * angle));
      const m = sqrt(1 - borne * borne) / cote;
      for (let k = 0; k < 3; k++) T2[k] = T1[k]! * borne + (T2[k]! - T1[k]! * angle) * m;
      norme(T2);
    }
    for (let k = 0; k < 3; k++) s.ici[k] = p[i3 + k]! + T2[k]! * s.long;
    vers(T3, T2, Q1);
    multiplier(Q1, 0, q, i4, QT, 0);
    q.set(QT, i4);
  }

  /** Une hampe n'est jamais plus loin que les bras qui la tiennent : elle revient à leur portée. */
  private retirer(): void {
    const { q, p, tete, fixe } = this;
    for (let tour = 0; tour < 3; tour++)
      for (const m of this.membres.values()) {
        if (m.tient < 0) continue;
        const [t, h] = [m.tient * 3, m.haut * 3];
        tourner(q, m.tient * 4, m.but[0] - tete[t]!, m.but[1] - tete[t + 1]!, m.but[2] - tete[t + 2]!, T3);
        for (let k = 0; k < 3; k++) T3[k]! += p[t + k]! - p[h + k]!;
        const trop = hypot(...T3) - (m.la + m.lb) * 0.985;
        if (trop <= 0) continue;
        norme(T3);
        for (let k = 0; k < 3; k++) p[t + k]! -= T3[k]! * trop;
        fixe[m.tient] = 2;
      }
  }

  private tendre(m: Membre): void {
    if (m.force <= 0) return;
    const { q, p, parent, tete, fixe } = this;
    const [h, b, e] = [m.haut, m.bas, m.bout];
    /* une main sur sa hampe la suit où qu'elle aille */
    if (m.tient >= 0) {
      const t = m.tient;
      tourner(q, t * 4, m.but[0] - tete[t * 3]!, m.but[1] - tete[t * 3 + 1]!, m.but[2] - tete[t * 3 + 2]!, T3);
      for (let k = 0; k < 3; k++) T3[k]! += p[t * 3 + k]!;
    } else for (let k = 0; k < 3; k++) T3[k] = m.but[k]!;
    if (m.pied >= 0) {
      /* la pointe du pied est au sol : on remonte de là à la cheville, puis au jarret */
      const i = m.pied;
      this.aplomb(i, m.pique, m.force);
      tourner(q, i * 4, this.fin[i * 3]! - tete[i * 3]!, this.fin[i * 3 + 1]! - tete[i * 3 + 1]!, this.fin[i * 3 + 2]! - tete[i * 3 + 2]!, T1);
      for (let k = 0; k < 3; k++) T3[k]! -= T1[k]!;
      if (i !== e) {
        this.aplomb(e, m.canon, m.force);
        tourner(q, e * 4, tete[i * 3]! - tete[e * 3]!, tete[i * 3 + 1]! - tete[e * 3 + 1]!, tete[i * 3 + 2]! - tete[e * 3 + 2]!, T1);
        for (let k = 0; k < 3; k++) T3[k]! -= T1[k]!;
      }
    }
    for (let k = 0; k < 3; k++) T3[k] = p[e * 3 + k]! + (T3[k]! - p[e * 3 + k]!) * m.force;
    const H: V3 = [p[h * 3]!, p[h * 3 + 1]!, p[h * 3 + 2]!];
    const u: V3 = [T3[0] - H[0], T3[1] - H[1], T3[2] - H[2]];
    const l = min(max(hypot(...u), Math.abs(m.la - m.lb) + 0.004), (m.la + m.lb) * 0.998);
    norme(u);
    const o = parent[h]!;
    if (o >= 0) tourner(q, o * 4, m.pli[0], m.pli[1], m.pli[2], T2);
    else for (let k = 0; k < 3; k++) T2[k] = m.pli[k]!;
    /* un bras garde son coude du même côté de sa ligne, où qu'aille la main : il ne bascule pas d'une image à l'autre */
    if (m.pied < 0) {
      if (o >= 0) tourner(q, o * 4, m.ligne[0], m.ligne[1], m.ligne[2], T1);
      else for (let k = 0; k < 3; k++) T1[k] = m.ligne[k]!;
      vers(T1, u, Q1);
      tourner(Q1, 0, T2[0], T2[1], T2[2], T2);
    }
    const s = T2[0] * u[0] + T2[1] * u[1] + T2[2] * u[2];
    const w = norme([T2[0] - s * u[0], T2[1] - s * u[1], T2[2] - s * u[2]]);
    const n = norme(croix(u, w));
    const ca = min(1, max(-1, (m.la * m.la + l * l - m.lb * m.lb) / (2 * m.la * l)));
    const sa = sqrt(1 - ca * ca);
    const a: V3 = [ca * u[0] + sa * w[0], ca * u[1] + sa * w[1], ca * u[2] + sa * w[2]];
    const g: V3 = norme([u[0] * l - a[0] * m.la, u[1] * l - a[1] * m.la, u[2] * l - a[2] * m.la]);
    repere(m.a, m.n, a, n, Q1);
    q.set(Q1, h * 4);
    repere(m.b, m.n, g, n, Q1);
    q.set(Q1, b * 4);
    fixe[h] = fixe[b] = 1;
    /* la main suit sa hampe, sinon son bras */
    if (m.tient >= 0) {
      q.copyWithin(e * 4, m.tient * 4, m.tient * 4 + 4);
      fixe[e] = 1;
    } else if (m.fige && o >= 0 && m.force > 0.999) {
      /* la main sur la corde ne vrille pas avec son bras : la flèche qu'elle tient resterait en travers */
      q.copyWithin(e * 4, o * 4, o * 4 + 4);
      fixe[e] = 1;
    }
  }

  /** Un pan de robe fait la moitié du chemin de la jambe qui est dessous : le tissu ne se croise ni ne se tend. */
  private accompagner(pan: number, jambe: number): void {
    const { q, local, parent } = this;
    const [o, j] = [parent[pan]! * 4, jambe * 4];
    for (let k = 0; k < 4; k++) Q1[k] = k < 3 ? -q[o + k]! : q[o + 3]!;
    multiplier(Q1, 0, q, j, QT, 0);
    const f = QT[3]! < 0 ? -1 : 1;
    const l = 1 / hypot(QT[0]!, QT[1]!, QT[2]!, QT[3]! * f + 1);
    for (let k = 0; k < 4; k++) Q1[k] = (QT[k]! * f + (k < 3 ? 0 : 1)) * l;
    multiplier(Q1, 0, local, pan * 4, QT, 0);
    local.set(QT, pan * 4);
  }

  /** Met un os d'aplomb avec le sol, piqué vers l'avant d'un certain angle ; d'autant moins que le corps l'emporte. */
  private aplomb(i: number, pique: number, force: number): void {
    const { q, droite: d } = this;
    const s = sin(-pique / 2);
    const [x, y, z, w] = [d[0] * s, d[1] * s, d[2] * s, cos(pique / 2)];
    const k = i * 4;
    const f = q[k]! * x + q[k + 1]! * y + q[k + 2]! * z + q[k + 3]! * w < 0 ? -force : force;
    const [a, b, c, e] = [q[k]! * (1 - force) + x * f, q[k + 1]! * (1 - force) + y * f, q[k + 2]! * (1 - force) + z * f, q[k + 3]! * (1 - force) + w * f];
    const l = 1 / hypot(a, b, c, e);
    q[k] = a * l;
    q[k + 1] = b * l;
    q[k + 2] = c * l;
    q[k + 3] = e * l;
    this.fixe[i] = 1;
  }

  /** Toute la pose, d'un os à l'autre. `dt` : le temps passé, zéro pour repartir du calme. */
  poser(dt: number): void {
    this.temps += dt;
    this.fixe.fill(0);
    this.descendre(-1);
    this.retirer();
    for (const m of this.membres.values()) if (m.tient < 0) this.tendre(m);
    for (const m of this.membres.values()) if (m.tient >= 0) this.tendre(m);
    for (const [pan, jambe] of this.pans) this.accompagner(pan, jambe);
    this.descendre(max(0, dt));
    this.elan.fill(0);
    this.ecrire();
  }

  private ecrire(): void {
    const { q, p, tete, sortie: o } = this;
    for (let i = 0; i < this.n; i++) {
      const [x, y, z, w] = [q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!];
      const k = i * 12;
      o[k] = 1 - 2 * (y * y + z * z);
      o[k + 1] = 2 * (x * y - z * w);
      o[k + 2] = 2 * (x * z + y * w);
      o[k + 4] = 2 * (x * y + z * w);
      o[k + 5] = 1 - 2 * (x * x + z * z);
      o[k + 6] = 2 * (y * z - x * w);
      o[k + 8] = 2 * (x * z - y * w);
      o[k + 9] = 2 * (y * z + x * w);
      o[k + 10] = 1 - 2 * (x * x + y * y);
      const [jx, jy, jz] = [tete[i * 3]!, tete[i * 3 + 1]!, tete[i * 3 + 2]!];
      for (let r = 0; r < 3; r++) o[k + r * 4 + 3] = p[i * 3 + r]! - (o[k + r * 4]! * jx + o[k + r * 4 + 1]! * jy + o[k + r * 4 + 2]! * jz);
    }
  }

  /** Où est le bout d'un os dans la pose. */
  bout(i: number, o: V3 = [0, 0, 0]): V3 {
    tourner(this.q, i * 4, this.fin[i * 3]! - this.tete[i * 3]!, this.fin[i * 3 + 1]! - this.tete[i * 3 + 1]!, this.fin[i * 3 + 2]! - this.tete[i * 3 + 2]!, o);
    for (let k = 0; k < 3; k++) o[k]! += this.p[i * 3 + k]!;
    return o;
  }

  /** L'inclinaison d'un os au repos, vue de côté : 0 à plat vers l'avant, un quart de tour s'il pend. */
  pente(i: number): number {
    const [x, y, z] = [this.fin[i * 3]! - this.tete[i * 3]!, this.fin[i * 3 + 1]! - this.tete[i * 3 + 1]!, this.fin[i * 3 + 2]! - this.tete[i * 3 + 2]!];
    return Math.atan2(-y, x * this.avant[0] + z * this.avant[2]);
  }

  /** À quelle distance d'un os est un point, au repos. */
  ecart(i: number, x: number, y: number, z: number): number {
    const [a, b] = [this.tete, this.fin];
    const d = [0, 1, 2].map((k) => b[i * 3 + k]! - a[i * 3 + k]!) as V3;
    const v: V3 = [x - a[i * 3]!, y - a[i * 3 + 1]!, z - a[i * 3 + 2]!];
    const t = min(1, max(0, (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / max(1e-9, d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
    return hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]);
  }

  /** Le point le plus bas du corps, chair comprise. */
  plancher(sauf?: RegExp): number {
    let b = Infinity;
    for (const [nom, i] of this.rang) {
      if (sauf?.test(nom) || this.souples[i]) continue;
      b = min(b, this.p[i * 3 + 1]! - this.gros[i]!, this.bout(i, T3)[1] - this.gros[i]!);
    }
    return b;
  }

  /** Soulève ou abaisse toute la pose. */
  hausser(y: number): void {
    for (let i = 0; i < this.n; i++) {
      this.p[i * 3 + 1]! += y;
      this.sortie[i * 12 + 7]! += y;
    }
    for (const s of this.souples) {
      if (!s) continue;
      s.ici[1] += y;
      s.avant[1] += y;
    }
  }
}
