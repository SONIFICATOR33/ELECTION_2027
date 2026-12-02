import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestedRoundScore, otherCandidates, roundBounds, roundRowReady, validRoundScores } from '../js/first-round.js';
import { orderedTop, scoreTour1 } from '../js/scoring.js';

const empty = () => Array.from({length:5}, () => ({id:'', pct:0}));
const grid = values => values.map((pct, i) => ({id:'c' + i, pct}));

test('chaque ligne attend le candidat et le score des lignes précédentes', () => {
  const top = empty();
  assert.equal(roundRowReady(top, 0), true);
  assert.equal(roundRowReady(top, 1), false);
  top[0].id = 'c0';
  assert.equal(roundRowReady(top, 1), false);
  top[0].pct = 30;
  assert.equal(roundRowReady(top, 1), true);
  assert.equal(roundRowReady(top, 2), false);
});

test('autres candidats se recalcule pendant la saisie et reste un reliquat', () => {
  const top = empty();
  assert.equal(otherCandidates(top), 100);
  [30, 25, 20, 10, 5].forEach((pct, i) => { top[i] = {id:'c' + i, pct}; });
  assert.equal(otherCandidates(top), 10);
  top[1].pct = 24.5;
  assert.equal(otherCandidates(top), 10.5);
  assert.equal(otherCandidates(grid([40, 30, 20, 5, 5])), 0);
});

test('les bornes respectent le classement et réservent de la place aux cinq candidats', () => {
  const top = empty();
  top[0] = {id:'c0', pct:60};
  assert.deepEqual(roundBounds(top, 1), {min:0, max:38.5});
  top[1] = {id:'c1', pct:38.5};
  assert.deepEqual(roundBounds(top, 2), {min:0, max:.5});
  assert.deepEqual(roundBounds(grid([30,25,20,10,5]), 1), {min:20, max:30});
  assert.deepEqual(roundBounds(grid([40,30,20,5,5]), 1), {min:20, max:30});
});

test('les scores historiques se relisent sans modifier les choix ou les points', () => {
  const old = grid([0,0,0,0,0]), scored = grid([30,25,20,10,5]);
  assert.deepEqual(orderedTop(old), old);
  assert.deepEqual(orderedTop(scored), scored);
  assert.equal(scoreTour1({top:old}, scored), scoreTour1({top:scored}, scored));
  assert.equal(validRoundScores(scored), true);
  assert.equal(validRoundScores(old), false);
  assert.equal(validRoundScores(grid([30,35,20,10,5])), false);
  assert.equal(validRoundScores(grid([60,30,20,10,5])), false);
  assert.equal(roundBounds(grid([40,30,20,10,0]), 3).max, 10);
});

test('un nouveau top 5 reste dans les limites même avec tous les curseurs au maximum', () => {
  const top = empty();
  for (let i=0; i<5; i++) top[i] = {id:'c' + i, pct:roundBounds(top,i).max};
  assert.equal(validRoundScores(top), true);
  assert.equal(otherCandidates(top), 0);
});


test('un candidat absent du sondage ou à zéro débloque la cinquième ligne', () => {
  for (const poll of [undefined, 0, NaN]) {
    const top = empty();
    for (let i=0; i<5; i++) {
      assert.equal(roundRowReady(top,i),true);
      top[i].id='c'+i;
      top[i].pct=suggestedRoundScore(top,i,i<3 ? 30-i*5 : poll);
    }
    assert.equal(validRoundScores(top),true);
    assert.equal(top[4].pct,.5);
  }
});
test('les scores proposés respectent le rang et la place disponible', () => {
  const top = grid([60,38.5,0,0,0]);
  for (let i=2;i<5;i++) top[i].pct=suggestedRoundScore(top,i,30);
  assert.equal(validRoundScores(top),true);
  assert.equal(otherCandidates(top),0);
});
