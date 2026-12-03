import test from "node:test";
import assert from "node:assert/strict";
import { FIXED_DT } from "../js/config.js";
import { ImposibleEngine } from "../js/engine.js";
import { ALL_LEVELS, LEVELS_BY_DIFFICULTY } from "../levels/index.js";
import { VERIFIED_REPLAYS } from "./replays.js";

const ACTION_MAP = {
  R:  { left: false, right: true,  jump: false, jp: false },
  RJ: { left: false, right: true,  jump: true,  jp: true  },
  RH: { left: false, right: true,  jump: true,  jp: false },
  L:  { left: true,  right: false, jump: false, jp: false },
  LJ: { left: true,  right: false, jump: true,  jp: true  },
  LH: { left: true,  right: false, jump: true,  jp: false },
  J:  { left: false, right: false, jump: true,  jp: true  },
  W:  { left: false, right: false, jump: false, jp: false },
};

test("all 4 difficulties have 10 unique handcrafted layouts each (40 total)", () => {
  assert.equal(LEVELS_BY_DIFFICULTY.easy.length, 10);
  assert.equal(LEVELS_BY_DIFFICULTY.normal.length, 10);
  assert.equal(LEVELS_BY_DIFFICULTY.hard.length, 10);
  assert.equal(LEVELS_BY_DIFFICULTY.extreme.length, 10);

  const fingerprints = new Set(
    ALL_LEVELS.map((l) => JSON.stringify({ p: l.platforms, h: l.hazards, t: l.traps, e: l.exit })),
  );
  assert.equal(fingerprints.size, 40, "every level must have unique authored geometry/traps");
});

for (const lvl of ALL_LEVELS) {
  test(`solvability replay: Level ${String(lvl.id).padStart(2, "0")} — ${lvl.name} (${lvl.difficulty})`, () => {
    const tape = VERIFIED_REPLAYS[lvl.id];
    assert.ok(Array.isArray(tape) && tape.length > 0, `missing replay tape for level ${lvl.id}`);

    const engine = new ImposibleEngine({ assistMode: false, reducedMotion: true });
    engine.invincible = false;
    engine.loadLevel(lvl);

    let totalFrames = 0;
    for (const [code, frames] of tape) {
      const act = ACTION_MAP[code];
      assert.ok(act, `unknown action code ${code}`);
      for (let i = 0; i < frames; i++) {
        engine.step(
          {
            left: act.left,
            right: act.right,
            jump: act.jump,
            jumpPressed: i === 0 && act.jp,
          },
          FIXED_DT,
        );
        totalFrames += 1;
        if (engine.state === "won") break;
      }
      if (engine.state === "won") break;
    }

    assert.equal(
      engine.state,
      "won",
      `Level ${lvl.id} (${lvl.name}) failed to reach exit after ${totalFrames} frames (state=${engine.state}, pos=${Math.round(engine.player.x)},${Math.round(engine.player.y)})`,
    );
    assert.equal(engine.deathsInLevel, 0, `Level ${lvl.id} replay should clear cleanly with 0 deaths`);
  });
}
