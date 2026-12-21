import { activeGroupCode, activeGroups } from './group-aliases.js';
import { launchGroups } from './launch-groups.js';
import { anonymousGouves } from './anonymous-gouves.js';
import { LOCK1, LOCK2, LOCKGP } from './data.js';
import { monthKey } from './history.js';
import { normalizeTeam, hasTeam, sameTeam, sameLeaders } from './team-state.js';
import { teamVotesStore } from './team-votes.js';

export const GROUP_CODE = /^[a-f0-9]{32}$/;
export { GROUP_ADMIN } from './ranking-points.js';
export const COMMON_GROUP = 'e1ec7100202700000000000000000001';
export const STAGES = [
  ['l1', 'Ancienne étape janvier · archive sans points', LOCK1],
  ['l2', '500 parrainages', LOCK2],
  ['weeks', 'Top 5 du 1er tour et Président', LOCKGP]
];
const ACTIVE_STAGES = STAGES.filter(([stage]) => stage !== 'l1');

export function groupsStore(store) {
  const { F, db } = store;
  const pid = () => {
    if (!store.me()) throw new Error('Choisis ton pseudo pour rejoindre un groupe.');
    return store.me().pid;
  };
  const doc = (...p) => F.doc(db, ...p);
  const group = code => doc('groups', code);
  const members = code => F.collection(db, 'groups', code, 'members');
  const member = code => doc('groups', code, 'members', pid());
  const settings = () => doc('players', pid(), 'settings', 'groups');
  const entry = (code, stage) => doc('groups', code, stage, pid());
  const comments = (code, team) => F.collection(db, 'groups', code, 'teams', team, 'comments');

  async function join(code, name, common = false) {
    if (!GROUP_CODE.test(code)) throw new Error('Ce lien d’invitation est invalide.');
    const joined = await F.runTransaction(db, async tx => {
      const [g, s] = await Promise.all([tx.get(group(code)), tx.get(settings())]);
      const list = s.data()?.groups || {};
      if (Object.hasOwn(list, code)) {
        if (!common || !list[code]) return false;
        const membership = await tx.get(member(code));
        return !membership.data()?.shared;
      }
      if (Object.keys(list).length >= 10) throw new Error('Tu as déjà rejoint dix groupes.');
      if (name && !(common && g.exists())) {
        if (g.exists()) throw new Error('Impossible de créer le groupe. Réessaie.');
        tx.set(group(code), { name, creator: pid() });
      } else if (!g.exists()) throw new Error('Ce groupe est introuvable.');
      tx.set(member(code), { pseudo: store.me().pseudo, shared: false, submitted: [] });
      tx.set(settings(), { groups: { ...list, [code]: common } });
      return true;
    });
    return joined;
  }

  const launch = launchGroups(store);
  const anonymous = anonymousGouves(store);
  const votes = teamVotesStore({ F, db, me: () => store.me(), secured:()=>Boolean(store.secureLaunch) });
  let commonEnrollment;
  return {
    ...launch,
    ...anonymous,
    ...votes,
    watchGame: (update,fail) => anonymous.watchAnonymousGame(update,fail),
    setTeamVote: (...args) => store.secureLaunch ? anonymous.setAnonymousVote(...args) : votes.setTeamVote(...args),
    removeTeamVote: (...args) => store.secureLaunch ? anonymous.removeAnonymousVote(...args) : votes.removeTeamVote(...args),
    receivedThumbs: (...args) => store.secureLaunch ? anonymous.anonymousThumbs(...args) : votes.receivedThumbs(...args),
    ensureCommonGroup() {
      commonEnrollment ||= join(COMMON_GROUP, 'Tous les joueurs', true)
        .then(async () => {
          if (store.secureLaunch) { await anonymous.ensureGouveIdentity(); return this.publishPronos(COMMON_GROUP); }
          const groups = await this.list();
          await Promise.all(groups.map(group => this.publishPronos(group.code)));
        })
        .catch(error => { commonEnrollment = null; throw error; });
      return commonEnrollment;
    },
    resetEnrollment() { commonEnrollment = null; },
    async create(name) {
      if (!store.isAdmin?.()) throw new Error('Seul Vince connecté avec Google peut créer un groupe.');
      const title = name.trim();
      if (title.length < 2 || title.length > 48) throw new Error('Choisis un nom de 2 à 48 caractères.');
      const code = crypto.randomUUID().replaceAll('-', '');
      await join(code, title);
      await this.publishPronos(code);
      return code;
    },
    async join(code) {
      code = activeGroupCode(code);
      if (store.secureLaunch) { await launch.addMember(code, pid()); return code; }
      await join(code);
      await this.publishPronos(code);
      return code;
    },
    async list() {
      const snap = await F.getDoc(settings());
      return activeGroups(await Promise.all(Object.entries(snap.data()?.groups || {}).map(async ([code, shared]) => {
        const g = await F.getDoc(group(code));
        return { code, name: g.data()?.name || 'Groupe', captain: g.data()?.captain || '', shared };
      })));
    },
    async publishPronos(code) {
      await F.runTransaction(db, async tx => {
        const [s, p] = await Promise.all([tx.get(settings()), tx.get(doc('pronos', pid()))]);
        const list = s.data()?.groups || {};
        if (!Object.hasOwn(list, code)) throw new Error('Rejoins d’abord ce groupe.');
        const values = p.data() || {};
        for (const [stage] of ACTIVE_STAGES) {
          if (hasStage(values, stage)) tx.set(entry(code, stage), sharedStage(values, stage));
        }
        // Ces champs restent présents pour les anciennes versions du jeu.
        tx.update(member(code), { shared: true, submitted: submitted(values) });
        tx.set(settings(), { groups: { ...list, [code]: true } });
      });
    },
    async syncSharedTeam(team, onlyMissing, expected) {
      if (store.secureLaunch) return anonymous.saveAnonymousTeam(team,onlyMissing,expected);
      const player = pid();
      const prefs = doc('players', player, 'settings', 'groups');
      const canonical = doc('pronos', player);
      return F.runTransaction(db, async tx => {
        const [settingsSnapshot, saved] = await Promise.all([tx.get(prefs), tx.get(canonical)]);
        if (saved.data()?.teamOpen === false) return launch.saveRestricted(tx, canonical, team, onlyMissing, expected);
        const allCodes=Object.keys(settingsSnapshot.data()?.groups || {});
        const groups=store.secureLaunch && Object.hasOwn(saved.data() || {},'team') ? allCodes.filter(code => code===COMMON_GROUP) : allCodes;
        const refs = groups.map(code => doc('groups', code, 'teams', player));
        const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
        const hasSaved = Object.hasOwn(saved.data() || {}, 'team');
        // Au chargement, le compte fait foi. Les anciennes copies et le brouillon
        // local servent à migrer un compte qui n'a pas encore de sauvegarde.
        const previous = hasSaved ? saved.data().team : snapshots.find(s => hasTeam(s.data()?.value))?.data()?.value;
        if (!onlyMissing && expected !== undefined && !sameTeam(previous, expected)) {
          throw new Error('Ton gouve a changé sur un autre appareil. Rouvre le jeu pour vérifier sa composition.');
        }
        const source = onlyMissing
          ? hasSaved ? saved.data().team : hasTeam(team) ? team
            : snapshots.find(snapshot => hasTeam(snapshot.data()?.value))?.data()?.value
          : team;
        const value = hasTeam(source) ? normalizeTeam(source) : null;
        if (saved.exists() && ((!hasSaved && value) || (!onlyMissing && (!hasSaved || !sameTeam(saved.data().team, value))))) {
          const patch = { team: value, updatedAt: F.serverTimestamp() };
          if (!onlyMissing && hasTeam(previous) && !sameLeaders(previous, value)) {
            patch.teamResetAt = F.serverTimestamp();
          }
          tx.update(canonical, patch);
        }
        refs.forEach((ref, index) => {
          if(store.secureLaunch && groups[index]!==COMMON_GROUP) return;
          const snapshot = snapshots[index];
          if (value && (!snapshot.exists() || !sameTeam(snapshot.data().value, value))) tx.set(ref, { value });
          else if (!value && snapshot.exists()) tx.delete(ref);
        });
        return value;
      });
    },
    watchTeams(code, update, fail) {
      return F.onSnapshot(F.collection(db, 'groups', code, 'teams'), { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache) update(Object.fromEntries(snapshot.docs.map(d => [d.id, d.data().value])));
      }, fail);
    },
    watchPronos(update, fail) {
      return F.onSnapshot(F.collection(db, 'pronos'), { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache) update(Object.fromEntries(snapshot.docs.map(d => [d.id, d.data()])));
      }, fail);
    },
    watchTeamComments(code, team, update, fail) {
      const recent = F.query(comments(code, team), F.orderBy('createdAt', 'desc'), F.limit(50));
      return F.onSnapshot(recent, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache) {
          update(snapshot.docs.map(item => ({ ...item.data(), id: item.id })).reverse());
        }
      }, fail);
    },
    async addTeamComment(code, team, text) {
      await F.addDoc(comments(code, team), {
        author: pid(), pseudo: store.me().pseudo, text, createdAt: F.serverTimestamp()
      });
    },
    async deleteTeamComment(code, team, id) {
      await F.deleteDoc(F.doc(comments(code, team), id));
    },
    async load(code) {
      const unavailable = [];
      const readStage = ([stage]) => F.getDocs(F.collection(db, 'groups', code, stage)).catch(err => {
        if (err.code !== 'permission-denied') throw err;
        unavailable.push(stage);
        return null;
      });
      // La lecture directe inclut les anciens comptes sans copie publique.
      const readPronos = F.getDocs(F.collection(db, 'pronos')).catch(err => {
        if (err.code === 'permission-denied') return null;
        throw err;
      });
      const [m, teams, canonical, ...entries] = await Promise.all([
        F.getDocs(members(code)),
        F.getDocs(F.collection(db, 'groups', code, 'teams')),
        readPronos,
        ...STAGES.map(readStage)
      ]);
      const players = Object.fromEntries(m.docs.map(d => [d.id, d.data()]));
      const pronos = {};
      entries.forEach((snapshot, i) => {
        if (!snapshot) return;
        const stage = STAGES[i][0];
        for (const d of snapshot.docs) {
          if (!Object.hasOwn(players, d.id)) continue;
          pronos[d.id] ||= {};
          const entry = d.data();
          pronos[d.id][stage] = entry.value;
          if (entry.history) (pronos[d.id].history ||= {})[stage] = entry.history;
          if (entry.at) pronos[d.id][stage + 'at'] = entry.at;
        }
      });
      return {
        players, pronos, teams: Object.fromEntries(teams.docs.map(d => [d.id, d.data().value])),
        canonical: canonical ? Object.fromEntries(canonical.docs.map(d => [d.id, d.data()])) : null,
        unavailable
      };
    },
    async writeProno(ref, patch, gp, week, month = monthKey(Date.now())) {
      if (Object.hasOwn(patch, 'l1') || Object.hasOwn(patch, 'l1at')) throw new Error('L’étape janvier est archivée, sans points.');
      await F.runTransaction(db, async tx => {
        const [s, p] = await Promise.all([tx.get(settings()), tx.get(ref)]);
        const data = p.data() || {};
        const change = { ...patch, updatedAt: F.serverTimestamp() };
        const stage = gp ? 'weeks' : Object.hasOwn(patch, 'l1') ? 'l1' : 'l2';
        const value = gp ? { ...data.weeks, [week]: gp } : patch[stage];
        if (gp) change.weeks = value;
        change.history = { ...data.history, [stage]: { ...data.history?.[stage], [month]: gp || value } };
        tx.update(ref, change);
        const next = { ...data, ...change, [stage]: value };
        for (const code of Object.keys(s.data()?.groups || {})) {
          if (store.secureLaunch && code !== COMMON_GROUP) continue;
          tx.set(entry(code, stage), sharedStage(next, stage));
          tx.update(member(code), { shared: true, submitted: submitted(next) });
        }
      });
    }
  };
}

const hasStage = (data, stage) => stage === 'weeks'
  ? Object.keys(data.weeks || {}).length > 0
  : Array.isArray(data[stage]);
const submitted = data => ACTIVE_STAGES.map(([stage]) => stage).filter(stage => hasStage(data, stage));

function sharedStage(prono, stage) {
  const result = { value: prono[stage] };
  if (prono.history?.[stage]) result.history = prono.history[stage];
  if (prono[stage + 'at']) result.at = prono[stage + 'at'];
  return result;
}

// La sauvegarde du compte prévaut aussi lorsqu'un gouvernement a été effacé.
export function visibleGameData(data, canonical = data.canonical) {
  const teams = { ...data.teams };
  for (const [pid, value] of Object.entries(canonical || {})) {
    if (!Object.hasOwn(value, 'team')) continue;
    if (hasTeam(value.team)) teams[pid] = normalizeTeam(value.team);
    else delete teams[pid];
  }
  for (const pid of Object.keys(teams)) {
    if (!Object.hasOwn(data.players, pid)) delete teams[pid];
  }
  const pronos = Object.fromEntries(Object.entries({ ...data.pronos, ...canonical })
    .filter(([pid]) => Object.hasOwn(data.players, pid)));
  return { ...data, pronos, teams };
}
