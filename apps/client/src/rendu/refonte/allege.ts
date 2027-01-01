import * as THREE from 'three';

/** En points d'écran, la taille sous laquelle la version légère suffit : plus tôt que les autres créatures, elle garde les yeux et la fourrure. */
const PETIT = 320;
const POINT = new THREE.Vector3();

/** Les indices légers se rangent à la suite des indices complets, vers les mêmes points : rien d'autre ne double. */
export function joindre(g: THREE.BufferGeometry, leger: Uint16Array): void {
  const plein = g.index!.array;
  const points = g.attributes['position']!.count;
  if (!leger.length || leger.length % 3 || leger.some((i) => i >= points)) throw new Error('Version légère incomplète');
  const tout = new Uint16Array(plein.length + leger.length);
  tout.set(plein);
  tout.set(leger, plein.length);
  g.setIndex(new THREE.BufferAttribute(tout, 1));
  g.setDrawRange(0, plein.length);
  g.userData['leger'] = { plein: plein.length, leger: leger.length };
}

/** L'ombre prend toujours la version légère ; l'image aussi, tant que la figure reste petite. */
export function alleger(mesh: THREE.Mesh, hauteur: number): void {
  const g = mesh.geometry;
  const part = g.userData['leger'] as { plein: number; leger: number } | undefined;
  if (!part) return;
  const petite = () => g.setDrawRange(part.plein, part.leger);
  mesh.onBeforeShadow = petite;
  mesh.onBeforeRender = (rendu, _s, camera) => {
    const [m, p] = [mesh.matrixWorld.elements, camera.projectionMatrix.elements];
    const loin = camera instanceof THREE.PerspectiveCamera ? -POINT.set(m[12]!, m[13]!, m[14]!).applyMatrix4(camera.matrixWorldInverse).z : 1;
    if (((hauteur * p[5]!) / Math.max(0.1, loin)) * rendu.domElement.height * 0.5 < PETIT) petite();
    else g.setDrawRange(0, part.plein);
  };
}
