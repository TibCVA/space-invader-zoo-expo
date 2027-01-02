/** D'où vient une requête, pour freiner les robots. Gardé en mémoire le temps de compter, jamais écrit. */
import { isIP } from 'node:net';
import type { FastifyRequest } from 'fastify';

/**
 * L'adresse que le bord de Railway a vue ; une IPv6 compte pour tout son foyer (/64). Ni `request.ip` ni la première de
 * `X-Forwarded-For` ne conviennent : le visiteur les écrit lui-même.
 */
export function adresseDe(request: FastifyRequest, derriereRailway: boolean): string {
  const vue = request.headers['x-real-ip'];
  const a = (derriereRailway && typeof vue === 'string' && isIP(vue.trim()) ? vue.trim() : request.raw.socket.remoteAddress ?? '').toLowerCase().replace(/%.*$/, '');
  const quatre = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (quatre) return quatre[1];
  if (isIP(a) !== 6) return a || 'inconnue';
  const [g, d = ''] = a.split('::');
  const gauche = g ? g.split(':') : [];
  const droite = d ? d.split(':') : [];
  const tout = a.includes('::') ? [...gauche, ...Array.from({ length: 8 - gauche.length - droite.length }, () => '0'), ...droite] : gauche;
  return tout.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
