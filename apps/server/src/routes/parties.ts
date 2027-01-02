/**
 * Parties en ligne asynchrones — le serveur autoritaire.
 *
 * Spécification : `docs/04-MULTIJOUEUR.md`. Cinq cousins, chacun sur son
 * téléphone, une partie étalée sur des semaines. Aucun compte, aucun mot de
 * passe, un seul lien à partager.
 *
 * Ce fichier tient six promesses, et c'est tout ce qu'il fait :
 *
 *  1. **Le serveur décide.** Le client n'envoie qu'une `Command` ; c'est
 *     `applyCommand` qui juge, ici, sur l'état conservé côté serveur. Aucune
 *     règle de jeu n'est écrite dans ce fichier.
 *  2. **Seule la bannière active agit.** Un jeton qui n'est pas celui de
 *     `activePlayer` reçoit `403 pas_ton_tour`, `Surrender` compris : le
 *     moteur redde toujours la bannière active, pas l'expéditrice (voir le
 *     détail au point 3 de la route « commande »). Quitter hors de son tour,
 *     c'est `abandonner`.
 *  3. **Une commande ne s'applique qu'une fois.** La clef d'idempotence est
 *     consultée *avant* le contrôle de séquence : une reconnexion mobile qui
 *     rejoue son envoi retrouve le résultat déjà calculé.
 *  4. **Un client en retard ne casse rien.** `seqAttendu` inférieur au `seq`
 *     du serveur donne `409 sequence_perimee`, accompagné de l'état à jour.
 *  5. **Les IA jouent tout de suite après.** Dès qu'un tour humain se termine,
 *     le serveur déroule les bannières confiées à l'IA, dans la même
 *     opération, pour que le cousin suivant trouve son tour prêt.
 *  6. **Le brouillard reste privé.** L'état renvoyé à un joueur est expurgé de
 *     ce que sa bannière ne voit pas (`equite.ts`).
 *  7. **La carte ne change pas en cours de partie.** Elle est figée au
 *     lancement (`monde.ts`), et une mise en ligne n'y touche plus.
 *  8. **Un absent n'arrête personne.** Avec son accord, n'importe quel joueur
 *     passe son tour ou confie sa bannière à l'ordinateur. L'absent l'apprend à
 *     son retour, la chronique le dit à tous, et il reprend quand il veut.
 *  9. **Le lien suffit.** Il ramène chacun à sa place, même sur un appareil
 *     neuf (« C'est moi, Jean »), et assoit un nouveau venu à la place d'une
 *     bannière de l'ordinateur, partie commencée ou non. On joue en famille :
 *     rien n'est secret entre qui possède le lien, tout est dit à tous.
 * 10. **Un cousin attaqué se défend lui-même**, s'il est là (`defense.ts`) :
 *     c'est la seule fois où l'on donne des ordres hors de son tour.
 *
 * Concurrence : une partie est un agrégat, lu-modifié-écrit d'un bloc. Deux
 * requêtes simultanées sur le même code sont sérialisées par `verrou()`, une
 * chaîne de promesses par code. Sur une seule instance Railway, cela suffit ;
 * la contrainte d'unicité `(code, cle_idempotence)` de PostgreSQL rattrape le
 * jour où il y en aura deux.
 */
import { randomBytes, randomInt } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync } from 'node:zlib';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  CreatePartySchema,
  DefendSchema,
  GameSetupSchema,
  JoinPartySchema,
  MAX_PARTY_COMMANDS,
  MyPartiesSchema,
  ModifyPartySchema,
  PARTIES_API,
  PARTY_CODE_ALPHABET,
  PARTY_CODE_PREFIXES,
  PLAYER_TOKEN_HEADER,
  PartyCommandSchema,
  PartyParamsSchema,
  PartyPulseQuerySchema,
  REGLES_HEADER,
  REMPARTS_HEADER,
  PartySeatSchema,
  PartySeatAiSchema,
  PartyStateQuerySchema,
  PartyTokenSchema,
  TakeSeatSchema,
  apiError,
  bandeauMonTour,
  deserializeState,
  libelleAttente,
  parseOrMessages,
  partyLink,
  serializeState,
  stateHash,
  type ApiError,
  type MyPartiesPayload,
  type MyPartyEntry,
  type PartyCommandPayload,
  type PartyCreatedPayload,
  type PartyJoinedPayload,
  type PartyPulsePayload,
  type PartyRematchPayload,
  type PartySalonPayload,
  type PartySeatNotice,
  type PartySeatPublic,
  type PartyStatePayload,
} from '@auvergne/protocol';
import {
  activeUnit,
  applyCommand,
  chooseCombatAction,
  createGame,
  findUnit,
  invalidateWorldCache,
  standings,
  type Command,
  type FactionId,
  type GameSetup,
  type GameState,
  type PlayerId,
  type StartKey,
  type WorldMap,
} from '@auvergne/engine';
import { FACTION_IDS, HEROES, heroesOf } from '@auvergne/content';
import { departsDe } from '@auvergne/map';
import { CARTE_DE_SOIREE, carteConnue } from '@auvergne/map/versions';
import { finirLeTour, jouerTour } from '@auvergne/bots';
import type { ServerContext } from '../context.js';
import { journalServi } from '../chronique.js';
import { attaquantDepasse, coupsDepuis, defenseEnCours, defensePublique, estPresent, jugerLOrdre, noterPresence, repondre, sansTour, sonnerLaCloche, tientLesRemparts, voitLaBataille } from '../defense.js';
import { masquerPour } from '../equite.js';
import { clanDeLOrdinateur, exigerCapitaine, exigerCreation, exigerForce, exigerPartie, PLACE_OCCUPEE } from '../edition/index.js';
import { examinerNom, exigerNomCorrect } from '../edition/noms.js';
import { HttpError, MESSAGES, fail } from '../errors.js';
import { mondesDe } from '../monde.js';
import { sonner } from '../rappels.js';
import {
  MAX_SNAPSHOTS,
  SEAT_IDS,
  SNAPSHOT_EVERY,
  describe,
  emptySeat,
  estConfiee,
  oublierAppareils,
  seatOfIdentity,
  seatOfToken,
  type AiProfile,
  type StoredParty,
  type StoredPartyCommand,
  type StoredSeat,
} from '../storage/index.js';

/* ── Réglages ───────────────────────────────────────────────────────────── */

/**
 * Garde-fou : au plus huit tours d'IA enchaînés après un coup humain. Quatre
 * bannières confiées à l'IA, deux journées de battement, et la boucle rend la
 * main — une partie ne peut pas se dérouler toute seule dans une requête HTTP.
 */
const MAX_TOURS_IA = 8;

/** Appareils retenus par partie : un navigateur qui refuse les cookies en semble un neuf à chaque visite. */
const MAX_APPAREILS = 50;

/** Nombre d'essais pour tirer un code de partie libre. */
const ESSAIS_CODE = 24;

/**
 * Teintes des cinq bannières. Elles doublent la table privée de
 * `packages/engine/src/core/create-game.ts` : c'est un usage strictement
 * décoratif, le salon devant afficher une couleur **avant** que le moteur
 * n'existe. Les valeurs sont celles de `packages/ui/src/tokens.ts`.
 */
const COULEURS_BANNIERES: readonly string[] = [
  '#8C2230',
  '#2E5F8A',
  '#B8891F',
  '#2F6B45',
  '#5B3A6E',
];

/**
 * Sortie de `POST …/commande` : le résultat, ou le refus d'un client en
 * retard. Ce refus est le seul de tout le service à porter une charge utile en
 * plus de `{ erreur, code }` : la spécification veut que le retardataire
 * reparte avec l'état à jour, et non avec une seconde requête à faire.
 */
type Sortie =
  | { statut: 200; corps: PartyCommandPayload }
  | { statut: 409; corps: ApiError & { etat: PartyStatePayload } };

/* ── Enregistrement ─────────────────────────────────────────────────────── */

export function registerPartyRoutes(app: FastifyInstance, ctx: ServerContext): void {
  const mondes = mondesDe(ctx);
  const { publique } = ctx.config;

  /** Un code lisible au téléphone, tiré jusqu'à en trouver un libre, et la partie est au monde. */
  const ouvrirLaTable = async (party: StoredParty, request: FastifyRequest): Promise<void> => {
    for (let essai = 0; essai < ESSAIS_CODE; essai++) {
      party.code = tirerCode();
      if (publique && examinerNom(party.code.split('-').at(-1)!) === 'grossier') continue;
      try {
        await ctx.storage.createParty(party);
        return;
      } catch (err) {
        const existe = await ctx.storage.getParty(party.code).catch(() => null);
        if (existe === null) {
          request.log.error({ raison: describe(err) }, 'création de partie impossible');
          throw new HttpError('stockage_indisponible', MESSAGES_PARTIE.stockage);
        }
      }
    }
    throw new HttpError('erreur_interne', MESSAGES_PARTIE.codeIntrouvable);
  };

  /* ── Création ─────────────────────────────────────────────────────────── */

  app.post(PARTIES_API.racine, async (request, reply) => {
    const body = parseOrMessages(CreatePartySchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    exigerCreation(publique, body.value);

    const now = new Date().toISOString();
    const jetonHote = jeton();
    const party: StoredParty = {
      code: '',
      hote: request.identity,
      jetonHote,
      setup: {
        bannieres: body.value.bannieres,
        duree: body.value.duree,
        victoire: body.value.victoire,
        graine: body.value.graine ?? randomInt(0, 1_000_000_000),
      },
      statut: 'salon',
      seq: 0,
      activePlayer: null,
      versions: {
        moteur: ctx.versions.moteur,
        contenu: ctx.versions.contenu,
        carte: carteNeuve(body.value.victoire, ctx.versions.carte),
      },
      joueurs: SEAT_IDS.slice(0, body.value.bannieres).map((slot) => emptySeat(slot)),
      etat: null,
      hash: null,
      instantanes: [],
      commandes: [],
      creeLe: now,
      majLe: now,
      termineeLe: null,
      gagnant: null,
    };

    await ouvrirLaTable(party, request);

    const payload: PartyCreatedPayload = {
      code: party.code,
      lien: lienDe(request, party.code),
      jeton: jetonHote,
      salon: salonPublic(party, request, jetonHote),
    };
    return reply.code(201).header('cache-control', 'no-store').send(payload);
  });

  /* ── Mes parties ──────────────────────────────────────────────────────── */

  /**
   * Les parties de ce navigateur : celles de son cookie, et celles dont il a
   * gardé le jeton. L'un ou l'autre peut s'être perdu en route.
   */
  const mesParties = async (request: FastifyRequest, jetons: Readonly<Record<string, string>>): Promise<MyPartiesPayload> => {
    const panne = (err: unknown): never => {
      // Une liste vide dirait « vous n'avez aucune partie » : on dit la panne.
      request.log.error({ raison: describe(err) }, 'lecture de mes parties impossible');
      throw new HttpError('stockage_indisponible', MESSAGES_PARTIE.stockage);
    };
    const parties = await ctx.storage.listPartiesOf(request.identity).catch(panne);
    for (const code of Object.keys(jetons)) {
      if (parties.some((p) => p.code === code)) continue;
      const p = await ctx.storage.getParty(code).catch(panne);
      if (p !== null) parties.push(p);
    }

    const entrees: MyPartyEntry[] = [];
    for (const party of parties) {
      const seat = seatOfToken(party, jetons[party.code] ?? null) ?? seatOfIdentity(party, request.identity);
      if (seat === null) continue;
      if (party.statut === 'en_cours' && !carteConnue(party.versions.carte) && (await ctx.storage.getWorld(party.code).catch(panne)) === null) continue; // sa carte n'existe plus : elle ne s'ouvrirait pas
      const monTour = party.statut === 'en_cours' && party.activePlayer === seat.slot;
      const defense = party.statut === 'en_cours' ? defenseEnCours(party) : null;
      const attaque = defense?.joueur === seat.slot && defense.etat === 'appel';
      const actif =
        party.activePlayer === null
          ? null
          : (party.joueurs.find((s) => s.slot === party.activePlayer)?.nom ?? null);
      entrees.push({
        code: party.code,
        lien: lienDe(request, party.code),
        statut: party.statut,
        monSlot: seat.slot,
        monNom: seat.nom ?? seat.slot,
        avatar: seat.avatar,
        activePlayer: party.activePlayer,
        monTour,
        ...(attaque ? { attaque } : {}),
        attendu: monTour ? null : actif,
        seq: party.seq,
        joueurs: party.joueurs.filter((s) => s.kind !== 'libre').length,
        majLe: party.majLe,
        hote: party.hote === request.identity,
      });
    }

    const compte = entrees.filter((e) => e.monTour || e.attaque).length;
    return { parties: entrees, monTour: compte, bandeau: bandeauMonTour(compte) };
  };
  app.get(PARTIES_API.mesParties, async (request, reply) => reply.header('cache-control', 'no-store').send(await mesParties(request, {})));
  app.post(PARTIES_API.mesParties, async (request, reply) => {
    const body = parseOrMessages(MyPartiesSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    return reply.header('cache-control', 'no-store').send(await mesParties(request, body.value.jetons));
  });

  /* ── Salon ────────────────────────────────────────────────────────────── */

  app.get(`${PARTIES_API.racine}/:code`, async (request, reply) => {
    const party = await charger(ctx, request);
    await retenirAppareil(ctx, party, request);
    return reply
      .header('cache-control', 'no-store')
      .send(salonPublic(party, request, jetonDe(request)));
  });

  /* ── Pouls ────────────────────────────────────────────────────────────── */

  // Quelques dizaines d'octets : c'est la route la plus appelée du service.
  app.get(`${PARTIES_API.racine}/:code/pouls`, async (request, reply) => {
    const query = parseOrMessages(PartyPulseQuerySchema, request.query ?? {});
    if (!query.ok) fail('requete_invalide', query.messages[0]);
    if (query.value.ici) noterPresence(codeDe(request), jetonDe(request) ?? request.identity);
    if (ctx.devinettes?.trop(request)) await charger(ctx, request);
    const pouls = await ctx.storage.getPulse(codeDe(request)).catch((err: unknown) => {
      request.log.error({ raison: describe(err) }, 'lecture du pouls impossible');
      throw new HttpError('stockage_indisponible', MESSAGES_PARTIE.stockage);
    });
    if (pouls === null) ctx.devinettes?.ratee(request);
    if (pouls === null) fail('partie_introuvable', MESSAGES_PARTIE.introuvable);
    const payload: PartyPulsePayload = {
      seq: pouls.seq,
      activePlayer: pouls.activePlayer,
      updatedAt: pouls.majLe,
      majLe: pouls.majLe,
    };
    return reply.header('cache-control', 'no-store').send(payload);
  });

  /* ── Rejoindre ────────────────────────────────────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/rejoindre`, async (request, reply) => {
    const body = parseOrMessages(JoinPartySchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const code = codeDe(request);

    const resultat = await verrou(code, async () => {
      const party = await charger(ctx, request);
      if (party.statut !== 'salon') fail('partie_deja_lancee', MESSAGES_PARTIE.dejaLancee);

      const seat = party.joueurs.find((s) => s.slot === body.value.slot);
      if (seat === undefined) fail('requete_invalide', MESSAGES_PARTIE.banniereInconnue);
      if (seat.kind !== 'libre') fail('banniere_prise', MESSAGES_PARTIE.banniereOccupee);

      exigerCapitaine(publique, body.value.faction, body.value.heros);
      exigerNomCorrect(publique, body.value.nom);
      verifierChoix(party, body.value.slot, body.value.heros, body.value.depart, body.value.faction);

      const secret = jeton();
      seat.jeton = secret;
      seat.identite = request.identity;
      seat.nom = body.value.nom;
      seat.faction = body.value.faction;
      seat.heros = body.value.heros;
      seat.avatar = body.value.heros;
      seat.depart = body.value.depart;
      seat.kind = 'humain';
      seat.profilIa = null;
      seat.pret = true;
      seat.dernierVuLe = new Date().toISOString();

      party.majLe = seat.dernierVuLe;
      party.seq += 1;
      await ecrire(ctx, party, request);
      return { party, secret };
    });

    const payload: PartyJoinedPayload = {
      jeton: resultat.secret,
      slot: body.value.slot,
      salon: salonPublic(resultat.party, request, resultat.secret),
    };
    return reply.code(201).header('cache-control', 'no-store').send(payload);
  });

  /* ── Modifier son choix, avant le lancement ───────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/modifier`, async (request, reply) => {
    const body = parseOrMessages(ModifyPartySchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const code = codeDe(request);

    const party = await verrou(code, async () => {
      const p = await charger(ctx, request);
      if (p.statut !== 'salon') fail('partie_deja_lancee', MESSAGES_PARTIE.dejaLancee);
      const seat = maBanniere(p, request);

      const patch = body.value;
      if (patch.nom !== undefined) exigerNomCorrect(publique, patch.nom);
      const heros = patch.heros ?? seat.heros;
      const depart = patch.depart ?? seat.depart;
      const faction = patch.faction ?? seat.faction;
      if (heros !== null && depart !== null && faction !== null) {
        exigerCapitaine(publique, faction, heros);
        verifierChoix(p, seat.slot, heros, depart, faction);
      }

      if (patch.nom !== undefined) seat.nom = patch.nom;
      if (patch.faction !== undefined) seat.faction = patch.faction;
      if (patch.heros !== undefined) {
        seat.heros = patch.heros;
        seat.avatar = patch.heros;
      }
      if (patch.depart !== undefined) seat.depart = patch.depart;
      if (patch.pret !== undefined) seat.pret = patch.pret;
      seat.dernierVuLe = new Date().toISOString();

      p.majLe = seat.dernierVuLe;
      p.seq += 1;
      await ecrire(ctx, p, request);
      return p;
    });

    return reply
      .header('cache-control', 'no-store')
      .send(salonPublic(party, request, jetonDe(request)));
  });

  /* ── Confier une bannière à l'IA, ou la retirer ───────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/ia`, async (request, reply) => {
    const body = parseOrMessages(PartySeatAiSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const code = codeDe(request);

    const party = await verrou(code, async () => {
      const p = await charger(ctx, request);
      exigerHote(p, request);
      if (p.statut !== 'salon') fail('partie_deja_lancee', MESSAGES_PARTIE.dejaLancee);

      const seat = p.joueurs.find((s) => s.slot === body.value.slot);
      if (seat === undefined) fail('requete_invalide', MESSAGES_PARTIE.banniereInconnue);
      if (seat.kind === 'humain') fail('banniere_prise', MESSAGES_PARTIE.banniereHumaine);

      if (body.value.action === 'retirer') {
        Object.assign(seat, emptySeat(seat.slot));
      } else {
        const profil = body.value.profil ?? 'equilibre';
        exigerForce(publique, profil);
        remplirIa(p, seat, profil, publique);
      }

      p.majLe = new Date().toISOString();
      p.seq += 1;
      await ecrire(ctx, p, request);
      return p;
    });

    return reply
      .header('cache-control', 'no-store')
      .send(salonPublic(party, request, jetonDe(request)));
  });

  /* ── Lever les bannières ──────────────────────────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/lancer`, async (request, reply) => {
    const code = codeDe(request);

    const party = await verrou(code, async () => {
      const p = await charger(ctx, request);
      exigerHote(p, request);
      if (p.statut === 'en_cours') fail('partie_deja_lancee', MESSAGES_PARTIE.dejaLancee);
      if (p.statut === 'terminee') fail('partie_terminee', MESSAGES_PARTIE.terminee);

      const obstacles = obstaclesDe(p);
      if (obstacles.length > 0) {
        fail('salon_incomplet', obstacles[0], { obstacles });
      }

      // Le salon a pu s'ouvrir avant une mise en ligne : la partie, elle, naît
      // avec les règles et la carte d'aujourd'hui.
      const { moteur, contenu, carte } = ctx.versions;
      p.versions = { moteur, contenu, carte: carteNeuve(p.setup.victoire, carte) };
      const setup = setupDe(p);
      const verdict = parseOrMessages(GameSetupSchema, setup);
      if (!verdict.ok) fail('salon_incomplet', verdict.messages[0], { champs: verdict.champs });
      exigerPartie(publique, verdict.value);

      const world = await mondes.figer(p);
      let state = createGame(verdict.value, world);

      p.statut = 'en_cours';
      p.seq += 1;
      p.seqJeu = p.seq;
      p.activePlayer = state.activePlayer;
      p.majLe = new Date().toISOString();

      // Si la première bannière est confiée à l'IA, elle joue immédiatement :
      // le premier cousin humain doit trouver son tour prêt en arrivant.
      const tours = deroulerIa(p, state, world);
      state = tours.state;

      enregistrerEtat(p, state, true);
      await ecrire(ctx, p, request);
      return p;
    });

    return reply
      .header('cache-control', 'no-store')
      .send(salonPublic(party, request, jetonDe(request)));
  });

  /* ── État complet ─────────────────────────────────────────────────────── */

  app.get(`${PARTIES_API.racine}/:code/etat`, async (request, reply) => {
    const query = parseOrMessages(PartyStateQuerySchema, request.query ?? {});
    if (!query.ok) fail('requete_invalide', query.messages[0]);

    const party = await charger(ctx, request);
    const seat = maBanniere(party, request);
    if (party.etat === null) fail('partie_non_lancee', MESSAGES_PARTIE.nonLancee);
    await retenirAppareil(ctx, party, request);
    const world = await mondes.de(party);

    const depuis = query.value.depuis === undefined ? -1 : Number.parseInt(query.value.depuis, 10);
    if (depuis === party.seq) {
      // Rien n'a bougé : le client garde ce qu'il a déjà.
      return reply.code(304).header('cache-control', 'no-store').send();
    }

    if (!saitJouer(request, party.etat)) fail('versions_incompatibles', MESSAGES_PARTIE.pageDepassee);
    return reply.header('cache-control', 'no-store').send(etatPublic(party, seat.slot, world, depuis, aJour(request)));
  });

  /* ── Le monde figé ────────────────────────────────────────────────────── */

  app.get(`${PARTIES_API.racine}/:code/monde`, async (request, reply) => {
    const party = await charger(ctx, request);
    maBanniere(party, request);
    if (party.etat === null) fail('partie_non_lancee', MESSAGES_PARTIE.nonLancee);

    const gz = await mondes.compresse(party);
    // La carte d'une partie ne change jamais : le navigateur la garde.
    reply
      .header('cache-control', 'private, max-age=31536000, immutable')
      .header('vary', 'accept-encoding')
      .type('application/json; charset=utf-8');
    // Rangée compressée, elle part telle quelle.
    return String(request.headers['accept-encoding'] ?? '').includes('gzip')
      ? reply.header('content-encoding', 'gzip').send(Buffer.from(gz))
      : reply.send(gunzipSync(gz));
  });

  /* ── Commande ─────────────────────────────────────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/commande`, async (request, reply) => {
    const body = parseOrMessages(PartyCommandSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const code = codeDe(request);
    const { commande, cleIdempotence, seqAttendu } = body.value;

    const sortie = await verrou(code, async (): Promise<Sortie> => {
      const p = await charger(ctx, request);
      const seat = maBanniere(p, request);
      if (p.statut === 'salon') fail('partie_non_lancee', MESSAGES_PARTIE.nonLancee);
      if (p.statut === 'terminee') fail('partie_terminee', MESSAGES_PARTIE.terminee);
      if (p.etat === null) fail('partie_non_lancee', MESSAGES_PARTIE.nonLancee);
      const world = await mondes.de(p);

      /* 1. Idempotence — avant tout le reste. Un mobile qui a perdu le réseau
            rejoue son envoi avec un `seqAttendu` désormais périmé : ce n'est
            pas une erreur, c'est le même coup. */
      const deja = p.commandes.find((c) => c.cleIdempotence === cleIdempotence);
      if (deja !== undefined) {
        if (deja.joueur !== seat.slot) fail('jeton_invalide', MESSAGES_PARTIE.cleAutreJoueur);
        return {
          statut: 200,
          corps: reponseCommande(p, seat.slot, world, true, deja.journal, deja.toursIa, seqAttendu, aJour(request)),
        };
      }

      /* 2. Fraîcheur du client. Le retardataire repart avec l'état à jour
            joint à son refus (`docs/04-MULTIJOUEUR.md` §4) : c'est une
            requête de moins, et il n'a rien écrasé. L'enveloppe garde le
            format français `{ erreur, code }`, augmentée du seul `etat`. */
      /* Un cousin qui s'assoit, part ou revient fait avancer `seq` sans toucher au plateau : l'ordre
            parti juste avant vaut toujours, et le joueur n'a pas à refaire son geste. */
      if (seqAttendu > p.seq || seqAttendu < (p.seqJeu ?? p.seq)) {
        return {
          statut: 409,
          corps: {
            ...apiError('sequence_perimee', MESSAGES_PARTIE.enRetard(seqAttendu, p.seq), {
              seq: p.seq,
              seqAttendu,
            }),
            etat: etatPublic(p, seat.slot, world, seqAttendu, aJour(request)),
          },
        };
      }

      /* 3. Autorisation : seule la bannière active agit, et celle qu'elle attaque pour ses propres troupes.

            `docs/04-MULTIJOUEUR.md` §4 excepte `Surrender`, « toujours
            autorisée ». Cette exception n'est **pas** implémentable telle
            quelle et ne l'est pas ici : `applyCommand` lit
            `state.activePlayer` avant d'entrer dans le `case 'Surrender'`
            (`packages/engine/src/core/apply.ts`), si bien qu'une reddition
            hors tour abaisserait la bannière de *l'autre* — Jean ferait
            capituler Thibaut. Quitter hors de son tour se fait par
            `POST …/abandonner`, qui confie la bannière à l'IA sans toucher à
            l'état du joueur actif. */
      if (p.activePlayer !== seat.slot && !(commande.type === 'CombatAction' && tientLesRemparts(p, seat.slot))) {
        const attendu = p.joueurs.find((s) => s.slot === p.activePlayer)?.nom ?? null;
        const conseil = estConfiee(seat)
          ? " L'ordinateur tient votre bannière : reprenez-la d'abord."
          : commande.type === 'Surrender'
            ? ' Pour quitter la partie sans attendre votre tour, utilisez « abandonner ».'
            : '';
        throw new PasTonTour(
          `${libelleAttente(attendu)}. Votre coup n'a pas été appliqué.${conseil}`,
        );
      }

      /* 4. Le moteur juge. Ses caches de trajets sont communs à toutes les
            parties de ce serveur : on les vide avant chaque coup. */
      const avant = deserializeState(p.etat);
      const refus = jugerLOrdre(p, avant, commande, seat.slot, seqAttendu);
      if (refus !== null) fail('commande_refusee', refus);
      refuserTriche(avant, commande, seat.slot);
      const avantJournal = avant.journal.length;
      invalidateWorldCache(world);
      const resultat = applyCommand(avant, commande, world);
      if (!resultat.ok) {
        fail('commande_refusee', resultat.error ?? MESSAGES_PARTIE.refusee);
      }

      let state = resultat.state;
      const lignes = state.journal.slice(avantJournal);

      /* 5. Les IA enchaînent, dans la même opération. */
      p.seqJeu ??= p.seq;
      p.seq += 1;
      // Chacun range ses troupes en même temps que l'autre : cela ne périme l'écran de personne.
      if (!sansTour(commande)) {
        p.seqJeu = p.seq;
        if (p.defense) p.defense.depuis = new Date().toISOString();
      }
      const tours = deroulerIa(p, state, world);
      state = tours.state;
      // L'ordinateur raconte ses chantiers et ses levées : à lui seul.
      const journal = journalServi([...lignes, ...tours.journal], seat.slot).map((l) => l.text);

      const trace: StoredPartyCommand = {
        seq: p.seq,
        joueur: seat.slot,
        commande,
        cleIdempotence,
        appliqueLe: new Date().toISOString(),
        ok: true,
        erreur: null,
        journal,
        toursIa: tours.joues,
      };
      p.commandes.push(trace);
      if (p.commandes.length > MAX_PARTY_COMMANDS) {
        p.commandes = p.commandes.slice(-MAX_PARTY_COMMANDS);
      }

      seat.dernierVuLe = trace.appliqueLe;
      p.majLe = trace.appliqueLe;
      enregistrerEtat(p, state, commande.type === 'EndTurn' || tours.joues.length > 0);
      if (!aJour(request)) attaquantDepasse(p);
      await ecrire(ctx, p, request);

      return {
        statut: 200,
        corps: reponseCommande(p, seat.slot, world, false, journal, tours.joues, seqAttendu, aJour(request)),
      };
    });

    return reply.code(sortie.statut).header('cache-control', 'no-store').send(sortie.corps);
  });

  /* ── On m'attaque : répondre à l'appel ────────────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/defendre`, async (request, reply) => {
    const body = parseOrMessages(DefendSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const etat = await verrou(codeDe(request), async () => {
      const p = await charger(ctx, request);
      const seat = maBanniere(p, request);
      if (p.etat === null) fail('partie_non_lancee', MESSAGES_PARTIE.nonLancee);
      p.seqJeu ??= p.seq;
      p.seq += 1;
      const quand = new Date().toISOString();
      const refus = repondre(p, deserializeState(p.etat), seat.slot, body.value, quand);
      if (refus !== null) fail('commande_refusee', refus);
      seat.dernierVuLe = quand;
      await ecrire(ctx, p, request);
      return etatPublic(p, seat.slot, await mondes.de(p), body.value.depuis, true);
    });
    return reply.header('cache-control', 'no-store').send(etat);
  });

  /* ── Abandonner ───────────────────────────────────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/abandonner`, async (request, reply) => {
    const code = codeDe(request);

    const party = await verrou(code, async () => {
      const p = await charger(ctx, request);
      const seat = maBanniere(p, request);
      oublierAppareils(p, seat.slot);

      if (p.statut === 'salon') {
        // Avant le lancement, quitter libère simplement la bannière. Le `seq`
        // avance quand même : c'est lui que les autres salons interrogent.
        transmettreLHote(p, seat, request);
        Object.assign(seat, emptySeat(seat.slot));
        p.seq += 1;
        p.majLe = new Date().toISOString();
      } else {
        // En cours, la bannière passe à l'IA : la partie continue sans lui, et
        // il pourra se rasseoir comme n'importe quel nouveau venu.
        transmettreLHote(p, seat, request);
        seat.jeton = null;
        seat.identite = null;
        delete seat.avis;
        // Une carte perdue arrête la partie, mais n'y retient personne.
        const world = p.statut === 'en_cours' ? await mondes.de(p).catch(siCartePerdue) : null;
        if (world === null) {
          seat.kind = 'ia';
          p.seq += 1;
        } else {
          passerLaMain(p, seat, 'ia', world, `${seat.nom ?? seat.slot} quitte la table : l’ordinateur tient sa bannière.`);
        }
      }

      await ecrire(ctx, p, request);
      return p;
    });

    return reply.header('cache-control', 'no-store').send(salonPublic(party, request, null));
  });

  /* ── Passer le tour de celui qu'on attend, avec son accord ────────────── */

  app.post(`${PARTIES_API.racine}/:code/passer`, async (request, reply) => {
    const party = await verrou(codeDe(request), async () => {
      const { p, moi, seat } = await autrui(request);
      // Il vient de jouer pendant qu'on lisait l'alerte : surtout ne pas passer le tour d'un autre.
      if (seat.slot !== p.activePlayer) fail('commande_refusee', MESSAGES_PARTIE.dejaJoue(seat.nom));

      const world = await mondes.de(p);
      const depart = deserializeState(p.etat ?? '');
      const { turn } = depart;
      depart.journal.push({ turn, player: null, text: `${moi.nom ?? moi.slot} passe le tour de ${seat.nom ?? seat.slot}. Avec son accord, paraît-il.`, kind: 'info' });
      invalidateWorldCache(world);
      const fin = finirLeTour(depart, world);
      if (!fin.ok) fail('commande_refusee', MESSAGES_PARTIE.refusee);

      noterAvis(seat, 'passe', moi, turn);
      const tours = deroulerIa(p, fin.state, world);
      p.seq += 1;
      p.seqJeu = p.seq;
      p.majLe = new Date().toISOString();
      enregistrerEtat(p, tours.state, true);
      await ecrire(ctx, p, request);
      return p;
    });
    return reply.header('cache-control', 'no-store').send(salonPublic(party, request, jetonDe(request)));
  });

  /* ── Confier la bannière de quelqu'un, avec son accord ────────────────── */

  app.post(`${PARTIES_API.racine}/:code/confier`, async (request, reply) => {
    const party = await verrou(codeDe(request), async () => {
      const { p, moi, seat } = await autrui(request);
      const world = await mondes.de(p);
      noterAvis(seat, 'confie', moi, deserializeState(p.etat ?? '').turn);
      // Il garde son jeton : c'est ce qui lui permettra de reprendre.
      passerLaMain(p, seat, 'ia', world, `${moi.nom ?? moi.slot} confie la bannière de ${seat.nom ?? seat.slot} à l’ordinateur, jusqu’à son retour.`);
      await ecrire(ctx, p, request);
      return p;
    });
    return reply.header('cache-control', 'no-store').send(salonPublic(party, request, jetonDe(request)));
  });

  /** Un joueur assis décide pour un autre : qui demande, et de qui il parle. */
  async function autrui(request: FastifyRequest): Promise<{ p: StoredParty; moi: StoredSeat; seat: StoredSeat }> {
    const body = parseOrMessages(PartySeatSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const p = await charger(ctx, request);
    const moi = maBanniere(p, request);
    if (p.statut === 'salon') fail('partie_non_lancee', MESSAGES_PARTIE.nonLancee);
    if (p.statut === 'terminee') fail('partie_terminee', MESSAGES_PARTIE.terminee);
    if (estConfiee(moi)) fail('commande_refusee', MESSAGES_PARTIE.reprendreDabord);
    const seat = p.joueurs.find((s) => s.slot === body.value.slot);
    if (seat === undefined) fail('requete_invalide', MESSAGES_PARTIE.banniereInconnue);
    if (seat.slot === moi.slot) fail('commande_refusee', MESSAGES_PARTIE.cEstVous);
    if (seat.kind !== 'humain') fail('commande_refusee', MESSAGES_PARTIE.dejaConfiee);
    moi.dernierVuLe = new Date().toISOString();
    return { p, moi, seat };
  }

  /* ── S'asseoir en cours de route, ou retrouver sa place ───────────────── */

  app.post(`${PARTIES_API.racine}/:code/prendre`, async (request, reply) => {
    const body = parseOrMessages(TakeSeatSchema, request.body);
    if (!body.ok) fail('requete_invalide', body.messages[0], { champs: body.champs });
    const { slot, nom } = body.value;
    if (nom !== undefined) exigerNomCorrect(publique, nom);

    const { party, secret } = await verrou(codeDe(request), async () => {
      const p = await charger(ctx, request);
      if (p.statut === 'terminee') fail('partie_terminee', MESSAGES_PARTIE.terminee);
      const seat = p.joueurs.find((s) => s.slot === slot);
      if (seat === undefined) fail('requete_invalide', MESSAGES_PARTIE.banniereInconnue);
      const tenue = seatOfToken(p, jetonDe(request)) ?? seatOfIdentity(p, request.identity);
      if (tenue !== null && tenue.slot !== slot) fail('commande_refusee', MESSAGES_PARTIE.dejaAssis(tenue.nom));
      if (seat.kind === 'libre') fail('requete_invalide', MESSAGES_PARTIE.placeAComposer);

      const nouveau = seat.jeton === null;
      if (publique && tenue === null && estPresent(p, slot)) fail('banniere_prise', PLACE_OCCUPEE);
      if (p.statut === 'salon' && nouveau) fail('banniere_prise', MESSAGES_PARTIE.placeOrdinateur);
      const ancienNom = seat.nom ?? seat.slot;
      // Retrouver sa place rend la même clef : l'autre appareil garde la sienne.
      if (seat.identite === p.hote) p.hote = request.identity;
      seat.jeton ??= jeton();
      seat.identite = request.identity;
      seat.dernierVuLe = new Date().toISOString();
      if (nouveau) seat.nom = nom ?? ancienNom;

      if (p.statut === 'en_cours') {
        const world = await mondes.de(p);
        if (nouveau && deserializeState(p.etat ?? '').players[slot]?.alive !== true) fail('commande_refusee', MESSAGES_PARTIE.maisonEteinte);
        const qui = seat.nom ?? slot;
        /* entre inconnus, le même nom ne prouve pas que c'est la même personne */
        const annonce = !nouveau ? `${qui} retrouve sa bannière sur un autre appareil.` : publique && ancienNom.startsWith(qui) ? `${qui} s’assoit à la table.` : qui === ancienNom ? `${qui} est de retour et reprend sa bannière.` : `${qui} s’assoit à la table et prend la bannière de ${ancienNom}.`;
        if (tenue === null || seat.kind === 'ia') passerLaMain(p, seat, 'humain', world, annonce);
      } else p.seq += 1;
      await ecrire(ctx, p, request);
      return { party: p, secret: seat.jeton };
    });

    const payload: PartyJoinedPayload = { jeton: secret, slot, salon: salonPublic(party, request, secret) };
    return reply.header('cache-control', 'no-store').send(payload);
  });

  /* ── Revanche : les mêmes autour d'une table neuve ────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/revanche`, async (request, reply) => {
    const { party, secret } = await verrou(codeDe(request), async () => {
      const p = await charger(ctx, request);
      const seat = maBanniere(p, request);
      if (p.statut !== 'terminee') fail('commande_refusee', MESSAGES_PARTIE.pasFinie);
      // Le deuxième à la demander rejoint la table du premier.
      const deja = p.revanche === undefined ? null : await ctx.storage.getParty(p.revanche).catch(() => null);
      const neuve = deja ?? revancheDe(p, request, carteNeuve(p.setup.victoire, ctx.versions.carte), ctx.versions);
      if (deja === null) {
        await ouvrirLaTable(neuve, request);
        p.revanche = neuve.code;
        await ecrire(ctx, p, request);
      }
      // Il a pu quitter la table neuve : il y revient par la porte, comme les autres.
      return { party: neuve, secret: neuve.joueurs.find((s) => s.slot === seat.slot && s.kind === 'humain' && s.identite === seat.identite)?.jeton ?? null };
    });

    const payload: PartyRematchPayload = { code: party.code, lien: lienDe(request, party.code), jeton: secret, salon: salonPublic(party, request, secret) };
    return reply.code(201).header('cache-control', 'no-store').send(payload);
  });

  /* ── « J'ai vu » : la fenêtre du retour est fermée ────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/vu`, async (request, reply) => {
    await verrou(codeDe(request), async () => {
      const p = await charger(ctx, request);
      const seat = maBanniere(p, request);
      if (!seat.avis?.length) return;
      delete seat.avis;
      await ecrire(ctx, p, request);
    });
    return reply.code(204).header('cache-control', 'no-store').send();
  });

  /* ── Reprendre sa bannière ────────────────────────────────────────────── */

  app.post(`${PARTIES_API.racine}/:code/reprendre`, async (request, reply) => {
    const code = codeDe(request);

    const party = await verrou(code, async () => {
      const p = await charger(ctx, request);
      const seat = maBanniere(p, request);
      if (p.statut === 'terminee') fail('partie_terminee', MESSAGES_PARTIE.terminee);
      if (!estConfiee(seat)) fail('commande_refusee', MESSAGES_PARTIE.rienAReprendre);

      const world = await mondes.de(p);
      seat.dernierVuLe = new Date().toISOString();
      passerLaMain(p, seat, 'humain', world, `${seat.nom ?? seat.slot} est de retour et reprend sa bannière.`);
      await ecrire(ctx, p, request);
      return p;
    });

    return reply
      .header('cache-control', 'no-store')
      .send(salonPublic(party, request, jetonDe(request)));
  });
}

/* ══════════════════════════ Messages français ═════════════════════════════ */

const MESSAGES_PARTIE = {
  stockage:
    "Le stockage des parties en ligne est momentanément indisponible. Rien n'est perdu : réessayez dans un instant.",
  codeIntrouvable:
    "Impossible de tirer un code de partie libre. Réessayez : c'est très inhabituel.",
  introuvable:
    "Cette partie n'existe pas, ou son code a été mal recopié. Les codes ressemblent à « FOREZ-7K2P ».",
  dejaLancee: 'Les bannières sont déjà levées : le salon est clos.',
  pageDepassee: 'Le jeu a été amélioré depuis que cette page est ouverte. Rechargez-la pour entrer dans la partie.',
  nonLancee: "La partie n'a pas encore commencé : l'hôte n'a pas levé les bannières.",
  terminee: 'Cette partie est terminée.',
  pasFinie: 'On ne demande pas sa revanche avant d’avoir fini de perdre.',
  banniereInconnue: "Cette bannière n'existe pas dans cette partie.",
  banniereOccupee: 'Cette bannière vient d’être prise par un autre cousin. Choisissez-en une autre.',
  banniereHumaine: "Cette bannière est tenue par un joueur : on ne la confie pas à l'IA.",
  jetonManquant:
    "Ce navigateur ne possède pas de bannière dans cette partie. Ouvrez le lien partagé et choisissez-en une.",
  jetonInconnu:
    "Ce jeton ne correspond à aucune bannière de cette partie. Le lien a peut-être changé de partie.",
  jetonMalforme:
    'Le jeton de joueur envoyé est illisible : trente-deux caractères hexadécimaux sont attendus.',
  reserveHote: "Seul l'hôte de la partie peut faire cela.",
  cleAutreJoueur: "Cette clef d'idempotence appartient à une autre bannière.",
  refusee: 'Le moteur a refusé cette action.',
  pasDeRemiseAZero: 'On ne recommence pas une partie en cours : il faut en lancer une neuve.',
  troupesDenFace: "Ces troupes ne sont pas les vôtres : c'est à l'ordinateur de les mener.",
  dejaJoue: (nom: string | null): string => `${nom ?? 'Ce joueur'} vient de jouer : il n’y a plus de tour à passer.`,
  cEstVous: 'C’est votre propre bannière. Pour partir, choisissez « Quitter la partie ».',
  dejaAssis: (nom: string | null): string => `Vous tenez déjà une bannière dans cette partie${nom === null ? '' : `, sous le nom de ${nom}`}.`,
  placeAComposer: 'Cette place est libre : choisissez d’abord votre cousin.',
  placeOrdinateur: 'Cette place est donnée à l’ordinateur. Vous pourrez la prendre dès que la partie sera lancée.',
  maisonEteinte: 'Cette maison est tombée : choisissez-en une autre.',
  dejaConfiee: "L'ordinateur tient déjà cette bannière.",
  reprendreDabord: "L'ordinateur tient votre bannière : reprenez-la d'abord.",
  rienAReprendre: "Votre bannière est bien à vous : il n'y a rien à reprendre.",
  enRetard: (attendu: number, reel: number): string =>
    `Votre écran date du coup n° ${String(attendu)} ; la partie en est au n° ${String(
      reel,
    )}. L'état à jour est joint : rejouez votre coup si vous le souhaitez toujours.`,
} as const;

/* ══════════════════════════ Refus « pas ton tour » ════════════════════════ */

/**
 * `pas_ton_tour`, servi en **403**.
 *
 * Un seul endroit de tout le service s'écarte de `ERROR_STATUS` : celui-ci.
 * La table du contrat (`packages/protocol/src/api.ts`) est explicitement
 * intitulée « Statut HTTP **recommandé** » et propose `409` ; la règle de jeu,
 * elle, est une question d'autorisation — « seul le joueur actif peut jouer »
 * — et se dit `403`. Le **code** d'erreur reste celui du contrat gelé, qui est
 * ce sur quoi le client branche ; seul le statut change. Revenir à la
 * recommandation ne coûte qu'une ligne : supprimer cette classe et rétablir
 * `fail('pas_ton_tour', …)`.
 */
class PasTonTour extends HttpError {
  override readonly status: number = 403;

  constructor(message: string) {
    super('pas_ton_tour', message);
  }
}

/* ══════════════════════════ Verrou par partie ═════════════════════════════ */

/**
 * Sérialise les opérations d'une même partie. Chaque code porte une chaîne de
 * promesses : la suivante n'attaque le stockage qu'une fois la précédente
 * terminée, succès ou échec.
 */
const chaines = new Map<string, Promise<unknown>>();

async function verrou<T>(code: string, travail: () => Promise<T>): Promise<T> {
  const precedent = chaines.get(code) ?? Promise.resolve();
  // `then(travail, travail)` : l'échec du précédent ne bloque pas le suivant.
  const suivant = precedent.then(travail, travail);
  const silencieux = suivant.then(
    () => undefined,
    () => undefined,
  );
  chaines.set(code, silencieux);
  // La dernière opération de la file libère l'entrée : la carte ne gonfle pas
  // avec le nombre de parties ouvertes une seule fois.
  void silencieux.then(() => {
    if (chaines.get(code) === silencieux) chaines.delete(code);
  });
  return await suivant;
}

/* ══════════════════════════ Lecture / écriture ════════════════════════════ */

function codeDe(request: FastifyRequest): string {
  const params = parseOrMessages(PartyParamsSchema, request.params);
  if (!params.ok) fail('code_invalide', params.messages[0]);
  return params.value.code;
}

async function charger(ctx: ServerContext, request: FastifyRequest): Promise<StoredParty> {
  const code = codeDe(request);
  let party: StoredParty | null;
  try {
    party = await ctx.storage.getParty(code);
  } catch (err) {
    request.log.error({ raison: describe(err) }, 'lecture de partie impossible');
    throw new HttpError('stockage_indisponible', MESSAGES_PARTIE.stockage);
  }
  if (party === null) ctx.devinettes?.ratee(request);
  /* qui est assis n'a rien à deviner : les autres joueurs de la même adresse ne paient pas pour lui */
  if (ctx.devinettes?.trop(request) && (party === null || (seatOfToken(party, jetonDe(request)) ?? seatOfIdentity(party, request.identity)) === null)) fail('trop_de_requetes', MESSAGES.tropDeRequetes);
  if (party === null) fail('partie_introuvable', MESSAGES_PARTIE.introuvable);
  return party;
}

async function ecrire(
  ctx: ServerContext,
  party: StoredParty,
  request: FastifyRequest,
): Promise<void> {
  try {
    await ctx.storage.putParty(party);
  } catch (err) {
    request.log.error({ raison: describe(err) }, 'écriture de partie impossible');
    throw new HttpError('stockage_indisponible', MESSAGES_PARTIE.stockage);
  }
  void sonner(ctx, party, request);
  if (party.statut === 'terminee') void ctx.classement.partieEnLigne(party);
}

/* ══════════════════════════ Jetons et identité ════════════════════════════ */

/** Secret de 32 caractères hexadécimaux. */
function jeton(): string {
  return randomBytes(16).toString('hex');
}

/** Jeton présenté par la requête, s'il est bien formé. */
function jetonDe(request: FastifyRequest): string | null {
  const brut = request.headers[PLAYER_TOKEN_HEADER];
  const valeur = Array.isArray(brut) ? brut[0] : brut;
  if (typeof valeur !== 'string') return null;
  const verdict = PartyTokenSchema.safeParse(valeur);
  return verdict.success ? verdict.data : null;
}

/**
 * La bannière du demandeur.
 *
 * Un jeton **présenté fait foi, et seul foi** : mal formé ou inconnu, il est
 * refusé sans repli sur le cookie (`docs/04-MULTIJOUEUR.md` §4, « le jeton
 * doit correspondre à une bannière de cette partie »). Se rabattre en silence
 * sur l'identité du navigateur ferait passer pour valide un jeton qui ne l'est
 * pas, et masquerait un client cassé.
 *
 * Sans en-tête du tout, l'identité anonyme du cookie suffit : c'est ce qui
 * permet de retrouver sa partie après avoir vidé le stockage local.
 */
function maBanniere(party: StoredParty, request: FastifyRequest): StoredSeat {
  const brut = request.headers[PLAYER_TOKEN_HEADER];
  const entete = Array.isArray(brut) ? brut[0] : brut;
  if (typeof entete === 'string' && entete.trim().length > 0) {
    const verdict = PartyTokenSchema.safeParse(entete);
    if (!verdict.success) fail('jeton_invalide', MESSAGES_PARTIE.jetonMalforme);
    const parJeton = seatOfToken(party, verdict.data);
    if (parJeton === null) fail('jeton_invalide', MESSAGES_PARTIE.jetonInconnu);
    return parJeton;
  }
  const parIdentite = seatOfIdentity(party, request.identity);
  if (parIdentite !== null) return parIdentite;
  fail('jeton_invalide', MESSAGES_PARTIE.jetonManquant);
}

/**
 * Un appareil entré par le lien privé n'a pour lui que la clef de la bannière.
 * On retient qu'il la tient : sans cela, la partie manquerait à SES parties en
 * cours, et il ne la retrouverait plus le jour où son stockage s'efface.
 */
async function retenirAppareil(
  ctx: ServerContext,
  vue: StoredParty,
  request: FastifyRequest,
): Promise<void> {
  const seat = seatOfToken(vue, jetonDe(request));
  if (seat === null || seatOfIdentity(vue, request.identity)?.slot === seat.slot) return;
  if (Object.keys(vue.appareils ?? {}).length >= MAX_APPAREILS) return;
  await verrou(vue.code, async () => {
    const p = await charger(ctx, request);
    const tenue = seatOfToken(p, jetonDe(request));
    if (tenue === null) return;
    p.appareils = { ...p.appareils, [request.identity]: tenue.slot };
    await ecrire(ctx, p, request);
  }).catch(() => undefined); // déjà consigné, et ce n'est pas une raison de refuser la lecture
}

/** Vrai si le demandeur est l'hôte : par son jeton d'hôte ou par son identité. */
function estHote(party: StoredParty, request: FastifyRequest): boolean {
  const presente = jetonDe(request);
  if (presente !== null && presente === party.jetonHote) return true;
  return request.identity.length > 0 && request.identity === party.hote;
}

function exigerHote(party: StoredParty, request: FastifyRequest): void {
  if (!estHote(party, request)) fail('reserve_a_l_hote', MESSAGES_PARTIE.reserveHote);
}

/** L'hôte s'en va : les clefs passent au premier cousin encore assis. */
function transmettreLHote(party: StoredParty, seat: StoredSeat, request: FastifyRequest): void {
  if (!estHote(party, request)) return;
  const suivant = party.joueurs.find((s) => s.slot !== seat.slot && s.identite !== null && s.identite !== party.hote);
  if (suivant?.identite) party.hote = suivant.identite;
}

/** Ce que la bannière apprendra à son retour. Au-delà de vingt, il a compris l'idée. */
function noterAvis(seat: StoredSeat, quoi: PartySeatNotice['quoi'], moi: StoredSeat, jour: number): void {
  seat.avis = [...(seat.avis ?? []), { quoi, par: moi.nom ?? moi.slot, jour, le: new Date().toISOString() }].slice(-20);
}

/* ══════════════════════════ Codes et liens ════════════════════════════════ */

/** `FOREZ-7K2P` : un préfixe du pays, un suffixe sans caractère ambigu. */
function tirerCode(): string {
  const prefixe = PARTY_CODE_PREFIXES[randomInt(0, PARTY_CODE_PREFIXES.length)];
  let suffixe = '';
  for (let i = 0; i < 4; i++) {
    suffixe += PARTY_CODE_ALPHABET[randomInt(0, PARTY_CODE_ALPHABET.length)];
  }
  return `${prefixe}-${suffixe}`;
}

/** Origine réelle de la requête, proxy Railway compris. */
function lienDe(request: FastifyRequest, code: string): string {
  const proto = premier(request.headers['x-forwarded-proto']) ?? request.protocol;
  const hote = premier(request.headers['x-forwarded-host']) ?? request.headers.host ?? 'localhost';
  return partyLink(`${proto}://${hote}`, code);
}

function premier(valeur: string | string[] | undefined): string | null {
  if (valeur === undefined) return null;
  const texte = Array.isArray(valeur) ? valeur[0] : valeur;
  const coupe = texte.split(',')[0].trim();
  return coupe.length > 0 ? coupe : null;
}

/* ══════════════════════════ Triche ════════════════════════════════════════ */

/**
 * Deux ordres que le moteur accepte et qu'aucun écran n'envoie.
 *
 * `StartGame` remplacerait la partie de tout le monde par une neuve. Et en
 * bataille, le moteur applique l'ordre à la pile active sans demander à qui
 * elle est : on ferait se rendre l'armée d'en face. Ses troupes, comme les
 * gardes neutres, sont menées par `chooseCombatAction`, que le navigateur
 * appelle aussi ; tout autre choix est refusé.
 */
function refuserTriche(state: GameState, commande: Command, moi: PlayerId): void {
  if (commande.type === 'StartGame') fail('commande_refusee', MESSAGES_PARTIE.pasDeRemiseAZero);
  const { combat } = state;
  if (commande.type !== 'CombatAction' || combat === null) return;
  const mien = combat.attacker.player === moi ? 0 : 1;
  const { action } = commande;
  /* Ranger, donner le signal et viser à la catapulte n'attendent le tour de personne, mais on ne touche qu'aux siens. */
  if (action.kind === 'start') return;
  if (action.kind === 'place' || action.kind === 'aim') {
    if (action.kind === 'aim' ? mien !== 0 : findUnit(combat, action.unit)?.side !== mien) fail('commande_refusee', MESSAGES_PARTIE.troupesDenFace);
    return;
  }
  const pile = activeUnit(combat);
  if (pile === null || pile.side === mien) return;
  /* Le choix passe par le même JSON que l'ordre reçu : une invocation porte « target: undefined »,
     clef qui ne survit pas au voyage, et l'on refuserait à jamais le seul coup permis. */
  const attendu: unknown = JSON.parse(JSON.stringify(chooseCombatAction(state, combat)));
  if (!isDeepStrictEqual(action, attendu)) {
    fail('commande_refusee', MESSAGES_PARTIE.troupesDenFace);
  }
}

/* ══════════════════════════ Salon : cohérence ═════════════════════════════ */

/** Une soirée se joue sur son petit pays, une grande partie sur la carte du jour. */
const carteNeuve = (victoire: GameSetup['victory'], duJour: string): string => (victoire === 'conquerant' ? CARTE_DE_SOIREE : duJour);

/** La même table, remise à neuf : mêmes cousins, mêmes clans, mêmes réglages, et une graine que personne n'a vue. */
function revancheDe(p: StoredParty, request: FastifyRequest, carte: string, versions: StoredParty['versions']): StoredParty {
  const now = new Date().toISOString();
  const departs = departsDe(carte);
  const pris = new Set<string | null>();
  const depart = (s: StoredSeat): StartKey | null => {
    // La carte a pu changer depuis : qui partait d'ailleurs reçoit un départ libre.
    const d = s.depart !== null && departs.includes(s.depart) && !pris.has(s.depart) ? s.depart : (departs.find((k) => !pris.has(k) && !p.joueurs.some((x) => x.depart === k)) ?? departs.find((k) => !pris.has(k)) ?? null);
    pris.add(d);
    return d;
  };
  return {
    code: '',
    hote: request.identity,
    jetonHote: jeton(),
    setup: { ...p.setup, graine: randomInt(0, 1_000_000_000) },
    statut: 'salon',
    seq: 0,
    activePlayer: null,
    versions: { ...versions, carte },
    joueurs: p.joueurs.map((s) => {
      const place = { ...emptySeat(s.slot), faction: s.faction, heros: s.heros, avatar: s.avatar, depart: depart(s), pret: true };
      // Un absent confié à l'ordinateur a toujours sa clef : la revanche est aussi pour lui.
      if (s.jeton !== null) return { ...place, kind: 'humain', nom: s.nom, identite: s.identite, jeton: jeton() };
      return { ...place, kind: 'ia', nom: `${HEROES[s.heros ?? '']?.name ?? s.slot} (ordinateur)`, profilIa: s.profilIa ?? 'equilibre' };
    }),
    ...(p.appareils ? { appareils: { ...p.appareils } } : {}),
    etat: null,
    hash: null,
    instantanes: [],
    commandes: [],
    creeLe: now,
    majLe: now,
    termineeLe: null,
    gagnant: null,
  };
}

/** Refuse un héros, une position ou une faction incompatibles avec la bannière. */
function verifierChoix(
  party: StoredParty,
  slot: PlayerId,
  heros: string,
  depart: StartKey,
  faction: FactionId,
): void {
  if (!departsDe(party.versions.carte).includes(depart)) {
    fail('requete_invalide', 'Cette position de départ n’est pas sur la carte de cette partie.');
  }
  const def = HEROES[heros];
  if (def === undefined) {
    fail('requete_invalide', `Le héros « ${heros} » n'existe pas dans ce jeu.`);
  }
  if (def.faction !== faction) {
    fail(
      'requete_invalide',
      `${def.name} ne sert pas cette maison : choisissez un héros de la maison retenue.`,
    );
  }
  for (const autre of party.joueurs) {
    if (autre.slot === slot || autre.kind === 'libre') continue;
    if (autre.heros === heros) {
      fail('banniere_prise', `${def.name} a déjà été choisi par ${autre.nom ?? 'une autre bannière'}.`);
    }
    if (autre.depart === depart) {
      fail(
        'banniere_prise',
        `Cette position de départ est déjà tenue par ${autre.nom ?? 'une autre bannière'}.`,
      );
    }
  }
}

/** Remplit une bannière libre avec une IA cohérente : maison, héros, départ. */
function remplirIa(party: StoredParty, seat: StoredSeat, profil: AiProfile, publique = false): void {
  const index = party.joueurs.findIndex((s) => s.slot === seat.slot);
  const faction = clanDeLOrdinateur(publique, FACTION_IDS[index % FACTION_IDS.length]!, party.joueurs.filter((s) => s.slot !== seat.slot && s.kind !== 'libre').map((s) => s.faction));
  const prisHeros = new Set(
    party.joueurs.filter((s) => s.slot !== seat.slot).map((s) => s.heros ?? ''),
  );
  const prisDepart = new Set(
    party.joueurs.filter((s) => s.slot !== seat.slot).map((s) => s.depart ?? ''),
  );
  const heros = heroesOf(faction).find((h) => !prisHeros.has(h.id))?.id ?? heroesOf(faction)[0].id;
  const departs = departsDe(party.versions.carte);
  const depart = departs.find((k) => !prisDepart.has(k)) ?? departs[index];

  seat.jeton = null;
  seat.identite = null;
  seat.nom = `${HEROES[heros]?.name ?? seat.slot} (ordinateur)`;
  seat.faction = faction;
  seat.heros = heros;
  seat.avatar = heros;
  seat.depart = depart;
  seat.kind = 'ia';
  seat.profilIa = profil;
  seat.pret = true;
  seat.dernierVuLe = null;
}

/** Ce qui empêche encore de lever les bannières, en français. */
function obstaclesDe(party: StoredParty): string[] {
  const out: string[] = [];
  const occupees = party.joueurs.filter((s) => s.kind !== 'libre');
  if (occupees.length < 2) {
    out.push('Il faut au moins deux bannières tenues pour lancer la partie.');
  }
  if (!occupees.some((s) => s.kind === 'humain')) {
    out.push('Au moins une bannière doit être tenue par un joueur.');
  }
  const departs = new Set<string>();
  const heros = new Set<string>();
  for (const seat of occupees) {
    if (seat.faction === null || seat.heros === null || seat.depart === null || seat.nom === null) {
      out.push(`La bannière ${seat.slot} n'a pas fini de se composer.`);
      continue;
    }
    if (departs.has(seat.depart)) out.push('Deux bannières partent de la même position.');
    departs.add(seat.depart);
    if (heros.has(seat.heros)) out.push('Deux bannières ont choisi le même héros.');
    heros.add(seat.heros);
  }
  const enAttente = occupees.filter((s) => s.kind === 'humain' && !s.pret);
  for (const seat of enAttente) {
    out.push(`${seat.nom ?? seat.slot} n'a pas confirmé son choix.`);
  }
  return out;
}

/** Compose le `GameSetup` à partir des bannières tenues. */
function setupDe(party: StoredParty): GameSetup {
  const players: GameSetup['players'] = [];
  for (const seat of party.joueurs) {
    if (seat.kind === 'libre') continue;
    if (seat.faction === null || seat.heros === null || seat.depart === null) continue;
    players.push({
      id: seat.slot,
      name: seat.nom ?? seat.slot,
      faction: seat.faction,
      kind: seat.kind,
      ...(seat.kind === 'ia' ? { aiProfile: seat.profilIa ?? 'equilibre' } : {}),
      start: seat.depart,
      hero: seat.heros,
    });
  }
  return {
    seed: party.setup.graine,
    mapVersion: party.versions.carte,
    contentVersion: party.versions.contenu,
    duration: party.setup.duree,
    victory: party.setup.victoire,
    players,
  };
}

/* ══════════════════════════ Tours joués par le serveur ════════════════════ */

interface ToursIa {
  state: GameState;
  joues: PlayerId[];
  journal: GameState['journal'];
}

/**
 * Déroule les bannières confiées à l'IA tant qu'elles sont actives. Chaque
 * tour passe par `jouerTour`, qui rend la main même si l'ordinateur s'emmêle.
 */
function deroulerIa(party: StoredParty, depart: GameState, world: WorldMap): ToursIa {
  let state = depart;
  const joues: PlayerId[] = [];
  const journal: GameState['journal'] = [];
  invalidateWorldCache(world);

  for (let garde = 0; garde < MAX_TOURS_IA; garde++) {
    if (state.phase === 'termine') break;
    // Une bannière confiée garde son jeton : son cousin peut encore revenir.
    if (!party.joueurs.some((s) => s.jeton !== null && state.players[s.slot]?.alive === true)) {
      clore(state);
      break;
    }
    const actif = state.activePlayer;
    const seat = party.joueurs.find((s) => s.slot === actif);
    if (seat === undefined || seat.kind !== 'ia') break;

    const avant = state.journal.length;
    state = jouerTour(state, world, actif).state;

    journal.push(...state.journal.slice(avant));
    joues.push(actif);
  }

  return { state, joues, journal };
}

/**
 * Plus un cousin en lice : l'ordinateur jouerait seul, huit tours par requête,
 * sans que personne ne puisse finir la partie. On la clôt, au renom.
 */
function clore(state: GameState): void {
  const gagnant = standings(state).find((r) => state.players[r.player]?.alive === true)?.player ?? null;
  state.phase = 'termine';
  state.combat = null;
  state.winner = gagnant;
  state.endReason = 'Plus aucun cousin en lice : l’ordinateur garde le Forez.';
  state.journal.push({ turn: state.turn, player: null, text: state.endReason, kind: 'danger' });
  state.hash = stateHash(state);
}

/**
 * Une bannière change de mains entre un cousin et l'ordinateur, puis les tours
 * d'ordinateur en attente se jouent. La date du dernier ordre ne bouge que si
 * l'un d'eux a joué : partir ou revenir ne rallonge l'attente de personne.
 */
function passerLaMain(
  party: StoredParty,
  seat: StoredSeat,
  kind: 'humain' | 'ia',
  world: WorldMap,
  annonce: string,
): void {
  seat.kind = kind;
  seat.profilIa = kind === 'ia' ? 'equilibre' : null;
  const state = deserializeState(party.etat ?? '');
  const joueur = state.players[seat.slot];
  joueur.kind = kind;
  joueur.name = seat.nom ?? joueur.name;
  if (kind === 'ia') joueur.aiProfile = 'equilibre';
  else delete joueur.aiProfile;
  state.journal.push({ turn: state.turn, player: null, text: annonce, kind: 'info' });
  state.hash = stateHash(state);

  const tours = deroulerIa(party, state, world);
  party.seqJeu ??= party.seq;
  party.seq += 1;
  if (tours.joues.length > 0) party.seqJeu = party.seq;
  if (tours.joues.length > 0) party.majLe = new Date().toISOString();
  enregistrerEtat(party, tours.state, true);
}

/** Laisse partir un cousin d'une partie dont la carte est perdue. */
function siCartePerdue(err: unknown): null {
  if (err instanceof HttpError && err.code === 'versions_incompatibles') return null;
  throw err;
}

/**
 * Fixe l'état courant, l'`activePlayer`, le statut, et pose un instantané si
 * la spécification le demande : à chaque fin de tour, et toutes les vingt
 * commandes.
 */
function enregistrerEtat(party: StoredParty, state: GameState, finDeTour: boolean): void {
  sonnerLaCloche(party, state, new Date().toISOString());
  const serialise = serializeState(state);
  party.etat = serialise;
  party.hash = state.hash;
  party.activePlayer = state.activePlayer;

  if (state.phase === 'termine') {
    party.statut = 'terminee';
    party.gagnant = state.winner;
    party.termineeLe = new Date().toISOString();
  }

  const periodique = party.seq % SNAPSHOT_EVERY === 0;
  if (finDeTour || periodique) {
    party.instantanes.push({
      seq: party.seq,
      etat: serialise,
      hash: state.hash,
      creeLe: party.majLe,
    });
    if (party.instantanes.length > MAX_SNAPSHOTS) {
      party.instantanes = party.instantanes.slice(-MAX_SNAPSHOTS);
    }
  }
}

/* ══════════════════════════ Projections publiques ═════════════════════════ */

/** Une bannière, telle que tout le monde peut la voir. Jamais le jeton. */
function seatPublic(seat: StoredSeat, index: number, moi: boolean, eteinte = false): PartySeatPublic {
  return {
    slot: seat.slot,
    couleur: COULEURS_BANNIERES[index] ?? COULEURS_BANNIERES[0],
    kind: seat.kind,
    nom: seat.nom,
    faction: seat.faction,
    heros: seat.heros,
    avatar: seat.avatar,
    depart: seat.depart,
    profilIa: seat.profilIa,
    pret: seat.pret,
    moi,
    dernierVuLe: seat.dernierVuLe,
    confiee: estConfiee(seat),
    ...(eteinte ? { eteinte } : {}),
  };
}

function salonPublic(
  party: StoredParty,
  request: FastifyRequest,
  jetonConnu: string | null,
): PartySalonPayload {
  const presente = jetonConnu ?? jetonDe(request);
  const mien = seatOfToken(party, presente) ?? seatOfIdentity(party, request.identity);
  // Seul un nouveau venu choisit une place : lui seul a besoin de savoir lesquelles sont tombées.
  const maisons = mien === null && party.statut === 'en_cours' && party.etat !== null ? deserializeState(party.etat).players : null;

  return {
    code: party.code,
    lien: lienDe(request, party.code),
    statut: party.statut,
    seq: party.seq,
    activePlayer: party.activePlayer,
    bannieres: party.setup.bannieres,
    duree: party.setup.duree,
    victoire: party.setup.victoire,
    graine: party.setup.graine,
    joueurs: party.joueurs.map((s, i) => seatPublic(s, i, mien !== null && s.slot === mien.slot, maisons?.[s.slot]?.alive === false)),
    hote: estHote(party, request),
    monSlot: mien?.slot ?? null,
    ...(mien?.avis?.length ? { avis: mien.avis } : {}),
    creeLe: party.creeLe,
    majLe: party.majLe,
    gagnant: party.gagnant,
    obstacles: party.statut === 'salon' ? obstaclesDe(party) : [],
    versions: { ...party.versions },
  };
}

/** Une page ouverte avant la défense jouée ne sait pas montrer une bataille qu'elle ne mène pas : elle proposerait de la livrer. */
const aJour = (request: FastifyRequest): boolean => request.headers[REMPARTS_HEADER] !== undefined;

/** Une page ouverte avant des règles neuves ne sait pas lire une partie qui les suit : on lui dit de se recharger, pas de réessayer. */
const saitJouer = (request: FastifyRequest, etat: string): boolean => (deserializeState(etat).regles ?? 1) <= (Number(request.headers[REGLES_HEADER]) || 4);

/**
 * L'état, vu par une bannière : `equite.ts` en retire ce qu'elle n'a pas à
 * savoir. L'empreinte renvoyée reste celle de l'état autoritaire : le client ne
 * doit pas la recalculer sur ce qu'il reçoit.
 */
function etatPublic(party: StoredParty, moi: PlayerId, world: WorldMap, depuis: number, pageAJour: boolean): PartyStatePayload {
  const state = deserializeState(party.etat ?? '{}');
  masquerPour(state, moi, world, pageAJour && voitLaBataille(party, moi));
  const defense = defensePublique(party, moi);
  const coups = depuis < 0 ? [] : coupsDepuis(party, moi, depuis);

  const mien = party.joueurs.find((s) => s.slot === moi) ?? null;
  return {
    code: party.code,
    seq: party.seq,
    statut: party.statut,
    activePlayer: party.activePlayer,
    monSlot: moi,
    monTour: party.statut === 'en_cours' && party.activePlayer === moi,
    setup: setupDe(party),
    etat: serializeState(state),
    hash: party.hash ?? state.hash,
    brouillardMasque: party.joueurs.some((s) => s.slot !== moi && s.kind !== 'libre'),
    joueurs: party.joueurs.map((s, i) => seatPublic(s, i, mien !== null && s.slot === mien.slot)),
    updatedAt: party.majLe,
    majLe: party.majLe,
    gagnant: party.gagnant,
    ...(mien?.avis?.length ? { avis: mien.avis } : {}),
    ...(defense ? { defense } : {}),
    ...(coups.length ? { coups } : {}),
  };
}

function reponseCommande(
  party: StoredParty,
  moi: PlayerId,
  world: WorldMap,
  rejeu: boolean,
  journal: string[],
  toursIa: PlayerId[],
  depuis: number,
  pageAJour: boolean,
): PartyCommandPayload {
  return {
    ok: true,
    rejeu,
    seq: party.seq,
    activePlayer: party.activePlayer,
    monTour: party.statut === 'en_cours' && party.activePlayer === moi,
    journal,
    toursIa,
    etat: etatPublic(party, moi, world, depuis, pageAJour),
  };
}
