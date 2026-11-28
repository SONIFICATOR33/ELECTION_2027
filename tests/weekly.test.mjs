import test from 'node:test';
import assert from 'node:assert/strict';
import { weeklyFriday, weeklyIndex, weeklyAward, weeklyTotal } from '../js/weekly.js';

test('locks on Friday at 9 in Paris through the clock change', () => {
  for (const time of ['2026-12-04T09:00:00+01:00','2027-04-02T09:00:00+02:00']) {
    const t = Date.parse(time);
    assert.equal(weeklyIndex(t), weeklyIndex(t - 1) + 1);
    assert.equal(weeklyFriday(weeklyIndex(t)), t);
  }
});
test('uses the two Fridays after submission, accepts ties and counts a round once', () => {
  const ids = ['a','b','c'];
  const snapshot = values => ({ candidates: ids.map((id, i) => ({id, value: values[i]})) });
  const rounds = [snapshot([10,20,30]),snapshot([20,20,20]),snapshot([21,21,18])];
  for (const up of ['a','b']) assert.equal(weeklyAward(rounds, 0, {up,down:'c'}),5);
  assert.equal(weeklyAward(rounds, 0, {up:'a',down:'b'}),2);
  assert.equal(weeklyTotal(rounds, {0:{up:'a',down:'c'},1:{up:'a',down:'c'}}),5);
  assert.equal(weeklyAward(rounds, 0, {up:'a',down:'a'}),null);
});
