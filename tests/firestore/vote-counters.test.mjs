import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import * as F from 'firebase/firestore';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulator required');
const a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
const team={coeur:'Président',pm:'PM',jl:'',jn:'',min:Object.fromEntries(['Intérieur','Économie et Finances','Affaires étrangères','Armées','Justice','Éducation nationale','Santé','Travail et Emploi','Écologie et Énergie','Agriculture','Culture'].map((k,i)=>[k,'Ministre '+i]))};
let env;
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-election2027-counters',firestore:{rules:await readFile(new URL('../../firestore.rules',import.meta.url),'utf8')}});});
after(async()=>{await env?.cleanup();});
beforeEach(async()=>{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore(),batch=F.writeBatch(db);
    batch.set(F.doc(db,'gameConfig/voteCounters'),{phase:'active',changedAt:F.serverTimestamp()});
    batch.set(F.doc(db,'gameConfig/launch'),{secure:true,open:true});
    batch.set(F.doc(db,'admin/access'),{uid:'admin-device'});
    for(const [pid,key,i] of [['alice',a,1],['bob',b,2],['carol',c,3]]){
      batch.set(F.doc(db,'players',pid),{pseudo:pid});
      batch.set(F.doc(db,'devices',pid+'-device'),{pid});
      batch.set(F.doc(db,'gouveLinks',pid),{key,number:i});
      batch.set(F.doc(db,'gouveOwners',key),{pid});
      batch.set(F.doc(db,'protectedTeams',pid),{value:team});
      batch.set(F.doc(db,'gouveCards',key),{number:i,value:team,epoch:0,updatedAt:null,points:0,voters:0});
    }
    await batch.commit();
  });
});
const client=pid=>env.authenticatedContext(pid+'-device',{firebase:{sign_in_provider:'anonymous'}}).firestore();
const admin=()=>env.authenticatedContext('admin-device',{firebase:{sign_in_provider:'google.com'},email_verified:true}).firestore();
const card=(db,key=b)=>F.doc(db,'gouveCards',key);
const ballot=(db,team=b,voter=a)=>F.doc(db,'gouveVotes',team+'~'+voter);
const vote=(rating,epoch=0,team=b,voter=a)=>({team,voter,rating,epoch});
function atomic(db,rating,points,voters,{epoch=0,team=b,voter=a}={}){
  const batch=F.writeBatch(db);
  batch.update(card(db,team),{points,voters});
  if(rating===null)batch.delete(ballot(db,team,voter));
  else batch.set(ballot(db,team,voter),vote(rating,epoch,team,voter));
  return batch.commit();
}
test('active counter: correct creation, change, zero and withdrawal',async()=>{
  const db=client('alice');
  await assertSucceeds(atomic(db,3,3,1));
  await assertSucceeds(atomic(db,1,1,1));
  await assertSucceeds(atomic(db,0,0,1));
  assert.equal((await F.getDoc(ballot(db))).data().rating,0);
  await assertSucceeds(atomic(db,null,0,0));
  assert.equal((await F.getDoc(ballot(db))).exists(),false);
});
test('reject fabricated totals, unpaired votes and voting for another player',async()=>{
  const db=client('alice');
  await assertFails(F.updateDoc(card(db),{points:3,voters:1}));
  await assertFails(F.setDoc(ballot(db),vote(3)));
  await assertFails(atomic(db,3,2,1));
  await assertFails(atomic(db,3,3,1,{voter:c}));
  await assertSucceeds(atomic(db,3,3,1));
  await assertFails(F.deleteDoc(ballot(db)));
  await assertFails(atomic(client('carol'),null,0,0,{voter:a}));
});
test('ministry changes retain totals and executive changes reset epoch and totals',async()=>{
  await assertSucceeds(atomic(client('alice'),3,3,1));
  const db=client('bob');
  const save=(value,epoch,points,voters)=>{
    const batch=F.writeBatch(db);
    batch.set(F.doc(db,'protectedTeams','bob'),{value});
    batch.set(card(db),{number:2,value,epoch,points,voters,updatedAt:F.serverTimestamp()});
    return batch.commit();
  };
  const changed={...team,min:{...team.min,Justice:'Nouveau ministre'}};
  await assertFails(save(changed,0,0,0));
  await assertSucceeds(save(changed,0,3,1));
  const executive={...changed,pm:'Nouveau PM'};
  await assertFails(save(executive,1,3,1));
  await assertSucceeds(save(executive,1,0,0));
  await assertFails(atomic(client('alice'),2,2,1));
  await assertSucceeds(atomic(client('alice'),2,2,1,{epoch:1}));
});
test('maintenance freezes votes and non-admin cannot activate or rebuild',async()=>{
  const db=client('alice'),ad=admin(),phase=F.doc(ad,'gameConfig/voteCounters');
  await assertFails(F.setDoc(F.doc(db,'gameConfig/voteCounters'),{phase:'frozen',changedAt:F.serverTimestamp()}));
  await assertSucceeds(F.setDoc(phase,{phase:'frozen',changedAt:F.serverTimestamp()}));
  await assertFails(atomic(db,3,3,1));
  await assertFails(F.updateDoc(card(db),{points:0,voters:0}));
  await assertSucceeds(F.updateDoc(card(ad),{points:0,voters:0}));
  await assertSucceeds(F.setDoc(phase,{phase:'active',changedAt:F.serverTimestamp()}));
  await assertSucceeds(atomic(db,3,3,1));
});
