import { latestSaver, orderedBallot, completePrediction } from './prono-autosave.js';
import { firstPronoStep, presidentOptions, candidateOptionLabel } from './first-pronos.js';
import { keep, readSaved } from './invitation.js';
import { launchView } from './launch-view.js';
import { dailyView, currentDay, questions } from './daily-questions.js';
import { weeklyIndex, weeklyProgress } from './weekly.js';
import { homeDashboard } from './home-dashboard.js';
import { potentialRemaining } from './prono-progress.js';
import { candidatePodium } from './candidate-podium.js';
import { personKey, personPortrait, hydratePersonPortraits } from './people-portraits.js';
import { castingTitle, drawTeamPoster } from './team-poster.js';
import { drawTeamGauge, gaugeHeight, teamPosition, politicalProfile, politicalBands } from './team-gauge.js';
import { playersView } from './players-view.js';
import { accountView } from './account-view.js';
import { portraitView } from './portrait-view.js';
import { normalizeTeam, hasTeam, sameTeam, sameLeaders, countTeamRoles, TEAM_ROLE_COUNT, MIN_VOTING_ROLES } from './team-state.js';
/* =====================================================================
   LES PRONOS DES MEMBRÉS — interface
   ===================================================================== */
import * as D from './data.js';
import * as S from './scoring.js';
import { openStore, initialStore } from './store.js';
import { rememberSession, clearSession, sessionConnection } from './startup-session.js';
import { snd } from './sound.js';
import { guilloche } from './guilloche.js';
import { initFiches, portraitThumb } from './fiches.js';

const { C, by } = D;

/* place de chaque candidat sur l'axe gauche-droite (-1 à 1), null = hors axe : sert au son */
const AXIS = (() => { const a = C.filter(c => !c.off), m = {}; a.forEach((c, i) => m[c.id] = -1 + 2 * i / (a.length - 1)); return id => id in m ? m[id] : null; })();
const byName = Object.fromEntries(C.map(c => [c.p + ' ' + c.n, c.id]));

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = v => v == null ? '–' : (+v).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const av = (c, s = 40) => c ? `<span class="av${c.und ? ' und' : ''}" style="--s:${s}px;--c:${c.col}" aria-hidden="true">${portraitThumb(c)}</span>` : '';
const clone = o => JSON.parse(JSON.stringify(o));
const OKSVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4"><path d="M5 12l5 5 9-10"/></svg>';
const now = () => Date.now();
const mid = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
const daysTo = t => Math.round((mid(t) - mid(now())) / 864e5);
const dateFr = (t, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('fr-FR', { ...o, timeZone: 'Europe/Paris' });

const toastEl = $('#toast'); let tt;
const toast = (m, duration = 2000) => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), Math.min(duration, 2500)); };

/* ---------- état ---------- */
let store, ME = null, ALL = { players: {}, pronos: {} };
let savedScores = { points: null, thumbs: null };
function saveStartup() {
  if (!ME || store?.mode !== 'firebase' || store.readOnly || store.me()?.pid !== ME.pid) return;
  rememberSession({ player: ME, prono: mine(), rounds: weeklyRounds, scores: savedScores });
}
const blankTeam = () => ({ coeur: '', pm: '', min: {}, jl: '', jn: '' });
const teamKey = () => 'pdm-team-' + (ME ? ME.pid : 'anon');
const readTeam = () => { try { return JSON.parse(localStorage.getItem(teamKey())) || {}; } catch (e) { return {}; } };
let publishedTeam = blankTeam(), teamBusy = false;
const teamNeedsSync = () => {
  try { return localStorage.getItem(teamKey() + '-pending') === '1'; } catch { return false; }
};
let teamRevision = 0;
let draft = { l1: [], l2: [], gp: { pres: null, top: [], win: 52 }, team: blankTeam() };
const dirty = { l1: false, l2: false, gp: false, team: false };
let guidedStep = '';

const mine = () => ME ? (ALL.pronos[ME.pid] || {}) : {};
const isOpen = k => k !== 'l1' && now() < { l1: +D.LOCK1, l2: +D.LOCK2, gp: +D.LOCKGP }[k];
const inBlackout = () => D.BLACKOUT.some(([a, b]) => now() >= +a && now() < +b);

function loadDraft() {
  const p = mine();
  draft.l1 = (p.l1 || []).slice(); draft.l2 = (p.l2 || []).slice();
  const cur = S.current(p); draft.gp = cur ? clone(cur) : { pres: null, top: [], win: 52 };
  if (isOpen('gp') && p.draft?.base === (JSON.stringify(cur) || 'null')) draft.gp = clone(p.draft.value);
  draft.team = normalizeTeam(!teamNeedsSync() && Object.hasOwn(p, 'team') ? p.team : readTeam());
  publishedTeam = normalizeTeam(Object.hasOwn(p, 'team') ? p.team : readTeam());
  try {
    const saved = JSON.parse(localStorage.getItem(teamKey() + '-draft'));
    if (saved) draft.team = normalizeTeam(saved);
  } catch {}
  teamRevision++;
  for (const k in dirty) dirty[k] = false;
  try {
    const saved = JSON.parse(localStorage.getItem('pdm-gp-draft-' + ME?.pid));
    if (ME && isOpen('gp') && saved?.base === JSON.stringify(cur) && Array.isArray(saved.value?.top)
      && saved.value.top.length <= 5 && saved.value.top.every(t => t && (t.id === '' || by[t.id]) && Number.isFinite(t.pct))) {
      const remoteAt=p.draft?.updatedAt?.toMillis?.() || 0;
      if (!remoteAt || (saved.at || 0) >= remoteAt) draft.gp = saved.value;
      dirty.gp = true;
    }
  } catch {}
  try {
    const saved = JSON.parse(localStorage.getItem('pdm-l2-draft-' + ME?.pid));
    if (ME && isOpen('l2') && saved?.base === JSON.stringify(p.l2 || []) && Array.isArray(saved.value)
        && saved.value.every(id => D.U2.includes(id))) {
      draft.l2 = [...new Set(saved.value)]; dirty.l2 = true;
    }
  } catch {}
  const ordered = S.orderedTop(draft.gp.top);
  draft.gp.top = Array.from({ length: 5 }, (_, index) => ({ id: ordered[index]?.id || '', pct: ordered[index]?.pct || 0 }));
}

async function refresh(force) {
  const source = store, pid = ME?.pid;
  try {
    const data = await source.loadAll(force);
    if (source !== store || pid !== ME?.pid) return;
    ALL = data; saveStartup();
  } catch (e) { console.error(e); toast('Connexion difficile : données peut-être pas à jour'); }
}

function renderSession() {
  $('#welcome-title').dataset.player = ME?.pid || '';
  $('#welcome-title').textContent = ME?.pseudo || 'Bienvenue';
  const b = $('#banner');
  b.hidden = store.mode !== 'local';
  if (store.mode === 'local') b.textContent = store.fallback
    ? 'Connexion au jeu indisponible. Recharge la page pour réessayer.'
    : 'Mode essai · Tes données restent sur cet appareil.';
  for (const element of $$('#v-paris .card, #v-team .sel, #t-jl, [data-edit-portrait], #portrait-dialog, #profile-name-form, #vince-names')) {
    element.inert = Boolean(store.readOnly);
  }
  $('#access-submit').disabled = Boolean(store.readOnly);
}

/* ===================== CALENDRIER ===================== */
function renderHero() {
  requestAnimationFrame(() => guilloche($('#gHero'), { cx: 0.85, cy: 0.3, alpha: 0.16, scale: 1.1 }));
  const jj = Math.max(0, daysTo(D.TOUR1));
  $('#jx').textContent = jj; $('#jxl').textContent = (jj > 1 ? 'jours' : 'jour') + ' avant le 1er tour, dimanche 18 avril 2027';
  const a = +D.T0, z = +D.TOUR2, pos = t => Math.max(0, Math.min(100, (t - a) / (z - a) * 100));
  const n = now(), next = D.MILESTONES.find(m => +m.at > n);
  $('#track').innerHTML = `<div class="ln0"></div><div class="ln1" style="width:${pos(n)}%"></div>` +
    D.MILESTONES.map(m => `<span class="nd ${m.kind}${+m.at < n ? ' past' : ''}" style="left:${pos(+m.at)}%" title="${esc(m.short + ' : ' + m.label)}"></span>`).join('') +
    `<span class="now" style="left:${pos(n)}%"></span>`;
  $('#steps').innerHTML = D.MILESTONES.map(m => {
    const d = daysTo(m.at), past = +m.at < n;
    return `<div class="stp${m === next ? ' next' : ''}${past ? ' past' : ''}"><b>${past ? 'Fait' : d === 0 ? 'Auj.' : 'J-' + d}</b><span>${esc(m.label)}</span><small>${esc(m.short)}</small></div>`;
  }).join('');
  const nx = $('#steps .next'); if (nx) requestAnimationFrame(() => { $('#steps').scrollLeft = Math.max(0, nx.offsetLeft - 16); });
}

function deadline(k) {
  const t = { l1: D.LOCK1, l2: D.LOCK2, gp: D.LOCKGP }[k], d = daysTo(t);
  if (!isOpen(k)) return { txt: 'Prono clos', hot: false };
  if (d <= 0) return { txt: 'Clôture ce soir', hot: true };
  return { txt: `Clôture le ${dateFr(t, { day: 'numeric', month: 'short' })}`, hot: d <= 3 };
}
const done = k => { const p = mine(); return k === 'gp' ? !!S.current(p) : !!(p[k] && p[k].length); };

let podiumView = 'sondages';
function renderPodiumTabs() {
  const blocked = inBlackout();
  if (blocked) podiumView = 'joueurs';
  const polls = $('#podium-tab-polls'), players = $('#podium-tab-players');
  polls.disabled = blocked;
  for (const [button, value] of [[polls, 'sondages'], [players, 'joueurs']]) {
    const active = podiumView === value;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  }
  $('#polls-leaders').hidden = blocked || podiumView !== 'sondages';
  $('#polls-players').hidden = podiumView !== 'joueurs';
}
for (const [id, value] of [['podium-tab-polls','sondages'], ['podium-tab-players','joueurs']]) {
  $('#' + id).onclick = () => { podiumView = value; renderPodiumTabs(); };
}
$('.podium-tabs').addEventListener('keydown', event => {
  if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  event.preventDefault();
  const buttons = $$('.podium-tabs button').filter(button => !button.disabled);
  const index = buttons.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length;
  buttons[next].click(); buttons[next].focus();
});
function renderPollsOverview() {
  const blocked = inBlackout();
  for (const id of ['polls-trends','pollsBody','polls-duels']) $('#' + id).hidden = blocked;
  $$('[data-poll-restricted]').forEach(link => link.hidden = blocked);
  renderPodiumTabs();
  $('#polls-blackout').hidden = !blocked;
  $('#polls-blackout').textContent = blocked ? 'Sondages masqués la veille et le jour du vote.' : '';
  if (blocked) return;
  $('#podDate').textContent = D.POLL_DATE + ' · ' + dateFr(D.PODIUM_DATE, { day: 'numeric', month: 'long' });
  $('#podium').innerHTML = candidatePodium(D.POD.map(([id, value]) => ({ id, value })), { showPercent: true });
  const gap = D.POD.length > 1 ? D.POD[0][1] - D.POD[1][1] : null;
  $('#polls-podium-gap').textContent = gap === null ? '' : gap === 0 ? 'En tête à égalité.' : 'Écart en tête : ' + fmt(gap) + ' points.';
  const trend = D.FOUR_WEEK_TREND;
  $('#movesDate').textContent = 'Sondax · ' + dateFr(trend.start, {day:'numeric', month:'short'}) + ' au ' + dateFr(trend.end, {day:'numeric',month:'short'});
  $('#movesDate').dateTime = trend.end;
  $('#moves').innerHTML = D.POD.map(([id]) => {
    const range = trend.series[id];
    const valid = trend.end === D.PODIUM_DATE.toISOString().slice(0, 10) && range?.every(Number.isFinite);
    const delta = valid ? Math.round((range[1] - range[0]) * 10) / 10 : null;
    const label = valid ? (delta > 0 ? '+' : '') + fmt(delta) + ' pt' + (Math.abs(delta) > 1 ? 's' : '') : 'Comparaison indisponible';
    return '<div class="mv">' + av(by[id], 32) + '<b>' + esc(by[id].n) + '</b><span>' + label + '</span></div>';
  }).join('');
  $('#lastSrc').textContent = D.LAST_SRC.split(' · ').slice(0, 2).join(' · ');
  $('#lastDetail').textContent = D.LAST_SRC;
  $('#lastLink').href = D.LAST_LINK;
  $('#lastQuestion').textContent = D.LAST_QUESTION;
  $('#duelQuestion').textContent = D.DUEL_QUESTION;
  const pollRows = rows => rows.map(([id, v]) => `<div class="bar" data-fiche="${id}" role="button" tabindex="0">${av(by[id], 28)}<span class="nm">${by[id].n}</span><div class="tr">${typeof v === 'number' ? `<i style="width:${v / 35 * 100}%;--c:${by[id].col}"></i>` : ''}</div><span class="v">${esc(v)} %</span></div>`).join('');
  $('#last').innerHTML = pollRows(D.LAST.slice(0, 5));
  $('#lastMore').innerHTML = pollRows(D.LAST);
}

/* ===================== MES PARIS ===================== */
let weeklyRounds = {}, weeklyKey = '', weeklyBusy = false;
const weeklyForm = $('#weekly-form');
const weeklyButton = weeklyForm.querySelector('button');
const weeklyDateLabel = time => dateFr(time, { weekday:'long', day:'numeric', month:'long' });

function renderWeekly() {
  const picks = mine().weekly || {};
  const state = weeklyProgress(weeklyRounds, picks);
  const { week, ended, available } = state, round = weeklyRounds[week];
  weeklyForm.hidden = !available;
  $('#weekly-target').textContent = available ? 'Avant ' + dateFr(state.deadline - 60000) + ' · 23 h 59' : '';
  const results = state.latest?.points ?? null;
  $('#weekly-gain').hidden = results === null;
  $('#weekly-gain').textContent = results === null ? '' : 'Dernière manche · +' + results + (results > 1 ? ' points' : ' point');
  $('#weekly-in-flight').hidden = !state.inFlight.length;
  $('#weekly-in-flight-title').textContent = state.inFlight.length > 1 ? 'Tes pronos en cours' : 'Ton prono en cours';
  $('#weekly-in-flight-picks').innerHTML = state.inFlight.map(previous => {
    const name = side => esc(weeklyRounds[previous.week]?.candidates?.find(c => c.id === previous.picks[side])?.name || 'Candidat indisponible');
    const result = previous.waiting
      ? 'Résultats du ' + weeklyDateLabel(previous.resultAt) + ' en cours de publication.'
      : 'Résultats le ' + weeklyDateLabel(previous.resultAt) + ' à 20 h';
    return `<div class="weekly-frozen"><p class="fine">Figé le ${weeklyDateLabel(previous.deadline - 60000)}</p>
      <dl><div><dt><span aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M5 5h14v14"/></svg></span> Hausse</dt><dd>${name('up')}</dd></div>
      <div><dt><span aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l14 14M5 19h14V5"/></svg></span> Baisse</dt><dd>${name('down')}</dd></div></dl>
      <p class="fine">${result}</p></div>`;
  }).join('');
  const key = ME?.pid + ':' + week + ':' + Boolean(available);
  if (key !== weeklyKey) {
    weeklyKey = key;
    for (const side of ['up', 'down']) {
      const select = weeklyForm.elements[side];
      select.replaceChildren(new Option('Choisir un candidat', ''));
      if (available) for (const c of round.candidates.slice(0, 10)) select.add(new Option(c.name, c.id));
      select.value = picks[week]?.[side] || '';
    }
    $('#weekly-status').textContent = ended ? 'Les manches hebdomadaires sont closes.' : !available ? 'Préparation du prochain prono…' : picks[week] ? 'Prono enregistré.' : '';
  }
  const { up, down } = weeklyForm.elements;
  for (const option of down.options) option.disabled = !!option.value && option.value === up.value;
  for (const option of up.options) option.disabled = !!option.value && option.value === down.value;
  for (const select of weeklyForm.querySelectorAll('select')) select.disabled = Boolean(store?.readOnly) || weeklyBusy;
  const saved = picks[week], matches = saved && saved.up === up.value && saved.down === down.value;
  $('#weekly-draft-status').textContent = matches ? 'Enregistré ✓' : up.value || down.value ? 'Modifications non enregistrées' : 'Choisis deux candidats différents.';
  weeklyButton.textContent = weeklyBusy ? 'Enregistrement…' : matches ? 'Enregistré ✓' : 'Valider ma réponse';
  weeklyButton.disabled = matches || Boolean(store?.readOnly) || !available || weeklyBusy || !up.value || !down.value || up.value === down.value;
  renderHomeDashboard();
}
weeklyForm.onchange = () => { $('#weekly-status').textContent = ''; renderWeekly(); };
weeklyForm.onsubmit = async event => {
  event.preventDefault();
  if (!ME || weeklyBusy || weeklyButton.disabled) return;
  const week = weeklyIndex(), key = weeklyKey, player = ME.pid;
  if (key !== player + ':' + week + ':true') { renderWeekly(); return; }
  const picks = { up:weeklyForm.elements.up.value, down:weeklyForm.elements.down.value };
  weeklyBusy = true;
  for (const control of weeklyForm.elements) control.disabled = true;
  try {
    await store.saveWeekly(week, picks);
    if (ME?.pid !== player) return;
    const own = ALL.pronos[player] ||= {};
    (own.weekly ||= {})[week] = picks;
    saveStartup();
    $('#weekly-status').textContent = store.mode === 'local' ? 'Prono enregistré en mode essai.' : 'Prono enregistré.';
  } catch { $('#weekly-status').textContent = 'Enregistrement impossible. Réessaie avant dimanche à 23 h 59.'; }
  finally {
    weeklyBusy = false;
    for (const control of weeklyForm.elements) control.disabled = false;
    renderWeekly();
  }
};
let loadingWeekly = false;
async function loadWeekly() {
  if (loadingWeekly) return;
  loadingWeekly = true;
  try {
    const response = await fetch(new URL('../data/weekly-polls.json', import.meta.url), {cache:'no-cache'});
    if (!response.ok) throw Error();
    weeklyRounds = await response.json();
    saveStartup();
    players.refresh();
  } catch { /* The next foreground refresh retries the published reference. */ }
  finally { loadingWeekly = false; renderWeekly(); }
}
function renderHomeCalendar() {
  const round = daysTo(D.TOUR1) >= 0 ? D.TOUR1 : D.TOUR2;
  const roundName = round === D.TOUR1 ? '1er tour' : '2d tour';
  const remainingDays = daysTo(round);
  $('#home-countdown').textContent = remainingDays > 0 ? 'J−' + remainingDays : remainingDays === 0 ? 'Jour J' : 'Scrutin terminé';
  $('#home-round').textContent = (remainingDays > 0 ? 'avant le ' : '') + roundName;
  renderWeekly();
}

const renderDaily = dailyView({
  root: $('#daily-quiz'), player: () => ME?.pid, answers: () => mine().daily || {},
  locked: () => !ME || !store || store.readOnly,
  save: async (day, answer) => {
    const pid = ME.pid;
    await store.saveDaily(day, answer);
    if (ME?.pid !== pid) return;
    const own = ALL.pronos[pid] ||= {};
    if (store.secureLaunch) {
      await refresh(true);
    } else { (own.daily ||= {})[day] = answer; }
    launch.labels();
    saveStartup();
    players.refresh();
  }
});
function renderHomeDashboard() {
  if (!ME) return;
  renderDaily();
  if(store?.launchOpen) launch.labels();
  const state = homeDashboard({ prono:mine(), rounds:weeklyRounds, dirty:{ ...dirty, team:dirty.team || teamNeedsSync() }, team:draft.team, results:D.RESULTS });
  $('#home-prono-progress').textContent = state.remaining ? state.remaining + ' prono' + (state.remaining > 1 ? 's' : '') + ' à compléter'
    : state.tasks.every(task => task.state === 'closed') ? 'Pronos clos'
    : state.tasks.some(task => task.state === 'preparing') ? 'Pronos enregistrés · jeu à venir' : 'Pronos à jour ✓';
  $('#home-prono-progress').classList.toggle('is-saved', state.remaining === 0 && state.tasks.some(task => task.saved));
  $('#home-team-progress').classList.toggle('is-saved', !state.teamDraft && state.teamCount > 0);
  $('#home-team-progress').textContent = (state.teamDraft ? 'Brouillon à valider' : state.teamCount ? 'Publié ✓' : 'À composer')
    + ` · ${state.teamCount}/${TEAM_ROLE_COUNT} postes`;
  const bonus = state.tasks.find(task => task.key === 'weekly');
  $('#home-bonus-deadline').textContent = bonus.open
    ? 'Avant ' + dateFr(bonus.deadline) + ' · 23 h 59'
    : bonus.preparing ? 'Préparation du prochain jeu…' : 'Les manches hebdomadaires sont closes.';
  $('#home-bonus-gain').hidden = bonus.state === 'closed';
  $('#home-bonus-status').hidden = !bonus.open || !bonus.saved;
  $('#home-bonus-status').textContent = bonus.saved ? 'Jeu enregistré ✓' : '';
  $('#home-bonus-action').textContent = !bonus.open ? 'Voir le jeu de la semaine' : bonus.saved ? 'Voir mon jeu' : 'Jouer cette semaine';
  const next = $('#home-next-action');
  const today=currentDay(), own=mine();
  const unfinished = isOpen('gp') && (!done('gp') || dirty.gp);
  const urgent = bonus.open && !bonus.saved && bonus.deadline - now() < 2 * 864e5;
  const action = store?.launchOpen && questions[today] && !Number.isInteger(own.daily?.[today])
    ? {label:'Jouer la question du jour',route:'accueil#daily-quiz'}
    : unfinished ? {label:by[draft.gp.pres] ? 'Compléter mon Top 5' : 'Choisir mon président',route:'paris',guide:true}
    : urgent ? {label:'Jouer cette semaine',route:'accueil#weekly-pronos'}
    : state.teamCount < TEAM_ROLE_COUNT || state.teamDraft ? {label:'Compléter mon gouve',route:'team'}
    : isOpen('l2') && !done('l2') ? {label:'Choisir mes 500 parrainages',route:'paris#st2'}
    : bonus.open && !bonus.saved ? {label:'Jouer cette semaine',route:'accueil#weekly-pronos'} : null;
  next.hidden = !action;
  if (action) {
    next.textContent=action.label+' ›'; next.dataset.go=action.route; next.href='#'+action.route.split('#')[0];
    next.toggleAttribute('data-first-prono',Boolean(action.guide));
  }
  const upcoming=$('#home-next-points'), event=state.nextPoints;
  upcoming.hidden=!event;
  if(event) upcoming.textContent=event.waiting ? 'Prochains points : '+event.label+' · résultat en attente'
    : 'Prochains points : '+event.label+' · '+dateFr(event.date);

}

let allParrainages = false;
function tilesHTML(key) {
  const selected = new Set(draft[key]), open = isOpen(key);
  const candidates = C.filter(c => D.U2.includes(c.id));
  // Keep saved choices in the preview without changing the full candidate list or its order.
  const preview = new Set([...candidates.filter(c => selected.has(c.id)), ...candidates.filter(c => !selected.has(c.id))].slice(0, 6).map(c => c.id));
  return candidates.map(c => {
    const name = c.p + ' ' + c.n, on = selected.has(c.id);
    return `<div class="tile-wrap" data-preview="${preview.has(c.id)}"${!allParrainages && !preview.has(c.id) ? ' hidden' : ''}>
      <button type="button" class="parrainage-fiche" data-fiche="${c.id}" aria-label="Voir la fiche de ${esc(name)}">${av(c, 28)}</button>
      <button type="button" class="tile${on ? ' on' : ''}" data-id="${c.id}" aria-label="${esc(name)} aura ses 500 parrainages" aria-pressed="${on}"${open ? '' : ' disabled'}><b>${esc(name)}</b><span class="ok" aria-hidden="true">${OKSVG}</span></button></div>`;
  }).join('');
}
function renderCandidateDisclosure() {
  const items = $$('#tiles2 .tile-wrap');
  items.forEach(item => item.hidden = !allParrainages && item.dataset.preview !== 'true');
  const button = $('#show-all-candidates');
  button.hidden = items.length <= 6;
  button.setAttribute('aria-expanded', String(allParrainages));
  button.textContent = allParrainages ? 'Réduire la liste' : `Voir tous les candidats (${items.length})`;
}
$('#show-all-candidates').onclick = () => { allParrainages = !allParrainages; renderCandidateDisclosure(); };
function renderParrainageCount() {
  $('#n2').textContent = draft.l2.length;
  $('#parrainage-count-label').textContent = draft.l2.length > 1 ? 'candidats cochés' : 'candidat coché';
}
function renderStage(key) {
  const n = key === 'l1' ? 1 : 2, open = isOpen(key), dl = deadline(key);
  $('#st' + n).classList.toggle('closed', !open);
  $('#st' + n).classList.toggle('needs-prono', key === 'l1' && open && !done(key));
  const e = $('#dl' + n); e.textContent = open ? 'Clôture du prono : ' + dateFr(D.LOCK2, {day:'numeric', month:'short', year:'numeric'}) + ' · 23 h 59' : dl.txt; e.classList.toggle('hot', dl.hot);
  $('#tiles' + n).innerHTML = tilesHTML(key);
  renderCandidateDisclosure();
  renderParrainageCount();
  const b = $('#save' + n); b.hidden = !open;
  b.textContent = done(key) && !dirty[key] ? 'Enregistré ✓' : 'Enregistrer';
  renderSaveState('l2');
}
function l2Status(storageFailed = false) {
  $('#l2-draft-status').textContent = storageFailed ? 'Stockage local indisponible. Enregistre avant de quitter.' :
    dirty.l2 ? 'Modifications non enregistrées' : '';
}
function renderStages() {
  renderStage('l2');
}
$('#tiles2').addEventListener('click', e => {
  const b = e.target.closest('.tile');
  if (!b || !isOpen('l2') || !ME || store.readOnly) return;
  const id = b.dataset.id, i = draft.l2.indexOf(id);
  if (i >= 0) draft.l2.splice(i, 1); else draft.l2.push(id);
  dirty.l2 = true;
  b.classList.toggle('on', i < 0); b.setAttribute('aria-pressed', i < 0);
  renderParrainageCount();
  $('#save2').textContent = guidedStep === 'signatures' ? 'Enregistrer et rejoindre mon groupe' : 'Enregistrer';
  if (i < 0) snd.pick(AXIS(id)); else snd.unpick(AXIS(id));
  try {
    localStorage.setItem('pdm-l2-draft-' + ME.pid, JSON.stringify({base:JSON.stringify(mine().l2 || []), value:draft.l2}));
    l2Status();
  } catch { l2Status(true); }
  queuePronoSave('l2');
});
$('#save2').onclick = () => { queuePronoSave('l2'); pronoSavers.l2.flush(); };

/* ---- Premier passage dans les pronos ---- */
const guideKey = () => 'pdm-first-pronos-' + ME?.pid;
function renderPronoGuide() {
  const panel = $('#first-pronos');
  panel.hidden = !guidedStep;
  $('#v-paris').dataset.guide = guidedStep;
  if (!guidedStep) return;
  const titles = {president:'Qui sera président ?', opponent:'Contre qui au 2ᵉ tour ?', top:'Premier tour : ton Top 5', signatures:'Qui aura ses 500 signatures ?'};
  $('#first-pronos-title').textContent = titles[guidedStep];
  $('#first-pronos-steps').textContent = 'Mes pronos';
  $('#first-pronos-later').textContent = guidedStep === 'top' && done('gp') && !dirty.gp ? 'Retour à l’accueil' : 'Faire plus tard';
  $('#first-president-form').hidden = !['president','opponent'].includes(guidedStep);
  $('#first-pronos-back').hidden = !['top','opponent'].includes(guidedStep);
  const chosen = by[draft.gp.pres];
  const note = $('#first-pronos-choice');
  const opponent = by[firstOpponent()];
  note.hidden = !chosen;
  note.innerHTML = chosen ? `<span>${av(chosen,32)}<span><small>Président</small>${esc(chosen.p+' '+chosen.n)}</span></span>` +
    (opponent && guidedStep !== 'president' ? `<span>${av(opponent,32)}<span><small>Adversaire</small>${esc(opponent.p+' '+opponent.n)}</span></span>` : '') : '';
  const field = $('#first-president');
  if (!field.options.length) presidentOptions(field);
  for (const option of field.options) option.disabled = guidedStep === 'opponent' && option.value === draft.gp.pres;
  field.value = (guidedStep === 'opponent' ? firstOpponent() : draft.gp.pres) || '';
  field.setAttribute('aria-label',titles[guidedStep]);
  $('#first-president-form label').textContent=guidedStep === 'opponent' ? 'Son adversaire' : 'Ton pronostic du vainqueur';
  $('#first-president-form button').textContent='Continuer';
}
function firstOpponent() { return draft.gp.top.slice(0,2).find(t=>t.id && t.id!==draft.gp.pres)?.id; }
function setPronoStep(step) {
  guidedStep = step;
  renderPronoGuide();
  renderGPBtn();
  $('#save2').textContent = step === 'signatures' ? 'Valider mes choix' : done('l2') && !dirty.l2 ? 'Enregistré ✓' : 'Enregistrer';
  if (!step) return;
  go('paris');
  window.scrollTo(0, 0);
  $('#first-pronos-title').tabIndex = -1;
  $('#first-pronos-title').focus({preventScroll:true});
}
function startFirstPronos(candidate, automatic = true) {
  if (!ME || !store.launchOpen || store.readOnly) return;
  if (candidate && by[candidate] && !S.current(mine()) && !draft.gp.pres && isOpen('gp')) {
    draft.gp.pres = candidate;
    dirty.gp = true;
    persistPronoDraft();
  }
  const step = firstPronoStep(mine(), draft.gp.pres, Date.now(), firstOpponent());
  if (!step) { keep(guideKey(), 'done'); return; }
  if (automatic && !candidate && (readSaved(guideKey()) || !ME.createdAt || Date.now()-ME.createdAt > 600000)) return;
  keep(guideKey(), 'active');
  setPronoStep(step);
  renderPick(); renderDuel();
}
function pauseFirstPronos() {
  if (!guidedStep) return;
  keep(guideKey(), 'paused');
  setPronoStep('');
}
function advanceFirstPronos() {
  if (!guidedStep) return;
  const next = firstPronoStep(mine(), draft.gp.pres, Date.now(), firstOpponent());
  if (next) setPronoStep(next);
  else {
    keep(guideKey(), 'done');
    setPronoStep('');
    go('classement');
    $('#tab-pronos').click();
    toast('Tes pronos sont enregistrés.');
  }
}
$('#first-president-form').onsubmit = async event => {
  event.preventDefault();
  const id = event.target.elements.president.value;
  if (!ME || store.readOnly || !isOpen('gp') || !by[id]) return;
  const opponent = guidedStep === 'opponent';
  if (opponent && id === draft.gp.pres) return;
  if (opponent) {
    const pair = [draft.gp.pres,id].map(id=>({id,pct:0}));
    const rest=draft.gp.top.filter(t=>t.id && !pair.some(p=>p.id===t.id));
    draft.gp.top=orderedBallot([...pair,...rest].slice(0,5));
    while(draft.gp.top.length<5)draft.gp.top.push({id:'',pct:0});
  } else {
    draft.gp.pres = id;
  }
  dirty.gp = true;
  renderPick(); renderDuel();
  const saving=persistPronoDraft();
  if (opponent) {
    setPronoStep('');
    keep(guideKey(), 'paused');
    renderGPBtn();
    queuePronoSave('gp');
    go('accueil');
    toast('Finalistes sauvegardés · tu peux compléter ton Top 5 quand tu veux.');
  } else setPronoStep('opponent');
  renderPick();
  await saving;
};
$('#choose-finalists').onclick = () => { if (isOpen('gp') && !store.readOnly) setPronoStep('president'); };
$('#first-president').onchange = () => $('#first-president-form').requestSubmit();
$('#first-pronos-back').onclick = () => setPronoStep('president');
$('#first-pronos-later').onclick = () => {
  pauseFirstPronos();
  go('accueil');
};

/* ---- Grand Prono ---- */
const gp = () => draft.gp;
function photoExplanation() {
  return 'Ton prono présidentiel est photographié chaque lundi : plus tôt = plus de points. Il te reste ' + potentialRemaining(mine(), now()) + ' % du potentiel maximal, photos déjà prises comprises.';
}
function renderPhoto() {
  const el = $('#photo'), dl = deadline('gp');
  $('#rules-photo-explanation').textContent = photoExplanation();
  el.hidden = isOpen('gp');
  const deadlineLabel = $('#dl3');
  deadlineLabel.textContent = isOpen('gp') ? 'Modifiable jusqu’au ' + dateFr(D.LOCKGP, {day:'numeric',month:'long'}) + ' · 23 h 59' : dl.txt;
  deadlineLabel.classList.toggle('hot', dl.hot);
  if (!isOpen('gp')) { el.innerHTML = '<p class="okbar">Pronostic clos.</p>'; return; }
  el.textContent = '';
}
const finalists = () => gp().top.slice(0, 2).filter(choice => choice.id);
function politicalBand(name) {
  const profile = politicalProfile(name);
  return profile ? profile.position + 3 : politicalBands.length - 1;
}
// Ordre de présentation uniquement : les indices de l'axe de la jauge restent stables.
const politicalMenuBands = [politicalBands.length - 1, ...politicalBands.slice(0, -1).map((_, band) => band)];

function renderPick() {
  const locked = !isOpen('gp'), top = gp().top;
  $('#pick').innerHTML = top.map((choice, index) => {
    const rank = index === 0 ? '1er' : (index + 1) + 'e';
    const options = politicalMenuBands.map(band => {
      const [label] = politicalBands[band];
      const candidates = C.filter(c => politicalBand(c.p + ' ' + c.n) === band)
        .sort((a, b) => a.n.localeCompare(b.n, 'fr'));
      return candidates.length ? `<optgroup label="${esc(label)}">` + candidates.map(candidate =>
        `<option value="${candidate.id}" ${choice.id === candidate.id ? 'selected' : ''} ${gp().top.some((other, otherIndex) => otherIndex !== index && other.id === candidate.id) ? 'disabled' : ''}>${esc(candidateOptionLabel(candidate))}</option>`
      ).join('') + '</optgroup>' : '';
    }).join('');
    const selected = by[choice.id];
    const band = selected ? politicalBand(selected.p + ' ' + selected.n) : null;
    const color = selected?.id === 'lepen' ? selected.col : band == null ? 'var(--line)' : politicalBands[band][1];
    return `<div class="top-position round-position">
      <span class="round-rank">${rank}</span>
      <select data-rank="${index}" aria-label="${rank} au premier tour" style="--choice-color:${color}" ${locked ? 'disabled' : ''}><option value="" ${choice.id ? 'disabled' : ''}>Choisir un candidat</option>${options}</select>
      <div class="rank-moves"><button type="button" class="linkbtn" data-move-rank="${index}" data-step="-1" aria-label="Monter le candidat du rang ${index+1}" ${locked || index === 0 || !choice.id ? 'disabled' : ''}>↑</button><button type="button" class="linkbtn" data-move-rank="${index}" data-step="1" aria-label="Descendre le candidat du rang ${index+1}" ${locked || index === 4 || !choice.id ? 'disabled' : ''}>↓</button></div>
    </div>`;
  }).join('');
}
function changedTop() {
  gp().top = orderedBallot(gp().top);
  dirty.gp = true;
  renderPick(); renderDuel(); renderGPBtn();
  queuePronoSave('gp');
}
$('#pick').addEventListener('change', event => {
  const select = event.target.closest('select[data-rank]');
  if (!select || !isOpen('gp') || store.readOnly) return;
  const index = Number(select.dataset.rank), id = select.value;
  if (!by[id] || gp().top.some((t,i)=>i !== index && t.id === id)) { select.value = gp().top[index].id; return; }
  gp().top[index].id = id;
  changedTop();
  $('#pick select[data-rank="' + index + '"]').focus({preventScroll:true});
});
$('#pick').addEventListener('click', event => {
  const button = event.target.closest('[data-move-rank]');
  if (!button || button.disabled || !isOpen('gp') || store.readOnly) return;
  const index=Number(button.dataset.moveRank), next=index+Number(button.dataset.step);
  if (next < 0 || next > 4) return;
  [gp().top[index],gp().top[next]]=[gp().top[next],gp().top[index]];
  changedTop();
  $('#pick select[data-rank="' + next + '"]').focus({preventScroll:true});
});
function renderDuel() {
  const el = $('#duel'), g = gp();
  const pair = finalists();
  $('#choose-finalists').hidden = !isOpen('gp');
  $('#choose-finalists').textContent = pair.length === 2 ? 'Changer mes finalistes' : 'Choisir mes finalistes';
  if (by[g.pres] && !pair.some(t => t.id === g.pres)) {
    el.innerHTML = '<p class="help">Place ' + esc(by[g.pres].p + ' ' + by[g.pres].n) + ' parmi tes deux finalistes, ou change ton président.</p>';
    renderCoh(); return;
  }
  if (pair.length < 2) { el.innerHTML = '<p class="help">Choisis ton président puis son adversaire.</p>'; renderCoh(); return; }
  const [a, b] = pair.map(t => t.id), inF = g.pres === a || g.pres === b;
  const w = inF ? g.pres : null;
  // Display the chosen winner first without reordering the saved first-round top five.
  const ordered = w ? [pair.find(t => t.id === w), pair.find(t => t.id !== w)] : pair;
  const fin = t => {
    const winner = t.id === w, fullName = by[t.id].p + ' ' + by[t.id].n;
    const score = winner
      ? `<label class="final-score winner-score"><span class="visually-hidden">Score de ${esc(fullName)} au second tour</span><input type="number" id="win" min="50" max="80" step="any" inputmode="decimal" value="${Number.isFinite(g.win) ? g.win : ''}" ${isOpen('gp') ? '' : 'disabled'}><span>%</span></label>`
      : w ? `<p class="final-score"><output id="losing-score">${Number.isFinite(g.win) ? fmt(100 - g.win) : '—'}</output><span>%</span></p>` : '';
    return `<div class="finalist-card${winner ? ' is-winner' : ''}"><button type="button" class="fin${winner ? ' win' : ''}" data-id="${t.id}" aria-label="Choisir ${esc(fullName)} comme gagnant" aria-pressed="${winner}" ${isOpen('gp') ? '' : 'disabled'}>${w ? '<span class="finalist-role">' + (winner ? 'Gagnant' : 'Perdant') + '</span>' : ''}${av(by[t.id], winner ? 112 : 68)}<b>${esc(fullName)}</b></button>${score}</div>`;
  };
  el.innerHTML = `<div class="duel${w ? ' has-winner' : ''}">${ordered.map(fin).join('')}</div>` +
    (w ? `<label class="duel-slider" for="win-range"><span>Score de ${esc(by[w].p + ' ' + by[w].n)}</span><input type="range" id="win-range" min="50" max="80" step="0.1" value="${Number.isFinite(g.win) ? g.win : 52}" ${isOpen('gp') ? '' : 'disabled'}></label>` : '<p class="help">Touche ton vainqueur pour saisir son score.</p>');
  renderCoh();
}
function renderCoh() {
  const g = gp(), el = $('#coh'), ref = draft.l2, lab = 'ton prono des 500 parrainages';
  const out = ref.length ? [g.pres, ...g.top.map(t => t.id)].filter((id, i, a) => id && a.indexOf(id) === i && !ref.includes(id)) : [];
  el.hidden = !out.length;
  if (out.length) el.textContent = `Attention : ${out.map(id => by[id].n).join(', ')} ${out.length > 1 ? 'ne sont pas' : 'n’est pas'} dans ${lab}. C’est permis, mais pas très cohérent.`;
}
$('#duel').addEventListener('click', e => {
  const button = e.target.closest('.fin');
  if (!button || !isOpen('gp')) return;
  gp().pres = button.dataset.id;
  dirty.gp = true;
  snd.pick(AXIS(gp().pres), true);
  renderPronoGuide();
  renderDuel(); renderGPBtn();
  queuePronoSave('gp');
  $('#win')?.focus({ preventScroll: true });
});
$('#duel').addEventListener('input', e => {
  if (!['win','win-range'].includes(e.target.id) || !isOpen('gp')) return;
  gp().win = e.target.valueAsNumber;
  if (e.target.id === 'win-range') $('#win').value = gp().win;
  else if (Number.isFinite(gp().win)) $('#win-range').value = gp().win;
  $('#losing-score').textContent = Number.isFinite(gp().win) ? fmt(100 - gp().win) : '—';
  dirty.gp = true;
  renderGPBtn();
  queuePronoSave('gp');
});
let pendingDraft = null, savingDraft = null, scheduledDraft = '';
function saveDraftProgress() {
  if (!store?.secureLaunch || store.readOnly || !dirty.gp || !by[draft.gp.pres]) return;
  const value=clone(draft.gp), base=JSON.stringify(S.current(mine())) || 'null', pid=ME.pid, source=store;
  const fingerprint=JSON.stringify([pid,base,value]);
  if (fingerprint === scheduledDraft) return savingDraft;
  scheduledDraft=fingerprint; pendingDraft={value,base,pid,source,fingerprint};
  savingDraft ||= (async()=>{
    while(pendingDraft) {
      const task=pendingDraft; pendingDraft=null;
      if (store!==task.source || ME?.pid!==task.pid) continue;
      try {
        await task.source.savePronoDraft(task.value,task.base,task.pid);
        if (ME?.pid===task.pid && dirty.gp && !completePrediction(draft.gp,by) && scheduledDraft===task.fingerprint)
          $('#gp-draft-status').textContent=completePrediction(draft.gp,by) ? 'Enregistrement…' : 'Choix sauvegardés · Top 5 à compléter.';
      } catch {
        if (ME?.pid===task.pid && dirty.gp && !completePrediction(draft.gp,by)) $('#gp-draft-status').textContent='Sauvegardé sur cet appareil · connexion à réessayer';
        if (scheduledDraft===task.fingerprint) scheduledDraft='';
      }
    }
  })().finally(()=>{savingDraft=null;});
  return savingDraft;
}
function persistPronoDraft() {
  if (!ME) return;
  try {
    const key = 'pdm-gp-draft-' + ME.pid;
    if (dirty.gp) localStorage.setItem(key, JSON.stringify({ base: JSON.stringify(S.current(mine())), value: draft.gp, at:Date.now() }));
    else localStorage.removeItem(key);
    if (dirty.gp && !completePrediction(draft.gp,by)) $('#gp-draft-status').textContent = 'Brouillon sur cet appareil · prono à compléter.';
  } catch { $('#gp-draft-status').textContent = 'Brouillon non sauvegardé sur cet appareil. Enregistre ton prono avant de quitter.'; }
  return saveDraftProgress();
}
window.addEventListener('pagehide', persistPronoDraft);
function renderGPBtn() {
  persistPronoDraft();
  renderSaveState('gp');
}
$('#saveGP').onclick = () => { queuePronoSave('gp'); pronoSavers.gp.flush(); };

const saveState = {gp:'',l2:''};
const pronoSavers = Object.fromEntries(['gp','l2'].map(key => [key, latestSaver({
  current: task => task.source === store && task.pid === ME?.pid,
  write: task => {
    if (!isOpen(key) || task.source.readOnly) throw new Error('Ce prono est clos ou la connexion est indisponible.');
    return key === 'gp' ? task.source.save({}, task.value) : task.source.save({l2:task.value,l2at:now()});
  },
  saved: task => {
    const record = ALL.pronos[task.pid] ||= {};
    if (key === 'gp') (record.weeks ||= {})[S.clampWeek(S.weekOf(now()))] = task.value;
    else record.l2 = task.value;
    const unchanged = JSON.stringify(key === 'gp' ? draft.gp : draft.l2) === task.fingerprint;
    dirty[key] = !unchanged;
    saveState[key] = unchanged ? 'saved' : (key === 'gp' && !completePrediction(draft.gp,by) || key === 'l2' && !draft.l2.length) ? 'draft' : 'pending';
    if (key === 'gp') { scheduledDraft=''; persistPronoDraft(); }
    else persistL2Draft();
    renderSaveState(key);
    if (key === 'gp' && guidedStep === 'top') renderPronoGuide();
    saveStartup(); renderHomeDashboard(); players.refresh();
  },
  failed: (task, error) => {
    saveState[key] = 'error';
    renderSaveState(key, error.message);
  }
})]));
function persistL2Draft() {
  if (!ME) return;
  try {
    const key='pdm-l2-draft-' + ME.pid;
    if (dirty.l2) localStorage.setItem(key,JSON.stringify({base:JSON.stringify(mine().l2 || []),value:draft.l2}));
    else localStorage.removeItem(key);
  } catch {}
}
function renderSaveState(key, error) {
  const status=$(key === 'gp' ? '#gp-draft-status' : '#l2-draft-status');
  const button=$(key === 'gp' ? '#saveGP' : '#save2');
  button.hidden = saveState[key] !== 'error' || !isOpen(key);
  button.textContent = 'Réessayer l’enregistrement';
  status.textContent = saveState[key] === 'error' ? (error || 'Enregistrement impossible. Tes choix restent sur cet appareil.')
    : saveState[key] === 'pending' ? 'Enregistrement…'
    : !dirty[key] && done(key) ? 'Enregistré ✓'
    : key === 'gp' && dirty.gp ? (by[draft.gp.pres] && !draft.gp.top.slice(0,2).some(t=>t.id===draft.gp.pres)
      ? 'Brouillon · place ton président parmi les deux premiers ou change ton président.'
      : 'Brouillon sur cet appareil · complète les cinq rangs et la finale.')
    : key === 'l2' && dirty.l2 ? 'Choisis au moins un candidat pour enregistrer.' : '';
}
function queuePronoSave(key) {
  if (!ME || !store || store.readOnly || !dirty[key] || !isOpen(key)) return;
  const valid = key === 'gp' ? completePrediction(draft.gp,by) : draft.l2.length > 0;
  if (!valid) { pronoSavers[key].cancel(); saveState[key]='draft'; renderSaveState(key); return; }
  const value=clone(key === 'gp' ? draft.gp : draft.l2);
  saveState[key]='pending'; renderSaveState(key);
  pronoSavers[key].schedule({source:store,pid:ME.pid,value,fingerprint:JSON.stringify(value)});
}
/* ===================== TEAM DE RÊVE ===================== */
const excludedFromTeam = new Set(['Delphine Batho', 'Karim Bouamrane', 'Olivier Becht']);
const teamCandidates = C.filter(c => !excludedFromTeam.has(c.p + ' ' + c.n));
const lastName = n => n.replace(/^(\S+\s)+?(?=(de |Le |La )?\S+$)/, '');
const GROUPS_HTML = D.PEOPLE_GROUPS.map(([g, l]) => `<optgroup label="${esc(g)}">${l.filter(n => !excludedFromTeam.has(n)).sort((a, b) => lastName(a).localeCompare(lastName(b), 'fr')).map(n => `<option>${esc(n)}</option>`).join('')}</optgroup>`).join('');
const OPTS = '<option value="">Choisir…</option>' + GROUPS_HTML + '<option value="__autre">Autre…</option>';
const OPTS_PM = '<option value="">Choisir…</option>' + GROUPS_HTML;
const OPTS_COEUR = '<option value="">Choisir…</option>' + [['De gauche à droite', teamCandidates.filter(c => !c.off)], ['Hors axe gauche-droite', teamCandidates.filter(c => c.off)]]
  .map(([g, l]) => `<optgroup label="${g}">${l.map(c => `<option>${esc(c.p + ' ' + c.n)}</option>`).join('')}</optgroup>`).join('');
const selHTML = (k, label, opts = OPTS) => `<div class="sel" data-k="${esc(k)}"><span class="team-selection-portrait">${personPortrait('', 'team-avatar')}</span><div class="team-selection-fields"><button class="pick-person" type="button" aria-haspopup="dialog" aria-label="${esc(label)}"><span class="person-name">+ Choisir</span></button><select hidden aria-label="${esc(label)}">${opts}</select><input type="text" placeholder="Tape le nom" maxlength="40" autocomplete="off" aria-label="${esc(label)}, autre nom"></div><span class="team-saved" role="img" aria-label="Poste enregistré" title="Enregistré" hidden>✓</span></div>`;
$('#t-pm').innerHTML = selHTML('pm', 'Premier ministre', OPTS_PM);
$('#t-coeur').innerHTML = selHTML('coeur', 'Président', OPTS_COEUR);
$('#mins').innerHTML = D.POSTES.map(p => `<div class="minrow"><span>${esc(p)}</span>${selHTML('min:' + p, p)}</div>`).join('');
$('#t-jn').innerHTML = selHTML('jn', 'Nommé au ministère joker');
const picker = $('#person-picker'), search = $('#person-search'), optionsList = $('#person-options'), familyFilter = $('#person-family');
let pickerField;
function renderNames() {
  const select = pickerField.querySelector('select');
  const term = personKey(search.value);
  const names = [...select.options].filter(option => option.value && option.value !== '__autre');
  const matches = names.filter(option => {
    const band = politicalBand(option.value), candidate = by[byName[option.value]];
    const text = option.text + ' ' + politicalBands[band][0] + ' ' + (option.parentElement.label || '') + ' ' + (candidate?.party || '');
    return (familyFilter.value === '' || Number(familyFilter.value) === band) && personKey(text).includes(term);
  }).sort((a, b) => lastName(a.text).localeCompare(lastName(b.text), 'fr') || a.text.localeCompare(b.text, 'fr'));
  const sections = politicalMenuBands.map(band => {
    const [label, color] = politicalBands[band];
    const rows = matches.filter(option => politicalBand(option.value) === band);
    if (!rows.length) return '';
    return `<section class="person-family" style="--family-color:${color}"><h3>${esc(label)}</h3>` + rows.map(option => {
      return `<button type="button" data-choice="${esc(option.value)}">${personPortrait(option.value, 'picker-avatar')}<span><strong>${esc(option.text)}</strong></span></button>`;
    }).join('') + '</section>';
  }).join('');
  const actions = [];
  if (select.querySelector('option[value="__autre"]')) actions.push('<button type="button" data-choice="__autre">Saisir un autre nom…</button>');
  if (!term) actions.push('<button type="button" data-choice="">Libérer le poste</button>');
  optionsList.innerHTML = (sections || '<p role="status">Aucun nom trouvé.</p>') +
    '<div class="picker-actions">' + actions.join('') + '</div>' +
    '<details class="portrait-credits" hidden><summary>Crédits des photos</summary><ul></ul></details>';
  optionsList.scrollTop = 0;
  hydratePersonPortraits(optionsList);
}
$('#v-team').addEventListener('click', event => {
  const button = event.target.closest('.pick-person');
  if (!button) return;
  pickerField = button.closest('.sel');
  $('#picker-title').textContent = pickerField.querySelector('select').getAttribute('aria-label');
  const available = new Set([...pickerField.querySelector('select').options]
    .filter(option => option.value && option.value !== '__autre').map(option => politicalBand(option.value)));
  familyFilter.innerHTML = '<option value="">Toutes les familles</option>' + politicalMenuBands.map(band =>
    available.has(band) ? `<option value="${band}">${esc(politicalBands[band][0])}</option>` : '').join('');
  familyFilter.value = '';
  search.value = ''; renderNames(); picker.showModal(); hydratePersonPortraits(optionsList); $('#picker-title').focus({ preventScroll:true });
});
search.oninput = renderNames;
familyFilter.onchange = renderNames;
optionsList.onclick = event => {
  const option = event.target.closest('[data-choice]');
  if (!option) return;
  const select = pickerField.querySelector('select');
  select.value = option.dataset.choice;
  picker.close();
  select.dispatchEvent(new Event('change', { bubbles:true }));
  renderSelectionControl(pickerField);
};
function getT(k) { return ['pm', 'jn', 'coeur'].includes(k) ? draft.team[k] || '' : (draft.team.min || {})[k.slice(4)] || ''; }
function setT(k, v) { if (['pm', 'jn', 'coeur'].includes(k)) draft.team[k] = v; else { draft.team.min = draft.team.min || {}; draft.team.min[k.slice(4)] = v; } dirty.team = true; }
function renderTeam() {
  $$('#v-team .sel').forEach(d => {
    const v = getT(d.dataset.k), s = d.querySelector('select'), i = d.querySelector('input');
    if (!v) { s.value = ''; i.value = ''; d.classList.remove('other'); }
    else if ([...s.options].some(o => o.value === v)) { s.value = v; i.value = ''; d.classList.remove('other'); }
    else if ([...s.options].some(o => o.value === '__autre')) { s.value = '__autre'; i.value = v; d.classList.add('other'); }
    else { s.add(new Option(v, v)); s.value = v; d.classList.remove('other'); }
  });
  $('#t-jl').value = draft.team.jl || '';
  renderPublish();
}
let teamSync = Promise.resolve();

// Legacy pending data was already submitted by the previous interface. The
// editable draft has its own key and never participates in background writes.
function syncExistingTeam() {
  if (!ME || !store?.groups) return Promise.resolve(true);
  const pid = ME.pid, key = teamKey(), source = store;
  teamSync = teamSync.catch(() => {}).then(async () => {
    if (ME?.pid !== pid || store !== source) return;
    const value = await source.groups.syncSharedTeam(readTeam(), !teamNeedsSync());
    if (ME?.pid !== pid || store !== source) return;
    const edited = !sameTeam(draft.team, publishedTeam);
    publishedTeam = normalizeTeam(value);
    (ALL.pronos[pid] ||= {}).team = value;
    if (!edited) draft.team = normalizeTeam(value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
      localStorage.removeItem(key + '-pending');
    } catch {}
    saveStartup(); renderTeam();
  });
  return teamSync.then(() => true, () => false);
}

const teamCount = () => countTeamRoles(draft.team);
function renderTeamGauge() {
  const position = teamPosition(draft.team);
  const canvas = $('#team-gauge-canvas');
  canvas.hidden = !position.filled;
  $('#team-gauge-empty').hidden = Boolean(position.filled);
  if (!position.filled) return;
  canvas.height = gaugeHeight(position);
  canvas.setAttribute('aria-label', 'Polarité politique : ' + position.label);
  drawTeamGauge(canvas.getContext('2d'), 0, 0, canvas.width, position);
}
function renderPublish() {
  renderTeamGauge();
  renderTeamPortraits();
  const n = teamCount(), ok = n === TEAM_ROLE_COUNT, b = $('#teamShare');
  b.disabled = !ok; b.classList.toggle('off', !ok);
  for (const field of $$('#v-team .sel, #t-jl')) field.inert = teamBusy || Boolean(store?.readOnly);
  const edited = !sameTeam(draft.team, publishedTeam);
  b.disabled = !ok || edited || teamBusy;
  b.textContent = 'Voir / partager l’affiche';
  const validate = $('#team-validate');
  validate.disabled = teamBusy || store?.readOnly || (!edited && !hasTeam(draft.team));
  validate.textContent = teamBusy ? 'Validation…' : edited || !hasTeam(publishedTeam) ? 'Publier mon gouve' : 'Gouve publié ✓';
  $('#team-state').textContent = n + '/' + TEAM_ROLE_COUNT + ' postes';
  const state = $('#team-publication-state');
  state.textContent = teamBusy ? 'Publication…' : dirty.team ? 'À sauvegarder' : edited || !hasTeam(publishedTeam) ? 'Pas encore publié' : 'Publié';
  $('.team-executive-warning').hidden = !hasTeam(publishedTeam) || sameLeaders(draft.team, publishedTeam);
  state.dataset.state = edited || !hasTeam(publishedTeam) ? 'draft' : 'published';
  $('#pubHelp').textContent = edited ? (ok ? 'Valide tes changements pour voir l’affiche.' : 'Affiche disponible après validation des 13 postes.') : ok ? 'Votes ouverts' : 'Votes dès 10 postes validés · affiche à 13/13.';
}
function renderSelectionControl(field) {
  const key = field.dataset.k, name = getT(key), button = field.querySelector('.pick-person');
  const savedName = ['coeur', 'pm', 'jn'].includes(key) ? publishedTeam[key] : publishedTeam.min?.[key.slice(4)];
  button.querySelector('.person-name').textContent = field.classList.contains('other') ? 'Choisir dans la liste' : name || '+ Choisir';
  button.classList.toggle('is-empty', !name);
  button.setAttribute('aria-label', field.querySelector('select').getAttribute('aria-label') + ' · ' + (name ? name + ' · Changer' : 'Choisir'));
  field.querySelector('.team-saved').hidden = !name || name !== savedName || (key === 'jn' && draft.team.jl !== publishedTeam.jl);
}
function renderTeamPortraits() {
  for (const field of $$('#v-team .sel')) {
    const name = getT(field.dataset.k);
    const preview = field.querySelector('.team-selection-portrait');
    renderSelectionControl(field);
    if (preview.dataset.name !== name) {
      preview.dataset.name = name;
      preview.innerHTML = personPortrait(name, 'team-avatar');
    }
  }
  if ($('#v-team').classList.contains('on')) hydratePersonPortraits($('#v-team'));
}
$('#v-team').addEventListener('change', e => {
  const d = e.target.closest('.sel'); if (!d || e.target.tagName !== 'SELECT') return;
  const v = e.target.value;
  if (v === '__autre') { d.classList.add('other'); const i = d.querySelector('input'); setT(d.dataset.k, i.value.trim()); i.focus(); }
  else { d.classList.remove('other'); setT(d.dataset.k, v); if (v) snd.pick(v in byName ? AXIS(byName[v]) : null); }
  saveTeam(); renderPublish();
});
$('#v-team').addEventListener('input', e => {
  if (e.target.id === 't-jl') { draft.team.jl = e.target.value; dirty.team = true; saveTeam(); renderPublish(); return; }
  const d = e.target.closest('.sel'); if (d && e.target.tagName === 'INPUT') { setT(d.dataset.k, e.target.value.trim()); saveTeam(); renderPublish(); }
});
window.addEventListener('online', syncExistingTeam);
function saveTeam() {
  teamRevision++;
  try {
    localStorage.setItem(teamKey() + '-draft', JSON.stringify(draft.team));
    dirty.team = false;
    $('#team-save-status').textContent = '';
  } catch {
    dirty.team = true;
    $('#team-save-status').textContent = 'Stockage local indisponible. Valide avant de quitter.';
  }
}
const validationMessage = 'Gouve publié ✓';
const confirmTeam = $('#team-confirm');
let pendingConfirmation;
function confirmReset(points) {
  $('#team-warning').textContent = 'Changer de président ou de Premier ministre remettra ' +
    (points == null ? 'tes pouces' : 'tes ' + points + ' 👍') + ' à zéro. Les joueurs pourront voter à nouveau.';
  confirmTeam.returnValue = '';
  confirmTeam.showModal();
  return new Promise(resolve => { pendingConfirmation = resolve; });
}
confirmTeam.addEventListener('close', () => {
  pendingConfirmation?.(confirmTeam.returnValue === 'publish');
  pendingConfirmation = null;
});
$('#team-validate').onclick = () => withMe(async () => {
  if (teamBusy) return;
  teamBusy = true;
  const pid = ME.pid, key = teamKey(), revision = teamRevision;
  const value = normalizeTeam(draft.team), base = normalizeTeam(publishedTeam), source = store;
  renderPublish();
  try {
    await teamSync.catch(() => {});
    if (ME?.pid !== pid || store !== source || revision !== teamRevision) return;
    if (hasTeam(base) && !sameLeaders(base, value)) {
      const points = source.mode === 'local' ? 0 : await source.groups.receivedThumbs(pid, base);
      if (!await confirmReset(points)) {
        if (ME?.pid === pid && revision === teamRevision) {
          draft.team = normalizeTeam(base);
          try { localStorage.removeItem(key + '-draft'); } catch {}
          $('#team-save-status').textContent = 'Ton gouve actuel est conservé.';
          renderTeam();
        }
        return;
      }
    }
    if (ME?.pid !== pid || store !== source || revision !== teamRevision) return;
    const saved = hasTeam(value) ? value : null;
    if (source.groups) await source.groups.syncSharedTeam(saved, false, base);
    else await source.saveTeam(saved);
    if (ME?.pid !== pid || store !== source) return;
    publishedTeam = normalizeTeam(saved);
    (ALL.pronos[pid] ||= {}).team = saved;
    try {
      localStorage.setItem(key, JSON.stringify(saved));
      localStorage.removeItem(key + '-pending');
      if (revision === teamRevision) localStorage.removeItem(key + '-draft');
    } catch {}
    saveStartup(); players.refresh();
    $('#team-save-status').textContent = revision === teamRevision ? (saved ? validationMessage : 'Gouve retiré. Tu peux composer un nouveau gouvernement.') : 'Composition publiée. Tes nouveaux changements sont en brouillon.';
    $('#pubHelp').focus({ preventScroll: true }); toast('Gouve validé ✓');
  } catch (error) {
    $('#team-save-status').textContent = error.code === 'permission-denied' && !sameLeaders(base, value)
      ? 'Le changement de président ou de Premier ministre attend l’activation de la règle de vote. Ton gouve publié et ton brouillon sont conservés.'
      : 'Publication impossible. Ton brouillon reste sur cet appareil.';
    throw error;
  } finally { teamBusy = false; renderPublish(); }
});

const teamImageDialog = $('#team-image-dialog');
const teamImagePreview = $('#team-image-preview');
const teamImageShare = $('#team-image-share');
const teamImageDownload = $('#team-image-download');
let teamImageUrl, teamImageFile;

teamImageDialog.addEventListener('close', () => {
  URL.revokeObjectURL(teamImageUrl);
  teamImagePreview.removeAttribute('src');
  teamImageDownload.removeAttribute('href');
  teamImageFile = null;
});

teamImageShare.onclick = async () => {
  if (!teamImageFile) return;
  try {
    await navigator.share({
      files: [teamImageFile], title: 'Mon gouve',
      text: 'Mon gouve de rêve, et toi ? ' + location.origin + location.pathname
    });
  } catch (error) {
    if (error.name !== 'AbortError') toast('Partage impossible. Tu peux télécharger l’image.');
  }
};

$('#teamShare').onclick = async event => {
  if (teamCount() < TEAM_ROLE_COUNT) { snd.error(); toast('Complète d’abord ton gouvernement'); return; }
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (!sameTeam(draft.team, publishedTeam)) return;
    snd.logo();
    const blob = await drawTeam();
    if (!blob) throw new Error('Image indisponible');
    teamImageFile = new File([blob], 'mon-gouvernement.png', { type: 'image/png' });
    teamImageUrl = URL.createObjectURL(blob);
    teamImagePreview.src = teamImageUrl;
    teamImagePreview.alt = castingTitle(ME?.pseudo) + ' · gouvernement et polarité politique';
    teamImageDialog.setAttribute('aria-label', castingTitle(ME?.pseudo));
    teamImageDownload.href = teamImageUrl;
    teamImageShare.hidden = !(navigator.share && navigator.canShare?.({ files: [teamImageFile] }));
    teamImageDialog.showModal();
  } catch {
    toast('Impossible d’afficher l’image. Réessaie.');
  } finally {
    renderPublish();
  }
};
function drawTeam(t = draft.team, pseudo = ME?.pseudo || '') {
  return drawTeamPoster(t, pseudo);
}

/* ===================== SONDAGES ===================== */
const AVG = {}; D.SER.forEach((id, k) => AVG[id] = D.MO.map(m => { const v = D.P.filter(p => p[0].startsWith(m) && p[k + 2] != null).map(p => p[k + 2]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }));
const onS = new Set(D.SER);
let svg, tip, G = null;
function initPolls() {
  svg = $('#chart'); tip = $('#tip');
  $('#lchips').innerHTML = D.SER.map(id => `<button class="lchip" data-id="${id}" aria-pressed="true"><i style="--c:var(${D.CV[id]})"></i>${by[id].n}</button>`).join('');
  $('#lchips').addEventListener('click', e => { const b = e.target.closest('.lchip'); if (!b) return; const id = b.dataset.id; if (onS.has(id)) { if (onS.size > 1) onS.delete(id); } else onS.add(id); b.setAttribute('aria-pressed', onS.has(id)); draw(); });
  new ResizeObserver(draw).observe($('#fig'));
  $('#gHero').closest('details').addEventListener('toggle', event => {
    if (event.currentTarget.open) renderHero();
  });
  svg.addEventListener('pointermove', e => {
    if (!G) return; const r = svg.getBoundingClientRect(), px = e.clientX - r.left;
    const i = Math.max(0, Math.min(4, Math.round((px - G.m.l) / G.stepX))), cx = G.x(i), cr = $('#cross'); cr.setAttribute('x1', cx); cr.setAttribute('x2', cx);
    const rows = D.SER.filter(id => onS.has(id) && AVG[id][i] != null).sort((a, b) => AVG[b][i] - AVG[a][i]);
    tip.innerHTML = `<b>${['Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre (provisoire)'][i]}</b>` + rows.map(id => `<div><span>${by[id].n}</span><span>${fmt(AVG[id][i])} %</span></div>`).join('');
    tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.min(G.W - tw - 4, Math.max(4, cx + (cx > G.W / 2 ? -tw - 12 : 12))) + 'px';
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; const cr = $('#cross'); if (cr) { cr.setAttribute('x1', -9); cr.setAttribute('x2', -9); } });
  $('#tbl').innerHTML = '<tr><th>Candidat</th>' + D.ML.map(l => `<th>${l}</th>`).join('') + '</tr>' + D.SER.map(id => `<tr><td>${by[id].n}</td>${AVG[id].map(v => `<td>${v == null ? '–' : fmt(Math.round(v * 10) / 10)}</td>`).join('')}</tr>`).join('') + `<tr><td>Nb de sondages</td>${D.MO.map(m => `<td>${D.P.filter(p => p[0].startsWith(m)).length}</td>`).join('')}</tr>`;
  const notice = url => url ? ` · <a href="${esc(url)}">Notice</a>` : '';
  $('#novlist').innerHTML = D.NOV.map(([a, b, c, url]) => `<div class="poll"><b>${esc(a)}</b>, ${esc(b)}<p>${esc(c)} (en %)${notice(url)}</p></div>`).join('');
  $('#duel-select').innerHTML = D.DUELS.map(([a,,b], index) => `<option value="${index}">${esc(by[a].n + ' / ' + by[b].n)}</option>`).join('');
  $('#duel-select').onchange = renderPollDuel;
  renderPollDuel();
  $('#pollUpdateDate').textContent = 'Données vérifiées le ' + dateFr(D.POLL_UPDATE_DATE, { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
}
function renderPollDuel() {
  const row = D.DUELS[Number($('#duel-select').value)];
  if (!row) { $('#duels').replaceChildren(); return; }
  const [a, value, b, source, url] = row;
  const person = (id, score) => `<button type="button" class="duel-person" data-fiche="${esc(id)}">${av(by[id], 36)}<span>${esc(by[id].p + ' ' + by[id].n)}</span><strong>${fmt(score)} %</strong></button>`;
  $('#duels').innerHTML = `<div class="db"><div class="poll-duel-people">${person(a,value)}${person(b,100-value)}</div><div class="sp" aria-hidden="true"><i style="width:${value}%;--c:${by[a].col}"></i><i style="width:${100-value}%;--c:${by[b].col}"></i></div><p class="fine">${esc(source)}${url ? ` · <a href="${esc(url)}">Notice</a>` : ''}</p></div>`;
}
let pollBoundaryTimer;
function schedulePollBoundary() {
  clearTimeout(pollBoundaryTimer);
  const next = D.BLACKOUT.flat().map(Number).filter(time => time > now()).sort((a,b) => a-b)[0];
  if (!next) return;
  pollBoundaryTimer = setTimeout(() => {
    if (currentView === 'sondages') { renderPollsOverview(); requestPollDraw(); }
    schedulePollBoundary();
  }, Math.min(next - now() + 20, 2147483647));
}
function requestPollDraw() { requestAnimationFrame(draw); }
function draw() {
  if (!svg || inBlackout()) return; const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
  const nar = W < 420, m = { l: 30, r: nar ? 124 : 150, t: 14, b: 28 }, stepX = (W - m.l - m.r) / (D.MO.length - 1);
  const x = i => m.l + i * stepX, y = v => m.t + (1 - v / 40) * (H - m.t - m.b);
  let g = ''; [0, 10, 20, 30, 40].forEach(t => g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`);
  D.ML.forEach((l, i) => g += `<text class="tick" x="${x(i)}" y="${H - 8}" text-anchor="middle">${l}</text>`);
  g += `<line id="cross" class="cross" x1="-9" x2="-9" y1="${m.t}" y2="${H - m.b}"/>`;
  const labs = [];
  D.SER.filter(id => onS.has(id)).forEach(id => {
    const st = `stroke:var(${D.CV[id]})`, pts = AVG[id].map((v, i) => v == null ? null : [x(i), y(v)]);
    let dd = '', f = true; for (let i = 0; i < 4; i++) { const p = pts[i]; if (!p) continue; dd += (f ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); f = false; }
    if (dd) g += `<path class="ln" d="${dd}" style="${st}"/>`;
    const pv = [3, 2, 1, 0].map(i => pts[i]).find(Boolean);
    if (pts[4] && pv) g += `<path class="ln dash" d="M${pv[0].toFixed(1)} ${pv[1].toFixed(1)}L${pts[4][0].toFixed(1)} ${pts[4][1].toFixed(1)}" style="${st}"/>`;
    pts.forEach(p => { if (p) g += `<circle class="dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" style="fill:var(${D.CV[id]})"/>`; });
    labs.push({ id, y: pts[4] ? pts[4][1] : pv[1], v: AVG[id][4] });
  });
  labs.sort((a,b)=>b.v-a.v); labs.splice(3);
  labs.sort((a, b) => a.y - b.y); for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 16) labs[i].y = labs[i - 1].y + 16;
  const over = labs.length ? labs[labs.length - 1].y - (H - m.b) : 0; if (over > 0) labs.forEach(L => L.y -= over);
  labs.forEach(L => { const nm = nar ? by[L.id].n.replace('Glucksmann', 'Glucks.').replace('Retailleau', 'Retail.').replace('Mélenchon', 'Mélench.') : by[L.id].n; g += `<text class="lab" x="${W - m.r + 10}" y="${(L.y + 4).toFixed(1)}">${nm} ${fmt(L.v)}</text>`; });
  svg.innerHTML = g; G = { x, stepX, m, W };
}

/* ===================== NAVIGATION ===================== */
const VIEWS = ['acces', 'accueil', 'profil', 'paris', 'team', 'classement', 'sondages'];
const TAB = { profil: 'accueil' };
let currentView = 'acces';

function show() {
  const requested = location.hash.slice(1);
  const hash = requested === 'joueurs' ? 'classement' : requested;
  const view = ME ? (VIEWS.includes(hash) && hash !== 'acces' ? hash : 'accueil') : 'acces';
  if (view === currentView) return;
  if (currentView === 'profil') account.closeProfile();
  if (currentView === 'paris' && view !== 'paris') pauseFirstPronos();
  currentView = view;
  VIEWS.forEach(name => $('#v-' + name).classList.toggle('on', name === view));
  $('.tabs').hidden = !ME;
  $$('.tabs a').forEach(tab => {
    const selected = tab.dataset.t === (TAB[view] || view);
    tab.classList.toggle('on', selected);
    if (selected) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  const heading = $('#v-' + view).querySelector('h1, h2');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  if (view === 'accueil') { renderHomeCalendar(); launch.labels(); }
  if (view === 'classement') renderPhoto();
  if (view === 'sondages') {
    renderPollsOverview();
    if ($('#gHero').closest('details').open) renderHero();
    requestPollDraw();
  }
  if (view === 'profil') account.openProfile(ME, Boolean(store.isAdmin?.()));
  if (view === 'team') { renderPublish(); if (sameTeam(draft.team, publishedTeam)) $('#team-save-status').textContent = ''; }
  if (view === 'accueil' || view === 'profil') portrait.render();
  if (ME) players.resume(view === 'classement');
  else players.pause();
}

function go(view, { replace = false } = {}) {
  if (location.hash !== '#' + view || replace) {
    history[replace ? 'replaceState' : 'pushState'](
      replace ? null : { gameFrom: currentView }, '', '#' + view
    );
  }
  show();
}

const entrySound = new Audio(new URL('../audio/bouchon2.wav', import.meta.url));
entrySound.preload = 'none';
function playEntrySound() {
  if (!snd.isOn()) return;
  entrySound.currentTime = 0;
  entrySound.play().catch(() => {});
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const back = event.target.closest('[data-back]');
  if (back) {
    event.preventDefault();
    if (history.state?.gameFrom && history.state.gameFrom !== 'acces') history.back();
    else go(back.hash.slice(1), { replace: true });
    return;
  }
  const link = event.target.closest('[data-go]');
  if (!link) return;
  event.preventDefault();
  if (link.hasAttribute('data-first-prono') && store.launchOpen) {
    startFirstPronos(null, false);
    return;
  }
  let [view, anchor] = link.dataset.go.split('#');
  if (anchor === 'weekly-pronos') view = 'accueil';
  if (link.dataset.t && view !== currentView) playEntrySound();
  go(view);
  if (view === 'classement' && ['tab-pronos', 'tab-gouves'].includes(anchor)) document.getElementById(anchor).click();
  if (view === 'sondages' && ['polls-podiums','pollsBody','polls-duels','polls-player-history'].includes(anchor)) {
    if (anchor === 'pollsBody') $('#pollsBody').open = true;
    if (anchor === 'polls-player-history') $('#polls-player-history').open = true;
    highlightPollAnchor(anchor);
    requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ block:'start' }));
  }
  if (view === 'accueil' && anchor === 'daily-quiz') {
    $('#daily-quiz').open=true;
    requestAnimationFrame(()=>$('#home-daily').scrollIntoView({block:'start'}));
  }
  if (view === 'accueil' && anchor === 'weekly-pronos') {
    $('#weekly-pronos').open = true;
    requestAnimationFrame(() => $('#weekly-pronos').scrollIntoView({block:'start'}));
  }
  if (view === 'paris' && ['st2', 'st3', 'top-five-title', 'finale-title', 'prono-rules'].includes(anchor)) {
    if (anchor === 'prono-rules') $('#prono-rules').open = true;
    highlightPronoAnchor(anchor === 'finale-title' ? 'st3' : anchor);
    requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ block:'start' }));
  }
});
window.addEventListener('popstate', show);
function highlightPronoAnchor(id) {
  for (const link of $$('[data-prono-anchor]')) {
    if (link.dataset.pronoAnchor === id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
const pronoSections = new IntersectionObserver(entries => {
  if (!$('#v-paris').classList.contains('on')) return;
  const section = entries.filter(entry => entry.isIntersecting).sort((a,b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
  if (section) highlightPronoAnchor(section.target.id);
}, { rootMargin:'-70px 0px -65% 0px', threshold:0 });
for (const id of ['st3','top-five-title','st2']) pronoSections.observe(document.getElementById(id));

function highlightPollAnchor(id) {
  for (const link of $$('[data-poll-anchor]')) {
    if (link.dataset.pollAnchor === id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
const pollSectionIds = ['polls-podiums','pollsBody','polls-duels'];
const pollSections = new IntersectionObserver(() => {
  if (currentView !== 'sondages') return;
  const sections = pollSectionIds.map(id => document.getElementById(id)).filter(section => !section.hidden);
  const section = sections.filter(section => section.getBoundingClientRect().top <= window.innerHeight * .6).at(-1) || sections[0];
  if (section) highlightPollAnchor(section.id);
}, {rootMargin:'-70px 0px -40% 0px', threshold:0});
for (const id of pollSectionIds) pollSections.observe(document.getElementById(id));

window.addEventListener('hashchange', show);
window.addEventListener('beforeunload', event => {
  if (dirty.team) { event.preventDefault(); event.returnValue = ''; }
});

async function withMe(action) {
  if (!ME) return;
  if (store.readOnly) { toast('Connexion nécessaire pour enregistrer.'); return; }
  try { await action(); } catch (error) { snd.error(); toast(error.message || 'Erreur'); }
}

function renderSnd() {
  const button = $('#sndBtn'), on = snd.isOn();
  $('#sound-state').textContent = on ? 'Son activé' : 'Son coupé';
  $('#sound-action').textContent = on ? 'Couper le son' : 'Activer le son';
  button.setAttribute('aria-checked', on);
}
$('#sndBtn').onclick = () => {
  if (!snd.toggle()) entrySound.pause();
  renderSnd();
};

function getParticipation() {
  const team = draft.team;
  return {
    pronos: Number(done('l2')) + 2 * Number(done('gp')),
    totalPronos: 3,
    team: countTeamRoles(team),
    startedTeam: hasTeam(team),
    totalTeam: TEAM_ROLE_COUNT
  };
}

const launch = launchView({
  guide:startFirstPronos,
  getStore:()=>store, getGame:()=>ME ? mine() : {}, preview:new URLSearchParams(location.search).get('beta')==='1',
  go:route=>{const [view,anchor]=route.split('#');go(view);if(anchor==='tab-pronos') $('#tab-pronos').click();},
  updated:async reload=>{if(reload){await refresh(true);launch.labels();}players.refresh();},notify:toast
});
const players = playersView($('#players-view'), {
  getGroup:launch.codeNow, getSavedScores: () => savedScores,
  onScores: values => { savedScores = { ...savedScores, ...values }; saveStartup(); },
  getWeeklyRounds: () => weeklyRounds,
  getStore: () => store, getOwnPortrait: () => portrait.value(), drawTeam, syncExistingTeam, notify: toast
});
const portrait = portraitView({ getPlayer: () => ME, getStore: () => store, onUpdate: players.updatePortrait });
const account = accountView({
  getStore: () => store,
  onAccountsChange() { players.pause(); players.resume(currentView === 'classement'); },
  getParticipation,
  notify: toast,
  async onJoin(player) {
    playEntrySound();
    players.pause();
    if (ME?.pid !== player.pid) { clearSession(); savedScores = { points: null, thumbs: null }; }
    ME = player;
    await refresh(true);
    loadDraft();
    renderAll();
    go('accueil', { replace: true });
    syncExistingTeam();
    await launch.connected(true);
    await refresh(true);launch.labels();
  },
  onLogout() {
    connection.cancel();
    players.pause();
    clearSession(undefined, true);
    savedScores = { points: null, thumbs: null };
    guidedStep = ''; renderPronoGuide();
    ME = null;
    launch.reset();
    portrait.render();
    ALL = { players: {}, pronos: {} };
    loadDraft();
    go('acces', { replace: true });
    showAccessPortrait();
    if (store.readOnly) connect();
  }
});

function renderAll() {
  renderSession(); renderSnd();
  renderHomeCalendar(); renderStages(); renderPhoto(); renderPick(); renderDuel(); renderGPBtn();
  renderTeam();
  if (currentView === 'profil') account.renderParticipation();
}

/* ===================== DÉMARRAGE ===================== */
function showAccessPortrait() {
  const image = $('.access-portrait');
  if (!image.getAttribute('src')) image.src = image.dataset.src;
}
function connectionStatus(message, retry = false) {
  $('#connection-notice').hidden = !message;
  $('#connection-message').textContent = message;
  $('#connection-retry').hidden = !retry;
}
const connection = sessionConnection({
  open: openStore,
  commit(ready, data) {
    const previous = ME?.pid;
    players.pause();
    store = ready;
    ME = ready.me();
    if (previous !== ME?.pid) {
      savedScores = { points: null, thumbs: null };
      clearSession();
    }
    ALL = data;
    connectionStatus('');
    renderSession();
    if (ME) {
      loadDraft(); renderAll(); saveStartup();
      if (previous !== ME.pid || currentView === 'acces') go('accueil', { replace: true });
      else {
        portrait.render();
        players.resume(currentView === 'classement');
        if (currentView === 'profil') account.openProfile(ME, Boolean(store.isAdmin?.()));
      }
      syncExistingTeam();
    } else {
      account.ready(true);
      go('acces', { replace: true });
      showAccessPortrait();
    }
    launch.connected().catch(e=>toast(e.message));
  },
  failed(error) {
    console.warn(error);
    connectionStatus(ME ? (navigator.onLine ? 'Actualisation indisponible · dernier état connu.' : 'Hors connexion · dernier état connu.') : 'Connexion indisponible pour le moment.', true);
    account.ready(true);
    renderSession();
  }
});
function connect() {
  if (!navigator.onLine) {
    connectionStatus(ME ? 'Hors connexion · dernier état connu.' : 'Connexion nécessaire pour entrer dans le jeu.', true);
    return Promise.resolve();
  }
  connectionStatus(ME ? 'Dernier état connu · actualisation…' : 'Connexion au jeu…');
  return connection.start();
}
$('#connection-retry').onclick = connect;
window.addEventListener('online', () => { if (store?.readOnly) connect(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && store?.readOnly && navigator.onLine) connect();
  else if (!document.hidden && ME && store?.launchOpen) { renderDaily(); launch.labels(); }
});
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !navigator.onLine || store?.mode!=='firebase' || store.readOnly) return;
  if (Object.values(dirty).some(Boolean) || (!ME && !$('#access-form').hidden)) return;
  if (await store.releaseHasChanged?.()) location.reload();
});
(async function start() {
  store = initialStore();
  ME = store.me();
  if (store.snapshot) {
    weeklyRounds = store.snapshot.rounds;
    savedScores = store.snapshot.scores;
  }
  if (ME) {
    ALL = await store.loadAll();
    loadDraft(); renderAll();
    go('accueil', { replace: true });
  } else {
    renderSession(); account.ready(); showAccessPortrait();launch.firstPaint();
  }
  // Start Firebase without making the first rendering wait for it.
  if (store.mode === 'firebase') connect();
  initFiches();
  window.addEventListener('fiche-error', () => toast('Fiches indisponibles pour le moment, réessaie dans un instant'));
  initPolls();
  $('#pollsBody').addEventListener('toggle', requestPollDraw);
  schedulePollBoundary();
  loadWeekly();
  setInterval(() => { if (!document.hidden) { renderWeekly(); loadWeekly(); } }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadWeekly(); if (currentView === 'sondages') { renderPollsOverview(); requestPollDraw(); } schedulePollBoundary(); } });
})();
