// Migrates ALL existing player accounts, play counts, and high scores from the live Netlify `/api/stats`
// endpoint (plus local `arcade/live-stats.json`) directly into Firebase Firestore `accounts/{usernameKey}`.
// Safe & non-destructive: preserves existing passwords, lives, and game saves if an account already exists.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NETLIFY_STATS_URL = process.env.NETLIFY_STATS_URL || "https://kaiaarcade.netlify.app/api/stats";
const SCORE_TYPES = { "star-hop": "time" };
const SKIP_NAMES = new Set(["", "Guest", "Saved on device"]);
const TEST_NAME_RE = /\btest\b/i;

function cleanUsername(name) {
  return String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
}
function toUsernameKey(name) {
  let key = cleanUsername(name).normalize("NFKC").toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
  if (key.length === 1) key = "player_" + key;
  return key;
}
function toValidDisplayName(name) {
  const clean = cleanUsername(name);
  if (clean.length === 1) return "Player " + clean;
  return clean;
}
function isBetter(gameId, candidate, current) {
  if (!Number.isFinite(candidate) || candidate <= 0) return false;
  if (!Number.isFinite(current) || current <= 0) return true;
  return SCORE_TYPES[gameId] === "time" ? candidate < current : candidate > current;
}

async function loadEnv() {
  const env = { ...process.env };
  try {
    const raw = await readFile(path.join(root, ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const k = t.slice(0, i).trim();
      const v = t.slice(i + 1).trim().replace(/^['"]|['"]$/g, "");
      if (!env[k]) env[k] = v;
    }
  } catch { /* ignore */ }
  return env;
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreValue) } };
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

function fromFirestoreValue(v) {
  if (!v || typeof v !== "object") return null;
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("stringValue" in v) return v.stringValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFirestoreValue);
  if ("mapValue" in v) {
    const out = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) out[k] = fromFirestoreValue(val);
    return out;
  }
  return null;
}

const env = await loadEnv();
const projectId = env.FIREBASE_PROJECT_ID;
const apiKey = env.FIREBASE_API_KEY;
if (!projectId || !apiKey) {
  console.error("Missing FIREBASE_PROJECT_ID or FIREBASE_API_KEY in .env");
  process.exit(1);
}

const accounts = new Map();

function mergePlayerGame(rawName, gameId, plays, best, lastPlayed, mode = "add") {
  const clean = cleanUsername(rawName);
  if (SKIP_NAMES.has(clean)) return;
  const username = toValidDisplayName(clean);
  const usernameKey = toUsernameKey(clean);
  if (usernameKey.length < 2) return;

  if (!accounts.has(usernameKey)) {
    accounts.set(usernameKey, {
      usernameKey,
      username,
      games: {},
    });
  }
  const acct = accounts.get(usernameKey);
  const prev = acct.games[gameId] || { plays: 0, best: null, lastPlayed: 0 };
  const pCount = Number.isFinite(plays) && plays > 0 ? Math.floor(plays) : 0;
  prev.plays = mode === "max" ? Math.max(prev.plays, pCount) : (prev.plays + pCount);
  if (Number.isFinite(best) && best > 0 && isBetter(gameId, best, prev.best)) {
    prev.best = Number(best);
  }
  prev.lastPlayed = Math.max(prev.lastPlayed, Number(lastPlayed) || Date.now());
  acct.games[gameId] = prev;
}

// 1. Fetch ALL live players & plays from production Netlify site
console.log(`Fetching live stats from ${NETLIFY_STATS_URL} ...`);
const netlifyResp = await fetch(NETLIFY_STATS_URL);
if (!netlifyResp.ok) {
  console.error(`Failed to fetch Netlify stats: HTTP ${netlifyResp.status}`);
  process.exit(1);
}
const netlifyStats = await netlifyResp.json();
console.log(`Netlify live summary: ${netlifyStats.totalDevices} devices, ${netlifyStats.totalPlayers} players, ${netlifyStats.totalPlays} plays`);

for (const [gameId, g] of Object.entries(netlifyStats.games || {})) {
  for (const [rawName, rec] of Object.entries(g?.players || {})) {
    mergePlayerGame(rawName, gameId, rec?.plays, rec?.best, rec?.lastPlayed, "add");
  }
}

// 2. Also merge local arcade/live-stats.json (using max so we never double-count Netlify records)
try {
  const localStats = JSON.parse(await readFile(path.join(root, "arcade", "live-stats.json"), "utf8"));
  const localByPlayer = new Map();
  for (const dev of Object.values(localStats.devices || {})) {
    for (const [gameId, g] of Object.entries(dev?.games || {})) {
      for (const [rawName, rec] of Object.entries(g?.players || {})) {
        const clean = cleanUsername(rawName);
        if (SKIP_NAMES.has(clean) || TEST_NAME_RE.test(clean)) continue;
        const key = `${toUsernameKey(clean)}::${gameId}`;
        const prev = localByPlayer.get(key) || { rawName: clean, gameId, plays: 0, best: null, lastPlayed: 0 };
        prev.plays += Number.isFinite(rec?.plays) && rec.plays > 0 ? Math.floor(rec.plays) : 0;
        if (Number.isFinite(rec?.best) && isBetter(gameId, rec.best, prev.best)) prev.best = Number(rec.best);
        prev.lastPlayed = Math.max(prev.lastPlayed, Number(rec?.lastPlayed) || Date.now());
        localByPlayer.set(key, prev);
      }
    }
  }
  for (const rec of localByPlayer.values()) {
    mergePlayerGame(rec.rawName, rec.gameId, rec.plays, rec.best, rec.lastPlayed, "max");
  }
} catch { /* local stats optional */ }

console.log(`Uploading ${accounts.size} merged player accounts to Firestore (${projectId}) ...`);
let okCount = 0;
let failCount = 0;
let totalUploadedPlays = 0;

for (const acct of accounts.values()) {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/accounts/${encodeURIComponent(acct.usernameKey)}?key=${encodeURIComponent(apiKey)}`;

  // Read existing Firestore doc first so we never clobber an account's password, lives, or game saves
  let existing = null;
  try {
    const getResp = await fetch(docUrl);
    if (getResp.ok) {
      const json = await getResp.json();
      existing = fromFirestoreValue({ mapValue: { fields: json.fields || {} } });
    }
  } catch { /* treat as new */ }

  const mergedGames = { ...(existing?.games || {}) };
  for (const [gid, g] of Object.entries(acct.games)) {
    const cur = mergedGames[gid] || { plays: 0, best: null, lastPlayed: 0 };
    mergedGames[gid] = {
      plays: Math.max(Number(cur.plays) || 0, g.plays),
      best: isBetter(gid, g.best, cur.best) ? g.best : (Number.isFinite(cur.best) && cur.best > 0 ? cur.best : null),
      lastPlayed: Math.max(Number(cur.lastPlayed) || 0, g.lastPlayed),
    };
  }

  const finalDoc = {
    usernameKey: acct.usernameKey,
    username: existing?.username || acct.username,
    hasPassword: Boolean(existing?.hasPassword),
    passwordSalt: existing?.passwordSalt || "",
    passwordHash: existing?.passwordHash || "",
    games: mergedGames,
    lives: existing?.lives || {},
    saves: existing?.saves || {},
  };

  const resp = await fetch(docUrl, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: toFirestoreValue(finalDoc).mapValue.fields }),
  });

  if (resp.ok) {
    okCount++;
    const pSum = Object.values(mergedGames).reduce((s, g) => s + (g.plays || 0), 0);
    totalUploadedPlays += pSum;
  } else {
    failCount++;
    const errText = await resp.text();
    console.error(`  ✗ ${acct.username} (@${acct.usernameKey}) — HTTP ${resp.status}: ${errText.slice(0, 180)}`);
  }
}

console.log(`Migration finished: ${okCount} accounts uploaded (${totalUploadedPlays} total plays), ${failCount} failed.`);
if (failCount > 0) process.exit(2);
