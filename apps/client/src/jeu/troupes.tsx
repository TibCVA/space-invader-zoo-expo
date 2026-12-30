/**
 * Les troupes de deux armées face à face : un clic, et la troupe change de camp. « Ranger » donne
 * l'autre geste, le seul quand il n'y a qu'une armée : un clic pour prendre, un clic pour poser, et diviser.
 */
import { useState, type ReactElement, type ReactNode } from 'react';
import { CREATURES, HEROES } from '@auvergne/content';
import type { ArmyStack, GameState } from '@auvergne/engine';
import { bornerEmport, echangeDePiles, passerEnFace, toutConfier, type PileDesignee, type RangeeDArmee } from '../screens/heros-actions.js';
import { dispatch, poserNotice } from '../state/store.js';
import { Bouton, Creature, Curseur, Fenetre, FicheCreature, Icon, sonner } from '../ui/bases.js';

const meme = (a: PileDesignee | null, b: PileDesignee): boolean => Boolean(a && a.slot === b.slot && a.ref.uid === b.ref.uid && a.ref.kind === b.ref.kind);

export function Troupes({ g, rangees, tetes, verrou }: { g: GameState; rangees: readonly RangeeDArmee[]; tetes?: readonly ReactNode[]; verrou?: boolean }): ReactElement {
  const [pris, prendre] = useState<PileDesignee | null>(null);
  const [division, diviser] = useState<{ de: PileDesignee; vers: PileDesignee; pile: ArmyStack } | null>(null);
  const [mode, setMode] = useState<'deplacer' | 'diviser'>('deplacer');
  const [rangement, ranger] = useState(false);
  const [arrivee, arriver] = useState<{ uid: string; slot: number; n: number } | null>(null);
  const deux = rangees.length === 2 && !verrou;
  const direct = deux && !rangement;
  const pileDe = (p: PileDesignee): ArmyStack | null => rangees.find((r) => r.ref.uid === p.ref.uid && r.ref.kind === p.ref.kind)?.piles[p.slot] ?? null;

  const poser = (de: PileDesignee, vers: PileDesignee, n?: number): void => {
    const e = echangeDePiles(rangees, de, vers, n);
    prendre(null);
    setMode('deplacer');
    if (e.quoi === 'refus') poserNotice(e.raison);
    else if (e.quoi === 'commande') {
      if (e.videLeHeros) return poserNotice('Un héros ne marche pas seul : laissez-lui au moins une troupe.');
      if (dispatch(e.commande).ok) sonner('recrutement');
    }
  };
  const passer = (de: number, slot: number): void => {
    const e = passerEnFace(rangees, de, 1 - de, slot);
    if (e.quoi === 'refus') poserNotice(e.raison);
    else if (e.quoi === 'commande' && dispatch(e.commande).ok) {
      sonner('recrutement');
      arriver((x) => ({ uid: rangees[1 - de]!.ref.uid, slot: e.place ?? 0, n: (x?.n ?? 0) + 1 }));
    }
  };
  const cliquer = (p: PileDesignee, rangee: number): void => {
    if (verrou) return;
    if (direct) return passer(rangee, p.slot);
    const pile = pileDe(p);
    if (!pris) {
      if (pile) {
        sonner('clic');
        prendre(p);
      }
      return;
    }
    if (meme(pris, p)) return prendre(null);
    const source = pileDe(pris);
    if (mode === 'diviser' && source && source.count > 1 && (!pile || pile.creature === source.creature)) diviser({ de: pris, vers: p, pile: source });
    else poser(pris, p);
  };
  const source = pris ? pileDe(pris) : null;
  const nomDe = (i: number): string => {
    const r = rangees[i]!.ref;
    return r.kind === 'hero' ? (HEROES[g.heroes[r.uid]?.def ?? '']?.name ?? 'ce héros') : 'la garnison';
  };
  const confier = (de: number, vers: number): void => {
    let n = 0;
    for (const c of toutConfier(rangees, de, vers)) if (dispatch(c).ok) n += 1;
    if (n) sonner('recrutement');
    prendre(null);
  };
  return (
    <div className="garnisons-corps" style={{ display: 'grid', gap: 7 }}>
      {rangees.map((r, i) => (
        <div className="ligne" key={`${r.ref.kind}${r.ref.uid}`} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          {tetes?.[i] ?? null}
          <div className="armee">
            {Array.from({ length: 7 }, (_, k) => {
              const p = { ref: r.ref, slot: k };
              const pile = r.piles[k] ?? null;
              const neuve = arrivee && arrivee.slot === k && arrivee.uid === r.ref.uid ? arrivee.n : 0;
              return (
                <Creature
                  key={`${k}.${neuve}`}
                  pile={pile}
                  choisi={meme(pris, p)}
                  classe={neuve ? 'arrivee' : ''}
                  onClick={() => cliquer(p, i)}
                  aide={pile ? <><FicheCreature id={pile.creature} compte={pile.count} />{direct ? <div className="petit ton-or">Un clic : elle passe à {nomDe(1 - i)}.</div> : null}</> : pris ? 'Poser ici' : `${r.titre} : place libre`}
                />
              );
            })}
          </div>
        </div>
      ))}
      {deux && !source ? (
        <div className="aide-troupes">
          {direct ? (
            [[0, 1], [1, 0]].map(([de, vers]) => (
              <Bouton key={de} taille="mini" inactif={toutConfier(rangees, de!, vers!).length ? false : 'Rien à faire passer.'} onClick={() => confier(de!, vers!)}>
                Tout à {nomDe(vers!)}
              </Bouton>
            ))
          ) : (
            <span className="petit">Touchez une troupe, puis sa nouvelle place.</span>
          )}
          <Bouton taille="mini" genre={rangement ? 'or' : ''} aide="Changer l’ordre des troupes, en échanger deux, ou en diviser une." onClick={() => ranger(!rangement)}>
            {rangement ? 'C’est rangé' : 'Ranger'}
          </Bouton>
        </div>
      ) : null}
      {source ? (
        <div className={`aide-troupes${deux ? '' : ' tuile volante'}`}>
          <span className="petit">
            <b className="ton-or">{CREATURES[source.creature]?.namePlural}</b> : {mode === 'diviser' ? 'cliquez la place où en détacher une partie.' : 'cliquez une autre place pour les déplacer.'}
          </span>
          {source.count > 1 ? (
            <Bouton taille="mini" onClick={() => setMode(mode === 'diviser' ? 'deplacer' : 'diviser')} genre={mode === 'diviser' ? 'or' : ''}>
              <Icon name="fleche" size={16} /> Diviser
            </Bouton>
          ) : null}
        </div>
      ) : null}
      {division ? <Division {...division} fermer={() => { diviser(null); prendre(null); setMode('deplacer'); }} valider={(n) => { diviser(null); poser(division.de, division.vers, n); }} /> : null}
    </div>
  );
}

function Division({ pile, fermer, valider }: { pile: ArmyStack; fermer: () => void; valider: (n: number) => void }): ReactElement {
  const [n, setN] = useState(Math.floor(pile.count / 2));
  const v = bornerEmport(pile.count, n);
  return (
    <Fenetre titre="Diviser la troupe" onFermer={fermer} large={430} pied={<Bouton genre="or" onClick={() => valider(v)}>Diviser</Bouton>}>
      <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', padding: '8px 0' }}>
        <Creature pile={{ creature: pile.creature, count: pile.count - v }} taille={86} />
        <Icon name="fleche" size={34} />
        <Creature pile={{ creature: pile.creature, count: v }} taille={86} />
      </div>
      <Curseur nom="Combien en détacher" min={1} max={Math.max(1, pile.count - 1)} valeur={v} onChange={setN} />
    </Fenetre>
  );
}
