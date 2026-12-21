import { rankingTotal } from './ranking-points.js';
const alphabetical = (a, b) => a.pseudo.localeCompare(b.pseudo, 'fr') || a.pid.localeCompare(b.pid);

function millis(value) {
  const time = value?.toMillis?.() ?? (typeof value === 'number' ? value
    : (value?.seconds || 0) * 1000 + (value?.nanoseconds || 0) / 1e6);
  return Number.isFinite(time) ? time : 0;
}

// updatedAt est la date du dernier enregistrement de jeu (gouve ou prono).
// Les anciens comptes peuvent ne conserver que les dates des étapes.
function modifiedAt(prono = {}) {
  return Math.max(millis(prono.updatedAt), millis(prono.l1at), millis(prono.l2at));
}

export function sortRankingRows(rows, { order = 'updated', pronos = {}, scores = {}, positions } = {}) {
  return [...rows].sort((a, b) => {
    let difference = 0;
    if (order === 'updated') difference = modifiedAt(pronos[b.pid]) - modifiedAt(pronos[a.pid]);
    if (order === 'points') difference = b.total - a.total;
    if (order === 'thumbs') difference = (scores[b.pid]?.points || 0) - (scores[a.pid]?.points || 0);
    if (order === 'politics') difference = (positions?.get(a.pid) ?? Infinity) - (positions?.get(b.pid) ?? Infinity);
    return difference || alphabetical(a, b);
  });
}

// Les scores publiés restent intacts. Recalculer les places après chaque
// filtrage permet aussi de relire les anciens classements avec leurs ex æquo.
export function pronoStandings(sortedRows, excludedPid) {
  const ranked = [];
  let outside;
  for (const row of sortedRows) {
    if (row.pid === excludedPid) {
      // Les anciennes publications incluent encore le bonus dans leur total.
      outside = { ...row, total: rankingTotal(row, 0), rank: null };
      continue;
    }
    const previous = ranked.at(-1);
    const rank = previous && previous.total === row.total ? previous.rank : ranked.length + 1;
    ranked.push({ ...row, rank });
  }
  if (outside) ranked.push(outside);
  return ranked;
}
