// Screenshot scenes (?shot=cover|play|alarm|win): each scene plays the real rules
// forward with a scripted thief, so every frame is a true render of the game's code.
import { STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render3d.js';
import { overallRating } from './rating.js';

function setKeys(keys, patch) {
  Object.assign(keys, { left: false, right: false, up: false, down: false, sneak: false, run: false }, patch);
}

function runSteps(stepGame, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepGame(STEP);
}

/** Walk a list of [keys, seconds] legs through the real movement and guard rules. */
function walkLegs(keys, stepGame, legs) {
  for (const [patch, seconds] of legs) {
    setKeys(keys, patch);
    runSteps(stepGame, seconds);
  }
  setKeys(keys, {});
}

export function stageShotScene(state, keys, stepGame, shot, startLevel) {
  if (shot === 'title') {
    state.screen = SCREEN_TITLE;
    return;
  }
  startLevel(0, false);
  if (shot === 'cover') {
    // Hero frame: Night 5 (Perfume Court) — full night-market view with zero empty
    // margin, all three guard types (lantern-bearers, fast runner, watchmen), crisp
    // wall-hugging vision cones, crates and bushes, a glowing lantern, and the cyan
    // escape boat ahead.
    startLevel(4, false);
    walkLegs(keys, stepGame, [
      [{ right: true }, 0.476],
      [{ down: true }, 1.905],
      [{ right: true }, 1.667],
      [{ down: true }, 1.905],
      [{ right: true }, 0.238],
      [{ down: true }, 0.238],
      [{ right: true }, 1.19],
      [{ up: true }, 0.952],
      [{ right: true, sneak: true }, 0.15],
    ]);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'play') {
    // Night 6 (The Bell Yard): thief crouched behind central market cover while six
    // guards across all three archetypes sweep overlapping wall-clipped vision cones
    // and investigate with "?" suspicion meters.
    startLevel(5, false);
    walkLegs(keys, stepGame, [
      [{ right: true, run: true }, 0.159],
      [{ down: true, run: true }, 0.635],
      [{ right: true, run: true }, 0.159],
      [{ down: true, run: true }, 0.635],
      [{ right: true, run: true }, 1.429],
      [{ left: true, run: true }, 0.159],
      [{ down: true, run: true }, 1.111],
      [{ right: true, run: true }, 1.429],
      [{ right: true, sneak: true }, 0.6],
    ]);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'alarm') {
    // Night 3 (The Harbor Gate): active red chase ("!" + red cone + red edge vignette
    // + Seen 1) alongside an investigating "?" guard and calm gold patrols as the thief
    // breaks line of sight around the central market wall toward bush cover.
    startLevel(2, false);
    walkLegs(keys, stepGame, [
      [{ right: true }, 0.714],
      [{ down: true }, 0.476],
      [{ right: true }, 0.952],
      [{ down: true }, 0.952],
      [{ right: true }, 0.952],
      [{ down: true }, 1.19],
      [{ right: true }, 0.476],
      [{ down: true }, 0.476],
      [{ right: true }, 0.714],
      [{ down: true }, 0.238],
      [{ right: true, sneak: true }, 0.1],
    ]);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'win') {
    // Campaign completion screen staged over Night 7 (Midnight Harbor) so the
    // full market, its guards and the escape boat frame the 7-night S summary.
    startLevel(6, false);
    state.player.x = 880;
    state.player.y = 640;
    state.player.lanterns = 3;
    state.time = 54.2;
    state.totalTime = 358.4;
    state.ratings = [
      { level: 'Lantern Row', letter: 'S', score: 968 },
      { level: 'Silk Alley', letter: 'S', score: 932 },
      { level: 'The Harbor Gate', letter: 'S', score: 918 },
      { level: 'Canal Steps', letter: 'S', score: 941 },
      { level: 'Perfume Court', letter: 'S', score: 952 },
      { level: 'The Bell Yard', letter: 'S', score: 914 },
      { level: 'Midnight Harbor', letter: 'S', score: 935 },
    ];
    state.overallRating = overallRating(state.ratings, state.totalTime, state.strikes);
    state.screen = SCREEN_WIN;
  }
}
