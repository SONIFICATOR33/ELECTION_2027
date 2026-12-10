import test from 'node:test';
import assert from 'node:assert/strict';
import { groupDirectory } from '../js/admin-accounts.js';
import { launchGroups } from '../js/launch-groups.js';
import { COMMON_GROUP } from '../js/groups.js';
import { GROUP_ALIASES } from '../js/group-aliases.js';

function setup() {
  const data = {
    players: [['a',{pseudo:'PetitBouc',createdAt:{toMillis:()=>42}}],['b',{pseudo:'B'}],['c',{pseudo:'C',deleting:true}],['d',{pseudo:'D'}]],
    privateProfiles: [['a',{realName:'Élodie'}],['c',{realName:'Ancien'}]],
    groups: [[COMMON_GROUP,{name:'Tous'}],[Object.keys(GROUP_ALIASES)[0],{name:'Archive'}],['x',{name:'X'}],['y',{name:'Y'}]],
    'groups/x/members': [['b',{pseudo:'B'}]], 'groups/y/members': [['b',{pseudo:'B'}]]
  };
  const store = {isAdmin:()=>true, F:{
    collection:(_, ...path)=>path.join('/'), query:ref=>ref, orderBy(){}, limit(){}, documentId(){},
    getDocsFromServer: async ref => ({docs:data[ref].map(([id,value])=>({id,data:()=>value}))})
  }};
  store.groups = launchGroups(store);
  return store;
}

test('annuaire privé : inscription récente sans groupe, nom facultatif et groupes multiples', async () => {
  const {players,groups} = await groupDirectory(setup());
  assert.deepEqual(groups.map(g=>g.code), ['x','y']);
  assert.deepEqual(players.map(p=>p.pid), ['a','b','d']);
  assert.deepEqual(players[0],{pid:'a',pseudo:'PetitBouc',createdAt:42,realName:'Élodie',groups:[]});
  assert.deepEqual(players[1].groups,groups);
  assert.equal(players[2].realName,'');
});

test('un responsable de groupe ne peut pas lire les noms privés',async()=>{
  const store=setup();
  store.isAdmin=()=>false;
  store.F.getDocsFromServer=()=>assert.fail();
  await assert.rejects(groupDirectory(store),/réservé/);
});

test('une liste de membres inaccessible ne produit pas de faux sans-groupe',async()=>{
  const store=setup();
  store.groups.members=async()=>{throw Error('offline');};
  await assert.rejects(groupDirectory(store),/offline/);
});
