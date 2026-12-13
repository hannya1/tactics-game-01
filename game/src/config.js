// Saltlight Banner — static design data: board geometry, terrain, unit
// classes, abilities and campaign boons. Pure data, no behaviour.

export const VIEW = { w: 1200, h: 750 };
export const BOARD = { cols: 10, rows: 7, tile: 76, x: 28, y: 106 };
export const SIDE = { x: 812, w: 360 };

export const PALETTE = {
  ink: '#0a141d', panel: '#12222f', panelEdge: '#2b4a5e', paper: '#f2e7cf',
  dim: '#9db4bd', gold: '#f4b942', ember: '#ff7a45', teal: '#3fd0c9',
  hero: '#ffd97a', foe: '#c86dd7', good: '#7ee08a', bad: '#ff6b6b',
};

// Terrain keyed by the map character. cost = movement points to enter,
// evade = hit-chance penalty for attacks against a unit standing there,
// cover = flat damage soaked, notes = the legend line shown in-game.
export const TERRAIN = {
  '.': { name: 'Causeway', cost: 1, evade: 0, cover: 0, fill: '#274b57', edge: '#315d6b' },
  '~': { name: 'Shallows', cost: 2, evade: 10, cover: 0, fill: '#17465e', edge: '#1f5a78' },
  '^': { name: 'High stone', cost: 2, evade: 0, cover: 0, fill: '#5b5a4e', edge: '#74725f', high: true },
  '#': { name: 'Reef cover', cost: 2, evade: 20, cover: 2, fill: '#2c4a44', edge: '#3d6a5f' },
  L: { name: 'Salt lantern', cost: 1, evade: 0, cover: 0, fill: '#4a4230', edge: '#6b5f3d', lantern: true },
  '*': { name: 'Ember crack', cost: 1, evade: 0, cover: 0, fill: '#4a2c26', edge: '#6e4034', ember: true },
  X: { name: 'Broken pillar', cost: 99, evade: 0, cover: 0, fill: '#33393f', edge: '#4a525b', blocked: true },
};

export const TERRAIN_LEGEND = [
  ['^', 'High stone: +15 hit, +1 dmg, +1 range'],
  ['#', 'Reef cover: -20 to be hit, soaks 2 dmg'],
  ['~', 'Shallows: slow (2 move), -10 to be hit'],
  ['L', 'Salt lantern: heals 2, +10 hit nearby'],
  ['*', 'Ember crack: burns 2 at end of turn'],
];

// Unit classes. range is [min, max] in Manhattan tiles. speed sets the
// initiative order; ability is the once-per-few-rounds special action.
export const CLASSES = {
  warden: {
    name: 'Lantern Warden', hero: true, hp: 25, move: 4, dmg: 7, range: [1, 1], speed: 5,
    weapon: 'Salt maul', ability: 'shove', glyph: 'W', color: '#f4b942', dark: '#8a5a12',
    blurb: 'Front line. Shove pushes a foe into hazards.',
  },
  archer: {
    name: 'Signal Archer', hero: true, hp: 18, move: 4, dmg: 5, range: [2, 3], speed: 7,
    weapon: 'Signal bow', ability: 'pierce', glyph: 'A', color: '#3fd0c9', dark: '#14665f',
    blurb: 'Long shots from high stone. Pierce ignores cover.',
  },
  mender: {
    name: 'Tide Mender', hero: true, hp: 19, move: 4, dmg: 3, range: [1, 2], speed: 6,
    weapon: 'Mending bell', ability: 'bloom', glyph: 'M', color: '#7ee08a', dark: '#2c6e3a',
    blurb: 'Heals allies for 7, or smites a wraith for 3.',
  },
  runner: {
    name: 'Spark Runner', hero: true, hp: 20, move: 6, dmg: 4, range: [1, 1], speed: 9,
    weapon: 'Twin sparks', ability: 'dash', glyph: 'R', color: '#ff9d5c', dark: '#8a4416',
    blurb: 'Fastest on the causeway. Dash grants a second move.',
  },
  husk: {
    name: 'Drowned Husk', hero: false, hp: 12, move: 4, dmg: 4, range: [1, 1], speed: 4,
    weapon: 'Barnacle claws', glyph: 'h', color: '#8e6cc8', dark: '#4a3573',
    blurb: 'Shambles in and claws. Slow, stubborn.',
  },
  spitter: {
    name: 'Reef Spitter', hero: false, hp: 11, move: 3, dmg: 4, range: [2, 3], speed: 6,
    weapon: 'Brine spit', glyph: 's', color: '#c86dd7', dark: '#6e3578',
    blurb: 'Spits brine from the reef. Fragile up close.',
  },
  wraith: {
    name: 'Bell Wraith', hero: false, hp: 11, move: 5, dmg: 4, range: [1, 2], speed: 8,
    weapon: 'Drowning toll', glyph: 'w', color: '#e08ad0', dark: '#7a3d6e', drain: true,
    blurb: 'Fast and draining: heals half the harm it deals.',
  },
  captain: {
    name: 'Captain of Bells', hero: false, hp: 22, move: 4, dmg: 5, range: [1, 2], speed: 6,
    weapon: 'Sunken bell', glyph: 'C', color: '#ff6b8a', dark: '#7d2438', boss: true,
    blurb: 'The tide made flesh. Nearby wraiths hit +1 harder.',
  },
};

export const ABILITIES = {
  shove: { name: 'Shove', cooldown: 2, hint: 'Push an adjacent foe 2 tiles (4 dmg, +2 into a hazard or wall)' },
  pierce: { name: 'Piercing Signal', cooldown: 3, hint: 'Range 2-4 shot that ignores cover and evade' },
  bloom: { name: 'Lantern Bloom', cooldown: 3, hint: 'Heal every ally within 2 tiles for 6' },
  dash: { name: 'Spark Dash', cooldown: 2, hint: 'Move again, then still take an action' },
};

// Between-map rewards. apply() mutates the party-wide bonus record.
export const BOONS = [
  { id: 'feast', name: 'Lantern Feast', text: 'Heal the whole party for 8.', apply: (b) => { b.healAll += 8; } },
  { id: 'oil', name: 'Bright Oil', text: '+1 damage for every keeper.', apply: (b) => { b.dmg += 1; } },
  { id: 'boots', name: 'Causeway Boots', text: '+1 move for every keeper.', apply: (b) => { b.move += 1; } },
  { id: 'salt', name: 'Salt Ward', text: '+4 max HP and heal 4.', apply: (b) => { b.maxHp += 4; b.healAll += 4; } },
  { id: 'lens', name: 'Signal Lens', text: '+10 hit chance for every keeper.', apply: (b) => { b.hit += 10; } },
  { id: 'second', name: 'Second Bell', text: 'Abilities recharge 1 round faster.', apply: (b) => { b.cooldownCut += 1; } },
];

export const HERO_NAMES = { warden: 'Bram', archer: 'Wren', mender: 'Sella', runner: 'Pip' };
