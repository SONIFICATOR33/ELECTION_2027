import test from 'node:test';
import assert from 'node:assert/strict';
import { currentDay, questionHistory } from '../js/daily-questions.js';
test('les questions précédentes sont datées, décroissantes et sans question future', () => {
  assert.deepEqual(questionHistory({},0), []);
  const history=questionHistory({'0':3,'1':0},3);
  assert.deepEqual(history.map(q=>q.day),[2,1,0]);
  assert.equal(history[0].action,'Jouer');
  assert.equal(history[1].state,'Joué');
  assert.equal(history[2].state,'Réussi');
  assert.equal(history[2].label,'5 décembre');
});
test('le rattrapage reste limité à sept jours, puis la correction seule est disponible',()=>{
  const history=questionHistory({},8);
  assert.equal(history.find(q=>q.day===1).action,'Jouer');
  assert.equal(history.find(q=>q.day===0).action,'Voir la correction');
  assert.equal(history.find(q=>q.day===0).state,'Terminé');
  assert.equal(currentDay(Date.parse('2026-12-06T22:59:59Z')),1);
  assert.equal(currentDay(Date.parse('2026-12-06T23:00:00Z')),2);
});
