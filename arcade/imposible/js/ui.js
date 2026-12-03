import {
  CHARACTERS,
  DIFFICULTIES,
  DIFFICULTY_MAP,
  pickVictoryMessage,
} from "./config.js";
import { LEVELS_BY_DIFFICULTY, getNextLevelOverall } from "../levels/index.js";
import { ACHIEVEMENTS } from "./achievements.js";
import {
  getCategoryProgress,
  getLevelRecord,
  getOverallProgress,
  isLevelUnlocked,
} from "./progression.js";

function formatTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return mins > 0 ? `${mins}:${rem < 10 ? "0" : ""}${rem.toFixed(1)}` : `${rem.toFixed(1)}s`;
}

export function createUI(callbacks) {
  const el = {
    root: document.getElementById("imposible-app"),
    hud: document.getElementById("game-hud"),
    hudLevel: document.getElementById("hud-level"),
    hudDiff: document.getElementById("hud-diff"),
    hudDeaths: document.getElementById("hud-deaths"),
    hudAttempts: document.getElementById("hud-attempts"),
    hudTime: document.getElementById("hud-time"),
    hudAssist: document.getElementById("hud-assist"),
    touchControls: document.getElementById("touch-controls"),
    desktopHint: document.getElementById("desktop-hint"),
    menuOverlay: document.getElementById("screen-menu"),
    menuProgress: document.getElementById("menu-progress"),
    menuCharIcon: document.getElementById("menu-char-icon"),
    menuCharName: document.getElementById("menu-char-name"),
    btnContinue: document.getElementById("btn-continue"),
    levelsOverlay: document.getElementById("screen-levels"),
    diffTabs: document.getElementById("diff-tabs"),
    diffSummary: document.getElementById("diff-summary"),
    levelGrid: document.getElementById("level-grid"),
    charsOverlay: document.getElementById("screen-characters"),
    charGrid: document.getElementById("char-grid"),
    pauseOverlay: document.getElementById("screen-pause"),
    pauseTitle: document.getElementById("pause-level-title"),
    victoryOverlay: document.getElementById("screen-victory"),
    victoryBadge: document.getElementById("victory-badge"),
    victoryTitle: document.getElementById("victory-title"),
    victorySub: document.getElementById("victory-sub"),
    victoryChar: document.getElementById("victory-char-icon"),
    victoryStats: document.getElementById("victory-stats"),
    victoryAchs: document.getElementById("victory-achs"),
    btnNextLevel: document.getElementById("btn-next-level"),
    settingsOverlay: document.getElementById("screen-settings"),
    optSound: document.getElementById("opt-sound"),
    optVolume: document.getElementById("opt-volume"),
    optVolumeVal: document.getElementById("opt-volume-val"),
    optReduced: document.getElementById("opt-reduced"),
    optHideRepeat: document.getElementById("opt-hide-repeat"),
    optAssist: document.getElementById("opt-assist"),
    optTouchAlways: document.getElementById("opt-touch-always"),
    btnResetProgress: document.getElementById("btn-reset-progress"),
    fsPrompt: document.getElementById("fullscreen-prompt"),
    btnFsAccept: document.getElementById("btn-fs-accept"),
    btnFsDismiss: document.getElementById("btn-fs-dismiss"),
    btnHudFullscreen: document.getElementById("btn-hud-fullscreen"),
    btnTopFullscreen: document.getElementById("btn-top-fullscreen"),
    rotateHint: document.getElementById("rotate-hint"),
    btnRotateDismiss: document.getElementById("btn-rotate-dismiss"),
    achsOverlay: document.getElementById("screen-achievements"),
    achsCount: document.getElementById("achs-count"),
    achsList: document.getElementById("achs-list"),
    howtoOverlay: document.getElementById("screen-howto"),
    toastRack: document.getElementById("toast-rack"),
    debugBar: document.getElementById("debug-bar"),
    debugSelect: document.getElementById("debug-level-select"),
    debugInvincible: document.getElementById("debug-invincible"),
    debugOverlayToggle: document.getElementById("debug-overlay-toggle"),
  };

  const overlays = {
    menu: el.menuOverlay,
    levels: el.levelsOverlay,
    characters: el.charsOverlay,
    pause: el.pauseOverlay,
    victory: el.victoryOverlay,
    settings: el.settingsOverlay,
    achievements: el.achsOverlay,
    howto: el.howtoOverlay,
  };

  const hudCache = {
    level: "",
    diff: "",
    deaths: "",
    attempts: "",
    time: "",
    assist: null,
  };

  let resetArmed = false;
  let resetTimer = null;

  function showScreen(name) {
    Object.entries(overlays).forEach(([key, node]) => {
      if (node) node.hidden = key !== name;
    });
    const isPlaying = name === "playing";
    const inGameContext = isPlaying || name === "pause" || name === "victory";
    el.hud.hidden = !inGameContext;
    el.touchControls.hidden = !isPlaying;
    if (el.desktopHint) el.desktopHint.hidden = !isPlaying;
    el.root.dataset.screen = name;
  }

  function renderMenu(save) {
    const overall = getOverallProgress(save);
    const char = CHARACTERS.find((c) => c.id === save.character) || CHARACTERS[0];
    el.menuCharIcon.src = char.icon;
    el.menuCharIcon.alt = char.name;
    el.menuCharName.textContent = char.name;
    el.menuProgress.textContent = `${overall.completed} / ${overall.total} Levels Cleared · ${overall.totalDeaths} Defeats`;

    const hasStarted = overall.completed > 0 || save.totalDeaths > 0 || save.lastPlayedLevel > 1;
    el.btnContinue.hidden = !hasStarted;
    if (hasStarted) {
      const targetId = save.lastPlayedLevel || 1;
      el.btnContinue.textContent = `Continue Level ${String(targetId).padStart(2, "0")}`;
      el.btnContinue.dataset.levelId = String(targetId);
    }
  }

  function renderLevelSelect(save, activeDifficulty) {
    const diffKey = DIFFICULTY_MAP[activeDifficulty] ? activeDifficulty : save.selectedDifficulty || "easy";
    el.diffTabs.innerHTML = "";
    for (const d of DIFFICULTIES) {
      const prog = getCategoryProgress(save, d.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "diff-tab" + (d.id === diffKey ? " active" : "");
      btn.style.setProperty("--diff-color", d.color);
      btn.innerHTML = `
        <span class="diff-tab-code">${d.code}</span>
        <span class="diff-tab-meta">${d.label} · ${prog.completed}/${prog.total}</span>
      `;
      btn.addEventListener("click", () => callbacks.onSelectDifficulty(d.id));
      el.diffTabs.appendChild(btn);
    }

    const activeMeta = DIFFICULTY_MAP[diffKey];
    const prog = getCategoryProgress(save, diffKey);
    el.diffSummary.innerHTML = `
      <div class="diff-summary-text">
        <strong style="color:${activeMeta.color}">${activeMeta.code}</strong>
        <span>${activeMeta.description}</span>
      </div>
      <div class="diff-bar-wrap" aria-label="${prog.completed} of ${prog.total} completed">
        <div class="diff-bar-fill" style="width:${prog.percent}%;background:${activeMeta.color}"></div>
      </div>
    `;

    const levels = LEVELS_BY_DIFFICULTY[diffKey] || [];
    el.levelGrid.innerHTML = "";
    for (const lvl of levels) {
      const unlocked = isLevelUnlocked(save, lvl.id);
      const rec = getLevelRecord(save, lvl.id);
      const card = document.createElement("button");
      card.type = "button";
      card.className = `level-card${unlocked ? "" : " locked"}${rec ? " cleared" : ""}`;
      card.disabled = !unlocked;
      card.dataset.levelId = String(lvl.id);
      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">LVL ${String(lvl.id).padStart(2, "0")}</span>
          <span class="level-status">${rec ? (rec.assisted ? "★ Assist" : "★ Clear") : unlocked ? "PLAY" : "🔒"}</span>
        </div>
        <div class="level-card-name">${lvl.name}</div>
        <div class="level-card-stats">${
          rec
            ? `💀 ${rec.bestDeaths} · ⏱ ${formatTime(rec.bestTime)}`
            : unlocked
              ? "Ready to try"
              : "Clear previous level"
        }</div>
      `;
      if (unlocked) {
        card.addEventListener("click", () => callbacks.onStartLevel(lvl.id));
      }
      el.levelGrid.appendChild(card);
    }
  }

  function renderCharacterSelect(save) {
    el.charGrid.innerHTML = "";
    for (const c of CHARACTERS) {
      const selected = save.character === c.id;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "char-card" + (selected ? " selected" : "");
      card.style.setProperty("--char-accent", c.accent);
      card.dataset.charId = c.id;
      card.innerHTML = `
        <div class="char-portrait-wrap">
          <span class="char-sprite-preview" style="background-image:url('${c.sprite}')" aria-hidden="true"></span>
          <img src="${c.icon}" alt="${c.name} icon" class="char-mascot-badge" width="24" height="24">
        </div>
        <div class="char-name">${c.name}</div>
        <div class="char-badge">${selected ? "✓ Selected" : "Select"}</div>
      `;
      card.addEventListener("click", () => callbacks.onSelectCharacter(c.id));
      el.charGrid.appendChild(card);
    }
  }

  function renderSettings(save) {
    const s = save.settings;
    el.optSound.checked = s.sound;
    el.optVolume.value = String(Math.round(s.sfxVolume * 100));
    el.optVolumeVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;
    el.optReduced.checked = s.reducedMotion;
    el.optHideRepeat.checked = s.hideRepeatMessages;
    el.optAssist.checked = s.assistMode;
    if (el.optTouchAlways) el.optTouchAlways.checked = Boolean(s.alwaysShowTouch);
    disarmReset();
  }

  function disarmReset() {
    resetArmed = false;
    if (resetTimer) clearTimeout(resetTimer);
    resetTimer = null;
    if (el.btnResetProgress) {
      el.btnResetProgress.textContent = "Reset Local Progress";
      el.btnResetProgress.classList.remove("danger-armed");
    }
  }

  function renderAchievements(save) {
    const unlockedSet = new Set(save.achievements || []);
    el.achsCount.textContent = `${unlockedSet.size} / ${ACHIEVEMENTS.length} Unlocked`;
    el.achsList.innerHTML = "";
    for (const a of ACHIEVEMENTS) {
      const done = unlockedSet.has(a.id);
      const row = document.createElement("div");
      row.className = "ach-row" + (done ? " unlocked" : "");
      row.innerHTML = `
        <div class="ach-icon">${done ? a.icon : "🔒"}</div>
        <div class="ach-body">
          <div class="ach-title">${a.title}</div>
          <div class="ach-desc">${a.description}</div>
        </div>
        <div class="ach-pill">${done ? "DONE" : "LOCKED"}</div>
      `;
      el.achsList.appendChild(row);
    }
  }

  function updateHud(engine) {
    if (!engine.level) return;
    const lvlStr = `LVL ${String(engine.level.id).padStart(2, "0")} — ${engine.level.name}`;
    const diffMeta = DIFFICULTY_MAP[engine.level.difficulty];
    const diffStr = diffMeta ? diffMeta.code : engine.level.difficulty.toUpperCase();
    const deathsStr = String(engine.deathsInLevel);
    const attemptsStr = String(engine.attemptsInLevel);
    const timeStr = formatTime(engine.elapsedTime);

    if (hudCache.level !== lvlStr) {
      el.hudLevel.textContent = lvlStr;
      hudCache.level = lvlStr;
    }
    if (hudCache.diff !== diffStr) {
      el.hudDiff.textContent = diffStr;
      if (diffMeta) el.hudDiff.style.setProperty("--diff-color", diffMeta.color);
      hudCache.diff = diffStr;
    }
    if (hudCache.deaths !== deathsStr) {
      el.hudDeaths.textContent = deathsStr;
      hudCache.deaths = deathsStr;
    }
    if (hudCache.attempts !== attemptsStr) {
      el.hudAttempts.textContent = attemptsStr;
      hudCache.attempts = attemptsStr;
    }
    if (hudCache.time !== timeStr) {
      el.hudTime.textContent = timeStr;
      hudCache.time = timeStr;
    }
    if (hudCache.assist !== engine.assistMode) {
      el.hudAssist.hidden = !engine.assistMode;
      hudCache.assist = engine.assistMode;
    }
  }

  function renderPause(engine) {
    if (engine.level) {
      el.pauseTitle.textContent = `Level ${String(engine.level.id).padStart(2, "0")} — ${engine.level.name}`;
    }
  }

  function renderVictory(save, levelDef, summary, result) {
    const char = CHARACTERS.find((c) => c.id === save.character) || CHARACTERS[0];
    const isGrandFinale = levelDef.id === 40;
    const overall = getOverallProgress(save);

    el.victoryChar.src = char.icon;
    el.victoryChar.alt = char.name;

    if (isGrandFinale) {
      el.victoryBadge.textContent = "👑 GRAND FINALE COMPLETE! 👑";
      el.victoryTitle.textContent = "IMPOSSIBLY POSIBLE!";
      el.victorySub.textContent = `You conquered Level 40! (${overall.completed}/${overall.total} total levels cleared · ${overall.totalDeaths} total defeats)`;
    } else {
      el.victoryBadge.textContent = summary.assisted
        ? "★ CLEARED (ASSIST MODE)"
        : result.isNewRecord
          ? "★ NEW BEST CLEAR!"
          : "★ LEVEL COMPLETE!";
      el.victoryTitle.textContent = pickVictoryMessage(levelDef.id);
      el.victorySub.textContent = `Level ${String(levelDef.id).padStart(2, "0")} — ${levelDef.name}`;
    }

    el.victoryStats.innerHTML = `
      <div class="vstat"><span>Defeats</span><strong>${summary.deaths}</strong></div>
      <div class="vstat"><span>Attempts</span><strong>${summary.attempts}</strong></div>
      <div class="vstat"><span>Time</span><strong>${formatTime(summary.time)}</strong></div>
    `;

    if (result.newAchievements && result.newAchievements.length > 0) {
      el.victoryAchs.hidden = false;
      el.victoryAchs.innerHTML = result.newAchievements
        .map((a) => `<span class="v-ach-pill">${a.icon} ${a.title}</span>`)
        .join("");
    } else {
      el.victoryAchs.hidden = true;
      el.victoryAchs.innerHTML = "";
    }

    const nextLvl = result.nextLevel || getNextLevelOverall(levelDef.id);
    if (nextLvl) {
      el.btnNextLevel.hidden = false;
      el.btnNextLevel.textContent = `Next: Level ${String(nextLvl.id).padStart(2, "0")}`;
      el.btnNextLevel.dataset.levelId = String(nextLvl.id);
    } else {
      el.btnNextLevel.hidden = true;
    }
  }

  function showToast(icon, title, subtitle) {
    const node = document.createElement("div");
    node.className = "toast-item";
    node.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <div>
        <div class="toast-title">${title}</div>
        <div class="toast-sub">${subtitle}</div>
      </div>
    `;
    el.toastRack.appendChild(node);
    setTimeout(() => node.classList.add("out"), 3200);
    setTimeout(() => node.remove(), 3600);
  }

  function initDebugBar(allLevels) {
    if (!el.debugBar) return;
    el.debugBar.hidden = false;
    el.debugSelect.innerHTML = allLevels
      .map((l) => `<option value="${l.id}">L${String(l.id).padStart(2, "0")} · ${l.name} (${l.difficulty})</option>`)
      .join("");
    el.debugSelect.addEventListener("change", () => {
      callbacks.onDebugJumpLevel(Number(el.debugSelect.value));
    });
    el.debugInvincible.addEventListener("change", () => {
      callbacks.onDebugInvincible(el.debugInvincible.checked);
    });
    el.debugOverlayToggle.addEventListener("change", () => {
      callbacks.onDebugOverlay(el.debugOverlayToggle.checked);
    });
  }

  function syncDebugLevel(levelId) {
    if (el.debugSelect && !el.debugBar.hidden) {
      el.debugSelect.value = String(levelId);
    }
  }

  function bindEvents() {
    document.getElementById("btn-start").addEventListener("click", () => callbacks.onPlayStart());
    el.btnContinue.addEventListener("click", () => {
      const id = Number(el.btnContinue.dataset.levelId) || 1;
      callbacks.onStartLevel(id);
    });
    document.getElementById("btn-open-levels").addEventListener("click", () => callbacks.onOpenLevels());
    document.getElementById("btn-open-chars").addEventListener("click", () => callbacks.onOpenCharacters());
    document.getElementById("btn-menu-char-switch").addEventListener("click", () => callbacks.onOpenCharacters());
    document.getElementById("btn-open-achs").addEventListener("click", () => callbacks.onOpenAchievements());
    document.getElementById("btn-open-howto").addEventListener("click", () => callbacks.onOpenHowTo());
    document.getElementById("btn-open-settings").addEventListener("click", () => callbacks.onOpenSettings());

    // Back / close buttons
    document.querySelectorAll("[data-back-menu]").forEach((btn) => {
      btn.addEventListener("click", () => callbacks.onBackFromSubscreen());
    });

    // HUD & Topbar buttons
    el.btnTopFullscreen?.addEventListener("click", () => callbacks.onToggleFullscreen?.());
    el.btnHudFullscreen?.addEventListener("click", () => callbacks.onToggleFullscreen?.());
    document.getElementById("btn-hud-restart").addEventListener("click", () => callbacks.onRestart());
    document.getElementById("btn-hud-pause").addEventListener("click", () => callbacks.onTogglePause());

    // Optional Fullscreen prompt & Rotate hint
    el.btnFsAccept?.addEventListener("click", () => callbacks.onAcceptFullscreen?.());
    el.btnFsDismiss?.addEventListener("click", () => callbacks.onDismissFullscreen?.());
    el.btnRotateDismiss?.addEventListener("click", () => setRotateHintVisible(false));

    // Pause buttons
    document.getElementById("btn-resume").addEventListener("click", () => callbacks.onResume());
    document.getElementById("btn-pause-restart").addEventListener("click", () => callbacks.onRestart());
    document.getElementById("btn-pause-levels").addEventListener("click", () => callbacks.onOpenLevels());
    document.getElementById("btn-pause-chars").addEventListener("click", () => callbacks.onOpenCharacters());
    document.getElementById("btn-pause-settings").addEventListener("click", () => callbacks.onOpenSettings());
    document.getElementById("btn-pause-menu").addEventListener("click", () => callbacks.onReturnMenu());

    // Victory buttons
    el.btnNextLevel.addEventListener("click", () => {
      const id = Number(el.btnNextLevel.dataset.levelId);
      if (id) callbacks.onStartLevel(id);
    });
    document.getElementById("btn-replay-level").addEventListener("click", () => callbacks.onRestart());
    document.getElementById("btn-victory-levels").addEventListener("click", () => callbacks.onOpenLevels());
    document.getElementById("btn-victory-menu").addEventListener("click", () => callbacks.onReturnMenu());

    // Settings inputs
    const pushSettings = () => {
      el.optVolumeVal.textContent = `${el.optVolume.value}%`;
      callbacks.onUpdateSettings({
        sound: el.optSound.checked,
        sfxVolume: Number(el.optVolume.value) / 100,
        reducedMotion: el.optReduced.checked,
        hideRepeatMessages: el.optHideRepeat.checked,
        assistMode: el.optAssist.checked,
        alwaysShowTouch: Boolean(el.optTouchAlways?.checked),
      });
    };
    el.optSound.addEventListener("change", pushSettings);
    el.optVolume.addEventListener("input", pushSettings);
    el.optReduced.addEventListener("change", pushSettings);
    el.optHideRepeat.addEventListener("change", pushSettings);
    el.optAssist.addEventListener("change", pushSettings);
    el.optTouchAlways?.addEventListener("change", pushSettings);

    el.btnResetProgress.addEventListener("click", () => {
      if (!resetArmed) {
        resetArmed = true;
        el.btnResetProgress.textContent = "Click Again to Confirm Reset";
        el.btnResetProgress.classList.add("danger-armed");
        resetTimer = setTimeout(disarmReset, 4000);
      } else {
        disarmReset();
        callbacks.onResetProgress();
      }
    });
  }

  bindEvents();

  function setFullscreenPromptVisible(visible) {
    if (el.fsPrompt) el.fsPrompt.hidden = !visible;
  }

  function setFullscreenState(active) {
    for (const btn of [el.btnHudFullscreen, el.btnTopFullscreen]) {
      if (!btn) continue;
      btn.textContent = active ? "✕" : "⛶";
      btn.title = active ? "Exit Fullscreen" : "Enter Fullscreen Landscape";
    }
  }

  function setRotateHintVisible(visible) {
    if (el.rotateHint) el.rotateHint.hidden = !visible;
  }

  function setForceTouch(enabled) {
    el.root.classList.toggle("force-touch", Boolean(enabled));
  }

  return {
    showScreen,
    renderMenu,
    renderLevelSelect,
    renderCharacterSelect,
    renderSettings,
    renderAchievements,
    updateHud,
    renderPause,
    renderVictory,
    showToast,
    initDebugBar,
    syncDebugLevel,
    setFullscreenPromptVisible,
    setFullscreenState,
    setRotateHintVisible,
    setForceTouch,
  };
}
