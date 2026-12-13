// The three campaign maps. Rows are terrain characters (see config.js);
// spawns list [classId, col, row] for keepers and tide-wraiths.

export const MAPS = [
  {
    name: 'Map 1 — The Drowned Causeway',
    objective: 'Defeat every tide-wraith',
    intro: 'The tide came in wrong tonight. Hold the causeway, keep the lanterns lit.',
    rows: [
      '....~~....',
      '.^..~~..#.',
      '...XL~~...',
      '.#....~~^.',
      '....~~....',
      '.L..~~..#.',
      '....~~....',
    ],
    heroes: [['warden', 1, 3], ['archer', 0, 2], ['mender', 0, 4], ['runner', 1, 5]],
    foes: [['husk', 8, 2], ['husk', 8, 4], ['spitter', 9, 3], ['wraith', 7, 5]],
  },
  {
    name: 'Map 2 — Reef of Bells',
    objective: 'Defeat every tide-wraith',
    intro: 'Sunken bells toll under the reef. Their cover is strong — flank, shove, pierce.',
    rows: [
      '..#....#..',
      '.^^..~~.#.',
      '....XX....',
      '.L..~~..L.',
      '....~~.*..',
      '.#..~~.^^.',
      '..#....#..',
    ],
    heroes: [['warden', 1, 3], ['archer', 0, 1], ['mender', 0, 5], ['runner', 2, 4]],
    foes: [['husk', 8, 1], ['husk', 8, 5], ['spitter', 9, 2], ['spitter', 9, 4], ['wraith', 7, 3]],
  },
  {
    name: 'Map 3 — The Captain of Bells',
    objective: 'Sink the Captain and his court',
    intro: 'He rings the drowned to war. Break the court, then break the bell.',
    rows: [
      '.^..~~..^.',
      '....~~....',
      '.#..LL..#.',
      '..*.XX.*..',
      '.#..~~..#.',
      '....~~....',
      '.L..~~..L.',
    ],
    heroes: [['warden', 1, 3], ['archer', 0, 2], ['mender', 0, 4], ['runner', 1, 5]],
    foes: [['captain', 8, 3], ['wraith', 8, 1], ['wraith', 8, 5], ['spitter', 9, 3], ['husk', 7, 2], ['husk', 7, 4]],
  },
];
