import { applyVoteDelta } from './vote-counters.js';
import { GROUP_ADMIN } from './groups.js';
import { countTeamRoles } from './team-state.js';

const millis = value => value?.toMillis?.() || 0;
const identity = player => JSON.stringify(player.createdAt || null);

function requireAdmin(store) {
  if (!store.isAdmin()) throw new Error('Accès réservé à Vince connecté avec Google.');
}

async function* pages(F, ref, size = 100) {
  let cursor;
  do {
    const constraints = [F.orderBy(F.documentId()), F.limit(size)];
    if (cursor) constraints.push(F.startAfter(cursor));
    const page = await F.getDocsFromServer(F.query(ref, ...constraints));
    yield page.docs;
    cursor = page.size === size ? page.docs.at(-1) : null;
  } while (cursor);
}

export async function listAccounts(store) {
  requireAdmin(store);
  const { F, db } = store;
  const [pronos, profiles] = await Promise.all([
    F.getDocsFromServer(F.collection(db, 'pronos')),
    F.getDocsFromServer(F.collection(db, 'privateProfiles'))
  ]);
  const predictions = Object.fromEntries(pronos.docs.map(d => [d.id, d.data()]));
  if (store.secureLaunch) {
    const teams=await F.getDocsFromServer(F.collection(db,'protectedTeams'));
    for (const d of teams.docs) if(predictions[d.id]) predictions[d.id].team=d.data().value;
  }
  const names = Object.fromEntries(profiles.docs.map(d => [d.id, d.data().realName]));
  const accounts = [];
  for await (const docs of pages(F, F.collection(db, 'players'), 500)) {
    for (const doc of docs) {
      const player = doc.data(), prono = predictions[doc.id] || {};
      accounts.push({ pid: doc.id, pseudo: player.pseudo, realName: names[doc.id] || '',
        createdAt: millis(player.createdAt), identity: identity(player), pinVersion: player.pinVersion || 0, deleting: Boolean(player.deleting),
        updatedAt: millis(prono.updatedAt), teamRoles: countTeamRoles(prono.team),
        pronos: Number(Boolean(prono.l2?.length)) + 2 * Number(Boolean(Object.keys(prono.weeks || {}).length)),
        bonuses: Object.keys(prono.weekly || {}).length });
    }
  }
  return accounts.sort((a, b) => a.pseudo.localeCompare(b.pseudo, 'fr'));
}

export async function deleteAccount(store, account) {
  requireAdmin(store);
  const { pid } = account;
  if (!/^[a-z0-9_-]{2,20}$/.test(pid) || pid === GROUP_ADMIN) {
    throw new Error('Ce compte est protégé.');
  }
  const { F, db } = store;
  const playerRef = F.doc(db, 'players', pid);
  const phaseRef=F.doc(db,'gameConfig','voteCounters');
  const phaseOf=s=>s.data()?.phase || 'legacy';
  if(store.secureLaunch && phaseOf(await F.getDocFromServer(phaseRef))==='frozen')
    throw Error('Maintenance des votes en cours. Relance la suppression après la publication des compteurs.');
  const anonymous = store.secureLaunch ? (await F.getDocFromServer(F.doc(db,'gouveLinks',pid))).data() : null;
  const checkPlayer = snapshot => {
    if (!snapshot.exists()) return false;
    if (identity(snapshot.data()) !== account.identity || snapshot.data().pseudo !== account.pseudo) {
      throw new Error('Ce compte a changé. Actualise la liste avant de le sélectionner.');
    }
    return true;
  };
  // Block every device and new vote before removing dependent documents.
  // Retain the player until the final transaction so an interrupted cleanup is resumable.
  const started = await F.runTransaction(db, async tx => {
    const player = await tx.get(playerRef);
    if (!checkPlayer(player)) return false;
    tx.update(playerRef, { deleting: true });
    return true;
  });
  if (!started) return;

  async function remove(refs) {
    if (!refs.length) return;
    await F.runTransaction(db, async tx => {
      const player = await tx.get(playerRef);
      if (!checkPlayer(player)) return;
      if (!player.data().deleting) throw new Error('La suppression doit être relancée.');
      refs.forEach(ref => tx.delete(ref));
    });
  }

  // Queries use single-collection indexes. Pagination supports more than 500 votes/devices.
  if (anonymous) for (const field of ['team','voter']) {
    const query=F.query(F.collection(db,'gouveVotes'),F.where(field,'==',anonymous.key));
    for await (const docs of pages(F,query)) for(const vote of docs) {
      await F.runTransaction(db,async tx=>{
        const [player,phaseSnapshot,current]=await Promise.all([tx.get(playerRef),tx.get(phaseRef),tx.get(vote.ref)]);
        if(!checkPlayer(player) || !current.exists())return;
        if(!player.data().deleting)throw Error('La suppression doit être relancée.');
        const phase=phaseOf(phaseSnapshot);
        if(phase==='frozen')throw Error('Maintenance des votes en cours. Relance la suppression après la publication des compteurs.');
        const ballot=current.data();
        if(ballot.team!==anonymous.key && ballot.voter!==anonymous.key)throw Error('Bulletin modifié : relance la suppression.');
        if(phase==='active') {
          const ref=F.doc(db,'gouveCards',ballot.team), card=(await tx.get(ref)).data();
          if(!card)throw Error('Carte de gouve absente : reconstruction nécessaire.');
          const total=applyVoteDelta({points:card.points,voters:card.voters,epoch:card.epoch},ballot,null,card.epoch);
          tx.update(ref,{points:total.points,voters:total.voters});
        }
        tx.delete(vote.ref);
      });
    }
  }
  for (const [collection, field] of [['teamVotes', 'voter'], ['teamVotes', 'team'], ...(store.secureLaunch ? [['voteReceipts','voter'],['voteReceipts','team']]:[]), ['devices', 'pid']]) {
    const query = F.query(F.collection(db, collection), F.where(field, '==', pid));
    for await (const docs of pages(F, query)) await remove(docs.map(doc => doc.ref));
  }
  for await (const docs of pages(F, F.collectionGroup(db, 'comments'))) {
    const own = docs.filter(doc => {
      const path = doc.ref.path.split('/');
      return path.length === 6 && path[0] === 'groups' && path[2] === 'teams'
        && (path[3] === pid || doc.data().author === pid);
    });
    await remove(own.map(doc => doc.ref));
  }
  for await (const groups of pages(F, F.collection(db, 'groups'))) {
    for (const group of groups) {
      await remove(['l1', 'l2', 'weeks', 'teams', 'members'].map(stage =>
        F.doc(db, 'groups', group.id, stage, pid)));
    }
  }
  // Pendant le déploiement, les anciennes règles refusent cette collection.
  const visit = F.doc(db,'lastVisits',pid);
  const hasVisit = store.secureLaunch && await F.getDocFromServer(visit).then(d=>d.exists(),error=>{
    if (error.code === 'permission-denied') return false;
    throw error;
  });
  // The account and credential disappear together, after all references are cleaned.
  await remove([
    ...(hasVisit ? [visit] : []),
    ...['portraits', 'privateProfiles', 'secrets', 'pronos', ...(store.secureLaunch ? ['quizPrivate','quizActivity','quizResults','pronoDrafts','protectedTeams','groupAccess','gouveLinks']:[])].map(name => F.doc(db, name, pid)),
    ...(anonymous ? ['gouveCards','gouveOwners'].map(name=>F.doc(db,name,anonymous.key)):[]),
    F.doc(db, 'players', pid, 'settings', 'groups'), playerRef
  ]);
  store.cache = null;
}

// Annuaire privé, indépendant des pronos et de la participation au jeu.
export async function groupDirectory(store) {
  requireAdmin(store);
  const { F, db } = store;
  async function players() {
    const rows = [];
    for await (const docs of pages(F, F.collection(db, 'players'), 500)) {
      for (const doc of docs) {
        const { pseudo, createdAt, deleting } = doc.data();
        if (!deleting) rows.push({ pid: doc.id, pseudo, createdAt: millis(createdAt) });
      }
    }
    return rows;
  }
  const [rows, profiles, groups] = await Promise.all([
    players(), F.getDocsFromServer(F.collection(db, 'privateProfiles')), store.groups.listGroups()
  ]);
  requireAdmin(store);
  const names = new Map(profiles.docs.map(doc => [doc.id, doc.data().realName]));
  const byId = new Map(rows.map(row => [row.pid, { ...row, realName: names.get(row.pid) || '', groups: [] }]));
  groups.sort((a,b) => a.name.localeCompare(b.name, 'fr'));
  // Une liste incomplète ne doit jamais classer à tort un joueur « sans groupe ».
  const rosters = await Promise.all(groups.map(group => store.groups.members(group.code)));
  requireAdmin(store);
  groups.forEach((group,i) => {
    for (const pid of Object.keys(rosters[i])) byId.get(pid)?.groups.push(group);
  });
  return { groups, players: [...byId.values()].sort((a,b) =>
    b.createdAt - a.createdAt || a.pseudo.localeCompare(b.pseudo, 'fr')) };
}
