import { currentDay } from './daily-questions.js';

const millis = time => time?.toMillis?.() ?? (typeof time === 'number' ? time : (time?.seconds || 0) * 1000);
export function quizWeek(result = {}, now = Date.now(), previous = false) {
  const today = currentDay(now), start = today - ((today + 5) % 7 + 7) % 7 - (previous ? 7 : 0);
  const days = [];
  for (let day = Math.max(0,start); day <= Math.min(today,start+6); day++) {
    const status = result.status?.[day];
    const onDay = result.playedAt?.[day] && currentDay(millis(result.playedAt[day])) === day;
    days.push(onDay && typeof status === 'boolean' ? status : null);
  }
  return {days, points:days.filter(v=>v === true).length, played:days.filter(v=>v !== null).length};
}
export function quizShare(result, now = Date.now()) {
  const week = quizWeek(result,now);
  const boxes = week.days.map(v=>v === true ? '🟩' : v === false ? '🟥' : '⬜').join('');
  return '🇫🇷 Prône ton Président · #'+(currentDay(now)+1)+'\n'+boxes+'\n'
    + week.points+' bonne'+(week.points === 1 ? '' : 's')+' réponse'+(week.points === 1 ? '' : 's')
    +' sur '+week.days.length+' cette semaine\nTu fais mieux ? 👇';
}
export function quizChampions(members, results, now=Date.now(), previous=false) {
  const rows = Object.entries(members || {}).map(([pid,pseudo])=>({pid,pseudo,...quizWeek(results?.[pid],now,previous)}));
  const best = Math.max(0,...rows.map(row=>row.points));
  return best > 0 ? rows.filter(row=>row.points === best) : [];
}
