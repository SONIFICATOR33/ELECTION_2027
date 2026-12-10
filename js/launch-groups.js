import { activeGroups, canonicalGroupName, canonicalGroupCode } from './group-aliases.js';
import { teamVoteScores } from './team-votes.js';
import { COMMON_GROUP, GROUP_CODE } from './groups.js';
import { normalizeTeam, sameTeam, sameLeaders, hasTeam, completeTeam } from './team-state.js';

export function launchGroups(store) {
  const { F, db } = store;
  const doc = (...path) => F.doc(db, ...path);
  const own = () => store.me().pid;
  const acl = (id) => doc('groupAccess', id);
  const pref = (id) => doc('players', id, 'settings', 'groups');
  const membership = (code, id) => doc('groups', code, 'members', id);
  const privateTeam = (id) => doc('protectedTeams', id);

  async function changeMember(code, id, adding) {
    if (!GROUP_CODE.test(code) || code === COMMON_GROUP) throw new Error('Invitation invalide.');
    await F.runTransaction(db, async (tx) => {
      const [group, player, access, settings, member] = await Promise.all([
        tx.get(doc('groups', code)),
        tx.get(doc('players', id)),
        tx.get(acl(id)),
        tx.get(pref(id)),
        tx.get(membership(code, id)),
      ]);
      if (!group.exists() || !player.exists() || player.data().deleting)
        throw new Error('Groupe ou joueur introuvable.');
      const codes = access.data()?.codes || [];
      const list = { ...settings.data()?.groups };
      if (adding) {
        if (codes.includes(code)) return;
        // Réserver la place de « Tous les joueurs », y compris sur un nouveau compte.
        if (new Set([...Object.keys(list), COMMON_GROUP, code]).size > 10)
          throw new Error('Dix groupes maximum.');
        list[code] ??= false;
        if (!member.exists())
          tx.set(membership(code, id), { pseudo: player.data().pseudo, shared: false, submitted: [] });
      } else {
        if (!codes.includes(code) && !Object.hasOwn(list, code)) return;
        delete list[code];
        tx.delete(membership(code, id));
      }
      tx.set(pref(id), { groups: list });
      tx.set(acl(id), {
        codes: adding ? [...codes, code] : codes.filter((c) => c !== code),
        changed: code,
      });
    });
  }

  return {
    async restoreMemberships() {
      const id = own(),
        [settings, access] = await Promise.all([F.getDocFromServer(pref(id)), F.getDocFromServer(acl(id))]);
      for (const code of Object.keys(settings.data()?.groups || {})) {
        if (code === COMMON_GROUP || (access.data()?.codes || []).includes(code)) continue;
        if ((await F.getDocFromServer(membership(code, id))).exists()) await changeMember(code, id, true);
      }
    },
    addMember: (code, id) => changeMember(code, id, true),
    removeMember: (code, id) => changeMember(code, id, false),
    groupName: async (code) => {
      if (!GROUP_CODE.test(code) || code === COMMON_GROUP) return '';
      return (await F.getDocFromServer(doc('groups', code))).data()?.name || '';
    },
    async createGroup(name) {
      const title = canonicalGroupName(name);
      if (title.length < 2 || title.length > 48) throw new Error('Nom du groupe : 2 à 48 caractères.');
      const canonical = canonicalGroupCode(title);
      if (canonical) return canonical;
      const code = crypto.randomUUID().replaceAll('-', '');
      const normalized = title.normalize('NFC').toLocaleLowerCase('fr');
      const hash = new Uint8Array(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized)),
      );
      const index = doc('groupNames', Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join(''));
      return F.runTransaction(db, async (tx) => {
        const existing = await tx.get(index);
        if (existing.exists()) return existing.data().code;
        tx.set(doc('groups', code), { name: title, creator: own() });
        tx.set(index, { code });
        return code;
      });
    },
    async listGroups() {
      const groups = [];
      let cursor;
      do {
        const args = [F.orderBy(F.documentId()), F.limit(100)];
        if (cursor) args.push(F.startAfter(cursor));
        const page = await F.getDocsFromServer(F.query(F.collection(db, 'groups'), ...args));
        for (const doc of page.docs) {
          if (doc.id !== COMMON_GROUP) groups.push({ code: doc.id, name: doc.data().name });
        }
        cursor = page.size === 100 ? page.docs.at(-1) : null;
      } while (cursor);
      return activeGroups(groups);
    },
    async members(code) {
      const result = await F.getDocsFromServer(F.collection(db, 'groups', code, 'members'));
      return Object.fromEntries(result.docs.map((s) => [s.id, s.data().pseudo]));
    },
    watchGame(update, fail) {
      // A server snapshot drives both additions and immediate removal of private cards.
      let accounts = {},
        players = {},
        outstanding = 0,
        sequence = 0,
        cancelled = false;
      const listeners = new Map(),
        ballots = new Map(),
        teams = new Map(),
        groups = new Map();
      let codes = [],
        mineReady = false,
        settingsReady = false;
      const stops = [],
        receipts = new Map(),
        receiptSubs = new Map();
      function emit() {
        if (cancelled || !mineReady || !settingsReady) return;
        const eligible = new Set([own(), ...[...groups.values()].flatMap((m) => Object.keys(m))]);
        const allowed = (id) => accounts[id]?.teamOpen !== false || eligible.has(id);
        const shown = Object.fromEntries([...teams].filter(([id]) => allowed(id)));
        const votes = [...ballots].filter(([id]) => allowed(id)).flatMap(([, items]) => items);
        const hiddenScores = {};
        for (const [id, p] of Object.entries(accounts)) {
          if (allowed(id)) continue;
          const epoch = p.teamResetAt?.toMillis?.() || 0;
          hiddenScores[id] = (receipts.get(id) || [])
            .filter((r) => (r.epoch?.toMillis?.() || 0) === epoch)
            .reduce((sum, r) => sum + r.rating, 0);
        }
        update({
          players,
          pronos: accounts,
          teams: shown,
          votes,
          hiddenScores,
          members: groups,
          unavailable: [],
          votesReady: outstanding === 0,
        });
      }
      function listen(ref, apply, denied) {
        return F.onSnapshot(
          ref,
          { includeMetadataChanges: true },
          (snapshot) => {
            if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites && !cancelled)
              apply(snapshot);
          },
          (error) => {
            if (!cancelled) {
              if (denied && error.code === 'permission-denied') denied();
              else fail(error);
            }
          },
        );
      }
      function reconcile() {
        const eligible = new Set([own(), ...[...groups.values()].flatMap((m) => Object.keys(m))]);
        for (const [id, stop] of receiptSubs)
          if (!accounts[id] || accounts[id].teamOpen !== false || eligible.has(id)) {
            stop();
            receiptSubs.delete(id);
            receipts.delete(id);
          }
        for (const [id, p] of Object.entries(accounts))
          if (p.teamOpen === false && !eligible.has(id) && !receiptSubs.has(id)) {
            receiptSubs.set(
              id,
              listen(F.query(F.collection(db, 'voteReceipts'), F.where('team', '==', id)), (s) => {
                receipts.set(
                  id,
                  s.docs.map((d) => d.data()),
                );
                emit();
              }),
            );
          }
        for (const [id, l] of listeners) {
          const p = accounts[id];
          const mode =
            !p || (p.teamOpen === false && !eligible.has(id))
              ? ''
              : p.teamOpen === false
                ? 'restricted'
                : Object.hasOwn(p, 'team')
                  ? 'account'
                  : 'legacy';
          if (l.mode !== mode) {
            l.stop();
            listeners.delete(id);
            teams.delete(id);
            ballots.delete(id);
          }
        }
        for (const [id, p] of Object.entries(accounts)) {
          if (p.teamOpen === false && !eligible.has(id)) continue;
          const mode =
            p.teamOpen === false ? 'restricted' : Object.hasOwn(p, 'team') ? 'account' : 'legacy';
          if (mode === 'account') {
            if (hasTeam(p.team)) teams.set(id, p.team);
            else teams.delete(id);
          }
          if (listeners.has(id)) continue;
          const subs = [];
          let waiting = true;
          outstanding++;
          const ready = () => {
            if (waiting) {
              waiting = false;
              outstanding--;
            }
          };
          const remove = () => {
            teams.delete(id);
            ballots.delete(id);
            ready();
            emit();
          };
          if (mode !== 'account') {
            const ref = mode === 'restricted' ? privateTeam(id) : doc('groups', COMMON_GROUP, 'teams', id);
            subs.push(
              listen(
                ref,
                (snapshot) => {
                  const value = snapshot.data()?.value;
                  if (hasTeam(value)) teams.set(id, value);
                  else teams.delete(id);
                  emit();
                },
                remove,
              ),
            );
          }
          subs.push(
            listen(
              F.query(F.collection(db, 'teamVotes'), F.where('team', '==', id)),
              (snap) => {
                ballots.set(
                  id,
                  snap.docs.map((row) => row.data()),
                );
                ready();
                emit();
              },
              remove,
            ),
          );
          listeners.set(id, {
            mode,
            stop() {
              subs.forEach((stop) => stop());
              ready();
            },
          });
        }
        emit();
      }
      const groupSubs = new Map();
      stops.push(
        listen(acl(own()), (snap) => {
          codes = snap.data()?.codes || [];
          settingsReady = true;
          for (const [code, stop] of groupSubs)
            if (!codes.includes(code)) {
              stop();
              groupSubs.delete(code);
              groups.delete(code);
            }
          for (const code of codes)
            if (!groupSubs.has(code)) {
              groupSubs.set(
                code,
                listen(
                  F.collection(db, 'groups', code, 'members'),
                  (snapshot) => {
                    groups.set(code, Object.fromEntries(snapshot.docs.map((d) => [d.id, d.data().pseudo])));
                    reconcile();
                  },
                  () => {
                    groups.delete(code);
                    reconcile();
                  },
                ),
              );
            }
          reconcile();
        }),
      );
      stops.push(
        listen(F.collection(db, 'pronos'), async (snap) => {
          const turn = ++sequence;
          try {
            const registered = await store.registeredPlayers();
            if (cancelled || turn !== sequence) return;
            players = registered;
            accounts = Object.fromEntries(
              snap.docs.filter((d) => Object.hasOwn(players, d.id)).map((d) => [d.id, d.data()]),
            );
            mineReady = true;
            reconcile();
          } catch (error) {
            if (!cancelled) fail(error);
          }
        }),
      );
      return () => {
        cancelled = true;
        stops.forEach((stop) => stop());
        receiptSubs.forEach((stop) => stop());
        groupSubs.forEach((stop) => stop());
        listeners.forEach((l) => l.stop());
      };
    },
    async setVisibility(open) {
      const id = own(),
        account = doc('pronos', id),
        legacy = doc('groups', COMMON_GROUP, 'teams', id);
      if (!open) {
        const [saved, old, existing] = await Promise.all([
          F.getDocFromServer(account),
          F.getDocFromServer(legacy),
          F.getDocsFromServer(F.query(F.collection(db, 'teamVotes'), F.where('team', '==', id))),
        ]);
        const canonical = saved.data() || {};
        if (canonical.teamOpen === false) return;
        const team = Object.hasOwn(canonical, 'team') ? canonical.team : old.data()?.value;
        const rows = existing.docs.filter(
          (d) => teamVoteScores({ [id]: team }, [d.data()], id, { [id]: canonical })[id],
        );
        for (let i = 0; i < rows.length; i += 100) {
          const batch = F.writeBatch(db);
          for (const d of rows.slice(i, i + 100)) {
            const vote = d.data();
            batch.set(doc('voteReceipts', d.id), {
              team: id,
              voter: vote.voter,
              rating: vote.rating ?? 1,
              epoch: canonical.teamResetAt || null,
            });
          }
          await batch.commit();
        }
      }
      await F.runTransaction(db, async (tx) => {
        const [p, priv, old] = await Promise.all([
          tx.get(account),
          tx.get(privateTeam(id)),
          tx.get(legacy),
        ]);
        const source = p.data() || {};
        if ((source.teamOpen !== false) === open) return;
        const team =
          source.teamOpen === false
            ? priv.data()?.value
            : Object.hasOwn(source, 'team')
              ? source.team
              : old.data()?.value;
        const value = hasTeam(team) ? normalizeTeam(team) : null;
        tx.set(privateTeam(id), { value });
        tx.update(account, {
          teamOpen: open,
          team: open ? value : null,
          teamComplete: completeTeam(value),
          updatedAt: F.serverTimestamp(),
        });
        if (open && value) tx.set(legacy, { value });
        else if (old.exists()) tx.delete(legacy);
      });
      store.cache = null;
    },
    async saveRestricted(tx, saved, team, onlyMissing, expected) {
      const ref = privateTeam(own()),
        previous = (await tx.get(ref)).data()?.value || null;
      if (onlyMissing) return previous;
      if (expected !== undefined && !sameTeam(previous, expected))
        throw new Error('Ton gouve a changé sur un autre appareil.');
      const value = hasTeam(team) ? normalizeTeam(team) : null;
      const patch = { teamComplete: completeTeam(value), updatedAt: F.serverTimestamp() };
      if (hasTeam(previous) && !sameLeaders(previous, value)) patch.teamResetAt = F.serverTimestamp();
      tx.set(ref, { value });
      tx.update(saved, patch);
      return value;
    },
  };
}
