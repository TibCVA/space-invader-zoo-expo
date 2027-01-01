import * as THREE from 'three';
import { habiller, toile } from '../communs.js';
import { dessin } from '../modeles.js';

/** La même texture que le portrait déjà chargé sur la carte. */
export async function gouacheDuLoup(): Promise<THREE.Texture> {
  const t = await toile(dessin('ermitage_t3')) as THREE.Texture<HTMLImageElement>;
  if (t.image?.width !== 640 || t.image.height !== 640) throw new Error('Gouache du loup absente ou recadrée');
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** La gouache d'origine donne la couleur. Sur les mèches, les composantes G et B
 * de _fini repèrent la racine et les deux bords. Elles tiennent sur le maillage
 * et suivent les os, même au revers. La dernière composante réserve l'encre
 * pleine aux dents, à la truffe et aux détails du regard. */
export function pelage(map: THREE.Texture, horsCarte: boolean): THREE.MeshStandardMaterial {
  const vecteur = () => ({ value: new THREE.Vector4(0, 0, 0, 0) });
  const u = { livree: vecteur(), eclat: vecteur(), contour: vecteur(), peint: vecteur(), presence: { value: 1 } };
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  m.userData = u;
  return habiller(m, {
    horsCarte, neige: false, ombre: .68, uniforms: u,
    sommetDecl: 'attribute vec4 _fini; varying vec4 vPelage; varying vec3 vRobe;',
    sommet: 'vPelage=_fini; vRobe=position*100.; vMapUv.y=1.-vMapUv.y;',
    fragDecl: 'varying vec3 vRobe; varying vec4 vPelage; uniform vec4 eclat,contour,peint; uniform float presence;',
    fragCouleur: /* glsl */ `
      if(presence < fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)))) discard;
      vec3 encre=texture2D(map,vMapUv,-.63).rgb;
      float gris=dot(encre,vec3(.26,.61,.13));
      float meche=step(.16,vPelage.g);
      float plein=step(.49,vPelage.a);
      // Quelques traits effilés dans le sens du poil. Les fondre avant que
      // leur espacement ne passe sous deux pixels lors du recul de la caméra.
      float v=clamp((vPelage.g-.2)*1.25,0.,1.);
      float fibre=(vPelage.b-.5)*5./max(.22,1.-v*.8);
      float net=1.-smoothstep(.19,.62,fwidth(fibre));
      float trait=sin(6.2831853*fibre+.65*sin(4.2*v+fibre));
      float plume=meche*net*(.29*trait+.15*pow(max(0.,trait),4.));
      // Le patron est en centimètres, avant déformation par les os. La fourrure
      // suit les volumes, même sur les pattes repliées et sous le ventre.
      float zone=vPelage.a;
      vec3 p=vRobe;
      float x=abs(p.x);
      vec2 uvPoil;
      if(zone<.08) uvPoil=vec2(atan(x,p.y-44.)*12.+.46*p.z,p.z);
      else if(zone<.14) uvPoil=vec2(mix(34.*vPelage.b+.13*p.y,p.z-.37*p.y,meche),p.y);
      else if(zone<.20) uvPoil=mix(vec2(x-.26*p.y,p.y),vec2(p.y+.32*x-.43*p.z,p.z),smoothstep(4.,8.,x));
      else if(zone<.26) uvPoil=vec2(p.y-p.z*.7+x*.83,p.y+p.z);
      else if(zone<.32) uvPoil=vec2(x-.23*p.y,p.y);
      else uvPoil=vec2(p.x+.14*p.y,p.z-.42*p.y);
      uvPoil.x+=.12*sin(.78*uvPoil.y+.42*uvPoil.x)+.045*sin(2.4*uvPoil.y+uvPoil.x);
      float echelle=max(fwidth(uvPoil.x),.25*fwidth(uvPoil.y));
      float poilu=step(.02,zone)*(1.-plein);
      float fin=(1.-smoothstep(.23,.71,echelle))*poilu;
      float encreFine=bruit(uvPoil*vec2(3.88,.89));
      float ombres=bruit(uvPoil*vec2(1.91,.54)+7.3);
      // Quelques poils plus courts rompent les rayures des muscles en flexion.
      vec2 sillon=vec2(p.x+.61*p.z,p.y+.37*p.x);
      float fil=bruit(sillon*3.13+19.);
      float duvets=bruit(vec2(p.z-.27*p.x,p.y+.61*p.x)*4.33);
      float proche=poilu*(1.-smoothstep(.20,.53,length(fwidth(p))));
      plume+=fin*(1.21*(encreFine-.50)+.69*(ombres-.51));
      plume+=proche*(1.04*(fil-.5)+.72*(duvets-.5));
      float grain=gris*(1.+plume);
    `,
    fragRugosite: /* glsl */ `
      // Au bord d'un triangle, l'anticrénelage extrapole : la couleur peut passer sous zéro, et sa puissance n'existe plus.
      vec3 robe=clamp(vColor.rgb,0.,1.);
      vec3 c=pow(max(encre,0.),vec3(1.09))*pow(robe,vec3(.67))*1.78;
      float orChaud=smoothstep(.04,.44,c.r-c.b);
      c=mix(c,vec3(gris)*vec3(.86,.85,.82),orChaud*.62);
      // Réserver la ligne d'or à la crête et garder les yeux et la truffe
      // au contraste de la peinture. Les demi-teintes unissent les raccords.
      float membre=step(.08,zone)*(1.-step(.14,zone));
      float face=step(.14,zone)*(1.-step(.20,zone));
      float grisBleu=smoothstep(29.,56.,p.y)+.41*membre;
      float manteau=clamp(.42+.33*grisBleu+meche*.21+.14*ombres,.22,1.);
      vec3 loup=vec3(.112,.113,.124)*manteau;
      float haut=smoothstep(57.,67.,p.y);
      loup+=vec3(.179,.094,.037)*haut;
      float fondu=.36+.20*membre+.31*smoothstep(24.,38.,-p.z);
      c=mix(c,loup,poilu*mix(fondu,.19,face));
      c*=max(.024,1.+plume);
      c+=vec3(.106,.092,.074)*fin*smoothstep(.56,.96,encreFine+.54*(fil-.5));
      c=mix(c,robe,plein);
      diffuseColor.rgb=mix(c,eclat.rgb,eclat.a*.72);
      roughnessFactor=clamp(vPelage.r+.1*(.19-gris)*(1.-plein),.22,1.); `,
    fragMetal: 'metalnessFactor=0.;',
    fragNormale: /* glsl */ `
      vec3 a=dFdx(-vViewPosition), b=dFdy(-vViewPosition);
      vec3 r=cross(b,normal), s=cross(normal,a);
      float det=dot(a,r);
      vec3 pente=sign(det)*(r*dFdx(grain)+s*dFdy(grain));
      normal=normalize(normal-pente*.0016*(1.-plein)/max(abs(det),1e-6));`,
    fragEmission: /* glsl */ `
      float bord=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
      float ciel=smoothstep(-.02,.91,inverseTransformDirection(normal,viewMatrix).y);
      float dore=(.26+.74*ciel)*meche*smoothstep(.15,.96,v);
      totalEmissiveRadiance+=bord*(contour.rgb*contour.a+vec3(.34,.156,.036)*(1.-.86*uNuit)*dore);
      totalEmissiveRadiance+=diffuseColor.rgb*((.25-.15*uNuit)+max(0.,vPelage.a-.5)*2.);
      diffuseColor.rgb*=1.-.5*bord;`,
    fragFin: /* glsl */ `
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*peint.rgb*(.86+.3*dot(normal,vec3(-.5,.6,.62)))+eclat.rgb*eclat.a*.5,peint.a);`,
  });
}
