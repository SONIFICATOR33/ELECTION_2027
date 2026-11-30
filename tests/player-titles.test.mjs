import test from 'node:test';
import assert from 'node:assert/strict';
import { titleForPlayer } from '../js/player-titles.js';
import { LOCK2, LOCKGP } from '../js/data.js';

const now = Date.parse('2026-11-30T12:00:00+01:00');
const full = { l2:['lp'], weeks:{ 0:{ pres:'lp', top:[] } } };

test('before official results, a weekly score or first place does not award the Élysée title', () => {
  assert.equal(titleForPlayer({rank:1,total:5}, {}, 20, {now}).label, 'Bénévole');
  assert.equal(titleForPlayer({rank:1,total:5}, full, 20, {now}).label, 'Plume');
});

test('only the open campaign predictions count towards the initial title', () => {
  assert.equal(titleForPlayer({rank:9}, {weeks:full.weeks}, 20, {now}).index, 0);
  assert.equal(titleForPlayer({rank:9}, {weeks:full.weeks}, 20, {now:+LOCK2 + 1}).index, 1);
  assert.equal(titleForPlayer({rank:9}, full, 20, {now:+LOCKGP + 1}).index, 0);
});

test('January archives do not switch on ranking titles', () => {
  assert.equal(titleForPlayer({rank:1}, full, 20, {now,results:{etape1:['lp']}}).index, 1);
});

test('official results use the first two ranks and the remaining thresholds including tied leaders', () => {
  const options = {now,results:{etape2:['lp']}};
  const expected = [[1,5],[2,4],[3,3],[4,3],[6,3],[7,2],[11,2],[12,1],[16,1],[17,0],[21,0]];
  for (const [rank,index] of expected) assert.equal(titleForPlayer({rank}, {}, 21, options).index, index);
  assert.equal(titleForPlayer({rank:1}, {}, 1, options).label, 'Secrétaire général de l’Élysée');
  assert.equal(titleForPlayer({rank:1}, {}, 21, options).next, null);
});

test('display order and points cannot change a title at an unchanged rank', () => {
  const options = {now,results:{tour1:[]}};
  assert.equal(titleForPlayer({rank:4,total:20}, {}, 21, options).label, 'Ministre');
  assert.equal(titleForPlayer({rank:4,total:200}, {}, 21, options).label, 'Ministre');
});

test('the adviser title is reserved for rank two whatever the number of players', () => {
  const options = { now, results:{etape2:['lp']} };
  for (const size of [2, 3, 10, 21, 101]) {
    assert.equal(titleForPlayer({rank:2}, {}, size, options).index, 4);
    for (let rank = 3; rank <= size; rank++) {
      assert.notEqual(titleForPlayer({rank}, {}, size, options).index, 4);
    }
  }
});

test('Chatoune gives feminine current, next and ladder titles, including existing photo profiles', () => {
  const options = { now, results:{etape2:['lp']}, portrait:'chatte' };
  const second = titleForPlayer({pid:'joueuse',rank:2}, {}, 21, options);
  assert.equal(second.label, 'Conseillère spéciale du Président');
  assert.equal(second.next, 'Secrétaire générale de l’Élysée');
  assert.equal(second.titles[5], second.next);
  assert.equal(titleForPlayer({pid:'joueuse',rank:1}, {}, 21, options).label, second.next);
  assert.equal(titleForPlayer({pid:'joueuse',rank:2}, {}, 21, {...options,portrait:'bouc'}).label, 'Conseiller spécial du Président');
  for (const portrait of ['', 'data:image/jpeg;base64,/9j/AA==']) {
    assert.equal(titleForPlayer({pid:'pauline',rank:2}, {}, 21, {...options,portrait}).label, second.label);
  }
  assert.equal(titleForPlayer({pid:'joueuse',rank:1}, full, 21, {now,portrait:'chatte'}).label, 'Plume');
});
