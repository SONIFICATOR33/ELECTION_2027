import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import * as F from 'firebase/firestore';
import { FirebaseStore } from '../../js/store.js';
import { currentDay, questions } from '../../js/daily-questions.js';

test('le point du jour se conserve une fois et le choix reste lisible par son auteur seul', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Émulateur requis.');
  // Shift only the opening instant in this isolated emulator project, so Friday also tests a live round.
  const source = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const real = Date.now(),
    launch = Date.parse('2026-12-05T10:00:00+01:00');
  const rules = source
    .replaceAll('1796425200000', String(real - 3600000))
    .replaceAll('1806195600000', String(real + 86400000));
  const env = await initializeTestEnvironment({ projectId: 'demo-quiz-launch', firestore: { rules } });
  const original = Date.now;
  try {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      for (const pid of ['alice', 'bob']) {
        await F.setDoc(F.doc(db, 'players', pid), { pseudo: pid });
        await F.setDoc(F.doc(db, 'devices', pid), { pid });
        await F.setDoc(F.doc(db, 'pronos', pid), { weeks: {} });
      }
    });
    const alice = env.authenticatedContext('alice').firestore(),
      bob = env.authenticatedContext('bob').firestore();
    const store = new FirebaseStore({});
    Object.assign(store, { _me: { pid: 'alice' }, db: alice, F, secureLaunch: true });
    Date.now = () => launch;
    const day = currentDay();
    assert.equal(day, 0);
    const first = await store.saveDaily(day, questions[day].correct);
    assert.equal(first.answer, questions[day].correct);
    assert.equal(first.points, 1);
    const duplicate = await store.saveDaily(day, 0);
    assert.equal(duplicate.answer, first.answer);
    assert.equal(duplicate.points, 1);
    Date.now = original;
    assert.equal(
      (await F.getDoc(F.doc(alice, 'quizPrivate/alice'))).data().answers['0'],
      questions[0].correct,
    );
    const shared = (await F.getDoc(F.doc(bob, 'pronos/alice'))).data();
    assert.equal(shared.quizPoints, 1);
    assert.equal(shared.daily, undefined);
    await assertFails(F.getDoc(F.doc(bob, 'quizPrivate/alice')));
    await assertFails(F.getDoc(F.doc(bob,'quizResults/alice')));
    await env.withSecurityRulesDisabled(async context=>{
      for(const pid of ['alice','bob'])await F.setDoc(F.doc(context.firestore(),'groupAccess',pid),{codes:['aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],changed:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'});
    });
    const result=(await F.getDoc(F.doc(bob,'quizResults/alice'))).data();
    assert.deepEqual(result.status,{'0':true});
    assert.equal(result.answers,undefined);
    await assertFails(F.getDoc(F.doc(bob,'quizPrivate/alice')));
    await assertFails(F.updateDoc(F.doc(alice,'quizResults/alice'),{'status.0':false}));

    await assertFails(
      F.updateDoc(F.doc(alice, 'pronos/alice'), { quizPoints: 5, updatedAt: F.serverTimestamp() }),
    );
  } finally {
    Date.now = original;
    await env.cleanup();
  }
});
