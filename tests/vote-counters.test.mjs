import test from 'node:test';
import assert from 'node:assert/strict';
import {voteDelta,applyVoteDelta,rebuildVoteTotals} from '../js/vote-counters.js';
const vote=(rating,epoch=2)=>({team:'a',voter:'b',rating,epoch});
test('new vote, including zero, increments voter count',()=>{
  assert.deepEqual(voteDelta(null,vote(3),2),{points:3,voters:1});
  assert.deepEqual(voteDelta(null,vote(0),2),{points:0,voters:1});
});
test('changing and withdrawing votes preserves counts',()=>{
  assert.deepEqual(applyVoteDelta({points:3,voters:1,epoch:2},vote(3),vote(1),2),{points:1,voters:1,epoch:2});
  assert.deepEqual(applyVoteDelta({points:1,voters:1,epoch:2},vote(1),null,2),{points:0,voters:0,epoch:2});
});
test('old epoch is ignored, including when a player votes again',()=>{
  assert.deepEqual(voteDelta(vote(3,1),vote(2),2),{points:2,voters:1});
  assert.deepEqual(voteDelta(vote(3,1),null,2),{points:0,voters:0});
});
test('reconstruction excludes invalid, duplicate, stale and self votes',()=>{
  const cards={a:{value:{coeur:'A'},epoch:2},z:{value:null,epoch:0}};
  const ballots=[vote(3),vote(3),vote(2,1),{...vote(0),voter:'c'},{...vote(3),voter:'a'}, {...vote(4),voter:'d'}];
  assert.deepEqual(rebuildVoteTotals(cards,ballots),{a:{points:3,voters:2,epoch:2},z:{points:0,voters:0,epoch:0}});
});
test('counter refuses invalid migration state',()=>{
  assert.throws(()=>applyVoteDelta({points:0,voters:0,epoch:1},null,vote(3),2));
  assert.throws(()=>applyVoteDelta({points:0,voters:0,epoch:2},vote(3),null,2));
});
