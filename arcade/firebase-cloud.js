// KAIA Arcade — Firebase Cloud Integration (Real-Time Live Stats, Global Leaderboards & Cross-Device Cloud Save)
// Uses official Firebase v11 ES modules from Google gstatic CDN (no bundler required) with automatic offline LocalStorage fallback.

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
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

let FIREBASE_CONFIG = null;
let app = null;
let db = null;
let auth = null;

const SCORE_TYPES = { "star-hop": "time" };
const HIDDEN_PLAYERS = new Set(["", "Guest", "Saved on device"]);
const SYNC_CODE_STORAGE_KEY = "kaia-cloud-sync-code-v1";
const IMPOSIBLE_SAVE_KEY = "kaia-imposible-save-v1";
const ISLAND_SAVE_KEY = "kaia-island-adventure-save";

let currentUser = null;
let firestoreConnected = false;
let firestoreError = null;
let latestLiveStats = null;
let deviceUnsub = null;
let saveDebounceTimer = null;

function cleanName(name) {
  return String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
}

function cleanSyncCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 24);
}

function getStoredSyncCode() {
  try {
    return cleanSyncCode(localStorage.getItem(SYNC_CODE_STORAGE_KEY) || "");
  } catch {
    return "";
  }
}

function setStoredSyncCode(code) {
  const clean = cleanSyncCode(code);
  try {
    if (clean) localStorage.setItem(SYNC_CODE_STORAGE_KEY, clean);
    else localStorage.removeItem(SYNC_CODE_STORAGE_KEY);
  } catch { /* ignore */ }
  return clean;
}

function getCloudSaveDocId() {
  if (currentUser && !currentUser.isAnonymous && currentUser.uid) {
    return `uid_${currentUser.uid}`;
  }
  const code = getStoredSyncCode();
  if (code && code.length >= 4) {
    return `code_${code}`;
  }
  return null;
}

function isBetterScore(gameId, candidate, current) {
  if (!Number.isFinite(candidate) || candidate <= 0) return false;
  if (current === null || !Number.isFinite(current) || current <= 0) return true;
  return SCORE_TYPES[gameId] === "time" ? candidate < current : candidate > current;
}

function aggregateDeviceDocs(docs) {
  const uniquePlayers = new Set();
  const gameAgg = {};
  let totalPlays = 0;
  let deviceCount = 0;

  for (const data of docs) {
    if (!data || typeof data !== "object") continue;
    deviceCount += 1;
    const devPlayer = cleanName(data.currentPlayer);
    if (devPlayer && !HIDDEN_PLAYERS.has(devPlayer)) {
      uniquePlayers.add(devPlayer.toLowerCase());
    }

    const games = data.games && typeof data.games === "object" ? data.games : {};
    for (const [gameId, g] of Object.entries(games)) {
      if (!g || typeof g !== "object") continue;
      if (!gameAgg[gameId]) {
        gameAgg[gameId] = {
          plays: 0,
          playerBest: new Map(), // lowerName -> { name, score, plays }
          highScore: null,
          holder: "",
        };
      }
      const bucket = gameAgg[gameId];
      const gPlays = Number.isFinite(g.plays) && g.plays > 0 ? Math.floor(g.plays) : 0;
      bucket.plays += gPlays;
      totalPlays += gPlays;

      const playersMap = g.players && typeof g.players === "object" ? g.players : {};
      for (const [rawP, rec] of Object.entries(playersMap)) {
        const pName = cleanName(rawP);
        if (!pName || HIDDEN_PLAYERS.has(pName)) continue;
        const key = pName.toLowerCase();
        uniquePlayers.add(key);

        const pScore = Number.isFinite(rec?.best) && rec.best > 0 ? Number(rec.best) : null;
        const pPlays = Number.isFinite(rec?.plays) && rec.plays > 0 ? Math.floor(rec.plays) : 0;
        const prev = bucket.playerBest.get(key);
        if (!prev) {
          bucket.playerBest.set(key, { name: pName, score: pScore, plays: pPlays });
        } else {
          prev.plays += pPlays;
          if (isBetterScore(gameId, pScore, prev.score)) {
            prev.score = pScore;
            prev.name = pName;
          }
        }
        if (isBetterScore(gameId, pScore, bucket.highScore)) {
          bucket.highScore = pScore;
          bucket.holder = pName;
        }
      }

      // Also honor device-level highScore fallback if players map didn't capture it
      const hs = Number.isFinite(g.highScore) && g.highScore > 0 ? Number(g.highScore) : null;
      const holder = cleanName(g.highScoreHolder || devPlayer);
      if (hs && isBetterScore(gameId, hs, bucket.highScore)) {
        bucket.highScore = hs;
        bucket.holder = holder && !HIDDEN_PLAYERS.has(holder) ? holder : (bucket.holder || "Player");
      }
    }
  }

  const outGames = {};
  for (const [gameId, bucket] of Object.entries(gameAgg)) {
    const isTime = SCORE_TYPES[gameId] === "time";
    const leaderboard = [...bucket.playerBest.values()]
      .filter((entry) => entry.score !== null && entry.score > 0)
      .sort((a, b) => (isTime ? a.score - b.score : b.score - a.score))
      .slice(0, 10);

    outGames[gameId] = {
      plays: bucket.plays,
      uniquePlayers: bucket.playerBest.size,
      highScore: bucket.highScore,
      holder: bucket.holder,
      leaderboard,
    };
  }

  return {
    source: "firebase",
    totalDevices: deviceCount,
    totalPlayers: uniquePlayers.size,
    totalPlays,
    games: outGames,
    updatedAt: Date.now(),
  };
}

function startLiveListener() {
  if (!db || deviceUnsub) return;
  try {
    deviceUnsub = onSnapshot(
      collection(db, "arcade_devices"),
      (snapshot) => {
        // Ignore empty initial cache emissions until Firestore confirms server access
        if (snapshot.metadata?.fromCache && snapshot.empty) return;
        firestoreConnected = true;
        firestoreError = null;
        const docs = [];
        snapshot.forEach((docSnap) => docs.push(docSnap.data()));
        latestLiveStats = aggregateDeviceDocs(docs);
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

async function syncDeviceStats(arcadeState) {
  if (!db || !arcadeState || !arcadeState.deviceId) return false;
  try {
    const cleanGames = {};
    const srcGames = arcadeState.games || {};
    for (const [gid, g] of Object.entries(srcGames)) {
      if (!g || typeof g !== "object") continue;
      const cleanPlayers = {};
      for (const [pName, pRec] of Object.entries(g.players || {})) {
        const cn = cleanName(pName);
        if (!cn || HIDDEN_PLAYERS.has(cn)) continue;
        cleanPlayers[cn] = {
          plays: Math.max(0, Math.floor(Number(pRec?.plays) || 0)),
          best: Number.isFinite(pRec?.best) && pRec.best > 0 ? Number(pRec.best) : null,
          lastPlayed: Number(pRec?.lastPlayed) || Date.now(),
        };
      }
      cleanGames[gid] = {
        plays: Math.max(0, Math.floor(Number(g.plays) || 0)),
        highScore: Number.isFinite(g.highScore) && g.highScore > 0 ? Number(g.highScore) : null,
        highScoreHolder: cleanName(g.highScoreHolder || ""),
        players: cleanPlayers,
      };
    }

    await setDoc(
      doc(db, "arcade_devices", arcadeState.deviceId),
      {
        deviceId: arcadeState.deviceId,
        currentPlayer: cleanName(arcadeState.currentPlayer || ""),
        uid: currentUser?.uid || null,
        games: cleanGames,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    firestoreConnected = true;
    firestoreError = null;
    return true;
  } catch (err) {
    firestoreError = err?.code || err?.message || "sync-failed";
    return false;
  }
}

// ── Non-destructive Cloud Save Merging ──────────────────────────────────────

function mergeRecordMaps(localMap = {}, cloudMap = {}) {
  const out = { ...localMap };
  for (const [k, c] of Object.entries(cloudMap || {})) {
    if (!c || typeof c !== "object") continue;
    const l = out[k];
    if (!l) {
      out[k] = { ...c };
    } else {
      out[k] = {
        bestDeaths: Math.min(Number(l.bestDeaths ?? 9999), Number(c.bestDeaths ?? 9999)),
        bestTime: Math.min(Number(l.bestTime ?? 9999), Number(c.bestTime ?? 9999)),
        clears: Math.max(Number(l.clears ?? 1), Number(c.clears ?? 1)),
        completedAt: (l.completedAt || "") > (c.completedAt || "") ? l.completedAt : c.completedAt,
      };
    }
  }
  return out;
}

function mergeImposibleSave(localSave, cloudSave) {
  if (!cloudSave || typeof cloudSave !== "object") return localSave;
  if (!localSave || typeof localSave !== "object") return cloudSave;
  const unlocked = new Set([...(localSave.unlockedLevels || []), ...(cloudSave.unlockedLevels || [])]);
  const achievements = new Set([...(localSave.achievements || []), ...(cloudSave.achievements || [])]);
  return {
    ...localSave,
    character: localSave.character || cloudSave.character || "Angela",
    unlockedLevels: [...unlocked].sort((a, b) => a - b),
    completedLevels: mergeRecordMaps(localSave.completedLevels, cloudSave.completedLevels),
    assistedCompletedLevels: mergeRecordMaps(localSave.assistedCompletedLevels, cloudSave.assistedCompletedLevels),
    totalDeaths: Math.max(Number(localSave.totalDeaths) || 0, Number(cloudSave.totalDeaths) || 0),
    fakePlatformDeaths: Math.max(Number(localSave.fakePlatformDeaths) || 0, Number(cloudSave.fakePlatformDeaths) || 0),
    totalAttempts: Math.max(Number(localSave.totalAttempts) || 0, Number(cloudSave.totalAttempts) || 0),
    achievements: [...achievements],
    lastPlayedLevel: Math.max(Number(localSave.lastPlayedLevel) || 1, Number(cloudSave.lastPlayedLevel) || 1),
    updatedAt: new Date().toISOString(),
  };
}

function countIslandProgress(s) {
  if (!s || typeof s !== "object") return 0;
  const dex = s.catches && typeof s.catches === "object"
    ? Object.values(s.catches).reduce((sum, byVar) => sum + Object.values(byVar || {}).filter((e) => (e?.count || 0) > 0).length, 0)
    : 0;
  const loc = Array.isArray(s.discoveredLocations) ? s.discoveredLocations.length : 0;
  const coins = Number(s.coins) || 0;
  return dex * 1000 + loc * 100 + Math.min(coins, 999);
}

function mergeIslandSave(localSave, cloudSave) {
  if (!cloudSave || typeof cloudSave !== "object") return localSave;
  if (!localSave || typeof localSave !== "object") return cloudSave;
  // Pick the save with greater progression, or newer timestamp if tied
  const lScore = countIslandProgress(localSave);
  const cScore = countIslandProgress(cloudSave);
  if (cScore > lScore) return cloudSave;
  if (lScore > cScore) return localSave;
  const lTime = Date.parse(localSave.updatedAt || 0) || 0;
  const cTime = Date.parse(cloudSave.updatedAt || 0) || 0;
  return cTime > lTime ? cloudSave : localSave;
}

function readLocalJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key, val) {
  try {
    if (val) localStorage.setItem(key, JSON.stringify(val));
  } catch { /* ignore */ }
}

async function pullCloudSaves() {
  if (!db) return { ok: false, error: firestoreError || "firebase-not-configured" };
  const docId = getCloudSaveDocId();
  if (!docId) return { ok: false, reason: "not-signed-in" };
  try {
    const snap = await getDoc(doc(db, "cloud_saves", docId));
    if (!snap.exists()) {
      await pushCloudSaves();
      return { ok: true, merged: false, created: true };
    }
    const cloud = snap.data();
    let changed = false;

    if (cloud.imposible) {
      const localImp = readLocalJson(IMPOSIBLE_SAVE_KEY);
      const mergedImp = mergeImposibleSave(localImp, cloud.imposible);
      writeLocalJson(IMPOSIBLE_SAVE_KEY, mergedImp);
      changed = true;
    }
    if (cloud.islandAdventure) {
      const localIsl = readLocalJson(ISLAND_SAVE_KEY);
      const mergedIsl = mergeIslandSave(localIsl, cloud.islandAdventure);
      writeLocalJson(ISLAND_SAVE_KEY, mergedIsl);
      changed = true;
    }

    // Push merged result back so both local and cloud stay in lockstep
    await pushCloudSaves();

    if (changed) {
      window.dispatchEvent(new CustomEvent("kaia:cloud-save-loaded", { detail: { docId } }));
    }
    return { ok: true, merged: changed };
  } catch (err) {
    firestoreError = err?.code || err?.message || "pull-failed";
    return { ok: false, error: firestoreError };
  }
}

async function pushCloudSaves() {
  if (!db) return { ok: false, error: firestoreError || "firebase-not-configured" };
  const docId = getCloudSaveDocId();
  if (!docId) return { ok: false, reason: "not-signed-in" };
  try {
    const payload = {
      docId,
      uid: currentUser?.uid || null,
      displayName: cleanName(currentUser?.displayName || window.KAIA_ARCADE?.getPlayer?.() || getStoredSyncCode() || "Player"),
      updatedAt: serverTimestamp(),
      clientUpdatedAt: new Date().toISOString(),
    };
    const imp = readLocalJson(IMPOSIBLE_SAVE_KEY);
    if (imp) payload.imposible = imp;
    const isl = readLocalJson(ISLAND_SAVE_KEY);
    if (isl) payload.islandAdventure = isl;

    await setDoc(doc(db, "cloud_saves", docId), payload, { merge: true });
    firestoreConnected = true;
    firestoreError = null;
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    return { ok: true };
  } catch (err) {
    firestoreError = err?.code || err?.message || "push-failed";
    return { ok: false, error: firestoreError };
  }
}

function scheduleCloudSavePush() {
  if (!getCloudSaveDocId()) return;
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    void pushCloudSaves();
  }, 1500);
}

// ── Auth & Passcode Sync Controls ───────────────────────────────────────────

async function signInWithGoogle() {
  if (!auth) return { ok: false, error: firestoreError || "firebase-not-configured" };
  const provider = new GoogleAuthProvider();
  try {
    const res = await signInWithPopup(auth, provider);
    currentUser = res.user;
    if (currentUser?.displayName && window.KAIA_ARCADE?.setPlayer) {
      window.KAIA_ARCADE.setPlayer(currentUser.displayName);
    }
    await pullCloudSaves();
    window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
    return { ok: true, user: currentUser };
  } catch (err) {
    if (err?.code === "auth/popup-blocked" || err?.code === "auth/operation-not-supported-in-this-environment") {
      try {
        await signInWithRedirect(auth, provider);
        return { ok: true, redirected: true };
      } catch (e2) {
        return { ok: false, error: e2?.code || e2?.message };
      }
    }
    return { ok: false, error: err?.code || err?.message || "google-signin-failed" };
  }
}

async function connectSyncCode(code) {
  const clean = setStoredSyncCode(code);
  if (clean.length < 4) {
    return { ok: false, error: "Sync code must be at least 4 letters/numbers." };
  }
  const res = await pullCloudSaves();
  window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
  return res;
}

async function signOutCloud() {
  setStoredSyncCode("");
  if (auth) {
    try {
      await signOut(auth);
    } catch { /* ignore */ }
  }
  currentUser = null;
  window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
  return { ok: true };
}

function getStatus() {
  const syncCode = getStoredSyncCode();
  const isGoogle = Boolean(currentUser && !currentUser.isAnonymous);
  return {
    connected: firestoreConnected,
    error: firestoreError,
    isGoogle,
    displayName: isGoogle ? (currentUser.displayName || currentUser.email || "Google Player") : (syncCode ? `Code: ${syncCode}` : ""),
    email: isGoogle ? (currentUser.email || "") : "",
    photoURL: isGoogle ? (currentUser.photoURL || "") : "",
    syncCode,
    cloudSaveEnabled: Boolean(getCloudSaveDocId()),
    projectId: FIREBASE_CONFIG?.projectId || "not-configured",
  };
}

// Expose clean global API immediately (before async config load resolves)
window.KAIA_CLOUD = {
  getStatus,
  getLiveStats: () => latestLiveStats,
  syncDeviceStats,
  pullCloudSaves,
  pushCloudSaves,
  scheduleCloudSavePush,
  signInWithGoogle,
  connectSyncCode,
  signOutCloud,
};

async function bootFirebase() {
  try {
    const mod = await import("./firebase-config.js");
    FIREBASE_CONFIG = mod?.FIREBASE_CONFIG || null;
  } catch {
    FIREBASE_CONFIG = null;
  }

  if (!FIREBASE_CONFIG?.apiKey || !FIREBASE_CONFIG?.projectId) {
    firestoreError = "firebase-env-not-set";
    window.dispatchEvent(new CustomEvent("kaia:cloud-status", { detail: getStatus() }));
    return;
  }

  app = initializeApp(FIREBASE_CONFIG);
  db = getFirestore(app);
  auth = getAuth(app);

  // Analytics is optional and silently skipped in environments without cookie/measurement support
  isAnalyticsSupported()
    .then((ok) => { if (ok) getAnalytics(app); })
    .catch(() => {});

  // Observe auth state & attempt silent anonymous auth so Firestore rules with request.auth != null work seamlessly
  onAuthStateChanged(auth, async (user) => {
    currentUser = user || null;
    if (!user) {
      // Silent anonymous sign-in is optional — only succeeds if Anonymous provider is enabled
      signInAnonymously(auth).catch(() => {});
    } else if (!user.isAnonymous) {
      if (user.displayName && window.KAIA_ARCADE?.getPlayer && !window.KAIA_ARCADE.getPlayer()) {
        window.KAIA_ARCADE.setPlayer(user.displayName);
      }
      await pullCloudSaves();
    } else if (getStoredSyncCode()) {
      await pullCloudSaves();
    }
    window.dispatchEvent(new CustomEvent("kaia:cloud-auth", { detail: getStatus() }));
  });

  // Start real-time live stats listener immediately
  startLiveListener();
  window.dispatchEvent(new CustomEvent("kaia:cloud-ready", { detail: window.KAIA_CLOUD }));
}

void bootFirebase();
