import { rankingTotal } from './ranking-points.js';
import { dailyPoints } from './daily-questions.js';

// Keep the published election scores (including collective rarity weights).
// Only replace the personal quiz component with the last acknowledged value.
export function mergeOwnRankingRow(rows, player, prono) {
  if(!player?.pid || !prono)return rows;
  const previous=rows.find(row=>row.pid===player.pid);
  const base=previous || {pid:player.pid,e1:0,e2:0,t1:0,fin:0};
  const quiz=Number.isFinite(prono.quizPoints)?prono.quizPoints:dailyPoints(prono.daily || {});
  const total=rankingTotal(base, quiz);
  const own={...base,pseudo:player.pseudo,total};
  const result=[...rows.filter(row=>row.pid!==player.pid),own].map(row=>({...row}))
    .sort((a,b)=>b.total-a.total || a.pseudo.localeCompare(b.pseudo,'fr'));
  result.forEach((row,i)=>{row.rank=i && row.total===result[i-1].total?result[i-1].rank:i+1;});
  return result;
}
