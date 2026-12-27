/**
 * Les lieux répondent à qui les touche : une porte s'ouvre sur la chaleur du
 * dedans, une borne résonne, un coffre bâille. Tout tient en une seconde, et
 * rien n'arrête le héros.
 */
import * as THREE from 'three';
import type { MapObject } from '@auvergne/engine';
import type { CleEffet } from '../landing/audio-bridge.js';
import type { FicheBatie } from '../rendu/batisse.js';
import { communs } from '../rendu/communs.js';
import type { Particules } from '../rendu/particules.js';
import type { Effets } from './effets.js';
import { PORTES } from './lieux.js';

/** Ce qu'on ramasse : le lieu disparaît avec son geste. */
export const RAMASSES: ReadonlySet<MapObject['kind']> = new Set(['ressource', 'artefact', 'coffre', 'garde', 'caravane', 'garde_frontiere']);

const FEU = 0xffa040;
const OR = 0xffc04a;
export const PASSAGE = 0x7fd4ff;
const MINERAI: Record<string, number> = { ecus: 0xffc23a, bois: 0xd9a05c, granit: 0xc4ccd6, fer: 0xffb27a, sel: 0xfff6e2, essence: 0x6fdc9a, filDor: 0xffa93a };

/** Rayon et onde des lieux sans porte : la couleur, puis le bruit. */
const ECHOS: Partial<Record<MapObject['kind'], readonly [number, CleEffet]>> = {
  borne: [PASSAGE, 'borne'], monolithe: [0xb49cff, 'borne'], obelisque: [0xffd98a, 'borne'], sceau: [OR, 'faveur'], source: [0x8ee8ff, 'soin'], fontaine: [0x8ee8ff, 'soin'],
  temple: [0xffe3a6, 'faveur'], sanctuaire: [0xffe3a6, 'faveur'], belvedere: [0xffe9c0, 'page'], ecole: [0xffdf9a, 'page'], quete: [OR, 'faveur'],
};

const v = new THREE.Vector3();
const HAUT = new THREE.Vector3(0, 1, 0);
const bati = (m: THREE.Mesh): FicheBatie | undefined => m.userData['bati'] as FicheBatie | undefined;

export class Seuils {
  constructor(
    private readonly effets: Effets,
    private readonly particules: Particules,
    private readonly bruit: (b: CleEffet) => void,
  ) {}

  /** Le héros touche un lieu qui reste debout. */
  toucher(o: MapObject, groupe: THREE.Group, taille: number): void {
    const p = groupe.position;
    /* le bâtiment accuse le coup : il se remet d'aplomb tout seul */
    groupe.scale.setScalar(1.13);
    const portes = (groupe.children as THREE.Mesh[]).filter((m) => bati(m)?.portes || (!bati(m) && PORTES[m.name])).sort((a, b) => b.position.z - a.position.z);
    portes.forEach((m, i) => this.ouvrir(m, i === 0));
    this.poussiere(p, taille * 0.45, 26);
    const echo = ECHOS[o.kind];
    if (portes.length) this.bruit(o.kind === 'ville' ? 'grille' : 'porte');
    if (echo) {
      this.onde(p, echo[0], taille * 2.1, taille * 1.7);
      if (portes.length) this.effets.puis(0.22, () => this.bruit(echo[1]));
      else this.bruit(echo[1]);
    }
    if (o.kind === 'mine') this.piocher(p, MINERAI[String(o.data['resource'])] ?? FEU);
  }

  /** Les vantaux pivotent, la chaleur du dedans coule jusqu'aux bottes du héros. */
  private ouvrir(m: THREE.Mesh, nappe: boolean): void {
    const volume = bati(m)?.portes?.[0];
    const porte = PORTES[m.name] ?? [0, 0, 1, 1, 1];
    this.effets.jouer('porte', { sur: m, porte, couleur: FEU, duree: 1.9 });
    if (!nappe) return;
    let [l, h, seuil]: [number, number, THREE.Vector3] = [0, 0, new THREE.Vector3()];
    if (volume) {
      const k = m.scale.x;
      [l, h] = [volume[3] * k, volume[4] * k];
      seuil.set(volume[0], volume[1], volume[2]).multiplyScalar(k).applyAxisAngle(HAUT, m.rotation.y);
      seuil.y += 0.04;
    } else {
      const im = (m.material as THREE.MeshStandardMaterial).map!.image as HTMLImageElement;
      const k = m.scale.x / Math.max(im.width, im.height);
      [l, h] = [porte[2] * im.width * k, porte[3] * im.height * k];
      seuil = new THREE.Vector3((porte[0] + porte[2] / 2 - 0.5) * im.width * k, 0.04, 0.06);
    }
    seuil.add(m.position).add(m.parent!.position);
    const large = Math.max(1.25, l * 4.2);
    this.effets.jouer('nappe', { en: seuil, couleur: FEU, duree: 1.9, taille: [large, 1.55] });
    v.set(seuil.x, seuil.y + h * 0.5 + 0.1, seuil.z + 0.1);
    this.particules.emettre({ grain: 'etincelle', en: v, nombre: 26, couleur: 0xff8420, couleur2: 0xffb860, rayon: 0.16, vitesse: 0.45, vers: new THREE.Vector3(0, 0.25, 0.75), gravite: -0.35, duree: 1, taille: 0.075, etale: 0.35 });
  }

  /** Une onde au sol, et le rayon qui la lance. */
  onde(p: THREE.Vector3, couleur: number, large: number, haut: number): void {
    const en = v.copy(p).setY(p.y + 0.06).clone();
    this.effets.jouer('onde', { en, couleur, duree: 1, taille: [large, large] });
    this.effets.jouer('rayon', { en, couleur, duree: 1.25, taille: [Math.min(1.5, large * 0.5), haut * 1.7] });
    this.particules.emettre({ grain: 'magie', en: en.clone().setY(en.y + 0.2), nombre: 34, couleur, rayon: large * 0.2, vitesse: 0.3, vers: new THREE.Vector3(0, 1.1, 0), gravite: -0.3, duree: 1.2, taille: 0.09, etale: 0.35 });
  }

  /** Deux coups de masse, et le filon qui éclate. */
  private piocher(p: THREE.Vector3, couleur: number): void {
    const en = p.clone().add(new THREE.Vector3(0.45, 0.28, 0.5));
    for (const t of [0.24, 0.52])
      this.effets.puis(t, () => {
        this.bruit('masse');
        this.particules.emettre({ grain: 'etincelle', en, nombre: 26, couleur: 0xff7a1e, couleur2: couleur, rayon: 0.08, vitesse: 1.9, vers: new THREE.Vector3(0, 0.9, 0.2), gravite: -5, duree: 0.55, taille: 0.1 });
        this.particules.emettre({ grain: 'poussiere', en, nombre: 10, couleur: 0xa89878, rayon: 0.2, vitesse: 0.7, gravite: 0.2, duree: 0.9, taille: 0.42 });
      });
  }

  /** Le héros emporte ce qui traînait là. */
  emporter(o: MapObject, groupe: THREE.Group): void {
    const p = groupe.position;
    const en = p.clone().setY(p.y + 0.3);
    switch (o.kind) {
      case 'coffre': {
        const m = groupe.children[0] as THREE.Mesh | undefined;
        if (m && bati(m)) this.effets.jouer('rayon', { en: p.clone().setY(p.y + 0.12), couleur: OR, duree: 1.1, taille: [0.7, 1.5] });
        else if (m?.isMesh) {
          this.effets.jouer('coffre', { sur: m, couleur: OR, duree: 1.15 });
          m.visible = false;
        }
        this.bruit('coffre');
        this.effets.jouer('nappe', { en: p.clone().setY(p.y + 0.05), couleur: OR, duree: 1.1, taille: [1.5, 1] });
        this.effets.puis(0.16, () => {
          this.bruit('piece');
          this.particules.emettre({ grain: 'eclat', en, nombre: 16, couleur: 0xe09020, couleur2: 0xffc860, rayon: 0.12, vitesse: 1.2, vers: new THREE.Vector3(0, 2, 0.3), gravite: -4.4, duree: 0.95, taille: 0.13, etale: 0.3 });
          this.particules.emettre({ grain: 'etincelle', en, nombre: 60, couleur: 0xd87a08, couleur2: 0xffb030, rayon: 0.15, vitesse: 1.1, vers: new THREE.Vector3(0, 2.3, 0.2), gravite: -4.6, duree: 1, taille: 0.075, etale: 0.45 });
        });
        break;
      }
      case 'artefact':
        this.onde(p, OR, 2, 2);
        this.bruit('faveur');
        this.effets.puis(0.75, () => this.particules.emettre({ grain: 'eclat', en: p.clone().setY(p.y + 1.5), nombre: 30, couleur: 0xe09a38, couleur2: 0xffd890, rayon: 0.12, vitesse: 1.5, gravite: -0.8, duree: 0.8, taille: 0.17 }));
        break;
      case 'garde_frontiere':
        this.bruit('grille');
        this.poussiere(p, 0.6, 40);
        break;
      default: {
        const c = MINERAI[String(o.data['resource'])] ?? 0xffd36b;
        this.effets.jouer('onde', { en: p.clone().setY(p.y + 0.06), couleur: c, duree: 0.6, taille: [1.7, 1.7] });
        this.particules.emettre({ grain: 'eclat', en, nombre: 22, couleur: c, couleur2: 0xfff2c0, rayon: 0.25, vitesse: 1.3, vers: new THREE.Vector3(0, 0.8, 0), gravite: -2, duree: 0.8, taille: 0.16 });
        this.poussiere(p, 0.3, 8);
      }
    }
  }

  /** Une troupe tombe : la terre se soulève, puis la cendre retombe. */
  abattre(p: THREE.Vector3): void {
    this.bruit('mort');
    this.effets.jouer('onde', { en: p.clone().setY(p.y + 0.06), couleur: 0xff7a3a, duree: 0.7, taille: [2.2, 2.2] });
    this.poussiere(p, 0.45, 26);
    this.effets.puis(0.35, () => {
      this.poussiere(p, 0.6, 30);
      this.particules.emettre({ grain: 'etincelle', en: p.clone().setY(p.y + 0.4), nombre: 34, couleur: 0xe06a20, couleur2: 0xffa850, rayon: 0.35, vitesse: 0.5, vers: new THREE.Vector3(0, 0.9, 0), gravite: 0.2, duree: 1.2, taille: 0.07, etale: 0.5 });
    });
  }

  /** On disparaît dans une onde, on reparaît dans une autre. */
  passage(p: THREE.Vector3, couleur: number): void {
    this.onde(p, couleur, 3, 2.3);
    this.bruit('spectre');
  }

  /** Le cercle d'une école de magie s'ouvre sous les pieds. */
  cercle(p: THREE.Vector3, couleur: number): void {
    const en = p.clone().setY(p.y + 0.06);
    this.effets.jouer('cercle', { en, couleur, duree: 1.35, taille: [2.7, 2.7] });
    this.particules.emettre({ grain: 'magie', en: en.clone().setY(en.y + 0.15), nombre: 50, couleur, rayon: 0.95, vitesse: 0.15, vers: new THREE.Vector3(0, 1.2, 0), gravite: 0.4, duree: 1.1, taille: 0.12, etale: 0.6 });
  }

  poussiere(p: THREE.Vector3, rayon: number, nombre: number): void {
    this.particules.emettre({ grain: 'poussiere', en: v.copy(p).setY(p.y + 0.08), nombre, couleur: communs.uGivre.value > 0.4 ? 0xe8eef4 : 0xb09c78, rayon, vitesse: 0.8, gravite: 0.12, duree: 1.1, taille: 0.5 });
  }
}
