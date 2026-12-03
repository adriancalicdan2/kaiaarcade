import test from "node:test";
import assert from "node:assert/strict";
import { FIXED_DT, PHYSICS } from "../js/config.js";
import { ImposibleEngine } from "../js/engine.js";
import { ALL_LEVELS, validateLevelDefinitions } from "../levels/index.js";
import { createInitialSave, loadSave, normalizeSave, persistSave, SAVE_KEY } from "../js/save.js";
import { isLevelUnlocked, recordDeath, recordLevelCompletion, getCategoryProgress } from "../js/progression.js";
import { ACHIEVEMENTS, getTotalCompletedCount } from "../js/achievements.js";

const NONE = { left: false, right: false, jump: false, jumpPressed: false };

function stepN(engine, frames, input = NONE) {
  for (let i = 0; i < frames; i++) {
    const stepInput = i === 0 ? input : { ...input, jumpPressed: false };
    engine.step(stepInput, FIXED_DT);
  }
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

function sandboxLevel(overrides = {}) {
  return {
    id: 99,
    name: "Sandbox",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 60, y: 400 },
    exit: { x: 860, y: 392, w: 36, h: 48 },
    platforms: [{ x: 0, y: 440, w: 960, h: 100 }],
    hazards: [],
    checkpoints: [],
    traps: [],
    ...overrides,
  };
}

test("all 40 level definitions pass schema validation and have distinct ids & names", () => {
  assert.equal(ALL_LEVELS.length, 40);
  const errors = validateLevelDefinitions();
  assert.deepEqual(errors, []);

  const names = new Set(ALL_LEVELS.map((l) => l.name));
  assert.equal(names.size, 40);
});

test("player physics: horizontal movement, variable jump height, coyote time, and jump buffer", () => {
  const engine = new ImposibleEngine();
  engine.loadLevel(sandboxLevel());
  stepN(engine, 5, NONE);
  assert.equal(engine.player.grounded, true);

  // Move right
  const x0 = engine.player.x;
  stepN(engine, 20, { left: false, right: true, jump: false, jumpPressed: false });
  assert.ok(engine.player.x > x0 + 40, "player should move right smoothly");

  // Full jump vs short-hop variable jump height
  const engFull = new ImposibleEngine();
  engFull.loadLevel(sandboxLevel());
  stepN(engFull, 5);
  let minYFull = engFull.player.y;
  for (let i = 0; i < 35; i++) {
    engFull.step({ left: false, right: false, jump: true, jumpPressed: i === 0 }, FIXED_DT);
    minYFull = Math.min(minYFull, engFull.player.y);
  }

  const engShort = new ImposibleEngine();
  engShort.loadLevel(sandboxLevel());
  stepN(engShort, 5);
  let minYShort = engShort.player.y;
  for (let i = 0; i < 35; i++) {
    engShort.step({ left: false, right: false, jump: i < 3, jumpPressed: i === 0 }, FIXED_DT);
    minYShort = Math.min(minYShort, engShort.player.y);
  }
  assert.ok(minYFull < minYShort - 20, "holding jump should reach noticeably higher than tapping jump");

  // Coyote time: step off ledge then jump within 4 frames
  const engCoyote = new ImposibleEngine();
  engCoyote.loadLevel(sandboxLevel({
    spawn: { x: 185, y: 400 },
    platforms: [{ x: 0, y: 440, w: 200, h: 100 }],
  }));
  stepN(engCoyote, 4);
  stepN(engCoyote, 8, { left: false, right: true, jump: false, jumpPressed: false });
  assert.equal(engCoyote.player.grounded, false);
  assert.ok(engCoyote.player.coyoteTimer > 0, "coyote timer should be active right after leaving ledge");
  engCoyote.step({ left: false, right: true, jump: true, jumpPressed: true }, FIXED_DT);
  assert.ok(engCoyote.player.vy < -400, "coyote jump should launch upward");

  // Jump buffer: press jump 3 frames before touching ground
  const engBuf = new ImposibleEngine();
  engBuf.loadLevel(sandboxLevel({ spawn: { x: 60, y: 380 } }));
  engBuf.player.vy = 200;
  engBuf.step({ left: false, right: false, jump: true, jumpPressed: true }, FIXED_DT);
  stepN(engBuf, 10, { left: false, right: false, jump: true, jumpPressed: false });
  assert.ok(engBuf.player.vy < -200, "buffered jump should execute on touchdown");
});

test("traps: collapse_floor, hidden_spike, revenge_spike, falling_brick, moving_platform carry", () => {
  // 1. Collapse floor
  const eng1 = new ImposibleEngine();
  eng1.loadLevel(sandboxLevel({
    spawn: { x: 120, y: 400 },
    platforms: [],
    traps: [{ id: "cf", type: "collapse_floor", x: 100, y: 440, w: 96, h: 28, delay: 0.15, trigger: { type: "touch_platform" } }],
  }));
  stepN(eng1, 4);
  assert.equal(eng1.traps[0].state, "triggered");
  stepN(eng1, 14);
  assert.equal(eng1.traps[0].solid, false);

  // 2. Hidden spike + death & rapid respawn
  const eng2 = new ImposibleEngine();
  eng2.loadLevel(sandboxLevel({
    spawn: { x: 60, y: 400 },
    traps: [{ id: "hs", type: "hidden_spike", x: 110, y: 418, w: 32, h: 22, dir: "up", delay: 0, trigger: { type: "cross_x", x: 95 } }],
  }));
  stepN(eng2, 40, { left: false, right: true, jump: false, jumpPressed: false });
  assert.equal(eng2.deathsInLevel, 1);
  assert.equal(eng2.state, "dead");
  stepN(eng2, Math.ceil(PHYSICS.respawnDelay / FIXED_DT) + 4);
  assert.equal(eng2.state, "playing");
  assert.equal(eng2.attemptsInLevel, 2);

  // 3. Revenge spike movement
  const eng3 = new ImposibleEngine();
  eng3.loadLevel(sandboxLevel({
    traps: [{ id: "rs", type: "revenge_spike", x: 150, y: 418, w: 28, h: 22, tx: 300, ty: 418, speed: 180, trigger: { type: "cross_x", x: 80 } }],
  }));
  stepN(eng3, 25, { left: false, right: true, jump: false, jumpPressed: false });
  assert.ok(eng3.traps[0].x > 150, "revenge spike should slide toward target");

  // 4. Falling brick
  const eng4 = new ImposibleEngine();
  eng4.loadLevel(sandboxLevel({
    traps: [{ id: "fb", type: "falling_brick", x: 180, y: 120, w: 48, h: 32, delay: 0.05, trigger: { type: "cross_x", x: 80 } }],
  }));
  stepN(eng4, 30, { left: false, right: true, jump: false, jumpPressed: false });
  assert.ok(eng4.traps[0].y > 140, "falling brick should descend after trigger");

  // 5. Moving platform carries player smoothly
  const eng5 = new ImposibleEngine();
  eng5.loadLevel(sandboxLevel({
    spawn: { x: 130, y: 360 },
    platforms: [],
    traps: [{
      id: "mp",
      type: "moving_platform",
      x: 100,
      y: 400,
      w: 96,
      h: 24,
      autoActive: true,
      mode: "patrol",
      speed: 120,
      path: [{ x: 100, y: 400 }, { x: 260, y: 400 }],
    }],
  }));
  stepN(eng5, 45, NONE);
  assert.ok(eng5.player.x > 170, "standing on a moving platform should carry the player horizontally");
});

test("traps: betrayal_spring, fake_star, moving_exit, fake_exit, reverse_controls, gravity_switch, fake_victory, chain cycle protection", () => {
  // Betrayal spring
  const engSpring = new ImposibleEngine();
  engSpring.loadLevel(sandboxLevel({
    spawn: { x: 100, y: 400 },
    traps: [{ id: "sp", type: "betrayal_spring", x: 100, y: 422, w: 32, h: 18, launchVy: -700, launchVx: -180 }],
  }));
  stepN(engSpring, 3);
  assert.ok(engSpring.player.vy < -500 && engSpring.player.vx < -100, "betrayal spring should launch player unexpectedly");

  // Fake star triggers chain safely even with cyclic chain reference
  const engStar = new ImposibleEngine();
  engStar.loadLevel(sandboxLevel({
    spawn: { x: 100, y: 400 },
    traps: [
      { id: "fs", type: "fake_star", x: 100, y: 404, w: 26, h: 26, chain: ["c1"] },
      { id: "c1", type: "chain", chain: ["c2"] },
      { id: "c2", type: "chain", chain: ["c1", "hs"] },
      { id: "hs", type: "hidden_spike", x: 300, y: 418, w: 32, h: 22, delay: 0 },
    ],
  }));
  stepN(engStar, 3);
  assert.equal(engStar.traps[0].collected, true);
  assert.equal(engStar.traps[3].state, "active");

  // Moving exit relocates when player nears exit
  const engExit = new ImposibleEngine();
  engExit.loadLevel(sandboxLevel({
    spawn: { x: 750, y: 400 },
    exit: { x: 820, y: 392, w: 36, h: 48 },
    traps: [{
      id: "me",
      type: "moving_exit",
      speed: 400,
      waypoints: [{ x: 400, y: 392 }],
      trigger: { type: "near_exit", radius: 90 },
    }],
  }));
  stepN(engExit, 75, { left: false, right: true, jump: false, jumpPressed: false });
  assert.equal(engExit.exit.x, 400);
  assert.equal(engExit.state, "playing");

  // Reverse controls flips input direction
  const engRev = new ImposibleEngine();
  engRev.loadLevel(sandboxLevel({
    spawn: { x: 200, y: 400 },
    traps: [{ id: "rev", type: "reverse_controls", x: 160, y: 360, w: 120, h: 80 }],
  }));
  const startX = engRev.player.x;
  stepN(engRev, 15, { left: false, right: true, jump: false, jumpPressed: false });
  assert.ok(engRev.player.x < startX - 10, "holding right in reverse zone should move left");

  // Gravity switch inverts gravityDir
  const engGrav = new ImposibleEngine();
  engGrav.loadLevel(sandboxLevel({
    spawn: { x: 100, y: 400 },
    platforms: [
      { x: 0, y: 440, w: 960, h: 100 },
      { x: 0, y: 0, w: 960, h: 40 },
    ],
    traps: [{ id: "gz", type: "gravity_switch", x: 96, y: 380, w: 40, h: 60, gravityDir: -1 }],
  }));
  stepN(engGrav, 40);
  assert.equal(engGrav.player.gravityDir, -1);
  assert.ok(engGrav.player.y < 250, "inverted gravity should pull player upward toward ceiling");

  // Fake victory pauses then resumes gameplay and reveals real exit
  const engFake = new ImposibleEngine();
  engFake.loadLevel(sandboxLevel({
    spawn: { x: 200, y: 400 },
    exit: { x: 600, y: 392, w: 36, h: 48, hidden: true },
    traps: [{ id: "fv", type: "fake_victory", x: 200, y: 392, w: 36, h: 48, pauseDuration: 0.25, revealRealExit: true }],
  }));
  stepN(engFake, 3);
  assert.equal(engFake.state, "fake_victory");
  assert.equal(engFake.exit.hidden, false);
  stepN(engFake, 20);
  assert.equal(engFake.state, "playing");
});

test("checkpoints, full restart, and duplicate victory prevention", () => {
  let victoryEvents = 0;
  const engine = new ImposibleEngine({
    onEvent: (name) => {
      if (name === "victory") victoryEvents += 1;
    },
  });
  engine.loadLevel(sandboxLevel({
    spawn: { x: 40, y: 400 },
    exit: { x: 420, y: 392, w: 36, h: 48 },
    checkpoints: [{ id: "cp1", x: 200, y: 396, w: 28, h: 44 }],
  }));

  // Reach checkpoint
  stepN(engine, 55, { left: false, right: true, jump: false, jumpPressed: false });
  assert.equal(engine.activeCheckpoint?.id, "cp1");

  // Die and verify respawn at checkpoint
  engine.killPlayer("spike");
  stepN(engine, Math.ceil(PHYSICS.respawnDelay / FIXED_DT) + 3);
  assert.ok(Math.abs(engine.player.x - 200) < 5, "respawn should place player at active checkpoint");

  // Manual restart returns to initial spawn & clears checkpoint
  engine.restartLevel();
  assert.equal(engine.activeCheckpoint, null);
  assert.equal(engine.player.x, 40);

  // Reach exit and ensure victory fires exactly once
  stepN(engine, 130, { left: false, right: true, jump: false, jumpPressed: false });
  assert.equal(engine.state, "won");
  stepN(engine, 20, NONE);
  assert.equal(victoryEvents, 1, "victory event must never fire more than once per clear");
});

test("save persistence, corruption recovery, sequential unlocking, assisted tracking, and achievements", () => {
  const storage = makeMemoryStorage();

  // Corrupt JSON recovery
  storage.setItem(SAVE_KEY, "{not valid json!!!");
  const loaded = loadSave(storage);
  assert.equal(loaded.recovered, true);
  assert.equal(storage.getItem(`${SAVE_KEY}.corrupt-backup`), "{not valid json!!!");
  assert.deepEqual(loaded.save.unlockedLevels, [1, 11, 21, 31]);

  // Initial unlocked check
  const save = createInitialSave();
  assert.equal(isLevelUnlocked(save, 1), true);
  assert.equal(isLevelUnlocked(save, 2), false);
  assert.equal(isLevelUnlocked(save, 11), true);
  assert.equal(isLevelUnlocked(save, 21), true);
  assert.equal(isLevelUnlocked(save, 31), true);

  // Death achievements
  const a1 = recordDeath(save, "pit");
  const ids1 = a1.map((a) => a.id);
  assert.ok(ids1.includes("first-surprise"));
  assert.ok(ids1.includes("trust-issues"));

  // Level completion unlocks next level in category & zero-regrets
  const res1 = recordLevelCompletion(save, { levelId: 1, deaths: 0, time: 6.5, assisted: false });
  assert.equal(isLevelUnlocked(save, 2), true);
  assert.ok(res1.newAchievements.some((a) => a.id === "zero-regrets"));

  // Assisted clear tracked separately from unassisted clears
  recordLevelCompletion(save, { levelId: 2, deaths: 3, time: 11.2, assisted: true });
  assert.equal(save.completedLevels["2"], undefined);
  assert.ok(save.assistedCompletedLevels["2"]);
  assert.equal(getCategoryProgress(save, "easy").completed, 2);

  // Persist & reload cleanly
  persistSave(save, storage);
  const reloaded = loadSave(storage);
  assert.equal(reloaded.recovered, false);
  assert.equal(getTotalCompletedCount(reloaded.save), 2);
  assert.equal(ACHIEVEMENTS.length, 10);

  // Normalize handles invalid data gracefully
  const cleaned = normalizeSave({ character: "Invalid", unlockedLevels: [-5, 999, 5], totalDeaths: -10 });
  assert.equal(cleaned.character, "Angela");
  assert.ok(cleaned.unlockedLevels.includes(5));
  assert.equal(cleaned.totalDeaths, 0);
});

test("camera scrolls smoothly on wide levels and keeps finite shake offsets", () => {
  const lvl10 = ALL_LEVELS.find((l) => l.id === 10);
  const engine = new ImposibleEngine();
  engine.loadLevel(lvl10);
  assert.equal(engine.camera.x, 0);
  assert.equal(Number.isFinite(engine.camera.offsetX), true);
  assert.equal(Number.isFinite(engine.camera.offsetY), true);

  // Move player deep into the wide level
  engine.player.x = 1000;
  for (let i = 0; i < 40; i++) {
    engine.step(NONE, FIXED_DT);
  }
  assert.ok(engine.camera.x > 250, "camera.x should scroll right to follow player on wide levels");
  assert.ok(engine.camera.x <= lvl10.world.width - 960, "camera.x must stay clamped within world bounds");
});

test("no level spawn or checkpoint causes an unfair auto-death while standing idle", () => {
  for (const lvl of ALL_LEVELS) {
    // 1. Check initial spawn safety (45 frames idle = 0.75s)
    const eng = new ImposibleEngine();
    eng.loadLevel(lvl);
    stepN(eng, 45, NONE);
    assert.equal(
      eng.deathsInLevel,
      0,
      `Level ${lvl.id} (${lvl.name}) caused an unfair auto-death at initial spawn! (cause=${eng.lastDeathCause})`,
    );

    // 2. Check every checkpoint respawn safety (45 frames idle = 0.75s)
    for (const cp of lvl.checkpoints || []) {
      const cpEng = new ImposibleEngine();
      cpEng.loadLevel(lvl);
      cpEng.activeCheckpoint = {
        id: cp.id,
        spawnX: cp.spawnX ?? cp.x,
        spawnY: cp.spawnY ?? (cp.y + (cp.h ?? 44) - PHYSICS.playerHeight),
        gravityDir: cp.gravityDir ?? 1,
        preserveTraps: cp.preserveTraps || [],
        revealExit: true,
      };
      cpEng.respawnAtCheckpoint();
      stepN(cpEng, 45, NONE);
      assert.equal(
        cpEng.deathsInLevel,
        0,
        `Level ${lvl.id} (${lvl.name}) checkpoint ${cp.id} caused an unfair auto-death on respawn! (cause=${cpEng.lastDeathCause})`,
      );
    }
  }
});
