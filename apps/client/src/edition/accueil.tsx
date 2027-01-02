/** The demo's front door: one button that plays at once, two others, and the rest behind « More ». */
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
  { va: 'classement', icone: 'etoile', mot: 'World ranking' },
  { va: 'options', icone: 'engrenage', mot: 'Options' },
];

/** Inside another site's page, the browser withholds our cookie and nobody could keep a seat: friends meet on our own address. */
const entreAmis = (): void => {
  if (window.top === window) navigate({ name: 'en-ligne' });
  else window.open(`${location.origin}/#/en-ligne`, '_blank', 'noopener');
};

export function AccueilPublic(): ReactElement {
  const r = useReprise();
  const [plus, setPlus] = useState(false);
  useEffect(() => demarrerTheme('accueil'), []);
  return (
    <main className="accueil publique">
      <div className="enseigne">
        <h1><img src="/img/teaser/logo.webp" alt="Lords of Forez" width={1382} height={460} /></h1>
        <p className="genre"><b>A turn-based strategy game.</b> Explore, raise an army, storm castles. Free, and nothing to install.</p>
        {/* the first tap wakes the sound up: when it lands on Play, the siege theme is the one to fetch, not ours */}
        <nav className="menu" onPointerDown={(e) => void ((e.target as Element).closest('#siege') && demarrerTheme('siege'))}>
          <Reprendre r={r} />
          <Bouton id="siege" genre={r.peut || r.retrouvee ? '' : 'or'} taille="grand" icone="epee" onClick={() => navigate({ name: 'siege' })}>
            Play
            <small>storm a town, 10 min</small>
          </Bouton>
          <Bouton id="nouvelle-partie" taille="grand" icone="banniere" onClick={() => jouer(1)}>
            New game
            <small>one evening, one county</small>
          </Bouton>
          <Bouton id="en-ligne" taille="grand" icone="cloche" onClick={entreAmis}>
            Play with friends
            {r.enAttente ? <small className="puce bon">your turn!</small> : <small>from anywhere</small>}
          </Bouton>
        </nav>
        <nav className="menu-bas">
          <Bouton id="plus" taille="mini" genre="nu" icone="chevron" onClick={() => setPlus(true)}>More</Bouton>
          <VersionComplete />
        </nav>
        <p className="pied-public">Forez (say “for-ay”) is a real county, in the mountains of central France. <span><a href="/credits">Credits</a> · <a href="/privacy">Privacy</a> · <a href="/legal">Legal notice</a></span></p>
      </div>
      {plus ? (
        <Fenetre titre="More" icone={<Icon name="livre" size={34} />} large={460} onFermer={() => setPlus(false)}>
          <nav className="tout-le-reste">
            <Apprendre seul={false} petit />
            {AUTRES.map((a) => <Bouton key={a.va} id={`plus-${a.va}`} icone={a.icone} onClick={() => navigate({ name: a.va } as Route)}>{a.mot}</Bouton>)}
          </nav>
        </Fenetre>
      ) : null}
    </main>
  );
}

/** Once per browser, or the same person opening it three times would count as three. */
function compter(quoi: 'vue' | 'oui'): void {
  try {
    const deja = (localStorage.getItem(DEJA) ?? '').split(',');
    if (deja.includes(quoi)) return;
    localStorage.setItem(DEJA, [...deja, quoi].filter(Boolean).join(','));
  } catch {
    return;
  }
  mesurer('version-complete', quoi);
}
const DEJA = 'lof-complete';

/** Nothing is sold yet: what we want to know is whether anyone would buy it. */
export function VersionComplete({ mot = 'The full game is coming' }: { mot?: string }): ReactElement {
  const [e, aller] = useState<'ferme' | 'ouvert' | 'dit'>('ferme');
  const ligne = (icone: string, t: ReactNode): ReactElement => <li><Icon name={icone} size={22} /><span>{t}</span></li>;
  return (
    <>
      <Bouton id="version-complete" taille="mini" genre="nu" icone="banniere" onClick={() => { compter('vue'); aller('ouvert'); }}>{mot}</Bouton>
      {e === 'ferme' ? null : (
        <Fenetre
          titre="The full game"
          icone={<Icon name="banniere" size={36} />}
          large={580}
          onFermer={() => aller('ferme')}
          pied={e === 'dit' ? <Bouton genre="or" onClick={() => aller('ferme')}>Back to the war</Bouton> : (
            <>
              <Bouton genre="nu" onClick={() => aller('ferme')}>Not for me</Bouton>
              <Bouton id="je-l-acheterais" genre="or" onClick={() => { compter('oui'); aller('dit'); }}>I would buy it</Bouton>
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
