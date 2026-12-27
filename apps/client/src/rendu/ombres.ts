/**
 * Le bord des ombres. Three tire au sort, pour chaque pixel, l'angle de ses cinq prises : sans lissage
 * dans le temps, le bord est granuleux et grouille dès que l'image bouge. On le remplace par une tente
 * de cinq points de côté, toujours la même : neuf prises que la carte graphique filtre elle-même.
 */
import * as THREE from 'three';

const TENTE = /* glsl */ `{
  vec2 pas=1./shadowMapSize, p=shadowCoord.xy*shadowMapSize, b=floor(p+.5), f=p+.5-b; b=(b-.5)*pas;
  vec3 pu=vec3(4.-3.*f.x,7.,1.+3.*f.x), pv=vec3(4.-3.*f.y,7.,1.+3.*f.y);
  vec3 u=(vec3(3.-2.*f.x,3.+f.x,f.x)/pu+vec3(-2.,0.,2.))*pas.x, v=(vec3(3.-2.*f.y,3.+f.y,f.y)/pv+vec3(-2.,0.,2.))*pas.y;
  shadow=0.;
  for(int j=0;j<3;j++) for(int i=0;i<3;i++) shadow+=pu[i]*pv[j]*texture(shadowMap,vec3(b+vec2(u[i],v[j]),shadowCoord.z));
  shadow/=144.;
}`;

const DEBUT = 'vec2 texelSize = vec2( 1.0 ) / shadowMapSize;';
const FIN = ') * 0.2;';

/** À appeler avant la première compilation. Si Three change son texte, on garde le sien. */
export function lisserOmbres(): void {
  const c = THREE.ShaderChunk.shadowmap_pars_fragment;
  const i = c.indexOf(DEBUT);
  const j = c.indexOf(FIN, i);
  if (i < 0 || j < 0) return;
  THREE.ShaderChunk.shadowmap_pars_fragment = c.slice(0, i) + TENTE + c.slice(j + FIN.length);
}
