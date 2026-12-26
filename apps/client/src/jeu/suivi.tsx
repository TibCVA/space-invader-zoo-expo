/** En ligne : garder le pouls de la partie, et reprendre la main dès qu'elle revient. */
import { useEffect, useRef, type ReactElement } from 'react';
import { installerPartieEnLigne } from '../online/partie.js';
import { relaisActif } from '../online/relais.js';
import { relacherSession, retenirSession, useSession } from '../online/session.js';
import { CLEF_COURANTE } from './menus.js';
import { getState, useApp } from '../state/store.js';

export function SuiviEnLigne(): ReactElement | null {
  useApp((s) => s.game);
  const code = relaisActif()?.code ?? null;
  return code ? <Suivi key={code} code={code} /> : null;
}

function Suivi({ code }: { code: string }): null {
  const s = useRef<ReturnType<typeof retenirSession> | null>(null);
  s.current ??= retenirSession(code);
  useEffect(() => {
    sessionStorage.setItem(CLEF_COURANTE, code);
    return () => relacherSession(code);
  }, [code]);
  const e = useSession(s.current);
  const seq = useRef(-1);
  useEffect(() => {
    if (!e.etat || e.seq <= seq.current) return;
    const premier = seq.current < 0;
    seq.current = e.seq;
    /* notre propre coup est déjà à l'écran ; on n'adopte que ce qui vient d'ailleurs */
    if (premier || getState().game?.activePlayer === getState().localPlayer) return;
    void installerPartieEnLigne(e.etat).catch(() => undefined);
  }, [e.etat, e.seq]);
  return null;
}
