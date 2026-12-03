import test from "node:test";
import assert from "node:assert/strict";
import {
  buyHomeDecor,
  buyShopItem,
  createInitialState,
  equipCompanion,
  fuseIcons,
  getCompanionBuff,
  getWorldTimePhase,
  isWalkable,
  recordCatch,
  rollZoneSpecies,
  syncArcadeProgress,
} from "../js/game-state.js";
import {
  MEMBER_SKILLS,
  TOWER_BOSSES,
  createBattle,
  explorerAttack,
  finishBattleTurn,
  getRarityChances,
  judgeActionTiming,
  monsterAttack,
} from "../js/battle.js";
import { BUILDINGS, ENCOUNTER_ZONES, MEMBER_HANGOUTS, PLAYER_RADIUS } from "../js/map-config.js";
import { findNearbyMemberNpc, getFastTravelTarget, stepCompanionFollower } from "../js/world.js";

test("Star Market items heal party, grant shiny charges, open capsules, and unlock permanent gear", () => {
  const state = createInitialState("2026-01-01T00:00:00.000Z");
  state.coins = 250;
  state.party.angela.hp = 20;

  assert.equal(buyShopItem(state, "smoothie").ok, true);
  assert.equal(state.party.angela.hp, 80);

  const charm = buyShopItem(state, "shiny-charm");
  assert.equal(charm.ok, true);
  assert.equal(state.buffs.shinyCharges, 3);

  const capsule = buyShopItem(state, "mystery-box", { random: () => 0.01 });
  assert.equal(capsule.ok, true);
  assert.equal(capsule.pulled.variant, "legendary");

  assert.equal(buyShopItem(state, "sprint-boots").ok, true);
  assert.equal(state.upgrades.sprintBoots, true);
  assert.equal(buyShopItem(state, "sprint-boots").reason, "already-owned");
});

test("Companion pets require discovery and provide tier-scaled passive buffs", () => {
  const state = createInitialState();
  assert.equal(equipCompanion(state, "dragon", "shiny").reason, "undiscovered");

  recordCatch(state, { species: "dragon", variant: "shiny" });
  assert.equal(equipCompanion(state, "dragon", "shiny").ok, true);
  const buff = getCompanionBuff(state);
  assert.equal(buff.active, true);
  assert.equal(buff.attackBonus, 5);

  assert.equal(equipCompanion(state, null).ok, true);
  assert.equal(getCompanionBuff(state).active, false);
});

test("Icon Fusion trades 5 Normal into 1 Shiny and 3 Shiny into 1 Legendary", () => {
  const state = createInitialState();
  for (let i = 0; i < 5; i++) recordCatch(state, { species: "bear", variant: "normal" });

  const shinyCraft = fuseIcons(state, "fox", "shiny");
  assert.equal(shinyCraft.ok, true);
  assert.equal(state.iconInventory.bear.normal, 0);
  assert.equal(state.catches.fox.shiny.count, 1);
  assert.equal(state.iconInventory.fox.shiny, 1);

  recordCatch(state, { species: "orange", variant: "shiny" });
  recordCatch(state, { species: "dragon", variant: "shiny" });
  const legendaryCraft = fuseIcons(state, "cherries", "legendary");
  assert.equal(legendaryCraft.ok, true);
  assert.equal(state.catches.cherries.legendary.count, 1);
  assert.equal(state.fusionCount, 2);
});

test("HOME decor purchases and KAIA Arcade milestone sync award trophies and coins", () => {
  const state = createInitialState();
  state.coins = 100;
  assert.equal(buyHomeDecor(state, "plush-sofa").ok, true);
  assert.equal(state.homeDecor.includes("plush-sofa"), true);

  const synced = syncArcadeProgress(state, {
    games: {
      "star-hop": { plays: 2, highScore: 45 },
      "sky-runner": { plays: 1, highScore: 120 },
      "star-pop": { plays: 4, highScore: 300 },
    },
  });
  assert.equal(synced.gamesPlayed, 3);
  assert.equal(synced.coinsEarned, 40);
  assert.deepEqual(state.arcadeTrophies, ["arcade-1", "arcade-3"]);
});

test("Signature Skills, Action Timing, and Boss Tower bosses work in combat", () => {
  assert.equal(Object.keys(MEMBER_SKILLS).length, 5);
  assert.equal(judgeActionTiming(0.5).tier, "critical");
  assert.equal(judgeActionTiming(0.32).tier, "nice");
  assert.equal(judgeActionTiming(0.05).tier, "normal");

  const boss = TOWER_BOSSES[4];
  let battle = createBattle(boss, 10, boss.level, 200, {
    character: "Angela",
    bonusDefense: 2,
    startingGauge: 100,
    isTower: true,
    towerWave: 5,
  });
  battle = explorerAttack(battle, () => 0.5, { useSkill: true, character: "Angela" });
  assert.equal(battle.lastSkillUsed, "Starlight Aegis");
  assert.equal(battle.shieldTurns, 2);
  assert.equal(battle.starGauge, 0);
  assert.ok(battle.explorerHp > 200);

  battle.animation = "monster";
  battle = monsterAttack(battle, false, () => 0.5);
  assert.equal(battle.shieldTurns, 1);
  battle = finishBattleTurn(battle);
  assert.equal(battle.actionPending, false);
});

test("Member NPCs, Fast Travel targets, Biome rolls, and Time of Day phases are valid", () => {
  for (const npc of MEMBER_HANGOUTS) {
    assert.equal(isWalkable(npc.x, npc.y, PLAYER_RADIUS), true);
    assert.equal(findNearbyMemberNpc({ x: npc.x, y: npc.y }, "None")?.character, npc.character);
    assert.equal(findNearbyMemberNpc({ x: npc.x, y: npc.y }, npc.character), null);
  }
  for (const building of BUILDINGS) {
    const warp = getFastTravelTarget(building.id);
    assert.ok(warp && isWalkable(warp.x, warp.y, PLAYER_RADIUS));
  }
  const follower = stepCompanionFollower({ x: 400, y: 700 }, { x: 486, y: 742 }, "down", 0.1);
  assert.ok(follower.x > 400);

  const favored = rollZoneSpecies(ENCOUNTER_ZONES[2], () => 0.1);
  assert.equal(favored.id, "dragon");

  const state = createInitialState();
  assert.equal(getWorldTimePhase(state, 10_000), "day");
  assert.equal(getWorldTimePhase(state, 100_000), "sunset");
  assert.equal(getWorldTimePhase(state, 150_000), "night");

  const boosted = getRarityChances(0, { shinyCharm: true, isNight: true });
  const base = getRarityChances(0);
  assert.ok(boosted.shiny > base.shiny);
  assert.ok(boosted.legendary > base.legendary);
});
