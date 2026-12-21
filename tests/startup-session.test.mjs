import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SESSION_KEY, readSession, rememberSession, clearSession, allowSession, cachedStore, sessionConnection } from '../js/startup-session.js';
const disk = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) }; };
const player = { pid:'alice', pseudo:'Alice' };
const source = () => ({ player, prono:{ weeks:{}, weekly:{0:{up:'a',down:'b'}}, pin:'1234', realName:'Private' }, rounds:{0:{candidates:[{id:'a',name:'A'},{id:'b',name:'B'}]}}, scores:{points:0,thumbs:13} });
const deferred = () => { let resolve,reject; const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject}; };

test('cached identity, zero scores and weekly pick restore without credentials or private fields', async () => {
 const d=disk();assert.equal(rememberSession(source(),d),true);const saved=readSession(d);
 assert.deepEqual(saved.player,player);assert.equal(saved.scores.points,0);assert.equal(saved.scores.thumbs,13);
 assert.deepEqual(saved.prono.weekly[0],{up:'a',down:'b'});assert.equal(saved.prono.pin,undefined);assert.equal(saved.prono.realName,undefined);
 const preview=cachedStore(saved);assert.equal(preview.readOnly,true);
 const all=await preview.loadAll();assert.deepEqual(Object.keys(all.players),['alice']);
 all.pronos.alice.weekly[0].up='changed';assert.equal((await preview.loadAll()).pronos.alice.weekly[0].up,'a');
 for(const method of ['save','saveWeekly','join','setPortrait','setRealName']) await assert.rejects(preview[method](),/Connexion nécessaire/);
});
test('missing, malformed and blocked cache never block startup',()=>{
 const d=disk();assert.equal(readSession(d),null);
 for(const raw of ['{','null','{}','[]',JSON.stringify({schema:100})]){d.setItem(SESSION_KEY,raw);assert.equal(readSession(d),null);}
 const blocked={getItem(){throw Error();},setItem(){throw Error();}};
 assert.equal(readSession(blocked),null);assert.equal(rememberSession(source(),blocked),false);
 rememberSession(source(),d);const malformed=JSON.parse(d.getItem(SESSION_KEY));malformed.prono.l1={};d.setItem(SESSION_KEY,JSON.stringify(malformed));assert.equal(readSession(d),null);
});
test('logout suppresses restored device session, and a new login replaces the former player',()=>{
 const d=disk();rememberSession(source(),d);clearSession(d,true);assert.equal(readSession(d),null);
 assert.equal(rememberSession(source(),d),false);
 allowSession(d);rememberSession({...source(),player:{pid:'bob',pseudo:'Bob'},prono:{weeks:{}},scores:{points:0,thumbs:0}},d);
 const saved=readSession(d);assert.equal(saved.player.pid,'bob');assert.equal(saved.prono.weekly,undefined);assert.equal(saved.scores.thumbs,0);
});
test('slow server does not gate the cached view and concurrent retries share one connection',async()=>{
 const d=disk();rememberSession(source(),d);const gate=deferred();let opens=0, committed;
 const loader=sessionConnection({open:()=>{opens++;return gate.promise;},commit:(s,data)=>{committed=data;},failed:assert.fail});
 const waiting=loader.start();assert.equal(loader.start(),waiting);assert.equal(opens,1);
 assert.equal(cachedStore(readSession(d)).me().pseudo,'Alice');assert.equal(committed,undefined);
 gate.resolve({me:()=>player,loadAll:async()=>({fresh:true})});await waiting;assert.deepEqual(committed,{fresh:true});
});
test('offline failure preserves the cached pick and a later retry commits fresh server data',async()=>{
 const d=disk();rememberSession(source(),d);let online=false, failures=0, committed=0;
 const loader=sessionConnection({open:async()=>{if(!online)throw Error('offline');return {me:()=>player,loadAll:async()=>({fresh:true})};},commit:()=>{committed++;},failed:()=>{failures++;}});
 await loader.start();assert.equal(failures,1);assert.equal(readSession(d).scores.thumbs,13);assert.equal(committed,0);
 online=true;await loader.start();assert.equal(committed,1);
});
test('slow connection can still recover by itself, while logout cancels an in-flight session',async()=>{
 const old=deferred();let committed=0, failures=0;
 const loader=sessionConnection({open:()=>old.promise,commit:()=>{committed++;},failed:()=>{failures++;},timeout:5});
 await loader.start();assert.equal(failures,1);old.resolve({me:()=>player,loadAll:async()=>({})});await new Promise(r=>setImmediate(r));assert.equal(committed,1);
 const late=deferred();const next=sessionConnection({open:()=>late.promise,commit:()=>{committed++;},failed:assert.fail});
 const waiting=next.start();next.cancel();late.resolve({me:()=>player,loadAll:async()=>({})});await waiting;assert.equal(committed,1);
});
test('a revoked or missing device session is authoritative, without loading another player',async()=>{
 let committed;
 const loader=sessionConnection({open:async()=>({me:()=>null,loadAll:()=>assert.fail('No player to load')}),commit:(store,data)=>{committed={me:store.me(),data};},failed:assert.fail});
 await loader.start();assert.deepEqual(committed,{me:null,data:{players:{},pronos:{}}});
});
test('all local module imports resolve to exactly one version from index, including the entrypoints',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const imports=JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
 const base=new URL('https://example.test/ELECTION_2027/');let checked=0;
 for(const file of readdirSync(new URL('../js/',import.meta.url)).filter(f=>f.endsWith('.js'))){
  const source=readFileSync(new URL('../js/'+file,import.meta.url),'utf8');
  for(const [,spec] of source.matchAll(/(?:from\s*|import\s*)['"](\.\/[^'"]+\.js(?:\?[^'"]*)?)['"]/g)){
   assert.equal(spec.includes('?'),false,file+' contains its own version');
   const key='./js/'+spec.slice(2);assert.match(imports[key]||'',/\.js\?v=\d+$/);
   const target=new URL(imports[key],base);assert.equal(target.pathname,new URL(spec,new URL('js/'+file,base)).pathname);checked++;
  }
 }
 assert.ok(checked>40);assert.doesNotMatch(html,/<script type="module" src=/);
 assert.ok(html.indexOf('type="importmap"')<html.indexOf('type="module"'));
 for(const entry of ['app','install','bottom-nav']) assert.ok(imports['./js/'+entry+'.js']);
});

test('registration illustration preload is restricted to visitors without a remembered player', async()=>{
 const {runInNewContext}=await import('node:vm');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('registration illustration'));
 const check=d=>{const links=[];runInNewContext(script,{localStorage:d,document:{createElement:()=>({}),head:{append:link=>links.push(link)}}});return links;};
 const illustration=html.match(/<img class="access-portrait" data-src="([^"]+)"/)[1];
 const d=disk();assert.equal(check(d)[0].href,illustration);rememberSession(source(),d);assert.equal(check(d).length,0);
 clearSession(d,true);assert.equal(check(d).length,1);
 assert.equal(check({getItem(){throw Error('blocked');}}).length,1);
 assert.match(html,/<img class="access-portrait" data-src=/);
});


test('an explicit retry supersedes a timed-out response from another player',async()=>{
 const old=deferred();let calls=0;const committed=[];
 const loader=sessionConnection({open:()=>++calls===1?old.promise:Promise.resolve({me:()=>({pid:'bob'}),loadAll:async()=>({})}),commit:s=>committed.push(s.me().pid),failed:()=>{},timeout:5});
 await loader.start();await loader.start();assert.deepEqual(committed,['bob']);
 old.resolve({me:()=>player,loadAll:async()=>({})});await new Promise(r=>setImmediate(r));assert.deepEqual(committed,['bob']);
});

test('une ancienne session de Vince ne réaffiche pas son bonus en attendant le classement', () => {
  const d = disk();
  rememberSession({ ...source(), player: { pid:'vince', pseudo:'Admin' }, scores:{ points:3, thumbs:5 } }, d);
  const saved = readSession(d);
  assert.equal(saved.scores.points, 3);
  d.setItem(SESSION_KEY, JSON.stringify({ ...saved, schema:1, scores:{ points:13, thumbs:5 } }));
  assert.deepEqual(readSession(d).scores, { points:null, thumbs:5 });
});
