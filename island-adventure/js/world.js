import { BUILDINGS, ENCOUNTER_ZONES, GUIDE, MEMBER_HANGOUTS, PLAYER_RADIUS, SPAWN, WALKABLE_LAND } from "./map-config.js";
import { isWalkable, pointInPolygon } from "./game-state.js";

export function movePlayer(position, dx, dy, radius = PLAYER_RADIUS) {
  if (dx === 0 && dy === 0) return { ...position, moved: 0 };
  let x = position.x;
  let y = position.y;
  if (isWalkable(x + dx, y + dy, radius)) {
    x += dx;
    y += dy;
  } else {
    if (isWalkable(x + dx, y, radius)) x += dx;
    if (isWalkable(x, y + dy, radius)) y += dy;
  }
  return { x, y, moved: Math.hypot(x - position.x, y - position.y) };
}

export function nearestSafePosition(position, radius = PLAYER_RADIUS) {
  if (isWalkable(position.x, position.y, radius)) return { x: position.x, y: position.y };
  for (let distance = 8; distance <= 160; distance += 8) {
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      const x = Math.round(position.x + Math.cos(angle) * distance);
      const y = Math.round(position.y + Math.sin(angle) * distance);
      if (isWalkable(x, y, radius)) return { x, y };
    }
  }
  return { ...SPAWN };
}

export function findNearbyBuilding(position) {
  return BUILDINGS
    .map((building) => ({ building, distance: Math.hypot(position.x - building.x, position.y - building.y) }))
    .filter(({ building, distance }) => distance <= building.radius)
    .sort((a, b) => a.distance - b.distance)[0]?.building ?? null;
}

export function findNearbyMemberNpc(position, activeCharacter) {
  return MEMBER_HANGOUTS
    .filter((npc) => npc.character !== activeCharacter)
    .map((npc) => ({ npc, distance: Math.hypot(position.x - npc.x, position.y - npc.y) }))
    .filter(({ distance }) => distance <= 48)
    .sort((a, b) => a.distance - b.distance)[0]?.npc ?? null;
}

export function stepCompanionFollower(follower, target, facing, deltaSeconds) {
  const offsets = {
    down: [-28, -8],
    up: [28, 10],
    left: [30, -2],
    right: [-30, -2],
  };
  const [ox, oy] = offsets[facing] ?? [0, -24];
  const desiredX = target.x + ox;
  const desiredY = target.y + oy;
  if (!follower) return { x: desiredX, y: desiredY };
  const dist = Math.hypot(desiredX - follower.x, desiredY - follower.y);
  if (dist > 180) return { x: desiredX, y: desiredY };
  const pull = Math.min(1, deltaSeconds * 7.5);
  return {
    x: follower.x + (desiredX - follower.x) * pull,
    y: follower.y + (desiredY - follower.y) * pull,
  };
}

export function getFastTravelTarget(buildingId) {
  const building = BUILDINGS.find((entry) => entry.id === buildingId);
  if (!building) return null;
  return nearestSafePosition({ x: building.x, y: building.y }, PLAYER_RADIUS);
}

export function findEncounterZone(x, y) {
  return ENCOUNTER_ZONES.find((zone) =>
    x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height
  ) ?? null;
}

export function inGuideRange(position) {
  return Math.hypot(position.x - GUIDE.x, position.y - GUIDE.y) < 52;
}

export function createCamera(width, height, zoom = 1.35) {
  return { x: SPAWN.x, y: SPAWN.y, zoom };
}

export function updateCamera(camera, player, width, height, zoom, deltaSeconds, mapWidth, mapHeight) {
  camera.zoom = zoom;
  const halfWidth = Math.min(mapWidth / 2, width / zoom / 2);
  const halfHeight = Math.min(mapHeight / 2, height / zoom / 2);
  const targetX = Math.min(mapWidth - halfWidth, Math.max(halfWidth, player.x));
  const targetY = Math.min(mapHeight - halfHeight, Math.max(halfHeight, player.y));
  const amount = Math.min(1, deltaSeconds * 6);
  camera.x += (targetX - camera.x) * amount;
  camera.y += (targetY - camera.y) * amount;
  return camera;
}

export function debugShapes() {
  return { walkable: WALKABLE_LAND, encounters: ENCOUNTER_ZONES };
}

export function isPointOnIsland(x, y) {
  return pointInPolygon(x, y, WALKABLE_LAND);
}
