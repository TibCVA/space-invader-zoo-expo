import type { BufferGeometry, Mesh, Object3D, Scene } from 'three';

/** Le jeu présente d'abord les volumes habituels. L'atelier attend la pièce
 * achevée pour la photographier. La visite dure jusqu'au rechargement de la page. */
type Livraison = { attente: Promise<BufferGeometry>; prete?: BufferGeometry };
let visite: Map<string, Livraison> | undefined;

export function commencerVisite(progressif: boolean): void {
  visite = progressif ? new Map() : undefined;
}

/** La prélecture de la carte ne met aucun relief en concurrence avec les
 * planches et les volumes de base. Une pièce déjà livrée se pose directement. */
export function premierePose(nom: string, origine: () => Promise<BufferGeometry>, atelier: () => Promise<BufferGeometry>): Promise<BufferGeometry> {
  if (!visite) return atelier();
  const prete = visite.get(nom)?.prete;
  return prete ? Promise.resolve(prete) : origine();
}

/** Un seul travail par nom, même si plusieurs cités l'attendent. En cas
 * d'échec, le lecteur avertit et livre le modèle d'origine pour cette visite. */
export function livraison(nom: string, lire: () => Promise<BufferGeometry>): Promise<BufferGeometry> | undefined {
  if (!visite) return;
  const connue = visite.get(nom);
  if (connue) return connue.attente;
  const piece: Livraison = { attente: lire().then(g => (piece.prete = g)) };
  visite.set(nom, piece);
  return piece.attente;
}

/** L'heure de la dernière image où une cité a été refondue : une seule par image, sinon
 * une maison commune arrivée seule refond d'un coup les quatorze cités de la carte. */
let derniere: number | undefined;

/** Sous la brume ou trop loin, le lieu a quitté la scène : rien ne presse. */
function horsScene(mesh: Mesh): boolean {
  let o: Object3D | null = mesh.parent;
  if (!o) return false; // pas encore posé
  while (o.parent) o = o.parent;
  return !(o as Scene).isScene;
}

/** Plusieurs pièces peuvent arriver pendant la même image. Ne refondre
 * qu'une fois, sans attendre une tour en panne. Aucun maillage partagé
 * n'est détruit, seules les fusions propres à cette cité sont libérées. */
export function habillerCite(mesh: Mesh, lots: { p: { m: string }; g: BufferGeometry }[],
  recevoir: (nom: string) => Promise<BufferGeometry> | undefined, assembler: () => Mesh): void {
  if (!visite) return;
  let image: number | undefined, liberee = false, enAttente = 0;
  function quitter() {
    liberee = true;
    if (image !== undefined) cancelAnimationFrame(image);
    mesh.geometry.removeEventListener('dispose', quitter);
  }
  /* Le navigateur donne la même heure à tous les appels d'une image. Un lieu caché attend d'être complet. */
  function essayer(heure?: number) {
    if ((heure !== undefined && heure === derniere) || (enAttente && horsScene(mesh))) {
      image = requestAnimationFrame(essayer);
      return;
    }
    derniere = heure;
    refaire();
  }
  function refaire() {
    image = undefined;
    const ancienne = mesh.geometry;
    const nouvelle = assembler();
    ancienne.removeEventListener('dispose', quitter);
    mesh.geometry = nouvelle.geometry;
    mesh.userData.bati = nouvelle.userData.bati;
    if (enAttente) mesh.geometry.addEventListener('dispose', quitter);
    ancienne.dispose();
  }
  for (const lot of lots) {
    const arrivee = recevoir(lot.p.m);
    if (!arrivee) continue;
    enAttente++;
    arrivee.then(g => {
      if (liberee) return;
      enAttente--;
      if (g !== lot.g) {
        lot.g = g;
        image ??= requestAnimationFrame(essayer);
      }
      if (!enAttente && image === undefined) mesh.geometry.removeEventListener('dispose', quitter);
    });
  }
  if (enAttente) mesh.geometry.addEventListener('dispose', quitter);
}
