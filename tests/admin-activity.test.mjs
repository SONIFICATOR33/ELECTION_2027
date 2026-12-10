import test from 'node:test';
import assert from 'node:assert/strict';
import { auditScores, countToday } from '../js/admin-activity.js';
const now = Date.parse('2026-12-10T12:00:00+01:00');
test('un seul compte par jour de Paris, rattrapages inclus',()=>{
  const midnight = Date.parse('2026-12-09T23:00:00Z');
  assert.equal(countToday([{pid:'a',times:[now,now]}, {pid:'b',times:[midnight-1]},
    {pid:'a',times:[now]}, {pid:'c',times:[{toMillis:()=>midnight}]}],now),2);
});
test('audit des points, publication décalée, erreur et compte sans quiz',()=>{
  const users = Object.fromEntries(['a','b','c','d'].map(pid=>[pid,{pseudo:pid}]));
  const result = {status:{0:true,1:false,2:true},playedAt:{0:now,1:now,2:now}};
  const published = {rows:[{pid:'a',total:2},{pid:'b',total:1},{pid:'c',total:1},{pid:'d',total:0}]};
  const rows = auditScores(users,{a:{quizPoints:2},b:{quizPoints:2},c:{quizPoints:1}},
    {a:result,b:result,c:result},published,now);
  const row = pid=>rows.find(r=>r.pid===pid);
  assert.deepEqual([row('a').total,row('a').missed,row('a').unanswered],[2,1,3]);
  assert.deepEqual(rows.filter(r=>r.stale).map(r=>r.pid),['b']);
  assert.deepEqual(rows.filter(r=>r.mismatch).map(r=>r.pid),['c']);
  assert.equal(row('d').total,0);
});
