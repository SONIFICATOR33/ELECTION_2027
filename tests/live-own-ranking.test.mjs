import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mergeOwnRankingRow } from '../js/live-own-ranking.js';
const row=(pid,pseudo,total)=>({pid,pseudo,total,e1:0,e2:0,t1:0,fin:0,rank:1});
test('acknowledged quiz points immediately update own row without duplicating or mutating snapshot',()=>{
  const rows=[row('bob','Bob',2),row('alice','Alice',1)];
  const actual=mergeOwnRankingRow(rows,{pid:'alice',pseudo:'Alice'},{quizPoints:3});
  assert.deepEqual(actual.map(r=>[r.pid,r.total,r.rank]),[['alice',3,1],['bob',2,2]]);
  assert.equal(rows[1].total,1);
});
test('new player is included, with tie rank and no duplicate on repeat',()=>{
  const rows=[row('bob','Bob',0)];
  const result=mergeOwnRankingRow(rows,{pid:'alice',pseudo:'Alice'},{quizPoints:0});
  assert.deepEqual(result.map(r=>[r.pid,r.rank]),[['alice',1],['bob',1]]);
  assert.equal(mergeOwnRankingRow(result,{pid:'alice',pseudo:'Alice'},{quizPoints:1}).length,2);
});
test('published election components remain unchanged',()=>{
  const rows=[{...row('alice','Alice',5),e2:4}];
  const result=mergeOwnRankingRow(rows,{pid:'alice',pseudo:'Alice'},{quizPoints:2});
  assert.equal(result[0].total,6);assert.equal(result[0].e2,4);
});
test('static version and HTML metadata agree',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const version=JSON.parse(await readFile(new URL('../version.json',import.meta.url),'utf8')).version;
  assert.match(version,/^[0-9]{10}$/);
  assert.equal(html.match(/<meta name="app-version" content="([^"]+)">/)?.[1],version);
});

test('les dix bonus de Vince restent personnels, y compris après un changement de pseudo', async () => {
  const { buildRankingSnapshot } = await import('../js/ranking-snapshot.js');
  const games = { vince: { quizPoints: 10 }, autre: { quizPoints: 10 } };
  const players = { vince: { pseudo: 'Admin' }, autre: { pseudo: 'Vince' } };
  const { rows } = buildRankingSnapshot(players, games, {}, []);
  assert.deepEqual(rows.map(r => [r.pid, r.total]), [['autre', 10], ['vince', 0]]);
  const published = [{ ...row('vince', 'Admin', 12.5), fin: 2.5 }];
  const live = mergeOwnRankingRow(published, { pid: 'vince', pseudo: 'Admin' }, { quizPoints: 11 });
  assert.equal(live[0].total, 2.5);
  assert.equal(published[0].total, 12.5);
  assert.equal(games.vince.quizPoints, 10);
});
