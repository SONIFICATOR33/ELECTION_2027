import test from 'node:test';
import assert from 'node:assert/strict';
import { firstRoundForecast, closedForecastWeeks, forecastPhotoDate } from '../js/community-forecast.js';
import { NWEEKS, paris } from '../js/data.js';

const candidates = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map(id => [id, { p: 'Candidat', n: id }]));
const ballot = (scores, pres = 'a') => ({ pres, top: Object.entries(scores).map(([id, pct]) => ({ id, pct })), win: 52 });
const first = ballot({ a: 30, b: 20, c: 15, d: 10, e: 5 });
const second = ballot({ a: 20, b: 30, c: 10, d: 15, f: 10 });
const saved = value => ({ weeks: { 0: value } });

test('one latest recorded top 5 per player, equal weight, no weekly accumulation', () => {
  const result = firstRoundForecast({ one: { weeks: { 0: second, 2: first } }, two: saved(second), empty: {} }, candidates);
  assert.equal(result.participants, 2);
  const scores = Object.fromEntries(result.rows.map(row => [row.id, row.total]));
  assert.deepEqual(scores, { a: 9, b: 9, c: 5, d: 5, e: 1, f: 1 });
  assert.equal(result.rows.reduce((sum, row) => sum + row.total, 0), 30);
  assert.deepEqual(result.rows.slice(0, 3).map(row => [row.id, row.rank]), [['a', 1], ['b', 1], ['c', 3]]);
});

test('candidate absent from a top 5 contributes zero, not an inflated conditional mean', () => {
  const result = firstRoundForecast({ one: saved(first), two: saved(second) }, candidates);
  assert.equal(result.rows.find(row => row.id === 'e').total, 1);
  assert.equal(result.rows.find(row => row.id === 'f').total, 1);
});

test('malformed, partial, unknown, duplicate and impossible predictions do not count', () => {
  const invalid = [
    { pres: 'a' }, { pres: 'a', top: first.top.slice(0, 4) },
    ballot({ a: 61, b: 10, c: 5, d: 5, e: 5 }),
    ballot({ a: 50, b: 30, c: 20, d: 10, e: 5 }),
    ballot({ a: -1, b: 20, c: 15, d: 10, e: 5 }),
    ballot({ a: 30, b: 20, c: 15, d: 10, unknown: 5 }),
    { ...first, top: [first.top[0], ...first.top.slice(0, 4)] },
    { ...first, top: [null, ...first.top.slice(0, 4)] },
    ballot({ a: '30', b: 20, c: 15, d: 10, e: 5 }),
  ];
  const pronos = Object.fromEntries(invalid.map((b, i) => [i, saved(b)]));
  assert.deepEqual(firstRoundForecast(pronos, candidates), { participants: 0, rows: [] });
});

test('initially empty state and updates use only actual saved values', () => {
  assert.deepEqual(firstRoundForecast({}, candidates), { participants: 0, rows: [] });
  const pronos = { one: saved(first) };
  assert.equal(firstRoundForecast(pronos, candidates).rows[0].total, 5);
  pronos.one.weeks[1] = second;
  assert.equal(firstRoundForecast(pronos, candidates).rows[0].id, 'b');
  assert.equal(firstRoundForecast(pronos, candidates).participants, 1);
});

test('first weekly photo appears only after Sunday ends in Paris', () => {
  const midnight = paris(2026, 11, 30);
  assert.equal(forecastPhotoDate(0).toISOString(), '2026-11-29T23:00:00.000Z');
  assert.deepEqual(closedForecastWeeks(+midnight - 1), []);
  assert.deepEqual(closedForecastWeeks(midnight), [{ week: 0, date: midnight }]);
  assert.deepEqual(closedForecastWeeks(paris(2026, 12, 7)).map(p => p.week), [1, 0]);
});

test('new edits and new players do not alter the previous week, unchanged pronos carry forward', () => {
  const pronos = { one: saved(first), two: saved(second) };
  const original = firstRoundForecast(pronos, candidates, 0);
  pronos.one.weeks[1] = second;
  pronos.late = { weeks: { 1: second } };
  assert.deepEqual(firstRoundForecast(pronos, candidates, 0), original);
  const next = firstRoundForecast(pronos, candidates, 1);
  assert.equal(next.participants, 3);
  assert.equal(next.rows[0].id, 'b');
  assert.equal(next.rows[0].total, 15);
  assert.deepEqual(firstRoundForecast(pronos, candidates, 2), next);
  assert.deepEqual(firstRoundForecast({ late: pronos.late }, candidates, 0), { participants: 0, rows: [] });
});

test('weekly photos respect the spring clock change and stop at the last game week', () => {
  assert.equal(forecastPhotoDate(17).toISOString(), '2027-03-28T22:00:00.000Z');
  const before = +paris(2027, 3, 29) - 1;
  assert.equal(closedForecastWeeks(before)[0].week, 16);
  assert.equal(closedForecastWeeks(before + 1)[0].week, 17);
  const finished = closedForecastWeeks(paris(2028, 1, 1));
  assert.equal(finished.length, NWEEKS);
  assert.equal(finished[0].date.toISOString(), '2027-04-18T22:00:00.000Z');
});

test('rank-only predictions and older percentages contribute the same ordered ballot', () => {
  const ranked = { ...first, top: first.top.map(({ id }) => ({ id, pct: 0 })) };
  const before = firstRoundForecast({ one: saved(first) }, candidates);
  assert.deepEqual(firstRoundForecast({ one: saved(ranked) }, candidates), before);
  const mixed = firstRoundForecast({ one: saved(ranked), two: saved(second) }, candidates);
  assert.equal(mixed.participants, 2);
  assert.equal(mixed.rows[0].total, 9);
});
