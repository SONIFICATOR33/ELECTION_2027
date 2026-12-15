export function adminAccountsView({ getStore, onChange, notify }) {
  const $ = selector => document.querySelector(selector);
  const panel = $('#admin-accounts');
  const list = $('#admin-accounts-list');
  const search = $('#admin-account-search');
  const status = $('#admin-accounts-status');
  const reload = $('#admin-accounts-reload');
  const dialog = $('#delete-account-dialog');
  const form = $('#delete-account-form');
  const confirmation = $('#delete-account-pseudo');
  const submit = $('#delete-account-submit');
  const cancel = $('#delete-account-cancel');
  const error = $('#delete-account-status');
  const resetDialog = $('#reset-pin-dialog');
  const pinInput = $('#reset-pin-value');
  const pinStatus = $('#reset-pin-status');
  const pinCancel = $('#reset-pin-cancel');
  const pinSubmit = $('#reset-pin-submit');
  let resetTarget = null, resetting = false;
  let accounts = [], selected = null, generation = 0, pending = false;
  const date = value => value ? new Date(value).toLocaleDateString('fr-FR') : 'date inconnue';
  const normalize = value => value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  function render() {
    const term = normalize(search.value.trim());
    const visible = accounts.filter(account => normalize(account.pseudo + ' ' + account.realName).includes(term));
    list.replaceChildren();
    for (const account of visible) {
      const row = document.createElement('li');
      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = account.pseudo;
      details.append(title);
      for (const text of [account.realName,
        'Inscription le ' + date(account.createdAt),
        `${account.pronos}/3 pronos · ${account.teamRoles}/13 postes · ${account.bonuses} bonus`,
        account.updatedAt ? 'Dernier enregistrement le ' + date(account.updatedAt) : '',
        account.deleting ? 'Suppression à terminer' : '']) {
        if (!text) continue;
        const line = document.createElement('p');
        line.className = 'fine'; line.textContent = text;
        details.append(line);
      }
      row.append(details);
      if (account.pid !== 'vince') {
        const controls = document.createElement('div');
        controls.className = 'account-controls';
        if (!account.deleting) {
          const reset = document.createElement('button');
          reset.type = 'button'; reset.className = 'ghost';
          reset.textContent = 'Réinitialiser le code';
          reset.setAttribute('aria-label', 'Réinitialiser le code de ' + account.pseudo);
          reset.onclick = () => {
            resetTarget = account;
            $('#reset-pin-name').textContent = account.pseudo;
            pinInput.value = ''; pinStatus.textContent = '';
            resetDialog.showModal(); pinInput.focus();
          };
          controls.append(reset);
        }
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'ghost account-delete';
        button.textContent = account.deleting ? 'Terminer' : 'Supprimer';
        button.setAttribute('aria-label', button.textContent + ' le compte ' + account.pseudo);
        button.onclick = () => {
          selected = account;
          $('#delete-account-name').textContent = account.pseudo;
          $('#delete-account-details').textContent = 'Inscription le ' + date(account.createdAt)
            + ` · ${account.pronos}/3 pronos · ${account.teamRoles}/13 postes`;
          confirmation.value = ''; error.textContent = ''; submit.disabled = true;
          dialog.showModal();
          cancel.focus();
        };
        controls.append(button);
        row.append(controls);
      }
      list.append(row);
    }
    status.textContent = visible.length ? `${visible.length} compte${visible.length > 1 ? 's' : ''}` : 'Aucun compte trouvé.';
  }

  async function load() {
    const store = getStore(), request = ++generation;
    if (!store.isAdmin?.()) return;
    accounts = []; list.replaceChildren();
    status.textContent = 'Chargement des comptes…'; reload.disabled = true;
    try {
      const result = await store.listAccounts();
      if (request !== generation || store !== getStore() || !store.isAdmin()) return;
      accounts = result;
      render();
    } catch {
      if (request === generation) status.textContent = 'Impossible de charger les comptes. Actualise pour réessayer.';
    } finally {
      if (request === generation) reload.disabled = false;
    }
  }

  pinCancel.onclick = () => resetDialog.close();
  resetDialog.addEventListener('cancel', event => { if (resetting) event.preventDefault(); });
  resetDialog.addEventListener('close', () => { pinInput.value = ''; resetTarget = null; });
  $('#reset-pin-form').addEventListener('submit', async event => {
    event.preventDefault();
    const store = getStore(), account = resetTarget;
    if (resetting || !account || !store.isAdmin() || !pinInput.reportValidity()) return;
    resetting = true;
    pinInput.disabled = pinSubmit.disabled = pinCancel.disabled = true;
    pinStatus.textContent = 'Enregistrement…';
    try {
      await store.resetAccountPin(account, pinInput.value);
      if (store !== getStore() || !store.isAdmin() || account !== resetTarget) return;
      resetDialog.close();
      notify('Le nouveau code de ' + account.pseudo + ' est enregistré.');
      await load();
    } catch (failure) {
      pinStatus.textContent = failure.code === 'permission-denied'
        ? 'Code refusé. Choisis un code différent et vérifie que les règles Firebase sont publiées.'
        : failure.message || 'Impossible d’enregistrer le code.';
    } finally {
      resetting = false;
      pinInput.disabled = pinSubmit.disabled = pinCancel.disabled = false;
    }
  });

  search.addEventListener('input', render);
  reload.onclick = load;
  panel.addEventListener('toggle', () => { if (panel.open) load(); });
  cancel.onclick = () => dialog.close();
  dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
  dialog.addEventListener('close', () => { if (!pending) selected = null; });
  confirmation.addEventListener('input', () => {
    submit.disabled = pending || confirmation.value.trim() !== selected?.pseudo;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !selected || confirmation.value.trim() !== selected.pseudo) return;
    const account = selected, store = getStore();
    pending = true;
    submit.disabled = cancel.disabled = confirmation.disabled = true;
    error.textContent = 'Suppression en cours…';
    try {
      await store.deleteAccount(account);
      dialog.close();
      if (store !== getStore() || !store.isAdmin()) return;
      notify('Le compte ' + account.pseudo + ' a été supprimé.');
      onChange();
      await load();
    } catch (failure) {
      error.textContent = failure.code === 'permission-denied'
        ? 'Suppression refusée. Vérifie ta connexion Google administrateur et l’activation des règles Firebase.'
        : 'Suppression interrompue. Réessaie pour terminer. ' + (failure.message || '');
    } finally {
      pending = false;
      cancel.disabled = confirmation.disabled = false;
      submit.disabled = !dialog.open || confirmation.value.trim() !== selected?.pseudo;
      if (!dialog.open) selected = null;
    }
  });

  return {
    open(isAdmin) { panel.hidden = !isAdmin; },
    close() {
      generation++;
      resetDialog.close(); resetTarget = null; pinInput.value = '';
      panel.hidden = true; panel.open = false;
      accounts = []; list.replaceChildren(); search.value = ''; status.textContent = '';
      dialog.close();
    }
  };
}
