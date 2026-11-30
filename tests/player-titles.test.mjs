import test from 'node:test';
import assert from 'node:assert/strict';
import { titleForPlayer } from '../js/player-titles.js';
import { LOCK2, LOCKGP } from '../js/data.js';

const now = Date.parse('2026-11-30T12:00:00+01:00');
const full = { l2:['lp'], weeks:{ 0:{ pres:'lp', top:[] } } };

test('before official results, a weekly score or first place does not award Oracle', () => {
  assert.equal(titleForPlayer({rank:1,total:5}, {}, 20, {now}).label, 'Militant');
  assert.equal(titleForPlayer({rank:1,total:5}, full, 20, {now}).label, 'Attaché parlementaire');
});

test('only the open campaign predictions count towards the initial title', () => {
  assert.equal(titleForPlayer({rank:9}, {weeks:full.weeks}, 20, {now}).index, 0);
  assert.equal(titleForPlayer({rank:9}, {weeks:full.weeks}, 20, {now:+LOCK2 + 1}).index, 1);
  assert.equal(titleForPlayer({rank:9}, full, 20, {now:+LOCKGP + 1}).index, 0);
});

test('January archives do not switch on ranking titles', () => {
  assert.equal(titleForPlayer({rank:1}, full, 20, {now,results:{etape1:['lp']}}).index, 1);
});

test('official results use the existing rank thresholds including tied leaders', () => {
  const options = {now,results:{etape2:['lp']}};
  const expected = [[1,5],[2,4],[3,4],[4,3],[6,3],[7,2],[11,2],[12,1],[16,1],[17,0],[21,0]];
  for (const [rank,index] of expected) assert.equal(titleForPlayer({rank}, {}, 21, options).index, index);
  assert.equal(titleForPlayer({rank:1}, {}, 1, options).label, 'Oracle de l’Élysée');
  assert.equal(titleForPlayer({rank:1}, {}, 21, options).next, null);
});

test('display order and points cannot change a title at an unchanged rank', () => {
  const options = {now,results:{tour1:[]}};
  assert.equal(titleForPlayer({rank:4,total:20}, {}, 21, options).label, 'Sondeur');
  assert.equal(titleForPlayer({rank:4,total:200}, {}, 21, options).label, 'Sondeur');
});
