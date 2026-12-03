import {
  MAX_CHARACTER_LEVEL,
  MAX_MONSTER_LEVEL,
  getCharacterStats,
} from "./game-state.js";

export const GUARD_MONSTERS = Object.freeze([
  Object.freeze({ id: "moss", name: "Moss Monster", symbol: "🌿", theme: "moss", hp: 62, attackMin: 7, attackMax: 13 }),
  Object.freeze({ id: "ember", name: "Ember Fiend", symbol: "👹", theme: "ember", hp: 70, attackMin: 9, attackMax: 15 }),
  Object.freeze({ id: "shadow", name: "Shadow Golem", symbol: "👾", theme: "shadow", hp: 78, attackMin: 11, attackMax: 17 }),
]);

export const TOWER_BOSSES = Object.freeze([
  Object.freeze({ wave: 1, id: "bramble-titan", name: "Bramble Titan", symbol: "🌳", theme: "moss", level: 5, hp: 92, attackMin: 10, attackMax: 15, coins: 10, title: "Gatekeeper of the Grove" }),
  Object.freeze({ wave: 2, id: "magma-wyrm", name: "Magma Wyrm", symbol: "🐉", theme: "ember", level: 10, hp: 112, attackMin: 12, attackMax: 18, coins: 14, title: "Flame of the North Ridge" }),
  Object.freeze({ wave: 3, id: "crystal-siren", name: "Crystal Siren", symbol: "💎", theme: "crystal", level: 15, hp: 128, attackMin: 14, attackMax: 21, coins: 18, title: "Voice of Mirror Lake" }),
  Object.freeze({ wave: 4, id: "eclipse-phantom", name: "Eclipse Phantom", symbol: "🌙", theme: "shadow", level: 20, hp: 146, attackMin: 16, attackMax: 24, coins: 24, title: "Warden of Midnight" }),
  Object.freeze({ wave: 5, id: "starlight-leviathan", name: "Starlight Leviathan", symbol: "👑", theme: "royal", level: 26, hp: 172, attackMin: 18, attackMax: 27, coins: 35, title: "Sovereign of Island Stars" }),
]);

export const MEMBER_SKILLS = Object.freeze({
  Angela: Object.freeze({
    id: "starlight-aegis",
    name: "Starlight Aegis",
    icon: "🛡️",
    multiplier: 1.35,
    description: "1.35× damage, restores 20% HP, and raises a 2-turn Aegis Shield (-50% damage taken).",
  }),
  Charlotte: Object.freeze({
    id: "citrus-nova",
    name: "Citrus Nova",
    icon: "🍊",
    multiplier: 1.55,
    description: "Twin sunburst for 1.55× damage and Dazzles the monster for 2 turns (-35% ATK).",
  }),
  Sophia: Object.freeze({
    id: "mirage-dash",
    name: "Mirage Dash",
    icon: "⚡",
    multiplier: 1.7,
    description: "1.7× critical dash that pierces half DEF and Evades 75% of the next attack.",
  }),
  Alexa: Object.freeze({
    id: "dragon-meteor",
    name: "Dragon Meteor",
    icon: "🔥",
    multiplier: 1.9,
    description: "Blazing 1.9× meteor strike that ignores 100% of monster Defense.",
  }),
  Charice: Object.freeze({
    id: "encore-harmony",
    name: "Encore Harmony",
    icon: "🍒",
    multiplier: 1.4,
    description: "1.4× harmonic strike that heals 26% HP and refreshes resting party members.",
  }),
});

export const MONSTER_LEVEL_RANGE = 15;
export const THREAT_CATEGORIES = Object.freeze([
  Object.freeze({ id: "easy", name: "Easy", weight: 20, minDifference: -5, maxDifference: -2 }),
  Object.freeze({ id: "balanced", name: "Balanced", weight: 40, minDifference: -1, maxDifference: 1 }),
  Object.freeze({ id: "challenging", name: "Challenging", weight: 25, minDifference: 2, maxDifference: 4 }),
  Object.freeze({ id: "dangerous", name: "Dangerous", weight: 12, minDifference: 5, maxDifference: 9 }),
  Object.freeze({ id: "elite", name: "Elite", weight: 3, minDifference: 10, maxDifference: 15 }),
]);

export const RARITY_CHANCES = Object.freeze([
  Object.freeze({ minDifference: -Infinity, maxDifference: -5, normal: 0.97, shiny: 0.028, legendary: 0.002 }),
  Object.freeze({ minDifference: -4, maxDifference: -1, normal: 0.94, shiny: 0.055, legendary: 0.005 }),
  Object.freeze({ minDifference: 0, maxDifference: 0, normal: 0.90, shiny: 0.08, legendary: 0.02 }),
  Object.freeze({ minDifference: 1, maxDifference: 4, normal: 0.82, shiny: 0.14, legendary: 0.04 }),
  Object.freeze({ minDifference: 5, maxDifference: 9, normal: 0.70, shiny: 0.22, legendary: 0.08 }),
  Object.freeze({ minDifference: 10, maxDifference: Infinity, normal: 0.55, shiny: 0.30, legendary: 0.15 }),
]);

const ALL_MONSTERS = new Set([...GUARD_MONSTERS, ...TOWER_BOSSES]);
const MONSTER_HP_PER_LEVEL = 8;
const MONSTER_DEFENSE_EVERY_LEVELS = 4;

function boundedRoll(random) {
  const value = Number(random());
  return Number.isFinite(value) ? Math.max(0, Math.min(0.999999999, value)) : 0;
}

function randomDamage(min, max, random) {
  return min + Math.floor(boundedRoll(random) * (max - min + 1));
}

function validateLevel(level, maximum, label) {
  if (!Number.isInteger(level) || level < 1 || level > maximum) {
    throw new RangeError(`${label} must be a whole number from 1 to ${maximum}.`);
  }
}

export function judgeActionTiming(position01) {
  if (!Number.isFinite(position01)) {
    return { tier: "normal", label: "Hit", multiplier: 1, gaugeGain: 35 };
  }
  const distance = Math.abs(Math.max(0, Math.min(1, position01)) - 0.5);
  if (distance <= 0.09) {
    return { tier: "critical", label: "CRITICAL STAR!", multiplier: 1.35, gaugeGain: 50 };
  }
  if (distance <= 0.22) {
    return { tier: "nice", label: "Nice Timing!", multiplier: 1.15, gaugeGain: 42 };
  }
  return { tier: "normal", label: "Solid Hit", multiplier: 1, gaugeGain: 35 };
}

export function getThreatTier(levelDifference) {
  if (!Number.isFinite(levelDifference)) throw new TypeError("Threat level difference must be a number.");
  if (levelDifference <= -2) return THREAT_CATEGORIES[0];
  if (levelDifference <= 1) return THREAT_CATEGORIES[1];
  if (levelDifference <= 4) return THREAT_CATEGORIES[2];
  if (levelDifference <= 9) return THREAT_CATEGORIES[3];
  return THREAT_CATEGORIES[4];
}

export function rollMonsterLevel(characterLevel, random = Math.random) {
  validateLevel(characterLevel, MAX_CHARACTER_LEVEL, "Character level");
  const categoryRoll = boundedRoll(random) * 100;
  let cumulativeWeight = 0;
  const category = THREAT_CATEGORIES.find((item) => {
    cumulativeWeight += item.weight;
    return categoryRoll < cumulativeWeight;
  }) ?? THREAT_CATEGORIES.at(-1);
  const span = category.maxDifference - category.minDifference + 1;
  const difference = category.minDifference + Math.floor(boundedRoll(random) * span);
  const monsterLevel = Math.max(1, Math.min(MAX_MONSTER_LEVEL, characterLevel + difference));
  const actualDifference = monsterLevel - characterLevel;
  return {
    monsterLevel,
    levelDifference: actualDifference,
    threat: getThreatTier(actualDifference),
  };
}

export function getRarityChances(levelDifference, { shinyCharm = false, isNight = false } = {}) {
  const chances = RARITY_CHANCES.find((item) => levelDifference >= item.minDifference && levelDifference <= item.maxDifference);
  if (!shinyCharm && !isNight) {
    return { normal: chances.normal, shiny: chances.shiny, legendary: chances.legendary };
  }
  const boost = (shinyCharm ? 2 : 1) * (isNight ? 1.25 : 1);
  const legendary = Math.min(0.35, chances.legendary * boost);
  const shiny = Math.min(0.50, chances.shiny * boost);
  const normal = Math.max(0.15, 1 - shiny - legendary);
  const sum = normal + shiny + legendary;
  return {
    normal: normal / sum,
    shiny: shiny / sum,
    legendary: legendary / sum,
  };
}

export function rollIconRarity(levelDifference, random = Math.random, modifiers = {}) {
  const chances = getRarityChances(levelDifference, modifiers);
  const roll = boundedRoll(random);
  if (roll < chances.legendary) return "legendary";
  if (roll < chances.legendary + chances.shiny) return "shiny";
  return "normal";
}

export function getMonsterStats(monster, level) {
  validateLevel(level, MAX_MONSTER_LEVEL, "Monster level");
  if (!ALL_MONSTERS.has(monster)) throw new TypeError("Unknown guard monster.");
  const levelBonus = level - 1;
  return {
    maxHp: monster.hp + levelBonus * MONSTER_HP_PER_LEVEL,
    attackMin: Math.max(1, Math.round(monster.attackMin + levelBonus * 1.3)),
    attackMax: Math.max(1, Math.round(monster.attackMax + levelBonus * 1.6)),
    defense: Math.floor(levelBonus / MONSTER_DEFENSE_EVERY_LEVELS),
  };
}

export const EXPLORER_BASE_HP = getCharacterStats(1).maxHp;
export const EXPLORER_HP_PER_LEVEL = getCharacterStats(2).maxHp - EXPLORER_BASE_HP;
export const EXPLORER_BASE_ATTACK_MIN = getCharacterStats(1).attackMin;
export const EXPLORER_BASE_ATTACK_MAX = getCharacterStats(1).attackMax;
export const ATTACK_PER_LEVEL = getCharacterStats(2).attackMin - EXPLORER_BASE_ATTACK_MIN;

export function getExplorerMaxHp(level) {
  validateLevel(level, MAX_CHARACTER_LEVEL, "Character level");
  return getCharacterStats(level).maxHp;
}

export function getExplorerAttackRange(level, monsterDefense = 0, attackBonus = 0) {
  validateLevel(level, MAX_CHARACTER_LEVEL, "Character level");
  const stats = getCharacterStats(level);
  return {
    min: Math.max(1, stats.attackMin + attackBonus - monsterDefense),
    max: Math.max(1, stats.attackMax + attackBonus - monsterDefense),
  };
}

export function getMonsterAttackRange(monster, level, lotteMode = false, explorerDefense = 0) {
  const stats = getMonsterStats(monster, level);
  const min = Math.max(1, stats.attackMin - explorerDefense);
  const max = Math.max(1, stats.attackMax - explorerDefense);
  return lotteMode
    ? { min: Math.ceil(min / 2), max: Math.ceil(max / 2) }
    : { min, max };
}

export function createBattle(
  monster,
  explorerLevel,
  monsterLevel,
  explorerHp = getExplorerMaxHp(explorerLevel),
  options = {},
) {
  validateLevel(explorerLevel, MAX_CHARACTER_LEVEL, "Character level");
  const monsterStats = getMonsterStats(monster, monsterLevel);
  const explorerStats = getCharacterStats(explorerLevel);
  if (!Number.isFinite(explorerHp) || explorerHp < 1 || explorerHp > explorerStats.maxHp) {
    throw new RangeError("Battle character HP must be greater than zero and not exceed maximum HP.");
  }
  const bonusDefense = Number.isInteger(options.bonusDefense) ? Math.max(0, options.bonusDefense) : 0;
  const startingGauge = Number.isFinite(options.startingGauge) ? Math.max(0, Math.min(100, Math.round(options.startingGauge))) : 0;
  return {
    monster,
    monsterLevel,
    monsterHp: monsterStats.maxHp,
    monsterMaxHp: monsterStats.maxHp,
    monsterAttackMin: monsterStats.attackMin,
    monsterAttackMax: monsterStats.attackMax,
    monsterDefense: monsterStats.defense,
    explorerName: options.character || null,
    explorerLevel,
    explorerHp,
    explorerMaxHp: explorerStats.maxHp,
    explorerDefense: explorerStats.defense + bonusDefense,
    starGauge: startingGauge,
    shieldTurns: 0,
    evadeTurns: 0,
    dazzleTurns: 0,
    lastTiming: null,
    lastSkillUsed: null,
    partyHealTriggered: false,
    isTower: Boolean(options.isTower),
    towerWave: options.towerWave || 0,
    status: "fighting",
    actionPending: false,
    animation: null,
    damageDealt: 0,
    damageTaken: 0,
  };
}

export function explorerAttack(battle, random = Math.random, options = {}) {
  if (battle.status !== "fighting" || battle.actionPending) return battle;
  const stats = getCharacterStats(battle.explorerLevel);
  const attackBonus = Number.isFinite(options.attackBonus) ? options.attackBonus : 0;
  const critBonus = Number.isFinite(options.critBonus) ? options.critBonus : 0;
  const baseRoll = randomDamage(stats.attackMin + attackBonus, stats.attackMax + attackBonus, random);

  const skill = options.useSkill && battle.starGauge >= 100
    ? (MEMBER_SKILLS[options.character || battle.explorerName] ?? MEMBER_SKILLS.Angela)
    : null;

  let damageDealt = 1;
  let explorerHp = battle.explorerHp;
  let starGauge = battle.starGauge ?? 0;
  let shieldTurns = battle.shieldTurns ?? 0;
  let evadeTurns = battle.evadeTurns ?? 0;
  let dazzleTurns = battle.dazzleTurns ?? 0;
  let partyHealTriggered = false;
  let lastTiming = null;

  if (skill) {
    starGauge = 0;
    const effectiveDefense = skill.id === "dragon-meteor"
      ? 0
      : skill.id === "mirage-dash"
        ? Math.floor(battle.monsterDefense * 0.5)
        : battle.monsterDefense;
    const mult = skill.multiplier + critBonus;
    damageDealt = Math.max(1, Math.round((baseRoll - effectiveDefense) * mult));
    if (skill.id === "starlight-aegis") {
      explorerHp = Math.min(battle.explorerMaxHp, Math.round((explorerHp + battle.explorerMaxHp * 0.20) * 100) / 100);
      shieldTurns = 2;
    } else if (skill.id === "citrus-nova") {
      dazzleTurns = 2;
    } else if (skill.id === "mirage-dash") {
      evadeTurns = 1;
    } else if (skill.id === "encore-harmony") {
      explorerHp = Math.min(battle.explorerMaxHp, Math.round((explorerHp + battle.explorerMaxHp * 0.26) * 100) / 100);
      partyHealTriggered = true;
    }
  } else if (options.timingPosition !== undefined) {
    const judged = judgeActionTiming(options.timingPosition);
    lastTiming = judged;
    const mult = judged.tier === "critical" ? judged.multiplier + critBonus : judged.multiplier;
    damageDealt = Math.max(1, Math.round((baseRoll - battle.monsterDefense) * mult));
    starGauge = Math.min(100, starGauge + judged.gaugeGain);
  } else {
    damageDealt = Math.max(1, baseRoll - battle.monsterDefense);
    starGauge = Math.min(100, starGauge + 35);
  }

  const monsterHp = Math.max(0, battle.monsterHp - damageDealt);
  return {
    ...battle,
    monsterHp,
    explorerHp,
    starGauge,
    shieldTurns,
    evadeTurns,
    dazzleTurns,
    lastTiming,
    lastSkillUsed: skill ? skill.name : null,
    partyHealTriggered,
    damageRolled: baseRoll,
    damageDealt,
    status: monsterHp === 0 ? "won" : "fighting",
    actionPending: true,
    animation: "explorer",
  };
}

export function monsterAttack(battle, lotteMode = false, random = Math.random) {
  if (battle.status !== "fighting" || !battle.actionPending || battle.animation !== "monster") return battle;
  const { min, max } = getMonsterAttackRange(battle.monster, battle.monsterLevel, lotteMode, battle.explorerDefense);
  let damageTaken = randomDamage(min, max, random);
  let shieldTurns = battle.shieldTurns ?? 0;
  let evadeTurns = battle.evadeTurns ?? 0;
  let dazzleTurns = battle.dazzleTurns ?? 0;

  if (dazzleTurns > 0) {
    damageTaken = Math.max(1, Math.round(damageTaken * 0.65));
    dazzleTurns -= 1;
  }
  if (evadeTurns > 0) {
    damageTaken = Math.max(1, Math.round(damageTaken * 0.25));
    evadeTurns -= 1;
  } else if (shieldTurns > 0) {
    damageTaken = Math.max(1, Math.ceil(damageTaken * 0.5));
    shieldTurns -= 1;
  }

  const explorerHp = Math.max(0, Math.round((battle.explorerHp - damageTaken) * 100) / 100);
  const starGauge = Math.min(100, (battle.starGauge ?? 0) + 15);
  return {
    ...battle,
    explorerHp,
    shieldTurns,
    evadeTurns,
    dazzleTurns,
    starGauge,
    damageTaken,
    status: explorerHp === 0 ? "lost" : "fighting",
    animation: "monster",
  };
}

export function finishBattleTurn(battle) {
  if (!battle.actionPending) return battle;
  return { ...battle, actionPending: false, animation: null, partyHealTriggered: false };
}
