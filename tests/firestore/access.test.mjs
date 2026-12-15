import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, serverTimestamp } from 'firebase/firestore';
import * as firestore from 'firebase/firestore';
import { FirebaseStore } from '../../js/store.js';
import { groupsStore } from '../../js/groups.js';
import { weekOf } from '../../js/scoring.js';
import { POSTES } from '../../js/data.js';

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

test('ordinary accounts can still save a full presidential grid and cast a valid vote', async () => {
  const alice = client('alice-device');
  const store = { F: firestore, db: alice, me: () => ({ pid: 'alice', pseudo: 'alice' }) };
  const groups = groupsStore(store);
  const full = { ...team, min: Object.fromEntries(POSTES.map(role => [role, 'Ministre test'])) };
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'players/alice/settings/groups'), { groups: { [common]: true } });
    await updateDoc(doc(context.firestore(), 'pronos/vince'), { team: full });
  });
  const grid = { pres: 'lepen', win: 52, top: [
    { id: 'lepen', pct: 30 }, { id: 'glucksmann', pct: 25 }, { id: 'philippe', pct: 20 },
    { id: 'melenchon', pct: 15 }, { id: 'attal', pct: 5 }
  ] };
  await assertSucceeds(groups.writeProno(doc(alice, 'pronos/alice'), {}, grid, weekOf(Date.now())));
  await assertSucceeds(groups.setTeamVote('vince', full, 2));
  assert.equal((await getDoc(doc(alice, 'teamVotes/vince~alice'))).data().rating, 2);
});

test('les scores des curseurs sont conservés et les grilles incohérentes refusées', async () => {
  const db = client('alice-device'), ref = doc(db, 'pronos/alice');
  const store = {F:firestore, db, secureLaunch:true, me:()=>({pid:'alice', pseudo:'alice'})};
  const groups = groupsStore(store), week = weekOf(Date.now());
  const ids = ['lepen','glucksmann','philippe','melenchon','attal'];
  const grid = {pres:'glucksmann', win:52.5, top:[32.5,27.5,22.5,12.5,5].map((pct,i)=>({id:ids[i],pct}))};
  await assertSucceeds(groups.writeProno(ref, {}, grid, week));
  assert.deepEqual((await getDoc(ref)).data().weeks[week], grid);
  for (const pct of [40,20]) {
    const invalid = {...grid, top:grid.top.map((choice,i)=>i === 0 ? {...choice,pct} : choice)};
    await assertFails(groups.writeProno(ref, {}, invalid, week));
  }
  assert.deepEqual((await getDoc(ref)).data().weeks[week], grid);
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

function adminStore() {
  const store = new FirebaseStore({});
  store.F = firestore;
  store.db = client(adminUid, google);
  store.user = { uid: adminUid, isAnonymous: false };
  store.auth = { currentUser: store.user };
  store._me = { pid: 'vince' }; store._admin = true;
  return store;
}

test('only the trusted admin can begin deletion, and Vince is protected', async () => {
  const admin = client(adminUid, google);
  for (const db of [client('alice-device'), client('old-vince-device'), client('other-google', google)]) {
    await assertFails(updateDoc(doc(db, 'players/alice'), { deleting: true }));
    await assertFails(deleteDoc(doc(db, 'players/alice')));
    await assertFails(deleteDoc(doc(db, 'pronos/alice')));
  }
  await assertFails(updateDoc(doc(admin, 'players/vince'), { deleting: true }));
  await assertFails(deleteDoc(doc(admin, 'players/vince')));
  await assertFails(deleteDoc(doc(admin, 'players/alice')));
  await assertFails(deleteDoc(doc(admin, 'pronos/alice')));
  const store = adminStore();
  await assert.rejects(store.deleteAccount({ pid: 'vince' }), /protégé/);
  await assert.rejects(store.deleteAccount({ pid: '../alice' }), /protégé/);
  store._admin = false;
  await assert.rejects(store.listAccounts(), /Google/);
  await assert.rejects(store.deleteAccount({ pid: 'alice' }), /Google/);
});

test('deletion blocks old devices, new login, votes and comments while allowing new registrations', async () => {
  const admin = client(adminUid, google), alice = client('alice-device');
  await assertSucceeds(updateDoc(doc(admin, 'players/alice'), { deleting: true }));
  await assertFails(getDocs(collection(alice, 'pronos')));
  await assertFails(updateDoc(doc(alice, 'pronos/alice'), { team, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(client('alice-second'), 'devices/alice-second'), { pid: 'alice', pin }));
  await assertFails(setDoc(doc(admin, `groups/${common}/teams/alice/comments/new`), {
    author: 'vince', pseudo: 'vince', text: 'Commentaire test', createdAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(admin, 'teamVotes/alice~vince'), {
    team: 'alice', voter: 'vince', rating: 1, composition: team, createdAt: serverTimestamp()
  }));
  const newcomer = client('new-device'), batch = firestore.writeBatch(newcomer);
  batch.set(doc(newcomer, 'players/new-player'), { pseudo: 'Nouveau', createdAt: serverTimestamp() });
  batch.set(doc(newcomer, 'secrets/new-player'), { pin });
  batch.set(doc(newcomer, 'devices/new-device'), { pid: 'new-player', pin });
  batch.set(doc(newcomer, 'pronos/new-player'), { weeks: {}, updatedAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
});

test('account deletion cleans all related data, paginates votes and devices, and preserves other players', async () => {
  const privateGroup = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore(), data = {
      'players/alice/settings/groups': { groups: { [common]: true, [privateGroup]: true } },
      'portraits/alice': { value: 'chatte' },
      [`groups/${privateGroup}`]: { name: 'Privé', creator: 'vince' },
      [`groups/${privateGroup}/members/alice`]: { pseudo: 'alice' },
      [`groups/${privateGroup}/weeks/alice`]: { value: { 0: { pres: 'lepen' } } },
      [`groups/${privateGroup}/teams/alice/comments/reply`]: { author: 'vince', text: 'Test' },
      [`groups/${common}/teams/vince/comments/old`]: { author: 'alice', text: 'Test' },
      [`groups/${common}/teams/vince/comments/keep`]: { author: 'vince', text: 'Garder' },
      'teamVotes/alice~vince': { team: 'alice', voter: 'vince', rating: 3 },
      'teamVotes/vince~bob': { team: 'vince', voter: 'bob', rating: 2 }
    };
    for (let i = 0; i < 505; i++) data[`teamVotes/team${i}~alice`] = { team: `team${i}`, voter: 'alice', rating: 1 };
    for (let i = 0; i < 105; i++) data[`devices/alice-${i}`] = { pid: 'alice', pin };
    for (let i = 0; i < 105; i++) data[`groups/${common}/teams/vince/comments/other-${i}`] = { author: 'vince', text: 'Garder' };
    const entries = Object.entries(data);
    for (let i = 0; i < entries.length; i += 100) {
      const batch = firestore.writeBatch(db);
      for (const [path, value] of entries.slice(i, i + 100)) batch.set(doc(db, path), value);
      await batch.commit();
    }
  });
  const store = adminStore();
  const account = (await store.listAccounts()).find(p => p.pid === 'alice');
  assert.equal(account.realName, 'Nom fictif alice');
  await store.deleteAccount(account);
  await store.deleteAccount(account); // A duplicate request is harmless.
  assert.deepEqual((await store.listAccounts()).map(p => p.pid), ['vince']);
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const path of ['players/alice', 'secrets/alice', 'pronos/alice', 'privateProfiles/alice', 'portraits/alice',
      'players/alice/settings/groups', 'devices/alice-device', 'devices/alice-104',
      `groups/${common}/members/alice`, `groups/${common}/l1/alice`, `groups/${privateGroup}/weeks/alice`,
      `groups/${privateGroup}/teams/alice/comments/reply`, `groups/${common}/teams/vince/comments/old`]) {
      assert.equal((await getDoc(doc(db, path))).exists(), false, path);
    }
    assert.deepEqual((await getDocs(collection(db, 'teamVotes'))).docs.map(d => d.id), ['vince~bob']);
    assert.equal((await getDocs(collection(db, `groups/${common}/teams/vince/comments`))).size, 106);
    assert.equal((await getDoc(doc(db, 'pronos/vince'))).data().team.coeur, team.coeur);
    assert.equal((await getDoc(doc(db, 'admin/access'))).data().uid, adminUid);
  });
  await assertFails(updateDoc(doc(client('alice-device'), 'players/alice'), { lunch: 'lepen' }));
});

test('an interrupted cleanup can resume and a stale selection cannot delete a recreated account', async () => {
  const store = adminStore(), account = (await store.listAccounts()).find(p => p.pid === 'alice');
  store.F = { ...firestore, async getDocsFromServer() { throw new Error('Connexion coupée'); } };
  await assert.rejects(store.deleteAccount(account), /Connexion coupée/);
  store.F = firestore;
  assert.equal((await store.listAccounts()).find(p => p.pid === 'alice').deleting, true);
  await store.deleteAccount(account);
  await env.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'players/alice'), {
    pseudo: 'alice', createdAt: firestore.Timestamp.fromMillis(1796070000000)
  }));
  await assert.rejects(store.deleteAccount(account), /a changé/);
  assert.equal((await getDoc(doc(store.db, 'players/alice'))).data().deleting, undefined);
});

test('migration preserves many historical votes within the Firestore batch access limit', async () => {
  const admin = adminStore();
  const ids = Array.from({length: 12}, (_, i) => 'membre' + i);
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const [i, id] of ids.entries()) {
      await setDoc(doc(db, 'players', id), {pseudo: id});
      await setDoc(doc(db, 'pronos', id), {weeks: {}, team});
      await setDoc(doc(db, 'teamVotes', id + '~' + ids[(i+1)%ids.length]), {
        team: id, voter: ids[(i+1)%ids.length], rating: 1,
        composition: team, createdAt: serverTimestamp()
      });
    }
  });
  admin.groups = groupsStore(admin);
  await admin.groups.prepareAnonymousGouves();
  await admin.groups.prepareAnonymousGouves();
  assert.equal((await getDocs(collection(admin.db, 'gouveVotes'))).size, ids.length);
  await assertSucceeds(setDoc(doc(admin.db, 'gameConfig/launch'), {secure: true, open: false}));
});

test('les gouves publics gardent un numéro stable sans révéler leur propriétaire, et conservent leurs votes', async()=>{
  const admin=adminStore(), db=admin.db, alice=client('alice-device'), stranger=client('bob-device');
  const full={...team,min:Object.fromEntries(POSTES.map(role=>[role,'Ministre test']))};
  await env.withSecurityRulesDisabled(async c=>{
    const db=c.firestore(); await Promise.all([
      setDoc(doc(db,'players/bob'),{pseudo:'Bob'}),setDoc(doc(db,'devices/bob-device'),{pid:'bob',pin}),
      setDoc(doc(db,'pronos/bob'),{weeks:{}}),
      updateDoc(doc(db,'pronos/vince'),{team:full}),
      setDoc(doc(db,'teamVotes/vince~alice'),{team:'vince',voter:'alice',rating:3,composition:full,createdAt:serverTimestamp()})
    ]);
  });
  admin.groups=groupsStore(admin);
  await admin.groups.prepareAnonymousGouves();
  await admin.groups.prepareAnonymousGouves();
  await setDoc(doc(db,'gameConfig/launch'),{open:false,secure:true});
  admin.secureLaunch=true;
  const forPlayer=(db,pid)=>groupsStore({F:firestore,db,secureLaunch:true,isAdmin:()=>false,me:()=>({pid,pseudo:pid})});
  const member=forPlayer(alice,'alice'), outside=forPlayer(stranger,'bob');
  const v=(await getDoc(doc(db,'gouveLinks/vince'))).data(), a=(await getDoc(doc(alice,'gouveLinks/alice'))).data();
  const group=await admin.groups.createGroup('Les amis');
  const second=await admin.groups.createGroup('Les autres amis');
  for(const code of [group,second]) {await admin.groups.addMember(code,'vince');await member.join(code);}
  assert.equal((await getDoc(doc(stranger,'pronos/vince'))).data().team,null);
  for(const path of ['protectedTeams/vince','gouveLinks/vince','gouveOwners/'+v.key,'teamVotes/vince~alice',`groups/${common}/teams/vince`])
    await assertFails(getDoc(doc(stranger,path)));
  await assertFails(getDocs(collection(stranger,'gouveLinks')));
  const card=(await getDoc(doc(stranger,'gouveCards',v.key))).data();
  assert.deepEqual(card.value,full);
  assert.equal(card.updatedAt,null);
  assert.deepEqual(Object.keys(card).sort(),['epoch','number','updatedAt','value']);
  assert.equal((await getDoc(doc(stranger,'gouveVotes',v.key+'~'+a.key))).data().rating,3);
  assert.equal(await outside.anonymousThumbs(v.key),3);
  assert.deepEqual((await getDoc(doc(alice,'gouveLinks/vince'))).data(),v);
  await outside.setTeamVote(v.key,full,2);
  await outside.setTeamVote(v.key,full,1);
  assert.equal(await outside.anonymousThumbs(v.key),4);
  await member.setTeamVote('vince',full,2);
  assert.equal(await outside.anonymousThumbs(v.key),3);
  await admin.groups.removeMember(group,'alice');
  await assertSucceeds(getDoc(doc(alice,'gouveLinks/vince')));
  await admin.groups.removeMember(second,'alice');
  await assertFails(getDoc(doc(alice,'gouveLinks/vince')));
  await assertFails(getDoc(doc(alice,'protectedTeams/vince')));
  await assertFails(member.setTeamVote('vince',full,3));
  await member.setTeamVote(v.key,full,3);
  const changed={...full,jn:'Nouveau joker'};
  await admin.groups.syncSharedTeam(changed,false,full);
  assert.equal(await outside.anonymousThumbs(v.key),4);
  const executive={...changed,pm:'Autre Premier ministre'};
  await admin.groups.syncSharedTeam(executive,false,changed);
  assert.equal(await outside.anonymousThumbs(v.key),0);
  await admin.groups.syncSharedTeam(full,false,executive);
  assert.equal(await outside.anonymousThumbs(v.key),0);
  assert.deepEqual((await getDoc(doc(db,'gouveLinks/vince'))).data(),v);
  await assertFails(updateDoc(doc(alice,'gouveLinks/alice'),{key:v.key}));
  await assert.rejects(outside.setTeamVote(v.key,changed,3), /a changé/);
  await assertFails(updateDoc(doc(stranger,'gouveCards',v.key),{number:12}));
  const outsideStore={F:firestore,db:stranger,secureLaunch:true,me:()=>({pid:'bob'}),registeredPlayers:()=>admin.registeredPlayers()};
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{stop();reject(Error('Flux anonyme non chargé'));},6000);
    const stop=groupsStore(outsideStore).watchGame(data=>{
      if(!data.votesReady || !data.cards[v.key])return;
      clearTimeout(timer);stop();
      try{assert.equal(data.links.vince,undefined);assert.equal(data.cards[v.key].number,v.number);resolve();}catch(e){reject(e);}
    },e=>{clearTimeout(timer);stop();reject(e);});
  });
  const toDelete=(await admin.listAccounts()).find(p=>p.pid==='alice');
  await admin.deleteAccount(toDelete);
  assert.equal((await getDoc(doc(db,'gouveCards',a.key))).exists(),false);
  assert.equal((await getDoc(doc(db,'gouveLinks/alice'))).exists(),false);
  assert.equal((await getDoc(doc(db,'gouveCards',v.key))).exists(),true);

});

test('le premier choix est sauvegardé seul et reste privé sans créer un prono complet',async()=>{
  const alice=client('alice-device'), ref=doc(alice,'pronoDrafts/alice');
  const value={pres:'glucksmann',win:52,top:Array.from({length:5},()=>({id:'',pct:0}))};
  const store=new FirebaseStore({});Object.assign(store,{_me:{pid:'alice'},F:firestore,db:alice,secureLaunch:true});
  await store.savePronoDraft(value,'null');
  assert.deepEqual((await getDoc(ref)).data().value,value);
  assert.deepEqual((await getDoc(doc(alice,'pronos/alice'))).data().weeks,{});
  await assertFails(getDoc(doc(client(adminUid,google),'pronoDrafts/alice')));
  await assertFails(setDoc(ref,{value:{...value,pres:'invented'},base:'null',updatedAt:serverTimestamp()}));
});

test('la dernière visite est horodatée par le serveur et privée', async () => {
  const alice = client('alice-device'), admin = client(adminUid,google);
  const own = doc(alice,'lastVisits/alice');
  await assertSucceeds(setDoc(own,{at:serverTimestamp()}));
  await assertSucceeds(setDoc(own,{at:serverTimestamp()}));
  await assertFails(setDoc(own,{at:0}));
  await assertFails(setDoc(own,{at:serverTimestamp(),extra:1}));
  await assertFails(setDoc(doc(alice,'lastVisits/vince'),{at:serverTimestamp()}));
  await assertFails(getDoc(own));
  await assertFails(getDocs(collection(alice,'lastVisits')));
  await assertFails(deleteDoc(own));
  assert.equal((await getDocs(collection(admin,'lastVisits'))).size,1);
});

test('reset admin sur un compte existant : nouveau code, sessions révoquées et données conservées', async () => {
  const store = adminStore(), db = store.db;
  const account = {pid:'alice', pseudo:'alice', identity:'null', pinVersion:0};
  const alice = client('alice-device'), next = client('new-device');
  const binding = doc(next, 'devices/new-device');
  const readAccount = async () => Promise.all(['pronos/alice', 'privateProfiles/alice',
    `groups/${common}/members/alice`, `groups/${common}/l1/alice`].map(async path => (await getDoc(doc(db,path))).data()));
  const before = await readAccount();
  await assert.rejects(store.resetAccountPin(account, '123'));
  await assert.rejects(store.resetAccountPin({...account, pid:'vince'}, '0412'));
  await assertFails(updateDoc(doc(alice, 'secrets/alice'), {pin:'b'.repeat(64)}));
  await assertFails(updateDoc(doc(db, 'players/alice'), {pinVersion:1}));
  await assertFails(updateDoc(doc(db, 'secrets/alice'), {pin:'b'.repeat(64)}));
  await store.resetAccountPin(account, '0412');
  await assert.rejects(store.resetAccountPin(account, '2222'), /Actualise/);
  await assertFails(getDoc(doc(alice, 'privateProfiles/alice')));
  await assertFails(setDoc(binding, {pid:'alice', pin, pinVersion:1}));
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('alice:0412'))).toString('hex');
  await assertFails(setDoc(binding, {pid:'alice', pin:hash}));
  await assertSucceeds(setDoc(binding, {pid:'alice', pin:hash, pinVersion:1}));
  await assertSucceeds(getDoc(doc(next, 'privateProfiles/alice')));
  assert.deepEqual(await readAccount(), before);
});
