/**
 * Le vrai Forez, derrière le jeu : un fait vérifiable par lieu, avec sa source.
 *
 * Règle : rien ici n'est inventé, et ce que le jeu invente est dit (`invente`). Une anecdote
 * sans source n'a pas sa place dans ce fichier ; un test le garantit.
 */
export interface Anecdote {
  /** ce que les lieux de la carte portent dans leur nom, du plus précis au plus vague */
  lieux: readonly string[];
  titre: string;
  texte: string;
  source: string;
  url: string;
  /** le lieu est vrai, l'histoire est à nous */
  invente?: boolean;
}

const WIKI = 'Wikipédia';

export const ANECDOTES: readonly Anecdote[] = [
  { lieux: ['Cervières', 'Sceau des Farges'], titre: 'Un château contre l’Auvergne', texte: 'Guy II de Forez fait bâtir le château de Cervières en 1181 pour surveiller l’Auvergne. Richelieu le fera raser. L’Auvergne, elle, est toujours là.', source: WIKI, url: 'https://fr.wikipedia.org/wiki/Cervières_(Loire)' },
  { lieux: ['Atelier des Grenadières', 'Doléance de Cervières'], titre: 'Des grenades au fil d’or', texte: 'Au XIXe siècle, les brodeuses du pays brodent au fil d’or la grenade des gendarmes et des pompiers. On les surnomme les grenadières. Elles n’ont jamais explosé.', source: 'Loire Tourisme', url: 'https://loiretourisme.com/en/offers/la-maison-des-grenadieres-cervieres-en-3632074' },
  { lieux: ['Noirétable', 'Auberge du Carrefour', 'Châtelard'], titre: 'Montaigne est passé par là', texte: 'On écrivait « Nigro Stabulo » vers 1130, l’étable noire. Montaigne y passe le 15 novembre 1581, Mandrin en 1754. Un seul des deux a payé sa note, et on ne sait pas lequel.', source: WIKI, url: 'https://fr.wikipedia.org/wiki/Noirétable' },
  { lieux: ["l'Hermitage"], titre: 'Le premier ermite était en cavale', texte: 'Au XIIe siècle, dit la tradition, la Vierge apparaît ici à un criminel en fuite, qui se fait ermite. Le pèlerinage est attesté dès 1288. Le sanctuaire est à 1 110 mètres.', source: 'Loire Forez', url: 'https://www.loireforez.com/en/patrimoine-culturel/notre-dame-de-lhermitage-noiretable' },
  { lieux: ['Chabreloche'], titre: 'Plus jeune que votre arrière-grand-père', texte: 'Chabreloche n’est une commune que depuis les années 1870 : avant, c’était un bout d’Arconsat. Les deux se parlent encore.', source: WIKI, url: 'https://fr.wikipedia.org/wiki/Chabreloche' },
  { lieux: ['Arconsat'], titre: 'Une Vierge noire de soixante-dix centimètres', texte: 'L’église d’Arconsat garde une Vierge noire du XIVe siècle, haute de soixante-dix centimètres. Le village a aussi son couteau, qui porte son nom.', source: 'Interfaith Mary', url: 'https://www.interfaithmary.net/black-madonna-index/arconsat' },
  { lieux: ['Viscomtat', 'Auberge des Futaies', 'Cornillon'], titre: 'Vingt-quatre heures de tir à l’arc', texte: 'Viscomtat quitte la commune de Celles en 1833. Depuis 2000, on y tire à l’arc vingt-quatre heures d’affilée. Les vaches ont été prévenues.', source: WIKI, url: 'https://fr.wikipedia.org/wiki/Viscomtat' },
  { lieux: ['La Renaudie', 'de la Marche', 'de la Renaudie'], titre: 'Des mégalithes et du calme', texte: 'Des mégalithes au-dessus de La Chomette, une vue jusqu’au Cantal, 907 habitants en 1881 et 135 en 2025. Le calme s’est beaucoup développé.', source: WIKI, url: 'https://fr.wikipedia.org/wiki/La_Renaudie' },
  { lieux: ['Vollore', 'Carriers'], titre: 'Assiégé par le fils de Clovis', texte: 'Plus bas, à Vollore-Ville, la place forte est assiégée en 532 par Thierry, fils de Clovis. Le donjon roman du château est du XIIe siècle.', source: 'Route historique des châteaux d’Auvergne', url: 'https://route-chateaux-auvergne.org/wp-content/uploads/2022/05/V-71951-VOLLORE.pdf' },
  { lieux: ['Pamole'], titre: 'La pierre qu’on croyait branlante', texte: 'Un chaos de granit à 1 200 mètres environ. Son nom viendrait de l’ancien occitan et désignerait une pierre facile à déloger. Personne n’y est encore arrivé.', source: 'Auvergne-Rhône-Alpes Tourisme, circuit n° 38', url: 'https://geotrek.auvergnerhonealpes-tourisme.com/api/fr/treks/6043/circuit-n38-vtt-la-pierre-pamole.pdf?portal=4' },
  { lieux: ['Col Saint-Thomas'], titre: '« Ici finit la France, ici commence l’Auvergne »', texte: 'La phrase est peinte sur un vrai panneau, posé au col en 1942 par des étudiants de Thiers. Le jeu n’a rien eu à exagérer.', source: 'Komoot', url: 'https://www.komoot.com/highlight/5890704' },
  { lieux: ['Durolle', 'Péage de Chabreloche'], titre: 'La rivière qui aiguise', texte: 'En aval, à Thiers, la Durolle fait tourner les rouets des couteliers : trois en 1406, et cent soixante-dix maîtres couteliers en 1567.', source: 'Marques de Thiers', url: 'https://marques-de-thiers.fr/histhiers/coutellerie_avant_1789.pdf' },
  { lieux: ['Sceau des Hautes-Futaies'], titre: 'La baronnie avait son autel', texte: 'Autour de Cervières, des rochers portent encore des noms comme « Pierre Branlante » ou « autel de la baronnie ».', source: 'Cirkwi', url: 'https://www.cirkwi.com/fr/point-interet/3464632-cervieres-village-historique' },
  { lieux: ['Maison du Trésor', 'du Trésor', 'Saline', 'Grenier à sel', 'gabelle'], titre: 'Le Chemin du Trésor existe', texte: 'Il figure dans la base d’adresses officielle de Cervières. Et le sel se paie moins cher en Auvergne, « rédimée » de la gabelle, qu’en Forez : la contrebande allait de soi.', source: 'Base Adresse Locale ; Wikipédia, « Gabelle du sel »', url: 'https://fr.wikipedia.org/wiki/Gabelle_du_sel' },
  { lieux: ['Le Vieux Chêne'], titre: 'Le trésor est à nous', texte: 'Guy II a bien bâti Cervières, et le Chemin du Trésor existe. Le trésor, la carte déchirée et le chêne, c’est nous. Inutile de creuser chez les gens.', source: 'Cervières, Wikipédia', url: 'https://fr.wikipedia.org/wiki/Cervières_(Loire)', invente: true },
  { lieux: ['Le Lac', 'du Lac'], titre: 'Il n’y a pas de lac', texte: 'Le Lac est un hameau, bien réel, et parfaitement sec. On raconte qu’un cousin y a pêché tout un été avant de poser la question.', source: 'Tradition familiale', url: '', invente: true },
  { lieux: ['Le Rocher qui'], titre: 'Des rochers très personnels', texte: 'Les Trois Rochers tiennent dans la tête de quelques cousins, pas dans les livres. La conversation du second a été reconstituée.', source: 'Tradition familiale', url: '', invente: true },
  { lieux: ['Les Salles', 'des Salles'], titre: 'La mère de Cervières', texte: 'L’église des Salles remonte à l’an mil environ. C’est sur sa paroisse que le comte Guy II bâtit Cervières en 1181. La fille est devenue plus connue que la mère, qui n’en parle jamais.', source: 'Roannais Tourisme', url: 'https://www.roannais-tourisme.com/en/cultural-heritage/church/' },
  { lieux: ['Chambonie'], titre: 'Au pied du Vimont', texte: 'La Chambonie est au pied du pic du Vimont, 1 348 mètres, et la rivière la Faye la traverse. L’administration y constate un habitat « très dispersé ». Les voisins aussi, surtout l’hiver.', source: WIKI, url: 'https://fr.wikipedia.org/wiki/La_Chambonie' },
  { lieux: ['Clavelières', 'Augerolles'], titre: 'Deux cloches neuves', texte: 'Les Clavelières dépendent d’Augerolles, dont le clocher montait à trente-cinq mètres. La Révolution l’a démoli et a fondu les cloches. On l’a rebâti en 1844, avec deux neuves.', source: WIKI, url: 'https://en.wikipedia.org/wiki/Augerolles' },
  { lieux: ['Montjoie'], titre: 'Des tas de pierres qui parlent', texte: 'Un montjoie est un amas de pierres ou une pierre dressée qui balise un chemin de pèlerinage, une frontière ou une bataille.', source: 'La langue française', url: 'https://www.lalanguefrancaise.com/dictionnaire/definition/montjoie' },
  { lieux: ['Oratoire'], titre: 'L’Astrée se passe à côté', texte: 'De 1607 à 1627 paraît L’Astrée, qui se passe en Forez, au bord du Lignon. Des bergers, de l’amour, 5 399 pages. Prévoyez une lanterne.', source: WIKI, url: "https://fr.wikipedia.org/wiki/L'Astrée" },
];

/** La Trêve de Dieu, qui protège les capitales en début de partie. */
export const ANECDOTE_TREVE: Anecdote = {
  lieux: [],
  titre: 'La Trêve de Dieu',
  texte: 'L’Église du XIe siècle interdit de se battre certains jours. L’assemblée de Toulouges, en 1027, en est la première manifestation. Ici, elle protège les capitales le temps que chacun trouve ses bottes.',
  source: 'Aleteia',
  url: 'https://fr.aleteia.org/2021/01/22/petite-histoire-de-la-treve-de-dieu/',
};

/** L'anecdote d'un lieu : le nom le plus long qui s'y retrouve l'emporte. */
export function anecdoteDe(nom: string): Anecdote | null {
  let mieux: Anecdote | null = null;
  let n = 0;
  for (const a of ANECDOTES)
    for (const l of a.lieux)
      if (l.length > n && nom.includes(l)) {
        mieux = a;
        n = l.length;
      }
  return mieux;
}
