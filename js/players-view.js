import { mergeOwnRankingRow } from './live-own-ranking.js';
import { LOCK2, LOCKGP } from './data.js';
import { projectGouves } from './anonymous-gouves.js';
import { currentDay } from './daily-questions.js';
import { quizChampions } from './quiz-week.js';
import { weeklyTotal } from './weekly.js';
import { portraitSource } from './player-portrait.js';
import { showTeamComments } from './team-comments.js';
import { monthlyPhotos } from './history.js';
import { by, RESULTS, U1, U2 } from './data.js';
import { classement, current, orderedTop, LEVEL_RULES, TITRES } from './scoring.js';
import { COMMON_GROUP, GROUP_ADMIN, STAGES, visibleGameData } from './groups.js';
import { normalizeTeam, hasTeam, sameTeam, canReceiveVotes, countTeamRoles, TEAM_ROLE_COUNT } from './team-state.js';
import { teamVoteScores } from './team-votes.js';
import { createVotingOrder, unvotedGovernments, nextUnvotedGovernment } from './voting-order.js';
import { firstRoundForecast, closedForecastWeeks, forecastPhotoDate } from './community-forecast.js';
import { candidatePodium } from './candidate-podium.js';
import { personPortrait, hydratePersonPortraits } from './people-portraits.js';
import { pronoStandings, sortRankingRows } from './ranking-order.js';
import { homeStandings } from './home-dashboard.js';
import { titleForPlayer } from './player-titles.js';

const adminLabel = 'Vince (bouc admin)';
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);
const name = id => by[id] ? by[id].p + ' ' + by[id].n : id;
const fmt = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const PAGE_SIZE = 50;
const thumbIcon = '<svg class="score-thumb" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 10h4v11H3zM10 10l4-7c2 0 3 1 2 4l-1 3h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2h-8z"/></svg>';

export function playersView(root, { getGroup = () => COMMON_GROUP, getWeeklyRounds = () => ({}), getSavedScores = () => ({}), getOwnProno = () => undefined, onScores = () => {}, getStore, getOwnPortrait, drawTeam, syncExistingTeam, notify }) {
  const find = selector => root.querySelector(selector);
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  let tab, panel;
  const status = find('#players-status');
  const startVote = find('#players-start-vote');
  const remainingBadge = find('#ranking-remaining');
  const retry = find('#players-retry');
  const syncStatus = find('#players-sync');
  const forecastPeriod = document.querySelector('#community-period');
  forecastPeriod.addEventListener('change', renderCommunityForecast);
  const scoringDetails = find('#ranking-scoring');
  scoringDetails.addEventListener('toggle', () => {
    if (!scoringDetails.open) return;
    // Réutiliser le barème de Mes pronos, sans seconde copie à maintenir.
    const rules = [...document.querySelectorAll('#prono-rules [data-scoring-rule]')].map(source => {
      const copy = source.cloneNode(true);
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
      return copy;
    });
    find('#ranking-points').replaceChildren(...rules);
  });
  const levelDialog = document.querySelector('#level-dialog');
  const levelButton = find('#discover-titles');
  levelButton.onclick = () => levelDialog.showModal();
  levelDialog.addEventListener('close', () => {
    if (visible) levelButton.focus({preventScroll:true});
  });
  const dialog = document.querySelector('#player-dialog');
  const heading = document.querySelector('#player-title');
  const nextVote = document.querySelector('#player-next-vote');
  nextVote.onclick = () => nextGovernment();
  const details = document.querySelector('#player-detail');
  let globalRows = [], groupMembers = null, teamRows = [], rawDisplay;
  let display, rows = [], scores = {}, votes = [], votesReady = false, voteError = '';
  let active = false, visible = false, unsubscribes = [], generation = 0, frame, limit = PAGE_SIZE;
  let openTeam, votePending, dialogRequest, imageUrl, opener, sortViewer;
  const votingOrder = createVotingOrder();
  const portraitCache = new Map();
  function avatar(pid) {
    if (display?.players[pid]?.anonymous) return '<span class="player-avatar anonymous-avatar" aria-hidden="true">🇫🇷</span>';
    const value = pid === getStore().me()?.pid ? getOwnPortrait() : portraitCache.get(pid)?.value;
    return `<img class="player-avatar" data-public-portrait="${escape(pid)}" src="${escape(portraitSource(value, pid))}" alt="" width="32" height="32" loading="lazy">`;
  }
  function updatePortrait(pid, value) {
    const src = portraitSource(value, pid);
    for (const image of document.querySelectorAll('[data-public-portrait]')) {
      if (image.dataset.publicPortrait === pid && image.getAttribute('src') !== src) image.src = src;
    }
    const row = rows.find(player => player.pid === pid);
    if (row) {
      const title = playerTitle(row);
      for (const label of document.querySelectorAll('[data-player-title]')) {
        if (label.dataset.playerTitle === pid) label.textContent = title.label;
      }
    }
    if (pid === getStore().me()?.pid) renderTitles();
  }
  function loadVisiblePortraits() {
    const store = getStore(), me = store.me();
    const wanted = new Set();
    if (active && me) {
      for (const image of document.querySelectorAll('.view.on [data-public-portrait], dialog[open] [data-public-portrait]')) {
        const pid = image.dataset.publicPortrait;
        if (pid !== me.pid) wanted.add(pid);
      }
    }
    for (const [pid, entry] of portraitCache) {
      if (!active || !me) {
        entry.stop();
        portraitCache.delete(pid);
      }
    }
    for (const pid of wanted) {
      if (portraitCache.has(pid)) continue;
      const entry = { value: '' };
      portraitCache.set(pid, entry);
      entry.stop = store.watchPortrait(pid, value => {
        if (portraitCache.get(pid) !== entry) return;
        entry.value = value;
        updatePortrait(pid, value);
      }, () => {
        if (portraitCache.get(pid) === entry) portraitCache.delete(pid);
      });
    }
  }

  function discoveryQueue() {
    const state = { pid: getStore().me()?.pid, teams: display?.teams || {}, scores, ready: Boolean(display) && votesReady };
    return unvotedGovernments(votingOrder(teamRows, state), state);
  }

  function renderVoteInvitation() {
    const offline = getStore().readOnly || !navigator.onLine || getStore().mode === 'local';
    document.querySelector('#gouve-accueil').classList.toggle('offline', offline);
    const ready = Boolean(display) && votesReady;
    const remaining = ready ? discoveryQueue().length : 0;
    const available = remaining > 0;
    startVote.hidden = !available;
    remainingBadge.hidden = !available;
    remainingBadge.textContent = available ? String(remaining) : '';
    find('#tab-gouves').setAttribute('aria-label', available ? `Gouves, ${remaining} à noter` : 'Gouves');

  }

  function nextGovernment() {
    const next = nextUnvotedGovernment(discoveryQueue(), openTeam?.id);
    if (!next || votePending) return;
    showPlayer(opener || startVote, { id: next.pid, kind: 'team', discovery: true });
  }

  startVote.onclick = () => { opener = startVote; nextGovernment(); };

  function renderLeaders() {
    const pid = getStore().me()?.pid;
    const own = rows.find(row => row.pid === pid);
    const ranked = rows.filter(row => row.rank !== null);
    const outside = pid === GROUP_ADMIN;
    const saved = getSavedScores();
    const points = display ? own?.total || 0 : saved.points;
    const thumbs = votesReady ? scores[pid]?.points || 0 : saved.thumbs;
    for (const score of document.querySelectorAll('[data-player-points]')) {
      score.querySelector('.score-number').textContent = points == null ? '…' : (outside ? '(' : '') + fmt(points);
      score.querySelector('.score-unit').textContent = (points != null && points <= 1 ? 'pt' : 'pts') + (outside && points != null ? ')' : '');
    }
    for (const score of document.querySelectorAll('[data-player-thumbs]')) {
      score.querySelector('.score-number').textContent = thumbs == null ? '…' : fmt(thumbs);
    }
    if (display || votesReady) onScores({ ...(display ? { points } : {}), ...(votesReady ? { thumbs } : {}) });
    document.querySelector('#gouve-accueil').classList.toggle('offline', Boolean(getStore().readOnly || !navigator.onLine || voteError));
    const rankLabel = row => (row.rank === 1 ? '1er' : row.rank + 'e')
      + (ranked.some(other => other !== row && other.rank === row.rank) ? ' ex æquo' : '');
    const playerCount = ranked.length < rows.length
      ? (ranked.length > 1 ? 'joueurs classés' : 'joueur classé')
      : (ranked.length > 1 ? 'joueurs' : 'joueur');
    const inGroup = getStore().launchOpen && getGroup() !== COMMON_GROUP;
    const alone = Boolean(display && rows.length === 1 && own);
    document.querySelector('[data-home-prono-leaders]').hidden = alone;
    document.querySelector('#home-ranking-link').hidden = alone;
    document.querySelector('#home-prono-rank').textContent = !display ? 'Classement indisponible'
      : outside ? 'Hors classement'
      : alone ? (inGroup ? 'Invite un ami pour commencer le classement.' : 'Tu es le premier joueur pour le moment.')
      : own ? `Ma place · ${rankLabel(own)} sur ${ranked.length} ${playerCount}`
      : 'Classement en cours…';
    const rankingLink = document.querySelector('#home-ranking-link');
    rankingLink.textContent = display && rows.length > 1 ? `Voir les ${rows.length} joueurs` : 'Voir le classement';
    const leaderRows = (leaders, kind, unit, empty) => leaders.length ? leaders.map(row =>
      `<li><span class="thumbs-rank"${row.tied ? ' title="Ex æquo"' : ''}>${row.rank === 1 ? '1er' : row.rank + 'e'}${row.tied ? ' =' : ''}</span>${avatar(row.pid)}<a class="player-name-link" href="#classement" data-go="classement#tab-${kind}">${escape(row.pseudo)}</a><strong>${fmt(row.value)} ${row.value <= 1 ? 'pt' : unit}</strong></li>`
    ).join('') : `<li class="fine">${empty}</li>`;
    const unavailable = getStore().readOnly || !navigator.onLine;
    document.querySelector('[data-home-prono-leaders]').innerHTML = leaderRows(display ? homeStandings(ranked, row => row.total, 3, { includeZero:true }) : [], 'pronos', 'pts',
      unavailable ? 'Classement indisponible hors connexion.' : !display ? (retry.hidden ? 'Chargement…' : 'Classement indisponible.') : 'Premiers points à venir');
    loadVisiblePortraits();
  }

  function playerTitle(row) {
    const portrait = row.pid === getStore().me()?.pid ? getOwnPortrait() : portraitCache.get(row.pid)?.value;
    const prono=row.pid===getStore().me()?.pid ? (getOwnProno() || display?.pronos[row.pid]) : display?.pronos[row.pid];
    return titleForPlayer(globalRows.find(item=>item.pid===row.pid) || row, portrait, prono, display?.teams[row.pid]);
  }

  function renderTitles() {
    const own = rows.find(row => row.pid === getStore().me()?.pid);
    const title = display && own ? playerTitle(own) : null;
    const titles = title?.titles || TITRES;
    find('#my-title-current').textContent = title?.label || (!display && retry.hidden ? 'Chargement…' : 'Indisponible');

    const rule = (label, condition) => `<div><dt>${label}</dt><dd>${condition}</dd></div>`;
    const { pointsPerGrid, requiredGrids, spokesperson, minister } = LEVEL_RULES;
    levelDialog.querySelector('#point-levels').innerHTML = rule(titles[0], 'À l’inscription')
      + rule(titles[1], `Dès ${requiredGrids} grilles`) + rule(titles[2], `${spokesperson} pts`) + rule(titles[3], `${minister} pts`);
    levelDialog.querySelector('#rank-levels').innerHTML = rule(titles[4], '2ᵉ place') + rule(titles[5], '1ʳᵉ place');
    levelDialog.querySelector('#level-grid-rule').textContent = `Chaque grille validée compte une fois pour ${pointsPerGrid} points : 500 parrainages, Top 5, Président et Gouve complet (13/13). Ces points s’ajoutent à tes points de pronos pour calculer ton niveau.`;
    levelDialog.querySelector('#level-rank-rule').textContent = `Dès le niveau Ministre (${minister} points), la 1ʳᵉ ou la 2ᵉ place au classement des pronos te donne le niveau correspondant. Seuls les points de pronos comptent pour ce classement. Les ex æquo qui atteignent le seuil partagent le même niveau.`;
    const balance = levelDialog.querySelector('#level-balance');
    balance.hidden = !title;
    if (title) balance.textContent = `${title.grids}/4 grilles validées · ${fmt(own.total)} pts de pronos + ${title.participation} pts de participation = ${fmt(title.levelPoints)} pts de niveau.`;
  }

  function renderCommunityForecast() {
    const podium = document.querySelector('#community-podium');
    const summary = document.querySelector('#community-podium-status');
    const pollsPodium = document.querySelector('#polls-community-podium');
    const pollsSummary = document.querySelector('#polls-community-status');
    const pollsGap = document.querySelector('#polls-player-gap');
    const note = document.querySelector('#community-history-note');
    if (!display) {
      podium.replaceChildren();
      pollsPodium.replaceChildren();
      pollsGap.textContent = '';
      forecastPeriod.disabled = true;
      forecastPeriod.value = 'live';
      note.textContent = '';
      summary.textContent = status.textContent || 'Chargement des pronostics…';
      pollsSummary.textContent = getStore().readOnly ? 'Connexion nécessaire pour le podium des joueurs.' : summary.textContent;
      return;
    }
    const live = display.rankingSnapshot?.forecasts?.live || firstRoundForecast(display.pronos, by);
    pollsPodium.innerHTML = candidatePodium(live.rows.map(({ id, total }) => ({ id, value: total })));
    const gap = live.rows.length > 1 ? live.rows[0].total - live.rows[1].total : null;
    pollsGap.textContent = gap === null ? '' : gap === 0 ? 'En tête à égalité.' : 'Écart en tête : ' + fmt(gap) + ' points de top 5.';
    pollsSummary.textContent = live.participants
      ? `1er tour · ${live.participants} prono${live.participants > 1 ? 's' : ''}`
      : 'Le podium apparaîtra dès le premier top 5 enregistré.';
    const photos = closedForecastWeeks();
    const dateLabel = date => date.toLocaleDateString('fr-FR', {
      timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric'
    });
    const options = '<option value="live">Aujourd’hui</option>' + photos.map(({ week, date }) =>
      `<option value="${week}">Photo du ${dateLabel(date)}</option>`).join('');
    const selected = forecastPeriod.value;
    if (forecastPeriod.innerHTML !== options) forecastPeriod.innerHTML = options;
    const archived = photos.find(({ week }) => String(week) === selected);
    forecastPeriod.value = archived ? selected : 'live';
    forecastPeriod.disabled = false;
    note.textContent = archived ? 'Photo du ' + dateLabel(archived.date) + '.'
      : photos.length ? 'Une photo chaque lundi.' : 'Première photo le ' + dateLabel(forecastPhotoDate(0)) + '.';
    const { participants, rows: forecast } = archived ? (display.rankingSnapshot?.forecasts?.[archived.week] || firstRoundForecast(display.pronos, by, archived.week)) : live;
    summary.textContent = participants
      ? `${archived ? 'Photo hebdo' : '1er tour'} · ${participants} prono${participants > 1 ? 's' : ''}`
      : archived ? 'Aucun top 5 enregistré à cette date.' : 'Le podium apparaîtra dès le premier top 5 enregistré.';
    podium.innerHTML = candidatePodium(forecast.map(({id,total}) => ({id, value: total})));
  }

  function clearDialog() {
    dialogRequest?.abort();
    dialogRequest = null;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    openTeam = null;
    nextVote.hidden = true;
    details.replaceChildren();
  }

  function focusPlayerAction(button) {
    if (!button) return;
    const { player } = button.dataset;
    if (!player) return;
    const target = panel.querySelector(`[data-player="${CSS.escape(player)}"]`);
    if (target) target.focus({ preventScroll: true });
    else if (!dialog.open) tab.focus({ preventScroll: true });
  }

  dialog.addEventListener('close', () => {
    clearDialog();
    loadVisiblePortraits();
    if (opener === startVote) (startVote.hidden ? tab : startVote).focus({ preventScroll: true });
    else if (visible) focusPlayerAction(opener);
    opener = null;
  });

  function pause() {
    generation++;
    active = visible = false;
    loadVisiblePortraits();
    for (const unsubscribe of unsubscribes) unsubscribe();
    unsubscribes = [];
    cancelAnimationFrame(frame);
    frame = null;
    if (dialog.open) dialog.close();
    if (levelDialog.open) levelDialog.close();
    clearDialog();
  }

  function selectTab(selected) {
    if (selected === tab) return;
    if (panel) {
      panel.hidden = true;
      panel.querySelector('.players-list').replaceChildren();
    }
    tab = selected;
    panel = find('#' + tab.getAttribute('aria-controls'));
    for (const item of tabs) {
      item.setAttribute('aria-selected', String(item === tab));
      item.tabIndex = item === tab ? 0 : -1;
      find('#'+item.getAttribute('aria-controls')).hidden=item!==tab;
    }
    panel.hidden = false;
    limit = PAGE_SIZE;
    if (visible) renderPlayers();
  }

  for (const item of tabs) {
    item.onclick = () => selectTab(item);
    item.onkeydown = event => {
      let selected;
      if (event.key === 'Home') selected = tabs[0];
      else if (event.key === 'End') selected = tabs[tabs.length - 1];
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') selected = tabs.find(other => other !== item);
      else return;
      event.preventDefault();
      selectTab(selected);
      selected.focus();
    };
  }
  selectTab(find('#tab-pronos'));

  function playerIdentity(row, own, subtitle, rank, outside = false) {
    return `<span class="player-identity"><span class="player-rank"${rank ? ' aria-label="Rang ' + rank + '"' : outside ? ' aria-label="Hors classement"' : ' aria-label="Classement en attente"'}>${rank || '—'}</span>${avatar(row.pid)}<span class="player-caption"><strong>${escape(outside ? adminLabel : row.pseudo)}${own && !outside ? '<small> (toi)</small>' : ''}</strong>${subtitle}</span></span>`;
  }

  function memberPseudo(pid) {
    const member = groupMembers?.[pid];
    return typeof member === 'string' ? member : member?.pseudo;
  }

  function governmentRow(row, own) {
    const team = display.teams[row.pid], count = countTeamRoles(team), score = scores[row.pid];
    const subtitle = `<small>${count ? count + '/' + TEAM_ROLE_COUNT + ' postes' : !groupMembers && display.pronos[row.pid]?.teamOpen === false ? 'Visible par ses groupes' : 'Aucun gouve'}</small>`;
    const rank = votesReady && teamRows.some(item => (scores[item.pid]?.points || 0) > 0)
      ? 1 + teamRows.filter(item => (scores[item.pid]?.points || 0) > (score?.points || 0)).length : null;
    const points = votesReady ? fmt(score?.points || 0) + ' ' + thumbIcon : '—';
    return `<li><div class="ranking-row government-row${own ? ' own-player' : ''}"><button type="button" class="government-identity" data-player="${escape(row.pid)}" aria-haspopup="dialog">${playerIdentity(row,own,subtitle,rank)}</button><span class="player-score"><span class="visually-hidden">Pouces reçus </span>${points}</span></div></li>`;
  }

  function pronoRow(row, own) {
    const title = playerTitle(row);
    const result = display.quiz?.[row.pid]?.status?.[currentDay()];
    const today = groupMembers ? '<small class="quiz-state">'+(result === true ? '✅ Réussi' : result === false ? '❌ Raté' : '⏳ Pas joué')+'</small>' : '';
    const outside = row.rank === null;
    const subtitle = (outside ? '<span class="player-title">Hors classement</span>'
      : `<span class="player-title" data-player-title="${escape(row.pid)}">${escape(title.label)}</span>`) + today;
    const rank = rows.some(item => item.rank !== null && item.total > 0) ? row.rank : null;
    return `<li><button type="button" class="ranking-row${own ? ' own-player' : ''}" data-player="${escape(row.pid)}" aria-haspopup="dialog">${playerIdentity(row,own,subtitle,rank,outside)}<span class="player-score">${outside ? '(' : ''}${fmt(row.total)} <span class="score-unit">${row.total <= 1 ? 'pt' : 'pts'}</span>${outside ? ')' : ''}</span></button></li>`;
  }

  function renderPlayers() {
    const results = panel.querySelector('.ranking-results');
    results.hidden = !display;
    const list = panel.querySelector('.players-list');
    if (!display) { list.replaceChildren(); return; }
    const pid = getStore().me().pid;
    const isGouve = panel.id === 'ranking-gouves';
    const order = panel.querySelector('.ranking-sort select').value;
    const ranked = isGouve ? teamRows : rows;
    const sorted = sortRankingRows(ranked, { order, pronos: display.pronos, scores });
    const allMembers = Boolean(groupMembers);
    let shown = sorted;
    if (!isGouve) {
      const own = sorted.find(row => row.pid === pid);
      const outside = sorted.find(row => row.rank === null);
      const others = sorted.filter(row => row.pid !== pid && row !== outside);
      shown = allMembers ? others : others.slice(0, limit);
      if (own && own !== outside) shown.unshift(own);
      if (outside) shown.push(outside);
    } else if (!allMembers) {
      shown = sorted.slice(0, limit);
    }
    const focus = document.activeElement;
    list.innerHTML = shown.map(row => isGouve ? governmentRow(row, row.pid === pid) : pronoRow(row, row.pid === pid)).join('');
    focusPlayerAction(focus);
    loadVisiblePortraits();
    panel.querySelector('.players-more').hidden = shown.length >= ranked.length;
  }

  function refresh() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!active) return;
      for(const stop of unsubscribes) stop.selectGroup?.(getGroup());
      if (rawDisplay) { display=projectGouves(rawDisplay,getGroup(),getStore().me().pid); votes=display.votes; }
      if (display) {
        globalRows = display.rankingSnapshot ? mergeOwnRankingRow(display.rankingSnapshot.rows,getStore().me(),getOwnProno() || display.pronos[getStore().me().pid]) : classement(display.rankingPlayers || display.players, display.pronos, RESULTS, U1, U2, pid => weeklyTotal(getWeeklyRounds(), display.pronos[pid]?.weekly));
        globalRows = pronoStandings(globalRows, GROUP_ADMIN);
        groupMembers = getStore().launchOpen && getGroup()!==COMMON_GROUP ? display.members?.get(getGroup()) || {} : null;
        rows = groupMembers ? pronoStandings(globalRows.filter(row =>
          row.pid === getStore().me().pid || Object.hasOwn(groupMembers, row.pid)), GROUP_ADMIN) : globalRows;
        teamRows = Object.keys(groupMembers || display.teams)
          .map(pid=>({...globalRows.find(row=>row.pid===pid),pid,pseudo:display.players[pid]?.pseudo || memberPseudo(pid) || pid}));
        const localVotes=groupMembers ? votes.filter(v=>Object.hasOwn(groupMembers,v.voter)) : votes;
        scores = teamVoteScores(display.teams,localVotes,getStore().me().pid,display.pronos);
        if(!groupMembers && display.votePhase==='active') for(const [pid,total] of Object.entries(display.cardTotals || {})) scores[pid]={...total,rating:scores[pid]?.rating ?? null};
        const quizMembers = { ...groupMembers };
        delete quizMembers[GROUP_ADMIN];
        for (const badge of document.querySelectorAll('[data-quiz-champion]')) {
          const winners=quizChampions(quizMembers,display.quiz), previous=quizChampions(quizMembers,display.quiz,Date.now(),true);
          badge.hidden=!groupMembers || (!winners.length && !previous.length);
          const label=previous.length ? '🏆 Semaine passée · '+previous.map(r=>r.pseudo).join(', ') : '';
          badge.textContent=[label,winners.length ? 'En tête cette semaine · '+winners.map(r=>r.pseudo).join(', ')+' · '+winners[0].points+' pts' : ''].filter(Boolean).join(' — ');
        }
        if(!groupMembers) for(const [pid,points] of Object.entries(display.hiddenScores || {})) scores[pid]={points,voters:0,rating:null};
        const own=rows.find(row=>row.pid===getStore().me().pid);
        const link=document.querySelector('#launch-rank');
        if (link && own) link.textContent=own.rank === null ? 'Voir le classement' : (own.rank===1?'1ᵉʳ':own.rank+'ᵉ')+' · Voir le classement';
        const discover=document.querySelector('[data-discover-team]');
        const other=groupMembers && rows.find(row=>row.pid!==getStore().me().pid && hasTeam(display.teams[row.pid]));
        if(discover) { discover.hidden=!other; if(other){discover.textContent='Voir le gouve de '+other.pseudo;discover.dataset.player=other.pid;} }

      }
      renderVoteInvitation();
      renderLeaders();
      renderCommunityForecast();
      renderTitles();
      const profileLevel = details.querySelector('[data-player-title]');
      if (profileLevel && display) {
        const row = rows.find(player => player.pid === profileLevel.dataset.playerTitle);
        if (row) profileLevel.textContent = playerTitle(row).label;
      }
      if (visible) renderPlayers();
      refreshVotePanel();
    });
  }

  function refreshVotePanel() {
    const ownThumbs = details.querySelector('[data-own-thumbs]');
    if (ownThumbs) ownThumbs.textContent = votesReady ? (scores[getStore().me()?.pid]?.points || 0) + ' 👍' : 'Pouces indisponibles';
    nextVote.hidden = !openTeam;
    nextVote.disabled = Boolean(votePending) || !nextUnvotedGovernment(discoveryQueue(), openTeam?.id);
    const panel = details.querySelector('[data-team-vote]');
    if (!panel || !openTeam || !display) return;
    const score = scores[openTeam.id], points = score?.points || 0;
    const changed = !hasTeam(display.teams[openTeam.id]) || !sameTeam(openTeam.composition, display.teams[openTeam.id]);
    const pending = votePending === openTeam;
    const incomplete = !canReceiveVotes(display.teams[openTeam.id]);
    const disabled = !votesReady || changed || pending || incomplete;
    const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.rating : undefined;
    const voted = score?.rating != null;
    const reveal = !openTeam.discovery || voted;
    panel.innerHTML = (reveal ? '<p class="vote-score">' + (votesReady ? points + ' 👍' : escape(voteError || 'Chargement des votes…')) + '</p>' : '') +
      '<p id="team-rating-label">Pour voter, touche le nombre de pouces que tu donnes à ce gouve.</p><div class="team-rating" role="group" aria-labelledby="team-rating-label">' +
      [0, 1, 2, 3].map(rating => {
        const label = rating === 0 ? '0 · Non' : rating + ' 👍';
        const ariaLabel = rating === 0 ? '0 · Non, sans pouce' : rating + (rating === 1 ? ' pouce' : ' pouces');
        return `<button data-rating="${rating}" aria-label="${ariaLabel}" aria-pressed="${score?.rating === rating}"${disabled ? ' disabled' : ''}>${label}</button>`;
      }).join('') + '</div>' +
      (score?.rating != null ? '<button class="linkbtn" data-vote-withdraw' + ((!votesReady || pending) ? ' disabled' : '') + '>Annuler mon vote</button>' : '') +
      (openTeam.discovery && voted ? (discoveryQueue().length
        ? '<button class="big" data-vote-next' + (pending ? ' disabled' : '') + '>Gouve suivant</button>'
        : '<p role="status">Tu as voté pour tous les gouvernements disponibles. Merci !</p>') : '') +
      (incomplete ? '<p role="status">Gouve en cours : les votes ouvrent dès 10 postes sur 13.</p>' : '') +
      (pending ? '<p role="status">Enregistrement…</p>' : '') +
      (changed ? '<p role="status">Ce gouvernement a changé. Rouvre sa fiche pour voir sa nouvelle composition.</p>' : '');
    if (focused != null && !disabled) panel.querySelector('[data-rating="' + focused + '"]')?.focus({ preventScroll: true });
  }

  async function persistVote(target, rating) {
    const store = getStore(), voter = store.me().pid, voteGeneration = generation;
    let ballot;
    if (rating === null) await store.groups.removeTeamVote(target.id);
    else ballot = await store.groups.setTeamVote(target.id, target.composition, rating);
    if (voteGeneration !== generation) return false;
    votes = votes.filter(vote => vote.voter !== voter || vote.team !== target.id);
    if (ballot) votes.push(ballot);
    scores = teamVoteScores(display.teams, votes, voter, display.pronos);
    refresh();
    return true;
  }

  details.addEventListener('click', async event => {
    if (event.target.closest('[data-vote-next]')) { nextGovernment(); return; }
    const button = event.target.closest('[data-rating], [data-vote-withdraw]');
    if (!button || button.disabled || !openTeam || votePending || !votesReady) return;
    const target = openTeam;
    const withdrawing = button.hasAttribute('data-vote-withdraw');
    const rating = withdrawing ? null : Number(button.dataset.rating);
    if (rating === scores[target.id]?.rating) return;
    votePending = target;
    refreshVotePanel();
    try {
      if (!await persistVote(target, rating)) return;
      if (openTeam === target) {
        if (!target.discovery) dialog.close();
        notify(withdrawing ? 'Vote annulé.' : 'Vote enregistré !');
      }
    } catch (error) {
      if (openTeam === target) notify(error.code === 'permission-denied' ? 'Le vote n’est pas encore disponible.' : error.message || 'Vote non enregistré. Vérifie ta connexion.');
    } finally {
      if (votePending === target) votePending = null;
      if (dialog.open) refreshVotePanel();
      if (dialog.open && openTeam === target) {
        const selector = withdrawing ? '[data-vote-withdraw]' : `[data-rating="${rating}"]`;
        (details.querySelector('[data-vote-next]') || details.querySelector(selector))?.focus({ preventScroll: true });
      }
    }
  });

  function playerForecast(id) {
    if (getStore().secureLaunch && id!==getStore().me().pid && (!groupMembers || !Object.hasOwn(groupMembers,id))) return '';
    if(getStore().launchOpen && id!==getStore().me().pid && Date.now()<+LOCKGP) return '<p class="fine">Deux tours · clôture le '+LOCKGP.toLocaleDateString('fr-FR',{day:'numeric',month:'long',timeZone:'Europe/Paris'})+' à 23 h 59.</p>';
    const prediction = current(display.pronos[id]);
    const top = orderedTop(prediction?.top);
    const unavailable = !prediction && (display.players[id]?.submitted?.includes('weeks') || display.unavailable?.includes('weeks'));
    if (unavailable) return '<section class="player-forecast"><h3>Ses pronos</h3><p class="fine">Prono temporairement indisponible.</p></section>';
    const ranking = top.length
      ? '<ol class="player-top-five">' + top.map((pick, index) =>
        `<li><span class="player-pick-rank">${index + 1}</span><span>${escape(name(pick.id))}</span>${pick.pct > 0 ? '<span class="player-pick-percent">' + fmt(pick.pct) + ' %</span>' : ''}</li>`
      ).join('') + '</ol>'
      : '<p class="fine">Pronostic du premier tour à compléter.</p>';
    const president = prediction?.pres
      ? '<div class="player-president-pick">' + personPortrait(name(prediction.pres), 'player-president-avatar') +
        '<div><strong>' + escape(name(prediction.pres)) + '</strong>' +
        (prediction.win ? '<small>' + fmt(prediction.win) + ' % au second tour</small>' : '') + '</div></div>'
      : '<p class="fine">Pronostic du second tour à compléter.</p>';
    return '<section class="player-forecast"><h3>Son pronostic du premier tour</h3>' + ranking +
      '<div class="player-president"><h3>Son pronostic du second tour</h3>' + president + '</div></section>';
  }

  function playerPronos(id, { players, pronos }) {
    if (getStore().secureLaunch && id!==getStore().me().pid && (!groupMembers || !Object.hasOwn(groupMembers,id))) return '';
    const row = rows.find(item => item.pid === id);
    const live = STAGES.filter(([key]) => key !== 'weeks' && (key !== 'l1' || pronos[id]?.l1?.length)).map(([key, label]) => {
      if (key==='l2' && getStore().launchOpen && id!==getStore().me().pid && Date.now()<+LOCK2) return '<p class="fine">500 parrainages · clôture le '+LOCK2.toLocaleDateString('fr-FR',{day:'numeric',month:'long',timeZone:'Europe/Paris'})+' à 23 h 59 (provisoire).</p>';
      const value = pronos[id]?.[key];
      let text = 'Prono à jouer.';
      if (Array.isArray(value) && value.length) text = value.map(candidate => escape(name(candidate))).join(', ');
      else if (players[id]?.submitted?.includes(key) || display.unavailable?.includes(key)) {
        text = 'Prono temporairement indisponible.';
      }
      const points = (key === 'l1' ? row?.e1 : row?.e2) || 0;
      return `<section class="group-stage"><h3>${label} · ${fmt(points)} pts</h3><p>${text}</p></section>`;
    }).join('');
    const hide = getStore().launchOpen && id!==getStore().me().pid;
    const photos = monthlyPhotos(pronos[id] || {}).map(p=>({...p, l2:(!hide || Date.now()>=+LOCK2) && p.l2, weeks:(!hide || Date.now()>=+LOCKGP) && p.weeks})).filter(p=>p.l1 || p.l2 || p.weeks);
    const names = ids => ids.map(x => escape(name(x))).join(', ');
    const history = photos.map(photo => `<details class="group-stage"><summary>${escape(photo.label)}</summary><ul>
      ${photo.l1 ? `<li>Ancienne étape janvier (archive sans points) : ${names(photo.l1)}</li>` : ''}
      ${photo.l2 ? `<li>500 parrainages : ${names(photo.l2)}</li>` : ''}
      ${photo.weeks ? `<li>Top 5 : ${orderedTop(photo.weeks.top).map((t, index) => (index + 1) + '. ' + escape(name(t.id))).join(' · ')}</li>
      <li>Vainqueur : ${escape(name(photo.weeks.pres))} · ${fmt(photo.weeks.win)} %</li>` : ''}
      </ul></details>`).join('');
    return '<p class="fine">Top 5 et président · ' + fmt((row?.t1 || 0) + (row?.fin || 0)) + ' pts</p>' + live + '<h3>Photos mensuelles</h3>' + (history || '<p>La première photo s’affichera après la fin du mois.</p>');
  }

  async function resume(showTable) {
    visible = showTable;
    if (!visible && dialog.open) dialog.close();
    if (!visible && levelDialog.open) levelDialog.close();
    // Le mode essai ne reçoit pas les mises à jour du serveur.
    if (active && !(showTable && getStore().mode === 'local')) {
      for(const stop of unsubscribes) { stop.selectGroup?.(getGroup()); if(showTable)stop.refreshAccounts?.(); }
      renderCommunityForecast();
      renderTitles();
      if (visible) renderPlayers();
      else loadVisiblePortraits();
      return;
    }

    active = true;
    const request = ++generation, store = getStore();
    display = null;
    rawDisplay = null;
    if (sortViewer !== store.me().pid) {
      sortViewer = store.me().pid;
      for (const select of root.querySelectorAll('.ranking-sort select')) select.selectedIndex = 0;
      selectTab(find('#tab-pronos'));
      limit = PAGE_SIZE;
    }
    rows = [];
    scores = {};
    votes = [];
    votesReady = false;
    voteError = '';
    retry.hidden = syncStatus.hidden = true;
    status.textContent = 'Chargement des joueurs…';
    refresh();

    if (store.readOnly) {
      status.textContent = 'Connexion nécessaire pour actualiser les classements.';
      renderLeaders();
      return;
    }
    if (!store.groups) {
      const data = await store.loadAll();
      if (request !== generation) return;
      display = visibleGameData({ ...data, canonical: data.pronos, teams: {} });
      voteError = 'Les votes partagés nécessitent une connexion.';
      status.textContent = '';
      refresh();
      return;
    }

    if (store.secureLaunch) {
      const stop=store.groups.watchGame(data=>{
        if(request!==generation)return;
        rawDisplay=data;
        display=projectGouves(data,getGroup(),store.me().pid);
        if (openTeam && !hasTeam(display.teams[openTeam.id])) dialog.close();
        votes=display.votes;votesReady=data.votesReady;voteError='';status.textContent='';refresh();
      },()=>{if(request===generation){status.textContent='Actualisation interrompue.';retry.hidden=false;}});
      unsubscribes.push(stop);stop.selectGroup?.(getGroup());
      return;
    }
    try {
      const loadPublic = async () => {
        try { return await store.groups.load(COMMON_GROUP); }
        catch (error) {
          if (error.code !== 'permission-denied') throw error;
          await store.groups.ensureCommonGroup();
          return store.groups.load(COMMON_GROUP);
        }
      };
      const [data, registered] = await Promise.all([
        loadPublic(), store.registeredPlayers().catch(error => {
          if (error.code !== 'permission-denied') throw error;
          return null;
        })
      ]);
      if (request !== generation) return;
      if (registered) data.players = Object.fromEntries(Object.entries(registered)
        .map(([pid, player]) => [pid, { ...data.players[pid], ...player }]));
      display = visibleGameData(data);
      const update = () => {
        display = visibleGameData(data);
        refresh();
      };
      status.textContent = '';
      const interrupted = () => {
        if (request !== generation) return;
        status.textContent = 'Actualisation interrompue.';
        retry.hidden = false;
      };
      unsubscribes.push(store.groups.watchTeams(COMMON_GROUP, teams => {
        if (request !== generation) return;
        data.teams = teams;
        update();
      }, interrupted));
      let loadingPlayers = false, reloadPlayers = false;
      async function refreshRegisteredPlayers() {
        reloadPlayers = true;
        if (loadingPlayers) return;
        loadingPlayers = true;
        try {
          while (reloadPlayers && request === generation) {
            reloadPlayers = false;
            const players = await store.registeredPlayers();
            if (request !== generation) return;
            data.players = Object.fromEntries(Object.entries(players)
              .map(([pid, player]) => [pid, { ...data.players[pid], ...player }]));
            update();
          }
        } catch { interrupted(); }
        finally { loadingPlayers = false; }
      }
      if (data.canonical) unsubscribes.push(store.groups.watchPronos(pronos => {
        if (request !== generation) return;
        const removedPlayer = Object.keys(data.canonical).some(pid => !Object.hasOwn(pronos, pid));
        data.canonical = pronos;
        update();
        if (removedPlayer || Object.keys(pronos).some(pid => !Object.hasOwn(data.players, pid))) refreshRegisteredPlayers();
      }, interrupted));
      unsubscribes.push(store.groups.watchVotes(values => {
        if (request !== generation) return;
        votes = values;
        votesReady = true;
        voteError = '';
        refresh();
      }, error => {
        if (request !== generation) return;
        votesReady = false;
        voteError = error.code === 'permission-denied' ? 'Les votes seront disponibles après activation.' : 'Votes temporairement indisponibles.';
        retry.hidden = false;
        refresh();
      }));
      refresh();
      syncExistingTeam().then(synced => { if (request === generation) syncStatus.hidden = synced; });
    } catch {
      if (request !== generation) return;
      status.textContent = 'Impossible de charger les joueurs.';
      retry.hidden = false;
      refresh();
    }
  }

  async function showPlayer(button, choice) {
    const id = choice?.id || button.dataset.player;
    const discovery = Boolean(choice?.discovery);
    if (!display) return;
    const player = display.players[id] || (memberPseudo(id) && { pseudo: memberPseudo(id) });
    if (!player) return;
    const team = display.teams[id], hasGouve = hasTeam(team);
    if (discovery && !hasGouve) return;
    const originalOpener = dialog.open ? opener : button;
    clearDialog();
    opener = originalOpener;
    const store = getStore(), own = store.me()?.pid === id;
    const anonymous = Boolean(player.anonymous);
    const namedAllowed = !store.secureLaunch || own || (groupMembers && Object.hasOwn(groupMembers,id));
    heading.textContent = discovery ? 'Gouvernement de ' + player.pseudo
      : id === GROUP_ADMIN && !anonymous ? adminLabel : player.pseudo;
    heading.classList.toggle('visually-hidden', discovery);
    dialog.classList.toggle('is-player-profile', !discovery);
    const profile = anonymous ? '<div class="player-owner">'+escape(player.pseudo)+'</div>' : discovery
      ? '<div class="player-owner player-identity">' + avatar(id) + '<button type="button" class="player-name-link" data-player="' + escape(id) + '">' + escape(player.pseudo) + '</button></div>'
      : '<div class="player-profile-photo">' + avatar(id) + '</div><p class="player-profile-title" data-player-title="' + escape(id) + '">' + escape(playerTitle(rows.find(row => row.pid === id) || {pid:id,rank:rows.length}).label) + '</p>' + playerForecast(id);
    const government = hasGouve
      ? '<div data-team-image>Chargement de l’image…</div>' + (own ? '<p data-own-thumbs></p>' : '<section class="team-vote-panel" data-team-vote></section>')
      : '<p class="fine">'+(!groupMembers && display.pronos[id]?.teamOpen===false?'Visible par ses groupes.':'Aucun Gouve enregistré.')+'</p>';
    const comments = hasGouve && store.groups && !anonymous ? '<section class="group-stage" data-team-comments></section>' : '';
    const more = !namedAllowed ? '' : '<details class="player-more"><summary><span class="player-more-open">Voir les autres pronos</span><span class="player-more-close">Réduire</span></summary>' +
      '<div class="player-more-content"><section class="group-stage"><h3>Déjeuner avec</h3><p data-lunch>Chargement…</p></section>' +
      playerPronos(id, display) + comments + '</div></details>';
    details.innerHTML = discovery || anonymous ? profile + government + comments
      : profile + (namedAllowed ? '<section class="player-government"><h3>Son Gouve</h3>' + government + '</section>' : '') + more;
    if (hasGouve && !own) openTeam = { id, discovery, composition: structuredClone(team) };
    refreshVotePanel();
    if (!dialog.open) dialog.showModal();
    else dialog.querySelector('.dialog-close').focus({ preventScroll: true });
    dialog.scrollTop = 0;
    loadVisiblePortraits();
    hydratePersonPortraits(details);
    dialogRequest = new AbortController();
    const { signal } = dialogRequest;
    const lunch = details.querySelector('[data-lunch]');
    if (lunch) store.getLunch(id).then(value => {
      if (!signal.aborted) lunch.textContent = by[value]?.n ? name(value) : 'Aucun choix partagé.';
    }).catch(() => { if (!signal.aborted) lunch.textContent = 'Choix indisponible.'; });
    if (!hasGouve) return;
    const image = details.querySelector('[data-team-image]');
    const composition = normalizeTeam(team);
    if (store.groups && !anonymous) showTeamComments(details.querySelector('[data-team-comments]'), {
      groups: store.groups, code: COMMON_GROUP, team: id, player: store.me().pid, signal
    });
    try {
      const blob = await drawTeam(composition, player.pseudo);
      if (signal.aborted || !dialog.open) return;
      if (!blob) throw new Error();
      imageUrl = URL.createObjectURL(blob);
      const img = document.createElement('img');
      img.src = imageUrl;
      img.alt = 'Composition du gouvernement de ' + player.pseudo;
      image.replaceChildren(img);
    } catch {
      if (!signal.aborted && dialog.open) {
        heading.classList.remove('visually-hidden');
        image.textContent = 'Image indisponible.';
      }
    }
  }

  for (const select of root.querySelectorAll('.ranking-sort select')) {
    select.onchange = () => { limit = PAGE_SIZE; renderPlayers(); };
  }
  for (const more of root.querySelectorAll('.players-more')) {
    more.onclick = () => { limit += PAGE_SIZE; renderPlayers(); };
  }
  retry.onclick = () => { pause(); resume(true); };
  find('#players-resync').onclick = async () => {
    syncStatus.hidden = await syncExistingTeam();
    if (!syncStatus.hidden) notify('La synchronisation a échoué. Réessaie.');
  };
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-player]');
    if (button) showPlayer(button);
  });

  return { resume, pause, updatePortrait, refresh };
}
