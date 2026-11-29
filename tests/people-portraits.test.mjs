import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { C, PEOPLE_GROUPS } from '../js/data.js';
import { personKey, personPortrait } from '../js/people-portraits.js';

test('every selectable person has a local WebP with source and licence', () => {
  const { people } = JSON.parse(readFileSync(new URL('../data/people-portraits.json', import.meta.url)));
  const names = new Set([...C.map(c => `${c.p} ${c.n}`), ...PEOPLE_GROUPS.flatMap(([, names]) => names)]);
  let addedBytes = 0;
  for (const name of names) {
    const entry = people[name];
    assert.ok(entry, name);
    assert.match(entry.src, /^(img\/people|fiches\/img)\/[a-z0-9_-]+\.webp$/);
    assert.ok(entry.author && entry.license, name);
    for (const key of ['source', 'licenseUrl']) assert.equal(new URL(entry[key]).protocol, 'https:');
    const path = new URL('../' + entry.src, import.meta.url);
    const image = readFileSync(path);
    assert.equal(image.toString('ascii', 0, 4), 'RIFF', name);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', name);
    if (entry.src.startsWith('img/people/')) addedBytes += statSync(path).size;
  }
  assert.ok(addedBytes < 850_000, `Added thumbnails: ${addedBytes} bytes`);
});

test('accent and hyphen variants match, while custom names stay inert', () => {
  assert.equal(personKey(' Éric Dupond‑Moretti '), personKey('eric dupond-moretti'));
  assert.equal(personKey('Jean‑Noël Barrot'), personKey('Jean-Noël Barrot'));
  const markup = personPortrait('<img src=x onerror="alert(1)">');
  assert.ok(!markup.includes('<img'));
  assert.ok(markup.includes('&lt;img'));
});

function rootWith(...names) {
  const root = {
    isConnected: true, visible: true,
    getClientRects() { return this.visible ? [{}] : []; },
    elements: names.map(name => ({
      dataset: { personName: name }, images: [],
      querySelector() { return this.images[0]; },
      append(image) { this.images.push(image); image.remove = () => { this.images = this.images.filter(i => i !== image); }; }
    })),
    querySelectorAll() { return this.elements; },
    querySelector() { return null; }
  };
  return root;
}

test('hidden governments do not fetch; offline failure can retry and image failures keep initials', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++calls === 1) throw new Error('offline');
    return { ok: true, json: async () => ({ people: { 'Éric Dupond-Moretti': { src: 'img/people/eric-dupond-moretti.webp' } } }) };
  });
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ classList: { add() {} } }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const { hydratePersonPortraits } = await import('../js/people-portraits.js?offline');
  const root = rootWith('Eric Dupond Moretti', 'Mon amie');
  root.visible = false;
  await hydratePersonPortraits(root);
  assert.equal(calls, 0);
  root.visible = true;
  await hydratePersonPortraits(root);
  assert.equal(root.elements[0].images.length, 0);
  await hydratePersonPortraits(root);
  assert.equal(calls, 2);
  const image = root.elements[0].images[0];
  assert.equal(image.src, 'img/people/eric-dupond-moretti.webp');
  assert.equal(image.loading, 'lazy');
  assert.equal(root.elements[1].images.length, 0);
  image.onerror();
  assert.equal(root.elements[0].images.length, 0);
});

test('one pending catalogue request hydrates the latest selection and ignores a closed dialog', async t => {
  let resolve, calls = 0;
  t.mock.method(globalThis, 'fetch', () => { calls++; return new Promise(r => { resolve = r; }); });
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ classList: { add() {} } }) };
  t.after(() => { if (original === undefined) delete globalThis.document; else globalThis.document = original; });
  const { hydratePersonPortraits } = await import('../js/people-portraits.js?race');
  const editor = rootWith('Ancien choix'), dialog = rootWith('Anne Hidalgo');
  const first = hydratePersonPortraits(editor), second = hydratePersonPortraits(dialog);
  editor.elements = rootWith('Anne Hidalgo').elements;
  dialog.visible = false;
  resolve({ ok: true, json: async () => ({ people: { 'Anne Hidalgo': { src: 'img/people/anne-hidalgo.webp' } } }) });
  await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.equal(editor.elements[0].images[0].src, 'img/people/anne-hidalgo.webp');
  assert.equal(dialog.elements[0].images.length, 0);
});
