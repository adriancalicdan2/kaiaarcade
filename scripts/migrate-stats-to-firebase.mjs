// One-time migration: uploads existing play counts, high scores, and player names from arcade/live-stats.json to Firestore `accounts/{usernameKey}`.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCORE_TYPES = { "star-hop": "time" };
const SKIP_NAMES = new Set(["", "Guest", "Saved on device"]);
const TEST_NAME_RE = /\btest\b/i;

function cleanUsername(name) {
  return String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
}
function toUsernameKey(name) {
  return cleanUsername(name).normalize("NFKC").toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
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

const env = await loadEnv();
const projectId = env.FIREBASE_PROJECT_ID;
const apiKey = env.FIREBASE_API_KEY;
if (!projectId || !apiKey) {
  console.error("Missing FIREBASE_PROJECT_ID or FIREBASE_API_KEY in .env");
  process.exit(1);
}

const includeTests = process.argv.includes("--include-tests");
const rawStats = JSON.parse(await readFile(path.join(root, "arcade", "live-stats.json"), "utf8"));
const accounts = new Map();

for (const dev of Object.values(rawStats.devices || {})) {
  const games = dev?.games || {};
  for (const [gameId, g] of Object.entries(games)) {
    for (const [rawName, rec] of Object.entries(g?.players || {})) {
      const username = cleanUsername(rawName);
      if (SKIP_NAMES.has(username)) continue;
      if (!includeTests && TEST_NAME_RE.test(username)) continue;
      const usernameKey = toUsernameKey(username);
      if (usernameKey.length < 2) continue;

      if (!accounts.has(usernameKey)) {
        accounts.set(usernameKey, {
          usernameKey,
          username,
          hasPassword: false,
          passwordSalt: "",
          passwordHash: "",
          games: {},
          lives: {},
          saves: {},
        });
      }
      const acct = accounts.get(usernameKey);
      const prev = acct.games[gameId] || { plays: 0, best: null, lastPlayed: 0 };
      prev.plays += Number.isFinite(rec?.plays) && rec.plays > 0 ? Math.floor(rec.plays) : 0;
      if (Number.isFinite(rec?.best) && isBetter(gameId, rec.best, prev.best)) {
        prev.best = Number(rec.best);
      }
      prev.lastPlayed = Math.max(prev.lastPlayed, Number(rec?.lastPlayed) || Date.now());
      acct.games[gameId] = prev;
    }
  }
}

console.log(`Found ${accounts.size} player accounts to migrate to Firestore (${projectId}):`);
let okCount = 0;
let failCount = 0;

for (const acct of accounts.values()) {
  const gameCount = Object.keys(acct.games).length;
  const totalPlays = Object.values(acct.games).reduce((s, g) => s + g.plays, 0);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/accounts/${encodeURIComponent(acct.usernameKey)}?key=${encodeURIComponent(apiKey)}`;
  const body = { fields: toFirestoreValue(acct).mapValue.fields };
  const resp = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (resp.ok) {
    okCount++;
    console.log(`  ✓ ${acct.username} (@${acct.usernameKey}) — ${gameCount} games, ${totalPlays} plays`);
  } else {
    failCount++;
    const errText = await resp.text();
    console.error(`  ✗ ${acct.username} (@${acct.usernameKey}) — HTTP ${resp.status}: ${errText.slice(0, 160)}`);
  }
}

console.log(`Migration finished: ${okCount} uploaded, ${failCount} failed.`);
if (failCount > 0) process.exit(2);
