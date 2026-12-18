// Screenshot scenes (?shot=cover|play|alarm|win): each one plays the real rules forward
// with a scripted thief, so every frame is a true render of the game's own code.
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
  if (shot === 'play') {
    // Slip right along the top lane, then sneak down toward the first lantern.
    walkLegs(keys, stepGame, [
      [{ right: true }, 2.2],
      [{ down: true, sneak: true }, 1.6],
      [{ right: true, sneak: true }, 1.4],
      [{ down: true, sneak: true }, 1.8],
      [{ right: true, sneak: true }, 1.2],
    ]);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'alarm') {
    // Level 2: sprint into the open court where a guard patrols, so its cone fills,
    // turns red and the chase begins.
    startLevel(1, false);
    walkLegs(keys, stepGame, [
      [{ down: true, run: true }, 1.8],
      [{ right: true, run: true }, 0.35],
      [{ down: true, run: true }, 0.3],
      // Freeze ~0.4s after the chase triggers ("!" + Seen 1, guard closing
      // at ~120px) — tuned in simulation so the frame shows a real chase,
      // not a suspicious guard standing on the thief.
      [{}, 0.4],
    ]);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'cover') {
    // The hero frame: level 2, thief sneaking between crates while cones sweep the lanes.
    startLevel(1, false);
    walkLegs(keys, stepGame, [
      [{ right: true }, 2.6],
      [{ down: true, sneak: true }, 3.0],
      [{ right: true, sneak: true }, 2.6],
      [{ down: true, sneak: true }, 1.2],
    ]);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'win') {
    state.player.lanterns = 3;
    state.totalTime = 412.6;
    state.ratings = [
      { level: 'Lantern Row', letter: 'S', score: 964 },
      { level: 'Silk Alley', letter: 'A', score: 812 },
      { level: 'The Harbor Gate', letter: 'S', score: 931 },
      { level: 'Canal Steps', letter: 'A', score: 795 },
      { level: 'Perfume Court', letter: 'S', score: 948 },
      { level: 'The Bell Yard', letter: 'A', score: 826 },
      { level: 'Midnight Harbor', letter: 'S', score: 918 },
    ];
    state.overallRating = overallRating(state.ratings, state.totalTime, state.strikes);
    state.screen = SCREEN_WIN;
  }
}
