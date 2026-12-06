import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUP_ALIASES, activeGroupCode, activeGroups, canonicalGroupName, canonicalGroupCode } from '../js/group-aliases.js';
import { invitationCode } from '../js/invitation.js';
test('old invitations resolve to the preserved group, including pasted links',()=>{
  for(const [old,active] of Object.entries(GROUP_ALIASES)){
    assert.match(old,/^[a-f0-9]{32}$/);assert.match(active,/^[a-f0-9]{32}$/);
    assert.equal(invitationCode(old,'https://example.test/jeu/'),active);
    assert.equal(invitationCode('https://example.test/jeu/?g='+old,'https://example.test/jeu/'),active);
    assert.equal(activeGroupCode(active),active);
  }
});
test('lists retain canonical IDs and do not conflate unrelated groups',()=>{
  const codes=Object.entries(GROUP_ALIASES).flat();
  const list=codes.map(code=>({code})).concat({code:'unrelated'});
  assert.deepEqual(activeGroups(list).map(g=>g.code),[...Object.values(GROUP_ALIASES),'unrelated']);
  assert.equal(list.length,5);
  assert.equal(canonicalGroupName('Les membrés'),'LesMembrés');
  assert.equal(canonicalGroupName('Madrague'),'LaMadrague');
  assert.equal(canonicalGroupName('Mon groupe'),'Mon groupe');
});

test("recreating an archived name reuses its canonical group", () => {
  assert.equal(canonicalGroupCode("Les membrés"), "36f05711c8464aa080720059ff5277ce");
  assert.equal(canonicalGroupCode("Madrague"), "f7963b56cc0b42e89771b4fab0ce64a7");
  assert.equal(canonicalGroupCode("Nouveau groupe"), "");
});
