# LANTERNWARD — Shadows over the Night Market

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/duyplus2022/lantern-thief-stealth/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/duyplus2022/lantern-thief-stealth/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

A 3D stealth game for the make.fun "best stealth game" bounty. You are a thief
slipping through a lantern-lit night market rendered in Three.js: steal the three
glowing lanterns in each of seven nights and reach the exit boat unseen.

## How it plays

- Guards patrol fixed loops with visible vision cones that stalls and crates block —
  the 3D cones are rebuilt every frame from the same clipped polygons the rules use,
  so they hug walls exactly.
- Three guard kinds: watchmen, fast runners who patrol and chase quicker, and
  lantern-bearers whose lamp-lit cones reach farther and spread wider.
- Detection fills gradually — faster up close, slower while sneaking or hiding in a
  bush — so a near miss is a warning, not an instant loss. A "?" or "!" over a guard
  and a red edge vignette show your danger.
- Suspicious guards leave their route to investigate; alerted guards chase, and lose
  you if you break line of sight long enough.
- Guards navigate with tile-grid BFS pathfinding (centre-to-centre legs, chase
  repaths, stall watchdog), so patrols round stall corners cleanly instead of
  wedging on them — verified stall-free across all seven nights in simulation.
- Running is fast but loud: guards hear footsteps inside the noise ring, and their own
  footsteps tell you how close a patrol is. Sneaking is slow and silent.
- Toss a stone (3 per night) to pull a patrol off its route toward the landing noise.
- Seven nights — Lantern Row, Silk Alley, The Harbor Gate, Canal Steps, Perfume
  Court, The Bell Yard, Midnight Harbor — each scored with a ghost rating (S–D from
  time, times seen and strikes), three strikes before the festival ends for you.

Controls: WASD / arrow keys move, Shift sneaks, Space runs, F throws a stone,
Enter advances screens.

## Source layout

- `game/` — the playable static site (no build step, no network requests).
  - `game/src/config.js` — field size, speeds, vision and detection tuning.
  - `game/src/levels.js` — the seven market maps and guard patrol routes.
  - `game/src/vision.js` — vision cones, line of sight and detection rates.
  - `game/src/guards.js` — patrol / suspicious / chase / search behaviour, guard kinds.
  - `game/src/player.js` — thief movement, sneaking, noise and collisions.
  - `game/src/render3d.js` — Three.js night-market scene, ground cones, lantern
    light, following camera and the DOM HUD with ghost ratings.
  - `game/src/rating.js` — ghost-rating scoring per night and overall.
  - `game/src/audio.js` — synthesized footsteps, chimes, stone knocks and alarms.
  - `game/src/shots.js` — scripted screenshot scenes (`?shot=cover|play|alarm|win`).
  - `game/src/main.js` — input, fixed-step loop, stone throws and level flow.
  - `game/vendor/three.min.js` — vendored Three.js (MIT), loaded locally.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit library, unchanged.

Run the hand-in locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`, or serve `game/`
with any static server and open `index.html` in Chrome.

MIT licensed. Built for make.fun — every screenshot is a real render of the game's own
code, staged through the scripted scenes in `game/src/shots.js`.
