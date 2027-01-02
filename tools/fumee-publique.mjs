#!/usr/bin/env node
/**
 * Le site public, une fois en ligne : ce que seul le vrai hébergement peut dire.
 *
 *   ADRESSE_PUBLIQUE=https://… node tools/fumee-publique.mjs
 *
 * Le jeu au clic se contrôle avant, sur cette machine (`tools/edition/parcours.mjs`) ; ici, le service, sa base, ses
 * pages, ses fichiers, une table jouée, et surtout les limites : elles lisent l'adresse du visiteur dans `X-Real-IP`.
 * Si l'hébergeur laissait passer celle qu'un visiteur s'invente, elles ne protégeraient plus rien.
 */
import { bocal, poster } from './partie-en-ligne.mjs';

const base = (process.env.ADRESSE_PUBLIQUE ?? process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) throw new Error('ADRESSE_PUBLIQUE=https://… attendue');
let echecs = 0;
const exige = (ok, texte) => {
  console.log(`  ${ok ? '✓' : '✗'} ${texte}`);
  if (!ok) echecs += 1;
};
const lire = async (chemin, headers = {}) => {
  const r = await fetch(`${base}${chemin}`, { headers, redirect: 'manual' });
  return { statut: r.status, tetes: r.headers, texte: await r.text() };
};

const sante = JSON.parse((await lire('/health')).texte);
exige(sante.ok === true && sante.edition === 'publique', `édition publique, révision ${String(sante.commit).slice(0, 7)}`);
exige(sante.base === 'postgres' || base.includes('127.0.0.1'), `base : ${sante.base}`);

const page = await lire('/');
exige(page.statut === 200 && page.texte.includes('Lords of Forez') && page.texte.includes('lang="en"'), 'l’accueil est en anglais, sous son titre');
exige(page.tetes.getSetCookie().length === 0, 'aucun cookie avant la première partie');
exige(/frame-ancestors 'self'/.test(page.tetes.get('content-security-policy') ?? ''), 'les cadres sont limités à nos invités');
if (base.startsWith('https')) exige(Boolean(page.tetes.get('strict-transport-security')), 'toujours en https');
const fichiers = [...page.texte.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
const servis = await Promise.all(fichiers.map((f) => lire(f)));
exige(fichiers.length > 5 && servis.every((r) => r.statut === 200 && /immutable/.test(r.tetes.get('cache-control') ?? '')), `${fichiers.length} fichiers du jeu servis, et gardés par le navigateur`);

for (const chemin of ['/credits', '/privacy', '/legal', '/robots.txt']) exige((await lire(chemin)).statut === 200, chemin);
exige(!/\(address\)|example\.|undefined|null/.test((await lire('/legal')).texte), 'les mentions légales sont remplies');

/* une table jouée */
const [hote, ami] = [bocal(), bocal()];
const table = await poster(base, '/api/parties', { bannieres: 2, duree: 'eclair', victoire: 'conquerant' }, null, hote);
const P = `/api/parties/${table.corps?.code}`;
const a = await poster(base, `${P}/rejoindre`, { slot: 'P1', nom: 'Hugo', faction: 'granit', heros: 'thomas', depart: 'arconsat' }, null, hote);
const b = await poster(base, `${P}/rejoindre`, { slot: 'P2', nom: 'Isaure', faction: 'ermitage', heros: 'agathe', depart: 'viscomtat' }, null, ami);
const lancee = await poster(base, `${P}/lancer`, {}, a.corps?.jeton, hote);
exige(lancee.corps?.statut === 'en_cours', `une table à deux se lance (${[table, a, b, lancee].map((r) => r.statut).join(', ')})`);
if (lancee.corps?.statut === 'en_cours') {
  const pouls = async () => JSON.parse((await lire(`${P}/pouls`, { 'x-jeton-joueur': a.corps.jeton, ...hote.entete() })).texte);
  const avant = await pouls();
  const [jeton, jar] = avant.activePlayer === 'P1' ? [a.corps.jeton, hote] : [b.corps.jeton, ami];
  const coup = await poster(base, `${P}/commande`, { commande: { type: 'EndTurn' }, cleIdempotence: `fumee-${table.corps.code}`, seqAttendu: avant.seq }, jeton, jar);
  const apres = await pouls();
  exige(coup.statut === 200 && apres.seq > avant.seq && apres.activePlayer !== avant.activePlayer, 'un tour joué, la main passe à l’autre');
  /* la table d'essai ne reste pas ouverte à tous */
  await poster(base, `${P}/abandonner`, {}, a.corps.jeton, hote);
  await poster(base, `${P}/abandonner`, {}, b.corps.jeton, ami);
}

/* vingt-cinq mauvaises clefs, chacune sous une adresse inventée : si l'hébergeur les croit, rien ne les arrête */
const clef = { authorization: `Basic ${Buffer.from('essai:mauvaise-clef').toString('base64')}` };
const codes = [];
for (let i = 0; i < 25; i++) codes.push((await lire('/mesures', { ...clef, 'x-real-ip': `203.0.113.${i}`, 'x-forwarded-for': `198.51.100.${i}` })).statut);
exige(codes[0] === 401 && codes.at(-1) === 429, `une adresse inventée ne contourne pas les limites (${codes[0]} puis ${codes.at(-1)})`);

console.log(echecs ? `\n${echecs} contrôle(s) en échec` : '\nle site public répond comme prévu');
process.exit(echecs ? 1 : 0);
