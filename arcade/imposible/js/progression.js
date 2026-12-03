import { ALL_LEVELS, LEVELS_BY_DIFFICULTY, getNextLevelInDifficulty } from "../levels/index.js";
import { evaluateAchievements, isLevelCompleted, getTotalCompletedCount } from "./achievements.js";

export function isLevelUnlocked(save, levelId) {
  return save.unlockedLevels.includes(Number(levelId));
}

export function getLevelRecord(save, levelId) {
  const k = String(levelId);
  const standard = save.completedLevels?.[k] || null;
  const assisted = save.assistedCompletedLevels?.[k] || null;
  if (standard) return { ...standard, assisted: false };
  if (assisted) return { ...assisted, assisted: true };
  return null;
}

export function recordDeath(save, cause) {
  save.totalDeaths += 1;
  save.totalAttempts += 1;
  if (cause === "pit" || cause === "fake_exit") {
    save.fakePlatformDeaths += 1;
  }
  return evaluateAchievements(save);
}

export function recordLevelCompletion(save, { levelId, deaths, time, assisted = false }) {
  const id = Number(levelId);
  const k = String(id);
  const targetMap = assisted ? save.assistedCompletedLevels : save.completedLevels;
  const prev = targetMap[k];
  const isNewRecord = !prev || deaths < prev.bestDeaths || (deaths === prev.bestDeaths && time < prev.bestTime);

  targetMap[k] = {
    bestDeaths: prev ? Math.min(prev.bestDeaths, deaths) : deaths,
    bestTime: prev ? Math.min(prev.bestTime, time) : time,
    clears: prev ? prev.clears + 1 : 1,
    completedAt: new Date().toISOString(),
  };

  save.lastCompletedLevel = id;
  save.lastPlayedLevel = id;

  const nextInDiff = getNextLevelInDifficulty(id);
  if (nextInDiff && !save.unlockedLevels.includes(nextInDiff.id)) {
    save.unlockedLevels.push(nextInDiff.id);
    save.unlockedLevels.sort((a, b) => a - b);
  }

  const newAchievements = evaluateAchievements(save);
  return {
    isNewRecord,
    nextLevel: nextInDiff,
    newAchievements,
    totalCompleted: getTotalCompletedCount(save),
  };
}

export function getCategoryProgress(save, difficulty) {
  const levels = LEVELS_BY_DIFFICULTY[difficulty] || [];
  let completed = 0;
  for (const lvl of levels) {
    if (isLevelCompleted(save, lvl.id)) completed += 1;
  }
  return {
    completed,
    total: levels.length,
    percent: levels.length ? Math.round((completed / levels.length) * 100) : 0,
  };
}

export function getOverallProgress(save) {
  const completed = getTotalCompletedCount(save);
  const total = ALL_LEVELS.length;
  return {
    completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
    totalDeaths: save.totalDeaths,
  };
}
