// A round closes Sunday night and is scored the following Friday at 20:00, Paris.
// Keep week 0 for the picks already saved since 27 November.
const MONDAY = Date.UTC(2026, 10, 22, 23);
const WEEK = 7 * 86400000;
const DST = Date.UTC(2027, 2, 28, 1);
export const WEEKLY_START = Date.parse('2026-11-27T09:00:00+01:00');
export const WEEKLY_END = Date.parse('2027-04-12T00:00:00+02:00');
export const LAST_WEEK = 19;
const paris = winter => winter - (winter >= DST ? 3600000 : 0);
const validWeek = week => Number.isInteger(week) && week >= 0 && week <= LAST_WEEK;
export const weeklyIndex = (now = Date.now()) => Math.floor((now - MONDAY + (now >= DST ? 3600000 : 0)) / WEEK);
// Exclusive deadline: the whole 23:59 minute remains playable.
export const weeklyDeadline = week => paris(MONDAY + (week + 1) * WEEK);
export const weeklyResultAt = week => paris(MONDAY + (week + 1) * WEEK + (4 * 24 + 20) * 3600000);
// Retired on 6 December 2026 by the game owner; saved picks remain archived.
export const weeklyCanPick = () => false;
export const validWeeklyPick = picks => picks && typeof picks.up === 'string' && typeof picks.down === 'string'
  && /^[a-z0-9-]{1,80}$/.test(picks.up) && /^[a-z0-9-]{1,80}$/.test(picks.down) && picks.up !== picks.down;

export function weeklyAward(rounds, week, picks, now = Date.now()) {
  if (!validWeek(week) || now < weeklyResultAt(week) || !validWeeklyPick(picks)) return null;
  const round = rounds[week], roster = round?.candidates?.slice(0, 10);
  const opening = round?.opening, closing = round?.closing;
  if (roster?.length !== 10 || !Array.isArray(opening?.candidates) || !Array.isArray(closing?.candidates)
    || !opening.source || opening.source !== closing.source) return null;
  if (new Set(roster.map(c => c.id)).size !== 10 || ![picks.up, picks.down].every(id => roster.some(c => c.id === id))) return null;
  const movement = roster.map(({ id }) => {
    const from = opening.candidates.filter(c => c.id === id);
    const to = closing.candidates.filter(c => c.id === id);
    return from.length === 1 && to.length === 1 && Number.isFinite(from[0].value) && Number.isFinite(to[0].value)
      ? Math.round(10 * (to[0].value - from[0].value)) : null;
  });
  if (movement.includes(null)) return null;
  const high = Math.max(...movement), low = Math.min(...movement);
  const up = movement[roster.findIndex(c => c.id === picks.up)];
  const down = movement[roster.findIndex(c => c.id === picks.down)];
  const correct = Number(high > 0 && up === high) + Number(low < 0 && down === low);
  return [0, 2, 5][correct];
}
// All past and future weekly survey bonuses are excluded from standings.
export function weeklyTotal() { return 0; }
export function weeklyProgress(rounds, picks = {}, now = Date.now()) {
  return { week:weeklyIndex(now), ended:true, available:false, deadline:null,
    resultAt:null, nextResultAt:null, waiting:false, inFlight:[], latest:null };
}
