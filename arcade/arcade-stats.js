// KAIA Arcade — Direct Firebase Stats, Lives, Global Leaderboards & Required Username/Password Account UI
// Zero local game saves: plays, high scores, lives, and game saves live directly in Firebase Firestore (`accounts/{usernameKey}`).
(() => {
  "use strict";

  const SESSION_KEY = "kaia-firebase-session-v1";
  const MAX_LIVES_PER_GAME = 3;
  const LIFE_REGEN_MS = 10 * 60 * 1000;

  let _liveCache = null;
  let _liveStatus = "checking"; // "checking" | "online" | "offline"
  const _memoryLives = {};      // In-memory fallback until Firebase account hydrates

  // Auto-load firebase-cloud.js on every page that includes arcade-stats.js (including all 11 mini-games!)
  (function ensureFirebaseModuleLoaded() {
    try {
      const existing = document.querySelector('script[src*="firebase-cloud.js"]');
      if (existing) return;
      const current = document.currentScript;
      const baseSrc = current?.src || (window.location.origin + "/arcade/arcade-stats.js");
      const cloudUrl = new URL("firebase-cloud.js", baseSrc).href;
      const script = document.createElement("script");
      script.type = "module";
      script.src = cloudUrl;
      document.head.appendChild(script);
    } catch { /* ignore */ }
  })();

  const GAMES = [
    {
      id: "star-quest",
      title: "POSIBLE? Star Quest",
      file: "POSIBLE_ Star Quest · KAIA Arcade.html",
      cover: "arcade/art/quest.png",
      genre: "8-Stage Adventure",
      desc: "Run, jump, double-jump and dash through 8 KAIA-themed worlds.",
      prefKey: "kaia-star-quest-v1",
      scoreType: "stars",
    },
    {
      id: "sky-runner",
      title: "POSIBLE? Sky Runner",
      file: "POSIBLE_ Sky Runner · KAIA Arcade.html",
      cover: "arcade/art/runner.png",
      genre: "Endless Runner",
      desc: "Sprint across rooftops, dodge obstacles, and chase the farthest run.",
      prefKey: "kaia-sky-runner-v1",
      scoreType: "meters",
    },
    {
      id: "star-catcher",
      title: "POSIBLE? Star Catcher",
      file: "POSIBLE_ Star Catcher · KAIA Arcade.html",
      cover: "arcade/art/catcher.png",
      genre: "Catch & Combo",
      desc: "Catch falling golden stars, chain combos, and dodge dark clouds.",
      prefKey: "kaia-star-catcher-v1",
      scoreType: "pts",
    },
    {
      id: "sky-hop",
      title: "POSIBLE? Sky Hop",
      file: "POSIBLE_ Sky Hop · KAIA Arcade.html",
      cover: "arcade/art/sky-hop.png",
      genre: "Vertical Climber",
      desc: "Bounce upward from platform to platform as high into the sky as you can.",
      prefKey: "kaia-sky-hop-v1",
      scoreType: "meters",
    },
    {
      id: "star-glide",
      title: "POSIBLE? Star Glide",
      file: "POSIBLE_ Star Glide · KAIA Arcade.html",
      cover: "arcade/art/glide.png",
      genre: "Flappy Glide",
      desc: "Tap to glide cleanly through neon pixel gates and build your streak.",
      prefKey: "kaia-star-glide-v1",
      scoreType: "pts",
    },
    {
      id: "star-hop",
      title: "POSIBLE? Star Hop",
      file: "POSIBLE Star Hop.html",
      cover: "arcade/art/star-hop.png",
      genre: "Speedrun Course",
      desc: "Sprint the classic Star Hop course and race for the fastest clear time.",
      prefKey: "kaia-star-hop-v1",
      scoreType: "time",
    },
    {
      id: "brick-breaker",
      title: "POSIBLE? Brick Breaker",
      file: "POSIBLE Brick Breaker - English.html",
      cover: "arcade/art/brick-breaker.png",
      genre: "Paddle Arcade",
      desc: "Bounce the neon energy orb and shatter every star-lit brick row.",
      prefKey: "kaia-brick-breaker-v1",
      scoreType: "pts",
    },
    {
      id: "brick-stack",
      title: "POSIBLE? Brick Stack",
      file: "POSIBLE Brick Stack - English.html",
      cover: "arcade/art/brick-stack.png",
      genre: "Block Puzzle",
      desc: "Rotate and drop falling star blocks to clear lines and rack up combos.",
      prefKey: "kaia-brick-stack-v1",
      scoreType: "pts",
    },
    {
      id: "star-maze",
      title: "POSIBLE? Star Maze",
      file: "POSIBLE Star Maze - English.html",
      cover: "arcade/art/star-maze.png",
      genre: "Maze Chase",
      desc: "Collect every star pellet in the maze while outsmarting chasers.",
      prefKey: "kaia-star-maze-v1",
      scoreType: "pts",
    },
    {
      id: "star-pop",
      title: "POSIBLE? Star Pop",
      file: "POSIBLE Star Pop - English.html",
      cover: "arcade/art/star-pop.png",
      genre: "Bubble Shooter",
      desc: "Aim, bank off walls, and pop matching colored star clusters.",
      prefKey: "kaia-star-pop-v1",
      scoreType: "pts",
    },
    {
      id: "wall-hopper",
      title: "POSIBLE? Wall Hopper",
      file: "POSIBLE Wall Hopper - English.html",
      cover: "arcade/art/wall-hopper.png",
      genre: "Wall Jumper",
      desc: "Leap back and forth between tower walls while dodging spikes.",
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

  function cleanName(name) {
    return String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
  }

  function readSessionUsername() {
    for (const store of [globalThis.sessionStorage, globalThis.localStorage]) {
      try {
        const raw = store?.getItem(SESSION_KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.username === "string" && parsed.username.trim().length >= 2) {
          return cleanName(parsed.username);
        }
      } catch { /* ignore */ }
    }
    return "";
  }

  function getPlayer() {
    const cloudAcct = window.KAIA_CLOUD?.getActiveAccount?.();
    if (cloudAcct?.username) return cloudAcct.username;
    return readSessionUsername();
  }

  function getDeviceId() {
    const cloudStatus = window.KAIA_CLOUD?.getStatus?.();
    return cloudStatus?.usernameKey ? "@" + cloudStatus.usernameKey : "firebase";
  }

  function getPlayers() {
    const acct = window.KAIA_CLOUD?.getActiveAccount?.();
    return acct?.username ? [{ name: acct.username, lastSeen: Date.now() }] : [];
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

  // ── Persistent Lives (stored directly in Firebase `accounts/{usernameKey}.lives`) ──

  function getLifeEntry(gameId) {
    const fromCloud = window.KAIA_CLOUD?.getAccountLives?.(gameId);
    if (fromCloud && typeof fromCloud === "object") {
      const entry = {
        lives: Number.isInteger(fromCloud.lives) ? Math.max(0, Math.min(MAX_LIVES_PER_GAME, fromCloud.lives)) : MAX_LIVES_PER_GAME,
        updatedAt: Number.isFinite(fromCloud.updatedAt) ? fromCloud.updatedAt : Date.now(),
      };
      _memoryLives[gameId] = entry;
      return entry;
    }
    if (!_memoryLives[gameId]) {
      _memoryLives[gameId] = { lives: MAX_LIVES_PER_GAME, updatedAt: Date.now() };
    }
    return _memoryLives[gameId];
  }

  function regenerateLives(entry, now = Date.now()) {
    if (entry.lives >= MAX_LIVES_PER_GAME) return false;
    const restored = Math.floor(Math.max(0, now - entry.updatedAt) / LIFE_REGEN_MS);
    if (!restored) return false;
    entry.lives = Math.min(MAX_LIVES_PER_GAME, entry.lives + restored);
    entry.updatedAt += restored * LIFE_REGEN_MS;
    return true;
  }

  function lifeStatusOf(entry, now = Date.now()) {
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
    const entry = getLifeEntry(gameId);
    const changed = regenerateLives(entry);
    if (changed) {
      _memoryLives[gameId] = entry;
      window.KAIA_CLOUD?.setAccountLives?.(gameId, entry);
    }
    return lifeStatusOf(entry);
  }

  function loseLife(gameId) {
    if (!GAME_MAP[gameId]) return getLifeStatus(gameId);
    const entry = getLifeEntry(gameId);
    regenerateLives(entry);
    if (entry.lives > 0) {
      const wasFull = entry.lives >= MAX_LIVES_PER_GAME;
      entry.lives -= 1;
      if (wasFull) entry.updatedAt = Date.now();
    }
    _memoryLives[gameId] = entry;
    window.KAIA_CLOUD?.setAccountLives?.(gameId, entry);
    const status = lifeStatusOf(entry);
    dispatchLifeChange(gameId, status);
    return status;
  }

  function grantLife(gameId, amount = 1) {
    if (!GAME_MAP[gameId]) return getLifeStatus(gameId);
    const entry = getLifeEntry(gameId);
    regenerateLives(entry);
    entry.lives = Math.min(MAX_LIVES_PER_GAME, entry.lives + Math.max(0, Math.floor(amount)));
    if (entry.lives >= MAX_LIVES_PER_GAME) entry.updatedAt = Date.now();
    _memoryLives[gameId] = entry;
    window.KAIA_CLOUD?.setAccountLives?.(gameId, entry);
    const status = lifeStatusOf(entry);
    dispatchLifeChange(gameId, status);
    return status;
  }

  // ── Direct Firebase Plays, Scores & Leaderboards ────────────────────────────

  function recordPlay(gameId) {
    if (!GAME_MAP[gameId]) return null;
    return window.KAIA_CLOUD?.recordGamePlay?.(gameId) || null;
  }

  function recordScore(gameId, score) {
    if (!GAME_MAP[gameId] || !Number.isFinite(score) || score <= 0) return null;
    return window.KAIA_CLOUD?.recordGameScore?.(gameId, score) || null;
  }

  function getGameSummary(gameId) {
    const mine = window.KAIA_CLOUD?.getAccountGame?.(gameId);
    const current = getPlayer();
    const personalBest = mine && Number.isFinite(mine.best) && mine.best > 0 ? mine.best : null;

    let highScore = personalBest;
    let holder = personalBest ? current : "";
    let totalPlays = mine && Number.isFinite(mine.plays) ? mine.plays : 0;
    let uniquePlayers = totalPlays > 0 || personalBest ? 1 : 0;

    if (_liveCache && _liveCache.games && _liveCache.games[gameId]) {
      const live = _liveCache.games[gameId];
      if (typeof live.plays === "number" && live.plays >= totalPlays) {
        totalPlays = live.plays;
      }
      if (typeof live.uniquePlayers === "number" && live.uniquePlayers >= uniquePlayers) {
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
      players: {},
    };
  }

  function getTotals() {
    const current = getPlayer();
    const acct = window.KAIA_CLOUD?.getActiveAccount?.();
    let localPlays = 0;
    if (acct?.games) {
      for (const g of Object.values(acct.games)) {
        if (Number.isFinite(g?.plays) && g.plays > 0) localPlays += Math.floor(g.plays);
      }
    }

    let totalPlays = localPlays;
    let totalPlayers = current ? 1 : 0;
    let totalDevices = totalPlayers;
    let isLive = Boolean(_liveCache);

    if (_liveCache) {
      if (typeof _liveCache.totalPlays === "number") totalPlays = Math.max(totalPlays, _liveCache.totalPlays);
      if (typeof _liveCache.totalPlayers === "number") totalPlayers = Math.max(totalPlayers, _liveCache.totalPlayers);
      if (typeof _liveCache.totalDevices === "number") totalDevices = Math.max(totalPlayers, _liveCache.totalDevices);
    }

    return {
      totalPlays,
      totalPlayers,
      totalDevices,
      isLive,
      deviceId: getDeviceId(),
      currentPlayer: current,
    };
  }

  function getLeaderboard(gameId) {
    if (_liveCache && _liveCache.games && _liveCache.games[gameId] && Array.isArray(_liveCache.games[gameId].leaderboard)) {
      return _liveCache.games[gameId].leaderboard.map((row, idx) => ({
        rank: idx + 1,
        name: row.name,
        score: row.score,
        formattedScore: formatScore(gameId, row.score),
        plays: row.plays || 0,
      }));
    }
    const mine = window.KAIA_CLOUD?.getAccountGame?.(gameId);
    const current = getPlayer();
    if (current && mine && Number.isFinite(mine.best) && mine.best > 0) {
      return [{
        rank: 1,
        name: current,
        score: mine.best,
        formattedScore: formatScore(gameId, mine.best),
        plays: mine.plays || 1,
      }];
    }
    return [];
  }

  function getConnectionStatus() {
    return _liveStatus;
  }

  function getLiveStats() {
    return _liveCache;
  }

  async function fetchLiveStats() {
    const fb = window.KAIA_CLOUD?.getLiveStats?.();
    if (fb) {
      _liveCache = fb;
      _liveStatus = "online";
      return _liveCache;
    }
    const st = window.KAIA_CLOUD?.getStatus?.();
    if (st?.connected) _liveStatus = "online";
    else if (st?.error) _liveStatus = "offline";
    return _liveCache;
  }

  // ── Shared Required Username + Password Account Modal (Home + All 13 Games) ──

  function injectGameModalStyles() {
    if (document.getElementById("kaia-arcade-stats-css")) return;
    const style = document.createElement("style");
    style.id = "kaia-arcade-stats-css";
    style.textContent = `
      .kaia-player-btn {
        display: inline-flex; align-items: center; gap: 6px;
        max-width: 175px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        border: 1px solid #756b9d; border-radius: 5px;
        background: #272d4d; color: #ffe787; font-size: 12px; font-weight: 800;
        min-height: 44px; padding: 0 10px; cursor: pointer;
      }
      .kaia-player-btn:hover { background: #323a63; }
      .kaia-player-btn.unnamed { border-color: #ff6ca7; color: #ffd4e6; }
      .kaia-global-best {
        margin: 8px 0 0; font-size: 12px; font-weight: 700; color: #d8defa;
        text-align: center;
      }
      .kaia-global-best.is-live { color: #9effc8; }
      .kaia-global-best.is-offline { color: #ffd089; }
      .kaia-name-backdrop {
        position: fixed; inset: 0; z-index: 10050; display: grid; place-items: center;
        padding: 16px; background: rgba(10, 13, 30, 0.88); backdrop-filter: blur(4px);
      }
      .kaia-name-backdrop[hidden] { display: none !important; }
      .kaia-name-card {
        width: min(100%, 420px); max-height: 92dvh; overflow-y: auto;
        background: #1d2448; color: #fff5db;
        border: 3px solid #9199c2; border-radius: 14px; padding: 20px;
        box-shadow: 0 10px 0 #0b0f22; font-family: "Space Mono", Menlo, Consolas, monospace;
      }
      .kaia-name-card h2 {
        margin: 0 0 6px; font-family: "Archivo Black", "Arial Black", system-ui, sans-serif;
        font-size: 20px; letter-spacing: -0.02em; color: #ffdf69;
      }
      .kaia-name-card p { margin: 0 0 12px; font-size: 12px; line-height: 1.5; color: #dce2ff; }
      .kaia-acct-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
      .kaia-acct-pill {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 4px 9px; border-radius: 999px; background: #131833;
        border: 1px solid #4d588e; font-size: 11px; font-weight: 700; color: #c7d4ff;
      }
      .kaia-acct-pill.is-ok { border-color: #2f9e66; color: #9effc8; }
      .kaia-acct-pill.is-warn { border-color: #d49635; color: #ffe08a; }
      .kaia-name-form { display: grid; gap: 10px; }
      .kaia-field-label { font-size: 11px; font-weight: 700; color: #b9c5f7; display: block; margin-bottom: 4px; }
      .kaia-name-input {
        width: 100%; box-sizing: border-box; min-height: 44px; padding: 9px 12px;
        border: 2px solid #9199c2; border-radius: 8px; background: #10152c;
        color: #fff5db; font: inherit; font-size: 14px; font-weight: 700;
      }
      .kaia-name-input:focus { outline: 3px solid #faba32; outline-offset: 1px; }
      .kaia-acct-msg {
        margin: 2px 0 0; min-height: 16px; font-size: 12px; font-weight: 700; color: #9effc8;
      }
      .kaia-acct-msg.is-err { color: #ff8aa8; }
      .kaia-name-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 6px; }
      .kaia-name-save {
        min-height: 42px; padding: 0 16px; border: 2px solid #410c35; border-radius: 8px;
        background: #aa0055; color: #fff; font: inherit; font-size: 13px; font-weight: 800; cursor: pointer;
        box-shadow: inset 0 2px 0 #ed5492, 0 3px 0 #410c35;
      }
      .kaia-name-save:disabled { opacity: 0.6; cursor: wait; }
      .kaia-name-cancel {
        min-height: 42px; padding: 0 13px; border: 2px solid #596394; border-radius: 8px;
        background: #27305b; color: #fff5db; font: inherit; font-size: 12px; font-weight: 800; cursor: pointer;
      }
      .kaia-name-danger {
        min-height: 40px; padding: 0 12px; border: 2px solid #752741; border-radius: 8px;
        background: #3b172a; color: #ffc6d7; font: inherit; font-size: 12px; font-weight: 800; cursor: pointer;
        margin-right: auto;
      }
      .kaia-acct-divider { border: 0; border-top: 1px solid #3c4678; margin: 14px 0; }
    `;
    document.head.appendChild(style);
  }

  let _sharedModal = null;

  function getOrCreateAccountModal() {
    injectGameModalStyles();
    if (_sharedModal) return _sharedModal;

    const backdrop = document.createElement("div");
    backdrop.id = "kaia-account-backdrop";
    backdrop.className = "kaia-name-backdrop";
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="kaia-name-card" role="dialog" aria-modal="true" aria-labelledby="kaia-acct-title">
        <h2 id="kaia-acct-title">Create or Enter Username</h2>
        <p id="kaia-acct-sub">Your username, scores, play counts, lives, and game saves are stored directly in Firebase.</p>
        <div class="kaia-acct-pills" id="kaia-acct-pills"></div>
        <div id="kaia-acct-body"></div>
        <p class="kaia-acct-msg" id="kaia-acct-msg" aria-live="polite"></p>
      </div>
    `;
    document.body.appendChild(backdrop);

    const titleEl = backdrop.querySelector("#kaia-acct-title");
    const subEl = backdrop.querySelector("#kaia-acct-sub");
    const pillsEl = backdrop.querySelector("#kaia-acct-pills");
    const bodyEl = backdrop.querySelector("#kaia-acct-body");
    const msgEl = backdrop.querySelector("#kaia-acct-msg");

    let pendingCb = null;
    let canCancel = false;
    let pendingCheck = null; // { username, usernameKey, exists, hasPassword }

    function setMsg(text, isErr = false) {
      msgEl.textContent = text || "";
      msgEl.classList.toggle("is-err", Boolean(isErr));
    }

    function renderPills() {
      const st = window.KAIA_CLOUD?.getStatus?.();
      if (!st) {
        pillsEl.innerHTML = '<span class="kaia-acct-pill">⏳ Connecting to Firebase…</span>';
        return;
      }
      const conn = st.connected
        ? `<span class="kaia-acct-pill is-ok">🟢 Firebase Connected</span>`
        : st.error
          ? `<span class="kaia-acct-pill is-warn">⚠ Firebase: ${escapeHtml(st.error)}</span>`
          : `<span class="kaia-acct-pill">🟡 Connecting (${escapeHtml(st.projectId)})…</span>`;
      const lock = st.loggedIn
        ? (st.hasPassword
            ? `<span class="kaia-acct-pill is-ok">🔒 Password Protected</span>`
            : `<span class="kaia-acct-pill is-warn">🔓 No Password Set</span>`)
        : "";
      pillsEl.innerHTML = conn + lock;
    }

    function finishAndClose() {
      backdrop.hidden = true;
      const cb = pendingCb;
      pendingCb = null;
      if (cb) cb();
    }

    function renderStepUsername() {
      setMsg("");
      renderPills();
      titleEl.textContent = "Create or Enter Username";
      subEl.textContent = "Username is required to play. All plays, high scores, lives, and game progress save directly to Firebase.";
      bodyEl.innerHTML = `
        <form class="kaia-name-form" data-step="username">
          <div>
            <label class="kaia-field-label" for="kaia-u-input">Username / Player Name</label>
            <input id="kaia-u-input" class="kaia-name-input" type="text" minlength="2" maxlength="24"
                   placeholder="e.g. Adrian, Charlotte, Sophia" required autocomplete="username">
          </div>
          <div class="kaia-name-actions">
            ${canCancel ? '<button type="button" class="kaia-name-cancel" data-close>Cancel</button>' : ""}
            <button type="submit" class="kaia-name-save" data-submit>Continue →</button>
          </div>
        </form>
      `;
      const input = bodyEl.querySelector("#kaia-u-input");
      const form = bodyEl.querySelector("form");
      const submitBtn = bodyEl.querySelector("[data-submit]");
      bodyEl.querySelector("[data-close]")?.addEventListener("click", () => {
        pendingCb = null;
        backdrop.hidden = true;
      });
      setTimeout(() => input?.focus(), 20);

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const raw = cleanName(input.value);
        if (raw.length < 2) {
          setMsg("Enter at least 2 characters for your username.", true);
          input.focus();
          return;
        }
        if (!window.KAIA_CLOUD) {
          setMsg("Firebase is still loading — please wait a second and try again.", true);
          return;
        }
        submitBtn.disabled = true;
        setMsg("Checking Firebase…");
        const res = await window.KAIA_CLOUD.checkUsername(raw);
        submitBtn.disabled = false;
        renderPills();

        if (!res.ok) {
          const hint = res.error === "permission-denied"
            ? "Firebase permission-denied: publish firestore.rules in Firebase Console → zaialand → Firestore → Rules."
            : res.error;
          setMsg(hint, true);
          return;
        }

        pendingCheck = res;
        if (!res.exists) {
          // Create new account in Firebase immediately, then offer optional password setup!
          submitBtn.disabled = true;
          setMsg("Creating your Firebase account…");
          const created = await window.KAIA_CLOUD.createAccount(res.username);
          submitBtn.disabled = false;
          renderPills();
          if (!created.ok) {
            setMsg(created.error || "Could not create account in Firebase.", true);
            return;
          }
          renderStepSetupPassword(res.username, true);
        } else if (res.hasPassword) {
          renderStepEnterPassword(res.username);
        } else {
          // Existing username with no password yet → sign in & let them add a password or continue!
          submitBtn.disabled = true;
          setMsg("Loading your Firebase progress…");
          const logged = await window.KAIA_CLOUD.loginAccount(res.username);
          submitBtn.disabled = false;
          renderPills();
          if (!logged.ok) {
            setMsg(logged.error || "Could not load account.", true);
            return;
          }
          renderStepSetupPassword(res.username, false);
        }
      });
    }

    function renderStepEnterPassword(username) {
      setMsg("");
      renderPills();
      titleEl.textContent = "Welcome back, " + username + "!";
      subEl.textContent = "This username is password-protected. Enter your password to load your Firebase saves & scores.";
      bodyEl.innerHTML = `
        <form class="kaia-name-form" data-step="enter-password">
          <div>
            <label class="kaia-field-label" for="kaia-pw-login">Password</label>
            <input id="kaia-pw-login" class="kaia-name-input" type="password" minlength="4" maxlength="64"
                   placeholder="Enter your password" required autocomplete="current-password">
          </div>
          <div class="kaia-name-actions">
            <button type="button" class="kaia-name-cancel" data-back>← Change Username</button>
            <button type="submit" class="kaia-name-save" data-submit>🔓 Log In</button>
          </div>
        </form>
      `;
      const pwInput = bodyEl.querySelector("#kaia-pw-login");
      const submitBtn = bodyEl.querySelector("[data-submit]");
      bodyEl.querySelector("[data-back]").addEventListener("click", renderStepUsername);
      setTimeout(() => pwInput?.focus(), 20);

      bodyEl.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        submitBtn.disabled = true;
        setMsg("Verifying password…");
        const res = await window.KAIA_CLOUD.loginAccount(username, pwInput.value);
        submitBtn.disabled = false;
        renderPills();
        if (!res.ok) {
          setMsg(res.error || "Incorrect password.", true);
          pwInput.select();
          return;
        }
        finishAndClose();
      });
    }

    function renderStepSetupPassword(username, isNew) {
      setMsg("");
      renderPills();
      titleEl.textContent = isNew ? ("Username Ready: " + username) : ("Welcome back, " + username + "!");
      subEl.textContent = isNew
        ? "Your account is live in Firebase! You can set a password now so only you can use this username on any device (or skip and add one later)."
        : "Your Firebase progress is loaded! This account has no password yet — add one now to protect it, or continue playing.";
      bodyEl.innerHTML = `
        <form class="kaia-name-form" data-step="setup-password">
          <div>
            <label class="kaia-field-label" for="kaia-pw-new">Set a Password (optional, min 4 chars)</label>
            <input id="kaia-pw-new" class="kaia-name-input" type="password" minlength="4" maxlength="64"
                   placeholder="Choose a password" autocomplete="new-password">
          </div>
          <div>
            <label class="kaia-field-label" for="kaia-pw-confirm">Confirm Password</label>
            <input id="kaia-pw-confirm" class="kaia-name-input" type="password" minlength="4" maxlength="64"
                   placeholder="Re-enter password" autocomplete="new-password">
          </div>
          <div class="kaia-name-actions">
            <button type="button" class="kaia-name-cancel" data-skip>${isNew ? "Skip for Now" : "Continue Without Password"}</button>
            <button type="submit" class="kaia-name-save" data-submit>🔒 Save Password & Play</button>
          </div>
        </form>
      `;
      const pw1 = bodyEl.querySelector("#kaia-pw-new");
      const pw2 = bodyEl.querySelector("#kaia-pw-confirm");
      const submitBtn = bodyEl.querySelector("[data-submit]");
      bodyEl.querySelector("[data-skip]").addEventListener("click", finishAndClose);
      setTimeout(() => pw1?.focus(), 20);

      bodyEl.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (pw1.value.length < 4) {
          setMsg("Password must be at least 4 characters (or click Skip).", true);
          pw1.focus();
          return;
        }
        if (pw1.value !== pw2.value) {
          setMsg("Passwords do not match.", true);
          pw2.focus();
          return;
        }
        submitBtn.disabled = true;
        setMsg("Saving password to Firebase…");
        const res = await window.KAIA_CLOUD.setPassword(pw1.value);
        submitBtn.disabled = false;
        renderPills();
        if (!res.ok) {
          setMsg(res.error || "Could not save password.", true);
          return;
        }
        finishAndClose();
      });
    }

    function renderManageAccount() {
      setMsg("");
      renderPills();
      const st = window.KAIA_CLOUD?.getStatus?.() || {};
      const username = st.username || getPlayer();
      const hasPw = Boolean(st.hasPassword);

      titleEl.textContent = "👤 " + username;
      subEl.textContent = hasPw
        ? "Signed in to Firebase. All plays, high scores, lives, and game saves sync automatically to your protected account."
        : "Signed in to Firebase. Add a password below to lock this username so nobody else can overwrite your progress.";

      bodyEl.innerHTML = `
        <form class="kaia-name-form" data-step="manage-password">
          ${hasPw ? `
            <div>
              <label class="kaia-field-label" for="kaia-pw-cur">Current Password</label>
              <input id="kaia-pw-cur" class="kaia-name-input" type="password" required autocomplete="current-password" placeholder="Current password">
            </div>
          ` : ""}
          <div>
            <label class="kaia-field-label" for="kaia-pw-set">${hasPw ? "New Password" : "Set Account Password"} (min 4 chars)</label>
            <input id="kaia-pw-set" class="kaia-name-input" type="password" minlength="4" maxlength="64" required autocomplete="new-password" placeholder="Enter password">
          </div>
          <div>
            <label class="kaia-field-label" for="kaia-pw-set2">Confirm Password</label>
            <input id="kaia-pw-set2" class="kaia-name-input" type="password" minlength="4" maxlength="64" required autocomplete="new-password" placeholder="Confirm password">
          </div>
          <div class="kaia-name-actions">
            <button type="button" class="kaia-name-danger" data-logout>Log Out / Switch</button>
            <button type="button" class="kaia-name-cancel" data-close>Close</button>
            <button type="submit" class="kaia-name-save" data-submit>${hasPw ? "Update Password" : "🔒 Set Password"}</button>
          </div>
        </form>
      `;

      const curEl = bodyEl.querySelector("#kaia-pw-cur");
      const pw1 = bodyEl.querySelector("#kaia-pw-set");
      const pw2 = bodyEl.querySelector("#kaia-pw-set2");
      const submitBtn = bodyEl.querySelector("[data-submit]");

      bodyEl.querySelector("[data-close]").addEventListener("click", () => {
        pendingCb = null;
        backdrop.hidden = true;
      });
      bodyEl.querySelector("[data-logout]").addEventListener("click", () => {
        window.KAIA_CLOUD?.logout?.();
        canCancel = false;
        renderStepUsername();
      });

      bodyEl.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (pw1.value.length < 4) {
          setMsg("Password must be at least 4 characters.", true);
          return;
        }
        if (pw1.value !== pw2.value) {
          setMsg("Passwords do not match.", true);
          return;
        }
        submitBtn.disabled = true;
        setMsg("Saving password to Firebase…");
        const res = await window.KAIA_CLOUD.setPassword(pw1.value, curEl?.value || "");
        submitBtn.disabled = false;
        renderPills();
        if (!res.ok) {
          setMsg(res.error || "Could not update password.", true);
          return;
        }
        renderManageAccount();
        setMsg("✓ Password saved in Firebase!");
      });
    }

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop && canCancel && getPlayer()) {
        pendingCb = null;
        backdrop.hidden = true;
      }
    });

    backdrop.openPrompt = (allowCancel, cb) => {
      pendingCb = cb || null;
      const loggedIn = Boolean(getPlayer());
      canCancel = Boolean(allowCancel && loggedIn);
      if (loggedIn) {
        renderManageAccount();
      } else {
        renderStepUsername();
      }
      backdrop.hidden = false;
    };

    window.addEventListener("kaia:cloud-status", () => {
      if (!backdrop.hidden) renderPills();
    });

    _sharedModal = backdrop;
    return backdrop;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function openAccountModal(allowCancel = true, cb = null) {
    const modal = getOrCreateAccountModal();
    modal.openPrompt(allowCancel, cb);
  }

  function initGame(gameId) {
    if (!GAME_MAP[gameId]) return null;
    injectGameModalStyles();
    const utilities = document.querySelector(".utilities");
    const help = document.querySelector(".help");
    let badge = null;
    let globalBest = null;

    if (help) {
      globalBest = document.createElement("p");
      globalBest.className = "kaia-global-best";
      globalBest.setAttribute("aria-live", "polite");
      help.insertAdjacentElement("afterend", globalBest);
    }

    function updateBadge() {
      if (!badge) return;
      const name = getPlayer();
      const locked = window.KAIA_CLOUD?.getStatus?.()?.hasPassword;
      badge.textContent = name ? ((locked ? "🔒 " : "👤 ") + name) : "👤 Sign In";
      badge.classList.toggle("unnamed", !name);
      badge.title = name ? `Signed in to Firebase as ${name}. Click to manage password or switch account.` : "Sign in with a username to play";
    }

    function updateGlobalBest() {
      if (!globalBest) return;
      const status = getConnectionStatus();
      const summary = getGameSummary(gameId);
      globalBest.classList.toggle("is-live", status === "online");
      globalBest.classList.toggle("is-offline", status === "offline");
      if (status === "checking") {
        globalBest.textContent = "Firebase best: Checking shared scores…";
        return;
      }
      if (status === "offline") {
        globalBest.textContent = "Firebase best: Offline";
        return;
      }
      if (summary.highScore === null) {
        globalBest.textContent = "Firebase best: No score yet";
        return;
      }
      globalBest.textContent = "Firebase best: " + summary.formattedHighScore
        + (summary.holder ? " · Player: " + summary.holder : "");
    }

    if (utilities) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.className = "kaia-player-btn";
      badge.addEventListener("click", () => openAccountModal(true));
      utilities.prepend(badge);
      updateBadge();
    }

    window.addEventListener("kaia:player-change", updateBadge);
    window.addEventListener("kaia:cloud-auth", updateBadge);
    window.addEventListener("kaia:live-update", updateGlobalBest);
    window.addEventListener("kaia:cloud-status", updateGlobalBest);
    updateGlobalBest();

    // Require login immediately if no active Firebase session exists
    if (!getPlayer()) {
      setTimeout(() => {
        if (!getPlayer()) openAccountModal(false);
      }, 120);
    }

    return {
      ensurePlayer(cb) {
        if (getPlayer()) {
          if (cb) cb();
          return true;
        }
        openAccountModal(false, cb);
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

  // Listen for real-time Firebase snapshots & status changes
  window.addEventListener("kaia:live-update", (e) => {
    if (e?.detail && e.detail.source === "firebase") {
      _liveCache = e.detail;
      _liveStatus = "online";
    }
  });
  window.addEventListener("kaia:cloud-status", (e) => {
    if (e?.detail?.connected) {
      _liveStatus = "online";
    } else if (e?.detail?.error) {
      _liveStatus = "offline";
      _liveCache = null;
    }
  });

  window.KAIA_ARCADE = {
    GAMES,
    GAME_MAP,
    getPlayer,
    getDeviceId,
    getPlayers,
    openAccountModal,
    recordPlay,
    recordScore,
    formatScore,
    getGameSummary,
    getLeaderboard,
    getTotals,
    getLifeStatus,
    loseLife,
    grantLife,
    getConnectionStatus,
    initGame,
    fetchLiveStats,
    getLiveStats,
  };
})();
