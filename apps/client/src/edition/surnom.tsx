/** At a shared table, a first name helps. It is optional, stays out of the ranking, and only the table sees it. */
import { type ReactElement } from 'react';

const CLEF = 'lof-surnom';
/** What a seat accepts (SeatNameSchema). */
const LONGUEUR = 28;
export function surnomGarde(): string {
  try {
    return (localStorage.getItem(CLEF) ?? '').slice(0, LONGUEUR);
  } catch {
    return '';
  }
}

export function Surnom({ valeur, poser }: { valeur: string; poser: (v: string) => void }): ReactElement {
  return (
    <label className="surnom">
      <span>Your name, so your friends know who is who <small>(optional)</small></span>
      <input id="surnom" className="champ" value={valeur} maxLength={LONGUEUR} placeholder="Hugo the Bold" autoComplete="nickname" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(e) => {
        poser(e.target.value);
        try {
          localStorage.setItem(CLEF, e.target.value);
        } catch {
          /* private browsing: it will have to be typed again */
        }
      }} />
    </label>
  );
}
