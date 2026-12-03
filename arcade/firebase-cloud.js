// KAIA Arcade — Direct Firebase Account, Password, Live Stats, Leaderboards & Direct Cloud Saves
// Zero local game saves: all plays, high scores, lives, IMPOSIBLE?! & Island Adventure saves live directly in Firestore (`accounts/{usernameKey}`).

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAnalytics, isSupported as isAnalyticsSupported } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-analytics.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const SESSION_KEY = "kaia-firebase-session-v1";
const LEGACY_KEYS = {
  arcade: "kaia-arcade-registry-v1",
  imposible: "kaia-imposible-save-v1",
  island: "kaia-island-adventure-save",
};

const SCORE_TYPES = { "star-hop": "time" };
const HIDDEN_PLAYERS = new Set(["", "Guest", "Saved on device"]);

let FIREBASE_CONFIG = null;
let app = null;
let db = null;

let firestoreConnected = false;
let firestoreError = null;
let initialized = false;
let latestLiveStats = null;
let accountsUnsub = null;
let accountDocUnsub = null;

// Active signed-in account held strictly in memory (synced directly with Firestore)
let activeAccount = null; // { usernameKey, username, hasPassword, passwordSalt, passwordHash, games, lives, saves }
let pendingWriteTimer = null;
let pendingWriteFields = null;

// ── Name normalization & SHA-256 password hashing (Web Crypto + pure-JS fallback for HTTP LAN) ──

function cleanUsername(name) {
  return String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
}

function toUsernameKey(name) {
  const cleaned = cleanUsername(name)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return cleaned;
}

function makeSalt() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compact pure-JS SHA-256 fallback so password hashing also works over plain HTTP LAN (e.g. 192.168.x.x)
function sha256Fallback(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const maxWord = Math.pow(2, 32);
  let result = "";
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += "\x80";
  while ((ascii.length % 64) - 56) ascii += "\x00";
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ (~e & hash[6]))
        + k[i]
        + (w[i] = i < 16 ? w[i] : (
          w[i - 16]
          + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
          + w[i - 7]
          + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

async function hashPassword(salt, usernameKey, password) {
  const input = `${salt}:${usernameKey}:${String(password || "")}`;
  try {
    if (globalThis.crypto?.subtle) {
      const encoded = new TextEncoder().encode(input);
      const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch { /* fall through to pure-JS SHA-256 */ }
  const utf8 = unescape(encodeURIComponent(input));
  return sha256Fallback(utf8);
}

// ── Lightweight auth session pointer (contains ONLY login identity, ZERO game saves) ──

function readSession() {
  for (const store of [globalThis.sessionStorage, globalThis.localStorage]) {
    try {
      const raw = store?.getItem(SESSION_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.usernameKey === "string" && parsed.usernameKey.length >= 2) {
        return parsed;
      }
    } catch { /* ignore */ }
  }
  return null;
}

function writeSession(acct) {
  if (!acct) {
    clearSession();
    return;
  }
  const minimal = JSON.stringify({
    usernameKey: acct.usernameKey,
    username: acct.username,
    passwordHash: acct.hasPassword ? (acct.passwordHash || "") : "",
  });
  try { globalThis.sessionStorage?.setItem(SESSION_KEY, minimal); } catch { /* ignore */ }
  try { globalThis.localStorage?.setItem(SESSION_KEY, minimal); } catch { /* ignore */ }
}

function clearSession() {
  try { globalThis.sessionStorage?.removeItem(SESSION_KEY); } catch { /* ignore */ }
  try { globalThis.localStorage?.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

// ── Score helpers & real-time leaderboard aggregation across all Firebase accounts ──

function isBetterScore(gameId, candidate, current) {
  if (!Number.isFinite(candidate) || candidate <= 0) return false;
  if (!Number.isFinite(current) || current <= 0) return true;
  return SCORE_TYPES[gameId] === "time" ? candidate < current : candidate > current;
}

function aggregateAccountDocs(docs) {
  const gameAgg = {};
  let totalPlays = 0;
  let totalPlayers = 0;

  for (const d of docs) {
    if (!d || typeof d !== "object") continue;
    const uName = cleanUsername(d.username);
    if (!uName || HIDDEN_PLAYERS.has(uName)) continue;
    totalPlayers += 1;

    const games = d.games && typeof d.games === "object" ? d.games : {};
    for (const [gameId, g] of Object.entries(games)) {
      if (!g || typeof g !== "object") continue;
      const plays = Number.isFinite(g.plays) && g.plays > 0 ? Math.floor(g.plays) : 0;
      const best = Number.isFinite(g.best) && g.best > 0 ? Number(g.best) : null;
      if (plays === 0 && best === null) continue;

      if (!gameAgg[gameId]) {
        gameAgg[gameId] = {
          plays: 0,
          players: [],
          highScore: null,
          holder: "",
        };
      }
      const bucket = gameAgg[gameId];
      bucket.plays += plays;
      totalPlays += plays;
      bucket.players.push({ name: uName, score: best, plays });

      if (best !== null && isBetterScore(gameId, best, bucket.highScore)) {
        bucket.highScore = best;
        bucket.holder = uName;
      }
    }
  }

  const outGames = {};
  for (const [gameId, bucket] of Object.entries(gameAgg)) {
    const isTime = SCORE_TYPES[gameId] === "time";
    const leaderboard = bucket.players
      .filter((entry) => entry.score !== null && entry.score > 0)
      .sort((a, b) => (isTime ? a.score - b.score : b.score - a.score))
      .slice(0, 10);

    outGames[gameId] = {
      plays: bucket.plays,
      uniquePlayers: bucket.players.length,
      highScore: bucket.highScore,
      holder: bucket.holder,
      leaderboard,
    };
  }

  return {
    source: "firebase",
    totalDevices: totalPlayers,
    totalPlayers,
    totalPlays,
    games: outGames,
    updatedAt: Date.now(),
  };
}

function startAccountsListener() {
  if (!db || accountsUnsub) return;
  try {
    accountsUnsub = onSnapshot(
      collection(db, "accounts"),
      (snapshot) => {
        if (snapshot.metadata?.fromCache && snapshot.empty) return;
        firestoreConnected = true;
        firestoreError = null;
        const docs = [];
        snapshot.forEach((docSnap) => docs.push(docSnap.data()));
        latestLiveStats = aggregateAccountDocs(docs);
        window.dispatchEvent(new CustomEvent("kaia:live-update", { detail: latestLiveStats }));
        window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
      },
      (err) => {
        firestoreConnected = false;
        latestLiveStats = null;
        firestoreError = err?.code || err?.message || "firestore-unavailable";
        window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
      },
    );
  } catch (err) {
    firestoreError = err?.message || "firestore-init-error";
  }
}

function watchActiveAccountDoc(usernameKey) {
  if (accountDocUnsub) {
    try { accountDocUnsub(); } catch { /* ignore */ }
    accountDocUnsub = null;
  }
  if (!db || !usernameKey) return;
  try {
    accountDocUnsub = onSnapshot(
      doc(db, "accounts", usernameKey),
      (snap) => {
        if (!snap.exists()) return;
        const remote = normalizeAccountDoc(snap.data());
        // If password was changed on another device, force re-login
        const sess = readSession();
        if (remote.hasPassword && sess && sess.usernameKey === remote.usernameKey && sess.passwordHash !== remote.passwordHash) {
          logout();
          return;
        }
        if (activeAccount && activeAccount.usernameKey === remote.usernameKey) {
          activeAccount = remote;
          window.dispatchEvent(new CustomEvent("kaia:cloud-save-loaded", { detail: { usernameKey: remote.usernameKey } }));
          window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
        }
      },
      () => { /* handled by main listener */ },
    );
  } catch { /* ignore */ }
}

function normalizeAccountDoc(data) {
  const username = cleanUsername(data?.username || "");
  const usernameKey = String(data?.usernameKey || toUsernameKey(username));
  return {
    usernameKey,
    username,
    hasPassword: Boolean(data?.hasPassword && data?.passwordHash),
    passwordSalt: typeof data?.passwordSalt === "string" ? data.passwordSalt : "",
    passwordHash: typeof data?.passwordHash === "string" ? data.passwordHash : "",
    games: data?.games && typeof data.games === "object" ? { ...data.games } : {},
    lives: data?.lives && typeof data.lives === "object" ? { ...data.lives } : {},
    saves: data?.saves && typeof data.saves === "object" ? { ...data.saves } : {},
  };
}

// ── Direct Firestore writes (NO localStorage game saves!) ────────────────────

async function flushAccountWrite() {
  if (pendingWriteTimer) {
    clearTimeout(pendingWriteTimer);
    pendingWriteTimer = null;
  }
  if (!db || !activeAccount || !pendingWriteFields) return false;
  const payload = {
    usernameKey: activeAccount.usernameKey,
    username: activeAccount.username,
    ...pendingWriteFields,
    updatedAt: serverTimestamp(),
  };
  pendingWriteFields = null;
  try {
    await setDoc(doc(db, "accounts", activeAccount.usernameKey), payload, { merge: true });
    firestoreConnected = true;
    firestoreError = null;
    return true;
  } catch (err) {
    firestoreError = err?.code || err?.message || "firestore-write-failed";
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    return false;
  }
}

function scheduleAccountWrite(fields, immediate = false) {
  if (!activeAccount) return;
  pendingWriteFields = { ...(pendingWriteFields || {}), ...fields };
  if (immediate) {
    void flushAccountWrite();
    return;
  }
  if (pendingWriteTimer) clearTimeout(pendingWriteTimer);
  pendingWriteTimer = setTimeout(() => {
    void flushAccountWrite();
  }, 300);
}

// One-time migration of any leftover legacy localStorage data into Firebase, then remove local saves completely
async function absorbAndPurgeLegacyLocalSaves(acct) {
  if (!acct || !globalThis.localStorage) return false;
  let migrated = false;
  const updates = {};

  try {
    // 1. Legacy IMPOSIBLE?! save
    const rawImp = localStorage.getItem(LEGACY_KEYS.imposible);
    if (rawImp) {
      if (!acct.saves.imposible) {
        try {
          const parsed = JSON.parse(rawImp);
          if (parsed && typeof parsed === "object") {
            acct.saves.imposible = parsed;
            updates.saves = { ...(acct.saves) };
            const cleared = new Set([
              ...Object.keys(parsed.completedLevels || {}),
              ...Object.keys(parsed.assistedCompletedLevels || {}),
            ]).size;
            if (cleared > 0) {
              const cur = acct.games.imposible || { plays: 0, best: null, lastPlayed: Date.now() };
              if (isBetterScore("imposible", cleared, cur.best)) cur.best = cleared;
              if (!cur.plays) cur.plays = 1;
              acct.games.imposible = cur;
              updates.games = { ...acct.games };
            }
            migrated = true;
          }
        } catch { /* ignore corrupt */ }
      }
      localStorage.removeItem(LEGACY_KEYS.imposible);
    }

    // 2. Legacy Island Adventure save
    const rawIsl = localStorage.getItem(LEGACY_KEYS.island);
    if (rawIsl) {
      if (!acct.saves.islandAdventure) {
        try {
          const parsed = JSON.parse(rawIsl);
          if (parsed && typeof parsed === "object") {
            acct.saves.islandAdventure = parsed;
            updates.saves = { ...(acct.saves) };
            const iconCount = Object.values(parsed.catches || {}).reduce(
              (sum, byVar) => sum + Object.values(byVar || {}).filter((e) => (e?.count || 0) > 0).length,
              0,
            );
            if (iconCount > 0) {
              const cur = acct.games["island-adventure"] || { plays: 0, best: null, lastPlayed: Date.now() };
              if (isBetterScore("island-adventure", iconCount, cur.best)) cur.best = iconCount;
              if (!cur.plays) cur.plays = 1;
              acct.games["island-adventure"] = cur;
              updates.games = { ...acct.games };
            }
            migrated = true;
          }
        } catch { /* ignore corrupt */ }
      }
      localStorage.removeItem(LEGACY_KEYS.island);
    }

    // 3. Legacy arcade registry (matching this username if present)
    const rawArc = localStorage.getItem(LEGACY_KEYS.arcade);
    if (rawArc) {
      try {
        const parsed = JSON.parse(rawArc);
        if (parsed && parsed.games && typeof parsed.games === "object") {
          for (const [gid, g] of Object.entries(parsed.games)) {
            const pRec = g?.players?.[acct.username];
            if (!pRec) continue;
            const cur = acct.games[gid] || { plays: 0, best: null, lastPlayed: Date.now() };
            if (Number.isFinite(pRec.plays) && pRec.plays > cur.plays) {
              cur.plays = Math.floor(pRec.plays);
              migrated = true;
            }
            if (Number.isFinite(pRec.best) && isBetterScore(gid, pRec.best, cur.best)) {
              cur.best = Number(pRec.best);
              migrated = true;
            }
            acct.games[gid] = cur;
            updates.games = { ...acct.games };
          }
        }
      } catch { /* ignore */ }
      localStorage.removeItem(LEGACY_KEYS.arcade);
    }
  } catch { /* ignore storage errors */ }

  if (migrated && db) {
    try {
      await setDoc(doc(db, "accounts", acct.usernameKey), {
        usernameKey: acct.usernameKey,
        username: acct.username,
        ...updates,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch { /* ignore */ }
  }
  return migrated;
}

// ── Account API (Username + Password) ────────────────────────────────────────

async function waitForReady(timeoutMs = 5000) {
  if (initialized) return Boolean(db);
  const start = Date.now();
  while (!initialized && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 40));
  }
  return Boolean(db);
}

async function checkUsername(rawName) {
  const ready = await waitForReady();
  const username = cleanUsername(rawName);
  const usernameKey = toUsernameKey(username);
  if (username.length < 2 || usernameKey.length < 2) {
    return { ok: false, error: "Username must be at least 2 letters or numbers." };
  }
  if (!ready || !db) {
    return { ok: false, error: firestoreError || "Firebase is not configured yet." };
  }
  try {
    const snap = await getDoc(doc(db, "accounts", usernameKey));
    firestoreConnected = true;
    firestoreError = null;
    if (!snap.exists()) {
      return { ok: true, exists: false, usernameKey, username, hasPassword: false };
    }
    const data = normalizeAccountDoc(snap.data());
    return {
      ok: true,
      exists: true,
      usernameKey: data.usernameKey,
      username: data.username || username,
      hasPassword: data.hasPassword,
    };
  } catch (err) {
    firestoreError = err?.code || err?.message || "firestore-read-failed";
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    return { ok: false, error: firestoreError };
  }
}

async function activateAccount(acct) {
  activeAccount = acct;
  writeSession(acct);
  await absorbAndPurgeLegacyLocalSaves(acct);
  watchActiveAccountDoc(acct.usernameKey);
  window.dispatchEvent(new CustomEvent("kaia:player-change", { detail: { player: acct.username } }));
  window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
  window.dispatchEvent(new CustomEvent("kaia:cloud-save-loaded", { detail: { usernameKey: acct.usernameKey } }));
  return acct;
}

async function createAccount(rawName, password = "") {
  const ready = await waitForReady();
  const username = cleanUsername(rawName);
  const usernameKey = toUsernameKey(username);
  if (username.length < 2 || usernameKey.length < 2) {
    return { ok: false, error: "Username must be at least 2 letters or numbers." };
  }
  if (!ready || !db) {
    return { ok: false, error: firestoreError || "Firebase is not configured yet." };
  }
  try {
    const ref = doc(db, "accounts", usernameKey);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      return { ok: false, error: "That username already exists." };
    }

    let hasPassword = false;
    let passwordSalt = "";
    let passwordHash = "";
    const cleanPw = String(password || "");
    if (cleanPw.length > 0) {
      if (cleanPw.length < 4) return { ok: false, error: "Password must be at least 4 characters." };
      hasPassword = true;
      passwordSalt = makeSalt();
      passwordHash = await hashPassword(passwordSalt, usernameKey, cleanPw);
    }

    const newAcct = {
      usernameKey,
      username,
      hasPassword,
      passwordSalt,
      passwordHash,
      games: {},
      lives: {},
      saves: {},
    };

    await setDoc(ref, {
      ...newAcct,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    firestoreConnected = true;
    firestoreError = null;
    await activateAccount(newAcct);
    return { ok: true, account: newAcct };
  } catch (err) {
    firestoreError = err?.code || err?.message || "account-create-failed";
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    return { ok: false, error: firestoreError };
  }
}

async function loginAccount(rawName, password = "") {
  const ready = await waitForReady();
  const username = cleanUsername(rawName);
  const usernameKey = toUsernameKey(username);
  if (username.length < 2 || usernameKey.length < 2) {
    return { ok: false, error: "Enter a valid username." };
  }
  if (!ready || !db) {
    return { ok: false, error: firestoreError || "Firebase is not configured yet." };
  }
  try {
    const snap = await getDoc(doc(db, "accounts", usernameKey));
    if (!snap.exists()) {
      return { ok: false, error: "Account not found." };
    }
    const acct = normalizeAccountDoc(snap.data());
    if (acct.hasPassword) {
      const cleanPw = String(password || "");
      if (!cleanPw) return { ok: false, error: "Password is required for this username." };
      const attempt = await hashPassword(acct.passwordSalt, acct.usernameKey, cleanPw);
      if (attempt !== acct.passwordHash) {
        return { ok: false, error: "Incorrect password. Please try again." };
      }
    }
    firestoreConnected = true;
    firestoreError = null;
    await activateAccount(acct);
    return { ok: true, account: acct };
  } catch (err) {
    firestoreError = err?.code || err?.message || "login-failed";
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    return { ok: false, error: firestoreError };
  }
}

async function setPassword(newPassword, currentPassword = "") {
  if (!db || !activeAccount) {
    return { ok: false, error: "Log in first before setting a password." };
  }
  const cleanNew = String(newPassword || "");
  if (cleanNew.length < 4) {
    return { ok: false, error: "Password must be at least 4 characters." };
  }
  if (activeAccount.hasPassword) {
    const attempt = await hashPassword(activeAccount.passwordSalt, activeAccount.usernameKey, currentPassword);
    if (attempt !== activeAccount.passwordHash) {
      return { ok: false, error: "Current password is incorrect." };
    }
  }
  try {
    const salt = makeSalt();
    const hash = await hashPassword(salt, activeAccount.usernameKey, cleanNew);
    await setDoc(doc(db, "accounts", activeAccount.usernameKey), {
      usernameKey: activeAccount.usernameKey,
      username: activeAccount.username,
      hasPassword: true,
      passwordSalt: salt,
      passwordHash: hash,
      updatedAt: serverTimestamp(),
    }, { merge: true });
    activeAccount.hasPassword = true;
    activeAccount.passwordSalt = salt;
    activeAccount.passwordHash = hash;
    writeSession(activeAccount);
    window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.code || err?.message || "password-save-failed" };
  }
}

function logout() {
  if (accountDocUnsub) {
    try { accountDocUnsub(); } catch { /* ignore */ }
    accountDocUnsub = null;
  }
  activeAccount = null;
  pendingWriteFields = null;
  clearSession();
  window.dispatchEvent(new CustomEvent("kaia:player-change", { detail: { player: "" } }));
  window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
  window.dispatchEvent(new CustomEvent("kaia:cloud-save-loaded", { detail: { usernameKey: "" } }));
}

// ── Direct Firebase Game Stats, Lives & Saves ────────────────────────────────

function recordGamePlay(gameId) {
  if (!activeAccount || !gameId) return null;
  const now = Date.now();
  const prev = activeAccount.games[gameId] || { plays: 0, best: null, lastPlayed: now };
  const next = {
    plays: Math.max(0, Math.floor(Number(prev.plays) || 0)) + 1,
    best: Number.isFinite(prev.best) && prev.best > 0 ? Number(prev.best) : null,
    lastPlayed: now,
  };
  activeAccount.games[gameId] = next;
  scheduleAccountWrite({ games: { ...activeAccount.games } }, true);
  return next;
}

function recordGameScore(gameId, score) {
  if (!activeAccount || !gameId || !Number.isFinite(score) || score <= 0) return null;
  const now = Date.now();
  const prev = activeAccount.games[gameId] || { plays: 1, best: null, lastPlayed: now };
  const best = isBetterScore(gameId, score, prev.best) ? Number(score) : prev.best;
  const next = {
    plays: Math.max(1, Math.floor(Number(prev.plays) || 1)),
    best: Number.isFinite(best) && best > 0 ? Number(best) : null,
    lastPlayed: now,
  };
  activeAccount.games[gameId] = next;
  scheduleAccountWrite({ games: { ...activeAccount.games } }, true);
  return next;
}

function getAccountGame(gameId) {
  return activeAccount?.games?.[gameId] || null;
}

function getAccountLives(gameId) {
  return activeAccount?.lives?.[gameId] || null;
}

function setAccountLives(gameId, entry) {
  if (!activeAccount || !gameId || !entry) return;
  activeAccount.lives[gameId] = {
    lives: Math.max(0, Math.floor(Number(entry.lives) || 0)),
    updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : Date.now(),
  };
  scheduleAccountWrite({ lives: { ...activeAccount.lives } }, true);
}

function getGameSave(saveKey) {
  return activeAccount?.saves?.[saveKey] || null;
}

function saveGameData(saveKey, data) {
  if (!activeAccount || !saveKey || !data) return false;
  activeAccount.saves[saveKey] = data;
  scheduleAccountWrite({ saves: { ...activeAccount.saves } }, false);
  return true;
}

function getStatus() {
  const sess = readSession();
  return {
    ready: initialized,
    connected: firestoreConnected,
    error: firestoreError,
    loggedIn: Boolean(activeAccount),
    username: activeAccount?.username || sess?.username || "",
    usernameKey: activeAccount?.usernameKey || sess?.usernameKey || "",
    hasPassword: Boolean(activeAccount?.hasPassword),
    projectId: FIREBASE_CONFIG?.projectId || "not-configured",
  };
}

// Expose global API immediately (even before async config finishes loading)
window.KAIA_CLOUD = {
  cleanUsername,
  toUsernameKey,
  getStatus,
  getLiveStats: () => latestLiveStats,
  getActiveAccount: () => activeAccount,
  checkUsername,
  createAccount,
  loginAccount,
  setPassword,
  logout,
  recordGamePlay,
  recordGameScore,
  getAccountGame,
  getAccountLives,
  setAccountLives,
  getGameSave,
  saveGameData,
  flushAccountWrite,
  waitForReady,
};

window.addEventListener("pagehide", () => {
  void flushAccountWrite();
});

async function bootFirebase() {
  try {
    const mod = await import("./firebase-config.js");
    FIREBASE_CONFIG = mod?.FIREBASE_CONFIG || null;
  } catch {
    FIREBASE_CONFIG = null;
  }

  if (!FIREBASE_CONFIG?.apiKey || !FIREBASE_CONFIG?.projectId) {
    firestoreError = "firebase-env-not-set";
    initialized = true;
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    window.dispatchEvent(new CustomEvent("kaia:cloud-ready", { detail: window.KAIA_CLOUD }));
    return;
  }

  app = initializeApp(FIREBASE_CONFIG);
  db = getFirestore(app);

  isAnalyticsSupported()
    .then((ok) => { if (ok) getAnalytics(app); })
    .catch(() => {});

  // Start real-time live stats & leaderboard listener across all accounts
  startAccountsListener();

  // Restore active login session directly from Firestore (verified against passwordHash)
  const sess = readSession();
  if (sess?.usernameKey) {
    try {
      const snap = await getDoc(doc(db, "accounts", sess.usernameKey));
      if (snap.exists()) {
        const acct = normalizeAccountDoc(snap.data());
        if (!acct.hasPassword || acct.passwordHash === sess.passwordHash) {
          firestoreConnected = true;
          firestoreError = null;
          await activateAccount(acct);
        } else {
          clearSession();
        }
      } else {
        clearSession();
      }
    } catch (err) {
      firestoreError = err?.code || err?.message || "firestore-unavailable";
    }
  }

  initialized = true;
  window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
  window.dispatchEvent(new CustomEvent("kaia:cloud-ready", { detail: window.KAIA_CLOUD }));
}

void bootFirebase();
