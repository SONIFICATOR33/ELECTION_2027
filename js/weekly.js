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
export const weeklyCanPick = (week, now = Date.now()) => validWeek(week)
  && now >= WEEKLY_START && now < WEEKLY_END && week === weeklyIndex(now);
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
export function weeklyTotal(rounds, picks = {}, now = Date.now()) {
  return Object.entries(picks).reduce((sum, [week, value]) => sum + (weeklyAward(rounds, Number(week), value, now) || 0), 0);
}

export function weeklyProgress(rounds, picks = {}, now = Date.now()) {
  const week = weeklyIndex(now);
  const played = Object.keys(picks).map(Number).filter(w => validWeek(w) && validWeeklyPick(picks[w])).sort((a, b) => a - b);
  const completed = played.map(w => ({ week:w, points:weeklyAward(rounds, w, picks[w], now) })).filter(r => r.points !== null);
  const pending = played.filter(w => weeklyAward(rounds, w, picks[w], now) === null);
  const ended = now >= WEEKLY_END;
  const next = pending[0] ?? (!ended ? week : null);
  return {
    week, ended,
    available: weeklyCanPick(week, now) && rounds[week]?.candidates?.length >= 10,
    deadline: weeklyDeadline(week), resultAt: weeklyResultAt(week),
    nextResultAt: next === null ? null : weeklyResultAt(next),
    waiting: next !== null && weeklyResultAt(next) <= now,
    inFlight: pending.filter(w => now >= weeklyDeadline(w)).map(w => ({
      week:w, picks:picks[w], deadline:weeklyDeadline(w), resultAt:weeklyResultAt(w),
      waiting:now >= weeklyResultAt(w)
    })),
    latest: completed.at(-1) || null
  };
}
