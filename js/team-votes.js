import { canReceiveVotes, hasTeam, normalizeTeam, sameTeam } from './team-state.js';

// Un bulletin par couple gouvernement / votant, commun à tous les groupes.
export function teamVotesStore({ F, db, me, secured = () => false }) {
  function ballotFor(team) {
    const voter = me()?.pid;
    if (!voter) throw new Error('Connecte-toi pour voter.');
    if (team === voter) throw new Error('Tu peux voter pour les gouvernements des autres joueurs.');
    return { voter, ref: F.doc(db, 'teamVotes', team + '~' + voter) };
  }

  return {
    watchVotes(update, fail) {
      return F.onSnapshot(F.collection(db, 'teamVotes'), { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
          update(snapshot.docs.map(doc => doc.data()));
        }
      }, fail);
    },
    async receivedThumbs(team, composition) {
      const [ballots, saved] = await Promise.all([
        F.getDocsFromServer(F.query(F.collection(db, 'teamVotes'), F.where('team', '==', team))),
        F.getDocFromServer(F.doc(db, 'pronos', team))
      ]);
      const scores = teamVoteScores({ [team]:composition }, ballots.docs.map(d => d.data()), team, { [team]:saved.data() });
      return scores[team]?.points || 0;
    },
    async setTeamVote(team, composition, rating) {
      const { voter, ref } = ballotFor(team);
      if (!Number.isInteger(rating) || rating < 0 || rating > 3) throw new Error('Choisis 0, 1, 2 ou 3 pouces.');
      return F.runTransaction(db, async tx => {
        const saved = await tx.get(F.doc(db, 'pronos', team));
        let current = saved.data()?.team;
        if (saved.data()?.teamOpen === false) {
          current = (await tx.get(F.doc(db, 'protectedTeams', team))).data()?.value;
        } else if (!Object.hasOwn(saved.data() || {}, 'team')) {
          const legacy = await tx.get(F.doc(db, 'groups', 'e1ec7100202700000000000000000001', 'teams', team));
          current = legacy.data()?.value;
        }
        if (!hasTeam(current) || !sameTeam(current, composition)) {
          throw new Error('Ce gouvernement a changé. Rouvre sa fiche avant de voter.');
        }
        if (!canReceiveVotes(current)) throw new Error('Il faut 10 postes pourvus sur 13 pour recevoir un vote.');
        const ballot = { team, voter, rating, composition: normalizeTeam(current) };
        tx.set(ref, { ...ballot, createdAt: F.serverTimestamp() });
        if (secured()) tx.set(F.doc(db,'voteReceipts',team+'~'+voter), {
          team,voter,rating,epoch:saved.data()?.teamResetAt || null
        });
        return ballot;
      });
    },
    async removeTeamVote(team) {
      const { voter,ref } = ballotFor(team);
      if (!secured()) return F.deleteDoc(ref);
      const batch=F.writeBatch(db);batch.delete(ref);batch.delete(F.doc(db,'voteReceipts',team+'~'+voter));await batch.commit();
    }
  };
}

// Les bulletins antérieurs à la première validation conservent la règle historique.
const millis = time => time?.toMillis?.() ?? (typeof time === 'number' ? time : (time?.seconds || 0) * 1000 + (time?.nanoseconds || 0) / 1e6);
export function teamVoteScores(teams, votes, viewer, pronos = {}) {
  const scores = Object.create(null), seen = new Set();
  for (const vote of votes) {
    // Les premiers likes, s'il y en a, conservent leur point.
    const rating = Object.hasOwn(vote, 'rating') ? vote.rating : 1;
    const key = vote.team + '~' + vote.voter;
    if (vote.anonymous) {
      if (!Number.isInteger(rating) || rating < 0 || rating > 3 || vote.team === vote.voter
        || seen.has(key) || !hasTeam(teams[vote.team]) || vote.epoch !== pronos[vote.team]?.teamEpoch) continue;
      seen.add(key);
      const score = scores[vote.team] ||= {points:0,voters:0,rating:null};
      score.points += rating; score.voters++;
      if (vote.voter === viewer) score.rating = rating;
      continue;
    }
    if (!Number.isInteger(rating) || rating < 0 || rating > 3
      || vote.team === vote.voter || seen.has(key) || !hasTeam(teams[vote.team])
      || normalizeTeam(teams[vote.team]).coeur !== normalizeTeam(vote.composition).coeur) continue;
    const reset = pronos[vote.team]?.teamResetAt;
    if (reset && (millis(vote.createdAt) < millis(reset) || teams[vote.team].pm !== vote.composition?.pm)) continue;
    seen.add(key);
    const score = scores[vote.team] ||= { points: 0, voters: 0, rating: null };
    score.points += rating;
    score.voters++;
    if (vote.voter === viewer) score.rating = rating;
  }
  return scores;
}
