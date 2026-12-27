/** Une rencontre sur la route : un visage, un embarras, et vos bonnes manières. */
import { useState, type ReactElement } from 'react';
import { aventuresEnCours, rencontreDef } from '@auvergne/engine';
import type { GameState, HeroInstance, HeroUid, PlayerId, RencontreDef, RencontreEffet, Resources } from '@auvergne/engine';
import { nombre, signe } from '../screens/format.js';
import { dispatch, poserNotice, useApp } from '../state/store.js';
import { Bouton, Cout, Fenetre, Icon, sonner } from '../ui/bases.js';
import { nomArtefact } from './recits.js';
import { regie } from './regie.js';

interface Suite {
  titre: string;
  image: string;
  texte: string;
  effet: RencontreEffet;
  delta: Partial<Resources>;
  /** l'histoire dont cette scène était une étape */
  aventure?: string;
}

/**
 * Qui a quelqu'un en face de lui : debout, et la scène encore à lire. Un héros tombé pendant le tour
 * d'un autre garde sa scène, mais le moteur refuse sa réponse : la fenêtre, qui ne se ferme qu'en
 * répondant, resterait en travers de l'écran. Il répondra quand il se relèvera.
 */
export function interlocuteur(g: GameState, moi: PlayerId, premier: HeroUid): { h: HeroInstance; d: RencontreDef } | null {
  for (const u of [premier, ...(g.players[moi]?.heroes ?? [])]) {
    const h = g.heroes[u];
    if (!h?.rencontre || h.downUntilTurn > g.turn) continue;
    const d = rencontreDef(h.rencontre, g, h);
    if (d) return { h, d };
  }
  return null;
}

export function Rencontre({ uid }: { uid: HeroUid | null }): ReactElement | null {
  const g = useApp((s) => s.game);
  const monde = useApp((s) => s.world);
  const moi = useApp((s) => s.localPlayer);
  const [suite, setSuite] = useState<Suite | null>(null);
  if (!g || !moi) return null;
  if (suite) {
    const etape = monde && suite.aventure ? aventuresEnCours(g, monde, moi).find((a) => a.id === suite.aventure) : null;
    return (
      <Cadre titre={suite.titre} image={suite.image} pied={<Bouton id="rencontre-suite" genre="or" onClick={() => { setSuite(null); regie().caler(); }}>Reprendre la route</Bouton>}>
        <p style={{ fontSize: '1.08em', lineHeight: 1.55 }}>{suite.texte}</p>
        <Effets e={suite.effet} delta={suite.delta} />
        {etape ? (
          <p className="ton-or" style={{ marginTop: 14 }} data-suite>
            <Icon name="parchemin" size={18} /> {etape.but}
          </p>
        ) : null}
      </Cadre>
    );
  }
  const scene = uid ? interlocuteur(g, moi, uid) : null;
  if (!scene) return null;
  const { h, d } = scene;
  const avoir = g.players[moi]!.resources;
  const repondre = (i: number): void => {
    const r = dispatch({ type: 'AnswerEncounter', hero: h.uid, choice: i });
    if (!r.ok) return poserNotice(r.error ?? 'Cette réponse ne passe pas.');
    const e = r.events.find((x) => x.type === 'EncounterResolved');
    if (e?.type !== 'EncounterResolved') return;
    const delta: Partial<Resources> = {};
    for (const x of r.events) if (x.type === 'ResourcesChanged' && x.player === moi) for (const [k, v] of Object.entries(x.delta)) delta[k as keyof Resources] = (delta[k as keyof Resources] ?? 0) + (v ?? 0);
    sonner(e.effect.objet ? 'victoire' : e.effect.moral && e.effect.moral < 0 ? 'alerte' : 'piece');
    /* Un coffre ou une affaire n'a pas de suite à lire : on a choisi, on repart. */
    if (/^(coffre|lieu|solde):/.test(d.id)) return regie().caler();
    setSuite({ titre: d.titre, image: d.image, texte: e.text, effet: e.effect, delta, ...(d.id.startsWith('aventure:') ? { aventure: d.id.split(':')[1]! } : {}) });
  };
  return (
    <Cadre titre={d.titre} image={d.image}>
      <p style={{ fontSize: '1.08em', lineHeight: 1.55, marginBottom: 14 }}>{d.texte}</p>
      <div style={{ display: 'grid', gap: 8 }}>
        {d.choix.map((c, i) => {
          const non = c.prix && Object.entries(c.prix).some(([k, v]) => avoir[k as keyof Resources] < (v ?? 0));
          return (
            <button key={i} type="button" className={`tuile carton reponse${non ? ' non' : ''}`} data-reponse={i} aria-disabled={non || undefined} onClick={() => (non ? sonner('alerte') : repondre(i))}>
              <span>{c.texte}</span>
              {c.prix ? <Cout cout={c.prix} avoir={avoir} /> : null}
            </button>
          );
        })}
      </div>
    </Cadre>
  );
}

/** L'adresse écrite par le moteur, telle que la carte l'a déjà chargée : la construction signe les secondes, pas les premières. */
const DOSSIERS: [RegExp, string][] = [
  [/^\/img\/carte\//, '/img/carte/'],
  [/^\/img\/creatures\//, '/img/creatures/'],
  [/^\/img\/decor\//, '/img/decor/'],
  [/^\/img\/portraits\//, '/img/portraits/'],
];
const signee = (u: string): string => DOSSIERS.reduce((x, [r, s]) => x.replace(r, s), u);

function Cadre(p: { titre: string; image: string; children: React.ReactNode; pied?: React.ReactNode }): ReactElement {
  return (
    <Fenetre titre={p.titre} large={680} icone={<Icon name="parchemin" size={36} />} {...(p.pied ? { pied: p.pied } : {})}>
      <div className="rencontre">
        <div className="scene-r">
          <img src={signee(p.image)} alt="" />
        </div>
        <div>{p.children}</div>
      </div>
    </Fenetre>
  );
}

function Effets({ e, delta }: { e: RencontreEffet; delta: Partial<Resources> }): ReactElement {
  const l: [string, string, boolean][] = [];
  if (e.xp) l.push(['etoile', `${nombre(e.xp)} points d’expérience`, true]);
  if (e.marche) l.push(['pas', `${signe(e.marche)} de marche aujourd’hui`, e.marche > 0]);
  if (e.mana) l.push(['goutte', `${signe(e.mana)} de mana`, true]);
  if (e.moral) l.push(['moral', `Moral ${signe(e.moral)} pour une semaine`, e.moral > 0]);
  if (e.fortune) l.push(['fortune', `Fortune ${signe(e.fortune)} pour une semaine`, e.fortune > 0]);
  if (e.troupes) l.push(['epee', 'De nouvelles recrues rejoignent l’armée', true]);
  if (e.objet) l.push(['etoile', `${nomArtefact(e.objet)} : l’objet est à vous`, true]);
  if (e.artefact) l.push(['etoile', 'Un artefact rejoint la besace', true]);
  if (e.vision) l.push(['oeil', 'La carte s’éclaire alentour', true]);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
      {Object.keys(delta).length ? <Cout cout={delta} signe /> : null}
      {l.map(([i, t, bon]) => (
        <span key={t} className={`puce ${bon ? 'bon' : 'mal'}`}>
          <Icon name={i} size={16} /> {t}
        </span>
      ))}
    </div>
  );
}
