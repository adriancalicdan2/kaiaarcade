import { VIEWPORT } from "./config.js";

export function createCamera(worldWidth = VIEWPORT.width, worldHeight = VIEWPORT.height) {
  return {
    x: 0,
    y: 0,
    worldWidth,
    worldHeight,
    shakeTime: 0,
    shakeMagnitude: 0,
    offsetX: 0,
    offsetY: 0,
  };
}

export function resetCamera(camera, targetX, targetY, worldWidth, worldHeight) {
  camera.worldWidth = Math.max(VIEWPORT.width, worldWidth);
  camera.worldHeight = Math.max(VIEWPORT.height, worldHeight);
  camera.shakeTime = 0;
  camera.shakeMagnitude = 0;
  camera.offsetX = 0;
  camera.offsetY = 0;
  camera.x = clamp(targetX - VIEWPORT.width * 0.42, 0, Math.max(0, camera.worldWidth - VIEWPORT.width));
  camera.y = clamp(targetY - VIEWPORT.height * 0.55, 0, Math.max(0, camera.worldHeight - VIEWPORT.height));
}

export function triggerShake(camera, magnitude = 5, duration = 0.22, reducedMotion = false) {
  if (reducedMotion) return;
  camera.shakeMagnitude = Math.max(camera.shakeMagnitude, magnitude);
  camera.shakeTime = Math.max(camera.shakeTime, duration);
}

export function updateCamera(camera, player, dt, reducedMotion = false) {
  const maxX = Math.max(0, camera.worldWidth - VIEWPORT.width);
  const maxY = Math.max(0, camera.worldHeight - VIEWPORT.height);

  const lookAheadX = reducedMotion ? 0 : (player.facing || 1) * 52;
  const targetX = clamp(player.x + player.w * 0.5 + lookAheadX - VIEWPORT.width * 0.45, 0, maxX);
  const targetY = clamp(player.y + player.h * 0.5 - VIEWPORT.height * 0.54, 0, maxY);

  const smooth = Math.min(1, dt * 8.5);
  camera.x += (targetX - camera.x) * smooth;
  camera.y += (targetY - camera.y) * smooth;

  if (maxX === 0) camera.x = 0;
  if (maxY === 0) camera.y = 0;

  if (camera.shakeTime > 0 && !reducedMotion) {
    camera.shakeTime = Math.max(0, camera.shakeTime - dt);
    const decay = camera.shakeTime > 0 ? camera.shakeMagnitude : 0;
    camera.offsetX = (Math.random() * 2 - 1) * decay;
    camera.offsetY = (Math.random() * 2 - 1) * decay;
    if (camera.shakeTime === 0) camera.shakeMagnitude = 0;
  } else {
    camera.offsetX = 0;
    camera.offsetY = 0;
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
