// Lantern Wardens — roles, terrain and the three hand-built missions.
// Terrain legend: . meadow  F bamboo grove (cover)  H hill  W river
//                 # stone wall  S lantern shrine  B plank bridge  R market stall
export const TERRAIN = {
  ".": { name: "Meadow", cost: 1, cover: 0, def: 0, desc: "Open ground." },
  F: { name: "Bamboo grove", cost: 2, cover: 30, def: 1, desc: "Cover: attackers -30% hit, +1 DEF. Costs 2 to enter." },
  H: { name: "Hill", cost: 2, cover: 10, def: 1, desc: "High ground: +2 ATK, +10% hit, +1 DEF. Costs 2 to enter." },
  W: { name: "River", cost: Infinity, cover: 0, def: 0, desc: "Impassable. Cross at a bridge." },
  "#": { name: "Stone wall", cost: Infinity, cover: 0, def: 0, desc: "Impassable, blocks arrows and spells." },
  S: { name: "Lantern shrine", cost: 1, cover: 10, def: 1, desc: "Start your turn here to mend 4 HP in lantern light." },
  B: { name: "Plank bridge", cost: 1, cover: 0, def: 0, desc: "A narrow crossing over the river." },
  R: { name: "Market stall", cost: 2, cover: 20, def: 1, desc: "Cover: attackers -20% hit, +1 DEF. Costs 2 to enter." },
};

export const ROLES = {
  blade: {
    title: "Blade Warden", glyph: "⚔", hp: 34, move: 4, range: [1, 1], atk: 12, def: 3, hit: 90,
    ability: "Whirlwind", abilityDesc: "Hit every adjacent enemy for 7 (always lands).",
    blurb: "Front line. Tough, hits hard up close.",
  },
  archer: {
    title: "Lantern Archer", glyph: "➶", hp: 22, move: 4, range: [2, 3], atk: 11, def: 1, hit: 85,
    ability: "Piercing Shot", abilityDesc: "One shot that ignores cover, +15% hit, +3 damage.",
    blurb: "Shoots over the river. Cannot fire point-blank.",
  },
  mage: {
    title: "Ember Mage", glyph: "✦", hp: 20, move: 3, range: [1, 2], atk: 13, def: 0, hit: 82,
    ability: "Ember Nova", abilityDesc: "Blast a 3×3 area for 8 to every enemy inside.",
    blurb: "Fragile, devastating. Splashes clustered foes.",
  },
  healer: {
    title: "Dawn Healer", glyph: "✚", hp: 24, move: 4, range: [1, 2], atk: 8, def: 1, hit: 85,
    ability: "Great Mend", abilityDesc: "Heal an ally in range 3 for 14 HP.",
    blurb: "Keeps the wardens standing. Heals instead of attacking.",
  },
  raider: {
    title: "River Raider", glyph: "†", hp: 20, move: 4, range: [1, 1], atk: 8, def: 1, hit: 82,
    ability: "—", abilityDesc: "", blurb: "A quick knife looking for a soft target.",
  },
  slinger: {
    title: "Stone Slinger", glyph: "●", hp: 17, move: 4, range: [2, 3], atk: 8, def: 0, hit: 80,
    ability: "—", abilityDesc: "", blurb: "Lobs stones from behind cover.",
  },
  brute: {
    title: "Dock Brute", glyph: "⬢", hp: 32, move: 3, range: [1, 1], atk: 11, def: 3, hit: 78,
    ability: "—", abilityDesc: "", blurb: "Slow, huge, and very hard to move.",
  },
  hexer: {
    title: "Ash Hexer", glyph: "☾", hp: 18, move: 3, range: [1, 2], atk: 9, def: 0, hit: 82,
    ability: "—", abilityDesc: "", blurb: "Ash bolts that leave a burning wound.",
  },
  captain: {
    title: "Captain Guntur", glyph: "♛", hp: 42, move: 4, range: [1, 1], atk: 12, def: 3, hit: 86,
    ability: "—", abilityDesc: "", blurb: "He took the harbour lantern. Take it back.",
  },
};

export const HEROES = [
  { role: "blade", name: "Sari", color: "#e4572e", skin: "#dcaa7c" },
  { role: "archer", name: "Bimo", color: "#2e9e6b", skin: "#c98d5f" },
  { role: "mage", name: "Lila", color: "#7b5cd6", skin: "#e8bd92" },
  { role: "healer", name: "Dewi", color: "#e8a13a", skin: "#dcaa7c" },
];

export const MISSIONS = [
  {
    name: "1 · The River Market",
    goal: "Drive the raiders out of the market",
    intro: "Raiders are looting the stalls before the festival. Cross the bridge, use the stalls as cover, and clear the market.",
    map: [
      "....W..F....",
      ".F..W...R...",
      "..R.B...F.#.",
      "....W..R....",
      ".S..W....F..",
      "....B..R....",
      "..F.W...F...",
      "....W...H...",
    ].map((r) => r.slice(0, 11)),
    heroes: [[1, 3], [0, 2], [1, 5], [0, 4]],
    enemies: [
      ["raider", "Jaka", 7, 2], ["raider", "Rudi", 8, 5], ["slinger", "Paijo", 9, 3],
      ["raider", "Tono", 6, 6], ["slinger", "Wati", 10, 6],
    ],
  },
  {
    name: "2 · Bamboo Grove Ambush",
    goal: "Survive the ambush in the grove",
    intro: "The grove is full of cover — for both sides. The hexer burns, the brute blocks the path. Hold the shrine and pick them apart.",
    map: [
      ".F...F...F..",
      "...F...#..F.",
      "F....H......",
      "..F....F.F..",
      "....S....#..",
      ".F....F.....",
      "....#...F.F.",
      "..F.....H...",
    ].map((r) => r.slice(0, 11)),
    heroes: [[1, 3], [0, 2], [1, 5], [0, 4]],
    enemies: [
      ["raider", "Jaka", 7, 2], ["hexer", "Sinta", 9, 1], ["brute", "Bambang", 7, 4],
      ["slinger", "Paijo", 10, 5], ["raider", "Tono", 8, 6], ["slinger", "Rina", 10, 3],
    ],
  },
  {
    name: "3 · The Captain's Fort",
    goal: "Defeat Captain Guntur and retake the harbour lantern",
    intro: "Guntur holds the fort yard with his best crew. Walls block arrows — flank through the grove, heal at the shrine, and bring him down.",
    map: [
      "...#...#....",
      ".F.#.H.#.F..",
      "...#...#....",
      "....R.R.....",
      ".F....S...F.",
      "....#...#...",
      "..H.#.F.#...",
      "....#...#...",
    ].map((r) => r.slice(0, 11)),
    heroes: [[1, 3], [0, 2], [0, 5], [1, 5]],
    enemies: [
      ["raider", "Jaka", 6, 3], ["slinger", "Paijo", 9, 1], ["brute", "Bambang", 6, 5],
      ["hexer", "Sinta", 10, 4], ["raider", "Tono", 7, 6], ["slinger", "Wati", 10, 6],
      ["captain", "Guntur", 9, 3],
    ],
  },
];
