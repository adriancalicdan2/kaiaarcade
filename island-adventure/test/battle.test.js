import test from "node:test";
import assert from "node:assert/strict";
import {
  createBattle,
  GUARD_MONSTERS,
  explorerAttack,
  getExplorerMaxHp,
  getMonsterAttackRange,
  getMonsterStats,
  monsterAttack,
  finishBattleTurn,
  getRarityChances,
  getThreatTier,
  rollIconRarity,
  rollMonsterLevel,
} from "../js/battle.js";

test("player and monster attack in alternating turns until the guard is defeated", () => {
  const monster = GUARD_MONSTERS.find((item) => item.id === "moss");
  let battle = explorerAttack(createBattle(monster, 1, 1), () => 0);
  assert.equal(battle.damageDealt, 18);
  assert.equal(battle.monsterHp, monster.hp - 18);
  battle.animation = "monster";
  battle = monsterAttack(battle, false, () => 0);
  assert.equal(battle.damageTaken, monster.attackMin);
  battle = finishBattleTurn(battle);
  assert.equal(battle.actionPending, false);

  battle.monsterHp = 10;
  battle = explorerAttack(battle, () => 0.999999);
  assert.equal(battle.monsterHp, 0);
  assert.equal(battle.status, "won");
  assert.equal(monsterAttack(battle), battle);
});

test("attack damage is random within the level-scaled range", () => {
  const monster = GUARD_MONSTERS[0];
  const initial = createBattle(monster, 2, 2);
  const low = explorerAttack(initial, () => 0);
  const high = explorerAttack(initial, () => 0.999999);

  assert.equal(low.damageDealt, 20);
  assert.equal(high.damageDealt, 30);
});

test("higher monster levels increase health and damage", () => {
  const monster = GUARD_MONSTERS[1];
  const levelOne = createBattle(monster, 1, 1);
  const levelThree = createBattle(monster, 1, 3);

  assert.equal(levelThree.monsterMaxHp, levelOne.monsterMaxHp + 16);
  assert.equal(getExplorerMaxHp(3), getExplorerMaxHp(1) + 36);
  assert.ok(getMonsterStats(monster, 5).defense > getMonsterStats(monster, 1).defense);
  assert.deepEqual(getMonsterAttackRange(monster, 3), { min: 12, max: 18 });
});

test("Lotte Mode reduces monster damage", () => {
  const monster = GUARD_MONSTERS.find((item) => item.id === "ember");
  const battle = explorerAttack(createBattle(monster, 1, 1));
  battle.animation = "monster";
  const normal = monsterAttack(battle, false, () => 0.999999);
  const forgiving = monsterAttack(battle, true, () => 0.999999);

  assert.equal(forgiving.damageTaken, Math.ceil(normal.damageTaken / 2));
});

test("battle construction rejects an unknown guard", () => {
  assert.throws(() => createBattle({ name: "unknown" }, 1, 1), TypeError);
  assert.throws(() => createBattle(GUARD_MONSTERS[0], 0, 1), RangeError);
});

test("weighted encounter levels include below-level through elite monsters and respect caps", () => {
  const roll = (category, offset = 0.5) => {
    const values = [category, offset];
    return rollMonsterLevel(10, () => values.shift());
  };
  assert.equal(roll(0, 0).monsterLevel, 5);
  assert.equal(roll(0.2).threat.id, "balanced");
  assert.equal(roll(0.61).threat.id, "challenging");
  assert.equal(roll(0.86).threat.id, "dangerous");
  assert.equal(roll(0.99).threat.id, "elite");
  assert.equal(rollMonsterLevel(1, () => 0).monsterLevel, 1);
  const maxLevel = [0.99, 0.999999];
  assert.equal(rollMonsterLevel(20, () => maxLevel.shift()).monsterLevel, 35);
});

test("rarity probabilities total 100 percent and improve with monster difficulty", () => {
  let previousRareChance = 0;
  for (const difference of [-8, -3, 0, 3, 7, 12]) {
    const chances = getRarityChances(difference);
    assert.ok(Math.abs(chances.normal + chances.shiny + chances.legendary - 1) < 1e-10);
    const rareChance = chances.shiny + chances.legendary;
    assert.ok(rareChance >= previousRareChance);
    previousRareChance = rareChance;
  }
  assert.equal(rollIconRarity(12, () => 0), "legendary");
  assert.equal(rollIconRarity(12, () => 0.3), "shiny");
  assert.equal(rollIconRarity(12, () => 0.99), "normal");
  assert.equal(getThreatTier(-4).id, "easy");
});
