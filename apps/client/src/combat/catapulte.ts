/** La machine de l'assaillant : elle attend derrière ses lignes, bande son bras, et lance une pierre par round. */
import * as THREE from 'three';
import { exemplaire } from '../rendu/modeles.js';
import type { Effets, Theatre } from './effets.js';

/** le bras au repos, bandé à fond, puis contre sa traverse (en radians, vers l'avant) */
const [REPOS, BANDE, BUTEE] = [-1.22, -1.4, 0.14];
/** le creux de la cuiller, sur le bras, en mètres de l'atelier */
const CUILLER = new THREE.Vector3(0, 2.42, 0.14);

export class Catapulte {
  readonly groupe = new THREE.Group();
  private readonly pierre: THREE.Mesh;

  private constructor(
    private readonly t: Theatre,
    private readonly effets: Effets,
    private readonly bras: THREE.Object3D,
  ) {
    this.pierre = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: 0x8d887c, roughness: 0.95, flatShading: true }));
    this.pierre.position.copy(CUILLER);
    this.pierre.castShadow = true;
    bras.add(this.pierre);
    bras.rotation.x = REPOS;
  }

  static async creer(t: Theatre, effets: Effets, en: THREE.Vector3): Promise<Catapulte> {
    const m = await exemplaire('catapulte', 1.02, { habit: { horsCarte: true } });
    const c = new Catapulte(t, effets, m.children[0]!);
    m.rotation.y = Math.PI / 2;
    c.groupe.add(m);
    c.groupe.position.copy(en);
    return c;
  }

  /** On bande, on lâche, la pierre s'envole ; rend la main quand elle touche. */
  async tirer(vers: THREE.Vector3): Promise<void> {
    const { t, bras, pierre } = this;
    const ici = this.groupe.position.clone();
    const de = ici.clone().add(new THREE.Vector3(0.1, 0.95, 0));
    const haut = 0.24 * de.distanceTo(vers) + 0.5;
    const duree = 0.95;
    t.son('treuil', 0.7, ici);
    this.effets.viser(de, vers, haut, 0xffc27a, duree);
    await t.tween(0.42, (k) => (bras.rotation.x = REPOS + (BANDE - REPOS) * k));
    t.son('catapulte', 1, ici);
    await t.tween(0.15, (k) => (bras.rotation.x = BANDE + (BUTEE - BANDE) * k * k), false);
    pierre.visible = false;
    t.particules.emettre({ grain: 'poussiere', en: ici, nombre: 14, couleur: 0xa89878, rayon: 0.35, vitesse: 0.6, duree: 1, taille: 0.3 });
    /* le bras rebondit, la machine se cabre, puis les servants la rebandent pendant que la bataille continue */
    void t.tween(0.5, (k) => {
      bras.rotation.x = BUTEE - Math.abs(Math.sin(k * 9)) * 0.22 * (1 - k);
      this.groupe.rotation.z = -Math.sin(k * 11) * 0.05 * (1 - k);
    }, false).then(() => t.tween(1.6, (k) => (bras.rotation.x = BUTEE + (REPOS - BUTEE) * k))).then(() => (pierre.visible = true));
    await this.effets.pierre(de, vers, 0.115, haut, duree);
  }

  liberer(): void {
    this.pierre.geometry.dispose();
    (this.pierre.material as THREE.Material).dispose();
  }
}
