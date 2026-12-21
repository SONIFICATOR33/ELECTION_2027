import { GROUP_ADMIN } from './ranking-points.js';

// Only the last confirmed public game state is kept here: no PIN or private profile.
export const SESSION_KEY = 'pdm-session-v1';
const SIGNED_OUT = 'pdm-signed-out';
const empty = () => ({ players: {}, pronos: {} });
const storage = supplied => supplied || globalThis.localStorage;
const score = value => Number.isFinite(value) && value >= 0 ? value : null;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) && value.every(item => typeof item === 'string');
function validProno(value) {
  if (!object(value)) return false;
  if (['l1', 'l2'].some(key => key in value && !list(value[key]))) return false;
  if (['weeks', 'weekly', 'history', 'team'].some(key => key in value && !object(value[key]))) return false;
  if (Object.values(value.weeks || {}).some(p => !object(p) || !Array.isArray(p.top)
    || p.top.some(t => !object(t) || typeof t.id !== 'string' || !Number.isFinite(t.pct)))) return false;
  return true;
}
function validRounds(rounds) {
  return object(rounds) && Object.values(rounds).every(round => object(round)
    && Array.isArray(round.candidates) && round.candidates.every(c => object(c)
      && typeof c.id === 'string' && typeof c.name === 'string')
    && ['opening', 'closing'].every(key => !round[key] || object(round[key])
      && Array.isArray(round[key].candidates) && round[key].candidates.every(c => object(c))));
}

export function signedOut(supplied) {
  try { return storage(supplied).getItem(SIGNED_OUT) === '1'; } catch { return false; }
}
export function clearSession(supplied, logout = false) {
  try {
    const disk = storage(supplied);
    disk.removeItem(SESSION_KEY);
    if (logout) disk.setItem(SIGNED_OUT, '1');
  } catch { /* Storage can be unavailable in private browsing. */ }
}
export function allowSession(supplied) {
  try { storage(supplied).removeItem(SIGNED_OUT); } catch {}
}
export function readSession(supplied) {
  try {
    if (signedOut(supplied)) return null;
    const raw = storage(supplied).getItem(SESSION_KEY);
    if (!raw || raw.length > 1000000) return null;
    const value = JSON.parse(raw), player = value?.player;
    if (![1, 2].includes(value.schema) || !/^[a-z0-9_-]{2,20}$/.test(player?.pid || '')
      || typeof player.pseudo !== 'string' || !player.pseudo.trim() || player.pseudo.length > 24
      || !validProno(value.prono) || !validRounds(value.rounds) || !Number.isFinite(value.savedAt)) return null;
    return { ...value, scores: { points: value.schema === 1 && player.pid === GROUP_ADMIN ? null : score(value.scores?.points), thumbs: score(value.scores?.thumbs) } };
  } catch { return null; }
}
export function rememberSession({ player, prono, rounds, scores }, supplied) {
  if (!player || signedOut(supplied)) return false;
  const own = {};
  // Never persist other players, device credentials or real names in this snapshot.
  for (const field of ['l1', 'l2', 'weeks', 'weekly', 'history', 'team']) {
    if (Object.hasOwn(prono || {}, field)) own[field] = prono[field];
  }
  const value = { schema: 2, savedAt: Date.now(), player: { pid: player.pid, pseudo: player.pseudo },
    prono: own, rounds: rounds || {}, scores: { points: score(scores?.points), thumbs: score(scores?.thumbs) } };
  try {
    const raw = JSON.stringify(value);
    if (raw.length > 1000000) return false;
    storage(supplied).setItem(SESSION_KEY, raw);
    return true;
  } catch { return false; }
}

export function cachedStore(snapshot) {
  let player = snapshot?.player || null;
  const reject = async () => { throw new Error('Connexion nécessaire pour enregistrer. Réessaie dans un instant.'); };
  return {
    mode: 'firebase', readOnly: true, snapshot,
    me: () => player,
    isAdmin: () => false,
    async loadAll() { return player ? { players: { [player.pid]: { pseudo: player.pseudo } },
      pronos: { [player.pid]: structuredClone(snapshot.prono) } } : empty(); },
    watchPortrait() { return () => {}; },
    join: reject, loginAdmin: reject, save: reject, saveWeekly: reject, setPortrait: reject,
    getRealName: reject, setRealName: reject, listRealNames: reject, registeredPlayers: reject,
    listAccounts: reject, deleteAccount: reject,
    async logout() { clearSession(undefined, true); player = null; }
  };
}

// A late response must never restore a player after logout or a newer connection.
export function sessionConnection({ open, commit, failed, timeout = 15000 }) {
  let pending = null, generation = 0;
  return {
    cancel() { generation++; pending = null; },
    start() {
      if (pending) return pending;
      const request = ++generation;
      let timer;
      const load = async () => {
        const store = await open();
        const data = store.me() ? await store.loadAll(true) : empty();
        return { store, data };
      };
      const work = load().then(result => {
        if (request === generation) return commit(result.store, result.data);
      }).catch(error => { if (request === generation) failed(error); })
        .finally(() => { clearTimeout(timer); if (request === generation) pending = null; });
      // A slow connection may still succeed by itself. Offer a retry without
      // discarding that response unless a newer attempt or logout supersedes it.
      pending = Promise.race([work, new Promise(resolve => {
        timer = setTimeout(() => {
          if (request === generation) {
            pending = null;
            failed(new Error('Connexion trop lente. Réessaie.'));
          }
          resolve();
        }, timeout);
      })]);
      return pending;
    }
  };
}
