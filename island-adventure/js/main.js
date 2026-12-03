import {
  ARCADE_GAMES,
  BUILDINGS,
  ENCOUNTER_ZONES,
  GUIDE,
  MAP,
  MEMBER_HANGOUTS,
  PLAYER_RADIUS,
  SPAWN,
  SOLID_POLYGONS,
  TREE_CANOPIES,
  WALKABLE_LAND,
} from "./map-config.js";
import {
  ARCADE_MILESTONES,
  CHARACTERS,
  CHARACTER_IDS,
  FUSION_COSTS,
  HOME_DECOR,
  ICONS_PER_LEVEL,
  MAX_CHARACTER_LEVEL,
  SAVE_VERSION,
  SAVE_KEY,
  SHOP_ITEMS,
  SPECIES,
  VARIANTS,
  addCoins,
  activateCharacter,
  allCharactersKnockedOut,
  applyPassiveRegeneration,
  availableIconCount,
  availableVariantCount,
  buyHomeDecor,
  buyShopItem,
  claimRewardOnce,
  createInitialState,
  equipCompanion,
  fuseIcons,
  getCompanionBuff,
  getPartyMember,
  getWorldTimePhase,
  hasAllNormal,
  isReadyForBattle,
  levelUpCharacter,
  loadSave,
  localDate,
  normalizeSave,
  recordCatch,
  recoverPartyEmergency,
  rollSpecies,
  rollZoneSpecies,
  saveState,
  syncArcadeProgress,
  totalCatchCount,
  totalDiscovered,
} from "./game-state.js";
import {
  createBattle,
  GUARD_MONSTERS,
  MEMBER_SKILLS,
  TOWER_BOSSES,
  explorerAttack,
  finishBattleTurn,
  getExplorerAttackRange,
  getExplorerMaxHp,
  getMonsterStats,
  getMonsterAttackRange,
  getThreatTier,
  judgeActionTiming,
  monsterAttack,
  getRarityChances,
  rollIconRarity,
  rollMonsterLevel,
} from "./battle.js";
import { AMBIENT_TRACKS, createAudio } from "./audio.js";
import {
  findEncounterZone,
  findNearbyBuilding,
  findNearbyMemberNpc,
  getFastTravelTarget,
  inGuideRange,
  movePlayer,
  nearestSafePosition,
  stepCompanionFollower,
  updateCamera,
} from "./world.js";
import {
  createBeatmap,
  createRhythmSession,
  endRhythmSession,
  getRhythmStats,
  getVisibleNotes,
  judgePress,
  pauseRhythmSession,
  resumeRhythmSession,
  startRhythmSession,
  updateRhythmSession,
} from "./rhythm.js";

const QUESTS = [
  { id: "first-catch", title: "A Star for the Road", description: "Collect your first member icon.", objective: "Collect any guarded icon.", coins: 8, done: (state) => totalCatchCount(state) >= 1 },
  { id: "three-catches", title: "A Growing Collection", description: "Collect three icons.", objective: "Collect any three wild icons.", coins: 10, done: (state) => totalCatchCount(state) >= 3 },
  { id: "island-tour", title: "Island Explorer", description: "Visit three island destinations.", objective: "Discover three distinct buildings.", coins: 12, done: (state) => state.discoveredLocations.length >= 3 },
  { id: "dance-time", title: "Find Your Rhythm", description: "Complete a Dance Studio challenge.", objective: "Clear one rhythm chart at 60% accuracy.", coins: 10, done: (state) => state.danceRewards.length > 0 },
  { id: "companion-bond", title: "Side by Side", description: "Walk with a companion pet.", objective: "Equip any collected icon as your Companion Pet.", coins: 12, done: (state) => Boolean(state.companion) },
  { id: "tower-trial", title: "Portal Challenger", description: "Conquer a Boss Tower guardian.", objective: "Clear at least Wave 1 in the Challenge Portal Boss Tower.", coins: 15, done: (state) => (state.tower?.bestWave ?? 0) >= 1 },
  { id: "secret-star", title: "The Secret of the Monument", description: "Complete the unlocked KAIA Dex milestone.", objective: "Discover eight unique collectibles.", coins: 16, done: (state) => isMysteryUnlocked(state) && totalDiscovered(state) >= 8 },
];

const ACHIEVEMENTS = [
  { id: "first-catch", title: "First Collection", description: "Collect your first icon.", coins: 4, done: (state) => totalCatchCount(state) >= 1 },
  { id: "all-normal", title: "Five Friends", description: "Collect all five Normal icons.", coins: 10, done: hasAllNormal },
  { id: "first-shiny", title: "A Little Sparkle", description: "Discover a Shiny collectible.", coins: 6, done: (state) => countVariant(state, "shiny") > 0 },
  { id: "first-legendary", title: "Legendary Discovery", description: "Discover a Legendary collectible.", coins: 10, done: (state) => countVariant(state, "legendary") > 0 },
  { id: "five-places", title: "Island Cartographer", description: "Visit five destinations.", coins: 6, done: (state) => state.discoveredLocations.length >= 5 },
  { id: "dance-star", title: "Dance Star", description: "Win a Dance Studio challenge.", coins: 6, done: (state) => state.danceRewards.length > 0 },
  { id: "daily-star", title: "Daily Discovery", description: "Claim a daily challenge reward.", coins: 5, done: (state) => state.daily.claimed },
  { id: "first-fusion", title: "Starlight Alchemist", description: "Fuse duplicate icons at the Mystery Monument.", coins: 10, done: (state) => (state.fusionCount ?? 0) >= 1 },
  { id: "tower-victor", title: "Tower Sovereign", description: "Clear all 5 waves of the Challenge Portal Boss Tower.", coins: 25, done: (state) => (state.tower?.clears ?? 0) >= 1 },
  { id: "home-stylist", title: "Cozy Headquarters", description: "Collect three HOME decorations.", coins: 10, done: (state) => (state.homeDecor?.length ?? 0) >= 3 },
  { id: "arcade-fan", title: "Arcade Crossover", description: "Unlock any KAIA Arcade trophy at HOME.", coins: 8, done: (state) => (state.arcadeTrophies?.length ?? 0) >= 1 },
  { id: "complete-dex", title: "KAIA Dex Complete", description: "Discover all fifteen collectible variants.", coins: 20, done: (state) => totalDiscovered(state) === 15 },
];

const DAILY_CHALLENGES = [
  { id: "daily-catch", title: "Grassland Discovery", detail: "Collect one icon after winning a battle.", target: 1, action: "collect" },
  { id: "daily-tour", title: "Island Tour", detail: "Visit three different destinations.", target: 3, action: "visit" },
  { id: "daily-dance", title: "Dance Practice", detail: "Win one Dance Studio challenge.", target: 1, action: "dance" },
];

const QUEST_BY_ID = new Map(QUESTS.map((quest) => [quest.id, quest]));
const SPECIES_BY_ID = new Map(SPECIES.map((species) => [species.id, species]));
const VARIANT_BY_ID = new Map(VARIANTS.map((variant) => [variant.id, variant]));
const DIR_KEYS = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};
const DIR_GLYPHS = { up: "↑", down: "↓", left: "←", right: "→" };
const PLAYER_SPEED = 126;
const GRASS_STEP_DISTANCE = 30;
const ENCOUNTER_COOLDOWN_MS = 7000;
const RHYTHM_COUNTDOWN_MS = 2200;
const RHYTHM_APPROACH_MS = 1500;
const BACKUP_DANCER_COMBO = 8;
const FEVER_COMBO = 12;
const RHYTHM_SETTINGS = Object.freeze({
  approachMs: RHYTHM_APPROACH_MS,
  timingWindows: { perfect: 70, great: 130, good: 200 },
  scoring: { perfect: 100, great: 75, good: 40, miss: 0 },
  grades: [
    { grade: "S", minAccuracy: 95 },
    { grade: "A", minAccuracy: 85 },
    { grade: "B", minAccuracy: 75 },
    { grade: "C", minAccuracy: 60 },
    { grade: "D", minAccuracy: 0 },
  ],
});
const RHYTHM_DIFFICULTIES = Object.freeze({
  easy: Object.freeze({ label: "Easy", bpm: 92, beats: 20, pattern: ["left", "up", "right", "down"], chords: [], holds: [] }),
  normal: Object.freeze({ label: "Normal", bpm: 120, beats: 24, pattern: ["left", "down", "right", "up", "left", "right", "down", "up"], chords: [7, 19], holds: [11] }),
  hard: Object.freeze({ label: "Hard", bpm: 148, beats: 32, pattern: ["left", "up", "right", "down", "right", "up", "left", "down"], chords: [5, 9, 13, 21, 25, 29], holds: [7, 17, 27] }),
  encore: Object.freeze({ label: "Encore", bpm: 160, beats: 40, pattern: ["up", "left", "right", "down", "left", "up", "down", "right"], chords: [3, 7, 15, 19, 27, 31, 35, 39], holds: [5, 13, 23, 33] }),
});
const DANCE_TRACK_STYLES = Object.freeze([
  { id: "pop", label: "POSIBLE? Pop" },
  { id: "groove", label: "Sunset Groove" },
  { id: "electro", label: "Electro Encore" },
]);

const canvas = document.getElementById("world-canvas");
const context = canvas.getContext("2d", { alpha: false });
const portrait = document.getElementById("portrait");
const portraitContext = portrait.getContext("2d");
const panel = document.getElementById("panel");
const loading = document.getElementById("loading");
const toast = document.getElementById("toast");
const timeBadge = document.getElementById("time-badge");
const audio = createAudio();
const storage = getStorage();
const loadedSave = loadSave(storage);
let state = loadedSave.state;
let mode = "world";
let mandatoryCharacterChoice = false;
let currentWild = null;
let currentBattle = null;
let towerRun = null;
let grassStepDistance = 0;
let grassSteps = 0;
let nextEncounterSteps = nextGrassThreshold();
let encounterCooldownUntil = 0;
let keysDown = new Set();
let joyInput = { x: 0, y: 0, pointerId: null, reset: null };
let iaArcadeHandle = null;
let camera = { x: SPAWN.x, y: SPAWN.y, zoom: 1.35 };
let companionPos = null;
let viewWidth = 960;
let viewHeight = 540;
let pixelRatio = 1;
let lastFrame = 0;
let frameId = 0;
let animationTime = 0;
let walking = false;
let facing = "down";
let particlePool = [];
let stepSparkleDistance = 0;
let toastTimer = 0;
let settingsSaveTimer = 0;
let dance = null;
let lastRegenTick = 0;
let partyReturnMode = "world";
let selectedDanceDifficulty = "normal";
let selectedDanceStyle = "pop";
let selectedFusionSpecies = "bear";
const danceKeysDown = new Set();
const dancePointerHandled = new WeakSet();
let dexVariant = "normal";
let dexFilter = "all";
let backgroundPaused = false;
let lastSceneLabel = "";
let lastTimeBadgeText = "";

const images = { map: null, canopies: [], characters: {}, icons: {} };
const imageStatus = { map: false, warnings: [] };
const mapUrl = new URL(MAP.image, import.meta.url).href;
const speciesIconUrl = (species) => new URL(species.icon, import.meta.url).href;
const characterUrl = (name) => new URL(`../../public/game-art/posible/characters/${name}.png`, import.meta.url).href;
const debugMode = ["localhost", "127.0.0.1"].includes(location.hostname)
  && new URLSearchParams(location.search).get("debug") === "1";
const audioSettingControls = new Set(["sound-setting", "sfx-volume", "music-volume", "lotte-setting", "time-setting"]);

function getStorage() {
  try { return window.localStorage; }
  catch { return null; }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load ${url}`));
    image.src = url;
  });
}

async function loadAssets() {
  try {
    images.map = await loadImage(mapUrl);
    images.canopies = buildCanopySprites(images.map);
    imageStatus.map = true;
  } catch (error) {
    loading.textContent = "The island map could not be loaded. Check the asset path and reload.";
    console.error(error);
    return false;
  }
  const optionalAssets = [
    ...CHARACTERS.map(async (name) => {
      try { images.characters[name] = await loadImage(characterUrl(name)); }
      catch (error) { imageStatus.warnings.push(error.message); }
    }),
    ...SPECIES.map(async (species) => {
      try { images.icons[species.id] = await loadImage(speciesIconUrl(species)); }
      catch (error) { imageStatus.warnings.push(error.message); }
    }),
  ];
  await Promise.all(optionalAssets);
  loading.hidden = true;
  if (imageStatus.warnings.length) showToast("Some character or icon art could not load; a visual fallback is in use.", 5200);
  return true;
}

function showToast(message, duration = 2800) {
  toast.textContent = message;
  toast.hidden = false;
  document.getElementById("screen-reader-status").textContent = message;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, duration);
}

function setSavedLabel(message = "Saved on this device") {
  const label = document.getElementById("save-state");
  label.textContent = message;
  window.setTimeout(() => {
    if (label.textContent === message && message !== "Local save") label.textContent = "Local save";
  }, 2600);
}

function persist(announce = false) {
  state.position = nearestSafePosition(state.position, PLAYER_RADIUS);
  state.lastSavedAt = new Date().toISOString();
  try {
    applyPassiveRegeneration(state, Date.now(), mode === "battle");
    state = saveState(state, storage);
    setSavedLabel("Saved on this device");
    renderHud();
    if (announce) showToast("Your island progress is saved on this device.");
    return true;
  } catch (error) {
    setSavedLabel("Save unavailable");
    showToast(`Progress could not be saved: ${error.message}`, 5000);
    return false;
  }
}

function getDailyChallenge(date = localDate()) {
  const dayNumber = Number(date.replaceAll("-", ""));
  return DAILY_CHALLENGES[(dayNumber % DAILY_CHALLENGES.length)];
}

function ensureDaily() {
  const today = localDate();
  const challenge = getDailyChallenge(today);
  if (state.daily.date !== today || state.daily.id !== challenge.id) {
    state.daily = { date: today, id: challenge.id, progress: 0, claimed: false };
  }
}

function updateDaily(action, amount = 1) {
  ensureDaily();
  const challenge = getDailyChallenge(state.daily.date);
  if (state.daily.claimed || challenge.action !== action) return;
  state.daily.progress = Math.min(challenge.target, state.daily.progress + amount);
}

function countVariant(save, variant) {
  return Object.values(save.catches).reduce((sum, entries) => sum + (entries[variant]?.count ? 1 : 0), 0);
}

function isMysteryUnlocked(save = state) {
  return save.unlockedLocations.includes("mystery-secret");
}

function updateUnlocks() {
  if (hasAllNormal(state) && state.discoveredLocations.length >= 5 && !isMysteryUnlocked()) {
    state.unlockedLocations.push("mystery-secret");
    showToast("The Mystery Monument lights up. A secret challenge is now available!", 4400);
    audio.play("shiny");
  }
}

function questAvailable(questId) {
  const order = QUESTS.findIndex((quest) => quest.id === questId);
  if (questId === "secret-star") return isMysteryUnlocked(state);
  if (questId === "companion-bond") return totalCatchCount(state) >= 1;
  if (questId === "tower-trial") return state.discoveredLocations.includes("challenge") || totalCatchCount(state) >= 2;
  if (order <= 0) return true;
  return state.quests[QUESTS[order - 1].id] === "claimed";
}

function updateQuests() {
  for (const quest of QUESTS) {
    if (state.quests[quest.id] === "claimed") continue;
    if (state.quests[quest.id] === "not-started" && questAvailable(quest.id)) state.quests[quest.id] = "active";
    if (state.quests[quest.id] === "active" && quest.done(state)) state.quests[quest.id] = "completed";
  }
}

function awardAchievement(achievement) {
  if (state.achievements.includes(achievement.id)) return;
  state.achievements.push(achievement.id);
  claimRewardOnce(state, `achievement:${achievement.id}`, achievement.coins);
  audio.play("reward");
  showToast(`Achievement unlocked: ${achievement.title} · +${achievement.coins} Star Coins`, 4000);
}

function checkAchievements() {
  for (const achievement of ACHIEVEMENTS) {
    if (achievement.done(state)) awardAchievement(achievement);
  }
}

function checkArcadeSync(silent = true) {
  const sync = syncArcadeProgress(state);
  if (sync.newlyUnlocked.length > 0) {
    persist();
    audio.play("legendary");
    const titles = sync.newlyUnlocked.map((m) => m.title).join(", ");
    showToast(`Arcade Milestone Unlocked: ${titles} (+${sync.coinsEarned} Star Coins)!`, 4800);
  } else if (!silent && sync.gamesPlayed > 0) {
    showToast(`Synced ${sync.gamesPlayed} played KAIA Arcade games (${sync.totalPlays} total plays).`);
  }
  return sync;
}

function refreshProgression() {
  ensureDaily();
  updateUnlocks();
  updateQuests();
  checkAchievements();
  renderHud();
}

function updateTimeBadge() {
  if (!timeBadge) return;
  const phase = getWorldTimePhase(state);
  const modeSuffix = state.settings.timeOfDay === "auto" ? "" : " · PINNED";
  const text = phase === "night"
    ? `🌙 NIGHT · +RARE${modeSuffix}`
    : phase === "sunset"
      ? `🌇 SUNSET · +COINS${modeSuffix}`
      : `☀ DAY${modeSuffix}`;
  if (text !== lastTimeBadgeText) {
    lastTimeBadgeText = text;
    timeBadge.textContent = text;
    timeBadge.dataset.phase = phase;
  }
}

function cycleTimeOfDay() {
  const order = ["auto", "day", "sunset", "night"];
  const current = state.settings.timeOfDay || "auto";
  const next = order[(order.indexOf(current) + 1) % order.length];
  state.settings.timeOfDay = next;
  updateTimeBadge();
  persist();
  audio.play("ui");
  const descriptions = {
    auto: "Island Time: Auto Cycle (Day → Sunset → Night)",
    day: "Island Time pinned to Sunny Day",
    sunset: "Island Time pinned to Golden Sunset (+1 bonus Coin in battles)",
    night: "Island Time pinned to Starry Night (boosted rare icon & Shadow Golem sightings)",
  };
  showToast(descriptions[next]);
}

function renderHud() {
  const character = state.character;
  const member = getPartyMember(state, character);
  const compBuff = getCompanionBuff(state);
  document.getElementById("hud-character").textContent = character ? `${character} · Lv. ${state.level}` : "Choose a character";
  const partyButton = document.getElementById("party-button");
  if (partyButton) {
    partyButton.textContent = member ? `Party ${Math.ceil(member.hp)}` : "Party";
    partyButton.setAttribute("aria-label", member ? `Manage party. ${character}, level ${member.level}, ${Math.ceil(member.hp)} of ${member.maxHp} HP` : "Manage party");
  }
  document.getElementById("hud-coins").textContent = String(state.coins);
  document.getElementById("hud-dex").textContent = `${totalDiscovered(state)} / 15`;
  document.getElementById("side-dex-count").textContent = `${totalDiscovered(state)} / 15`;
  const sideCompanion = document.getElementById("side-companion-label");
  if (sideCompanion) {
    sideCompanion.textContent = compBuff.active ? compBuff.label : "None";
  }
  updateTimeBadge();

  const activeQuestItem = QUESTS.find((quest) => state.quests[quest.id] === "active" || state.quests[quest.id] === "completed");
  const questTitle = document.getElementById("quest-title");
  const questDescription = document.getElementById("quest-description");
  const progressBar = document.getElementById("quest-progress");
  const progressLabel = document.getElementById("quest-progress-label");
  if (!activeQuestItem) {
    questTitle.textContent = "All quests complete";
    questDescription.textContent = "Conquer the Boss Tower, fuse rare icons, and complete the KAIA Dex!";
    progressBar.style.width = "100%";
    progressLabel.textContent = "Complete";
  } else {
    const progress = questProgress(activeQuestItem.id);
    questTitle.textContent = activeQuestItem.title;
    questDescription.textContent = activeQuestItem.objective;
    progressBar.style.width = `${Math.round(progress.value / Math.max(1, progress.target) * 100)}%`;
    progressLabel.textContent = `${progress.value} / ${progress.target}`;
  }
  if (character && images.characters[character]) {
    portraitContext.clearRect(0, 0, portrait.width, portrait.height);
    portraitContext.imageSmoothingEnabled = false;
    portraitContext.drawImage(images.characters[character], 0, 0, 160, 176, 1, 0, 46, 48);
  } else {
    portraitContext.clearRect(0, 0, portrait.width, portrait.height);
  }
}

function questProgress(id) {
  if (id === "first-catch") return { value: Math.min(1, totalCatchCount(state)), target: 1 };
  if (id === "three-catches") return { value: Math.min(3, totalCatchCount(state)), target: 3 };
  if (id === "island-tour") return { value: Math.min(3, state.discoveredLocations.length), target: 3 };
  if (id === "dance-time") return { value: Math.min(1, state.danceRewards.length), target: 1 };
  if (id === "companion-bond") return { value: state.companion ? 1 : 0, target: 1 };
  if (id === "tower-trial") return { value: Math.min(1, state.tower?.bestWave ?? 0), target: 1 };
  if (id === "secret-star") return { value: Math.min(8, totalDiscovered(state)), target: 8 };
  return { value: 0, target: 1 };
}

function present(title, subtitle, body, options = {}) {
  const { mode: nextMode = "menu", closeLabel = "Close", hideClose = false, hideFooter = false } = options;
  mode = nextMode;
  panel.dataset.mode = nextMode;
  panel.classList.toggle("is-battle-mode", nextMode === "battle");
  panel.innerHTML = `
    <header class="dialog-head">
      <div><h2 id="panel-title">${escapeHtml(title)}</h2>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}</div>
      ${hideClose ? "" : `<button class="dialog-close" type="button" data-action="close" aria-label="${escapeHtml(closeLabel)}">×</button>`}
    </header>
    <div class="dialog-body">${body}</div>
    ${hideClose || hideFooter ? "" : `<footer class="dialog-footer"><button class="ui-button quiet" type="button" data-action="close">${escapeHtml(closeLabel)}</button></footer>`}
  `;
  if (!panel.open) panel.showModal();
  const firstButton = panel.querySelector("button:not(:disabled), a[href]");
  firstButton?.focus({ preventScroll: true });
}

function closePanel() {
  if (mandatoryCharacterChoice) return;
  if (currentWild && mode === "encounter" && panel.querySelector("#panel-title")?.textContent === "Character Party") {
    openEncounterPreview();
    return;
  }
  if (towerRun && mode === "tower-party") {
    openTowerIntermission();
    return;
  }
  if (currentWild || towerRun) runFromEncounter();
  else if (dance) leaveDance();
  else {
    panel.close();
    mode = "world";
    canvas.focus({ preventScroll: true });
  }
}

function applyEncounterCooldown() {
  state.encounterCooldownUntil = Date.now() + ENCOUNTER_COOLDOWN_MS;
  encounterCooldownUntil = performance.now() + ENCOUNTER_COOLDOWN_MS;
}

function runFromEncounter() {
  const activeCharacter = currentWild?.battleCharacter || towerRun?.battleCharacter;
  if (currentBattle && activeCharacter) storeBattleHealth(activeCharacter);
  const wasTower = Boolean(towerRun);
  currentWild = null;
  currentBattle = null;
  towerRun = null;
  if (!wasTower) {
    applyEncounterCooldown();
    grassSteps = 0;
    grassStepDistance = 0;
  }
  panel.close();
  mode = "world";
  persist();
  showToast(wasTower ? "Exited the Boss Tower safely. Your earned rewards are kept!" : "You stepped away safely. The island is still waiting.");
  audio.play("ui");
  canvas.focus({ preventScroll: true });
}

function storeBattleHealth(characterName = currentWild?.battleCharacter || towerRun?.battleCharacter) {
  if (!currentBattle || !characterName) return;
  const member = getPartyMember(state, characterName);
  if (!member) return;
  member.hp = Math.round(Math.max(0, Math.min(member.maxHp, currentBattle.explorerHp)) * 100) / 100;
  member.knockedOut = member.hp <= 0;
  applyPassiveRegeneration(state, Date.now(), true);
  persist();
}

function characterPicker(mandatory = false) {
  if (!mandatory) {
    openParty("menu");
    return;
  }
  mandatoryCharacterChoice = mandatory;
  const cards = CHARACTERS.map((name) => {
    const skill = MEMBER_SKILLS[name];
    return `
      <button class="character-choice${name === state.character ? " selected" : ""}" type="button" data-action="select-character" data-character="${name}" aria-label="Choose ${name}">
        <span class="character-sprite" style="background-image:url('${escapeHtml(characterUrl(name))}');background-size:192px 52.8px"></span>
        <strong>${escapeHtml(name)}</strong>
        <small>${skill.icon} ${escapeHtml(skill.name)}</small>
        <small>Lv. ${getPartyMember(state, name).level} · ${Math.ceil(getPartyMember(state, name).hp)} HP</small>
      </button>`;
  }).join("");
  present("Choose your explorer", "Each KAIA member has a unique Signature Skill in battle. You can switch anytime!", `<div class="character-grid">${cards}</div>`, { hideClose: true });
}

function partyStatus(name, member) {
  if (member.hp <= 0) return { id: "knocked-out", label: "Knocked Out" };
  if (!isReadyForBattle(member)) return { id: "recovering", label: "Recovering" };
  if (member.hp / member.maxHp < 0.5) return { id: "low", label: "Low HP" };
  if (name === state.character) return { id: "active", label: "Active" };
  return { id: "ready", label: "Ready for Battle" };
}

function openParty(returnMode = mode === "encounter" ? "encounter" : "menu") {
  partyReturnMode = returnMode;
  const cards = CHARACTERS.map((name) => {
    const member = getPartyMember(state, name);
    const status = partyStatus(name, member);
    const percent = Math.max(0, Math.min(100, member.hp / member.maxHp * 100));
    const icon = SPECIES.find((species) => species.member === name);
    const skill = MEMBER_SKILLS[name];
    const isActive = name === state.character;
    return `<article class="party-member ${status.id}${isActive ? " is-active" : ""}">
      <div class="party-member-head">
        <span class="party-portrait" style="background-image:url('${escapeHtml(characterUrl(name))}')" aria-hidden="true"></span>
        ${icon ? `<img class="party-member-icon" src="${escapeHtml(speciesIconUrl(icon))}" alt="${escapeHtml(name)} member icon">` : ""}
        <span class="party-member-name"><strong>${escapeHtml(name)}</strong><small>Lv. ${member.level} · ${skill.icon} ${escapeHtml(skill.name)}</small></span>
        <span class="party-status ${status.id}">${status.label}</span>
      </div>
      <div class="party-hp-copy"><span>HP</span><strong>${Math.ceil(member.hp)} / ${member.maxHp}</strong></div>
      <div class="health-track party-health" role="progressbar" aria-label="${escapeHtml(name)} health" aria-valuemin="0" aria-valuemax="${member.maxHp}" aria-valuenow="${Math.floor(member.hp)}"><span style="width:${percent}%"></span></div>
      <div class="party-member-footer">
        <small>ATK ${member.attackMin}–${member.attackMax} · DEF ${member.defense}</small>
        <button class="ui-button ${isActive ? "quiet" : "primary"}" type="button" data-action="switch-character" data-character="${escapeHtml(name)}" ${isActive ? "disabled" : ""}>${isActive ? "Active" : "Switch"}</button>
      </div>
    </article>`;
  }).join("");
  const allOut = allCharactersKnockedOut(state);
  const body = `
    <p class="dialog-copy">Each explorer keeps their own level, health, and Signature Skill. Inactive explorers regenerate HP twice as fast!</p>
    ${allOut ? `<div class="notice warn">Everyone is knocked out. Use Emergency Rest or grab a Star Berry Smoothie at the Star Market!</div>` : ""}
    <div class="party-grid">${cards}</div>
    ${allOut ? `<div class="button-row"><button class="ui-button primary" type="button" data-action="emergency-recovery">Emergency Rest · recover to 25% HP</button></div>` : ""}
    ${returnMode === "encounter" ? `<div class="button-row"><button class="ui-button quiet" type="button" data-action="return-to-encounter">Back to monster</button></div>` : ""}
    ${returnMode === "tower" ? `<div class="button-row"><button class="ui-button primary" type="button" data-action="tower-continue">Back to Boss Tower</button></div>` : ""}
  `;
  const panelMode = returnMode === "encounter" ? "encounter" : returnMode === "tower" ? "tower-party" : "menu";
  present("Character Party", "Switch explorers anytime outside active turns.", body, { mode: panelMode });
}

function switchCharacter(name) {
  if (!CHARACTERS.includes(name) || mode === "battle") return;
  const returnMode = partyReturnMode;
  activateCharacter(state, name);
  persist();
  refreshProgression();
  audio.play("ui");
  if (returnMode === "encounter" && currentWild) {
    openEncounterPreview();
    return;
  }
  if (returnMode === "tower" && towerRun) {
    openTowerIntermission();
    return;
  }
  if (returnMode === "world") {
    panel.close();
    mode = "world";
    canvas.focus({ preventScroll: true });
    showToast(`${name} is now leading the adventure!`);
    return;
  }
  openParty("menu");
}

function returnToEncounter() {
  if (currentWild && mode === "encounter") openEncounterPreview();
}

function openRecovery() {
  state.position = { ...SPAWN };
  updateSceneLabel();
  persist();
  present("Everyone needs a rest", "You were returned safely to HOME. No icons, coins, or levels were lost.", `
    <div class="notice warn">All five explorers are recovering. Their health will regenerate while you are outside combat, or you can drink a Smoothie at the Star Market.</div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="menu-open" data-panel="party">Open Character Party</button>
      <button class="ui-button quiet" type="button" data-action="emergency-recovery">Emergency Rest · 25% HP</button>
    </div>
  `);
}

function openMenu() {
  if (mode !== "world" || panel.open) return;
  audio.play("ui");
  const compBuff = getCompanionBuff(state);
  const cards = [
    ["dex", "▣", "KAIA Dex", `${totalDiscovered(state)} of 15 discovered`],
    ["companion", "🐾", "Companion Pet", compBuff.active ? compBuff.label : "Equip a follower icon"],
    ["history", "◉", "Icon Inventory", `${availableIconCount(state)} available copies`],
    ["quests", "✧", "Quests", "Story quests and daily challenge"],
    ["achievements", "★", "Achievements", `${state.achievements.length} / ${ACHIEVEMENTS.length} unlocked`],
    ["map", "⌖", "Island Map & Warp", "Fast travel & biome guide"],
    ["party", "♟", "Character Party", "Switch explorer & view skills"],
    ["profile", "☺", "Explorer Profile", `${state.character ?? "Explorer"} · Level ${state.level}`],
    ["settings", "⚙", "Settings", "Sound, Time of Day, Lotte Mode"],
  ];
  const body = `
    <div class="menu-grid">${cards.map(([id, icon, title, detail]) => `
      <button class="menu-card" type="button" data-action="menu-open" data-panel="${id}">
        <span aria-hidden="true">${icon}</span><strong>${title}</strong><small>${escapeHtml(detail)}</small>
      </button>`).join("")}</div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="save">Save checkpoint</button>
      <button class="ui-button quiet" type="button" data-action="export-save">Export save JSON</button>
      <button class="ui-button quiet" type="button" data-action="import-save">Import save JSON</button>
      <button class="ui-button quiet" type="button" data-action="reset-save">Reset this game</button>
      <a class="ui-button quiet" href="../index.html">Return to Arcade</a>
    </div>`;
  present("Island Menu", "Progress autosaves locally; other arcade games keep their own saves.", body);
}

function openCompanion() {
  const current = state.companion;
  const buff = getCompanionBuff(state);
  const discoveredCards = SPECIES.flatMap((species) => VARIANTS.map((variant) => {
    const count = state.catches[species.id]?.[variant.id]?.count ?? 0;
    if (!count) return "";
    const equipped = current?.species === species.id && current?.variant === variant.id;
    const previewState = { companion: { species: species.id, variant: variant.id } };
    const perk = getCompanionBuff(previewState);
    return `<article class="companion-card ${variant.id}${equipped ? " is-equipped" : ""}">
      <img src="${escapeHtml(speciesIconUrl(species))}" alt="${escapeHtml(variant.name)} ${escapeHtml(species.name)}">
      <div class="companion-card-copy">
        <span class="rarity ${variant.id}">${escapeHtml(variant.name)}</span>
        <strong>${escapeHtml(species.name)} · ${escapeHtml(species.perkName)}</strong>
        <small>${escapeHtml(perk.summary)}</small>
      </div>
      <button class="ui-button ${equipped ? "quiet" : "primary"}" type="button" data-action="equip-companion" data-species="${species.id}" data-variant="${variant.id}">
        ${equipped ? "Unequip" : "Equip"}
      </button>
    </article>`;
  })).filter(Boolean).join("");

  present("Companion Pet", "Equipped icons float beside you on the island and grant passive bonuses!", `
    <div class="notice ${buff.active ? "success" : ""}">
      ${buff.active
        ? `<strong>Active Companion:</strong> ${escapeHtml(buff.label)} (${escapeHtml(buff.perkName)}) — ${escapeHtml(buff.summary)}`
        : "No companion equipped yet. Choose any discovered icon below to walk with you!"}
    </div>
    <div class="companion-list">
      ${discoveredCards || "<p class='dialog-copy'>Collect your first guarded icon in the rustling grass (or open a Mystery Capsule at the Star Market) to unlock companions!</p>"}
    </div>
  `);
}

function handleEquipCompanion(species, variant) {
  const isSame = state.companion?.species === species && state.companion?.variant === variant;
  const result = isSame ? equipCompanion(state, null) : equipCompanion(state, species, variant);
  if (!result.ok) {
    showToast("Discover that icon first before equipping it as a companion.");
    return;
  }
  companionPos = { x: state.position.x, y: state.position.y };
  refreshProgression();
  persist();
  audio.play(result.companion ? "shiny" : "ui");
  showToast(result.companion ? `${getCompanionBuff(state).label} is now following you!` : "Companion rested back into your collection.");
  openCompanion();
}

function openMemberNpc(npc) {
  const today = localDate();
  const cheeredToday = state.memberCheers?.[npc.character] === today;
  const memberStats = getPartyMember(state, npc.character);
  const skill = MEMBER_SKILLS[npc.character];
  const icon = SPECIES.find((s) => s.member === npc.character);
  present(`${npc.character} · ${npc.spot}`, `Fellow Explorer · Level ${memberStats.level} · ${Math.ceil(memberStats.hp)}/${memberStats.maxHp} HP`, `
    <div class="npc-dialog-card">
      <span class="party-portrait" style="background-image:url('${escapeHtml(characterUrl(npc.character))}')" aria-hidden="true"></span>
      ${icon ? `<img class="party-member-icon" src="${escapeHtml(speciesIconUrl(icon))}" alt="">` : ""}
      <div>
        <p class="dialog-copy" style="margin-bottom:6px">“${escapeHtml(npc.line)}”</p>
        <small style="color:#ffd88a;font-family:monospace">${skill.icon} Signature Skill: <strong>${escapeHtml(skill.name)}</strong> — ${escapeHtml(skill.description)}</small>
      </div>
    </div>
    <div class="notice ${cheeredToday ? "" : "success"}">
      ${cheeredToday
        ? `You already received ${escapeHtml(npc.character)}'s daily Friendship Cheer today. Come back tomorrow!`
        : `<strong>Daily Friendship Cheer available!</strong> Chat with ${escapeHtml(npc.character)} for +6 Star Coins and +20% HP recovery.`}
    </div>
    <div class="button-row">
      <button class="ui-button success" type="button" data-action="member-cheer" data-character="${escapeHtml(npc.character)}" ${cheeredToday ? "disabled" : ""}>
        ${cheeredToday ? "Cheer Claimed Today" : `Receive Cheer (+6 Coins & Heal)`}
      </button>
      <button class="ui-button primary" type="button" data-action="switch-character-world" data-character="${escapeHtml(npc.character)}">
        Tag In ${escapeHtml(npc.character)}
      </button>
    </div>
  `);
}

function claimMemberCheer(characterName) {
  const npc = MEMBER_HANGOUTS.find((item) => item.character === characterName);
  if (!npc) return;
  const today = localDate();
  if (state.memberCheers[characterName] === today) return;
  state.memberCheers[characterName] = today;
  addCoins(state, 6);
  const active = getPartyMember(state);
  if (active) {
    active.hp = Math.round(Math.min(active.maxHp, active.hp + active.maxHp * 0.2) * 100) / 100;
    active.knockedOut = false;
  }
  refreshProgression();
  persist();
  audio.play("reward");
  showToast(`${characterName} cheered you on! +6 Star Coins & +20% HP restored.`);
  openMemberNpc(npc);
}

function openHome() {
  const sync = checkArcadeSync(true);
  const ownedDecor = new Set(state.homeDecor);
  const hasJukebox = ownedDecor.has("jukebox");

  const roomBadges = HOME_DECOR.map((decor) => {
    const unlocked = ownedDecor.has(decor.id);
    return `<span class="room-item ${unlocked ? "owned" : "locked"}" title="${escapeHtml(decor.name)}">${decor.icon} <small>${escapeHtml(decor.name)}</small></span>`;
  }).join("");

  const trophyShelf = ARCADE_MILESTONES.map((milestone) => {
    const unlocked = state.arcadeTrophies.includes(milestone.id);
    return `<article class="trophy-card ${unlocked ? "unlocked" : "locked"}">
      <span class="trophy-icon">${unlocked ? milestone.trophyIcon : "🔒"}</span>
      <div>
        <strong>${escapeHtml(milestone.title)}</strong>
        <small>${escapeHtml(milestone.detail)} · +${milestone.coins} Coins</small>
      </div>
    </article>`;
  }).join("");

  const decorShop = HOME_DECOR.map((decor) => {
    const owned = ownedDecor.has(decor.id);
    const canAfford = state.coins >= decor.cost;
    return `<article class="shop-card ${owned ? "owned" : ""}">
      <span class="shop-icon">${decor.icon}</span>
      <div class="shop-copy">
        <strong>${escapeHtml(decor.name)}</strong>
        <small>${escapeHtml(decor.description)}</small>
      </div>
      <button class="ui-button ${owned ? "quiet" : "primary"}" type="button" data-action="buy-decor" data-decor="${decor.id}" ${owned || !canAfford ? "disabled" : ""}>
        ${owned ? "Placed" : `${decor.cost} ✦`}
      </button>
    </article>`;
  }).join("");

  const jukeboxRow = AMBIENT_TRACKS.map((track) => {
    const active = state.settings.homeTrack === track.id;
    return `<button class="ui-button ${active ? "primary" : "quiet"}" type="button" data-action="select-jukebox" data-track="${track.id}" ${!hasJukebox && track.id !== 0 ? "disabled" : ""}>
      🎵 ${escapeHtml(track.name)}${active ? " · Playing" : ""}
    </button>`;
  }).join("");

  const body = `
    <div class="home-room-showcase">
      <div class="room-header">
        <strong>🏠 ${escapeHtml(state.character ?? "Explorer")}'s Island Lounge</strong>
        <span>${ownedDecor.size} / ${HOME_DECOR.length} Decor · ${state.arcadeTrophies.length} / ${ARCADE_MILESTONES.length} Trophies · ${state.coins} ✦</span>
      </div>
      <div class="room-stage">${roomBadges}</div>
    </div>

    <p class="section-title" style="margin-top:14px">📻 Island Jukebox ${hasJukebox ? "(Unlocked!)" : "(Unlock Chiptune Jukebox below for extra tracks)"}</p>
    <div class="button-row" style="margin-top:6px;margin-bottom:14px">${jukeboxRow}</div>

    <p class="section-title">🏆 KAIA Arcade Crossover Trophies (${sync.gamesPlayed} / 11 Arcade Games Played)</p>
    <div class="trophy-grid">${trophyShelf}</div>

    <p class="section-title" style="margin-top:14px">🛋️ Lounge Decor Catalog</p>
    <div class="shop-list">${decorShop}</div>

    <div class="button-row">
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="companion">🐾 Companion Pet</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="profile">☺ Explorer Profile</button>
      <button class="ui-button quiet" type="button" data-action="tutorial">? How to Play</button>
      <button class="ui-button quiet" type="button" data-action="save">▣ Save Now</button>
    </div>`;
  present("HOME · Lounge & Trophies", "Decorate your headquarters and sync milestones from the 11 KAIA Arcade mini-games!", body);
}

function handleBuyDecor(decorId) {
  const result = buyHomeDecor(state, decorId);
  if (!result.ok) {
    showToast(result.reason === "already-owned" ? "You already placed that decoration!" : "Not enough Star Coins yet.");
    return;
  }
  refreshProgression();
  persist();
  audio.play("reward");
  showToast(`Placed ${result.decor.name} in your HOME lounge!`);
  openHome();
}

function handleSelectJukebox(trackId) {
  const id = Number(trackId);
  if (!Number.isInteger(id) || id < 0 || id > 2) return;
  if (id !== 0 && !state.homeDecor.includes("jukebox")) return;
  state.settings.homeTrack = id;
  audio.setSettings(state.settings);
  persist();
  audio.play("ui");
  showToast(`Now playing: ${AMBIENT_TRACKS[id].name}`);
  openHome();
}

function tutorial() {
  present("How to explore", "Quick guide to Island Adventure v3.", `
    <ol class="guide-list">
      <li>Move with <strong>W/A/S/D</strong>, arrow keys, or touch D-pad. Click the <strong>Time Badge</strong> (top-right) to toggle Day, Sunset, or Night!</li>
      <li>Walk through the <strong>7 themed grass meadows</strong> to battle guardians. Press <strong>Space</strong> when the Battle Timing Cursor hits the gold center for a <strong>1.35× Critical Hit</strong>, and unleash each member's <strong>Signature Skill</strong> at 100% Star Gauge!</li>
      <li>Equip any discovered icon as a floating <strong>Companion Pet</strong> for passive speed, attack, healing, or coin bonuses.</li>
      <li>Spend <strong>Star Coins</strong> at the <strong>Star Market</strong> on Smoothies, Shiny Charms, Mystery Capsules, Sprint Boots, and the Guardian Amulet.</li>
      <li>Visit the <strong>Mystery Monument</strong> to fuse surplus duplicate icons (5 Normal → 1 Shiny, 3 Shiny → 1 Legendary).</li>
      <li>Enter the <strong>Challenge Portal</strong> for the 5-Wave <strong>Boss Tower</strong>, chat with fellow KAIA members hanging out around the island, and warp via the <strong>Island Map</strong>!</li>
    </ol>
    <div class="notice">Fan-made single-player project. Progress is stored locally and can be exported/imported anytime.</div>
  `);
}

function openProfile() {
  const collected = totalCatchCount(state);
  const availableIcons = availableIconCount(state);
  const member = getPartyMember(state);
  const compBuff = getCompanionBuff(state);
  const skill = MEMBER_SKILLS[state.character] ?? MEMBER_SKILLS.Angela;
  const attackRange = getExplorerAttackRange(member?.level ?? state.level, 0, compBuff.attackBonus);
  const bonusDef = (state.upgrades.starAmulet ? 2 : 0) + compBuff.defenseBonus;
  const visited = state.discoveredLocations.map((id) => BUILDINGS.find((building) => building.id === id)?.name).filter(Boolean);
  present("Explorer Profile", "Your island progress belongs to this browser's local save.", `
    <div class="stat-row">
      <span class="stat-chip">Explorer: ${escapeHtml(state.character ?? "Not selected")}</span>
      <span class="stat-chip">Level ${member?.level ?? state.level} / ${MAX_CHARACTER_LEVEL}</span>
      <span class="stat-chip">Battle HP: ${Math.ceil(member?.hp ?? getExplorerMaxHp(state.level))} / ${member?.maxHp ?? getExplorerMaxHp(state.level)}</span>
      <span class="stat-chip">Attack: ${attackRange.min}–${attackRange.max}</span>
      <span class="stat-chip">Defense: ${(member?.defense ?? 0) + bonusDef}</span>
      <span class="stat-chip">Star Coins: ${state.coins}</span>
      <span class="stat-chip">Boss Tower Best: Wave ${state.tower.bestWave} / 5</span>
      <span class="stat-chip">Dex: ${totalDiscovered(state)} / 15</span>
    </div>
    <div class="notice">
      <strong>${skill.icon} Signature Skill — ${escapeHtml(skill.name)}:</strong> ${escapeHtml(skill.description)}
    </div>
    <p class="section-title">Gear & Companion</p>
    <p class="dialog-copy">
      Companion: <strong>${escapeHtml(compBuff.active ? `${compBuff.label} (${compBuff.summary})` : "None equipped")}</strong><br>
      Upgrades: ${state.upgrades.sprintBoots ? "👟 Sprint Boots · " : ""}${state.upgrades.starAmulet ? "🛡️ Guardian Amulet · " : ""}${!state.upgrades.sprintBoots && !state.upgrades.starAmulet ? "Visit Star Market to unlock permanent gear!" : `Shiny Charm charges: ${state.buffs.shinyCharges}`}
    </p>
    <p class="section-title">Places discovered (${visited.length} / ${BUILDINGS.length})</p>
    <p class="dialog-copy">${visited.length ? escapeHtml(visited.join(" · ")) : "Walk up to any building and press E to discover it."}</p>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="upgrade-character" ${state.level >= MAX_CHARACTER_LEVEL || availableIcons < ICONS_PER_LEVEL ? "disabled" : ""}>Level up · use ${ICONS_PER_LEVEL} icons (${availableIcons} avail)</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="companion">🐾 Companion Pet</button>
      <button class="ui-button quiet" type="button" data-action="change-character">Manage party</button>
    </div>
  `);
}

function openIconInventory() {
  const availableIcons = availableIconCount(state);
  const stock = SPECIES.flatMap((species) => VARIANTS.map((variant) => {
    const count = state.iconInventory[species.id]?.[variant.id] ?? 0;
    if (!count) return "";
    return `<article class="icon-stock">
      <img src="${escapeHtml(speciesIconUrl(species))}" alt="">
      <span><strong>${escapeHtml(variant.name)} ${escapeHtml(species.name)}</strong><small>${count} available</small></span>
    </article>`;
  })).join("");
  const history = state.catchHistory.slice(-8).reverse().map((entry) => {
    const species = SPECIES_BY_ID.get(entry.species);
    const variant = VARIANT_BY_ID.get(entry.variant);
    return `<article class="history-entry">
      <img src="${escapeHtml(speciesIconUrl(species))}" alt="">
      <span><strong>${escapeHtml(variant.name)} ${escapeHtml(species.name)}</strong><small>Collected ${escapeHtml(new Date(entry.at).toLocaleDateString())}</small></span>
    </article>`;
  }).join("");
  present("Icon Inventory", `${availableIcons} available copies · Spend 3 to level up or fuse duplicates at the Mystery Monument!`, `
    <div class="icon-stock-list">${stock || "<p class='dialog-copy'>No icons available yet. Defeat a guardian and choose to collect its icon.</p>"}</div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="upgrade-character" ${state.level >= MAX_CHARACTER_LEVEL || availableIcons < ICONS_PER_LEVEL ? "disabled" : ""}>Level up character</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="companion">🐾 Equip Companion</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="dex">Open KAIA Dex</button>
    </div>
    <p class="section-title" style="margin-top:14px">Recently collected</p>
    <div class="history-list">${history || "<p class='dialog-copy'>No collection history yet.</p>"}</div>
  `);
}

function openCharacterUpgrade() {
  const availableIcons = availableIconCount(state);
  const options = SPECIES.flatMap((species) => VARIANTS.map((variant) => {
    const count = state.iconInventory[species.id]?.[variant.id] ?? 0;
    if (!count) return "";
    return `<label class="upgrade-icon">
      <img src="${escapeHtml(speciesIconUrl(species))}" alt="">
      <span><strong>${escapeHtml(variant.name)} ${escapeHtml(species.name)}</strong><small>${count} available</small></span>
      <input type="number" min="0" max="${count}" value="0" inputmode="numeric" data-icon-spend data-species="${species.id}" data-variant="${variant.id}" aria-label="Use ${escapeHtml(variant.name)} ${escapeHtml(species.name)} icons">
    </label>`;
  })).join("");
  const capped = state.level >= MAX_CHARACTER_LEVEL;
  present("Level Up Explorer", capped
    ? `Your explorer is already at the maximum level, ${MAX_CHARACTER_LEVEL}.`
    : `Choose exactly ${ICONS_PER_LEVEL} available icons to spend. Your Dex discoveries stay recorded.`, `
    <div class="icon-stock-list upgrade-list">${options || "<p class='dialog-copy'>No icons available to use.</p>"}</div>
    ${!capped && availableIcons < ICONS_PER_LEVEL ? `<div class="notice warn">You need ${ICONS_PER_LEVEL} available icons; you have ${availableIcons}.</div>` : ""}
    <div class="upgrade-summary">
      <strong id="upgrade-selection-count">0 / ${ICONS_PER_LEVEL} icons selected</strong>
      <button class="ui-button primary" type="button" data-action="level-up" disabled>Spend ${ICONS_PER_LEVEL} icons · Level up</button>
    </div>
  `);
  updateUpgradeSelection();
}

function updateUpgradeSelection() {
  const inputs = [...panel.querySelectorAll("input[data-icon-spend]")];
  if (!inputs.length) return;
  let total = 0;
  for (const input of inputs) {
    const max = Number(input.max);
    const value = Number(input.value);
    const count = Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;
    input.value = String(count);
    total += count;
  }
  document.getElementById("upgrade-selection-count").textContent = `${total} / ${ICONS_PER_LEVEL} icons selected`;
  panel.querySelector('[data-action="level-up"]').disabled = total !== ICONS_PER_LEVEL || state.level >= MAX_CHARACTER_LEVEL;
}

function levelUpFromIcons() {
  const selections = [...panel.querySelectorAll("input[data-icon-spend]")].map((input) => ({
    species: input.dataset.species,
    variant: input.dataset.variant,
    count: Number(input.value),
  }));
  const result = levelUpCharacter(state, selections);
  if (!result.ok) {
    showToast(result.reason === "max-level" ? "Your explorer has reached the maximum level."
      : result.reason === "unavailable" ? "Those icons are no longer available."
        : `Choose exactly ${ICONS_PER_LEVEL} available icons to level up.`);
    return;
  }
  refreshProgression();
  persist();
  audio.play("reward");
  showToast(`${state.character} reached Level ${state.level}!`);
  openProfile();
}

function dexMarkup() {
  const variants = VARIANTS.map((variant) => `
    <button type="button" data-action="dex-variant" data-variant="${variant.id}" aria-pressed="${dexVariant === variant.id}">${variant.name}</button>`).join("");
  const filters = [{ id: "all", name: "All" }, ...SPECIES.map((species) => ({ id: species.id, name: species.name }))].map((filter) => `
    <button type="button" data-action="dex-filter" data-filter="${filter.id}" aria-pressed="${dexFilter === filter.id}">${filter.name}</button>`).join("");
  const items = SPECIES.filter((species) => dexFilter === "all" || species.id === dexFilter).map((species) => {
    const entry = state.catches[species.id]?.[dexVariant];
    const variant = VARIANT_BY_ID.get(dexVariant);
    const discovered = Boolean(entry?.count);
    const icon = images.icons[species.id] ? speciesIconUrl(species) : "";
    const details = discovered
      ? `${entry.count} collected · first ${new Date(entry.firstCaughtAt).toLocaleDateString()}`
      : "Undiscovered";
    return `
      <article class="dex-entry ${dexVariant}">
        ${icon ? `<img src="${escapeHtml(icon)}" alt="${discovered ? escapeHtml(species.name) : "Undiscovered collectible silhouette"}" class="${discovered ? "" : "undiscovered"}">` : `<span class="item-icon">${discovered ? "✦" : "?"}</span>`}
        <strong>${discovered ? `${variant.name} ${escapeHtml(species.name)}` : "???"}</strong>
        <small>${escapeHtml(details)}</small>
      </article>`;
  }).join("");
  return `
    <div class="stat-row"><span class="stat-chip">Collection ${totalDiscovered(state)} / 15</span><span class="stat-chip">${Math.floor(totalDiscovered(state) / 15 * 100)}% complete</span><span class="stat-chip">Duplicates ${Math.max(0, totalCatchCount(state) - totalDiscovered(state))}</span></div>
    <p class="section-title">Variant</p><div class="variant-tabs">${variants}</div>
    <p class="section-title">Member symbol</p><div class="filter-tabs">${filters}</div>
    <div class="dex-grid">${items}</div>
    <div class="button-row"><button class="ui-button primary" type="button" data-action="menu-open" data-panel="companion">🐾 Manage Companion Pet</button></div>`;
}

function openDex() {
  present("KAIA DEX", "Fifteen collectible entries · Equip discovered icons as Companions!", dexMarkup());
}

function openQuests() {
  updateQuests();
  const questCards = QUESTS.map((quest) => {
    const status = state.quests[quest.id];
    const rewardId = `quest:${quest.id}`;
    const rewardTaken = state.claimedRewards.includes(rewardId);
    const statusText = status === "claimed" || rewardTaken ? "Reward claimed" : status === "completed" ? "Ready to claim" : status === "active" ? "In progress" : isMysteryUnlocked(state) || quest.id !== "secret-star" ? "Not started" : "Locked";
    const progress = questProgress(quest.id);
    return `<article class="quest-item">
      <div class="item-icon" aria-hidden="true">${status === "claimed" || rewardTaken ? "✓" : status === "completed" ? "✦" : "◇"}</div>
      <div><strong>${escapeHtml(quest.title)} · ${escapeHtml(statusText)}</strong><small>${escapeHtml(quest.objective)} · ${progress.value}/${progress.target} · reward ${quest.coins} Star Coins</small></div>
      ${status === "completed" && !rewardTaken ? `<button class="ui-button success" type="button" data-action="claim-quest" data-quest="${quest.id}">Claim</button>` : ""}
    </article>`;
  }).join("");
  const daily = getDailyChallenge(state.daily.date);
  const dailyStatus = state.daily.claimed
    ? "Today's reward has been claimed. Come back another day for a new optional challenge."
    : `${daily.detail} Progress: ${Math.min(daily.target, state.daily.progress)} / ${daily.target}.`;
  const dailyCard = `
    <article class="quest-item">
      <div class="item-icon" aria-hidden="true">☼</div>
      <div><strong>${escapeHtml(daily.title)} · ${state.daily.claimed ? "Complete" : "Daily"}</strong><small>${escapeHtml(dailyStatus)} Reward: 12 Star Coins.</small></div>
      ${state.daily.progress >= daily.target && !state.daily.claimed ? `<button class="ui-button success" type="button" data-action="claim-daily">Claim</button>` : ""}
    </article>`;
  present("Quests & Daily Challenge", "Optional missions never expire in a way that removes your progress.", `
    <div class="quest-list">${questCards}${dailyCard}</div>
    <div class="notice">The daily challenge rotates by your device's local date. Missing a day never removes saved items or progress.</div>
  `);
}

function openAchievements() {
  const cards = ACHIEVEMENTS.map((achievement) => {
    const earned = state.achievements.includes(achievement.id);
    return `<article class="achievement-item">
      <div class="item-icon" aria-hidden="true">${earned ? "★" : "☆"}</div>
      <div><strong>${escapeHtml(achievement.title)} ${earned ? "· Unlocked" : "· Locked"}</strong><small>${escapeHtml(achievement.description)} · ${achievement.coins} Star Coins</small></div>
    </article>`;
  }).join("");
  present("Achievements", `${state.achievements.length} / ${ACHIEVEMENTS.length} milestones unlocked.`, `<div class="achievement-list">${cards}</div>`);
}

function openMap() {
  const markerX = Math.max(0, Math.min(100, state.position.x / MAP.width * 100));
  const markerY = Math.max(0, Math.min(100, state.position.y / MAP.height * 100));
  const warpButtons = BUILDINGS.map((building) => {
    const unlocked = building.id === "home" || state.discoveredLocations.includes(building.id);
    return `<button class="ui-button ${unlocked ? "quiet" : ""}" type="button" data-action="fast-travel" data-building="${building.id}" ${unlocked ? "" : "disabled"} title="${unlocked ? `Warp to ${building.name}` : "Visit on foot first to unlock Fast Travel"}">
      ${unlocked ? "⚡" : "🔒"} ${escapeHtml(building.name)}
    </button>`;
  }).join("");

  const biomeList = ENCOUNTER_ZONES.map((zone) => {
    const species = SPECIES_BY_ID.get(zone.favoredSpecies);
    return `<span class="biome-chip">🌿 <strong>${escapeHtml(zone.name)}</strong> · Favors ${escapeHtml(species?.name ?? "")} (${escapeHtml(species?.member ?? "")})</span>`;
  }).join("");

  const mapPins = BUILDINGS.map((building) => {
    const unlocked = building.id === "home" || state.discoveredLocations.includes(building.id);
    const bx = Math.round(building.x / MAP.width * 1000) / 10;
    const by = Math.round(building.y / MAP.height * 1000) / 10;
    return `<button type="button" class="map-pin ${unlocked ? "unlocked" : "locked"}" style="left:${bx}%;top:${by}%" data-action="fast-travel" data-building="${building.id}" ${unlocked ? "" : "disabled"} title="${unlocked ? `Warp to ${building.name}` : `${building.name} (Undiscovered)`}">✦</button>`;
  }).join("");

  present("Island Map & Fast Travel", "Click any discovered landmark to teleport right there!", `
    <div style="position:relative">
      <img class="map-preview" src="${escapeHtml(mapUrl)}" alt="Full island map" width="${MAP.width}" height="${MAP.height}">
      ${mapPins}
      <span aria-label="Your current location" title="You are here" style="position:absolute;left:${markerX}%;top:${markerY}%;width:14px;height:14px;transform:translate(-50%,-50%);border:2px solid white;border-radius:50%;background:#ff4e95;box-shadow:0 0 0 3px #15233d;pointer-events:none"></span>
    </div>
    <p class="section-title" style="margin-top:12px">⚡ Fast Travel Destinations</p>
    <div class="button-row" style="margin-top:6px">${warpButtons}</div>
    <p class="section-title" style="margin-top:14px">🧭 Meadow Habitat Guide (45% Boosted Sightings)</p>
    <div class="biome-grid">${biomeList}</div>
  `);
}

function handleFastTravel(buildingId) {
  const building = BUILDINGS.find((b) => b.id === buildingId);
  if (!building) return;
  const canWarp = building.id === "home" || state.discoveredLocations.includes(building.id);
  if (!canWarp) {
    showToast("Discover that landmark on foot first to unlock Fast Travel!");
    return;
  }
  const target = getFastTravelTarget(buildingId);
  if (!target) return;
  state.position = { ...target };
  companionPos = { ...target };
  addParticles(target.x, target.y - 10, 14, "#ffda65");
  updateSceneLabel();
  persist();
  panel.close();
  mode = "world";
  audio.play("teleport");
  showToast(`Warped to ${building.name}!`);
  canvas.focus({ preventScroll: true });
}

function openSettings() {
  const settings = state.settings;
  present("Settings & Atmosphere", "Audio is synthesized locally with the Web Audio API.", `
    <div class="setting-row"><label for="sound-setting">Sound enabled</label><input id="sound-setting" type="checkbox" ${settings.sound ? "checked" : ""}></div>
    <div class="setting-row"><label for="sfx-volume">Sound effects volume</label><input id="sfx-volume" type="range" min="0" max="1" step="0.05" value="${settings.sfxVolume}"></div>
    <div class="setting-row"><label for="music-volume">Ambient melody volume</label><input id="music-volume" type="range" min="0" max="1" step="0.05" value="${settings.musicVolume}"></div>
    <div class="setting-row">
      <label for="time-setting"><strong>Island Time of Day</strong><br><small>Auto cycles Day, Sunset (+Coins), and Night (+Rare odds).</small></label>
      <select id="time-setting" class="ui-select">
        <option value="auto" ${settings.timeOfDay === "auto" ? "selected" : ""}>Auto Cycle</option>
        <option value="day" ${settings.timeOfDay === "day" ? "selected" : ""}>Sunny Day</option>
        <option value="sunset" ${settings.timeOfDay === "sunset" ? "selected" : ""}>Golden Sunset</option>
        <option value="night" ${settings.timeOfDay === "night" ? "selected" : ""}>Starry Night</option>
      </select>
    </div>
    <div class="setting-row"><label for="lotte-setting"><strong>Lotte Mode</strong><br><small>Guard monsters deal 50% less damage in battle.</small></label><input id="lotte-setting" type="checkbox" ${settings.lotteMode ? "checked" : ""}></div>
    <div class="notice">Movement has no game-over state or permanent penalty. Reduced-motion preferences are respected by the interface.</div>
  `);
}

function openMarket(revealBanner = "") {
  const cards = SHOP_ITEMS.map((item) => {
    const owned = item.kind === "upgrade" && Boolean(state.upgrades?.[item.upgradeKey]);
    const canAfford = state.coins >= item.cost;
    return `<article class="shop-card ${owned ? "owned" : ""}">
      <span class="shop-icon">${item.icon}</span>
      <div class="shop-copy">
        <strong>${escapeHtml(item.name)}</strong>
        <small>${escapeHtml(item.description)}</small>
      </div>
      <button class="ui-button ${owned ? "quiet" : "primary"}" type="button" data-action="buy-shop" data-item="${item.id}" ${owned || !canAfford ? "disabled" : ""}>
        ${owned ? "Owned ✓" : `${item.cost} ✦`}
      </button>
    </article>`;
  }).join("");

  present("STAR MARKET", "Spend Star Coins on party smoothies, lucky charms, mystery capsules, and permanent explorer gear!", `
    ${revealBanner}
    <div class="stat-row">
      <span class="stat-chip">✦ Star Coins: ${state.coins}</span>
      <span class="stat-chip">✨ Shiny Charm Charges: ${state.buffs.shinyCharges}</span>
      <span class="stat-chip">▣ KAIA Dex: ${totalDiscovered(state)} / 15</span>
    </div>
    <div class="shop-list">${cards}</div>
    <div class="button-row">
      <button class="ui-button quiet" type="button" data-action="open-building" data-building="home">🛋️ HOME Decor Shop</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="dex">Open KAIA Dex</button>
    </div>
  `);
}

function handleBuyShop(itemId) {
  const result = buyShopItem(state, itemId);
  if (!result.ok) {
    const messages = {
      "already-owned": "You already own that permanent upgrade!",
      "full-hp": "All five explorers are already at full HP!",
      "insufficient-coins": "Not enough Star Coins! Earn more from quests, battles, Boss Tower, or Dance Studio.",
    };
    showToast(messages[result.reason] ?? "Unable to purchase item.");
    return;
  }
  refreshProgression();
  persist();
  if (result.pulled) {
    const sp = SPECIES_BY_ID.get(result.pulled.species);
    const vr = VARIANT_BY_ID.get(result.pulled.variant);
    audio.play(vr.id === "legendary" ? "legendary" : vr.id === "shiny" ? "shiny" : "catch");
    const banner = `
      <div class="collect-prompt" style="margin-bottom:12px">
        <img class="wild-icon ${vr.id}" style="width:68px;height:68px" src="${escapeHtml(speciesIconUrl(sp))}" alt="">
        <div>
          <span class="rarity ${vr.id}">${escapeHtml(vr.name)}</span>
          <h3 class="encounter-name" style="font-size:17px;margin:5px 0 2px">Mystery Capsule: ${escapeHtml(sp.name)}!</h3>
          <small>${result.pulled.isNew ? "Brand-new KAIA Dex discovery!" : "Added to your upgrade & fusion stock!"}</small>
        </div>
      </div>`;
    openMarket(banner);
    return;
  }
  audio.play("reward");
  showToast(`Purchased ${result.item.name}!`);
  openMarket(`<div class="notice success"><strong>Purchased ${escapeHtml(result.item.name)}!</strong> Effect applied immediately.</div>`);
}

function openArcade() {
  const sync = checkArcadeSync(true);
  const links = ARCADE_GAMES.map((game) => {
    const href = new URL(`../${game.file}`, location.href).href;
    return `<a class="arcade-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"><strong>🎮 ${escapeHtml(game.title)}</strong><small>${escapeHtml(game.genre)} · opens in a new tab</small></a>`;
  }).join("");
  present("KAIA ARCADE", "Play any of the 11 arcade mini-games to unlock crossover trophies and Star Coins at HOME!", `
    <div class="stat-row">
      <span class="stat-chip">🕹️ Mini-games played: ${sync.gamesPlayed} / 11</span>
      <span class="stat-chip">🏆 Trophies unlocked: ${state.arcadeTrophies.length} / ${ARCADE_MILESTONES.length}</span>
    </div>
    <div class="arcade-grid">${links}</div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="sync-arcade">🔄 Sync Arcade Records Now</button>
      <button class="ui-button quiet" type="button" data-action="open-building" data-building="home">View Trophies at HOME</button>
    </div>
  `);
}

function openCinema() {
  present("CINEMA", "Official POSIBLE? Lyric Video (YouTube)", `
    <div class="cinema-wrap">
      <div class="video-frame"><iframe src="https://www.youtube.com/embed/RbbQ3NUd988?rel=0" title="KAIA POSIBLE? Official Lyric Video" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>
      <p class="dialog-copy cinema-note">Watch KAIA's official POSIBLE? lyric video, then explore the meadows to collect all 15 member icons!</p>
    </div>
  `, { mode: "cinema", closeLabel: "Leave Cinema" });
}

function openMystery(fusionNotice = "") {
  const normalStock = availableVariantCount(state, "normal");
  const shinyStock = availableVariantCount(state, "shiny");
  const normalSpeciesCount = SPECIES.filter((species) => state.catches[species.id]?.normal?.count).length;

  const speciesTabs = SPECIES.map((sp) => `
    <button type="button" data-action="fusion-species" data-species="${sp.id}" aria-pressed="${selectedFusionSpecies === sp.id}">
      ${escapeHtml(sp.name)} (${escapeHtml(sp.member)})
    </button>
  `).join("");

  const targetSpeciesObj = SPECIES_BY_ID.get(selectedFusionSpecies) ?? SPECIES[0];

  const secretSection = !isMysteryUnlocked(state)
    ? `<div class="notice warn"><strong>Secret Star Seal:</strong> Collect all 5 Normal icons (${normalSpeciesCount}/5) and visit 5 destinations (${state.discoveredLocations.length}/5) to awaken the hidden quest.</div>`
    : `<div class="notice success"><strong>The Secret Star is Awake!</strong> Discover 8 unique KAIA Dex entries (${Math.min(8, totalDiscovered(state))}/8) to claim the Monument's secret quest reward.</div>`;

  present("MYSTERY MONUMENT · Starlight Altar", "Awaken the island's secret quest and fuse duplicate icons into Shiny or Legendary treasures!", `
    ${fusionNotice}
    ${secretSection}
    <p class="section-title" style="margin-top:14px">⚗️ Starlight Icon Fusion Altar</p>
    <p class="dialog-copy">Trade spare duplicate copies from your Icon Inventory to craft a guaranteed <strong>Shiny</strong> or <strong>Legendary</strong> icon of your chosen member! Your KAIA Dex history never loses discovered entries.</p>
    <div class="stat-row">
      <span class="stat-chip">Available Normal copies: ${normalStock}</span>
      <span class="stat-chip">Available Shiny copies: ${shinyStock}</span>
      <span class="stat-chip">Total Fusions: ${state.fusionCount}</span>
    </div>
    <p class="section-title">1. Choose Target Icon</p>
    <div class="filter-tabs">${speciesTabs}</div>
    <div class="fusion-actions-grid">
      <article class="shop-card">
        <img class="wild-icon shiny" style="width:52px;height:52px" src="${escapeHtml(speciesIconUrl(targetSpeciesObj))}" alt="">
        <div class="shop-copy">
          <strong>Craft Shiny ${escapeHtml(targetSpeciesObj.name)}</strong>
          <small>Requires ${FUSION_COSTS.shiny.count} Normal icons (have ${normalStock})</small>
        </div>
        <button class="ui-button primary" type="button" data-action="perform-fusion" data-variant="shiny" ${normalStock < FUSION_COSTS.shiny.count ? "disabled" : ""}>
          Fuse 5 Normal → Shiny
        </button>
      </article>
      <article class="shop-card">
        <img class="wild-icon legendary" style="width:52px;height:52px" src="${escapeHtml(speciesIconUrl(targetSpeciesObj))}" alt="">
        <div class="shop-copy">
          <strong>Craft Legendary ${escapeHtml(targetSpeciesObj.name)}</strong>
          <small>Requires ${FUSION_COSTS.legendary.count} Shiny icons (have ${shinyStock})</small>
        </div>
        <button class="ui-button pink" type="button" data-action="perform-fusion" data-variant="legendary" ${shinyStock < FUSION_COSTS.legendary.count ? "disabled" : ""}>
          Fuse 3 Shiny → Legendary
        </button>
      </article>
    </div>
    <div class="button-row">
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="dex">View KAIA Dex</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="quests">View Secret Quest</button>
    </div>
  `);
}

function handlePerformFusion(targetVariant) {
  const result = fuseIcons(state, selectedFusionSpecies, targetVariant);
  if (!result.ok) {
    showToast(`Not enough ${targetVariant === "legendary" ? "Shiny" : "Normal"} icon copies to fuse yet.`);
    return;
  }
  const sp = SPECIES_BY_ID.get(result.species);
  const vr = VARIANT_BY_ID.get(result.variant);
  refreshProgression();
  persist();
  audio.play(result.variant === "legendary" ? "legendary" : "fusion");
  const banner = `<div class="notice success">✨ <strong>Altar Resonance!</strong> Crafted <strong>${escapeHtml(vr.name)} ${escapeHtml(sp.name)}</strong>${result.isNew ? " — New KAIA Dex entry unlocked!" : "!"}</div>`;
  openMystery(banner);
}

function openChallenge() {
  ensureDaily();
  const readyCount = CHARACTERS.filter((name) => isReadyForBattle(getPartyMember(state, name))).length;
  const waveList = TOWER_BOSSES.map((boss) => {
    const cleared = (state.tower?.bestWave ?? 0) >= boss.wave;
    return `<article class="tower-wave-card ${cleared ? "cleared" : ""}">
      <span class="monster-avatar ${escapeHtml(boss.theme)}" style="width:50px;height:50px;font-size:28px;border-radius:11px">${boss.symbol}</span>
      <div class="shop-copy">
        <strong>Wave ${boss.wave}: ${escapeHtml(boss.name)} · Lv. ${boss.level}</strong>
        <small>${escapeHtml(boss.title)} · Reward +${boss.coins} ✦${boss.wave === 5 ? " + Guaranteed Shiny/Legendary Icon!" : ""}</small>
      </div>
      <span class="stat-chip">${cleared ? "Cleared ✓" : `Lv.${boss.level}`}</span>
    </article>`;
  }).join("");

  present("CHALLENGE PORTAL · Boss Tower", "Test your 5-explorer squad against five escalating Island Bosses!", `
    <div class="stat-row">
      <span class="stat-chip">🏰 Best Wave: ${state.tower.bestWave} / 5</span>
      <span class="stat-chip">👑 Full Tower Clears: ${state.tower.clears}</span>
      <span class="stat-chip">♟ Ready Explorers: ${readyCount} / 5</span>
    </div>
    <p class="dialog-copy">Battle through 5 waves! Between waves you can switch characters or cash out safely. Clearing Wave 5 awards <strong>+35 Star Coins</strong> and a <strong>Guaranteed Shiny or Legendary Icon</strong>!</p>
    <div class="shop-list">${waveList}</div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="start-tower" ${readyCount === 0 ? "disabled" : ""}>⚔️ Enter Boss Tower (Wave 1)</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="party">Manage Party HP</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="quests">Daily & Story Quests</button>
    </div>
  `);
}

function startTowerRun() {
  applyPassiveRegeneration(state, Date.now());
  let fighter = state.character;
  if (!isReadyForBattle(getPartyMember(state, fighter))) {
    fighter = CHARACTERS.find((name) => isReadyForBattle(getPartyMember(state, name))) ?? null;
    if (fighter) activateCharacter(state, fighter);
  }
  if (!fighter) {
    showToast("At least one explorer needs 25% HP to enter the Boss Tower!");
    openParty("menu");
    return;
  }
  towerRun = {
    waveIndex: 0,
    coinsEarned: 0,
    carryGauge: state.upgrades.starAmulet ? 35 : 0,
    battleCharacter: fighter,
  };
  launchTowerWave();
}

function launchTowerWave() {
  if (!towerRun) return;
  const boss = TOWER_BOSSES[towerRun.waveIndex];
  if (!boss) return;
  const member = getPartyMember(state);
  const compBuff = getCompanionBuff(state);
  const bonusDef = (state.upgrades.starAmulet ? 2 : 0) + compBuff.defenseBonus;
  towerRun.battleCharacter = state.character;
  applyPassiveRegeneration(state, Date.now(), true);
  currentWild = null;
  currentBattle = createBattle(boss, member.level, boss.level, member.hp, {
    character: state.character,
    bonusDefense: bonusDef,
    startingGauge: Math.max(towerRun.carryGauge, state.upgrades.starAmulet ? 35 : 0),
    isTower: true,
    towerWave: boss.wave,
  });
  currentBattle.message = `Wave ${boss.wave}/5 — ${boss.name} (${boss.title}) challenges ${state.character}!`;
  mode = "battle";
  persist();
  audio.play("encounter");
  openEncounter();
}

function openTowerIntermission() {
  if (!towerRun) return;
  const nextBoss = TOWER_BOSSES[towerRun.waveIndex];
  const member = getPartyMember(state);
  present(`Boss Tower · Wave ${towerRun.waveIndex} Cleared!`, `Up next: Wave ${nextBoss.wave} — ${nextBoss.name} (Lv. ${nextBoss.level})`, `
    <div class="notice success">Wave cleared! Total earned this run: <strong>+${towerRun.coinsEarned} Star Coins</strong>.</div>
    <div class="threat-preview" style="margin:10px 0">
      <div class="monster-avatar ${escapeHtml(nextBoss.theme)}">${nextBoss.symbol}</div>
      <div class="threat-details">
        <h3>Next: ${escapeHtml(nextBoss.name)} · Lv. ${nextBoss.level}</h3>
        <p>${escapeHtml(nextBoss.title)} · Bounty: +${nextBoss.coins} Star Coins</p>
        <p>Active Explorer: <strong>${escapeHtml(state.character)}</strong> (Lv. ${member.level} · ${Math.ceil(member.hp)}/${member.maxHp} HP)</p>
      </div>
    </div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="tower-next-wave" ${!isReadyForBattle(member) ? "disabled" : ""}>⚔️ Fight Wave ${nextBoss.wave}</button>
      <button class="ui-button quiet" type="button" data-action="open-party-tower">♟ Switch Fighter</button>
      <button class="ui-button quiet" type="button" data-action="run">Cash Out & Exit</button>
    </div>
  `, { mode: "tower-intermission", closeLabel: "Exit Tower" });
}

function finishTowerVictory() {
  const sp = rollSpecies();
  const variant = Math.random() < 0.30 ? "legendary" : "shiny";
  const isNew = !(state.catches[sp.id]?.[variant]?.count > 0);
  recordCatch(state, { species: sp.id, variant });
  state.tower.bestWave = 5;
  state.tower.clears = (state.tower.clears ?? 0) + 1;
  const totalCoins = towerRun?.coinsEarned ?? 0;
  towerRun = null;
  currentBattle = null;
  refreshProgression();
  persist();
  audio.play("legendary");
  const vr = VARIANT_BY_ID.get(variant);
  present("👑 BOSS TOWER CONQUERED!", "All 5 Island Bosses defeated!", `
    <div class="collect-prompt">
      <img class="wild-icon ${variant}" src="${escapeHtml(speciesIconUrl(sp))}" alt="">
      <div>
        <span class="rarity ${variant}">${escapeHtml(vr.name)} Tower Prize</span>
        <h3 class="encounter-name">${escapeHtml(sp.name)}</h3>
        <small>${isNew ? "New KAIA Dex entry discovered!" : "Added to your icon inventory!"}</small>
      </div>
    </div>
    <div class="notice success">Grand Clear! You earned <strong>+${totalCoins} Star Coins</strong> across all 5 waves!</div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="open-building" data-building="challenge">Back to Challenge Portal</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="dex">Open KAIA Dex</button>
    </div>
  `);
}

function openStudio() {
  const rewardToday = state.danceRewards.includes(localDate());
  const styleTabs = DANCE_TRACK_STYLES.map((style) => `
    <button type="button" data-action="dance-style" data-style="${style.id}" aria-pressed="${selectedDanceStyle === style.id}">
      🎵 ${escapeHtml(style.label)}
    </button>
  `).join("");

  const difficultyCards = Object.entries(RHYTHM_DIFFICULTIES).map(([id, difficulty]) => {
    const highScore = state.danceHighScores[`${CHARACTER_IDS[state.character]}:${id}`];
    return `<button class="difficulty-choice${id === selectedDanceDifficulty ? " selected" : ""}" type="button" data-action="dance-difficulty" data-difficulty="${id}" aria-pressed="${id === selectedDanceDifficulty}">
      <strong>${difficulty.label}${id === "encore" ? " ★" : ""}</strong><small>${difficulty.bpm} BPM · ${difficulty.beats} beats</small>
      <small>${highScore ? `Best · ${highScore.score} · ${highScore.accuracy}% · ${highScore.grade}` : `No score yet · ${escapeHtml(state.character)}`}</small>
    </button>`;
  }).join("");
  present("1 MILLION DANCE STUDIO", "Hit 8+ Combo to summon backup dancers, and 12+ Combo for ✦ FEVER MODE!", `
    <p class="section-title">Select Beat Vibe</p>
    <div class="filter-tabs">${styleTabs}</div>
    <p class="section-title">Select Choreography Speed</p>
    <div class="difficulty-grid difficulty-grid-4">${difficultyCards}</div>
    <div class="stat-row"><span class="stat-chip">Dance wins: ${state.danceRewards.length}</span><span class="stat-chip">${rewardToday ? "Today's daily bonus claimed" : "Today's +5 Coin bonus available"}</span></div>
    <div class="button-row"><button class="ui-button primary" type="button" data-action="start-dance" data-difficulty="${selectedDanceDifficulty}">💃 Start ${RHYTHM_DIFFICULTIES[selectedDanceDifficulty].label} Stage</button></div>
    <div class="notice">Hit <strong>8+ Combo</strong> for a full 5-member KAIA stage formation, and <strong>12+ Combo</strong> for <strong>FEVER TIME</strong> (+bonus Star Coins on clear)!</div>
  `);
}

function openBuilding(buildingId) {
  const building = BUILDINGS.find((item) => item.id === buildingId);
  if (!building) return;
  if (!state.discoveredLocations.includes(building.id)) {
    state.discoveredLocations.push(building.id);
    updateDaily("visit");
    refreshProgression();
    persist();
  }
  document.getElementById("scene-label").textContent = building.label;
  audio.play("ui");
  if (building.kind === "home") openHome();
  else if (building.kind === "arcade") openArcade();
  else if (building.kind === "market") openMarket();
  else if (building.kind === "studio") openStudio();
  else if (building.kind === "cinema") openCinema();
  else if (building.kind === "monument") openMystery();
  else if (building.kind === "challenge") openChallenge();
}

function openGuide() {
  present("Island Guide", "A friendly star watching over the island.", `
    <p class="dialog-copy">“Psst! Have you spotted the other KAIA explorers relaxing near their favorite buildings? Chat with each of them once a day for a Friendship Cheer, or check the Island Map to warp anywhere you've visited!”</p>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="tutorial">Full v3 Guide</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="map">Open Island Map</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="quests">Today's Challenge</button>
    </div>
  `);
}

function openEncounterPreview() {
  if (!currentWild || mode !== "encounter") return;
  const monster = GUARD_MONSTERS.find((item) => item.id === currentWild.monsterId);
  const monsterStats = getMonsterStats(monster, currentWild.monsterLevel);
  const member = getPartyMember(state);
  const compBuff = getCompanionBuff(state);
  const bonusDef = (state.upgrades.starAmulet ? 2 : 0) + compBuff.defenseBonus;
  const threat = getThreatTier(currentWild.monsterLevel - member.level);
  const rarity = getRarityChances(currentWild.rewardLevelDifference, {
    shinyCharm: currentWild.usedShinyCharm,
    isNight: currentWild.isNightEncounter,
  });
  const outgoingDamage = getExplorerAttackRange(member.level, monsterStats.defense, compBuff.attackBonus);
  const incomingDamage = getMonsterAttackRange(monster, currentWild.monsterLevel, state.settings.lotteMode, member.defense + bonusDef);
  const ready = isReadyForBattle(member);
  const rarityText = `Normal ${Math.round(rarity.normal * 1000) / 10}% · Shiny ${Math.round(rarity.shiny * 1000) / 10}% · Legendary ${Math.round(rarity.legendary * 1000) / 10}%`;
  present(`Wild ${monster.name} Appeared!`, `${currentWild.zoneName || "Island Meadow"} · May be guarding a collectible icon.`, `
    <div class="threat-preview">
      <div class="monster-avatar ${escapeHtml(monster.theme)}" role="img" aria-label="Level ${currentWild.monsterLevel} ${escapeHtml(monster.name)}">${escapeHtml(monster.symbol)}</div>
      <div class="threat-details">
        <h3>${escapeHtml(monster.name)}</h3>
        <p>Monster Level <strong>${currentWild.monsterLevel}</strong> · ${monsterStats.maxHp} HP · ${monsterStats.attackMin}–${monsterStats.attackMax} ATK · ${monsterStats.defense} DEF</p>
        <p>Your explorer <strong>${escapeHtml(state.character)} Lv. ${member.level}</strong> · ${Math.ceil(member.hp)} / ${member.maxHp} HP</p>
        <p>Damage range · You ${outgoingDamage.min}–${outgoingDamage.max} · Monster ${incomingDamage.min}–${incomingDamage.max}${state.settings.lotteMode ? " (Lotte Mode)" : ""}</p>
        <span class="threat-badge ${threat.id}">${escapeHtml(threat.name)} Threat</span>
      </div>
    </div>
    <div class="notice">
      Odds (${escapeHtml(currentWild.referenceCharacter)} Lv. ${currentWild.rewardReferenceLevel}${currentWild.usedShinyCharm ? " · ✨ Shiny Charm Active!" : ""}${currentWild.isNightEncounter ? " · 🌙 Night Boost!" : ""}): ${rarityText}.
    </div>
    ${!ready ? `<div class="notice warn">${escapeHtml(state.character)} needs at least 25% HP before fighting. Choose a ready explorer or retreat.</div>` : ""}
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="start-battle">⚔️ Fight</button>
      <button class="ui-button quiet" type="button" data-action="open-party-encounter">Switch Character</button>
      <button class="ui-button quiet" type="button" data-action="run">Run Away</button>
    </div>
  `, { mode: "encounter", closeLabel: "Run away" });
}

function startBattle() {
  if (mode !== "encounter" || !currentWild || currentBattle) return;
  applyPassiveRegeneration(state, Date.now());
  const member = getPartyMember(state);
  if (!isReadyForBattle(member)) {
    showToast("This explorer needs 25% HP to fight. Switch characters or retreat.");
    openParty("encounter");
    return;
  }
  const monster = GUARD_MONSTERS.find((item) => item.id === currentWild.monsterId);
  const compBuff = getCompanionBuff(state);
  const bonusDef = (state.upgrades.starAmulet ? 2 : 0) + compBuff.defenseBonus;
  currentWild.battleCharacter = state.character;
  currentWild.battleCharacterLevel = member.level;
  applyPassiveRegeneration(state, Date.now(), true);
  currentBattle = createBattle(monster, member.level, currentWild.monsterLevel, member.hp, {
    character: state.character,
    bonusDefense: bonusDef,
    startingGauge: state.upgrades.starAmulet ? 35 : 0,
  });
  currentBattle.message = `${monster.name} Lv. ${currentWild.monsterLevel} is ready. Time your strike in the gold zone or build your Signature Skill!`;
  mode = "battle";
  persist();
  audio.play("encounter");
  openEncounter();
}

function getTimingCursorPosition(now = performance.now()) {
  // Smooth triangle wave oscillating every 1.15s between 0 and 1
  const cycle = (now % 1150) / 1150;
  return cycle < 0.5 ? cycle * 2 : 2 - cycle * 2;
}

function openEncounter() {
  if ((!currentWild && !towerRun) || !currentBattle || (!currentBattle.actionPending && currentBattle.status !== "fighting")) return;
  const monster = currentBattle.monster;
  const monsterHealth = Math.round(currentBattle.monsterHp / currentBattle.monsterMaxHp * 100);
  const explorerHealth = Math.round(currentBattle.explorerHp / currentBattle.explorerMaxHp * 100);
  const explorerSprite = characterUrl(state.character);
  const compBuff = getCompanionBuff(state);
  const skill = MEMBER_SKILLS[state.character] ?? MEMBER_SKILLS.Angela;
  const skillReady = (currentBattle.starGauge ?? 0) >= 100;
  const attackRange = getExplorerAttackRange(currentBattle.explorerLevel, currentBattle.monsterDefense, compBuff.attackBonus);
  const enemyAttackRange = getMonsterAttackRange(monster, currentBattle.monsterLevel, state.settings.lotteMode, currentBattle.explorerDefense);
  const animation = currentBattle.animation;

  const statusChips = [
    currentBattle.shieldTurns > 0 ? `<span class="stat-chip">🛡️ Shield ${currentBattle.shieldTurns}t</span>` : "",
    currentBattle.evadeTurns > 0 ? `<span class="stat-chip">⚡ Evade ${currentBattle.evadeTurns}t</span>` : "",
    currentBattle.dazzleTurns > 0 ? `<span class="stat-chip">✨ Monster Dazzled ${currentBattle.dazzleTurns}t</span>` : "",
    compBuff.active ? `<span class="stat-chip">🐾 ${escapeHtml(compBuff.label)}</span>` : "",
  ].filter(Boolean).join("");

  const headerTitle = currentBattle.isTower
    ? `Boss Tower · Wave ${currentBattle.towerWave} / 5`
    : "Guardian Battle!";

  present(headerTitle, `Level ${currentBattle.monsterLevel} ${monster.name} vs. Level ${currentBattle.explorerLevel} ${state.character}`, `
    <div class="battle-scene">
      <div class="battle-unit">
        <div class="monster-avatar ${escapeHtml(monster.theme)}${animation === "explorer" ? " hit-blink" : ""}" role="img" aria-label="Level ${currentBattle.monsterLevel} ${escapeHtml(monster.name)}">${escapeHtml(monster.symbol)}</div>
        <div class="battle-unit-info">
          <strong>Lv. ${currentBattle.monsterLevel} ${escapeHtml(monster.name)}</strong>
          <small>HP ${currentBattle.monsterHp} / ${currentBattle.monsterMaxHp}</small>
          <div class="health-track" role="progressbar" aria-label="${escapeHtml(monster.name)} health" aria-valuemin="0" aria-valuemax="${currentBattle.monsterMaxHp}" aria-valuenow="${currentBattle.monsterHp}"><span style="width:${monsterHealth}%"></span></div>
        </div>
      </div>
      <div class="battle-versus" aria-hidden="true">VS</div>
      <div class="battle-unit explorer-unit">
        <div class="explorer-avatar${animation === "monster" ? " hit-blink" : ""}" role="img" aria-label="Level ${currentBattle.explorerLevel} ${escapeHtml(state.character)}" style="background-image:url('${escapeHtml(explorerSprite)}')"></div>
        <div class="battle-unit-info">
          <strong>Lv. ${currentBattle.explorerLevel} ${escapeHtml(state.character)}</strong>
          <small>HP ${Math.ceil(currentBattle.explorerHp)} / ${currentBattle.explorerMaxHp}</small>
          <div class="health-track explorer-health" role="progressbar" aria-label="${escapeHtml(state.character)} health" aria-valuemin="0" aria-valuemax="${currentBattle.explorerMaxHp}" aria-valuenow="${Math.ceil(currentBattle.explorerHp)}"><span style="width:${explorerHealth}%"></span></div>
        </div>
      </div>
      ${animation === "explorer" ? '<span class="battle-projectile projectile-from-explorer" aria-hidden="true">✦</span>' : ""}
      ${animation === "monster" ? '<span class="battle-projectile projectile-from-monster" aria-hidden="true">✹</span>' : ""}
    </div>

    ${statusChips ? `<div class="stat-row" style="margin:8px 0 4px">${statusChips}</div>` : ""}

    <div class="timing-bar-wrap" aria-label="Action timing meter">
      <div class="timing-bar-labels">
        <span>⚡ Action Timing (Press <kbd>Space</kbd> in center for 1.35× Crit!)</span>
        <strong>Star Gauge: ${currentBattle.starGauge ?? 0}%</strong>
      </div>
      <div class="timing-track">
        <span class="timing-zone-nice"></span>
        <span class="timing-zone-crit"></span>
        <span class="timing-cursor" id="timing-cursor" style="left:${Math.round(getTimingCursorPosition() * 100)}%"></span>
      </div>
      <div class="skill-gauge-track"><span style="width:${currentBattle.starGauge ?? 0}%"></span></div>
    </div>

    <p class="battle-message" role="status" aria-live="polite">${escapeHtml(currentBattle.message)}</p>
    <p class="dialog-copy battle-dmg-meta">Base Star: ${attackRange.min}–${attackRange.max} dmg · Monster: ${enemyAttackRange.min}–${enemyAttackRange.max} dmg</p>
    <div class="button-row battle-actions-row">
      <button class="ui-button primary" type="button" data-action="attack-guard" ${currentBattle.actionPending ? "disabled" : ""}>⚡ Timed Strike (${attackRange.min}–${attackRange.max})</button>
      <button class="ui-button pink" type="button" data-action="skill-guard" ${currentBattle.actionPending || !skillReady ? "disabled" : ""} title="${escapeHtml(skill.description)}">
        ${skill.icon} ${escapeHtml(skill.name)} ${skillReady ? "READY!" : `(${currentBattle.starGauge ?? 0}%)`}
      </button>
      <button class="ui-button quiet" type="button" data-action="run">${currentBattle.isTower ? "Exit Tower" : "Run away"}</button>
    </div>
  `, { mode: "battle", closeLabel: currentBattle.isTower ? "Exit Tower" : "Run away", hideFooter: true });
}

function executeCombatTurn(useSkill = false) {
  if (mode !== "battle" || !currentBattle || currentBattle.status !== "fighting" || currentBattle.actionPending) return;
  const compBuff = getCompanionBuff(state);
  const timingPos = getTimingCursorPosition(performance.now());
  currentBattle = explorerAttack(currentBattle, Math.random, {
    useSkill,
    character: state.character,
    attackBonus: compBuff.attackBonus,
    critBonus: compBuff.critBonus,
    timingPosition: timingPos,
  });

  if (currentBattle.partyHealTriggered) {
    for (const name of CHARACTERS) {
      if (name === state.character) continue;
      const m = getPartyMember(state, name);
      if (m) {
        m.hp = Math.round(Math.min(m.maxHp, m.hp + m.maxHp * 0.12) * 100) / 100;
        m.knockedOut = m.hp <= 0;
      }
    }
  }

  if (currentBattle.lastSkillUsed) {
    currentBattle.message = `${state.character} unleashes ${currentBattle.lastSkillUsed} for ${currentBattle.damageDealt} damage!`;
    audio.play("skill");
  } else if (currentBattle.lastTiming?.tier === "critical") {
    currentBattle.message = `✦ CRITICAL STAR! ${state.character} strikes for ${currentBattle.damageDealt} damage!`;
    audio.play("crit");
  } else {
    const note = currentBattle.lastTiming?.tier === "nice" ? "Nice timing! " : "";
    currentBattle.message = `${note}${state.character} throws a star for ${currentBattle.damageDealt} damage!`;
    audio.play("ui");
  }

  openEncounter();
  window.setTimeout(() => {
    if ((!currentWild && !towerRun) || mode !== "battle" || !currentBattle?.actionPending) return;
    if (currentBattle.status === "won") {
      handleBattleVictory();
      return;
    }

    currentBattle.animation = "monster";
    currentBattle = monsterAttack(currentBattle, state.settings.lotteMode);
    currentBattle.message = `${currentBattle.monster.name} counter-attacks for ${currentBattle.damageTaken} damage!`;
    storeBattleHealth();
    audio.play("fail");
    openEncounter();
    window.setTimeout(() => {
      if ((!currentWild && !towerRun) || mode !== "battle" || !currentBattle?.actionPending) return;
      currentBattle = finishBattleTurn(currentBattle);
      if (currentBattle.status === "lost") {
        handleBattleDefeat();
        return;
      }
      openEncounter();
    }, 460);
  }, 460);
}

function handleBattleVictory() {
  const compBuff = getCompanionBuff(state);
  const isSunset = getWorldTimePhase(state) === "sunset";
  const bonusCoins = compBuff.coinBonus + (isSunset ? 1 : 0);

  if (compBuff.postBattleHealRatio > 0) {
    currentBattle.explorerHp = Math.min(
      currentBattle.explorerMaxHp,
      Math.round((currentBattle.explorerHp + currentBattle.explorerMaxHp * compBuff.postBattleHealRatio) * 100) / 100,
    );
  }
  storeBattleHealth();

  if (towerRun) {
    const clearedBoss = TOWER_BOSSES[towerRun.waveIndex];
    const waveCoins = clearedBoss.coins + bonusCoins;
    addCoins(state, waveCoins);
    towerRun.coinsEarned += waveCoins;
    towerRun.carryGauge = Math.min(100, Math.round((currentBattle.starGauge ?? 0) * 0.6));
    state.tower.bestWave = Math.max(state.tower.bestWave ?? 0, clearedBoss.wave);
    towerRun.waveIndex += 1;
    refreshProgression();
    persist();
    audio.play("reward");
    if (towerRun.waveIndex >= TOWER_BOSSES.length) {
      finishTowerVictory();
    } else {
      currentBattle = null;
      openTowerIntermission();
    }
    return;
  }

  if (bonusCoins > 0) addCoins(state, bonusCoins);
  currentBattle.message = `${currentBattle.monster.name} is defeated. It was guarding an icon!`;
  audio.play("reward");
  openCollectionPrompt(bonusCoins);
}

function handleBattleDefeat() {
  if (towerRun) {
    const nextReady = CHARACTERS.find((name) => isReadyForBattle(getPartyMember(state, name)));
    if (nextReady) {
      activateCharacter(state, nextReady);
      persist();
      showToast(` Explorer fainted! Tagging in ${nextReady} for the Boss Tower!`);
      towerRun.carryGauge = 35;
      launchTowerWave();
      return;
    }
    const earned = towerRun.coinsEarned;
    towerRun = null;
    currentBattle = null;
    panel.close();
    mode = "world";
    if (allCharactersKnockedOut(state)) state.position = { ...SPAWN };
    persist();
    if (allCharactersKnockedOut(state)) {
      openRecovery();
      return;
    }
    showToast(`Boss Tower run ended. You kept +${earned} Star Coins!`);
    canvas.focus({ preventScroll: true });
    return;
  }

  const defeatedCharacter = currentWild?.battleCharacter;
  const allOut = allCharactersKnockedOut(state);
  currentWild = null;
  currentBattle = null;
  applyEncounterCooldown();
  panel.close();
  mode = "world";
  if (allOut) state.position = { ...SPAWN };
  persist();
  if (allOut) {
    openRecovery();
    return;
  }
  showToast("You ran out of energy, but lost no progress. Rest or switch explorers!");
  canvas.focus({ preventScroll: true });
  if (defeatedCharacter && !isReadyForBattle(getPartyMember(state, defeatedCharacter))) openParty("world");
}

function openCollectionPrompt(bonusCoins = 0) {
  if (!currentWild || currentBattle?.status !== "won") return;
  const species = SPECIES_BY_ID.get(currentWild.species);
  const variant = VARIANT_BY_ID.get(currentWild.variant);
  const icon = images.icons[species.id] ? speciesIconUrl(species) : "";
  const message = currentWild.variant === "legendary"
    ? `A Legendary ${species.name} was guarded here. Its glow shimmers across the grass.`
    : currentWild.variant === "shiny"
      ? `A Shiny ${species.name} was guarded here. It sparkles in the grass.`
      : `${currentBattle.monster.name} was guarding this ${species.name} icon.`;
  present("Guardian defeated!", message, `
    <div class="collect-prompt">
      ${icon ? `<img class="wild-icon ${currentWild.variant}" src="${escapeHtml(icon)}" alt="${escapeHtml(variant.name)} ${escapeHtml(species.name)}">` : `<div class="wild-icon">${escapeHtml(species.name)}</div>`}
      <div><span class="rarity ${currentWild.variant}">${escapeHtml(variant.name)}</span><h3 class="encounter-name">${escapeHtml(species.name)}</h3></div>
    </div>
    ${bonusCoins > 0 ? `<div class="notice success">Bonus victory payout: <strong>+${bonusCoins} Star Coins</strong>!</div>` : ""}
    <p class="dialog-copy">Will you add this icon to your KAIA Dex?</p>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="collect-icon">Yes, collect it</button>
      <button class="ui-button quiet" type="button" data-action="leave-icon">No, leave it</button>
    </div>
  `, { mode: "collect", hideClose: true });
}

function collectWildIcon() {
  if (mode !== "collect" || !currentWild || currentBattle?.status !== "won") return;
  const key = currentWild;
  if (!key.rewardId || state.claimedRewards.includes(key.rewardId)) {
    showToast("That encounter reward has already been claimed.");
    return;
  }
  state.claimedRewards.push(key.rewardId);
  const species = SPECIES_BY_ID.get(key.species);
  const variant = VARIANT_BY_ID.get(key.variant);
  const firstSpecies = !state.catches[key.species];
  const firstVariant = !state.catches[key.species]?.[key.variant];
  recordCatch(state, key);
  if (firstSpecies) addCoins(state, 3);
  if (firstVariant && key.variant !== "normal") addCoins(state, key.variant === "legendary" ? 6 : 4);
  if (totalCatchCount(state) === 1) addCoins(state, 3);
  updateDaily("collect");
  applyEncounterCooldown();
  currentWild = null;
  currentBattle = null;
  refreshProgression();
  persist();
  audio.play(variant.id === "legendary" ? "legendary" : variant.id === "shiny" ? "shiny" : "catch");
  const reward = (firstSpecies ? 3 : 0) + (firstVariant && key.variant !== "normal" ? key.variant === "legendary" ? 6 : 4 : 0) + (totalCatchCount(state) === 1 ? 3 : 0);
  present("Icon collected!", `${species.name} joined the KAIA Dex.`, `
    <div class="notice success">You added the ${escapeHtml(variant.name)} ${escapeHtml(species.name)} icon to your collection. ${reward ? `First-discovery reward: +${reward} Star Coins.` : "A copy was added to your upgrade & fusion stock."}</div>
    <div class="stat-row"><span class="stat-chip">KAIA Dex ${totalDiscovered(state)} / 15</span><span class="stat-chip">Total collected ${totalCatchCount(state)}</span></div>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="equip-companion" data-species="${species.id}" data-variant="${variant.id}">🐾 Walk with ${escapeHtml(species.name)}</button>
      <button class="ui-button quiet" type="button" data-action="menu-open" data-panel="dex">Open KAIA Dex</button>
    </div>
  `);
}

function leaveWildIcon() {
  if (mode !== "collect" || !currentWild || currentBattle?.status !== "won") return;
  currentWild = null;
  currentBattle = null;
  applyEncounterCooldown();
  grassSteps = 0;
  grassStepDistance = 0;
  panel.close();
  mode = "world";
  persist();
  showToast("You left the icon behind. Keep exploring to find another guardian.");
  audio.play("ui");
  canvas.focus({ preventScroll: true });
}

function makeDanceBeatmap(difficulty) {
  const config = RHYTHM_DIFFICULTIES[difficulty];
  const beatMs = 60000 / config.bpm;
  const chordBeats = new Set(config.chords);
  const holdBeats = new Set(config.holds ?? []);
  const notes = [];
  for (let beat = 0; beat < config.beats; beat++) {
    const direction = config.pattern[beat % config.pattern.length];
    const timestamp = RHYTHM_APPROACH_MS + beat * beatMs;
    if (chordBeats.has(beat)) {
      const second = config.pattern[(beat + 1) % config.pattern.length];
      notes.push({ id: `chord-${beat}`, directions: [direction, second], timestamp });
    } else {
      notes.push({ id: `beat-${beat}`, direction, timestamp });
      if (holdBeats.has(beat)) {
        // Add an upbeat follow-up burst note half a beat later!
        notes.push({ id: `burst-${beat}`, direction, timestamp: timestamp + Math.round(beatMs * 0.5) });
      }
    }
  }
  return createBeatmap(notes, { approachMs: RHYTHM_APPROACH_MS });
}

function createFallbackRhythmTrack(delayMs, initialElapsedMs = 0) {
  let startAt = performance.now() + delayMs - initialElapsedMs;
  let elapsedMs = initialElapsedMs;
  let remainingDelayMs = delayMs;
  let paused = false;
  let stopped = false;
  const getTimeMs = () => stopped || paused ? elapsedMs : Math.max(0, performance.now() - startAt);
  return {
    getTimeMs,
    pause() {
      if (paused || stopped) return;
      if (performance.now() < startAt) {
        elapsedMs = 0;
        remainingDelayMs = startAt - performance.now();
      } else {
        elapsedMs = getTimeMs();
        remainingDelayMs = 0;
      }
      paused = true;
    },
    resume() {
      if (!paused || stopped) return;
      startAt = remainingDelayMs > 0 ? performance.now() + remainingDelayMs : performance.now() - elapsedMs;
      remainingDelayMs = 0;
      paused = false;
    },
    stop() {
      if (stopped) return;
      elapsedMs = getTimeMs();
      stopped = true;
    },
  };
}

function stopDanceTracks(activeDance) {
  activeDance.track?.stop();
  if (activeDance.silentTrack && activeDance.silentTrack !== activeDance.track) {
    activeDance.silentTrack.stop();
  }
}

async function startDance(difficulty = selectedDanceDifficulty) {
  if (!RHYTHM_DIFFICULTIES[difficulty]) return;
  if (dance) stopDanceTracks(dance);
  danceKeysDown.clear();
  selectedDanceDifficulty = difficulty;
  const config = RHYTHM_DIFFICULTIES[difficulty];
  const chart = makeDanceBeatmap(difficulty);
  const session = createRhythmSession(chart, {
    countdownMs: RHYTHM_COUNTDOWN_MS,
    settings: RHYTHM_SETTINGS,
  });
  let track;
  let silentFallback = false;
  try {
    track = await audio.startRhythmTrack(config.bpm, RHYTHM_COUNTDOWN_MS, selectedDanceStyle);
  } catch (error) {
    showToast(`The beat track could not start: ${error.message}. Starting with the device clock instead.`, 5000);
  }
  if (!track) {
    track = createFallbackRhythmTrack(RHYTHM_COUNTDOWN_MS);
    silentFallback = true;
  }
  startRhythmSession(session, { countdownMs: RHYTHM_COUNTDOWN_MS });
  const lastNote = session.notes.at(-1);
  const backupMembers = CHARACTERS.filter((name) => name !== state.character);
  dance = {
    id: createEncounterRewardId(),
    session,
    track,
    difficulty,
    style: selectedDanceStyle,
    bpm: config.bpm,
    silentFallback,
    noteNodes: new Map(),
    motion: "front",
    motionUntil: 0,
    feverBonus: 0,
    wasFever: false,
    feedback: "Get ready!",
    endAt: lastNote ? lastNote.targetTimestamp + RHYTHM_SETTINGS.timingWindows.good + 50 : 0,
  };

  const backupSlots = [
    { left: "18%", top: "48%" },
    { left: "34%", top: "42%" },
    { left: "66%", top: "42%" },
    { left: "82%", top: "48%" },
  ];
  const backupHtml = backupMembers.map((name, idx) => `
    <div class="backup-dancer" data-backup-dancer style="left:${backupSlots[idx].left};top:${backupSlots[idx].top};background-image:url('${escapeHtml(characterUrl(name))}')" aria-hidden="true"></div>
  `).join("");

  const touchButtons = ["up", "left", "right", "down"].map((direction) => `
    <button class="ui-button quiet dance-pad-${direction}" type="button" data-action="dance-move" data-direction="${direction}" aria-label="Dance ${direction}">${DIR_GLYPHS[direction]}</button>
  `).join("");
  const styleLabel = DANCE_TRACK_STYLES.find((s) => s.id === selectedDanceStyle)?.label ?? "POSIBLE? Pop";
  const controls = `
    <div class="dance-layout">
      <div class="dance-main-col">
        <div class="dance-readout">
          <strong id="dance-countdown">GET READY</strong>
          <span id="dance-score">SCORE 0</span><span id="dance-accuracy">ACCURACY 0%</span><span id="dance-combo">COMBO 0</span>
        </div>
        <div class="dance-stage" id="dance-stage" style="--beat-duration:${60000 / config.bpm}ms" aria-label="Directional rhythm stage">
          <div class="studio-light" aria-hidden="true"></div>
          <div class="fever-banner" id="fever-banner" hidden>✦ FEVER TIME · 1.5× SCORE ✦</div>
          <div class="dance-notes" id="dance-notes" aria-hidden="true"></div>
          ${backupHtml}
          <div class="dance-character" id="dance-character" style="background-image:url('${escapeHtml(characterUrl(state.character))}')" role="img" aria-label="${escapeHtml(state.character)} dancing"></div>
          <button class="dance-receptor up" type="button" data-action="dance-move" data-direction="up" aria-label="Up receptor">${DIR_GLYPHS.up}</button>
          <button class="dance-receptor left" type="button" data-action="dance-move" data-direction="left" aria-label="Left receptor">${DIR_GLYPHS.left}</button>
          <button class="dance-receptor right" type="button" data-action="dance-move" data-direction="right" aria-label="Right receptor">${DIR_GLYPHS.right}</button>
          <button class="dance-receptor down" type="button" data-action="dance-move" data-direction="down" aria-label="Down receptor">${DIR_GLYPHS.down}</button>
        </div>
      </div>
      <div class="dance-side-col">
        <p class="dance-feedback" id="dance-feedback" role="status" aria-live="polite">${escapeHtml(styleLabel)} · ${config.bpm} BPM · ${config.label}</p>
        <div class="dance-controls" aria-label="Directional dance pad">
          ${touchButtons}
        </div>
        <div class="button-row dance-actions">
          <button class="ui-button quiet" type="button" data-action="pause-dance" id="pause-dance">Pause</button>
          <button class="ui-button primary" type="button" data-action="resume-dance" id="resume-dance" hidden>Resume</button>
          <button class="ui-button quiet" type="button" data-action="restart-dance">Restart</button>
          <button class="ui-button quiet" type="button" data-action="leave-dance">Leave</button>
        </div>
        ${silentFallback ? `<div class="notice warn">Web Audio unavailable; using device clock.</div>` : ""}
      </div>
    </div>
  `;
  present("1 MILLION · Rhythm Stage", `${styleLabel} · ${config.label} · ${config.bpm} BPM`, controls, { mode: "dance", closeLabel: "Leave challenge", hideFooter: true });
  audio.play("encounter");
}

function danceClock() {
  return dance?.track?.getTimeMs() ?? 0;
}

function setDanceMotion(direction, judgement) {
  if (!dance) return;
  dance.motion = direction;
  dance.motionUntil = performance.now() + (judgement === "Perfect" ? 560 : 380);
  const actor = document.getElementById("dance-character");
  if (actor) {
    actor.dataset.pose = direction;
    actor.classList.remove("dance-hit");
    void actor.offsetWidth;
    actor.classList.add("dance-hit");
    if (judgement === "Perfect") actor.classList.add("dance-perfect");
    else actor.classList.remove("dance-perfect");
  }
  panel.querySelectorAll("[data-backup-dancer]").forEach((dancer) => {
    dancer.dataset.pose = direction;
  });
}

function danceHit(direction) {
  if (!dance || mode !== "dance" || dance.session.status !== "playing") return;
  const result = judgePress(dance.session, direction, danceClock());
  if (!result) {
    dance.feedback = "Keep the rhythm—watch for the matching arrow.";
    updateDancePanel(performance.now(), true);
    return;
  }
  const combo = dance.session.combo;
  const inFever = combo >= FEVER_COMBO;
  if (inFever) {
    dance.feverBonus += Math.round(result.score * 0.5);
    if (!dance.wasFever) {
      dance.wasFever = true;
      audio.play("fever");
    }
  } else {
    dance.wasFever = false;
  }
  dance.feedback = `${inFever ? "🔥 FEVER " : ""}${result.judgement.toUpperCase()}! ${result.offsetMs > 0 ? "+" : ""}${Math.round(result.offsetMs)} ms`;
  setDanceMotion(direction, result.judgement);
  if (!inFever || combo !== FEVER_COMBO) {
    audio.play(result.judgement === "Perfect" ? "reward" : "ui");
  }
  const receptor = panel.querySelector(`.dance-receptor.${direction}`);
  if (receptor) {
    receptor.classList.add("receptor-hit");
    window.setTimeout(() => receptor.classList.remove("receptor-hit"), 180);
  }
  updateDancePanel(performance.now(), true);
}

function renderDanceNotes(chartTime) {
  if (!dance) return;
  const host = document.getElementById("dance-notes");
  if (!host) return;
  const visible = getVisibleNotes(dance.session, chartTime);
  const visibleIds = new Set(visible.map((note) => note.id));
  const path = {
    up: [50, -5, 50, 20],
    down: [50, 108, 50, 84],
    left: [-8, 53, 24, 53],
    right: [108, 53, 76, 53],
  };
  for (const note of visible) {
    let node = dance.noteNodes.get(note.id);
    if (!node) {
      node = document.createElement("span");
      const isBurst = note.id.startsWith("burst-");
      node.className = `rhythm-note ${note.direction}${isBurst ? " burst-note" : ""}`;
      node.textContent = DIR_GLYPHS[note.direction];
      node.setAttribute("aria-label", `${note.direction} note`);
      host.append(node);
      dance.noteNodes.set(note.id, node);
    }
    const [startX, startY, endX, endY] = path[note.direction];
    const span = Math.max(1, note.targetTimestamp - note.spawnTimestamp);
    const progress = Math.max(0, Math.min(1, (chartTime - note.spawnTimestamp) / span));
    node.style.left = `${startX + (endX - startX) * progress}%`;
    node.style.top = `${startY + (endY - startY) * progress}%`;
    node.style.opacity = String(Math.min(1, 0.5 + progress * 0.5));
  }
  for (const [id, node] of dance.noteNodes) {
    if (!visibleIds.has(id)) {
      node.remove();
      dance.noteNodes.delete(id);
    }
  }
}

function updateDancePanel(now = performance.now(), force = false) {
  if (!dance || !panel.open) return;
  const session = dance.session;
  const chartTime = danceClock();
  if (session.status === "countdown" || session.status === "playing") {
    updateRhythmSession(session, chartTime, now);
  }
  const stats = getRhythmStats(session);
  const countdown = document.getElementById("dance-countdown");
  const score = document.getElementById("dance-score");
  const accuracy = document.getElementById("dance-accuracy");
  const combo = document.getElementById("dance-combo");
  const feedback = document.getElementById("dance-feedback");
  const pauseButton = document.getElementById("pause-dance");
  const resumeButton = document.getElementById("resume-dance");
  const stage = document.getElementById("dance-stage");
  const feverBanner = document.getElementById("fever-banner");
  if (!countdown || !score || !accuracy || !combo || !feedback) return;
  if (session.status === "countdown") {
    countdown.textContent = `START IN ${Math.max(1, Math.ceil((session.countdownEndsAt - now) / 1000))}`;
  } else if (session.status === "paused") {
    countdown.textContent = "PAUSED";
  } else {
    countdown.textContent = `${stats.resolvedNotes} / ${stats.totalNotes} NOTES · ${RHYTHM_DIFFICULTIES[dance.difficulty].label.toUpperCase()}`;
  }
  const totalScore = stats.score + dance.feverBonus;
  score.textContent = `SCORE ${totalScore}`;
  accuracy.textContent = `ACCURACY ${stats.accuracy}%`;
  combo.textContent = `COMBO ${stats.combo} · MAX ${stats.maxCombo}`;
  feedback.textContent = dance.feedback;

  const showCrew = stats.combo >= BACKUP_DANCER_COMBO;
  const showFever = stats.combo >= FEVER_COMBO;
  if (stage) {
    stage.classList.toggle("crew-active", showCrew);
    stage.classList.toggle("fever-active", showFever);
  }
  if (feverBanner) feverBanner.hidden = !showFever;

  if (pauseButton && resumeButton) {
    pauseButton.hidden = session.status === "paused" || session.status === "ended";
    pauseButton.disabled = session.status === "ready";
    resumeButton.hidden = session.status !== "paused";
  }
  if (session.status === "playing") renderDanceNotes(chartTime);
  if (!force) {
    const beatLength = 60000 / dance.bpm;
    if (stage) stage.classList.toggle("beat-pulse", chartTime >= 0 && chartTime % beatLength < 100);
    const actor = document.getElementById("dance-character");
    if (actor && now >= dance.motionUntil) {
      actor.classList.remove("dance-hit", "dance-perfect");
      actor.dataset.pose = "front";
      panel.querySelectorAll("[data-backup-dancer]").forEach((d) => { d.dataset.pose = "front"; });
    }
  }
  if (session.status === "playing" && chartTime >= dance.endAt
    && session.notes.every((note) => note.status !== "pending")) finishDance();
}

function pauseDance() {
  if (!dance || (dance.session.status !== "playing" && dance.session.status !== "countdown")) return;
  pauseRhythmSession(dance.session, performance.now());
  dance.track.pause();
  updateDancePanel(performance.now(), true);
}

async function resumeDance() {
  const activeDance = dance;
  if (!activeDance || activeDance.session.status !== "paused") return;
  try {
    await activeDance.track.resume();
  } catch (error) {
    const chartTime = activeDance.track.getTimeMs();
    activeDance.silentTrack = activeDance.track;
    activeDance.track = createFallbackRhythmTrack(0, chartTime);
    activeDance.silentFallback = true;
    activeDance.feedback = "Beat audio unavailable; continuing with the device clock.";
    showToast(`The beat track could not resume: ${error.message}. Continuing without music.`, 5000);
  }
  if (dance !== activeDance || activeDance.session.status !== "paused") return;
  resumeRhythmSession(activeDance.session, performance.now());
  updateDancePanel(performance.now(), true);
}

function restartDance() {
  if (!dance) return;
  const difficulty = dance.difficulty;
  stopDanceTracks(dance);
  dance = null;
  void startDance(difficulty);
}

function leaveDance() {
  if (dance) stopDanceTracks(dance);
  dance = null;
  danceKeysDown.clear();
  panel.close();
  mode = "world";
  persist();
  canvas.focus({ preventScroll: true });
}

function finishDance() {
  if (!dance || dance.session.status === "ended") return;
  const finished = dance;
  const result = endRhythmSession(finished.session, danceClock());
  stopDanceTracks(finished);
  danceKeysDown.clear();
  const totalScore = result.score + finished.feverBonus;
  const today = localDate();
  const won = result.accuracy >= 60;
  const compBuff = getCompanionBuff(state);
  const dailyRewardId = `dance-daily:${today}`;
  let earnedCoins = won && !state.danceRewards.includes(today) && claimRewardOnce(state, dailyRewardId, 5) ? 5 : 0;
  if (won) {
    if (!state.danceRewards.includes(today)) state.danceRewards.push(today);
    updateDaily("dance");
    const stageBonus = (result.maxCombo >= FEVER_COMBO ? 3 : 0) + compBuff.coinBonus;
    if (stageBonus > 0) {
      addCoins(state, stageBonus);
      earnedCoins += stageBonus;
    }
  }
  const recordId = `${CHARACTER_IDS[state.character]}:${finished.difficulty}`;
  const previous = state.danceHighScores[recordId];
  if (!previous || result.accuracy > previous.accuracy
    || (result.accuracy === previous.accuracy && totalScore > previous.score)) {
    state.danceHighScores[recordId] = {
      score: totalScore,
      accuracy: result.accuracy,
      maxCombo: result.maxCombo,
      grade: result.grade,
      recordedAt: new Date().toISOString(),
    };
  }
  const sessionClaim = `dance-session:${finished.id}`;
  if (!state.claimedRewards.includes(sessionClaim)) state.claimedRewards.push(sessionClaim);
  dance = null;
  refreshProgression();
  persist();
  audio.play(won ? "reward" : "fail");
  const counts = result.judgementCounts;
  present(won ? "Dance Results · Stage Clear!" : "Dance Results", `${state.character} · ${RHYTHM_DIFFICULTIES[finished.difficulty].label} · Grade ${result.grade}`, `
    <div class="notice ${won ? "success" : "warn"}">${won
      ? `Chart cleared at ${result.accuracy}% accuracy! ${earnedCoins ? `Earned +${earnedCoins} Star Coins!` : "Great performance!"}`
      : "Reach 60% accuracy for a clear and bonus Star Coins. Retry anytime!"}</div>
    <div class="stat-row">
      <span class="stat-chip">Total Score ${totalScore}</span>
      ${finished.feverBonus > 0 ? `<span class="stat-chip">🔥 Fever Bonus +${finished.feverBonus}</span>` : ""}
      <span class="stat-chip">Accuracy ${result.accuracy}%</span>
      <span class="stat-chip">Max combo ${result.maxCombo}</span>
      <span class="stat-chip">Grade ${result.grade}</span>
    </div>
    <p class="dialog-copy">Perfect ${counts.Perfect} · Great ${counts.Great} · Good ${counts.Good} · Miss ${counts.Miss}</p>
    <div class="button-row">
      <button class="ui-button primary" type="button" data-action="retry-dance" data-difficulty="${finished.difficulty}">Retry ${RHYTHM_DIFFICULTIES[finished.difficulty].label}</button>
      <button class="ui-button quiet" type="button" data-action="leave-dance">Return to Island</button>
    </div>
  `);
}

function claimQuest(questId) {
  const quest = QUEST_BY_ID.get(questId);
  if (!quest || state.quests[questId] !== "completed") return;
  const rewardId = `quest:${questId}`;
  if (!claimRewardOnce(state, rewardId, quest.coins)) return;
  state.quests[questId] = "claimed";
  refreshProgression();
  persist();
  audio.play("reward");
  openQuests();
}

function claimDaily() {
  ensureDaily();
  const challenge = getDailyChallenge(state.daily.date);
  if (state.daily.claimed || state.daily.progress < challenge.target) return;
  state.daily.claimed = true;
  addCoins(state, 12);
  state.claimedRewards.push(`daily:${state.daily.date}`);
  refreshProgression();
  persist();
  audio.play("reward");
  openQuests();
}

function createEncounterRewardId() {
  return globalThis.crypto?.randomUUID?.() ?? `encounter-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function pickZoneMonster(zone, isNight) {
  if (isNight && Math.random() < 0.55) {
    return GUARD_MONSTERS.find((m) => m.id === "shadow") ?? GUARD_MONSTERS[2];
  }
  if (zone?.favoredMonster && Math.random() < 0.5) {
    return GUARD_MONSTERS.find((m) => m.id === zone.favoredMonster) ?? GUARD_MONSTERS[0];
  }
  return GUARD_MONSTERS[Math.floor(Math.random() * GUARD_MONSTERS.length)];
}

function encounterRoll(zone = null) {
  applyPassiveRegeneration(state, Date.now());
  const isNight = getWorldTimePhase(state) === "night";
  const usedShinyCharm = (state.buffs?.shinyCharges ?? 0) > 0;
  if (usedShinyCharm) state.buffs.shinyCharges -= 1;

  const species = rollZoneSpecies(zone);
  const referenceCharacter = state.character;
  const referenceCharacterLevel = getPartyMember(state, referenceCharacter).level;
  const rolledLevel = rollMonsterLevel(referenceCharacterLevel);
  const rarity = rollIconRarity(rolledLevel.levelDifference, Math.random, {
    shinyCharm: usedShinyCharm,
    isNight,
  });
  const monster = pickZoneMonster(zone, isNight);
  currentWild = {
    species: species.id,
    variant: rarity,
    rarity,
    zoneName: zone?.name ?? "Island Meadow",
    usedShinyCharm,
    isNightEncounter: isNight,
    monsterId: monster.id,
    monsterLevel: rolledLevel.monsterLevel,
    levelDifference: rolledLevel.levelDifference,
    threatId: rolledLevel.threat.id,
    referenceCharacter,
    rewardReferenceLevel: referenceCharacterLevel,
    rewardLevelDifference: rolledLevel.levelDifference,
    rewardId: createEncounterRewardId(),
  };
  currentBattle = null;
  mode = "encounter";
  state.position = nearestSafePosition(state.position, PLAYER_RADIUS);
  persist();
  audio.play("encounter");
  window.setTimeout(() => {
    if (currentWild && mode === "encounter") openEncounterPreview();
  }, 220);
}

function nextGrassThreshold() {
  return 8 + Math.floor(Math.random() * 13);
}

function updateWorld(delta) {
  if (mode !== "world" || backgroundPaused || !state.character) return;
  const keyX = (keysDown.has("right") ? 1 : 0) - (keysDown.has("left") ? 1 : 0);
  const keyY = (keysDown.has("down") ? 1 : 0) - (keysDown.has("up") ? 1 : 0);
  const horizontal = Math.max(-1, Math.min(1, keyX + joyInput.x));
  const vertical = Math.max(-1, Math.min(1, keyY + joyInput.y));
  const magnitude = Math.hypot(horizontal, vertical);
  walking = magnitude > 0.08;
  if (state.companion) {
    companionPos = stepCompanionFollower(companionPos, state.position, facing, delta);
  }
  if (!walking) return;
  if (Math.abs(horizontal) >= Math.abs(vertical)) facing = horizontal < 0 ? "left" : "right";
  else facing = vertical < 0 ? "up" : "down";

  const compBuff = getCompanionBuff(state);
  const bootsMult = state.upgrades?.sprintBoots ? 1.28 : 1;
  const speed = PLAYER_SPEED * bootsMult * compBuff.speedMultiplier;
  const scale = speed * delta / magnitude;
  const moved = movePlayer(state.position, horizontal * scale, vertical * scale, PLAYER_RADIUS);
  if (moved.moved <= 0) return;
  state.position.x = moved.x;
  state.position.y = moved.y;
  updateSceneLabel();
  animationTime += delta;

  if (state.upgrades?.sprintBoots || (state.companion && state.companion.variant !== "normal")) {
    stepSparkleDistance += moved.moved;
    if (stepSparkleDistance >= 22) {
      stepSparkleDistance = 0;
      const trailColor = state.companion?.variant === "legendary" ? "#ff9ce3" : "#ffe27a";
      const origin = state.companion && companionPos ? companionPos : state.position;
      addParticles(origin.x + (Math.random() - 0.5) * 10, origin.y - 8, 1, trailColor);
    }
  }

  const zone = findEncounterZone(state.position.x, state.position.y);
  if (zone) {
    grassStepDistance += moved.moved;
    while (grassStepDistance >= GRASS_STEP_DISTANCE) {
      grassStepDistance -= GRASS_STEP_DISTANCE;
      grassSteps += 1;
      if (grassSteps % 4 === 0) audio.play("step");
      addParticles(state.position.x + (Math.random() - 0.5) * 14, state.position.y - 8, 2, "#c8ed75");
      if (grassSteps >= nextEncounterSteps && performance.now() >= encounterCooldownUntil) {
        grassSteps = 0;
        nextEncounterSteps = nextGrassThreshold();
        encounterRoll(zone);
        return;
      }
    }
  }
}

function addParticles(x, y, amount, color) {
  for (let index = 0; index < amount && particlePool.length < 90; index++) {
    particlePool.push({
      x, y,
      vx: (Math.random() - 0.5) * 14,
      vy: -8 - Math.random() * 18,
      life: 0.35 + Math.random() * 0.3,
      maxLife: 0.65,
      color,
      size: 2 + Math.floor(Math.random() * 2),
    });
  }
}

function drawGuide(now) {
  const bob = Math.sin(now / 450) * 2;
  const { x, y } = GUIDE;
  context.fillStyle = "rgba(12, 31, 51, .28)";
  context.beginPath();
  context.ellipse(x, y - 2, 14, 4, 0, 0, Math.PI * 2);
  context.fill();
  drawStar(context, x, y - 20 + bob, 11, "#ffda65");
  context.fillStyle = "#293450";
  context.fillRect(x - 4, y - 22 + bob, 2, 2);
  context.fillRect(x + 3, y - 22 + bob, 2, 2);
}

function drawMemberNpc(npc, now) {
  const sprite = images.characters[npc.character];
  if (!sprite) return;
  const bob = Math.sin(now / 520 + npc.x) * 1.4;
  const near = Math.hypot(state.position.x - npc.x, state.position.y - npc.y) <= 48;
  const cheeredToday = state.memberCheers?.[npc.character] === localDate();

  context.fillStyle = "rgba(16, 29, 47, .28)";
  context.beginPath();
  context.ellipse(npc.x, npc.y - 2, 10, 4, 0, 0, Math.PI * 2);
  context.fill();

  const frame = near ? 3 : 0;
  const width = 42;
  const height = 46;
  context.drawImage(sprite, frame * 160, 0, 160, 176, Math.round(npc.x - width / 2), Math.round(npc.y - height + bob), width, height);

  if (!cheeredToday || near) {
    context.save();
    context.font = "bold 9px monospace";
    context.textAlign = "center";
    const tag = near ? `[E] ${npc.character}` : "✦";
    const boxWidth = near ? Math.max(46, tag.length * 6 + 8) : 16;
    context.fillStyle = "rgba(18, 28, 48, 0.88)";
    context.fillRect(Math.round(npc.x - boxWidth / 2), Math.round(npc.y - height - 15 + bob), boxWidth, 13);
    context.fillStyle = cheeredToday ? "#b8ecff" : "#ffda65";
    context.fillText(tag, Math.round(npc.x), Math.round(npc.y - height - 5 + bob));
    context.restore();
  }
}

function drawCompanion(now) {
  if (!state.companion) return;
  const icon = images.icons[state.companion.species];
  if (!icon) return;
  const pos = companionPos ?? { x: state.position.x, y: state.position.y - 20 };
  const bob = Math.sin(now / 280) * 3;
  const size = 24;

  context.save();
  context.fillStyle = "rgba(12, 24, 42, 0.25)";
  context.beginPath();
  context.ellipse(pos.x, pos.y - 1, 7, 2.5, 0, 0, Math.PI * 2);
  context.fill();

  if (state.companion.variant !== "normal") {
    context.strokeStyle = state.companion.variant === "legendary" ? "rgba(255, 146, 222, 0.75)" : "rgba(255, 224, 112, 0.75)";
    context.lineWidth = 1.6;
    context.beginPath();
    context.arc(pos.x, pos.y - 14 + bob, 13 + Math.sin(now / 220) * 1.5, 0, Math.PI * 2);
    context.stroke();
  }
  context.drawImage(icon, Math.round(pos.x - size / 2), Math.round(pos.y - 26 + bob), size, size);
  context.restore();
}

function drawStar(ctx, x, y, radius, color) {
  ctx.beginPath();
  for (let index = 0; index < 10; index++) {
    const angle = -Math.PI / 2 + index * Math.PI / 5;
    const length = index % 2 === 0 ? radius : radius * 0.46;
    const px = x + Math.cos(angle) * length;
    const py = y + Math.sin(angle) * length;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "#263653";
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawGrass(now) {
  context.save();
  for (let zoneIndex = 0; zoneIndex < ENCOUNTER_ZONES.length; zoneIndex++) {
    const zone = ENCOUNTER_ZONES[zoneIndex];
    const sway = Math.sin(now / 420 + zoneIndex) * 1.2;
    for (let x = zone.x + 5; x < zone.x + zone.width; x += 16) {
      for (let y = zone.y + 6 + ((x + zoneIndex * 7) % 13); y < zone.y + zone.height; y += 18) {
        if (SOLID_POLYGONS.some((polygon) => pointInside(x, y, polygon))) continue;
        context.fillStyle = "#238d47";
        context.fillRect(Math.round(x), Math.round(y - 3), 2, 5);
        context.fillStyle = "#9ed34f";
        context.fillRect(Math.round(x + 3), Math.round(y - 5 + sway), 2, 6);
        context.fillStyle = "#53b84d";
        context.fillRect(Math.round(x + 6), Math.round(y - 2), 2, 4);
      }
    }
  }
  context.restore();
}

function pointInside(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function drawEnvironment(now, phase) {
  context.save();
  context.globalAlpha = 0.28;
  const ripplePositions = [[880, 489], [1020, 527], [760, 611], [829, 633]];
  for (let index = 0; index < ripplePositions.length; index++) {
    const [x, y] = ripplePositions[index];
    const offset = (now / 750 + index * 0.7) % 1;
    context.strokeStyle = "#b8ecff";
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(x, y, 5 + offset * 9, 2 + offset * 3, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.globalAlpha = phase === "night" ? 0.35 : 0.7;
  for (let index = 0; index < 4; index++) {
    const x = ((now / (70 + index * 15) + index * 370) % (MAP.width + 140)) - 70;
    const y = 93 + index * 27;
    context.fillStyle = phase === "sunset" ? "#ffe0c2" : "#eefaff";
    context.fillRect(Math.round(x), y, 15, 3);
    context.fillRect(Math.round(x + 5), y - 3, 13, 3);
    context.fillRect(Math.round(x + 9), y + 3, 11, 2);
  }
  if (phase === "night") {
    // Twinkling meadow fireflies!
    for (let i = 0; i < ENCOUNTER_ZONES.length * 2; i++) {
      const z = ENCOUNTER_ZONES[i % ENCOUNTER_ZONES.length];
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(now / 380 + i * 1.7));
      const fx = z.x + ((i * 47 + Math.sin(now / 900 + i) * 14) % z.width);
      const fy = z.y + ((i * 31 + Math.cos(now / 800 + i) * 10) % z.height);
      context.globalAlpha = pulse;
      context.fillStyle = i % 3 === 0 ? "#9ef8ff" : "#ffe97d";
      context.fillRect(Math.round(fx), Math.round(fy), 3, 3);
    }
  }
  context.restore();
}

function drawTimeAtmosphere(phase) {
  if (phase === "day") return;
  context.save();
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  if (phase === "sunset") {
    const grad = context.createLinearGradient(0, 0, 0, viewHeight);
    grad.addColorStop(0, "rgba(255, 120, 72, 0.19)");
    grad.addColorStop(1, "rgba(110, 42, 92, 0.14)");
    context.fillStyle = grad;
    context.fillRect(0, 0, viewWidth, viewHeight);
  } else if (phase === "night") {
    context.fillStyle = "rgba(12, 20, 52, 0.33)";
    context.fillRect(0, 0, viewWidth, viewHeight);
  }
  context.restore();
}

function drawDiscoveryMarkers() {
  for (const building of BUILDINGS) {
    const visited = state.discoveredLocations.includes(building.id);
    const near = Math.hypot(state.position.x - building.x, state.position.y - building.y) <= building.radius + 22;
    if (visited && !near) continue;
    const y = building.y - (building.kind === "home" ? 60 : building.kind === "market" ? 44 : 52);
    drawStar(context, building.x, y, near ? 7 : 5, visited ? "#a4eac3" : "#ffda65");
    if (near) {
      context.font = "bold 10px monospace";
      context.textAlign = "center";
      context.fillStyle = "#17243d";
      context.fillRect(building.x - 12, building.y + 8, 24, 16);
      context.fillStyle = "#fff4bf";
      context.fillText("E", building.x, building.y + 20);
    }
  }
}

function drawPlayer() {
  const { x, y } = state.position;
  context.fillStyle = "rgba(16, 29, 47, .32)";
  context.beginPath();
  context.ellipse(x, y - 2, 11, 4, 0, 0, Math.PI * 2);
  context.fill();
  const sprite = images.characters[state.character];
  if (!sprite) {
    context.fillStyle = "#ffda65";
    context.fillRect(x - 9, y - 30, 18, 27);
    return;
  }
  let frame = 0;
  if (walking) frame = Math.floor(animationTime * 7) % 2 === 0 ? 1 : 2;
  else if (facing === "right") frame = 3;
  const flip = facing === "right";
  const width = 46;
  const height = 50;
  context.save();
  if (flip) {
    context.translate(Math.round(x * 2), 0);
    context.scale(-1, 1);
    context.drawImage(sprite, frame * 160, 0, 160, 176, Math.round(x - width / 2), Math.round(y - height), width, height);
  } else {
    context.drawImage(sprite, frame * 160, 0, 160, 176, Math.round(x - width / 2), Math.round(y - height), width, height);
  }
  context.restore();
}

function buildCanopySprites(mapImage) {
  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = MAP.width;
  fullCanvas.height = MAP.height;
  const fullCtx = fullCanvas.getContext("2d", { willReadFrequently: true });
  if (!fullCtx) return [];
  fullCtx.imageSmoothingEnabled = false;
  fullCtx.drawImage(mapImage, 0, 0, MAP.width, MAP.height);
  const fullData = fullCtx.getImageData(0, 0, MAP.width, MAP.height).data;

  const pxOffset = (x, y) => (y * MAP.width + x) * 4;
  const isDarkBorder = (x, y) => {
    if (x < 0 || y < 0 || x >= MAP.width || y >= MAP.height) return true;
    const idx = pxOffset(x, y);
    return fullData[idx] < 65 && fullData[idx + 1] < 85 && fullData[idx + 2] < 55;
  };

  return TREE_CANOPIES.map((canopy) => {
    const pad = 4;
    const left = Math.max(0, canopy.x - canopy.radiusX - pad);
    const top = Math.max(0, canopy.y - canopy.radiusY - pad);
    const right = Math.min(MAP.width - 1, canopy.x + canopy.radiusX + pad);
    const bottom = Math.min(MAP.height - 1, Math.min(canopy.trunkY - 6, canopy.y + canopy.radiusY + pad));
    const width = right - left + 1;
    const height = bottom - top + 1;

    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = width;
    spriteCanvas.height = height;
    const spriteCtx = spriteCanvas.getContext("2d");
    const outImg = spriteCtx.createImageData(width, height);
    const out = outImg.data;

    let topY = canopy.y;
    while (topY > top && !isDarkBorder(canopy.x, topY)) topY -= 1;
    let borderSteps = 0;
    while (topY > top && isDarkBorder(canopy.x, topY) && borderSteps < 4) {
      topY -= 1;
      borderSteps += 1;
    }
    topY += 1;

    let botY = canopy.y;
    while (botY < bottom && !isDarkBorder(canopy.x, botY)) botY += 1;
    borderSteps = 0;
    while (botY < bottom && isDarkBorder(canopy.x, botY) && borderSteps < 4) {
      botY += 1;
      borderSteps += 1;
    }
    botY -= 1;

    for (let y = topY; y <= botY; y++) {
      let lx = canopy.x;
      let rx = canopy.x;
      if (isDarkBorder(canopy.x, y)) {
        // Cap row at the very top or bottom of the crown outline
        let capSteps = 0;
        while (lx > left && isDarkBorder(lx - 1, y) && capSteps < 14) { lx -= 1; capSteps += 1; }
        capSteps = 0;
        while (rx < right && isDarkBorder(rx + 1, y) && capSteps < 14) { rx += 1; capSteps += 1; }
      } else {
        while (lx > left && !isDarkBorder(lx, y)) lx -= 1;
        let bLeft = 0;
        while (lx > left && isDarkBorder(lx, y) && bLeft < 4) { lx -= 1; bLeft += 1; }
        lx += 1;

        while (rx < right && !isDarkBorder(rx, y)) rx += 1;
        let bRight = 0;
        while (rx < right && isDarkBorder(rx, y) && bRight < 4) { rx += 1; bRight += 1; }
        rx -= 1;
      }

      for (let x = lx; x <= rx; x++) {
        const src = pxOffset(x, y);
        const dst = ((y - top) * width + (x - left)) * 4;
        out[dst] = fullData[src];
        out[dst + 1] = fullData[src + 1];
        out[dst + 2] = fullData[src + 2];
        out[dst + 3] = 255;
      }
    }

    spriteCtx.putImageData(outImg, 0, 0);
    return {
      canvas: spriteCanvas,
      left,
      top,
      trunkY: canopy.trunkY,
    };
  });
}

function drawCanopySprite(canopySprite) {
  context.drawImage(canopySprite.canvas, canopySprite.left, canopySprite.top);
}

function updateParticles(delta) {
  for (let index = particlePool.length - 1; index >= 0; index--) {
    const particle = particlePool[index];
    particle.life -= delta;
    if (particle.life <= 0) {
      particlePool.splice(index, 1);
      continue;
    }
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
  }
}

function drawParticles() {
  for (const particle of particlePool) {
    context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    context.fillStyle = particle.color;
    context.fillRect(Math.round(particle.x), Math.round(particle.y), particle.size, particle.size);
  }
  context.globalAlpha = 1;
}

function drawDebug() {
  context.save();
  context.lineWidth = 2;
  context.strokeStyle = "rgba(255, 66, 100, .9)";
  context.beginPath();
  WALKABLE_LAND.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  context.closePath();
  context.stroke();
  for (const polygon of SOLID_POLYGONS) {
    context.fillStyle = "rgba(255, 45, 70, .2)";
    context.strokeStyle = "rgba(255, 45, 70, .85)";
    context.beginPath();
    polygon.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
    context.fill();
    context.stroke();
  }
  for (const zone of ENCOUNTER_ZONES) {
    context.fillStyle = "rgba(255, 222, 73, .15)";
    context.strokeStyle = "#ffe15e";
    context.strokeRect(zone.x, zone.y, zone.width, zone.height);
    context.fillRect(zone.x, zone.y, zone.width, zone.height);
  }
  for (const building of BUILDINGS) {
    context.strokeStyle = "#4cf3c7";
    context.beginPath();
    context.arc(building.x, building.y, building.radius, 0, Math.PI * 2);
    context.stroke();
  }
  context.fillStyle = "#fff";
  context.font = "12px monospace";
  context.fillText(`${Math.round(state.position.x)}, ${Math.round(state.position.y)}`, state.position.x + 15, state.position.y - 22);
  context.restore();
}

function render(now, delta) {
  if (!images.map) return;
  const phase = getWorldTimePhase(state);
  const zoom = viewWidth < 560 ? 1.22 : 1.38;
  updateCamera(camera, state.position, viewWidth, viewHeight, zoom, lastFrame === 0 ? 1 : delta, MAP.width, MAP.height);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, viewWidth, viewHeight);
  context.imageSmoothingEnabled = false;
  context.save();
  context.translate(viewWidth / 2, viewHeight / 2);
  context.scale(zoom, zoom);
  context.translate(-camera.x, -camera.y);
  context.drawImage(images.map, 0, 0, MAP.width, MAP.height);
  drawEnvironment(now, phase);
  drawGrass(now);
  drawDiscoveryMarkers();

  const actors = [
    { y: GUIDE.y, draw: () => drawGuide(now) },
    { y: state.position.y, draw: () => drawPlayer() },
    ...MEMBER_HANGOUTS
      .filter((npc) => npc.character !== state.character)
      .map((npc) => ({ y: npc.y, draw: () => drawMemberNpc(npc, now) })),
    ...images.canopies.map((canopySprite) => ({
      y: canopySprite.trunkY - 4,
      draw: () => drawCanopySprite(canopySprite),
    })),
  ];
  if (state.companion) {
    const cy = (companionPos ?? state.position).y;
    actors.push({ y: cy, draw: () => drawCompanion(now) });
  }
  actors.sort((a, b) => a.y - b.y);
  for (const actor of actors) actor.draw();

  drawParticles();
  if (debugMode) drawDebug();
  context.restore();
  drawTimeAtmosphere(phase);
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  viewWidth = rect.width;
  viewHeight = rect.height;
  canvas.width = Math.round(viewWidth * pixelRatio);
  canvas.height = Math.round(viewHeight * pixelRatio);
  context.imageSmoothingEnabled = false;
}

function frame(now) {
  frameId = 0;
  if (document.hidden || backgroundPaused || !images.map) return;
  const delta = Math.min(0.05, Math.max(0, (now - (lastFrame || now)) / 1000));
  lastFrame = now;
  if (now - lastRegenTick >= 1000) {
    if (applyPassiveRegeneration(state, Date.now(), mode === "battle")) renderHud();
    else updateTimeBadge();
    lastRegenTick = now;
  }
  updateWorld(delta);
  updateParticles(delta);
  if (mode === "dance" && dance) {
    updateDancePanel(now);
  } else if (mode === "battle" && currentBattle && !currentBattle.actionPending) {
    const cursor = document.getElementById("timing-cursor");
    if (cursor) cursor.style.left = `${Math.round(getTimingCursorPosition(now) * 100)}%`;
  }
  render(now, delta);
  frameId = requestAnimationFrame(frame);
}

function startLoop() {
  if (!frameId && !document.hidden && !backgroundPaused && images.map) frameId = requestAnimationFrame(frame);
}

function stopLoop() {
  if (frameId) window.cancelAnimationFrame(frameId);
  frameId = 0;
}

function interact() {
  if (mode !== "world" || !state.character) return;
  const npc = findNearbyMemberNpc(state.position, state.character);
  if (npc) {
    audio.play("ui");
    openMemberNpc(npc);
    return;
  }
  const building = findNearbyBuilding(state.position);
  if (building) {
    openBuilding(building.id);
    return;
  }
  if (inGuideRange(state.position)) {
    openGuide();
    return;
  }
  showToast("Nothing nearby to interact with. Walk up to a KAIA explorer or glowing landmark star!");
}

function updateSceneLabel() {
  const zone = findEncounterZone(state.position.x, state.position.y);
  const building = findNearbyBuilding(state.position);
  const label = building?.label ?? (zone ? zone.name.toUpperCase() : "HOME ISLAND");
  if (label === lastSceneLabel) return;
  lastSceneLabel = label;
  document.getElementById("scene-label").textContent = label;
}

function onKeyDown(event) {
  if (event.code === "Escape") {
    if (mode === "dance" && dance) {
      event.preventDefault();
      if (dance.session.status === "paused") resumeDance();
      else pauseDance();
      return;
    }
    if (!panel.open) {
      event.preventDefault();
      openMenu();
    }
    return;
  }
  if (mode === "battle" && currentBattle && !currentBattle.actionPending && !event.repeat && event.code === "Space") {
    event.preventDefault();
    executeCombatTurn(false);
    return;
  }
  if (mode === "dance" && dance) {
    if (DIR_KEYS[event.code]) {
      if (event.repeat || danceKeysDown.has(event.code)) return;
      danceKeysDown.add(event.code);
      event.preventDefault();
      danceHit(DIR_KEYS[event.code]);
    } else if (!event.repeat && (event.code === "Space" || event.code === "Enter")) {
      event.preventDefault();
    }
    return;
  }
  if (panel.open) return;
  const direction = DIR_KEYS[event.code];
  if (direction) {
    event.preventDefault();
    keysDown.add(direction);
    void audio.unlock();
    return;
  }
  if (!event.repeat && (event.code === "KeyE" || event.code === "Space" || event.code === "Enter")) {
    event.preventDefault();
    void audio.unlock();
    interact();
  }
}

function onKeyUp(event) {
  danceKeysDown.delete(event.code);
  const direction = DIR_KEYS[event.code];
  if (direction) keysDown.delete(direction);
}

function attachTouchControls() {
  const baseEl = document.getElementById("ia-joystick");
  const knobEl = document.getElementById("ia-joystick-knob");

  const resetJoy = () => {
    joyInput.x = 0;
    joyInput.y = 0;
    joyInput.pointerId = null;
    if (knobEl) knobEl.style.transform = "translate(0px, 0px)";
    if (baseEl) baseEl.classList.remove("is-active", "dir-up", "dir-down", "dir-left", "dir-right");
  };
  joyInput.reset = resetJoy;

  if (baseEl && knobEl) {
    const updateFromEvent = (event) => {
      const rect = baseEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.34);
      const deadzone = 9;
      let dx = event.clientX - cx;
      let dy = event.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      if (dist < deadzone) {
        joyInput.x = 0;
        joyInput.y = 0;
      } else {
        joyInput.x = dx / maxR;
        joyInput.y = dy / maxR;
      }
      baseEl.classList.add("is-active");
      baseEl.classList.toggle("dir-left", joyInput.x < -0.25);
      baseEl.classList.toggle("dir-right", joyInput.x > 0.25);
      baseEl.classList.toggle("dir-up", joyInput.y < -0.25);
      baseEl.classList.toggle("dir-down", joyInput.y > 0.25);
    };

    baseEl.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (joyInput.pointerId !== null && joyInput.pointerId !== event.pointerId) return;
      joyInput.pointerId = event.pointerId;
      baseEl.setPointerCapture?.(event.pointerId);
      updateFromEvent(event);
      void audio.unlock();
    });
    baseEl.addEventListener("pointermove", (event) => {
      if (event.pointerId !== joyInput.pointerId) return;
      event.preventDefault();
      updateFromEvent(event);
    });
    const endJoy = (event) => {
      if (event && event.pointerId !== joyInput.pointerId) return;
      if (event) event.preventDefault();
      resetJoy();
    };
    baseEl.addEventListener("pointerup", endJoy);
    baseEl.addEventListener("pointercancel", endJoy);
    baseEl.addEventListener("lostpointercapture", endJoy);
  }

  window.addEventListener("blur", resetJoy);

  // Sync body.dialog-open so touch controls hide automatically during modals/battles/rhythm
  const syncDialogClass = () => {
    const isOpen = panel.open;
    document.body.classList.toggle("dialog-open", isOpen);
    if (isOpen) {
      keysDown.clear();
      resetJoy();
    }
  };
  const dialogObs = new MutationObserver(syncDialogClass);
  dialogObs.observe(panel, { attributes: true, attributeFilter: ["open"] });
  syncDialogClass();

  // Optional Mobile Fullscreen + Auto-Landscape controls
  const fsPrompt = document.getElementById("ia-fs-prompt");
  const fsAccept = document.getElementById("ia-fs-accept");
  const fsDismiss = document.getElementById("ia-fs-dismiss");
  const rotateHint = document.getElementById("ia-rotate-hint");
  const rotateDismiss = document.getElementById("ia-rotate-dismiss");
  const fsButtons = [
    document.getElementById("fullscreen-button"),
    document.getElementById("ia-fs-btn"),
  ].filter(Boolean);

  const isMobileViewport = () =>
    window.matchMedia("(hover: none) and (pointer: coarse)").matches || window.innerWidth <= 900;
  const isFullscreenActive = () =>
    Boolean(document.fullscreenElement || document.webkitFullscreenElement || document.body.classList.contains("is-immersive"));

  const syncFsButtons = () => {
    const active = isFullscreenActive();
    for (const btn of fsButtons) {
      btn.textContent = active ? "✕" : "⛶";
      btn.title = active ? "Exit Fullscreen" : "Fullscreen Landscape";
    }
    window.setTimeout(resizeCanvas, 60);
  };

  const enterFullscreen = async () => {
    let locked = false;
    try {
      const req = document.body.requestFullscreen || document.body.webkitRequestFullscreen;
      if (req) {
        await req.call(document.body);
        try {
          if (screen.orientation?.lock) {
            await screen.orientation.lock("landscape");
            locked = true;
          }
        } catch { /* iOS Safari or browser without orientation lock */ }
      } else {
        document.body.classList.add("is-immersive");
      }
    } catch {
      document.body.classList.add("is-immersive");
    }
    if (fsPrompt) fsPrompt.hidden = true;
    syncFsButtons();
    const isIOSBrowser = /iPhone|iPad|iPod/i.test(navigator.userAgent) && !window.navigator.standalone;
    if (rotateHint) {
      rotateHint.hidden = !((!locked && window.innerHeight > window.innerWidth && isMobileViewport()) || isIOSBrowser);
    }
  };

  const exitFullscreen = async () => {
    document.body.classList.remove("is-immersive");
    if (rotateHint) rotateHint.hidden = true;
    try {
      if (screen.orientation?.unlock) screen.orientation.unlock();
    } catch { /* ignore */ }
    try {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if ((document.fullscreenElement || document.webkitFullscreenElement) && exitFn) {
        await exitFn.call(document);
      }
    } catch { /* ignore */ }
    syncFsButtons();
  };

  const toggleFullscreen = () => {
    if (isFullscreenActive()) void exitFullscreen();
    else void enterFullscreen();
  };

  fsButtons.forEach((btn) => btn.addEventListener("click", toggleFullscreen));
  document.getElementById("ia-map-btn")?.addEventListener("click", () => { if (!panel.open) openMap(); });
  document.getElementById("ia-menu-btn")?.addEventListener("click", openMenu);
  fsAccept?.addEventListener("click", () => { void audio.unlock(); void enterFullscreen(); });
  fsDismiss?.addEventListener("click", () => { if (fsPrompt) fsPrompt.hidden = true; });
  rotateDismiss?.addEventListener("click", () => { if (rotateHint) rotateHint.hidden = true; });

  document.addEventListener("fullscreenchange", syncFsButtons);
  document.addEventListener("webkitfullscreenchange", syncFsButtons);
  window.addEventListener("resize", () => {
    if (rotateHint && window.innerWidth > window.innerHeight) rotateHint.hidden = true;
  });

  // Ask mobile users upfront (optional) to enter Fullscreen + Auto-Landscape
  if (fsPrompt && isMobileViewport() && !isFullscreenActive()) {
    fsPrompt.hidden = false;
  }
}

function handleAction(button) {
  const action = button.dataset.action;
  if (button.disabled) return;
  if (action !== "dance-move" && action !== "dance-tap" && action !== "attack-guard" && action !== "skill-guard") {
    audio.play("ui");
  }
  switch (action) {
    case "close": closePanel(); break;
    case "select-character": {
      const name = button.dataset.character;
      if (!CHARACTERS.includes(name)) return;
      activateCharacter(state, name);
      mandatoryCharacterChoice = false;
      persist();
      refreshProgression();
      panel.close();
      mode = "world";
      canvas.focus({ preventScroll: true });
      showToast(`${name} is ready to explore! Check out the Star Market, Companion Pets, and Boss Tower.`);
      break;
    }
    case "menu-open": openMenuPanel(button.dataset.panel); break;
    case "open-building": openBuilding(button.dataset.building); break;
    case "open-menu": openMenu(); break;
    case "run": runFromEncounter(); break;
    case "attack-guard": executeCombatTurn(false); break;
    case "skill-guard": executeCombatTurn(true); break;
    case "start-battle": startBattle(); break;
    case "collect-icon": collectWildIcon(); break;
    case "leave-icon": leaveWildIcon(); break;
    case "upgrade-character": openCharacterUpgrade(); break;
    case "level-up": levelUpFromIcons(); break;
    case "open-party": openParty("world"); break;
    case "open-party-encounter": openParty("encounter"); break;
    case "open-party-tower": openParty("tower"); break;
    case "switch-character": switchCharacter(button.dataset.character); break;
    case "switch-character-world": {
      partyReturnMode = "world";
      switchCharacter(button.dataset.character);
      break;
    }
    case "member-cheer": claimMemberCheer(button.dataset.character); break;
    case "equip-companion": handleEquipCompanion(button.dataset.species, button.dataset.variant); break;
    case "buy-shop": handleBuyShop(button.dataset.item); break;
    case "buy-decor": handleBuyDecor(button.dataset.decor); break;
    case "select-jukebox": handleSelectJukebox(button.dataset.track); break;
    case "sync-arcade": checkArcadeSync(false); openArcade(); break;
    case "fusion-species": {
      if (SPECIES_BY_ID.has(button.dataset.species)) {
        selectedFusionSpecies = button.dataset.species;
        openMystery();
      }
      break;
    }
    case "perform-fusion": handlePerformFusion(button.dataset.variant); break;
    case "fast-travel": handleFastTravel(button.dataset.building); break;
    case "start-tower": startTowerRun(); break;
    case "tower-next-wave": launchTowerWave(); break;
    case "tower-continue": openTowerIntermission(); break;
    case "return-to-encounter": returnToEncounter(); break;
    case "emergency-recovery": {
      if (!recoverPartyEmergency(state)) return;
      state.position = { ...SPAWN };
      mode = "world";
      persist();
      refreshProgression();
      showToast("Emergency rest recovered your party to 25% HP. No progress was lost.");
      openParty("world");
      break;
    }
    case "claim-quest": claimQuest(button.dataset.quest); break;
    case "claim-daily": claimDaily(); break;
    case "dex-variant": dexVariant = button.dataset.variant; openDex(); break;
    case "dex-filter": dexFilter = button.dataset.filter; openDex(); break;
    case "dance-difficulty": {
      if (!RHYTHM_DIFFICULTIES[button.dataset.difficulty]) return;
      selectedDanceDifficulty = button.dataset.difficulty;
      openStudio();
      break;
    }
    case "dance-style": {
      if (DANCE_TRACK_STYLES.some((s) => s.id === button.dataset.style)) {
        selectedDanceStyle = button.dataset.style;
        openStudio();
      }
      break;
    }
    case "start-dance": void startDance(button.dataset.difficulty); break;
    case "dance-move": danceHit(button.dataset.direction); break;
    case "pause-dance": pauseDance(); break;
    case "resume-dance": resumeDance(); break;
    case "restart-dance": restartDance(); break;
    case "retry-dance": void startDance(button.dataset.difficulty); break;
    case "leave-dance": leaveDance(); break;
    case "tutorial": tutorial(); break;
    case "change-character": openParty("menu"); break;
    case "save": persist(true); break;
    case "export-save": exportSave(); break;
    case "import-save": document.getElementById("import-file").click(); break;
    case "reset-save": resetSave(); break;
    default: break;
  }
}

function openMenuPanel(id) {
  switch (id) {
    case "dex": openDex(); break;
    case "companion": openCompanion(); break;
    case "history": openIconInventory(); break;
    case "quests": openQuests(); break;
    case "achievements": openAchievements(); break;
    case "map": openMap(); break;
    case "profile": openProfile(); break;
    case "party": openParty("menu"); break;
    case "settings": openSettings(); break;
    case "save": persist(true); break;
    default: break;
  }
}

function saveSettingsFromPanel(target) {
  if (!audioSettingControls.has(target.id)) return;
  if (target.id === "sound-setting") state.settings.sound = target.checked;
  if (target.id === "sfx-volume") state.settings.sfxVolume = Number(target.value);
  if (target.id === "music-volume") state.settings.musicVolume = Number(target.value);
  if (target.id === "lotte-setting") state.settings.lotteMode = target.checked;
  if (target.id === "time-setting") {
    state.settings.timeOfDay = target.value;
    updateTimeBadge();
  }
  audio.setSettings(state.settings);
  if (target.id === "lotte-setting") showToast(state.settings.lotteMode ? "Lotte Mode on: guard monsters deal less damage." : "Lotte Mode off: standard battle damage restored.");
  window.clearTimeout(settingsSaveTimer);
  settingsSaveTimer = window.setTimeout(() => persist(), 250);
}

function exportSave() {
  const exportData = { ...state, version: SAVE_VERSION, lastSavedAt: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `posible-island-adventure-${localDate()}.json`;
  link.click();
  URL.revokeObjectURL(url);
  showToast("Save exported as a JSON file.");
}

async function importSave(file) {
  if (!file) return;
  try {
    const imported = normalizeSave(JSON.parse(await file.text()));
    state = imported;
    currentWild = null;
    currentBattle = null;
    towerRun = null;
    state.position = nearestSafePosition(state.position, PLAYER_RADIUS);
    companionPos = { ...state.position };
    ensureDaily();
    refreshProgression();
    audio.setSettings(state.settings);
    persist();
    panel.close();
    mode = "world";
    if (!state.character) characterPicker(true);
    else showToast("Save imported and validated. Existing arcade mini-game saves were not changed.", 4000);
  } catch (error) {
    showToast(`That save could not be imported: ${error.message}`, 5000);
  }
}

function resetSave() {
  if (!window.confirm("Reset only Island Adventure progress on this device? Other arcade game saves will not be changed.")) return;
  state = createInitialState();
  currentWild = null;
  currentBattle = null;
  towerRun = null;
  dance = null;
  companionPos = null;
  grassSteps = 0;
  grassStepDistance = 0;
  panel.close();
  mode = "world";
  if (storage) {
    try { storage.removeItem(SAVE_KEY); }
    catch (error) { showToast(`This game's save could not be removed: ${error.message}`, 5000); }
  }
  refreshProgression();
  persist();
  characterPicker(true);
}

function onPanelClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button || !panel.contains(button)) return;
  if (button.dataset.action === "dance-move" && dancePointerHandled.has(button)) {
    dancePointerHandled.delete(button);
    return;
  }
  event.preventDefault();
  handleAction(button);
}

function onPanelPointerDown(event) {
  const button = event.target.closest('button[data-action="dance-move"]');
  if (!button || !panel.contains(button) || !dance) return;
  dancePointerHandled.add(button);
  window.setTimeout(() => dancePointerHandled.delete(button), 600);
  danceHit(button.dataset.direction);
}

function onPanelInput(event) {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.hasAttribute("data-icon-spend")) {
    updateUpgradeSelection();
    return;
  }
  if ((target instanceof HTMLInputElement || target instanceof HTMLSelectElement) && audioSettingControls.has(target.id)) {
    saveSettingsFromPanel(target);
  }
}

function onDialogCancel(event) {
  if (mandatoryCharacterChoice) {
    event.preventDefault();
    return;
  }
  keysDown.clear();
  if (currentWild || towerRun) {
    event.preventDefault();
    closePanel();
    return;
  }
  if (dance) {
    event.preventDefault();
    pauseDance();
    return;
  }
  dance = null;
  mode = "world";
}

function visibilityChanged() {
  backgroundPaused = document.hidden;
  keysDown.clear();
  danceKeysDown.clear();
  audio.setSuspended(backgroundPaused);
  if (backgroundPaused) {
    if (dance && (dance.session.status === "playing" || dance.session.status === "countdown")) {
      pauseDance();
      dance.autoPaused = true;
    }
    stopLoop();
    persist();
  } else {
    checkArcadeSync(true);
    if (dance?.autoPaused) {
      dance.autoPaused = false;
      resumeDance();
    }
    lastFrame = performance.now();
    startLoop();
  }
}

function init() {
  if (!context) {
    loading.textContent = "Canvas is not available in this browser.";
    return;
  }
  applyPassiveRegeneration(state, Date.now());
  encounterCooldownUntil = performance.now() + Math.max(0, state.encounterCooldownUntil - Date.now());
  state.position = nearestSafePosition(state.position, PLAYER_RADIUS);
  companionPos = { ...state.position };
  ensureDaily();
  checkArcadeSync(true);
  refreshProgression();
  audio.setSettings(state.settings);
  if (loadedSave.warning) showToast(loadedSave.warning, 6000);
  renderHud();
  resizeCanvas();
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvas);
  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("focus", () => checkArcadeSync(true));
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("visibilitychange", visibilityChanged);
  document.addEventListener("pointerdown", () => { void audio.unlock(); }, { once: true });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open]");
    if (button && !panel.open) openMenuPanel(button.dataset.open);
  });
  panel.addEventListener("click", onPanelClick);
  panel.addEventListener("pointerdown", onPanelPointerDown);
  panel.addEventListener("input", onPanelInput);
  panel.addEventListener("change", onPanelInput);
  panel.addEventListener("cancel", onDialogCancel);
  document.getElementById("menu-button").addEventListener("click", openMenu);
  timeBadge?.addEventListener("click", cycleTimeOfDay);
  document.getElementById("party-button")?.addEventListener("click", () => {
    if (!panel.open) openParty("world");
  });
  document.getElementById("map-button").addEventListener("click", openMap);
  document.getElementById("interact-button").addEventListener("click", interact);
  document.getElementById("touch-interact").addEventListener("click", interact);
  document.getElementById("import-file").addEventListener("change", (event) => {
    void importSave(event.target.files?.[0]);
    event.target.value = "";
  });
  attachTouchControls();
  window.addEventListener("kaia:cloud-save-loaded", () => {
    const fresh = loadSave();
    if (fresh?.state) {
      state = fresh.state;
      state.position = nearestSafePosition(state.position, PLAYER_RADIUS);
      companionPos = { ...state.position };
      refreshProgression();
      renderHud();
      if (state.character) {
        if (panel.open && activeView === "character-picker") closePanel();
        mode = "world";
        showToast("☁️ Firebase save loaded!", 2600);
      }
    }
  });
  iaArcadeHandle = window.KAIA_ARCADE?.initGame ? window.KAIA_ARCADE.initGame("island-adventure") : null;
  if (window.KAIA_ARCADE?.getPlayer?.()) {
    iaArcadeHandle?.recordPlay?.();
    if (totalDiscovered(state) > 0) iaArcadeHandle?.recordScore?.(totalDiscovered(state));
  }
  window.setInterval(() => {
    if (mode === "world" && !document.hidden && window.KAIA_ARCADE?.getPlayer?.()) {
      persist();
      if (totalDiscovered(state) > 0) iaArcadeHandle?.recordScore?.(totalDiscovered(state));
    }
  }, 30000);
  void loadAssets().then((ready) => {
    if (!ready) return;
    updateSceneLabel();
    renderHud();
    render(performance.now(), 0);
    const startAfterAuth = () => {
      iaArcadeHandle?.recordPlay?.();
      if (!state.character) characterPicker(true);
      else {
        mode = "world";
        canvas.focus({ preventScroll: true });
      }
    };
    if (iaArcadeHandle && !window.KAIA_ARCADE?.getPlayer?.()) {
      iaArcadeHandle.ensurePlayer(() => {
        const fresh = loadSave();
        if (fresh?.state) {
          state = fresh.state;
          state.position = nearestSafePosition(state.position, PLAYER_RADIUS);
          companionPos = { ...state.position };
          refreshProgression();
          renderHud();
        }
        startAfterAuth();
      });
    } else if (!state.character) {
      // Wait briefly in case Firebase session restore finishes with an existing character
      setTimeout(() => {
        if (!state.character && !panel.open) characterPicker(true);
      }, 600);
    } else {
      mode = "world";
      canvas.focus({ preventScroll: true });
    }
    startLoop();
  });
}

init();
