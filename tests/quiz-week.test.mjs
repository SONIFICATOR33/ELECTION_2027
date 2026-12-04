import test from 'node:test';
import assert from 'node:assert/strict';
import {quizWeek,quizShare,quizChampions} from '../js/quiz-week.js';
import {projectGouves} from '../js/anonymous-gouves.js';
import {COMMON_GROUP} from '../js/groups.js';
const sat=Date.parse('2026-12-05T12:00:00+01:00'), sun=sat+864e5, mon=sun+864e5;
const result={status:{0:true,1:false,2:true},playedAt:{0:sat,1:sun,2:mon}};
test('la semaine repart lundi à Paris sans reprendre les rattrapages',()=>{
  assert.deepEqual(quizWeek(result,sun).days,[true,false]);
  assert.deepEqual(quizWeek(result,mon).days,[true]);
  assert.equal(quizWeek(result,mon,true).points,1);
  assert.equal(quizWeek({...result,playedAt:{0:sun,1:sun}},sun).points,0);
  assert.deepEqual(quizWeek(result,Date.parse('2026-12-06T23:59:59+01:00')).days,[true,false]);
  assert.deepEqual(quizWeek(result,Date.parse('2026-12-07T00:00:00+01:00')).days,[true]);
});
test('le défi partage le résultat sans réponse ni carrés, les ex aequo partagent le titre',()=>{
  const text=quizShare(result,sun);
  assert.match(text,/J’ai séché aujourd’hui…/);assert.match(text,/1\/2 cette semaine/);assert.match(text,/#2/);
  assert.match(text,/À ton tour !/);assert.doesNotMatch(text,/🟩|🟥|⬜/);
  assert.match(quizShare(result,sat),/Trouvé aujourd’hui !/);
  assert.equal(quizChampions({a:'Alice',b:'Bob'},{a:result,b:result},sun).length,2);
});
test('un gouve porte un pseudo dans le groupe et son numéro partout ailleurs',()=>{
  const data={players:{alice:{pseudo:'Alice'},bob:{pseudo:'Bob'}},pronos:{alice:{},bob:{}},
    links:{alice:{key:'key-a',number:1},bob:{key:'key-b',number:2}},
    cards:{'key-a':{number:1,value:{coeur:'A'},epoch:0},'key-b':{number:2,value:{coeur:'B'},epoch:0}},
    ballots:[{team:'key-b',voter:'key-a',rating:2,epoch:0}],members:new Map([['friends',{alice:'Alice',bob:'Bob'}]])};
  const inside=projectGouves(data,'friends','alice');
  assert.equal(inside.teams.bob.coeur,'B');assert.equal(inside.votes[0].team,'bob');
  const outside=projectGouves(data,COMMON_GROUP,'alice');
  assert.equal(outside.teams.bob,undefined);assert.equal(outside.players['key-b'].pseudo,'Vieux bouc n°2');
  assert.equal(outside.players['key-b'].anonymous,true);assert.equal(outside.votes[0].voter,'alice');
  assert.deepEqual(Object.keys(outside.rankingPlayers),['alice','bob']);
});
