import { completedGrids } from './player-titles.js';
import { classement } from './scoring.js';
import { by, RESULTS, U1, U2, NWEEKS } from './data.js';
import { firstRoundForecast } from './community-forecast.js';

// Explicit allowlist: never publish ballots, private profiles, or identity-to-gouve links.
export function buildRankingSnapshot(players, pronos, cards, ballots) {
  const games = Object.fromEntries(Object.entries(pronos).filter(([pid]) => Object.hasOwn(players,pid)));
  const rows = classement(players,games,RESULTS,U1,U2).map(({pid,pseudo,e1,e2,t1,fin,total,rank})=>({pid,pseudo,e1,e2,t1,fin,total,rank}));
  const participation = Object.fromEntries(rows.map(({pid})=>[pid,{grids:completedGrids(games[pid] || {},null),updatedAt:Math.max(...['updatedAt','l1at','l2at'].map(k=>{const t=games[pid]?.[k];return t?.toMillis?.() ?? (typeof t==='number'?t:0);}))}]));
  const forecasts = { live:firstRoundForecast(games,by) };
  for(let week=0;week<NWEEKS;week++) forecasts[String(week)]=firstRoundForecast(games,by,week);
  const thumbs = Object.create(null);
  const seen = new Set();
  for(const vote of ballots) {
    const card=cards[vote.team], key=vote.team+'~'+vote.voter;
    if(!card?.value || vote.epoch!==card.epoch || vote.team===vote.voter || seen.has(key) || !Number.isInteger(vote.rating) || vote.rating<0 || vote.rating>3)continue;
    seen.add(key);
    const total=thumbs[vote.team] ||= {points:0,voters:0,epoch:card.epoch};
    total.points+=vote.rating; total.voters++;
  }
  return {schema:1,rows,forecasts,participation,thumbs:Object.fromEntries(Object.entries(thumbs))};
}

export async function publishRanking(store) {
  if(!store?.isAdmin() || !store.secureLaunch) throw Error('Publication réservée à l’administrateur.');
  const {F,db}=store;
  const [players,pronos,cards,votes]=await Promise.all([
    store.registeredPlayers(),
    F.getDocsFromServer(F.collection(db,'pronos')),
    F.getDocsFromServer(F.collection(db,'gouveCards')),
    F.getDocsFromServer(F.collection(db,'gouveVotes'))
  ]);
  const map=s=>Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));
  const snapshot=buildRankingSnapshot(players,map(pronos),map(cards),votes.docs.map(d=>d.data()));
  // Leave headroom below Firestore's 1 MiB document limit.
  if(new TextEncoder().encode(JSON.stringify(snapshot)).length>750000)throw Error('Classement trop volumineux : découpage nécessaire.');
  await F.setDoc(F.doc(db,'rankingSnapshots','current'),{...snapshot,publishedAt:F.serverTimestamp()});
  return {players:snapshot.rows.length,reads:Math.max(1,Object.keys(players).length)+Math.max(1,pronos.size)+Math.max(1,cards.size)+Math.max(1,votes.size)};
}
