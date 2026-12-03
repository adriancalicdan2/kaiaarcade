import { CHARACTERS, DIFFICULTIES } from "./config.js";

export const SAVE_KEY = "kaia-imposible-save-v1";
export const SAVE_VERSION = 1;

const VALID_CHARS = new Set(CHARACTERS.map((c) => c.id));
const VALID_DIFFS = new Set(DIFFICULTIES.map((d) => d.id));
const INITIAL_UNLOCKED = [1, 11, 21, 31];

export function createInitialSave() {
  return {
    version: SAVE_VERSION,
    character: "Angela",
    selectedDifficulty: "easy",
    unlockedLevels: [...INITIAL_UNLOCKED],
    completedLevels: {},
    assistedCompletedLevels: {},
    totalDeaths: 0,
    fakePlatformDeaths: 0,
    totalAttempts: 0,
    lastCompletedLevel: null,
    lastPlayedLevel: 1,
    achievements: [],
    settings: {
      sound: true,
      sfxVolume: 0.7,
      reducedMotion: false,
      hideRepeatMessages: false,
      assistMode: false,
      alwaysShowTouch: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

function cleanRecordMap(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1 || id > 40 || !v || typeof v !== "object") continue;
    out[String(id)] = {
      bestDeaths: Number.isFinite(v.bestDeaths) && v.bestDeaths >= 0 ? Math.floor(v.bestDeaths) : 0,
      bestTime: Number.isFinite(v.bestTime) && v.bestTime >= 0 ? Math.round(v.bestTime * 100) / 100 : 0,
      clears: Number.isFinite(v.clears) && v.clears >= 1 ? Math.floor(v.clears) : 1,
      completedAt: typeof v.completedAt === "string" ? v.completedAt.slice(0, 40) : new Date().toISOString(),
    };
  }
  return out;
}

export function normalizeSave(raw) {
  const base = createInitialSave();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;

  const unlockedSet = new Set(INITIAL_UNLOCKED);
  if (Array.isArray(raw.unlockedLevels)) {
    for (const id of raw.unlockedLevels) {
      const n = Number(id);
      if (Number.isInteger(n) && n >= 1 && n <= 40) unlockedSet.add(n);
    }
  }

  const completedLevels = cleanRecordMap(raw.completedLevels);
  const assistedCompletedLevels = cleanRecordMap(raw.assistedCompletedLevels);

  // Ensure sequential unlocks remain consistent with completed records
  for (const key of [...Object.keys(completedLevels), ...Object.keys(assistedCompletedLevels)]) {
    const id = Number(key);
    unlockedSet.add(id);
    if (id % 10 !== 0 && id + 1 <= 40) unlockedSet.add(id + 1);
  }

  const s = raw.settings && typeof raw.settings === "object" ? raw.settings : {};
  return {
    version: SAVE_VERSION,
    character: VALID_CHARS.has(raw.character) ? raw.character : base.character,
    selectedDifficulty: VALID_DIFFS.has(raw.selectedDifficulty) ? raw.selectedDifficulty : base.selectedDifficulty,
    unlockedLevels: [...unlockedSet].sort((a, b) => a - b),
    completedLevels,
    assistedCompletedLevels,
    totalDeaths: Number.isFinite(raw.totalDeaths) && raw.totalDeaths >= 0 ? Math.floor(raw.totalDeaths) : 0,
    fakePlatformDeaths: Number.isFinite(raw.fakePlatformDeaths) && raw.fakePlatformDeaths >= 0 ? Math.floor(raw.fakePlatformDeaths) : 0,
    totalAttempts: Number.isFinite(raw.totalAttempts) && raw.totalAttempts >= 0 ? Math.floor(raw.totalAttempts) : 0,
    lastCompletedLevel: Number.isInteger(raw.lastCompletedLevel) && raw.lastCompletedLevel >= 1 && raw.lastCompletedLevel <= 40 ? raw.lastCompletedLevel : null,
    lastPlayedLevel: Number.isInteger(raw.lastPlayedLevel) && raw.lastPlayedLevel >= 1 && raw.lastPlayedLevel <= 40 ? raw.lastPlayedLevel : 1,
    achievements: Array.isArray(raw.achievements) ? [...new Set(raw.achievements.filter((a) => typeof a === "string"))] : [],
    settings: {
      sound: s.sound !== false,
      sfxVolume: Number.isFinite(s.sfxVolume) ? Math.max(0, Math.min(1, s.sfxVolume)) : 0.7,
      reducedMotion: s.reducedMotion === true,
      hideRepeatMessages: s.hideRepeatMessages === true,
      assistMode: s.assistMode === true,
      alwaysShowTouch: s.alwaysShowTouch === true,
    },
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt.slice(0, 40) : base.updatedAt,
  };
}

function isBrowserDefaultStorage(storage) {
  return typeof window !== "undefined" && (!storage || storage === globalThis.localStorage);
}

export function loadSave(storage = globalThis.localStorage) {
  if (isBrowserDefaultStorage(storage)) {
    const cloudRaw = globalThis.KAIA_CLOUD?.getGameSave?.("imposible");
    if (!cloudRaw || typeof cloudRaw !== "object") return { save: createInitialSave(), recovered: false };
    return { save: normalizeSave(cloudRaw), recovered: false };
  }
  if (!storage) return { save: createInitialSave(), recovered: false };
  let rawText = null;
  try {
    rawText = storage.getItem(SAVE_KEY);
  } catch {
    return { save: createInitialSave(), recovered: false };
  }
  if (!rawText) return { save: createInitialSave(), recovered: false };
  try {
    const parsed = JSON.parse(rawText);
    return { save: normalizeSave(parsed), recovered: false };
  } catch {
    try {
      storage.setItem(`${SAVE_KEY}.corrupt-backup`, rawText);
    } catch { /* ignore backup error */ }
    return { save: createInitialSave(), recovered: true };
  }
}

export function persistSave(save, storage = globalThis.localStorage) {
  const normalized = normalizeSave({ ...save, updatedAt: new Date().toISOString() });
  if (isBrowserDefaultStorage(storage)) {
    return Boolean(globalThis.KAIA_CLOUD?.saveGameData?.("imposible", normalized));
  }
  if (!storage) return false;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function resetProgressSave(storage = globalThis.localStorage) {
  const fresh = createInitialSave();
  persistSave(fresh, storage);
  return fresh;
}
