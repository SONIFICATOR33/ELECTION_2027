import test from 'node:test';
import assert from 'node:assert/strict';
import { POSTES } from '../js/data.js';
import { castingTitle, loadTeamPortraits, drawTeamPoster } from '../js/team-poster.js';

const name = 'Jean-Louis Borloo';
const entry = { src: 'img/people/jean-louis-borloo.webp', author: 'Auteur', license: 'CC BY-SA 4.0' };
const team = Object.freeze({ coeur: name, pm: name, min: Object.freeze({ [POSTES[0]]: 'Une amie' }), jn: '' });

test('poster portraits tolerate offline and missing images, retry failures and reuse duplicate people', async t => {
  let online = false, imagesWork = false, imageRequests = 0, catalogueRequests = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    catalogueRequests++;
    if (!online) throw new Error('offline');
    return { ok: true, json: async () => ({ people: { [name]: entry } }) };
  });
  const original = globalThis.Image;
  globalThis.Image = class {
    set src(value) {
      assert.ok(value.endsWith('/img/people/jean-louis-borloo.webp'));
      imageRequests++;
      queueMicrotask(() => imagesWork ? this.onload?.() : this.onerror?.());
    }
  };
  t.after(() => { if (original === undefined) delete globalThis.Image; else globalThis.Image = original; });
  assert.equal((await loadTeamPortraits(team)).size, 0);
  online = true;
  let portraits = await loadTeamPortraits(team);
  assert.equal(portraits.get('jean louis borloo').image, null);
  assert.equal(portraits.get('une amie'), null);
  assert.equal(imageRequests, 1);
  imagesWork = true;
  portraits = await loadTeamPortraits(team);
  assert.ok(portraits.get('jean louis borloo').image);
  await loadTeamPortraits(team);
  assert.equal(imageRequests, 2);
  assert.equal(catalogueRequests, 2);
  assert.equal(team.coeur, name);
});

test('rendering keeps the starting composition across asynchronous loading and accepts custom names', async t => {
  let finishFonts, fontCalls = 0;
  const texts = [], canvas = {
    getContext: () => context,
    toBlob(callback, type) { callback(new Blob(['image'], { type })); }
  };
  const context = new Proxy({
    measureText: text => ({ width: String(text).length * 10 }),
    fillText: text => texts.push(text),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} })
  }, { get: (object, key) => key in object ? object[key] : () => {} });
  const original = globalThis.document;
  globalThis.document = {
    createElement: () => canvas,
    fonts: { load: () => ++fontCalls === 1 ? new Promise(resolve => { finishFonts = resolve; }) : Promise.resolve() }
  };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const composition = { coeur: 'Présidence initiale', pm: 'Ma voisine', min: { [POSTES[0]]: 'Ministre initial' }, jl: 'Joker', jn: 'Mon ami' };
  const result = drawTeamPoster(composition, 'Émile');
  composition.coeur = 'Autre présidence';
  composition.min[POSTES[0]] = 'Autre ministre';
  finishFonts();
  const blob = await result;
  assert.equal(blob.type, 'image/png');
  assert.ok(texts.includes('Présidence initiale'));
  assert.ok(texts.includes('Ministre initial'));
  assert.ok(!texts.includes('Autre présidence'));
  assert.ok(texts.includes('Ma voisine'));
  assert.ok(texts.includes('Mon ami'));
  assert.ok(texts.includes('Poste libre'));
  assert.equal(composition.coeur, 'Autre présidence');
  assert.equal(composition.min[POSTES[0]], 'Autre ministre');
  assert.equal(castingTitle('Émile'), 'Le gouve d’Émile');
});
