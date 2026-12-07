import { TITRES, TITRES_FEMININS, LEVEL_RULES, titre } from './scoring.js';
import { defaultPortrait } from './player-portrait.js';
import { completeTeam } from './team-state.js';

// Les photos et corrections successives d’une même grille ne comptent qu’une fois.
export function completedGrids(prono, team) {
  const parrainages = [prono.l2, ...Object.values(prono.history?.l2 || {})]
    .some(list => Array.isArray(list) && list.length > 0);
  const ballots = [...Object.values(prono.weeks || {}), ...Object.values(prono.history?.weeks || {})];
  const topFive = ballots.some(ballot => {
    const top = ballot?.top;
    return Array.isArray(top) && top.length === 5 && top.every(slot => typeof slot?.id === 'string' && slot.id)
      && new Set(top.map(slot => slot.id)).size === 5;
  });
  const president = ballots.some(ballot => typeof ballot?.pres === 'string' && ballot.pres.length > 0
    && Number.isFinite(ballot.win) && ballot.win >= 50 && ballot.win <= 90);
  return [parrainages, topFive, president, (prono.teamOpen === false && !team ? prono.teamComplete === true : completeTeam(team))].filter(Boolean).length;
}

export function titleForPlayer(row, portrait, prono = {}, team = prono.team) {
  const avatar = portrait === 'chatte' || portrait === 'bouc' ? portrait : defaultPortrait(row.pid);
  const titles = avatar === 'chatte' ? TITRES_FEMININS : TITRES;
  const grids = Number.isInteger(prono.summaryGrids) ? prono.summaryGrids : completedGrids(prono, team);
  const participation = grids * LEVEL_RULES.pointsPerGrid;
  const levelPoints = Math.round(((row.total || 0) + participation) * 10) / 10;
  const index = titre(row, grids, levelPoints);
  return { index, label:titles[index], titles, grids, participation, levelPoints };
}
