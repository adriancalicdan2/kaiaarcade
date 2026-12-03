import { MAP, SPAWN, WALKABLE_LAND, SOLID_POLYGONS } from "./map-config.js";

export const SAVE_KEY = "kaia-island-adventure-save";
export const ARCADE_STORAGE_KEY = "kaia-arcade-registry-v1";
export const SAVE_VERSION = 3;
export const MAX_CHARACTER_LEVEL = 20;
export const ICONS_PER_LEVEL = 3;
export const MAX_MONSTER_LEVEL = 35;
export const MAX_OFFLINE_REGEN_MS = 15 * 60 * 1000;
export const HEALTH_REGEN_INTERVAL_MS = 15_000;

export const SPECIES = Object.freeze([
  { id: "bear", name: "Bear", member: "Angela", icon: "../../member-icons/Angela.png", perkName: "Sturdy Aura" },
  { id: "fox", name: "Fox", member: "Sophia", icon: "../../member-icons/Sophia.png", perkName: "Swift Paws" },
  { id: "orange", name: "Orange", member: "Charlotte", icon: "../../member-icons/Charlotte.png", perkName: "Sunny Zest" },
  { id: "cherries", name: "Cherries", member: "Charice", icon: "../../member-icons/Charice.png", perkName: "Sweet Harmony" },
  { id: "dragon", name: "Dragon", member: "Alexa", icon: "../../member-icons/Alexa.png", perkName: "Fierce Flame" },
]);

export const VARIANTS = Object.freeze([
  { id: "normal", name: "Normal", odds: 0.90 },
  { id: "shiny", name: "Shiny", odds: 0.08 },
  { id: "legendary", name: "Legendary", odds: 0.02 },
]);

export const SHOP_ITEMS = Object.freeze([
  {
    id: "smoothie",
    name: "Star Berry Smoothie",
    icon: "🥤",
    cost: 12,
    kind: "consumable",
    description: "Instantly restores 60% HP to all five explorers in your party.",
  },
  {
    id: "shiny-charm",
    name: "Shiny Star Charm",
    icon: "✨",
    cost: 25,
    kind: "buff",
    description: "Grants +3 Lucky Sparkle charges that double Shiny & Legendary odds.",
  },
  {
    id: "mystery-box",
    name: "Mystery Icon Capsule",
    icon: "🎁",
    cost: 35,
    kind: "capsule",
    description: "Opens a random member icon right away with boosted Shiny (22%) & Legendary (6%) odds!",
  },
  {
    id: "sprint-boots",
    name: "Starlight Sprint Boots",
    icon: "👟",
    cost: 45,
    kind: "upgrade",
    upgradeKey: "sprintBoots",
    description: "Permanent upgrade: +28% island movement speed with a golden sparkle step trail.",
  },
  {
    id: "star-amulet",
    name: "Guardian Star Amulet",
    icon: "🛡️",
    cost: 60,
    kind: "upgrade",
    upgradeKey: "starAmulet",
    description: "Permanent upgrade: +2 battle Defense and +35% starting Star Skill Gauge in combat.",
  },
]);

export const HOME_DECOR = Object.freeze([
  { id: "neon-sign", name: "POSIBLE? Neon Sign", icon: "💖", cost: 20, slot: "wall", description: "Glowing pink neon lettering for your HOME wall." },
  { id: "galaxy-rug", name: "Constellation Rug", icon: "🌌", cost: 24, slot: "floor", description: "Woven midnight rug patterned after island stars." },
  { id: "plush-sofa", name: "Velvet Star Sofa", icon: "🛋️", cost: 28, slot: "lounge", description: "Cozy lounge spot (+15% passive party HP regen while owned)." },
  { id: "dance-mirror", name: "1M Practice Mirror", icon: "🪞", cost: 32, slot: "corner", description: "Full-length studio mirror for choreography warmups." },
  { id: "jukebox", name: "Chiptune Jukebox", icon: "📻", cost: 38, slot: "music", description: "Unlocks selectable island synth melodies at HOME." },
]);

export const ARCADE_MILESTONES = Object.freeze([
  { id: "arcade-1", gamesRequired: 1, coins: 15, trophyIcon: "🥉", title: "Bronze Joypad Trophy", detail: "Play at least 1 KAIA Arcade mini-game." },
  { id: "arcade-3", gamesRequired: 3, coins: 25, trophyIcon: "🥈", title: "Silver Cabinet Trophy", detail: "Play 3 different KAIA Arcade mini-games." },
  { id: "arcade-6", gamesRequired: 6, coins: 40, trophyIcon: "🥇", title: "Gold Star Crown Trophy", detail: "Play 6 different KAIA Arcade mini-games." },
  { id: "arcade-11", gamesRequired: 11, coins: 65, trophyIcon: "🏆", title: "Grand POSIBLE? Statue", detail: "Play all 11 KAIA Arcade mini-games!" },
]);

export const FUSION_COSTS = Object.freeze({
  shiny: { fromVariant: "normal", count: 5 },
  legendary: { fromVariant: "shiny", count: 3 },
});

export const CHARACTERS = Object.freeze(["Angela", "Charlotte", "Sophia", "Alexa", "Charice"]);
export const CHARACTER_IDS = Object.freeze({
  Angela: "angela",
  Charlotte: "charlotte",
  Sophia: "sophia",
  Alexa: "alexa",
  Charice: "charice",
});
const SPECIES_IDS = new Set(SPECIES.map((item) => item.id));
const VARIANT_IDS = new Set(VARIANTS.map((item) => item.id));
const DECOR_IDS = new Set(HOME_DECOR.map((item) => item.id));
const TIME_MODES = new Set(["auto", "day", "sunset", "night"]);
const QUEST_IDS = ["first-catch", "three-catches", "island-tour", "dance-time", "secret-star", "companion-bond", "tower-trial"];
const ACHIEVEMENT_IDS = [
  "first-catch", "all-normal", "first-shiny", "first-legendary",
  "five-places", "dance-star", "daily-star", "complete-dex",
  "first-fusion", "tower-victor", "home-stylist", "arcade-fan",
];

const asInt = (value, min, max) => Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : min;
const asNumber = (value, min, max, fallback = min) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function getCharacterStats(level) {
  const safeLevel = asInt(level, 1, MAX_CHARACTER_LEVEL);
  const levelBonus = safeLevel - 1;
  return {
    maxHp: 100 + levelBonus * 18,
    attackMin: 18 + levelBonus * 2,
    attackMax: 28 + levelBonus * 2,
    defense: Math.floor(levelBonus / 4),
  };
}

function timestampOr(value, fallback) {
  if (typeof value !== "string" || value.length > 40 || !Number.isFinite(Date.parse(value))) return fallback;
  return new Date(Date.parse(value)).toISOString();
}

export function createInitialState(now = new Date().toISOString()) {
  return {
    version: SAVE_VERSION,
    character: null,
    level: 1,
    party: Object.fromEntries(CHARACTERS.map((name) => {
      const id = CHARACTER_IDS[name];
      return [id, {
        level: 1,
        hp: 100,
        maxHp: 100,
        attackMin: 18,
        attackMax: 28,
        defense: 0,
        knockedOut: false,
        lastHealthUpdateAt: now,
      }];
    })),
    position: { ...SPAWN },
    encounterCooldownUntil: 0,
    coins: 20,
    catches: {},
    catchHistory: [],
    iconInventory: {},
    companion: null,
    buffs: { shinyCharges: 0 },
    upgrades: { sprintBoots: false, starAmulet: false },
    homeDecor: [],
    arcadeTrophies: [],
    fusionCount: 0,
    memberCheers: {},
    tower: { bestWave: 0, clears: 0 },
    quests: Object.fromEntries(QUEST_IDS.map((id) => [id, "not-started"])),
    achievements: [],
    discoveredLocations: [],
    unlockedLocations: ["home", "arcade", "market", "studio", "cinema", "monument", "challenge"],
    claimedRewards: [],
    daily: { date: localDate(now), id: "", progress: 0, claimed: false },
    danceRewards: [],
    danceHighScores: {},
    settings: { sound: true, sfxVolume: 0.65, musicVolume: 0.18, lotteMode: false, timeOfDay: "auto", homeTrack: 0 },
    createdAt: now,
    lastSavedAt: now,
  };
}

export function localDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return new Date().toLocaleDateString("en-CA");
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function normalizeSave(input, now = new Date().toISOString()) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Save data must be a JSON object.");
  const version = Number.isInteger(input.version) ? input.version : 0;
  if (version > SAVE_VERSION || version < 0) throw new RangeError("This save version is not supported.");
  const hasIconInventory = Object.prototype.hasOwnProperty.call(input, "iconInventory")
    && input.iconInventory && typeof input.iconInventory === "object" && !Array.isArray(input.iconInventory);
  const base = createInitialState(now);
  const source = version === 0 ? { ...base, ...input } : input;
  const state = { ...base, ...source, version: SAVE_VERSION };
  delete state.inventory;

  state.character = CHARACTERS.includes(source.character) ? source.character : null;
  const legacyLevel = asInt(source.level, 1, MAX_CHARACTER_LEVEL);
  state.party = Object.fromEntries(CHARACTERS.map((name) => {
    const id = CHARACTER_IDS[name];
    const savedMember = input.party?.[id];
    const raw = savedMember && typeof savedMember === "object" ? savedMember : {};
    const legacyMemberLevel = name === state.character ? legacyLevel : 1;
    const level = Number.isFinite(raw.level) ? asInt(raw.level, 1, MAX_CHARACTER_LEVEL) : legacyMemberLevel;
    const stats = getCharacterStats(level);
    const savedMaxHp = asNumber(raw.maxHp ?? (name === state.character ? source.maxHp : undefined), 1, 100000, stats.maxHp);
    const legacyHp = name === state.character ? source.currentHp ?? source.hp : undefined;
    const savedHp = asNumber(raw.hp ?? legacyHp, 0, savedMaxHp, stats.maxHp);
    const missingHp = Math.max(0, savedMaxHp - savedHp);
    const hp = Math.round(Math.max(0, stats.maxHp - missingHp) * 100) / 100;
    return [id, {
      level,
      hp,
      maxHp: stats.maxHp,
      attackMin: stats.attackMin,
      attackMax: stats.attackMax,
      defense: stats.defense,
      knockedOut: hp <= 0,
      lastHealthUpdateAt: timestampOr(raw.lastHealthUpdateAt, now),
    }];
  }));
  state.level = state.character ? state.party[CHARACTER_IDS[state.character]].level : legacyLevel;
  const rawPosition = source.position && typeof source.position === "object" ? source.position : SPAWN;
  const candidate = {
    x: asInt(rawPosition.x, 0, MAP.width),
    y: asInt(rawPosition.y, 0, MAP.height),
  };
  state.position = isWalkable(candidate.x, candidate.y, 0) ? candidate : { ...SPAWN };
  const parsedNow = Date.parse(now);
  const nowMs = Number.isFinite(parsedNow) ? parsedNow : Date.now();
  const cooldown = Number.isFinite(source.encounterCooldownUntil) ? source.encounterCooldownUntil : 0;
  state.encounterCooldownUntil = Math.min(nowMs + 10_000, Math.max(0, cooldown));
  state.coins = asInt(source.coins, 0, 999999);

  state.catches = {};
  for (const species of SPECIES) {
    const rawSpecies = source.catches?.[species.id];
    if (!rawSpecies || typeof rawSpecies !== "object") continue;
    state.catches[species.id] = {};
    for (const variant of VARIANTS) {
      const rawCatch = rawSpecies[variant.id];
      if (!rawCatch || typeof rawCatch !== "object") continue;
      const count = asInt(rawCatch.count, 0, 999999);
      if (count) state.catches[species.id][variant.id] = {
        count,
        firstCaughtAt: typeof rawCatch.firstCaughtAt === "string" ? rawCatch.firstCaughtAt.slice(0, 40) : now,
      };
    }
  }
  state.catchHistory = Array.isArray(source.catchHistory)
    ? source.catchHistory.filter((item) => item && SPECIES_IDS.has(item.species) && VARIANT_IDS.has(item.variant))
      .slice(-50).map((item) => ({ species: item.species, variant: item.variant, at: typeof item.at === "string" ? item.at.slice(0, 40) : now }))
    : [];
  state.iconInventory = Object.fromEntries(SPECIES.map((species) => [
    species.id,
    Object.fromEntries(VARIANTS.map((variant) => {
      const savedCount = input.iconInventory?.[species.id]?.[variant.id];
      const collectedCount = state.catches[species.id]?.[variant.id]?.count ?? 0;
      return [variant.id, asInt(hasIconInventory ? savedCount : collectedCount, 0, 999999)];
    })),
  ]));

  const rawCompanion = source.companion && typeof source.companion === "object" ? source.companion : null;
  if (rawCompanion && SPECIES_IDS.has(rawCompanion.species) && VARIANT_IDS.has(rawCompanion.variant)
    && (state.catches[rawCompanion.species]?.[rawCompanion.variant]?.count ?? 0) > 0) {
    state.companion = { species: rawCompanion.species, variant: rawCompanion.variant };
  } else {
    state.companion = null;
  }

  const rawBuffs = source.buffs && typeof source.buffs === "object" ? source.buffs : {};
  state.buffs = {
    shinyCharges: asInt(rawBuffs.shinyCharges, 0, 99),
  };

  const rawUpgrades = source.upgrades && typeof source.upgrades === "object" ? source.upgrades : {};
  state.upgrades = {
    sprintBoots: rawUpgrades.sprintBoots === true,
    starAmulet: rawUpgrades.starAmulet === true,
  };

  state.homeDecor = Array.isArray(source.homeDecor)
    ? [...new Set(source.homeDecor.filter((id) => DECOR_IDS.has(id)))]
    : [];
  state.arcadeTrophies = Array.isArray(source.arcadeTrophies)
    ? [...new Set(source.arcadeTrophies.filter((id) => ARCADE_MILESTONES.some((m) => m.id === id)))]
    : [];
  state.fusionCount = asInt(source.fusionCount, 0, 99999);

  const rawCheers = source.memberCheers && typeof source.memberCheers === "object" && !Array.isArray(source.memberCheers)
    ? source.memberCheers
    : {};
  state.memberCheers = {};
  for (const name of CHARACTERS) {
    if (typeof rawCheers[name] === "string" && rawCheers[name].length <= 12) {
      state.memberCheers[name] = rawCheers[name];
    }
  }

  const rawTower = source.tower && typeof source.tower === "object" ? source.tower : {};
  state.tower = {
    bestWave: asInt(rawTower.bestWave, 0, 5),
    clears: asInt(rawTower.clears, 0, 99999),
  };

  state.quests = Object.fromEntries(QUEST_IDS.map((id) => [id, ["not-started", "active", "completed", "claimed"].includes(source.quests?.[id]) ? source.quests[id] : "not-started"]));
  state.achievements = Array.isArray(source.achievements) ? [...new Set(source.achievements.filter((id) => ACHIEVEMENT_IDS.includes(id)))] : [];
  state.discoveredLocations = Array.isArray(source.discoveredLocations) ? [...new Set(source.discoveredLocations.filter((id) => typeof id === "string" && id.length < 40))] : [];
  state.unlockedLocations = Array.isArray(source.unlockedLocations)
    ? [...new Set(source.unlockedLocations.filter((id) => typeof id === "string" && id.length < 40))]
    : [...base.unlockedLocations];
  state.claimedRewards = Array.isArray(source.claimedRewards) ? [...new Set(source.claimedRewards.filter((id) => typeof id === "string" && id.length < 80))] : [];

  const daily = source.daily && typeof source.daily === "object" ? source.daily : {};
  const today = localDate(now);
  state.daily = {
    date: typeof daily.date === "string" ? daily.date.slice(0, 10) : today,
    id: typeof daily.id === "string" ? daily.id.slice(0, 40) : "",
    progress: asInt(daily.progress, 0, 9999),
    claimed: daily.claimed === true,
  };
  if (state.daily.date !== today) state.daily = { date: today, id: "", progress: 0, claimed: false };
  state.danceRewards = Array.isArray(source.danceRewards) ? [...new Set(source.danceRewards.filter((day) => typeof day === "string").slice(-60))] : [];
  const validDifficulties = new Set(["easy", "normal", "hard", "encore"]);
  state.danceHighScores = {};
  if (source.danceHighScores && typeof source.danceHighScores === "object" && !Array.isArray(source.danceHighScores)) {
    for (const [key, record] of Object.entries(source.danceHighScores)) {
      const [characterId, difficulty] = key.split(":");
      if (!Object.values(CHARACTER_IDS).includes(characterId) || !validDifficulties.has(difficulty)
        || !record || typeof record !== "object") continue;
      state.danceHighScores[key] = {
        score: asInt(record.score, 0, 10000000),
        accuracy: Math.round(asNumber(record.accuracy, 0, 100, 0) * 100) / 100,
        maxCombo: asInt(record.maxCombo, 0, 9999),
        grade: ["S", "A", "B", "C", "D"].includes(record.grade) ? record.grade : "D",
        recordedAt: timestampOr(record.recordedAt, now),
      };
    }
  }
  const settings = source.settings && typeof source.settings === "object" ? source.settings : {};
  state.settings = {
    sound: settings.sound !== false,
    sfxVolume: clampNumber(settings.sfxVolume, 0, 1, 0.65),
    musicVolume: clampNumber(settings.musicVolume, 0, 1, 0.18),
    lotteMode: settings.lotteMode === true,
    timeOfDay: TIME_MODES.has(settings.timeOfDay) ? settings.timeOfDay : "auto",
    homeTrack: asInt(settings.homeTrack, 0, 2),
  };
  state.createdAt = typeof source.createdAt === "string" ? source.createdAt.slice(0, 40) : now;
  state.lastSavedAt = typeof source.lastSavedAt === "string" ? source.lastSavedAt.slice(0, 40) : now;
  return state;
}

function clampNumber(value, min, max, fallback) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function isBrowserDefaultStorage(storage) {
  return typeof window !== "undefined" && (!storage || storage === globalThis.localStorage);
}

export function loadSave(storage = globalThis.localStorage, now = new Date().toISOString()) {
  const initial = createInitialState(now);
  if (isBrowserDefaultStorage(storage)) {
    const cloudRaw = globalThis.KAIA_CLOUD?.getGameSave?.("islandAdventure");
    if (!cloudRaw || typeof cloudRaw !== "object") return { state: initial, warning: "" };
    try {
      return { state: normalizeSave(cloudRaw, now), warning: "" };
    } catch {
      return { state: initial, warning: "" };
    }
  }
  if (!storage) return { state: initial, warning: "Local storage is unavailable; progress will not persist." };
  let raw;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { state: initial, warning: "The browser blocked local storage; progress will not persist." };
  }
  if (!raw) return { state: initial, warning: "" };
  try {
    return { state: normalizeSave(JSON.parse(raw), now), warning: "" };
  } catch (error) {
    try {
      storage.setItem(`${SAVE_KEY}.recovery-${Date.now()}`, raw);
    } catch {
      // The original save remains untouched even if the recovery copy cannot be written.
    }
    return {
      state: initial,
      warning: `The saved data could not be read. A recovery copy was kept when possible (${error.message}).`,
    };
  }
}

export function saveState(state, storage = globalThis.localStorage, now = new Date().toISOString()) {
  const normalized = normalizeSave({ ...state, lastSavedAt: now }, now);
  if (isBrowserDefaultStorage(storage)) {
    globalThis.KAIA_CLOUD?.saveGameData?.("islandAdventure", normalized);
    return normalized;
  }
  if (!storage) throw new Error("Local storage is unavailable.");
  storage.setItem(SAVE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function totalDiscovered(state) {
  return Object.values(state.catches).reduce((sum, byVariant) => sum + Object.values(byVariant).filter((entry) => entry.count > 0).length, 0);
}

export function totalCatchCount(state) {
  return Object.values(state.catches).reduce((sum, byVariant) => sum + Object.values(byVariant).reduce((n, entry) => n + entry.count, 0), 0);
}

export function rollSpecies(random = Math.random) {
  return SPECIES[Math.min(SPECIES.length - 1, Math.floor(clampNumber(random(), 0, 0.999999, 0) * SPECIES.length))];
}

export function rollZoneSpecies(zone = null, random = Math.random) {
  if (zone?.favoredSpecies && SPECIES_IDS.has(zone.favoredSpecies)) {
    const biasRoll = clampNumber(random(), 0, 0.999999, 0);
    if (biasRoll < 0.45) {
      return SPECIES.find((item) => item.id === zone.favoredSpecies) ?? rollSpecies(random);
    }
  }
  return rollSpecies(random);
}

export function rollVariant(random = Math.random) {
  const value = clampNumber(random(), 0, 0.999999, 0);
  if (value < 0.9) return "normal";
  if (value < 0.98) return "shiny";
  return "legendary";
}

export function recordCatch(state, wild, now = new Date().toISOString()) {
  if (!SPECIES_IDS.has(wild?.species) || !VARIANT_IDS.has(wild?.variant)) throw new TypeError("Unknown collectible.");
  const byVariant = state.catches[wild.species] ??= {};
  const existing = byVariant[wild.variant];
  byVariant[wild.variant] = {
    count: (existing?.count ?? 0) + 1,
    firstCaughtAt: existing?.firstCaughtAt ?? now,
  };
  const inventory = state.iconInventory[wild.species] ??= {};
  inventory[wild.variant] = Math.min(999999, (inventory[wild.variant] ?? 0) + 1);
  state.catchHistory.push({ species: wild.species, variant: wild.variant, at: now });
  if (state.catchHistory.length > 50) state.catchHistory.shift();
}

export function addCoins(state, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError("Coin rewards must be non-negative whole numbers.");
  const before = state.coins;
  state.coins = Math.min(999999, state.coins + amount);
  return state.coins - before;
}

export function spendCoins(state, amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError("Coin cost must be a non-negative whole number.");
  if (state.coins < amount) return false;
  state.coins -= amount;
  return true;
}

export function getCompanionBuff(state) {
  const comp = state?.companion;
  if (!comp || !SPECIES_IDS.has(comp.species) || !VARIANT_IDS.has(comp.variant)) {
    return {
      active: false,
      label: "None",
      regenMultiplier: 1,
      speedMultiplier: 1,
      attackBonus: 0,
      defenseBonus: 0,
      coinBonus: 0,
      critBonus: 0,
      postBattleHealRatio: 0,
    };
  }
  const tierIndex = comp.variant === "legendary" ? 2 : comp.variant === "shiny" ? 1 : 0;
  const species = SPECIES.find((s) => s.id === comp.species);
  const variant = VARIANTS.find((v) => v.id === comp.variant);
  const base = {
    active: true,
    species: comp.species,
    variant: comp.variant,
    label: `${variant.name} ${species.name}`,
    perkName: species.perkName,
    regenMultiplier: 1,
    speedMultiplier: 1,
    attackBonus: 0,
    defenseBonus: 0,
    coinBonus: 0,
    critBonus: 0,
    postBattleHealRatio: 0,
    summary: "",
  };
  if (comp.species === "bear") {
    base.regenMultiplier = [1.25, 1.4, 1.6][tierIndex];
    base.defenseBonus = [1, 2, 3][tierIndex];
    base.summary = `+${Math.round((base.regenMultiplier - 1) * 100)}% HP regen & +${base.defenseBonus} DEF`;
  } else if (comp.species === "fox") {
    base.speedMultiplier = [1.1, 1.15, 1.22][tierIndex];
    base.critBonus = [0.08, 0.12, 0.18][tierIndex];
    base.summary = `+${Math.round((base.speedMultiplier - 1) * 100)}% move speed & +${Math.round(base.critBonus * 100)}% skill power`;
  } else if (comp.species === "orange") {
    base.coinBonus = [1, 2, 4][tierIndex];
    base.summary = `+${base.coinBonus} bonus Star Coins on victories & dance clears`;
  } else if (comp.species === "cherries") {
    base.postBattleHealRatio = [0.08, 0.12, 0.18][tierIndex];
    base.summary = `Heals ${Math.round(base.postBattleHealRatio * 100)}% HP after winning a battle`;
  } else if (comp.species === "dragon") {
    base.attackBonus = [3, 5, 8][tierIndex];
    base.summary = `+${base.attackBonus} bonus Attack damage in battles`;
  }
  return base;
}

export function equipCompanion(state, species, variant) {
  if (species === null || species === "") {
    state.companion = null;
    return { ok: true, companion: null };
  }
  if (!SPECIES_IDS.has(species) || !VARIANT_IDS.has(variant)) return { ok: false, reason: "invalid" };
  if ((state.catches[species]?.[variant]?.count ?? 0) <= 0) return { ok: false, reason: "undiscovered" };
  state.companion = { species, variant };
  return { ok: true, companion: { ...state.companion } };
}

export function buyShopItem(state, itemId, { random = Math.random, now = new Date().toISOString() } = {}) {
  const item = SHOP_ITEMS.find((entry) => entry.id === itemId);
  if (!item) return { ok: false, reason: "unknown-item" };
  if (item.kind === "upgrade" && state.upgrades?.[item.upgradeKey]) {
    return { ok: false, reason: "already-owned" };
  }
  if (item.id === "smoothie") {
    const needsHeal = CHARACTERS.some((name) => {
      const m = state.party[CHARACTER_IDS[name]];
      return m.hp < m.maxHp;
    });
    if (!needsHeal) return { ok: false, reason: "full-hp" };
  }
  if (!spendCoins(state, item.cost)) return { ok: false, reason: "insufficient-coins" };

  if (item.id === "smoothie") {
    for (const name of CHARACTERS) {
      const m = state.party[CHARACTER_IDS[name]];
      m.hp = Math.round(Math.min(m.maxHp, m.hp + m.maxHp * 0.6) * 100) / 100;
      m.knockedOut = m.hp <= 0;
      m.lastHealthUpdateAt = now;
    }
    return { ok: true, item };
  }
  if (item.id === "shiny-charm") {
    state.buffs.shinyCharges = Math.min(99, (state.buffs.shinyCharges ?? 0) + 3);
    return { ok: true, item, charges: state.buffs.shinyCharges };
  }
  if (item.id === "mystery-box") {
    const species = rollSpecies(random);
    const r = clampNumber(random(), 0, 0.999999, 0);
    const variant = r < 0.06 ? "legendary" : r < 0.28 ? "shiny" : "normal";
    const isNew = !(state.catches[species.id]?.[variant]?.count > 0);
    recordCatch(state, { species: species.id, variant }, now);
    return { ok: true, item, pulled: { species: species.id, variant, isNew } };
  }
  if (item.kind === "upgrade") {
    state.upgrades[item.upgradeKey] = true;
    return { ok: true, item };
  }
  return { ok: true, item };
}

export function buyHomeDecor(state, decorId) {
  const decor = HOME_DECOR.find((entry) => entry.id === decorId);
  if (!decor) return { ok: false, reason: "unknown-decor" };
  if (state.homeDecor.includes(decorId)) return { ok: false, reason: "already-owned" };
  if (!spendCoins(state, decor.cost)) return { ok: false, reason: "insufficient-coins" };
  state.homeDecor.push(decorId);
  return { ok: true, decor };
}

export function availableVariantCount(state, variant) {
  if (!VARIANT_IDS.has(variant)) return 0;
  return SPECIES.reduce((sum, s) => sum + (state.iconInventory[s.id]?.[variant] ?? 0), 0);
}

export function fuseIcons(state, targetSpecies, targetVariant, now = new Date().toISOString()) {
  if (!SPECIES_IDS.has(targetSpecies)) return { ok: false, reason: "invalid-species" };
  const rule = FUSION_COSTS[targetVariant];
  if (!rule) return { ok: false, reason: "invalid-variant" };
  const available = availableVariantCount(state, rule.fromVariant);
  if (available < rule.count) return { ok: false, reason: "insufficient-icons", required: rule.count, available };

  // Spend icons from highest-stock species first so collections stay balanced
  const pools = SPECIES
    .map((s) => ({ id: s.id, count: state.iconInventory[s.id]?.[rule.fromVariant] ?? 0 }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  let remaining = rule.count;
  for (const pool of pools) {
    if (remaining <= 0) break;
    const take = Math.min(pool.count, remaining);
    state.iconInventory[pool.id][rule.fromVariant] -= take;
    remaining -= take;
  }

  const isNew = !(state.catches[targetSpecies]?.[targetVariant]?.count > 0);
  recordCatch(state, { species: targetSpecies, variant: targetVariant }, now);
  state.fusionCount = (state.fusionCount ?? 0) + 1;
  return { ok: true, species: targetSpecies, variant: targetVariant, isNew };
}

export function syncArcadeProgress(state, arcadeRaw = null) {
  let parsed = arcadeRaw;
  if (!parsed && typeof globalThis.localStorage !== "undefined") {
    try {
      parsed = JSON.parse(globalThis.localStorage.getItem(ARCADE_STORAGE_KEY));
    } catch {
      parsed = null;
    }
  }
  const gamesObj = parsed && typeof parsed === "object" && parsed.games && typeof parsed.games === "object"
    ? parsed.games
    : {};
  let gamesPlayed = 0;
  let totalPlays = 0;
  for (const entry of Object.values(gamesObj)) {
    if (!entry || typeof entry !== "object") continue;
    const plays = Number(entry.plays) || 0;
    const hasBest = Number.isFinite(entry.highScore) && entry.highScore > 0;
    if (plays > 0 || hasBest) gamesPlayed += 1;
    totalPlays += Math.max(0, plays);
  }
  const newlyUnlocked = [];
  let coinsEarned = 0;
  for (const milestone of ARCADE_MILESTONES) {
    if (gamesPlayed >= milestone.gamesRequired && !state.arcadeTrophies.includes(milestone.id)) {
      state.arcadeTrophies.push(milestone.id);
      if (claimRewardOnce(state, `arcade:${milestone.id}`, milestone.coins)) {
        coinsEarned += milestone.coins;
      }
      newlyUnlocked.push(milestone);
    }
  }
  return { gamesPlayed, totalPlays, newlyUnlocked, coinsEarned };
}

export function getWorldTimePhase(state, nowMs = Date.now()) {
  const pref = state?.settings?.timeOfDay ?? "auto";
  if (pref === "day" || pref === "sunset" || pref === "night") return pref;
  // Smooth 3-minute cycle: 90s Day -> 45s Sunset -> 45s Night
  const cycleMs = 180_000;
  const slot = ((nowMs % cycleMs) + cycleMs) % cycleMs;
  if (slot < 90_000) return "day";
  if (slot < 135_000) return "sunset";
  return "night";
}

export function hasAllNormal(state) {
  return SPECIES.every((item) => (state.catches[item.id]?.normal?.count ?? 0) > 0);
}

export function availableIconCount(state) {
  return Object.values(state.iconInventory).reduce(
    (total, variants) => total + Object.values(variants).reduce((sum, count) => sum + count, 0),
    0,
  );
}

export function getPartyMember(state, character = state.character) {
  const id = CHARACTER_IDS[character];
  return id ? state.party[id] : null;
}

export function isReadyForBattle(member) {
  return Boolean(member && member.hp >= member.maxHp * 0.25);
}

export function activateCharacter(state, character, now = Date.now()) {
  const memberId = CHARACTER_IDS[character];
  if (!memberId) throw new TypeError("Unknown party character.");
  applyPassiveRegeneration(state, now);
  state.character = character;
  state.level = state.party[memberId].level;
  return state.party[memberId];
}

export function allCharactersKnockedOut(state) {
  return CHARACTERS.every((name) => state.party[CHARACTER_IDS[name]].hp <= 0);
}

export function applyPassiveRegeneration(state, now = Date.now(), paused = false) {
  const nowMs = now instanceof Date ? now.getTime() : typeof now === "string" ? Date.parse(now) : now;
  if (!Number.isFinite(nowMs)) throw new TypeError("Health regeneration requires a valid timestamp.");
  const nowIso = new Date(nowMs).toISOString();
  const companionMultiplier = getCompanionBuff(state).regenMultiplier;
  const sofaMultiplier = state.homeDecor?.includes("plush-sofa") ? 1.15 : 1;
  const bonusMultiplier = companionMultiplier * sofaMultiplier;
  let healed = false;
  for (const name of CHARACTERS) {
    const member = state.party[CHARACTER_IDS[name]];
    const lastMs = Date.parse(member.lastHealthUpdateAt);
    if (paused) {
      member.lastHealthUpdateAt = new Date(Math.max(Number.isFinite(lastMs) ? lastMs : nowMs, nowMs)).toISOString();
      continue;
    }
    if (!Number.isFinite(lastMs) || nowMs < lastMs) {
      member.lastHealthUpdateAt = Number.isFinite(lastMs) ? new Date(lastMs).toISOString() : nowIso;
      continue;
    }
    const elapsed = Math.min(MAX_OFFLINE_REGEN_MS, nowMs - lastMs);
    const active = name === state.character;
    const rate = (active ? 0.01 : 0.02) * bonusMultiplier;
    const before = member.hp;
    member.hp = Math.round(Math.min(member.maxHp, member.hp + elapsed / HEALTH_REGEN_INTERVAL_MS * member.maxHp * rate) * 100) / 100;
    member.knockedOut = member.hp <= 0;
    member.lastHealthUpdateAt = nowIso;
    if (member.hp > before) healed = true;
  }
  return healed;
}

export function recoverPartyEmergency(state, now = Date.now()) {
  if (!allCharactersKnockedOut(state)) return false;
  const nowMs = now instanceof Date ? now.getTime() : typeof now === "string" ? Date.parse(now) : now;
  if (!Number.isFinite(nowMs)) throw new TypeError("Emergency recovery requires a valid timestamp.");
  const timestamp = new Date(nowMs).toISOString();
  for (const name of CHARACTERS) {
    const member = state.party[CHARACTER_IDS[name]];
    member.hp = Math.round(member.maxHp * 0.25 * 100) / 100;
    member.knockedOut = false;
    member.lastHealthUpdateAt = timestamp;
  }
  return true;
}

export function levelUpCharacter(state, selections, character = state.character) {
  const memberId = CHARACTER_IDS[character];
  const currentLevel = memberId ? state.party[memberId].level : state.level;
  if (currentLevel >= MAX_CHARACTER_LEVEL) return { ok: false, reason: "max-level" };
  if (!Array.isArray(selections)) return { ok: false, reason: "invalid" };

  const selectedCounts = new Map();
  let total = 0;
  for (const selection of selections) {
    if (!selection || !SPECIES_IDS.has(selection.species) || !VARIANT_IDS.has(selection.variant)
      || !Number.isInteger(selection.count) || selection.count < 0) {
      return { ok: false, reason: "invalid" };
    }
    if (!selection.count) continue;
    const key = `${selection.species}:${selection.variant}`;
    selectedCounts.set(key, (selectedCounts.get(key) ?? 0) + selection.count);
    total += selection.count;
  }
  if (total !== ICONS_PER_LEVEL) return { ok: false, reason: "count" };

  for (const [key, count] of selectedCounts) {
    const [species, variant] = key.split(":");
    if ((state.iconInventory[species]?.[variant] ?? 0) < count) return { ok: false, reason: "unavailable" };
  }
  for (const [key, count] of selectedCounts) {
    const [species, variant] = key.split(":");
    state.iconInventory[species][variant] -= count;
  }
  const level = currentLevel + 1;
  if (memberId) {
    const member = state.party[memberId];
    const oldMaxHp = member.maxHp;
    const missingHp = Math.max(0, oldMaxHp - member.hp);
    const stats = getCharacterStats(level);
    member.level = level;
    member.maxHp = stats.maxHp;
    member.hp = Math.round(Math.max(0, stats.maxHp - missingHp) * 100) / 100;
    member.attackMin = stats.attackMin;
    member.attackMax = stats.attackMax;
    member.defense = stats.defense;
    member.knockedOut = member.hp <= 0;
    state.level = level;
  } else {
    state.level = level;
  }
  return { ok: true, level };
}

export function claimRewardOnce(state, rewardId, coins) {
  if (state.claimedRewards.includes(rewardId)) return false;
  addCoins(state, coins);
  state.claimedRewards.push(rewardId);
  return true;
}

export function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

export function isWalkable(x, y, radius = 0) {
  const checks = radius > 0
    ? [[x, y], [x - radius, y], [x + radius, y], [x, y - radius], [x, y + radius]]
    : [[x, y]];
  if (checks.some(([px, py]) => !pointInPolygon(px, py, WALKABLE_LAND))) return false;
  return !SOLID_POLYGONS.some((polygon) => circleIntersectsPolygon(x, y, radius, polygon));
}

function circleIntersectsPolygon(x, y, radius, polygon) {
  if (pointInPolygon(x, y, polygon)) return true;
  if (radius <= 0) return false;
  for (let i = 0; i < polygon.length; i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[(i + 1) % polygon.length];
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSq = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / lengthSq));
    const px = ax + t * dx;
    const py = ay + t * dy;
    if ((x - px) ** 2 + (y - py) ** 2 <= radius ** 2) return true;
  }
  return false;
}
