import test from 'node:test';
import assert from 'node:assert/strict';
import { latestSaver, orderedBallot, completePrediction } from '../js/prono-autosave.js';
import { scoreTour1, orderedTop } from '../js/scoring.js';
import { firstRoundForecast } from '../js/community-forecast.js';
const candidates=Object.fromEntries(['a','b','c','d','e'].map(id=>[id,{p:id,n:id}]));
const old=Object.keys(candidates).map((id,i)=>({id,pct:30-i*5}));
const prediction={pres:'b',win:52,top:orderedBallot(old)};

test('ordered ballots keep scores and collective podiums without invented percentages',()=>{
  assert.equal(completePrediction(prediction,candidates),true);
  assert.equal(scoreTour1(prediction,old),scoreTour1({...prediction,top:old},old));
  assert.deepEqual(orderedTop(prediction.top).map(t=>t.id),old.map(t=>t.id));
  assert.deepEqual(firstRoundForecast({p:{weeks:{0:prediction}}},candidates),firstRoundForecast({p:{weeks:{0:{...prediction,top:old}}}},candidates));
  assert.equal(old[0].pct,30);
});
test('incomplete or inconsistent edits must stay drafts',()=>{
  for(const p of [{...prediction,top:prediction.top.slice(0,2)}, {...prediction,pres:'e'}, {...prediction,win:NaN}, {...prediction,top:[prediction.top[0],...prediction.top.slice(0,4)]}])
    assert.equal(completePrediction(p,candidates),false);
});
test('slow writes stay serial and intermediate queued edits are replaced by the latest',async()=>{
  let release;
  const writes=[],saved=[];
  const saver=latestSaver({delay:100000,write:async v=>{writes.push(v);if(v===1)await new Promise(r=>release=r);},saved:v=>saved.push(v),failed:()=>assert.fail()});
  saver.schedule(1);const done=saver.flush();
  saver.schedule(2);saver.schedule(3);release();await done;saver.cancel();
  assert.deepEqual(writes,[1,3]);assert.deepEqual(saved,[1,3]);
});
test('session changes suppress stale callbacks and pending tasks',async()=>{
  let active=true,release;const writes=[],saved=[];
  const saver=latestSaver({delay:100000,current:()=>active,write:async v=>{writes.push(v);await new Promise(r=>release=r);},saved:v=>saved.push(v),failed:()=>assert.fail()});
  saver.schedule(1);const done=saver.flush();saver.schedule(2);active=false;release();await done;saver.cancel();
  assert.deepEqual(writes,[1]);assert.deepEqual(saved,[]);
});
test('failed save is reported, can be retried, and cancel leaves no queued write',async()=>{
  let fail=true;const saved=[],errors=[];
  const saver=latestSaver({delay:100000,write:async()=>{if(fail)throw Error('offline');},saved:v=>saved.push(v),failed:(_,e)=>errors.push(e.message)});
  saver.schedule(1);await saver.flush();assert.deepEqual(errors,['offline']);assert.deepEqual(saved,[]);
  fail=false;saver.schedule(1);await saver.flush();assert.deepEqual(saved,[1]);
  saver.schedule(2);saver.cancel();await saver.flush();assert.deepEqual(saved,[1]);
});
