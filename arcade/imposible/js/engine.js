import { FIXED_DT, PHYSICS, VIEWPORT, pickTrollMessage } from "./config.js";
import { aabbOverlap } from "./collision.js";
import { createPlayer, resetPlayer, stepPlayer } from "./player.js";
import { instantiateTraps, updateTraps, checkHazardCollision, triggerTrap } from "./traps.js";
import { createCamera, resetCamera, triggerShake, updateCamera } from "./camera.js";
import { createParticleSystem } from "./particles.js";

export class ImposibleEngine {
  constructor(options = {}) {
    this.onEvent = options.onEvent || (() => {});
    this.assistMode = Boolean(options.assistMode);
    this.reducedMotion = Boolean(options.reducedMotion);
    this.invincible = false; // Debug-only flag
    this.level = null;
    this.platforms = [];
    this.hazards = [];
    this.traps = [];
    this.trapMap = new Map();
    this.checkpoints = [];
    this.activeCheckpoint = null;
    this.exit = { x: 0, y: 0, w: 36, h: 48, hidden: false };
    this.player = createPlayer(0, 0);
    this.camera = createCamera();
    this.particles = createParticleSystem();

    this.state = "idle"; // idle | playing | fake_victory | dead | won | paused
    this.levelTime = 0;
    this.elapsedTime = 0;
    this.respawnTimer = 0;
    this.fakeVictoryTimer = 0;
    this.fakeVictoryBanner = "";
    this.fakeVictorySub = "";
    this.deathsInLevel = 0;
    this.attemptsInLevel = 1;
    this.lastDefeatMessage = "";
    this.lastDeathCause = "";
    this.floatingText = null;
    this.commitCompleteFired = false;
  }

  loadLevel(levelDef, { resetStats = true } = {}) {
    this.level = levelDef;
    this.worldWidth = levelDef.world?.width ?? VIEWPORT.width;
    this.worldHeight = levelDef.world?.height ?? VIEWPORT.height;
    this.activeCheckpoint = null;

    if (resetStats) {
      this.deathsInLevel = 0;
      this.attemptsInLevel = 1;
      this.elapsedTime = 0;
    }

    this.commitCompleteFired = false;
    this.lastDefeatMessage = "";
    this.lastDeathCause = "";
    this.floatingText = null;
    this.fakeVictoryTimer = 0;
    this.fakeVictoryBanner = "";
    this.fakeVictorySub = "";

    this._buildRuntimeEntities();
    resetPlayer(this.player, levelDef.spawn.x, levelDef.spawn.y, levelDef.initialGravity ?? 1);
    resetCamera(this.camera, this.player.x, this.player.y, this.worldWidth, this.worldHeight);
    this.particles.clear();
    this.levelTime = 0;
    this.state = "playing";
  }

  _buildRuntimeEntities() {
    const def = this.level;
    this.platforms = (def.platforms || []).map((p, i) => ({
      id: p.id || `plat-${i}`,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      solid: p.solid !== false,
      oneWay: Boolean(p.oneWay),
      style: p.style || "brick",
    }));

    this.hazards = (def.hazards || []).map((h, i) => ({
      id: h.id || `haz-${i}`,
      x: h.x,
      y: h.y,
      w: h.w,
      h: h.h,
      dir: h.dir || "up",
      cause: h.cause || "spike",
      disabled: false,
    }));

    this.traps = instantiateTraps(def);
    this.trapMap = new Map(this.traps.map((t) => [t.id, t]));

    this.checkpoints = (def.checkpoints || []).map((cp, i) => ({
      id: cp.id || `cp-${i + 1}`,
      x: cp.x,
      y: cp.y,
      w: cp.w ?? 28,
      h: cp.h ?? 44,
      spawnX: cp.spawnX ?? cp.x,
      spawnY: cp.spawnY ?? (cp.y + (cp.h ?? 44) - PHYSICS.playerHeight),
      gravityDir: cp.gravityDir ?? 1,
      preserveTraps: Array.isArray(cp.preserveTraps) ? cp.preserveTraps : [],
      activated: this.activeCheckpoint?.id === (cp.id || `cp-${i + 1}`),
    }));

    this.exit = {
      x: def.exit.x,
      y: def.exit.y,
      w: def.exit.w ?? 36,
      h: def.exit.h ?? 48,
      hidden: Boolean(def.exit.hidden),
    };
  }

  restartLevel() {
    if (!this.level) return;
    this.attemptsInLevel += 1;
    this.loadLevel(this.level, { resetStats: false });
    this.onEvent("respawn", { fullRestart: true });
  }

  respawnAtCheckpoint() {
    if (!this.level) return;
    this.attemptsInLevel += 1;
    this._buildRuntimeEntities();

    const cp = this.activeCheckpoint;
    if (cp) {
      resetPlayer(this.player, cp.spawnX, cp.spawnY, cp.gravityDir ?? 1);
      // Restore checkpoint flags and any intentionally preserved traps (e.g. already-open paths)
      for (const item of this.checkpoints) {
        if (item.id === cp.id) item.activated = true;
      }
      for (const tid of cp.preserveTraps) {
        const trap = this.trapMap.get(tid);
        if (trap) triggerTrap(trap, this._trapContext());
      }
      if (cp.revealExit) this.exit.hidden = false;
    } else {
      resetPlayer(this.player, this.level.spawn.x, this.level.spawn.y, this.level.initialGravity ?? 1);
    }

    resetCamera(this.camera, this.player.x, this.player.y, this.worldWidth, this.worldHeight);
    this.particles.clear();
    this.levelTime = 0;
    this.fakeVictoryTimer = 0;
    this.state = "playing";
    this.onEvent("respawn", { fullRestart: false, checkpoint: cp?.id || null });
  }

  _trapContext() {
    return {
      levelTime: this.levelTime,
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight,
      exit: this.exit,
      trapMap: this.trapMap,
      assistMode: this.assistMode,
      activeCheckpointId: this.activeCheckpoint?.id || null,
      emit: (eventName, trap) => this._handleTrapEvent(eventName, trap),
      killPlayer: (cause, source) => this.killPlayer(cause, source),
      triggerFakeVictory: (trap) => this._startFakeVictory(trap),
    };
  }

  _handleTrapEvent(eventName, trap) {
    if (eventName === "collapseFall") {
      this.particles.burstBricks(trap.x + trap.w * 0.5, trap.y + trap.h * 0.5);
      triggerShake(this.camera, 3, 0.14, this.reducedMotion);
    } else if (eventName === "spike") {
      this.particles.burstTrap(trap.x + trap.w * 0.5, trap.y + trap.h * 0.5, "#ff5e9c");
    } else if (eventName === "spring") {
      this.particles.burstTrap(trap.x + trap.w * 0.5, trap.y, "#ff79b0");
    } else if (eventName === "fakeStar") {
      this.particles.burstTrap(trap.x + trap.w * 0.5, trap.y + trap.h * 0.5, "#ffdf69");
      this.showFloatingText(trap.message || "TRAP STAR!", trap.x + trap.w * 0.5, trap.y - 12);
    } else if (eventName === "fakeExit") {
      this.particles.burstTrap(trap.x + trap.w * 0.5, trap.y + trap.h * 0.5, "#ff79b0");
      this.showFloatingText(trap.message || "NOPE!", trap.x + trap.w * 0.5, trap.y - 12);
      if (trap.revealRealExit) this.exit.hidden = false;
    } else if (eventName === "gravity") {
      this.particles.burstTrap(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5, "#8fd3ff");
      this.showFloatingText(this.player.gravityDir === -1 ? "GRAVITY FLIP!" : "GRAVITY NORMAL!", this.player.x + 12, this.player.y - 14);
    }
    this.onEvent(eventName, trap);
  }

  _startFakeVictory(trap) {
    this.state = "fake_victory";
    this.fakeVictoryTimer = trap.pauseDuration ?? 1.25;
    this.fakeVictoryBanner = trap.banner || "LEVEL COMPLETE!";
    this.fakeVictorySub = trap.sub || "Wait a second...";
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.pose = "victory";
    this.particles.burstConfetti(this.player.x + this.player.w * 0.5, this.player.y);
    if (trap.revealRealExit !== false) {
      this.exit.hidden = false;
    }
    this.onEvent("fakeVictory", trap);
  }

  showFloatingText(text, x, y, duration = 1.0) {
    this.floatingText = { text, x, y, timer: duration, maxTimer: duration };
  }

  killPlayer(cause = "generic", source = null) {
    if (this.invincible) return;
    if (!this.player.alive || this.state !== "playing") return;

    // Infer richer contextual cause
    let finalCause = cause;
    if (cause === "pit") {
      const collapsedNear = this.traps.some(
        (t) => t.type === "collapse_floor" && (t.state === "active" || t.state === "completed"),
      );
      if (this.player.lastSpringTimer > 0) finalCause = "spring";
      else if (collapsedNear) finalCause = "pit";
    }

    this.player.alive = false;
    this.player.pose = "dead";
    this.player.controlsReversed = false;
    this.player.reverseTimer = 0;
    this.player.deathCause = finalCause;
    this.state = "dead";
    this.deathsInLevel += 1;
    this.respawnTimer = PHYSICS.respawnDelay;
    this.lastDeathCause = finalCause;
    this.lastDefeatMessage = pickTrollMessage(finalCause, this.deathsInLevel + (this.level?.id || 0));

    this.particles.burstDeath(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5);
    triggerShake(this.camera, 6, 0.25, this.reducedMotion);
    this.onEvent("death", {
      cause: finalCause,
      message: this.lastDefeatMessage,
      deathsInLevel: this.deathsInLevel,
      source,
    });
  }

  step(input, dt = FIXED_DT) {
    if (!this.level || this.state === "paused" || this.state === "idle") return;

    this.particles.update(dt);
    if (this.floatingText) {
      this.floatingText.timer -= dt;
      this.floatingText.y -= 24 * dt;
      if (this.floatingText.timer <= 0) this.floatingText = null;
    }

    if (this.state === "fake_victory") {
      this.fakeVictoryTimer -= dt;
      this.player.animTimer += dt;
      if (this.fakeVictoryTimer <= 0) {
        this.state = "playing";
        this.player.surpriseTimer = 0.5;
        this.showFloatingText("JUST KIDDING!!", this.player.x + 12, this.player.y - 20, 1.3);
        triggerShake(this.camera, 7, 0.3, this.reducedMotion);
        this.onEvent("fakeVictoryReveal", {});
      }
      updateCamera(this.camera, this.player, dt, this.reducedMotion);
      return;
    }

    if (this.state === "dead") {
      this.respawnTimer -= dt;
      this.player.animTimer += dt;
      updateCamera(this.camera, this.player, dt, this.reducedMotion);
      if (this.respawnTimer <= 0) {
        this.respawnAtCheckpoint();
      }
      return;
    }

    if (this.state === "won") {
      this.player.animTimer += dt;
      updateCamera(this.camera, this.player, dt, this.reducedMotion);
      return;
    }

    this.levelTime += dt;
    this.elapsedTime += dt;

    // 1. Update traps & moving solids
    const trapCtx = this._trapContext();
    updateTraps(this.traps, this.player, trapCtx, dt);
    if (this.state !== "playing") return;

    // 2. Build active solid list
    const solids = [];
    for (let i = 0; i < this.platforms.length; i++) {
      if (this.platforms[i].solid) solids.push(this.platforms[i]);
    }
    for (let i = 0; i < this.traps.length; i++) {
      if (this.traps[i].solid) solids.push(this.traps[i]);
    }

    // 3. Step player movement & collision
    const { crushed } = stepPlayer(this.player, input, solids, dt);

    // Clamp left/right world boundaries
    if (this.player.x < 0) {
      this.player.x = 0;
      this.player.vx = 0;
    } else if (this.player.x + this.player.w > this.worldWidth) {
      this.player.x = this.worldWidth - this.player.w;
      this.player.vx = 0;
    }

    if (this.player.jumpedThisStep) {
      this.particles.burstDust(this.player.x + this.player.w * 0.5, this.player.gravityDir === 1 ? this.player.y + this.player.h : this.player.y);
      this.onEvent("jump", {});
    }
    if (this.player.landedThisStep) {
      this.particles.burstDust(this.player.x + this.player.w * 0.5, this.player.gravityDir === 1 ? this.player.y + this.player.h : this.player.y);
      this.onEvent("land", {});
    }

    if (crushed) {
      this.killPlayer("wall", null);
      return;
    }

    // 4. Out-of-bounds pit/ceiling death
    if (this.player.y > this.worldHeight + 48 || this.player.y + this.player.h < -80) {
      this.killPlayer(this.player.gravityDir === -1 ? "gravity" : "pit", null);
      return;
    }

    // 5. Check hazards & lethal traps
    const hazCheck = checkHazardCollision(this.player, this.hazards, this.traps);
    if (hazCheck.hit) {
      this.killPlayer(hazCheck.cause, hazCheck.source);
      return;
    }

    // 6. Checkpoints
    for (let i = 0; i < this.checkpoints.length; i++) {
      const cp = this.checkpoints[i];
      if (!cp.activated && aabbOverlap(this.player, cp)) {
        cp.activated = true;
        this.activeCheckpoint = {
          id: cp.id,
          spawnX: cp.spawnX,
          spawnY: cp.spawnY,
          gravityDir: cp.gravityDir,
          preserveTraps: cp.preserveTraps,
          revealExit: !this.exit.hidden,
        };
        this.particles.burstTrap(cp.x + cp.w * 0.5, cp.y + 8, "#6ee2a8");
        this.showFloatingText("CHECKPOINT!", cp.x + cp.w * 0.5, cp.y - 12);
        this.onEvent("checkpoint", cp);
      }
    }

    // 7. Re-evaluate traps that trigger on jump or near_exit right before exit touch
    for (let i = 0; i < this.traps.length; i++) {
      const t = this.traps[i];
      if (t.state === "armed" && t.trigger && (t.trigger.type === "near_exit" || t.trigger.type === "jump_in_region")) {
        if (t.trigger.type === "near_exit") {
          const dist = Math.hypot(
            (this.player.x + this.player.w * 0.5) - (this.exit.x + this.exit.w * 0.5),
            (this.player.y + this.player.h * 0.5) - (this.exit.y + this.exit.h * 0.5),
          );
          if (dist <= (t.trigger.radius ?? 96)) {
            triggerTrap(t, trapCtx);
          }
        }
      }
    }

    // 8. Check legitimate exit victory (only if exit isn't hidden and isn't currently escaping!)
    const exitEscaping = this.traps.some((t) => t.type === "moving_exit" && t.state === "active");
    if (!this.exit.hidden && !exitEscaping && aabbOverlap(this.player, this.exit)) {
      this._commitVictory();
      return;
    }

    updateCamera(this.camera, this.player, dt, this.reducedMotion);
  }

  _commitVictory() {
    if (this.commitCompleteFired) return;
    this.commitCompleteFired = true;
    this.state = "won";
    this.player.won = true;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.controlsReversed = false;
    this.player.reverseTimer = 0;
    this.player.pose = "victory";
    this.particles.burstConfetti(this.exit.x + this.exit.w * 0.5, this.exit.y + 10);
    this.onEvent("victory", {
      levelId: this.level.id,
      difficulty: this.level.difficulty,
      deaths: this.deathsInLevel,
      attempts: this.attemptsInLevel,
      time: Math.round(this.elapsedTime * 100) / 100,
      assisted: this.assistMode,
    });
  }
}
