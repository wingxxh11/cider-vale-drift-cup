// Cider Vale Drift Cup — shared constants: racers, items, tracks, tuning.
export const GAME_TITLE = "Cider Vale Drift Cup";
export const LAPS = 3;
export const RACER_COUNT = 8;

export const RACERS = [
  { name: "YOU",    driver: "Pip",    color: "#ffcf3f", dark: "#b97e10", skill: 1.0 },
  { name: "Mabel",  driver: "Mabel",  color: "#e84855", dark: "#8f2430", skill: 0.985 },
  { name: "Juno",   driver: "Juno",   color: "#3fa7d6", dark: "#1f5f7d", skill: 0.975 },
  { name: "Bram",   driver: "Bram",   color: "#59c135", dark: "#2f6e1b", skill: 0.965 },
  { name: "Sable",  driver: "Sable",  color: "#8e5bd6", dark: "#4c2a7d", skill: 0.955 },
  { name: "Otto",   driver: "Otto",   color: "#f2782c", dark: "#96420f", skill: 0.945 },
  { name: "Wren",   driver: "Wren",   color: "#2ec4b6", dark: "#14756b", skill: 0.935 },
  { name: "Hollis", driver: "Hollis", color: "#ef6fb0", dark: "#9c3568", skill: 0.925 },
];

// Items read at a glance: icon glyph, name, one-line effect shown in the HUD slot.
export const ITEMS = {
  cider:  { icon: "🍎", name: "Cider Boost",  blurb: "surge of orchard fizz" },
  rocket: { icon: "🚀", name: "Apple Rocket", blurb: "homes to the kart ahead, spins it once" },
  hay:    { icon: "🌾", name: "Hay Bale",     blurb: "dropped behind you, spins one kart" },
  magnet: { icon: "🧲", name: "Magnet Glove", blurb: "tows you toward the kart ahead" },
  shield: { icon: "🫧", name: "Bubble Shield", blurb: "blocks one hit" },
};

// Comeback table: what an item box deals by current position (1st .. 8th).
export const ITEM_TABLE = [
  ["hay", "shield", "cider"],
  ["hay", "cider", "shield"],
  ["cider", "magnet", "hay"],
  ["magnet", "cider", "rocket"],
  ["rocket", "magnet", "cider"],
  ["rocket", "cider", "magnet"],
  ["rocket", "rocket", "cider"],
  ["rocket", "cider", "magnet"],
];

export const TUNING = {
  maxSpeed: 330,        // px/s on tarmac
  boostSpeed: 470,
  offroadSpeed: 150,
  accel: 300,
  brake: 460,
  reverseSpeed: 110,
  steerRate: 2.55,      // rad/s at full lock, scaled by speed
  grip: 7.5,            // lateral velocity kill rate, normal
  driftGrip: 2.1,       // lateral velocity kill rate while drifting
  driftChargeTime: [0.7, 1.6], // seconds of drift for tier-1 / tier-2 boost
  driftBoostTime: [0.75, 1.5],
  spinTime: 1.15,       // exactly one spin per hit
  kartRadius: 17,
};

// Two hand-laid circuits. Control points are a closed loop; `cut` is the
// orchard shortcut: a dirt lane between two progress fractions of the lap.
export const TRACKS = [
  {
    id: "orchard",
    name: "Orchard Vale",
    tagline: "apple rows, a hairpin, and the cider cut",
    sky: "#8fd0f2", grass: "#69b84a", grassDark: "#57a33d",
    road: "#4a4f5a", roadEdge: "#f4f1e6", dirt: "#b98a52",
    tree: "#2e7d32", treeTop: "#43a047", fruit: "#e84855",
    points: [
      [0, -760], [520, -700], [860, -380], [800, 60], [430, 210],
      [470, 560], [120, 820], [-340, 760], [-620, 430], [-430, 90],
      [-760, -210], [-560, -620],
    ],
    cut: { from: 0.335, to: 0.475, bow: -120 },
    boxes: [0.08, 0.3, 0.55, 0.8],
    pads: [0.19, 0.63, 0.92],
  },
  {
    id: "lantern",
    name: "Lantern Hollow",
    tagline: "dusk pines and paper-lantern straights",
    sky: "#2b2a55", grass: "#2f6e4f", grassDark: "#265c41",
    road: "#3c3f52", roadEdge: "#ffd98a", dirt: "#8a6a44",
    tree: "#17452e", treeTop: "#1f6b45", fruit: "#ffb84d",
    points: [
      [0, -820], [620, -640], [700, -120], [330, 160], [560, 520],
      [180, 860], [-420, 700], [-300, 300], [-720, 60], [-640, -480],
    ],
    cut: { from: 0.28, to: 0.42, bow: 120 },
    boxes: [0.1, 0.38, 0.6, 0.85],
    pads: [0.22, 0.7, 0.95],
  },
];
