import { describe, expect, it } from 'vitest';
import { COUSINS, HEROES } from '@auvergne/content';
import type { PartySeatPublic } from '@auvergne/protocol';
import { heroDuPrenom } from './maison.js';
import { messageInvitation, messageRappel, nomLibre, phrasesDuRetour } from './tablee.js';

const avis = (quoi: 'passe' | 'confie', par: string, jour: number) => ({ quoi, par, jour, le: '2026-12-26T20:00:00.000Z' });
const table = (...noms: string[]): PartySeatPublic[] => noms.map((nom, i) => ({ slot: `P${String(i + 1)}`, kind: 'humain', nom }) as PartySeatPublic);

describe('le mot du retour', () => {
  it('dit qui, quoi et quels jours, en une phrase par personne', () => {
    expect(phrasesDuRetour([avis('passe', 'Paul', 3)])).toEqual(['Paul a passé votre tour du jour 3.']);
    expect(phrasesDuRetour([avis('passe', 'Paul', 3), avis('passe', 'Paul', 4), avis('passe', 'Alice', 5), avis('passe', 'Paul', 6), avis('confie', 'Alice', 7)])).toEqual([
      'Paul a passé vos tours des jours 3, 4 et 6.',
      'Alice a passé votre tour du jour 5.',
      'Alice a confié votre bannière à l’ordinateur au jour 7.',
    ]);
  });
});

describe('les prénoms', () => {
  it('distinguent deux Paul, et n’en dérangent pas un seul', () => {
    expect(nomLibre(' Loïc ', table('Paul'))).toBe('Loïc');
    expect(nomLibre('paul', table('Paul'))).toBe('paul bis');
    expect(nomLibre('Paul', table('Paul', 'Paul bis'))).toBe('Paul ter');
    expect(nomLibre('Paul', table('Paul'), 'P1')).toBe('Paul');
    expect(nomLibre('P'.repeat(40), table('P'.repeat(28))).length).toBeLessThanOrEqual(28);
  });
});

it('un cousin qui se nomme reçoit son propre personnage, s’il est libre', () => {
  expect(heroDuPrenom(' mathilde ', [], 'granit')).toEqual({ hero: 'mathilde', faction: 'ermitage' });
  expect(heroDuPrenom('Loic', [], 'ermitage')?.hero).toBe('loic');
  expect(heroDuPrenom('Mathieu', [], 'granit')?.hero).toBe('matthieu');
  for (const c of COUSINS) expect(heroDuPrenom(HEROES[c]!.name, [], 'ermitage')?.hero).toBe(c);
  for (const [p, pris] of [['Paul', ['paul']], ['Zoé', []], ['', []]] as const) expect(heroDuPrenom(p, [...pris], 'granit')).toBeNull();
});

it('les messages WhatsApp finissent par le lien, seul sur sa ligne', () => {
  expect(messageInvitation('https://x/p/FOREZ-7K2P').split('\n').at(-1)).toBe('https://x/p/FOREZ-7K2P');
  expect(messageRappel('Jean', '2 jours', 'https://x/p/FOREZ-7K2P')).toBe('Jean, c’est à toi de jouer ! La table t’attend depuis 2 jours.\nhttps://x/p/FOREZ-7K2P');
});
