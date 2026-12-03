// EASY — POSIBLE (Levels 1–10)
// Player hitbox: 24x38 | Max flat jump: ~185px | Max jump height: ~102px

export const EASY_LEVELS = [
  {
    id: 1,
    name: "Welcome to POSIBLE",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 64, y: 402 },
    hint: "Move with A/D or Arrows, jump with Space. Watch that middle bridge!",
    solutionNotes: "Walk right, jump over the small central gap (where a harmless fake-out brick drops behind you), and reach the door.",
    platforms: [
      { id: "start", x: 0, y: 440, w: 320, h: 100 },
      { id: "mid", x: 420, y: 440, w: 180, h: 100 },
      { id: "end", x: 690, y: 440, w: 270, h: 100 },
      { id: "step", x: 520, y: 376, w: 72, h: 24, oneWay: true },
    ],
    hazards: [],
    traps: [
      // Harmless comedic fake-out behind the player after jumping the first gap!
      {
        id: "l1-fakeout",
        type: "collapse_floor",
        x: 320,
        y: 440,
        w: 100,
        h: 28,
        delay: 0.45,
        trigger: { type: "touch_platform", platformId: "l1-fakeout" },
      },
      // Tiny ceiling brick drops safely behind you when nearing the exit
      {
        id: "l1-brick-wave",
        type: "falling_brick",
        x: 615,
        y: 120,
        w: 36,
        h: 36,
        delay: 0.25,
        stopY: 480,
        trigger: { type: "cross_x", x: 710 },
      },
    ],
    checkpoints: [],
    exit: { x: 860, y: 392, w: 36, h: 48 },
  },

  {
    id: 2,
    name: "Watch Your Step",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 56, y: 402 },
    hint: "Keep moving when bricks start shaking!",
    solutionNotes: "Sprint across the collapsing bridge segments and jump cleanly to each solid island.",
    platforms: [
      { id: "p1", x: 0, y: 440, w: 210, h: 100 },
      { id: "p2", x: 350, y: 440, w: 130, h: 100 },
      { id: "p3", x: 620, y: 440, w: 110, h: 100 },
      { id: "p4", x: 770, y: 416, w: 190, h: 124 },
    ],
    hazards: [],
    traps: [
      { id: "l2-c1", type: "collapse_floor", x: 210, y: 440, w: 140, h: 28, delay: 0.34, trigger: { type: "touch_platform", platformId: "l2-c1" } },
      { id: "l2-c2", type: "collapse_floor", x: 480, y: 440, w: 140, h: 28, delay: 0.30, trigger: { type: "touch_platform", platformId: "l2-c2" } },
      { id: "l2-c3", type: "collapse_floor", x: 730, y: 440, w: 40, h: 28, delay: 0.16, trigger: { type: "touch_platform", platformId: "l2-c3" } },
    ],
    checkpoints: [
      { id: "cp-2", x: 400, y: 396 },
    ],
    exit: { x: 880, y: 368, w: 36, h: 48 },
  },

  {
    id: 3,
    name: "Surprise!",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 56, y: 402 },
    hint: "Smooth ground isn't always friendly—bait the pop-up spikes!",
    solutionNotes: "Approach each hidden spike trigger, pause or hop over it cleanly once it pops out, and reach the exit.",
    platforms: [
      { id: "floor1", x: 0, y: 440, w: 460, h: 100 },
      { id: "floor2", x: 540, y: 440, w: 420, h: 100 },
      { id: "ledge", x: 660, y: 368, w: 96, h: 24, oneWay: true },
    ],
    hazards: [],
    traps: [
      { id: "l3-s1", type: "hidden_spike", x: 250, y: 420, w: 40, h: 20, dir: "up", delay: 0.08, trigger: { type: "region", rect: { x: 185, y: 360, w: 80, h: 84 } } },
      { id: "l3-s2", type: "hidden_spike", x: 390, y: 420, w: 40, h: 20, dir: "up", delay: 0.08, trigger: { type: "region", rect: { x: 335, y: 360, w: 75, h: 84 } } },
      { id: "l3-s3", type: "hidden_spike", x: 685, y: 420, w: 48, h: 20, dir: "up", delay: 0.08, trigger: { type: "region", rect: { x: 610, y: 360, w: 95, h: 84 } } },
    ],
    checkpoints: [
      { id: "cp-3", x: 560, y: 396 },
    ],
    exit: { x: 870, y: 392, w: 36, h: 48 },
  },

  {
    id: 4,
    name: "Not So Fast",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 56, y: 402 },
    hint: "Jumping one spike might wake up its neighbor!",
    solutionNotes: "Jump over the visible spikes cleanly without backing into the rear spike that pops up behind you; watch the landing spike.",
    platforms: [
      { id: "base", x: 0, y: 440, w: 960, h: 100 },
      { id: "high1", x: 340, y: 364, w: 120, h: 24, oneWay: true },
      { id: "high2", x: 640, y: 364, w: 120, h: 24, oneWay: true },
    ],
    hazards: [
      { id: "l4-h1", x: 250, y: 420, w: 36, h: 20, dir: "up" },
      { id: "l4-h2", x: 550, y: 420, w: 36, h: 20, dir: "up" },
    ],
    traps: [
      // Pops behind player right after passing first spike
      { id: "l4-rear1", type: "hidden_spike", x: 205, y: 420, w: 36, h: 20, dir: "up", trigger: { type: "cross_x", x: 295 } },
      // Pops right behind second spike after crossing it
      { id: "l4-rear2", type: "hidden_spike", x: 505, y: 420, w: 36, h: 20, dir: "up", trigger: { type: "cross_x", x: 598 } },
      // Surprise pop near exit
      { id: "l4-end", type: "hidden_spike", x: 790, y: 420, w: 36, h: 20, dir: "up", delay: 0.1, trigger: { type: "cross_x", x: 735 } },
    ],
    checkpoints: [
      { id: "cp-4", x: 465, y: 396 },
    ],
    exit: { x: 882, y: 392, w: 36, h: 48 },
  },

  {
    id: 5,
    name: "Trust the Platform?",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 54, y: 402 },
    hint: "Platforms get shy when you jump toward them.",
    solutionNotes: "Step near the first edge to trigger the shy platform to slide out and return, or jump to its new spot, then hop to the finish.",
    platforms: [
      { id: "left", x: 0, y: 440, w: 220, h: 100 },
      { id: "mid", x: 450, y: 410, w: 130, h: 130 },
      { id: "right", x: 760, y: 440, w: 200, h: 100 },
    ],
    hazards: [],
    traps: [
      {
        id: "l5-shy1",
        type: "moving_platform",
        mode: "oneshot",
        x: 270,
        y: 420,
        w: 110,
        h: 26,
        tx: 325,
        ty: 420,
        speed: 220,
        returnAfter: 0.9,
        trigger: { type: "cross_x", x: 185 },
      },
      {
        id: "l5-shy2",
        type: "moving_platform",
        mode: "oneshot",
        x: 625,
        y: 390,
        w: 105,
        h: 26,
        tx: 645,
        ty: 435,
        speed: 210,
        trigger: { type: "cross_x", x: 555 },
      },
    ],
    checkpoints: [
      { id: "cp-5", x: 500, y: 366 },
    ],
    exit: { x: 870, y: 392, w: 36, h: 48 },
  },

  {
    id: 6,
    name: "Falling for You",
    difficulty: "easy",
    theme: "sunset",
    world: { width: 960, height: 540 },
    spawn: { x: 54, y: 402 },
    hint: "Look up! Some ceiling bricks want a hug.",
    solutionNotes: "Bait each falling ceiling brick by stepping into its trigger zone and backing off (or sprinting cleanly underneath).",
    platforms: [
      { id: "ground", x: 0, y: 440, w: 960, h: 100 },
      { id: "ceil1", x: 160, y: 120, w: 660, h: 28 },
    ],
    hazards: [],
    traps: [
      { id: "l6-b1", type: "falling_brick", x: 280, y: 148, w: 48, h: 40, delay: 0.14, stopY: 400, trigger: { type: "cross_x", x: 150 } },
      { id: "l6-b2", type: "falling_brick", x: 460, y: 148, w: 48, h: 40, delay: 0.14, stopY: 400, trigger: { type: "cross_x", x: 330 } },
      { id: "l6-b3", type: "falling_brick", x: 640, y: 148, w: 56, h: 40, delay: 0.14, stopY: 400, trigger: { type: "cross_x", x: 505 } },
      { id: "l6-b4", type: "falling_brick", x: 775, y: 148, w: 44, h: 40, delay: 0.14, stopY: 400, trigger: { type: "cross_x", x: 645 } },
    ],
    checkpoints: [
      { id: "cp-6", x: 545, y: 396 },
    ],
    exit: { x: 878, y: 392, w: 36, h: 48 },
  },

  {
    id: 7,
    name: "Pink Betrayal",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 54, y: 402 },
    hint: "Pink springs look helpful... check where they aim!",
    solutionNotes: "Skip the first deceptive spring (which launches toward ceiling spikes) by jumping over it, then use the second spring to bounce onto the high exit ledge.",
    platforms: [
      { id: "g1", x: 0, y: 440, w: 540, h: 100 },
      { id: "ceil", x: 200, y: 150, w: 180, h: 28 },
      { id: "mid", x: 590, y: 440, w: 160, h: 100 },
      { id: "upper", x: 740, y: 270, w: 220, h: 32 },
      { id: "lower-safe", x: 750, y: 440, w: 210, h: 100 },
    ],
    hazards: [
      { id: "l7-ceil-sp", x: 230, y: 178, w: 120, h: 20, dir: "down" },
    ],
    traps: [
      // Deceptive spring launches straight up toward ceiling spikes
      { id: "l7-bad-spring", type: "betrayal_spring", x: 270, y: 422, w: 36, h: 18, launchVy: -760 },
      // Helpful spring launches up to the high exit platform!
      { id: "l7-good-spring", type: "betrayal_spring", x: 660, y: 422, w: 36, h: 18, launchVy: -720 },
    ],
    checkpoints: [
      { id: "cp-7", x: 460, y: 396 },
    ],
    exit: { x: 868, y: 222, w: 36, h: 48 },
  },

  {
    id: 8,
    name: "Almost There",
    difficulty: "easy",
    theme: "sunset",
    world: { width: 960, height: 540 },
    spawn: { x: 54, y: 402 },
    hint: "Never relax right in front of the door!",
    solutionNotes: "Cross the first gaps safely, then leap over the collapsing tiles directly in front of the exit door.",
    platforms: [
      { id: "p1", x: 0, y: 440, w: 260, h: 100 },
      { id: "p2", x: 350, y: 408, w: 150, h: 132 },
      { id: "p3", x: 590, y: 440, w: 120, h: 100 },
      { id: "door-ledge", x: 830, y: 440, w: 130, h: 100 },
    ],
    hazards: [
      { id: "l8-h1", x: 410, y: 388, w: 32, h: 20, dir: "up" },
    ],
    traps: [
      { id: "l8-pre", type: "hidden_spike", x: 195, y: 420, w: 36, h: 20, dir: "up", delay: 0.05, trigger: { type: "cross_x", x: 145 } },
      // The floor right before the exit looks solid until you approach!
      {
        id: "l8-almost",
        type: "collapse_floor",
        x: 710,
        y: 440,
        w: 120,
        h: 28,
        delay: 0.12,
        trigger: { type: "cross_x", x: 660 },
      },
      { id: "l8-door-sp", type: "hidden_spike", x: 840, y: 420, w: 28, h: 20, dir: "up", delay: 0.06, trigger: { type: "cross_x", x: 805 } },
    ],
    checkpoints: [
      { id: "cp-8", x: 615, y: 396 },
    ],
    exit: { x: 878, y: 392, w: 36, h: 48 },
  },

  {
    id: 9,
    name: "Star Trouble",
    difficulty: "easy",
    theme: "sky",
    world: { width: 960, height: 540 },
    spawn: { x: 54, y: 402 },
    hint: "Not every glowing star is a reward...",
    solutionNotes: "Avoid the tempting floating Trap Stars (which collapse the floor or pop spikes) and stay on the safe jump path to the exit.",
    platforms: [
      { id: "p1", x: 0, y: 440, w: 250, h: 100 },
      { id: "p2", x: 410, y: 440, w: 180, h: 100 },
      { id: "p3", x: 690, y: 440, w: 270, h: 100 },
      { id: "upper", x: 260, y: 356, w: 130, h: 24, oneWay: true },
    ],
    hazards: [],
    traps: [
      { id: "l9-floor", type: "collapse_floor", x: 250, y: 440, w: 160, h: 28, delay: 0.08 },
      { id: "l9-star1", type: "fake_star", x: 315, y: 392, w: 28, h: 28, chain: ["l9-floor"], message: "Floor trap!" },
      { id: "l9-sp", type: "hidden_spike", x: 520, y: 420, w: 48, h: 20, dir: "up" },
      { id: "l9-star2", type: "fake_star", x: 485, y: 392, w: 28, h: 28, chain: ["l9-sp"], message: "Spiky star!" },
      { id: "l9-b", type: "falling_brick", x: 785, y: 120, w: 48, h: 40, delay: 0.10, stopY: 400, trigger: { type: "cross_x", x: 665 } },
      { id: "l9-endsp", type: "hidden_spike", x: 842, y: 420, w: 32, h: 20, dir: "up", delay: 0.06, trigger: { type: "cross_x", x: 795 } },
    ],
    checkpoints: [
      { id: "cp-9", x: 430, y: 396 },
    ],
    exit: { x: 882, y: 392, w: 36, h: 48 },
  },

  {
    id: 10,
    name: "Easy, Right?",
    difficulty: "easy",
    theme: "sunset",
    world: { width: 1440, height: 540 },
    spawn: { x: 54, y: 402 },
    hint: "Easy finale! Combine everything you learned so far.",
    solutionNotes: "Sprint over the collapsing bridge, bait the hidden spike, skip the fake star, bounce via the right spring over the wall, and jump the last collapsing doorstep.",
    platforms: [
      { id: "p1", x: 0, y: 440, w: 220, h: 100 },
      { id: "p2", x: 350, y: 440, w: 240, h: 100 },
      { id: "p3", x: 680, y: 440, w: 260, h: 100 },
      { id: "wall", x: 910, y: 300, w: 36, h: 140 },
      { id: "p4", x: 946, y: 340, w: 190, h: 200 },
      { id: "p5", x: 1260, y: 440, w: 180, h: 100 },
    ],
    hazards: [
      { id: "l10-h1", x: 740, y: 420, w: 36, h: 20, dir: "up" },
    ],
    traps: [
      { id: "l10-c1", type: "collapse_floor", x: 220, y: 440, w: 130, h: 28, delay: 0.22, trigger: { type: "touch_platform", platformId: "l10-c1" } },
      { id: "l10-s1", type: "hidden_spike", x: 465, y: 420, w: 40, h: 20, dir: "up", delay: 0.05, trigger: { type: "region", rect: { x: 410, y: 360, w: 70, h: 84 } } },
      { id: "l10-b1", type: "falling_brick", x: 550, y: 120, w: 44, h: 40, delay: 0.10, stopY: 400, trigger: { type: "cross_x", x: 430 } },
      { id: "l10-spring", type: "betrayal_spring", x: 845, y: 422, w: 36, h: 18, launchVy: -720 },
      { id: "l10-s2", type: "hidden_spike", x: 1040, y: 320, w: 36, h: 20, dir: "up" },
      { id: "l10-star", type: "fake_star", x: 1010, y: 292, w: 28, h: 28, chain: ["l10-s2"], message: "Classic!" },
      { id: "l10-c2", type: "collapse_floor", x: 1136, y: 440, w: 124, h: 28, delay: 0.12, trigger: { type: "cross_x", x: 1085 } },
      { id: "l10-s3", type: "hidden_spike", x: 1295, y: 420, w: 36, h: 20, dir: "up", delay: 0.05, trigger: { type: "cross_x", x: 1250 } },
    ],
    checkpoints: [
      { id: "cp-10", x: 695, y: 396 },
    ],
    exit: { x: 1360, y: 392, w: 36, h: 48 },
  },
];
