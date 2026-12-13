# Saltlight Banner

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/hannya1/tactics-game-01/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/hannya1/tactics-game-01/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![License: MIT](https://img.shields.io/badge/license-MIT-3fd0c9)](LICENSE)
[![No build step](https://img.shields.io/badge/build-none%20(static%20files)-274b57)](#play)

A turn-based tactics game in the browser: four lantern-keepers hold a flooded
causeway against the tide-wraiths across three maps.

![Saltlight Banner cover](screenshots/1-cover.jpg)

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Static files only, no network requests, keyboard + mouse.

## How it plays

- **Turn order** — units act one at a time, fastest first, shown in the strip
  at the top. Move on teal tiles (the number is the terrain cost), then take
  one action: attack, mend, an ability, or Wait. Undo takes a move back.
- **Forecast first** — hovering a target shows hit %, damage, crit, every
  modifier by name, and the counterattack you would eat. Misses explain
  themselves in the log ("misses — reef cover").
- **Terrain matters** — high stone boosts shots and range, reef cover soaks
  damage, shallows slow but hide, salt lanterns heal and steady aim, ember
  cracks burn. Shove foes into hazards; flank for +10 hit.
- **Four keepers, four jobs** — Bram the Lantern Warden (shove), Wren the
  Signal Archer (piercing shot), Sella the Tide Mender (heal + bloom),
  Pip the Spark Runner (dash). Foes telegraph intent with `!` / `☠`, and
  clicking one paints its full threat area.
- **A campaign that ends** — three maps, wounds carry over, one boon chosen
  between maps, and a keeper grade at the end.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`,
  one job per file: config, maps, pathfinding, state, combat, ai, render,
  input, audio, main)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)
- `screenshots/` — real renders of the game (see `shots.json` for the staging)

Built for the make.fun
[best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
bounty. Original idea, art, sounds and names. MIT licensed.
