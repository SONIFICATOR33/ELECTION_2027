import test from 'node:test';
import assert from 'node:assert/strict';
import { orderedTop, scoreTour1, scoreFinale } from '../js/scoring.js';

const result = ['a', 'b', 'c', 'd', 'e'].map((id, index) => ({ id, pct: 30 - 5 * index }));
const ranked = { top: result.map(({ id }) => ({ id, pct: 0 })), pres: 'b', win: 54 };

test('first round rewards ranks and finalists equally for old and new predictions', () => {
  assert.equal(scoreTour1(ranked, result), 25);
  assert.equal(scoreTour1({ ...ranked, top: result }, result), 25);
  assert.equal(scoreTour1({ ...ranked, top: [ranked.top[1], ranked.top[0], ...ranked.top.slice(2)] }, result), 21);
});

test('old percentages restore descending ranks without changing the saved record', () => {
  const unsorted = [result[4], result[0], result[2], result[1], result[3]];
  assert.deepEqual(orderedTop(unsorted), result);
  assert.equal(unsorted[0].id, 'e');
  assert.deepEqual(orderedTop(ranked.top), ranked.top);
});

test('second-round percentage accuracy still earns its bonus', () => {
  assert.equal(scoreFinale(ranked, { win: 'b', pct: 55 }, 0), 13);
  assert.equal(scoreFinale(ranked, { win: 'b', pct: 58 }, 0), 10);
  assert.equal(scoreFinale(ranked, { win: 'a', pct: 54 }, 0), 0);
});
