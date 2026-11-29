export const PORTRAITS = {
  bouc: 'img/portraits/vieux-bouc-echarpe-v2.webp',
  chatte: 'img/portraits/chatoune-tricolore.webp'
};
export const PHOTO_PREFIX = 'data:image/jpeg;base64,';
export function validPortrait(value) {
  return typeof value === 'string' && (Object.hasOwn(PORTRAITS, value)
    || (value.length <= 120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)));
}
const chatounePlayers = new Set(['leslie', 'lateurne', 'colette', 'pauline']);
export function defaultPortrait(pid) {
  return chatounePlayers.has(String(pid).toLowerCase()) ? 'chatte' : 'bouc';
}
// Existing accounts could have the original default saved at registration.
export function storedPortrait(pid, value, updatedAt) {
  return value === 'bouc' && updatedAt < Date.parse('2026-11-29T17:00:00Z')
    ? defaultPortrait(pid) : value;
}
export function portraitSource(value, pid) {
  return Object.hasOwn(PORTRAITS, value) ? PORTRAITS[value] : validPortrait(value) ? value : PORTRAITS[defaultPortrait(pid)];
}
