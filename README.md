# LANTERNWARD — Shadows over the Night Market

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/duyplus2022/lantern-thief-stealth/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/duyplus2022/lantern-thief-stealth/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

An original 3D night-market stealth game built with Three.js for the [make.fun Best Stealth Game bounty](https://make.fun/bounty/best-stealth-game-20261216-1200). Slip past patrolling watchmen, fast runners, and lantern-bearers across **seven handcrafted nights**, steal all three glowing lanterns per market, and reach the escape boat unseen — completely offline from static files with zero network requests.

![LANTERNWARD — Night 5: Perfume Court (hero gameplay view showing all three guard archetypes, wall-clipped vision cones, crates, bushes, lantern, and escape boat)](screenshots/1-cover.jpg)

## Gameplay Screenshots

| Cover & Investigation (`The Bell Yard`) | Active Chase & Recovery (`The Harbor Gate`) | 7-Night Ghost Rating (`Midnight Harbor`) |
| :---: | :---: | :---: |
| ![The Bell Yard stealth cover and ? suspicion](screenshots/2-play.jpg) | ![The Harbor Gate active red ! chase](screenshots/3-alarm.jpg) | ![Midnight Harbor 7-night S ghost rating](screenshots/4-win.jpg) |

*Every screenshot above is a direct, unedited desktop Chrome WebGL render of the game's own code staged via `game/src/shots.js` (`?shot=cover|play|alarm|win`).*

## How It Plays

- **Exact wall-hugging 3D vision cones:** Guards patrol fixed waypoint loops with visible cones rebuilt every frame from the exact same clipped polygons (`vision.js`) used by the detection rules, so stalls and crates block sight cleanly.
- **Three guard archetypes:** Watchmen (red tunic), fast runners (blue tunic — quicker patrol and chase), and lantern-bearers (gold lamp — wider, longer vision cones).
- **Gradual detection & recovery:** Suspicion fills smoothly with distance, sneaking, and bush cover — a fair warning (`?` orange cone) comes before a full alarm (`!` red cone + edge vignette). Breaking line of sight long enough shakes a pursuit.
- **Stall-free BFS pathfinding:** Guards navigate on a tile-grid BFS router (centre-to-centre legs, live chase repaths, stall watchdog) verified stall-free across all seven nights.
- **Sound & stone distractions:** Running is fast but audible inside a noise ring; sneaking is silent; pressing `F` tosses a stone (3 per night) to lure nearby guards off patrol.
- **Seven nights & S–D Ghost Ratings:** *Lantern Row*, *Silk Alley*, *The Harbor Gate*, *Canal Steps*, *Perfume Court*, *The Bell Yard*, and *Midnight Harbor* — scored on clear time, times seen, and strikes (3 strikes max).

## Controls

| Key | Action |
| :--- | :--- |
| `WASD` / `Arrow Keys` | Move thief |
| `Shift` | Sneak (slow & silent, slower detection) |
| `Space` | Run (fast, audible footsteps) |
| `F` / `X` | Throw distraction stone (3 per night) |
| `Enter` / `Click` | Advance title, clear, caught, or victory screens |

## Source Layout

- `game/` — playable offline static site (no build step, no network requests).
  - `game/index.html` — viewport, accessible HUD styling, and module entry.
  - `game/src/config.js` — field dimensions, movement speeds, vision, and detection tuning.
  - `game/src/levels.js` — seven night-market layouts and guard patrol specifications.
  - `game/src/vision.js` — ray-clipped vision cones, line of sight, and suspicion rates.
  - `game/src/guards.js` — patrol / suspicious / chase / search state machine and BFS navigation.
  - `game/src/player.js` — movement, sneaking, noise radius, and stall/crate collisions.
  - `game/src/render3d.js` — Three.js night-market scene, dynamic cones, lantern lighting, camera, and DOM HUD.
  - `game/src/rating.js` — per-night and overall S–D ghost rating calculation.
  - `game/src/audio.js` — Web Audio synthesized footsteps, chimes, stone knocks, and alarms.
  - `game/src/shots.js` — scripted real-gameplay screenshot scenes (`?shot=cover|play|alarm|win`).
  - `game/src/main.js` — input handling, fixed-step simulation loop, stone physics, and level flow.
  - `game/vendor/three.min.js` — vendored Three.js (MIT), loaded locally.
- `main.ts` — Node 22 hand-in program: copies `game/` and `screenshots/` to the output directory and generates `dossier.json` with `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — official make.fun kit library, unchanged.

## Run Locally

```bash
# Build submission dossier locally
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

# Or serve game/ statically and open index.html in desktop Chrome
npx --yes serve game
```

MIT licensed. Built for [make.fun](https://make.fun/bounty/best-stealth-game-20261216-1200).
