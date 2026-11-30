import test from 'node:test';
import assert from 'node:assert/strict';
import { classement } from '../js/scoring.js';
import { titleForPlayer } from '../js/player-titles.js';

test('les quatre premiers niveaux suivent les seuils inclusifs, même avec des points décimaux', () => {
  const cases = [[0,0], [0.9,0], [1,1], [9.9,1], [10,2], [24.9,2], [25,3], [120,3]];
  for (const [total, expected] of cases) {
    for (const rank of [3, 5, 37]) assert.equal(titleForPlayer({ total, rank }).index, expected);
  }
});

test('la première et la deuxième place priment dès un point, et seulement tant que le joueur les occupe', () => {
  for (const rank of [1, 2]) {
    for (const total of [undefined, 0, 0.9]) assert.equal(titleForPlayer({ rank, total }).index, 0);
    for (const total of [1, 10, 25, 120]) assert.equal(titleForPlayer({ rank, total }).index, 6 - rank);
  }
  assert.equal(titleForPlayer({ rank:3, total:10 }).label, 'Porte-parole');
});

test('un prono rempli à zéro point reste Bénévole et le bonus hebdo compte dès son attribution', () => {
  const players = Object.fromEntries(['a','b','c','d'].map(pid => [pid, {pseudo:pid}]));
  const pronos = { a:{l2:['lp'], weeks:{0:{pres:'lp'}}} };
  const labels = points => classement(players, pronos, {}, [], [], pid => points[pid] || 0)
    .map(row => [row.pid, titleForPlayer(row).index]);
  assert.deepEqual(labels({}), [['a',0], ['b',0], ['c',0], ['d',0]]);
  assert.deepEqual(labels({a:5,b:5,c:2}), [['a',5], ['b',5], ['c',1], ['d',0]]);
  assert.deepEqual(labels({a:10,b:5,c:5}), [['a',5], ['b',4], ['c',4], ['d',0]]);
});

test('la liste et le niveau appliquent le féminin aux profils Chatoune et aux anciennes photos', () => {
  for (const portrait of ['chatte', '', 'data:image/jpeg;base64,/9j/AA==']) {
    const second = titleForPlayer({ pid:'pauline', rank:2, total:2 }, portrait);
    assert.equal(second.label, 'Conseillère spéciale du Président');
    assert.equal(second.titles[5], 'Secrétaire générale de l’Élysée');
    assert.equal(titleForPlayer({ pid:'pauline', rank:1, total:2 }, portrait).label, second.titles[5]);
  }
  assert.equal(titleForPlayer({ pid:'pauline', rank:2, total:2 }, 'bouc').label, 'Conseiller spécial du Président');
});
