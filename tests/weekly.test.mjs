import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { weeklyDeadline, weeklyResultAt, weeklyIndex, weeklyCanPick, weeklyAward, weeklyTotal, weeklyProgress, WEEKLY_END } from '../js/weekly.js';

const time = Date.parse;
const ids = ['a','b','c','d','e','f','g','h','i','j'];
const snapshot = (values = [20,20,20,20,20,20,20,20,20,20]) => ({source:'https://presitracker.fr/', candidates:ids.map((id, i) => ({id, value:values[i]}))});
const round = () => ({ candidates:snapshot().candidates, opening:snapshot(), closing:snapshot([21,21,18,20,20,20,20,20,20,20]) });
const picks = {up:'a',down:'c'};

test('first existing round closes Sunday 29 November and scores Friday 4 December at 20:00', () => {
  assert.equal(weeklyIndex(time('2026-11-28T22:00:00+01:00')),0);
  assert.equal(weeklyDeadline(0),time('2026-11-30T00:00:00+01:00'));
  assert.equal(weeklyResultAt(0),time('2026-12-04T20:00:00+01:00'));
  assert(weeklyCanPick(0,time('2026-11-29T23:59:59.999+01:00')));
  assert(!weeklyCanPick(0,weeklyDeadline(0)));
  assert(weeklyCanPick(1,weeklyDeadline(0)));
});

test('Sunday deadline and Friday results keep Paris local time through daylight saving', () => {
  for (const [sunday, friday] of [
    ['2027-03-21T23:59:59.999+01:00','2027-03-26T20:00:00+01:00'],
    ['2027-03-28T23:59:59.999+02:00','2027-04-02T20:00:00+02:00']
  ]) {
    const t=time(sunday), w=weeklyIndex(t);
    assert.equal(weeklyDeadline(w),t+1);
    assert.equal(weeklyResultAt(w),time(friday));
    assert.equal(weeklyIndex(t+1),w+1);
    assert(weeklyCanPick(w,t)); assert(!weeklyCanPick(w,t+1));
  }
  assert(weeklyCanPick(19,time('2027-04-11T23:59:59.999+02:00')));
  assert.equal(WEEKLY_END,time('2027-04-12T00:00:00+02:00'));
  assert(!weeklyCanPick(20,WEEKLY_END));
  assert.equal(weeklyResultAt(19),time('2027-04-16T20:00:00+02:00'));
});

test('compares Sunday and Friday within the same round; ties, zero and double bonus', () => {
  const rounds={0:round()}, at=weeklyResultAt(0);
  for (const up of ['a','b']) assert.equal(weeklyAward(rounds,0,{up,down:'c'},at),5);
  assert.equal(weeklyAward(rounds,0,{up:'a',down:'b'},at),2);
  assert.equal(weeklyAward(rounds,0,{up:'c',down:'a'},at),0);
  assert.equal(weeklyAward(rounds,0,{up:'a',down:'a'},at),null);
  assert.equal(weeklyAward(rounds,0,{up:'outsider',down:'c'},at),null);
  assert.equal(weeklyTotal(rounds,{0:picks,1:picks},at),5);
  rounds[0].closing=snapshot();
  assert.equal(weeklyAward(rounds,0,picks,at),0);
});

test('never awards early or from missing, mismatched or invalid references', () => {
  const rounds={0:round()}, at=weeklyResultAt(0);
  assert.equal(weeklyAward(rounds,0,picks,at-1),null);
  for (const phase of ['opening','closing']) {
    const copy=structuredClone(rounds);delete copy[0][phase];
    assert.equal(weeklyAward(copy,0,picks,at),null);
  }
  rounds[0].closing.candidates.pop();
  assert.equal(weeklyAward(rounds,0,picks,at),null);
  rounds[0]=round(); rounds[0].closing.source='https://different.example/';
  assert.equal(weeklyAward(rounds,0,picks,at),null);
  rounds[0]=round(); rounds[0].opening.candidates[0].value=null;
  assert.equal(weeklyAward(rounds,0,picks,at),null);
  assert.equal(weeklyAward({0:snapshot(),1:snapshot(),2:snapshot()},0,picks,at),null);
});

test('a candidate leaving the top 10 is still scored against the frozen roster', () => {
  const r=round();r.closing.candidates.reverse();
  r.closing.candidates.unshift({id:'outsider',value:99});
  assert.equal(weeklyAward({0:r},0,picks,weeklyResultAt(0)),5);
});

test('new pick and pending results have separate dates; delayed results do not become zero points', () => {
  const rounds={0:round(),1:{candidates:snapshot().candidates}};
  let state=weeklyProgress(rounds,{0:picks},time('2026-11-30T00:01:00+01:00'));
  assert.equal(state.week,1);assert(state.available);
  assert.equal(state.nextResultAt,weeklyResultAt(0));
  assert.equal(state.resultAt,weeklyResultAt(1));
  assert.equal(state.latest,null);
  state=weeklyProgress(rounds,{0:picks},weeklyResultAt(0));
  assert.deepEqual(state.latest,{week:0,points:5});
  assert.equal(state.nextResultAt,weeklyResultAt(1));assert(!state.waiting);
  delete rounds[0].closing;
  state=weeklyProgress(rounds,{0:picks},weeklyResultAt(0));
  assert(state.waiting);assert.equal(state.latest,null);
  assert.equal(state.nextResultAt,weeklyResultAt(0));
  assert.equal(weeklyProgress({}, {},WEEKLY_END).nextResultAt,null);
});

test('server rules use the same weekly index and final cutoff as the client', () => {
  const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8').split('function weeklyPickOk()')[1].split('allow update:')[0];
  const origin=Number(rules.match(/ms - (\d+) \+ summer/)[1]);
  const [_, first, last]=rules.match(/ms >= (\d+) && ms < (\d+)/);
  const dst=Number(rules.match(/ms >= (\d+) \? 3600000/)[1]);
  for(let w=0;w<=19;w++) for(const ms of [weeklyDeadline(w)-1,weeklyDeadline(w)]) {
    const serverWeek=Math.trunc((ms-origin+(ms>=dst?3600000:0))/604800000);
    assert.equal(serverWeek,weeklyIndex(ms));
    assert.equal(ms>=Number(first)&&ms<Number(last),weeklyCanPick(serverWeek,ms));
  }
});

test('Tuesday recap keeps the frozen Sunday pick separate from the editable new pick', () => {
  const rounds={0:round(),1:{candidates:snapshot().candidates}};
  const nextPick={up:'b',down:'d'};
  assert.deepEqual(weeklyProgress(rounds,{0:picks},weeklyDeadline(0)-1).inFlight,[]);
  const state=weeklyProgress(rounds,{0:picks,1:nextPick},time('2026-12-01T12:00:00+01:00'));
  assert.deepEqual(state.inFlight,[{
    week:0,picks,deadline:weeklyDeadline(0),resultAt:weeklyResultAt(0),waiting:false
  }]);
  assert.equal(state.week,1);
  assert.equal(state.resultAt,weeklyResultAt(1));
  assert.deepEqual(weeklyProgress(rounds,{1:nextPick},time('2026-12-01T12:00:00+01:00')).inFlight,[]);
});

test('frozen recap waits for publication and clears for both zero and positive points', () => {
  const rounds={0:round()};
  delete rounds[0].closing;
  const played={0:picks};
  let state=weeklyProgress(rounds,played,weeklyResultAt(0));
  assert.equal(state.inFlight.length,1);assert(state.inFlight[0].waiting);
  rounds[0].closing=snapshot();
  state=weeklyProgress(rounds,played,weeklyResultAt(0));
  assert.deepEqual(state.inFlight,[]);assert.equal(state.latest.points,0);
  rounds[0]=round();
  assert.deepEqual(weeklyProgress(rounds,played,weeklyResultAt(0)).inFlight,[]);
  assert.deepEqual(weeklyProgress({}, {},weeklyResultAt(0)).inFlight,[]);
});
