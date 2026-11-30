import test from 'node:test';
import assert from 'node:assert/strict';
import { classement } from '../js/scoring.js';
import { titleForPlayer } from '../js/player-titles.js';
import { POSTES } from '../js/data.js';

const top = ['a','b','c','d','e'].map(id => ({ id, pct:0 }));
const ballot = { top, pres:'a', win:51 };
const grand = { weeks:{0:ballot} };
const team = { coeur:'Président', pm:'Premier ministre', min:Object.fromEntries(POSTES.map(role => [role,'Ministre'])) };
const full = { ...grand, l2:['a'], team };
const level = (total, prono, rank = 3) => titleForPlayer({ total, rank }, 'bouc', prono);

test('on commence Militant et deux grilles distinctes débloquent Attaché de presse', () => {
  for (const prono of [{}, {l1:['a'], weekly:{0:{up:'a',down:'b'}}}, {l2:['a']}, {team}]) {
    assert.equal(level(80, prono, 1).label, 'Militant');
  }
  assert.equal(level(0, grand).label, 'Attaché de presse');
  assert.equal(level(0, {l2:['a'], team}).label, 'Attaché de presse');
  assert.equal(level(0, full).label, 'Attaché de presse');
});

test('grilles déjà validées, anciennes photos et corrections sont créditées une seule fois', () => {
  const historical = {history:{weeks:{'2026-11':ballot},l2:{'2026-11':['b']}}};
  assert.equal(level(0,historical).grids, 3);
  const updated = {...full,...historical,weeks:{0:ballot,1:{...ballot,pres:'b'}}};
  assert.equal(level(0,updated).participation, 8);
  assert.equal(level(4.5,updated).levelPoints, 12.5);
  assert.equal(level(0,{l2:['a'],team:{...team,pm:''}}).grids, 1);
  assert.equal(level(0,{weeks:{0:{top:[...top.slice(1),top[1]],pres:'',win:51}}}).grids, 0);
  assert.equal(level(0,{weeks:{0:{top,pres:null}}}).grids, 1);
  assert.equal(level(0,{weeks:{0:{pres:'a',win:51}}}).grids, 1);
  assert.equal(titleForPlayer({total:0}, 'bouc', {l2:['a']}, team).grids, 2);
});

test('les seuils de 20 et 50 points de niveau sont inclusifs, y compris les dixièmes', () => {
  for (const [points,expected] of [[11.9,1],[12,2],[41.9,2],[42,3]]) assert.equal(level(points,full).index, expected);
  for (const rank of [1,2]) {
    assert.equal(level(0,full,rank).index, 1);
    assert.equal(level(41.9,full,rank).index, 2);
    assert.equal(level(42,full,rank).index, 6 - rank);
  }
  assert.equal(level(42,full,3).label, 'Ministre');
});

test('les points de participation ne changent ni le score de pronos ni le rang ; les ex æquo éligibles partagent leur niveau', () => {
  const players = Object.fromEntries(['a','b','c','d'].map(pid => [pid, {pseudo:pid}]));
  const pronos = { a:grand, b:full, c:full, d:full };
  const labels = points => classement(players, pronos, {}, [], [], pid => points[pid])
    .map(row => [row.pid, row.rank, row.total, titleForPlayer(row,'bouc',pronos[row.pid]).index]);
  assert.deepEqual(labels({a:48,b:47,c:47,d:46}), [['a',1,48,5], ['b',2,47,4], ['c',2,47,4], ['d',4,46,3]]);
  assert.deepEqual(labels({a:48,b:48,c:47,d:46}), [['a',1,48,5], ['b',1,48,5], ['c',3,47,3], ['d',4,46,3]]);
});

test('Chatoune décline les niveaux au féminin, y compris pour les comptes existants', () => {
  for (const portrait of ['chatte', '', 'data:image/jpeg;base64,/9j/AA==']) {
    const current = (rank, total, prono) => titleForPlayer({ pid:'pauline', rank, total }, portrait, prono).label;
    assert.equal(current(1,0,{}), 'Militante');
    assert.equal(current(1,0,grand), 'Attachée de presse');
    assert.equal(current(2,42,full), 'Conseillère spéciale du Président');
    assert.equal(current(1,42,full), 'Secrétaire générale de l’Élysée');
  }
});
