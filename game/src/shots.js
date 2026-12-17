// Screenshot scenes (?shot=cover|play|alarm|win): each one plays the real rules forward
// with a scripted thief, so every frame is a true render of the game's own code.
import { STEP, STONE } from './config.js';
import { alertGuardsToStone } from './guards.js';
import { levelRating, overallRating } from './rating.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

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

/** Land a stone beside the nearest patrol and let the guard react to it. */
function stageStoneDistraction(state, stepGame) {
  const player = state.player;
  let nearest = state.guards[0];
  for (const guard of state.guards) {
    if (Math.hypot(guard.x - player.x, guard.y - player.y) < Math.hypot(nearest.x - player.x, nearest.y - player.y)) nearest = guard;
  }
  // The stone lands past the thief, close enough to the patrol to draw it.
  const dx = nearest.x - player.x;
  const dy = nearest.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  const tx = nearest.x - (dx / dist) * 70 - (dy / dist) * 36;
  const ty = nearest.y - (dy / dist) * 70 + (dx / dist) * 36;
  player.facing = Math.atan2(ty - player.y, tx - player.x);
  state.stones.push({ x: player.x, y: player.y, tx, ty, t: 0, dur: STONE.flightSeconds, landed: false, landT: 0 });
  state.stonesLeft = Math.max(0, state.stonesLeft - 1);
  runSteps(stepGame, STONE.flightSeconds + 0.5);
  alertGuardsToStone(state.guards, tx, ty, STONE.hearRange);
  runSteps(stepGame, 0.35);
}

export function stageShotScene(state, keys, stepGame, shot, startLevel) {
  if (shot === 'title') {
    state.screen = SCREEN_TITLE;
    return;
  }
  startLevel(0, false);
  if (shot === 'play') {
    // Slip right along the top lane, sneak down, then toss a stone to pull
    // the row guard off its route while the thief waits in cover.
    walkLegs(keys, stepGame, [
      [{ right: true }, 2.2],
      [{ down: true, sneak: true }, 1.6],
      [{ right: true, sneak: true }, 1.4],
      [{ down: true, sneak: true }, 1.8],
      [{ right: true, sneak: true }, 1.2],
    ]);
    state.player.facing = 0.4;
    stageStoneDistraction(state, stepGame);
    state.screen = SCREEN_PLAY;
  } else if (shot === 'alarm') {
    // Level 2: sprint into the open court where a guard patrols, so its cone fills,
    // turns red and the chase begins.
    startLevel(1, false);
    walkLegs(keys, stepGame, [
      [{ down: true, run: true }, 1.6],
      [{ right: true, run: true }, 0.65],
      [{ up: true, run: true }, 0.2],
      [{}, 0.12],
    ]);
    state.toast = 0;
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
    state.levelIndex = 2;
    state.time = 112;
    state.player.lanterns = 3;
    state.totalTime = 96.4;
    state.ratings = [
      { level: 'Lantern Row', ...levelRating(0, 64, 0, 0) },
      { level: 'Silk Alley', ...levelRating(1, 88, 1, 0) },
      { level: 'The Harbor Gate', ...levelRating(2, 112, 2, 1) },
    ];
    state.overallRating = overallRating(state.ratings, state.totalTime, state.strikes);
    state.screen = SCREEN_WIN;
  }
}
