// Local diagnostic, not a billing meter. No extra Firestore requests.
export function createReadMeter() {
  let totals;
  const reset=()=>{totals={since:Date.now(),serverDocuments:0,cacheDocuments:0,requests:0,listenerEvents:0,transactionReads:0};};
  reset();
  function record(snapshot,{listener=false,transaction=false,cache=false}={}) {
    if(!snapshot)return;
    const cached=cache || snapshot.metadata?.fromCache===true;
    if(listener && snapshot.metadata?.hasPendingWrites)return;
    const count=Array.isArray(snapshot.docs)
      ? (listener ? snapshot.docChanges().length : Math.max(1,snapshot.size))
      : 1;
    totals[cached?'cacheDocuments':'serverDocuments']+=count;
    if(listener)totals.listenerEvents++;else totals.requests++;
    if(transaction)totals.transactionReads++;
  }
  return {record,reset,snapshot:()=>({...totals})};
}
export function instrumentFirestore(fs,meter) {
  const wrapped={...fs};
  for(const name of ['getDoc','getDocs','getDocFromServer','getDocsFromServer','getDocFromCache','getDocsFromCache']) {
    if(typeof fs[name]!=='function')continue;
    wrapped[name]=async(...args)=>{
      const result=await fs[name](...args);
      meter.record(result,{cache:name.endsWith('FromCache')});return result;
    };
  }
  wrapped.onSnapshot=(ref,...args)=>{
    // Current app uses callback listeners; leave observer-form listeners untouched.
    const index=typeof args[0]==='function'?0:typeof args[1]==='function'?1:-1;
    if(index>=0){
      const callback=args[index];
      args[index]=snapshot=>{meter.record(snapshot,{listener:true});callback(snapshot);};
    }
    return fs.onSnapshot(ref,...args);
  };
  wrapped.runTransaction=(db,callback,...args)=>fs.runTransaction(db,tx=>{
    const tracked=new Proxy(tx,{get(target,key){
      if(key==='get')return async ref=>{const result=await target.get(ref);meter.record(result,{transaction:true});return result;};
      const value=Reflect.get(target,key,target);
      return typeof value==='function'?value.bind(target):value;
    }});
    return callback(tracked);
  },...args);
  return wrapped;
}
