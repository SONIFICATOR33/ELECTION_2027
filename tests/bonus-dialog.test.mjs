import test from 'node:test';
import assert from 'node:assert/strict';
import { bonusEligible, quizPraise } from '../js/bonus-dialog.js';
test('le bonus accueille seulement les joueurs qui n’ont pas répondu ou passé', () => {
  assert.equal(bonusEligible({}, undefined, false),true);
  assert.equal(bonusEligible({}, 0, false),false);
  assert.equal(bonusEligible({}, undefined, true),false);
  assert.equal(bonusEligible(undefined, undefined, false),false);
});
test('les félicitations varient avec le jour et restent stables au rechargement', () => {
  assert.equal(new Set([0,1,2,3,4].map(quizPraise)).size,5);
  assert.equal(quizPraise(5),quizPraise(0));
});
