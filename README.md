# The Lanternkeeper

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zhoulh115-a11y/makefun-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zhoulh115-a11y/makefun-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A maze game of light and stone, built for make.fun's
[*best maze game* bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

You are the lantern keeper of a drowned abbey's grounds. Each night the
hedges and vaults rearrange themselves into a fresh labyrinth; each night you
walk them by lamplight and find the emerald way out. Your lantern reveals
only the corridors around you — but the map on your sidebar remembers
everywhere its light has been, and fills in as you explore.

## How to play

Open `game/index.html` in a desktop browser (it is a static site: no build
step, no network). Or serve it locally:

```
node serve.ts          # http://localhost:8123
```

- **Move** with the arrow keys or WASD, or click any corridor your map
  already knows and the keeper will pathfind there.
- **Brass keys** open **locked gates** that bar the true route.
- **Lamp oil** widens your lantern light for a while.
- The **wayfinder compass** marks the way out on your map and points you
  toward it.
- A run is **timed and counted**: every second costs 4 points and every step
  2, so a wrong turn is never free. Pickups and a clean exit pay back.

Five descents, each bigger and darker than the last: The Gatehouse Green,
Hedge of Whispers, The Sunken Vaults, Gallery of Embers, and The Deepest
Dark. Every maze is generated from a seed and proven finishable — gates,
keys and all — before it is handed to you.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, and ES modules in
  `game/src/`, one job each (`maze.js` grows the labyrinth, `pathfind.js`
  routes and proves solvability, `levels.js` dresses each level,
  `state.js` keeps the run and the fog of war, `render.js` draws,
  `input.js` steers, `audio.js` synthesizes the sounds, `main.js` runs it).
- `screenshots/` — real screenshots of the game running.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library in
  `vendor/makefun-game.ts` (the kit's copy, unchanged).

MIT licensed — see `LICENSE`.
