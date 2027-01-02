/**
 * Les noms que tout le monde lira : joueur au classement, bannière d'une table, aperçu d'une invitation.
 * Anglais et français. Un nom refusé à tort se corrige en un mot ; un nom laissé passer se voit partout : on vise les
 * injures nettes, et l'on laisse vivre Scunthorpe, Monique, Peacock, Yoshitaka et Montenegro.
 */
import { fail } from '../errors.js';

export type MotifDeRefus = 'grossier' | 'reserve' | 'adresse' | 'illisible';

/** Assez longues et assez laides pour n'être dans aucun mot honnête : cherchées partout, même collées ou coupées d'espaces. */
const RACINES = 'fuck fvck cocksucker konnard tagueule nigger nigga faggot hitler himmler goebbels asshole arsehole motherf wanker blowjob cumshot pornhub pornstar pedophil paedophil pedofil dickhead shithead bullshit whore gangbang killyourself heilhit connard connass salopard encule enculer enkul bougnoul youpin bamboula putain pouffiasse poufiasse couillon tarlouze filsdepute niktamere niquetamere sucemabite';
/** Trop courtes ou trop communes dans d'autres mots : cherchées en mots entiers seulement. */
const MOTS = 'connasse connasses petasse petasses fuk fck fcuk phuck shit shits shitty cunt cunts bitch bitches slut sluts whores pussy cock cocks dicks penis vagina dildo boobs tits porn porno rape raped raper rapist nazi nazis neonazi kkk kys pedo paedo jizz wank twat bollocks dyke chink spic gook tranny fag fags nig niglet ass arse sex sexe anal anus milf heil incest molester merde merdes merdeux merdique pute putes putas salope salopes salop salaud salauds conne connes encule enfoire batard batards batarde pd pede pedes tapette gouine gouines negre negres negresse bicot bougnoule nique niquer niquez ntm fdp tg zob bites couille couilles chier branler branleur branleuse suce suceur suceuse violeur pedophile daesh mierda scheisse joder cabron maricon cazzo';
/** Ne parlent pas à la place du jeu. */
const RESERVES = new Set('admin administrator administrateur moderator moderateur mod support staff official officiel system systeme server serveur root webmaster developer developpeur lordsofforez'.split(' '));
/** Un vrai mot, un vrai lieu ou un vrai nom que les règles ci-dessus attraperaient. */
const EXCUSES = new Set('snigger sniggers sniggering niggard niggardly rapper rappers bitte whittler'.split(' '));

/* un k pour un c, un zéro pour un o : les déguisements que tout le monde connaît, et les lettres jumelles des autres alphabets */
const JUMELLES: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', $: 's', '€': 'e', '!': 'i', '|': 'i', ß: 'ss', а: 'a', в: 'b', е: 'e', ё: 'e', і: 'i', ї: 'i', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ѕ: 's', α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ı: 'i', ø: 'o', æ: 'ae', œ: 'oe', đ: 'd', ł: 'l' };
const sansAccent = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const demasquer = (s: string): string => [...s].map((c) => JUMELLES[c] ?? c).join('');

/** « fuck » trouve « fuuuck », mais « nigger » ne trouve pas « niger » : une lettre peut durer, jamais raccourcir. */
const etirer = (mot: string): string => mot.replace(/(.)\1*/g, (r, c: string) => (r.length > 1 ? `${c}{${String(r.length)},}` : `${c}+`));
const PARTOUT = new RegExp(RACINES.split(' ').map(etirer).join('|'));
const ENTIER = new RegExp(`^(?:${MOTS.split(' ').map(etirer).join('|')})$`);

/** Les lettres semées une à une (« f.u c-k ») se recollent ; les mots, eux, restent des mots. */
function recoller(mots: readonly string[]): string[] {
  const o: string[] = [];
  let semees = '';
  for (const m of [...mots, '--']) {
    if (m.length === 1) { semees += m; continue; }
    if (semees.length > 2) o.push(semees); // « P. D. James » et « T. G. » sont des initiales
    semees = '';
    if (m !== '--') o.push(m);
  }
  return o;
}

export function examinerNom(nom: string): MotifDeRefus | null {
  const plat = sansAccent(nom);
  if (!/\p{L}/u.test(plat) || /\p{C}/u.test(nom) || /\p{M}{3,}/u.test(nom.normalize('NFD'))) return 'illisible';
  if (/https?:|www\.|@\w|\.(?:com|net|org|fr|io|gg|ru|xyz|tv|me|app|link)\b|\d(?:[ .-]?\d){7,}/.test(plat)) return 'adresse';
  if (RESERVES.has(plat.replace(/[^a-z]/g, ''))) return 'reserve';
  if (/f[*#_.-]{1,2}c?k/.test(plat)) return 'grossier';
  /* deux lectures : telle quelle, et chiffres lus comme des lettres (« sh1t ») ; un nombre à la fin ne compte pas (« bitch69 ») */
  for (const lu of [plat, plat.replace(/\d+(?=$|[^\p{L}\p{N}])/gu, ''), plat].map((s, i) => (i === 0 ? s : demasquer(s)))) {
    const mots = lu.split(/[^a-z]+/).filter((m) => m !== '' && !EXCUSES.has(m));
    if (recoller(mots).some((m) => ENTIER.test(m) || PARTOUT.test(m)) || PARTOUT.test(mots.join(''))) return 'grossier';
  }
  return null;
}

/** Refuse un nom, sans jamais le corriger : il entre dans l'état de la partie, que son empreinte protège. */
export function exigerNomCorrect(publique: boolean, nom: string): void {
  const motif = publique ? examinerNom(nom) : null;
  if (motif !== null) fail('nom_invalide', REFUS[motif]);
}
const REFUS: Record<MotifDeRefus, string> = {
  grossier: 'Babette read that name over your shoulder. She would like another one.',
  reserve: 'That name speaks for the house. Pick one of your own.',
  adresse: 'A name, please, not an address or a phone number.',
  illisible: 'The herald cannot read that one aloud. Use letters.',
};
