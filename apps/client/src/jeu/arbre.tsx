/** L'arbre des créatures : du plus petit au plus gros, ce qu'elles deviennent, ce qu'il faut bâtir. On recrute dans la branche. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { BUILDINGS, CREATURES, HEROES } from '@auvergne/content';
import { creatureDef } from '@auvergne/engine';
import type { BuildingId, CreatureId, GameState, Resources, TownState } from '@auvergne/engine';
import { arbreDe, ecarts, environ, gainEnBref, valeurs, type Branche, type Etat, type Ouvrage, type Valeur } from '../logique/arbre.js';
import { destinataireRecrues, offresAmelioration, offresRecrues, panierRecrues, type OffreAmelioration, type OffreRecrue } from '../screens/cite-offres.js';
import { dispatch } from '../state/store.js';
import { Bouton, bulle, cacherBulle, Cout, Creature, Curseur, Fenetre, FicheCreature, Icon, imgCreature, sonner, style } from '../ui/bases.js';
import { useTelephone } from '../ui/magasin.js';
import { imgBatiment } from './cite.js';
import { regie } from './regie.js';

/** Les recrues suivent le héros présent ; s'il n'a plus de place dans ses rangs, elles gardent les murs. */
function lever(t: TownState, creature: CreatureId, count: number): void {
  const vers = destinataireRecrues(t);
  const ordre = { type: 'RecruitCreatures', town: t.uid, creature, count } as const;
  if (!vers || !dispatch({ ...ordre, toHero: vers }).ok) dispatch(ordre);
}
export const leverTout = (t: TownState): void => {
  const g = regie().jeu();
  const ville = g?.towns[t.uid];
  if (!g || !ville) return;
  for (const x of panierRecrues(g, ville).leves) lever(ville, x.id, x.compte);
};

const fois = (cout: Partial<Resources>, n: number): Partial<Resources> => Object.fromEntries(Object.entries(cout).map(([c, v]) => [c, (v ?? 0) * n]));

interface Outils {
  g: GameState;
  t: TownState;
  main: boolean;
  avoir: Resources | undefined;
  valeurs: Map<CreatureId, Valeur>;
  /** « Manant » : la mesure de tous les autres */
  etalon: CreatureId;
  batir: (id: BuildingId) => void;
  /** `depuis` : la demeure de la branche, où l'on reviendra */
  voir: (id: BuildingId, depuis: BuildingId) => void;
}

/** Une créature et ce qu'elle vaut, sans un mot de jargon. */
function Carte({ o, id, compte, eteinte, choisie, choisir }: { o: Outils; id: CreatureId; compte: number; eteinte: boolean; choisie?: boolean; choisir?: () => void }): ReactElement {
  const d = creatureDef(id, o.g);
  const v = o.valeurs.get(id)!;
  const m = CREATURES[o.etalon]!;
  return (
    <div className={`arbre-carte${eteinte ? ' eteinte' : ''}${choisie ? ' choisie' : ''}`}>
      <Creature pile={{ creature: id, count: Math.max(1, compte) }} classe={compte ? '' : 'flou'} onClick={choisir} aide={<FicheCreature id={id} />} />
      <div className="dit">
        <h4>{d.name}</h4>
        <span className="force" title="Sa force, à côté des autres" style={style({ '--k': `${v.part * 100}%` })}><i /></span>
        <small className="vaut">
          <span className="doux">{id === o.etalon ? 'La mesure des autres' : <>vaut <b>{environ(v.autant)}</b> {v.autant >= 2 ? m.namePlural : m.name}</>}</span>
          {d.shooter ? <em>tire</em> : null}
          {d.flying ? <em>vole</em> : null}
          {d.size === 2 ? <em>grand</em> : null}
        </small>
        <div className="traits">
          <span title="Vie"><Icon name="coeur" size={15} />{d.hp}</span>
          <span title="Dégâts"><Icon name="epee" size={15} />{d.dmgMin}–{d.dmgMax}</span>
          <span title="Vitesse"><Icon name="pas" size={15} />{d.speed}</span>
        </div>
      </div>
    </div>
  );
}

const MANQUE: Record<Exclude<Etat, 'debout'>, string> = { pret: 'À votre portée.', cher: 'La bourse est trop légère.', demain: 'Un seul ouvrage par jour : demain.', apres: '' };

/** Le marteau : il bâtit quand c'est possible, sinon il mène au premier ouvrage qui manque. */
function Marteau({ o, b, x, id, second, children }: { o: Outils; b: Branche; x: Ouvrage; id: string; /** une amélioration ne brille pas autant qu'une demeure neuve */ second?: boolean; children: ReactNode }): ReactElement {
  const pret = x.etat === 'pret';
  const but = x.avant[0] ?? x.id;
  return (
    <Bouton id={id} taille="mini" genre={pret && !second ? 'or' : ''} icone="marteau" classe={`marteau${pret ? ' pret' : ''}`} inactif={!o.main} son={pret ? 'construction' : 'page'} aide={<><strong>{x.nom}</strong>{x.avant.length ? `Encore ${x.avant.length > 1 ? `${x.avant.length} ouvrages` : 'un ouvrage'} avant : ${x.avant.map((i) => BUILDINGS[i]?.name).join(', ')}.` : x.etat === 'debout' ? '' : MANQUE[x.etat]}</>} onClick={() => (pret ? o.batir(x.id) : o.voir(but, b.demeure.id))}>
      {children}
    </Bouton>
  );
}

/** Ce que l'évolution change, et ce qu'il faut pour l'avoir. */
function Fleche({ o, b, am }: { o: Outils; b: Branche; am: OffreAmelioration | undefined }): ReactElement {
  const gain = useMemo(() => ecarts(b.base, b.evoluee, o.g), [b.base, b.evoluee, o.g]);
  const x = b.amelioration;
  const promus = am ? am.abordables || am.presentes : 0;
  return (
    <div className={`arbre-fleche${x.etat === 'debout' ? ' vive' : ''}`}>
      <p className="ton-vert" {...bulle(<><strong>{CREATURES[b.evoluee]?.name}</strong>{gain.map((e) => <div key={e.texte} className="petit">{e.texte}</div>)}</>)}>{gainEnBref(gain).replace(/(\d|«) /g, '$1\u00a0').replace(/ (?=»)/g, '\u00a0')}</p>
      <i className="trait" aria-hidden="true" />
      {b.demeure.etat !== 'debout' ? null : x.etat !== 'debout' ? (
        <Marteau o={o} b={b} x={x} id={`ameliorer-${b.rang}`} second>
          {x.avant[0] ? <>D’abord : {BUILDINGS[x.avant[0]]?.name}</> : <span className="deux-lignes">Améliorer<Cout cout={x.cout} avoir={o.avoir} /></span>}
        </Marteau>
      ) : am ? (
        <Bouton taille="mini" genre="or" classe="promouvoir" inactif={!o.main ? true : am.abordables ? false : 'La bourse est trop légère.'} aide={<><strong>Monter en grade</strong>{promus > 1 ? `Vos ${promus} ${am.nomDe} deviennent des ${am.nomVers}.` : `Votre ${CREATURES[b.base]?.name} devient ${CREATURES[b.evoluee]?.name}.`}</>} onClick={() => { if (dispatch({ type: 'UpgradeCreatures', town: o.t.uid, from: am.de, count: am.abordables }).ok) sonner('niveau'); }}>
          <span className="deux-lignes">Promouvoir {promus}<Cout cout={fois(am.coutUnitaire, promus)} avoir={o.avoir} /></span>
        </Bouton>
      ) : (
        <small className="ton-or">Demeure améliorée</small>
      )}
    </div>
  );
}

/** Une branche ouverte : la demeure, la créature, son évolution, et le geste qui va avec. */
function Rameau({ o, b, r, am }: { o: Outils; b: Branche; r: OffreRecrue | undefined; am: OffreAmelioration | undefined }): ReactElement {
  const [n, setN] = useState<number | null>(null);
  /** on veut les recrues sans la promotion */
  const [simple, setSimple] = useState(false);
  const d = b.demeure;
  const s = r?.simple && simple ? r.simple : r;
  const max = r && s ? Math.min(r.disponibles, s.abordables) : 0;
  const k = Math.min(max, n ?? max);
  const deux = Boolean(r?.simple && r.disponibles);
  const compte = (id: CreatureId): number => (r && s?.id === id ? r.disponibles : 0);
  const recruter = (): void => {
    if (s) lever(o.t, s.id, k);
    setN(null);
  };
  return (
    <div className="arbre-rameau">
      <div className="arbre-demeure" {...bulle(<><strong>{d.nom}</strong>{d.etat === 'debout' ? 'Debout' : 'À bâtir'}. Chaque lundi, {b.semaine} {b.semaine > 1 ? CREATURES[b.base]?.namePlural : CREATURES[b.base]?.name} de plus.</>)}>
        <img src={imgBatiment(b.amelioration.etat === 'debout' ? b.amelioration.id : d.id)} alt="" className={d.etat === 'debout' ? '' : 'eteinte'} />
        <span>
          <b>{b.amelioration.etat === 'debout' ? b.amelioration.nom : d.nom}</b>
          <small className="doux">{b.semaine} chaque lundi</small>
        </span>
      </div>
      <Carte o={o} id={b.base} compte={compte(b.base)} eteinte={d.etat !== 'debout'} choisie={deux && simple} choisir={deux ? () => setSimple(true) : undefined} />
      <Fleche o={o} b={b} am={am} />
      <Carte o={o} id={b.evoluee} compte={compte(b.evoluee)} eteinte={b.amelioration.etat !== 'debout'} choisie={deux && !simple} choisir={deux ? () => setSimple(false) : undefined} />
      <div className="arbre-agir" data-recrue={s?.id} onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && o.main && k) { e.preventDefault(); e.stopPropagation(); recruter(); } }}>
        {d.etat !== 'debout' ? (
          <div className={d.avant[0] ? 'a-venir' : 'chantier'}>
            <small className={d.etat === 'pret' ? 'ton-or' : 'doux'}>{d.avant[0] ? <>D’abord : <b>{BUILDINGS[d.avant[0]]?.name}</b></> : MANQUE[d.etat]}</small>
            <span className="prix">{d.avant[0] ? <small className="doux">Puis :</small> : null}<Cout cout={d.cout} avoir={o.avoir} /></span>
            <Marteau o={o} b={b} x={d} id={`batir-rang-${b.rang}`}>{d.avant[0] ? 'Y aller' : d.etat === 'pret' ? 'Bâtir la demeure' : 'Voir la demeure'}</Marteau>
          </div>
        ) : r && s && max > 0 ? (
          <>
            <div className="combien">
              <span><b>{r.disponibles}</b> {r.disponibles > 1 ? 'disponibles' : 'disponible'}</span>
              {deux ? (
                <label className="petit doux grade">
                  <input type="checkbox" checked={!simple} onChange={() => setSimple(!simple)} /> Déjà montés en grade
                </label>
              ) : null}
            </div>
            <Curseur nom={`Nombre de ${s.nomPluriel}`} min={0} max={max} valeur={k} onChange={setN} />
            <div className="payer-la">
              <span>
                <Cout cout={fois(s.coutUnitaire, k || 1)} avoir={o.avoir} />
                {k > 1 || max < r.disponibles ? <small className="doux arbre-piece"><Cout cout={s.coutUnitaire} /> pièce{max < r.disponibles ? ` · ${max} au plus` : ''}</small> : null}
              </span>
              <Bouton taille="mini" genre="or" inactif={!o.main || k === 0} onClick={recruter}>
                Recruter {k}
              </Bouton>
            </div>
          </>
        ) : (
          <>
            <small className="doux">{r?.disponibles ? `${r.disponibles} ${r.disponibles > 1 ? 'disponibles' : 'disponible'}, mais la bourse est trop légère.` : `Plus personne avant lundi : il en viendra ${b.semaine}.`}</small>
            {deux ? (
              <label className="petit doux grade">
                <input type="checkbox" checked={!simple} onChange={() => setSimple(!simple)} /> Déjà montés en grade
              </label>
            ) : null}
            {s ? <small className="doux arbre-piece"><Cout cout={s.coutUnitaire} avoir={o.avoir} /> pièce</small> : null}
          </>
        )}
      </div>
    </div>
  );
}

/** Au téléphone, une branche repliée : qui, combien elle vaut, et ce qui attend. */
function Tige({ o, b, r, ouverte, ouvrir }: { o: Outils; b: Branche; r: OffreRecrue | undefined; ouverte: boolean; ouvrir: () => void }): ReactElement {
  const debout = b.demeure.etat === 'debout';
  const mieux = b.amelioration.etat === 'debout';
  return (
    <button type="button" className="arbre-tige" aria-expanded={ouverte} aria-label={`Rang ${b.rang}, ${CREATURES[b.base]?.namePlural}`} onClick={() => { cacherBulle(); sonner('clic'); ouvrir(); }}>
      <span className="sceau-rang">{b.rang}</span>
      <img src={imgCreature(b.base)} alt="" className={debout ? '' : 'eteinte'} />
      <i className={`trait${mieux ? ' vif' : ''}`} aria-hidden="true" />
      <img src={imgCreature(b.evoluee)} alt="" className={mieux ? '' : 'eteinte'} />
      <span className="nom">
        <b>{CREATURES[mieux ? b.evoluee : b.base]?.name}</b>
        <span className="force" style={style({ '--k': `${o.valeurs.get(mieux ? b.evoluee : b.base)!.part * 100}%` })}><i /></span>
      </span>
      {debout ? r?.disponibles ? <span className="attend"><Icon name="epee" size={16} />{r.disponibles}</span> : <span className="attend rien">lundi</span> : <span className={`attend marteau ${b.demeure.etat}`}><Icon name="marteau" size={20} /></span>}
    </button>
  );
}

export function Arbre({ g, t, main, accent, fermer, batir, voir }: { g: GameState; t: TownState; main: boolean; accent: string | null; fermer: () => void; batir: (id: BuildingId) => void; voir: (id: BuildingId, depuis: BuildingId) => void }): ReactElement {
  const tel = useTelephone();
  const l = useMemo(() => arbreDe(g, t), [g, t]);
  const recrues = offresRecrues(g, t);
  const am = offresAmelioration(g, t);
  const panier = panierRecrues(g, t);
  const vers = destinataireRecrues(t);
  const heros = vers ? g.heroes[vers] : undefined;
  const complet = heros && heros.army.filter(Boolean).length > 6 && recrues.some((x) => x.disponibles && !heros.army.some((s) => s?.creature === x.id));
  const recrueDe = (b: Branche): OffreRecrue | undefined => recrues.find((x) => x.id === b.base || x.id === b.evoluee);
  const vise = accent ? l.find((b) => [b.demeure.id, b.amelioration.id, b.base, b.evoluee].includes(accent))?.rang : undefined;
  const [ouvert, ouvrir] = useState<number | null>(
    () => vise ?? l.find((b) => { const r = recrueDe(b); return r && Math.min(r.disponibles, r.abordables) > 0; })?.rang ?? l.find((b) => b.demeure.etat === 'pret')?.rang ?? l.find((b) => b.demeure.etat !== 'debout')?.rang ?? 1,
  );
  const boite = useRef<HTMLDivElement>(null);
  /* la branche ouverte se montre en entier, la cité touchée aussi */
  useEffect(() => {
    const e = boite.current?.querySelector(`[data-rang="${tel ? ouvert : vise ?? 1}"]`);
    (e?.querySelector('.arbre-rameau') ?? e)?.scrollIntoView({ block: 'nearest' });
  }, [tel, ouvert, vise]);
  const o: Outils = { g, t, main, avoir: t.owner ? g.players[t.owner]?.resources : undefined, valeurs: useMemo(() => valeurs(l, g), [l, g]), etalon: l[0]!.base, batir, voir };
  return (
    <Fenetre
      titre={<>Lever des troupes<span className="ou"> à {t.name}</span><small className="arbre-aide"><span className="debout">En bas les petits, en haut les gros.</span><span className="couche">À gauche les petits, à droite les gros.</span> <Icon name="chevron" size={15} /> l’évolution, <Icon name="marteau" size={15} /> à bâtir.</small></>}
      icone={<Icon name="epee" size={34} />}
      onFermer={fermer}
      large={1330}
      pied={
        <>
          <span className="petit doux" style={{ marginRight: 'auto' }}>
            {g.activePlayer !== t.owner ? 'Pas votre tour : on regarde seulement.' : !recrues.length ? 'Aucune demeure debout. Les volontaires dorment à la belle étoile, et ils râlent.' : !recrues.some((x) => x.disponibles) ? 'Plus personne à recruter avant lundi.' : !heros ? 'Elles rejoindront la garnison.' : complet ? `${HEROES[heros.def]?.name} est au complet : la garnison prendra le reste.` : `Elles rejoindront ${HEROES[heros.def]?.name}.`}
          </span>
          {recrues.length ? (
            <>
              {panier.leves.length ? <Cout cout={panier.cout} /> : null}
              <Bouton id="tout-recruter" genre="or" icone="epee" inactif={!main || !panier.leves.length} onClick={() => leverTout(t)}>
                Tout recruter
              </Bouton>
            </>
          ) : null}
        </>
      }
    >
      <div className="arbre" ref={boite}>
        {[...l].reverse().map((b) => {
          const r = recrueDe(b);
          const ouverte = !tel || ouvert === b.rang;
          return (
            <section key={b.rang} className={`arbre-rang ${b.demeure.etat}${vise === b.rang ? ' arbre-vise' : ''}${ouverte ? ' ouverte' : ''}`} data-rang={b.rang} style={{ '--r': b.rang } as CSSProperties}>
              {tel ? <Tige o={o} b={b} r={r} ouverte={ouverte} ouvrir={() => ouvrir(ouverte ? null : b.rang)} /> : <span className="arbre-tronc"><span className="sceau-rang">{b.rang}</span></span>}
              {ouverte ? <Rameau o={o} b={b} r={r} am={am.find((x) => x.de === b.base)} /> : null}
            </section>
          );
        })}
      </div>
    </Fenetre>
  );
}
