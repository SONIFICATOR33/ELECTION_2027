import test from 'node:test';
import assert from 'node:assert/strict';
import { pronoStandings, sortRankingRows } from '../js/ranking-order.js';

const rows = Object.freeze([
  { pid: 'alice', pseudo: 'Alice', total: 20, rank: 1 },
  { pid: 'bob', pseudo: 'Bob', total: 10, rank: 2 },
  { pid: 'claire', pseudo: 'Claire', total: 10, rank: 2 },
  { pid: 'david', pseudo: 'David', total: 0, rank: 4 }
].map(Object.freeze));
const ids = values => values.map(row => row.pid);

test('default order uses the latest saved game, accepts Firestore and local dates, and leaves scores intact', () => {
  const pronos = {
    alice: { updatedAt: 1000 },
    bob: { updatedAt: { toMillis: () => 3000 } },
    claire: { updatedAt: { seconds: 3, nanoseconds: 1000000 } }
  };
  const sorted = sortRankingRows(rows, { pronos });
  assert.deepEqual(ids(sorted), ['claire', 'bob', 'alice', 'david']);
  assert.deepEqual(ids(rows), ['alice', 'bob', 'claire', 'david']);
  for (const row of sorted) assert.strictEqual(row, rows.find(original => original.pid === row.pid));
  // A subsequent save reorders the list; receiving a vote does not change recency.
  pronos.alice.updatedAt = 4000;
  assert.deepEqual(ids(sortRankingRows(rows, { pronos, scores: { david: { points: 100 } } })), ['alice', 'claire', 'bob', 'david']);
});

test('legacy stage dates work and missing or invalid dates have deterministic alphabetical order', () => {
  const pronos = { bob: { l1at: 1000, l2at: 3000 }, claire: { updatedAt: NaN } };
  assert.deepEqual(ids(sortRankingRows(rows, { pronos })), ['bob', 'alice', 'claire', 'david']);
  assert.deepEqual(ids(sortRankingRows([...rows].reverse())), ids(rows));
});

test('thumbs sort by the sum received, with zero and missing votes tied by name', () => {
  const scores = { bob: { points: 5, voters: 2 }, claire: { points: 6, voters: 2 }, david: { points: 0 } };
  assert.deepEqual(ids(sortRankingRows(rows, { order: 'thumbs', scores })), ['claire', 'bob', 'alice', 'david']);
});

test('political color sorts left to right and keeps unclassified governments after the right', () => {
  const positions = new Map([['alice', null], ['bob', .8], ['claire', -.8], ['david', 0]]);
  assert.deepEqual(ids(sortRankingRows(rows, { order: 'politics', positions })), ['claire', 'david', 'bob', 'alice']);
  positions.set('bob', null);
  assert.deepEqual(ids(sortRankingRows(rows, { order: 'politics', positions })), ['claire', 'david', 'alice', 'bob']);
});

test('prono points and alphabetical options still work independently of the input order', () => {
  assert.deepEqual(ids(sortRankingRows([...rows].reverse(), { order: 'points' })), ids(rows));
  assert.deepEqual(ids(sortRankingRows([...rows].reverse(), { order: 'name' })), ids(rows));
});

test('hors classement par identifiant, sans modifier les points, les ex æquo ni les anciennes photos', () => {
  const admin = Object.freeze({ pid: 'vince', pseudo: 'Vince', e2: 15, total: 25, rank: 1 });
  const global = pronoStandings([admin, ...rows], 'vince');
  assert.deepEqual(global.map(r => r.rank), [1, 2, 2, 4, null]);
  assert.deepEqual(global.at(-1), { ...admin, total: 15, rank: null });
  const group = pronoStandings(global.filter(r => r.pid !== 'alice'), 'vince');
  assert.deepEqual(group.map(r => r.rank), [1, 1, 3, null]);
  const tied = pronoStandings([{...admin, total: 20}, {...rows[0], pseudo: 'Vince'}, rows[1]], 'vince');
  assert.deepEqual(tied.map(r => r.rank), [1, 2, null]);
  assert.deepEqual(pronoStandings([admin], 'vince').map(r => r.rank), [null]);
  assert.deepEqual(pronoStandings(rows, 'vince'), rows);
});
