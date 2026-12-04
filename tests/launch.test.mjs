import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { invitationCode } from '../js/invitation.js';
import { COMMON_GROUP } from '../js/groups.js';
import { questions } from '../js/daily-questions.js';
import { classement } from '../js/scoring.js';
const code = '12345678123456781234567812345678';
const base = 'https://example.test/jeu/';
test('un lien de groupe peut être collé dans le raccourci iPhone', () => {
  assert.equal(invitationCode(base + '?g=' + code, base), code);
  assert.equal(invitationCode(code, base), code);
  for (const url of [
    base,
    base + '?g=' + COMMON_GROUP,
    'https://other.test/jeu/?g=' + code,
    'https://example.test/other/?g=' + code,
  ])
    assert.equal(invitationCode(url, base), '');
});
test('le quiz couvre Noël et son barème est identique dans la base', () => {
  const keys = JSON.parse(
    readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').match(
      /let keys = (\[[\d, ]+\]);/,
    )[1],
  );
  assert.ok(questions.length >= 21);
  assert.deepEqual(
    questions.map((q) => q.correct),
    keys,
  );
  questions.forEach((q, i) => {
    assert.equal(q.day, i);
    assert.equal(new Set(q.options).size, 5);
    assert.ok(q.options[q.correct]);
    assert.match(q.source, /^https:\/\//);
    assert.doesNotMatch(JSON.stringify(q), /tondelier|sans tricher|github\.com/i);
  });
});
test('les autres joueurs sont classés avec le score sans les réponses individuelles', () => {
  const [a] = classement(
    { alice: { pseudo: 'Alice' } },
    { alice: { quizPoints: 3, daily: {} } },
    {},
    [],
    [],
  );
  assert.equal(a.total, 3);
});
