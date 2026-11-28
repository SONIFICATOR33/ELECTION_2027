// Index 0 opens 27 November. Picks made in week w concern the move w+1 → w+2.
const FIRST = Date.UTC(2026, 10, 27, 8);
const WEEK = 7 * 86400000;
const DST = Date.UTC(2027, 2, 28, 1);
export const weeklyIndex = (now = Date.now()) => Math.floor((now - FIRST + (now >= DST ? 3600000 : 0)) / WEEK);
export function weeklyFriday(week) {
  const winter = FIRST + week * WEEK;
  return winter - (winter >= DST ? 3600000 : 0);
}
export function weeklyAward(rounds, week, picks) {
  const roster = rounds[week]?.candidates.slice(0, 10);
  const opening = rounds[week + 1], closing = rounds[week + 2];
  if (!roster || !opening || !closing || !picks) return null;
  if (picks.up === picks.down || ![picks.up, picks.down].every(id => roster.some(c => c.id === id))) return null;
  const movement = roster.map(({ id }) => {
    const from = opening.candidates.find(c => c.id === id);
    const to = closing.candidates.find(c => c.id === id);
    return from && to ? Math.round(10 * (to.value - from.value)) : null;
  });
  if (movement.includes(null)) return null;
  const high = Math.max(...movement), low = Math.min(...movement);
  const up = movement[roster.findIndex(c => c.id === picks.up)];
  const down = movement[roster.findIndex(c => c.id === picks.down)];
  const correct = Number(high > 0 && up === high) + Number(low < 0 && down === low);
  return [0, 2, 5][correct];
}
export function weeklyTotal(rounds, picks = {}) {
  return Object.entries(picks).reduce((sum, [week, value]) => sum + (weeklyAward(rounds, Number(week), value) || 0), 0);
}
