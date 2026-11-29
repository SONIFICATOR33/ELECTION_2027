import test from 'node:test';
import assert from 'node:assert/strict';
import { validPortrait, portraitSource, storedPortrait, PORTRAITS } from '../js/player-portrait.js';
test('only built-in portraits and bounded JPEG data are accepted',()=>{
 for(const v of ['bouc','chatte','data:image/jpeg;base64,/9j/AA=='])assert(validPortrait(v));
 for(const v of [null,{},'https://example.org/photo.jpg','data:image/svg+xml;base64,AAAA','data:image/jpeg;base64,\" onerror=alert(1)','data:image/jpeg;base64,'+'A'.repeat(120000)])assert.equal(validPortrait(v),false);
 assert.equal(portraitSource('chatte'),PORTRAITS.chatte);
 assert.equal(portraitSource(null),PORTRAITS.bouc);
});

test('Chatoune replaces the original default for the four named accounts only', () => {
  for (const pid of ['leslie', 'lateurne', 'colette', 'pauline']) {
    assert.equal(portraitSource('', pid), PORTRAITS.chatte);
    assert.equal(storedPortrait(pid, 'bouc', 0), 'chatte');
    assert.equal(storedPortrait(pid, 'bouc', Date.UTC(2026, 11, 1)), 'bouc');
    const photo = 'data:image/jpeg;base64,/9j/AA==';
    assert.equal(portraitSource(storedPortrait(pid, photo, 0), pid), photo);
  }
  assert.equal(storedPortrait('vince', 'bouc', 0), 'bouc');
});
