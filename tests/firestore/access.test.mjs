import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp } from 'firebase/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required: never run these tests on a real database.');
const projectId = 'demo-election2027', adminUid = 'verified-google-admin';
const common = 'e1ec7100202700000000000000000001';
const google = { email_verified: true, firebase: { sign_in_provider: 'google.com' } };
const anonymous = { firebase: { sign_in_provider: 'anonymous' } };
const pin = 'a'.repeat(64);
const team = { coeur: 'Président test', pm: 'Premier ministre test', min: { Justice: 'Ministre test' }, jl: '', jn: '' };
let env;
const client = (uid, token = anonymous) => env.authenticatedContext(uid, token).firestore();
before(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8') } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    const seed = {
      'admin/access': { uid: adminUid },
      'devices/old-vince-device': { pid: 'vince', pin },
      'devices/alice-device': { pid: 'alice', pin },
      [`groups/${common}`]: { name: 'Tous', creator: 'vince' }
    };
    for (const pid of ['vince', 'alice']) {
      seed[`players/${pid}`] = { pseudo: pid };
      seed[`secrets/${pid}`] = { pin };
      seed[`privateProfiles/${pid}`] = { realName: `Nom fictif ${pid}` };
      seed[`pronos/${pid}`] = { weeks: {}, l1: ['lepen'], l1at: 123, history: { l1: { '2026-10': ['glucksmann'] } }, team };
      seed[`groups/${common}/members/${pid}`] = { pseudo: pid, shared: true, submitted: ['l1'] };
      seed[`groups/${common}/l1/${pid}`] = { value: ['lepen'], history: { '2026-10': ['glucksmann'] } };
      seed[`groups/${common}/teams/${pid}`] = { value: team };
    }
    await Promise.all(Object.entries(seed).map(([path, value]) => setDoc(doc(db, path), value)));
  });
});

test('known PIN and legacy device cannot access Vince or read private names', async () => {
  const old = client('old-vince-device');
  await assertFails(getDocs(collection(old, 'privateProfiles')));
  await assertFails(getDoc(doc(old, 'privateProfiles/vince')));
  await assertFails(updateDoc(doc(old, 'players/vince'), { lunch: 'lepen' }));
  await assertFails(getDocs(collection(old, 'pronos')));
  await assertFails(setDoc(doc(client('new-device'), 'devices/new-device'), { pid: 'vince', pin }));
  await assertFails(setDoc(doc(old, 'groups/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), { name: 'Groupe test', creator: 'vince' }));
});

test('only the configured verified Google UID can administer the existing Vince account', async () => {
  const admin = client(adminUid, google);
  await assertSucceeds(getDocs(collection(admin, 'privateProfiles')));
  await assertSucceeds(getDoc(doc(admin, 'pronos/vince')));
  await assertSucceeds(updateDoc(doc(admin, 'players/vince'), { lunch: 'lepen' }));
  await assertSucceeds(setDoc(doc(admin, 'groups/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), { name: 'Groupe test', creator: 'vince' }));
  await assertSucceeds(getDoc(doc(admin, `groups/${common}/members/vince`)));
  await assertFails(updateDoc(doc(admin, 'players/alice'), { lunch: 'lepen' }));
  for (const db of [client('another-google-account', google), client(adminUid), client(adminUid, { ...google, email_verified: false })]) {
    await assertFails(getDocs(collection(db, 'privateProfiles')));
    await assertFails(updateDoc(doc(db, 'players/vince'), { lunch: 'lepen' }));
  }
});

test('no client can enroll itself as administrator, including the current admin', async () => {
  for (const db of [client('alice-device'), client('other-google', google), client(adminUid, google)]) {
    await assertFails(setDoc(doc(db, 'admin/access'), { uid: 'other-google' }));
    await assertFails(deleteDoc(doc(db, 'admin/access')));
  }
  await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'admin/access')));
  await assertFails(getDocs(collection(client(adminUid, google), 'privateProfiles')));
});

test('ordinary players retain PIN login, their private profile and government permissions', async () => {
  const alice = client('alice-device');
  await assertSucceeds(getDoc(doc(alice, 'privateProfiles/alice')));
  await assertFails(getDoc(doc(alice, 'privateProfiles/vince')));
  await assertFails(getDocs(collection(alice, 'privateProfiles')));
  await assertSucceeds(setDoc(doc(client('alice-second'), 'devices/alice-second'), { pid: 'alice', pin }));
  await assertSucceeds(updateDoc(doc(alice, 'pronos/alice'), { team: { ...team, min: { Culture: 'Autre ministre test' } }, updatedAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(alice, `groups/${common}/teams/alice`), { value: team }));
});

test('January and its history are readable and immutable, including deletion and mixed writes', async () => {
  const db = client('alice-device'), ref = doc(db, 'pronos/alice');
  const before = (await assertSucceeds(getDoc(ref))).data();
  for (const patch of [
    { l1: ['glucksmann'] }, { l1: deleteField() }, { l1at: 456 }, { l1at: deleteField() },
    { 'history.l1.2026-10': ['lepen'] }, { 'history.l1': deleteField() },
    { l1: ['glucksmann'], team: { ...team, jn: 'Autre joker' } }
  ]) await assertFails(updateDoc(ref, { ...patch, updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { updatedAt: serverTimestamp() }));
  const after = (await getDoc(ref)).data();
  for (const key of ['l1', 'l1at', 'history', 'team']) assert.deepEqual(after[key], before[key]);
  const copy = doc(db, `groups/${common}/l1/alice`);
  await assertSucceeds(getDoc(copy));
  await assertFails(setDoc(copy, { value: ['lepen'] }));
  await assertFails(deleteDoc(copy));
  await assertFails(setDoc(doc(db, `groups/${common}/l1/new-copy`), { value: ['lepen'] }));
});
