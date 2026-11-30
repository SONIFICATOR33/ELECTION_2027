const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[ch]);

export const personKey = name => String(name ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('fr').replace(/[-‐‑–’']/g, ' ').trim().replace(/\s+/g, ' ');

export function personPortrait(name, className = '') {
  const words = String(name ?? '').trim().split(/[\s-]+/).filter(Boolean);
  const initials = words.length ? words[0][0] + (words.length > 1 ? words.at(-1)[0] : '') : '—';
  return `<span class="av person-portrait ${escape(className)}" data-person-name="${escape(name || '')}" aria-hidden="true"><span>${escape(initials)}</span></span>`;
}

let portraits, pending;
export function loadPersonPortraits() {
  if (portraits) return Promise.resolve(portraits);
  if (!pending) pending = fetch(new URL('../data/people-portraits.json?v=164', import.meta.url), { signal: AbortSignal.timeout(5000) })
    .then(response => { if (!response.ok) throw new Error('Portraits indisponibles'); return response.json(); })
    .then(data => {
      const entries = Object.entries(data.people || {}).filter(([, value]) =>
        /^(?:img\/people\/[a-z0-9-]+|fiches\/img\/[a-z0-9_-]+)\.webp$/.test(value?.src));
      portraits = new Map(entries.map(([name, value]) => [personKey(name), { name, ...value }]));
      return portraits;
    }).finally(() => { pending = null; });
  return pending;
}

function safeLink(url, label) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return `<a href="${escape(parsed.href)}" target="_blank" rel="noopener">${escape(label)}</a>`;
  } catch {}
  return escape(label);
}

// Called only for a visible government. The catalogue and its images never block opening the game.
export async function hydratePersonPortraits(root) {
  if (!root?.isConnected || !root.getClientRects().length) return;
  let catalogue;
  try { catalogue = await loadPersonPortraits(); } catch { return; }
  if (!root.isConnected || !root.getClientRects().length) return;
  const credits = new Map();
  for (const element of root.querySelectorAll('[data-person-name]')) {
    const entry = catalogue.get(personKey(element.dataset.personName));
    if (!entry) continue;
    credits.set(entry.name, entry);
    if (element.querySelector('img')) continue;
    const image = document.createElement('img');
    image.className = 'person-photo';
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.width = image.height = 240;
    image.onload = () => image.classList.add('loaded');
    image.onerror = () => image.remove();
    image.src = entry.src;
    element.append(image);
  }
  const details = root.querySelector('.portrait-credits');
  if (details) {
    details.hidden = !credits.size;
    details.querySelector('ul').innerHTML = [...credits.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map(entry => `<li><strong>${escape(entry.name)}</strong> — ${escape(entry.author)} · ${safeLink(entry.licenseUrl, entry.license)} · ${safeLink(entry.source, 'Source')}</li>`).join('');
  }
}
