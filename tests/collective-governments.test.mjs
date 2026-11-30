import test from 'node:test';
import assert from 'node:assert/strict';
import { collectiveGovernments } from '../js/collective-governments.js';
import { politicalProfile, teamPosition } from '../js/team-gauge.js';
import { visibleGameData } from '../js/groups.js';

const at = (result, side, role) => result[side].find(row => row.key === role).winners;

test('thirteen roles including Culture, empty and malformed governments have no invented winners', () => {
  const result=collectiveGovernments({a:null,b:{jn:'Marine Le Pen'},c:{coeur:42,min:[]},d:{pm:'  '}});
  assert.equal(result.participants,0);
  for (const side of ['left','right']) {
    assert.equal(result[side].length,13);
    assert(result[side].some(row => row.key==='Culture'));
    assert(result[side].every(row => row.winners.length===0));
  }
});

test('each post counts all players equally, including incomplete and mixed governments', () => {
  const result=collectiveGovernments({
    a:{coeur:'Marine Le Pen',pm:'Jean-Luc Mélenchon',min:{Culture:'Roselyne Bachelot'},thumbs:500},
    b:{coeur:'François Hollande',pm:'Jean-Luc Mélenchon',min:{Culture:'Christiane Taubira'}},
    c:{coeur:'Jean-Luc Mélenchon',pm:'Bruno Retailleau',min:{Culture:'Christiane Taubira'}}
  });
  assert.equal(result.participants,3);
  assert.deepEqual(at(result,'left','pm'),[{name:'Jean-Luc Mélenchon',count:2}]);
  assert.deepEqual(at(result,'right','pm'),[{name:'Bruno Retailleau',count:1}]);
  assert.deepEqual(at(result,'left','Culture'),[{name:'Christiane Taubira',count:2}]);
  assert.deepEqual(at(result,'right','Culture'),[{name:'Roselyne Bachelot',count:1}]);
});

test('all ties are retained in stable alphabetical order, not broken arbitrarily', () => {
  const teams={a:{pm:'François Hollande'},b:{pm:'Jean-Luc Mélenchon'},c:{pm:'Marine Tondelier'}};
  const expected=[{name:'François Hollande',count:1},{name:'Jean-Luc Mélenchon',count:1},{name:'Marine Tondelier',count:1}];
  assert.deepEqual(at(collectiveGovernments(teams),'left','pm'),expected);
  assert.deepEqual(at(collectiveGovernments(Object.fromEntries(Object.entries(teams).reverse())),'left','pm'),expected);
});

test('spelling variants are combined and profiles use the same political reference as the gauge', () => {
  const result=collectiveGovernments({a:{pm:' JEAN‑LUC  MÉLENCHON '},b:{pm:'Jean-Luc Melenchon'},c:{pm:'Raphaël Glucksmann'}});
  assert.deepEqual(at(result,'left','pm'),[{name:'Jean-Luc Mélenchon',count:2}]);
  for (const name of ['Élisabeth Borne','Édouard Philippe','Nathalie Arthaud','Marine Le Pen','François Bayrou']) {
    const profile=politicalProfile(name), gauge=teamPosition({coeur:name});
    assert.equal(Math.sign(gauge.balance),Math.sign(profile.position));
  }
  assert.equal(politicalProfile('<img src=x onerror=alert(1)>'),null);
});

test('center and unclassified profiles do not fill either side', () => {
  const result=collectiveGovernments({a:{coeur:'Gabriel Attal',pm:'François Bayrou',min:{Culture:'Stéphane Bern'}},b:{coeur:'Teddy Riner',pm:'Nom libre'}});
  assert.equal(result.participants,2);
  assert([...result.left,...result.right].every(row => row.winners.length===0));
});

test('economists do not enter the left or right collective government', () => {
  const result = collectiveGovernments({
    a:{pm:'Gabriel Zucman',min:{Culture:'Thomas Piketty'}},
    b:{pm:'Nicolas Bouzou',min:{Culture:'Jean-Marc Daniel'}},
    c:{pm:'Philippe Aghion',min:{Culture:'Esther Duflo'}}
  });
  assert.equal(result.participants, 3);
  assert([...result.left, ...result.right].every(row => row.winners.length === 0));
});

test('each role is independent; repeated names may lead at several posts', () => {
  const result=collectiveGovernments({a:{coeur:'Marine Tondelier',pm:'Marine Tondelier',min:{Culture:'Marine Tondelier'},jn:'Marine Tondelier'}});
  for (const role of ['coeur','pm','Culture']) assert.deepEqual(at(result,'left',role),[{name:'Marine Tondelier',count:1}]);
  assert.equal(result.participants,1);
});

test('canonical edits and deletions replace public copies without counting the same player twice', () => {
  const data={players:{a:{pseudo:'A'},b:{pseudo:'B'}},pronos:{},teams:{a:{pm:'François Hollande'},b:{pm:'François Hollande'}},canonical:{a:{team:{pm:'Bruno Retailleau'}},b:{team:null}}};
  let result=collectiveGovernments(visibleGameData(data).teams);
  assert.equal(result.participants,1);
  assert.deepEqual(at(result,'left','pm'),[]);
  assert.deepEqual(at(result,'right','pm'),[{name:'Bruno Retailleau',count:1}]);
  data.canonical.a.team.pm='Jean-Luc Mélenchon';
  result=collectiveGovernments(visibleGameData(data).teams);
  assert.deepEqual(at(result,'right','pm'),[]);
  assert.deepEqual(at(result,'left','pm'),[{name:'Jean-Luc Mélenchon',count:1}]);
});
