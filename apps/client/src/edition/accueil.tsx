/** The demo's front door: one button that plays at once, two others, and the rest folded under « More ». */
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { demarrerTheme } from '../landing/audio-bridge.js';
import { navigate, type Route } from '../router.js';
import { Apprendre, jouer, Reprendre, useReprise } from '../jeu/menus.js';
import { Bouton, Fenetre, Icon } from '../ui/bases.js';
import { mesurer } from './mesures.js';

const AUTRES: readonly { va: Route['name']; icone: string; mot: string }[] = [
  { va: 'regles', icone: 'livre', mot: 'How to play' },
  { va: 'codex', icone: 'parchemin', mot: 'Codex' },
  { va: 'charger', icone: 'coffre', mot: 'Saved games' },
  { va: 'classement', icone: 'etoile', mot: 'Rankings' },
  { va: 'options', icone: 'engrenage', mot: 'Options' },
];

export function AccueilPublic(): ReactElement {
  const r = useReprise();
  const [plus, setPlus] = useState(false);
  useEffect(() => demarrerTheme('accueil'), []);
  return (
    <main className="accueil publique">
      <div className="enseigne">
        <h1><img src="/img/teaser/logo.webp" alt="Lords of Forez" width={1382} height={460} /></h1>
        <p className="sous-titre">War for a French county.</p>
        <nav className="menu">
          <Reprendre r={r} />
          <Bouton id="siege" genre={r.peut ? '' : 'or'} taille="grand" icone="epee" onClick={() => navigate({ name: 'siege' })}>
            Play
            <small>storm a town, 10 min</small>
          </Bouton>
          <Bouton id="nouvelle-partie" taille="grand" icone="banniere" onClick={() => jouer(1)}>
            New game
            <small>one evening, one county</small>
          </Bouton>
          <Bouton id="en-ligne" taille="grand" icone="cloche" onClick={() => navigate({ name: 'en-ligne' })}>
            Play with friends
            {r.enAttente ? <small className="puce bon">your turn!</small> : <small>each at home</small>}
          </Bouton>
        </nav>
        <nav className="menu-bas">
          <Bouton id="plus" taille="mini" genre="nu" icone={plus ? 'fermer' : 'chevron'} onClick={() => setPlus(!plus)}>{plus ? 'Less' : 'More'}</Bouton>
          {plus ? <Apprendre seul={false} petit /> : null}
          {plus ? AUTRES.map((a) => <Bouton key={a.va} id={`plus-${a.va}`} taille="mini" genre="nu" icone={a.icone} onClick={() => navigate({ name: a.va } as Route)}>{a.mot}</Bouton>) : null}
          {plus ? null : <VersionComplete />}
        </nav>
        <p className="pied-public">Forez (say “for-ay”) is a real county, in the mountains of central France. <span><a href="/credits">Credits</a> · <a href="/privacy">Privacy</a> · <a href="/legal">Legal notice</a></span></p>
      </div>
    </main>
  );
}

/** Nothing is sold yet: what we want to know is whether anyone would buy it. */
export function VersionComplete({ mot = 'The full game is coming' }: { mot?: string }): ReactElement {
  const [e, aller] = useState<'ferme' | 'ouvert' | 'dit'>('ferme');
  const ligne = (icone: string, t: ReactNode): ReactElement => <li><Icon name={icone} size={22} /><span>{t}</span></li>;
  return (
    <>
      <Bouton id="version-complete" taille="mini" genre="nu" icone="banniere" onClick={() => { mesurer('version-complete', 'vue'); aller('ouvert'); }}>{mot}</Bouton>
      {e === 'ferme' ? null : (
        <Fenetre
          titre="The full game"
          icone={<Icon name="banniere" size={36} />}
          large={580}
          onFermer={() => aller('ferme')}
          pied={e === 'dit' ? <Bouton genre="or" onClick={() => aller('ferme')}>Back to the war</Bouton> : (
            <>
              <Bouton genre="nu" onClick={() => aller('ferme')}>Not for me</Bouton>
              <Bouton id="je-l-acheterais" genre="or" onClick={() => { mesurer('version-complete', 'oui'); aller('dit'); }}>I would buy it</Bouton>
            </>
          )}
        >
          {e === 'dit' ? <p>Noted, and thank you. It costs you nothing and we have kept nothing about you: only one more “yes” in today’s count. The news will be right here, on this page.</p> : (
            <>
              <p>This demo is free and stays free. We are building the rest, and it will be paid for once, with no subscription and nothing to unlock twice.</p>
              <ul className="liste-complete">
                {ligne('banniere', <>The <b>long war</b>: the whole county, up to five houses, several evenings.</>)}
                {ligne('tour', <>A <b>land below</b>: caves, lost mines and a town nobody put on the map.</>)}
                {ligne('etoile', <>A <b>third clan</b>, the Fades, who never fight fair.</>)}
                {ligne('epee', <>Two <b>harder rivals</b>, for those who found this one polite.</>)}
              </ul>
              <p>Would you buy it, at around ten euros?</p>
            </>
          )}
        </Fenetre>
      )}
    </>
  );
}
