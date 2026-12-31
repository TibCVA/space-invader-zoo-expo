/** Ce qu'un lieu vaut encore, dit en une ligne : la même partout, sur l'étiquette, dans la fiche et sur les pancartes. */
import { HEROES } from '@auvergne/content';
import { playerName, resourceLabel, weekOf, type EtatDuLieu, type GameState, type MapObject, type ResourceKey } from '@auvergne/engine';
import { nombre, pluriel } from '../screens/format.js';

export interface EtatEnMots {
  readonly ton: 'or' | 'sinople' | 'grenat' | 'neutre';
  readonly mot: string;
  readonly suite: string | null;
}

const SE_PREND: ReadonlySet<MapObject['kind']> = new Set(['ville', 'village', 'mine', 'demeure', 'sceau', 'maison_tresor']);
const SE_RAMASSE: ReadonlySet<MapObject['kind']> = new Set(['ressource', 'coffre', 'artefact', 'caravane']);

/** « demain », « lundi (jour 15) », « le jour 23 ». */
function quand(g: GameState, jour: number): string {
  if (jour <= g.turn + 1) return 'demain';
  return (jour - 1) % 7 === 0 && weekOf(jour) === weekOf(g.turn) + 1 ? 'lundi' : `le jour ${jour}`;
}

function manque(m: NonNullable<EtatDuLieu['motif']>, g: GameState): string {
  const reste = m.il_faut - m.on_a;
  switch (m.quoi) {
    case 'ecus':
      return `Il manque ${nombre(reste)} écus.`;
    case 'ressource':
      return `Il manque ${nombre(reste)} ${resourceLabel(m.nom as ResourceKey).toLowerCase()} : ${nombre(m.on_a)} sur ${nombre(m.il_faut)}.`;
    case 'niveau':
      return `Il faut un héros de niveau ${m.il_faut}. Le vôtre est au niveau ${m.on_a}.`;
    case 'sceaux':
      return `Il faut ${pluriel(m.il_faut, 'Sceau', 'Sceaux')}. Vous en avez ${m.on_a}.`;
    case 'laissez_passer':
      return `Il faut le laissez-passer ${m.nom ?? ''}.`.replace(' .', '.');
    case 'carte':
      return `Il faut les ${m.il_faut} morceaux de la carte. Vous en avez ${m.on_a}.`;
    case 'treve':
      return `C’est la trêve : pas d’assaut avant ${quand(g, m.il_faut)}.`;
    case 'rang':
      return 'Des recrues attendent, mais l’armée de ce héros n’a plus de place.';
    case 'besace':
      return 'La besace de ce héros est pleine : la pièce serait perdue.';
  }
}

/** `null` : on n'en sait rien, ou il n'y a rien à en dire. */
export function etatEnMots(g: GameState, o: MapObject, e: EtatDuLieu | null, heros: string | null): EtatEnMots | null {
  if (!e) return null;
  const dit = (ton: EtatEnMots['ton'], mot: string, suite: string | null = null): EtatEnMots => ({ ton, mot, suite });
  const nom = (uid: string | null): string => (uid && HEROES[g.heroes[uid]?.def ?? '']?.name) || 'Un autre héros';
  const chezNous = e.statut !== 'a_rival' && e.de !== null;
  switch (e.statut) {
    case 'a_faire':
      if (o.kind === 'demeure' && chezNous) return dit('or', 'Des recrues vous attendent');
      return dit('or', SE_PREND.has(o.kind) ? 'À prendre' : SE_RAMASSE.has(o.kind) ? 'À ramasser' : 'À visiter');
    case 'garde':
      return o.kind === 'garde' ? null : dit('grenat', 'Gardé', 'Il faudra se battre pour entrer.');
    case 'a_rival':
      return dit('grenat', `À ${playerName(g, e.de!)}`, e.garde ? null : 'Personne ne le défend : il suffit d’y entrer.');
    case 'a_moi':
      return dit('sinople', 'À vous');
    case 'passage':
      return dit('sinople', 'Déjà connu', 'On peut en partir quand on veut.');
    case 'revient':
      if (o.kind === 'demeure') return dit('neutre', 'À vous', 'Plus de recrues avant lundi.');
      return dit('neutre', o.spent ? 'Déjà vidé' : 'Déjà fait', e.retour ? `${o.spent ? 'Regarni' : 'De nouveau'} ${quand(g, e.retour)}.` : 'Il se regarnira.');
    case 'fait':
      if (e.pour === 'heros') return dit('neutre', 'Déjà fait', `${nom(heros)} y est déjà passé.${e.autre ? ` ${nom(e.autre)} peut encore y aller.` : ''}`);
      return dit('neutre', o.spent ? 'Vidé pour de bon' : 'Déjà fait');
    case 'empeche':
      return dit('neutre', chezNous ? 'À vous' : 'Pas encore', e.motif && manque(e.motif, g));
  }
}
