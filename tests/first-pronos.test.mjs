import test from 'node:test';
import assert from 'node:assert/strict';
import { firstPronoStep, candidateOptionLabel } from '../js/first-pronos.js';
import { C, LOCK2, LOCKGP } from '../js/data.js';
import { guestPresident, saveGuestPresident } from '../js/invitation.js';

const now = Date.parse('2026-12-05T10:00:00+01:00');
const president = C[0].id;
const saved = { weeks: { 0: { pres:president, top:[], win:52 } } };

test('le premier passage part du président et reprend son choix au premier tour', () => {
  assert.equal(firstPronoStep({}, null, now), 'president');
  assert.equal(firstPronoStep({}, 'candidat-inconnu', now), 'president');
  assert.equal(firstPronoStep({}, president, now), 'opponent');
  assert.equal(firstPronoStep({}, president, now, C[1].id), 'top');
  assert.equal(firstPronoStep({l2:[president]}, president, now), 'opponent');
});

test('un prono déjà enregistré mène aux signatures et un parcours rempli est terminé', () => {
  assert.equal(firstPronoStep(saved, null, now), 'signatures');
  assert.equal(firstPronoStep({...saved, l2:[president]}, null, now), '');
});

test('le parcours ignore les pronos dont la date de clôture est passée', () => {
  assert.equal(firstPronoStep(saved, president, +LOCK2), '');
  assert.equal(firstPronoStep({}, president, +LOCK2), 'opponent');
  assert.equal(firstPronoStep({}, president, +LOCKGP), '');
});

test('le choix invité reste attaché à son invitation et expire après sept jours', () => {
  const previous = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem:key=>values.get(key) || null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key),
  };
  try {
    saveGuestPresident({candidate:president, code:'groupe-a', until:Date.now()+864e5});
    assert.equal(guestPresident('groupe-a').candidate, president);
    assert.equal(guestPresident('groupe-b'), null);
    saveGuestPresident({candidate:president, code:'groupe-a', until:Date.now()-1});
    assert.equal(guestPresident('groupe-a'), null);
    saveGuestPresident(null);
    assert.equal(guestPresident('groupe-a'), null);
  } finally { globalThis.localStorage = previous; }
});

test('les listes signalent le retrait sans altérer les identifiants enregistrés', () => {
  const candidate = C.find(c => c.id === 'bouamrane');
  assert.equal(candidateOptionLabel(candidate), 'Karim Bouamrane (retiré)');
  assert.equal(candidate.id, 'bouamrane');
  assert.equal(candidateOptionLabel(C.find(c => c.id === 'glucksmann')), 'Raphaël Glucksmann');
});
