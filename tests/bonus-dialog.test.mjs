import test from 'node:test';
import assert from 'node:assert/strict';
import { bonusEligible, quizPraise, bonusSaveError, catchupButtonLabel, canShowCatchupReminder } from '../js/bonus-dialog.js';
test('le bonus accueille seulement les joueurs qui n’ont pas répondu ou passé', () => {
  assert.equal(bonusEligible({}, undefined, false),true);
  assert.equal(bonusEligible({}, 0, false),false);
  assert.equal(bonusEligible({}, undefined, true),false);
  assert.equal(bonusEligible(undefined, undefined, false),false);
});
test('les félicitations varient avec le jour et restent stables au rechargement', () => {
  assert.equal(new Set([0,1,2,3,4,5].map(quizPraise)).size,6);
  assert.equal(quizPraise(5), 'po po pooooo !!');
  assert.equal(quizPraise(6),quizPraise(0));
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

test('deux validations simultanées réutilisent la même sauvegarde et la réponse confirmée', async () => {
  const { saveBonusOnce } = await import('../js/bonus-dialog.js');
  let finish, calls = 0;
  const first = saveBonusOnce('alice:1', () => { calls++; return new Promise(resolve => { finish = resolve; }); });
  const second = saveBonusOnce('alice:1', () => { throw Error('Ne doit pas créer un deuxième enregistrement'); });
  await Promise.resolve();
  assert.equal(first, second); assert.equal(calls, 1);
  finish({answer:2, points:1});
  assert.deepEqual(await second, {answer:2, points:1});
});
test('une erreur de sauvegarde autorise un nouvel essai sans bloquer une autre question', async () => {
  const { saveBonusOnce } = await import('../js/bonus-dialog.js');
  await assert.rejects(saveBonusOnce('bob:0', () => Promise.reject(Error('hors connexion'))));
  assert.equal(await saveBonusOnce('bob:0', () => 3), 3);
  assert.equal(await saveBonusOnce('bob:1', () => 2), 2);
});

test('le rappel est réservé au quiz du jour non répondu avec des questions précédentes disponibles', () => {
  const options = {showCatchupReminder:true, catchup:() => ({count:3})};
  assert.equal(canShowCatchupReminder(options),true);
  for (const key of ['guest','practice','expired']) {
    assert.equal(canShowCatchupReminder({...options,[key]:true}),false);
  }
  assert.equal(canShowCatchupReminder({...options,answer:0}),false);
  assert.equal(canShowCatchupReminder({...options,showCatchupReminder:false}),false);
  assert.equal(canShowCatchupReminder({...options,catchup:() => null}),false);
});
test('le bouton de rattrapage annonce le nombre restant au singulier ou au pluriel', () => {
  assert.equal(catchupButtonLabel(1),'Répondre aux questions précédentes (1 restante)');
  assert.equal(catchupButtonLabel(5),'Répondre aux questions précédentes (5 restantes)');
});
