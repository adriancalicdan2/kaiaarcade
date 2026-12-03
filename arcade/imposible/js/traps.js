import { PHYSICS } from "./config.js";
import { aabbOverlap, insetBox } from "./collision.js";

/**
 * Create a clean runtime copy of all traps defined in a level.
 */
export function instantiateTraps(levelDef) {
  const defs = Array.isArray(levelDef.traps) ? levelDef.traps : [];
  return defs.map((def, idx) => {
    const id = def.id || `trap-${idx + 1}`;
    const base = {
      ...def,
      id,
      x: def.x ?? 0,
      y: def.y ?? 0,
      w: def.w ?? 32,
      h: def.h ?? 32,
      originX: def.x ?? 0,
      originY: def.y ?? 0,
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
      state: def.autoActive ? "active" : "armed",
      timer: 0,
      delay: def.delay ?? 0,
      solid: isInitiallySolid(def),
      oneWay: Boolean(def.oneWay),
      lethal: isInitiallyLethal(def),
      visible: def.type === "invisible_platform" ? false : def.initiallyHidden ? false : true,
      revealed: def.type !== "invisible_platform",
      extended: def.type === "hidden_spike" ? (def.autoActive ? 1 : 0) : 1,
      waypointIndex: 0,
      moveDir: 1,
      collected: false,
      triggeredCount: 0,
      shakeOffset: 0,
      bounceAnim: 0,
      chainFired: false,
    };
    return base;
  });
}

function isInitiallySolid(def) {
  if (def.solid === false) return false;
  return (
    def.type === "collapse_floor" ||
    def.type === "falling_brick" ||
    def.type === "moving_platform" ||
    def.type === "moving_wall" ||
    def.type === "invisible_platform" ||
    def.type === "appear_platform" && def.autoActive
  );
}

function isInitiallyLethal(def) {
  if (def.type === "revenge_spike") return !def.initiallyHidden;
  if (def.type === "hidden_spike") return Boolean(def.autoActive);
  if (def.type === "delayed_hazard") return Boolean(def.autoActive);
  return false;
}

/**
 * Evaluate whether a trap's trigger condition is satisfied on this tick.
 */
function checkTrigger(trap, player, ctx) {
  const trig = trap.trigger;
  if (!trig) return false;

  if (trig.type === "region") {
    return aabbOverlap(player, trig.rect);
  }
  if (trig.type === "touch_platform") {
    const targetId = trig.platformId || trap.id;
    return player.grounded && player.standingOn && player.standingOn.id === targetId;
  }
  if (trig.type === "jump_in_region") {
    return player.jumpedThisStep && aabbOverlap(player, trig.rect);
  }
  if (trig.type === "cross_x") {
    const dir = trig.dir || "right";
    const px = player.x + player.w * 0.5;
    if (trig.minY !== undefined && player.y + player.h < trig.minY) return false;
    if (trig.maxY !== undefined && player.y > trig.maxY) return false;
    return dir === "right" ? px >= trig.x : px <= trig.x;
  }
  if (trig.type === "near_exit") {
    const exit = ctx.exit;
    const dist = Math.hypot(
      (player.x + player.w * 0.5) - (exit.x + exit.w * 0.5),
      (player.y + player.h * 0.5) - (exit.y + exit.h * 0.5),
    );
    return dist <= (trig.radius ?? 96);
  }
  if (trig.type === "collect_star") {
    const star = ctx.trapMap.get(trig.starId);
    return Boolean(star && star.collected);
  }
  if (trig.type === "checkpoint") {
    return ctx.activeCheckpointId === trig.checkpointId;
  }
  if (trig.type === "delay") {
    return ctx.levelTime >= (trig.after ?? 1.0);
  }
  return false;
}

/**
 * Activate a trap by reference (with cycle protection for chain triggers).
 */
export function triggerTrap(trap, ctx, visited = new Set()) {
  if (!trap || visited.has(trap.id)) return;
  visited.add(trap.id);

  if (trap.state === "completed") return;
  if (trap.state === "triggered" || trap.state === "active") {
    // Moving exit can be re-triggered while waypoints remain
    if (trap.type !== "moving_exit") return;
  }

  const assistBonus = ctx.assistMode ? PHYSICS.assistDelayBonus : 0;

  if (trap.type === "collapse_floor") {
    trap.state = "triggered";
    trap.timer = (trap.delay ?? 0.28) + assistBonus;
    ctx.emit("collapse", trap);
  } else if (trap.type === "hidden_spike") {
    const d = (trap.delay ?? 0) + (trap.delay ? assistBonus : 0);
    if (d > 0) {
      trap.state = "triggered";
      trap.timer = d;
    } else {
      trap.state = "active";
      trap.visible = true;
      trap.lethal = true;
      ctx.emit("spike", trap);
    }
  } else if (trap.type === "revenge_spike") {
    trap.state = "active";
    trap.visible = true;
    trap.lethal = true;
    ctx.emit("spike", trap);
  } else if (trap.type === "falling_brick") {
    trap.state = "triggered";
    trap.timer = (trap.delay ?? 0.14) + assistBonus;
    trap.visible = true;
    ctx.emit("fallBrick", trap);
  } else if (trap.type === "moving_platform" || trap.type === "moving_wall") {
    trap.state = "active";
    trap.visible = true;
    trap.solid = true;
    ctx.emit("move", trap);
  } else if (trap.type === "appear_platform") {
    trap.state = "active";
    trap.visible = true;
    trap.solid = true;
    ctx.emit("move", trap);
  } else if (trap.type === "delayed_hazard") {
    trap.state = "triggered";
    trap.timer = (trap.delay ?? 0.65) + assistBonus;
    ctx.emit("spike", trap);
  } else if (trap.type === "moving_exit") {
    const waypoints = trap.waypoints || [];
    if (trap.waypointIndex < waypoints.length) {
      trap.state = "active";
      trap.targetWaypoint = waypoints[trap.waypointIndex];
      trap.waypointIndex += 1;
      ctx.emit("move", trap);
    }
  } else if (trap.type === "chain") {
    trap.state = "completed";
  }

  if (!trap.chainFired && Array.isArray(trap.chain) && trap.chain.length > 0) {
    trap.chainFired = true;
    for (const targetId of trap.chain) {
      const target = ctx.trapMap.get(targetId);
      if (target) triggerTrap(target, ctx, visited);
    }
  }
}

/**
 * Step all traps for one fixed tick.
 */
export function updateTraps(traps, player, ctx, dt) {
  const speedScale = ctx.assistMode ? PHYSICS.assistTrapSpeedScale : 1;
  let zoneReversed = false;

  for (let i = 0; i < traps.length; i++) {
    const t = traps[i];
    t.dx = 0;
    t.dy = 0;
    if (t.bounceAnim > 0) t.bounceAnim = Math.max(0, t.bounceAnim - dt * 5);

    // Check armed trigger
    if (t.state === "armed" && t.trigger && checkTrigger(t, player, ctx)) {
      triggerTrap(t, ctx);
    }

    switch (t.type) {
      case "collapse_floor": {
        if (t.state === "triggered") {
          t.timer -= dt;
          t.shakeOffset = Math.sin(t.timer * 70) * 2.5;
          if (t.timer <= 0) {
            t.state = "active";
            t.solid = false;
            t.shakeOffset = 0;
            t.vy = 60;
            ctx.emit("collapseFall", t);
          }
        } else if (t.state === "active") {
          t.vy += PHYSICS.gravity * 0.85 * dt;
          t.dy = t.vy * dt;
          t.y += t.dy;
          if (t.y > ctx.worldHeight + 120) {
            t.state = "completed";
            t.visible = false;
          }
        }
        break;
      }

      case "hidden_spike": {
        if (t.state === "triggered") {
          t.timer -= dt;
          if (t.timer <= 0) {
            t.state = "active";
            t.visible = true;
            t.lethal = true;
            ctx.emit("spike", t);
          }
        } else if (t.state === "active") {
          t.extended = Math.min(1, t.extended + dt * 14);
          if (t.retractAfter) {
            t.timer += dt;
            if (t.timer >= t.retractAfter) {
              t.state = "completed";
              t.lethal = false;
              t.extended = 0;
            }
          }
        }
        break;
      }

      case "revenge_spike": {
        if (t.state === "active") {
          const spd = (t.speed ?? 190) * speedScale;
          const tx = t.tx ?? t.originX;
          const ty = t.ty ?? t.originY;
          const distX = tx - t.x;
          const distY = ty - t.y;
          const dist = Math.hypot(distX, distY);
          if (dist <= spd * dt + 0.5) {
            t.dx = distX;
            t.dy = distY;
            t.x = tx;
            t.y = ty;
            if (t.loop) {
              const oldTx = t.tx;
              const oldTy = t.ty;
              t.tx = t.originX;
              t.ty = t.originY;
              t.originX = oldTx;
              t.originY = oldTy;
            } else {
              t.state = "completed";
            }
          } else {
            t.dx = (distX / dist) * spd * dt;
            t.dy = (distY / dist) * spd * dt;
            t.x += t.dx;
            t.y += t.dy;
          }
        }
        break;
      }

      case "falling_brick": {
        if (t.state === "triggered") {
          t.timer -= dt;
          t.shakeOffset = Math.sin(t.timer * 80) * 3;
          if (t.timer <= 0) {
            t.state = "active";
            t.shakeOffset = 0;
            t.lethal = true;
            t.solid = false;
            t.vy = (t.fallSpeed ?? 120) * speedScale;
          }
        } else if (t.state === "active") {
          t.vy = Math.min(640 * speedScale, t.vy + PHYSICS.gravity * 0.9 * speedScale * dt);
          t.dy = t.vy * dt;
          t.y += t.dy;
          const stopY = t.stopY ?? (ctx.worldHeight + 120);
          if (t.y >= stopY) {
            t.y = stopY;
            t.vy = 0;
            t.lethal = false;
            t.state = "completed";
            if (t.solidAfterLand) {
              t.solid = true;
            } else {
              t.visible = false;
            }
            ctx.emit("collapseFall", t);
          }
        }
        break;
      }

      case "moving_platform":
      case "moving_wall": {
        if (t.state === "active") {
          const spd = (t.speed ?? 130) * speedScale;
          if (t.mode === "patrol" && Array.isArray(t.path) && t.path.length >= 2) {
            const target = t.path[t.waypointIndex];
            const distX = target.x - t.x;
            const distY = target.y - t.y;
            const dist = Math.hypot(distX, distY);
            if (dist <= spd * dt + 0.5) {
              t.dx = distX;
              t.dy = distY;
              t.x = target.x;
              t.y = target.y;
              t.waypointIndex = (t.waypointIndex + 1) % t.path.length;
            } else {
              t.dx = (distX / dist) * spd * dt;
              t.dy = (distY / dist) * spd * dt;
              t.x += t.dx;
              t.y += t.dy;
            }
          } else {
            const tx = t.tx ?? t.originX;
            const ty = t.ty ?? t.originY;
            const distX = tx - t.x;
            const distY = ty - t.y;
            const dist = Math.hypot(distX, distY);
            if (dist <= spd * dt + 0.5) {
              t.dx = distX;
              t.dy = distY;
              t.x = tx;
              t.y = ty;
              if (t.returnAfter) {
                t.timer += dt;
                if (t.timer >= t.returnAfter) {
                  t.timer = 0;
                  const oldTx = t.tx;
                  const oldTy = t.ty;
                  t.tx = t.originX;
                  t.ty = t.originY;
                  t.originX = oldTx;
                  t.originY = oldTy;
                  t.returnAfter = 0;
                }
              } else {
                t.state = "completed";
              }
            } else {
              t.dx = (distX / dist) * spd * dt;
              t.dy = (distY / dist) * spd * dt;
              t.x += t.dx;
              t.y += t.dy;
            }
          }
        }
        break;
      }

      case "delayed_hazard": {
        if (t.state === "triggered") {
          t.timer -= dt;
          t.shakeOffset = Math.sin(t.timer * 55) * 2;
          if (t.timer <= 0) {
            t.state = "active";
            t.shakeOffset = 0;
            t.visible = true;
            t.lethal = true;
            ctx.emit("spike", t);
          }
        }
        break;
      }

      case "betrayal_spring": {
        if (player.alive && aabbOverlap(player, t)) {
          if (t.bounceAnim <= 0.1) {
            player.vy = (t.launchVy ?? -PHYSICS.springVelocity) * player.gravityDir;
            if (t.launchVx !== undefined) player.vx = t.launchVx;
            player.grounded = false;
            player.standingOn = null;
            player.lastSpringTimer = 0.45;
            player.surpriseTimer = 0.25;
            t.bounceAnim = 1;
            ctx.emit("spring", t);
            if (Array.isArray(t.chain) && !t.chainFired) {
              t.chainFired = true;
              for (const cid of t.chain) triggerTrap(ctx.trapMap.get(cid), ctx);
            }
          }
        }
        break;
      }

      case "fake_star": {
        if (!t.collected && player.alive && aabbOverlap(player, t)) {
          t.collected = true;
          t.state = "completed";
          t.visible = false;
          player.surpriseTimer = 0.35;
          ctx.emit("fakeStar", t);
          if (Array.isArray(t.chain)) {
            for (const cid of t.chain) triggerTrap(ctx.trapMap.get(cid), ctx);
          }
          if (t.instantKill) {
            ctx.killPlayer("fake_star", t);
          }
        }
        break;
      }

      case "moving_exit": {
        if (t.state === "active" && t.targetWaypoint) {
          const exit = ctx.exit;
          const spd = (t.speed ?? 320) * speedScale;
          const distX = t.targetWaypoint.x - exit.x;
          const distY = t.targetWaypoint.y - exit.y;
          const dist = Math.hypot(distX, distY);
          if (dist <= spd * dt + 1) {
            exit.x = t.targetWaypoint.x;
            exit.y = t.targetWaypoint.y;
            t.targetWaypoint = null;
            t.state = t.waypointIndex < (t.waypoints?.length ?? 0) ? "armed" : "completed";
            t.chainFired = false;
          } else {
            exit.x += (distX / dist) * spd * dt;
            exit.y += (distY / dist) * spd * dt;
          }
        }
        break;
      }

      case "fake_exit": {
        if (t.state !== "completed" && player.alive && aabbOverlap(player, t)) {
          t.state = "completed";
          t.triggeredCount += 1;
          player.surpriseTimer = 0.4;
          ctx.emit("fakeExit", t);
          if (Array.isArray(t.chain)) {
            for (const cid of t.chain) triggerTrap(ctx.trapMap.get(cid), ctx);
          }
          if (t.lethalOnTouch) {
            ctx.killPlayer("fake_exit", t);
          } else {
            t.visible = false;
          }
        }
        break;
      }

      case "fake_victory": {
        if (t.state !== "completed" && player.alive && aabbOverlap(player, t)) {
          t.state = "completed";
          t.visible = false;
          ctx.triggerFakeVictory(t);
          if (Array.isArray(t.chain)) {
            for (const cid of t.chain) triggerTrap(ctx.trapMap.get(cid), ctx);
          }
        }
        break;
      }

      case "reverse_controls": {
        if (aabbOverlap(player, t)) {
          if (t.duration) {
            player.reverseTimer = Math.max(player.reverseTimer, t.duration);
          } else {
            zoneReversed = true;
          }
        }
        break;
      }

      case "gravity_switch": {
        if (player.alive && player.gravityCooldown <= 0 && aabbOverlap(player, t)) {
          const nextDir = t.gravityDir !== undefined ? t.gravityDir : -player.gravityDir;
          if (nextDir !== player.gravityDir) {
            player.gravityDir = nextDir;
            player.vy *= 0.25;
            player.grounded = false;
            player.standingOn = null;
            player.gravityCooldown = 0.35;
            player.surpriseTimer = 0.25;
            ctx.emit("gravity", t);
          }
        }
        break;
      }

      case "invisible_platform": {
        if (!t.revealed && player.alive) {
          const padBox = { x: t.x - 10, y: t.y - 12, w: t.w + 20, h: t.h + 24 };
          if (aabbOverlap(player, padBox)) {
            t.revealed = true;
            t.visible = true;
            ctx.emit("move", t);
          }
        }
        break;
      }

      default:
        break;
    }
  }

  // Update reverse controls timer
  if (player.reverseTimer > 0) {
    player.reverseTimer = Math.max(0, player.reverseTimer - dt);
  }
  player.controlsReversed = zoneReversed || player.reverseTimer > 0;
}

/**
 * Check if player touches any active lethal trap or static hazard.
 */
export function checkHazardCollision(player, hazards, traps) {
  const pBox = insetBox(player, 4, 4);

  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i];
    if (h.disabled) continue;
    const hBox = insetBox(h, 4, 4);
    if (aabbOverlap(pBox, hBox)) {
      return { hit: true, cause: h.cause || "spike", source: h };
    }
  }

  for (let i = 0; i < traps.length; i++) {
    const t = traps[i];
    if (!t.lethal) continue;
    if (t.type === "hidden_spike" && t.extended < 0.35) continue;
    const tBox = insetBox(t, 4, 4);
    if (aabbOverlap(pBox, tBox)) {
      let cause = "spike";
      if (t.type === "falling_brick") cause = "falling_brick";
      else if (t.type === "moving_wall") cause = "wall";
      else if (player.lastSpringTimer > 0) cause = "spring";
      else if (player.controlsReversed) cause = "reverse";
      else if (player.gravityDir === -1) cause = "gravity";
      return { hit: true, cause, source: t };
    }
  }

  return { hit: false, cause: null, source: null };
}
