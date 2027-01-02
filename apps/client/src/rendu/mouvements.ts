/**
 * Comment chaque créature bouge. Trois couches s'ajoutent sur sa pose peinte : la vie au repos (le souffle, un regard,
 * une manie de temps en temps), la marche, puis le geste en cours (l'élan, le coup, le retour). Un geste s'écrit comme une
 * partition : pour chaque os, des instants et des valeurs. Rien n'est chargé, tout se joue sur `squelette.ts`.
 */
import type { Squelette } from './squelette.js';

const { sin, cos, PI, abs, max, min, floor, hypot } = Math;
const doux = (t: number): number => t * t * (3 - 2 * t);
const entre = (x: number, a: number, b: number): number => doux(min(1, max(0, (x - a) / (b - a))));

/** Des instants (0 à 1) et leurs valeurs ; pour une direction, combien on y tient. */
type Portee = readonly (readonly [instant: number, valeur: number, poids?: number])[];
/**
 * `os.a` le pointe : 0 droit devant, un quart de tour vers le sol, moins un quart vers le ciel ; `os.p` penche vers l'avant, `os.t` tourne vers sa gauche, `os.r` roule sur sa droite, `os.v` vrille ;
 * `os.x` avance, `os.y` monte, `os.z` va vers sa droite ; `>membre.x|y|z` déplace le but d'un pied ou d'une main, `>membre.q` pique la pointe du pied.
 */
export type Partition = Readonly<Record<string, Portee>>;

export function lire(p: Portee, k: number, quoi: 1 | 2 = 1): number {
  let i = 0;
  while (i < p.length && p[i]![0] <= k) i++;
  if (!i) return p[0]![quoi] ?? 0;
  const [a, b] = [p[i - 1]!, p[i]];
  const x = a[quoi] ?? 0;
  return b ? x + ((b[quoi] ?? 0) - x) * doux((k - a[0]) / (b[0] - a[0])) : x;
}

export function jouerPartition(s: Squelette, p: Partition, k: number, force = 1, libre?: Corps['libre']): void {
  const [arme, tronc] = [s.rang.get('arme'), s.rang.get('torse') ?? s.rang.get('tronc')];
  /* une arme portée d'une seule main la suit : elle n'a pas de chemin à elle */
  const suit = arme !== undefined && s.parent[arme] !== tronc && s.parent[arme] !== s.rang.get('tronc');
  const robe = s.a('jupe_av');
  for (const clef in p) {
    const point = clef.length - 2;
    const [nom, quoi] = [clef.slice(0, point), clef[point + 1]];
    if (suit && nom === 'arme' && /[xyz]/.test(quoi!)) continue;
    const tenu = libre && /^(bras|avant|main)_[dg]$/.test(nom) ? libre[nom.slice(-1) as 'd' | 'g'] : 1;
    if (quoi === 'a') {
      s.pointer(nom, lire(p[clef]!, k), lire(p[clef]!, k, 2) * force * tenu);
      continue;
    }
    /* sous une robe, le pas est court : la bottine ne quitte pas l'ourlet */
    const v = lire(p[clef]!, k) * force * tenu * (robe && /^>|^bassin$/.test(nom) ? 0.4 : 1);
    if (!v) continue;
    if (nom[0] === '>') {
      const m = nom.slice(1);
      if (quoi === 'q') {
        const b = s.membres.get(m);
        if (b) b.pique += v;
      } else s.viser(m, quoi === 'x' ? v : 0, quoi === 'y' ? v : 0, quoi === 'z' ? v : 0);
    } else if (quoi === 'p') s.plier(nom, v);
    else if (quoi === 't') s.plier(nom, 0, v);
    else if (quoi === 'r') s.plier(nom, 0, 0, v);
    else if (quoi === 'v') s.vriller(nom, v);
    else s.glisser(nom, quoi === 'x' ? v : 0, quoi === 'y' ? v : 0, quoi === 'z' ? v : 0);
  }
}

/** Un élan pris jusqu'à `e`, porté au contact `c`, tenu un instant, puis rendu. */
const coup = (elan: number, frappe: number, e = 0.24, c = 0.4, tenu = 0.54, fin = 0.95): Portee => [[0, 0], [e, elan], [c, frappe], [tenu, frappe * 0.92], [fin, 0]];
/** Un bras ou une arme qui vise : l'élan, la frappe, le retour à sa place. */
const vise = (elan: number, frappe: number, e = 0.27, c = 0.41, tenu = 0.56, fin = 0.95, poids = 1): Portee => [[0, elan, 0], [e, elan, poids], [c, frappe, poids], [tenu, frappe, poids * 0.95], [fin, frappe, 0]];
const pas = (loin: number, de = 0.2, a = 0.4, re = 0.62, fin = 0.9): Portee => [[de, 0], [a, loin], [re, loin], [fin, 0]];
const leve = (haut: number, de = 0.2, a = 0.4, re = 0.62, fin = 0.9): Portee => [[de, 0], [(de + a) / 2, haut], [a, 0], [re, 0], [(re + fin) / 2, haut * 0.6], [fin, 0]];

/** Les coups, un par manière de se battre. L'arme porte à 0,42. */
export const COUPS = {
  /** la fourche, la pique, l'épieu, tenus à deux mains : on recule, puis tout le corps pousse derrière la pointe */
  estoc: {
    'bassin.x': coup(-0.05, 0.13), 'bassin.y': coup(-0.02, -0.035), 'bassin.t': coup(-0.12, 0.06), 'torse.p': coup(-0.13, 0.2), 'torse.t': coup(-0.24, 0.14), 'cou.t': coup(0.2, -0.2), 'cou.p': coup(0.06, -0.12),
    'arme.x': coup(-0.09, 0.17), 'arme.t': coup(0.1, -0.3), 'arme.a': vise(-0.12, 0.06, 0.24, 0.4, 0.54, 0.95, 0.7), '>pied_g.x': pas(0.11), '>pied_g.y': leve(0.05), '>pied_d.q': coup(0, 0.5),
  },
  /** le pic, la masse, le battoir : levé loin derrière la tête, abattu */
  taille: {
    'bassin.x': coup(-0.05, 0.11), 'bassin.y': coup(0.02, -0.06), 'torse.p': coup(-0.24, 0.42), 'torse.t': coup(-0.22, 0.1), 'cou.p': coup(0.12, -0.2),
    'arme.a': vise(-2, 0.28), 'arme.y': coup(0.13, -0.02), 'arme.x': [[0, 0], [0.1, 0.1], [0.24, 0.1], [0.4, 0.14], [0.54, 0.12], [0.95, 0]], '>pied_g.x': pas(0.1), '>pied_g.y': leve(0.06), '>pied_d.q': coup(0, 0.45),
  },
  /** à une main : le bras de l'arme passe par-dessus l'épaule */
  masse: {
    'bassin.x': coup(-0.05, 0.12), 'bassin.y': coup(0.01, -0.045), 'torse.p': coup(-0.18, 0.34), 'torse.t': coup(-0.3, 0.08), 'cou.t': coup(0.2, -0.16), 'cou.p': coup(0.08, -0.16),
    'bras_d.a': vise(-2.5, 0.35), 'avant_d.a': vise(-1.9, 0.15, 0.28, 0.41), 'main_d.a': vise(-2.5, 0.4, 0.28, 0.43), 'bras_g.p': coup(-0.3, 0.35), '>pied_g.x': pas(0.1), '>pied_g.y': leve(0.05), '>pied_d.q': coup(0, 0.45),
  },
  /** la pioche tenue debout : elle part en arrière, puis tombe de tout son poids */
  pioche: {
    'bassin.x': coup(-0.05, 0.13), 'bassin.y': coup(0.015, -0.05), 'torse.p': coup(-0.24, 0.36), 'torse.t': coup(-0.2, 0.05), 'cou.t': coup(0.16, -0.12), 'cou.p': coup(0.1, -0.16),
    'bras_d.p': coup(-0.55, -1), 'avant_d.p': coup(-0.5, 0.05), 'main_d.p': coup(-0.35, 2), 'bras_g.p': coup(-0.3, 0.35), '>pied_g.x': pas(0.1), '>pied_g.y': leve(0.05), '>pied_d.q': coup(0, 0.45),
  },
  masse_g: {
    'bassin.x': coup(-0.05, 0.12), 'bassin.y': coup(0.01, -0.045), 'torse.p': coup(-0.2, 0.36), 'torse.t': coup(0.28, -0.22), 'cou.t': coup(-0.2, 0.18), 'cou.p': coup(0.08, -0.16),
    'bras_g.a': vise(-2.4, 0.35), 'avant_g.a': vise(-1.8, 0.15, 0.28, 0.41), 'main_g.a': vise(-2.5, 0.5, 0.29, 0.42), 'bras_d.p': coup(-0.3, 0.35), '>pied_g.x': pas(0.1), '>pied_g.y': leve(0.05), '>pied_d.q': coup(0, 0.45),
  },
  /** deux mains griffues, l'une après l'autre */
  griffes: {
    'bassin.x': coup(-0.07, 0.17), 'bassin.y': coup(-0.06, 0.01), 'torse.p': coup(-0.12, 0.42), 'torse.t': [[0, 0], [0.22, -0.4], [0.4, 0.08], [0.56, -0.25], [0.95, 0]], 'cou.p': coup(0.1, -0.25), 'cou.t': [[0, 0], [0.22, 0.28], [0.4, -0.2], [0.56, 0.18], [0.95, 0]],
    'bras_d.a': vise(-2, 0.35, 0.23, 0.42), 'avant_d.a': vise(-0.8, 0.2, 0.24, 0.43), 'main_d.a': vise(-0.9, 0.8, 0.26, 0.43), 'bras_g.a': vise(-0.7, 0.2, 0.4, 0.58, 0.69), 'avant_g.a': vise(-0.6, 0.15, 0.41, 0.59, 0.69), 'main_g.a': vise(-0.5, 0.8, 0.42, 0.58, 0.66), 'machoire.p': coup(0.3, 0.1),
    '>pied_g.x': pas(0.14), '>pied_g.y': leve(0.08), '>pied_d.q': coup(0, 0.55),
  },
  /** court sur pattes : il se ramasse, puis tout son poids part devant, les griffes avec */
  pataud: {
    'bassin.x': coup(-0.08, 0.2), 'bassin.y': [[0, 0], [0.2, -0.06], [0.32, 0.05], [0.42, -0.03], [0.95, 0]], 'torse.p': coup(0.14, -0.1), 'torse.t': coup(-0.26, 0.2), 'cou.p': coup(-0.1, 0.12), 'cou.t': coup(0.2, -0.16), 'machoire.p': coup(0.2, 0),
    'bras_d.p': coup(0.3, -0.6), 'avant_d.p': coup(0.12, -0.35), 'main_d.p': coup(0.2, -0.2), 'bras_g.p': coup(0.2, -0.35, 0.28, 0.44), 'avant_g.p': coup(0.1, -0.2, 0.28, 0.44),
    '>pied_g.x': pas(0.12), '>pied_g.y': leve(0.06), '>pied_d.q': coup(0, 0.4),
  },
  /** le ventre d'abord : il se cambre, et rentre dans l'autre */
  panse: {
    'bassin.x': coup(-0.09, 0.24), 'bassin.y': [[0, 0], [0.2, -0.07], [0.32, 0.07], [0.42, -0.02], [0.95, 0]], 'bassin.p': coup(0.08, -0.14), 'torse.p': coup(0.16, -0.18), 'torse.t': coup(-0.2, 0.12), 'cou.p': coup(-0.12, 0.2), 'cou.t': coup(0.16, -0.1),
    'bras_d.p': coup(0.12, -0.12), 'avant_d.p': coup(0.08, -0.1), 'bras_g.p': coup(0.15, -0.2), 'avant_g.p': coup(0.08, -0.12), '>pied_g.x': pas(0.12), '>pied_g.y': leve(0.07), '>pied_d.q': coup(0, 0.4),
  },
  /** un poing de pierre, lourd à lever */
  poing: {
    'bassin.x': coup(-0.05, 0.08, 0.27), 'bassin.y': coup(0.015, -0.05, 0.27), 'bassin.t': coup(0.1, -0.04, 0.27), 'torse.p': coup(-0.22, 0.32, 0.27), 'torse.t': coup(0.26, -0.18, 0.27), 'torse.r': coup(0.08, -0.05, 0.27), 'cou.t': coup(-0.2, 0.3, 0.27),
    'bras_g.a': vise(-1.9, 0.6, 0.29, 0.41), 'avant_g.a': vise(-2.3, 0.75, 0.29, 0.41), 'bras_d.p': coup(-0.35, 0.5, 0.27), '>pied_g.x': pas(0.08), '>pied_g.y': leve(0.06), '>pied_d.q': coup(0, 0.25),
  },
  /** la pierre levée à bout de bras, abattue */
  roc: {
    'bassin.x': coup(-0.05, 0.08, 0.27), 'bassin.y': coup(0.02, -0.06, 0.27), 'torse.p': coup(-0.26, 0.46, 0.27), 'torse.t': coup(0.18, -0.34, 0.27), 'cou.p': coup(0.1, -0.2, 0.27),
    'bras_g.a': vise(-1.9, 0.45, 0.28, 0.41), 'avant_g.a': vise(-2.2, 0.6, 0.28, 0.41), 'bras_d.p': coup(-0.3, 0.4, 0.27), '>pied_g.x': pas(0.08), '>pied_g.y': leve(0.06), '>pied_d.q': coup(0, 0.25),
  },
  /** ramassé, un bond, les crocs */
  morsure: {
    'bassin.x': coup(-0.08, 0.17), 'bassin.y': [[0, 0], [0.22, -0.07], [0.33, 0.05], [0.44, 0.01], [0.95, 0]], 'bassin.p': [[0, 0], [0.22, 0.12], [0.33, -0.22], [0.45, 0.1], [0.95, 0]], 'torse.p': [[0, 0], [0.22, 0.05], [0.33, -0.14], [0.45, 0.12], [0.95, 0]],
    'cou.p': coup(0.25, -0.1), 'cou.x': coup(-0.03, 0.05), 'tete.p': [[0, 0], [0.3, -0.4], [0.42, 0.25], [0.55, 0.18], [0.95, 0]], 'tete.t': [[0.4, 0], [0.47, 0.2], [0.54, -0.2], [0.62, 0.12], [0.75, 0]], 'machoire.p': [[0, 0], [0.18, 0.1], [0.33, 0.45], [0.42, -0.3], [0.6, -0.25], [0.95, 0]],
    '>pied_ad.x': pas(0.17, 0.2, 0.42), '>pied_ad.y': [[0.2, 0], [0.32, 0.13], [0.42, 0], [0.62, 0], [0.76, 0.04], [0.9, 0]], '>pied_ag.x': pas(0.19, 0.2, 0.42), '>pied_ag.y': [[0.2, 0], [0.32, 0.16], [0.42, 0], [0.66, 0], [0.8, 0.04], [0.92, 0]], '>pied_rd.q': coup(0, 0.5), '>pied_rg.q': coup(0, 0.5),
  },
  /** la tête basse, les défenses remontent */
  cornes: {
    'bassin.x': coup(-0.07, 0.17), 'bassin.y': coup(-0.03, 0.005), 'torse.p': coup(0.1, 0.04), 'cou.p': [[0, 0], [0.26, 0.32], [0.38, 0.3], [0.48, -0.42], [0.62, -0.25], [0.95, 0]], 'tete.p': [[0, 0], [0.26, 0.28], [0.38, 0.22], [0.48, -0.3], [0.95, 0]], 'tete.r': [[0.36, 0], [0.48, 0.2], [0.95, 0]], 'machoire.p': coup(0.15, 0.2),
    'bassin.p': [[0, 0], [0.24, 0.06], [0.48, -0.1], [0.95, 0]], '>pied_ad.x': [[0, 0], [0.08, -0.05], [0.16, 0], [0.24, -0.03], [0.4, 0.15], [0.62, 0.15], [0.9, 0]], '>pied_ad.y': [[0, 0], [0.12, 0.05], [0.18, 0], [0.3, 0.06], [0.4, 0], [0.62, 0], [0.76, 0.04], [0.9, 0]], '>pied_ag.x': pas(0.15), '>pied_ag.y': leve(0.06), '>pied_rd.q': coup(0, 0.4), '>pied_rg.q': coup(0, 0.4),
  },
  /** cabrée, les sabots de devant */
  ruade: {
    'bassin.x': coup(-0.05, 0.1), 'bassin.p': [[0, 0], [0.1, 0.05], [0.3, -0.62], [0.42, -0.3], [0.5, 0.05], [0.95, 0]], 'bassin.y': [[0, 0], [0.12, -0.03], [0.3, 0.02], [0.5, -0.01], [0.95, 0]], 'cou.p': [[0, 0], [0.3, 0.3], [0.46, 0.2], [0.95, 0]], 'tete.p': [[0, 0], [0.3, 0.25], [0.46, 0.1], [0.95, 0]],
    '>pied_ad.x': [[0.08, 0], [0.28, 0.02], [0.42, 0.24], [0.52, 0.1], [0.9, 0]], '>pied_ad.y': [[0.08, 0], [0.28, 0.4], [0.42, 0.26], [0.52, 0], [0.9, 0]], '>pied_ag.x': [[0.08, 0], [0.26, 0.06], [0.38, 0.2], [0.52, 0.1], [0.9, 0]], '>pied_ag.y': [[0.08, 0], [0.26, 0.42], [0.38, 0.3], [0.52, 0], [0.9, 0]], '>pied_rd.q': coup(0, 0.15),
  },
  /** la charge d'un cavalier : la monture se jette, le haut du corps pousse son arme */
  charge: {
    'bassin.x': coup(-0.05, 0.14), 'bassin.p': [[0, 0], [0.22, -0.16], [0.42, 0.08], [0.95, 0]], 'bassin.y': [[0, 0], [0.22, 0.03], [0.42, -0.015], [0.95, 0]], 'cou.p': coup(-0.1, 0.12), 'tronc.p': coup(-0.16, 0.34), 'tronc.t': coup(-0.24, 0.24), 'chef.p': coup(0.1, -0.2), 'arme.x': coup(-0.08, 0.15), 'arme.p': coup(-0.08, 0.1),
    '>pied_ad.x': pas(0.14, 0.12, 0.4), '>pied_ad.y': [[0.1, 0], [0.24, 0.14], [0.4, 0], [0.62, 0], [0.76, 0.03], [0.9, 0]], '>pied_ag.x': pas(0.16, 0.14, 0.42), '>pied_ag.y': [[0.12, 0], [0.27, 0.16], [0.42, 0], [0.66, 0], [0.8, 0.03], [0.92, 0]], '>pied_rd.q': coup(0, 0.4), '>pied_rg.q': coup(0, 0.4),
  },
  /** un cavalier qui frappe de haut : le sabre, le fouet */
  sabre: {
    'bassin.x': coup(-0.04, 0.13), 'bassin.p': [[0, 0], [0.22, -0.2], [0.42, 0.06], [0.95, 0]], 'bassin.y': [[0, 0], [0.22, 0.03], [0.42, -0.015], [0.95, 0]], 'tronc.p': coup(-0.16, 0.26), 'tronc.t': coup(-0.2, 0.24), 'chef.p': coup(0.08, -0.14), 'haut_d.a': vise(-2.3, -1, 0.25, 0.41), 'poing_d.a': vise(-2.4, 0.1, 0.26, 0.42),
    '>pied_ad.x': pas(0.13, 0.12, 0.4), '>pied_ad.y': [[0.1, 0], [0.24, 0.15], [0.4, 0], [0.62, 0], [0.76, 0.03], [0.9, 0]], '>pied_ag.x': pas(0.15, 0.14, 0.42), '>pied_ag.y': [[0.12, 0], [0.27, 0.17], [0.42, 0], [0.66, 0], [0.8, 0.03], [0.92, 0]], '>pied_rd.q': coup(0, 0.4), '>pied_rg.q': coup(0, 0.4),
  },
  /** le griffon : les ailes se lèvent, il se dresse, bec et serres retombent */
  griffon: {
    'bassin.x': coup(-0.06, 0.15), 'bassin.p': [[0, 0], [0.26, -0.32], [0.42, 0.12], [0.95, 0]], 'bassin.y': [[0, 0], [0.14, -0.04], [0.28, 0.05], [0.42, 0], [0.95, 0]], 'cou.p': coup(-0.15, 0.28), 'tete.p': [[0, 0], [0.28, -0.3], [0.42, 0.35], [0.95, 0]], 'machoire.p': [[0, 0], [0.28, 0.3], [0.42, -0.25], [0.55, 0.2], [0.95, 0]],
    'aile_d.p': [[0, 0], [0.26, 0.45], [0.42, -0.6], [0.6, -0.2], [0.95, 0]], 'aile_d.r': [[0, 0], [0.26, -0.4], [0.42, 0.5], [0.6, 0.2], [0.95, 0]], 'aile_d2.p': [[0, 0], [0.32, 0.2], [0.5, -0.25], [0.95, 0]], 'aile_g.r': [[0, 0], [0.26, 0.35], [0.42, -0.5], [0.6, -0.2], [0.95, 0]], 'aile_g2.r': [[0, 0], [0.32, 0.15], [0.5, -0.25], [0.95, 0]],
    '>pied_ad.x': [[0.05, 0], [0.26, 0.02], [0.42, 0.22], [0.56, 0.1], [0.9, 0]], '>pied_ad.y': [[0.05, 0], [0.26, 0.2], [0.42, 0.02], [0.56, 0], [0.9, 0]], '>pied_ag.x': pas(0.15), '>pied_ag.y': leve(0.2, 0.1), '>pied_rd.q': coup(0, 0.35), '>pied_rg.q': coup(0, 0.35),
  },
  /** le grand duc : serres en avant */
  serres: {
    'bassin.x': coup(-0.08, 0.2), 'bassin.y': [[0, 0], [0.24, 0.14], [0.42, 0.02], [0.95, 0]], 'bassin.p': [[0, 0], [0.24, -0.35], [0.42, -0.5], [0.6, -0.15], [0.95, 0]], 'tete.p': coup(0.3, 0.45), 'cuisse_d.p': coup(0.2, -0.7), 'cuisse_g.p': coup(0.15, -0.2), 'jambe_d.p': coup(0.3, -0.3), 'jambe_g.p': coup(0.2, -0.2), 'queue.p': coup(0.1, 0.45),
    'aile_d.p': [[0, 0], [0.24, 0.5], [0.4, -0.5], [0.58, 0.3], [0.95, 0]], 'aile_d.r': [[0, 0], [0.24, -0.4], [0.4, 0.5], [0.58, -0.2], [0.95, 0]], 'aile_g.p': [[0, 0], [0.24, 0.12], [0.4, -0.3], [0.58, 0.1], [0.95, 0]], 'aile_g.r': [[0, 0], [0.24, 0.15], [0.4, -0.35], [0.58, 0.1], [0.95, 0]],
  },
  /** le serpent se ramasse, puis se détend d'un trait */
  venin: {
    'cou.p': coup(-0.24, 0.3), 'cou2.p': coup(-0.28, 0.34), 'cou3.p': coup(-0.1, 0.1), 'cou.x': coup(-0.03, 0.05), 'tete.p': coup(0.5, -0.62), 'tete.x': coup(0, 0.04), 'machoire.p': [[0, 0], [0.24, 0.3], [0.38, 0.6], [0.5, -0.1], [0.95, 0]], 'aile_d.p': coup(0.3, -0.35), 'aile_g.r': coup(0.3, -0.35), 'bassin.x': coup(-0.03, 0.07),
  },
  /** la vouivre : elle se dresse, gorge pleine, et souffle */
  souffle: {
    'bassin.p': coup(-0.16, 0.08, 0.3, 0.44, 0.7), 'bassin.x': coup(-0.05, 0.05, 0.3, 0.44, 0.7), 'cou.p': coup(-0.3, 0.26, 0.3, 0.44, 0.7), 'cou2.p': coup(-0.2, 0.2, 0.3, 0.44, 0.7), 'tete.p': coup(0.3, -0.3, 0.3, 0.44, 0.7), 'machoire.p': coup(0.1, 0.5, 0.3, 0.42, 0.84), 'tete.t': [[0.44, 0], [0.54, 0.16], [0.66, -0.16], [0.8, 0]],
    'aile_d.p': coup(0.35, -0.3, 0.3, 0.46, 0.7), 'aile_d.r': coup(-0.35, 0.3, 0.3, 0.46, 0.7), 'aile_g.r': coup(0.35, -0.3, 0.3, 0.46, 0.7),
  },
  /** la pince de l'écrevisse */
  pince: {
    'bassin.x': coup(-0.07, 0.15), 'bassin.p': coup(-0.12, 0.08), 'pince_d.t': coup(-0.35, 0.3), 'pince_d.p': coup(-0.5, -0.06), 'pince_d2.p': coup(-0.4, -0.04), 'doigt_d.p': [[0, 0], [0.3, -0.5], [0.42, 0.18], [0.6, 0.1], [0.95, 0]], 'pince_g.p': coup(-0.4, 0.3), 'tete.p': coup(-0.1, 0.1),
  },
  /** le silure : tout le corps se jette, la gueule s'ouvre et claque */
  gueule: {
    'bassin.x': coup(-0.06, 0.16), 'bassin.p': [[0, 0], [0.24, -0.22], [0.42, 0.12], [0.95, 0]], 'torse.p': coup(-0.12, 0.1), 'tete.p': coup(-0.2, 0.16), 'machoire.p': [[0, 0], [0.28, 0.5], [0.42, -0.1], [0.95, 0]], 'queue.p': coup(0.12, -0.16), 'queue2.p': coup(0.14, -0.2), 'bras_d.p': coup(0.15, -0.2), 'bras_g.p': coup(0.15, -0.2),
  },
  /** la lavandière : le linge tournoie et claque */
  linge: {
    'bassin.x': coup(-0.08, 0.2), 'bassin.y': coup(0.01, -0.06), 'torse.p': coup(-0.16, 0.3), 'torse.t': coup(-0.34, 0.2), 'cou.t': coup(0.26, -0.18), 'cou.p': coup(0.08, -0.16),
    'arme.a': vise(0.7, 0.02), 'arme.y': coup(0.02, -0.05), 'arme.x': coup(-0.03, 0.2), 'linge.p': coup(0.5, -1.5, 0.22, 0.36), 'linge2.p': coup(0.3, -0.7, 0.24, 0.4), '>pied_g.x': pas(0.1), '>pied_g.y': leve(0.05), '>pied_d.q': coup(0, 0.4),
  },
} satisfies Record<string, Partition>;
export type Coup = keyof typeof COUPS;

/** Les tirs : la corde se tend, lâche à la moitié, et l'épaule encaisse. */
const TIRS = {
  arc: {
    'torse.p': [[0, 0], [0.4, -0.05], [0.5, -0.06], [0.58, 0.02], [1, 0]], 'torse.t': [[0, 0], [0.4, -0.09], [0.5, -0.1], [0.6, 0.05], [1, 0]], 'cou.t': [[0, 0], [0.4, 0.08], [0.5, 0.08], [1, 0]], 'bassin.x': [[0, 0], [0.4, -0.02], [0.5, -0.02], [0.62, 0.015], [1, 0]],
    '>main_d.x': [[0, 0], [0.42, -0.03], [0.5, -0.032], [0.54, -0.04], [0.66, -0.032], [1, 0]], '>main_d.y': [[0.5, 0], [0.56, 0.02], [1, 0]], '>main_g.x': [[0.5, 0], [0.54, 0.028], [0.7, 0.01], [1, 0]], '>main_g.y': [[0.5, 0], [0.56, -0.02], [0.75, -0.01], [1, 0]],
  },
  arbalete: {
    'torse.p': [[0, 0], [0.35, 0.05], [0.5, 0.05], [0.56, -0.13], [0.75, -0.03], [1, 0]], 'bassin.x': [[0, 0], [0.4, 0.01], [0.5, 0.01], [0.56, -0.035], [1, 0]], 'cou.p': [[0, 0], [0.35, 0.05], [0.5, 0.05], [0.58, 0.08], [1, 0]], 'arme.x': [[0, 0], [0.5, 0.005], [0.55, -0.05], [0.75, -0.01], [1, 0]], 'arme.p': [[0, 0], [0.5, 0], [0.56, -0.16], [0.78, -0.03], [1, 0]],
  },
  /** la main lance : l'aiguillée, la pierre, la gaude */
  jet: {
    'torse.p': [[0, 0], [0.3, -0.16], [0.5, 0.24], [0.64, 0.2], [1, 0]], 'torse.t': [[0, 0], [0.3, 0.3], [0.5, -0.32], [0.64, -0.26], [1, 0]], 'cou.t': [[0, 0], [0.3, -0.2], [0.5, 0.22], [1, 0]], 'bassin.x': [[0, 0], [0.3, -0.04], [0.5, 0.06], [1, 0]],
    'bras_g.a': vise(-2.6, -0.1, 0.3, 0.5, 0.64, 1), 'avant_g.a': vise(-1.9, 0.05, 0.3, 0.51, 0.66, 1), 'main_g.a': vise(-2.4, 0.1, 0.32, 0.52, 0.66, 1), 'bras_d.p': [[0, 0], [0.3, -0.3], [0.5, 0.35], [1, 0]], '>pied_g.x': pas(0.06, 0.26, 0.46), '>pied_g.y': leve(0.04, 0.26, 0.46),
  },
} satisfies Record<string, Partition>;
export type Tir = keyof typeof TIRS;

/** Un sort, un ordre : les bras s'ouvrent vers le ciel. */
const SORT: Partition = { 'torse.p': [[0, 0], [0.4, -0.2], [0.6, -0.16], [1, 0]], 'cou.p': [[0, 0], [0.4, -0.18], [0.6, -0.14], [1, 0]], 'bras_d.p': [[0, 0], [0.42, -1.3], [0.62, -1.2], [1, 0]], 'bras_g.p': [[0, 0], [0.42, -1.1], [0.62, -1], [1, 0]], 'arme.y': [[0, 0], [0.42, 0.13], [0.62, 0.12], [1, 0]], 'arme.p': [[0, 0], [0.42, -0.35], [0.62, -0.3], [1, 0]], 'tronc.p': [[0, 0], [0.4, -0.2], [1, 0]], 'haut_d.p': [[0, 0], [0.42, -0.5], [1, 0]] };
/** Le coup reçu : le corps plie, la tête suit avec un temps de retard. */
const RECU: Partition = {
  'bassin.x': [[0, 0], [0.18, -0.07], [0.55, -0.03], [1, 0]], 'bassin.y': [[0, 0], [0.25, -0.03], [0.7, -0.01], [1, 0]], 'bassin.p': [[0, 0], [0.16, -0.12], [0.5, 0.03], [1, 0]], 'torse.p': [[0, 0], [0.18, -0.26], [0.5, 0.1], [0.75, -0.02], [1, 0]], 'torse.t': [[0, 0], [0.18, 0.22], [0.5, -0.06], [1, 0]], 'cou.p': [[0, 0], [0.1, 0.16], [0.32, -0.34], [0.65, 0.08], [1, 0]], 'tete.p': [[0, 0], [0.32, -0.16], [0.7, 0.04], [1, 0]], 'tete.r': [[0, 0], [0.24, 0.16], [0.6, -0.05], [1, 0]],
  'bras_d.p': [[0, 0], [0.24, -0.35], [1, 0]], 'bras_g.p': [[0, 0], [0.24, -0.45], [1, 0]], 'tronc.p': [[0, 0], [0.2, -0.32], [0.55, 0.1], [1, 0]], 'chef.p': [[0, 0], [0.1, 0.15], [0.32, -0.3], [1, 0]], 'machoire.p': [[0, 0], [0.2, 0.3], [0.7, 0]], 'aile_d.p': [[0, 0], [0.2, 0.35], [0.6, -0.08], [1, 0]], 'aile_d.r': [[0, 0], [0.2, -0.3], [1, 0]], 'aile_g.r': [[0, 0], [0.2, 0.35], [1, 0]],
};
/** La victoire, selon qu'on a des bras ou des pattes. */
const JOIES: Readonly<Record<'bras' | 'pattes' | 'reptile', Partition>> = {
  bras: {
    'bassin.y': [[0, 0], [0.12, -0.05], [0.26, 0.09], [0.4, -0.04], [0.54, 0.08], [0.7, -0.03], [1, 0]], 'torse.p': [[0, 0], [0.26, -0.18], [0.7, -0.14], [1, 0]], 'cou.p': [[0, 0], [0.26, -0.22], [0.7, -0.18], [1, 0]], 'bras_d.p': [[0, 0], [0.26, -1.5], [0.4, -1.2], [0.54, -1.55], [0.8, -1.2], [1, 0]], 'bras_g.p': [[0, 0], [0.26, -1.2], [0.4, -0.9], [0.54, -1.3], [0.8, -0.9], [1, 0]],
    'arme.y': [[0, 0], [0.26, 0.16], [0.4, 0.1], [0.54, 0.17], [0.8, 0.1], [1, 0]], 'arme.p': [[0, 0], [0.26, -0.5], [0.8, -0.4], [1, 0]], '>pied_d.y': [[0.12, 0], [0.26, 0.08], [0.4, 0], [0.54, 0.07], [0.68, 0]], '>pied_g.y': [[0.12, 0], [0.26, 0.08], [0.4, 0], [0.54, 0.07], [0.68, 0]], '>pied_d.q': [[0.1, 0], [0.24, 0.6], [0.4, 0], [0.52, 0.6], [0.68, 0]], '>pied_g.q': [[0.1, 0], [0.24, 0.6], [0.4, 0], [0.52, 0.6], [0.68, 0]],
  },
  pattes: {
    'bassin.p': [[0, 0], [0.3, -0.34], [0.62, -0.28], [0.8, 0.03], [1, 0]], 'bassin.y': [[0, 0], [0.1, -0.03], [0.3, 0.02], [0.8, -0.015], [1, 0]], 'cou.p': [[0, 0], [0.3, -0.25], [0.62, -0.3], [1, 0]], 'tete.p': [[0, 0], [0.3, -0.2], [0.62, -0.25], [1, 0]], 'machoire.p': [[0, 0], [0.3, 0.4], [0.62, 0.4], [0.8, 0]], 'tronc.p': [[0, 0], [0.3, 0.2], [1, 0]], 'haut_d.p': [[0, 0], [0.3, -0.6], [0.7, -0.5], [1, 0]],
    '>pied_ad.y': [[0.1, 0], [0.3, 0.24], [0.62, 0.2], [0.8, 0]], '>pied_ag.y': [[0.1, 0], [0.32, 0.2], [0.6, 0.23], [0.8, 0]], '>pied_ad.x': [[0.1, 0], [0.3, 0.03], [0.46, 0.09], [0.62, 0.03], [0.8, 0]], 'aile_d.p': [[0, 0], [0.3, 0.4], [0.45, -0.3], [0.6, 0.4], [0.8, -0.2], [1, 0]], 'aile_d.r': [[0, 0], [0.3, -0.4], [0.45, 0.3], [0.6, -0.4], [0.8, 0.2], [1, 0]], 'aile_g.r': [[0, 0], [0.3, 0.4], [0.45, -0.3], [0.6, 0.4], [0.8, -0.2], [1, 0]],
  },
  reptile: { 'cou.p': [[0, 0], [0.3, -0.2], [0.7, -0.18], [1, 0]], 'cou2.p': [[0, 0], [0.3, -0.16], [0.7, -0.14], [1, 0]], 'tete.p': [[0, 0], [0.3, -0.2], [0.7, -0.25], [1, 0]], 'tete.t': [[0.2, 0], [0.4, 0.3], [0.6, -0.3], [0.85, 0]], 'machoire.p': [[0, 0], [0.3, 0.5], [0.7, 0.5], [0.9, 0]], 'aile_d.p': [[0, 0], [0.3, 0.35], [0.7, 0.3], [1, 0]], 'aile_g.r': [[0, 0], [0.3, 0.4], [0.7, 0.3], [1, 0]],
    /* l'écrevisse se cabre et fait claquer ses pinces */
    'torse.p': [[0, 0], [0.25, -0.13], [0.75, -0.11], [1, 0]], 'pince_d.p': [[0, 0], [0.25, -0.6], [0.5, -0.45], [0.75, -0.6], [1, 0]], 'pince_g.p': [[0, 0], [0.3, -0.6], [0.55, -0.4], [0.78, -0.6], [1, 0]], 'pince_d2.p': [[0, 0], [0.25, -0.25], [0.75, -0.2], [1, 0]], 'doigt_d.p': [[0, 0], [0.22, -0.45], [0.3, 0.1], [0.42, -0.45], [0.5, 0.1], [0.62, -0.45], [0.7, 0.1], [1, 0]],
  },
};

/** Les manies : de temps en temps, chacun s'ennuie à sa façon. */
const MANIES: Readonly<Record<'bras' | 'pattes' | 'reptile', readonly Partition[]>> = {
  bras: [
    { 'cou.t': [[0, 0], [0.18, 0.45], [0.42, 0.45], [0.6, -0.4], [0.82, -0.4], [1, 0]], 'torse.t': [[0, 0], [0.2, 0.08], [0.42, 0.08], [0.62, -0.08], [0.82, -0.08], [1, 0]] },
    { 'bassin.z': [[0, 0], [0.3, 0.03], [0.6, -0.025], [1, 0]], 'bassin.r': [[0, 0], [0.3, 0.06], [0.6, -0.05], [1, 0]], 'torse.r': [[0, 0], [0.3, -0.08], [0.6, 0.07], [1, 0]], 'cou.r': [[0, 0], [0.4, 0.14], [0.7, -0.12], [1, 0]] },
    { 'torse.p': [[0, 0], [0.3, -0.14], [0.55, -0.12], [0.75, 0.04], [1, 0]], 'cou.p': [[0, 0], [0.3, -0.14], [0.55, -0.12], [1, 0]], 'arme.y': [[0, 0], [0.3, 0.03], [0.55, 0.03], [0.68, -0.012], [1, 0]], 'bras_d.r': [[0, 0], [0.3, -0.12], [0.55, -0.1], [1, 0]], 'bras_g.r': [[0, 0], [0.3, 0.12], [0.55, 0.1], [1, 0]] },
  ],
  pattes: [
    { 'cou.t': [[0, 0], [0.2, 0.32], [0.45, 0.32], [0.65, -0.28], [0.85, -0.28], [1, 0]], 'tete.t': [[0, 0], [0.22, 0.2], [0.45, 0.2], [0.68, -0.2], [0.85, -0.2], [1, 0]] },
    { 'cou.p': [[0, 0], [0.25, 0.35], [0.7, 0.38], [1, 0]], 'cou2.p': [[0, 0], [0.25, 0.2], [0.7, 0.2], [1, 0]], 'tete.p': [[0, 0], [0.25, 0.16], [0.4, 0.05], [0.5, 0.18], [0.6, 0.05], [0.7, 0.18], [1, 0]], 'torse.p': [[0, 0], [0.25, 0.05], [0.7, 0.05], [1, 0]] },
    { '>pied_ad.x': [[0, 0], [0.12, 0.05], [0.24, -0.05], [0.36, 0.05], [0.48, -0.05], [0.62, 0]], '>pied_ad.y': [[0, 0], [0.1, 0.07], [0.2, 0], [0.24, 0], [0.34, 0.07], [0.44, 0], [0.48, 0], [0.55, 0.03], [0.62, 0]], 'cou.p': [[0, 0], [0.15, 0.14], [0.5, 0.12], [1, 0]] },
    { 'cou.r': [[0.1, 0], [0.18, 0.25], [0.27, -0.25], [0.36, 0.22], [0.45, -0.18], [0.55, 0]], 'tete.r': [[0.12, 0], [0.21, 0.3], [0.3, -0.3], [0.39, 0.26], [0.48, -0.2], [0.58, 0]], 'aile_d.p': [[0, 0], [0.25, 0.25], [0.4, 0.1], [0.55, 0.28], [0.9, 0]], 'aile_d.r': [[0, 0], [0.25, -0.22], [0.4, -0.08], [0.55, -0.24], [0.9, 0]], 'aile_g.r': [[0, 0], [0.25, 0.25], [0.4, 0.1], [0.55, 0.26], [0.9, 0]] },
  ],
  reptile: [
    { 'cou.t': [[0, 0], [0.25, 0.2], [0.65, -0.2], [1, 0]], 'cou2.t': [[0, 0], [0.3, 0.22], [0.7, -0.22], [1, 0]], 'tete.t': [[0, 0], [0.35, 0.3], [0.75, -0.3], [1, 0]] },
    { 'cou2.p': [[0, 0], [0.4, 0.2], [0.7, 0.18], [1, 0]], 'tete.p': [[0, 0], [0.4, 0.2], [0.7, -0.1], [1, 0]], 'machoire.p': [[0.3, 0], [0.5, 0.35], [0.7, 0]] },
  ],
};

/** Un cavalier à l'arrêt : il scrute l'horizon, flatte sa bête, salue de ce qu'il tient ; et elle baisse la tête, gratte le sol, s'ébroue, se cabre un peu. */
const AU_REPOS: readonly Partition[] = [
  { 'chef.t': [[0, 0], [0.16, 0.7], [0.42, 0.7], [0.62, -0.6], [0.86, -0.6], [1, 0]], 'tronc.t': [[0, 0], [0.18, 0.22], [0.42, 0.22], [0.64, -0.18], [0.86, -0.18], [1, 0]], 'tete.t': [[0.2, 0], [0.4, 0.2], [0.7, -0.24], [1, 0]] },
  { 'cou.p': [[0, 0], [0.25, 0.42], [0.72, 0.45], [1, 0]], 'cou2.p': [[0, 0], [0.25, 0.3], [0.72, 0.3], [1, 0]], 'tete.p': [[0, 0], [0.25, 0.1], [0.4, 0], [0.5, 0.14], [0.6, 0], [0.7, 0.14], [1, 0]], 'tronc.p': [[0, 0], [0.3, 0.12], [0.72, 0.12], [1, 0]], 'chef.p': [[0, 0], [0.3, 0.16], [0.7, 0.14], [1, 0]] },
  { 'haut_d.r': [[0, 0], [0.25, -0.22], [0.6, -0.2], [0.85, 0]], 'haut_d.p': [[0, 0], [0.22, -0.55], [0.36, -0.4], [0.48, -0.6], [0.62, -0.5], [0.88, 0]], 'haut_g.p': [[0, 0], [0.22, -0.5], [0.36, -0.38], [0.48, -0.55], [0.62, -0.45], [0.88, 0]], 'tronc.p': [[0, 0], [0.25, -0.1], [0.62, -0.1], [0.9, 0]], 'chef.p': [[0, 0], [0.25, -0.12], [0.62, -0.1], [0.9, 0]], 'cou.p': [[0, 0], [0.3, -0.1], [0.62, -0.08], [1, 0]] },
  { '>pied_ad.x': [[0, 0], [0.12, 0.06], [0.24, -0.05], [0.36, 0.06], [0.48, -0.05], [0.62, 0]], '>pied_ad.y': [[0, 0], [0.1, 0.08], [0.2, 0], [0.24, 0], [0.34, 0.08], [0.44, 0], [0.48, 0], [0.55, 0.03], [0.62, 0]], 'cou.p': [[0, 0], [0.15, 0.18], [0.5, 0.16], [1, 0]], 'chef.p': [[0.1, 0], [0.25, 0.2], [0.55, 0.18], [0.8, 0]] },
  { 'cou.r': [[0.1, 0], [0.18, 0.2], [0.27, -0.2], [0.36, 0.18], [0.45, -0.14], [0.55, 0]], 'tete.r': [[0.12, 0], [0.21, 0.3], [0.3, -0.3], [0.39, 0.26], [0.48, -0.2], [0.58, 0]], 'chef.t': [[0.5, 0], [0.65, -0.4], [0.85, -0.4], [1, 0]] },
  { 'bassin.p': [[0, 0], [0.08, 0.03], [0.26, -0.2], [0.42, -0.16], [0.56, 0.03], [0.7, 0]], 'bassin.y': [[0, 0], [0.08, -0.02], [0.26, 0.015], [0.56, -0.015], [0.7, 0]], 'cou.p': [[0, 0], [0.26, 0.12], [0.5, 0.1], [0.7, 0]], 'tronc.p': [[0, 0], [0.26, 0.22], [0.5, 0.12], [0.7, 0]], '>pied_ad.y': [[0.06, 0], [0.26, 0.2], [0.4, 0.14], [0.54, 0]], '>pied_ag.y': [[0.06, 0], [0.26, 0.24], [0.42, 0.15], [0.56, 0]], '>pied_ad.x': [[0.06, 0], [0.26, 0.04], [0.54, 0]], '>pied_ag.x': [[0.06, 0], [0.28, 0.07], [0.56, 0]] },
];

export type Allonge = 'marche' | 'trot' | 'galop' | 'vol' | 'rampe';
/** Ce qui distingue une créature d'une autre de même bâti. */
export interface Caractere {
  readonly coup: Coup;
  readonly tir?: Tir;
  readonly pas: Allonge;
  /** 1 : vif ; plus lourd, plus lent à respirer, à se balancer */
  readonly poids?: number;
  /** ses ailes battent dès le repos : il ne se pose jamais */
  readonly plane?: boolean;
  /** son visage nous regarde : il ne s'en détourne guère */
  readonly face?: boolean;
  /** monté : à l'arrêt, sa bête se tient d'aplomb sur ses pattes, même si le peintre l'a saisie en plein galop ; et il a ses manies à lui */
  readonly monte?: boolean;
}

export interface Instant {
  /** le temps qui passe, en secondes, décalé pour chacun */
  readonly t: number;
  /** de l'arrêt (0) à la pleine allure (1), et où en est la foulée, en radians */
  readonly marche: number;
  readonly phase: number;
  /** le temps qu'il a pour ses manies : 0 dès qu'il marche ou agit, 1 au repos */
  readonly loisir?: number;
  readonly geste: 'assaut' | 'tir' | 'sort' | 'coup' | 'joie' | 'mort' | null;
  /** où en est le geste, de 0 à 1 */
  readonly k: number;
}

interface Pied {
  readonly nom: string;
  readonly phase: number;
  /** de combien sa pointe est en avant de la hanche */
  readonly avance: number;
  /** à quelle hauteur la peinture l'a laissé : posé (presque zéro) ou levé */
  readonly haut: number;
  /** la hauteur de sa pointe une fois posé */
  readonly terre: number;
  /** sa longueur vue de côté, une fois en marche, et ce qu'il faut le tourner pour y être */
  readonly long: number;
  readonly repli: number;
  readonly replicanon: number;
  readonly arriere: boolean;
  /** 1 : tout le bas de la jambe est dans ce pied, comme au sabot d'un cheval */
  readonly canon: number;
}

/** Ce qu'il faut savoir d'un corps pour le faire marcher, relevé une fois sur son squelette. */
export interface Corps {
  readonly s: Squelette;
  readonly nature: 'bras' | 'pattes' | 'reptile';
  readonly pieds: readonly Pied[];
  /** les petites pattes d'une écrevisse, qui trottinent sans qu'on les pose une à une */
  readonly pattes: readonly string[];
  /** la longueur d'une patte, et celle d'une foulée au sol */
  readonly patte: number;
  readonly foulee: number;
  /** de combien il se redresse pour marcher, quand la peinture le montre fendu ou ramassé */
  readonly monte: number;
  readonly deuxMains: boolean;
  /** un bras peint contre le ventre y tient par la peau : il bouge moins que celui qui est au large */
  readonly libre: { readonly d: number; readonly g: number };
  readonly gisant: { readonly roule: number; readonly penche: number };
}

const RYTHMES: Record<Exclude<Allonge, 'vol' | 'rampe'>, Record<string, number>> = {
  marche: { pied_d: 0, pied_g: 0.5, pied_rd: 0, pied_ad: 0.25, pied_rg: 0.5, pied_ag: 0.75 },
  trot: { pied_d: 0, pied_g: 0.5, pied_rd: 0, pied_ag: 0.03, pied_rg: 0.5, pied_ad: 0.53 },
  galop: { pied_d: 0, pied_g: 0.5, pied_rg: 0, pied_rd: 0.13, pied_ag: 0.52, pied_ad: 0.66 },
};

/** Relève un squelette. `sol` : à quelle hauteur la peinture a laissé chaque pied. */
export function relever(s: Squelette, c: Caractere, sol: Readonly<Record<string, number>>): Corps {
  /* qui plane n'a pas de pied au sol : ses serres suivent son corps */
  if (!c.plane)
    for (const f of 'dg') {
      s.membre(`pied_${f}`, `cuisse_${f}`, `jambe_${f}`, `pied_${f}`, 1, { pied: `pied_${f}` });
      s.membre(`pied_r${f}`, `cuisse_${f}`, `jambe_${f}`, s.a(`canon_${f}`) ? `canon_${f}` : `pied_r${f}`, 1, { pied: `pied_r${f}` });
      s.membre(`pied_a${f}`, `bras_${f}`, `avant_${f}`, `pied_a${f}`, -1, { pied: `pied_a${f}` });
    }
  /* deux mains sur la même hampe, ou deux mains à placer séparément (l'arc et sa corde) */
  const arme = s.rang.get('arme');
  const portee = arme !== undefined && s.parent[arme] === s.rang.get('torse');
  for (const f of 'dg') {
    if (s.a(`main_${f}`) && (portee || c.tir === 'arc')) s.membre(`main_${f}`, `bras_${f}`, `avant_${f}`, `main_${f}`, -1, portee ? { tient: 'arme' } : { fige: f === 'd' });
    /* la lance d'un cavalier : la main qui la touche ne la quitte plus */
    const serre = s.rang.get(`serre_${f}`);
    if (serre === undefined || arme === undefined || s.parent[arme] !== s.rang.get('tronc')) continue;
    if (s.ecart(arme, s.tete[serre * 3]!, s.tete[serre * 3 + 1]!, s.tete[serre * 3 + 2]!) < 0.09) s.membre(`serre_${f}`, `haut_${f}`, `poing_${f}`, `serre_${f}`, -1, { tient: 'arme' });
  }
  const quatre = s.a('pied_ad');
  const rythme = RYTHMES[c.pas === 'vol' || c.pas === 'rampe' ? 'trot' : c.pas];
  const pieds: Pied[] = [];
  let patte = 0;
  let monte = 0.14;
  for (const m of s.membres.values()) if (m.pied >= 0) patte = max(patte, s.tete[m.haut * 3 + 1]!);
  for (const [nom, m] of s.membres) {
    if (m.pied < 0) continue;
    const [h, i] = [m.haut * 3, m.pied];
    const haut = sol[nom] ?? 0;
    const pose = haut < 0.06;
    const [arriere, devant] = [nom.startsWith('pied_r'), nom.startsWith('pied_a')];
    const long = hypot(s.fin[i * 3]! - s.tete[i * 3]!, s.fin[i * 3 + 1]! - s.tete[i * 3 + 1]!, s.fin[i * 3 + 2]! - s.tete[i * 3 + 2]!);
    const pente = s.pente(i);
    const juste = devant ? (pose ? min(1.6, max(1.05, pente)) : 1.35) : pose ? pente : arriere ? 0.9 : 0.4;
    const d = [m.repos[0] - s.tete[h]!, m.repos[2] - s.tete[h + 2]!] as const;
    /* jambe presque tendue sous la hanche, le pied à plat : à quelle hauteur serait la hanche ? */
    const canon = m.pied === m.bout ? 0 : hypot(s.tete[i * 3]! - s.tete[m.bout * 3]!, s.tete[i * 3 + 1]! - s.tete[m.bout * 3 + 1]!, s.tete[i * 3 + 2]! - s.tete[m.bout * 3 + 2]!);
    monte = min(monte, (m.la + m.lb) * (quatre ? 0.9 : 0.955) + canon * 0.95 + long * sin(juste) + (pose ? m.repos[1] - haut : s.gros[i]! * 0.5) - s.tete[h + 1]!);
    pieds.push({ nom, phase: rythme[nom] ?? 0, avance: d[0] * s.avant[0] + d[1] * s.avant[2], haut, terre: pose ? m.repos[1] - haut : s.gros[i]! * 0.5, long: long * cos(juste), repli: juste - pente, replicanon: m.pied === m.bout ? 0 : 1.6 - s.pente(m.bout), arriere, canon: devant ? min(1, (long / patte) * 2.2) : 0 });
  }
  const nature = quatre ? 'pattes' : s.a('bras_d') ? 'bras' : s.a('cuisse_d') ? 'pattes' : 'reptile';
  const large = (f: 'd' | 'g'): number => {
    const [main, b, t] = [s.rang.get(`main_${f}`), s.rang.get('bassin'), s.rang.get('torse')];
    if (main === undefined || b === undefined || t === undefined) return 1;
    const [ax, ay, bx, by] = [s.tete[b * 3]!, s.tete[b * 3 + 1]!, s.fin[t * 3]!, s.fin[t * 3 + 1]!];
    const [x, y] = [s.tete[main * 3]!, s.tete[main * 3 + 1]!];
    const k = min(1, max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / max(1e-6, (bx - ax) ** 2 + (by - ay) ** 2)));
    return 0.25 + 0.75 * entre(hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay)) / max(s.gros[b]!, s.gros[t]!), 1.3, 2);
  };
  return { s, nature, libre: { d: large('d'), g: large('g') }, pieds, pattes: [...s.rang.keys()].filter((n) => /^patte_[a-z]$/.test(n)), patte, foulee: patte * (c.pas === 'galop' ? 1.25 : s.a('jupe_av') ? 0.6 : c.pas === 'marche' ? 0.8 : 0.95), monte: max(-0.08, monte), deuxMains: portee, gisant: nature === 'bras' ? { roule: -0.35, penche: -1.5 } : nature === 'pattes' ? { roule: -1.45, penche: 0 } : { roule: -0.3, penche: 0 } };
}

/** La part du pas où le pied porte. */
const PORTE = { marche: 0.6, trot: 0.46, galop: 0.34 } as const;
/** La cadence, en radians par seconde, qui fait reculer le pied d'autant qu'on avance. `v` : en tailles de toile par seconde. */
export function cadence(c: Corps, pas_: Allonge, v: number): number {
  if (pas_ === 'vol') return 13;
  if (pas_ === 'rampe' || !c.pieds.length) return 7;
  return min(17, max(4.5, (2 * PI * PORTE[pas_] * v) / c.foulee));
}

/** Toutes les combien, en secondes, chacun cède à une manie. */
export const MANIE = 9.5;

/** Met le corps dans la pose de cet instant ; reste à appeler `s.poser(dt)`. */
export function mouvoir(c: Corps, car: Caractere, e: Instant): void {
  const { s } = c;
  const lent = car.poids ?? 1;
  const mort = e.geste === 'mort' ? e.k : 0;
  const vie = 1 - mort;
  const loisir = (e.loisir ?? (e.geste ? 0 : 1)) * (1 - e.marche) * vie;
  const calme = (1 - e.marche) * vie * 0.35 + loisir * 0.65;
  const souffle = sin((e.t * 1.9) / lent);
  s.zero();
  s.vent = vie;
  /* un pied que la perspective du peintre laisse un rien en l'air retrouve le sol ; une patte levée le reste */
  for (const p of c.pieds) if (p.haut < 0.06) s.viser(p.nom, 0, -p.haut * vie);

  /* ── au repos : le souffle monte du ventre à la tête ── */
  s.glisser('bassin', sin(e.t * 0.7) * 0.004 * calme, (souffle * 0.004 - 0.004) * vie);
  s.plier('torse', -souffle * 0.016 * vie, sin(e.t * 0.53) * 0.02 * calme);
  s.plier('cou', souffle * 0.014 * vie, sin(e.t * 0.41 + 1) * 0.05 * calme);
  s.plier('tete', sin((e.t * 1.9) / lent - 0.6) * 0.014 * vie);
  s.plier('bras_d', -souffle * 0.02 * vie, 0, -souffle * 0.014 * vie);
  s.plier('bras_g', -souffle * 0.02 * vie, 0, souffle * 0.014 * vie);
  s.plier('tronc', -souffle * 0.02 * vie, sin(e.t * 0.47) * 0.03 * calme);
  s.plier('chef', souffle * 0.016 * vie, sin(e.t * 0.37 + 2) * 0.12 * calme);
  s.glisser('arme', 0, souffle * 0.004 * vie);
  for (let i = 1, nom = 'queue'; s.a(nom); nom = `queue${++i}`) s.plier(nom, sin(e.t * 1.1 - i * 0.7) * 0.03 * vie, sin((e.t * 1.7) / lent - i * 0.8) * 0.07 * vie * (1 + e.marche));
  if (c.nature === 'reptile') for (const [i, nom] of ['cou', 'cou2', 'cou3', 'tete'].entries()) s.plier(nom, sin(e.t * 1.2 - i * 0.9) * 0.045 * vie, sin(e.t * 0.9 - i * 0.8) * 0.06 * vie);
  s.plier('machoire', (0.03 + 0.03 * souffle) * vie);
  const tour = e.t / MANIE;
  const [n, part] = [floor(tour), tour - floor(tour)];
  const manies = car.monte ? AU_REPOS : MANIES[c.nature];
  if (loisir > 0 && part > 0.62) jouerPartition(s, manies[abs(n * 7 + 3) % manies.length]!, (part - 0.62) / 0.38, loisir);

  /* ── d'aplomb : le galop du peintre n'a lieu d'être qu'au galop ── */
  const campe = car.monte ? (1 - e.marche) * vie : 0;
  if (campe > 0) {
    for (const p of c.pieds) {
      const m = s.membres.get(p.nom)!;
      /* une patte de chaque paire un peu en avant de l'autre : personne ne se tient au garde-à-vous */
      const ou = ((p.nom.endsWith('d') ? 0.07 : -0.09) + (p.arriere ? -0.1 : 0.04)) * c.patte + p.long;
      s.viser(p.nom, (ou - p.avance) * campe, (p.terre - m.repos[1] + (p.haut < 0.06 ? p.haut : 0)) * campe);
      m.pique += p.repli * campe;
      m.canon += p.replicanon * campe;
    }
    s.glisser('bassin', 0, c.monte * 0.85 * campe);
  }

  /* ── les ailes ── */
  if (s.a('aile_d')) {
    const vol = max(car.pas === 'vol' ? e.marche : 0, car.plane ? 0.75 : 0) * vie;
    const b = car.pas === 'vol' ? e.t * (car.plane ? 7.5 : 8.5) : 0;
    const bat = sin(b) * 0.62 * vol + souffle * 0.03 * vie;
    const suite = sin(b - 0.9) * 0.36 * vol + sin((e.t * 1.9) / lent - 0.5) * 0.03 * vie;
    s.plier('aile_d', bat * 0.7, 0, -bat);
    s.plier('aile_g', bat * 0.25, 0, bat);
    for (const i of [2, 3]) {
      s.plier(`aile_d${i}`, suite * 0.7, 0, -suite * 0.7);
      s.plier(`aile_g${i}`, 0, 0, suite * 0.8);
    }
    s.glisser('bassin', 0, -cos(b) * 0.03 * vol);
  }

  /* ── en route ── */
  if (e.marche > 0.001) {
    const m = e.marche * vie;
    if (car.pas === 'vol') {
      /* les pattes traînent, le corps s'allonge */
      s.plier('bassin', 0.1 * m);
      s.glisser('bassin', 0, (car.plane ? 0.05 : 0.2) * m);
      s.plier('cou', -0.12 * m);
      for (const p of c.pieds) {
        const b = s.membres.get(p.nom)!;
        b.force = 1 - m;
        s.viser(p.nom, -0.16 * m, 0.05 * m);
        b.pique = 0.7 * m;
      }
      for (const f of 'dg') {
        s.plier(`cuisse_${f}`, 0.5 * m);
        s.plier(`jambe_${f}`, 0.25 * m);
        s.plier(`bras_${f}`, 0.35 * m);
        s.plier(`avant_${f}`, 0.5 * m);
      }
    } else if (car.pas === 'rampe' || !c.pieds.length) {
      s.glisser('bassin', sin(e.phase) * 0.02 * m, abs(sin(e.phase)) * 0.015 * m);
      for (const [i, nom] of (c.pattes.length ? [] : ['bassin', 'cou', 'cou2', 'cou3', 'tete']).entries()) s.plier(nom, sin(e.phase - i * 0.8) * 0.07 * m, cos(e.phase - i * 0.9) * 0.08 * m);
      for (const [i, nom] of c.pattes.entries()) {
        const w = e.phase * 1.7 + i * 2.2;
        s.plier(nom, max(0, cos(w)) * -0.3 * m, 0, 0);
        s.plier(`${nom}2`, sin(w) * 0.35 * m);
      }
    } else {
      const f = PORTE[car.pas];
      const quatre = c.nature === 'pattes';
      for (const p of c.pieds) {
        const x = e.phase / (2 * PI) + p.phase;
        const u = x - floor(x);
        const membre = s.membres.get(p.nom)!;
        const [loin, haut, pique] = u < f ? [0.5 - u / f, 0, entre(u / f, 0.72, 1) * 0.65] : ((w) => [doux(w) - 0.5, sin(w * PI) * (quatre ? 0.3 : 0.24), w < 0.45 ? 0.65 * (1 - w / 0.45) + 0.35 * sin((w / 0.45) * PI) : -0.32 * sin(((w - 0.45) / 0.55) * PI)])((u - f) / (1 - f));
        const leve = u < f ? 0 : sin(((u - f) / (1 - f)) * PI);
        const ou = loin * c.foulee + (p.arriere ? -0.06 : 0.02) * c.patte + p.long;
        const y = p.terre - membre.repos[1] + (p.haut < 0.06 ? p.haut : 0) + haut * c.patte;
        s.viser(p.nom, (ou - p.avance) * m, y * m);
        membre.pique += (p.repli + pique * (1 - p.canon * 0.5) + p.canon * (leve * 1.1 - loin * 0.5)) * m;
        membre.canon += (p.replicanon - loin * 0.5 + leve * 0.6) * m;
      }
      if (quatre) {
        const g = car.pas === 'galop' ? 1 : 0.3;
        const w = e.phase + (car.pas === 'galop' ? 0.9 : 0);
        s.glisser('bassin', 0, c.monte * 0.7 * m + (car.pas === 'galop' ? 0.03 + sin(w) * 0.045 : abs(sin(w)) * 0.03 - 0.01) * m);
        s.plier('bassin', sin(w + 1.2) * 0.13 * g * m);
        s.plier('torse', -sin(w + 0.4) * 0.12 * g * m, sin(e.phase) * 0.03 * m);
        s.plier('cou', sin(w - 0.4) * 0.12 * g * m + 0.06 * m);
        s.plier('tete', -sin(w - 0.7) * 0.07 * m);
        s.plier('tronc', -sin(w + 0.4) * 0.12 * m + 0.1 * m);
        s.plier('chef', sin(w) * 0.05 * m);
      } else {
        const w = e.phase;
        s.glisser('bassin', 0.02 * m, (c.monte + (abs(sin(w)) * 0.05 - 0.05) * c.patte * 2) * m, sin(w) * 0.012 * lent * m);
        s.plier('bassin', 0.03 * m, sin(w) * 0.12 * m, sin(w) * 0.045 * lent * m);
        s.plier('torse', 0.12 * m, -sin(w) * 0.2 * m, -sin(w) * 0.05 * lent * m);
        s.plier('cou', -0.08 * m, sin(w) * 0.09 * m);
        if (c.deuxMains) {
          s.plier('arme', 0, sin(w) * 0.12 * m);
          s.glisser('arme', 0, abs(cos(w)) * 0.012 * m);
        } else {
          s.plier('bras_d', -sin(w) * 0.5 * m * c.libre.d);
          s.plier('avant_d', -(0.18 + 0.12 * sin(w)) * m * c.libre.d);
          s.plier('bras_g', sin(w) * 0.5 * m * c.libre.g);
          s.plier('avant_g', -(0.18 - 0.12 * sin(w)) * m * c.libre.g);
        }
      }
    }
  }

  /* ── le geste ── */
  /* au corps à corps, l'archer lâche sa corde et frappe de son bois */
  if (car.tir === 'arc' && (e.geste === 'assaut' || e.geste === 'joie')) for (const f of 'dg') s.membres.get(`main_${f}`)!.force = 1 - min(1, sin(e.k * PI) * 2.2);
  if (e.geste === 'assaut') jouerPartition(s, COUPS[car.coup], e.k, 1, car.coup === 'griffes' ? c.libre : undefined);
  else if (e.geste === 'tir') jouerPartition(s, car.tir ? TIRS[car.tir] : COUPS[car.coup], e.k);
  else if (e.geste === 'sort') jouerPartition(s, SORT, e.k);
  else if (e.geste === 'coup') jouerPartition(s, RECU, e.k, 1 / lent, c.libre);
  else if (e.geste === 'joie') jouerPartition(s, JOIES[c.nature], e.k, 1, c.libre);
  else if (mort) tomber(c, mort);
}

/** La mort : les jambes lâchent, le corps part, puis tout pèse. Le sol l'arrête (`Creature` le pose dessus). */
function tomber(c: Corps, k: number): void {
  const { s } = c;
  const lache = entre(k, 0, 0.3);
  const chute = min(1, max(0, (k - 0.12) / 0.4)) ** 2;
  const rebond = k > 0.52 ? Math.exp(-(k - 0.52) * 14) * sin((k - 0.52) * 38) * 0.08 : 0;
  s.plier('bassin', c.gisant.penche * (chute - rebond), 0, c.gisant.roule * (chute - rebond));
  s.plier('torse', -0.12 * lache + 0.16 * chute, 0.12 * chute);
  s.plier('cou', 0.35 * lache - 0.5 * chute, 0.2 * chute);
  s.plier('tete', -0.15 * chute, 0.3 * chute);
  s.plier('tronc', 0.5 * chute, 0, -0.3 * chute);
  s.plier('machoire', 0.35 * chute);
  for (const [i, f] of ['d', 'g'].entries()) {
    const o = i ? 1 : -1;
    s.plier(`bras_${f}`, (-0.5 - 0.35 * i) * chute, 0, o * 0.5 * chute);
    s.plier(`avant_${f}`, -0.4 * chute);
    s.plier(`cuisse_${f}`, (-0.35 + 0.3 * i) * chute);
    s.plier(`jambe_${f}`, (0.7 - 0.3 * i) * chute);
    s.plier(`aile_${f}`, -0.3 * chute, 0, o * 0.5 * chute);
  }
  for (const m of s.membres.values()) m.force = m.tient >= 0 ? m.force : max(0, 1 - entre(k, 0.1, 0.34));
  if (c.nature === 'reptile') for (const nom of ['cou', 'cou2', 'cou3']) s.plier(nom, 0.35 * chute, 0, -0.2 * chute);
}

/** La plus grande avancée d'un corps vers l'avant : où s'arrête son ombre, où se posent les chiffres. */
export const devant = (c: Corps): number => max(0.2, ...c.pieds.map((p) => {
  const m = c.s.membres.get(p.nom)!;
  return hypot(m.repos[0], 0) * (m.repos[0] > 0 ? 1 : 0) + c.s.gros[m.pied]!;
}));
