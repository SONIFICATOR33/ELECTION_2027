import { adminActivity, visitRecorder } from './admin-activity.js';
import { groupDirectory } from './admin-accounts.js';
import { rebuildCounters, verifyAndActivateCounters } from './vote-counter-migration.js';
import { publishRanking } from './ranking-snapshot.js';
import { activeGroupCode } from './group-aliases.js';
import { showBonus, closeBonus, dismissBonus } from './bonus-dialog.js';
import { COMMON_GROUP } from './groups.js';
import { currentDay, canAnswer, questions, questionDate, pendingQuestions, catchupLabel } from './daily-questions.js';
import { by, LOCK2, LOCKGP } from './data.js';
import { presidentOptions } from './first-pronos.js';
import { quizShare } from './quiz-week.js';
import {
  captureInvitation,
  pendingInvitation,
  forgetInvitation,
  guestAnswer,
  saveGuest,
  guestPresident,
  saveGuestPresident,
  shareUrl,
  share,
  keep,
  readSaved,
} from './invitation.js';

const $ = (s) => document.querySelector(s);
const each = (s) => Array.from(document.querySelectorAll(s));
const option = (text, value) => new Option(text, value);
const dayLabel = (date) =>
  date.toLocaleDateString('fr-FR', { month: 'long', day: 'numeric', timeZone: 'Europe/Paris' });
const common = { code: COMMON_GROUP, name: 'Tous les joueurs' };
function action(label, click) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ghost';
  button.textContent = label;
  button.onclick = click;
  return button;
}

export function launchView({ getStore, getGame, updated, go, notify, preview, guide, dailySaved }) {
  captureInvitation();
  const closeActivity = adminActivity(getStore);
  const visit = visitRecorder(getStore);
  document.addEventListener('visibilitychange', visit);
  window.addEventListener('online', visit);
  window.addEventListener('pageshow', visit);
  const guest = $('#guest-question'),
    admin = $('#launch-admin');
  let group = common,
    groups = [],
    player = '',
    context = 0,
    invitation = '',
    invitedName = '',
    busy = false;
  let adminGroups = [],
    accounts = {};
  const prefs = (pid) => 'pdm-group-active:' + pid;
  const codeNow = () => group.code;
  const visible = () => Boolean(getStore()?.launchOpen);
  const stats = (field) =>
    getStore()
      .countLaunch?.(field)
      .catch(() => {});
  function setGroup(code) {
    group = groups.find((g) => g.code === activeGroupCode(code)) || common;
    if (player && group.code !== COMMON_GROUP) keep(prefs(player), group.code);
    labels();
    updated();
  }
  async function invite(g) {
    try {
      const result = await share('Rejoins ' + g.name + ' sur Prône ton Président !', shareUrl(g.code));
      if (result === 'copies') notify('Lien copié.');
    } catch {
      notify('Partage indisponible.');
    }
  }
  function labels() {
    const rankingAdmin = $('#profile-ranking-admin');
    rankingAdmin.hidden = !getStore()?.isAdmin?.();
    if (rankingAdmin.hidden && $('#admin-activity').open) closeActivity();
    admin.hidden = rankingAdmin.hidden;
    if (admin.hidden && (admin.open || players.length)) {
      admin.open = false;
      clearDirectory();
      search.value = '';
      requestedGroup = '';
    }
    const active = visible() && Boolean(player);
    $('#access-invitation').hidden=Boolean(player) || !invitedName;
    for (const bar of each('[data-group-bar]')) {
      bar.hidden = !active;
      const select = bar.querySelector('select');
      select.replaceChildren(
        ...groups.map((g) => option(g.name, g.code)),
        option(common.name, COMMON_GROUP),
      );
      select.value = group.code;
      select.hidden = groups.length === 0;
      select.onchange = () => setGroup(select.value);
      const button = bar.querySelector('[data-invite]');
      button.hidden = group.code === COMMON_GROUP;
      button.textContent = 'Inviter';
      button.setAttribute('aria-label', 'Inviter dans ' + group.name);
      button.onclick = () => invite(group);
    }
    const membership = $('#welcome-group');
    membership.textContent = group.code === COMMON_GROUP ? groups.map(g => g.name).join(' · ') : group.name;
    membership.hidden = !active || !membership.textContent;
    $('#home-group-title').textContent = groups.length ? 'Mon groupe' : 'Tous les joueurs';
    const box = $('#profile-groups');
    const managed = groups.filter(g => g.captain === player);
    const manager = Boolean(player) && (getStore().isAdmin?.() || (active && managed.length > 0));
    $('#profile-group-management').hidden = !manager;
    box.hidden = !manager || !managed.length;
    box.querySelector('ul').replaceChildren(
      ...managed.map((g) => {
        const li = document.createElement('li');
        li.append(
          action(g.name, () => {
            setGroup(g.code);
            go('classement#tab-pronos');
          }),
          action('Inviter', () => invite(g)),
          action('Membres', async () => {
            if (getStore()?.isAdmin?.()) {
              search.value = '';
              if (admin.open && adminGroups.some(item => item.code === g.code)) {
                groupSelect.value = g.code;
                groupSelect.onchange();
              } else {
                requestedGroup = g.code;
                if (admin.open) loadAdmin();
                else admin.open = true;
              }
              admin.scrollIntoView({block:'start'});
              return;
            }
            const previous = li.querySelector('.group-members');
            if (previous) { previous.remove(); return; }
            try {
              if (getStore().me()?.pid !== player || g.captain !== player) return;
              const members = await getStore().groups.members(g.code);
              const list = document.createElement('p');
              list.className = 'fine group-members';
              list.textContent = Object.values(members).sort((a,b)=>a.localeCompare(b,'fr')).join(' · ') || 'Aucun membre';
              li.querySelector('.group-members')?.remove();
              li.append(list);
            } catch { notify('Liste des membres indisponible.'); }
          }),
        );
        return li;
      }),
    );
    const own = getGame() || {};
    const today = currentDay(),
      answered = Number.isInteger(own.daily?.[today]);
    const question = questions[today];
    $('#home-daily').hidden = !active || !question;
    $('#quiz-prompt').textContent = question?.question || '';
    const success = answered && own.daily[today] === question?.correct;
    $('#home-daily-result').textContent = answered
      ? (success ? '✓ Réussi · +1 point' : 'Joué · 0 point')
      : 'À jouer · 1 point à gagner';
    $('#home-daily-open').hidden = answered;
    $('#home-daily-open').textContent = 'Répondre ›';
    $('#home-daily-correction').hidden = !answered;
    $('#home-daily-correction').textContent = answered && question ? 'Bonne réponse : ' + question.options[question.correct] + ' · ' + question.explanation : '';
    $('#home-daily-open').toggleAttribute('data-todo', !answered && active && Boolean(question));
    $('#home-daily-open').disabled = false;
    const catchup = $('#home-daily-catchup'), missed = pendingQuestions(own.daily);
    catchup.hidden = !active || !missed.length;
    catchup.textContent = missed.length ? 'Répondre aux questions précédentes (' + missed.length + ') ›' : '';
    catchup.onclick = () => openCatchup();
    for (const card of each('[data-prono-intro]')) {
      const signatures = !own.l2?.length && Date.now() < +LOCK2;
      const tours = !Object.keys(own.weeks || {}).length && Date.now() < +LOCKGP;
      card.hidden = !active || (!signatures && !tours);
      if (card.closest('#v-accueil')) card.hidden = true;
      card.querySelector('[data-signatures-date]').textContent =
        dayLabel(LOCK2) + ' · 23 h 59 (provisoire)';
      card.querySelector('[data-tours-date]').textContent = dayLabel(LOCKGP) + ' · 23 h 59';
      card.querySelector('a').dataset.go = 'paris';
    }
    const continueLink=$('#home-pronos-action');
    const unfinished=active && ((!own.l2?.length && Date.now()<+LOCK2) || (!Object.keys(own.weeks || {}).length && Date.now()<+LOCKGP));
    continueLink.toggleAttribute('data-first-prono',unfinished);
    continueLink.textContent=unfinished ? 'Continuer mes pronos' : 'Voir mes pronos';
    if (active) {
      const quiz = $('#daily-quiz');
      $('#home-pronos-title').textContent = 'Mes pronos';
      $('#players-title').textContent = 'Classements';
      const intro = $('#v-classement [data-prono-intro]');
      $('#players-view').after(intro);
      const visit = player + ':' + today;
      if (quiz.dataset.visit !== visit) {
        quiz.dataset.visit = visit;
        quiz.querySelectorAll('details').forEach(section => { section.open = false; });
      }
    } else delete $('#daily-quiz').dataset.visit;
    playerBonus();
  }
  let offlinePreview = false, connectedReady = false;
  function guestEntry() {
    const access = $('#access-options'), registration = access.querySelector('[data-access=register]');
    const show = !player && Boolean(invitation && invitedName && visible());
    $('#request-invite').hidden=Boolean(player || invitation) || !visible();
    guest.hidden = true;
    if (!visible() && !offlinePreview) return;
    if (!player) {
      registration.textContent = 'Créer mon compte';
      access.querySelector('[data-access=login]').textContent = 'J’ai déjà un compte';
    }
    registration.hidden = !show;
    if (!show) {
      if (!player && !invitation) {
        $('#access-intro').textContent = 'Essaie la question du jour, puis rejoins le groupe d’un ami.';
        const day=currentDay(), saved=guestAnswer();
        showBonus({key:'discovery:'+day,day,question:questions[day],practice:true,
          answer:saved?.code === '' && saved.day === day ? saved.answer : undefined,
          save:async answer=>saveGuest({day,answer,code:'',preview:true}),
          next:()=>$('#request-invite').focus()});
      }
      return;
    }
    updateGuestContext();
    $('#access-intro').hidden = true;
    $('#access-loading').hidden = true;
    access.hidden = !$('#access-form').hidden;
    const date = currentDay(), day = date < 0 && preview ? 0 : date;
    const saved = guestAnswer();
    showBonus({key:'guest:'+invitation+':'+day, day, question:questions[day], groupName:invitedName, guest:true,
      answer:saved?.day === day && saved?.code === invitation ? saved.answer : undefined,
      save:async answer => {
        saveGuest({day,answer,code:invitation,preview:date<0,counted:!offlinePreview && date>=0});
        if (!offlinePreview && date>=0) stats('guestAnswers');
      },
      next:() => { updateGuestContext(); access.hidden=false; registration.click(); }
    });
  }
  function updateGuestContext() {
    const el=$('#access-invitation'), saved=guestAnswer();
    el.hidden=Boolean(player) || !invitedName; el.dataset.group=invitedName || '';
    const answered=saved?.code===invitation && Number.isInteger(saved?.answer);
    el.textContent=invitedName ? invitedName+' t’invite. '+(answered?'Crée ton compte pour garder ta réponse et rejoindre le groupe.':'Crée ton compte pour rejoindre le groupe et jouer.') : '';
  }
  function openCatchup() {
    const missed = pendingQuestions(getGame()?.daily);
    if (missed.length) playerBonus(true, missed[0].day);
    else labels();
  }
  function playerBonus(manual=false, day=currentDay()) {
    const source = getStore(), pid = source?.me()?.pid;
    if (!$('#v-accueil').classList.contains('on') || !pid || !visible()) { if(manual) notify('Reconnecte-toi pour jouer.'); return; }
    if (!manual && !connectedReady) return;
    if (source.readOnly && !Number.isInteger(getGame().daily?.[day]) && canAnswer(day)) { if(manual) notify('Connexion nécessaire pour enregistrer ta réponse.'); return; }
    return showBonus({key:pid+':'+day,day,question:questions[day],answer:getGame().daily?.[day],reopen:manual, expired:!canAnswer(day),
      catchup: () => {
        if (source !== getStore() || source.me()?.pid !== pid) return null;
        const missed = pendingQuestions(getGame()?.daily);
        return missed.length ? {count:missed.length, label:catchupLabel(missed.length), open:openCatchup} : null;
      },
      showCatchupReminder:day === currentDay(),
      title:day === currentDay() ? 'Question bonus du jour' : 'Question du ' + questionDate(day),
      save:async answer => {
        if (source !== getStore() || source.me()?.pid !== pid)
          throw Object.assign(new Error('Session expirée'), {code:'bonus/session-expired'});
        if (!canAnswer(day))
          throw Object.assign(new Error('Question terminée'), {code:'bonus/closed'});
        const result = await source.saveDaily(day,answer);
        if (source !== getStore() || source.me()?.pid !== pid)
          throw Object.assign(new Error('Session expirée'), {code:'bonus/session-expired'});
        dailySaved(day, result);
        return result;
      }
    });
  }
  async function refreshGroups() {
    const store = getStore(),
      pid = store.me()?.pid;
    if (!pid || !store.groups || !visible()) return;
    const found = await store.groups.list();
    if (getStore() !== store || getStore().me()?.pid !== pid) return;
    groups = found
      .filter((g) => g.code !== COMMON_GROUP)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const saved=activeGroupCode(readSaved(prefs(pid)));
    setGroup(groups.some(g=>g.code===saved) ? saved : groups[0]?.code);
  }
  async function accept(code, confirm) {
    const store = getStore(),
      pid = store.me()?.pid;
    if (!pid || !code) return;
    if (confirm && !groups.some((g) => g.code === code)) {
      const dlg = $('#join-group-dialog');
      dlg.querySelector('h2').textContent = 'Rejoindre ' + invitedName + ' ?';
      const response = await new Promise((resolve) => {
        dlg.addEventListener('close', () => resolve(dlg.returnValue), { once: true });
        dlg.showModal();
      });
      if (response !== 'join') {
        forgetInvitation();
        return;
      }
    }
    if (getStore() !== store || getStore().me()?.pid !== pid) return;
    await store.groups.join(code);
    await refreshGroups();
    setGroup(code);
    forgetInvitation();
    invitation = '';
    go('accueil');
  }
  async function connected(fromForm = false) {
    connectedReady = false;
    const store = getStore(),
      seq = ++context;
    const pid = store.me()?.pid || '';
    if (pid !== player) {
      group = common;
      groups = [];
    }
    player = pid;
    if (pid) visit();
    labels();
    offlinePreview = false;
    if (pid && store.secureLaunch) {
      await store.groups.ensureCommonGroup();
      await store.groups.restoreMemberships();
      if (seq !== context || getStore() !== store) return;
    }
    if (!visible()) {
      guest.hidden = true;
      return;
    }
    invitation = pendingInvitation();
    invitedName = '';
    if (invitation) invitedName = await store.groups.groupName(invitation);
    if (seq !== context) return;
    if (invitation && !invitedName) {
      forgetInvitation();
      invitation = '';
      notify('Invitation introuvable.');
    }
    if (!player) {
      const first = guestAnswer();
      if (first && !first.counted && !first.preview && invitedName && first.code === invitation) {
        saveGuest({ ...first, counted: true });
        stats('guestAnswers');
      }
      guestEntry();
      return;
    }
    guest.hidden = true;
    await refreshGroups();
    if (seq !== context) return;
    const saved = guestAnswer();
    if (
      saved &&
      saved.code === invitation &&
      (fromForm || saved.claimant === pid) &&
      (!saved.claimant || saved.claimant === pid)
    ) {
      saveGuest({ ...saved, claimant: pid });
      if (!saved.preview && canAnswer(saved.day) && !Number.isInteger(getGame().daily?.[saved.day])) {
        await store.saveDaily(saved.day, saved.answer);
        await updated(true);
      }
      saveGuest(null);
    }
    const choice = guestPresident(invitation);
    const claim = fromForm && choice && by[choice.candidate] && (!choice.claimant || choice.claimant === pid);
    if (claim) saveGuestPresident({...choice, claimant:pid});
    const arrivedFromQuiz = fromForm && Boolean(invitation);
    if (invitation) await accept(invitation, !fromForm);
    if (seq !== context || store.me()?.pid !== pid) return;
    if (arrivedFromQuiz) dismissBonus(pid+':'+currentDay());
    connectedReady = true;
    if (claim) guide(choice.candidate);
    if (fromForm && !claim) go('accueil');
    if (claim) saveGuestPresident(null);
    labels();
  }
  $('#request-invite').onclick = async () => {
    try { const result=await share('Tu joues à Prône ton Président ? Envoie-moi le lien de ton groupe !',shareUrl()); if(result==='copies')notify('Message copié : envoie-le à ton ami.'); }
    catch { notify('Partage indisponible. Demande à ton ami le lien de son groupe.'); }
  };
  $('#share-quiz').onclick = async () => {
    const day = currentDay(),
      answer = getGame().daily?.[day],
      q = questions[day];
    if (!q) return;
    try {
      const channel = await share(
        Number.isInteger(answer) ? quizShare(getGame().quizResult) : 'Je te défie sur la question du jour de Prône ton Président !',
        shareUrl(group.code === COMMON_GROUP ? groups[0]?.code : group.code),
      );
      if (channel) stats(channel);
      if (channel === 'copies') notify('Défi copié.');
    } catch {
      notify('Partage indisponible.');
    }
  };
  const directory = admin.querySelector('[data-directory]');
  const groupSelect = directory.querySelector('[data-admin-group]');
  const search = directory.querySelector('[data-find-player]');
  const list = directory.querySelector('ul');
  const status = directory.querySelector('[data-directory-status]');
  const refresh = directory.querySelector('[data-refresh-directory]');
  const filters = directory.querySelectorAll('[data-filter]');
  const tools = directory.querySelector('[data-group-tools]');
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const joined = new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Paris',day:'numeric', month:'short',year:'numeric' });
  let directoryRequest = 0, players = [], requestedGroup = '';
  function clearDirectory() {
    directoryRequest++;
    players = []; adminGroups = []; accounts = {};
    list.replaceChildren(); groupSelect.replaceChildren();
    $('#launch-pseudos').replaceChildren();
    tools.hidden = true;
    tools.querySelector('form').reset();
    filters.forEach(button => button.querySelector('b').textContent = '');
    admin.querySelector('[data-roster]').hidden = true;
    status.textContent = '';
  }
  function showMembers() {
    if (!admin.open || !getStore()?.isAdmin?.() || refresh.disabled || !groupSelect.options.length) return;
    const code = groupSelect.value;
    const selected = adminGroups.find(g => g.code === code);
    tools.hidden = !selected;
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === code)));
    const term = normalize(search.value.trim());
    const visible = players.filter(p => (!code || (code === 'none' ? !p.groups.length : p.groups.some(g => g.code === code)))
      && normalize(p.pseudo + ' ' + p.realName).includes(term));
    status.textContent = visible.length ? visible.length + (visible.length > 1 ? ' joueurs' : ' joueur') + ' · Plus récents en premier'
      : term ? 'Aucun résultat' : code === 'none' ? 'Tous les joueurs ont un groupe.' : 'Aucun joueur';
    list.replaceChildren();
    list.scrollTop = 0;
    for (const p of visible) {
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = p.pseudo;
      const date = document.createElement('small');
      date.textContent = p.createdAt ? joined.format(p.createdAt) : '';
      date.setAttribute('aria-label', date.textContent ? 'Inscription le ' + date.textContent : 'Date inconnue');
      const real = document.createElement('span');
      real.textContent = p.realName || 'Nom non renseigné';
      const memberships = document.createElement('span');
      memberships.className = 'directory-membership';
      memberships.textContent = p.groups.map(g => g.name).join(' · ') || 'Sans groupe';
      row.append(name, date, real, memberships);
      if (selected) {
        row.append(action('Retirer', () => {
          if (window.confirm('Retirer ' + p.pseudo + ' du groupe ' + selected.name + ' ?'))
            runAdmin(() => getStore().groups.removeMember(selected.code, p.pid));
        }));
      } else if (!p.groups.length && adminGroups.length) {
        const assign = action('Affecter', () => {
          const choice = document.createElement('select');
          choice.setAttribute('aria-label', 'Choisir un groupe pour ' + p.pseudo);
          choice.append(option('Choisir un groupe…',''), ...adminGroups.map(g => option(g.name,g.code)));
          choice.onchange = () => {
            const target = adminGroups.find(g => g.code === choice.value);
            if (target && window.confirm('Ajouter ' + p.pseudo + ' au groupe ' + target.name + ' ?'))
              runAdmin(() => getStore().groups.addMember(target.code, p.pid));
            else choice.value = '';
          };
          assign.replaceWith(choice);
          choice.focus();
        });
        row.append(assign);
      }
      list.append(row);
    }
  }
  async function loadAdmin() {
    const store = getStore();
    if (!admin.open || !store?.isAdmin?.()) return;
    const prev = requestedGroup || groupSelect.value;
    requestedGroup = '';
    clearDirectory();
    const request = directoryRequest;
    admin.querySelector('[data-prepare-release]').hidden = store.secureLaunch;
    admin.querySelector('[data-launch-export]').hidden = store.secureLaunch;
    admin.querySelector('[data-open-release]').hidden =
      !store.secureLaunch || store.releaseOpen || Date.now() < Date.parse('2026-12-05T00:00:00+01:00');
    directory.hidden = !store.secureLaunch;
    admin.querySelector('[data-launch-report]').hidden = !store.secureLaunch;
    const roster = admin.querySelector('[data-roster]');
    roster.hidden = true;
    if (!store.secureLaunch) return;
    const valid = () => request === directoryRequest && admin.open && store === getStore() && store.isAdmin();
    status.textContent = 'Chargement des joueurs…';
    refresh.disabled = true;
    try {
      const result = await groupDirectory(store);
      if (!valid()) return;
      adminGroups = result.groups;
      players = result.players;
      accounts = Object.fromEntries(players.map(p => [p.pid, {pseudo:p.pseudo}]));
      groupSelect.replaceChildren(option('Tous les groupes',''), option('Sans groupe','none'),
        ...adminGroups.map(g => option(g.name, g.code)));
      if (prev === 'none' || adminGroups.some(g => g.code === prev)) groupSelect.value = prev;
      $('#launch-pseudos').replaceChildren(...players.map(p => option(p.pseudo, p.pseudo)));
      filters[0].querySelector('b').textContent = players.length;
      filters[1].querySelector('b').textContent = players.filter(p => !p.groups.length).length;
      roster.hidden = false;
      refresh.disabled = false;
      showMembers();
    } catch {
      if (!valid()) return;
      refresh.disabled = false;
      status.textContent = 'Liste indisponible. Réessaie avec Actualiser.';
    }
  }
  refresh.onclick = loadAdmin;
  search.oninput = showMembers;
  groupSelect.onchange = () => { tools.querySelector('form').reset(); showMembers(); };
  filters.forEach(button => button.onclick = () => {
    groupSelect.value = button.dataset.filter;
    groupSelect.onchange();
  });
  async function runAdmin(fn) {
    if (busy || !getStore()?.isAdmin?.()) return;
    busy = true;
    try {
      await fn();
      await loadAdmin();
      await refreshGroups();
    } catch (e) {
      notify(e.message);
    } finally {
      busy = false;
    }
  }
  async function release(open) {
    const store = getStore();
    if (!store.isAdmin() || (open && currentDay() < 0)) return;
    if (
      !window.confirm(
        open
          ? 'Ouvrir les invitations à tous les membres ?'
          : 'Activer les règles de confidentialité et préparer les groupes ?',
      )
    )
      return;
    if (!store.secureLaunch) await store.groups.prepareAnonymousGouves((i,total)=>notify('Conservation des gouves · '+i+'/'+total));
    await store.F.setDoc(store.F.doc(store.db, 'gameConfig', 'launch'), { secure: true, open });
    location.reload();
  }
  admin.querySelector('[data-launch-export]').onclick = async (e) => {
    const button = e.target,
      s = getStore(),
      F = s.F;
    if (!s.isAdmin() || s.secureLaunch) return;
    button.disabled = true;
    try {
      async function collection(...path) {
        const result = {},
          ref = F.collection(s.db, ...path);
        let cursor;
        do {
          const parts = [F.orderBy(F.documentId()), F.limit(100)];
          if (cursor) parts.push(F.startAfter(cursor));
          const page = await F.getDocsFromServer(F.query(ref, ...parts));
          for (const d of page.docs) result[d.id] = d.data();
          cursor = page.size === 100 ? page.docs.at(-1) : null;
        } while (cursor);
        return result;
      }
      const [players, pronos, votes, groups, portraits, protectedTeams] = await Promise.all([
        collection('players'),
        collection('pronos'),
        collection('teamVotes'),
        collection('groups'),
        Promise.all(
          Object.keys(await s.registeredPlayers()).map(async (id) => [
            id,
            (await F.getDocFromServer(F.doc(s.db, 'portraits', id))).data() || null,
          ]),
        ),
        collection('protectedTeams'),
      ]);
      for (const code of Object.keys(groups)) {
        const sections = ['members', 'teams', 'l1', 'l2', 'weeks'];
        const entries = await Promise.all(
          sections.map(async (key) => [key, await collection('groups', code, key)]),
        );
        Object.assign(groups[code], Object.fromEntries(entries));
      }
      const data = {
        savedAt: new Date().toISOString(),
        players,
        pronos,
        votes,
        groups,
        portraits: Object.fromEntries(portraits),
        protectedTeams,
      };
      const link = document.createElement('a'),
        url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      link.href = url;
      link.download = 'prone-ton-president-avant-lancement.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(Object.keys(players).length + ' comptes · ' + Object.keys(votes).length + ' votes exportés.');
    } catch {
      notify('Sauvegarde indisponible.');
    } finally {
      button.disabled = false;
    }
  };
  admin.querySelector('[data-prepare-release]').onclick = () =>
    release(false).catch((e) => {
      console.error('Préparation du lancement interrompue', e);
      notify('Préparation interrompue (' + (e.code || 'connexion') + '). Tu peux la reprendre sans doublon.');
    });
  admin.querySelector('[data-open-release]').onclick = () => release(true).catch((e) => notify(e.message));
  admin.querySelector('[data-roster] form').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target,
      report = admin.querySelector('[data-roster] [role=status]');
    runAdmin(async () => {
      const rows = form.elements.roster.value
        .trim()
        .split(/\n+/)
        .map((line) => line.split(/[/|]/).map((s) => s.trim()));
      if (rows.some((r) => r.length !== 3 || r[0].length < 2 || r[0].length > 48 || !r[1]))
        throw Error('Format : Groupe / Capitaine / Membres');
      const existing = new Map(adminGroups.map((g) => [g.name, g.code]));
      const ids = new Map(
        Object.entries(accounts).map(([id, a]) => [a.pseudo.normalize('NFC').toLocaleLowerCase('fr'), id]),
      );
      const pending = [];
      for (const [name, captain, list] of rows) {
        let code = existing.get(name);
        if (!code) {
          code = await getStore().groups.createGroup(name);
          existing.set(name, code);
        }
        for (const pseudo of new Set([
          captain,
          ...list
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean),
        ])) {
          const id = ids.get(pseudo.normalize('NFC').toLocaleLowerCase('fr'));
          if (!id) {
            pending.push(pseudo + ' (' + name + ')');
            continue;
          }
          await getStore().groups.addMember(code, id);
          if (pseudo === captain) {
            const s = getStore();
            await s.F.updateDoc(s.F.doc(s.db, 'groups', code), { captain: id });
          }
        }
      }
      report.textContent = pending.length ? 'À inviter : ' + pending.join(', ') : 'Groupes prêts.';
    });
  };
  admin.querySelector('[data-launch-report]').ontoggle = async (e) => {
    if (!e.target.open || !getStore().isAdmin()) return;
    const s = getStore(),
      box = e.target.querySelector('div');
    try {
      const [activity, stats] = await Promise.all(
        ['quizActivity', 'launchStats'].map((c) => s.F.getDocsFromServer(s.F.collection(s.db, c))),
      );
      const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
      const byDay = new Map(),
        counts = new Map(stats.docs.map((d) => [d.id, d.data()]));
      for (const d of activity.docs)
        for (const ts of Object.values(d.data().playedAt)) {
          const key = calendar.format(ts.toDate());
          if (!byDay.has(key)) byDay.set(key, new Set());
          byDay.get(key).add(d.id);
        }
      const table = document.createElement('table');
      for (const values of [
        ['Date', 'Joueurs du quiz', 'Invités', 'Revenus à J+1', 'Partages', 'Copies'],
        ...[...new Set([...byDay.keys(), ...counts.keys()])].sort().map((key) => {
          const current = byDay.get(key) || new Set(),
            next = new Date(key + 'T12:00:00Z');
          next.setUTCDate(next.getUTCDate() + 1);
          const tomorrow = calendar.format(next),
            following = byDay.get(tomorrow) || new Set(),
            stat = counts.get(key) || {};
          return [
            key,
            current.size,
            stat.guestAnswers || 0,
            tomorrow > calendar.format(new Date())
              ? '—'
              : [...current].filter((id) => following.has(id)).length + '/' + current.size,
            stat.shares || 0,
            stat.copies || 0,
          ];
        }),
      ]) {
        const row = table.insertRow();
        for (const value of values) row.insertCell().textContent = value;
      }
      box.replaceChildren(table);
    } catch {
      box.textContent = 'Mesures indisponibles.';
    }
  };
  admin.querySelector('[data-backup-votes]').onclick=async event=>{
    const button=event.currentTarget, store=getStore();
    if(!store?.isAdmin() || busy || !window.confirm('Exporter les cartes et les bulletins actuels ? Ce fichier contient des données privées : conserve-le localement.'))return;
    busy=true;button.disabled=true;
    const status=admin.querySelector('[data-backup-status]');
    try {
      const {F,db}=store;
      const [cards,ballots]=await Promise.all([
        F.getDocsFromServer(F.collection(db,'gouveCards')),
        F.getDocsFromServer(F.collection(db,'gouveVotes'))
      ]);
      const map=s=>Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));
      const backup={schema:1,savedAt:new Date().toISOString(),gouveCards:map(cards),gouveVotes:map(ballots)};
      const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));
      link.href=url;link.download='sauvegarde-gouves-votes-'+new Date().toISOString().slice(0,10)+'.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      status.textContent=cards.size+' cartes et '+ballots.size+' bulletins exportés. Vérifie le fichier téléchargé.';
    }catch(error){status.textContent='Sauvegarde impossible : '+error.message;}
    finally{busy=false;button.disabled=false;}
  };
  $('#profile-ranking-admin [data-publish-ranking]').onclick = async event => {
    const button=event.currentTarget, status=$('#profile-ranking-admin [data-ranking-publish-status]');
    if(!getStore()?.isAdmin() || button.disabled)return;
    button.disabled=true; status.textContent='Calcul du classement…';
    try {
      const result=await publishRanking(getStore());
      status.textContent='Classement publié · '+result.players+' joueurs · environ '+result.reads+' lectures de documents.';
    } catch(error) { status.textContent='Publication impossible : '+error.message; }
    finally {button.disabled=false;}
  };
  const diagnostic=admin.querySelector('[data-read-diagnostic]'), diagnosticStatus=diagnostic.querySelector('[data-read-status]');
  function renderReads() {
    if(!getStore()?.isAdmin() || !diagnostic.open)return;
    const m=getStore().readMeter?.snapshot();
    diagnosticStatus.textContent=m ? 'Depuis '+new Date(m.since).toLocaleTimeString('fr-FR')+' : '+m.serverDocuments+' lectures serveur estimées · '+m.cacheDocuments+' documents du cache · '+m.requests+' requêtes réussies · '+m.listenerEvents+' événements d’écoute · '+m.transactionReads+' lectures transactionnelles.' : 'Mesures indisponibles.';
  }
  diagnostic.addEventListener('toggle',renderReads);
  diagnostic.querySelector('[data-read-refresh]').onclick=renderReads;
  diagnostic.querySelector('[data-read-reset]').onclick=()=>{if(getStore()?.isAdmin()){getStore().readMeter?.reset();renderReads();}};
  const counterStatus=admin.querySelector('[data-counter-status]');
  admin.querySelector('[data-counter-check]').onclick=async event=>{
    const button=event.currentTarget, store=getStore();
    if(!store?.isAdmin() || button.disabled)return;
    button.disabled=true;
    try {
      const snap=await store.F.getDocFromServer(store.F.doc(store.db,'gameConfig','voteCounters'));
      const phase=snap.data()?.phase || 'legacy';
      counterStatus.textContent=phase==='active'?'Compteurs actifs · lectures optimisées.':phase==='frozen'?'Maintenance en cours · votes suspendus.':'Compteurs non activés · ancienne lecture des votes.';
    }catch(error){counterStatus.textContent='État indisponible : '+error.message;}
    finally{button.disabled=false;}
  };
  for(const [selector,operation,confirmation] of [
    ['[data-counter-rebuild]',rebuildCounters,'Suspendre temporairement les votes et reconstruire les compteurs ?'],
    ['[data-counter-activate]',verifyAndActivateCounters,'Vérifier puis activer les compteurs ? Les anciens clients devront être actualisés.']
  ]) {
    admin.querySelector(selector).onclick=async()=>{
      if(!getStore()?.isAdmin() || busy || !window.confirm(confirmation))return;
      busy=true;
      const buttons=admin.querySelectorAll('[data-counter-rebuild],[data-counter-activate]');
      buttons.forEach(b=>b.disabled=true);
      counterStatus.textContent='Opération en cours…';
      try {
        const result=await operation(getStore(),(done,total)=>{counterStatus.textContent='Cartes recalculées : '+done+'/'+total;});
        counterStatus.textContent=selector.includes('rebuild')?'Reconstruction terminée · '+result.cards+' cartes · votes suspendus jusqu’à activation.':'Compteurs actifs · '+result.cards+' cartes vérifiées.';
      } catch(error) {counterStatus.textContent='Opération interrompue : '+error.message+' · vérifier l’état avant de reprendre.';}
      finally {busy=false;buttons.forEach(b=>b.disabled=false);}
    };
  }
  admin.addEventListener('toggle', () => {
    if (admin.open) loadAdmin();
    else { clearDirectory(); search.value = ''; requestedGroup = ''; }
  });
  admin.querySelector('[data-add-group]').onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    runAdmin(async () => {
      requestedGroup = await getStore().groups.createGroup(f.elements.name.value);
      search.value = '';
      f.reset();
    });
  };
  admin.querySelector('[data-add-person]').onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    runAdmin(async () => {
      const found = Object.entries(accounts).find(([, a]) => a.pseudo === f.elements.pseudo.value.trim());
      if (!found) throw Error('Choisis un pseudo existant.');
      await getStore().groups.addMember(groupSelect.value, found[0]);
      f.reset();
    });
  };
  admin.querySelector('[data-admin-copy]').onclick = async () => {
    const code = groupSelect.value;
    if (code)
      try {
        await navigator.clipboard.writeText(shareUrl(code));
        notify('Lien copié.');
      } catch {
        notify('Copie indisponible.');
      }
  };
  function firstPaint() {
    invitation = pendingInvitation();
    if (
      !invitation ||
      getStore().me()?.pid ||
      (Date.now() < Date.parse('2026-12-05T08:00:00+01:00') && !preview)
    )
      return;
    offlinePreview = true;
    $('#access-intro').textContent='Chargement de ton invitation…';
  }
  return {
    connected,
    openDaily:day=>playerBonus(true,day),
    labels,
    codeNow,
    firstPaint,
    reset() {
      closeActivity();
      admin.open = false;
      admin.hidden = true;
      clearDirectory();
      search.value = '';
      ++context;
      connectedReady = false;
      closeBonus();
      player = '';
      groups = [];
      group = common;
      saveGuest(null);
      saveGuestPresident(null);
      labels();
      guestEntry();
    },
  };
}
