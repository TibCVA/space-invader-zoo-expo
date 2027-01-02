/**
 * How many come, play, come back? Plain daily totals (see the Privacy page): no cookie, no identifier.
 * Callers write `PUBLIQUE && mesurer(…)`, so the family's game does not even carry the call.
 */
type Evenement = 'arrivee' | 'siege-lance' | 'premier-ordre' | 'siege-gagne' | 'siege-perdu' | 'partie-lancee' | 'partie-finie' | 'retour' | 'version-complete';

const JOURS = 'lof-visites';
const REFUS = 'lof-mesures';
/** Where the visit came from: a link's `?from=`, or the page that holds the link. The server keeps the site's name only. */
const de = typeof location === 'undefined' ? '' : (new URLSearchParams(location.search).get('from') ?? (document.referrer.startsWith(location.origin) ? '' : document.referrer)).slice(0, 200);

function refuse(): boolean {
  try {
    return localStorage.getItem(REFUS) === 'non' || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  } catch {
    return true;
  }
}

export function mesurer(quoi: Evenement, detail?: string): void {
  if (refuse()) return;
  const corps = JSON.stringify({ quoi, ...(detail ? { detail } : {}), ...(de ? { de } : {}) });
  void fetch('/m', { method: 'POST', body: corps, headers: { 'content-type': 'application/json' }, keepalive: true, credentials: 'omit' }).catch(() => undefined);
}

const jour = (t = Date.now()): string => new Date(t).toISOString().slice(0, 10);
/** Days between two dates written « 2027-01-25 ». */
const entre = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** Once a day and per browser: a visit, and whether the visitor had come before. */
export function saluer(): void {
  if (refuse()) return;
  try {
    const [premier, dernier] = (localStorage.getItem(JOURS) ?? '').split(',');
    const ici = jour();
    if (dernier === ici) return;
    localStorage.setItem(JOURS, `${premier || ici},${ici}`);
    mesurer('arrivee');
    if (!premier) return;
    const n = entre(premier, ici);
    mesurer('retour', n <= 1 ? 'j1' : n <= 7 ? 'j2-7' : 'j8+');
  } catch {
    /* no storage: nothing to compare, nothing to count */
  }
}

let premierOrdre = false;
/** How long between opening the page and giving the first order: the one number that says whether the door is wide enough. */
export function noterLePremierOrdre(): void {
  if (premierOrdre) return;
  premierOrdre = true;
  const s = performance.now() / 1000;
  mesurer('premier-ordre', s < 15 ? '<15s' : s < 30 ? '<30s' : s < 60 ? '<60s' : s < 120 ? '<2min' : s < 300 ? '<5min' : '>5min');
}
