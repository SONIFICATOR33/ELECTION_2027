import test from 'node:test';
import assert from 'node:assert/strict';
import {fortnightSeries,measuredSegments} from '../js/poll-periods.js';
import {P,SER} from '../js/data.js';

test('quinzaines use fieldwork dates, include boundaries once, and retain missing candidates',()=>{
 const rows=[['08-31','A',99,99],['09-01','A',10,null],['09-15','B',20,0],['09-16','A',30,null],['09-30','B',40,null]];
 const bins=fortnightSeries(rows,['a','b']);
 assert.equal(bins.length,2);
 assert.deepEqual(bins.map(b=>b.count),[2,2]);
 assert.deepEqual(bins.map(b=>b.values),[{a:15,b:0},{a:35,b:null}]);
 assert.deepEqual(bins.map(b=>b.counts),[{a:2,b:1},{a:2,b:0}]);
 assert.equal(new Date(bins[0].from).toISOString(),'2026-09-01T00:00:00.000Z');
});
test('empty periods stay empty; incomplete last periods do not extrapolate to month-end',()=>{
 const bins=fortnightSeries([['09-02','A',12],['10-07','A',18]],['a']);
 assert.equal(bins.length,3);
 assert.equal(bins[1].values.a,null);
 assert.equal(bins[1].count,0);
 assert.equal(bins[2].partial,true);
 assert.equal(new Date(bins[2].to).toISOString(),'2026-10-07T00:00:00.000Z');
 assert.deepEqual(measuredSegments([12,null,18,null]),[[[0,12]],[[2,18]]]);
 assert.deepEqual(measuredSegments([null,null]),[]);
 assert.deepEqual(fortnightSeries([],['a']),[]);
});
test('surveys through the Odoxa wave of 3 December give seven periods',()=>{
 const odoxa=P.findIndex(row=>row[0]==='12-03' && row[1].startsWith('Odoxa'));
 assert.ok(odoxa>=0);
 const snapshot=P.slice(0,odoxa+1), before=JSON.stringify(snapshot), bins=fortnightSeries(snapshot,SER);
 assert.equal(bins.length,7);
 assert.deepEqual(bins.map(b=>b.count),[7,4,6,1,4,7,3]);
 assert.equal(bins[1].values.lisnard,null);
 assert.equal(bins[3].values.lisnard,null);
 assert.equal(bins[5].partial,false);
 assert.equal(bins[6].partial,true);
 assert.equal(bins[6].values.lisnard,(16+13.5+17.5)/3);
 assert.equal(JSON.stringify(snapshot),before);
});
