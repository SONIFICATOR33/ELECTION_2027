import { rebuildVoteTotals } from './vote-counters.js';

// Administrative operation only. Freeze all card/vote changes before reading the
// source of truth. This is intentionally two-step: rebuilding never activates.
export async function rebuildCounters(store,progress=()=>{}) {
  if(!store?.isAdmin() || !store.secureLaunch)throw Error('Accès réservé à l’administrateur.');
  const {F,db}=store, config=F.doc(db,'gameConfig','voteCounters');
  await F.setDoc(config,{phase:'frozen',changedAt:F.serverTimestamp()});
  const [cards,ballots]=await Promise.all([
    F.getDocsFromServer(F.collection(db,'gouveCards')),
    F.getDocsFromServer(F.collection(db,'gouveVotes'))
  ]);
  const totals=rebuildVoteTotals(Object.fromEntries(cards.docs.map(d=>[d.id,d.data()])),ballots.docs.map(d=>d.data()));
  let completed=0;
  // Each batch updates only the two derived fields; no ballot or epoch is edited.
  for(let i=0;i<cards.docs.length;i+=100){
    const batch=F.writeBatch(db), page=cards.docs.slice(i,i+100);
    for(const card of page){const t=totals[card.id];batch.update(card.ref,{points:t.points,voters:t.voters});}
    await batch.commit();completed+=page.length;progress(completed,cards.size);
  }
  return {cards:cards.size,ballots:ballots.size,points:Object.values(totals).reduce((s,t)=>s+t.points,0)};
}

// Run only after rebuild, with all clients on the new version. Verify every
// card against all ballots again while the writes are still frozen.
export async function verifyAndActivateCounters(store) {
  if(!store?.isAdmin() || !store.secureLaunch)throw Error('Accès réservé à l’administrateur.');
  const {F,db}=store, config=F.doc(db,'gameConfig','voteCounters');
  if((await F.getDocFromServer(config)).data()?.phase!=='frozen')throw Error('La reconstruction doit précéder l’activation.');
  const [cards,ballots]=await Promise.all([
    F.getDocsFromServer(F.collection(db,'gouveCards')),
    F.getDocsFromServer(F.collection(db,'gouveVotes'))
  ]);
  const totals=rebuildVoteTotals(Object.fromEntries(cards.docs.map(d=>[d.id,d.data()])),ballots.docs.map(d=>d.data()));
  for(const card of cards.docs){
    const t=totals[card.id],actual=card.data();
    if(actual.points!==t.points || actual.voters!==t.voters)throw Error('Écart détecté : reconstruire les compteurs avant activation.');
  }
  await F.runTransaction(db,async tx=>{
    const current=await tx.get(config);
    if(current.data()?.phase!=='frozen')throw Error('La maintenance a changé.');
    tx.update(config,{phase:'active',changedAt:F.serverTimestamp()});
  });
  return {cards:cards.size,ballots:ballots.size};
}
