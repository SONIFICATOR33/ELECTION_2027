// Une annonce par édition et par joueur sur cet appareil, après connexion.
export function castingNews(dialog, { onExplore, storage = () => localStorage } = {}) {
  const shown = new Set();
  let activeKey = null;
  dialog.addEventListener('close', () => {
    if (!activeKey) return;
    try { storage().setItem(activeKey, '1'); } catch { /* L'annonce reste acquittée pour cette session. */ }
    activeKey = null;
    if (dialog.returnValue === 'team') onExplore?.();
  });
  return {
    show(pid) {
      if (!pid || dialog.open) return;
      const key = 'pdm-casting-news:' + dialog.dataset.edition + ':' + pid;
      if (shown.has(key)) return;
      try { if (storage().getItem(key) === '1') return; } catch { /* Stockage privé indisponible. */ }
      dialog.returnValue = '';
      dialog.showModal();
      activeKey = key;
      shown.add(key);
    }
  };
}
