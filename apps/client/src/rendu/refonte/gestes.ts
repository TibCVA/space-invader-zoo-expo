import * as THREE from 'three';
import type { Geste } from '../figurine.js';

const { sin, cos, hypot, atan2, PI } = Math;
const { clamp, smoothstep } = THREE.MathUtils;
const vecteur = new THREE.Vector3();

function articulations(peau: THREE.SkinnedMesh) {
  const os: Record<string, THREE.Bone> = {};
  const repos: Record<string, THREE.Vector3> = {};
  for (const b of peau.skeleton.bones) {
    os[b.name] = b;
    repos[b.name] = b.position.clone();
  }
  return { os, repos };
}
type Corps = ReturnType<typeof articulations>;
const corps = new WeakMap<THREE.SkinnedMesh, Corps>();

/** Résolution dans le plan sagittal. En appui, le pied recule à la vitesse
 * du déplacement. La cheville compense les deux angles de la jambe. */
function pas({ os, repos }: Corps, i: number, phase: number, marche: number, monte: number, humain: boolean, loup: boolean) {
  const a = os['cuisse' + i]!, b = os['jambe' + i]!, c = os['pied' + i]!;
  const u = repos[b.name]!, v = repos[c.name]!;
  const L = hypot(u.y, u.z), M = hypot(v.y, v.z);
  const t = ((phase / (2 * PI)) % 1 + 1) % 1;
  const aller = t < 0.5, f = aller ? t * 2 : t * 2 - 1;
  const lever = aller ? 0 : sin(f * PI) ** 2;
  // Conserver un intervalle entre le coude et le jarret, même au ramassé.
  const appui = loup ? (i <= 2 ? .08 : -.08) : 0;
  const avance = appui + (humain ? .18 : loup ? .10 : .16) * (aller ? 1 - 2 * f : 2 * smoothstep(f, 0, 1) - 1);
  const z = THREE.MathUtils.lerp(u.z + v.z, avance, marche);
  const d = -u.y - v.y + monte - lever * marche * (humain ? .10 : loup ? .05 : .15);
  const r = clamp(hypot(d, z), Math.abs(L - M) + 1e-5, L + M - 1e-5);
  const pli = u.z * -v.y > v.z * -u.y ? 1 : -1;
  const angle = (l: number, q: number) => Math.acos(clamp((r * r + l * l - q * q) / (2 * l * r), -1, 1));
  const cuisse = atan2(u.z, -u.y) - atan2(z, d) - pli * angle(L, M);
  const tibia = atan2(v.z, -v.y) - atan2(z, d) + pli * angle(M, L);
  a.rotation.x = cuisse;
  b.rotation.x = tibia - cuisse;
  c.rotation.x = -tibia + lever * marche * 0.24;
}

/** La chute se fait autour du bassin. Chercher l'appui dans la peau animée
 * évite que le bouclier ou un sabot s'enfonce. Seulement pendant la chute. */
function tomber(peau: THREE.SkinnedMesh, { os }: Corps, k: number, humain: boolean) {
  const racine = os.racine!;
  const v = smoothstep(k, 0.08, 0.81);
  if (humain) {
    racine.rotation.x = -1.52 * v;
    racine.position.z = 0.44 * v;
  } else {
    racine.rotation.z = 1.6 * v;
    racine.position.x = 0.33 * v;
  }
  // Transformations dans le repère local du modèle, même sur un terrain incliné.
  peau.updateWorldMatrix(true, false);
  peau.updateMatrixWorld(true);
  const p = peau.geometry.getAttribute('position');
  let bas = Infinity;
  for (let i = 0; i < p.count; i++) {
    peau.applyBoneTransform(i, vecteur.fromBufferAttribute(p, i));
    bas = Math.min(bas, vecteur.y);
  }
  racine.position.y -= bas;
}

export function poser(nom: string, peau: THREE.SkinnedMesh, temps: number, phase: number, marche: number, geste: Geste | null, k: number): void {
  let modele = corps.get(peau);
  if (!modele) {
    modele = articulations(peau);
    corps.set(peau, modele);
  }
  const { os, repos } = modele;
  for (const b of peau.skeleton.bones) {
    b.position.copy(repos[b.name]!);
    b.rotation.set(0, 0, 0);
    b.scale.setScalar(1);
  }
  const chute = geste === 'mort' ? k : geste === 'releve' ? 1 - k : 0;
  const mouvement = 1 - smoothstep(chute, 0, 0.35);
  const souffle = sin(temps * 2.65) * mouvement;
  const recul = geste === 'coup' ? sin(PI * Math.sqrt(k)) : 0;
  const attaque = geste === 'assaut' ? smoothstep(k, .13, .42) * (1 - smoothstep(k, .42, .95)) : 0;
  const sort = geste === 'sort' ? sin(PI * k) : 0;
  const joie = geste === 'joie' ? sin(PI * k) ** 2 * (.6 - .4 * cos(4 * PI * k)) : 0;
  const h = nom === 'granit_t3';
  const marcheVive = marche * mouvement;
  const monte = marcheVive * (-.029 + .012 * cos(phase * 2));
  os.bassin!.position.y += monte;
  for (let i = 1; i <= (h ? 2 : 4); i++) {
    pas(modele, i, phase + (i === 1 || i === 4 ? 0 : PI), marcheVive, monte, h, nom === 'ermitage_t3');
  }
  if (h) {
    const tir = geste === 'tir';
    const vise = tir ? smoothstep(k, 0, .36) * (1 - smoothstep(k, .64, 1)) : 0;
    const choc = tir ? smoothstep(k, .49, .54) * (1 - smoothstep(k, .54, .77)) : 0;
    const detente = tir ? smoothstep(k, .49, .54) * (1 - smoothstep(k, .74, .96)) : 0;
    os.torse!.rotation.set(.02 * souffle + .34 * attaque - .28 * recul - .14 * choc + .16 * chute,
      .09 * sin(phase) * marcheVive - .24 * attaque, .08 * joie - .1 * chute);
    os.tete!.rotation.set(.07 + .08 * vise - .18 * sort - .2 * joie - .17 * attaque + .28 * chute, .044 * souffle, .07 * vise);
    os.affut!.rotation.x = -.038 + .023 * souffle - .037 * vise - .1 * choc + .12 * marcheVive - 1.04 * joie - .82 * sort - .38 * attaque + .38 * chute;
    os.affut!.position.z -= .04 * choc;
    os.affut!.rotation.z = .17 * recul - .42 * chute;
    os.corde!.position.z += .18 * detente;
    // Le moteur de bataille reprend le projectile à l'impact.
    os.carreau!.position.z += .18 * detente;
    os.carreau!.scale.setScalar(tir && k >= .54 && k < .94 ? .0001 : 1);
    for (let i = 0; i < 8; i++) {
      os['pan' + i]!.rotation.x = .17 * marcheVive * sin(phase + (i > 4 ? PI : 0)) - .1 * attaque + .14 * chute;
    }
  } else if (nom === 'ermitage_t3') {
    const trotter = sin(phase * 2) * marcheVive;
    const bond = geste === 'assaut' ? sin(PI * smoothstep(k, .14, .76)) : 0;
    const hurler = sort + joie + (geste === 'tir' ? sin(PI * k) : 0);
    os.bassin.position.z += .23 * bond - .06 * recul;
    os.bassin.position.y += .08 * bond;
    os.cou.rotation.x = .07 * souffle + .063 * trotter - .34 * bond + .19 * attaque - .48 * hurler + .25 * recul + .36 * chute;
    os.tete.rotation.x = .085 * souffle + .18 * attaque - .26 * hurler + .17 * chute;
    os.tete.rotation.y = .055 * sin(temps * 2.25) * mouvement - .22 * chute;
    // Ouverture avant le contact, claquement à 42 % de l'assaut.
    const gueule = geste === 'assaut' ? smoothstep(k, .08, .34) - smoothstep(k, .34, .435) : 0;
    os.machoire.rotation.x = .21 + .79 * gueule + .045 * souffle + .24 * hurler - .2 * attaque;
    os.queue.rotation.y = (.19 * sin(temps * 3.1) + .16 * marcheVive * sin(phase)) * mouvement;
    os.queue.rotation.x = .15 * souffle + .31 * bond - .18 * chute;
    os.bout.rotation.y = .23 * cos(temps * 3.1) * mouvement;
    for (let i = 1; i <= 2; i++) {
      os['oreille' + i].rotation.x = -.16 + .11 * sin(temps * 3 + i) * mouvement - .7 * (attaque + recul + chute);
      os['cuisse' + i].rotation.x -= .58 * bond;
      os['cuisse' + (i + 2)].rotation.x += .61 * bond;
    }
  } else if (nom === 'heros_paul') {
    const tempsFort = sin(phase * 2) * marcheVive;
    const arme = geste === 'assaut' ? smoothstep(k, 0, .22) - smoothstep(k, .22, .43) : 0;
    const salut = geste === 'tir' ? sin(k * PI) : joie + sort;
    os.cou.rotation.x = .036 * souffle + .115 * tempsFort + .1 * attaque - .17 * recul + .18 * chute;
    os.tete.rotation.set(.07 * souffle - .063 * tempsFort, .04 * souffle + .26 * chute, -.04 * souffle);
    os.queue.rotation.y = (.12 * sin(temps * 4) + .17 * marcheVive * sin(phase)) * mouvement;
    os.queue.rotation.x = .21 * marcheVive + .11 * souffle;
    os.buste.rotation.set(.19 * attaque - .25 * recul + .034 * souffle + .09 * marcheVive, -.18 * attaque, -.17 * chute);
    os.visage.rotation.x = .04 * souffle - .15 * salut - .09 * attaque + .23 * chute;
    // Lever la lame puis couper de l'extérieur vers le poitrail.
    os.epee.rotation.set(-.17 - .94 * arme + .13 * attaque - .88 * salut - .29 * chute,
      .17 + .61 * arme - .38 * attaque + .33 * chute, .16 * salut);
    os.manteau.rotation.x = -.13 + .09 * souffle + .2 * marcheVive + .065 * tempsFort;
    os.bas.rotation.x = .09 * sin(temps * 4) * mouvement + .1 * marcheVive * cos(phase * 2);
    os.bas.rotation.y = .09 * souffle + .06 * marcheVive * sin(phase);
  }
  if (chute > 0) tomber(peau, modele, chute, h);
}
