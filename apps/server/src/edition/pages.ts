/**
 * Credits, privacy, legal notice: plain English pages, readable without the game.
 * The publisher's identity never enters this public repository: it is read from the service's settings.
 */
import type { FastifyInstance } from 'fastify';
import { AUTEURS_DES_SONS } from './auteurs.js';
import { DUREES } from './menage.js';

/** À remplir par le propriétaire dans les réglages du service ; `EDITEUR_MODE` vaut « particulier » ou « professionnel ». */
const CASES = ['EDITEUR_MODE', 'EDITEUR_NOM', 'EDITEUR_ADRESSE', 'EDITEUR_COURRIEL', 'EDITEUR_NUMERO', 'HEBERGEUR_ADRESSE'] as const;
type Case = (typeof CASES)[number];
export type Editeur = Partial<Record<Case, string>>;
export const editeurDuService = (env: NodeJS.ProcessEnv = process.env): Editeur => Object.fromEntries(CASES.flatMap((c) => (env[c]?.trim() ? [[c, env[c].trim()]] : [])));
/** Ce qui manque encore pour publier. Un particulier peut taire son nom : un courriel et l'hébergeur suffisent alors à l'écran. */
export function casesVides(e: Editeur): string[] {
  const exigees: readonly Case[] = e.EDITEUR_MODE === 'professionnel' ? CASES : ['EDITEUR_MODE', 'EDITEUR_COURRIEL', 'HEBERGEUR_ADRESSE'];
  return exigees.filter((c) => !e[c]);
}
const net = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${String(c.charCodeAt(0))};`);

const page = (titre: string, corps: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titre} · Lords of Forez</title>
<style>body{margin:0;background:#1a1f26;color:#e8dcc0;font:18px/1.6 Georgia,serif}main{max-width:44rem;margin:auto;padding:24px 20px 64px}a{color:#e6b95c}h1{font-size:2rem;line-height:1.2;color:#ffe3a0}h2{font-size:1.25rem;margin-top:2rem;color:#f4d391}nav a{display:inline-block;padding:11px 16px 11px 0}li{margin:.3rem 0}input{width:20px;height:20px;vertical-align:-3px}</style></head>
<body><main><nav><a href="/">Play</a><a href="/credits">Credits</a><a href="/privacy">Privacy</a><a href="/legal">Legal notice</a></nav><h1>${titre}</h1>${corps}</main></body></html>`;

const CREDITS = `
<p>Lords of Forez is a turn-based strategy game set in a real corner of France: the hills of Forez, in the Massif Central.</p>
<h2>Music</h2><p>RandomMind, Eldritch Grim and Umplix, on OpenGameArt (CC0).</p>
<h2>Sounds</h2><p>Recordings placed in the public domain (CC0) on Freesound and OpenGameArt by ${net(AUTEURS_DES_SONS.join(', '))}.</p>
<h2>3D and textures</h2><ul><li>Models: Quaternius, <i>Medieval Village MegaKit</i> and <i>Ultimate Stylized Nature</i> (CC0)</li><li>Ground textures: Poly Haven (CC0)</li><li>Some shapes were generated with TRELLIS.2 (Microsoft, MIT licence)</li></ul>
<h2>Place names</h2><p>Source: IGN, BD TOPO®, Licence Ouverte / Etalab 2.0.</p>
<h2>Typefaces</h2><p>Cinzel (The Cinzel Project Authors), EB Garamond (The EB Garamond Project Authors) and Alegreya Sans (The Alegreya Sans Project Authors), under the SIL Open Font License 1.1.</p>
<h2>Flags</h2><p>country-flag-icons, under the <a href="/img/drapeaux/LICENCE.txt">MIT licence</a>.</p>
<h2>Software</h2><p>Three.js, React, Fastify, node-postgres and zod, under the MIT licence.</p>`;

const confidentialite = (courriel: string): string => `
<p>You can play the siege without giving a name, an email or anything else. There is no advertising, no tracker and no analytics company here.</p>
<h2>What we count</h2><p>Each day, the game adds up a few totals: visits, sieges started and finished, games started, how long before the first order, visits that come back another day, and the site a visit came from (“reddit.com”, never the page). These are plain totals. No identifier, network address or browser detail is attached to them, and they cannot be traced back to you. They are deleted after 25 months.</p>
<p>To tell a first visit from a return, your browser keeps two dates, the first and the last day you came. They stay on your device. <label><input type="checkbox" id="refus"> Do not count me</label></p>
<h2>What stays on your device</h2><p>Your settings, your progress in the tutorial, the name you last used at a friends’ table and a copy of your current game. Clearing this site’s data in your browser removes them.</p>
<h2>What we store when you save or play with friends</h2><ul>
<li>A cookie named <code>forez_identite</code>, a random number kept for one year, so that your saves are still yours tomorrow. It is set only when you start a full game, take a name, open a shared table or turn on reminders. Those features need it, and it is used for nothing else.</li>
<li>The name and country you choose. They are public: other players see them at the table and in the rankings. You do not have to use your real name.</li>
<li>Your saved games and shared tables.</li>
<li>If you turn on reminders, the address your browser gives us to send them.</li></ul>
<p>Saves, names and reminder addresses are deleted after ${String(DUREES.oubli)} days without playing, tables that never started after ${String(DUREES.salon)} days, finished tables after ${String(DUREES.finie)} days. Backup copies are overwritten within 90 days after that.</p>
<h2>Who hosts it</h2><p>Railway Corporation (United States) runs the servers. Like any host, it keeps technical logs of requests (network address, browser) for a limited time. We use the network address in memory only, to slow down abuse, and never write it to our database.</p>
<h2>Your rights</h2><p>You can ask to see, correct or delete what we hold, or object to it: ${courriel}. Tell us the name you play under. You may also complain to your data protection authority; in France, the <a href="https://www.cnil.fr/en">CNIL</a>.</p>
<script src="/edition/refus.js"></script>`;

/** La case cochée se lit dans la page, et nulle part ailleurs ; un script à part, car la page du jeu interdit les scripts en ligne. */
const REFUS = "const c=document.getElementById('refus'),k='lof-mesures';try{c.checked=localStorage.getItem(k)==='non';c.onchange=()=>c.checked?localStorage.setItem(k,'non'):localStorage.removeItem(k)}catch{c.disabled=true}";

export function registerPages(app: FastifyInstance, e: Editeur): void {
  const v = (c: Case): string => (e[c] ? net(e[c]) : '<b>[to be completed by the publisher]</b>');
  const qui = e.EDITEUR_MODE === 'professionnel'
    ? `<p>${v('EDITEUR_NOM')}<br>${v('EDITEUR_ADRESSE')}<br>Registration: ${v('EDITEUR_NUMERO')}<br>Contact: ${v('EDITEUR_COURRIEL')}<br>Publication director: ${v('EDITEUR_NOM')}</p>`
    : `<p>This site is published by a private individual, on a non-professional basis. As French law allows, the publisher’s name is not shown here; the host named below holds it.</p><p>Contact: ${v('EDITEUR_COURRIEL')}</p>`;
  const mentions = `<h2>Publisher</h2>${qui}<h2>Host</h2><p>Railway Corporation<br>${v('HEBERGEUR_ADRESSE')}<br><a href="https://railway.com">railway.com</a></p>
<h2>Report a name or a game</h2><p>Write to ${v('EDITEUR_COURRIEL')} with the name you saw and where.</p>
<h2>Rights</h2><p>The game, its texts and its pictures belong to their publisher, except the works listed in the <a href="/credits">credits</a>. Lords of Forez is a work of fiction; its characters are invented.</p>`;
  const pages = { '/credits': page('Credits', CREDITS), '/privacy': page('Privacy', confidentialite(v('EDITEUR_COURRIEL'))), '/legal': page('Legal notice', mentions) };
  for (const [url, html] of Object.entries(pages)) app.get(url, async (_r, reply) => reply.header('cache-control', 'no-cache').type('text/html; charset=utf-8').send(html));
  app.get('/edition/refus.js', async (_r, reply) => reply.header('cache-control', 'no-cache').type('text/javascript; charset=utf-8').send(REFUS));
  app.get('/robots.txt', async (_r, reply) => reply.type('text/plain; charset=utf-8').send('User-agent: *\nDisallow: /api/\nDisallow: /p/\nDisallow: /mesures\n'));
}
