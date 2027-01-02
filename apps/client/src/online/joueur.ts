/**
 * Qui joue sur cet appareil : un nom et un pays, demandés une fois avant la
 * première partie, gardés ici et au serveur, qui en fait le classement mondial.
 *
 * Sans réseau, on ne bloque personne : le nom est pris ici tout de suite et
 * part au serveur dès qu'il répond. S'il est déjà porté par un autre, on le
 * redemande avant la partie suivante, jamais au milieu de celle-ci.
 */
import { JOUEURS_API, NOM_MAX, PAYS, type ClassementPayload, type CodePayload, type CompterRequest, type ComptePayload, type Joueur, type JoueurPayload } from '@auvergne/protocol';
import { envoyerEmplacement, estUnEssai, lireLocal, type Sauvegarde } from '../state/persistence.js';
import { getState, viderSauvegarde } from '../state/store.js';
import { magasin } from '../ui/magasin.js';
import { appel, ErreurPartie, estTemporaire } from './api.js';
import { nouvelleCleIdempotence } from './commandes.js';
import { envoisEnVol } from './relais.js';

const CLEF = 'auvergne.joueur.v1';
/** Le prénom donné aux parties en ligne, du temps où il se demandait à chaque table. */
const CLEF_PRENOM = 'auvergne.prenom';
const CLEF_A_COMPTER = 'auvergne.a-compter.v1';
const CLEF_JETON = 'auvergne.jeton.v1';
/** Au-delà, on fait sans le serveur : personne n'attend pour jouer. */
const PATIENCE_MS = 6000;
/** Et au-delà, on pose la question sans attendre de savoir si le serveur nous connaît. */
const RECONNAITRE_MS = 1200;

interface Garde extends Joueur {
  /** le serveur l'a noté */
  envoye: boolean;
}

function brut(clef: string): string | null {
  try {
    return localStorage.getItem(clef);
  } catch {
    return null;
  }
}
/** Faux si la mémoire de l'appareil n'en veut pas : navigation privée, ou pleine. */
function ranger(clef: string, v: string | null): boolean {
  try {
    if (v === null) localStorage.removeItem(clef);
    else localStorage.setItem(clef, v);
    return true;
  } catch {
    return false;
  }
}
const dodo = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
function lire(): Garde | null {
  try {
    const g = JSON.parse(brut(CLEF) ?? 'null') as Partial<Garde> | null;
    return typeof g?.nom === 'string' && typeof g.pays === 'string' && PAYS.includes(g.pays) ? { nom: g.nom, pays: g.pays, envoye: g.envoye === true } : null;
  } catch {
    return null;
  }
}

export interface EtatJoueur {
  joueur: Joueur | null;
  /** on demande au serveur s'il connaît cet appareil */
  cherche: boolean;
  /** un nom à revoir, et pourquoi */
  aRevoir: { nom: string; pays: string; avis: string | null } | null;
  /** la question posée d'un bouton, et ce que l'on fera une fois la réponse donnée : une seule à la fois, la dernière */
  demande: { suite: () => void } | null;
  /** la démo publique laisse jouer sans se présenter ; l'ardoise le redemande à la fin */
  sansNom: boolean;
}

const connu = lire();
export const joueurs = magasin<EtatJoueur>({ joueur: connu && { nom: connu.nom, pays: connu.pays }, cherche: connu === null, aRevoir: null, demande: null, sansNom: false });

function retenir({ nom, pays }: Joueur, envoye: boolean): void {
  ranger(CLEF, JSON.stringify({ nom, pays, envoye }));
  if (envoye) oublierLeJeton();
  const { demande } = joueurs.lire();
  joueurs.poser({ joueur: { nom, pays }, aRevoir: null, demande: null });
  demande?.suite();
}
function revoir({ nom, pays }: Joueur, avis: string | null): void {
  ranger(CLEF, null);
  joueurs.poser({ joueur: null, aRevoir: { nom, pays, avis } });
}

/** Le jeton d'inscription : gardé jusqu'à ce qu'une réponse arrive, pour que l'envoi puisse se refaire. */
let enMain: string | null = null;
function jeton(): string {
  enMain ??= brut(CLEF_JETON) ?? nouvelleCleIdempotence();
  ranger(CLEF_JETON, enMain);
  return enMain;
}
function oublierLeJeton(): void {
  enMain = null;
  ranger(CLEF_JETON, null);
}

/* ── Se faire connaître ─────────────────────────────────────────────────── */

let arrivee: Promise<void> | null = null;
/** Une fois par page : cet appareil a-t-il déjà un nom ? Ne lève jamais. */
export const reconnaitre = (): Promise<void> => (arrivee ??= Promise.race([chercher(), dodo(RECONNAITRE_MS)]).finally(() => joueurs.poser({ cherche: false })));

async function chercher(): Promise<void> {
  const la = lire();
  if (la && !la.envoye) return void renvoyer();
  const avant = brut(CLEF);
  try {
    const { joueur } = await appel<JoueurPayload>(JOUEURS_API.joueur, { signal: AbortSignal.timeout(PATIENCE_MS) });
    if (brut(CLEF) !== avant) return; // un nom a été donné entre-temps : il compte plus
    if (joueur) retenir(joueur, true);
    else if (la) revoir(la, null); // retiré du classement depuis un autre appareil
  } catch {
    /* serveur muet : on s'en tient à ce que l'on sait */
  }
}

async function inscrire(voulu: Joueur): Promise<void> {
  try {
    const { joueur } = await appel<JoueurPayload>(JOUEURS_API.joueur, { methode: 'PUT', corps: { ...voulu, jeton: jeton() }, signal: AbortSignal.timeout(PATIENCE_MS) });
    retenir(joueur ?? voulu, true);
  } catch (e) {
    if (e instanceof ErreurPartie && !estTemporaire(e)) throw e;
    retenir(voulu, false);
  }
}

/** Un seul envoi à la fois : deux inscriptions côte à côte se voleraient le nom. */
let enVol: Promise<void> | null = null;

/** Donne ou change son nom. Lève si le serveur le refuse ; s'il se tait, le nom est pris quand même. */
export async function sePresenter(voulu: Joueur): Promise<void> {
  await enVol;
  await inscrire(voulu);
}

/** Le nom donné sans réseau part maintenant. Ne lève jamais. */
export async function renvoyer(): Promise<void> {
  const la = lire();
  if (!la || la.envoye) return;
  await (enVol ??= inscrire({ nom: la.nom, pays: la.pays })
    .catch((e: unknown) => revoir(la, e instanceof Error ? e.message : null))
    .finally(() => void (enVol = null)));
}
if (typeof window !== 'undefined') window.addEventListener('online', () => void renvoyer().then(compterLaPartieGardee));

/** Se retire du classement : le nom, le pays, les points, et le lien entre les appareils. */
export async function sEffacer(): Promise<void> {
  await appel(JOUEURS_API.joueur, { methode: 'DELETE' });
  ranger(CLEF, null);
  oublierLeJeton();
  joueurs.poser({ joueur: null, aRevoir: null });
}

/** Un code à recopier sur son autre appareil. */
export const demanderUnCode = async (): Promise<CodePayload> => {
  await renvoyer();
  return await appel<CodePayload>(JOUEURS_API.code, { methode: 'POST', corps: {} });
};
/** « J'ai déjà un nom » : cet appareil devient celui du code. */
export async function lierAvec(code: string): Promise<void> {
  const { joueur } = await appel<JoueurPayload>(JOUEURS_API.lier, { methode: 'POST', corps: { code } });
  if (joueur) retenir(joueur, true);
}

/** Fait ceci, une fois que l'on sait qui joue : tout de suite, ou dès que le nom arrive (`retenir`). */
export function exiger(suite: () => void): void {
  const { joueur, sansNom } = joueurs.lire();
  if (joueur || sansNom) return suite();
  joueurs.poser({ demande: { suite } });
  void reconnaitre();
}

/** « Plus tard » : ce qui attendait le nom se fait sans lui. */
export function passer(): void {
  const { demande } = joueurs.lire();
  joueurs.poser({ demande: null, sansNom: true });
  demande?.suite();
}

/** Ce que le formulaire propose d'avance. */
export function proposition(): { nom: string; pays: string } {
  const { joueur, aRevoir } = joueurs.lire();
  const deja = joueur ?? aRevoir;
  return deja ? { nom: deja.nom, pays: deja.pays } : { nom: (brut(CLEF_PRENOM) ?? '').trim().slice(0, NOM_MAX), pays: paysProbable() };
}

/* ── Les pays ───────────────────────────────────────────────────────────── */

const FUSEAUX: Readonly<Record<string, string>> = { 'Europe/Paris': 'FR', 'Europe/Brussels': 'BE', 'Europe/Zurich': 'CH', 'Europe/Luxembourg': 'LU', 'Europe/London': 'GB', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Berlin': 'DE', 'Europe/Lisbon': 'PT', 'America/Montreal': 'CA', 'America/Toronto': 'CA' };
/** Le pays de l'horloge, sinon celui de la langue. Une simple proposition : chacun la corrige. */
export function paysProbable(fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone, langue = navigator.language): string {
  const region = /-([A-Z]{2})\b/.exec(langue)?.[1] ?? '';
  return FUSEAUX[fuseau] ?? (PAYS.includes(region) ? region : 'FR');
}
/** Ceux d'où l'on joue sans doute le plus : en tête de liste, pour ne pas dérouler le monde entier. */
const EN_TETE = ['FR', 'BE', 'CH', 'LU', 'CA', 'GB', 'ES', 'IT', 'DE', 'PT', 'US'];
const noms = ((): ((p: string) => string) => {
  try {
    const d = new Intl.DisplayNames(['fr'], { type: 'region', fallback: 'code' });
    return (p) => d.of(p) ?? p;
  } catch {
    return (p) => p;
  }
})();
export const nomDuPays = (p: string): string => noms(p);
export const LISTE_DES_PAYS: readonly { titre: string; pays: readonly string[] }[] = [
  { titre: 'Les voisins', pays: EN_TETE },
  { titre: 'Le reste du monde', pays: PAYS.filter((p) => !EN_TETE.includes(p)).sort((a, b) => noms(a).localeCompare(noms(b), 'fr')) },
];

/* ── Le classement ──────────────────────────────────────────────────────── */

export const lireClassement = (pays: string | null, signal?: AbortSignal): Promise<ClassementPayload> => appel<ClassementPayload>(pays ? `${JOUEURS_API.classement}?pays=${pays}` : JOUEURS_API.classement, { signal });
const compter = (quoi: CompterRequest): Promise<ComptePayload> => appel<ComptePayload>(JOUEURS_API.compter, { methode: 'POST', corps: quoi });

/** Une panne qui passera : la partie se compte plus tard. Un refus, lui, ne change pas d'avis. */
const passera = (e: unknown): boolean => {
  const statut = (e as { statut?: number }).statut ?? 0;
  return e instanceof TypeError || estTemporaire(e) || statut === 429 || statut >= 500;
};

async function envoyerEtCompter(s: Sauvegarde): Promise<ComptePayload> {
  await renvoyer();
  await envoyerEmplacement(s);
  return await compter({ id: s.slot.id });
}

/** Les parties finies sans réseau, en attendant qu'il revienne. */
function gardees(): Sauvegarde[] {
  try {
    const l = JSON.parse(brut(CLEF_A_COMPTER) ?? '[]') as unknown;
    return Array.isArray(l) ? (l as Sauvegarde[]) : [];
  } catch {
    return [];
  }
}
const rangerGardees = (l: readonly Sauvegarde[]): boolean => ranger(CLEF_A_COMPTER, l.length ? JSON.stringify(l) : null);
const sans = (id: string): Sauvegarde[] => gardees().filter((g) => g.slot.id !== id);

const refus = (raison: string): ComptePayload => ({ compte: null, raison, moi: null });

/** Compte la partie qui vient de finir à l'écran. `null` : pas de réponse, ce sera pour plus tard. */
export async function compterMaPartie(): Promise<ComptePayload | null> {
  const { enLigne, slotId, setup } = getState();
  if (enLigne) {
    await renvoyer();
    /* le coup qui finit la partie est peut-être encore en route */
    for (let k = 0; k < 100 && envoisEnVol() > 0; k++) await dodo(100);
    if (envoisEnVol() > 0) return null;
    return await compter({ code: enLigne }).catch(() => null); // le serveur l'a déjà comptée de son côté
  }
  if (!slotId || !setup || estUnEssai(setup.mapVersion)) return refus('Cette partie ne compte pas.');
  /* une partie rouverte depuis « Parties gardées » n'est pas celle de l'appareil : le serveur l'a déjà */
  const ici = lireLocal();
  const s = ici?.slot.id === slotId ? ici : null;
  try {
    if (s) return await envoyerEtCompter(s);
    await renvoyer();
    await viderSauvegarde();
    return await compter({ id: slotId });
  } catch (e) {
    if (!passera(e)) return refus(e instanceof Error ? e.message : 'Cette partie n’a pas pu être comptée.');
    if (s && !rangerGardees([...sans(slotId), s])) return refus('Le serveur ne répond pas, et la mémoire de cet appareil est pleine : cette partie n’a pas pu être comptée.');
    return null;
  }
}

/** Les parties finies sans réseau, comptées au retour à l'accueil. Ne lève jamais. */
export async function compterLaPartieGardee(): Promise<void> {
  if (!joueurs.lire().joueur) return;
  for (const s of gardees()) {
    try {
      await envoyerEtCompter(s);
    } catch (e) {
      if (passera(e)) return;
    }
    rangerGardees(sans(s.slot.id));
  }
}
