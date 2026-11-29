import test from 'node:test';
import assert from 'node:assert/strict';
import { trustedGoogleAdmin } from '../js/admin-access.js';
import { FirebaseStore } from '../js/store.js';
import { cachedStore } from '../js/startup-session.js';

const user = { uid: 'verified-google-uid', isAnonymous: false };
const claims = { email_verified: true, firebase: { sign_in_provider: 'google.com' } };
const access = { uid: user.uid };

test('admin requires the trusted UID and a verified Google sign-in', () => {
  assert.equal(trustedGoogleAdmin(user, claims, access), true);
  for (const [u, c, a] of [
    [{ ...user, uid: 'other' }, claims, access],
    [{ ...user, isAnonymous: true }, claims, access],
    [user, { ...claims, firebase: { sign_in_provider: 'anonymous' } }, access],
    [user, { ...claims, email_verified: false }, access],
    [user, claims, undefined], [null, claims, access]
  ]) assert.equal(trustedGoogleAdmin(u, c, a), false);
});

test('Vince cannot use a PIN, including normalized variants, and cached sessions grant no privilege', async () => {
  const store = new FirebaseStore({});
  for (const pseudo of ['vince', 'Vince', ' Vîncé ']) {
    await assert.rejects(store.join(pseudo, '1234', 'login'), /connexion Google/);
  }
  assert.equal(cachedStore({ player: { pid: 'vince', pseudo: 'Vince' } }).isAdmin(), false);
  await assert.rejects(store.listRealNames(), /Google/);
});

test('Google logout clears the admin session without touching player documents', async () => {
  const store = new FirebaseStore({});
  let signedOut = false, reset = false;
  store.user = user; store.auth = { currentUser: user }; store._me = { pid: 'vince' }; store._admin = true;
  store.F = {}; // No Firestore write is available in this test.
  store.A = { async signOut() { signedOut = true; } };
  store.groups = { resetEnrollment() { reset = true; } };
  assert.equal(store.isAdmin(), true);
  await store.logout();
  assert.equal(signedOut && reset, true);
  assert.equal(store.me(), null);
  assert.equal(store.isAdmin(), false);
});
