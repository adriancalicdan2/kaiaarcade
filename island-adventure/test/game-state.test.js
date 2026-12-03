import test from "node:test";
import assert from "node:assert/strict";
import {
  SAVE_KEY,
  SAVE_VERSION,
  CHARACTER_IDS,
  SPECIES,
  addCoins,
  activateCharacter,
  allCharactersKnockedOut,
  applyPassiveRegeneration,
  availableIconCount,
  createInitialState,
  getPartyMember,
  hasAllNormal,
  isWalkable,
  levelUpCharacter,
  loadSave,
  normalizeSave,
  recordCatch,
  recoverPartyEmergency,
  rollSpecies,
  rollVariant,
  saveState,
  totalCatchCount,
  totalDiscovered,
} from "../js/game-state.js";
import { BUILDINGS, ENCOUNTER_ZONES, PLAYER_RADIUS, SPAWN, SOLID_POLYGONS } from "../js/map-config.js";
import { findEncounterZone, findNearbyBuilding, movePlayer } from "../js/world.js";

test("initial state starts at HOME without an item inventory", () => {
  const state = createInitialState();
  assert.deepEqual(state.position, SPAWN);
  assert.equal("inventory" in state, false);
  assert.equal(state.coins, 20);
});

test("Fox and Orange use the matching member icons", () => {
  const species = Object.fromEntries(SPECIES.map((item) => [item.id, item]));
  assert.equal(species.fox.member, "Sophia");
  assert.equal(species.fox.icon, "../../member-icons/Sophia.png");
  assert.equal(species.orange.member, "Charlotte");
  assert.equal(species.orange.icon, "../../member-icons/Charlotte.png");
});

test("save validation clamps invalid currency and recovers blocked positions", () => {
  const state = normalizeSave({
    version: 1,
    coins: -50,
    position: { x: 900, y: 500 },
    inventory: { basic: -4, super: 4.7, golden: 2000 },
  });
  assert.equal(state.coins, 0);
  assert.deepEqual(state.position, SPAWN);
  assert.equal("inventory" in state, false);
});

test("a collected duplicate increments the same Dex entry without new discoveries", () => {
  const state = createInitialState();
  recordCatch(state, { species: "bear", variant: "normal" }, "2026-01-01");
  recordCatch(state, { species: "bear", variant: "normal" }, "2026-01-02");
  assert.equal(state.catches.bear.normal.count, 2);
  assert.equal(state.catches.bear.normal.firstCaughtAt, "2026-01-01");
  assert.equal(state.iconInventory.bear.normal, 2);
  assert.equal(totalDiscovered(state), 1);
});

test("older saves migrate collected icons into the upgrade inventory", () => {
  const state = normalizeSave({
    version: 1,
    catches: { fox: { normal: { count: 4, firstCaughtAt: "2026-01-01" } } },
  });

  assert.equal(state.iconInventory.fox.normal, 4);
  assert.equal(availableIconCount(state), 4);
});

test("level-up spends exactly three chosen copies without erasing Dex discoveries", () => {
  const state = createInitialState();
  recordCatch(state, { species: "bear", variant: "normal" });
  recordCatch(state, { species: "bear", variant: "normal" });
  recordCatch(state, { species: "fox", variant: "shiny" });

  const result = levelUpCharacter(state, [
    { species: "bear", variant: "normal", count: 2 },
    { species: "fox", variant: "shiny", count: 1 },
  ]);

  assert.deepEqual(result, { ok: true, level: 2 });
  assert.equal(state.iconInventory.bear.normal, 0);
  assert.equal(state.iconInventory.fox.shiny, 0);
  assert.equal(totalDiscovered(state), 2);
  assert.equal(totalCatchCount(state), 3);
  assert.equal(availableIconCount(state), 0);
});

test("leveling preserves missing HP and character switching keeps independent stats", () => {
  const state = createInitialState("2026-01-01T00:00:00.000Z");
  state.character = "Angela";
  state.party.angela.hp = 40;
  for (let count = 0; count < 3; count++) recordCatch(state, { species: "bear", variant: "normal" });

  assert.deepEqual(levelUpCharacter(state, [{ species: "bear", variant: "normal", count: 3 }]), { ok: true, level: 2 });
  assert.equal(state.party.angela.maxHp, 118);
  assert.equal(state.party.angela.hp, 58);
  assert.equal(state.party.charlotte.level, 1);
  assert.equal(state.party.charlotte.hp, 100);

  state.party.charlotte.hp = 42;
  activateCharacter(state, "Charlotte", "2026-01-01T00:00:15.000Z");
  assert.equal(state.level, 1);
  assert.equal(getPartyMember(state).hp, 44);
  assert.equal(state.party.angela.hp, 59.18);
  activateCharacter(state, "Angela", "2026-01-01T00:00:30.000Z");
  assert.equal(state.level, 2);
  assert.equal(state.party.charlotte.hp, 45);
});

test("level-up rejects insufficient or unavailable icon selections without spending", () => {
  const state = createInitialState();
  recordCatch(state, { species: "bear", variant: "normal" });
  const tooFew = levelUpCharacter(state, [{ species: "bear", variant: "normal", count: 1 }]);
  const unavailable = levelUpCharacter(state, [{ species: "bear", variant: "normal", count: 3 }]);

  assert.deepEqual(tooFew, { ok: false, reason: "count" });
  assert.deepEqual(unavailable, { ok: false, reason: "unavailable" });
  assert.equal(state.level, 1);
  assert.equal(state.iconInventory.bear.normal, 1);
});

test("legacy save migration preserves the active level and initializes independent party members", () => {
  const state = normalizeSave({
    version: 1,
    character: "Sophia",
    level: 7,
    coins: 90,
  }, "2026-01-01T00:00:00.000Z");

  assert.equal(state.level, 7);
  assert.equal(getPartyMember(state, "Sophia").level, 7);
  assert.equal(getPartyMember(state, "Sophia").maxHp, 208);
  assert.equal(getPartyMember(state, "Angela").level, 1);
  assert.equal(state.party[CHARACTER_IDS.Sophia].hp, 208);
  assert.equal(state.coins, 90);
});

test("party health regeneration is time-based, role-aware, bounded, and clock-safe", () => {
  const state = createInitialState("2026-01-01T00:00:00.000Z");
  state.character = "Angela";
  state.party.angela.hp = 50;
  state.party.charlotte.hp = 50;

  assert.equal(applyPassiveRegeneration(state, "2026-01-01T00:00:15.000Z"), true);
  assert.equal(state.party.angela.hp, 51);
  assert.equal(state.party.charlotte.hp, 52);

  applyPassiveRegeneration(state, "2025-12-31T23:59:00.000Z");
  assert.equal(state.party.angela.hp, 51);
  assert.equal(state.party.angela.lastHealthUpdateAt, "2026-01-01T00:00:15.000Z");
});

test("passive regeneration pauses during combat and offline healing is capped", () => {
  const state = createInitialState("2026-01-01T00:00:00.000Z");
  state.character = "Angela";
  state.party.angela.hp = 10;
  applyPassiveRegeneration(state, "2026-01-01T00:01:00.000Z", true);
  assert.equal(state.party.angela.hp, 10);

  applyPassiveRegeneration(state, "2026-01-01T01:00:00.000Z");
  assert.equal(state.party.angela.hp, 70);
  assert.equal(state.party.charlotte.hp, 100);
});

test("emergency recovery frees a fully knocked-out party without restoring full health", () => {
  const state = createInitialState();
  for (const member of Object.values(state.party)) member.hp = 0;
  assert.equal(allCharactersKnockedOut(state), true);
  assert.equal(recoverPartyEmergency(state, "2026-01-01T00:00:00.000Z"), true);
  assert.equal(allCharactersKnockedOut(state), false);
  assert.ok(Object.values(state.party).every((member) => member.hp === member.maxHp * 0.25));
});

test("species probabilities remain uniform and rarity thresholds include all variants", () => {
  assert.equal(rollSpecies(() => 0).id, "bear");
  assert.equal(rollSpecies(() => 0.999).id, "dragon");
  assert.equal(rollVariant(() => 0.899), "normal");
  assert.equal(rollVariant(() => 0.9), "shiny");
  assert.equal(rollVariant(() => 0.98), "legendary");
});

test("Star Coin rewards are bounded and non-negative", () => {
  const state = createInitialState();
  state.coins = 999998;
  assert.equal(addCoins(state, 20), 1);
  assert.equal(state.coins, 999999);
  assert.throws(() => addCoins(state, -1), RangeError);
});

test("collecting all five normal icons unlocks the collection milestone", () => {
  const state = createInitialState();
  for (const species of ["bear", "fox", "orange", "cherries", "dragon"]) {
    recordCatch(state, { species, variant: "normal" });
  }
  assert.equal(hasAllNormal(state), true);
});

test("safe building approaches and encounter areas are defined on the map", () => {
  for (const building of BUILDINGS) {
    assert.ok(findNearbyBuilding({ x: building.x, y: building.y })?.id === building.id);
    assert.ok(isWalkable(building.x, building.y, PLAYER_RADIUS), `${building.id} interaction point must be walkable`);
  }
  assert.ok(findEncounterZone(ENCOUNTER_ZONES[0].x + 2, ENCOUNTER_ZONES[0].y + 2));
});

test("all building approaches and encounter areas connect to the HOME spawn", () => {
  const step = 12;
  const columns = Math.ceil(1672 / step);
  const rows = Math.ceil(941 / step);
  const reachable = new Uint8Array(columns * rows);
  const startX = Math.round(SPAWN.x / step);
  const startY = Math.round(SPAWN.y / step);
  const queue = [[startX, startY]];
  reachable[startY * columns + startX] = 1;
  for (let index = 0; index < queue.length; index++) {
    const [x, y] = queue[index];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = x + dx;
      const nextY = y + dy;
      const offset = nextY * columns + nextX;
      if (nextX < 0 || nextY < 0 || nextX >= columns || nextY >= rows || reachable[offset]) continue;
      if (!isWalkable(nextX * step + step / 2, nextY * step + step / 2, PLAYER_RADIUS)) continue;
      reachable[offset] = 1;
      queue.push([nextX, nextY]);
    }
  }
  const isReachable = (x, y) => {
    const centerX = Math.round(x / step);
    const centerY = Math.round(y / step);
    for (let offsetY = -1; offsetY <= 1; offsetY++) {
      for (let offsetX = -1; offsetX <= 1; offsetX++) {
        const gridX = centerX + offsetX;
        const gridY = centerY + offsetY;
        if (gridX >= 0 && gridY >= 0 && gridX < columns && gridY < rows && reachable[gridY * columns + gridX]) return true;
      }
    }
    return false;
  };
  for (const building of BUILDINGS) assert.ok(isReachable(building.x, building.y), `${building.id} must be reachable`);
  for (const zone of ENCOUNTER_ZONES) assert.ok(isReachable(zone.x + zone.width / 2, zone.y + zone.height / 2), `${zone.id} must be reachable`);
});

test("collision blocks lake polygons and movement slides along obstacles", () => {
  const lake = SOLID_POLYGONS[7];
  const center = { x: (lake[0][0] + lake[2][0]) / 2, y: (lake[0][1] + lake[2][1]) / 2 };
  const blocked = movePlayer(center, 20, 0);
  assert.equal(blocked.moved, 0);
  const edge = movePlayer({ x: 810, y: 420 }, 1, 1);
  assert.ok(edge.x >= 810 && edge.y >= 420);
});

test("corrupted saves are retained for recovery and can be saved again", () => {
  const values = new Map([[SAVE_KEY, "{not-json"]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const loaded = loadSave(storage);
  assert.ok(loaded.warning.includes("could not be read"));
  assert.deepEqual(loaded.state.position, SPAWN);
  assert.ok([...values.keys()].some((key) => key.startsWith(`${SAVE_KEY}.recovery-`)));
  saveState(loaded.state, storage);
  assert.equal(JSON.parse(values.get(SAVE_KEY)).version, SAVE_VERSION);
});
