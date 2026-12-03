import { EASY_LEVELS } from "./easy.js";
import { NORMAL_LEVELS } from "./normal.js";
import { HARD_LEVELS } from "./hard.js";
import { EXTREME_LEVELS } from "./extreme.js";

export const ALL_LEVELS = Object.freeze([
  ...EASY_LEVELS,
  ...NORMAL_LEVELS,
  ...HARD_LEVELS,
  ...EXTREME_LEVELS,
]);

export const LEVELS_BY_ID = new Map(ALL_LEVELS.map((lvl) => [lvl.id, lvl]));

export const LEVELS_BY_DIFFICULTY = Object.freeze({
  easy: EASY_LEVELS,
  normal: NORMAL_LEVELS,
  hard: HARD_LEVELS,
  extreme: EXTREME_LEVELS,
});

export function getLevel(id) {
  return LEVELS_BY_ID.get(Number(id)) || null;
}

export function getNextLevelInDifficulty(levelId) {
  const current = getLevel(levelId);
  if (!current) return null;
  const list = LEVELS_BY_DIFFICULTY[current.difficulty] || [];
  const idx = list.findIndex((l) => l.id === current.id);
  return idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
}

export function getNextLevelOverall(levelId) {
  const idx = ALL_LEVELS.findIndex((l) => l.id === Number(levelId));
  return idx >= 0 && idx + 1 < ALL_LEVELS.length ? ALL_LEVELS[idx + 1] : null;
}

export function validateLevelDefinitions() {
  const errors = [];
  const ids = new Set();
  if (ALL_LEVELS.length !== 40) {
    errors.push(`Expected 40 levels, found ${ALL_LEVELS.length}`);
  }
  for (let expectedId = 1; expectedId <= 40; expectedId++) {
    const lvl = LEVELS_BY_ID.get(expectedId);
    if (!lvl) {
      errors.push(`Missing level ${expectedId}`);
      continue;
    }
    if (ids.has(lvl.id)) errors.push(`Duplicate level ID ${lvl.id}`);
    ids.add(lvl.id);
    if (!lvl.name) errors.push(`Level ${lvl.id} missing name`);
    if (!lvl.spawn || !Number.isFinite(lvl.spawn.x) || !Number.isFinite(lvl.spawn.y)) {
      errors.push(`Level ${lvl.id} invalid spawn`);
    }
    if (!lvl.exit || !Number.isFinite(lvl.exit.x) || !Number.isFinite(lvl.exit.y)) {
      errors.push(`Level ${lvl.id} invalid exit`);
    }
    if (!Array.isArray(lvl.platforms) || lvl.platforms.length === 0) {
      errors.push(`Level ${lvl.id} missing platforms`);
    }
  }
  return errors;
}
