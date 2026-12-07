import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import * as F from 'firebase/firestore';
import { groupsStore } from '../../js/groups.js';
import { weekOf } from '../../js/scoring.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required: never use production.');
const projectId = 'demo-election2027-prono-regression';
const common = 'e1ec7100202700000000000000000001';
const codes = [common, ...['a', 'b', 'c', 'd'].map(c => c.repeat(32))];
const now = '2027-01-15T12:00:00Z', week = String(weekOf(Date.parse(now)));
const grid = { pres: 'lepen', win: 52, top: [
  { id: 'lepen', pct: 30 }, { id: 'glucksmann', pct: 25 }, { id: 'philippe', pct: 20 },
  { id: 'melenchon', pct: 15 }, { id: 'attal', pct: 5 }
] };
const team = { coeur: 'Président test', pm: 'Premier ministre test', min: { Justice: 'Ministre test' }, jl: '', jn: '' };
let env, source;
before(async () => { source = await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8'); });
after(async () => { await env?.cleanup(); });

// Freeze only calendar calculations in this emulator project. Real server timestamps
// still authenticate each write, and the production rules keep request.time intact.
async function startAt(iso) {
  await env?.cleanup();
  const rules = source.replaceAll('request.time.toMillis()', String(Date.parse(iso)))
    .replace('let local = request.time + duration.value(', `let local = timestamp.value('${iso}') + duration.value(`);
  env = await initializeTestEnvironment({ projectId, firestore: { rules } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore(), batch = F.writeBatch(db);
    batch.set(F.doc(db, 'admin/access'), { uid: 'verified-admin' });
    for (const pid of ['alice', 'bob', 'vince']) {
      batch.set(F.doc(db, `players/${pid}`), { pseudo: pid });
      batch.set(F.doc(db, `devices/${pid}-device`), { pid, pin: 'a'.repeat(64) });
      batch.set(F.doc(db, `pronos/${pid}`), {
        weeks: { 0: grid }, weekly: { 0: { up: 'lepen', down: 'philippe' } }, daily: { 0: 1 },
        history: { l1: { '2026-10': ['lepen'] }, weeks: { '2026-11': grid } }, team
      });
    }
    for (const code of codes) {
      batch.set(F.doc(db, `groups/${code}`), { name: 'Test', creator: 'vince' });
      batch.set(F.doc(db, `groups/${code}/members/alice`), { pseudo: 'alice', shared: true, submitted: ['weeks'] });
    }
    batch.set(F.doc(db, 'players/alice/settings/groups'), { groups: Object.fromEntries(codes.map(code => [code, true])) });
    await batch.commit();
  });
}
beforeEach(async () => { await startAt(now); });
const client = () => env.authenticatedContext('alice-device', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const ref = (db = client(), pid = 'alice') => F.doc(db, `pronos/${pid}`);
const update = patch => F.updateDoc(ref(), { ...patch, updatedAt: F.serverTimestamp() });
const daily = { 'daily.41': 2, dailyDay: 41 };
const weekly = { [`weekly.${week}`]: { up: 'lisnard', down: 'philippe' } };

test('full prono saves to five groups and preserves historical weeks and months', async () => {
  const db = client(), groups = groupsStore({ F, db, me: () => ({ pid: 'alice', pseudo: 'alice' }) });
  const current = { ...grid, top: grid.top.map(slot => ({ ...slot, pct: 0 })) };
  await assertSucceeds(groups.writeProno(ref(db), {}, current, Number(week), '2027-01'));
  const saved = (await F.getDoc(ref(db))).data();
  assert.deepEqual(saved.weeks, { 0: grid, [week]: current });
  assert.deepEqual(saved.history.weeks, { '2026-11': grid, '2027-01': current });
  assert.deepEqual(saved.history.l1, { '2026-10': ['lepen'] });
  for (const code of codes) {
    const copy = (await F.getDoc(F.doc(db, `groups/${code}/weeks/alice`))).data();
    assert.deepEqual(copy.value, saved.weeks);
    assert.deepEqual(copy.history, saved.history.weeks);
  }
  await assertFails(update({ 'weeks.0': current }));
  await assertFails(update({ 'history.weeks.2026-11': current }));
  await assertFails(F.setDoc(F.doc(db, `groups/${common}/weeks/alice`), { value: { [week]: grid } }));
});

test('500 parrainages still saves with group copies and rejects unknown or duplicate IDs', async () => {
  const db = client(), groups = groupsStore({ F, db, me: () => ({ pid: 'alice', pseudo: 'alice' }) });
  const chosen = ['arthaud', 'branco', 'lepen'];
  await assertSucceeds(groups.writeProno(ref(db), { l2: chosen }, null, null, '2027-01'));
  assert.deepEqual((await F.getDoc(ref(db))).data().l2, chosen);
  await assertFails(update({ l2: ['lepen', 'lepen'] }));
  await assertFails(update({ l2: ['unknown'] }));
});

test('every Top 5 slot rejects unknown IDs; malformed grids and invalid finalists remain forbidden', async () => {
  for (let i = 0; i < 5; i++) {
    const bad = structuredClone(grid); bad.top[i].id = 'unknown';
    await assertFails(update({ [`weeks.${week}`]: bad }));
  }
  const duplicate = structuredClone(grid); duplicate.top[4].id = duplicate.top[0].id;
  const unordered = structuredClone(grid); unordered.top[4].pct = 21;
  const overflow = structuredClone(grid); overflow.top[0].pct = 40;
  const extraSlot = structuredClone(grid); extraSlot.top[2].extra = true;
  for (const bad of [duplicate, unordered, overflow, extraSlot, null, { ...grid, top: grid.top.slice(0, 4) },
    { ...grid, pres: 'philippe' }, { ...grid, win: 49 }, { ...grid, win: 90.1 }, { ...grid, extra: true }]) {
    await assertFails(update({ [`weeks.${week}`]: bad }));
  }
  for (const win of [50, 81, 90]) {
    await assertSucceeds(update({ [`weeks.${week}`]: { ...grid, win } }));
  }
});

test('daily writes still work; retired weekly game rejects changes without affecting archives', async () => {
  await assertSucceeds(update(daily));
  await assertFails(update(weekly));
  await assertFails(update({ 'daily.41': 3, dailyDay: 41 }));
  await assertFails(update({ 'daily.40': 5, dailyDay: 40 }));
  await assertFails(update({ 'daily.42': 0, dailyDay: 42 }));
  await assertFails(update({ 'daily.33': 0, dailyDay: 33 }));
  await assertFails(update({ [`weekly.${week}`]: { up: 'lisnard', down: 'lisnard' } }));
  await assertFails(update({ 'weekly.0': { up: 'lisnard', down: 'philippe' } }));
  for (const patch of [
    { 'daily.40': 1, dailyDay: 40, ...weekly, [`weekly.${week}`]: { up: 'lepen', down: 'lisnard' } },
    { 'daily.40': 1, dailyDay: 40, [`weeks.${week}`]: grid },
    { [`weekly.${week}`]: { up: 'lepen', down: 'lisnard' }, [`weeks.${week}`]: grid },
    { 'daily.40': 1, dailyDay: 40, 'history.l1.2026-10': ['philippe'] }
  ]) await assertFails(update(patch));
});

test('other players and stale timestamps cannot update any prono branch', async () => {
  for (const patch of [daily, weekly, { [`weeks.${week}`]: grid }]) {
    await assertFails(F.updateDoc(ref(client(), 'bob'), { ...patch, updatedAt: F.serverTimestamp() }));
    await assertFails(F.updateDoc(ref(), { ...patch, updatedAt: F.Timestamp.fromMillis(0) }));
  }
});

test('changing only ministers keeps votes; changing the executive requires a reset timestamp', async () => {
  const ministers = { ...team, min: { Culture: 'Autre ministre' } };
  await assertSucceeds(update({ team: ministers }));
  await assertFails(update({ team: { ...ministers, coeur: 'Autre président' } }));
  await assertFails(update({ team: { ...ministers, pm: 'Autre premier ministre' } }));
  await assertSucceeds(update({ team: { ...ministers, coeur: 'Autre président' }, teamResetAt: F.serverTimestamp() }));
});

test('game deadlines remain enforced and daily quiz stays independent of the Grand Prono lock', async () => {
  await startAt('2026-12-04T22:59:59Z');
  await assertFails(update({ 'daily.0': 0, dailyDay: 0 }));
  await startAt('2027-02-05T22:59:00Z');
  await assertFails(update({ l2: ['lepen'] }));
  await startAt('2027-04-17T21:59:00Z');
  await assertFails(update({ 'weeks.20': grid }));
  await assertSucceeds(update({ 'daily.133': 0, dailyDay: 133 }));
});


test('legacy public quiz writes stop when secure launch is enabled', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await F.setDoc(F.doc(context.firestore(), 'gameConfig/launch'), {secure:true, open:false});
  });
  await assertFails(update(daily));
});
