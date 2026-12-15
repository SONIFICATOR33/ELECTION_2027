import { createReadMeter, instrumentFirestore } from './read-meter.js';
import { pendingInvitation } from './invitation.js';
import { validPortrait, storedPortrait } from './player-portrait.js';
import { canAnswer, questions, dailyPoints } from './daily-questions.js';
import { weeklyCanPick, validWeeklyPick } from './weekly.js';
/* =====================================================================
   STOCKAGE — même interface en mode essai (localStorage) et en mode partagé (Firebase)
   ===================================================================== */
import { FIREBASE } from './config.js';
import { COMMON_GROUP, GROUP_ADMIN, groupsStore } from './groups.js';
import { monthKey } from './history.js';
import { weekOf, clampWeek } from './scoring.js';
import { readSession, cachedStore, signedOut, allowSession, clearSession } from './startup-session.js';
import { trustedGoogleAdmin } from './admin-access.js';
import { listAccounts, deleteAccount } from './admin-accounts.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';

function checkJoin(exists, action) {
  if (exists && action === 'register') throw new StoreError('exists', 'Ce pseudo est déjà pris. Reconnecte-toi si c’est ton compte.');
  if (!exists && action === 'login') throw new StoreError('unknown', 'Pseudo introuvable. Vérifie-le ou inscris-toi.');
}

function cleanRealName(name) {
  const value = name.trim();
  if (value.length > 80) throw new StoreError('name', '80 caractères maximum.');
  return value;
}

export const normPid = s => String(s || '').trim().toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);

async function sha256(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export class StoreError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

/* ---------------- Mode essai ---------------- */
class LocalStore {
  constructor() { this.mode = 'local'; this.K = 'pdm-v2'; this.db = this.read(); }
  read() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(this.K)); } catch {}
    return {
      me: saved?.me || null,
      players: Object.assign(Object.create(null), saved?.players),
      secrets: Object.assign(Object.create(null), saved?.secrets),
      pronos: Object.assign(Object.create(null), saved?.pronos),
      privateProfiles: Object.assign(Object.create(null), saved?.privateProfiles)
    };
  }
  write() { try { localStorage.setItem(this.K, JSON.stringify(this.db)); } catch (e) { } }
  async init() { return this.me(); }
  isAdmin() { return false; }
  me() { const pid = this.db.me; return pid && this.db.players[pid] ? { pid, pseudo: this.db.players[pid].pseudo, createdAt: this.db.players[pid].createdAt } : null; }
  async join(pseudo, pin, action) {
    const pid = normPid(pseudo);
    if (pid.length < 2) throw new StoreError('pseudo', 'Pseudo trop court (2 caractères minimum).');
    if (!/^\d{4}$/.test(pin)) throw new StoreError('pin', 'Le code doit faire 4 chiffres.');
    const h = await sha256(pid + ':' + pin);
    this.db = this.read();
    const exists = Object.hasOwn(this.db.players, pid);
    checkJoin(exists, action);
    if (exists) {
      if (this.db.secrets[pid] !== h) throw new StoreError('badpin', 'Ce pseudo existe déjà et le code ne correspond pas.');
    } else {
      this.db.players[pid] = { pseudo: pseudo.trim().slice(0, 24), createdAt: Date.now() };
      this.db.secrets[pid] = h;
      this.db.pronos[pid] = { weeks: {} };
    }
    this.db.me = pid; this.write(); return this.me();
  }
  async logout() { this.db.me = null; this.write(); }
  async loadAll() { return { players: structuredClone(this.db.players), pronos: structuredClone(this.db.pronos) }; }
  async getLunch(pid) { return this.read().players[pid]?.lunch || ''; }
  async setLunch(value) {
    const pid = this.me()?.pid;
    if (!pid) throw new StoreError('auth', 'Reconnecte-toi.');
    this.db.players[pid].lunch = value;
    this.write();
  }
  watchPortrait(pid, update) {
    const read = () => {
      const player = this.read().players[pid];
      update(storedPortrait(pid, player?.portrait || '', player?.portraitUpdatedAt || 0));
    };
    const changed = event => { if (event.key === this.K || event.key === null) read(); };
    window.addEventListener('storage', changed);
    queueMicrotask(read);
    return () => window.removeEventListener('storage', changed);
  }
  async setPortrait(value) {
    const pid = this.me()?.pid;
    if (!pid || !validPortrait(value)) throw new StoreError('portrait', 'Portrait invalide.');
    this.db.players[pid].portrait = value;
    this.db.players[pid].portraitUpdatedAt = Date.now();
    this.write();
  }
  async getRealName() {
    if (!this.me()) throw new StoreError('auth', 'Reconnecte-toi.');
    return this.db.privateProfiles?.[this.me().pid] || '';
  }
  async setRealName(name) {
    if (!this.me()) throw new StoreError('auth', 'Reconnecte-toi.');
    const profiles = this.db.privateProfiles;
    const value = cleanRealName(name);
    if (value) profiles[this.me().pid] = value;
    else delete profiles[this.me().pid];
    this.write();
  }
  async listRealNames() {
    if (this.me()?.pid !== GROUP_ADMIN) throw new StoreError('auth', 'Accès réservé à Vince.');
    return Object.entries(this.db.privateProfiles || {}).map(([pid, name]) => [this.db.players[pid]?.pseudo || pid, name]);
  }
  async saveDaily(day, answer) {
    const pid = this.me()?.pid;
    this.db = this.read();
    if (!pid || this.db.me !== pid || this.fallback || !canAnswer(day) || !Number.isInteger(answer) || answer < 0 || answer > 4)
      throw new Error('Réponse indisponible.');
    const daily = this.db.pronos[pid].daily ||= {};
    const own = this.db.pronos[pid];
    if (!Object.hasOwn(daily, day)) {
      daily[day] = answer;
      own.quizPoints = Number.isFinite(own.quizPoints)
        ? own.quizPoints + Number(questions[day].correct === answer) : dailyPoints(daily);
      const result = own.quizResult ||= {status:{}, playedAt:{}};
      result.status[day] = questions[day].correct === answer;
      result.playedAt[day] = Date.now();
      this.write();
    }
    return {answer:daily[day], points:own.quizPoints, status:own.quizResult?.status || {}, playedAt:own.quizResult?.playedAt || {}};
  }
  async saveWeekly(week, picks) {
    if (!this.me() || this.fallback) throw new Error('Reconnecte-toi pour jouer.');
    if (!weeklyCanPick(week) || !validWeeklyPick(picks)) throw new Error('Ce prono est clos ou invalide.');
    const player = this.db.pronos[this.me().pid] ||= {};
    (player.weekly ||= {})[week] = picks;
    this.write();
  }
  async saveTeam(value) {
    const pid = this.me()?.pid;
    if (!pid) throw new Error('Reconnecte-toi.');
    this.db = this.read();
    this.db.pronos[pid].team = value;
    this.write();
  }
  async save(patch, gp) {
    if (Object.hasOwn(patch, 'l1') || Object.hasOwn(patch, 'l1at')) throw new StoreError('closed', 'L’étape janvier est archivée, sans points.');
    const pid = this.db.me; if (!pid) throw new StoreError('auth', 'Choisis d’abord ton pseudo.');
    const p = this.db.pronos[pid] || (this.db.pronos[pid] = { weeks: {} });
    Object.assign(p, patch);
    if (gp) p.weeks[clampWeek(weekOf(Date.now()))] = gp;
    const stage = gp ? 'weeks' : Object.hasOwn(patch, 'l1') ? 'l1' : 'l2';
    const history = p.history ||= {};
    (history[stage] ||= {})[monthKey(Date.now())] = gp || patch[stage];
    p.updatedAt = Date.now(); this.write();
  }
}

/* ---------------- Mode partagé (Firebase) ---------------- */
export class FirebaseStore {
  constructor(cfg) { this.mode = 'firebase'; this.cfg = cfg; this._me = null; this._admin = false; this.cache = null; this.cacheAt = 0; }
  async init() {
    const [app, auth, fs] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
    this.readMeter = createReadMeter();
    this.F = instrumentFirestore(fs,this.readMeter); this.A = auth;
    this.app = app.getApps().find(value => value.name === '[DEFAULT]') || app.initializeApp(this.cfg);
    this.auth = auth.getAuth(this.app);
    try {
      this.db = fs.initializeFirestore(this.app, {localCache:fs.persistentLocalCache({tabManager:fs.persistentMultipleTabManager()})});
    } catch (error) {
      this.db = fs.getFirestore(this.app);
    }
    const user = await new Promise(res => { const u = auth.onAuthStateChanged(this.auth, x => { u(); res(x); }); });
    this.user = user || (await auth.signInAnonymously(this.auth)).user;
    const release = await this.F.getDocFromServer(fs.doc(this.db, 'gameConfig', 'launch')).catch(error => {
      if (error.code !== 'permission-denied') throw error;
      return null;
    });
    this.secureLaunch = release?.data()?.secure === true;
    const beta = new URLSearchParams(location.search).get('beta') === '1';
    this.releaseOpen = release?.data()?.open === true;
    this.launchOpen = this.secureLaunch && (this.releaseOpen || beta);
    this.groups = groupsStore(this);
    if (signedOut()) return null;
    if (await this.verifyAdmin()) return this.restoreAdmin();
    const dev = await this.F.getDocFromServer(fs.doc(this.db, 'devices', this.user.uid));
    if (dev.exists()) {
      const pid = dev.data().pid;
      // An old PIN session cannot restore Vince, even before the rules are deployed.
      if (pid === GROUP_ADMIN) return null;
      const pl = await this.F.getDocFromServer(fs.doc(this.db, 'players', pid));
      if (pl.exists() && !pl.data().deleting && (dev.data().pinVersion || 0) === (pl.data().pinVersion || 0)) this._me = { pid, pseudo: pl.data().pseudo, createdAt: pl.data().createdAt?.toMillis?.() || 0 };
    }
    return this._me;
  }
  me() { return this._me; }
  isAdmin() { return this._admin && this._me?.pid === GROUP_ADMIN && this.auth.currentUser?.uid === this.user?.uid && !this.auth.currentUser?.isAnonymous; }
  async verifyAdmin() {
    this._admin = false;
    if (!this.user || this.user.isAnonymous) return false;
    const token = await this.A.getIdTokenResult(this.user, true);
    if (token.claims.firebase?.sign_in_provider !== 'google.com') return false;
    const access = await this.F.getDocFromServer(this.F.doc(this.db, 'admin', 'access'));
    this._admin = trustedGoogleAdmin(this.user, token.claims, access.data());
    return this._admin;
  }
  async restoreAdmin() {
    const player = await this.F.getDocFromServer(this.F.doc(this.db, 'players', GROUP_ADMIN));
    if (!player.exists()) throw new StoreError('admin', 'Le compte Vince est introuvable. Aucun nouveau joueur n’a été créé.');
    this._me = { pid: GROUP_ADMIN, pseudo: player.data().pseudo, createdAt: player.data().createdAt?.toMillis?.() || 0 };
    this.groups.resetEnrollment();
    this.cache = null;
    return this._me;
  }
  async loginAdmin() {
    const provider = new this.A.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      this.user = (await this.A.signInWithPopup(this.auth, provider)).user;
      if (!await this.verifyAdmin()) throw new StoreError('admin', 'Ce compte Google n’est pas autorisé pour Vince. Son accès doit être configuré dans Firebase.');
      const player = await this.restoreAdmin();
      allowSession();
      return player;
    } catch (error) {
      this._admin = false; this._me = null; this.cache = null;
      if (this.auth.currentUser && !this.auth.currentUser.isAnonymous) {
        await this.A.signOut(this.auth);
        this.user = null;
      }
      throw error;
    }
  }
  async join(pseudo, pin, action) {
    const { F } = this, pid = normPid(pseudo);
    if (pid === GROUP_ADMIN) throw new StoreError('admin', 'Vince : utilise le bouton « Admin » pour la connexion Google.');
    if (pid.length < 2) throw new StoreError('pseudo', 'Pseudo trop court (2 caractères minimum).');
    if (!/^\d{4}$/.test(pin)) throw new StoreError('pin', 'Le code doit faire 4 chiffres.');
    if (!this.auth.currentUser?.isAnonymous) {
      await this.A.signOut(this.auth);
      this.user = (await this.A.signInAnonymously(this.auth)).user;
    }
    this._admin = false;
    const h = await sha256(pid + ':' + pin), uid = this.user.uid;
    const pl = await F.getDocFromServer(F.doc(this.db, 'players', pid));
    checkJoin(pl.exists(), action);
    if (pl.data()?.deleting) throw new StoreError('deleted', 'Ce compte est en cours de suppression. Contacte Vince.');
    try {
      if (pl.exists()) {
        const device = { pid, pin: h };
        if (pl.data().pinVersion) device.pinVersion = pl.data().pinVersion;
        await F.setDoc(F.doc(this.db, 'devices', uid), device);
        this._me = { pid, pseudo: pl.data().pseudo, createdAt: pl.data().createdAt?.toMillis?.() || 0 };
      } else {
        const b = F.writeBatch(this.db), ps = pseudo.trim().slice(0, 24);
        b.set(F.doc(this.db, 'players', pid), { pseudo: ps, createdAt: F.serverTimestamp() });
        b.set(F.doc(this.db, 'secrets', pid), this.launchOpen ? { pin:h, invitation:pendingInvitation() } : {pin:h});
        b.set(F.doc(this.db, 'devices', uid), { pid, pin: h });
        b.set(F.doc(this.db, 'pronos', pid), { weeks: {}, updatedAt: F.serverTimestamp() });
        await b.commit();
        this._me = { pid, pseudo: ps, createdAt: Date.now() };
      }
    } catch (e) {
      if (pl.exists() && e.code === 'permission-denied') throw new StoreError('badpin', 'Ce code ne correspond pas à ce pseudo.');
      if (!pl.exists() && e.code === 'permission-denied') {
        const latest = await F.getDocFromServer(F.doc(this.db, 'players', pid));
        checkJoin(latest.exists(), action);
      }
      throw new StoreError('net', 'Connexion impossible pour le moment. Réessaie.');
    }
    this.groups.resetEnrollment();
    allowSession();
    this.cache = null; return this._me;
  }
  async logout() {
    const { F } = this;
    if (this.user?.isAnonymous) await F.deleteDoc(F.doc(this.db, 'devices', this.user.uid));
    await this.A.signOut(this.auth);
    clearSession(undefined, true);
    this.groups.resetEnrollment();
    this._me = null; this._admin = false; this.user = null; this.cache = null;
  }
  async releaseHasChanged() {
    if (Date.now() - (this.releaseCheckedAt || 0) < 600000) return false;
    this.releaseCheckedAt = Date.now();
    try {
      const current=await this.F.getDocFromServer(this.F.doc(this.db,'gameConfig','launch'));
      return Boolean(current.data()?.secure)!==this.secureLaunch || Boolean(current.data()?.open)!==this.releaseOpen;
    } catch { return false; }
  }
  async countLaunch(field) {
    const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
    await this.F.setDoc(this.F.doc(this.db,'launchStats',day),{[field]:this.F.increment(1)},{merge:true});
  }
  async registeredPlayers() {
    const { F } = this;
    const players = F.collection(this.db, 'players');
    const names = [];
    let cursor;
    do {
      const conditions = [F.orderBy(F.documentId()), F.limit(500)];
      if (cursor) conditions.push(F.startAfter(cursor));
      const page = await F.getDocsFromServer(F.query(players, ...conditions));
      names.push(...page.docs.filter(doc => !doc.data().deleting).map(doc => [doc.id, { pseudo: doc.data().pseudo }]));
      cursor = page.size === 500 ? page.docs.at(-1) : null;
    } while (cursor);
    return Object.fromEntries(names);
  }
  async getLunch(pid) {
    const player = await this.F.getDocFromServer(this.F.doc(this.db, 'players', pid));
    return player.data()?.lunch || '';
  }
  async setLunch(value) {
    if (!this._me) throw new StoreError('auth', 'Reconnecte-toi.');
    await this.F.updateDoc(this.F.doc(this.db, 'players', this._me.pid), { lunch: value });
  }
  watchPortrait(pid, update, fail) {
    const { F, db } = this;
    const ref = F.doc(db, 'portraits', pid);
    return F.onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      const value = snapshot.data()?.value;
      update(validPortrait(value) ? storedPortrait(pid, value, snapshot.data()?.updatedAt?.toMillis?.() || 0) : '');
    }, fail);
  }
  async setPortrait(value) {
    const pid = this.me()?.pid;
    if (!pid || !validPortrait(value)) throw new StoreError('portrait', 'Portrait invalide.');
    await this.F.setDoc(this.F.doc(this.db, 'portraits', pid), { value, updatedAt: this.F.serverTimestamp() });
  }
  async getRealName() {
    const { F, db } = this;
    if (!this._me) throw new StoreError('auth', 'Reconnecte-toi.');
    const profile = await F.getDoc(F.doc(db, 'privateProfiles', this._me.pid));
    return profile.data()?.realName || '';
  }
  async setRealName(name) {
    const { F, db } = this;
    if (!this._me) throw new StoreError('auth', 'Reconnecte-toi.');
    const ref = F.doc(db, 'privateProfiles', this._me.pid);
    const realName = cleanRealName(name);
    if (realName) await F.setDoc(ref, { realName });
    else await F.deleteDoc(ref);
  }
  async listRealNames() {
    const { F, db } = this;
    if (!this.isAdmin()) throw new StoreError('auth', 'Accès réservé à Vince connecté avec Google.');
    const [profiles, players] = await Promise.all([
      F.getDocsFromServer(F.collection(db, 'privateProfiles')), this.registeredPlayers()
    ]);
    return profiles.docs.map(doc => [players[doc.id]?.pseudo || doc.id, doc.data().realName]);
  }
  async listAccounts() { return listAccounts(this); }
  async resetAccountPin(account, pin) {
    if (!this.isAdmin() || account.pid === GROUP_ADMIN) throw new Error('Compte protégé.');
    if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) throw new Error('Saisis quatre chiffres.');
    const { F, db } = this, { pid } = account;
    const hash = await sha256(pid + ':' + pin);
    const ref = F.doc(db, 'players', pid);
    await F.runTransaction(db, async tx => {
      const player = (await tx.get(ref)).data();
      if (!player || player.deleting || player.pseudo !== account.pseudo
          || JSON.stringify(player.createdAt || null) !== account.identity
          || (player.pinVersion || 0) !== account.pinVersion) {
        throw new Error('Ce compte a changé. Actualise la liste.');
      }
      tx.update(ref, { pinVersion: account.pinVersion + 1 });
      tx.update(F.doc(db, 'secrets', pid), { pin: hash });
    });
  }
  async deleteAccount(account) { return deleteAccount(this, account); }
  async loadAll(force) {
    if (!force && this.cache && Date.now() - this.cacheAt < 60e3) return this.cache;
    const { F } = this;
    const players = Object.create(null), pronos = Object.create(null);
    if (this._me) {
      const { pid, pseudo } = this._me;
      const own = await F.getDocFromServer(F.doc(this.db, 'pronos', pid));
      players[pid] = { pseudo };
      if (own.exists()) {
        pronos[pid] = own.data();
        if (this.secureLaunch) {
          const [answers, draft] = await Promise.all([
            F.getDocFromServer(F.doc(this.db, 'quizPrivate', pid)),
            F.getDocFromServer(F.doc(this.db, 'pronoDrafts', pid))
          ]);
          pronos[pid].draft = draft.data();
          pronos[pid].daily = answers.data()?.answers || {};
          pronos[pid].quizResult = {status:answers.data()?.status || {}, playedAt:answers.data()?.playedAt || {}};
        }
        if (pronos[pid].teamOpen === false) {
          pronos[pid].team = (await F.getDocFromServer(F.doc(this.db, 'protectedTeams', pid))).data()?.value || null;
        } else if (!Object.hasOwn(pronos[pid], 'team')) {
          const legacy = await F.getDoc(F.doc(this.db, 'groups', COMMON_GROUP, 'teams', pid)).catch(() => null);
          if (legacy?.exists()) pronos[pid].team = legacy.data().value;
        }
      }
    }
    this.cache = { players, pronos }; this.cacheAt = Date.now();
    return this.cache;
  }
  async saveDaily(day, answer) {
    if (!this._me || !canAnswer(day) || !Number.isInteger(answer) || answer < 0 || answer > 4)
      throw new Error('Réponse indisponible.');
    const { F } = this;
    if (!this.secureLaunch) throw new Error('Le quiz ouvrira avec les invitations.');
    const pid = this._me.pid;
    const ref = F.doc(this.db, 'quizPrivate', pid);
    const result = await F.runTransaction(this.db, async tx => {
      const current = (await tx.get(ref)).data() || {};
      if (Object.hasOwn(current.answers || {}, day))
        return {answer:current.answers[day], points:current.points, status:current.status || {}, playedAt:current.playedAt || {}};
      const points = (current.points || 0) + Number(questions[day].correct === answer);
      const playedAt = {...current.playedAt,[day]:F.serverTimestamp()};
      const status = {...current.status,[day]:questions[day].correct === answer};
      tx.set(ref, {answers:{...current.answers,[day]:answer}, points, day, playedAt,status});
      tx.set(F.doc(this.db,'quizActivity',pid),{playedAt});
      tx.set(F.doc(this.db,'quizResults',pid),{playedAt,status});
      tx.update(F.doc(this.db,'pronos',pid), {quizPoints:points, updatedAt:F.serverTimestamp()});
      return {answer, points, status, playedAt:{...current.playedAt,[day]:Date.now()}};
    });
    this.cache = null;
    return result;
  }
  async savePronoDraft(value, base, pid = this._me?.pid) {
    if (!pid || this._me?.pid !== pid || !this.secureLaunch) throw new Error('Reconnecte-toi.');
    const ref=this.F.doc(this.db,'pronoDrafts',pid);
    if (!value) return this.F.deleteDoc(ref);
    await this.F.setDoc(ref,{value,base:base || 'null',updatedAt:this.F.serverTimestamp()});
    this.cache=null;
  }
  async saveWeekly(week, picks) {
    if (!this._me) throw new Error('Reconnecte-toi pour jouer.');
    if (!weeklyCanPick(week) || !validWeeklyPick(picks)) throw new Error('Ce prono est clos ou invalide.');
    const { F } = this;
    await F.updateDoc(F.doc(this.db, 'pronos', this._me.pid), {
      ['weekly.' + week]: picks, updatedAt: F.serverTimestamp()
    });
    this.cache = null;
  }
  async save(patch, gp) {
    if (Object.hasOwn(patch, 'l1') || Object.hasOwn(patch, 'l1at')) throw new StoreError('closed', 'L’étape janvier est archivée, sans points.');
    const { F } = this; if (!this._me) throw new StoreError('auth', 'Choisis d’abord ton pseudo.');
    const ref = F.doc(this.db, 'pronos', this._me.pid);
    const w0 = clampWeek(weekOf(Date.now()));
    /* l'horloge du téléphone peut différer de celle du serveur autour de lundi minuit */
    for (const w of gp ? [w0, w0 + 1, w0 - 1] : [null]) {
      try { await this.groups.writeProno(ref, patch, gp, w); this.cache = null; return; }
      catch (e) { if (!gp || e.code !== 'permission-denied') throw new StoreError('net', 'Enregistrement impossible : ' + (e.code === 'permission-denied' ? 'ce pari est clos.' : 'vérifie ta connexion.')); }
    }
    throw new StoreError('net', 'Enregistrement refusé : ce pari est peut-être clos.');
  }
}

export async function openStore() {
  if (FIREBASE) {
    const s = new FirebaseStore(FIREBASE); await s.init(); return s;
  }
  const s = new LocalStore(); await s.init(); return s;
}

export function initialStore() {
  return FIREBASE ? cachedStore(readSession()) : new LocalStore();
}
