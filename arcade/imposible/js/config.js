export const GAME_ID = "imposible";
export const GAME_TITLE = "POSIBLE? — IMPOSIBLE?!";
export const GAME_TAGLINE = "Trust Nothing. Expect Everything.";

export const VIEWPORT = Object.freeze({
  width: 960,
  height: 540,
});

export const TILE = 32;
export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.08;

export const PHYSICS = Object.freeze({
  playerWidth: 24,
  playerHeight: 38,
  spriteWidth: 44,
  spriteHeight: 48,
  maxRunSpeed: 240,
  groundAccel: 2200,
  groundDecel: 2400,
  airAccel: 1650,
  airDecel: 600,
  gravity: 1350,
  maxFallSpeed: 680,
  jumpVelocity: 525,
  jumpCutMultiplier: 0.48,
  springVelocity: 740,
  coyoteTime: 0.095,
  jumpBufferTime: 0.115,
  respawnDelay: 0.52,
  assistTrapSpeedScale: 0.72,
  assistDelayBonus: 0.22,
});

export const CHARACTERS = Object.freeze([
  { id: "Angela", name: "Angela", sprite: "../../public/game-art/posible/characters/Angela.png", icon: "../../member-icons/Angela.png", accent: "#f6d796" },
  { id: "Charlotte", name: "Charlotte", sprite: "../../public/game-art/posible/characters/Charlotte.png", icon: "../../member-icons/Charlotte.png", accent: "#ff8c72" },
  { id: "Sophia", name: "Sophia", sprite: "../../public/game-art/posible/characters/Sophia.png", icon: "../../member-icons/Sophia.png", accent: "#d9b3ff" },
  { id: "Alexa", name: "Alexa", sprite: "../../public/game-art/posible/characters/Alexa.png", icon: "../../member-icons/Alexa.png", accent: "#7cc8ff" },
  { id: "Charice", name: "Charice", sprite: "../../public/game-art/posible/characters/Charice.png", icon: "../../member-icons/Charice.png", accent: "#ff8cb8" },
]);

export const DIFFICULTIES = Object.freeze([
  {
    id: "easy",
    code: "POSIBLE",
    label: "Easy",
    range: [1, 10],
    color: "#6ee2a8",
    description: "Wider platforms, clear traps, and gentle surprises to warm up your trust issues.",
  },
  {
    id: "normal",
    code: "MEDYO IMPOSIBLE",
    label: "Normal",
    range: [11, 20],
    color: "#ffda65",
    description: "Deceptive floors, moving hazards, reversed controls, and clever fake-outs.",
  },
  {
    id: "hard",
    code: "IMPOSIBLE",
    label: "Hard",
    range: [21, 30],
    color: "#ff9b6a",
    description: "Gravity shifts, fake exits, pursuing spikes, and multi-stage trap chains.",
  },
  {
    id: "extreme",
    code: "IMPOSSIBLY IMPOSIBLE",
    label: "Extreme",
    range: [31, 40],
    color: "#ff72b6",
    description: "Peak psychological misdirection and interlocking traps—tough, but 100% solvable.",
  },
]);

export const DIFFICULTY_MAP = Object.freeze(
  Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d])),
);

export const TROLL_MESSAGES = Object.freeze({
  pit: [
    "That floor had other plans.",
    "The floor left the group chat.",
    "Trust issues unlocked.",
    "Nice jump. Wrong landing.",
    "Akala mo POSIBLE?!",
  ],
  spike: [
    "The spikes missed you. Apparently not.",
    "Surprise!",
    "That was definitely a trap.",
    "Surely the next step is safe.",
    "Congratulations on discovering another trap!",
  ],
  falling_brick: [
    "Mind your head!",
    "Gravity says hello.",
    "Plot twist from above!",
    "That ceiling looked way too quiet.",
  ],
  spring: [
    "You trusted the pink spring?",
    "Express delivery to nowhere!",
    "Boing... oops!",
    "The spring had a different destination.",
  ],
  fake_star: [
    "Shiny things aren't always friendly!",
    "That star was a setup!",
    "Akala mo bonus star?!",
  ],
  fake_exit: [
    "The door said no.",
    "Wrong door, right energy!",
    "Exit.exe has left the building.",
  ],
  wall: [
    "Personal space? Not in this level.",
    "The walls are closing in!",
    "Almost squeezed through!",
  ],
  reverse: [
    "Left is right. Right is... oops.",
    "Brain.exe needs a quick reboot!",
    "Wrong way—or was it?",
  ],
  gravity: [
    "Up is the new down!",
    "Newton would like a word.",
    "Gravity is strictly optional here.",
  ],
  generic: [
    "Not quite!",
    "Almost!",
    "One more try?",
    "Plot twist!",
    "Everything is POSIBLE... eventually.",
  ],
});

export const VICTORY_MESSAGES = Object.freeze([
  "You made it!",
  "Everything is POSIBLE!",
  "The game has officially lost this round.",
  "Outsmarted the traps!",
  "Trust issues paid off!",
]);

export function pickTrollMessage(cause, deathCount = 0) {
  const pool = TROLL_MESSAGES[cause] || TROLL_MESSAGES.generic;
  return pool[Math.abs(deathCount) % pool.length];
}

export function pickVictoryMessage(levelId = 1) {
  return VICTORY_MESSAGES[Math.abs(levelId - 1) % VICTORY_MESSAGES.length];
}
