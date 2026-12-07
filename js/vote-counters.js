// Pure transition functions for the future atomic vote/card update.
// A vote of zero counts as participation. An old epoch is never subtracted.
export function voteDelta(previous, next, epoch) {
  const valid = vote => vote != null && vote.epoch === epoch
    && Number.isInteger(vote.rating) && vote.rating >= 0 && vote.rating <= 3;
  const before = valid(previous), after = valid(next);
  return {points:(after ? next.rating : 0)-(before ? previous.rating : 0),
    voters:Number(after)-Number(before)};
}
export function applyVoteDelta(total, previous, next, epoch) {
  if (!total || total.epoch !== epoch || !Number.isSafeInteger(total.points) || !Number.isSafeInteger(total.voters))
    throw new Error('Compteur non initialisé pour cette composition.');
  const delta=voteDelta(previous,next,epoch);
  const points=total.points+delta.points, voters=total.voters+delta.voters;
  if(points<0 || voters<0 || points>3*voters)throw new Error('Compteur incohérent : recalcul nécessaire.');
  return {points,voters,epoch};
}
export function rebuildVoteTotals(cards, ballots) {
  const totals=Object.fromEntries(Object.entries(cards).map(([key,card])=>[key,{points:0,voters:0,epoch:card.epoch}]));
  const seen=new Set();
  for(const vote of ballots) {
    const key=vote.team+'~'+vote.voter;
    if(vote.team===vote.voter || seen.has(key) || !Object.hasOwn(totals,vote.team) || !cards[vote.team].value || vote.epoch!==cards[vote.team].epoch || !Number.isInteger(vote.rating) || vote.rating<0 || vote.rating>3)continue;
    seen.add(key);
    totals[vote.team]=applyVoteDelta(totals[vote.team],null,vote,cards[vote.team].epoch);
  }
  return totals;
}
