import { activeGroupCode } from './group-aliases.js';
import { COMMON_GROUP, GROUP_CODE } from './groups.js';

const inviteKey = 'pdm-group-invitation-v1';
const guestKey = 'pdm-group-answer-v1';
const presidentKey = 'pdm-guest-president-v1';
export function readSaved(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export function keep(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
export function invitationCode(input, base) {
  if (!input) return '';
  let value = input.trim();
  if (!GROUP_CODE.test(value)) {
    try {
      const target = new URL(value, base),
        source = new URL(base);
      if (target.origin !== source.origin || target.pathname !== source.pathname) return '';
      value = target.searchParams.get('g') || '';
    } catch {
      return '';
    }
  }
  return GROUP_CODE.test(value) && value !== COMMON_GROUP ? activeGroupCode(value) : '';
}
export function captureInvitation() {
  const url = new URL(location.href);
  if (!url.searchParams.has('g')) return;
  const code = invitationCode(url.href, location.href);
  keep(inviteKey, code ? { code, until: Date.now() + 7 * 864e5 } : null);
  url.searchParams.delete('g');
  history.replaceState(history.state, '', url);
}
export function pendingInvitation() {
  const invite = readSaved(inviteKey);
  return invite?.until > Date.now() ? activeGroupCode(invite.code) : '';
}
export function forgetInvitation() {
  keep(inviteKey, null);
}
export function guestAnswer() {
  const value = readSaved(guestKey);
  return value ? {...value, code:activeGroupCode(value.code)} : null;
}
export function saveGuest(value) {
  keep(guestKey, value);
}
export function guestPresident(code) {
  const saved = readSaved(presidentKey);
  return saved && activeGroupCode(saved.code) === activeGroupCode(code) && saved.until > Date.now() ? saved : null;
}
export function saveGuestPresident(value) {
  keep(presidentKey, value);
}
export function shareUrl(code) {
  const url = new URL(location.pathname, location.origin);
  if (code && code !== COMMON_GROUP) url.searchParams.set('g', activeGroupCode(code));
  return url.href;
}
export async function share(text, url) {
  if (navigator.share) {
    try {
      await navigator.share({ text, url });
      return 'shares';
    } catch (e) {
      if (e.name === 'AbortError') return '';
      throw e;
    }
  }
  await navigator.clipboard.writeText(text + ' ' + url);
  return 'copies';
}
