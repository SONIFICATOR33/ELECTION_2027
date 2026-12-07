import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import * as F from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required');
test('legacy ranking snapshot is admin-only even for registered players', async () => {
  const rules = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const env = await initializeTestEnvironment({ projectId: 'demo-election2027-ranking-privacy', firestore: { rules } });
  try {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await F.setDoc(F.doc(db, 'admin/access'), { uid: 'verified-admin' });
      await F.setDoc(F.doc(db, 'players/alice'), { pseudo: 'Alice' });
      await F.setDoc(F.doc(db, 'devices/alice-device'), { pid: 'alice', pin: 'a'.repeat(64) });
      await F.setDoc(F.doc(db, 'rankingSnapshots/current'), { schema: 1, rows: [], forecasts: {}, participation: {}, thumbs: {}, publishedAt: F.serverTimestamp() });
    });
    const ref = db => F.doc(db, 'rankingSnapshots/current');
    const player = env.authenticatedContext('alice-device', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
    const admin = env.authenticatedContext('verified-admin', { email_verified: true, firebase: { sign_in_provider: 'google.com' } }).firestore();
    await assertFails(F.getDoc(ref(player)));
    await assertFails(F.getDoc(ref(env.unauthenticatedContext().firestore())));
    await assertSucceeds(F.getDoc(ref(admin)));
    await assertFails(F.updateDoc(ref(player), { publishedAt: F.serverTimestamp() }));
  } finally { await env.cleanup(); }
});
