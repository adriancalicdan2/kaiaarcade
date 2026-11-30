(() => {
  "use strict";

  const STORAGE_KEY = "kaia-arcade-registry-v1";
  let _liveCache = null;      // Shared cross-device server stats
  let _liveFetching = false;
  let _liveStatus = "checking";
  let _syncTimer = null;
  const MAX_LIVES_PER_GAME = 3;
  const LIFE_REGEN_MS = 10 * 60 * 1000;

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

  function playerIdentity(name) {
    return cleanName(name).normalize("NFKC").toLowerCase();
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
      lifeBanks: raw.lifeBanks && typeof raw.lifeBanks === "object" ? { ...raw.lifeBanks } : {},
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
    return Math.round(value) + " pts";
  }

  function lifeOwnerKey(state) {
    const player = cleanName(state.currentPlayer);
    return player ? "player:" + player.toLowerCase() : "device:" + state.deviceId;
  }

  function ensureLifeEntry(state, gameId) {
    const owner = lifeOwnerKey(state);
    if (!state.lifeBanks[owner] || typeof state.lifeBanks[owner] !== "object") state.lifeBanks[owner] = {};
    const bank = state.lifeBanks[owner];
    if (!bank[gameId] || typeof bank[gameId] !== "object") {
      bank[gameId] = { lives: MAX_LIVES_PER_GAME, updatedAt: Date.now() };
    }
    const entry = bank[gameId];
    if (!Number.isInteger(entry.lives)) entry.lives = MAX_LIVES_PER_GAME;
    entry.lives = Math.max(0, Math.min(MAX_LIVES_PER_GAME, entry.lives));
    if (!Number.isFinite(entry.updatedAt)) entry.updatedAt = Date.now();
    return entry;
  }

  function regenerateLives(entry, now = Date.now()) {
    if (entry.lives >= MAX_LIVES_PER_GAME) return false;
    const restored = Math.floor(Math.max(0, now - entry.updatedAt) / LIFE_REGEN_MS);
    if (!restored) return false;
    entry.lives = Math.min(MAX_LIVES_PER_GAME, entry.lives + restored);
    entry.updatedAt += restored * LIFE_REGEN_MS;
    return true;
  }

  function lifeStatus(entry, now = Date.now()) {
    const remaining = Math.max(0, Math.min(LIFE_REGEN_MS, LIFE_REGEN_MS - (now - entry.updatedAt)));
    return {
      lives: entry.lives,
      maxLives: MAX_LIVES_PER_GAME,
      nextLifeInMs: entry.lives >= MAX_LIVES_PER_GAME ? 0 : remaining,
    };
  }

  function dispatchLifeChange(gameId, status) {
    window.dispatchEvent(new CustomEvent("kaia:lives-change", { detail: { gameId, ...status } }));
  }

  function getLifeStatus(gameId) {
    if (!GAME_MAP[gameId]) return { lives: 0, maxLives: MAX_LIVES_PER_GAME, nextLifeInMs: 0 };
    const state = getState();
    const entry = ensureLifeEntry(state, gameId);
    const changed = regenerateLives(entry);
    if (changed) writeRaw(state);
    return lifeStatus(entry);
  }

  function loseLife(gameId) {
    if (!GAME_MAP[gameId]) return getLifeStatus(gameId);
    const state = getState();
    const entry = ensureLifeEntry(state, gameId);
    regenerateLives(entry);
    if (entry.lives > 0) {
      const wasFull = entry.lives >= MAX_LIVES_PER_GAME;
      entry.lives -= 1;
      // Start the 10-minute countdown only when dropping below full. Losing
      // another life while one is already regenerating must not reset it.
      if (wasFull) entry.updatedAt = Date.now();
    }
    writeRaw(state);
    const status = lifeStatus(entry);
    dispatchLifeChange(gameId, status);
    return status;
  }

  function grantLife(gameId, amount = 1) {
    if (!GAME_MAP[gameId]) return getLifeStatus(gameId);
    const state = getState();
    const entry = ensureLifeEntry(state, gameId);
    regenerateLives(entry);
    entry.lives = Math.min(MAX_LIVES_PER_GAME, entry.lives + Math.max(0, Math.floor(amount)));
    if (entry.lives >= MAX_LIVES_PER_GAME) entry.updatedAt = Date.now();
    writeRaw(state);
    const status = lifeStatus(entry);
    dispatchLifeChange(gameId, status);
    return status;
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

  async function setPlayer(name) {
    const clean = cleanName(name);
    if (!clean) return false;
    const state = getState();
    let response;
    try {
      response = await fetch(API_BASE + "/api/stats/name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: state.deviceId, name: clean }),
      });
    } catch (error) {
      updateLiveStatus("offline");
      throw new Error("Could not verify the name. Connect to the arcade server and try again.", { cause: error });
    }
    updateLiveStatus("online");
    if (response.status === 409) {
      throw new Error("That name is already in use on another device. Choose a different name.");
    }
    if (!response.ok) {
      throw new Error(`Name could not be saved (server returned ${response.status}).`);
    }
    updateLiveCache(await response.json());

    const now = Date.now();
    state.currentPlayer = clean;
    state.players[clean] = {
      name: clean,
      createdAt: state.players[clean]?.createdAt || now,
      lastSeen: now,
    };
    writeRaw(state);
    window.dispatchEvent(new CustomEvent("kaia:player-change", { detail: { player: clean } }));
    queueSync();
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
    queueSync();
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
    queueSync();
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

    if (_liveStatus === "online" && _liveCache && _liveCache.games && _liveCache.games[gameId]) {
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
      } else if (live.highScore === highScore && live.holder) {
        holder = live.holder;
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
    const hiddenPlayers = new Set(["guest", "saved on device"]);
    const uniqueSet = new Set(
      Object.keys(state.players)
        .map(playerIdentity)
        .filter((name) => name && !hiddenPlayers.has(name)),
    );
    for (const g of GAMES) {
      const entry = ensureGameEntry(state, g.id);
      totalPlays += entry.plays;
      for (const p of Object.keys(entry.players)) {
        const identity = playerIdentity(p);
        if (identity && !hiddenPlayers.has(identity)) uniqueSet.add(identity);
      }
    }

    let totalPlayers = uniqueSet.size;
    let totalDevices = 1;
    let isLive = false;

    if (_liveStatus === "online" && _liveCache) {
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
      .kaia-global-best {
        margin: 5px 0 0; min-height: 18px; color: #50386d;
        font-size: 11px; font-weight: 800; line-height: 1.35;
      }
      .kaia-global-best.is-live { color: #176743; }
      .kaia-global-best.is-offline { color: #865170; }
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
        <p>Choose a unique player name for this device so your plays and high scores are saved under your profile.</p>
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
            input.value = p.name;
            input.setCustomValidity("");
            setPlayer(p.name).then((player) => {
              if (!player) return;
              backdrop.hidden = true;
              if (onAfterSave) onAfterSave();
              const cb = pendingCb; pendingCb = null;
              if (cb) cb();
            }).catch((error) => {
              input.setCustomValidity(error.message);
              input.reportValidity();
            });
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
      input.setCustomValidity("");
      setPlayer(input.value).then((player) => {
        if (!player) {
          input.focus();
          return;
        }
        backdrop.hidden = true;
        if (onAfterSave) onAfterSave();
        const cb = pendingCb; pendingCb = null;
        if (cb) cb();
      }).catch((error) => {
        input.setCustomValidity(error.message);
        input.reportValidity();
      });
    });
    input.addEventListener("input", () => input.setCustomValidity(""));

    return backdrop;
  }

  function initGame(gameId) {
    if (!GAME_MAP[gameId]) return null;
    injectGameModalStyles();
    const utilities = document.querySelector(".utilities");
    const help = document.querySelector(".help");
    let badge = null;
    let globalBest = null;
    const modal = createGameModal(() => updateBadge());

    if (help) {
      globalBest = document.createElement("p");
      globalBest.className = "kaia-global-best";
      globalBest.setAttribute("aria-live", "polite");
      help.insertAdjacentElement("afterend", globalBest);
    }

    function updateBadge() {
      if (!badge) return;
      const name = getPlayer();
      badge.textContent = name ? "👤 " + name : "👤 Set Name";
      badge.classList.toggle("unnamed", !name);
      badge.title = name ? `Playing as ${name} (${getDeviceId()}). Click to switch or rename.` : "Set your player / device name";
    }

    function updateGlobalBest() {
      if (!globalBest) return;
      const status = getConnectionStatus();
      const summary = getGameSummary(gameId);
      globalBest.classList.toggle("is-live", status === "online");
      globalBest.classList.toggle("is-offline", status === "offline");
      if (status === "checking") {
        globalBest.textContent = "Arcade best: Checking shared scores…";
        return;
      }
      if (status === "offline") {
        globalBest.textContent = "Arcade best: Shared score unavailable";
        return;
      }
      if (summary.highScore === null) {
        globalBest.textContent = "Arcade best: No score yet";
        return;
      }
      globalBest.textContent = "Arcade best: " + summary.formattedHighScore
        + (summary.holder ? " · Player: " + summary.holder : "");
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
    window.addEventListener("kaia:player-conflict", () => modal.openPrompt(false));
    window.addEventListener("kaia:live-update", updateGlobalBest);
    window.addEventListener("kaia:live-status", updateGlobalBest);
    updateGlobalBest();
    fetchLiveStats().finally(updateGlobalBest);
    const refreshTimer = window.setInterval(() => fetchLiveStats(), 3500);
    window.addEventListener("pagehide", () => window.clearInterval(refreshTimer), { once: true });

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
      getLifeStatus() {
        return getLifeStatus(gameId);
      },
      loseLife() {
        return loseLife(gameId);
      },
      grantLife(amount = 1) {
        return grantLife(gameId, amount);
      },
      get maxLives() {
        return MAX_LIVES_PER_GAME;
      },
      get lifeRegenMs() {
        return LIFE_REGEN_MS;
      },
    };
  }

  // ── Live server sync ──────────────────────────────────────────────
  const API_BASE = (() => {
    // Pages must be opened from this server for other devices to share one
    // scoreboard. The localhost fallback keeps a locally opened HTML file
    // useful on the computer that is running the server.
    const loc = window.location;
    return /^https?:$/.test(loc.protocol) ? loc.origin : "http://localhost:8891";
  })();

  function updateLiveStatus(status) {
    if (_liveStatus === status) return;
    _liveStatus = status;
    window.dispatchEvent(new CustomEvent("kaia:live-status", { detail: { status } }));
  }

  function updateLiveCache(data) {
    _liveCache = data;
    updateLiveStatus("online");
    window.dispatchEvent(new CustomEvent("kaia:live-update", { detail: data }));
  }

  async function syncToServer() {
    try {
      const state = getState();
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
        updateLiveCache(await resp.json());
      } else if (resp.status === 409) {
        updateLiveStatus("online");
        const state = getState();
        if (state.currentPlayer) {
          state.currentPlayer = "";
          writeRaw(state);
          window.dispatchEvent(new CustomEvent("kaia:player-change", { detail: { player: "" } }));
        }
        window.dispatchEvent(new CustomEvent("kaia:player-conflict"));
      } else {
        updateLiveStatus("offline");
      }
    } catch { updateLiveStatus("offline"); }
  }

  function queueSync() {
    window.clearTimeout(_syncTimer);
    _syncTimer = window.setTimeout(() => {
      _syncTimer = null;
      syncToServer();
    }, 700);
  }

  async function fetchLiveStats() {
    if (_liveFetching) return _liveCache;
    _liveFetching = true;
    try {
      const resp = await fetch(API_BASE + "/api/stats");
      if (resp.ok) {
        updateLiveCache(await resp.json());
      } else {
        updateLiveStatus("offline");
      }
    } catch { updateLiveStatus("offline"); }
    _liveFetching = false;
    return _liveCache;
  }

  function getLiveStats() {
    return _liveCache;
  }

  function getConnectionStatus() {
    return _liveStatus;
  }

  // Auto-sync on load
  setTimeout(() => syncToServer(), 300);
  window.addEventListener("pagehide", () => {
    if (_syncTimer !== null) {
      window.clearTimeout(_syncTimer);
      _syncTimer = null;
      syncToServer();
    }
  });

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
    getTotals,
    getLifeStatus,
    loseLife,
    grantLife,
    MAX_LIVES_PER_GAME,
    LIFE_REGEN_MS,
    initGame,
    syncToServer,
    fetchLiveStats,
    getLiveStats,
    getConnectionStatus,
  };
})();
