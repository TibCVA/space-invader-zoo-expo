/** Les étoffes des maisons : champ, galon et meuble brodé, peints une fois sur une seule image que se partagent tous les drapeaux. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLASONS, LIN } from '../ui/blason.js';
import { habiller, type Habit } from './communs.js';

const [L, H] = [256, 160];
const GALON = '#d9b45c';
/** où le meuble est centré, en part de la largeur : côté hampe, loin des pointes qui battent */
const COEUR = 0.41;
let image: THREE.CanvasTexture | null = null;

function etoffes(): THREE.CanvasTexture {
  if (image) return image;
  const toile = document.createElement('canvas');
  [toile.width, toile.height] = [L, H * BLASONS.length];
  const c = toile.getContext('2d')!;
  BLASONS.forEach(({ champ, fil, meuble }, i) => {
    c.setTransform(1, 0, 0, 1, 0, i * H);
    const libre = i === BLASONS.length - 1;
    c.fillStyle = libre ? LIN : champ;
    c.fillRect(0, 0, L, H);
    /* la trame : sans elle, l'aplat fait plastique */
    for (let y = 0; y < H; y += 4) {
      c.fillStyle = `rgba(0,0,0,${y % 8 ? 0.1 : 0.03})`;
      c.fillRect(0, y, L, 2);
    }
    c.fillStyle = libre ? '#6b5f4c' : GALON;
    c.fillRect(0, 5, L, 9);
    c.fillRect(0, H - 14, L, 9);
    c.fillRect(L - 8, 0, 8, H);
    c.translate(L * COEUR, H / 2);
    c.scale(6.1, 6.1);
    c.translate(-12, -11.6);
    c.fillStyle = fil;
    c.fill(new Path2D(meuble));
  });
  image = new THREE.CanvasTexture(toile);
  image.colorSpace = THREE.SRGBColorSpace;
  image.anisotropy = 4;
  return image;
}

/** Donne à une matière l'étoffe de chaque exemplaire, selon son attribut `aEtoffe` (voir `teindre`). */
export function enEtoffe<M extends THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>(m: M, h: Habit = {}): M {
  return habiller(m, {
    neige: false,
    ...h,
    uniforms: { uEtoffes: { value: etoffes() } },
    sommetDecl: 'attribute float aEtoffe; varying vec2 vEtoffe,vDrap;',
    sommet: `vDrap=uv; vEtoffe=vec2(uv.x,(${(BLASONS.length - 1).toFixed(1)}-aEtoffe+clamp(uv.y,.03,.97))/${BLASONS.length.toFixed(1)}); ${h.sommet ?? ''}`,
    fragDecl: 'uniform sampler2D uEtoffes; varying vec2 vEtoffe,vDrap;',
    /* le fil clair, en plein soleil, brûlerait l'image */
    fragCouleur: `{ vec3 et=texture2D(uEtoffes,vEtoffe).rgb; diffuseColor.rgb*=et*(1.-.32*et.r); } ${h.fragCouleur ?? ''}`,
    /* la toile laisse passer le jour : à contre-jour, on lit encore les armes */
    fragEmission: `totalEmissiveRadiance+=diffuseColor.rgb*.3*(1.-uNuit*.8); ${h.fragEmission ?? ''}`,
  });
}

/** Prépare `n` exemplaires à recevoir une étoffe ; le tableau rendu se remplit du rang de leur blason. */
export function teindre(m: THREE.InstancedMesh, n: number): THREE.InstancedBufferAttribute {
  const rangs = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  m.geometry.setAttribute('aEtoffe', rangs);
  return rangs;
}

/** Un gonfanon de face, large de 1 et pendu à l'origine : trois pointes, bordé d'or. */
export function geoGonfanon(): THREE.BufferGeometry {
  const tracer = (marge: number, z: number): THREE.ShapeGeometry => {
    const [x, h, b] = [0.5 + marge, marge, -1.16 - marge];
    const s = new THREE.Shape([[-x, h], [x, h], [x, b], [0.34, b - 0.2], [0.17, b], [0, b - 0.26], [-0.17, b], [-0.34, b - 0.2], [-x, b]].map(([a, c]) => new THREE.Vector2(a, c)));
    const g = new THREE.ShapeGeometry(s);
    const [p, uv] = [g.attributes['position']!, g.attributes['uv']!];
    for (let i = 0; i < p.count; i++) {
      if (marge) uv.setXY(i, 0.99, 0.5);
      else uv.setXY(i, COEUR + (p.getX(i) * H) / L, 0.5 + (p.getY(i) + 0.62) * 0.72);
      p.setZ(i, z);
    }
    return g;
  };
  return mergeGeometries([tracer(0.09, -0.01), tracer(0, 0)])!;
}
