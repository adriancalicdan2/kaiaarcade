import { getStore } from "@netlify/blobs";

const STORE_NAME = "kaia-arcade-stats-v1";
const DEVICE_PREFIX = "devices/";
const NAME_PREFIX = "names/";
const MAX_BODY_BYTES = 1_000_000;
const MAX_GAMES_PER_DEVICE = 100;
const MAX_PLAYERS_PER_GAME = 100;
const MAX_DEVICES = 500;
const MAX_PLAYS = 1_000_000_000;
const SCORE_TYPES = { "star-hop": "time" };
const HIDDEN_PLAYERS = new Set(["", "Guest", "Saved on device"]);

function cleanText(value, limit = 64) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "";
}

function nameIdentity(value) {
  return cleanText(value, 24).normalize("NFKC").toLowerCase();
}

const HIDDEN_PLAYER_IDENTITIES = new Set([...HIDDEN_PLAYERS].filter(Boolean).map(nameIdentity));

function nameKey(value) {
  const bytes = new TextEncoder().encode(nameIdentity(value));
  return NAME_PREFIX + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function positiveInt(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(Math.trunc(value), MAX_PLAYS));
}

function score(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function isBetter(gameId, candidate, current) {
  if (candidate === null) return false;
  if (current === null) return true;
  return SCORE_TYPES[gameId] === "time" ? candidate < current : candidate > current;
}

function cleanGameReport(value) {
  const source = value && typeof value === "object" ? value : {};
  const players = {};
  const rawPlayers = source.players && typeof source.players === "object" ? source.players : {};

  for (const [rawName, rawRecord] of Object.entries(rawPlayers).slice(0, MAX_PLAYERS_PER_GAME)) {
    const name = cleanText(rawName, 24);
    if (!name || !rawRecord || typeof rawRecord !== "object") continue;
    players[name] = {
      plays: positiveInt(rawRecord.plays),
      best: score(rawRecord.best),
      lastPlayed: positiveInt(rawRecord.lastPlayed),
    };
  }

  const playerPlays = Object.values(players).reduce((total, record) => total + record.plays, 0);
  return {
    plays: Math.max(positiveInt(source.plays), playerPlays),
    players,
  };
}

function cleanDeviceReport(payload) {
  const sourceGames = payload.games && typeof payload.games === "object" ? payload.games : {};
  const games = {};

  for (const [rawGameId, report] of Object.entries(sourceGames).slice(0, MAX_GAMES_PER_DEVICE)) {
    const gameId = cleanText(rawGameId, 64);
    if (gameId) games[gameId] = cleanGameReport(report);
  }

  const player = cleanText(payload.currentPlayer, 24);
  const names = new Set(
    (Array.isArray(payload.names) ? payload.names : [])
      .map((name) => cleanText(name, 24))
      .filter(Boolean),
  );
  if (player) names.add(player);
  for (const game of Object.values(games)) {
    for (const name of Object.keys(game.players)) names.add(name);
  }

  return {
    player,
    names: [...names],
    lastSeen: Date.now(),
    games,
  };
}

function deviceKey(deviceId) {
  return DEVICE_PREFIX + cleanText(deviceId, 64).replace(/[^A-Za-z0-9_-]/g, "_");
}

function aggregate(reports) {
  const entries = new Map();
  const allPlayers = new Set();
  let totalPlays = 0;

  for (const report of reports) {
    if (!report || typeof report !== "object" || !report.games || typeof report.games !== "object") continue;
    const registeredPlayer = nameIdentity(report.player);
    if (registeredPlayer && !HIDDEN_PLAYER_IDENTITIES.has(registeredPlayer)) {
      allPlayers.add(registeredPlayer);
    }
    for (const [gameId, game] of Object.entries(report.games)) {
      const entry = entries.get(gameId) ?? {
        plays: 0,
        players: {},
        highScore: null,
        holder: "",
      };
      entry.plays += positiveInt(game.plays);

      for (const [name, record] of Object.entries(game.players || {})) {
        const existing = entry.players[name] ?? { plays: 0, best: null, lastPlayed: 0 };
        existing.plays += positiveInt(record.plays);
        const candidate = score(record.best);
        if (isBetter(gameId, candidate, existing.best)) existing.best = candidate;
        existing.lastPlayed = Math.max(existing.lastPlayed, positiveInt(record.lastPlayed));
        entry.players[name] = existing;
      }
      entries.set(gameId, entry);
    }
  }

  const games = {};
  for (const [gameId, entry] of entries) {
    const visiblePlayers = new Set();
    for (const [name, record] of Object.entries(entry.players)) {
      const identity = nameIdentity(name);
      if (!HIDDEN_PLAYER_IDENTITIES.has(identity)) {
        visiblePlayers.add(identity);
        allPlayers.add(identity);
      }
      if (isBetter(gameId, record.best, entry.highScore)) {
        entry.highScore = record.best;
        entry.holder = name;
      }
    }
    totalPlays += entry.plays;
    games[gameId] = {
      plays: entry.plays,
      uniquePlayers: visiblePlayers.size,
      highScore: entry.highScore,
      holder: entry.holder,
      players: entry.players,
    };
  }

  return {
    totalDevices: reports.length,
    totalPlayers: allPlayers.size,
    totalPlays,
    games,
  };
}

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

function emptyResponse(status = 204) {
  return new Response(null, {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

function routeFromPath(pathname) {
  if (pathname.endsWith("/api/stats")) return "stats";
  if (pathname.endsWith("/api/stats/sync")) return "sync";
  if (pathname.endsWith("/api/stats/name")) return "name";
  if (pathname.includes("/api/stats/game/")) return "game";
  return "";
}

function gameIdFromRequest(url) {
  const fromQuery = url.searchParams.get("gameId");
  if (fromQuery) return fromQuery;
  const marker = "/api/stats/game/";
  const index = url.pathname.indexOf(marker);
  return index === -1 ? "" : url.pathname.slice(index + marker.length);
}

async function readDeviceReports(store) {
  const { blobs } = await store.list({ prefix: DEVICE_PREFIX });
  const reports = await Promise.all(
    blobs.slice(0, MAX_DEVICES).map(async ({ key }) => ({
      deviceId: key.slice(DEVICE_PREFIX.length),
      report: await store.get(key, { type: "json" }),
    })),
  );
  return reports.filter(({ report }) => report);
}

async function readReports(store) {
  return (await readDeviceReports(store)).map(({ report }) => report);
}

function deviceHasName(report, identity) {
  const names = [
    report.player,
    ...(Array.isArray(report.names) ? report.names : []),
    ...Object.values(report.games || {}).flatMap((game) => Object.keys(game.players || {})),
  ];
  return names.some((name) => name && nameIdentity(name) === identity);
}

async function claimPlayerName(store, deviceId, rawName) {
  const name = cleanText(rawName, 24);
  const identity = nameIdentity(name);
  if (!identity) return { error: "A player name is required", status: 400 };
  if (HIDDEN_PLAYER_IDENTITIES.has(identity)) {
    return { error: "That name is reserved", status: 400 };
  }

  const reports = await readDeviceReports(store);
  if (reports.some(({ deviceId: ownerId, report }) =>
    ownerId !== deviceId && deviceHasName(report, identity))) {
    return { error: "That name is already in use on another device", status: 409 };
  }

  const key = nameKey(name);
  const reservation = await store.setJSON(key, { deviceId, name }, { onlyIfNew: true });
  if (!reservation.modified) {
    const owner = await store.get(key, { type: "json" });
    if (owner?.deviceId !== deviceId) {
      return { error: "That name is already in use on another device", status: 409 };
    }
  }

  const keyForDevice = deviceKey(deviceId);
  const existing = await store.get(keyForDevice, { type: "json" });
  const report = cleanDeviceReport({
    currentPlayer: name,
    names: existing?.names || [],
    games: existing?.games || {},
  });
  await store.setJSON(keyForDevice, report);
  return { report: await readReports(store) };
}

export default async function handler(request) {
  if (request.method === "OPTIONS") return emptyResponse();

  const url = new URL(request.url);
  const route = url.searchParams.get("route") || routeFromPath(url.pathname);
  const store = getStore(STORE_NAME);

  if (request.method === "GET" && (route === "stats" || route === "game")) {
    const summary = aggregate(await readReports(store));
    if (route === "game") {
      const gameId = cleanText(gameIdFromRequest(url), 64);
      return json(summary.games[gameId] ?? {
        plays: 0, uniquePlayers: 0, highScore: null, holder: "", players: {},
      });
    }
    return json(summary);
  }

  if (request.method === "POST" && route === "sync") {
    const rawBody = await request.text();
    if (!rawBody || new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Invalid request body" }, 400);
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (!payload || typeof payload !== "object") return json({ error: "Invalid JSON" }, 400);

    const id = cleanText(payload.deviceId, 64);
    if (!id) return json({ error: "A device ID is required" }, 400);

    const name = cleanText(payload.currentPlayer, 24);
    if (name) {
      const claim = await claimPlayerName(store, id, name);
      if (claim.error) return json({ error: claim.error }, claim.status);
    }
    const key = deviceKey(id);
    const existing = await store.get(key, { type: "json" });
    const report = cleanDeviceReport({
      ...payload,
      names: existing?.names || [],
    });
    await store.setJSON(key, report);
    return json(aggregate(await readReports(store)));
  }

  if (request.method === "POST" && route === "name") {
    const rawBody = await request.text();
    if (!rawBody || new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Invalid request body" }, 400);
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (!payload || typeof payload !== "object") return json({ error: "Invalid JSON" }, 400);

    const id = cleanText(payload.deviceId, 64);
    if (!id) return json({ error: "A device ID is required" }, 400);
    const claim = await claimPlayerName(store, id, payload.name);
    if (claim.error) return json({ error: claim.error }, claim.status);
    return json(aggregate(claim.report));
  }

  return json({ error: "Not found" }, 404);
}

export { aggregate, claimPlayerName, cleanDeviceReport, nameKey };
