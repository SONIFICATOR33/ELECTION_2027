import { rankingTotal } from './ranking-points.js';
import { currentDay, questions } from './daily-questions.js';
import { classement } from './scoring.js';
import { RESULTS, U1, U2 } from './data.js';

const millis = t => t?.toMillis?.() ?? (typeof t === 'number' ? t : NaN);
const calendar = new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Paris',day:'numeric',month:'long' });
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit' });

// One document per account, replaced each day. No history of sessions.
export function visitRecorder(getStore) {
  let recorded, pending;
  return async function visit() {
    const store = getStore(), pid = store?.me()?.pid;
    if (!pid || store.mode !== 'firebase' || !store.launchOpen || store.readOnly ||
        document.hidden || !navigator.onLine) return;
    const key = pid + '/' + currentDay();
    if (pending === key || recorded === key) return;
    pending = key;
    try {
      const { F,db } = store;
      await F.setDoc(F.doc(db,'lastVisits',pid),{at:F.serverTimestamp()});
      recorded = key;
    } catch { /* Optional metric. A failed write must never block the game. */ }
    finally { if (pending === key) pending = null; }
  };
}

export function countToday(records, now = Date.now()) {
  const today = currentDay(now);
  return new Set(records.filter(r => r.times.some(t => Number.isFinite(millis(t)) &&
    currentDay(millis(t)) === today)).map(r => r.pid)).size;
}

export function auditScores(players, games, results, published, now = Date.now()) {
  const today = currentDay(now);
  const old = new Map((published?.rows || []).map(r => [r.pid,r.total]));
  const registered = Object.fromEntries(Object.entries(games).filter(([pid])=>Object.hasOwn(players,pid)));
  const rows = classement(players,registered,RESULTS,U1,U2);
  return rows.map(row => {
    const pid = row.pid, result = results[pid] || {}, status = result.status || {};
    const days = questions.filter(q => q.day <= today);
    const correct = days.filter(q => status[q.day] === true).length;
    const missed = days.filter(q => status[q.day] === false).length;
    const unanswered = days.length - correct - missed;
    const stored = registered[pid]?.quizPoints ?? 0;
    const total = rankingTotal(row, correct);
    const mismatch = correct !== stored || total !== row.total ||
      Object.keys(result.playedAt || {}).some(day => typeof status[day] !== 'boolean') ||
      Object.keys(status).some(day => !questions[day] || +day > today || !result.playedAt?.[day]);
    return {pid,pseudo:row.pseudo,correct,missed,unanswered,stored,total,shown:old.get(pid),
      mismatch, stale:!mismatch && old.get(pid) !== total};
  });
}

export function adminActivity(getStore) {
  const panel = document.querySelector('#admin-activity');
  const find = s => panel.querySelector(s);
  const summary = find('[data-activity-summary]'), report = find('[data-score-report]');
  const check = find('[data-check-scores]'), refresh = find('[data-check-visits]');
  let generation = 0;
  const valid = (store,seq) => generation === seq && panel.open && store === getStore() && store?.isAdmin?.();
  function clear() {
    generation++;
    summary.textContent = report.textContent = '';
    check.disabled = refresh.disabled = false;
  }
  async function activity() {
    const store = getStore(), seq = generation;
    if (!valid(store,seq)) return;
    refresh.disabled = true;
    summary.textContent = 'Chargement…';
    const {F,db} = store;
    const read = async (name,times) => {
      const snap = await F.getDocsFromServer(F.collection(db,name));
      return snap.docs.map(d => ({pid:d.id,times:times(d.data())}));
    };
    const [visits,quiz] = await Promise.allSettled([
      read('lastVisits',d=>[d.at]), read('quizActivity',d=>Object.values(d.playedAt || {}))
    ]);
    if (!valid(store,seq)) return;
    const now = Date.now();
    const count = r => r.status === 'fulfilled' ? countToday(r.value,now) : 'indisponible';
    summary.textContent = calendar.format(now) + ' à ' + clock.format(now) + ' · Paris\nComptes connectés · ' + count(visits)
      + '\nParticipants au quiz · ' + count(quiz);
    refresh.disabled = false;
  }
  async function audit() {
    const store = getStore(), seq = generation;
    if (!valid(store,seq)) return;
    check.disabled = true;
    report.textContent = 'Vérification en cours…';
    try {
      const {F,db} = store;
      const players = await store.registeredPlayers();
      if (!valid(store,seq)) return;
      const ids = Object.keys(players), results = Object.create(null);
      for (let i=0;i<ids.length;i+=12) {
        if (!valid(store,seq)) return;
        await Promise.all(ids.slice(i,i+12).map(async pid => {
          results[pid] = (await F.getDocFromServer(F.doc(db,'quizResults',pid))).data();
        }));
      }
      if (!valid(store,seq)) return;
      const [games, published] = await Promise.all([
        F.getDocsFromServer(F.collection(db,'pronos')),
        F.getDocFromServer(F.doc(db,'rankingSnapshots','current'))
      ]);
      if (!valid(store,seq)) return;
      const rows = auditScores(players,Object.fromEntries(games.docs.map(d=>[d.id,d.data()])),results,published.data());
      const anomalies = rows.filter(r=>r.mismatch).length, stale = rows.filter(r=>r.stale).length;
      const stamp = millis(published.data()?.publishedAt);
      report.textContent = rows.length + ' comptes · À vérifier ' + anomalies + ' · À publier ' + stale +
        (Number.isFinite(stamp) ? '\nClassement du ' + calendar.format(stamp) + ' à ' + clock.format(stamp) : '');
      const details = document.createElement('details'), title = document.createElement('summary');
      title.textContent = 'Détail par joueur';
      details.append(title);
      rows.sort((a,b)=>b.mismatch-a.mismatch || b.stale-a.stale || a.pseudo.localeCompare(b.pseudo,'fr'));
      for (const r of rows) {
        const line = document.createElement('p'), name = document.createElement('strong');
        name.textContent = r.pseudo + (r.mismatch ? ' · À vérifier' : r.stale ? ' · À publier' : '');
        line.append(name,'\nQuiz · '+r.correct+' réussies · '+r.missed+' ratées · '+r.unanswered+' sans réponse\nPoints du quiz enregistrés · '+r.stored+
          '\nTotal recalculé · '+r.total+' · Publié · '+(r.shown ?? '—'));
        details.append(line);
      }
      report.append(details);
    } catch {
      if (valid(store,seq)) report.textContent = 'Contrôle incomplet. Réessaie dans un instant.';
    } finally { if (valid(store,seq)) check.disabled = false; }
  }
  panel.ontoggle = () => { clear(); if (panel.open) activity(); };
  refresh.onclick = activity;
  check.onclick = audit;
  return () => { panel.open = false; clear(); };
}
