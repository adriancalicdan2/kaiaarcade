export const MAP = Object.freeze({
  width: 1672,
  height: 941,
  image: "../../public/game-art/posible/island-adventure/maps/overworld_clean.png",
});

export const SPAWN = Object.freeze({ x: 486, y: 742 });
export const PLAYER_RADIUS = 9;

export const WALKABLE_LAND = [
  [267, 300], [304, 255], [380, 230], [520, 226], [645, 246], [740, 238],
  [865, 226], [981, 235], [1060, 211], [1194, 217], [1290, 244], [1354, 292],
  [1392, 373], [1413, 464], [1448, 552], [1419, 618], [1427, 668], [1360, 705],
  [1394, 784], [1361, 827], [1266, 842], [1153, 833], [1050, 846], [970, 830],
  [895, 868], [789, 862], [692, 891], [592, 870], [486, 866], [392, 850],
  [315, 824], [267, 786], [247, 731], [249, 663], [224, 611], [248, 553],
  [226, 485], [240, 418], [243, 352],
];

const rect = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];

const TALL_TREE_SET = new Set([
  "655,275", "1249,302", "1300,374", "729,422", "692,542",
  "406,593", "309,689", "747,694", "1213,809", "581,822",
]);

export const TREE_TRUNKS = [
  [715, 268], [655, 275], [588, 282], [973, 302], [1249, 302],
  [291, 358], [1300, 374], [895, 390], [387, 398], [729, 422],
  [960, 431], [1034, 431], [1098, 434], [318, 440], [664, 441],
  [775, 510], [327, 519], [1121, 528], [692, 542], [406, 593],
  [535, 625], [309, 689], [747, 694], [1213, 809], [581, 822],
];

export const TREE_CANOPIES = TREE_TRUNKS.map(([x, y]) => {
  const tall = TALL_TREE_SET.has(`${x},${y}`);
  return {
    x,
    y: tall ? y - 52 : y - 36,
    trunkY: y,
    radiusX: 29,
    radiusY: 28,
  };
});

export const SOLID_POLYGONS = [
  rect(347, 176, 550, 301),
  rect(999, 162, 1261, 310),
  rect(403, 367, 584, 502),
  rect(321, 579, 458, 709),
  rect(308, 707, 461, 775),
  rect(925, 584, 1127, 716),
  [[589, 555], [699, 545], [706, 689], [591, 701]],
  rect(1246, 459, 1380, 607),
  [[828, 451], [886, 445], [1000, 449], [1067, 465], [1078, 513], [1062, 552], [1017, 568], [897, 561], [837, 546], [822, 509]],
  [[724, 584], [779, 579], [852, 585], [878, 610], [872, 640], [830, 662], [758, 659], [720, 634]],
  ...TREE_TRUNKS.map(([x, y]) => rect(x - 9, y - 4, x + 9, y + 11)),
];

export const BUILDINGS = [
  { id: "home", name: "HOME", x: 486, y: 742, radius: 100, kind: "home", label: "HOME" },
  { id: "arcade", name: "KAIA ARCADE", x: 460, y: 318, radius: 82, kind: "arcade", label: "ARCADE" },
  { id: "market", name: "STAR MARKET", x: 498, y: 516, radius: 76, kind: "market", label: "STAR MARKET" },
  { id: "studio", name: "1 MILLION DANCE STUDIO", x: 1120, y: 326, radius: 92, kind: "studio", label: "DANCE STUDIO" },
  { id: "cinema", name: "CINEMA", x: 1020, y: 733, radius: 86, kind: "cinema", label: "CINEMA" },
  { id: "monument", name: "MYSTERY MONUMENT", x: 649, y: 714, radius: 76, kind: "monument", label: "MYSTERY AREA" },
  { id: "challenge", name: "CHALLENGE PORTAL", x: 1315, y: 619, radius: 78, kind: "challenge", label: "CHALLENGE" },
];

export const ENCOUNTER_ZONES = [
  { id: "west-meadow", name: "Clover West Meadow", x: 264, y: 438, width: 116, height: 136, favoredSpecies: "bear", favoredMonster: "moss", hint: "Bear icons love the quiet west breeze." },
  { id: "orchard-edge", name: "Citrus Orchard Edge", x: 625, y: 426, width: 105, height: 96, favoredSpecies: "orange", favoredMonster: "moss", hint: "Orange icons gather near the sunny trees." },
  { id: "north-meadow", name: "Dragon Peak Trail", x: 758, y: 353, width: 104, height: 85, favoredSpecies: "dragon", favoredMonster: "ember", hint: "Ember Fiends and Dragon icons patrol the northern ridge." },
  { id: "lake-meadow", name: "Mirror Lake Shore", x: 882, y: 365, width: 101, height: 72, favoredSpecies: "fox", favoredMonster: "shadow", hint: "Fox icons dart along the shimmering lakeshore." },
  { id: "east-meadow", name: "Studio Starlight Lawn", x: 1110, y: 366, width: 126, height: 86, favoredSpecies: "fox", favoredMonster: "ember", hint: "Rhythm energy draws Fox and Dragon icons here." },
  { id: "south-meadow", name: "Monument Wilds", x: 738, y: 751, width: 164, height: 79, favoredSpecies: "bear", favoredMonster: "shadow", hint: "Ancient guardians protect rare Bear and Dragon icons." },
  { id: "cinema-garden", name: "Cherry Blossom Courtyard", x: 1125, y: 666, width: 111, height: 81, favoredSpecies: "cherries", favoredMonster: "moss", hint: "Cherries icons bloom around the Cinema garden." },
];

export const GUIDE = Object.freeze({ x: 472, y: 688 });

export const MEMBER_HANGOUTS = Object.freeze([
  { character: "Angela", x: 534, y: 748, spot: "HOME Garden", line: "Rest whenever your HP gets low—our island always has time for a breather!" },
  { character: "Charlotte", x: 542, y: 522, spot: "Star Market Plaza", line: "Have you checked the Star Market lately? Smoothies and Shiny Charms make exploring way smoother!" },
  { character: "Sophia", x: 1058, y: 334, spot: "Dance Studio Steps", line: "Hit an 8+ combo on the rhythm stage and the whole crew jumps in as backup dancers!" },
  { character: "Alexa", x: 516, y: 322, spot: "KAIA Arcade Patio", line: "Playing mini-games in the KAIA Arcade unlocks special trophies and bonus Star Coins back at HOME!" },
  { character: "Charice", x: 966, y: 740, spot: "Cinema Promenade", line: "Try equipping a companion icon! Even duplicates can be fused into Shiny or Legendary icons at the Monument." },
]);

export const ARCADE_GAMES = [
  { id: "star-quest", title: "Star Quest", file: "POSIBLE_ Star Quest · KAIA Arcade (1).html", genre: "Adventure" },
  { id: "sky-runner", title: "Sky Runner", file: "POSIBLE_ Sky Runner · KAIA Arcade.html", genre: "Endless runner" },
  { id: "star-catcher", title: "Star Catcher", file: "POSIBLE_ Star Catcher · KAIA Arcade.html", genre: "Catch & dodge" },
  { id: "sky-hop", title: "Sky Hop", file: "POSIBLE_ Sky Hop · KAIA Arcade (1).html", genre: "Vertical jumper" },
  { id: "star-glide", title: "Star Glide", file: "POSIBLE_ Star Glide · KAIA Arcade.html", genre: "Tap to fly" },
  { id: "star-hop", title: "Star Hop", file: "POSIBLE Star Hop - English.html", genre: "Platformer" },
  { id: "brick-breaker", title: "Brick Breaker", file: "POSIBLE Brick Breaker - English.html", genre: "Arcade paddle" },
  { id: "brick-stack", title: "Brick Stack", file: "POSIBLE Brick Stack - English.html", genre: "Timing stacker" },
  { id: "star-maze", title: "Star Maze", file: "POSIBLE Star Maze - English.html", genre: "Maze chase" },
  { id: "star-pop", title: "Star Pop", file: "POSIBLE Star Pop - English.html", genre: "Quick tap" },
  { id: "wall-hopper", title: "Wall Hopper", file: "POSIBLE Wall Hopper - English.html", genre: "Wall climber" },
  { id: "imposible", title: "POSIBLE? — IMPOSIBLE?!", file: "arcade/imposible/index.html", genre: "Troll platformer" },
];
