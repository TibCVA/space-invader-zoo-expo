/** Ce qui flotte au-dessus de tout : vignettes, nouveau jour, passage de l'appareil, attente, fin de partie. */
import { useEffect, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { ANECDOTES, HEROES } from '@auvergne/content';
import { regles, soireeDe, standings, weekOf } from '@auvergne/engine';
import { PUBLIQUE } from '../edition/index.js';
import { CONSEILS_DE_SIEGE } from '../edition/textes.js';
import { route } from '../router.js';
import { nombre, pluriel } from '../screens/format.js';
import { effacerNotice, useApp } from '../state/store.js';
import { Bouton, couleurDe, Cout, Fanion, Fenetre, Icon, imgHeros } from '../ui/bases.js';
import { utiliser } from '../ui/magasin.js';
import { PointsGagnes } from './classement.js';
import { Medaillon } from './dames.js';
import { Piece } from './eclat.js';
import { GrandeFin } from './fin.js';
import { nomNu } from './nouvelles.js';
import { dureeAnnonce } from './recits.js';
import { regie } from './regie.js';
import { rentrer } from './revanche.js';
import { titreDeLAlerte } from './remparts.js';

/** Un guillemet ou un point d'exclamation ne passe pas seul à la ligne. */
export const insecable = (t: string): string => t.replace(/« /g, '«\u00a0').replace(/ ([»:;!?])/g, '\u00a0$1');

export function Annonces(): ReactElement {
  const l = utiliser(regie().etat, (e) => e.annonces);
  const j = utiliser(regie().etat, (e) => e.jour);
  const gains = utiliser(regie().etat, (e) => e.gains);
  return (
    <>
      <div className="annonces" role="status" aria-live="polite">
        {l.map((a) => (
          <div key={a.clef} className={`tuile annonce${a.relique ? ' trouvaille' : ''}`} style={{ '--reste': `${dureeAnnonce(a) - 400}ms` } as CSSProperties}>
            {a.relique ? <Piece id={a.relique} taille={92} /> : a.image ? <img src={a.image} alt="" {...(a.couleur ? { className: 'visage', style: { borderColor: a.couleur } } : {})} /> : a.icone ? <Icon name={a.icone} size={58} /> : null}
            <div style={{ minWidth: 0 }}>
              <h4>{insecable(a.titre)}</h4>
              <p>{insecable(a.texte)}</p>
              {a.delta ? <Cout cout={a.delta} signe /> : null}
            </div>
          </div>
        ))}
      </div>
      {j ? (
        <div className="jour" key={j.clef}>
          <div>
            {j.dame ? <Medaillon de={j.dame} taille={128} /> : null}
            <h1>{j.titre}</h1>
            {j.sous ? <p>{j.sous}</p> : null}
          </div>
        </div>
      ) : null}
      {gains.map((g) => (
        <div key={g.clef} className="gain" style={{ position: 'fixed', left: g.x, top: g.y, zIndex: 26 }}>
          <Cout cout={g.delta} signe />
        </div>
      ))}
    </>
  );
}

/** Dit au-dessus de tout, fenêtres comprises : un refus que l'on ne lit pas passe pour une panne. */
export function Avis(): ReactElement | null {
  const n = useApp((s) => s.notice);
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(effacerNotice, 2600 + n.length * 28);
    return () => clearTimeout(t);
  }, [n]);
  return n ? createPortal(<div className="tuile avis" role="alert">{n}</div>, document.body) : null;
}

const ASTUCES = [
  'Une troupe frappée de dos encaisse davantage.',
  'Les demeures se repeuplent le premier jour de chaque semaine.',
  'La route coûte moins de marche que le chemin, et le chemin moins que les ronces.',
  'Un héros qui dort en ville regagne plus de mana.',
  'Attendre, en combat, c’est souvent frapper en premier au bon moment.',
  'Les bornes pèlerines vous emmènent loin, contre quelques écus.',
  'Le marché rend mieux quand vous en tenez plusieurs.',
  'Ne discutez jamais avec un meunier.',
  ...ANECDOTES.filter((a) => !a.invente).map((a) => a.texte),
];
let astuce = Math.floor(Math.random() * ASTUCES.length);

export function Chargement(): ReactElement | null {
  const c = utiliser(regie().etat, (e) => e.chargement);
  const la = c !== null;
  useEffect(() => {
    if (la) return () => void (astuce = (astuce + 1) % ASTUCES.length);
    return undefined;
  }, [la]);
  if (!c) return null;
  return (
    <div className="chargement" style={{ backgroundImage: `linear-gradient(0deg,#05080cf5 6%,#05080c55 45%,#05080c22),url(${c.image ?? '/img/teaser/cousins.webp'})` }} role="progressbar" aria-valuenow={Math.round(c.k * 100)} aria-valuemin={0} aria-valuemax={100}>
      <img className="enseigne-chargement" src="/img/teaser/logo.webp" alt="Les Comtes du Forez" />
      <div className="bas">
        <h3 style={{ color: '#ffe3a0' }}>{c.texte}</h3>
        <div className="jauge">
          <i style={{ '--k': `${Math.max(4, c.k * 100)}%`, '--b': '#e2b456' } as never} />
        </div>
        <p className="conte">{PUBLIQUE && route().name === 'siege' ? CONSEILS_DE_SIEGE[astuce % CONSEILS_DE_SIEGE.length] : ASTUCES[astuce]}</p>
      </div>
    </div>
  );
}

export function Passation(): ReactElement | null {
  const j = utiliser(regie().etat, (e) => e.passation);
  const g = useApp((s) => s.game);
  if (!j || !g) return null;
  const p = g.players[j]!;
  const h = p.heroes.map((u) => g.heroes[u]).find(Boolean);
  const siege = g.combat?.defender.player === j ? g.combat : null;
  return (
    <div className="chargement" style={{ background: 'radial-gradient(circle at 50% 40%,#26344a,#0a0e14)' }}>
      <div>
        {h ? <img src={imgHeros(h.def)} alt="" style={{ width: 190, height: 236, objectFit: 'cover', objectPosition: '50% 12%', borderRadius: 14, border: `4px solid ${couleurDe(j)}` }} /> : null}
        <h1 style={{ color: '#ffe3a0', margin: '16px 0 4px' }}>
          <Fanion de={j} /> {p.name}
        </h1>
        <p className="conte" style={{ marginBottom: 20 }}>{siege ? `${titreDeLAlerte(g, siege)} ! Passez l’appareil à ${p.name}, et vite.` : 'C’est à vous. Les autres regardent ailleurs, promis.'}</p>
        <Bouton id="prendre-la-main" genre="or" taille="grand" onClick={() => regie().accepterPassation()}>{siege ? 'J’arrive !' : 'Je prends la main'}</Bouton>
      </div>
    </div>
  );
}

export function FinDePartie(): ReactElement | null {
  const f = utiliser(regie().etat, (e) => e.fin);
  const libre = utiliser(regie().etat, (e) => !e.bilan && !e.scene && e.lieu !== 'combat');
  const g = useApp((s) => s.game);
  const moi = useApp((s) => s.localPlayer);
  if (!f || !g || !moi || !libre) return null;
  if (regles(g).grandeFin) return <GrandeFin g={g} moi={moi} raison={f.raison} />;
  const r = standings(g);
  const soiree = soireeDe(g);
  const h = g.players[moi]?.heroes.map((u) => g.heroes[u]).find(Boolean);
  return (
    <Fenetre titre={f.gagne ? 'Le Forez est à vous' : soiree && g.players[moi]?.alive ? 'La soirée est finie' : 'La bannière est tombée'} icone={<Icon name={f.gagne ? 'banniere' : 'croix'} size={40} />} large={640} pied={<Bouton genre="or" onClick={() => rentrer()}>Retour à l’accueil</Bouton>}>
      <div style={{ textAlign: 'center' }}>
        {h ? <img src={imgHeros(h.def)} alt={HEROES[h.def]?.name} style={{ width: 150, height: 186, objectFit: 'cover', objectPosition: '50% 12%', borderRadius: 12, border: `3px solid ${couleurDe(moi)}` }} /> : null}
        {f.gagne ? <p className="r-dit" style={{ justifyContent: 'center' }}><Medaillon de="mimi" taille={64} /><span className="conte">«&nbsp;C’est bien. Maintenant, tu mets la table.&nbsp;»</span></p> : null}
        <p className="conte" style={{ margin: '12px 0' }}>{f.gagne ? 'Les cloches sonnent, le fromage coule, et quelqu’un a déjà commencé une chanson. Elle est mauvaise. Elle est magnifique.' : 'On vous gardera une place à la taverne, près du feu. C’est là qu’on prépare les meilleures revanches.'}</p>
        <p className="doux">{f.gagne || !g.winner ? '' : `${nomNu(g, g.winner)} l’emporte. `}{f.raison}</p>
      </div>
      <PointsGagnes g={g} moi={moi} />
      <hr className="filet" />
      {r.map((x) => (
        <div key={x.player} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0' }}>
          <span>
            <Fanion de={x.player} /> {nomNu(g, x.player)}{g.players[x.player]?.kind === 'ia' ? <small className="doux"> (ordinateur)</small> : null}
          </span>
          <b className="nb">{nombre(x.total)}</b>
        </div>
      ))}
      <p className="petit doux" style={{ marginTop: 8 }}>{pluriel(weekOf(Math.min(g.turn, soiree?.jours ?? g.turn)), 'semaine')} de campagne.</p>
    </Fenetre>
  );
}
