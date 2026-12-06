import { C } from './data.js';
import { adminAccountsView } from './admin-accounts-view.js';

export function accountView({ getStore, onJoin, onLogout, onAccountsChange, getParticipation, notify }) {
  const $ = selector => document.querySelector(selector);
  const accessForm = $('#access-form');
  const accessTitle = $('#access-form-title');
  const accessHelp = $('#access-help');
  const options = $('#access-options');
  const accessError = $('#access-error');
  const accessStatus = $('#access-status');
  const accessPending = $('#access-pending');
  const accessWait = $('#access-wait');
  const accessSubmit = $('#access-submit');
  const googleButton = $('#access-google');
  const googleError = $('#access-google-error');
  const codeField = accessForm.elements.pin;
  const profileForm = $('#profile-name-form');
  const nameField = profileForm.elements['real-name'];
  const nameSubmit = profileForm.querySelector('button');
  const nameStatus = $('#profile-name-status');
  const vinceNames = $('#vince-names');
  const vinceList = $('#vince-names-list');
  const vinceStatus = $('#vince-names-status');
  const pinOutput = $('#profile-pin');
  const showPin = $('#show-pin');
  let mode = '', sessionPin = '', profileRequest = 0, listRequest = 0;
  const accounts = adminAccountsView({ getStore, notify, onChange() {
    onAccountsChange();
    if ($('#v-profil').classList.contains('on')) openProfile(getStore().me(), Boolean(getStore().isAdmin?.()));
    if (vinceNames.open) loadNames();
  } });

  const lunch = $('#profile-lunch');
  const lunchStatus = $('#profile-lunch-status');
  for (const candidate of [...C].sort((a, b) => a.n.localeCompare(b.n, 'fr'))) {
    lunch.add(new Option(candidate.p + ' ' + candidate.n, candidate.id));
  }
  const lunchKey = pid => 'pdm-lunch:' + pid;
  const shareLunch = $('#profile-lunch-share');
  let publishedLunch = '';
  const lunchLabel = () => {
    shareLunch.hidden = !lunch.value && !publishedLunch;
    shareLunch.textContent = lunch.value ? 'Partager mon choix' : 'Retirer mon choix public';
  };
  lunch.addEventListener('change', () => {
    lunchLabel();
    lunchStatus.textContent = 'Valide pour mettre à jour ta fiche joueur.';
  });
  shareLunch.onclick = async () => {
    const store = getStore(), request = profileRequest, pid = store.me()?.pid;
    if (!pid || store.readOnly) return;
    const choice = lunch.value;
    lunch.disabled = shareLunch.disabled = true;
    try {
      await store.setLunch(choice);
      if (request === profileRequest) { publishedLunch = choice; lunchLabel(); }
      try { localStorage.removeItem(lunchKey(pid)); } catch {}
      if (request === profileRequest) lunchStatus.textContent = choice ? 'Choix enregistré sur ta fiche joueur.' : 'Choix retiré de ta fiche joueur.';
    } catch {
      if (request === profileRequest) lunchStatus.textContent = 'Modification non enregistrée. Réessaie.';
    } finally {
      if (request === profileRequest) lunch.disabled = shareLunch.disabled = false;
    }
  };

  async function loadLunch(player, request) {
    const store = getStore();
    lunch.disabled = shareLunch.disabled = true;
    lunch.value = '';
    publishedLunch = '';
    lunchLabel();
    if (store.readOnly) { lunchStatus.textContent = 'Connexion nécessaire.'; return; }
    lunchStatus.textContent = 'Chargement…';
    try {
      const saved = await store.getLunch(player.pid);
      if (request !== profileRequest) return;
      let previous = '';
      try { previous = localStorage.getItem(lunchKey(player.pid)) || ''; } catch {}
      publishedLunch = saved || '';
      lunch.value = saved || previous;
      if (lunch.selectedIndex < 0) lunch.selectedIndex = 0;
      lunchLabel();
      lunchStatus.textContent = saved ? 'Visible sur ta fiche joueur.' : previous ? 'Ton ancien choix est sur cet appareil. Tu peux le partager avec les joueurs.' : 'Ce choix facultatif sera visible sur ta fiche joueur.';
    } catch {
      if (request === profileRequest) lunchStatus.textContent = 'Choix public indisponible.';
    } finally {
      if (request === profileRequest) lunch.disabled = shareLunch.disabled = false;
    }
  }

  function setAccess(action, focus = true) {
    mode = action;
    $('#access-intro').hidden = Boolean(mode);
    const registration = mode === 'register';
    accessForm.reset();
    $('#register-avatars').hidden = true;
    accessError.hidden = accessPending.hidden = true;
    googleError.hidden = true;
    googleButton.hidden = getStore().mode !== 'firebase';
    accessForm.hidden = !mode;
    options.hidden = Boolean(mode);
    accessTitle.textContent = registration ? 'Créer mon compte' : 'Retrouver mon compte';
    accessHelp.textContent = registration
      ? ($('#guest-question').hidden ? 'Choisis ton pseudo et un code à quatre chiffres. Garde ce code pour te reconnecter, même sur un autre téléphone.' : 'Garde ton choix avec un pseudo et un code à quatre chiffres. Ce code te servira à te reconnecter.')
      : 'Entre le pseudo et le code de ton compte pour retrouver tes pronos et ton gouvernement.';
    codeField.autocomplete = registration ? 'new-password' : 'current-password';
    const group=$('#access-invitation').dataset.group || '';
    $('#access-group-help').hidden=!group;
    $('#access-group-help').textContent=group ? (registration ? 'Tu rejoindras '+group+' en créant ton compte.' : 'Connexion pour rejoindre '+group+'.') : '';
    accessSubmit.textContent = registration ? (group ? 'Créer mon compte et rejoindre '+group : 'S’inscrire') : 'Se reconnecter';
    if (focus) (mode ? accessForm.elements.pseudo : options.querySelector('button')).focus();
  }

  $('#v-acces').addEventListener('click', event => {
    const button = event.target.closest('[data-access]');
    if (button && accessForm.getAttribute('aria-busy') !== 'true') setAccess(button.dataset.access);
  });

  googleButton.onclick = async () => {
    if (googleButton.disabled || accessSubmit.disabled) return;
    googleError.hidden = true;
    googleButton.disabled = accessSubmit.disabled = true;
    const choices = [...options.querySelectorAll('button'), accessForm.querySelector('[data-access]')];
    choices.forEach(button => button.disabled = true);
    accessPending.hidden = false;
    accessStatus.textContent = 'Connexion Google de Vince…';
    accessWait.textContent = 'Choisis ton compte dans la fenêtre Google.';
    try {
      const player = await getStore().loginAdmin();
      sessionPin = '';
      await onJoin(player, false);
    } catch (error) {
      const messages = {
        'auth/popup-closed-by-user': 'Connexion Google annulée.',
        'auth/popup-blocked': 'Autorise la fenêtre Google, puis réessaie.',
        'auth/operation-not-allowed': 'La connexion Google doit être activée dans Firebase.',
        'auth/unauthorized-domain': 'Ce domaine doit être autorisé dans Firebase Authentication.',
        'permission-denied': 'L’accès Google de Vince doit encore être configuré dans Firebase.'
      };
      googleError.textContent = messages[error.code] || error.message || 'Connexion Google impossible. Réessaie.';
      googleError.hidden = false;
    } finally {
      googleButton.disabled = accessSubmit.disabled = false;
      choices.forEach(button => button.disabled = false);
      accessPending.hidden = true;
    }
  };

  accessForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (accessSubmit.disabled) return;
    const store = getStore();
    accessError.hidden = true;
    accessStatus.textContent = mode === 'register' ? 'Création de ton compte…' : 'Connexion en cours…';
    accessWait.textContent = 'Patiente un instant…';
    accessForm.hidden = true;
    accessPending.hidden = false;
    accessForm.setAttribute('aria-busy', 'true');
    accessSubmit.disabled = googleButton.disabled = true;
    accessForm.querySelector('[data-access]').disabled = true;
    const slow = setTimeout(() => { accessWait.textContent = 'La connexion prend un peu de temps. La vérification continue…'; }, 8000);
    try {
      if (store.fallback) throw new Error('La connexion au jeu a échoué. Recharge la page pour réessayer.');
      const pin = codeField.value;
      const avatar = mode === 'register' ? accessForm.querySelector('input[name="avatar"]:checked')?.value || 'bouc' : null;
      const player = await store.join(accessForm.elements.pseudo.value, pin, mode);
      let portraitPending = false;
      if (avatar) {
        try { localStorage.setItem('pdm-portrait:' + player.pid, avatar); localStorage.setItem('pdm-portrait:' + player.pid + ':pending', '1'); } catch {}
        try {
          await store.setPortrait(avatar);
          try { localStorage.removeItem('pdm-portrait:' + player.pid + ':pending'); } catch {}
        } catch { portraitPending = true; }
      }
      sessionPin = pin;
      clearTimeout(slow);
      accessStatus.textContent = 'Accès validé. Chargement de ton espace…';
      accessWait.textContent = 'Tu vas entrer dans le jeu automatiquement.';
      await onJoin(player, mode === 'register');
      if (portraitPending) notify('Ton avatar est affiché ici. Partage-le depuis Mon profil dès que la connexion est disponible.');
      accessForm.reset();
    } catch (error) {
      accessError.textContent = error.code ? (
        error.code === 'unavailable' ? 'La connexion au jeu est momentanément indisponible.' : error.message
      ) : error.message || 'Connexion impossible. Réessaie.';
      accessError.hidden = false;
    } finally {
      clearTimeout(slow);
      accessPending.hidden = true;
      accessForm.hidden = false;
      accessSubmit.disabled = googleButton.disabled = false;
      accessForm.querySelector('[data-access]').disabled = false;
      accessForm.removeAttribute('aria-busy');
      if (!accessError.hidden) codeField.focus();
    }
  });

  function setPinVisibility(visible) {
    pinOutput.textContent = visible ? sessionPin : '••••';
    showPin.textContent = visible ? 'Masquer' : 'Afficher';
    showPin.setAttribute('aria-pressed', String(visible));
  }
  showPin.onclick = () => setPinVisibility(Boolean(sessionPin) && showPin.getAttribute('aria-pressed') !== 'true');

  function renderParticipation() {
    const {
      pronoSummary, team, startedTeam, totalTeam
    } = getParticipation();
    const label = (filled, total, started = filled > 0) => filled === total ? 'Complet' : started ? 'Incomplet' : 'À remplir';
    $('#profile-pronos').textContent = pronoSummary;
    $('#profile-team').textContent = label(team, totalTeam, startedTeam) + ' · ' + team + '/' + totalTeam + ' postes';
  }

  function closeProfile() {
    accounts.close();
    profileRequest++;
    listRequest++;
    $('#profile-player-count-row').hidden = true;
    $('#profile-player-count').textContent = '';
    setPinVisibility(false);
    nameField.value = '';
    vinceNames.open = false;
    vinceList.replaceChildren();
  }

  async function openProfile(player, isVince) {
    accounts.open(isVince);
    const request = ++profileRequest;
    $('#profile-pseudo').textContent = player.pseudo;
    loadLunch(player, request);
    showPin.hidden = !sessionPin;
    $('#profile-pin-row').hidden = Boolean(isVince);
    $('#profile-pin-help').textContent = isVince
      ? 'Retrouve le compte Vince avec le même compte Google sur tes autres appareils.'
      : 'Utilise le même code à 4 chiffres sur tes autres appareils.';
    vinceNames.hidden = !isVince;
    const countRow = $('#profile-player-count-row');
    const count = $('#profile-player-count');
    countRow.hidden = !isVince;
    count.textContent = isVince ? 'Chargement…' : '';
    if (isVince) {
      const store = getStore();
      const players = store.mode === 'firebase'
        ? store.registeredPlayers()
        : store.loadAll().then(data => data.players);
      players.then(value => {
        if (request !== profileRequest || getStore() !== store || store.me()?.pid !== player.pid) return;
        count.textContent = Object.keys(value).length.toLocaleString('fr-FR');
      }).catch(() => {
        if (request === profileRequest) count.textContent = 'Indisponible';
      });
    }
    nameField.value = '';
    nameField.disabled = nameSubmit.disabled = true;
    nameStatus.textContent = 'Chargement…';
    renderParticipation();
    try {
      const name = await getStore().getRealName();
      if (request !== profileRequest) return;
      nameField.value = name;
      nameField.disabled = nameSubmit.disabled = false;
      nameStatus.textContent = '';
    } catch {
      if (request === profileRequest) nameStatus.textContent = 'Le nom privé est indisponible pour le moment.';
    }
  }

  profileForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (nameSubmit.disabled) return;
    const request = profileRequest;
    const value = nameField.value.trim();
    nameField.disabled = nameSubmit.disabled = true;
    nameStatus.textContent = 'Enregistrement…';
    try {
      const store = getStore();
      const pid = store.me()?.pid;
      await store.setRealName(value);
      if (request !== profileRequest) return;
      nameField.value = value;
      nameStatus.textContent = value ? 'Nom enregistré.' : 'Nom retiré.';
      if (vinceNames.open) loadNames();
    } catch {
      if (request === profileRequest) nameStatus.textContent = 'Impossible d’enregistrer ton nom. Réessaie.';
    } finally {
      if (request === profileRequest) nameField.disabled = nameSubmit.disabled = false;
    }
  });

  async function loadNames() {
    const request = ++listRequest;
    vinceList.replaceChildren();
    vinceStatus.textContent = 'Chargement…';
    try {
      const names = await getStore().listRealNames();
      if (!vinceNames.open || request !== listRequest) return;
      const list = document.createDocumentFragment();
      for (const [pseudo, name] of names.sort((a, b) => a[0].localeCompare(b[0], 'fr'))) {
        const row = document.createElement('li');
        row.textContent = pseudo + ' · ' + name;
        list.append(row);
      }
      vinceList.replaceChildren(list);
      vinceStatus.textContent = names.length ? '' : 'Aucun nom renseigné.';
    } catch {
      if (request === listRequest) vinceStatus.textContent = 'Liste indisponible pour le moment.';
    }
  }

  vinceNames.addEventListener('toggle', () => {
    if (vinceNames.open) loadNames();
    else {
      listRequest++;
      vinceList.replaceChildren();
    }
  });

  $('#logout').onclick = async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await getStore().logout();
      sessionPin = '';
      ready();
      onLogout();
    } catch {
      notify('Impossible de te déconnecter. Vérifie ta connexion.');
    } finally {
      button.disabled = false;
    }
  };

  function ready(preserveForm = false) {
    $('#access-loading').hidden = true;
    if (!preserveForm || !mode) setAccess('', false);
  }

  return { ready, openProfile, closeProfile, renderParticipation };
}
