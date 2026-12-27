/** Remparts, tours et portes : maçonnerie appareillée dans le shader, brèches comprises. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { habiller } from '../rendu/communs.js';
import { alea } from '../carte/relief.js';

/** Pierre appareillée : assises décalées, joints creusés, teinte par bloc, mousse au pied et coulures. */
export function matierePierre(o: { teinte?: THREE.ColorRepresentation; assise?: number; horsCarte?: boolean; mousse?: number } = {}): THREE.MeshStandardMaterial {
  const a = (o.assise ?? 0.075).toFixed(4);
  return habiller(new THREE.MeshStandardMaterial({ color: o.teinte ?? 0x9b968c, roughness: 0.92 }), {
    neige: false,
    horsCarte: o.horsCarte,
    sommetDecl: 'varying vec3 vNo; varying vec3 vPo;',
    sommetFin: '{ mat4 mm=modelMatrix;\n#ifdef USE_INSTANCING\nmm=modelMatrix*instanceMatrix;\n#endif\nvNo=normalize(mat3(mm)*objectNormal); vPo=vMonde; }',
    fragDecl: /* glsl */ `varying vec3 vNo; varying vec3 vPo; float jointP; vec2 creuxP;
      vec4 appareil(vec2 p){ float as=${a}; float r=floor(p.y/as); float l=as*(1.7+hachage(vec2(r,3.))*.9); float x=p.x/l+hachage(vec2(r,7.))*3.; float b=floor(x); vec2 q=vec2(fract(x)*l,fract(p.y/as)*as); vec2 e=min(q,vec2(l,as)-q); float d=min(e.x,e.y); return vec4(d,hachage(vec2(b,r)),e.x<e.y?1.:0.,q.x>l*.5||q.y>as*.5?1.:-1.); }`,
    fragCouleur: /* glsl */ `{ vec3 an=abs(vNo); vec2 pu=an.y>.7?vPo.xz:(an.x>an.z?vPo.zy:vPo.xy); vec4 ap=appareil(pu); jointP=1.-smoothstep(.003,.0085,ap.x); creuxP=(ap.z>.5?vec2(ap.w,0.):vec2(0.,ap.w))*(1.-smoothstep(.0,.013,ap.x));
      float gr=bruits(pu*23.); float gd=bruits(pu*2.3+4.); diffuseColor.rgb*=(.70+.42*ap.y)*(.72+.5*gr)*(.78+.42*gd); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,1.0,.84),step(.72,fract(ap.y*7.)));
      diffuseColor.rgb*=1.-jointP*.62; float mo=smoothstep(.62,.3,bruits(pu*5.))*${(o.mousse ?? 0.55).toFixed(2)}*smoothstep(.55,.0,fract(vPo.y*.0)+max(0.,an.y<.5?.25:.0)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.17,.06),mo*.55); }`,
    fragNormale: /* glsl */ `{ vec3 an=abs(vNo); vec3 t=an.y>.7?vec3(1.,0.,0.):(an.x>an.z?vec3(0.,0.,1.):vec3(1.,0.,0.)); vec3 b=an.y>.7?vec3(0.,0.,1.):vec3(0.,1.,0.); vec2 pu=an.y>.7?vPo.xz:(an.x>an.z?vPo.zy:vPo.xy); float e=.004; float g0=bruits(pu*23.); vec2 g=vec2(bruits((pu+vec2(e,0.))*23.)-g0,bruits((pu+vec2(0.,e))*23.)-g0); vec3 nm=normalize(vNo+t*(creuxP.x*.8-g.x*1.6)+b*(creuxP.y*.8-g.y*1.6)); normal=normalize((viewMatrix*vec4(nm,0.)).xyz); }`,
  });
}

export function matiereArdoise(teinte: THREE.ColorRepresentation = 0x3d4650, horsCarte = true): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ color: teinte, roughness: 0.55 }), {
    neige: false,
    horsCarte,
    sommetDecl: 'varying vec3 vNo; varying vec3 vLo;',
    sommetFin: '{ vNo=normalize(mat3(modelMatrix)*objectNormal); vLo=position; }',
    fragDecl: 'varying vec3 vNo; varying vec3 vLo;',
    fragCouleur: '{ float an=atan(vLo.z,vLo.x); float r=floor(vLo.y*34.); float x=an*9.+r*.5; float b=hachage(vec2(floor(x),r)); float j=min(fract(x),1.-fract(x)); diffuseColor.rgb*=(.6+.65*b)*(.55+.45*smoothstep(.0,.14,j))*(.6+.4*smoothstep(.0,.3,fract(vLo.y*34.))); }',
  });
}

export function matiereBois(horsCarte = true): THREE.MeshStandardMaterial {
  return habiller(new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.85 }), {
    neige: false,
    horsCarte,
    sommetDecl: 'varying vec3 vLo;',
    sommetFin: 'vLo=position;',
    fragDecl: 'varying vec3 vLo;',
    fragCouleur: '{ float pl=floor(vLo.z*22.); float j=min(fract(vLo.z*22.),1.-fract(vLo.z*22.)); float v=bruits(vec2(vLo.z*60.+pl*9.,vLo.y*6.)); diffuseColor.rgb*=(.65+.6*hachage(vec2(pl,2.)))*(.6+.7*v)*(.35+.65*smoothstep(0.,.12,j)); }',
  });
}

function boite(l: number, h: number, p: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.BoxGeometry(l, h, p).translate(x, y + h / 2, z).toNonIndexed();
}

/** Un pan de rempart : corps légèrement taluté, chemin de ronde, créneaux. `etat` : 0 intact, 1 fissuré, 2 effondré. */
export function geoRempart(prof: number, etat: 0 | 1 | 2, graine: number): THREE.BufferGeometry {
  const H = 0.72;
  const E = 0.3;
  if (etat === 2) {
    const g: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) {
      const s = 0.06 + alea(graine, i, 1) * 0.13;
      const b = new THREE.DodecahedronGeometry(s, 0);
      b.scale(1, 0.75, 1.1);
      b.rotateY(alea(graine, i, 2) * 6);
      b.translate((alea(graine, i, 3) - 0.5) * 0.52, s * 0.35 + alea(graine, i, 5) * 0.08, (alea(graine, i, 4) - 0.5) * prof);
      g.push(b.index ? b.toNonIndexed() : b);
    }
    return mergeGeometries(g.map((x) => { x.deleteAttribute('uv'); return x; }))!;
  }
  const g = [boite(E, H, prof), boite(E + 0.07, 0.1, prof), boite(E + 0.05, 0.05, prof, 0, H - 0.02)];
  const n = Math.max(2, Math.round(prof / 0.15));
  for (let i = 0; i < n; i++) {
    if (etat === 1 && alea(graine, i, 9) < 0.55) continue;
    const z = -prof / 2 + ((i + 0.5) / n) * prof;
    g.push(boite(0.07, 0.13, (prof / n) * 0.58, -E / 2 + 0.01, H + 0.02, z), boite(0.05, 0.06, (prof / n) * 0.58, E / 2 - 0.005, H + 0.02, z));
  }
  const r = mergeGeometries(g.map((x) => { x.deleteAttribute('uv'); return x; }))!;
  if (etat === 1) {
    const p = r.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > H * 0.8) p.setY(i, p.getY(i) - alea(Math.round(p.getZ(i) * 40), graine, 3) * 0.2);
    r.computeVertexNormals();
  }
  return r;
}

export function geoTour(r: number, h: number): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(r, r * 1.12, h, 14).translate(0, h / 2, 0), new THREE.CylinderGeometry(r * 1.22, r * 1.06, 0.12, 14).translate(0, h, 0)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.push(new THREE.BoxGeometry(0.06, 0.13, r * 0.44).rotateY(-a).translate(Math.cos(a) * r * 1.16, h + 0.11, Math.sin(a) * r * 1.16));
  }
  return mergeGeometries(g.map((x) => { const y = x.toNonIndexed(); y.deleteAttribute('uv'); return y; }))!;
}
