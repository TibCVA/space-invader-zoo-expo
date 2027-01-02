/** Inviting, calling back, calling to arms: whatever app the friend uses. */
import { useState, type ReactElement, type ReactNode } from 'react';
import { copierDansPressePapier } from '../online/api.js';
import { Bouton } from '../ui/bases.js';

/** The message ends with its link, alone on the last line. */
export function Partager({ texte, children, mini, id }: { texte: string; children: ReactNode; mini?: boolean; id?: string }): ReactElement {
  const [fait, setFait] = useState(false);
  const envoyer = (): void => {
    const l = texte.split('\n');
    const url = l.pop()!;
    if ('share' in navigator) void navigator.share({ title: 'Lords of Forez', text: l.join(' '), url }).catch(() => undefined);
    else void copierDansPressePapier(texte).then(setFait);
  };
  return <Bouton {...(id ? { id } : {})} genre={mini ? '' : 'or'} taille={mini ? 'mini' : 'grand'} classe={mini ? '' : 'large'} icone="cloche" onClick={envoyer}>{fait ? 'Copied: paste it anywhere' : children}</Bouton>;
}
