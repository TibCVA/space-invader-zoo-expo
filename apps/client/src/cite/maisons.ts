/** Les petites maisons du bourg : granit et lauze d'un côté, bois et chaume de l'autre. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FactionId } from '@auvergne/engine';
import { alea } from '../carte/relief.js';
import { matiereBois, matierePierre } from '../combat/murs.js';
import { communs, habiller } from '../rendu/communs.js';

function matiereToit(f: FactionId): THREE.MeshStandardMaterial {
  const lauze = f === 'granit';
  return habiller(new THREE.MeshStandardMaterial({ color: lauze ? 0x565c66 : 0x7a6236, roughness: lauze ? 0.7 : 1 }), {
    sommetDecl: 'varying vec3 vLo; varying float vTeinte;',
    sommetFin: 'vLo=position; vTeinte=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*437.5);',
    fragDecl: 'varying vec3 vLo; varying float vTeinte;',
    fragCouleur: lauze
      ? '{ float q=(vLo.y+abs(vLo.z)*.35)*24.; float r=floor(q); float x=vLo.x*13.+r*.5; float b=hachage(vec2(floor(x),r+vTeinte*50.)); float j=min(fract(x),1.-fract(x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.2,.13),step(.62,vTeinte)*.75); diffuseColor.rgb*=(.6+.7*b)*(.5+.5*smoothstep(0.,.13,j))*(.5+.5*smoothstep(0.,.35,fract(q))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.2,.07),smoothstep(.6,.85,bruits(vLo.xz*7.+vTeinte*20.))*.6); }'
      : '{ float v=bruits(vec2(vLo.x*70.,vLo.y*9.+vTeinte*30.)); float c=bruits(vLo.xz*6.+vTeinte*20.); diffuseColor.rgb*=(.55+.85*v)*(.7+.5*c); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.2,.05),smoothstep(.5,.8,c)*.65); diffuseColor.rgb*=.6+.4*smoothstep(0.,.5,fract((vLo.y)*7.)); }',
  });
}

/** Pignon : murs, toit débordant, cheminée, fenêtres. Repère : faîtage selon x, façade vers +z. */
function patrons(l: number, p: number, h: number, pente: number): { murs: THREE.BufferGeometry; toit: THREE.BufferGeometry; vitres: THREE.BufferGeometry; bois: THREE.BufferGeometry } {
  const net = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    return q;
  };
  const f = p / 2;
  const hp = f * pente;
  const forme = new THREE.Shape([new THREE.Vector2(-f, -0.25), new THREE.Vector2(f, -0.25), new THREE.Vector2(f, h), new THREE.Vector2(0, h + hp), new THREE.Vector2(-f, h)]);
  const corps = net(new THREE.ExtrudeGeometry(forme, { depth: l, bevelEnabled: false }).translate(0, 0, -l / 2).rotateY(Math.PI / 2));
  const chem = net(new THREE.BoxGeometry(0.13, 0.42, 0.13).translate(l * 0.32, h + hp * 0.86 + 0.12, -f * 0.2));
  const e = 0.045;
  const long = Math.hypot(f, hp) + 0.13;
  const a = Math.atan2(hp, f);
  const pan = (s: number): THREE.BufferGeometry => {
    const g = new THREE.BoxGeometry(l + 0.2, e, long, 1, 1, 1);
    g.translate(0, 0, (long / 2) * s);
    g.rotateX(a * s);
    g.translate(0, h + hp + e * 0.6, 0);
    return net(g);
  };
  const faitage = net(new THREE.BoxGeometry(l + 0.22, 0.05, 0.09).translate(0, h + hp + 0.05, 0));
  const vit: THREE.BufferGeometry[] = [];
  const cad: THREE.BufferGeometry[] = [];
  const n = Math.max(1, Math.round(l / 0.42));
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const x = -l / 2 + ((i + 0.5) / n) * l;
      if (s === 1 && i === Math.floor(n / 2)) {
        cad.push(net(new THREE.BoxGeometry(0.17, 0.32, 0.04).translate(x, 0.14, f + 0.005)));
        continue;
      }
      vit.push(net(new THREE.BoxGeometry(0.1, 0.13, 0.02).translate(x, h * 0.62, s * (f + 0.006))));
      cad.push(net(new THREE.BoxGeometry(0.15, 0.025, 0.05).translate(x, h * 0.62 - 0.08, s * (f + 0.01))), net(new THREE.BoxGeometry(0.15, 0.03, 0.04).translate(x, h * 0.62 + 0.08, s * (f + 0.01))));
    }
  vit.push(net(new THREE.BoxGeometry(0.02, 0.12, 0.09).translate(l / 2 + 0.006, h + hp * 0.25, 0)), net(new THREE.BoxGeometry(0.02, 0.12, 0.09).translate(-l / 2 - 0.006, h + hp * 0.25, 0)));
  return { murs: mergeGeometries([corps, chem])!, toit: mergeGeometries([pan(1), pan(-1), faitage])!, vitres: mergeGeometries(vit)!, bois: mergeGeometries(cad)! };
}

export interface Maison {
  x: number;
  z: number;
  r: number;
  k: number;
  genre: number;
}

export function construireMaisons(f: FactionId, l: readonly Maison[], hauteur: (x: number, z: number) => number): THREE.Group {
  const g = new THREE.Group();
  const murs = f === 'granit' ? matierePierre({ teinte: 0xa8a294, assise: 0.055, mousse: 0.35 }) : matierePierre({ teinte: 0xb09a78, assise: 0.07, mousse: 0.8 });
  const toit = matiereToit(f);
  const bois = matiereBois(false);
  const vitre = habiller(new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: 0.25, metalness: 0.1, emissive: 0xffa646, emissiveIntensity: 0 }), {});
  vitre.onBeforeRender = () => {
    vitre.emissiveIntensity = 0.12 + communs.uNuit.value * 3.4;
  };
  /* du cœur du bourg vers les faubourgs : la cité grandit avec ses ouvrages */
  l = [...l].sort((a, b) => Math.hypot(a.x - 22, (a.z - 17.5) * 1.3) - Math.hypot(b.x - 22, (b.z - 17.5) * 1.3));
  const suites: { im: THREE.InstancedMesh; rangs: number[] }[] = [];
  const formes = [patrons(0.95, 0.62, 0.42, 1.05), patrons(1.25, 0.7, 0.62, 1), patrons(0.75, 0.66, 0.74, 1.25)];
  formes.forEach((p, i) => {
    const mien = l.filter((m) => m.genre === i);
    if (!mien.length) return;
    const mat = new THREE.Matrix4();
    for (const [geo, m] of [[p.murs, murs], [p.toit, toit], [p.bois, bois], [p.vitres, vitre]] as const) {
      const im = new THREE.InstancedMesh(geo, m, mien.length);
      mien.forEach((q, j) => im.setMatrixAt(j, mat.compose(new THREE.Vector3(q.x, hauteur(q.x, q.z), q.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q.r), new THREE.Vector3(q.k, q.k * (0.92 + alea(j, i) * 0.2), q.k))));
      im.castShadow = im.receiveShadow = true;
      suites.push({ im, rangs: mien.map((q) => l.indexOf(q)) });
      g.add(im);
    }
  });
  g.userData['peupler'] = (part: number): void => {
    const n = Math.ceil(l.length * part);
    for (const { im, rangs } of suites) im.count = rangs.filter((r) => r < n).length;
  };
  return g;
}

/** Sème les maisons le long des ruelles, hors des grands ouvrages. */
export function semer(f: FactionId, pris: readonly { x: number; z: number; t: number }[]): Maison[] {
  const out: Maison[] = [];
  const rues = f === 'granit' ? [13.9, 14.9, 17.9, 18.8, 21.6, 22.3] : [14.2, 18.4, 21.8];
  for (const z0 of rues)
    for (let x = 10.8; x < 33.6; x += 0.62) {
      const a = alea(Math.round(x * 10), Math.round(z0 * 10));
      if (a > (f === 'granit' ? 0.74 : 0.42)) continue;
      const z = z0 + (alea(Math.round(x * 10), 5) - 0.5) * 0.35;
      const k = 0.85 + alea(Math.round(x * 7), 9) * 0.35;
      if (Math.abs(x - 22) < 1.15 || (Math.abs(z - 17.9) < 1 && Math.abs(x - 22.4) < 3.4)) continue;
      if (pris.some((p) => Math.abs(p.x - x) < p.t * 0.5 + 0.5 && Math.abs(p.z - z) < p.t * 0.42 + 0.35)) continue;
      if (out.some((m) => Math.abs(m.x - x) < 1.12 && Math.abs(m.z - z) < 0.86)) continue;
      out.push({ x, z, k, r: (alea(Math.round(x * 10), 11) - 0.5) * 0.5 + (alea(Math.round(x * 9), 3) > 0.72 ? Math.PI / 2 : 0), genre: Math.floor(alea(Math.round(x * 10), Math.round(z0)) * 3) });
    }
  return out;
}
