/** Le codex du Forez : tout ce qu'on peut croiser, recruter, porter ou subir. */
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { ANECDOTES, ANECDOTE_TREVE, ARTIFACT_LIST, BUILDING_LIST, COUSINS, CREATURE_LIST, DOYENNES, FACTIONS, HERO_LIST, SKILL_LIST, SPELL_LIST, SPELL_SCHOOL_LABELS } from '@auvergne/content';
import { REGLES_DU_JOUR, numberWord, prixDuChantier, regles as reglesDe, spellDef, type CreatureDef, type FactionId, type Regles } from '@auvergne/engine';
import { batimentOuvert, creatureOuverte, herosOuvert, objetOuvert, PUBLIQUE } from '../edition/index.js';
import { BUT_COURT } from '../edition/textes.js';
import { effetTexte } from '../logique/effets.js';
import { specialiteDe } from '../logique/specialites.js';
import { RANGS } from '../screens/format.js';
import { getState } from '../state/store.js';
import { Cout, Fenetre, FicheCreature, Icon, Onglets, sonner } from '../ui/bases.js';
import { apport, imgBatiment } from './cite.js';
import { imgDame } from './dames.js';
import { Exploits } from './exploits.js';
import { Page } from './menus.js';
import { partDesCites } from './regles.js';

const NOMS_RARETE: Record<string, string> = { commun: 'Commun', rare: 'Rare', majeur: 'Majeur', relique: 'Relique' };

type Rayon = 'regles' | 'histoire' | 'creatures' | 'heros' | 'batiments' | 'sorts' | 'artefacts' | 'talents' | 'exploits';
const RAYONS: readonly { id: Rayon; nom: string }[] = [
  { id: 'regles', nom: 'Comment jouer' },
  { id: 'histoire', nom: 'Le vrai Forez' },
  { id: 'creatures', nom: 'Bestiaire' },
  { id: 'heros', nom: 'Héros' },
  { id: 'batiments', nom: 'Bâtiments' },
  { id: 'sorts', nom: 'Sorts' },
  { id: 'artefacts', nom: 'Artefacts' },
  { id: 'talents', nom: 'Compétences' },
  { id: 'exploits', nom: 'Exploits' },
];
interface Notice {
  clef: string;
  nom: string;
  sous: string;
  image: ReactNode;
  corps: () => ReactNode;
}
const plat = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const maison = (f: string): string => (f in FACTIONS ? FACTIONS[f as FactionId].name : 'Sans maison');
const clan = (c: CreatureDef): string => (c.unique ? 'Il n’y en a qu’un' : c.faction === 'neutre' ? 'Bête d’En-Bas' : maison(c.faction));
const Peint = (p: { src: string; h?: number }): ReactElement => <img src={p.src} alt="" loading="lazy" style={{ height: p.h ?? 86, width: '100%', objectFit: 'contain', filter: 'drop-shadow(0 4px 8px #000)' }} />;

function notices(r: Rayon): Notice[] {
  switch (r) {
    case 'creatures':
      return CREATURE_LIST.filter(creatureOuverte).sort((a, b) => a.faction.localeCompare(b.faction) || a.tier - b.tier || Number(a.upgraded) - Number(b.upgraded)).map((c) => ({ clef: c.id, nom: c.name, sous: `Rang ${c.tier} · ${clan(c)}`, image: <Peint src={`/img/creatures/${c.id}.webp`} />, corps: () => <><Peint src={`/img/creatures/${c.id}.webp`} h={230} /><FicheCreature id={c.id} /><p className="conte">{c.lore}</p><Cout cout={c.cost} /></> }));
    case 'heros':
      return [...Object.values(DOYENNES).map((d): Notice => ({ clef: d.id, nom: d.name, sous: d.title, image: <Peint src={imgDame(d.id)} h={110} />, corps: () => <><Peint src={imgDame(d.id)} h={270} /><p className="ton-or" style={{ textAlign: 'center' }}>{d.title}</p><p className="conte" style={{ textAlign: 'center' }}>«&nbsp;{d.devise}&nbsp;»</p><p>{d.bio}</p></> })), ...HERO_LIST.filter(herosOuvert).sort((a, b) => (COUSINS.indexOf(a.id) + 1 || 99) - (COUSINS.indexOf(b.id) + 1 || 99)).map((h) => ({ clef: h.id, nom: h.name, sous: h.title, image: <Peint src={`/img/portraits/${h.id}.webp`} h={110} />, corps: () => <><Peint src={`/img/portraits/${h.id}.webp`} h={270} /><p className="ton-or" style={{ textAlign: 'center' }}>{h.class}, {h.title}</p>{h.devise ? <p className="conte" style={{ textAlign: 'center' }}>«&nbsp;{h.devise}&nbsp;»</p> : null}<p>{h.bio}</p><p style={{ marginTop: 8 }}><b className="ton-or">{specialiteDe(h).nom}</b> : {specialiteDe(h).effet}.</p><div className="stats" style={{ marginTop: 10 }}><div>Vaillance <b>{h.start.vaillance}</b></div><div>Garde <b>{h.start.garde}</b></div><div>Mystique <b>{h.start.mystique}</b></div><div>Savoir <b>{h.start.savoir}</b></div></div></> }))];
    case 'batiments':
      return BUILDING_LIST.filter(batimentOuvert).map((b) => ({ clef: `${b.faction}:${b.id}`, nom: b.name, sous: b.faction === 'commun' ? 'Toutes les cités' : maison(b.faction), image: <Peint src={imgBatiment(b.id)} />, corps: () => <><Peint src={imgBatiment(b.id)} h={210} /><p className="conte">{b.description}</p><p className="ton-vert">{apport(b.id)}</p><Cout cout={prixDuChantier(b.id, getState().game ?? { regles: REGLES_DU_JOUR })} />{b.requires.length ? <p className="petit doux">Demande d’abord : {b.requires.map((x) => BUILDING_LIST.find((y) => y.id === x)?.name ?? x).join(', ')}</p> : null}</> }));
    case 'sorts':
      return [...SPELL_LIST].sort((a, b) => a.level - b.level).map((s) => ({ clef: s.id, nom: s.name, sous: `Cercle ${s.level} · ${SPELL_SCHOOL_LABELS[s.school]}`, image: <Icon name={s.icon} size={72} />, corps: () => <div style={{ textAlign: 'center' }}><Icon name={s.icon} size={120} /><p className="ton-bleu">{s.cost} points de mana, {s.scope === 'aventure' ? 'sur la carte' : s.scope === 'combat' ? 'en combat' : 'partout'}</p><p>{s.description}</p>{(spellDef(s.id, getState().game ?? { regles: REGLES_DU_JOUR }) ?? s).effects.map((e, i) => <p key={i} className="petit doux">{effetTexte(e as never)}</p>)}</div> }));
    case 'artefacts':
      return ARTIFACT_LIST.filter(objetOuvert).map((a) => ({ clef: a.id, nom: a.name, sous: NOMS_RARETE[a.rarity] ?? a.rarity, image: <Icon name={a.icon} size={72} />, corps: () => <div style={{ textAlign: 'center' }}><Icon name={a.icon} size={120} /><p className="conte">{a.lore}</p>{a.effects.map((e, i) => <p key={i} className="ton-vert petit">{effetTexte(e as never)}</p>)}</div> }));
    case 'talents':
      return SKILL_LIST.map((k) => ({ clef: k.id, nom: k.name, sous: 'Compétence', image: <Icon name={k.icon} size={72} />, corps: () => <div style={{ textAlign: 'center' }}><Icon name={k.icon} size={120} /><p>{k.description}</p>{k.effects.map((l, i) => <p key={i} className="petit"><b className="ton-or">{k.ranks[i] ?? RANGS[i]}</b> : {l.map((e) => effetTexte(e as never)).join(', ')}</p>)}</div> }));
    default:
      return [];
  }
}

/** Celles de la partie ouverte, sinon celles du jour. */
const pages = (r: Regles): readonly [string, string, string][] => [
  PUBLIQUE ? BUT_COURT : ['banniere', 'Le but', `${r.serment ? `Tenir le pays ${r.serment.jours} jours de suite, ou abattre toutes les autres maisons. Tenir le pays, c’est tenir ${partDesCites(r.serment.partBp)}, ou ${numberWord(r.serment.avecTresorBp / 1000)} sur dix avec la Maison du Trésor. Qu’il en manque une au matin, et le compte repart de zéro.` : 'Prendre toutes les cités adverses.'} Une maison sans cité a sept jours pour en reprendre une. Passé ce délai, sa bannière sert de nappe. Dans la partie d’une soirée, on compte plutôt les conquêtes, au bout de cinq semaines.`],
  ['pas', 'Marcher', 'Chaque héros a des points de marche, rendus chaque matin. La route est rapide, la forêt et les pentes sont lentes. Cliquez une fois pour tracer, une deuxième pour partir.'],
  ['mine', 'Amasser', 'Ramassez ce qui traîne, prenez les mines, visitez les moulins. Une mine à vos couleurs rapporte chaque jour.'],
  ['marteau', 'Bâtir', 'Un seul ouvrage par cité et par jour. Les demeures donnent des troupes, l’hôtel de ville donne des écus, les murs donnent du temps.'],
  ['epee', 'Recruter', 'Les volontaires arrivent chaque lundi, le premier jour de la semaine. Un héros en visite les emmène ; sinon, ils gardent les murs.'],
  ['combat', 'Se battre', `${r.colonnesDeDepart ? 'On range d’abord ses troupes, puis elles' : 'Les troupes'} jouent par ordre d’initiative. Frapper de flanc ou de dos fait plus mal. Une troupe riposte une fois par round.${r.armeSecondaire ? ' Collé par l’ennemi, un tireur ne tire plus : il lui reste son arme secondaire, qui frappe moitié moins fort.' : ''} Un héros lance un sort par round${r.sortGratuit ? ', sans prendre le tour de personne' : ''}.${r.fuite ? (r.ranconBp ? ' Fuir coûte l’armée. Payer la rançon la sauve, si l’on perd contre un capitaine et qu’on a les écus.' : ' Fuir coûte l’armée ; se rendre coûte aussi les trésors.') : ''}`],
  ['etoile', 'Grandir', 'Chaque niveau augmente une caractéristique et laisse choisir une compétence. Les artefacts se portent dans la fiche du héros.'],
  ['tour', 'Assiéger', `${r.catapulte ? 'Votre catapulte tire une pierre par round. ' : ''}Les murs arrêtent les marcheurs, pas les créatures qui volent. On abat la porte, on fait une brèche, ou on survole en souriant.${r.pontLevis ? ' Le pont-levis, lui, ne s’abaisse que pour les troupes de la place : postez quelqu’un devant la porte, et il reste levé.' : ''}`],
  ['cloche', 'Aux remparts', 'On vous attaque pendant le tour d’un autre ? La cloche sonne, et vous menez vos troupes vous-même. En ligne aussi : votre cousin joue les siennes, vous les vôtres, chacun sur son écran. Il vous attend un peu, pas toute la nuit. Si vous tardez, vos capitaines prennent le relais, et vous rendent le commandement quand vous revenez.'],
  ...(r.assautsDesLaSemaine ? ([['bouclier', 'Tenir ses murs', 'Contre l’ordinateur, des routiers attaquent chaque semaine une de vos cités, dès la deuxième. Ils s’annoncent le lundi et frappent le mercredi, quand vous finissez votre tour. Un héros dans la place mène la défense ; sinon, la garnison se débrouille. Repoussés, ils laissent leur caisse. Vainqueurs, ils prennent un quart du trésor, mais la cité reste à vous.']] satisfies [string, string, string][]) : []),
];

export function Codex(): ReactElement {
  const [r, setR] = useState<Rayon>('regles');
  const [q, setQ] = useState('');
  const [vu, voir] = useState<Notice | null>(null);
  const l = useMemo(() => notices(r), [r]);
  const f = q.trim() ? l.filter((n) => plat(`${n.nom} ${n.sous}`).includes(plat(q))) : l;
  return (
    <Page titre="Codex du Forez">
      <Onglets liste={RAYONS} actif={r} onChange={(x) => { setR(x); setQ(''); }} />
      {r === 'regles' ? (
        <div className="choix" style={{ '--m': '320px' } as never}>
          {pages(reglesDe(getState().game ?? { regles: REGLES_DU_JOUR })).map(([ico, t, d]) => (
            <div key={t} className="tuile" style={{ display: 'flex', gap: 14, padding: 16 }}>
              <span style={{ flex: 'none' }}><Icon name={ico} size={48} /></span>
              <div>
                <h3 className="ton-or">{t}</h3>
                <p>{d}</p>
              </div>
            </div>
          ))}
        </div>
      ) : r === 'histoire' ? (
        <div className="choix" style={{ '--m': '320px' } as never}>
          {[...ANECDOTES, ANECDOTE_TREVE].map((a) => (
            <div key={a.titre} className="tuile" style={{ padding: 16 }}>
              <h3 className="ton-or">{a.titre}</h3>
              <p>{a.texte}</p>
              <p className="petit doux">
                {a.invente ? 'Inventé pour le jeu. ' : ''}Source : {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.source}</a> : a.source}
              </p>
            </div>
          ))}
        </div>
      ) : r === 'exploits' ? (
        <Exploits />
      ) : (
        <>
          <input className="champ" type="search" placeholder="Chercher…" aria-label="Chercher dans le codex" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 340, marginBottom: 14 }} />
          <div className="choix" style={{ '--m': '160px' } as never}>
            {f.map((n) => (
              <button key={`${r}:${n.clef}`} type="button" className="tuile carton" style={{ textAlign: 'center' }} onClick={() => { sonner('page'); voir(n); }}>
                {n.image}
                <h3 style={{ marginTop: 6 }}>{n.nom}</h3>
                <div className="petit doux">{n.sous}</div>
              </button>
            ))}
          </div>
          {f.length === 0 ? <p className="conte">Rien à ce nom. C’est peut-être une légende.</p> : null}
        </>
      )}
      {vu ? (
        <Fenetre titre={vu.nom} onFermer={() => voir(null)} large={520}>
          <div className="petit doux" style={{ textAlign: 'center' }}>{vu.sous}</div>
          {vu.corps()}
        </Fenetre>
      ) : null}
    </Page>
  );
}
