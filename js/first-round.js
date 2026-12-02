// Scores et limites du top 5. La sixième ligne est toujours calculée.
export const ROUND_STEP = 0.5;

export function otherCandidates(top) {
  const total = top.reduce((sum, choice) => sum + choice.pct, 0);
  return Math.round((100 - total) * 10) / 10;
}

export function roundBounds(top, index) {
  const choice = top[index];
  const previous = index ? top[index - 1].pct : 60;
  const following = top[index + 1]?.pct || 0;
  const others = top.reduce((sum, row, rank) => sum + (rank === index ? 0 : row.pct), 0);
  const unfilled = top.slice(index + 1).filter(row => row.pct === 0).length;
  const available = Math.floor((100 - others - unfilled * ROUND_STEP) / ROUND_STEP) * ROUND_STEP;
  return { min:following, max:Math.max(choice.pct, Math.min(60, previous, available)) };
}

export function roundRowReady(top, index) {
  return top.slice(0, index).every(choice => choice.id && choice.pct > 0);
}

export function validRoundScores(top) {
  return top.length === 5 && top.every((choice, index) =>
    Number.isFinite(choice.pct) && choice.pct > 0 && choice.pct <= 60 &&
    (!index || top[index - 1].pct >= choice.pct)) &&
    top.reduce((sum, choice) => sum + choice.pct, 0) <= 100;
}

// A newly chosen candidate must never leave the next row locked at zero.
export function suggestedRoundScore(top, index, poll) {
  const {min, max} = roundBounds(top, index);
  const proposal = Number.isFinite(poll) && poll > 0 ? Math.round(poll / ROUND_STEP) * ROUND_STEP : ROUND_STEP;
  return Math.max(min, Math.min(max, proposal));
}
