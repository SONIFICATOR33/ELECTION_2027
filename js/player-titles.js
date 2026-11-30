import { TITRES, titre, current, hasResults, parisOuverts } from './scoring.js';

// Les titres suivent le barème existant, indépendamment du tri d'affichage.
export function titleForPlayer(row, prono = {}, n = 0, { results = {}, now = Date.now() } = {}) {
  const open = parisOuverts(now);
  const completed = open.filter(key => key === 'gp' ? Boolean(current(prono)) : Boolean(prono[key]?.length)).length;
  const ranked = hasResults(results);
  const index = titre({ rank:row.rank, n, parisFaits:completed, parisOuverts:open.length, results:ranked });
  return { index, label:TITRES[index], next:TITRES[index + 1] || null, ranked, openCount:open.length };
}

export const TITLE_RULES = [
  'Au-delà du palier 75 %',
  'Palier 75 %',
  'Première moitié · palier 50 %',
  'Premier quart · palier 25 %',
  'En tête · palier 10 %',
  '1er du classement, ex æquo compris'
];
