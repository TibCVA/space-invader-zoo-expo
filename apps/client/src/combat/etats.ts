/** Les états durables d'une troupe : un petit signe au-dessus de son effectif, une trace sur le champ tant qu'ils durent. */
import * as THREE from 'three';
import { ETATS, type Etat } from '../logique/combat.js';
import type { Effets } from './effets.js';
import type { Particules } from '../rendu/particules.js';

/** Dessins de 12 points de côté, d'un seul trait : ils se lisent à la taille d'un ongle. */
const SIGNES: Readonly<Record<Etat, readonly [couleur: string, trace: string]>> = {
  entrave: ['#7fbf3f', 'M1.5 9.5C4 9.5 4 4 6 4s2 5.500 4.500 5.500M3 6.500 1.700 5M6 4V1.800M9 6.500l1.300-1.500'],
  aveugle: ['#c9bfae', 'M1.300 6C3.500 2.800 8.500 2.800 10.700 6 8.500 9.200 3.500 9.200 1.300 6ZM2 10.500 10 1.500'],
  etouffe: ['#b79ae0', 'M2 8.500C2 5.500 4 4 6 4s4 1.500 4 4.500ZM4.200 4C4.200 2 7.800 2 7.800 4M1.500 10.500h9'],
  venin: ['#9be03a', 'M6 1.500C8 4.500 9 5.800 9 7.500a3 3 0 0 1-6 0C3 5.800 4 4.500 6 1.500Z'],
  ralenti: ['#8fc8ff', 'M3 1.500h6M3 10.500h6M3.500 1.500c0 3 5 6 5 9M8.500 1.500c0 3-5 6-5 9'],
  affaibli: ['#c79bff', 'M2 3l4 4 4-4M2 6.500l4 4 4-4'],
  protege: ['#8fe0ff', 'M6 1.300 10 2.800V6c0 2.500-1.800 4-4 4.900C3.800 10 2 8.500 2 6V2.800Z'],
  renforce: ['#ffd257', 'M2 9l4-4 4 4M2 5.500l4-4 4 4'],
  cache: ['#a9d18a', 'M2 10C2 4.500 5 2 10.300 1.700 10.300 7 7.500 10 2 10ZM2 10l4.500-4.500'],
  reflet: ['#a9b8ff', 'M6 1v10M4.500 3 1.500 6l3 3ZM7.500 3l3 3-3 3Z'],
};

/** Les signes, en rang au-dessus du nombre ; quatre au plus, le pire d'abord. */
export function signes(l: readonly Etat[]): string {
  return l
    .slice(0, 4)
    .map((e) => `<svg viewBox="0 0 12 12" style="--e:${SIGNES[e][0]}" aria-label="${ETATS[e]}"><path d="${SIGNES[e][1]}"/></svg>`)
    .join('');
}

const PALEUR = [0xeaf6ff, 0x86c4ff, 0x2a3a4a] as const;
/** Ce qui s'échappe d'une troupe, grain à grain : couleur, contre-couleur, hauteur (part de sa taille), montée, espacement en secondes. */
const VAPEURS: Partial<Record<Etat, { grain: 'fumee' | 'magie'; c: number; c2: number; y: number; monte: number; pas: number; taille: number; rayon: number }>> = {
  aveugle: { grain: 'fumee', c: 0x3a3632, c2: 0x1e1c1c, y: 0.82, monte: 0.06, pas: 0.2, taille: 0.24, rayon: 0.14 },
  etouffe: { grain: 'fumee', c: 0x6a4a86, c2: 0x2a1e38, y: 0.7, monte: -0.12, pas: 0.24, taille: 0.22, rayon: 0.16 },
  reflet: { grain: 'magie', c: 0x7f96ff, c2: 0xe4dcff, y: 0.45, monte: 0.12, pas: 0.3, taille: 0.055, rayon: 0.3 },
  venin: { grain: 'magie', c: 0x5fc81a, c2: 0xcdff52, y: 0.3, monte: 0.42, pas: 0.26, taille: 0.075, rayon: 0.2 },
  ralenti: { grain: 'magie', c: 0x5aa0e8, c2: 0xd8ecff, y: 0.15, monte: -0.1, pas: 0.42, taille: 0.06, rayon: 0.26 },
  affaibli: { grain: 'magie', c: 0x8a5cff, c2: 0xd8c4ff, y: 0.85, monte: -0.38, pas: 0.38, taille: 0.06, rayon: 0.2 },
  renforce: { grain: 'magie', c: 0xffb02e, c2: 0xfff0c0, y: 0.15, monte: 0.5, pas: 0.36, taille: 0.06, rayon: 0.22 },
};

/** Ce qu'une troupe traîne sur le champ. */
export class Traces {
  private l: readonly Etat[] = [];
  private readonly tenus = new Map<Etat, () => void>();
  private readonly prochain = new Map<Etat, number>();

  constructor(
    private readonly effets: Effets,
    private readonly particules: Particules,
    private readonly groupe: THREE.Object3D,
    private readonly h: number,
  ) {}

  regler(l: readonly Etat[]): void {
    this.l = l;
    for (const [e, lacher] of this.tenus)
      if (!l.includes(e)) {
        lacher();
        this.tenus.delete(e);
      }
    if (l.includes('entrave') && !this.tenus.has('entrave')) this.tenus.set('entrave', this.effets.enlacer(this.groupe.position, this.h * 0.55));
    if (l.includes('protege') && !this.tenus.has('protege')) this.tenus.set('protege', this.effets.garder(this.groupe, this.h, PALEUR));
  }

  animer(dt: number): void {
    for (const e of this.l) {
      const v = VAPEURS[e];
      if (!v) continue;
      const reste = (this.prochain.get(e) ?? Math.random() * v.pas) - dt;
      if (reste > 0) {
        this.prochain.set(e, reste);
        continue;
      }
      this.prochain.set(e, v.pas * (0.7 + Math.random() * 0.6));
      const p = this.groupe.position;
      this.particules.emettre({ grain: v.grain, en: new THREE.Vector3(p.x, p.y + this.h * v.y, p.z + 0.06), nombre: 1, couleur: v.c, couleur2: v.c2, rayon: v.rayon, vitesse: 0.05, vers: new THREE.Vector3(0, v.monte, 0), duree: 1.1, taille: v.taille });
    }
  }
}
