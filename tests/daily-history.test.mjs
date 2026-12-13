import test from 'node:test';
import assert from 'node:assert/strict';
import { dailySections, currentDay, questionHistory, questions, pendingQuestions, dailyPoints, catchupLabel } from '../js/daily-questions.js';
test('les questions précédentes sont datées, décroissantes et sans question future', () => {
  assert.deepEqual(questionHistory({},0), []);
  const history=questionHistory({'0':3,'1':0},3);
  assert.deepEqual(history.map(q=>q.day),[2,1,0]);
  assert.equal(history[0].action,'Jouer');
  assert.equal(history[1].state,'Joué');
  assert.equal(history[2].state,'Réussi');
  assert.equal(history[2].label,'5 décembre');
  assert.equal(history[0].correction,'');
  for (const entry of history.slice(1)) {
    const q=questions[entry.day];
    assert.equal(entry.action,'');
    assert.equal(entry.question,q.question);
    assert.equal(entry.correction,q.options[q.correct]+' · '+q.explanation);
    assert.equal(entry.source,q.source);
  }
});
test('le rattrapage reste limité à sept jours, puis la correction seule est disponible',()=>{
  const history=questionHistory({},8);
  assert.equal(history.find(q=>q.day===1).action,'Jouer');
  assert.equal(history.find(q=>q.day===1).correction,'');
  const expired=history.find(q=>q.day===0);
  assert.equal(expired.action,'');
  assert.equal(expired.correction,questions[0].options[questions[0].correct]+' · '+questions[0].explanation);
  assert.equal(expired.source,questions[0].source);
  assert.equal(history.find(q=>q.day===0).state,'Terminé');
  assert.equal(currentDay(Date.parse('2026-12-06T22:59:59Z')),1);
  assert.equal(currentDay(Date.parse('2026-12-06T23:00:00Z')),2);
});

test('trois questions jouables récentes puis le reste, sans doublons ni questions expirées',()=>{
  const { recent, more, archive } = dailySections({ 7:0, 5:1 },8);
  assert.deepEqual(recent.map(q=>q.day),[6,4,3]);
  assert.deepEqual(more.map(q=>q.day),[2,1]);
  assert.deepEqual(more.filter(q=>q.expires).map(q=>q.day),[1]);
  assert.deepEqual(archive.map(q=>q.day),[7,5,0]);
  assert.equal(dailySections({0:1},1).recent.length,0);
  assert.equal(dailySections({},0).more.length,0);
});

test('le raccourci rattrape du plus ancien au plus récent, hors question du jour', () => {
  assert.deepEqual(pendingQuestions({},8).map(q=>q.day),[1,2,3,4,5,6,7]);
  assert.deepEqual(pendingQuestions({},9).map(q=>q.day),[2,3,4,5,6,7,8]);
  assert.deepEqual(pendingQuestions({},0),[]);
  assert.deepEqual(pendingQuestions({},149),[]);
});

test('le rattrapage ignore les réponses justes ou fausses et conserve les points', () => {
  const answers = {0:questions[0].correct,1:questions[1].correct,2:(questions[2].correct+1)%questions[2].options.length};
  const before = structuredClone(answers), order = questions.map(q=>q.day);
  assert.equal(dailyPoints(answers),2);
  assert.deepEqual(pendingQuestions(answers,8).map(q=>q.day),[3,4,5,6,7]);
  assert.deepEqual(answers,before);
  assert.deepEqual(questions.map(q=>q.day),order);
  const next = pendingQuestions(answers,8)[0];
  const saved = {...answers,[next.day]:next.correct};
  assert.equal(dailyPoints(saved),3);
  assert.equal(pendingQuestions(saved,8)[0].day,4);
  assert.equal(dailyPoints(saved),3);
  assert.equal(catchupLabel(pendingQuestions(saved,8).length),'4 questions à rattraper · 4 points à gagner !');
  const complete = {...saved};
  for (const q of pendingQuestions(saved,8)) complete[q.day]=q.correct;
  assert.deepEqual(pendingQuestions(complete,8),[]);
  assert.equal(dailyPoints(complete),7);
});

test('le changement de jour à Paris retire la question la plus ancienne', () => {
  assert.equal(pendingQuestions({},currentDay(Date.parse('2026-12-13T22:59:59Z')))[0].day,1);
  assert.equal(pendingQuestions({},currentDay(Date.parse('2026-12-13T23:00:00Z')))[0].day,2);
});
