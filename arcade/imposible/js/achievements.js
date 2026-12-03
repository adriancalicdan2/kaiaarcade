import { LEVELS_BY_DIFFICULTY } from "../levels/index.js";

function allClearedIn(save, difficulty) {
  const list = LEVELS_BY_DIFFICULTY[difficulty] || [];
  return list.length > 0 && list.every((lvl) => isLevelCompleted(save, lvl.id));
}

export function isLevelCompleted(save, levelId) {
  const k = String(levelId);
  return Boolean(save.completedLevels?.[k] || save.assistedCompletedLevels?.[k]);
}

export function getTotalCompletedCount(save) {
  let count = 0;
  for (let id = 1; id <= 40; id++) {
    if (isLevelCompleted(save, id)) count += 1;
  }
  return count;
}

export const ACHIEVEMENTS = Object.freeze([
  {
    id: "first-surprise",
    icon: "💥",
    title: "First Surprise",
    description: "Experience your very first trap defeat.",
    check: (save) => save.totalDeaths >= 1,
  },
  {
    id: "trust-issues",
    icon: "🧱",
    title: "Trust Issues",
    description: "Fall victim to a deceptive floor or fake platform.",
    check: (save) => save.fakePlatformDeaths >= 1,
  },
  {
    id: "still-here",
    icon: "🔥",
    title: "Still Here",
    description: "Keep bouncing back after 25 total defeats.",
    check: (save) => save.totalDeaths >= 25,
  },
  {
    id: "never-give-up",
    icon: "💪",
    title: "Never Give Up",
    description: "Show unstoppable persistence across 100 defeats.",
    check: (save) => save.totalDeaths >= 100,
  },
  {
    id: "zero-regrets",
    icon: "✨",
    title: "Zero Regrets",
    description: "Complete any level with 0 deaths.",
    check: (save) => {
      const all = [
        ...Object.values(save.completedLevels || {}),
        ...Object.values(save.assistedCompletedLevels || {}),
      ];
      return all.some((r) => r.bestDeaths === 0);
    },
  },
  {
    id: "posible-master",
    icon: "🌟",
    title: "POSIBLE Master",
    description: "Complete all 10 Easy (POSIBLE) levels.",
    check: (save) => allClearedIn(save, "easy"),
  },
  {
    id: "getting-serious",
    icon: "⚡",
    title: "Getting Serious",
    description: "Complete all 10 Normal (MEDYO IMPOSIBLE) levels.",
    check: (save) => allClearedIn(save, "normal"),
  },
  {
    id: "imposible-survivor",
    icon: "🔥",
    title: "IMPOSIBLE Survivor",
    description: "Complete all 10 Hard (IMPOSIBLE) levels.",
    check: (save) => allClearedIn(save, "hard"),
  },
  {
    id: "nothing-can-stop-you",
    icon: "👑",
    title: "Nothing Can Stop You",
    description: "Complete all 10 Extreme (IMPOSSIBLY IMPOSIBLE) levels.",
    check: (save) => allClearedIn(save, "extreme"),
  },
  {
    id: "everything-is-posible",
    icon: "🏆",
    title: "Everything Is POSIBLE",
    description: "Complete all 40 levels across every difficulty!",
    check: (save) => getTotalCompletedCount(save) >= 40,
  },
]);

export function evaluateAchievements(save) {
  const unlockedNow = [];
  for (const ach of ACHIEVEMENTS) {
    if (save.achievements.includes(ach.id)) continue;
    if (ach.check(save)) {
      save.achievements.push(ach.id);
      unlockedNow.push(ach);
    }
  }
  return unlockedNow;
}
