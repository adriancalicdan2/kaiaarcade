# POSIBLE? — IMPOSIBLE?!

**Tagline:** *Trust Nothing. Expect Everything.*

An original 40-level 2D troll platformer built for the **KAIA Arcade** ecosystem using 100% Vanilla JavaScript (ES6+), HTML5 Canvas, CSS3, Web Audio API, and LocalStorage — with zero runtime frameworks or external dependencies.

---

## Features

- **40 Handcrafted Unique Levels** across 4 selectable difficulties:
  - **EASY — POSIBLE** (Levels 1–10)
  - **NORMAL — MEDYO IMPOSIBLE** (Levels 11–20)
  - **HARD — IMPOSIBLE** (Levels 21–30)
  - **EXTREME — IMPOSSIBLY IMPOSIBLE** (Levels 31–40)
- **All 5 Playable KAIA Members** (`Angela`, `Charlotte`, `Sophia`, `Alexa`, `Charice`) using original KAIA Arcade sprite sheets and member icons with identical core physics.
- **Responsive Platformer Physics**: Fixed 60 Hz simulation (`FIXED_DT = 1/60`), coyote time (`95ms`), jump buffer (`115ms`), variable jump height, substepped anti-tunneling collision, moving-platform carry, and gravity inversion.
- **Data-Driven Trap Engine (16 Trap Types)**: Collapsing floors, hidden pop-up spikes, chasing revenge spikes, falling ceiling bricks, moving platforms, moving walls, deceptive pink springs, fake collectible stars, moving/escaping exits, fake exits, fake victory cutscenes, temporary reversed-control zones, gravity-switch zones, delayed-activation safe zones, invisible stepping platforms, appearing bridges, and cycle-protected chain triggers.
- **Unlimited Lives (`❤ ∞`) & Rapid Respawn (`0.52s`)**: Tracked deaths, attempts, clear time, checkpoints, contextual troll quips (with an option to reduce repeated messages), and full level restart (`R`).
- **Optional Accessibility & Modes**: Sound toggle + SFX volume slider, Reduced Motion mode, Reduce Repeated Troll Messages toggle, and **Lotte Assist Mode** (tracks assisted clears separately from standard clears).
- **10 Local Achievements** + versioned LocalStorage save (`kaia-imposible-save-v1`) with automatic corruption backup and recovery.
- **Desktop & Mobile Controls**: Keyboard (`A/D`/Arrows, `Space`/`W`/`Up`, `R`, `Esc`/`P`) and multi-touch pointer controls (`◀`, `▶`, `JUMP`, `↺`, `⏸`) with safe-area support.
- **Optional Developer Debug Mode**: Append `?debug=1` to `arcade/imposible/index.html` to inspect hitboxes, trigger zones, trap states, live FPS/velocity telemetry, jump directly to any level (1–40), or toggle temporary invincibility (debug runs do not overwrite legitimate player save progress).

---

## Architecture

```text
arcade/imposible/
├── index.html          # Game entry point & semantic modal/HUD markup
├── styles.css          # Retro KAIA Arcade dark-navy/cream/gold/pink styling & mobile layout
├── js/
│   ├── config.js       # Viewport, physics constants, characters, difficulties, troll messages
│   ├── collision.js    # AABB overlap, inset hazard boxes, axis-separated solid & one-way movement
│   ├── player.js       # Player physics, coyote/buffer, carry, gravity flip, pose state machine
│   ├── traps.js        # Data-driven trap runtime & trigger evaluator (16 trap types + chain safety)
│   ├── particles.js    # Pooled lightweight particle bursts (dust, bricks, trap, death, confetti)
│   ├── camera.js       # Smooth follow, look-ahead, world bounds clamping, reduced-motion shake
│   ├── engine.js       # Headless fixed-step ImposibleEngine (runs identically in browser & Node.js)
│   ├── renderer.js     # Nearest-neighbor HTML5 Canvas renderer, KAIA assets, menu preview, debug HUD
│   ├── audio.js        # Original Web Audio API retro synth sound effects
│   ├── input.js        # Unified keyboard + multi-touch pointer controller
│   ├── save.js         # Versioned LocalStorage persistence + corruption backup/recovery
│   ├── achievements.js # 10 local achievements & completion counters
│   ├── progression.js  # Sequential level unlocks, death/clear recording, category progress
│   ├── ui.js           # Menu, Character Select, Level Select, HUD, Pause, Victory, Settings, Badges
│   └── main.js         # App bootstrap, RAF accumulator loop, KAIA_ARCADE stats integration
├── levels/
│   ├── easy.js         # Levels 1–10 (POSIBLE)
│   ├── normal.js       # Levels 11–20 (MEDYO IMPOSIBLE)
│   ├── hard.js         # Levels 21–30 (IMPOSIBLE)
│   ├── extreme.js      # Levels 31–40 (IMPOSSIBLY IMPOSIBLE)
│   └── index.js        # Registry, lookup helpers, and schema validator
└── test/
    ├── engine.test.js      # Physics, trap behaviors, checkpoints, save recovery, progression tests
    ├── replays.js          # Deterministic human-paced input replay tapes for all 40 levels
    └── solvability.test.js # Replays all 40 tapes through ImposibleEngine (invincible=false)
```

---

## How to Add a New Level or Trap

### Adding a New Level
Add a level object to `levels/easy.js`, `normal.js`, `hard.js`, or `extreme.js`:

```js
{
  id: 41,
  name: "My New Stage",
  difficulty: "extreme", // easy | normal | hard | extreme
  theme: "night",        // sky | sunset | night
  world: { width: 1200, height: 540 },
  spawn: { x: 52, y: 402 },
  exit: { x: 1110, y: 392, w: 36, h: 48 },
  platforms: [
    { id: "p1", x: 0, y: 440, w: 400, h: 100 },
    { id: "p2", x: 520, y: 440, w: 680, h: 100 },
  ],
  hazards: [
    { id: "h1", x: 640, y: 420, w: 32, h: 20, dir: "up" },
  ],
  checkpoints: [
    { id: "cp-41", x: 560, y: 396 },
  ],
  traps: [
    {
      id: "t1",
      type: "collapse_floor",
      x: 400,
      y: 440,
      w: 120,
      h: 28,
      delay: 0.25,
      trigger: { type: "touch_platform", platformId: "t1" },
    },
  ],
}
```

### Supported Trigger Types
- `{ type: "region", rect: { x, y, w, h } }`
- `{ type: "touch_platform", platformId: "id" }`
- `{ type: "jump_in_region", rect: { x, y, w, h } }`
- `{ type: "cross_x", x: 300, dir: "right" | "left", minY?, maxY? }`
- `{ type: "near_exit", radius: 96 }`
- `{ type: "collect_star", starId: "id" }`
- `{ type: "checkpoint", checkpointId: "id" }`
- `{ type: "delay", after: 1.5 }`

### Adding a New Trap Type
1. Handle initial `solid` / `lethal` defaults in `isInitiallySolid()` and `isInitiallyLethal()` in `js/traps.js`.
2. Add activation logic in `triggerTrap()` and per-tick behavior in `updateTraps()` in `js/traps.js`.
3. Add visual rendering in `js/renderer.js`.
4. Add unit test coverage in `test/engine.test.js`.

---

## Running Tests & Building

```bash
# Run all unit tests + 40-level deterministic solvability replay tests (+ Island Adventure tests)
npm test

# Build static Netlify publish output into dist/
npm run build
```

All 40 levels are automatically verified by deterministic frame-by-frame input replays (`test/solvability.test.js`) using only valid player movement/jump inputs (`invincible = false`, `assistMode = false`).
