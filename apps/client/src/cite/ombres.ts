/** Les ombres de toute l'enceinte : un appel de dessin par modèle de tour, un seul pour tous les murs, au lieu d'un par ouvrage. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Courtine } from './courtine.js';
import type { Ouvrage } from './ouvrage.js';

export class Ombres {
  readonly groupe = new THREE.Group();

  /** `defenses` : les ouvrages de l'enceinte. Les ombres passent sous tout ce qui se dresse. */
  refaire(defenses: readonly Ouvrage[]): void {
    this.vider();
    const lots = new Map<string, NonNullable<Ouvrage['portee']>[]>();
    for (const o of defenses) {
      if (!o.portee) continue;
      o.portee.visible = o.groupe.visible;
      if (!o.groupe.visible) continue;
      const clef = o instanceof Courtine ? '' : o.dessin;
      lots.set(clef, [...(lots.get(clef) ?? []), o.portee]);
    }
    for (const [clef, l] of lots) {
      if (l.length < 2) continue;
      let m: THREE.Mesh;
      if (clef) {
        const i = new THREE.InstancedMesh(l[0]!.geometry, l[0]!.material, l.length);
        l.forEach((x, k) => i.setMatrixAt(k, x.matrixWorld));
        m = i;
      } else m = new THREE.Mesh(mergeGeometries(l.map((x) => x.geometry.clone().applyMatrix4(x.matrixWorld)))!, l[0]!.material);
      m.frustumCulled = false;
      m.renderOrder = Math.min(...l.map((x) => x.renderOrder));
      for (const x of l) x.visible = false;
      this.groupe.add(m);
    }
  }

  private vider(): void {
    for (const m of [...this.groupe.children] as THREE.Mesh[]) {
      m.removeFromParent();
      if (m instanceof THREE.InstancedMesh) m.dispose();
      else m.geometry.dispose();
    }
  }

  liberer(): void {
    this.vider();
    this.groupe.removeFromParent();
  }
}
