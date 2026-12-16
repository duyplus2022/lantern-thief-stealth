# Lantern Thief — Shadows over the Night Market

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/duyplus2022/lantern-thief-stealth/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/duyplus2022/lantern-thief-stealth/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

A top-down stealth game for the make.fun "best stealth game" bounty. You are a thief
slipping through a lantern-lit night market: steal the three glowing lanterns in each
level and reach the exit boat unseen.

## How it plays

- Guards patrol fixed loops with visible vision cones that walls and crates block.
- Detection fills gradually — faster up close, slower while sneaking or hiding in a
  bush — so a near miss is a warning, not an instant loss.
- Suspicious guards leave their route to investigate; alerted guards chase, and lose
  you if you break line of sight long enough.
- Running is fast but loud: guards hear footsteps inside the noise ring, and their own
  footsteps tell you how close a patrol is. Sneaking is slow and silent.
- Three levels (Lantern Row, Silk Alley, The Harbor Gate), three strikes before the
  festival ends for you.

Controls: WASD / arrow keys move, Shift sneaks, Space runs, Enter advances screens.

## Source layout

- `game/` — the playable static site (no build step, no network requests).
  - `game/src/config.js` — field size, speeds, vision and detection tuning.
  - `game/src/levels.js` — the three market maps and guard patrol routes.
  - `game/src/vision.js` — vision cones, line of sight and detection rates.
  - `game/src/guards.js` — patrol / suspicious / chase / search behaviour.
  - `game/src/player.js` — thief movement, sneaking, noise and collisions.
  - `game/src/render.js` — night-market drawing, cones, lighting and HUD.
  - `game/src/audio.js` — synthesized footsteps, chimes and alarm sounds.
  - `game/src/shots.js` — scripted screenshot scenes (`?shot=cover|play|alarm|win`).
  - `game/src/main.js` — input, fixed-step loop and level flow.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit library, unchanged.

Run the hand-in locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`, or serve `game/`
with any static server and open `index.html` in Chrome.

MIT licensed. Built for make.fun — every screenshot is a real render of the game's own
code, staged through the scripted scenes in `game/src/shots.js`.
