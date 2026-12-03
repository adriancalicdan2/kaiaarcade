(() => {
  "use strict";

  const STORAGE_KEY = "kaia-arcade-registry-v1";
  let _liveCache = null;      // Shared cross-device server stats
  let _liveFetching = false;

  const GAMES = [
    {
      id: "star-quest",
      title: "Star Quest",
      file: "POSIBLE_ Star Quest · KAIA Arcade (1).html",
      cover: "arcade/art/quest.png",
      genre: "Adventure",
      desc: "Explore five levels and unlock new skills.",
      prefKey: "kaia-star-quest-v1",
      scoreType: "stars",
    },
    {
      id: "sky-runner",
      title: "Sky Runner",
      file: "POSIBLE_ Sky Runner · KAIA Arcade.html",
      cover: "arcade/art/runner.png",
      genre: "Endless runner",
      desc: "Leap over hazards and see how far you can run.",
      prefKey: "kaia-sky-runner-v1",
      scoreType: "pts",
    },
    {
      id: "star-catcher",
      title: "Star Catcher",
      file: "POSIBLE_ Star Catcher · KAIA Arcade.html",
      cover: "arcade/art/catcher.png",
      genre: "Catch & dodge",
      desc: "Catch falling stars and dodge the bricks.",
      prefKey: "kaia-star-catcher-v1",
      scoreType: "pts",
    },
    {
      id: "sky-hop",
      title: "Sky Hop",
      file: "POSIBLE_ Sky Hop · KAIA Arcade (1).html",
      cover: "arcade/art/sky-hop.png",
      genre: "Vertical jumper",
      desc: "Steer left or right as you bounce from platform to platform.",
      prefKey: "kaia-sky-hop-v1",
      scoreType: "meters",
    },
    {
      id: "star-glide",
      title: "Star Glide",
      file: "POSIBLE_ Star Glide · KAIA Arcade.html",
      cover: "arcade/art/glide.png",
      genre: "Tap to fly",
      desc: "Glide through the gaps without hitting a wall.",
      prefKey: "kaia-star-glide-v1",
      scoreType: "pts",
    },
    {
      id: "star-hop",
      title: "Star Hop",
      file: "POSIBLE Star Hop - English.html",
      cover: "arcade/art/star-hop.png",
      genre: "Platformer",
      desc: "Collect all eight stars and reach the pink flag.",
      prefKey: "kaia-star-hop-v1",
      scoreType: "time",
    },
    {
      id: "brick-breaker",
      title: "Brick Breaker",
      file: "POSIBLE Brick Breaker - English.html",
      cover: "arcade/art/brick-breaker.png",
      genre: "Arcade paddle",
      desc: "Bounce the star, break every brick, and clear all 5 levels.",
      prefKey: "kaia-brick-breaker-v1",
      scoreType: "pts",
    },
    {
      id: "brick-stack",
      title: "Brick Stack",
      file: "POSIBLE Brick Stack - English.html",
      cover: "arcade/art/brick-stack.png",
      genre: "Timing stacker",
      desc: "Tap at the right moment to build the tallest brick tower.",
      prefKey: "kaia-brick-stack-v1",
      scoreType: "pts",
    },
    {
      id: "star-maze",
      title: "Star Maze",
      file: "POSIBLE Star Maze - English.html",
      cover: "arcade/art/star-maze.png",
      genre: "Maze chase",
      desc: "Collect all stars in five mazes while avoiding roaming bricks.",
      prefKey: "kaia-star-maze-v1",
      scoreType: "pts",
    },
    {
      id: "star-pop",
      title: "Star Pop",
      file: "POSIBLE Star Pop - English.html",
      cover: "arcade/art/star-pop.png",
      genre: "Quick tap",
      desc: "Tap stars before they vanish and score big in 60 seconds.",
      prefKey: "kaia-star-pop-v1",
      scoreType: "pts",
    },
    {
      id: "wall-hopper",
      title: "Wall Hopper",
      file: "POSIBLE Wall Hopper - English.html",
      cover: "arcade/art/wall-hopper.png",
      genre: "Wall climber",
      desc: "Hop between walls, grab stars, and dodge spikes.",
      prefKey: "kaia-wall-hopper-v1",
      scoreType: "pts",
    },
    {
      id: "island-adventure",
      title: "KAIA Island Adventure",
      file: "island-adventure/index.html",
      cover: "public/game-art/posible/island-adventure/maps/overworld_clean.png",
      genre: "2D RPG Adventure",
      category: "featured",
      desc: "Explore KAIA's pixel island, battle guardians, fuse Shiny & Legendary icons, decorate HOME, and climb the Boss Tower.",
      prefKey: "kaia-island-adventure-save",
      scoreType: "icons",
    },
    {
      id: "imposible",
      title: "POSIBLE? — IMPOSIBLE?!",
      file: "arcade/imposible/index.html",
      cover: "arcade/art/imposible.png",
      genre: "Troll Platformer",
      category: "featured",
      desc: "Think you can trust the floor? Think again. Survive 40 levels of unexpected traps, impossible-looking jumps, and hilarious surprises.",
      prefKey: "kaia-imposible-save-v1",
      scoreType: "levels",
    },
  ];

  const GAME_MAP = Object.fromEntries(GAMES.map((g) => [g.id, g]));

  function makeDeviceId() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "DEV-";
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function cleanName(name) {
    return String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
  }

  function readRaw() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (parsed && typeof parsed === "object") return parsed;
    } catch { /* Storage optional */ }
    return null;
  }

  function writeRaw(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch { /* Storage optional */ }
  }

  function ensureGameEntry(state, gameId) {
    if (!state.games[gameId] || typeof state.games[gameId] !== "object") {
      state.games[gameId] = {
        plays: 0,
        players: {},
        highScore: null,
        highScoreHolder: "",
        updatedAt: null,
      };
    }
    const g = state.games[gameId];
    if (!Number.isFinite(g.plays) || g.plays < 0) g.plays = 0;
    if (!g.players || typeof g.players !== "object") g.players = {};
    if (!Number.isFinite(g.highScore) || g.highScore <= 0) g.highScore = null;
    if (typeof g.highScoreHolder !== "string") g.highScoreHolder = "";
    return g;
  }

  function readLegacyScore(game) {
    try {
      const raw = JSON.parse(localStorage.getItem(game.prefKey));
      if (!raw || typeof raw !== "object") return null;
      if (game.id === "star-quest" && raw.records && typeof raw.records === "object") {
        const total = Object.values(raw.records).reduce((sum, r) => sum + (Number(r?.stars) || 0), 0);
        return total > 0 ? total : null;
      }
      if (game.id === "imposible") {
        const keys = new Set([
          ...Object.keys(raw.completedLevels || {}),
          ...Object.keys(raw.assistedCompletedLevels || {}),
        ]);
        return keys.size > 0 ? keys.size : null;
      }
      if (game.id === "island-adventure" && raw.catches && typeof raw.catches === "object") {
        const count = Object.values(raw.catches).reduce(
          (sum, byVar) => sum + Object.values(byVar || {}).filter((e) => (e?.count || 0) > 0).length,
          0,
        );
        return count > 0 ? count : null;
      }
      if (Number.isFinite(raw.best) && raw.best > 0) return raw.best;
    } catch { /* Ignore */ }
    return null;
  }

  function getState() {
    const raw = readRaw() || {};
    const state = {
      deviceId: typeof raw.deviceId === "string" && raw.deviceId ? raw.deviceId : makeDeviceId(),
      currentPlayer: cleanName(raw.currentPlayer),
      players: raw.players && typeof raw.players === "object" ? { ...raw.players } : {},
      games: raw.games && typeof raw.games === "object" ? { ...raw.games } : {},
    };
    let changed = !raw.deviceId;
    for (const game of GAMES) {
      const entry = ensureGameEntry(state, game.id);
      if (entry.highScore === null) {
        const legacy = readLegacyScore(game);
        if (legacy !== null) {
          const holder = state.currentPlayer || "Saved on device";
          entry.highScore = legacy;
          entry.highScoreHolder = holder;
          if (entry.plays === 0) entry.plays = 1;
          if (!entry.players[holder]) {
            entry.players[holder] = { plays: 1, best: legacy, lastPlayed: Date.now() };
          } else {
            entry.players[holder].best = entry.players[holder].best ?? legacy;
          }
          entry.updatedAt = Date.now();
          changed = true;
        }
      }
    }
    if (changed) writeRaw(state);
    return state;
  }

  function isBetter(gameId, candidate, current) {
    if (!Number.isFinite(candidate) || candidate <= 0) return false;
    if (current === null || !Number.isFinite(current) || current <= 0) return true;
    const game = GAME_MAP[gameId];
    return game?.scoreType === "time" ? candidate < current : candidate > current;
  }

  function formatScore(gameId, value) {
    if (!Number.isFinite(value) || value <= 0) return "—";
    const game = GAME_MAP[gameId];
    const type = game?.scoreType || "pts";
    if (type === "time") {
      const s = Math.floor(value);
      return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }
    if (type === "meters") return Math.round(value) + " m";
    if (type === "stars") return "★ " + Math.round(value);
    if (type === "levels") return Math.round(value) + " / 40";
    if (type === "icons") return Math.round(value) + " / 15 icons";
    return Math.round(value) + " pts";
  }

  function getPlayer() {
    return getState().currentPlayer;
  }

  function getDeviceId() {
    return getState().deviceId;
  }

  function getPlayers() {
    const state = getState();
    return Object.values(state.players)
      .filter((p) => p && cleanName(p.name))
      .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  }

  function setPlayer(name) {
    const clean = cleanName(name);
    if (!clean) return false;
    const state = getState();
    const now = Date.now();
    state.currentPlayer = clean;
    state.players[clean] = {
      name: clean,
      createdAt: state.players[clean]?.createdAt || now,
      lastSeen: now,
    };
    writeRaw(state);
    window.dispatchEvent(new CustomEvent("kaia:player-change", { detail: { player: clean } }));
    syncToServer();
    return clean;
  }

  function recordPlay(gameId) {
    if (!GAME_MAP[gameId]) return;
    const state = getState();
    const entry = ensureGameEntry(state, gameId);
    const player = state.currentPlayer || "Guest";
    const now = Date.now();
    entry.plays += 1;
    entry.updatedAt = now;
    if (!entry.players[player]) {
      entry.players[player] = { plays: 0, best: null, lastPlayed: now };
    }
    entry.players[player].plays += 1;
    entry.players[player].lastPlayed = now;
    if (state.currentPlayer) {
      state.players[player] = {
        name: player,
        createdAt: state.players[player]?.createdAt || now,
        lastSeen: now,
      };
    }
    writeRaw(state);
    syncToServer();
    return entry;
  }

  function recordScore(gameId, score) {
    if (!GAME_MAP[gameId] || !Number.isFinite(score) || score <= 0) return;
    const state = getState();
    const entry = ensureGameEntry(state, gameId);
    const player = state.currentPlayer || "Guest";
    const now = Date.now();
    if (!entry.players[player]) {
      entry.players[player] = { plays: 1, best: null, lastPlayed: now };
      if (entry.plays === 0) entry.plays = 1;
    }
    const pRec = entry.players[player];
    if (isBetter(gameId, score, pRec.best)) {
      pRec.best = score;
    }
    pRec.lastPlayed = now;
    if (isBetter(gameId, score, entry.highScore)) {
      entry.highScore = score;
      entry.highScoreHolder = player;
    }
    entry.updatedAt = now;
    writeRaw(state);
    syncToServer();
    return entry;
  }

  function getGameSummary(gameId) {
    const state = getState();
    const entry = ensureGameEntry(state, gameId);
    const playerNames = Object.keys(entry.players);
    const current = state.currentPlayer;
    const personalBest = current && entry.players[current] ? entry.players[current].best : null;

    let highScore = entry.highScore;
    let holder = entry.highScoreHolder || "";
    let totalPlays = entry.plays;
    let uniquePlayers = playerNames.length;

    if (_liveCache && _liveCache.games && _liveCache.games[gameId]) {
      const live = _liveCache.games[gameId];
      if (typeof live.plays === "number" && live.plays > totalPlays) {
        totalPlays = live.plays;
      }
      if (typeof live.uniquePlayers === "number" && live.uniquePlayers > uniquePlayers) {
        uniquePlayers = live.uniquePlayers;
      }
      if (isBetter(gameId, live.highScore, highScore)) {
        highScore = live.highScore;
        holder = live.holder || "";
      }
    }

    return {
      id: gameId,
      highScore,
      formattedHighScore: formatScore(gameId, highScore),
      holder,
      totalPlays,
      uniquePlayers,
      personalBest,
      formattedPersonalBest: formatScore(gameId, personalBest),
      players: entry.players,
    };
  }

  function getTotals() {
    const state = getState();
    let totalPlays = 0;
    const uniqueSet = new Set(Object.keys(state.players));
    for (const g of GAMES) {
      const entry = ensureGameEntry(state, g.id);
      totalPlays += entry.plays;
      for (const p of Object.keys(entry.players)) {
        if (p !== "Saved on device") uniqueSet.add(p);
      }
    }

    let totalPlayers = uniqueSet.size;
    let totalDevices = 1;
    let isLive = false;

    if (_liveCache) {
      isLive = true;
      if (typeof _liveCache.totalPlays === "number" && _liveCache.totalPlays > totalPlays) {
        totalPlays = _liveCache.totalPlays;
      }
      if (typeof _liveCache.totalPlayers === "number" && _liveCache.totalPlayers > totalPlayers) {
        totalPlayers = _liveCache.totalPlayers;
      }
      if (typeof _liveCache.totalDevices === "number") {
        totalDevices = Math.max(1, _liveCache.totalDevices);
      }
    }

    return {
      totalPlays,
      totalPlayers,
      totalDevices,
      isLive,
      deviceId: state.deviceId,
      currentPlayer: state.currentPlayer,
    };
  }

  // ---- Shared in-game player badge & name modal ----
  function injectGameModalStyles() {
    if (document.getElementById("kaia-arcade-stats-css")) return;
    const style = document.createElement("style");
    style.id = "kaia-arcade-stats-css";
    style.textContent = `
      .kaia-player-btn {
        display: inline-flex; align-items: center; gap: 6px;
        max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        border: 1px solid #756b9d; border-radius: 5px;
        background: #272d4d; color: #ffe787; font-size: 12px; font-weight: 800;
        min-height: 44px; padding: 0 10px; cursor: pointer;
      }
      .kaia-player-btn:hover { background: #323a63; }
      .kaia-player-btn.unnamed { border-color: #ff6ca7; color: #ffd4e6; }
      .kaia-name-backdrop {
        position: fixed; inset: 0; z-index: 9999; display: grid; place-items: center;
        padding: 16px; background: rgba(12, 16, 36, 0.82); backdrop-filter: blur(2px);
      }
      .kaia-name-backdrop[hidden] { display: none !important; }
      .kaia-name-card {
        width: min(100%, 400px); background: #20284e; color: #fff5db;
        border: 3px solid #9199c2; border-radius: 12px; padding: 20px;
        box-shadow: 0 8px 0 #0d1228; font-family: "Space Mono", Menlo, Consolas, monospace;
      }
      .kaia-name-card h2 {
        margin: 0 0 6px; font-family: "Archivo Black", "Arial Black", system-ui, sans-serif;
        font-size: 20px; letter-spacing: -0.03em; color: #ffdf69;
      }
      .kaia-name-card p { margin: 0 0 12px; font-size: 12px; line-height: 1.45; color: #dce2ff; }
      .kaia-name-device {
        display: inline-block; margin-bottom: 12px; padding: 3px 8px;
        border-radius: 4px; background: #141a35; border: 1px solid #485282;
        font-size: 11px; color: #9eb0f0;
      }
      .kaia-name-form { display: grid; gap: 10px; }
      .kaia-name-input {
        width: 100%; min-height: 42px; padding: 8px 12px;
        border: 2px solid #9199c2; border-radius: 7px; background: #121730;
        color: #fff5db; font: inherit; font-size: 14px; font-weight: 700;
      }
      .kaia-name-input:focus { outline: 3px solid #faba32; outline-offset: 1px; }
      .kaia-name-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .kaia-name-chip {
        border: 1px solid #5c679c; border-radius: 999px; background: #171d3a;
        color: #fff5db; padding: 5px 10px; font-size: 11px; font-weight: 700; cursor: pointer;
      }
      .kaia-name-chip.active { background: #aa0055; border-color: #f779ac; }
      .kaia-name-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
      .kaia-name-save {
        min-height: 40px; padding: 0 16px; border: 2px solid #410c35; border-radius: 7px;
        background: #aa0055; color: #fff; font: inherit; font-weight: 800; cursor: pointer;
        box-shadow: inset 0 2px 0 #ed5492, 0 3px 0 #410c35;
      }
      .kaia-name-cancel {
        min-height: 40px; padding: 0 12px; border: 2px solid #1b1c36; border-radius: 7px;
        background: #fff7dd; color: #22223e; font: inherit; font-weight: 800; cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function createGameModal(onAfterSave) {
    injectGameModalStyles();
    let backdrop = document.getElementById("kaia-name-backdrop");
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.id = "kaia-name-backdrop";
    backdrop.className = "kaia-name-backdrop";
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="kaia-name-card" role="dialog" aria-modal="true" aria-labelledby="kaia-name-title">
        <h2 id="kaia-name-title">Player / Device Name</h2>
        <p>Enter your name so your plays and high scores are saved under your profile.</p>
        <div class="kaia-name-device" data-device-label></div>
        <form class="kaia-name-form" data-name-form>
          <input class="kaia-name-input" type="text" maxlength="24" placeholder="e.g. Sophia or MacBook" required autocomplete="nickname">
          <div class="kaia-name-chips" data-chips></div>
          <div class="kaia-name-actions">
            <button type="button" class="kaia-name-cancel" data-cancel>Cancel</button>
            <button type="submit" class="kaia-name-save">Save Name</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(backdrop);

    const input = backdrop.querySelector(".kaia-name-input");
    const chipsEl = backdrop.querySelector("[data-chips]");
    const deviceLabel = backdrop.querySelector("[data-device-label]");
    const cancelBtn = backdrop.querySelector("[data-cancel]");
    let pendingCb = null;

    function renderModal(allowCancel) {
      const current = getPlayer();
      deviceLabel.textContent = "Device ID: " + getDeviceId();
      input.value = current || "";
      cancelBtn.hidden = !allowCancel;
      const players = getPlayers();
      chipsEl.innerHTML = "";
      if (players.length) {
        for (const p of players.slice(0, 8)) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "kaia-name-chip" + (p.name === current ? " active" : "");
          b.textContent = p.name;
          b.addEventListener("click", () => {
            setPlayer(p.name);
            backdrop.hidden = true;
            if (onAfterSave) onAfterSave();
            const cb = pendingCb; pendingCb = null;
            if (cb) cb();
          });
          chipsEl.appendChild(b);
        }
      }
    }

    backdrop.openPrompt = (allowCancel, cb) => {
      pendingCb = cb || null;
      renderModal(allowCancel);
      backdrop.hidden = false;
      setTimeout(() => { input.focus(); input.select(); }, 20);
    };

    cancelBtn.addEventListener("click", () => {
      pendingCb = null;
      backdrop.hidden = true;
    });

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop && !cancelBtn.hidden) {
        pendingCb = null;
        backdrop.hidden = true;
      }
    });

    backdrop.querySelector("[data-name-form]").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!setPlayer(input.value)) {
        input.focus();
        return;
      }
      backdrop.hidden = true;
      if (onAfterSave) onAfterSave();
      const cb = pendingCb; pendingCb = null;
      if (cb) cb();
    });

    return backdrop;
  }

  function initGame(gameId) {
    if (!GAME_MAP[gameId]) return null;
    injectGameModalStyles();
    const utilities = document.querySelector(".utilities");
    let badge = null;
    const modal = createGameModal(() => updateBadge());

    function updateBadge() {
      if (!badge) return;
      const name = getPlayer();
      badge.textContent = name ? "👤 " + name : "👤 Set Name";
      badge.classList.toggle("unnamed", !name);
      badge.title = name ? `Playing as ${name} (${getDeviceId()}). Click to switch or rename.` : "Set your player / device name";
    }

    if (utilities) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.className = "kaia-player-btn";
      badge.addEventListener("click", () => modal.openPrompt(true));
      utilities.prepend(badge);
      updateBadge();
    }

    window.addEventListener("kaia:player-change", updateBadge);

    return {
      ensurePlayer(cb) {
        if (getPlayer()) {
          if (cb) cb();
          return true;
        }
        modal.openPrompt(false, cb);
        return false;
      },
      recordPlay() {
        return recordPlay(gameId);
      },
      recordScore(score) {
        return recordScore(gameId, score);
      },
    };
  }

  function getLeaderboard(gameId) {
    const isTime = GAME_MAP[gameId]?.scoreType === "time";
    if (_liveCache && _liveCache.games && _liveCache.games[gameId] && Array.isArray(_liveCache.games[gameId].leaderboard)) {
      return _liveCache.games[gameId].leaderboard.map((row, idx) => ({
        rank: idx + 1,
        name: row.name,
        score: row.score,
        formattedScore: formatScore(gameId, row.score),
        plays: row.plays || 0,
      }));
    }
    // Fallback to local players on this device
    const state = getState();
    const entry = ensureGameEntry(state, gameId);
    return Object.entries(entry.players || {})
      .filter(([name, rec]) => name && name !== "Guest" && name !== "Saved on device" && Number.isFinite(rec?.best) && rec.best > 0)
      .map(([name, rec]) => ({ name, score: rec.best, plays: rec.plays || 0 }))
      .sort((a, b) => (isTime ? a.score - b.score : b.score - a.score))
      .slice(0, 10)
      .map((row, idx) => ({
        rank: idx + 1,
        name: row.name,
        score: row.score,
        formattedScore: formatScore(gameId, row.score),
        plays: row.plays,
      }));
  }

  // ── Live server & Firebase sync ───────────────────────────────────
  const API_BASE = (() => {
    // Auto-detect: same origin as the page
    const loc = window.location;
    return loc.protocol + "//" + loc.host;
  })();

  async function syncToServer() {
    const state = getState();
    if (window.KAIA_CLOUD?.syncDeviceStats) {
      window.KAIA_CLOUD.syncDeviceStats(state).catch(() => {});
    }
    try {
      const resp = await fetch(API_BASE + "/api/stats/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: state.deviceId,
          currentPlayer: state.currentPlayer,
          games: state.games,
        }),
      });
      if (resp.ok) {
        const localData = await resp.json();
        // Prefer Firebase snapshot when connected; otherwise use local server stats
        if (!_liveCache || _liveCache.source !== "firebase") {
          _liveCache = localData;
          window.dispatchEvent(new CustomEvent("kaia:live-update", { detail: _liveCache }));
        }
      }
    } catch { /* Server not running — Firebase or localStorage still works */ }
  }

  async function fetchLiveStats() {
    if (window.KAIA_CLOUD?.getLiveStats) {
      const fb = window.KAIA_CLOUD.getLiveStats();
      if (fb) {
        _liveCache = fb;
        return _liveCache;
      }
    }
    if (_liveFetching) return _liveCache;
    _liveFetching = true;
    try {
      const resp = await fetch(API_BASE + "/api/stats");
      if (resp.ok) {
        const data = await resp.json();
        if (!_liveCache || _liveCache.source !== "firebase") {
          _liveCache = data;
          window.dispatchEvent(new CustomEvent("kaia:live-update", { detail: _liveCache }));
        }
      }
    } catch { /* offline */ }
    _liveFetching = false;
    return _liveCache;
  }

  function getLiveStats() {
    return _liveCache;
  }

  // Adopt real-time Firebase snapshots immediately; fall back cleanly if unavailable
  window.addEventListener("kaia:live-update", (e) => {
    if (e?.detail && e.detail.source === "firebase") {
      _liveCache = e.detail;
    }
  });
  window.addEventListener("kaia:cloud-status", (e) => {
    if (e?.detail && !e.detail.connected && _liveCache?.source === "firebase") {
      _liveCache = null;
      fetchLiveStats();
    }
  });
  window.addEventListener("kaia:cloud-ready", () => {
    setTimeout(() => syncToServer(), 150);
  });

  // Auto-sync on load
  setTimeout(() => syncToServer(), 300);

  window.KAIA_ARCADE = {
    GAMES,
    GAME_MAP,
    getState,
    getPlayer,
    getDeviceId,
    getPlayers,
    setPlayer,
    recordPlay,
    recordScore,
    formatScore,
    getGameSummary,
    getLeaderboard,
    getTotals,
    initGame,
    syncToServer,
    fetchLiveStats,
    getLiveStats,
  };
})();
