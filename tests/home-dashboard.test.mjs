import test from 'node:test';
import assert from 'node:assert/strict';
import { homeDashboard, homeStandings } from '../js/home-dashboard.js';
import { POSTES, LOCK2, LOCKGP, RES2 } from '../js/data.js';
import { weeklyDeadline, weeklyResultAt, WEEKLY_END } from '../js/weekly.js';

const time = Date.parse('2026-11-30T10:00:00+01:00');
const rounds = { 1:{ candidates:Array.from({length:10},(_,i)=>({id:'c'+i})) } };
const team = { coeur:'A', pm:'B', min:Object.fromEntries(POSTES.map(post=>[post,'C'])) };
const prono = { l2:['a'], weeks:{0:{pres:'a',top:[]}}, team, weekly:{0:{up:'a',down:'b'}} };

test('home shows campaign deadlines only; retired weekly picks are never pending', () => {
  const state=homeDashboard({prono,team,rounds,now:time});
  assert.equal(state.nextPoints.date,+RES2);
  assert.equal(state.nextDeadline.key,'l2');
  assert.equal(state.remaining,0);
  assert.deepEqual(state.tasks.map(task=>task.state),['done','done']);
  assert.equal(state.teamSummary,'Gouve complet et publié');
  assert.equal(state.latest,null);
});

test('drafts stay to validate, including a full unpublished government', () => {
  const state=homeDashboard({prono:{...prono,team:undefined},team,dirty:{gp:true},rounds,now:time});
  assert.equal(state.remaining,1); assert.equal(state.tasks[1].state,'draft');
  assert.match(state.teamSummary,/Brouillon à valider/); assert.equal(state.teamCount,13);
});

test('closed steps stay closed and official scores wait for official results', () => {
  const closed=homeDashboard({now:+LOCKGP});
  assert.equal(closed.remaining,0); assert.equal(closed.nextDeadline,null);
  assert.deepEqual(closed.tasks.map(task=>task.state),['closed','closed']);
  const official=homeDashboard({prono:{l2:['a']},now:+RES2+1000});
  assert.equal(official.nextPoints.official,true); assert.equal(official.nextPoints.waiting,true);
  assert.equal(homeDashboard({prono:{l2:['a']},now:+RES2+1000,results:{etape2:['a']}}).nextPoints,null);
  assert.equal(homeDashboard({now:+LOCK2}).tasks[0].state,'closed');
});

test('home leaders use actual scores, honor ties and do not crown zero-point players', () => {
  const rows=[{pid:'c',pseudo:'Claire',total:2},{pid:'b',pseudo:'Basile',total:5},{pid:'a',pseudo:'Alice',total:5},{pid:'d',pseudo:'Denis',total:0}];
  assert.deepEqual(homeStandings(rows).map(row=>[row.pid,row.rank,row.tied]),[['a',1,true],['b',1,true],['c',3,false]]);
  assert.deepEqual(homeStandings(rows,()=>0),[]);
  assert.deepEqual(homeStandings([]),[]);
  assert.equal(homeStandings(rows,row=>row.pid==='d'?9:0)[0].pid,'d');
  assert.equal(rows[0].pid,'c');
});

test('home points include players at zero without changing scores or tie ranks', () => {
  const rows = [
    {pid:'vince',pseudo:'Vince',total:2},
    {pid:'bruno',pseudo:'Bruno',total:0},
    {pid:'alice',pseudo:'Alice',total:0},
    {pid:'claire',pseudo:'Claire',total:0}
  ];
  const before = structuredClone(rows);
  const leaders = homeStandings(rows, row=>row.total, 3, {includeZero:true});
  assert.deepEqual(leaders.map(row=>[row.pid,row.value,row.rank,row.tied]), [
    ['vince',2,1,false],['alice',0,2,true],['bruno',0,2,true]
  ]);
  assert.deepEqual(rows,before);
  // Government previews keep their existing rule: only votes already received.
  assert.deepEqual(homeStandings(rows,()=>0),[]);
});

test('a starting group shows all players tied, while unavailable scores stay excluded', () => {
  const rows=[{pid:'a',pseudo:'Alice',total:0},{pid:'b',pseudo:'Bruno',total:0},{pid:'c',pseudo:'Claire',total:NaN}];
  assert.deepEqual(homeStandings(rows,row=>row.total,3,{includeZero:true}).map(row=>[row.pid,row.rank,row.tied]),[
    ['a',1,true],['b',1,true]
  ]);
  assert.deepEqual(homeStandings([],row=>row.total,3,{includeZero:true}),[]);
});
