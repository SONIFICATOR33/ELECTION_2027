import { applyVoteDelta } from './vote-counters.js';
import { LOCK2 } from './data.js';
import { COMMON_GROUP } from './groups.js';
import { normalizeTeam, sameTeam, sameLeaders, hasTeam, completeTeam, canReceiveVotes } from './team-state.js';
import { teamVoteScores } from './team-votes.js';

const opaque = /^[a-f0-9]{32}$/;
export const gouveName = number => 'Vieux bouc n°' + number;

// Only the owner and shared group members receive the identity-to-card mapping.
// Public cards and ballots contain random keys, never player IDs or portraits.
export function projectGouves(data, code, viewer) {
  if (!data.cards) return data;
  const members = code === COMMON_GROUP ? {} : data.members.get(code) || {};
  const names = new Map();
  for (const [pid, link] of Object.entries(data.links))
    if (link && (pid === viewer || Object.hasOwn(members, pid))) names.set(link.key, pid);
  const players = { ...data.players }, pronos = { ...data.pronos }, teams = {}, cardTotals = {};
  for (const [key, card] of Object.entries(data.cards)) {
    const id = names.get(key) || key;
    if (!names.has(key)) players[id] = { pseudo: gouveName(card.number), anonymous: true };
    pronos[id] = { ...pronos[id], teamEpoch: card.epoch, updatedAt: card.updatedAt };
    if (hasTeam(card.value)) {
      teams[id] = card.value;
      if(data.votePhase==='active' && Number.isInteger(card.points) && Number.isInteger(card.voters)) cardTotals[id]={points:card.points,voters:card.voters};
    }
  }
  const votes = data.ballots.map(v => ({ ...v, anonymous: true,
    team: names.get(v.team) || v.team, voter: names.get(v.voter) || v.voter }));
  return { ...data, rankingPlayers: data.players, players, pronos, teams, votes, cardTotals };
}

export function anonymousGouves(store) {
  const { F, db } = store;
  const doc = (...p) => F.doc(db, ...p);
  const own = () => store.me().pid;
  const linkRef = pid => doc('gouveLinks', pid);
  const phaseRef = doc('gameConfig','voteCounters');
  const phaseOf = snapshot => snapshot.data()?.phase || 'legacy';
  function requireWritable(phase) {
    if(phase==='frozen')throw Error('Maintenance des votes en cours. Réessaie après la publication des compteurs.');
  }
  async function identity(pid = own()) {
    const key = crypto.randomUUID().replaceAll('-', '');
    return F.runTransaction(db, async tx => {
      const link = await tx.get(linkRef(pid));
      if (link.exists()) return link.data();
      const [counter, saved, privateTeam, legacy, phaseSnapshot] = await Promise.all([
        tx.get(doc('gouveCounter', 'next')), tx.get(doc('pronos', pid)),
        tx.get(doc('protectedTeams', pid)), tx.get(doc('groups', COMMON_GROUP, 'teams', pid)), tx.get(phaseRef)
      ]);
      const phase=phaseOf(phaseSnapshot); requireWritable(phase);
      const game = saved.data() || {};
      const source = game.teamOpen === false ? privateTeam.data()?.value
        : Object.hasOwn(game, 'team') ? game.team : legacy.data()?.value;
      const value = hasTeam(source) ? normalizeTeam(source) : null;
      const number = (counter.data()?.number || 0) + 1;
      tx.set(doc('gouveCounter', 'next'), { number });
      tx.set(linkRef(pid), { key, number });
      tx.set(doc('gouveOwners', key), { pid });
      tx.set(doc('protectedTeams', pid), { value });
      // No creation timestamp that can be joined to the named account's migration time.
      tx.set(doc('gouveCards', key), { number, value, epoch: 0, updatedAt: null, ...(phase==='active'?{points:0,voters:0}:{}) });
      tx.update(doc('pronos', pid), { team: null, teamOpen: false, teamComplete: completeTeam(value), updatedAt: F.serverTimestamp() });
      return { key, number };
    });
  }
  async function keyFor(id) {
    if (opaque.test(id)) return id;
    const link = await F.getDocFromServer(linkRef(id));
    if (!link.exists()) throw Error('Gouve indisponible.');
    return link.data().key;
  }
  return {
    ensureGouveIdentity: identity,
    async prepareAnonymousGouves(progress = () => {}) {
      if (!store.isAdmin()) throw Error('Accès réservé à Vince.');
      const players = await store.registeredPlayers();
      // Do not assign numbers in the alphabetic order of public player names.
      const ids = Object.keys(players).map(pid => ({pid, order: crypto.randomUUID()}))
        .sort((a,b) => a.order.localeCompare(b.order)).map(row => row.pid);
      const links = {};
      for (const [i, pid] of ids.entries()) {
        links[pid] = await identity(pid);
        progress(i + 1, ids.length);
      }
      const [legacy, cards, accounts, existing] = await Promise.all([
        F.getDocsFromServer(F.collection(db, 'teamVotes')),
        F.getDocsFromServer(F.collection(db, 'gouveCards')),
        F.getDocsFromServer(F.collection(db, 'pronos')),
        F.getDocsFromServer(F.collection(db, 'gouveVotes'))
      ]);
      const compositions = Object.fromEntries(cards.docs.map(d => [d.id,d.data()]));
      const games = Object.fromEntries(accounts.docs.map(d => [d.id,d.data()]));
      const done = new Set(existing.docs.map(d => d.id));
      let batch = F.writeBatch(db), count = 0;
      for (const row of legacy.docs) {
        const vote = row.data(), team = links[vote.team]?.key, voter = links[vote.voter]?.key;
        if (!team || !voter || team === voter || done.has(team+'~'+voter)) continue;
        const current = compositions[team];
        if (!teamVoteScores({[vote.team]:current.value}, [vote], '', games)[vote.team]) continue;
        batch.set(doc('gouveVotes',team+'~'+voter), {team,voter,rating:vote.rating ?? 1,epoch:current.epoch});
        // Each ballot checks both owners and accounts plus its card. Keep well
        // below Firestore's 20 document-access calls per atomic batch.
        if (++count === 2) { await batch.commit(); batch = F.writeBatch(db); count = 0; }
      }
      if (count) await batch.commit();
      await F.setDoc(doc('gameConfig','anonymousReady'),{ready:true});
    },
    async saveAnonymousTeam(team, onlyMissing, expected) {
      const {key} = await identity();
      return F.runTransaction(db, async tx => {
        const ref = doc('gouveCards',key), saved = (await tx.get(ref)).data();
        const previous = saved.value;
        if (onlyMissing) return previous;
        if (expected !== undefined && !sameTeam(previous, expected))
          throw Error('Ton gouve a changé sur un autre appareil. Rouvre-le avant de le modifier.');
        const value = hasTeam(team) ? normalizeTeam(team) : null;
        if (sameTeam(value,previous)) return value;
        const phase=phaseOf(await tx.get(phaseRef));requireWritable(phase);
        const epoch = saved.epoch + Number(hasTeam(previous) && !sameLeaders(previous,value));
        tx.set(doc('protectedTeams',own()),{value});
        tx.set(ref,{number:saved.number,value,epoch,updatedAt:F.serverTimestamp(),...(phase==='active'?{points:epoch===saved.epoch?saved.points:0,voters:epoch===saved.epoch?saved.voters:0}:{})});
        return value;
      });
    },
    async setAnonymousVote(id, composition, rating) {
      if (!Number.isInteger(rating) || rating < 0 || rating > 3) throw Error('Choisis de 0 à 3 pouces.');
      const [team, link] = await Promise.all([keyFor(id),identity()]);
      const voter = link.key;
      if (team === voter) throw Error('Tu peux noter les gouves des autres joueurs.');
      return F.runTransaction(db,async tx => {
        const ref=doc('gouveCards',team), voteRef=doc('gouveVotes',team+'~'+voter);
        const [cardSnapshot,phaseSnapshot]=await Promise.all([tx.get(ref),tx.get(phaseRef)]);
        const phase=phaseOf(phaseSnapshot);requireWritable(phase);
        const card=cardSnapshot.data();
        if (!card || !hasTeam(card.value) || !sameTeam(card.value,composition))
          throw Error('Ce gouve a changé. Rouvre-le avant de voter.');
        if (!canReceiveVotes(card.value)) throw Error('Les votes ouvrent à partir de 10 postes pourvus.');
        const ballot = {team,voter,rating,epoch:card.epoch};
        if(phase==='active') {
          const previous=(await tx.get(voteRef)).data();
          const total=applyVoteDelta({points:card.points,voters:card.voters,epoch:card.epoch},previous,ballot,card.epoch);
          tx.update(ref,{points:total.points,voters:total.voters});
        }
        tx.set(voteRef,ballot);
        return {...ballot, team:id, voter:own(), anonymous:true};
      });
    },
    async removeAnonymousVote(id) {
      const [team,link] = await Promise.all([keyFor(id),identity()]);
      const ref=doc('gouveCards',team), voteRef=doc('gouveVotes',team+'~'+link.key);
      await F.runTransaction(db,async tx=>{
        const [phaseSnapshot,previousSnapshot]=await Promise.all([tx.get(phaseRef),tx.get(voteRef)]);
        const phase=phaseOf(phaseSnapshot);requireWritable(phase);
        if(!previousSnapshot.exists())return;
        if(phase==='active'){
          const card=(await tx.get(ref)).data();
          if(!card)throw Error('Gouve indisponible.');
          const total=applyVoteDelta({points:card.points,voters:card.voters,epoch:card.epoch},previousSnapshot.data(),null,card.epoch);
          tx.update(ref,{points:total.points,voters:total.voters});
        }
        tx.delete(voteRef);
      });
    },
    async anonymousThumbs(id) {
      const key = await keyFor(id);
      const card=await F.getDocFromServer(doc('gouveCards',key));
      const phase=phaseOf(await F.getDocFromServer(phaseRef));
      if(phase==='active' && Number.isInteger(card.data()?.points))return card.data().points;
      const [ballots] = await Promise.all([
        F.getDocsFromServer(F.query(F.collection(db,'gouveVotes'),F.where('team','==',key)))
      ]);
      return ballots.docs.filter(d=>d.data().epoch===card.data()?.epoch).reduce((sum,d)=>sum+d.data().rating,0);
    },
    watchAnonymousGame(update, fail) {
      let cancelled = false, accounts = {}, players = {}, cards = {}, ballots = [], sequence = 0;
      let rankingSnapshot = null, votePhase = 'unknown', legacyStop = null, selectedGroup = COMMON_GROUP;
      const voterStreams = new Map(), voterBallots = new Map(), voterReady = new Set();
      let readyAccounts = false, readyVotes = false, readyCards = false, readyGroups = false;
      const members = new Map(), links = {}, quiz = {}, groups = new Map(), people = new Map(), stops = [];
      function emit() {
        if (!cancelled && readyAccounts && readyCards && readyGroups)
          update({players,pronos:accounts,rankingSnapshot,cards,ballots,votePhase,links:{...links},quiz:{...quiz},members:new Map(members),votesReady:readyVotes,unavailable:[]});
      }
      function listen(ref, apply, denied) {
        return F.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
          if (!cancelled && !snap.metadata.fromCache && !snap.metadata.hasPendingWrites) apply(snap);
        },error=>{if(!cancelled) {if(error.code==='permission-denied' && denied) denied();else fail(error);}});
      }
      function collectVotes() {
        ballots=[...voterBallots.values()].flat();
        const eligible=selectedGroup===COMMON_GROUP ? [own()] : [...new Set([own(),...Object.keys(members.get(selectedGroup)||{})])];
        readyVotes=votePhase==='active' && eligible.every(pid=>links[pid]?.key && voterReady.has(links[pid].key));
        emit();
      }
      function reconcileVotes() {
        if(cancelled || votePhase!=='active')return;
        const eligible=selectedGroup===COMMON_GROUP ? [own()] : [...new Set([own(),...Object.keys(members.get(selectedGroup)||{})])];
        const keys=new Set(eligible.map(pid=>links[pid]?.key).filter(Boolean));
        for(const [key,stop] of voterStreams)if(!keys.has(key)){
          stop();voterStreams.delete(key);voterBallots.delete(key);voterReady.delete(key);
        }
        for(const key of keys)if(!voterStreams.has(key)){
          const stop=listen(F.query(F.collection(db,'gouveVotes'),F.where('voter','==',key)),s=>{
            if(votePhase!=='active'||!voterStreams.has(key))return;
            voterBallots.set(key,s.docs.map(d=>d.data()));voterReady.add(key);collectVotes();
          });
          voterStreams.set(key,stop);
        }
        collectVotes();
      }
      function setVotePhase(phase) {
        if(cancelled || phase===votePhase)return;
        legacyStop?.();legacyStop=null;
        for(const stop of voterStreams.values())stop();
        voterStreams.clear();voterBallots.clear();voterReady.clear();
        votePhase=phase;ballots=[];readyVotes=false;
        if(phase==='active')reconcileVotes();
        else if(phase==='legacy')legacyStop=listen(F.collection(db,'gouveVotes'),s=>{
          if(votePhase!=='legacy')return;
          ballots=s.docs.map(d=>d.data());readyVotes=true;emit();
        });
        emit();
      }
      function reconcile() {
        const eligible = new Set([own(),...[...members.values()].flatMap(m=>Object.keys(m))]);
        for (const [pid,stop] of people) if(!eligible.has(pid)) {
          stop(); people.delete(pid); delete links[pid]; delete quiz[pid];
        }
        for (const pid of eligible) if(!people.has(pid)) {
          const clear = () => {delete links[pid];delete quiz[pid];reconcileVotes();emit();};
          const a = listen(linkRef(pid),s=>{links[pid]=s.data();reconcileVotes();emit();},clear);
          const b = listen(doc('quizResults',pid),s=>{quiz[pid]=s.data() || {};emit();},clear);
          people.set(pid,()=>{a();b();});
        }
        reconcileVotes();emit();
      }
      stops.push(listen(doc('groupAccess',own()),s=>{
        const codes = s.data()?.codes || []; readyGroups=true;
        for (const [code,stop] of groups) if(!codes.includes(code)) {stop();groups.delete(code);members.delete(code);}
        for (const code of codes) if(!groups.has(code)) groups.set(code,
          listen(F.collection(db,'groups',code,'members'),s=>{
            members.set(code,Object.fromEntries(s.docs.map(d=>[d.id,d.data().pseudo])));reconcile();
          },()=>{members.delete(code);reconcile();}));
        reconcile();
      }));
      // Initial snapshot for home; later reads only on ranking entry, at most every ten minutes.
      let accountsAt = 0, accountsPending = null, registered = null;
      function refreshAccounts() {
        if (cancelled || accountsPending || Date.now()-accountsAt < 600000) return accountsPending;
        accountsAt = Date.now();
        accountsPending = (async()=>{
          try {
            const summary = await F.getDocFromServer(doc('rankingSnapshots','current')).catch(e=>{if(e.code==='permission-denied')return null;throw e;});
            const data=summary?.data();
            // After the first disclosure deadline, individual histories still require the existing path.
            if(Date.now()<+LOCK2 && data?.schema===1 && Array.isArray(data.rows) && data.participation && data.forecasts) {
              if(cancelled)return;
              const mine=await F.getDocFromServer(doc('pronos',own()));
              if(cancelled)return;
              rankingSnapshot=data;
              players=Object.fromEntries(data.rows.map(row=>[row.pid,{pseudo:row.pseudo}]));
              accounts=Object.fromEntries(data.rows.map(row=>[row.pid,{summaryGrids:data.participation[row.pid]?.grids ?? 0,updatedAt:data.participation[row.pid]?.updatedAt ?? 0,teamOpen:false}]));
              accounts[own()]={...accounts[own()],...mine.data()};
              readyAccounts=true;emit();return;
            }
            rankingSnapshot=null;
            const [snapshot, roster] = await Promise.all([
              F.getDocsFromServer(F.query(F.collection(db,'pronos'),F.where('team','==',null))),
              registered ? Promise.resolve(registered) : store.registeredPlayers()
            ]);
            if(cancelled)return;
            registered=roster; players=roster;
            accounts=Object.fromEntries(snapshot.docs.filter(d=>Object.hasOwn(players,d.id)).map(d=>[d.id,d.data()]));
            readyAccounts=true;emit();
          } catch(e){if(!cancelled)fail(e);}
        })().finally(()=>{accountsPending=null;});
        return accountsPending;
      }
      refreshAccounts();
      stops.push(listen(F.collection(db,'gouveCards'),s=>{cards=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));readyCards=true;emit();}));
      stops.push(listen(phaseRef,s=>setVotePhase(phaseOf(s)),()=>setVotePhase('legacy')));
      const stop=()=>{cancelled=true;legacyStop?.();voterStreams.forEach(s=>s());stops.forEach(s=>s());groups.forEach(s=>s());people.forEach(s=>s());};
      stop.refreshAccounts=refreshAccounts;
      stop.selectGroup=code=>{if(code!==selectedGroup){selectedGroup=code;reconcileVotes();}};
      return stop;
    }
  };
}
