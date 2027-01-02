/** Les règles du jeu, racontées par Mimi : neuf images qu'on fait glisser du doigt, une idée par image. */
import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { REGLES_DU_JOUR, numberWord, regles as reglesDe, type Regles as ReglesDuMoteur } from '@auvergne/engine';
import { GRANDE_GUERRE, PUBLIQUE } from '../edition/index.js';
import { DEUX_CLANS, LE_BUT } from '../edition/textes.js';
import { navigate } from '../router.js';
import { getState } from '../state/store.js';
import { Bouton, Icon, sonner } from '../ui/bases.js';
import { imgDame, imgRonde } from './dames.js';
import { jouer, Page } from './menus.js';

const CREA = '/img/creatures/';
const BAT = '/img/batiments/';
const CARTE = '/img/carte/';

export interface Planche {
  titre: string;
  /** Une phrase, la seule à retenir. */
  idee: ReactNode;
  scene: ReactElement;
  points: readonly (readonly [icone: string, texte: ReactNode])[];
  qui: 'mimi' | 'lilette';
  mot: string;
}

const Objet = ({ src, nom, or }: { src: string; nom: string; or?: string }): ReactElement => (
  <figure>
    <img src={src} alt="" />
    <figcaption>{nom}{or ? <b>{or}</b> : null}</figcaption>
  </figure>
);

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export const partDesCites = (bp: number): string => (bp === 5000 ? 'la moitié des cités' : `${numberWord(bp / 1000)} cités sur dix`);

const PAYS_D_EN_BAS: Planche = {
  titre: 'Le Pays d’En-Bas',
  idee: <>Sous le Forez, il y a <b>un autre pays</b>. Plus riche. Et nettement moins bien fréquenté.</>,
  scene: (
    <div className="r-lieux">
      <Objet src={`${CARTE}descente.webp`} nom="Une descente" or="bien gardée" />
      <Objet src={`${CREA}bete_silure.webp`} nom="Des bêtes" or="qu’on ne voit qu’en bas" />
      <Objet src={`${CARTE}coffre.webp`} nom="Cinq grands trésors" or="un par contrée" />
      <Objet src={`${CARTE}artefact.webp`} nom="Des artefacts" or="introuvables en haut" />
      <Objet src={`${CARTE}mine.webp`} nom="Des mines" or="de matières rares" />
      <Objet src={`${CARTE}remontee.webp`} nom="Une remontée" or="toujours ouverte" />
    </div>
  ),
  points: [
    ['chevron', <>Six <b>descentes</b> sur la carte, et chacune a ses gardiens. Montez une vraie armée d’abord, puis allez-y.</>],
    ['pas', <>Les six passages <b>se rejoignent en bas</b> : on descend chez soi, on remonte chez le voisin.</>],
    ['oeil', <>Les boutons <b>En-Bas</b> et <b>En-Haut</b> montrent l’autre pays sans bouger personne.</>],
  ],
  qui: 'lilette',
  mot: 'Prends une lampe. Et si on te demande de danser, tu dis oui.',
};

/** Une partie garde ses règles toute sa vie : ces pages disent celles de la partie ouverte, sinon celles du jour. */
const planches = (r: ReglesDuMoteur, enBas: boolean): readonly Planche[] => [
  ...(PUBLIQUE ? [LE_BUT, DEUX_CLANS] : [{
    titre: 'Le but du jeu',
    idee: r.serment ? <>Prenez les cités des autres : qui tient <b>le pays</b> pendant {r.serment.jours} jours l’emporte.</> : <>Soyez la <b>dernière bannière debout</b> : prenez toutes les cités des autres.</>,
    scene: (
      <div className="r-but">
        <img className="fort" src={`${BAT}granit-capitole.webp`} alt="" />
        <span className="r-epees"><Icon name="combat" size={64} /></span>
        <img className="fort" src={`${BAT}ermitage-capitole.webp`} alt="" />
      </div>
    ),
    points: [
      ['banniere', <>Vous menez un clan. Les autres clans sont menés par l’ordinateur, ou par vos cousins.</>],
      ...(r.serment ? ([['competence_seigneurie', <>Tenir le pays, c’est tenir <b>{partDesCites(r.serment.partBp)}</b>, ou {numberWord(r.serment.avecTresorBp / 1000)} sur dix avec la <b>Maison du Trésor</b>. Tout le monde est prévenu : une cité reprise et gardée jusqu’au matin, et le compte repart.</>]] as Planche['points'][number][]) : []),
      ['sablier', <>Un clan sans cité a <b>sept jours</b> pour en reprendre une (trois dans une soirée). Après, il est éliminé.</>],
      ['cloche', <>Dans la partie d’<b>une soirée</b>, on s’arrête au bout de cinq semaines, et le <b>meilleur conquérant</b> l’emporte.</>],
      ['competence_seigneurie', <>Pendant la partie, touchez <b>la couronne</b> : elle rappelle le but et dit où en est chaque clan.</>],
    ],
    qui: 'mimi',
    mot: r.serment ? 'Prendre le comté, c’est une chose. Le garder quinze jours, c’en est une autre.' : 'Le dernier debout hérite du comté. Et de la vaisselle.',
  } satisfies Planche,
  {
    titre: 'Trois clans, trois caractères',
    idee: <>Chaque clan a sa cité, ses créatures et <b>un tour bien à lui</b>.</>,
    scene: (
      <div className="r-but r-trois">
        {(['granit', 'fades', 'ermitage'] as const).map((f) => <img key={f} className="fort" src={`${BAT}${f}-capitole.webp`} alt="" />)}
      </div>
    ),
    points: [
      ['bouclier', <>La <b>Châtellenie de Granit</b> tient la ligne : deux troupes côte à côte se protègent et ripostent plus fort.</>],
      ['oeil', <>L’<b>Ermitage des Bois Noirs</b> lit le terrain : la forêt le cache, la source rend du mana, la pluie l’arrange.</>],
      ['goutte', <>La <b>Cour des Fades</b> se dédouble : le premier coup reçu ne touche qu’un reflet et fait moitié moins mal. Ensuite, elle est fragile.</>],
    ],
    qui: 'lilette',
    mot: 'Les Fades disent que le comté leur a été emprunté. Elles ont gardé le reçu.',
  } satisfies Planche]),
  {
    titre: 'Des héros et des cités',
    idee: <>Vous commencez avec <b>un héros</b> et <b>une cité</b>. Vous pouvez en avoir plusieurs.</>,
    scene: (
      <div className="r-duo">
        <Objet src="/img/portraits/thibaut.webp" nom="Le héros" or="il voyage et se bat" />
        <Icon name="chevron" size={40} />
        <Objet src={`${BAT}chateau.webp`} nom="La cité" or="elle bâtit et recrute" />
      </div>
    ),
    points: [
      ['pas', <>Le héros traverse la carte avec son armée. D’autres héros s’engagent à la <b>taverne</b>.</>],
      ['marteau', <>La cité donne de l’or et des troupes. Celles que vous prenez aux autres travaillent pour vous.</>],
    ],
    qui: 'mimi',
    mot: 'Un seul héros qui fait tout ? J’en ai connu. Ils dorment debout.',
  },
  {
    titre: 'Chacun son tour',
    idee: <>Un tour, c’est <b>un jour</b>. Faites tout ce que vous voulez, puis passez la main.</>,
    scene: (
      <ol className="r-tour">
        {([['pas', 'Marcher'], ['coffre', 'Ramasser'], ['marteau', 'Bâtir'], ['epee', 'Recruter'], ['sablier', 'Finir le jour']] as const).map(([ico, t], i) => (
          <li key={t} style={{ animationDelay: `${i * 0.18}s` }}><Icon name={ico} size={44} /><b>{t}</b></li>
        ))}
      </ol>
    ),
    points: [
      ['pas', <>Chaque héros a des <b>points de marche</b>, rendus chaque matin. La route va plus vite que la forêt.</>],
      ['marteau', <><b>Un seul bâtiment</b> par cité et par jour. Le reste, autant que votre bourse le permet.</>],
      ['cloche', <>On vous attaque ? La cloche sonne : <b>défendez-vous</b>, ou laissez faire vos capitaines. En ligne, contre l’ordinateur, ils s’en chargent seuls.</>],
    ],
    qui: 'mimi',
    mot: 'On joue chacun son tour. Et on ne regarde pas dans l’assiette des autres.',
  },
  {
    titre: 'L’or le matin, les troupes le lundi',
    idee: <>L’or tombe <b>chaque jour</b>. Les nouvelles créatures arrivent <b>chaque lundi</b>.</>,
    scene: (
      <ol className="r-semaine">
        {JOURS.map((j, i) => (
          <li key={j} className={i === 0 ? 'lundi' : ''} style={{ animationDelay: `${i * 0.12}s` }}>
            <b>{j}</b>
            {i === 0 ? <span>{['granit_t6', 'granit_t3', 'granit_t2'].map((c) => <img key={c} src={`${CREA}${c}.webp`} alt="" />)}</span> : <i />}
            <img className="sou" src={`${CARTE}ressource-ecus.webp`} alt="" />
          </li>
        ))}
      </ol>
    ),
    points: [
      ['epee', <>Le lundi, passez à la cité : les demeures se sont <b>repeuplées</b>. Recrutez, puis donnez les troupes à un héros.</>],
      ['marteau', <>Une demeure neuve livre <b>aussitôt</b> ses premières troupes, puis d’autres chaque lundi.</>],
    ],
    qui: 'mimi',
    mot: 'Le lundi, tout le monde est frais. Le mardi, on en reparle.',
  },
  {
    titre: 'Traverser la carte',
    idee: <>Tout ce qui se voit se visite. <b>Plus on explore, plus on est riche.</b></>,
    scene: (
      <div className="r-lieux">
        <Objet src={`${CARTE}mine.webp`} nom="Une mine" or="rapporte chaque jour" />
        <Objet src={`${CARTE}coffre.webp`} nom="Un coffre" or="or ou expérience" />
        <Objet src={`${CARTE}artefact.webp`} nom="Un artefact" or="à porter" />
        <Objet src={`${CARTE}sanctuaire.webp`} nom="Un sanctuaire" or="un sort" />
        <Objet src={`${CARTE}ecole.webp`} nom="Une école" or="un héros plus fort" />
        <Objet src="/img/decor/rocher-3.webp" nom="Une quête" or="un gros lot" />
      </div>
    ),
    points: [
      ['mine', <>Une mine prise porte vos couleurs. Un adversaire peut vous la reprendre : passez la voir.</>],
      ['epee', <>{r.gardes ? <>Les gardes se renforcent <b>chaque lundi</b> : n’attendez pas trop. </> : null}{r.aguets ? <>Un <b>cercle rouge</b> ? Cette troupe est plus forte que la vôtre : à un pas d’elle, elle attaque. </> : null}Une troupe barre un passage ? On la <b>force</b>, ou on fait <b>le tour</b>.</>],
      ['parchemin', <>Percez les <b>Trois Rochers</b>, trouvez le <b>trésor de Cervières</b>, et passez saluer Mimi au Lac.</>],
    ],
    qui: 'mimi',
    mot: 'Si tu passes par le Lac, tu t’arrêtes. Ce n’est pas une question.',
  },
  ...(enBas ? [PAYS_D_EN_BAS] : []),
  {
    titre: 'Se battre',
    idee: <>Les gardiens protègent ce qui vaut cher. <b>Plus ils sont gros, plus c’est beau derrière.</b></>,
    scene: (
      <div className="r-duel">
        <img src={`${CREA}granit_t6_up.webp`} alt="" />
        <img src={`${CREA}granit_t3_up.webp`} alt="" />
        <Icon name="combat" size={52} />
        <img src={`${CREA}ermitage_t3_up.webp`} alt="" />
        <img src={`${CREA}ermitage_t6_up.webp`} alt="" />
      </div>
    ),
    points: [
      ...(r.colonnesDeDepart ? [['pas', <>Avant le premier coup, <b>rangez vos troupes</b> dans les cases claires. La Tactique en ouvre davantage.</>] as const] : []),
      ['combat', <>Les troupes jouent chacune leur tour. Frapper <b>de flanc ou de dos</b> fait plus mal.{r.armeSecondaire ? <> Un tireur <b>collé par l’ennemi</b> ne peut plus tirer.</> : null}</>],
      ['banniere', r.ranconBp ? <>Ça tourne mal ? <b>Fuir</b> laisse l’armée et sauve les trésors. Contre un capitaine, <b>payer la rançon</b> sauve aussi l’armée.</> : r.fuite ? <>Ça tourne mal ? <b>Fuir</b> laisse l’armée et sauve les trésors. <b>Se rendre</b> laisse tout.</> : <>Ça tourne mal ? On peut <b>se rendre</b>, mais on laisse l’armée et les trésors.</>],
      ['vitesse', <>Avant de partir, le jeu dit si le combat est <b>facile ou dangereux</b>. Vous pouvez aussi le laisser se jouer tout seul.</>],
    ],
    qui: 'mimi',
    mot: 'On vise, on tape, et après on se serre la main.',
  },
  {
    titre: 'Prendre une cité',
    idee: r.catapulte ? <>Votre <b>catapulte</b> tire toute seule, une pierre par round. Ouvrez une <b>brèche</b>, et entrez.</> : <>Un mur se bat à la main. Abattez la <b>porte</b> ou un pan de mur, et entrez.</>,
    scene: (
      <div className="r-but">
        <img className="fort" src={`${CREA}granit_t5_up.webp`} alt="" />
        <span className="r-epees"><Icon name="marteau" size={64} /></span>
        <img className="fort" src={`${BAT}tours.webp`} alt="" />
      </div>
    ),
    points: [
      ...(r.catapulte ? [['oeil', <>Un héros qui connaît la <b>Balistique</b> choisit sa cible : un mur, une tour, ou la porte.</>] as const] : []),
      ['tour', <>Les <b>tours</b> tirent à chaque round. Moins on traîne dans le pré, mieux on se porte.</>],
      ['epee', <>Une troupe au pied du mur peut le frapper. Celles qui <b>volent</b> passent par-dessus.</>],
      ...(r.pontLevis ? [['bouclier', <>Chez vous, le <b>pont-levis</b> s’abaisse pour vos troupes et se relève derrière elles. L’ennemi, lui, doit casser. Mais s’il se plante devant la porte, plus personne ne sort.</>] as const] : [['bouclier', <>Chez vous, c’est pareil dans l’autre sens : des murs, des tours, et <b>quelqu’un derrière</b>.</>] as const]),
    ],
    qui: 'mimi',
    mot: 'On frappe avant d’entrer. Vous, vous frappez beaucoup.',
  },
  {
    titre: 'Grandir, et la magie',
    idee: <>Chaque victoire fait <b>monter le héros</b>. Il apprend des talents, porte des artefacts, lance des sorts.</>,
    scene: (
      <div className="r-magie">
        <img className="dame" src={imgDame('lilette')} alt="Lilette" />
        {(['feu', 'etoile', 'goutte'] as const).map((n, i) => <span key={n} style={{ animationDelay: `${i * 0.5}s` }}><Icon name={n} size={52} /></span>)}
      </div>
    ),
    points: [
      ['etoile', <>À chaque niveau, vous choisissez <b>une compétence</b>. Elle reste pour toute la partie.</>],
      ['livre', <>La <b>guilde</b> de la cité enseigne les sorts : éclairs, brasiers, brumes. En bataille, <b>un sort par round</b>{r.sortGratuit ? ', en plus du tour de vos troupes' : ', qui prend le tour de la troupe'}.</>],
    ],
    qui: 'lilette',
    mot: 'Va me voir à Chabreloche. Apporte du sel. Je t’apprendrai où chercher.',
  },
];

export function Regles(): ReactElement {
  const bande = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const pages = useMemo(() => {
    const { game, world } = getState();
    return planches(reglesDe(game ?? { regles: REGLES_DU_JOUR }), GRANDE_GUERRE && (!game || Boolean(world?.dessous)));
  }, []);
  const n = pages.length;
  const aller = (k: number): void => {
    const b = bande.current;
    if (!b || k < 0 || k >= n) return;
    sonner('page');
    b.scrollTo({ left: k * b.clientWidth, behavior: document.documentElement.dataset['animations'] === 'reduites' ? 'auto' : 'smooth' });
  };
  useEffect(() => {
    const t = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight' || e.key === ' ') aller(i + 1);
      else if (e.key === 'ArrowLeft') aller(i - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  });
  return (
    <Page
      titre="Les règles, par Mimi"
      retour={() => navigate({ name: 'accueil' })}
      pied={
        <>
          <Bouton genre="nu" inactif={i === 0} onClick={() => aller(i - 1)}>Avant</Bouton>
          <span className="r-points" role="tablist" aria-label="Les règles">
            {pages.map((p, k) => <button key={p.titre} type="button" role="tab" aria-selected={k === i} aria-label={p.titre} onClick={() => aller(k)} />)}
          </span>
          {i < n - 1 ? <Bouton id="regle-suivante" genre="or" onClick={() => aller(i + 1)}>Suite</Bouton> : <Bouton id="regles-jouer" genre="or" icone="banniere" onClick={() => jouer(1)}>Jouer&nbsp;!</Bouton>}
        </>
      }
    >
      <div className="regles" ref={bande} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {pages.map((p, k) => (
          <article key={p.titre} className={`regle${k === i ? ' la' : ''}`} aria-hidden={k !== i}>
            <div className="r-scene">{p.scene}</div>
            <div className="r-mots">
              <h3><small>{k + 1}</small>{p.titre}</h3>
              <p className="r-idee">{p.idee}</p>
              <ul>{p.points.map(([ico, t], j) => <li key={j}><Icon name={ico} size={34} /><span>{t}</span></li>)}</ul>
              <p className="r-dit"><img className={`medaillon ${p.qui}`} src={imgRonde(p.qui)} alt={p.qui === 'mimi' ? 'Mimi' : 'Lilette'} /><span className="conte">«&nbsp;{p.mot}&nbsp;»</span></p>
            </div>
          </article>
        ))}
      </div>
    </Page>
  );
}
