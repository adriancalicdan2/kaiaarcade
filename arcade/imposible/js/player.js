import { PHYSICS } from "./config.js";
import { aabbOverlap, moveAndCollideX, moveAndCollideY } from "./collision.js";

export function createPlayer(spawnX, spawnY) {
  return {
    x: spawnX,
    y: spawnY,
    w: PHYSICS.playerWidth,
    h: PHYSICS.playerHeight,
    vx: 0,
    vy: 0,
    facing: 1,
    gravityDir: 1,
    grounded: false,
    wasGrounded: false,
    standingOn: null,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    jumpHeld: false,
    alive: true,
    won: false,
    controlsReversed: false,
    reverseTimer: 0,
    gravityCooldown: 0,
    pose: "idle",
    animTimer: 0,
    landTimer: 0,
    surpriseTimer: 0,
    lastSpringTimer: 0,
    deathCause: "generic",
    jumpedThisStep: false,
    landedThisStep: false,
  };
}

export function resetPlayer(player, spawnX, spawnY, gravityDir = 1) {
  player.x = spawnX;
  player.y = spawnY;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.gravityDir = gravityDir;
  player.grounded = false;
  player.wasGrounded = false;
  player.standingOn = null;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.jumpHeld = false;
  player.alive = true;
  player.won = false;
  player.controlsReversed = false;
  player.reverseTimer = 0;
  player.gravityCooldown = 0;
  player.pose = "idle";
  player.animTimer = 0;
  player.landTimer = 0;
  player.surpriseTimer = 0;
  player.lastSpringTimer = 0;
  player.deathCause = "generic";
  player.jumpedThisStep = false;
  player.landedThisStep = false;
}

export function stepPlayer(player, input, solids, dt) {
  player.jumpedThisStep = false;
  player.landedThisStep = false;
  player.wasGrounded = player.grounded;

  if (player.landTimer > 0) player.landTimer = Math.max(0, player.landTimer - dt);
  if (player.surpriseTimer > 0) player.surpriseTimer = Math.max(0, player.surpriseTimer - dt);
  if (player.lastSpringTimer > 0) player.lastSpringTimer = Math.max(0, player.lastSpringTimer - dt);
  if (player.gravityCooldown > 0) player.gravityCooldown = Math.max(0, player.gravityCooldown - dt);

  if (!player.alive || player.won) {
    player.animTimer += dt;
    return { crushed: false };
  }

  // Carry by moving platform the player was standing on
  if (player.standingOn && player.standingOn.solid && (player.standingOn.dx || player.standingOn.dy)) {
    const plat = player.standingOn;
    if (plat.dx) moveAndCollideX(player, plat.dx, solids.filter((s) => s !== plat));
    if (plat.dy) {
      player.y += plat.dy;
    }
  }

  // Horizontal input (respecting temporary reverse controls)
  let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (player.controlsReversed) dir = -dir;

  if (dir !== 0) {
    player.facing = dir;
    const accel = player.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
    const targetVx = dir * PHYSICS.maxRunSpeed;
    if (player.vx < targetVx) {
      player.vx = Math.min(targetVx, player.vx + accel * dt);
    } else if (player.vx > targetVx) {
      player.vx = Math.max(targetVx, player.vx - accel * dt);
    }
  } else {
    const decel = player.grounded ? PHYSICS.groundDecel : PHYSICS.airDecel;
    if (Math.abs(player.vx) <= decel * dt) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * decel * dt;
    }
  }

  // Coyote time & jump buffering
  if (player.grounded) {
    player.coyoteTimer = PHYSICS.coyoteTime;
  } else if (player.coyoteTimer > 0) {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jumpPressed) {
    player.jumpBufferTimer = PHYSICS.jumpBufferTime;
  } else if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  // Execute buffered jump if grounded or within coyote window
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = -PHYSICS.jumpVelocity * player.gravityDir;
    player.grounded = false;
    player.standingOn = null;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.jumpedThisStep = true;
  }

  // Variable jump height cut when jump is released early
  const movingUpward = player.gravityDir === 1 ? player.vy < 0 : player.vy > 0;
  if (!input.jump && player.jumpHeld && movingUpward && player.lastSpringTimer <= 0) {
    player.vy *= PHYSICS.jumpCutMultiplier;
  }
  player.jumpHeld = Boolean(input.jump);

  // Gravity
  player.vy += PHYSICS.gravity * player.gravityDir * dt;
  if (player.gravityDir === 1) {
    if (player.vy > PHYSICS.maxFallSpeed) player.vy = PHYSICS.maxFallSpeed;
  } else if (player.vy < -PHYSICS.maxFallSpeed) {
    player.vy = -PHYSICS.maxFallSpeed;
  }

  // Substep movement to prevent tunneling through thin platforms
  const totalDx = player.vx * dt;
  const totalDy = player.vy * dt;
  const maxMove = Math.max(Math.abs(totalDx), Math.abs(totalDy));
  const steps = Math.max(1, Math.ceil(maxMove / 10));
  const stepDx = totalDx / steps;
  const stepDy = totalDy / steps;

  let grounded = false;
  let standingOn = null;

  for (let s = 0; s < steps; s++) {
    moveAndCollideX(player, stepDx, solids);
    const resY = moveAndCollideY(player, stepDy, solids, player.gravityDir);
    if (resY.grounded) {
      grounded = true;
      standingOn = resY.standingOn;
    }
  }

  player.grounded = grounded;
  player.standingOn = standingOn;

  if (!player.wasGrounded && player.grounded) {
    player.landedThisStep = true;
    player.landTimer = 0.1;
  }

  // Check if crushed inside two overlapping solid non-oneWay walls
  let crushed = false;
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!s.solid || s.oneWay) continue;
    // Small inset check so exact edge touches never count as crushed
    const inner = { x: player.x + 5, y: player.y + 5, w: player.w - 10, h: player.h - 10 };
    if (aabbOverlap(inner, s)) {
      crushed = true;
      break;
    }
  }

  // Update visual pose
  player.animTimer += dt;
  if (player.surpriseTimer > 0) {
    player.pose = "surprised";
  } else if (!player.grounded) {
    const rising = player.gravityDir === 1 ? player.vy < -20 : player.vy > 20;
    player.pose = rising ? "jump" : "fall";
  } else if (player.landTimer > 0 && Math.abs(player.vx) < 20) {
    player.pose = "land";
  } else if (Math.abs(player.vx) > 15) {
    player.pose = "run";
  } else {
    player.pose = "idle";
  }

  return { crushed };
}
