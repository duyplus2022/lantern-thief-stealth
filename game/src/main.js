// LANTERNWARD entry point: input, fixed-step loop, level flow, stone throws,
// ghost ratings and screenshot scenes. All rules live here and in the logic
// modules; render3d.js only draws the state.
import { FIELD, LANTERNS_PER_LEVEL, MAX_STRIKES, STEP } from './config.js';
import { LEVELS, isSolid, parseLevel } from './levels.js';
import { GUARD_PATROL, makeGuard, updateGuard } from './guards.js';
import { makePlayer, movePlayer } from './player.js';
import { drawGame, SCREEN_CAUGHT, SCREEN_CLEAR, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render3d.js';
import { ensureAudio, playAlarm, playCaught, playEscape, playFootstep, playGuardStep, playLantern, playStoneLand, playSuspicion, playThrow } from './audio.js';
import { levelRating, overallRating } from './rating.js';
import { stageShotScene } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const keys = { left: false, right: false, up: false, down: false, sneak: false, run: false };
let pendingStone = false;

const STONES_PER_LEVEL = 3;
const STONE_RANGE = 155;
const STONE_HEAR_RANGE = 175;
const STONE_FLIGHT = 0.45;

function freshState(levelIndex) {
  const level = parseLevel(LEVELS[levelIndex]);
  return {
    screen: SCREEN_TITLE,
    levelIndex,
    level,
    player: makePlayer(level.start),
    guards: level.guardSpecs.map((spec, index) => makeGuard(spec, index)),
    strikes: 0,
    time: 0,
    totalTime: 0,
    suspicionWarned: false,
    detections: 0,
    levelStrikes: 0,
    danger: 0,
    stonesLeft: STONES_PER_LEVEL,
    stones: [],
    ratings: [],
    lastRating: null,
    overallRating: null,
  };
}

const state = freshState(0);

function startLevel(levelIndex, keepStrikes) {
  const strikes = keepStrikes ? state.strikes : 0;
  const totalTime = state.totalTime;
  const ratings = keepStrikes ? state.ratings : [];
  Object.assign(state, freshState(levelIndex));
  state.strikes = strikes;
  state.totalTime = totalTime;
  state.ratings = ratings;
  state.screen = SCREEN_PLAY;
}

function advance() {
  ensureAudio();
  if (state.screen === SCREEN_TITLE) {
    state.screen = SCREEN_PLAY;
  } else if (state.screen === SCREEN_CAUGHT) {
    if (state.strikes >= MAX_STRIKES) startLevel(0, false);
    else startLevel(state.levelIndex, true);
  } else if (state.screen === SCREEN_CLEAR) {
    startLevel(state.levelIndex + 1, true);
  } else if (state.screen === SCREEN_WIN) {
    state.totalTime = 0;
    startLevel(0, false);
  }
}

/** Throw a stone toward the player's facing; guards near the landing investigate it. */
function throwStone() {
  if (state.stonesLeft <= 0) return;
  state.stonesLeft -= 1;
  const player = state.player;
  let tx = player.x + Math.cos(player.facing) * STONE_RANGE;
  let ty = player.y + Math.sin(player.facing) * STONE_RANGE;
  tx = Math.max(24, Math.min(FIELD.width - 24, tx));
  ty = Math.max(24, Math.min(FIELD.height - 24, ty));
  for (let d = STONE_RANGE; d > 30 && isSolid(state.level, tx, ty); d -= 12) {
    tx = player.x + Math.cos(player.facing) * d;
    ty = player.y + Math.sin(player.facing) * d;
  }
  state.stones.push({
    x: player.x, y: player.y, tx, ty, t: 0, dur: STONE_FLIGHT, landed: false, landT: 0,
  });
  playThrow();
}

function updateStones(dt) {
  for (const stone of state.stones) {
    if (!stone.landed) {
      stone.t += dt;
      if (stone.t >= stone.dur) {
        stone.landed = true;
        playStoneLand();
        for (const guard of state.guards) {
          const gap = Math.hypot(guard.x - stone.tx, guard.y - stone.ty);
          if (gap <= STONE_HEAR_RANGE && guard.state === GUARD_PATROL) {
            guard.suspicion = Math.max(guard.suspicion, 0.55);
            guard.lastSeen = { x: stone.tx, y: stone.ty };
          }
        }
      }
    } else {
      stone.landT += dt;
    }
  }
  state.stones = state.stones.filter((stone) => !stone.landed || stone.landT < 1.2);
}

function stepGame(dt) {
  if (state.screen !== SCREEN_PLAY) return;
  state.time += dt;
  state.totalTime += dt;

  if (pendingStone) {
    pendingStone = false;
    throwStone();
  }
  updateStones(dt);

  const stepped = movePlayer(state.level, state.player, keys, dt);
  if (stepped) playFootstep(state.player.sneaking);

  for (const lantern of state.level.lanterns) {
    if (!lantern.taken && Math.hypot(state.player.x - lantern.x, state.player.y - lantern.y) < 26) {
      lantern.taken = true;
      state.player.lanterns += 1;
      playLantern();
    }
  }

  let danger = 0;
  for (const guard of state.guards) {
    const before = guard.stepPhase;
    const event = updateGuard(state.level, guard, state.player, dt);
    if (Math.floor(guard.stepPhase) !== Math.floor(before)) {
      playGuardStep(Math.hypot(state.player.x - guard.x, state.player.y - guard.y));
    }
    danger = Math.max(danger, guard.suspicion);
    if (event === 'spotted') {
      state.detections += 1;
      playAlarm();
    }
    if (event === 'caught') {
      state.strikes += 1;
      state.levelStrikes += 1;
      state.danger = 1;
      state.screen = SCREEN_CAUGHT;
      playCaught();
      return;
    }
  }
  state.danger = danger;
  if (danger > 0.35 && !state.suspicionWarned) {
    state.suspicionWarned = true;
    playSuspicion();
  } else if (danger < 0.1) {
    state.suspicionWarned = false;
  }

  const exit = state.level.exit;
  if (
    state.player.lanterns >= LANTERNS_PER_LEVEL &&
    Math.hypot(state.player.x - exit.x, state.player.y - exit.y) < 30
  ) {
    playEscape();
    const rating = levelRating(state.levelIndex, state.time, state.detections, state.levelStrikes);
    state.lastRating = rating;
    state.ratings = [
      ...state.ratings.filter((r) => r.level !== state.level.name),
      { level: state.level.name, ...rating },
    ];
    if (state.levelIndex >= LEVELS.length - 1) {
      state.overallRating = overallRating(state.ratings, state.totalTime, state.strikes);
      state.screen = SCREEN_WIN;
    } else {
      state.screen = SCREEN_CLEAR;
    }
  }
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'sneak', ShiftRight: 'sneak',
  Space: 'run',
};

window.addEventListener('keydown', (event) => {
  const action = KEYMAP[event.code];
  if (action) {
    keys[action] = true;
    event.preventDefault();
  }
  if (event.code === 'KeyF' || event.code === 'KeyX') {
    pendingStone = true;
    event.preventDefault();
  }
  if (event.code === 'Enter') advance();
});
window.addEventListener('keyup', (event) => {
  const action = KEYMAP[event.code];
  if (action) keys[action] = false;
});
canvas.addEventListener('pointerdown', () => advance());

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShotScene(state, keys, stepGame, shot, startLevel);
  drawGame(canvas, state);
} else {
  let last = performance.now();
  let accumulator = 0;
  function frame(now) {
    accumulator += Math.min(0.25, (now - last) / 1000);
    last = now;
    while (accumulator >= STEP) {
      stepGame(STEP);
      accumulator -= STEP;
    }
    drawGame(canvas, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
