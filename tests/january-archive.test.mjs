import test from 'node:test';
import assert from 'node:assert/strict';
import { classement, hasResults } from '../js/scoring.js';
import { groupsStore, COMMON_GROUP } from '../js/groups.js';
import { fakeFirestore } from './helpers/fake-firestore.js';

test('January never gives points or triggers results; active scores are unchanged', () => {
  const players = { ancien: { pseudo: 'Ancien' }, nouveau: { pseudo: 'Nouveau' } };
  const pronos = { ancien: { l1: ['a'], l2: ['a'], history: { l1: { '2026-11': ['a'] } } }, nouveau: { l2: ['a'] } };
  const before = structuredClone(pronos);
  const score = R => classement(players, pronos, R, ['a', 'b'], ['a', 'b'], () => 5);
  assert.deepEqual(score({ etape1: ['a'] }), score({}));
  assert.deepEqual(score({ etape1: ['a'], etape2: ['a'] }), score({ etape2: ['a'] }));
  assert.equal(score({ etape1: ['a'], etape2: ['a'] })[0].total, 10);
  assert.equal(hasResults({ etape1: ['a'] }), false);
  assert.equal(hasResults({ etape2: ['a'] }), true);
  assert.deepEqual(pronos, before);
});

test('reconnection and active saves preserve January archives without republishing them', async () => {
  const own = 'pronos/testeur', copy = `groups/${COMMON_GROUP}/l1/testeur`;
  const archived = { value: ['lepen'], history: { '2026-10': ['glucksmann'] } };
  const { data, client } = fakeFirestore({
    [own]: { weeks: {}, l1: archived.value, history: { l1: archived.history } },
    [copy]: archived,
    [`groups/${COMMON_GROUP}`]: { name: 'Tous', creator: 'vince' },
    [`groups/${COMMON_GROUP}/members/testeur`]: { pseudo: 'testeur', shared: true, submitted: ['l1'] },
    'players/testeur/settings/groups': { groups: { [COMMON_GROUP]: true } }
  });
  const groups = groupsStore({ F: client('testeur'), db: {}, me: () => ({ pid: 'testeur', pseudo: 'testeur' }) });
  await groups.ensureCommonGroup();
  await groups.writeProno(own, { l2: ['lepen'] }, null, null, '2026-11');
  await assert.rejects(groups.writeProno(own, { l1: ['glucksmann'] }), /archivée/);
  assert.deepEqual(data.get(copy), archived);
  assert.deepEqual(data.get(own).l1, archived.value);
  assert.deepEqual(data.get(own).history.l1, archived.history);
});
