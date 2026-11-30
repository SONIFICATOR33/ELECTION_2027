import { TITRES, TITRES_FEMININS, titre } from './scoring.js';
import { defaultPortrait } from './player-portrait.js';

export function titleForPlayer(row, portrait) {
  const avatar = portrait === 'chatte' || portrait === 'bouc' ? portrait : defaultPortrait(row.pid);
  const titles = avatar === 'chatte' ? TITRES_FEMININS : TITRES;
  const index = titre(row);
  return { index, label:titles[index], titles };
}
