import { LOCK2, LOCK2_PROVISOIRE, LOCKGP, RES2, TOUR1, TOUR2 } from './data.js';
import { current } from './scoring.js';
import { validWeeklyPick, weeklyProgress } from './weekly.js';
import { countTeamRoles, sameTeam, TEAM_ROLE_COUNT } from './team-state.js';

// A read-only summary of saved play and local drafts. No scores are awarded here.
export function homeDashboard({ prono = {}, rounds = {}, dirty = {}, team = {}, now = Date.now(), results = {} } = {}) {
  const weekly = weeklyProgress(rounds, prono.weekly, now);
  const presidential = Boolean(current(prono));
  const tasks = [
    { key:'l2', title:'500 parrainages', anchor:'st2', saved:Boolean(prono.l2?.length), open:now < +LOCK2, deadline:+LOCK2, provisional:LOCK2_PROVISOIRE },
    { key:'gp', title:'La présidentielle', anchor:'st3', saved:presidential, open:now < +LOCKGP, deadline:+LOCKGP },
    { key:'weekly', title:'Jeu de la semaine', anchor:'weekly-pronos', saved:Boolean(validWeeklyPick(prono.weekly?.[weekly.week])), open:weekly.available, deadline:weekly.deadline - 60000, preparing:!weekly.ended && !weekly.available }
  ].map(task => ({ ...task, state:!task.open ? (task.preparing ? 'preparing' : 'closed') : dirty[task.key] ? 'draft' : task.saved ? 'done' : 'todo' }));
  const remaining = tasks.filter(task => ['todo', 'draft'].includes(task.state)).length;
  const nextDeadline = tasks.filter(task => task.open).sort((a,b) => a.deadline - b.deadline)[0] || null;
  const events = [];
  if (weekly.nextResultAt !== null) events.push({ date:weekly.nextResultAt, label:'Jeu de la semaine', waiting:weekly.waiting, official:false });
  if (prono.l2?.length && !results.etape2) events.push({ date:+RES2, label:'500 parrainages', official:true, latest:true });
  if (presidential && !results.tour1) events.push({ date:+TOUR1, label:'1er tour', official:true });
  if (presidential && !results.tour2) events.push({ date:+TOUR2, label:'Finale', official:true });
  const nextPoints = events.sort((a,b) => a.date - b.date)[0] || null;
  if (nextPoints && nextPoints.official && nextPoints.date <= now) nextPoints.waiting = true;
  const teamCount = countTeamRoles(team);
  const teamDraft = Boolean(dirty.team || !sameTeam(team, prono.team));
  const teamSummary = teamDraft && teamCount
    ? `Brouillon à valider · ${teamCount}/${TEAM_ROLE_COUNT}`
    : !teamCount ? 'Gouve à composer'
    : teamCount < TEAM_ROLE_COUNT ? `${TEAM_ROLE_COUNT - teamCount} postes à compléter`
    : 'Gouve complet et publié';
  return { tasks, remaining, nextDeadline, nextPoints, latest:weekly.latest, teamSummary, teamDraft, teamCount };
}

export function homeStandings(rows, value = row => row.total, limit = 3, { includeZero = false } = {}) {
  const sorted = rows.map(row => ({ ...row, value:value(row) }))
    .filter(row => Number.isFinite(row.value) && (row.value > 0 || (includeZero && row.value === 0)))
    .sort((a,b) => b.value - a.value || a.pseudo.localeCompare(b.pseudo, 'fr') || a.pid.localeCompare(b.pid));
  return sorted.slice(0, limit).map(row => ({ ...row,
    rank:1 + sorted.filter(other => other.value > row.value).length,
    tied:sorted.filter(other => other.value === row.value).length > 1
  }));
}
