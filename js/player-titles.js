import { TITRES, TITRES_FEMININS, titre, current, hasResults, parisOuverts } from './scoring.js';
import { defaultPortrait } from './player-portrait.js';

// Les titres suivent le barème existant, indépendamment du tri d'affichage.
export function titleForPlayer(row, prono = {}, n = 0, { results = {}, now = Date.now(), portrait = '' } = {}) {
  const open = parisOuverts(now);
  const completed = open.filter(key => key === 'gp' ? Boolean(current(prono)) : Boolean(prono[key]?.length)).length;
  const ranked = hasResults(results);
  const index = titre({ rank:row.rank, n, parisFaits:completed, parisOuverts:open.length, results:ranked });
  const avatar = portrait === 'chatte' || portrait === 'bouc' ? portrait : defaultPortrait(row.pid);
  const titles = avatar === 'chatte' ? TITRES_FEMININS : TITRES;
  return { index, label:titles[index], next:titles[index + 1] || null, titles, ranked, openCount:open.length };
}

export const TITLE_RULES = [
  'Au-delà du palier 75 %',
  'Palier 75 %',
  'Première moitié · palier 50 %',
  'Premier quart · palier 25 %',
  '2e du classement, ex æquo compris',
  '1er du classement, ex æquo compris'
];
