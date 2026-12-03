import { FIXED_DT, GAME_ID, MAX_FRAME_DT, VIEWPORT } from "./config.js";
import { ALL_LEVELS, getLevel } from "../levels/index.js";
import { ImposibleEngine } from "./engine.js";
import { ImposibleRenderer, loadArtAssets } from "./renderer.js";
import { loadSave, persistSave, resetProgressSave } from "./save.js";
import { recordDeath, recordLevelCompletion } from "./progression.js";
import { createAudio } from "./audio.js";
import { createInputController } from "./input.js";
import { createUI } from "./ui.js";

async function bootstrap() {
  const canvas = document.getElementById("game-canvas");
  canvas.width = VIEWPORT.width;
  canvas.height = VIEWPORT.height;

  const params = new URLSearchParams(window.location.search);
  const debugMode = params.get("debug") === "1";

  let { save, recovered } = loadSave();
  let screen = "menu"; // menu | levels | characters | playing | pause | victory | settings | achievements | howto
  let returnScreen = "menu";
  let activeDifficulty = save.selectedDifficulty || "easy";
  let showDebugOverlay = debugMode;
  let debugUsedThisRun = false;
  let playRecorded = false;
  let fullscreenPromptDismissed = false;
  const appEl = document.getElementById("imposible-app");

  function isMobileOrTouchViewport() {
    return window.matchMedia("(hover: none) and (pointer: coarse)").matches || window.innerWidth <= 900;
  }

  function isInFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement || appEl.classList.contains("is-immersive"));
  }

  async function enterFullscreen() {
    let lockedLandscape = false;
    try {
      const req = appEl.requestFullscreen || appEl.webkitRequestFullscreen;
      if (req) {
        await req.call(appEl);
        try {
          if (screen.orientation?.lock) {
            await screen.orientation.lock("landscape");
            lockedLandscape = true;
          }
        } catch { /* orientation lock unsupported on some browsers (e.g. iOS Safari) */ }
      } else {
        appEl.classList.add("is-immersive");
      }
    } catch {
      appEl.classList.add("is-immersive");
    }
    ui.setFullscreenState(isInFullscreen());
    ui.setFullscreenPromptVisible(false);
    const isIOSBrowser = /iPhone|iPad|iPod/i.test(navigator.userAgent) && !window.navigator.standalone;
    if ((!lockedLandscape && window.innerHeight > window.innerWidth && isMobileOrTouchViewport()) || isIOSBrowser) {
      ui.setRotateHintVisible(true);
    } else {
      ui.setRotateHintVisible(false);
    }
  }

  async function exitFullscreen() {
    appEl.classList.remove("is-immersive");
    ui.setRotateHintVisible(false);
    try {
      if (screen.orientation?.unlock) screen.orientation.unlock();
    } catch { /* ignore */ }
    try {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if ((document.fullscreenElement || document.webkitFullscreenElement) && exitFn) {
        await exitFn.call(document);
      }
    } catch { /* ignore */ }
    ui.setFullscreenState(isInFullscreen());
  }

  function toggleFullscreen() {
    if (isInFullscreen()) exitFullscreen();
    else enterFullscreen();
  }

  const arcade = window.KAIA_ARCADE?.initGame ? window.KAIA_ARCADE.initGame(GAME_ID) : null;
  const audio = createAudio();
  audio.setSettings(save.settings);

  const assets = await loadArtAssets();
  const renderer = new ImposibleRenderer(canvas, assets);

  const engine = new ImposibleEngine({
    assistMode: save.settings.assistMode,
    reducedMotion: save.settings.reducedMotion,
    onEvent: handleEngineEvent,
  });

  const input = createInputController({
    onUserGesture: () => audio.unlock(),
    onRestart: () => {
      if (screen === "playing" || screen === "pause" || screen === "victory") {
        restartCurrentLevel();
      }
    },
    onPause: () => {
      if (screen === "playing") {
        openPause();
      } else if (screen === "pause") {
        resumeGame();
      }
    },
  });
  input.bindTouchButtons(document);

  const ui = createUI({
    onPlayStart: () => {
      audio.unlock();
      audio.play("menu");
      startLevel(1);
    },
    onStartLevel: (levelId) => {
      audio.unlock();
      audio.play("menu");
      startLevel(levelId);
    },
    onOpenLevels: () => {
      audio.unlock();
      audio.play("menu");
      returnScreen = screen === "pause" ? "pause" : "menu";
      screen = "levels";
      input.setEnabled(false);
      ui.renderLevelSelect(save, activeDifficulty);
      ui.showScreen("levels");
    },
    onSelectDifficulty: (diffId) => {
      audio.play("menu");
      activeDifficulty = diffId;
      save.selectedDifficulty = diffId;
      persistSave(save);
      ui.renderLevelSelect(save, activeDifficulty);
    },
    onOpenCharacters: () => {
      audio.unlock();
      audio.play("menu");
      returnScreen = screen === "pause" ? "pause" : "menu";
      screen = "characters";
      input.setEnabled(false);
      ui.renderCharacterSelect(save);
      ui.showScreen("characters");
    },
    onSelectCharacter: (charId) => {
      audio.play("checkpoint");
      save.character = charId;
      persistSave(save);
      ui.renderCharacterSelect(save);
      ui.renderMenu(save);
    },
    onOpenSettings: () => {
      audio.unlock();
      audio.play("menu");
      returnScreen = screen === "pause" ? "pause" : "menu";
      screen = "settings";
      input.setEnabled(false);
      ui.renderSettings(save);
      ui.showScreen("settings");
    },
    onUpdateSettings: (nextSettings) => {
      save.settings = { ...save.settings, ...nextSettings };
      audio.setSettings(save.settings);
      engine.assistMode = save.settings.assistMode;
      engine.reducedMotion = save.settings.reducedMotion;
      ui.setForceTouch(save.settings.alwaysShowTouch);
      persistSave(save);
    },
    onToggleFullscreen: () => {
      audio.unlock();
      toggleFullscreen();
    },
    onAcceptFullscreen: () => {
      audio.unlock();
      fullscreenPromptDismissed = true;
      enterFullscreen();
    },
    onDismissFullscreen: () => {
      fullscreenPromptDismissed = true;
      ui.setFullscreenPromptVisible(false);
    },
    onResetProgress: () => {
      audio.play("collapse");
      save = resetProgressSave();
      activeDifficulty = save.selectedDifficulty;
      audio.setSettings(save.settings);
      engine.assistMode = save.settings.assistMode;
      engine.reducedMotion = save.settings.reducedMotion;
      ui.renderSettings(save);
      ui.renderMenu(save);
      ui.showToast("🧹", "Progress Reset", "All local records cleared cleanly.");
    },
    onOpenAchievements: () => {
      audio.unlock();
      audio.play("menu");
      returnScreen = "menu";
      screen = "achievements";
      input.setEnabled(false);
      ui.renderAchievements(save);
      ui.showScreen("achievements");
    },
    onOpenHowTo: () => {
      audio.unlock();
      audio.play("menu");
      returnScreen = "menu";
      screen = "howto";
      input.setEnabled(false);
      ui.showScreen("howto");
    },
    onBackFromSubscreen: () => {
      audio.play("menu");
      if (returnScreen === "pause" && engine.level) {
        screen = "pause";
        ui.renderPause(engine);
        ui.showScreen("pause");
      } else {
        openMenu();

  // Ask mobile users upfront (immediately on load, optional) to enter Fullscreen + Auto-Landscape
  if (!fullscreenPromptDismissed && !isInFullscreen() && isMobileOrTouchViewport()) {
    ui.setFullscreenPromptVisible(true);
  }
      }
    },
    onRestart: () => {
      audio.unlock();
      restartCurrentLevel();
    },
    onTogglePause: () => {
      audio.unlock();
      if (screen === "playing") openPause();
      else if (screen === "pause") resumeGame();
    },
    onResume: () => {
      audio.play("menu");
      resumeGame();
    },
    onReturnMenu: () => {
      audio.play("menu");
      openMenu();

  // Ask mobile users upfront (immediately on load, optional) to enter Fullscreen + Auto-Landscape
  if (!fullscreenPromptDismissed && !isInFullscreen() && isMobileOrTouchViewport()) {
    ui.setFullscreenPromptVisible(true);
  }
    },
    onDebugJumpLevel: (levelId) => {
      if (!debugMode) return;
      startLevel(levelId, { fromDebug: true });
    },
    onDebugInvincible: (enabled) => {
      if (!debugMode) return;
      engine.invincible = Boolean(enabled);
      if (enabled) debugUsedThisRun = true;
    },
    onDebugOverlay: (enabled) => {
      if (!debugMode) return;
      showDebugOverlay = Boolean(enabled);
    },
  });

  if (debugMode) {
    ui.initDebugBar(ALL_LEVELS);
  }

  function handleEngineEvent(eventName, payload) {
    switch (eventName) {
      case "jump":
        audio.play("jump");
        break;
      case "land":
        audio.play("land");
        break;
      case "collapse":
      case "collapseFall":
        audio.play("collapse");
        break;
      case "spike":
        audio.play("spike");
        break;
      case "fallBrick":
        audio.play("fallBrick");
        break;
      case "move":
        audio.play("move");
        break;
      case "spring":
        audio.play("spring");
        break;
      case "fakeStar":
      case "fakeExit":
        audio.play("fakeStar");
        break;
      case "gravity":
        audio.play("move");
        break;
      case "checkpoint":
        audio.play("checkpoint");
        break;
      case "fakeVictory":
        audio.play("fakeVictory");
        break;
      case "fakeVictoryReveal":
        audio.play("spike");
        break;
      case "respawn":
        audio.play("respawn");
        input.clear();
        break;
      case "death": {
        audio.play("death");
        input.clear();
        if (!debugUsedThisRun) {
          const unlocked = recordDeath(save, payload.cause);
          persistSave(save);
          notifyAchievements(unlocked);
        }
        break;
      }
      case "victory": {
        audio.play("victory");
        input.setEnabled(false);
        screen = "victory";
        let result = { isNewRecord: false, nextLevel: null, newAchievements: [], totalCompleted: 0 };
        if (!debugUsedThisRun) {
          result = recordLevelCompletion(save, {
            levelId: payload.levelId,
            deaths: payload.deaths,
            time: payload.time,
            assisted: payload.assisted,
          });
          persistSave(save);
          arcade?.recordScore?.(result.totalCompleted);
          notifyAchievements(result.newAchievements);
        } else {
          ui.showToast("🛠️", "Debug Mode Run", "Progression not saved while debug tools are active.");
        }
        ui.renderVictory(save, engine.level, payload, result);
        ui.showScreen("victory");
        break;
      }
      default:
        break;
    }
  }

  function notifyAchievements(list) {
    if (!list || list.length === 0) return;
    audio.play("achievement");
    for (const a of list) {
      ui.showToast(a.icon, `Achievement: ${a.title}`, a.description);
    }
  }

  function startLevel(levelId, { fromDebug = false } = {}) {
    const levelDef = getLevel(levelId);
    if (!levelDef) return;
    debugUsedThisRun = fromDebug || engine.invincible;
    activeDifficulty = levelDef.difficulty;
    if (!fromDebug) {
      save.lastPlayedLevel = levelDef.id;
      save.selectedDifficulty = levelDef.difficulty;
      persistSave(save);
    }
    if (!playRecorded) {
      playRecorded = true;
      arcade?.recordPlay?.();
    }
    engine.assistMode = save.settings.assistMode;
    engine.reducedMotion = save.settings.reducedMotion;
    engine.loadLevel(levelDef, { resetStats: true });
    screen = "playing";
    input.clear();
    input.setEnabled(true);
    ui.updateHud(engine);
    ui.syncDebugLevel(levelDef.id);
    ui.showScreen("playing");
  }

  function restartCurrentLevel() {
    if (!engine.level) return;
    debugUsedThisRun = engine.invincible;
    engine.restartLevel();
    screen = "playing";
    input.clear();
    input.setEnabled(true);
    ui.updateHud(engine);
    ui.showScreen("playing");
  }

  function openPause() {
    if (screen !== "playing") return;
    screen = "pause";
    input.setEnabled(false);
    ui.renderPause(engine);
    ui.showScreen("pause");
  }

  function resumeGame() {
    if (!engine.level) return;
    screen = "playing";
    input.clear();
    input.setEnabled(true);
    ui.showScreen("playing");
  }

  function openMenu() {
    screen = "menu";
    input.setEnabled(false);
    ui.setFullscreenPromptVisible(false);
    ui.renderMenu(save);
    ui.showScreen("menu");
  }

  document.addEventListener("fullscreenchange", () => {
    ui.setFullscreenState(isInFullscreen());
  });
  document.addEventListener("webkitfullscreenchange", () => {
    ui.setFullscreenState(isInFullscreen());
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > window.innerHeight) {
      ui.setRotateHintVisible(false);
    }
  });
  ui.setForceTouch(save.settings.alwaysShowTouch);
  ui.setFullscreenState(isInFullscreen());

  // Refresh save cleanly if Firebase Cloud Save pulls newer progress
  window.addEventListener("kaia:cloud-save-loaded", () => {
    const reloaded = loadSave();
    save = reloaded.save;
    audio.setSettings(save.settings);
    engine.assistMode = save.settings.assistMode;
    engine.reducedMotion = save.settings.reducedMotion;
    ui.setForceTouch(save.settings.alwaysShowTouch);
    if (screen === "menu") ui.renderMenu(save);
    else if (screen === "levels") ui.renderLevelSelect(save, activeDifficulty);
    else if (screen === "characters") ui.renderCharacterSelect(save);
    else if (screen === "achievements") ui.renderAchievements(save);
  });

  // Auto-pause when tab loses visibility
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && screen === "playing") {
      openPause();
    }
  });

  if (recovered) {
    ui.showToast("⚠️", "Save Recovered", "Corrupted save was backed up and safely reset.");
  }

  // Expose minimal safe diagnostics hook for automated browser testing
  window.__IMPOSIBLE_APP__ = {
    getState: () => ({
      screen,
      levelId: engine.level?.id ?? null,
      engineState: engine.state,
      deathsInLevel: engine.deathsInLevel,
      attemptsInLevel: engine.attemptsInLevel,
      character: save.character,
      unlockedCount: save.unlockedLevels.length,
      player: { x: Math.round(engine.player.x), y: Math.round(engine.player.y) },
    }),
  };

  openMenu();

  // Ask mobile users upfront (immediately on load, optional) to enter Fullscreen + Auto-Landscape
  if (!fullscreenPromptDismissed && !isInFullscreen() && isMobileOrTouchViewport()) {
    ui.setFullscreenPromptVisible(true);
  }

  // Fixed-timestep main loop
  let lastTs = performance.now();
  let accumulator = 0;

  function frame(now) {
    const rawDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    if (rawDt > 0.001) {
      renderer.fps = renderer.fps * 0.9 + (1 / rawDt) * 0.1;
    }

    if (screen === "playing") {
      accumulator += rawDt;
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < 5) {
        const sampled = input.sample();
        engine.step(sampled, FIXED_DT);
        accumulator -= FIXED_DT;
        steps += 1;
        if (screen !== "playing") {
          accumulator = 0;
          break;
        }
      }
      ui.updateHud(engine);
      renderer.renderGame(engine, save.character, {
        debug: showDebugOverlay,
        reducedMotion: save.settings.reducedMotion,
        hideRepeatMessages: save.settings.hideRepeatMessages,
        dt: rawDt,
      });
    } else if (screen === "pause" || screen === "victory") {
      renderer.renderGame(engine, save.character, {
        debug: showDebugOverlay,
        reducedMotion: save.settings.reducedMotion,
        hideRepeatMessages: save.settings.hideRepeatMessages,
        dt: 0,
      });
    } else {
      renderer.renderMenuPreview(rawDt, save.character, save.settings.reducedMotion);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap();
