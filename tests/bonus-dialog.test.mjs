import test from 'node:test';
import assert from 'node:assert/strict';
import { bonusEligible, quizPraise, bonusSaveError } from '../js/bonus-dialog.js';
test('le bonus accueille seulement les joueurs qui n’ont pas répondu ou passé', () => {
  assert.equal(bonusEligible({}, undefined, false),true);
  assert.equal(bonusEligible({}, 0, false),false);
  assert.equal(bonusEligible({}, undefined, true),false);
  assert.equal(bonusEligible(undefined, undefined, false),false);
});
test('les félicitations varient avec le jour et restent stables au rechargement', () => {
  assert.equal(new Set([0,1,2,3,4].map(quizPraise)).size,5);
  assert.equal(quizPraise(5),quizPraise(0));
});

test('une session expirée demande une reconnexion sans proposer de nouvel essai', () => {
  for (const code of ['bonus/session-expired','unauthenticated','auth/user-token-expired']) {
    const failure = bonusSaveError({code});
    assert.equal(failure.retry, false);
    assert.match(failure.message, /reconnecte-toi/);
    assert.doesNotMatch(failure.message, /Réessaie/);
  }
});
test('une question terminée et un accès refusé ne proposent pas une resoumission', () => {
  assert.deepEqual(bonusSaveError({code:'bonus/closed'}), {
    retry:false, message:'Cette question est terminée. Retrouve la question du jour sur l’accueil.'
  });
  assert.equal(bonusSaveError({code:'permission-denied'}).retry, false);
});
test('une panne réseau laisse la réponse réessayable', () => {
  for (const code of ['unavailable','auth/network-request-failed','deadline-exceeded']) {
    const failure = bonusSaveError({code});
    assert.equal(failure.retry, true);
    assert.match(failure.message, /Réessaie/);
  }
});

test('la réouverture explicite autorise la correction et une question passée, sans ouverture automatique répétée',()=>{
 assert.equal(bonusEligible({},undefined,true),false);
 assert.equal(bonusEligible({},undefined,true,true),true);
 assert.equal(bonusEligible({},0,true,true),true);
 assert.equal(bonusEligible(undefined,undefined,false,true),false);
});
